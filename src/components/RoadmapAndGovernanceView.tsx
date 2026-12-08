import React from 'react';
import {
  ROADMAP_PHASES,
  RISK_REGISTER,
  SECURITY_CONTROLS,
  TEST_SUITES,
} from '../data/schemaAndTreeData';

export const RoadmapView: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">12-Week Incremental Delivery Roadmap</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Critical path progresses from C++/SQLite Foundation (P1) through Auth &amp; Circulation (P2–P3) before layering Analytics &amp; Express AI (P4–P5).
          </p>
        </div>
        <span className="text-xs font-mono text-slate-600 tabular-nums">6 Phases · 12 Weeks · Gate-Verified</span>
      </div>

      <div className="space-y-4">
        {ROADMAP_PHASES.map((phase) => (
          <div key={phase.id} className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 space-y-1.5">
              <p className="text-xs font-mono text-blue-700 tabular-nums">
                {phase.phase} · {phase.weeks}
              </p>
              <h4 className="text-base font-semibold text-slate-900">{phase.title}</h4>
              <p className="text-xs text-slate-500 pt-1">
                <span className="font-medium text-slate-700">Dependencies:</span> {phase.dependencies.join(' · ')}
              </p>
            </div>
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold text-slate-500 mb-1.5">Engineering Deliverables</p>
              <ul className="space-y-1">
                {phase.deliverables.map((d) => (
                  <li key={d} className="text-xs text-slate-700 leading-relaxed">
                    • {d}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:col-span-3 bg-slate-50 border border-slate-200 rounded-md p-3.5">
              <p className="text-xs font-semibold text-slate-600 mb-1">Phase Exit Criteria</p>
              <p className="text-xs text-slate-700 leading-relaxed">{phase.exitCriteria}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const GovernanceView: React.FC = () => {
  return (
    <div className="space-y-8">
      {/* Risk Register */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Architectural &amp; Operational Risk Register</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Technical, security, AI-hallucination, and campus network failure modes with concrete engineering mitigations.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Risk Statement</th>
                <th className="py-2.5 px-4">Likelihood</th>
                <th className="py-2.5 px-4">Impact</th>
                <th className="py-2.5 px-4">Mitigation Strategy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {RISK_REGISTER.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{r.id}</td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{r.category}</td>
                  <td className="py-3 px-4 font-medium text-slate-900 max-w-xs">{r.risk}</td>
                  <td className={`py-3 px-4 font-medium whitespace-nowrap ${r.likelihood === 'High' ? 'text-amber-700' : 'text-slate-600'}`}>
                    {r.likelihood}
                  </td>
                  <td className={`py-3 px-4 font-medium whitespace-nowrap ${r.impact === 'Critical' ? 'text-red-700' : 'text-amber-700'}`}>
                    {r.impact}
                  </td>
                  <td className="py-3 px-4 text-slate-600 leading-relaxed max-w-md">{r.mitigation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Security Requirements Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Security Controls &amp; Threat Mitigations</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Defense-in-depth spanning Argon2id storage, prepared SQLite statements, service-layer RBAC, and Express Gemini isolation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Domain</th>
                <th className="py-2.5 px-4">Threat Vector</th>
                <th className="py-2.5 px-4">Security Control</th>
                <th className="py-2.5 px-4">Implementation Specification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {SECURITY_CONTROLS.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{s.id}</td>
                  <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">{s.domain}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-xs">{s.threat}</td>
                  <td className="py-3 px-4 font-semibold text-blue-700 whitespace-nowrap">{s.control}</td>
                  <td className="py-3 px-4 text-slate-700 leading-relaxed max-w-md">{s.implementationDetail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Testing Requirements */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Multi-Layer Testing &amp; Verification Requirements</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Automated verification across C++20 OOP domain logic, SQLite WAL concurrency, Qt Widgets UI, and Express API contracts.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Verification Layer</th>
                <th className="py-2.5 px-4">Framework</th>
                <th className="py-2.5 px-4">Scope &amp; Key Assertions</th>
                <th className="py-2.5 px-4">Coverage Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {TEST_SUITES.map((t) => (
                <tr key={t.layer} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{t.layer}</td>
                  <td className="py-3 px-4 font-mono text-blue-700 whitespace-nowrap">{t.framework}</td>
                  <td className="py-3 px-4 space-y-1 max-w-xl">
                    <p className="text-slate-700">{t.scope}</p>
                    <p className="text-slate-500">{t.keyAssertions}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-emerald-700 whitespace-nowrap tabular-nums">
                    {t.targetCoverage}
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
