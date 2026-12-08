import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { api, formatMoney, formatShortDate } from '../services/api';
import type { AdminOverviewPayload, Role, UserRecord } from '../types/library';
import { DashboardView } from './DashboardView';

const ROLE_DISPLAY_LABEL: Record<Role, string> = {
  Admin: 'System Administrators',
  Librarian: 'Librarians & Staff',
  Faculty: 'Faculty Members',
  Student: 'Students',
};

export const AdminDashboardView: React.FC<{ user: UserRecord; onNavigate: (tab: string) => void }> = ({
  user,
  onNavigate,
}) => {
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdminOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api.adminOverview();
      setOverview(payload);
    } catch (err) {
      setError((err as Error).message || 'Unable to load administrator governance overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminOverview();
  }, []);

  const inst = overview?.institutionAnalytics;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EEF1F5] pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-[#0A1931] text-white rounded-sm shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0A1931]">
                Administrator Governance &amp; Institutional Analytics
              </h2>
              <p className="text-xs text-[#737D8A] mt-0.5">
                Protected administrative console for {user.fullName} ({user.registrationNumber}) · Dedicated route{' '}
                <span className="font-mono text-[#183B65]">/admin</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigate('user-management')}
              className="px-3 py-1.5 text-xs font-medium border border-[#CBD5E1] bg-white text-[#0A1931] rounded-sm hover:bg-slate-50 whitespace-nowrap"
            >
              User Management
            </button>
            <button
              onClick={() => onNavigate('academic-programmes')}
              className="px-3 py-1.5 text-xs font-medium border border-[#CBD5E1] bg-white text-[#0A1931] rounded-sm hover:bg-slate-50 whitespace-nowrap"
            >
              Academic Programmes
            </button>
            <button
              onClick={() => onNavigate('institution-management')}
              className="px-3 py-1.5 text-xs font-medium border border-[#CBD5E1] bg-white text-[#0A1931] rounded-sm hover:bg-slate-50 whitespace-nowrap"
            >
              Institutions
            </button>
            <button
              onClick={() => onNavigate('library-settings')}
              className="px-3 py-1.5 text-xs font-medium border border-[#CBD5E1] bg-white text-[#0A1931] rounded-sm hover:bg-slate-50 whitespace-nowrap"
            >
              Library Settings
            </button>
            <button
              onClick={loadAdminOverview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65] whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Governance
            </button>
          </div>
        </div>

        {error && (
          <div className="border border-[#C8102E]/30 bg-[#C8102E]/5 text-[#9B0C23] text-xs px-4 py-2.5 rounded-sm">
            {error}
          </div>
        )}

        {overview && (
          <div className="space-y-6">
            {/* Institution-Wise Analytics Panel */}
            {inst && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#183B65]">
                  UCP &amp; PGC Institutional Library Analytics
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-1">
                    <p className="text-[11px] font-medium text-[#737D8A]">UCP Members</p>
                    <p className="text-xl font-bold tabular-nums text-[#0A1931]">{inst.ucpMembers}</p>
                    <p className="text-[11px] text-[#183B65]">University Campus</p>
                  </div>
                  <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-1">
                    <p className="text-[11px] font-medium text-[#737D8A]">PGC Members</p>
                    <p className="text-xl font-bold tabular-nums text-[#0A1931]">{inst.pgcMembers}</p>
                    <p className="text-[11px] text-[#183B65]">Punjab Group of Colleges</p>
                  </div>
                  <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-1">
                    <p className="text-[11px] font-medium text-[#737D8A]">UCP Books</p>
                    <p className="text-xl font-bold tabular-nums text-[#0A1931]">{inst.ucpBooksTitles}</p>
                    <p className="text-[11px] font-mono text-[#737D8A]">{inst.ucpBooksCopies} copies</p>
                  </div>
                  <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-1">
                    <p className="text-[11px] font-medium text-[#737D8A]">PGC Books</p>
                    <p className="text-xl font-bold tabular-nums text-[#0A1931]">{inst.pgcBooksTitles}</p>
                    <p className="text-[11px] font-mono text-[#737D8A]">{inst.pgcBooksCopies} copies</p>
                  </div>
                  <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-1">
                    <p className="text-[11px] font-medium text-[#737D8A]">First Year Inventory</p>
                    <p className="text-xl font-bold tabular-nums text-[#183B65]">{inst.firstYearTitles} Titles</p>
                    <p className="text-[11px] font-mono text-[#16A34A]">
                      {inst.firstYearAvailable}/{inst.firstYearCopies} avail
                    </p>
                  </div>
                  <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-1">
                    <p className="text-[11px] font-medium text-[#737D8A]">Second Year Inventory</p>
                    <p className="text-xl font-bold tabular-nums text-[#183B65]">{inst.secondYearTitles} Titles</p>
                    <p className="text-[11px] font-mono text-[#16A34A]">
                      {inst.secondYearAvailable}/{inst.secondYearCopies} avail
                    </p>
                  </div>
                </div>

                {/* Institution-Wise Circulation Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="border border-[#DCE1E8] rounded-sm p-4 flex items-center justify-between bg-white">
                    <div>
                      <p className="font-semibold text-[#0A1931]">UCP University Circulation</p>
                      <p className="text-[#737D8A] mt-0.5">
                        {inst.ucpActiveLoans} active loans · {inst.ucpTotalLoans} total transactions
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[#737D8A]">Fine Collection</p>
                      <p className="font-mono font-bold text-[#0A1931]">{formatMoney(inst.ucpFineCollectionPaisa)}</p>
                    </div>
                  </div>
                  <div className="border border-[#DCE1E8] rounded-sm p-4 flex items-center justify-between bg-white">
                    <div>
                      <p className="font-semibold text-[#0A1931]">PGC College Circulation</p>
                      <p className="text-[#737D8A] mt-0.5">
                        {inst.pgcActiveLoans} active loans · {inst.pgcTotalLoans} total transactions
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-[#737D8A]">Fine Collection</p>
                      <p className="font-mono font-bold text-[#0A1931]">{formatMoney(inst.pgcFineCollectionPaisa)}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* System Role Distribution */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {overview.roleDistribution.map((entry) => (
                <div key={entry.role} className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-4 space-y-1">
                  <p className="text-xs font-medium text-[#737D8A]">{ROLE_DISPLAY_LABEL[entry.role]}</p>
                  <p className="text-xl font-bold tabular-nums text-[#0A1931]">{entry.count}</p>
                  <p className="text-xs text-[#737D8A] tabular-nums">
                    {entry.activeCount} active · {entry.suspendedCount} suspended
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 border border-[#DCE1E8] rounded-sm overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#DCE1E8] flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#0A1931]">
                    Configured Lending &amp; Fine Policy Matrix (PKR)
                  </h3>
                  <span className="text-[11px] font-mono text-[#737D8A]">
                    Schema v{overview.systemHealth.schemaVersion} · {overview.systemHealth.currencyCode}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#EEF1F5] text-[#737D8A] font-semibold">
                        <th className="py-2.5 px-3.5">Role</th>
                        <th className="py-2.5 px-3.5 text-right">Max Loans</th>
                        <th className="py-2.5 px-3.5 text-right">Term</th>
                        <th className="py-2.5 px-3.5 text-right">Grace</th>
                        <th className="py-2.5 px-3.5 text-right">Daily Fine</th>
                        <th className="py-2.5 px-3.5 text-right">Fine Cap</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF1F5]">
                      {overview.policyMatrix.map((p) => (
                        <tr key={p.role} className="hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-3.5 font-medium text-[#0A1931]">{p.categoryLabel}</td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">{p.maxActiveLoans}</td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">{p.loanDurationDays}d</td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">{p.gracePeriodDays}d</td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium text-[#183B65]">
                            {formatMoney(p.dailyFinePaisa)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#737D8A]">
                            {formatMoney(p.maxUnpaidFinePaisa)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="xl:col-span-5 border border-[#DCE1E8] rounded-sm overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#DCE1E8] flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#0A1931]">Administrative Audit Stream</h3>
                  <span className="text-[11px] font-mono tabular-nums text-[#737D8A]">
                    {overview.systemHealth.totalAuditEvents} recorded events
                  </span>
                </div>
                <div className="divide-y divide-[#EEF1F5] max-h-64 overflow-y-auto">
                  {overview.recentAdminAuditLogs.map((evt) => (
                    <div key={evt.id} className="px-4 py-2.5 space-y-0.5">
                      <p className="text-xs text-[#1E293B]">{evt.summary}</p>
                      <p className="text-[11px] font-mono tabular-nums text-[#737D8A]">
                        {evt.eventType} · {evt.actorName} ({evt.actorRole}) · {formatShortDate(evt.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <DashboardView user={user} onNavigate={onNavigate} />
    </div>
  );
};
