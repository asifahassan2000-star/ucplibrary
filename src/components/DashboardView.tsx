import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api, formatMoney, formatShortDate, isStaffRole } from '../services/api';
import type { DashboardPayload, UserRecord } from '../types/library';

export const DashboardView: React.FC<{ user: UserRecord; onNavigate: (tab: string) => void }> = ({
  user,
  onNavigate,
}) => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api.dashboard();
      setData(payload);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="bg-white border border-[#DCE1E8] rounded-sm p-4 h-24 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-[#C8102E]/30 rounded-sm p-6 text-sm text-[#C8102E] space-y-3">
        <p>{error || 'Unable to load UCP–PGC Library Services Portal metrics.'}</p>
        <button
          onClick={loadDashboard}
          className="px-3.5 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const {
    kpis,
    monthlyCirculationSeries,
    categoryBreakdown,
    popularBooks,
    recentlyIssued,
    recentlyReturned,
    overdueSummary,
    recentActivities,
    academicSummary,
  } = data;

  const maxSeriesVal = Math.max(2, ...monthlyCirculationSeries.flatMap((d) => [d.issued, d.returned]));
  const maxCategoryCopies = Math.max(1, ...categoryBreakdown.map((c) => c.copies));

  const kpiCards = [
    { label: 'Total Book Titles', value: String(kpis.totalBookTitles), sub: 'UCP & PGC active titles', tone: 'text-[#0A1931]' },
    { label: 'Total Physical Copies', value: String(kpis.totalPhysicalCopies), sub: 'Barcoded library holdings', tone: 'text-[#0A1931]' },
    { label: 'Available Copies', value: String(kpis.availableCopies), sub: 'Ready on shelf for issue', tone: 'text-[#16A34A]' },
    { label: 'Issued Books', value: String(kpis.issuedBooks), sub: 'Copies currently on loan', tone: 'text-[#183B65]' },
    { label: 'Registered Members', value: String(kpis.registeredMembers), sub: 'UCP & PGC active patrons', tone: 'text-[#0A1931]' },
    { label: 'Active Loans', value: String(kpis.activeLoans), sub: 'Open circulation agreements', tone: 'text-[#183B65]' },
    { label: 'Overdue Books', value: String(kpis.overdueBooks), sub: 'Past configured due date', tone: kpis.overdueBooks > 0 ? 'text-[#C8102E]' : 'text-[#0A1931]' },
    { label: 'Outstanding Fines', value: formatMoney(kpis.outstandingFinesPaisa), sub: `Total Fine Collection: ${formatMoney(kpis.fineCollectionPaisa)}`, tone: kpis.outstandingFinesPaisa > 0 ? 'text-[#C8102E]' : 'text-[#0A1931]' },
  ];

  const isPgcStudent =
    user.memberCategory === 'PGC First Year Students' || user.memberCategory === 'PGC Second Year Students';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-[#737D8A]">
          Signed in as <span className="font-semibold text-[#0A1931]">{user.fullName}</span> · {user.institution} ·{' '}
          {user.memberCategory} · Live database totals
        </p>
        <button
          onClick={loadDashboard}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E293B] bg-white border border-[#DCE1E8] rounded-sm hover:bg-slate-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Dashboard
        </button>
      </div>

      {/* Member's Own Academic / Employment Profile Strip */}
      {!isStaffRole(user.role) && (
        <section className="bg-white border border-[#DCE1E8] rounded-sm p-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#0A1931]">Institutional Academic Profile</p>
              <p className="text-[#737D8A] mt-0.5">
                {user.memberCategory === 'UCP Students' && (
                  <>
                    UCP University · {user.degreeType || 'Undergraduate'} ·{' '}
                    <span className="font-medium text-[#183B65]">{user.programme || user.department}</span> ·{' '}
                    <span className="font-mono text-[#0A1931]">{user.semester || '—'}</span>
                    {user.academicYear ? ` · ${user.academicYear}` : ''} · Department of {user.department}
                  </>
                )}
                {isPgcStudent && (
                  <>
                    {user.campus || 'PGC College'} ·{' '}
                    <span className="font-medium text-[#183B65]">{user.collegeClass || 'First Year'}</span> ·{' '}
                    {user.subjectGroup || user.department} · Academic Year{' '}
                    <span className="font-mono text-[#0A1931]">{user.academicYear || '—'}</span>
                  </>
                )}
                {user.role === 'Faculty' && (
                  <>
                    {user.institution || 'UCP'} Faculty · {user.designation || 'Faculty Member'} · Department of{' '}
                    {user.department} · Employee ID{' '}
                    <span className="font-mono text-[#0A1931]">{user.employeeId || user.registrationNumber}</span>
                  </>
                )}
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#737D8A]">
              Reg #: {user.registrationNumber} · Card {user.cardNumber}
            </span>
          </div>
        </section>
      )}

      {/* 8 Official Dashboard KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#DCE1E8] rounded-sm p-4 space-y-1">
            <p className="text-xs font-medium text-[#737D8A]">{kpi.label}</p>
            <p className={`text-2xl font-bold tabular-nums tracking-tight ${kpi.tone}`}>{kpi.value}</p>
            <p className="text-xs text-[#737D8A] truncate">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Monthly Circulation Chart + Book Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF1F5] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0A1931]">Monthly Circulation Chart</h3>
              <p className="text-xs text-[#737D8A]">Six-month volume of books issued and returned</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#737D8A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#0A1931] inline-block" /> Issued
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#183B65]/55 inline-block" /> Returned
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-4 pt-4 px-2">
            {monthlyCirculationSeries.map((month) => {
              const issuedPct = Math.round((month.issued / maxSeriesVal) * 100);
              const returnedPct = Math.round((month.returned / maxSeriesVal) * 100);
              return (
                <div key={month.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1.5 h-40">
                    <div
                      className="w-4 bg-[#0A1931] rounded-t-xs transition-all"
                      style={{ height: `${Math.max(4, issuedPct)}%` }}
                      title={`Issued: ${month.issued}`}
                    />
                    <div
                      className="w-4 bg-[#183B65]/55 rounded-t-xs transition-all"
                      style={{ height: `${Math.max(4, returnedPct)}%` }}
                      title={`Returned: ${month.returned}`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-medium text-[#1E293B]">{month.label}</p>
                    <p className="text-[11px] font-mono tabular-nums text-[#737D8A]">
                      {month.issued}/{month.returned}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
          <div className="border-b border-[#EEF1F5] pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0A1931]">Book Category Distribution</h3>
              <p className="text-xs text-[#737D8A]">Physical copy holdings and shelf availability</p>
            </div>
            <button
              onClick={() => onNavigate(isPgcStudent ? 'pgc-first-year' : 'ucp-undergrad')}
              className="text-xs font-medium text-[#183B65] hover:text-[#0A1931]"
            >
              Open Collection
            </button>
          </div>
          <div className="space-y-3">
            {categoryBreakdown.slice(0, 6).map((cat) => {
              const totalPct = Math.round((cat.copies / maxCategoryCopies) * 100);
              const availPct = cat.copies > 0 ? Math.round((cat.available / cat.copies) * totalPct) : 0;
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1E293B]">{cat.category}</span>
                    <span className="font-mono tabular-nums text-[#737D8A]">
                      {cat.available}/{cat.copies} available · {cat.titles} titles
                    </span>
                  </div>
                  <div className="h-2 bg-[#EEF1F5] rounded-xs overflow-hidden relative">
                    <div className="h-full bg-[#CBD5E1]" style={{ width: `${totalPct}%` }} />
                    <div className="h-full bg-[#183B65] absolute top-0 left-0" style={{ width: `${availPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recently Issued & Recently Returned Books */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0A1931]">Recently Issued Books</h3>
            <button
              onClick={() => onNavigate('issue-return')}
              className="text-xs font-medium text-[#183B65] hover:text-[#0A1931]"
            >
              Issue &amp; Return Desk
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EEF1F5] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Barcode</th>
                  <th className="py-2.5 px-4">Book Title</th>
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5]">
                {recentlyIssued.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-[#1E293B] whitespace-nowrap">{tx.barcode}</td>
                    <td className="py-2.5 px-4 font-medium text-[#0A1931] max-w-[180px] truncate">{tx.bookTitle}</td>
                    <td className="py-2.5 px-4 text-[#737D8A] whitespace-nowrap">
                      {tx.memberName} ({tx.memberInstitution})
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#737D8A] whitespace-nowrap">
                      {formatShortDate(tx.dueAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0A1931]">Recently Returned Books</h3>
            <button
              onClick={() => onNavigate('return-books')}
              className="text-xs font-medium text-[#183B65] hover:text-[#0A1931]"
            >
              Return Desk
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EEF1F5] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Barcode</th>
                  <th className="py-2.5 px-4">Book Title</th>
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Returned Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5]">
                {recentlyReturned.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-[#737D8A]">
                      No returned loans recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentlyReturned.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono text-[#1E293B] whitespace-nowrap">{tx.barcode}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0A1931] max-w-[180px] truncate">{tx.bookTitle}</td>
                      <td className="py-2.5 px-4 text-[#737D8A] whitespace-nowrap">{tx.memberName}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#16A34A] whitespace-nowrap">
                        {formatShortDate(tx.returnedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Popular Books + Overdue Summary + Recent Library Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-4 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
            <h3 className="text-sm font-semibold text-[#0A1931]">Popular Books</h3>
          </div>
          <div className="divide-y divide-[#EEF1F5]">
            {popularBooks.slice(0, 5).map((b) => (
              <div key={b.bookId} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0A1931] truncate">{b.title}</p>
                  <p className="text-xs text-[#737D8A] truncate">
                    {b.category} · {b.availableCopies}/{b.totalCopies} available
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-medium text-[#183B65] shrink-0">
                  {b.loanCount} loans
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0A1931]">Overdue Book Summary</h3>
            <span className="text-xs font-mono font-semibold text-[#C8102E] tabular-nums">
              {overdueSummary.length} items
            </span>
          </div>
          <div className="divide-y divide-[#EEF1F5]">
            {overdueSummary.length === 0 ? (
              <p className="p-5 text-xs text-[#737D8A]">No overdue books at this time.</p>
            ) : (
              overdueSummary.map((item) => (
                <div key={item.id} className="px-5 py-3 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0A1931] truncate">{item.bookTitle}</p>
                    <span className="text-xs font-mono font-semibold text-[#C8102E] shrink-0 tabular-nums">
                      {item.overdueDays}d overdue
                    </span>
                  </div>
                  <p className="text-xs text-[#737D8A]">
                    {item.memberName} ({item.registrationNumber}) · {item.barcode}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
            <h3 className="text-sm font-semibold text-[#0A1931]">Recent Library Activities</h3>
          </div>
          <div className="divide-y divide-[#EEF1F5]">
            {recentActivities.slice(0, 5).map((act) => (
              <div key={act.id} className="px-5 py-3 space-y-0.5">
                <p className="text-xs text-[#1E293B] leading-relaxed">{act.summary}</p>
                <p className="text-[11px] font-mono tabular-nums text-[#737D8A]">
                  {act.actorName} ({act.actorRole}) · {formatShortDate(act.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Staff Academic Cohort Distribution (Admin & Librarian) */}
      {isStaffRole(user.role) && academicSummary && (
        <section className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
          <div className="border-b border-[#EEF1F5] pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0A1931]">Academic Enrollment &amp; Cohort Breakdown</h3>
              <p className="text-xs text-[#737D8A]">
                UCP University ({academicSummary.ucpStudentsTotal} students) · PGC College ({academicSummary.pgcStudentsTotal} students) · Faculty &amp; Staff ({academicSummary.facultyAndStaffTotal})
              </p>
            </div>
            <button
              onClick={() => onNavigate('members')}
              className="text-xs font-medium text-[#183B65] hover:text-[#0A1931]"
            >
              Open Member Directory
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="border border-[#DCE1E8] rounded-sm overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#EEF1F5] font-semibold text-[#0A1931]">
                UCP University Programmes &amp; Semesters
              </div>
              <div className="divide-y divide-[#EEF1F5]">
                {academicSummary.ucpByProgramme.map((p) => (
                  <div key={`${p.programme}-${p.degreeType}`} className="px-4 py-2.5 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-[#0A1931]">{p.programme}</p>
                      <p className="text-[11px] text-[#737D8A]">{p.degreeType}</p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#183B65]">{p.count}</span>
                  </div>
                ))}
                {academicSummary.ucpBySemester.length > 0 && (
                  <div className="px-4 py-2.5 bg-[#F8FAFC] text-[11px] text-[#737D8A]">
                    Active Semesters:{' '}
                    {academicSummary.ucpBySemester.map((s) => `${s.semester} (${s.count})`).join(' · ')}
                  </div>
                )}
              </div>
            </div>

            <div className="border border-[#DCE1E8] rounded-sm overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#EEF1F5] font-semibold text-[#0A1931]">
                PGC College Classes &amp; Subject Groups
              </div>
              <div className="divide-y divide-[#EEF1F5]">
                {academicSummary.pgcByCohort.length === 0 ? (
                  <p className="p-4 text-[#737D8A]">No PGC college students registered.</p>
                ) : (
                  academicSummary.pgcByCohort.map((c) => (
                    <div
                      key={`${c.collegeClass}-${c.subjectGroup}-${c.academicYear}`}
                      className="px-4 py-2.5 flex items-center justify-between"
                    >
                      <div>
                        <p className="font-medium text-[#0A1931]">
                          {c.collegeClass} · {c.subjectGroup}
                        </p>
                        <p className="text-[11px] font-mono text-[#737D8A]">Academic Year {c.academicYear}</p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#183B65]">{c.count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
