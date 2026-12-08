import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Folder, FileCode2, Copy, Check } from 'lucide-react';
import {
  PROJECT_FOLDER_TREE,
  SQLITE_SCHEMA_DDL,
  DB_CONSTRAINTS,
  FolderNode,
} from '../data/schemaAndTreeData';

const TreeBranch: React.FC<{
  node: FolderNode;
  depth: number;
  selectedPath: string;
  onSelect: (node: FolderNode) => void;
}> = ({ node, depth, selectedPath, onSelect }) => {
  const [expanded, setExpanded] = useState(depth < 3);
  const isDir = node.type === 'dir';
  const isSelected = selectedPath === node.path;

  return (
    <div>
      <button
        onClick={() => {
          onSelect(node);
          if (isDir) setExpanded((e) => !e);
        }}
        style={{ paddingLeft: `${depth * 16 + 12}px` }}
        className={`w-full text-left py-1.5 pr-3 flex items-center gap-2 text-xs transition-colors ${
          isSelected ? 'bg-blue-50 text-blue-800 font-medium' : 'text-slate-700 hover:bg-slate-50'
        }`}
      >
        {isDir ? (
          expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        {isDir ? (
          <Folder className="w-3.5 h-3.5 text-blue-600 shrink-0" />
        ) : (
          <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
        <span className="font-mono truncate">{node.name}</span>
      </button>
      {isDir && expanded && node.children && (
        <div>
          {node.children.map((child) => (
            <TreeBranch
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const FolderStructureView: React.FC = () => {
  const [selectedNode, setSelectedNode] = useState<FolderNode>(PROJECT_FOLDER_TREE[0]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-xs font-semibold text-slate-700">Monorepo Project Tree</h3>
        </div>
        <div className="py-2 max-h-[600px] overflow-y-auto">
          {PROJECT_FOLDER_TREE.map((node) => (
            <TreeBranch
              key={node.path}
              node={node}
              depth={0}
              selectedPath={selectedNode.path}
              onSelect={setSelectedNode}
            />
          ))}
        </div>
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <p className="text-xs font-mono text-blue-700">{selectedNode.path}</p>
          <h3 className="text-lg font-semibold text-slate-900 mt-0.5">{selectedNode.name}</h3>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">{selectedNode.purpose}</p>

        {selectedNode.snippet ? (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold text-slate-500">Architectural Interface Preview</p>
            <pre className="bg-slate-900 text-slate-100 rounded-md p-4 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{selectedNode.snippet}</code>
            </pre>
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-xs text-slate-600">
            Select CMakeLists.txt, CirculationService.hpp, or geminiService.ts in the tree to view reference C++20 / TypeScript contracts.
          </div>
        )}
      </div>
    </div>
  );
};

export const SqliteSchemaView: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SQLITE_SCHEMA_DDL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Database Constraints Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Database Integrity Constraints &amp; ACID Guarantees</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforced natively by SQLite 3.45+ under PRAGMA foreign_keys = ON and Write-Ahead Logging (WAL).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Table</th>
                <th className="py-2.5 px-4">Constraint / Index</th>
                <th className="py-2.5 px-4">Mechanism</th>
                <th className="py-2.5 px-4">Engineering Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {DB_CONSTRAINTS.map((c) => (
                <tr key={c.constraint} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">{c.table}</td>
                  <td className="py-3 px-4 font-mono text-blue-700 max-w-sm">{c.constraint}</td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{c.enforcement}</td>
                  <td className="py-3 px-4 text-slate-600 leading-relaxed max-w-md">{c.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Complete SQLite DDL */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Production SQLite DDL Migration Script (001_initial_schema.sql)</h3>
            <p className="text-xs text-slate-500">11 Relational Tables · FTS5 Virtual Table · Sync Triggers · Partial Unique Loan Index</p>
          </div>
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied DDL' : 'Copy SQL'}
          </button>
        </div>
        <pre className="bg-slate-900 text-slate-100 p-5 text-xs font-mono overflow-x-auto leading-relaxed max-h-[540px]">
          <code>{SQLITE_SCHEMA_DDL}</code>
        </pre>
      </section>
    </div>
  );
};
