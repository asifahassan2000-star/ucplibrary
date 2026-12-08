import { GoogleGenAI, Type } from '@google/genai';
import type {
  BookWithAvailability,
  CollegeClass,
  DegreeType,
  InstitutionCode,
  LendingPolicy,
  RecommendationItem,
  Role,
  UserRecord,
} from '../src/types/library.ts';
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
  userProfile: {
    role: Role;
    memberCategory: string;
    institution: InstitutionCode;
    department: string;
    programme?: string;
    semester?: string;
    collegeClass?: string;
    subjectGroup?: string;
  };
}): Promise<{ answer: string; citedBookIds: number[] }> {
  const ai = getClient();

  const catalogDigest = params.catalog
    .map((b) => {
      const tags = [
        `Institutions: ${b.institutionCodes.join('+')}`,
        b.collegeClass ? `PGC Class: ${b.collegeClass}` : null,
        b.degreeType ? `Degree: ${b.degreeType}` : null,
        b.programmeNames.length > 0 ? `Programmes: ${b.programmeNames.join(', ')}` : null,
        b.isGeneral ? 'General Academic' : null,
        b.isFacultyReference ? 'Faculty Reference' : null,
        b.isResearchReference ? 'Research & Reference' : null,
      ]
        .filter(Boolean)
        .join(' | ');
      return `[ID:${b.id}] "${b.title}" by ${b.authors} | Subject: ${b.subject || b.category} | Category: ${b.category} | Year: ${b.publicationYear} | Call#: ${b.callNumber} | Shelf: ${b.shelfLocation} | Available: ${b.availableCopies}/${b.totalCopies} | Replacement Cost: ${formatPkr(b.replacementCostPaisa)} | ${tags} | Summary: ${b.summary}`;
    })
    .join('\n');

  const policyDigest = params.policies
    .map(
      (p) =>
        `${p.categoryLabel} (${p.role}): max ${p.maxActiveLoans} books, ${p.loanDurationDays} days loan, ${p.maxRenewals} renewals, ${formatPkr(p.dailyFinePaisa)}/day fine after ${p.gracePeriodDays}d grace (unpaid fine block limit: ${formatPkr(p.maxUnpaidFinePaisa)}).`
    )
    .join('\n');

  const academicContext = [
    `Role: ${params.userProfile.role}`,
    `Member Category: ${params.userProfile.memberCategory}`,
    `Institution: ${params.userProfile.institution === 'PGC' ? 'Punjab Group of Colleges (PGC)' : 'University of Central Punjab (UCP), Bahawalpur Campus'}`,
    `Department: ${params.userProfile.department}`,
    params.userProfile.programme ? `Programme: ${params.userProfile.programme}` : null,
    params.userProfile.semester ? `Semester: ${params.userProfile.semester}` : null,
    params.userProfile.collegeClass ? `College Class: ${params.userProfile.collegeClass}` : null,
    params.userProfile.subjectGroup ? `Subject Group: ${params.userProfile.subjectGroup}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const systemInstruction = `You are the official AI Library Assistant for the UCP–PGC Library Services Portal serving the University of Central Punjab (UCP), Bahawalpur Campus and Punjab Group of Colleges (PGC).
Authenticated patron profile: ${academicContext}.
Official library currency: Pakistani Rupee (PKR, symbol Rs.). Whenever stating any fine rate, unpaid fine limit, or replacement cost, always display it in Pakistani Rupees using "Rs." (for example, Rs. 50.00/day or Rs. 1,000.00). Never use dollars ($) or USD.
Always respond in clear, professional English only.
Respect institutional collection rules:
- PGC First Year Students access PGC First Year books and General Academic books (not Second Year textbooks or UCP Faculty Reference).
- PGC Second Year Students access PGC Second Year books and General Academic books (not First Year textbooks or UCP Faculty Reference).
- UCP Students access UCP Undergraduate/Associate Degree/Programme/General books (not PGC-only books or restricted Faculty Reference).
- Faculty Members, Librarians, and Administrators have full access across UCP and PGC holdings.
Strictly ground all book availability, shelf locations, call numbers, and configurable policy answers in the permitted live catalog and policy data provided below.
Never invent books, ISBNs, barcodes, or availability not present in the catalog. When referencing a book from the catalog, state its exact title, institution/class scope, shelf location, call number, and live availability count.

CONFIGURABLE LIBRARY POLICIES (PKR):
${policyDigest}

PERMITTED LIVE CATALOG HOLDINGS:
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
            description: 'Professional English response strictly grounded in the permitted UCP–PGC catalog and policies.',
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
    answer: parsed.answer || 'No matching record was found in your permitted UCP–PGC library collection.',
    citedBookIds: Array.isArray(parsed.citedBookIds) ? parsed.citedBookIds : [],
  };
}

