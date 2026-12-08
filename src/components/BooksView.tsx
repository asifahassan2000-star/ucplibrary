import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Edit2, Plus, Search, X } from 'lucide-react';
import { api, formatMoney, isStaffRole } from '../services/api';
import { paisaToInputString, parsePkrToPaisa } from '../utils/currency';
import type { BookWithAvailability, CopyCondition, CopyStatus, UserRecord } from '../types/library';

export const BooksView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canEdit = isStaffRole(user.role);
  const [books, setBooks] = useState<BookWithAvailability[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'out'>('all');
  const [showArchived, setShowArchived] = useState(false);

  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingBook, setEditingBook] = useState<BookWithAvailability | null>(null);

  const [formState, setFormState] = useState({
    isbn13: '',
    title: '',
    authors: '',
    publisher: '',
    publicationYear: 2024,
    edition: '1st Edition',
    category: 'Computer Science',
    callNumber: '',
    shelfLocation: 'Wing A · Rack CS-01',
    replacementCostPkr: '3500.00',
    summary: '',
    initialCopies: 2,
    branch: 'Central Library – Main Hall',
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
      const res = await api.books(includeArch);
      setBooks(res.books);
      if (selectedBookId) {
        const stillThere = res.books.find((b) => b.id === selectedBookId);
        if (!stillThere) setSelectedBookId(res.books[0]?.id ?? null);
      } else if (res.books.length > 0) {
        setSelectedBookId(res.books[0].id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooks(showArchived);
  }, [showArchived]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(books.map((b) => b.category))).sort()],
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (availabilityFilter === 'available' && b.availableCopies === 0) return false;
      if (availabilityFilter === 'out' && b.availableCopies > 0) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.authors.toLowerCase().includes(q) ||
        b.isbn13.toLowerCase().includes(q) ||
        b.shelfLocation.toLowerCase().includes(q) ||
        b.callNumber.toLowerCase().includes(q)
      );
    });
  }, [books, query, categoryFilter, availabilityFilter]);

  const selectedBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? filteredBooks[0] ?? null,
    [books, selectedBookId, filteredBooks]
  );

  const openCreateModal = () => {
    setEditingBook(null);
    setFormState({
      isbn13: '',
      title: '',
      authors: '',
      publisher: '',
      publicationYear: new Date().getFullYear(),
      edition: '1st Edition',
      category: 'Computer Science',
      callNumber: '',
      shelfLocation: 'Wing A · New Acquisitions',
      replacementCostPkr: '3500.00',
      summary: '',
      initialCopies: 2,
      branch: 'Central Library – Main Hall',
    });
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
      category: book.category,
      callNumber: book.callNumber,
      shelfLocation: book.shelfLocation,
      replacementCostPkr: paisaToInputString(book.replacementCostPaisa),
      summary: book.summary,
      initialCopies: 1,
      branch: 'Central Library – Main Hall',
    });
    setModalMode('edit');
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const replacementCostPaisa = parsePkrToPaisa(formState.replacementCostPkr);
      if (modalMode === 'create') {
        const res = await api.createBook({ ...formState, replacementCostPaisa });
        setSelectedBookId(res.book.id);
        setNotice(`Added "${res.book.title}" to the UCP Bahawalpur Campus catalogue.`);
      } else if (modalMode === 'edit' && editingBook) {
        const res = await api.updateBook(editingBook.id, { ...formState, replacementCostPaisa });
        setSelectedBookId(res.book.id);
        setNotice(`Updated bibliographic details for "${res.book.title}".`);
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

  return (
    <div className="space-y-5">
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

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, ISBN, author, shelf..."
              aria-label="Search books"
              className="pl-9 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B] w-64 focus:outline-none focus:border-[#183B65]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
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
              <p className="text-sm font-medium text-[#0A1931]">No matching books found</p>
              <p className="text-xs text-[#737D8A]">Adjust your search terms or category filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                    <th className="py-2.5 px-3.5">Book Title &amp; Author</th>
                    <th className="py-2.5 px-3.5">ISBN</th>
                    <th className="py-2.5 px-3.5">Publisher &amp; Ed.</th>
                    <th className="py-2.5 px-3.5">Category</th>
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
                        <td className="py-3 px-3.5 max-w-[210px]">
                          <p className="font-semibold text-[#0A1931] truncate">
                            {book.title} {book.archived ? '(Archived)' : ''}
                          </p>
                          <p className="text-[#737D8A] truncate">{book.authors}</p>
                        </td>
                        <td className="py-3 px-3.5 font-mono text-[#737D8A] whitespace-nowrap">{book.isbn13}</td>
                        <td className="py-3 px-3.5 text-[#1E293B] max-w-[145px]">
                          <p className="truncate">{book.publisher}</p>
                          <p className="text-[#737D8A] font-mono text-[11px]">
                            {book.edition} · {book.publicationYear}
                          </p>
                        </td>
                        <td className="py-3 px-3.5 text-[#1E293B] whitespace-nowrap">{book.category}</td>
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
              <div className="border-b border-[#EEF1F5] pb-4 space-y-1.5">
                <p className="text-xs font-mono text-[#183B65]">
                  ISBN {selectedBook.isbn13} · {selectedBook.callNumber}
                </p>
                <h3 className="text-base font-bold text-[#0A1931]">{selectedBook.title}</h3>
                <p className="text-xs text-[#737D8A]">
                  {selectedBook.authors} · {selectedBook.publisher}, {selectedBook.publicationYear} ({selectedBook.edition})
                </p>
                <p className="text-xs text-[#1E293B]">
                  Shelf Location: <span className="font-medium">{selectedBook.shelfLocation}</span>
                </p>
                <p className="text-xs text-[#1E293B] leading-relaxed pt-1">{selectedBook.summary}</p>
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

      {/* Add/Edit Book Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-[#0A1931]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE1E8] rounded-sm w-full max-w-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F5] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A1931]">
                {modalMode === 'create' ? 'Add New Book to Catalogue' : 'Edit Book Record'}
              </h3>
              <button onClick={() => setModalMode(null)} aria-label="Close modal" className="p-1 text-[#737D8A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBook} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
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
                  <label className="block font-medium text-[#1E293B] mb-1">Category</label>
                  <input
                    required
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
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
                    <label className="block font-medium text-[#1E293B] mb-1">Initial Physical Copies</label>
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
              <div>
                <label className="block font-medium text-[#1E293B] mb-1">Summary</label>
                <textarea
                  rows={3}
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

      {/* Inventory Filter Bar */}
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

      {/* Physical Inventory Ledger */}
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
                  <th className="py-2.5 px-4">Call Number</th>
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
                    <td className="py-3 px-4 font-mono text-[#737D8A] whitespace-nowrap">{copy.callNumber}</td>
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
