import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Edit2, Plus, Search, X } from 'lucide-react';
import { api, formatMoney, formatShortDate, isStaffRole } from '../services/api';
import { paisaToInputString, parsePkrToPaisa } from '../utils/currency';
import type {
  AcademicConfig,
  BookWithAvailability,
  CollegeClass,
  CopyCondition,
  CopyStatus,
  DegreeType,
  EnrichedLoan,
  InstitutionCode,
  UserRecord,
} from '../types/library';
import { SearchableProgrammeSelect } from './SignUpView';

export type CollectionMode =
  | 'all'
  | 'ucp-undergrad'
  | 'ucp-adp'
  | 'ucp-programme'
  | 'ucp-general-research'
  | 'ucp-faculty'
  | 'pgc-first-year'
  | 'pgc-second-year'
  | 'pgc-inventory';

const COLLECTION_BANNER: Record<CollectionMode, { title: string; subtitle: string }> = {
  all: {
    title: 'Unified UCP–PGC Book Catalogue',
    subtitle: 'All active bibliographic records across University of Central Punjab and Punjab Group of Colleges.',
  },
  'ucp-undergrad': {
    title: 'UCP Undergraduate Book Collection',
    subtitle: 'Textbooks and reference titles curated for UCP Bahawalpur Campus Undergraduate degree programmes.',
  },
  'ucp-adp': {
    title: 'UCP Associate Degree (ADP / ADS) Collection',
    subtitle: 'Curated holdings supporting Associate Degree programmes in Computing, AI, Data Science, Business, and Sciences.',
  },
  'ucp-programme': {
    title: 'UCP Programme-Based Book Catalogue',
    subtitle: 'Select an official UCP Undergraduate or Associate Degree programme to inspect linked texts and availability.',
  },
  'ucp-general-research': {
    title: 'General Academic & Research Reference Collection',
    subtitle: 'Cross-disciplinary General Academic holdings and Research & Reference works open to eligible patrons.',
  },
  'ucp-faculty': {
    title: 'Faculty Reference Collection',
    subtitle: 'Specialized scholarly texts and reference manuals dedicated to UCP and PGC Faculty Members.',
  },
  'pgc-first-year': {
    title: 'PGC First Year Book Collection',
    subtitle: 'Intermediate Part-I (F.Sc, ICS, I.Com, FA) textbooks, practical manuals, and syllabus guides.',
  },
  'pgc-second-year': {
    title: 'PGC Second Year Book Collection',
    subtitle: 'Intermediate Part-II (F.Sc, ICS, I.Com, FA) textbooks, examination guides, and reference volumes.',
  },
  'pgc-inventory': {
    title: 'PGC College Library Inventory & Circulation',
    subtitle: 'College book inventory, subject categories, targeted college book search, and PGC issue/return records.',
  },
};