export async function extractSmartSearchFilters(params: {
  query: string;
  categories: string[];
  programmeNames: string[];
}): Promise<{
  keywords: string[];
  institution?: InstitutionCode;
  collegeClass?: CollegeClass;
  programme?: string;
  degreeType?: DegreeType;
  collectionType?: string;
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
      systemInstruction: `Convert a natural-language English library search query for the UCP–PGC Library Services Portal into structured catalog filter JSON.
Supported institutions: "UCP" (University of Central Punjab) or "PGC" (Punjab Group of Colleges / Intermediate).
Supported collegeClass values (for PGC): "First Year" or "Second Year".
Supported degreeType values (for UCP): "Undergraduate" or "Associate Degree".
Supported collectionType values: "Faculty Reference", "Research & Reference", or "General Academic".
Available book categories: ${params.categories.join(', ')}.
Official UCP programmes: ${params.programmeNames.join(', ')}.
Rules:
- Populate "institution" as "PGC" if user mentions PGC, College, First Year, or Second Year; populate "UCP" if user mentions UCP, BS, BBA, ADP, ADS, Undergraduate, or Associate Degree. Omit if unclear.
- Populate "collegeClass" ONLY as "First Year" or "Second Year" if explicitly mentioned.
- Populate "programme" ONLY with an exact name from Official UCP programmes if clearly requested (e.g., "ADP Artificial Intelligence", "BS Computer Science").
- Populate "degreeType" ONLY as "Undergraduate" or "Associate Degree" if requested.
- Populate "category" ONLY with an exact name from Available book categories if clearly implied; otherwise omit it.
- In "keywords", put concise lowercase subject/topic/title/author terms (avoid generic structural words like "books", "find", "first", "year", "second", "for", "reference", "adp", "bs").`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Concise subject, topic, title, or author keywords.',
          },
          institution: {
            type: Type.STRING,
            description: 'Optional institution filter: UCP or PGC.',
          },
          collegeClass: {
            type: Type.STRING,
            description: 'Optional PGC class: First Year or Second Year.',
          },
          programme: {
            type: Type.STRING,
            description: 'Exact matching official UCP programme name if requested.',
          },
          degreeType: {
            type: Type.STRING,
            description: 'Optional UCP degree type: Undergraduate or Associate Degree.',
          },
          collectionType: {
            type: Type.STRING,
            description: 'Optional collection filter: Faculty Reference, Research & Reference, or General Academic.',
          },
          category: {
            type: Type.STRING,
            description: 'Exact matching book category if applicable.',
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
            description: 'One-sentence English explanation of how the query was interpreted.',
          },
        },
        required: ['keywords', 'availableOnly', 'reasoning'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    keywords?: string[];
    institution?: string;
    collegeClass?: string;
    programme?: string;
    degreeType?: string;
    collectionType?: string;
    category?: string;
    minYear?: number;
    availableOnly?: boolean;
    reasoning?: string;
  };

  return {
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    institution: parsed.institution === 'UCP' || parsed.institution === 'PGC' ? parsed.institution : undefined,
    collegeClass:
      parsed.collegeClass === 'First Year' || parsed.collegeClass === 'Second Year'
        ? parsed.collegeClass
        : undefined,
    programme:
      parsed.programme && params.programmeNames.includes(parsed.programme) ? parsed.programme : undefined,
    degreeType:
      parsed.degreeType === 'Undergraduate' || parsed.degreeType === 'Associate Degree'
        ? parsed.degreeType
        : undefined,
    collectionType:
      parsed.collectionType === 'Faculty Reference' ||
      parsed.collectionType === 'Research & Reference' ||
      parsed.collectionType === 'General Academic'
        ? parsed.collectionType
        : undefined,
    category: parsed.category && params.categories.includes(parsed.category) ? parsed.category : undefined,
    minYear: typeof parsed.minYear === 'number' ? parsed.minYear : undefined,
    availableOnly: Boolean(parsed.availableOnly),
    reasoning: parsed.reasoning || 'Extracted academic collection, subject, and shelf availability filters.',
  };
}

export async function generatePersonalizedRecommendations(params: {
  user: UserRecord;
  borrowedTitles: string[];
  catalog: BookWithAvailability[];
}): Promise<RecommendationItem[]> {
  const ai = getClient();

  const candidates = params.catalog
    .map((b) => {
      const scope = [
        `Institutions: ${b.institutionCodes.join('+')}`,
        b.collegeClass ? `Class: ${b.collegeClass}` : null,
        b.degreeType ? `Degree: ${b.degreeType}` : null,
        b.programmeNames.length > 0 ? `Programmes: ${b.programmeNames.join(', ')}` : null,
        b.isGeneral ? 'General Academic' : null,
        b.isFacultyReference ? 'Faculty Reference' : null,
      ]
        .filter(Boolean)
        .join(' | ');
      return `ID:${b.id} | "${b.title}" by ${b.authors} | Subject: ${b.subject || b.category} | Category: ${b.category} | Year: ${b.publicationYear} | ${scope} | Summary: ${b.summary}`;
    })
    .join('\n');

  const patronSummary = [
    `Member Category: ${params.user.memberCategory}`,
    `Institution: ${params.user.institution}`,
    `Department: ${params.user.department}`,
    params.user.degreeType ? `Degree Type: ${params.user.degreeType}` : null,
    params.user.programme ? `Programme: ${params.user.programme}` : null,
    params.user.semester ? `Semester: ${params.user.semester}` : null,
    params.user.collegeClass ? `College Class: ${params.user.collegeClass}` : null,
    params.user.subjectGroup ? `Subject Group: ${params.user.subjectGroup}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${patronSummary}
Permitted Borrowing History: ${params.borrowedTitles.length > 0 ? params.borrowedTitles.join('; ') : 'No prior loans recorded'}

Select up to 4 relevant books strictly from the permitted candidate catalog below and provide professional English explanations tailored specifically to this patron's institution, academic class or programme, subject group, and department.

PERMITTED CANDIDATE CATALOG:
${candidates}`,
    config: {
      systemInstruction:
        'You are a senior academic librarian at the UCP–PGC Library Services Portal generating personalized book recommendations strictly from the provided permitted candidate catalog IDs in professional English. Never invent books.',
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
              description: 'Short label such as "Programme Core", "First Year Syllabus", or "Faculty Reference".',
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
        institutionCodes: book.institutionCodes,
        explanation: pick.explanation,
        matchBasis: pick.matchBasis,
      });
    }
  }
  return enriched;
}
