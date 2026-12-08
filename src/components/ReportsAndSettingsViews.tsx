import React, { useEffect, useState } from 'react';
import { Download, Plus, Printer, Trash2 } from 'lucide-react';
import { api, formatMoney } from '../services/api';
import { paisaToInputString, parsePkrToPaisa } from '../utils/currency';
import type {
  AcademicConfig,
  DegreeType,
  LendingPolicy,
  LibrarySettings,
  ReportsPayload,
  UserRecord,
} from '../types/library';

export const ReportsView: React.FC = () => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [report, setReport] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = async (from = fromDate, to = toDate) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.reports(from || undefined, to || undefined);
      setReport(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport('', '');
  }, []);

  const exportCsv = () => {
    if (!report) return;
    const rows: string[] = ['Section,Name,Metric1,Metric2'];
    rows.push(`Financial Summary,Total Fines Assessed,${formatMoney(report.summary.totalFineAssessedPaisa)},PKR`);
    rows.push(`Financial Summary,Total Fine Collection,${formatMoney(report.summary.totalFineCollectedPaisa)},PKR`);
    rows.push(`Financial Summary,Outstanding Fine Balance,${formatMoney(report.summary.totalFineOutstandingPaisa)},PKR`);
    for (const d of report.departmentStats) {
      rows.push(`Department,"${d.department}",${d.totalLoans} Total Loans,${d.activeLoans} Active`);
    }
    for (const t of report.topTitles) {
      rows.push(`Top Title,"${t.title}",${t.category},${t.loanCount} Loans`);
    }
    for (const b of report.overdueAging) {
      rows.push(`Overdue Aging,"${b.bucket}",${b.count} Loans,"${formatMoney(b.estimatedPaisa)}"`);
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ucp_bwp_library_report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading && !report) {
    return <div className="p-8 text-center text-xs text-[#737D8A]">Compiling UCP–PGC Library Services Portal analytical reports...</div>;
  }

  if (error || !report) {
    return <div className="bg-red-50 border border-[#C8102E]/30 p-4 text-xs text-[#C8102E] rounded-sm">{error}</div>;
  }

  const maxDeptLoans = Math.max(1, ...report.departmentStats.map((d) => d.totalLoans));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 text-[#737D8A]">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm font-mono text-[#1E293B]"
            />
          </label>
          <label className="flex items-center gap-2 text-[#737D8A]">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm font-mono text-[#1E293B]"
            />
          </label>
          <button
            onClick={() => loadReport(fromDate, toDate)}
            className="px-3.5 py-1.5 bg-[#183B65] text-white font-medium rounded-sm hover:bg-[#0A1931]"
          >
            Apply Range
          </button>
          {(fromDate || toDate) && (
            <button
              onClick={() => {
                setFromDate('');
                setToDate('');
                loadReport('', '');
              }}
              className="text-[#737D8A] hover:text-[#0A1931] underline"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-[#737D8A] mr-2">Currency: PKR (Rs.)</span>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-[#CBD5E1] bg-white text-[#1E293B] rounded-sm hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65]"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Loans in Period', value: String(report.summary.totalLoansInRange) },
          { label: 'On-Time Return Rate', value: `${report.summary.returnedOnTimeRate}%` },
          { label: 'Fines Assessed', value: formatMoney(report.summary.totalFineAssessedPaisa) },
          { label: 'Total Fine Collection', value: formatMoney(report.summary.totalFineCollectedPaisa) },
          { label: 'Outstanding Balance', value: formatMoney(report.summary.totalFineOutstandingPaisa) },
          { label: 'Active Reservations', value: String(report.summary.activeReservations) },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#DCE1E8] rounded-sm p-4">
            <p className="text-xs font-medium text-[#737D8A]">{kpi.label}</p>
            <p className="text-xl font-bold tabular-nums text-[#0A1931] mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#0A1931] border-b border-[#EEF1F5] pb-3">
            Circulation by Academic Department
          </h3>
          <div className="space-y-3">
            {report.departmentStats.map((dept) => (
              <div key={dept.department} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#1E293B]">{dept.department}</span>
                  <span className="font-mono tabular-nums text-[#737D8A]">
                    {dept.totalLoans} loans · {dept.activeLoans} active ({dept.memberCount} members)
                  </span>
                </div>
                <div className="h-2 bg-[#EEF1F5] rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-[#0A1931]"
                    style={{ width: `${Math.round((dept.totalLoans / maxDeptLoans) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
            <h3 className="text-sm font-semibold text-[#0A1931]">Overdue Aging Buckets (Policy-Based PKR Exposure)</h3>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#737D8A]">
                <th className="py-2.5 px-4">Aging Window</th>
                <th className="py-2.5 px-4 text-right">Overdue Loans</th>
                <th className="py-2.5 px-4 text-right">Accrued Exposure (PKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F5]">
              {report.overdueAging.map((b) => (
                <tr key={b.bucket}>
                  <td className="py-3 px-4 font-medium text-[#1E293B]">{b.bucket}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#C8102E]">{b.count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A1931]">
                    {formatMoney(b.estimatedPaisa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
          <h3 className="text-sm font-semibold text-[#0A1931]">Top Circulating Books</h3>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#737D8A]">
              <th className="py-2.5 px-4">Title</th>
              <th className="py-2.5 px-4">Category</th>
              <th className="py-2.5 px-4 text-right">Total Loans</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF1F5]">
            {report.topTitles.map((t) => (
              <tr key={t.bookId}>
                <td className="py-2.5 px-4 font-medium text-[#0A1931]">{t.title}</td>
                <td className="py-2.5 px-4 text-[#737D8A]">{t.category}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#183B65]">{t.loanCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};

interface PolicyDraft extends LendingPolicy {
  dailyFineInput: string;
  maxUnpaidInput: string;
}

export const SettingsView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const isAdmin = user.role === 'Admin';
  const [policies, setPolicies] = useState<PolicyDraft[]>([]);
  const [settings, setSettings] = useState<LibrarySettings | null>(null);
  const [academicConfig, setAcademicConfig] = useState<AcademicConfig | null>(null);
  const [newProgName, setNewProgName] = useState('');
  const [newProgDept, setNewProgDept] = useState('');
  const [newProgDegree, setNewProgDegree] = useState<DegreeType>('Undergraduate');
  const [newProgNeedsYear, setNewProgNeedsYear] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hydrateDrafts = (list: LendingPolicy[]): PolicyDraft[] =>
    list.map((p) => ({
      ...p,
      dailyFineInput: paisaToInputString(p.dailyFinePaisa),
      maxUnpaidInput: paisaToInputString(p.maxUnpaidFinePaisa),
    }));

  useEffect(() => {
    api
      .settings()
      .then((res) => {
        setPolicies(hydrateDrafts(res.policies));
        setSettings(res.settings);
        setAcademicConfig(res.academicConfig);
      })
      .catch((err) => setError((err as Error).message));
  }, []);

  const updatePolicyField = (idx: number, field: keyof PolicyDraft, value: number | string) => {
    setPolicies((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p))
    );
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload: LendingPolicy[] = policies.map((p) => ({
        role: p.role,
        categoryLabel: p.categoryLabel,
        maxActiveLoans: p.maxActiveLoans,
        loanDurationDays: p.loanDurationDays,
        maxRenewals: p.maxRenewals,
        gracePeriodDays: p.gracePeriodDays,
        dailyFinePaisa: parsePkrToPaisa(p.dailyFineInput),
        maxUnpaidFinePaisa: parsePkrToPaisa(p.maxUnpaidInput),
        currency: 'PKR',
      }));
      const res = await api.updatePolicies(payload);
      setPolicies(hydrateDrafts(res.policies));
      setNotice('Configurable PKR borrowing limits and daily overdue fine rates saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateGeneralSettings(settings);
      setSettings(res.settings);
      setNotice('UCP Bahawalpur Campus library settings saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAcademicConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!academicConfig) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateAcademicConfig(academicConfig);
      setAcademicConfig(res.academicConfig);
      setNotice('Academic programmes, UCP semesters, academic years, and PGC subject groups saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddProgramme = () => {
    if (!academicConfig || !newProgName.trim() || !newProgDept.trim()) return;
    const id = newProgName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setAcademicConfig({
      ...academicConfig,
      ucpProgrammes: [
        ...academicConfig.ucpProgrammes,
        {
          id,
          name: newProgName.trim(),
          degreeType: newProgDegree,
          department: newProgDept.trim(),
          requiresAcademicYear: newProgNeedsYear,
        },
      ],
    });
    setNewProgName('');
    setNewProgDept('');
    setNewProgNeedsYear(false);
  };

  return (
    <div className="space-y-6">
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

      <form onSubmit={handleSavePolicies} className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF1F5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0A1931]">Configurable Borrowing Limits &amp; Fine Rules (PKR)</h3>
            <p className="text-xs text-[#737D8A]">
              {isAdmin
                ? 'Authorized System Administrators can configure borrowing limits and daily overdue fine rates in Pakistani Rupees (Rs.).'
                : 'Read-only policy schedule. System Administrator privileges are required to modify configurable lending and fine rates.'}
            </p>
          </div>
          {isAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65] disabled:opacity-50"
            >
              Save Policies
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#737D8A]">
                <th className="py-2.5 px-4">Access Role</th>
                <th className="py-2.5 px-4">Category Scope</th>
                <th className="py-2.5 px-4">Max Loans</th>
                <th className="py-2.5 px-4">Loan Days</th>
                <th className="py-2.5 px-4">Max Renewals</th>
                <th className="py-2.5 px-4">Grace Days</th>
                <th className="py-2.5 px-4">Daily Fine Rate (Rs.)</th>
                <th className="py-2.5 px-4">Block Threshold (Rs.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F5]">
              {policies.map((p, idx) => (
                <tr key={p.role}>
                  <td className="py-3 px-4 font-semibold text-[#0A1931] whitespace-nowrap">{p.role}</td>
                  <td className="py-2 px-4">
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={p.categoryLabel}
                      onChange={(e) => updatePolicyField(idx, 'categoryLabel', e.target.value)}
                      className="w-56 px-2.5 py-1 border border-[#CBD5E1] rounded-xs text-[#1E293B] disabled:bg-slate-50"
                    />
                  </td>
                  <td className="py-2 px-4">
                    <input
                      type="number"
                      min={1}
                      disabled={!isAdmin}
                      value={p.maxActiveLoans}
                      onChange={(e) => updatePolicyField(idx, 'maxActiveLoans', Number(e.target.value))}
                      className="w-20 px-2 py-1 border border-[#CBD5E1] rounded-xs font-mono tabular-nums disabled:bg-slate-50"
                    />
                  </td>
                  <td className="py-2 px-4">
                    <input
                      type="number"
                      min={1}
                      disabled={!isAdmin}
                      value={p.loanDurationDays}
                      onChange={(e) => updatePolicyField(idx, 'loanDurationDays', Number(e.target.value))}
                      className="w-20 px-2 py-1 border border-[#CBD5E1] rounded-xs font-mono tabular-nums disabled:bg-slate-50"
                    />
                  </td>
                  <td className="py-2 px-4">
                    <input
                      type="number"
                      min={0}
                      disabled={!isAdmin}
                      value={p.maxRenewals}
                      onChange={(e) => updatePolicyField(idx, 'maxRenewals', Number(e.target.value))}
                      className="w-20 px-2 py-1 border border-[#CBD5E1] rounded-xs font-mono tabular-nums disabled:bg-slate-50"
                    />
                  </td>
                  <td className="py-2 px-4">
                    <input
                      type="number"
                      min={0}
                      disabled={!isAdmin}
                      value={p.gracePeriodDays}
                      onChange={(e) => updatePolicyField(idx, 'gracePeriodDays', Number(e.target.value))}
                      className="w-20 px-2 py-1 border border-[#CBD5E1] rounded-xs font-mono tabular-nums disabled:bg-slate-50"
                    />
                  </td>
                  <td className="py-2 px-4">
                    <div className="space-y-0.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={!isAdmin}
                        value={p.dailyFineInput}
                        onChange={(e) => updatePolicyField(idx, 'dailyFineInput', e.target.value)}
                        className="w-24 px-2 py-1 border border-[#CBD5E1] rounded-xs font-mono tabular-nums disabled:bg-slate-50"
                      />
                      <p className="text-[10px] font-mono text-[#737D8A]">{formatMoney(p.dailyFinePaisa)}/day</p>
                    </div>
                  </td>
                  <td className="py-2 px-4">
                    <div className="space-y-0.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={!isAdmin}
                        value={p.maxUnpaidInput}
                        onChange={(e) => updatePolicyField(idx, 'maxUnpaidInput', e.target.value)}
                        className="w-28 px-2 py-1 border border-[#CBD5E1] rounded-xs font-mono tabular-nums disabled:bg-slate-50"
                      />
                      <p className="text-[10px] font-mono text-[#737D8A]">{formatMoney(p.maxUnpaidFinePaisa)}</p>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>

      {settings && (
        <form onSubmit={handleSaveGeneral} className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-4">
          <div className="border-b border-[#EEF1F5] pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0A1931]">Institutional &amp; Campus Configuration</h3>
              <p className="text-xs text-[#737D8A]">
                Campus identity, default circulation wing, currency standard (Pakistani Rupee · PKR / Rs.), and notification rules
              </p>
            </div>
            {isAdmin && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65]"
              >
                Save Configuration
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Institution Name</label>
              <input
                disabled={!isAdmin}
                value={settings.institutionName}
                onChange={(e) => setSettings({ ...settings, institutionName: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Campus Name</label>
              <input
                disabled={!isAdmin}
                value={settings.campusName}
                onChange={(e) => setSettings({ ...settings, campusName: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Library Title</label>
              <input
                disabled={!isAdmin}
                value={settings.libraryName}
                onChange={(e) => setSettings({ ...settings, libraryName: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Default Library Wing</label>
              <select
                disabled={!isAdmin}
                value={settings.defaultBranch}
                onChange={(e) => setSettings({ ...settings, defaultBranch: e.target.value })}
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white disabled:bg-slate-50"
              >
                {settings.branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Reservation Pickup Window (Days)</label>
              <input
                type="number"
                min={1}
                disabled={!isAdmin}
                value={settings.holdExpiryDays}
                onChange={(e) => setSettings({ ...settings, holdExpiryDays: Number(e.target.value) })}
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono tabular-nums disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Currency Standard</label>
              <input
                disabled
                value="Pakistani Rupee (PKR · Rs.)"
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-slate-50 font-mono text-[#0A1931]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2 text-xs text-[#1E293B]">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={settings.allowSelfRenewal}
                onChange={(e) => setSettings({ ...settings, allowSelfRenewal: e.target.checked })}
              />
              Allow Faculty &amp; Student self-renewal within configured policy limits
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={settings.emailAlertsEnabled}
                onChange={(e) => setSettings({ ...settings, emailAlertsEnabled: e.target.checked })}
              />
              Enable due-date &amp; reservation pickup notifications
            </label>
          </div>
        </form>
      )}

      {academicConfig && (
        <form onSubmit={handleSaveAcademicConfig} className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-5">
          <div className="border-b border-[#EEF1F5] pb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0A1931]">
                Configurable Academic Structure (UCP Semesters, Programmes &amp; PGC Options)
              </h3>
              <p className="text-xs text-[#737D8A]">
                {isAdmin
                  ? 'Configure available UCP semesters, programme year requirements, and PGC academic years and subject groups.'
                  : 'Read-only academic configuration. System Administrator privileges are required to update these lists.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65] disabled:opacity-50"
              >
                Save Academic Configuration
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                Available UCP Semesters (comma-separated)
              </label>
              <input
                disabled={!isAdmin}
                value={academicConfig.ucpSemesters.join(', ')}
                onChange={(e) =>
                  setAcademicConfig({
                    ...academicConfig,
                    ucpSemesters: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                UCP Academic Years / Classes (comma-separated)
              </label>
              <input
                disabled={!isAdmin}
                value={academicConfig.ucpAcademicYears.join(', ')}
                onChange={(e) =>
                  setAcademicConfig({
                    ...academicConfig,
                    ucpAcademicYears: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                PGC Academic Years (comma-separated)
              </label>
              <input
                disabled={!isAdmin}
                value={academicConfig.pgcAcademicYears.join(', ')}
                onChange={(e) =>
                  setAcademicConfig({
                    ...academicConfig,
                    pgcAcademicYears: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                PGC Subject Groups (comma-separated)
              </label>
              <input
                disabled={!isAdmin}
                value={academicConfig.pgcSubjectGroups.join(', ')}
                onChange={(e) =>
                  setAcademicConfig({
                    ...academicConfig,
                    pgcSubjectGroups: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="border border-[#DCE1E8] rounded-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#DCE1E8] text-xs font-semibold text-[#0A1931]">
              Official UCP Programmes ({academicConfig.ucpProgrammes.length})
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#EEF1F5] text-xs">
              {academicConfig.ucpProgrammes.map((prog, idx) => (
                <div key={prog.id + idx} className="px-4 py-2 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#0A1931]">{prog.name}</p>
                    <p className="text-[11px] text-[#737D8A]">
                      {prog.degreeType} · Department of {prog.department}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#1E293B]">
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={prog.requiresAcademicYear}
                        onChange={(e) => {
                          const next = academicConfig.ucpProgrammes.map((p, i) =>
                            i === idx ? { ...p, requiresAcademicYear: e.target.checked } : p
                          );
                          setAcademicConfig({ ...academicConfig, ucpProgrammes: next });
                        }}
                      />
                      Require Academic Year
                    </label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setAcademicConfig({
                            ...academicConfig,
                            ucpProgrammes: academicConfig.ucpProgrammes.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label={`Remove ${prog.name}`}
                        className="text-[#737D8A] hover:text-[#C8102E] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {isAdmin && (
              <div className="p-3 bg-[#F8FAFC] border-t border-[#DCE1E8] flex flex-wrap items-center gap-2 text-xs">
                <input
                  placeholder="Programme name (e.g. BS Psychology)"
                  value={newProgName}
                  onChange={(e) => setNewProgName(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm bg-white flex-1 min-w-[180px]"
                />
                <input
                  placeholder="Department (e.g. Psychology)"
                  value={newProgDept}
                  onChange={(e) => setNewProgDept(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm bg-white w-44"
                />
                <select
                  value={newProgDegree}
                  onChange={(e) => setNewProgDegree(e.target.value as DegreeType)}
                  className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                >
                  <option value="Undergraduate">Undergraduate</option>
                  <option value="Associate Degree">Associate Degree</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={newProgNeedsYear}
                    onChange={(e) => setNewProgNeedsYear(e.target.checked)}
                  />
                  Year Field
                </label>
                <button
                  type="button"
                  onClick={handleAddProgramme}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#183B65] text-white rounded-sm hover:bg-[#0A1931]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Programme
                </button>
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
