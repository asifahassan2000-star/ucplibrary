import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { api, formatMoney, formatShortDate, isStaffRole } from '../services/api';
import type {
  AcademicConfig,
  CollegeClass,
  DegreeType,
  EnrichedFine,
  EnrichedLoan,
  MemberCategory,
  UserRecord,
} from '../types/library';

const MEMBER_CATEGORIES: MemberCategory[] = [
  'UCP Student',
  'UCP Faculty Member',
  'Librarian',
  'Authorized College Student',
  'Authorized College Faculty',
  'System Administrator',
];

function formatAcademicSummary(m: UserRecord): string {
  if (m.memberCategory === 'UCP Student') {
    const parts = [m.programme || m.department, m.semester, m.academicYear].filter(Boolean);
    return parts.join(' · ');
  }
  if (m.memberCategory === 'Authorized College Student') {
    const parts = [m.collegeClass, m.subjectGroup, m.academicYear].filter(Boolean);
    return parts.join(' · ');
  }
  const parts = [m.designation, m.employeeId].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : m.department;
}

export const MembersView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canManage = isStaffRole(user.role);
  const [members, setMembers] = useState<UserRecord[]>([]);
  const [loans, setLoans] = useState<EnrichedLoan[]>([]);
  const [fines, setFines] = useState<EnrichedFine[]>([]);
  const [academicConfig, setAcademicConfig] = useState<AcademicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | MemberCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Suspended'>('All');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    universityCode: '',
    registrationNumber: '',
    username: '',
    fullName: '',
    email: '',
    memberCategory: 'UCP Student' as MemberCategory,
    department: 'Computer Science',
    degreeType: 'Undergraduate' as DegreeType,
    programme: 'BS Computer Science',
    semester: 'Semester 1',
    academicYear: '',
    collegeClass: 'First Year' as CollegeClass,
    pgcAcademicYear: '2025-2026',
    subjectGroup: 'F.Sc (Pre-Engineering)',
    designation: '',
    employeeId: '',
    phone: '',
    cardExpiresOn: '2028-06-30',
    password: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, lRes, fRes, cfgRes] = await Promise.all([
        api.members(),
        api.loans(),
        api.fines(),
        api.academicConfig(),
      ]);
      setMembers(mRes.members);
      setLoans(lRes.loans);
      setFines(fRes.fines);
      const cfg = cfgRes.academicConfig;
      setAcademicConfig(cfg);
      if (cfg) {
        const firstUg = cfg.ucpProgrammes.find((p) => p.degreeType === 'Undergraduate') || cfg.ucpProgrammes[0];
        setForm((prev) => ({
          ...prev,
          programme: prev.programme || firstUg?.name || '',
          semester: prev.semester || cfg.ucpSemesters[0] || 'Semester 1',
          pgcAcademicYear: cfg.pgcAcademicYears[0] || prev.pgcAcademicYear,
          subjectGroup: cfg.pgcSubjectGroups[0] || prev.subjectGroup,
        }));
      }
      if (!selectedId && mRes.members.length > 0) {
        setSelectedId(mRes.members[0].id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (categoryFilter !== 'All' && m.memberCategory !== categoryFilter) return false;
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.universityCode.toLowerCase().includes(q) ||
        m.registrationNumber.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.programme || '').toLowerCase().includes(q) ||
        (m.semester || '').toLowerCase().includes(q) ||
        (m.collegeClass || '').toLowerCase().includes(q) ||
        (m.subjectGroup || '').toLowerCase().includes(q) ||
        (m.designation || '').toLowerCase().includes(q) ||
        (m.employeeId || '').toLowerCase().includes(q)
      );
    });
  }, [members, query, categoryFilter, statusFilter]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedId) ?? filteredMembers[0] ?? null,
    [members, selectedId, filteredMembers]
  );

  const memberLoans = useMemo(
    () => (selectedMember ? loans.filter((l) => l.memberId === selectedMember.id) : []),
    [loans, selectedMember]
  );

  const memberUnpaidPaisa = useMemo(
    () =>
      selectedMember
        ? fines
            .filter((f) => f.memberId === selectedMember.id)
            .reduce((sum, f) => sum + f.balancePaisa, 0)
        : 0,
    [fines, selectedMember]
  );

  const ucpProgrammesForDegree = useMemo(() => {
    if (!academicConfig) return [];
    return academicConfig.ucpProgrammes.filter((p) => p.degreeType === form.degreeType);
  }, [academicConfig, form.degreeType]);

  const selectedProgObj = useMemo(
    () => ucpProgrammesForDegree.find((p) => p.name === form.programme) ?? ucpProgrammesForDegree[0] ?? null,
    [ucpProgrammesForDegree, form.programme]
  );

  const ucpSemestersForDegree = useMemo(() => {
    if (!academicConfig) return [];
    if (form.degreeType === 'Associate Degree') {
      const sub = academicConfig.ucpSemesters.filter((s) =>
        ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4'].includes(s)
      );
      return sub.length > 0 ? sub : academicConfig.ucpSemesters.slice(0, 4);
    }
    return academicConfig.ucpSemesters;
  }, [academicConfig, form.degreeType]);

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const isUcpStu = form.memberCategory === 'UCP Student';
    const isPgcStu = form.memberCategory === 'Authorized College Student';

    const payload: Record<string, unknown> = {
      universityCode: form.universityCode,
      registrationNumber: isUcpStu || isPgcStu ? form.registrationNumber : form.registrationNumber || form.employeeId,
      username: form.username,
      fullName: form.fullName,
      email: form.email,
      memberCategory: form.memberCategory,
      phone: form.phone,
      cardExpiresOn: form.cardExpiresOn,
      password: form.password,
      institution: isPgcStu || form.memberCategory === 'Authorized College Faculty' ? 'PGC' : 'UCP',
    };

    if (isUcpStu) {
      payload.degreeType = form.degreeType;
      payload.programme = selectedProgObj?.name || form.programme;
      payload.department = selectedProgObj?.department || form.department;
      payload.semester = form.semester;
      payload.academicYear = selectedProgObj?.requiresAcademicYear
        ? form.academicYear || academicConfig?.ucpAcademicYears[0]
        : undefined;
    } else if (isPgcStu) {
      payload.collegeClass = form.collegeClass;
      payload.academicYear = form.pgcAcademicYear;
      payload.subjectGroup = form.subjectGroup;
    } else {
      payload.department = form.department;
      payload.designation = form.designation;
      payload.employeeId = form.employeeId || form.registrationNumber;
    }

    try {
      const res = await api.createMember(payload);
      setNotice(`Registered ${res.member.memberCategory}: ${res.member.fullName} (${res.member.registrationNumber}).`);
      setShowCreate(false);
      setSelectedId(res.member.id);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleToggleStatus = async (m: UserRecord) => {
    const nextStatus = m.status === 'Active' ? 'Suspended' : 'Active';
    setError(null);
    try {
      await api.updateMemberStatus(m.id, nextStatus);
      setNotice(`Account status for ${m.fullName} updated to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const isModalUcpStudent = form.memberCategory === 'UCP Student';
  const isModalPgcStudent = form.memberCategory === 'Authorized College Student';
  const isModalFacultyOrStaff = !isModalUcpStudent && !isModalPgcStudent;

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

      {/* Filter Bar */}
      <div className="bg-white border border-[#DCE1E8] rounded-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, reg #, programme, semester, class..."
              aria-label="Search members"
              className="pl-9 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white w-72"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | MemberCategory)}
            aria-label="Filter by member category"
            className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
          >
            <option value="All">All Member Categories</option>
            {MEMBER_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Active' | 'Suspended')}
            aria-label="Filter by account status"
            className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-sm bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>

        {canManage && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A1931] hover:bg-[#183B65] text-white rounded-sm whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Register Member
          </button>
        )}
      </div>

      {/* Directory + Member Profile Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-[#737D8A]">Loading university member directory...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                    <th className="py-2.5 px-3.5">Member ID &amp; Reg #</th>
                    <th className="py-2.5 px-3.5">Full Name</th>
                    <th className="py-2.5 px-3.5">Academic Class / Role</th>
                    <th className="py-2.5 px-3.5">Department</th>
                    <th className="py-2.5 px-3.5 text-right">Active Loans</th>
                    <th className="py-2.5 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F5]">
                  {filteredMembers.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedId(m.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedMember?.id === m.id ? 'bg-[#183B65]/8' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#0A1931]">{m.universityCode}</p>
                        <p className="font-mono text-[11px] text-[#737D8A]">{m.registrationNumber}</p>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <p className="font-semibold text-[#0A1931]">{m.fullName}</p>
                        <p className="text-[11px] text-[#737D8A]">{m.memberCategory}</p>
                      </td>
                      <td className="py-3 px-3.5 text-[#183B65]">{formatAcademicSummary(m)}</td>
                      <td className="py-3 px-3.5 text-[#1E293B]">{m.department}</td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums font-medium text-[#0A1931]">
                        {m.activeLoansCount ?? 0}
                      </td>
                      <td
                        className={`py-3 px-3.5 font-medium whitespace-nowrap ${
                          m.status === 'Active' ? 'text-[#16A34A]' : 'text-[#C8102E]'
                        }`}
                      >
                        {m.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Member Profile & Borrowing History */}
        <aside className="xl:col-span-4 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-5">
          {selectedMember ? (
            <>
              <div className="border-b border-[#EEF1F5] pb-4 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#183B65]">
                    {selectedMember.universityCode} · {selectedMember.registrationNumber}
                  </p>
                  <h3 className="text-base font-bold text-[#0A1931]">{selectedMember.fullName}</h3>
                  <p className="text-xs font-medium text-[#C8102E]">{selectedMember.memberCategory}</p>
                  <p className="text-xs text-[#737D8A]">{selectedMember.department} · Card {selectedMember.cardNumber}</p>
                  <p className="text-xs text-[#737D8A]">
                    {selectedMember.email} · {selectedMember.phone}
                  </p>
                </div>
                {canManage && selectedMember.id !== user.id && (
                  <button
                    onClick={() => handleToggleStatus(selectedMember)}
                    className={`px-3 py-1.5 text-xs font-medium border rounded-sm whitespace-nowrap ${
                      selectedMember.status === 'Active'
                        ? 'border-[#C8102E]/40 text-[#C8102E] hover:bg-[#C8102E]/5'
                        : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    {selectedMember.status === 'Active' ? 'Suspend' : 'Activate'}
                  </button>
                )}
              </div>

              {/* Persisted Academic / Employment Details */}
              <div className="border border-[#DCE1E8] bg-[#F8FAFC] rounded-sm p-3.5 space-y-2 text-xs">
                <p className="font-semibold text-[#0A1931]">Academic &amp; Institutional Record</p>
                {selectedMember.memberCategory === 'UCP Student' && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                    <dt className="text-[#737D8A]">Institution</dt>
                    <dd className="font-medium text-[#0A1931]">UCP University</dd>
                    <dt className="text-[#737D8A]">Degree Type</dt>
                    <dd className="font-medium text-[#0A1931]">{selectedMember.degreeType || 'Undergraduate'}</dd>
                    <dt className="text-[#737D8A]">Programme</dt>
                    <dd className="font-medium text-[#0A1931]">{selectedMember.programme || selectedMember.department}</dd>
                    <dt className="text-[#737D8A]">Semester</dt>
                    <dd className="font-mono font-medium text-[#183B65]">{selectedMember.semester || '—'}</dd>
                    {selectedMember.academicYear && (
                      <>
                        <dt className="text-[#737D8A]">Academic Year</dt>
                        <dd className="font-medium text-[#0A1931]">{selectedMember.academicYear}</dd>
                      </>
                    )}
                    <dt className="text-[#737D8A]">Department</dt>
                    <dd className="font-medium text-[#0A1931]">{selectedMember.department}</dd>
                  </dl>
                )}
                {selectedMember.memberCategory === 'Authorized College Student' && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                    <dt className="text-[#737D8A]">Institution</dt>
                    <dd className="font-medium text-[#0A1931]">PGC College</dd>
                    <dt className="text-[#737D8A]">Class</dt>
                    <dd className="font-medium text-[#183B65]">{selectedMember.collegeClass || 'First Year'}</dd>
                    <dt className="text-[#737D8A]">Academic Year</dt>
                    <dd className="font-mono font-medium text-[#0A1931]">{selectedMember.academicYear || '—'}</dd>
                    <dt className="text-[#737D8A]">Subject Group</dt>
                    <dd className="font-medium text-[#0A1931]">{selectedMember.subjectGroup || selectedMember.department}</dd>
                  </dl>
                )}
                {selectedMember.memberCategory !== 'UCP Student' &&
                  selectedMember.memberCategory !== 'Authorized College Student' && (
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      <dt className="text-[#737D8A]">Institution</dt>
                      <dd className="font-medium text-[#0A1931]">{selectedMember.institution || 'UCP'}</dd>
                      <dt className="text-[#737D8A]">Department</dt>
                      <dd className="font-medium text-[#0A1931]">{selectedMember.department}</dd>
                      <dt className="text-[#737D8A]">Designation</dt>
                      <dd className="font-medium text-[#183B65]">{selectedMember.designation || selectedMember.memberCategory}</dd>
                      <dt className="text-[#737D8A]">Employee ID</dt>
                      <dd className="font-mono font-medium text-[#0A1931]">
                        {selectedMember.employeeId || selectedMember.registrationNumber}
                      </dd>
                    </dl>
                  )}
              </div>

              <div className="grid grid-cols-3 gap-3 text-center border border-[#DCE1E8] rounded-sm p-3 bg-[#F8FAFC]">
                <div>
                  <p className="text-[11px] text-[#737D8A]">Active Loans</p>
                  <p className="text-base font-bold tabular-nums text-[#0A1931]">
                    {memberLoans.filter((l) => !l.returnedAt).length}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#737D8A]">Total Loans</p>
                  <p className="text-base font-bold tabular-nums text-[#0A1931]">{memberLoans.length}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#737D8A]">Outstanding Fines</p>
                  <p className={`text-base font-bold tabular-nums ${memberUnpaidPaisa > 0 ? 'text-[#C8102E]' : 'text-[#16A34A]'}`}>
                    {formatMoney(memberUnpaidPaisa)}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-[#0A1931]">Borrowing History</h4>
                {memberLoans.length === 0 ? (
                  <p className="text-xs text-[#737D8A]">No loan transactions recorded for this member.</p>
                ) : (
                  <div className="divide-y divide-[#EEF1F5] border border-[#DCE1E8] rounded-sm max-h-60 overflow-y-auto">
                    {memberLoans.map((loan) => (
                      <div key={loan.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-[#0A1931] truncate">{loan.bookTitle}</p>
                          <p className="text-[11px] font-mono text-[#737D8A]">
                            {loan.barcode} · Due {formatShortDate(loan.dueAt)}
                          </p>
                        </div>
                        <span
                          className={`font-medium shrink-0 ${
                            loan.status === 'Overdue'
                              ? 'text-[#C8102E]'
                              : loan.status === 'Returned'
                                ? 'text-[#16A34A]'
                                : 'text-[#183B65]'
                          }`}
                        >
                          {loan.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#737D8A]">Select a member to inspect profile details and borrowing history.</p>
          )}
        </aside>
      </div>

      {/* Register Member Modal with Dynamic Academic Behaviour */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-[#0A1931]/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#DCE1E8] rounded-sm w-full max-w-2xl shadow-lg my-6">
            <div className="px-6 py-4 border-b border-[#EEF1F5] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A1931]">Register Library Member</h3>
              <button onClick={() => setShowCreate(false)} aria-label="Close" className="p-1 text-[#737D8A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMember} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Full Name</label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Member Category</label>
                  <select
                    value={form.memberCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value as MemberCategory;
                      setForm((f) => ({ ...f, memberCategory: nextCat }));
                    }}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                  >
                    {MEMBER_CATEGORIES.filter((c) => (user.role === 'Admin' ? true : c !== 'System Administrator')).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Member ID</label>
                  <input
                    required
                    placeholder="e.g. UCP-STU-510"
                    value={form.universityCode}
                    onChange={(e) => setForm((f) => ({ ...f, universityCode: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">
                    {isModalFacultyOrStaff ? 'Employee / Registration ID' : 'Registration Number'}
                  </label>
                  <input
                    required
                    placeholder={isModalPgcStudent ? 'e.g. PGC-BWP-2026-412' : 'e.g. BWP-BSCS-2025-110'}
                    value={form.registrationNumber}
                    onChange={(e) => setForm((f) => ({ ...f, registrationNumber: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Username</label>
                  <input
                    required
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Institutional Email</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>

                {/* Dynamic Section: UCP Student */}
                {isModalUcpStudent && academicConfig && (
                  <>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Degree Type</label>
                      <select
                        value={form.degreeType}
                        onChange={(e) => {
                          const deg = e.target.value as DegreeType;
                          const first = academicConfig.ucpProgrammes.find((p) => p.degreeType === deg);
                          setForm((f) => ({
                            ...f,
                            degreeType: deg,
                            programme: first?.name || '',
                            department: first?.department || f.department,
                          }));
                        }}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                      >
                        <option value="Undergraduate">Undergraduate</option>
                        <option value="Associate Degree">Associate Degree</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Programme</label>
                      <select
                        value={selectedProgObj?.name || form.programme}
                        onChange={(e) => {
                          const prog = academicConfig.ucpProgrammes.find((p) => p.name === e.target.value);
                          setForm((f) => ({
                            ...f,
                            programme: e.target.value,
                            department: prog?.department || f.department,
                          }));
                        }}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                      >
                        {ucpProgrammesForDegree.map((p) => (
                          <option key={p.id} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Semester</label>
                      <select
                        value={form.semester}
                        onChange={(e) => setForm((f) => ({ ...f, semester: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                      >
                        {ucpSemestersForDegree.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Department (Auto-Populated)</label>
                      <input
                        readOnly
                        value={selectedProgObj?.department || form.department}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-[#F8FAFC] text-[#0A1931]"
                      />
                    </div>
                    {selectedProgObj?.requiresAcademicYear && (
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-[#1E293B] mb-1">Academic Year / Class</label>
                        <select
                          value={form.academicYear || academicConfig.ucpAcademicYears[0] || ''}
                          onChange={(e) => setForm((f) => ({ ...f, academicYear: e.target.value }))}
                          className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                        >
                          {academicConfig.ucpAcademicYears.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                )}

                {/* Dynamic Section: PGC Student (No Semester Fields) */}
                {isModalPgcStudent && academicConfig && (
                  <>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Class</label>
                      <select
                        value={form.collegeClass}
                        onChange={(e) => setForm((f) => ({ ...f, collegeClass: e.target.value as CollegeClass }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                      >
                        {academicConfig.pgcClasses.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Academic Year</label>
                      <select
                        value={form.pgcAcademicYear}
                        onChange={(e) => setForm((f) => ({ ...f, pgcAcademicYear: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                      >
                        {academicConfig.pgcAcademicYears.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-[#1E293B] mb-1">Subject Group</label>
                      <select
                        value={form.subjectGroup}
                        onChange={(e) => setForm((f) => ({ ...f, subjectGroup: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                      >
                        {academicConfig.pgcSubjectGroups.map((grp) => (
                          <option key={grp} value={grp}>
                            {grp}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {/* Dynamic Section: Faculty & Staff (No Student Class / Semester Fields) */}
                {isModalFacultyOrStaff && (
                  <>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Department</label>
                      <input
                        required
                        value={form.department}
                        onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">Designation</label>
                      <input
                        required
                        placeholder="e.g. Assistant Professor"
                        value={form.designation}
                        onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-[#1E293B] mb-1">Employee ID</label>
                      <input
                        required
                        placeholder="e.g. BWP-EMP-2026-021"
                        value={form.employeeId}
                        onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
                        className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Contact Number</label>
                  <input
                    required
                    placeholder="+92 300 0000000"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E293B] mb-1">Initial Account Password (min. 8 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF1F5]">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 border border-[#CBD5E1] rounded-sm">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0A1931] text-white font-medium rounded-sm">
                  Register Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
