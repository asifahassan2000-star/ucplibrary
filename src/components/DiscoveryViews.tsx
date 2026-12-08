import React, { useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { api } from '../services/api';
import type { RecommendationItem, SmartSearchResponse, UserRecord } from '../types/library';

const SAMPLE_QUERIES = [
  'Find First Year Physics books.',
  'Find Second Year English books.',
  'Find books for ADP Artificial Intelligence.',
  'Find reference books for BS Computer Science.',
];

export const SmartSearchView: React.FC = () => {
  const [query, setQuery] = useState(SAMPLE_QUERIES[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [response, setResponse] = useState<SmartSearchResponse | null>(null);

  const runSearch = async (searchText = query) => {
    if (!searchText.trim()) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const data = await api.aiSmartSearch(searchText);
      setResponse(data);
    } catch (err) {
      setError((err as Error).message || 'Smart Book Search request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleReserve = async (bookId: number) => {
    setError(null);
    try {
      const res = await api.createReservation(bookId);
      setNotice(`Reservation (${res.reservation.status}) created for "${res.reservation.bookTitle}".`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0A1931]">Natural-Language Smart Book Search</h3>
          <p className="text-xs text-[#737D8A]">
            Describe a course, UCP programme, PGC intermediate class, or research topic in plain English. Results strictly respect your UCP–PGC borrowing eligibility and live shelf holdings.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Find First Year Physics books or BS Computer Science reference titles..."
              aria-label="Natural language search query"
              className="w-full pl-9 pr-3 py-2 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="px-5 py-2 text-xs font-medium bg-[#0A1931] hover:bg-[#183B65] disabled:opacity-50 text-white rounded-sm whitespace-nowrap shrink-0"
          >
            {loading ? 'Analyzing Query...' : 'Run Smart Search'}
          </button>
        </form>

        <div className="flex flex-wrap gap-2 pt-1">
          {SAMPLE_QUERIES.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => {
                setQuery(sq);
                runSearch(sq);
              }}
              className="text-left text-xs text-[#183B65] hover:text-[#0A1931] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 rounded-sm"
            >
              {sq}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-[#C8102E]/30 text-[#C8102E] text-xs px-4 py-2.5 rounded-sm">
          {error}
        </div>
      )}

      {response && (
        <div className="space-y-4">
          <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 text-xs space-y-1.5">
            <p className="font-semibold text-[#0A1931]">Interpreted Query Constraints</p>
            <p className="text-[#737D8A]">{response.filters.reasoning}</p>
            <p className="font-mono text-[#183B65]">
              Keywords: {response.filters.keywords.join(', ') || 'All'} · Institution:{' '}
              {response.filters.institution || 'Permitted Scope'} · Class:{' '}
              {response.filters.collegeClass || 'Any'} · Programme:{' '}
              {response.filters.programme || 'Any'} · Degree: {response.filters.degreeType || 'Any'} · Collection:{' '}
              {response.filters.collectionType || 'Any'} · Available Only:{' '}
              {response.filters.availableOnly ? 'Yes' : 'No'}
            </p>
          </div>

          {response.results.length === 0 ? (
            <div className="bg-white border border-[#DCE1E8] rounded-sm p-8 text-center text-xs text-[#737D8A]">
              No permitted catalog titles matched those interpreted constraints. Try broadening your natural-language description.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {response.results.map((book) => (
                <div key={book.id} className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-mono text-[#183B65]">
                        [{book.institutionCodes.join('+')}] {book.callNumber} · {book.shelfLocation}
                      </span>
                      <span className={`font-medium ${book.availableCopies > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'}`}>
                        {book.availableCopies}/{book.totalCopies} available
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#0A1931]">{book.title}</h4>
                    <p className="text-xs text-[#737D8A]">
                      {book.authors} · {book.category} · {book.publicationYear}
                      {book.collegeClass ? ` · ${book.collegeClass}` : ''}
                      {book.degreeType ? ` · ${book.degreeType}` : ''}
                    </p>
                    <p className="text-xs text-[#1E293B] leading-relaxed">{book.summary}</p>
                  </div>
                  <div className="pt-3 border-t border-[#EEF1F5] flex items-center justify-between text-xs">
                    <span className="font-mono text-[#737D8A]">ISBN {book.isbn13}</span>
                    <button
                      onClick={() => handleReserve(book.id)}
                      className="px-3 py-1.5 text-xs font-medium bg-[#183B65] hover:bg-[#0A1931] text-white rounded-sm"
                    >
                      Place Reservation
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const RecommendationsView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const [items, setItems] = useState<RecommendationItem[]>([]);
  const [borrowedCount, setBorrowedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRecommendations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.aiRecommendations();
      setItems(res.recommendations);
      setBorrowedCount(res.borrowedCount);
    } catch (err) {
      setError((err as Error).message || 'Unable to generate academic recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations();
  }, []);

  const handleReserve = async (bookId: number) => {
    setError(null);
    try {
      const res = await api.createReservation(bookId);
      setNotice(`Reservation (${res.reservation.status}) placed for "${res.reservation.bookTitle}".`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const academicFocus =
    user.programme
      ? `${user.programme}${user.semester ? ` (${user.semester})` : ''}`
      : user.collegeClass
        ? `${user.collegeClass}${user.subjectGroup ? ` · ${user.subjectGroup}` : ''}`
        : user.designation || user.department;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DCE1E8] rounded-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0A1931]">
            Academic Recommendations for {user.fullName}
          </h3>
          <p className="text-xs text-[#737D8A] mt-0.5">
            Tailored for [{user.institution}] {user.memberCategory} · {academicFocus} from permitted UCP–PGC holdings ({borrowedCount} prior borrowed titles).
          </p>
        </div>
        <button
          onClick={loadRecommendations}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Generating...' : 'Refresh Recommendations'}
        </button>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-[#C8102E]/30 text-[#C8102E] text-xs px-4 py-2.5 rounded-sm">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-[#DCE1E8] rounded-sm p-5 h-44 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((rec) => (
            <div key={rec.bookId} className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#C8102E]">
                    {rec.institutionCodes?.length ? `[${rec.institutionCodes.join('+')}] ` : ''}
                    {rec.matchBasis}
                  </span>
                  <span className={`font-medium ${rec.availableCopies > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'}`}>
                    {rec.availableCopies}/{rec.totalCopies} available
                  </span>
                </div>
                <h4 className="text-base font-semibold text-[#0A1931]">{rec.title}</h4>
                <p className="text-xs text-[#737D8A]">
                  {rec.authors} · {rec.category} · <span className="font-mono">{rec.callNumber}</span>
                </p>
                <p className="text-xs text-[#1E293B] leading-relaxed pt-1">{rec.explanation}</p>
              </div>
              <div className="pt-3 border-t border-[#EEF1F5] flex justify-end">
                <button
                  onClick={() => handleReserve(rec.bookId)}
                  className="px-3 py-1.5 text-xs font-medium bg-[#183B65] hover:bg-[#0A1931] text-white rounded-sm"
                >
                  Place Hold
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
