import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api, formatMoney, formatShortDate, isStaffRole } from '../services/api';
import type {
  BookWithAvailability,
  EnrichedFine,
  EnrichedLoan,
  EnrichedReservation,
  LendingPolicy,
  UserRecord,
} from '../types/library';

export const CirculationDeskView: React.FC<{ user: UserRecord; initialMode?: 'issue' | 'return' }> = ({
  user,
  initialMode = 'issue',
}) => {
  const [mode, setMode] = useState<'issue' | 'return'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#DCE1E8] rounded-sm p-2 inline-flex items-center gap-1.5 text-xs">
        <button
          onClick={() => setMode('issue')}
          className={`px-4 py-1.5 rounded-xs font-medium transition-colors ${
            mode === 'issue' ? 'bg-[#0A1931] text-white' : 'text-[#737D8A] hover:text-[#0A1931]'
          }`}
        >
          Issue Books
        </button>
        <button
          onClick={() => setMode('return')}
          className={`px-4 py-1.5 rounded-xs font-medium transition-colors ${
            mode === 'return' ? 'bg-[#0A1931] text-white' : 'text-[#737D8A] hover:text-[#0A1931]'
          }`}
        >
          Return &amp; Renew Books
        </button>
      </div>

      {mode === 'issue' ? <IssueBooksView user={user} /> : <ReturnBooksView user={user} />}
    </div>
  );
};

