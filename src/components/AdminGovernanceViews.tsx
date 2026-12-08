import React, { useEffect, useMemo, useState } from 'react';
import { Building2, GraduationCap, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type {
  AcademicConfig,
  DegreeType,
  InstitutionCode,
  InstitutionDirectoryPayload,
  UserRecord,
} from '../types/library';

export const AcademicProgrammesView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const isAdmin = user.role === 'Admin';
  const [config, setConfig] = useState<AcademicConfig | null>(null);
  const [search, setSearch] = useState('');
  const [degreeFilter, setDegreeFilter] = useState<'All' | DegreeType>('All');
  const [newProgName, setNewProgName] = useState('');
  const [newProgDept, setNewProgDept] = useState('');
  const [newProgDegree, setNewProgDegree] = useState<DegreeType>('Undergraduate');
  const [newProgNeedsYear, setNewProgNeedsYear] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = async () => {
    try {
      const res = await api.academicConfig();
      setConfig(res.academicConfig);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const filteredProgrammes = useMemo(() => {
    if (!config) return [];
    const q = search.trim().toLowerCase();
    return config.ucpProgrammes.filter((p) => {
      if (degreeFilter !== 'All' && p.degreeType !== degreeFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.department.toLowerCase().includes(q);
    });
  }, [config, search, degreeFilter]);

  const undergradCount = config?.ucpProgrammes.filter((p) => p.degreeType === 'Undergraduate').length ?? 0;
  const adpCount = config?.ucpProgrammes.filter((p) => p.degreeType === 'Associate Degree').length ?? 0;

  const handleSaveConfig = async () => {
    if (!config) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateAcademicConfig(config);
      setConfig(res.academicConfig);
      setNotice('Official UCP programmes, semesters, and PGC academic cohorts updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddProgramme = (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || !newProgName.trim() || !newProgDept.trim()) return;
    const id = newProgName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (config.ucpProgrammes.some((p) => p.name.toLowerCase() === newProgName.trim().toLowerCase())) {
      setError('Duplicate programme name is not permitted.');
      return;
    }
    setError(null);
    setConfig({
      ...config,
      ucpProgrammes: [
        ...config.ucpProgrammes,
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
        <div className="bg-[#C8102E]/5 border border-[#C8102E]/30 text-[#9B0C23] text-xs px-4 py-2.5 rounded-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE1E8] rounded-sm p-4">
          <p className="text-xs text-[#737D8A]">Undergraduate Programmes</p>
          <p className="text-2xl font-bold text-[#0A1931] tabular-nums mt-1">{undergradCount}</p>
        </div>
        <div className="bg-white border border-[#DCE1E8] rounded-sm p-4">
          <p className="text-xs text-[#737D8A]">Associate Degree Programmes</p>
          <p className="text-2xl font-bold text-[#183B65] tabular-nums mt-1">{adpCount}</p>
        </div>
        <div className="bg-white border border-[#DCE1E8] rounded-sm p-4">
          <p className="text-xs text-[#737D8A]">PGC Intermediate Classes</p>
          <p className="text-2xl font-bold text-[#0A1931] tabular-nums mt-1">
            {config?.pgcClasses.length ?? 2}
          </p>
        </div>
      </div>

      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF1F5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-4 h-4 text-[#183B65]" />
            <div>
              <h3 className="text-sm font-semibold text-[#0A1931]">Official UCP Academic Programmes</h3>
              <p className="text-xs text-[#737D8A]">
                Authoritative Undergraduate &amp; Associate Degree directory used in registration and book tagging
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              onClick={handleSaveConfig}
              disabled={saving}
              className="px-4 py-1.5 text-xs font-medium bg-[#0A1931] hover:bg-[#183B65] text-white rounded-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Programme Changes'}
            </button>
          )}
        </div>

        <div className="p-4 border-b border-[#EEF1F5] bg-[#F8FAFC] flex flex-wrap items-center gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search programme or department..."
              className="pl-8 pr-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white w-64"
            />
          </div>
          <div className="flex items-center gap-1 bg-white border border-[#DCE1E8] p-1 rounded-sm">
            {(['All', 'Undergraduate', 'Associate Degree'] as const).map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => setDegreeFilter(deg)}
                className={`px-3 py-1 rounded-xs font-medium ${
                  degreeFilter === deg ? 'bg-[#0A1931] text-white' : 'text-[#737D8A]'
                }`}
              >
                {deg}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                <th className="py-2.5 px-4">Programme Name</th>
                <th className="py-2.5 px-4">Degree Type</th>
                <th className="py-2.5 px-4">Department</th>
                {isAdmin && <th className="py-2.5 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F5]">
              {filteredProgrammes.map((prog) => (
                <tr key={prog.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-4 font-semibold text-[#0A1931]">{prog.name}</td>
                  <td className="py-2.5 px-4 text-[#183B65]">{prog.degreeType}</td>
                  <td className="py-2.5 px-4 text-[#1E293B]">{prog.department}</td>
                  {isAdmin && (
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          config &&
                          setConfig({
                            ...config,
                            ucpProgrammes: config.ucpProgrammes.filter((p) => p.id !== prog.id),
                          })
                        }
                        aria-label={`Remove ${prog.name}`}
                        className="text-[#737D8A] hover:text-[#C8102E] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isAdmin && (
          <form onSubmit={handleAddProgramme} className="p-4 bg-[#F8FAFC] border-t border-[#DCE1E8] flex flex-wrap items-center gap-2 text-xs">
            <input
              required
              placeholder="New Programme Name"
              value={newProgName}
              onChange={(e) => setNewProgName(e.target.value)}
              className="px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white flex-1 min-w-[200px]"
            />
            <input
              required
              placeholder="Department"
              value={newProgDept}
              onChange={(e) => setNewProgDept(e.target.value)}
              className="px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white w-48"
            />
            <select
              value={newProgDegree}
              onChange={(e) => setNewProgDegree(e.target.value as DegreeType)}
              className="px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
            >
              <option value="Undergraduate">Undergraduate</option>
              <option value="Associate Degree">Associate Degree</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-[#1E293B] px-2">
              <input
                type="checkbox"
                checked={newProgNeedsYear}
                onChange={(e) => setNewProgNeedsYear(e.target.checked)}
              />
              Academic Year Field
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#183B65] hover:bg-[#0A1931] text-white rounded-sm font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Programme
            </button>
          </form>
        )}
      </section>
    </div>
  );
};

export const InstitutionManagementView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const isAdmin = user.role === 'Admin';
  const [directory, setDirectory] = useState<InstitutionDirectoryPayload | null>(null);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptInst, setNewDeptInst] = useState<InstitutionCode>('UCP');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDirectory = async () => {
    try {
      const res = await api.institutions();
      setDirectory(res);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, []);

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.addDepartment({ name: newDeptName.trim(), institutionCode: newDeptInst });
      setNotice(`Added ${res.department.institutionCode} department "${res.department.name}".`);
      setNewDeptName('');
      await loadDirectory();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-[#C8102E]/5 border border-[#C8102E]/30 text-[#9B0C23] text-xs px-4 py-2.5 rounded-sm">
          {error}
        </div>
      )}

      {directory && (
        <>
          {/* Institutions */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {directory.institutions.map((inst) => (
              <div key={inst.id} className="bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#183B65]" />
                    <h3 className="text-sm font-bold text-[#0A1931]">{inst.name}</h3>
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-mono bg-[#0A1931] text-white rounded-xs">
                    {inst.code}
                  </span>
                </div>
                <p className="text-xs text-[#737D8A]">
                  Campus: {inst.campusName} · Label: {inst.shortLabel}
                </p>
              </div>
            ))}
          </section>

          {/* Member Categories Table (8 Official Categories) */}
          <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
              <h3 className="text-sm font-semibold text-[#0A1931]">
                Official Member Categories &amp; Role Separation ({directory.memberCategories.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Member Category</th>
                    <th className="py-2.5 px-4">Institution</th>
                    <th className="py-2.5 px-4">Default System Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F5]">
                  {directory.memberCategories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono text-[#737D8A]">{cat.code}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#0A1931]">{cat.name}</td>
                      <td className="py-2.5 px-4 font-mono text-[#183B65]">{cat.institutionCode}</td>
                      <td className="py-2.5 px-4 font-mono text-[#1E293B]">{cat.defaultRole}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Departments Directory */}
          <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EEF1F5] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0A1931]">
                Academic &amp; Administrative Departments ({directory.departments.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#DCE1E8] bg-[#F8FAFC] font-semibold text-[#737D8A]">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Department Name</th>
                    <th className="py-2.5 px-4">Institution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F5]">
                  {directory.departments.map((d) => (
                    <tr key={d.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-4 font-mono text-[#737D8A]">{d.code}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0A1931]">{d.name}</td>
                      <td className="py-2.5 px-4 font-mono text-[#183B65]">{d.institutionCode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {isAdmin && (
              <form
                onSubmit={handleAddDepartment}
                className="p-4 bg-[#F8FAFC] border-t border-[#DCE1E8] flex flex-wrap items-center gap-2 text-xs"
              >
                <input
                  required
                  placeholder="New department name..."
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  className="px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white flex-1 min-w-[200px]"
                />
                <select
                  value={newDeptInst}
                  onChange={(e) => setNewDeptInst(e.target.value as InstitutionCode)}
                  className="px-3 py-1.5 border border-[#CBD5E1] rounded-sm bg-white"
                >
                  <option value="UCP">UCP University</option>
                  <option value="PGC">PGC College</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0A1931] hover:bg-[#183B65] text-white rounded-sm font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Department
                </button>
              </form>
            )}
          </section>
        </>
      )}
    </div>
  );
};