export const BooksView: React.FC<{ user: UserRecord; collectionMode?: CollectionMode }> = ({
  user,
  collectionMode = 'all',
}) => {
  const canEdit = isStaffRole(user.role);
  const [books, setBooks] = useState<BookWithAvailability[]>([]);
  const [academicConfig, setAcademicConfig] = useState<AcademicConfig | null>(null);
  const [loans, setLoans] = useState<EnrichedLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [programmeFilterId, setProgrammeFilterId] = useState<string>('all');
  const [pgcTab, setPgcTab] = useState<'inventory' | 'categories' | 'search' | 'circulation'>('inventory');
  const [pgcClassFilter, setPgcClassFilter] = useState<'All' | CollegeClass>('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'out'>('all');
  const [showArchived, setShowArchived] = useState(false);

  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingBook, setEditingBook] = useState<BookWithAvailability | null>(null);
  const [progTagSearch, setProgTagSearch] = useState('');

  const [formState, setFormState] = useState({
    isbn13: '',
    title: '',
    authors: '',
    publisher: '',
    publicationYear: 2025,
    edition: '1st Edition',
    subject: 'Computer Science',
    category: 'Computer Science',
    callNumber: '',
    shelfLocation: 'Wing A · Rack CS-01',
    replacementCostPkr: '3500.00',
    summary: '',
    initialCopies: 2,
    branch: 'Central Library – Main Hall',
    institutionCodes: ['UCP'] as InstitutionCode[],
    collegeClass: '' as '' | CollegeClass,
    degreeType: 'Undergraduate' as '' | DegreeType,
    programmeIds: [] as string[],
    isGeneral: false,
    isFacultyReference: false,
    isResearchReference: false,
  });

  const [copyForm, setCopyForm] = useState<{
    branch: string;
    shelfLocation: string;
    condition: CopyCondition;
  }>({
    branch: 'Central Library – Main Hall',
    shelfLocation: 'Wing A · Rack CS-01',
    condition: 'New',
  });

  const loadBooks = async (includeArch = showArchived) => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, cfgRes, lRes] = await Promise.all([
        api.books(includeArch),
        api.academicConfig(),
        collectionMode === 'pgc-inventory' ? api.loans() : Promise.resolve({ loans: [] as EnrichedLoan[] }),
      ]);
      setBooks(bRes.books);
      setAcademicConfig(cfgRes.academicConfig);
      setLoans(lRes.loans);
      if (selectedBookId) {
        const stillThere = bRes.books.find((b) => b.id === selectedBookId);
        if (!stillThere) setSelectedBookId(bRes.books[0]?.id ?? null);
      } else if (bRes.books.length > 0) {
        setSelectedBookId(bRes.books[0].id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooks(showArchived);
  }, [showArchived, collectionMode]);

  useEffect(() => {
    setQuery('');
    setCategoryFilter('All');
    setProgrammeFilterId('all');
    setPgcClassFilter('All');
  }, [collectionMode]);

  const modeFilteredBooks = useMemo(() => {
    return books.filter((b) => {
      if (collectionMode === 'ucp-undergrad') {
        return b.institutionCodes.includes('UCP') && (b.degreeType === 'Undergraduate' || !b.collegeClass);
      }
      if (collectionMode === 'ucp-adp') {
        return (
          b.institutionCodes.includes('UCP') &&
          (b.degreeType === 'Associate Degree' || b.programmeIds.some((pid) => pid.startsWith('adp-') || pid.startsWith('ads-')))
        );
      }
      if (collectionMode === 'ucp-programme') {
        if (!b.institutionCodes.includes('UCP')) return false;
        if (programmeFilterId !== 'all') {
          return b.programmeIds.includes(programmeFilterId);
        }
        return b.programmeIds.length > 0;
      }
      if (collectionMode === 'ucp-general-research') {
        return Boolean(b.isGeneral || b.isResearchReference);
      }
      if (collectionMode === 'ucp-faculty') {
        return Boolean(b.isFacultyReference);
      }
      if (collectionMode === 'pgc-first-year') {
        return b.institutionCodes.includes('PGC') && b.collegeClass === 'First Year';
      }
      if (collectionMode === 'pgc-second-year') {
        return b.institutionCodes.includes('PGC') && b.collegeClass === 'Second Year';
      }
      if (collectionMode === 'pgc-inventory') {
        if (!b.institutionCodes.includes('PGC') && !b.collegeClass) return false;
        if (pgcClassFilter !== 'All' && b.collegeClass !== pgcClassFilter) return false;
        return true;
      }
      return true;
    });
  }, [books, collectionMode, programmeFilterId, pgcClassFilter]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(modeFilteredBooks.map((b) => b.category))).sort()],
    [modeFilteredBooks]
  );

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modeFilteredBooks.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (availabilityFilter === 'available' && b.availableCopies === 0) return false;
      if (availabilityFilter === 'out' && b.availableCopies > 0) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.authors.toLowerCase().includes(q) ||
        b.isbn13.toLowerCase().includes(q) ||
        (b.subject || '').toLowerCase().includes(q) ||
        b.shelfLocation.toLowerCase().includes(q) ||
        b.callNumber.toLowerCase().includes(q) ||
        b.programmeNames.some((pn) => pn.toLowerCase().includes(q))
      );
    });
  }, [modeFilteredBooks, query, categoryFilter, availabilityFilter]);

  const selectedBook = useMemo(
    () => filteredBooks.find((b) => b.id === selectedBookId) ?? filteredBooks[0] ?? null,
    [filteredBooks, selectedBookId]
  );

  const pgcCategories = useMemo(() => {
    const map = new Map<string, { subject: string; classLabel: string; titles: number; copies: number; available: number }>();
    for (const b of modeFilteredBooks) {
      const key = `${b.subject || b.category}__${b.collegeClass || 'General PGC'}`;
      const curr = map.get(key) ?? {
        subject: b.subject || b.category,
        classLabel: b.collegeClass || 'General PGC',
        titles: 0,
        copies: 0,
        available: 0,
      };
      curr.titles += 1;
      curr.copies += b.totalCopies;
      curr.available += b.availableCopies;
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.classLabel.localeCompare(b.classLabel));
  }, [modeFilteredBooks]);

  const pgcLoans = useMemo(
    () =>
      loans.filter(
        (l) => l.memberInstitution === 'PGC' || l.bookInstitutionCodes.includes('PGC') || Boolean(l.bookCollegeClass)
      ),
    [loans]
  );

  const openCreateModal = () => {
    setEditingBook(null);
    const defaultInst: InstitutionCode[] =
      collectionMode.startsWith('pgc-') ? ['PGC'] : ['UCP'];
    const defaultClass: '' | CollegeClass =
      collectionMode === 'pgc-first-year'
        ? 'First Year'
        : collectionMode === 'pgc-second-year'
          ? 'Second Year'
          : '';
    const defaultDegree: '' | DegreeType =
      collectionMode === 'ucp-adp'
        ? 'Associate Degree'
        : collectionMode.startsWith('pgc-')
          ? ''
          : 'Undergraduate';

    setFormState({
      isbn13: '',
      title: '',
      authors: '',
      publisher: '',
      publicationYear: new Date().getFullYear(),
      edition: '1st Edition',
      category: collectionMode.startsWith('pgc-') ? 'Physics' : 'Computer Science',
      subject: collectionMode.startsWith('pgc-') ? 'Physics' : 'Computer Science',
      callNumber: '',
      shelfLocation: defaultClass
        ? `PGC Wing · ${defaultClass} Shelf`
        : 'Wing A · New Acquisitions',
      replacementCostPkr: defaultInst.includes('PGC') && !defaultInst.includes('UCP') ? '1200.00' : '3500.00',
      summary: '',
      initialCopies: 2,
      branch:
        defaultClass === 'First Year'
          ? 'PGC College Library – First Year Wing'
          : defaultClass === 'Second Year'
            ? 'PGC College Library – Second Year Wing'
            : 'Central Library – Main Hall',
      institutionCodes: defaultInst,
      collegeClass: defaultClass,
      degreeType: defaultDegree,
      programmeIds:
        collectionMode === 'ucp-programme' && programmeFilterId !== 'all' ? [programmeFilterId] : [],
      isGeneral: collectionMode === 'ucp-general-research',
      isFacultyReference: collectionMode === 'ucp-faculty',
      isResearchReference: collectionMode === 'ucp-general-research',
    });
    setProgTagSearch('');
    setModalMode('create');
  };

  const openEditModal = (book: BookWithAvailability) => {
    setEditingBook(book);
    setFormState({
      isbn13: book.isbn13,
      title: book.title,
      authors: book.authors,
      publisher: book.publisher,
      publicationYear: book.publicationYear,
      edition: book.edition,
      subject: book.subject || book.category,
      category: book.category,
      callNumber: book.callNumber,
      shelfLocation: book.shelfLocation,
      replacementCostPkr: paisaToInputString(book.replacementCostPaisa),
      summary: book.summary,
      initialCopies: 1,
      branch: book.copies[0]?.branch || 'Central Library – Main Hall',
      institutionCodes: book.institutionCodes.length > 0 ? book.institutionCodes : ['UCP'],
      collegeClass: book.collegeClass || '',
      degreeType: book.degreeType || '',
      programmeIds: book.programmeIds || [],
      isGeneral: Boolean(book.isGeneral),
      isFacultyReference: Boolean(book.isFacultyReference),
      isResearchReference: Boolean(book.isResearchReference),
    });
    setProgTagSearch('');
    setModalMode('edit');
  };

  const toggleInstCode = (code: InstitutionCode) => {
    setFormState((s) => {
      const has = s.institutionCodes.includes(code);
      const next = has ? s.institutionCodes.filter((c) => c !== code) : [...s.institutionCodes, code];
      return { ...s, institutionCodes: next.length > 0 ? next : [code] };
    });
  };

  const toggleProgId = (pid: string) => {
    setFormState((s) => {
      const has = s.programmeIds.includes(pid);
      return {
        ...s,
        programmeIds: has ? s.programmeIds.filter((id) => id !== pid) : [...s.programmeIds, pid],
      };
    });
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const replacementCostPaisa = parsePkrToPaisa(formState.replacementCostPkr);
      const payload = {
        ...formState,
        collegeClass: formState.collegeClass || null,
        degreeType: formState.degreeType || null,
        replacementCostPaisa,
      };
      if (modalMode === 'create') {
        const res = await api.createBook(payload);
        setSelectedBookId(res.book.id);
        setNotice(`Cataloged "${res.book.title}" (${res.book.institutionCodes.join('/')}).`);
      } else if (modalMode === 'edit' && editingBook) {
        const res = await api.updateBook(editingBook.id, payload);
        setSelectedBookId(res.book.id);
        setNotice(`Updated bibliographic details and collection access for "${res.book.title}".`);
      }
      setModalMode(null);
      await loadBooks(showArchived);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleToggleArchive = async (book: BookWithAvailability) => {
    setError(null);
    try {
      await api.updateBook(book.id, { archived: !book.archived });
      setNotice(book.archived ? `Restored "${book.title}" to active catalogue.` : `Archived "${book.title}".`);
      await loadBooks(showArchived);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook) return;
    setError(null);
    try {
      await api.addCopy(selectedBook.id, copyForm);
      setNotice(`Registered a new physical copy for "${selectedBook.title}".`);
      await loadBooks(showArchived);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCopyStatusChange = async (copyId: number, status: CopyStatus) => {
    setError(null);
    try {
      await api.updateCopyStatus(copyId, status);
      setNotice(`Physical copy status updated to ${status}.`);
      await loadBooks(showArchived);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handlePlaceHold = async (bookId: number) => {
    setError(null);
    try {
      const res = await api.createReservation(bookId);
      setNotice(`Reservation (${res.reservation.status}) placed for "${res.reservation.bookTitle}".`);
      await loadBooks(showArchived);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const banner = COLLECTION_BANNER[collectionMode];

  const modalProgrammes = useMemo(() => {
    if (!academicConfig) return [];
    const q = progTagSearch.trim().toLowerCase();
    if (!q) return academicConfig.ucpProgrammes;
    return academicConfig.ucpProgrammes.filter((p) => p.name.toLowerCase().includes(q));
  }, [academicConfig, progTagSearch]);

  return (
    <div className="space-y-5">
      {/* Collection Context Banner */}
      <div className="bg-white border border-[#DCE1E8] rounded-sm px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#0A1931]">{banner.title}</h2>
          <p className="text-xs text-[#737D8A] mt-0.5">{banner.subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#183B65]">
          <span>{filteredBooks.length} Titles</span>
          <span>·</span>
          <span>{filteredBooks.reduce((s, b) => s + b.availableCopies, 0)} Available</span>
          <span>/</span>
          <span>{filteredBooks.reduce((s, b) => s + b.totalCopies, 0)} Total Copies</span>
        </div>
      </div>

      {/* PGC College Inventory Sub-Navigation */}
      {collectionMode === 'pgc-inventory' && (
        <div className="bg-white border border-[#DCE1E8] rounded-sm p-2 flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              ['inventory', 'College Book Inventory'],
              ['categories', 'College Book Categories'],
              ['search', 'College Book Search'],
              ['circulation', 'College Issue & Return Records'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPgcTab(id)}
              className={`px-3.5 py-1.5 rounded-xs font-medium transition-colors ${
                pgcTab === id ? 'bg-[#0A1931] text-white' : 'text-[#737D8A] hover:text-[#0A1931] hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-sm flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div className="bg-[#C8102E]/5 border border-[#C8102E]/30 text-[#9B0C23] text-xs px-4 py-2.5 rounded-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline">Dismiss</button>
        </div>
      )}

      {collectionMode === 'pgc-inventory' && pgcTab === 'categories' ? (
        <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
            <h3 className="text-sm font-semibold text-[#0A1931]">PGC Subject &amp; Class Breakdown</h3>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                <th className="py-2.5 px-4">Subject</th>
                <th className="py-2.5 px-4">College Class</th>
                <th className="py-2.5 px-4 text-right">Titles</th>
                <th className="py-2.5 px-4 text-right">Available / Total Copies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F5]">
              {pgcCategories.map((c) => (
                <tr key={`${c.subject}-${c.classLabel}`} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 px-4 font-semibold text-[#0A1931]">{c.subject}</td>
                  <td className="py-3 px-4 text-[#183B65]">{c.classLabel}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{c.titles}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#16A34A]">
                    {c.available} / {c.copies}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : collectionMode === 'pgc-inventory' && pgcTab === 'circulation' ? (
        <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
            <h3 className="text-sm font-semibold text-[#0A1931]">PGC College Issue &amp; Return Records</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Barcode</th>
                  <th className="py-2.5 px-4">Book Title</th>
                  <th className="py-2.5 px-4">Class</th>
                  <th className="py-2.5 px-4">PGC Member</th>
                  <th className="py-2.5 px-4">Issued</th>
                  <th className="py-2.5 px-4">Due / Returned</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5]">
                {pgcLoans.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#737D8A]">
                      No PGC college issue or return records recorded yet.
                    </td>
                  </tr>
                ) : (
                  pgcLoans.map((l) => (
                    <tr key={l.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono text-[#0A1931] whitespace-nowrap">{l.barcode}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0A1931]">{l.bookTitle}</td>
                      <td className="py-2.5 px-4 text-[#183B65]">{l.bookCollegeClass || 'PGC'}</td>
                      <td className="py-2.5 px-4 text-[#1E293B]">
                        {l.memberName} ({l.memberCategory})
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#737D8A]">{formatShortDate(l.issuedAt)}</td>
                      <td className="py-2.5 px-4 font-mono text-[#1E293B]">
                        {l.returnedAt ? formatShortDate(l.returnedAt) : formatShortDate(l.dueAt)}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-medium ${
                          l.status === 'Overdue'
                            ? 'text-[#C8102E]'
                            : l.status === 'Returned'
                              ? 'text-[#16A34A]'
                              : 'text-[#183B65]'
                        }`}
                      >
                        {l.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          {/* Search & Filter Toolbar */}
          <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative">
                <Search className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title, subject, ISBN, author, shelf..."
                  aria-label="Search books"
                  className="pl-9 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B] w-64 focus:outline-none focus:border-[#183B65]"
                />
              </div>

              {collectionMode === 'ucp-programme' && academicConfig && (
                <div className="w-64">
                  <SearchableProgrammeSelect
                    id="catalogue-prog-filter"
                    programmes={[
                      { id: 'all', name: 'All UCP Programmes', degreeType: 'Undergraduate', department: '', requiresAcademicYear: false },
                      ...academicConfig.ucpProgrammes,
                    ]}
                    value={
                      programmeFilterId === 'all'
                        ? 'All UCP Programmes'
                        : academicConfig.ucpProgrammes.find((p) => p.id === programmeFilterId)?.name || 'All UCP Programmes'
                    }
                    onChange={(p) => setProgrammeFilterId(p.id)}
                  />
                </div>
              )}

              {collectionMode === 'pgc-inventory' && (
                <select
                  value={pgcClassFilter}
                  onChange={(e) => setPgcClassFilter(e.target.value as 'All' | CollegeClass)}
                  aria-label="Filter by college class"
                  className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B]"
                >
                  <option value="All">All PGC Classes</option>
                  <option value="First Year">First Year</option>
                  <option value="Second Year">Second Year</option>
                </select>
              )}

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B]"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Subjects / Categories' : cat}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-sm">
                {(
                  [
                    ['all', 'All'],
                    ['available', 'Available'],
                    ['out', 'All Issued'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setAvailabilityFilter(key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-xs whitespace-nowrap ${
                      availabilityFilter === key ? 'bg-white text-[#0A1931] shadow-xs' : 'text-[#737D8A] hover:text-[#1E293B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {canEdit && (
                <label className="inline-flex items-center gap-1.5 text-xs text-[#737D8A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                  />
                  Show Archived
                </label>
              )}
            </div>

            {canEdit && (
              <button
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A1931] hover:bg-[#183B65] text-white rounded-sm whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add New Book
              </button>
            )}
          </div>

          {/* Catalogue Table + Book Details Panel */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-8 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
              {loading ? (
                <div className="p-8 text-center text-xs text-[#737D8A]">Loading book catalogue...</div>
              ) : filteredBooks.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-medium text-[#0A1931]">No matching books found in this collection</p>
                  <p className="text-xs text-[#737D8A]">Adjust your search terms or collection filters.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                        <th className="py-2.5 px-3.5">Book Title &amp; Author</th>
                        <th className="py-2.5 px-3.5">Collection / Class</th>
                        <th className="py-2.5 px-3.5">Subject &amp; ISBN</th>
                        <th className="py-2.5 px-3.5">Shelf Location</th>
                        <th className="py-2.5 px-3.5 text-right">Copies (Avail/Total)</th>
                        {canEdit && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF1F5]">
                      {filteredBooks.map((book) => {
                        const isSelected = selectedBook?.id === book.id;
                        return (
                          <tr
                            key={book.id}
                            onClick={() => setSelectedBookId(book.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-[#183B65]/8' : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <td className="py-3 px-3.5 max-w-[220px]">
                              <p className="font-semibold text-[#0A1931] truncate">
                                {book.title} {book.archived ? '(Archived)' : ''}
                              </p>
                              <p className="text-[#737D8A] truncate">{book.authors}</p>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <p className="font-mono font-semibold text-[#183B65]">
                                {book.institutionCodes.join(' + ')}
                                {book.collegeClass ? ` · ${book.collegeClass}` : ''}
                              </p>
                              <p className="text-[11px] text-[#737D8A]">
                                {book.isFacultyReference
                                  ? 'Faculty Ref'
                                  : book.degreeType || (book.isGeneral ? 'General Academic' : book.category)}
                              </p>
                            </td>
                            <td className="py-3 px-3.5 text-[#1E293B] max-w-[160px]">
                              <p className="truncate font-medium">{book.subject || book.category}</p>
                              <p className="text-[#737D8A] font-mono text-[11px]">
                                {book.isbn13} · {book.edition}
                              </p>
                            </td>
                            <td className="py-3 px-3.5 text-[#737D8A] whitespace-nowrap">{book.shelfLocation}</td>
                            <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className={book.availableCopies > 0 ? 'text-[#16A34A] font-semibold' : 'text-[#C8102E] font-semibold'}>
                                {book.availableCopies}
                              </span>
                              <span className="text-[#737D8A]"> / {book.totalCopies}</span>
                            </td>
                            {canEdit && (
                              <td className="py-3 px-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => openEditModal(book)}
                                    aria-label={`Edit ${book.title}`}
                                    title="Edit Book"
                                    className="p-1.5 text-[#183B65] hover:text-[#0A1931] border border-[#DCE1E8] rounded-xs bg-white"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleToggleArchive(book)}
                                    aria-label={book.archived ? `Restore ${book.title}` : `Archive ${book.title}`}
                                    title={book.archived ? 'Restore Book' : 'Archive Book'}
                                    className="p-1.5 text-[#737D8A] hover:text-[#C8102E] border border-[#DCE1E8] rounded-xs bg-white"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Book Details & Individual Copy Tracking */}
            <aside className="xl:col-span-4 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-5">
              {selectedBook ? (
                <>
                  <div className="border-b border-[#EEF1F5] pb-4 space-y-2">
                    <p className="text-xs font-mono text-[#183B65]">
                      ISBN {selectedBook.isbn13} · {selectedBook.callNumber}
                    </p>
                    <h3 className="text-base font-bold text-[#0A1931]">{selectedBook.title}</h3>
                    <p className="text-xs text-[#737D8A]">
                      {selectedBook.authors} · {selectedBook.publisher}, {selectedBook.publicationYear} ({selectedBook.edition})
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-medium pt-0.5">
                      <span className="px-2 py-0.5 bg-[#0A1931] text-white rounded-xs font-mono">
                        {selectedBook.institutionCodes.join(' + ')}
                      </span>
                      {selectedBook.collegeClass && (
                        <span className="px-2 py-0.5 bg-[#183B65]/10 text-[#183B65] border border-[#183B65]/25 rounded-xs">
                          PGC {selectedBook.collegeClass}
                        </span>
                      )}
                      {selectedBook.degreeType && (
                        <span className="px-2 py-0.5 bg-slate-100 text-[#0A1931] rounded-xs">
                          {selectedBook.degreeType}
                        </span>
                      )}
                      {selectedBook.isFacultyReference && (
                        <span className="px-2 py-0.5 bg-[#C8102E]/10 text-[#C8102E] rounded-xs">
                          Faculty Reference
                        </span>
                      )}
                      {selectedBook.isGeneral && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded-xs">
                          General Academic
                        </span>
                      )}
                    </div>
                    {selectedBook.programmeNames.length > 0 && (
                      <p className="text-[11px] text-[#183B65]">
                        Programmes: {selectedBook.programmeNames.join(', ')}
                      </p>
                    )}
                    <p className="text-xs text-[#1E293B]">
                      Shelf Location: <span className="font-medium">{selectedBook.shelfLocation}</span>
                    </p>
                    <p className="text-xs text-[#1E293B] leading-relaxed">{selectedBook.summary}</p>
                    <div className="flex items-center justify-between pt-2 text-xs">
                      <span className="text-[#737D8A]">
                        Replacement Cost:{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#0A1931]">
                          {formatMoney(selectedBook.replacementCostPaisa)}
                        </span>
                      </span>
                      <button
                        onClick={() => handlePlaceHold(selectedBook.id)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#183B65] hover:bg-[#0A1931] text-white rounded-sm"
                      >
                        Reserve Book
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#0A1931]">
                      Physical Copies ({selectedBook.copies.length})
                    </h4>
                    <div className="border border-[#DCE1E8] rounded-sm overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F8FAFC] border-b border-[#DCE1E8] text-[#737D8A]">
                            <th className="py-2 px-3">Barcode</th>
                            <th className="py-2 px-3">Location</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF1F5]">
                          {selectedBook.copies.map((copy) => (
                            <tr key={copy.id}>
                              <td className="py-2 px-3 font-mono text-[#0A1931] whitespace-nowrap">{copy.barcode}</td>
                              <td className="py-2 px-3 text-[#737D8A]">
                                {copy.branch} · {copy.shelfLocation}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {canEdit && copy.status !== 'Loaned' && copy.status !== 'Reserved' ? (
                                  <select
                                    value={copy.status}
                                    onChange={(e) => handleCopyStatusChange(copy.id, e.target.value as CopyStatus)}
                                    aria-label={`Status for ${copy.barcode}`}
                                    className="px-2 py-0.5 text-xs border border-[#CBD5E1] rounded-xs bg-white text-[#1E293B]"
                                  >
                                    <option value="Available">Available</option>
                                    <option value="Maintenance">Maintenance</option>
                                    <option value="Lost">Lost</option>
                                  </select>
                                ) : (
                                  <span
                                    className={`font-medium ${
                                      copy.status === 'Available'
                                        ? 'text-[#16A34A]'
                                        : copy.status === 'Loaned'
                                          ? 'text-[#183B65]'
                                          : copy.status === 'Reserved'
                                            ? 'text-[#D97706]'
                                            : 'text-[#C8102E]'
                                    }`}
                                  >
                                    {copy.status}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {canEdit && (
                    <form onSubmit={handleAddCopy} className="border-t border-[#EEF1F5] pt-4 space-y-3">
                      <p className="text-xs font-semibold text-[#0A1931]">Add Physical Copy</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          value={copyForm.branch}
                          onChange={(e) => setCopyForm((f) => ({ ...f, branch: e.target.value }))}
                          className="px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
                        >
                          <option value="Central Library – Main Hall">Central Library – Main Hall</option>
                          <option value="Computing & Engineering Wing">Computing &amp; Engineering Wing</option>
                          <option value="Management & Law Collection">Management &amp; Law Collection</option>
                          <option value="PGC College Library – First Year Wing">PGC First Year Wing</option>
                          <option value="PGC College Library – Second Year Wing">PGC Second Year Wing</option>
                        </select>
                        <select
                          value={copyForm.condition}
                          onChange={(e) => setCopyForm((f) => ({ ...f, condition: e.target.value as CopyCondition }))}
                          className="px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
                        >
                          <option value="New">Condition: New</option>
                          <option value="Good">Condition: Good</option>
                          <option value="Fair">Condition: Fair</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={copyForm.shelfLocation}
                          onChange={(e) => setCopyForm((f) => ({ ...f, shelfLocation: e.target.value }))}
                          placeholder="Shelf location"
                          className="flex-1 px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65] whitespace-nowrap"
                        >
                          Add Copy
                        </button>
                      </div>
                    </form>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#737D8A]">Select a book record to view full details and physical copy status.</p>
              )}
            </aside>
          </div>
        </>
      )}

      {/* Add/Edit Book Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-[#0A1931]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE1E8] rounded-sm w-full max-w-2xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F5] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A1931]">
                {modalMode === 'create' ? 'Catalog New Book (UCP / PGC)' : 'Edit Bibliographic & Access Settings'}
              </h3>
              <button onClick={() => setModalMode(null)} aria-label="Close modal" className="p-1 text-[#737D8A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBook} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Book Title</label>
                  <input
                    required
                    value={formState.title}
                    onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">ISBN</label>
                  <input
                    required
                    value={formState.isbn13}
                    onChange={(e) => setFormState((s) => ({ ...s, isbn13: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Author(s)</label>
                  <input
                    required
                    value={formState.authors}
                    onChange={(e) => setFormState((s) => ({ ...s, authors: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Publisher</label>
                  <input
                    required
                    value={formState.publisher}
                    onChange={(e) => setFormState((s) => ({ ...s, publisher: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Subject</label>
                  <input
                    required
                    value={formState.subject}
                    onChange={(e) => setFormState((s) => ({ ...s, subject: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Category</label>
                  <input
                    required
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Edition</label>
                  <input
                    required
                    value={formState.edition}
                    onChange={(e) => setFormState((s) => ({ ...s, edition: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Publication Year</label>
                  <input
                    type="number"
                    required
                    value={formState.publicationYear}
                    onChange={(e) => setFormState((s) => ({ ...s, publicationYear: Number(e.target.value) }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Call Number</label>
                  <input
                    required
                    value={formState.callNumber}
                    onChange={(e) => setFormState((s) => ({ ...s, callNumber: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Shelf Location</label>
                  <input
                    required
                    value={formState.shelfLocation}
                    onChange={(e) => setFormState((s) => ({ ...s, shelfLocation: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Replacement Cost (PKR / Rs.)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={formState.replacementCostPkr}
                    onChange={(e) => setFormState((s) => ({ ...s, replacementCostPkr: e.target.value }))}
                    placeholder="e.g. 3500.00"
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                {modalMode === 'create' && (
                  <div>
                    <label className="block font-medium text-[#1E293B] mb-1">Total / Initial Copies</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={formState.initialCopies}
                      onChange={(e) => setFormState((s) => ({ ...s, initialCopies: Number(e.target.value) }))}
                      className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Institutional & Collection Access Configuration */}
              <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-4 space-y-3">
                <p className="font-semibold text-[#0A1931]">Institutional &amp; Academic Collection Access</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="block font-medium text-[#1E293B] mb-1">Authorized Institutions</span>
                    <div className="flex gap-3 pt-1">
                      {(['UCP', 'PGC'] as InstitutionCode[]).map((code) => (
                        <label key={code} className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formState.institutionCodes.includes(code)}
                            onChange={() => toggleInstCode(code)}
                          />
                          <span>{code}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-[#1E293B] mb-1">PGC Class / Year</label>
                    <select
                      value={formState.collegeClass}
                      onChange={(e) => setFormState((s) => ({ ...s, collegeClass: e.target.value as '' | CollegeClass }))}
                      className="w-full px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                    >
                      <option value="">Not College-Specific</option>
                      <option value="First Year">First Year</option>
                      <option value="Second Year">Second Year</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#1E293B] mb-1">UCP Degree Scope</label>
                    <select
                      value={formState.degreeType}
                      onChange={(e) => setFormState((s) => ({ ...s, degreeType: e.target.value as '' | DegreeType }))}
                      className="w-full px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                    >
                      <option value="">General / Non-Degree</option>
                      <option value="Undergraduate">Undergraduate</option>
                      <option value="Associate Degree">Associate Degree</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.isGeneral}
                      onChange={(e) => setFormState((s) => ({ ...s, isGeneral: e.target.checked }))}
                    />
                    <span>General Academic (Open to UCP &amp; PGC Students)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.isFacultyReference}
                      onChange={(e) => setFormState((s) => ({ ...s, isFacultyReference: e.target.checked }))}
                    />
                    <span>Faculty Reference Collection</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.isResearchReference}
                      onChange={(e) => setFormState((s) => ({ ...s, isResearchReference: e.target.checked }))}
                    />
                    <span>Research &amp; Reference</span>
                  </label>
                </div>

                {academicConfig && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#1E293B]">
                        Linked UCP Programmes ({formState.programmeIds.length} selected)
                      </span>
                      <input
                        type="text"
                        value={progTagSearch}
                        onChange={(e) => setProgTagSearch(e.target.value)}
                        placeholder="Filter programmes..."
                        className="px-2 py-1 border border-[#CBD5E1] rounded-xs bg-white w-48"
                      />
                    </div>
                    <div className="max-h-28 overflow-y-auto bg-white border border-[#DCE1E8] rounded-xs p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {modalProgrammes.map((prog) => (
                        <label key={prog.id} className="inline-flex items-center gap-1.5 cursor-pointer truncate">
                          <input
                            type="checkbox"
                            checked={formState.programmeIds.includes(prog.id)}
                            onChange={() => toggleProgId(prog.id)}
                          />
                          <span className="truncate">{prog.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-[#1E293B] mb-1">Summary</label>
                <textarea
                  rows={2}
                  value={formState.summary}
                  onChange={(e) => setFormState((s) => ({ ...s, summary: e.target.value }))}
                  className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#EEF1F5]">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 border border-[#CBD5E1] rounded-sm text-[#1E293B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0A1931] text-white font-medium rounded-sm hover:bg-[#183B65]"
                >
                  {modalMode === 'create' ? 'Save Book' : 'Update Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const BookInventoryView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canEdit = isStaffRole(user.role);
  const [books, setBooks] = useState<BookWithAvailability[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | CopyStatus>('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadInventory = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.books(false);
      setBooks(res.books);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const allCopies = useMemo(
    () =>
      books.flatMap((b) =>
        b.copies.map((c) => ({
          ...c,
          bookTitle: b.title,
          isbn13: b.isbn13,
          category: b.category,
          callNumber: b.callNumber,
          institutionCodes: b.institutionCodes,
        }))
      ),
    [books]
  );

  const branches = useMemo(() => ['All', ...Array.from(new Set(allCopies.map((c) => c.branch)))], [allCopies]);

  const filteredCopies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCopies.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (branchFilter !== 'All' && c.branch !== branchFilter) return false;
      if (!q) return true;
      return (
        c.barcode.toLowerCase().includes(q) ||
        c.bookTitle.toLowerCase().includes(q) ||
        c.shelfLocation.toLowerCase().includes(q) ||
        c.isbn13.toLowerCase().includes(q)
      );
    });
  }, [allCopies, query, statusFilter, branchFilter]);

  const handleStatusChange = async (copyId: number, status: CopyStatus) => {
    setError(null);
    try {
      await api.updateCopyStatus(copyId, status);
      setNotice(`Updated inventory copy status to ${status}.`);
      await loadInventory();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-sm flex justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div className="bg-[#C8102E]/5 border border-[#C8102E]/30 text-[#9B0C23] text-xs px-4 py-2.5 rounded-sm flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline">Dismiss</button>
        </div>
      )}

      <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search barcode, book title, shelf..."
            aria-label="Search physical inventory"
            className="pl-9 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white w-64"
          />
        </div>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          aria-label="Filter by campus wing"
          className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
        >
          {branches.map((br) => (
            <option key={br} value={br}>
              {br === 'All' ? 'All Library Wings' : br}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | CopyStatus)}
          aria-label="Filter by copy status"
          className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
        >
          <option value="All">All Statuses</option>
          <option value="Available">Available</option>
          <option value="Loaned">Loaned</option>
          <option value="Reserved">Reserved</option>
          <option value="Maintenance">Maintenance</option>
          <option value="Lost">Lost</option>
        </select>
        <span className="ml-auto text-xs font-mono tabular-nums text-[#737D8A]">
          {filteredCopies.length} of {allCopies.length} physical copies
        </span>
      </div>

      <div className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#737D8A]">Loading physical copy inventory...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Barcode</th>
                  <th className="py-2.5 px-4">Book Title</th>
                  <th className="py-2.5 px-4">Institution</th>
                  <th className="py-2.5 px-4">Wing &amp; Shelf Location</th>
                  <th className="py-2.5 px-4">Condition</th>
                  <th className="py-2.5 px-4">Acquired</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5]">
                {filteredCopies.map((copy) => (
                  <tr key={copy.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-mono font-medium text-[#0A1931] whitespace-nowrap">{copy.barcode}</td>
                    <td className="py-3 px-4 font-medium text-[#1E293B] max-w-[230px] truncate">{copy.bookTitle}</td>
                    <td className="py-3 px-4 font-mono text-[#183B65]">{copy.institutionCodes.join('+')}</td>
                    <td className="py-3 px-4 text-[#737D8A]">
                      {copy.branch} · {copy.shelfLocation}
                    </td>
                    <td className="py-3 px-4 text-[#1E293B]">{copy.condition}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#737D8A] whitespace-nowrap">{copy.acquiredOn}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {canEdit && copy.status !== 'Loaned' && copy.status !== 'Reserved' ? (
                        <select
                          value={copy.status}
                          onChange={(e) => handleStatusChange(copy.id, e.target.value as CopyStatus)}
                          aria-label={`Copy status for ${copy.barcode}`}
                          className="px-2 py-1 text-xs border border-[#CBD5E1] rounded-xs bg-white"
                        >
                          <option value="Available">Available</option>
                          <option value="Maintenance">Maintenance</option>
                          <option value="Lost">Lost</option>
                        </select>
                      ) : (
                        <span
                          className={`font-medium ${
                            copy.status === 'Available'
                              ? 'text-[#16A34A]'
                              : copy.status === 'Loaned'
                                ? 'text-[#183B65]'
                                : copy.status === 'Reserved'
                                  ? 'text-[#D97706]'
                                  : 'text-[#C8102E]'
                          }`}
                        >
                          {copy.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
