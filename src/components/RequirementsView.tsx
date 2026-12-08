import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  SRS_OVERVIEW_SECTIONS,
  ROLE_DEFINITIONS,
  RBAC_MATRIX,
  FUNCTIONAL_REQUIREMENTS,
  NON_FUNCTIONAL_REQUIREMENTS,
  RoleType,
  PriorityLevel,
} from '../data/srsData';

export const OverviewSrsView: React.FC = () => {
  return (
    <div className="space-y-8">
      {/* KPI / Architecture Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Institutional Roles', value: '4', detail: 'Admin · Librarian · Teacher · Student' },
          { label: 'Core Subsystems', value: '11', detail: '8 Local ACID · 3 Online Gemini AI' },
          { label: 'Specified Requirements', value: `${FUNCTIONAL_REQUIREMENTS.length + NON_FUNCTIONAL_REQUIREMENTS.length}`, detail: `${FUNCTIONAL_REQUIREMENTS.length} Functional · ${NON_FUNCTIONAL_REQUIREMENTS.length} Non-Functional` },
          { label: 'SQLite Normalized Tables', value: '11 + FTS5', detail: 'WAL Mode · Foreign Keys Enforced' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{stat.value}</p>
            <p className="text-xs text-slate-500 mt-1">{stat.detail}</p>
          </div>
        ))}
      </div>

      {/* IEEE 830 SRS Narrative Sections */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {SRS_OVERVIEW_SECTIONS.map((sec) => (
          <div key={sec.id} className="p-6 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                {sec.number}. {sec.title}
              </h3>
              <span className="text-xs text-slate-500">{sec.summary}</span>
            </div>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} className="text-sm text-slate-700 leading-relaxed max-w-4xl">
                {p}
              </p>
            ))}
            {sec.bulletPoints && (
              <ul className="space-y-1.5 pt-1">
                {sec.bulletPoints.map((bp) => (
                  <li key={bp} className="text-sm text-slate-700 leading-relaxed">
                    • {bp}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>

      {/* Role Policy Matrix */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">User Classes &amp; Default Lending Policies</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Stored in SQLite LENDING_POLICY and configurable dynamically from the Admin Dashboard.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ROLE_DEFINITIONS.map((r) => (
            <div key={r.role} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
                <h4 className="text-base font-semibold text-slate-900">{r.role}</h4>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  Quota {r.borrowQuota} · {r.loanDays}d Loan · {r.dailyFineRate}/day · {r.renewalLimit} Renewals
                </span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{r.summary}</p>
              <ul className="space-y-1">
                {r.capabilities.map((cap) => (
                  <li key={cap} className="text-xs text-slate-600 leading-relaxed">
                    • {cap}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* RBAC Matrix Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Role-Based Access Control (RBAC) Permission Matrix</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforced both in Qt Workspace navigation visibility and C++ Service-layer PermissionGuard checks.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Module</th>
                <th className="py-2.5 px-4">Capability / Action</th>
                <th className="py-2.5 px-4">Admin</th>
                <th className="py-2.5 px-4">Librarian</th>
                <th className="py-2.5 px-4">Teacher</th>
                <th className="py-2.5 px-4">Student</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.action} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{row.module}</td>
                  <td className="py-2.5 px-4 text-slate-700">{row.action}</td>
                  <td className="py-2.5 px-4 font-mono text-emerald-700">{row.admin}</td>
                  <td className={`py-2.5 px-4 font-mono ${row.librarian === 'Denied' ? 'text-slate-400' : 'text-slate-800'}`}>{row.librarian}</td>
                  <td className={`py-2.5 px-4 font-mono ${row.teacher === 'Denied' ? 'text-slate-400' : 'text-blue-700'}`}>{row.teacher}</td>
                  <td className={`py-2.5 px-4 font-mono ${row.student === 'Denied' ? 'text-slate-400' : 'text-blue-700'}`}>{row.student}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export const RequirementsView: React.FC = () => {
  const [reqTab, setReqTab] = useState<'functional' | 'nonfunctional'>('functional');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleType | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'All'>('All');
  const [nfrCategory, setNfrCategory] = useState<string>('All');

  const filteredFR = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FUNCTIONAL_REQUIREMENTS.filter((item) => {
      if (roleFilter !== 'All' && !item.roles.includes(roleFilter)) return false;
      if (priorityFilter !== 'All' && item.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.moduleName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [query, roleFilter, priorityFilter]);

  const filteredNFR = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NON_FUNCTIONAL_REQUIREMENTS.filter((item) => {
      if (nfrCategory !== 'All' && item.category !== nfrCategory) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.specification.toLowerCase().includes(q)
      );
    });
  }, [query, nfrCategory]);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setReqTab('functional')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              reqTab === 'functional' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Functional ({FUNCTIONAL_REQUIREMENTS.length})
          </button>
          <button
            onClick={() => setReqTab('nonfunctional')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              reqTab === 'nonfunctional' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Non-Functional ({NON_FUNCTIONAL_REQUIREMENTS.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter requirements..."
              aria-label="Filter requirements"
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 w-56"
            />
          </div>

          {reqTab === 'functional' ? (
            <>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleType | 'All')}
                aria-label="Filter by role"
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="All">All Roles</option>
                <option value="Admin">Admin</option>
                <option value="Librarian">Librarian</option>
                <option value="Teacher">Teacher</option>
                <option value="Student">Student</option>
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as PriorityLevel | 'All')}
                aria-label="Filter by MoSCoW priority"
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="All">All Priorities</option>
                <option value="Must">Must Have</option>
                <option value="Should">Should Have</option>
                <option value="Could">Could Have</option>
              </select>
            </>
          ) : (
            <select
              value={nfrCategory}
              onChange={(e) => setNfrCategory(e.target.value)}
              aria-label="Filter by NFR category"
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="All">All Categories</option>
              <option value="Performance">Performance</option>
              <option value="Security">Security</option>
              <option value="Reliability">Reliability</option>
              <option value="Usability">Usability</option>
              <option value="Maintainability">Maintainability</option>
              <option value="Portability">Portability</option>
            </select>
          )}
        </div>
      </div>

      {reqTab === 'functional' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredFR.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900">No matching functional requirements</p>
              <p className="text-xs text-slate-500">Adjust the search query, role, or priority filter.</p>
              <button
                onClick={() => {
                  setQuery('');
                  setRoleFilter('All');
                  setPriorityFilter('All');
                }}
                className="mt-2 px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">ID</th>
                    <th className="py-2.5 px-4">Module</th>
                    <th className="py-2.5 px-4">Specification &amp; Acceptance Criteria</th>
                    <th className="py-2.5 px-4">Roles</th>
                    <th className="py-2.5 px-4">Priority</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredFR.map((fr) => (
                    <tr key={fr.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        {fr.id}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {fr.moduleId} · {fr.moduleName}
                      </td>
                      <td className="py-3 px-4 space-y-1 max-w-xl">
                        <p className="font-semibold text-slate-900">{fr.title}</p>
                        <p className="text-slate-700 leading-relaxed">{fr.description}</p>
                        <p className="text-slate-500 leading-relaxed">
                          <span className="font-medium text-slate-700">Acceptance:</span> {fr.acceptanceCriteria}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{fr.roles.join(' · ')}</td>
                      <td
                        className={`py-3 px-4 font-medium whitespace-nowrap ${
                          fr.priority === 'Must'
                            ? 'text-blue-700'
                            : fr.priority === 'Should'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {fr.priority}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredNFR.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900">No matching non-functional requirements</p>
              <button
                onClick={() => {
                  setQuery('');
                  setNfrCategory('All');
                }}
                className="mt-2 px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">ID</th>
                    <th className="py-2.5 px-4">Quality Attribute</th>
                    <th className="py-2.5 px-4">Measurable Specification</th>
                    <th className="py-2.5 px-4">Verification Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredNFR.map((nfr) => (
                    <tr key={nfr.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        {nfr.id}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap font-medium">{nfr.category}</td>
                      <td className="py-3 px-4 space-y-1 max-w-lg">
                        <p className="font-semibold text-slate-900">{nfr.title}</p>
                        <p className="text-slate-700 leading-relaxed">{nfr.specification}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-sm leading-relaxed">{nfr.verificationMethod}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
