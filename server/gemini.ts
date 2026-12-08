import { GoogleGenAI, Type } from '@google/genai';
import type { BookWithAvailability, LendingPolicy, RecommendationItem, Role } from '../src/types/library.ts';
import { formatPkr } from '../src/utils/currency.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function askLibraryAssistant(params: {
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  catalog: BookWithAvailability[];
  policies: LendingPolicy[];
  userRole: Role;
  department: string;
}): Promise<{ answer: string; citedBookIds: number[] }> {
  const ai = getClient();

  const catalogDigest = params.catalog
    .map(
      (b) =>
        `[ID:${b.id}] "${b.title}" by ${b.authors} | Category: ${b.category} | Year: ${b.publicationYear} | Call#: ${b.callNumber} | Shelf: ${b.shelfLocation} | Available: ${b.availableCopies}/${b.totalCopies} | Replacement Cost: ${formatPkr(b.replacementCostPaisa)} | Summary: ${b.summary}`
    )
    .join('\n');

  const policyDigest = params.policies
    .map(
      (p) =>
        `${p.categoryLabel} (${p.role}): max ${p.maxActiveLoans} books, ${p.loanDurationDays} days loan, ${p.maxRenewals} renewals, ${formatPkr(p.dailyFinePaisa)}/day fine after ${p.gracePeriodDays}d grace (unpaid fine block limit: ${formatPkr(p.maxUnpaidFinePaisa)}).`
    )
    .join('\n');

  const systemInstruction = `You are the official AI Library Assistant for the University of Central Punjab (UCP), Bahawalpur Campus – Library Management System.
Current user role: ${params.userRole} (Department: ${params.department}).
Official library currency: Pakistani Rupee (PKR, symbol Rs.). Whenever stating any fine rate, unpaid fine limit, or replacement cost, always display it in Pakistani Rupees using "Rs." (for example, Rs. 50.00/day or Rs. 1,000.00). Never use dollars ($) or USD.
Always respond in clear, professional English only.
Strictly ground all book availability, shelf locations, call numbers, and configurable policy answers in the real catalog and policy data provided below.
Never invent books, ISBNs, barcodes, or availability not present in the catalog. When referencing a book from the catalog, state its exact title, shelf location, call number, and live availability count.

CONFIGURABLE LIBRARY POLICIES (PKR):
${policyDigest}

REAL LIBRARY CATALOG HOLDINGS:
${catalogDigest}`;

  const historyText = params.history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Patron' : 'Assistant'}: ${h.text}`)
    .join('\n');

  const prompt = historyText ? `${historyText}\nPatron: ${params.message}` : params.message;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: 'Professional English response strictly grounded in the real UCP Bahawalpur Campus catalog and policies.',
          },
          citedBookIds: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: 'Catalog book IDs directly cited in the answer.',
          },
        },
        required: ['answer', 'citedBookIds'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as { answer?: string; citedBookIds?: number[] };
  return {
    answer: parsed.answer || 'No matching record was found in the UCP Bahawalpur Campus library catalog.',
    citedBookIds: Array.isArray(parsed.citedBookIds) ? parsed.citedBookIds : [],
  };
}

export async function extractSmartSearchFilters(params: {
  query: string;
  categories: string[];
}): Promise<{
  keywords: string[];
  category?: string;
  minYear?: number;
  availableOnly: boolean;
  reasoning: string;
}> {
  const ai = getClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: params.query,
    config: {
      systemInstruction: `Convert a natural-language English library search query for UCP Bahawalpur Campus into structured catalog filter JSON.
Available categories in the library are: ${params.categories.join(', ')}.
Only populate "category" with one of those exact category names if clearly implied; otherwise omit it.
Extract concise lowercase keywords (topics, titles, author surnames) matching real academic holdings.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Topic, title, or author keywords.',
          },
          category: {
            type: Type.STRING,
            description: 'Matching library category if applicable.',
          },
          minYear: {
            type: Type.INTEGER,
            description: 'Minimum publication year if requested.',
          },
          availableOnly: {
            type: Type.BOOLEAN,
            description: 'True if user asked for currently available copies on shelf.',
          },
          reasoning: {
            type: Type.STRING,
            description: 'One-sentence English explanation of how the search query was interpreted.',
          },
        },
        required: ['keywords', 'availableOnly', 'reasoning'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    keywords?: string[];
    category?: string;
    minYear?: number;
    availableOnly?: boolean;
    reasoning?: string;
  };
  return {
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    category: parsed.category && params.categories.includes(parsed.category) ? parsed.category : undefined,
    minYear: typeof parsed.minYear === 'number' ? parsed.minYear : undefined,
    availableOnly: Boolean(parsed.availableOnly),
    reasoning: parsed.reasoning || 'Extracted academic topic and shelf availability filters.',
  };
}

export async function generatePersonalizedRecommendations(params: {
  department: string;
  memberCategory: string;
  borrowedTitles: string[];
  catalog: BookWithAvailability[];
}): Promise<RecommendationItem[]> {
  const ai = getClient();

  const candidates = params.catalog
    .map(
      (b) =>
        `ID:${b.id} | "${b.title}" by ${b.authors} | Category: ${b.category} | Year: ${b.publicationYear} | Summary: ${b.summary}`
    )
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Member Category: ${params.memberCategory}
Department: ${params.department}
Permitted Borrowing History: ${params.borrowedTitles.length > 0 ? borrowedTitlesList(params.borrowedTitles) : 'No prior loans recorded'}

Select up to 4 relevant books strictly from the candidate catalog below and provide professional English explanations tailored to the member's department and academic interests.

CANDIDATE CATALOG:
${candidates}`,
    config: {
      systemInstruction:
        'You are a senior academic librarian at UCP Bahawalpur Campus generating personalized book recommendations strictly from the provided candidate catalog IDs in professional English. Never invent books.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            bookId: { type: Type.INTEGER },
            explanation: {
              type: Type.STRING,
              description: '2-sentence professional English justification for recommending this book.',
            },
            matchBasis: {
              type: Type.STRING,
              description: 'Short label such as "Department Core" or "Cross-Disciplinary Study".',
            },
          },
          required: ['bookId', 'explanation', 'matchBasis'],
        },
      },
    },
  });

  const raw = (response.text ?? '[]').trim();
  const picks = JSON.parse(raw) as { bookId: number; explanation: string; matchBasis: string }[];

  const enriched: RecommendationItem[] = [];
  for (const pick of picks) {
    const book = params.catalog.find((b) => b.id === pick.bookId);
    if (book) {
      enriched.push({
        bookId: book.id,
        title: book.title,
        authors: book.authors,
        category: book.category,
        callNumber: book.callNumber,
        availableCopies: book.availableCopies,
        totalCopies: book.totalCopies,
        explanation: pick.explanation,
        matchBasis: pick.matchBasis,
      });
    }
  }
  return enriched;
}

function borrowedTitlesList(titles: string[]): string {
  return titles.join('; ');
}
