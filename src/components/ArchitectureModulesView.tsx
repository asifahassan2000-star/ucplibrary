import React, { useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { ARCHITECTURE_LAYERS, CORE_MODULES, AI_SEQUENCE_FLOW } from '../data/architectureData';

export const SystemArchitectureView: React.FC = () => {
  return (
    <div className="space-y-8">
      {/* 4-Tier Layered Architecture Stack */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Four-Tier Hybrid Desktop &amp; AI Gateway Architecture</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforces Dependency Inversion: Qt UI depends on Application Services, Services depend on pure virtual Repositories, and Gemini API keys never enter the C++ binary.
          </p>
        </div>

        <div className="space-y-3">
          {ARCHITECTURE_LAYERS.map((layer, index) => (
            <React.Fragment key={layer.id}>
              <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-4 space-y-1">
                  <p className="text-xs font-mono text-blue-700">{layer.tier}</p>
                  <h4 className="text-base font-semibold text-slate-900">{layer.name}</h4>
                  <p className="text-xs font-mono text-slate-500 pt-1">{layer.technology}</p>
                </div>
                <div className="lg:col-span-5">
                  <p className="text-xs font-semibold text-slate-500 mb-1.5">Responsibilities</p>
                  <ul className="space-y-1">
                    {layer.responsibilities.map((r) => (
                      <li key={r} className="text-xs text-slate-700 leading-relaxed">
                        • {r}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="lg:col-span-3">
                  <p className="text-xs font-semibold text-slate-500 mb-1.5">Contracts &amp; Boundaries</p>
                  <ul className="space-y-1">
                    {layer.interfaces.map((iface) => (
                      <li key={iface} className="text-xs font-mono text-slate-600 leading-relaxed">
                        {iface}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              {index < ARCHITECTURE_LAYERS.length - 1 && (
                <div className="flex justify-center text-slate-400">
                  <ArrowDown className="w-4 h-4" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </section>

      {/* AI Sequence Flow */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">End-to-End Request Flow: AI Natural-Language Search</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Demonstrates non-blocking Qt networking, Express JWT/Zod protection, and parameterized local SQLite execution.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {AI_SEQUENCE_FLOW.map((step) => (
            <div key={step.step} className="p-4 px-6 flex flex-col md:flex-row md:items-center gap-3 md:gap-6">
              <span className="text-xs font-mono font-semibold text-blue-700 tabular-nums shrink-0 w-16">
                Step 0{step.step}
              </span>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-900 min-w-[260px]">
                <span>{step.from}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{step.to}</span>
              </div>
              <div className="space-y-0.5 flex-1">
                <p className="text-xs font-semibold text-slate-800">{step.action}</p>
                <p className="text-xs text-slate-600">{step.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export const ModuleBreakdownView: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>(CORE_MODULES[0].id);
  const active = CORE_MODULES.find((m) => m.id === selectedId) ?? CORE_MODULES[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Module List */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
        {CORE_MODULES.map((mod) => {
          const isSelected = mod.id === active.id;
          return (
            <button
              key={mod.id}
              onClick={() => setSelectedId(mod.id)}
              className={`w-full text-left px-4 py-3.5 transition-colors flex items-start justify-between gap-3 ${
                isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
              }`}
            >
              <div className="space-y-0.5">
                <p className="text-xs font-mono text-slate-500">
                  {mod.code} · {mod.actors.join(' / ')}
                </p>
                <p className={`text-sm font-semibold ${isSelected ? 'text-blue-800' : 'text-slate-900'}`}>
                  {mod.name}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 shrink-0 mt-1">
                {mod.expressEndpoints[0].startsWith('POST') ? 'Online AI' : 'Local'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Module Detail Inspector */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="border-b border-slate-100 pb-4 space-y-1">
          <p className="text-xs font-mono text-blue-700">
            {active.code} · Authorized Actors: {active.actors.join(', ')}
          </p>
          <h3 className="text-xl font-semibold text-slate-900">{active.name}</h3>
          <p className="text-sm text-slate-700 leading-relaxed pt-1">{active.description}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">C++20 Domain &amp; Service Classes</h4>
            <ul className="space-y-1">
              {active.cppClasses.map((c) => (
                <li key={c} className="text-xs font-mono text-slate-800">
                  • {c}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">Qt 6 Widgets Components</h4>
            <ul className="space-y-1">
              {active.qtWidgets.map((w) => (
                <li key={w} className="text-xs font-mono text-slate-800">
                  • {w}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">SQLite Tables &amp; Indexes</h4>
            <ul className="space-y-1">
              {active.sqliteTables.map((t) => (
                <li key={t} className="text-xs font-mono text-slate-800">
                  • {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">Express AI Endpoints</h4>
            <ul className="space-y-1">
              {active.expressEndpoints.map((ep) => (
                <li key={ep} className="text-xs font-mono text-blue-700">
                  • {ep}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <h4 className="text-xs font-semibold text-slate-500 mb-2">Architectural Invariants &amp; Business Rules</h4>
          <ul className="space-y-1.5">
            {active.keyRules.map((rule) => (
              <li key={rule} className="text-sm text-slate-700 leading-relaxed">
                • {rule}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