export const IssueBooksView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canProcessDesk = isStaffRole(user.role);
  const [loans, setLoans] = useState<EnrichedLoan[]>([]);
  const [members, setMembers] = useState<UserRecord[]>([]);
  const [books, setBooks] = useState<BookWithAvailability[]>([]);
  const [fines, setFines] = useState<EnrichedFine[]>([]);
  const [policies, setPolicies] = useState<LendingPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedMemberId, setSelectedMemberId] = useState<number>(0);
  const [selectedCopyId, setSelectedCopyId] = useState<number>(0);
  const [issueDate, setIssueDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState<string>('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lRes, bRes, sRes, mRes, fRes] = await Promise.all([
        api.loans(),
        api.books(false),
        api.settings(),
        api.members(),
        api.fines(),
      ]);
      setLoans(lRes.loans);
      setBooks(bRes.books);
      setPolicies(sRes.policies);
      setMembers(mRes.members);
      setFines(fRes.fines);

      if (!selectedMemberId && mRes.members.length > 0) {
        const defaultPatron = mRes.members.find((m) => m.status === 'Active') ?? mRes.members[0];
        setSelectedMemberId(defaultPatron.id);
      }
      if (!selectedCopyId) {
        const firstCopy = bRes.books.flatMap((b) => b.copies).find((c) => c.status === 'Available');
        if (firstCopy) setSelectedCopyId(firstCopy.id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedMember = members.find((m) => m.id === selectedMemberId) ?? null;
  const memberPolicy = selectedMember ? policies.find((p) => p.role === selectedMember.role) : undefined;
  const memberActiveLoans = selectedMember ? loans.filter((l) => l.memberId === selectedMember.id && !l.returnedAt).length : 0;
  const memberUnpaidPaisa = selectedMember
    ? fines.filter((f) => f.memberId === selectedMember.id).reduce((s, f) => s + f.balancePaisa, 0)
    : 0;

  useEffect(() => {
    if (!memberPolicy) return;
    const base = new Date(issueDate || Date.now());
    const due = new Date(base.getTime() + memberPolicy.loanDurationDays * 86400000);
    setDueDate(due.toISOString().slice(0, 10));
  }, [selectedMemberId, issueDate, memberPolicy]);

  const availableCopies = useMemo(
    () =>
      books.flatMap((b) =>
        b.copies
          .filter((c) => c.status === 'Available' || c.status === 'Reserved')
          .map((c) => ({
            ...c,
            bookTitle: b.title,
            shelfLocation: c.shelfLocation,
            institutionCodes: b.institutionCodes,
            collegeClass: b.collegeClass,
            isFacultyReference: b.isFacultyReference,
          }))
      ),
    [books]
  );

  const selectedCopy = availableCopies.find((c) => c.id === selectedCopyId) ?? null;

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await api.issueLoan(selectedMemberId, selectedCopyId, dueDate);
      setNotice(`Issued "${res.loan.bookTitle}" (${res.loan.barcode}) to ${res.loan.memberName}. Due ${formatShortDate(res.loan.dueAt)}.`);
      setSelectedCopyId(0);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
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

      {canProcessDesk ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Issue Form */}
          <section className="lg:col-span-8 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
            <div className="border-b border-[#EEF1F5] pb-3">
              <h3 className="text-sm font-semibold text-[#0A1931]">Issue Book to UCP or PGC Member</h3>
              <p className="text-xs text-[#737D8A]">
                Verifies institutional eligibility, PGC class policies, copy availability, and lending quotas.
              </p>
            </div>

            <form onSubmit={handleIssue} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Member Selection</label>
                  <select
                    required
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        [{m.institution}] {m.universityCode} · {m.fullName} ({m.memberCategory})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Physical Copy Barcode</label>
                  <select
                    required
                    value={selectedCopyId}
                    onChange={(e) => setSelectedCopyId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white"
                  >
                    <option value={0}>Select an available physical copy...</option>
                    {availableCopies.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.institutionCodes.join('+')}{c.collegeClass ? ` · ${c.collegeClass}` : ''}] {c.barcode} · {c.bookTitle} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Issue Date</label>
                  <input
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm font-mono bg-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Due Date (Configurable Policy)</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm font-mono bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[#EEF1F5]">
                <button
                  type="submit"
                  disabled={!selectedCopyId || !selectedMemberId}
                  className="px-5 py-2 bg-[#0A1931] hover:bg-[#183B65] disabled:opacity-50 text-white font-medium rounded-sm"
                >
                  Confirm &amp; Issue Book
                </button>
              </div>
            </form>
          </section>

          {/* Pre-Issue Verification Panel */}
          <aside className="lg:col-span-4 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-[#0A1931] border-b border-[#EEF1F5] pb-3">
              Eligibility &amp; Policy Verification
            </h3>
            {selectedMember && (
              <div className="space-y-2">
                <p className="font-semibold text-[#0A1931]">{selectedMember.fullName}</p>
                <p className="text-[#183B65] font-medium">
                  {selectedMember.institution} · {selectedMember.memberCategory}
                </p>
                <p className="text-[#737D8A]">
                  {selectedMember.programme || selectedMember.collegeClass || selectedMember.designation || selectedMember.department} · {selectedMember.registrationNumber}
                </p>
                <div className="bg-[#F8FAFC] border border-[#DCE1E8] rounded-sm p-3 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#737D8A]">Account Status</span>
                    <span className={selectedMember.status === 'Active' ? 'text-[#16A34A] font-semibold' : 'text-[#C8102E] font-semibold'}>
                      {selectedMember.status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#737D8A]">Active Loans / Quota</span>
                    <span className="font-mono tabular-nums text-[#0A1931]">
                      {memberActiveLoans} / {memberPolicy?.maxActiveLoans ?? 5}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#737D8A]">Outstanding Fines</span>
                    <span className={`font-mono tabular-nums ${memberUnpaidPaisa > 0 ? 'text-[#C8102E]' : 'text-[#16A34A]'}`}>
                      {formatMoney(memberUnpaidPaisa)}
                    </span>
                  </div>
                  {memberPolicy && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[#737D8A]">Fine Block Limit</span>
                        <span className="font-mono tabular-nums text-[#0A1931]">
                          {formatMoney(memberPolicy.maxUnpaidFinePaisa)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#737D8A]">Applicable Fine Rate</span>
                        <span className="font-mono tabular-nums text-[#183B65]">
                          {formatMoney(memberPolicy.dailyFinePaisa)}/day ({memberPolicy.gracePeriodDays}d grace)
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {selectedCopy && (
              <div className="border-t border-[#EEF1F5] pt-3 space-y-1">
                <p className="font-semibold text-[#0A1931]">Selected Copy Verification</p>
                <p className="font-mono text-[#183B65]">
                  {selectedCopy.barcode} · {selectedCopy.institutionCodes.join('+')}
                  {selectedCopy.collegeClass ? ` (${selectedCopy.collegeClass})` : ''}
                </p>
                <p className="text-[#1E293B]">{selectedCopy.bookTitle}</p>
                <p className="text-[#737D8A]">
                  {selectedCopy.branch} · {selectedCopy.shelfLocation}
                </p>
                <p className="font-medium text-[#16A34A]">Status: {selectedCopy.status}</p>
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE1E8] rounded-sm p-5 text-xs text-[#737D8A]">
          To borrow a physical book at UCP–PGC Library Services Portal, present your library card at the Circulation Desk. Below are your active loans.
        </div>
      )}

      {/* Recent Issued Ledger */}
      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
          <h3 className="text-sm font-semibold text-[#0A1931]">Recent Issued Loans</h3>
        </div>
        {loading ? (
          <div className="p-8 text-center text-xs text-[#737D8A]">Loading loan records...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Barcode</th>
                  <th className="py-2.5 px-4">Book Title</th>
                  <th className="py-2.5 px-4">Member &amp; Institution</th>
                  <th className="py-2.5 px-4">Issue Date</th>
                  <th className="py-2.5 px-4">Due Date</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5]">
                {loans.slice(0, 12).map((loan) => (
                  <tr key={loan.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-[#0A1931] whitespace-nowrap">{loan.barcode}</td>
                    <td className="py-2.5 px-4 font-medium text-[#0A1931]">{loan.bookTitle}</td>
                    <td className="py-2.5 px-4 text-[#1E293B]">
                      <span className="font-mono text-[#183B65]">[{loan.memberInstitution}]</span> {loan.memberName} ({loan.registrationNumber})
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#737D8A]">{formatShortDate(loan.issuedAt)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#1E293B]">{formatShortDate(loan.dueAt)}</td>
                    <td
                      className={`py-2.5 px-4 font-medium ${
                        loan.status === 'Overdue'
                          ? 'text-[#C8102E]'
                          : loan.status === 'Returned'
                            ? 'text-[#16A34A]'
                            : 'text-[#183B65]'
                      }`}
                    >
                      {loan.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export const ReturnBooksView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canProcessDesk = isStaffRole(user.role);
  const [loans, setLoans] = useState<EnrichedLoan[]>([]);
  const [policies, setPolicies] = useState<LendingPolicy[]>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'open' | 'overdue' | 'returned'>('open');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lRes, sRes] = await Promise.all([api.loans(), api.settings()]);
      setLoans(lRes.loans);
      setPolicies(sRes.policies);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loans.filter((l) => {
      if (tab === 'open' && l.returnedAt) return false;
      if (tab === 'overdue' && !l.isOverdue) return false;
      if (tab === 'returned' && !l.returnedAt) return false;
      if (!q) return true;
      return (
        l.barcode.toLowerCase().includes(q) ||
        l.bookTitle.toLowerCase().includes(q) ||
        l.memberName.toLowerCase().includes(q) ||
        l.registrationNumber.toLowerCase().includes(q)
      );
    });
  }, [loans, tab, query]);

  const estimateOverdueFine = (loan: EnrichedLoan): { paisa: number; ratePaisa: number; graceDays: number } => {
    const pol = policies.find((p) => p.role === loan.memberRole);
    if (!pol) return { paisa: 0, ratePaisa: 0, graceDays: 0 };
    if (!loan.isOverdue) return { paisa: 0, ratePaisa: pol.dailyFinePaisa, graceDays: pol.gracePeriodDays };
    const chargeable = Math.max(0, loan.overdueDays - pol.gracePeriodDays);
    return {
      paisa: chargeable * pol.dailyFinePaisa,
      ratePaisa: pol.dailyFinePaisa,
      graceDays: pol.gracePeriodDays,
    };
  };

  const handleReturn = async (loanId: number) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.returnLoan(loanId);
      const fineText = res.fineCreated
        ? ` Automatic overdue fine assessed: ${formatMoney(res.fineCreated.assessedPaisa)}.`
        : '';
      const holdText = res.reservedForMember ? ` Assigned to reservation for ${res.reservedForMember}.` : '';
      setNotice(`Processed return for "${res.loan.bookTitle}" (${res.loan.barcode}).${fineText}${holdText}`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRenew = async (loanId: number) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.renewLoan(loanId);
      setNotice(`Renewed "${res.loan.bookTitle}" until ${formatShortDate(res.loan.dueAt)}.`);
      await loadData();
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

      <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Scan barcode or search member / book..."
            aria-label="Search active loans for return"
            className="pl-9 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white w-72"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-sm">
          {(
            [
              ['open', 'Active Loans'],
              ['overdue', 'Overdue'],
              ['returned', 'Returned History'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1 text-xs font-medium rounded-xs ${
                tab === id ? 'bg-white text-[#0A1931] shadow-xs' : 'text-[#737D8A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#737D8A]">Loading circulation records...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#737D8A]">No loans match the selected filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Barcode</th>
                  <th className="py-2.5 px-4">Book Title</th>
                  <th className="py-2.5 px-4">Member &amp; Institution</th>
                  <th className="py-2.5 px-4">Issue Date</th>
                  <th className="py-2.5 px-4">Due Date</th>
                  <th className="py-2.5 px-4">Return / Overdue</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5]">
                {filtered.map((loan) => {
                  const est = estimateOverdueFine(loan);
                  return (
                    <tr key={loan.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-mono text-[#0A1931] whitespace-nowrap">{loan.barcode}</td>
                      <td className="py-3 px-4 font-medium text-[#0A1931] max-w-[200px] truncate">{loan.bookTitle}</td>
                      <td className="py-3 px-4 text-[#1E293B]">
                        <p>
                          <span className="font-mono text-[#183B65]">[{loan.memberInstitution}]</span> {loan.memberName}
                        </p>
                        <p className="font-mono text-[11px] text-[#737D8A]">
                          {loan.memberCategory} · {loan.registrationNumber}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#737D8A] whitespace-nowrap">
                        {formatShortDate(loan.issuedAt)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#1E293B] whitespace-nowrap">
                        {formatShortDate(loan.dueAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {loan.returnedAt ? (
                          <span className="font-mono text-[#16A34A]">{formatShortDate(loan.returnedAt)}</span>
                        ) : loan.isOverdue ? (
                          <div>
                            <span className="font-medium text-[#C8102E]">
                              {loan.overdueDays}d overdue {est.paisa > 0 ? `· Fine: ${formatMoney(est.paisa)}` : '(within grace)'}
                            </span>
                            <p className="text-[11px] font-mono text-[#737D8A]">
                              Rate: {formatMoney(est.ratePaisa)}/day ({est.graceDays}d grace)
                            </p>
                          </div>
                        ) : (
                          <span className="text-[#183B65] font-medium">On Time</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {!loan.returnedAt ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => handleRenew(loan.id)}
                              className="px-2.5 py-1 border border-[#CBD5E1] rounded-xs text-[#1E293B] hover:bg-slate-50"
                            >
                              Renew
                            </button>
                            {canProcessDesk && (
                              <button
                                onClick={() => handleReturn(loan.id)}
                                className="px-3 py-1 bg-[#0A1931] text-white rounded-xs hover:bg-[#183B65]"
                              >
                                Process Return
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#737D8A]">Completed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export const ReservationsView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canManage = isStaffRole(user.role);
  const [reservations, setReservations] = useState<EnrichedReservation[]>([]);
  const [books, setBooks] = useState<BookWithAvailability[]>([]);
  const [members, setMembers] = useState<UserRecord[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<number>(0);
  const [selectedMemberId, setSelectedMemberId] = useState<number>(user.id);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = async () => {
    setError(null);
    try {
      const [rRes, bRes, mRes] = await Promise.all([api.reservations(), api.books(false), api.members()]);
      setReservations(rRes.reservations);
      setBooks(bRes.books);
      setMembers(mRes.members);
      if (!selectedBookId && bRes.books.length > 0) setSelectedBookId(bRes.books[0].id);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createReservation(selectedBookId, canManage ? selectedMemberId : undefined);
      setNotice(`Hold created (${res.reservation.status}) for "${res.reservation.bookTitle}".`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCancel = async (id: number) => {
    setError(null);
    try {
      await api.cancelReservation(id);
      setNotice('Reservation cancelled and copy released.');
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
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

      <section className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#0A1931]">Place Book Reservation</h3>
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end text-xs">
          <div className={canManage ? 'md:col-span-5' : 'md:col-span-9'}>
            <label className="block font-medium text-[#1E293B] mb-1">Book Title</label>
            <select
              value={selectedBookId}
              onChange={(e) => setSelectedBookId(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  [{b.institutionCodes.join('+')}] {b.title} ({b.availableCopies}/{b.totalCopies} available)
                </option>
              ))}
            </select>
          </div>
          {canManage && (
            <div className="md:col-span-4">
              <label className="block font-medium text-[#1E293B] mb-1">Member</label>
              <select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.institution}] {m.universityCode} · {m.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="md:col-span-3">
            <button
              type="submit"
              className="w-full py-2 px-4 bg-[#0A1931] hover:bg-[#183B65] text-white font-medium rounded-sm"
            >
              Place Reservation
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
          <h3 className="text-sm font-semibold text-[#0A1931]">Active Reservation Queue</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                <th className="py-2.5 px-4">Book Title</th>
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-4">Assigned Barcode</th>
                <th className="py-2.5 px-4">Requested Date</th>
                <th className="py-2.5 px-4">Hold Expiry</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F5]">
              {reservations.map((r) => (
                <tr key={r.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 px-4 font-medium text-[#0A1931]">{r.bookTitle}</td>
                  <td className="py-3 px-4 text-[#1E293B]">
                    <span className="font-mono text-[#183B65]">[{r.memberInstitution}]</span> {r.memberName} ({r.memberCode})
                  </td>
                  <td className="py-3 px-4 font-mono text-[#183B65]">{r.assignedBarcode || 'Queued'}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#737D8A]">{formatShortDate(r.requestedAt)}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#737D8A]">{formatShortDate(r.expiresAt)}</td>
                  <td
                    className={`py-3 px-4 font-medium ${
                      r.status === 'ReadyForPickup'
                        ? 'text-[#16A34A]'
                        : r.status === 'Queued'
                          ? 'text-[#D97706]'
                          : 'text-[#737D8A]'
                    }`}
                  >
                    {r.status}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {(r.status === 'Queued' || r.status === 'ReadyForPickup') && (
                      <button
                        onClick={() => handleCancel(r.id)}
                        className="px-2.5 py-1 border border-[#C8102E]/40 text-[#C8102E] rounded-xs hover:bg-[#C8102E]/5"
                      >
                        Cancel Hold
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
