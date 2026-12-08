import {
  SRS_OVERVIEW_SECTIONS,
  ROLE_DEFINITIONS,
  RBAC_MATRIX,
  FUNCTIONAL_REQUIREMENTS,
  NON_FUNCTIONAL_REQUIREMENTS,
} from '../data/srsData';
import { ARCHITECTURE_LAYERS, CORE_MODULES, AI_SEQUENCE_FLOW } from '../data/architectureData';
import {
  SQLITE_SCHEMA_DDL,
  ROADMAP_PHASES,
  RISK_REGISTER,
  SECURITY_CONTROLS,
  DB_CONSTRAINTS,
  TEST_SUITES,
} from '../data/schemaAndTreeData';

export function buildFullSrsMarkdown(): string {
  const lines: string[] = [];

  lines.push('# University Library Management System (ULMS)');
  lines.push('## Enterprise Software Requirements Specification & Architecture Blueprint');
  lines.push('');
  lines.push('**Stack:** C++20 · Qt 6 Widgets · SQLite 3 (WAL + FTS5) · Node.js + Express · Google Gemini API');
  lines.push('**Roles:** Admin · Librarian · Teacher · Student');
  lines.push('');

  lines.push('---');
  lines.push('## 1. Software Requirements Specification (IEEE 830 / ISO 29148)');
  for (const sec of SRS_OVERVIEW_SECTIONS) {
    lines.push(`### ${sec.number} ${sec.title}`);
    lines.push(`*${sec.summary}*`);
    lines.push('');
    for (const p of sec.paragraphs) {
      lines.push(p);
      lines.push('');
    }
    if (sec.bulletPoints) {
      for (const b of sec.bulletPoints) {
        lines.push(`- ${b}`);
      }
      lines.push('');
    }
  }

  lines.push('### 1.5 User Classes & Lending Policies');
  lines.push('| Role | Borrow Quota | Loan Days | Daily Fine | Max Renewals | Summary |');
  lines.push('| --- | ---: | ---: | ---: | ---: | --- |');
  for (const r of ROLE_DEFINITIONS) {
    lines.push(`| ${r.role} | ${r.borrowQuota} | ${r.loanDays} | ${r.dailyFineRate} | ${r.renewalLimit} | ${r.summary} |`);
  }
  lines.push('');

  lines.push('### 1.6 Role-Based Access Control (RBAC) Matrix');
  lines.push('| Module | Action | Admin | Librarian | Teacher | Student |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const row of RBAC_MATRIX) {
    lines.push(`| ${row.module} | ${row.action} | ${row.admin} | ${row.librarian} | ${row.teacher} | ${row.student} |`);
  }
  lines.push('');

  lines.push('---');
  lines.push('## 2. Functional & Non-Functional Requirements');
  lines.push('### 2.1 Functional Requirements');
  for (const fr of FUNCTIONAL_REQUIREMENTS) {
    lines.push(`- **${fr.id} [${fr.priority}] — ${fr.title}** (${fr.moduleName} · Roles: ${fr.roles.join(', ')})`);
    lines.push(`  - *Requirement:* ${fr.description}`);
    lines.push(`  - *Acceptance Criteria:* ${fr.acceptanceCriteria}`);
  }
  lines.push('');

  lines.push('### 2.2 Non-Functional Requirements');
  for (const nfr of NON_FUNCTIONAL_REQUIREMENTS) {
    lines.push(`- **${nfr.id} (${nfr.category}) — ${nfr.title}**`);
    lines.push(`  - *Specification:* ${nfr.specification}`);
    lines.push(`  - *Verification:* ${nfr.verificationMethod}`);
  }
  lines.push('');

  lines.push('---');
  lines.push('## 3. System Architecture');
  for (const layer of ARCHITECTURE_LAYERS) {
    lines.push(`### ${layer.tier}: ${layer.name}`);
    lines.push(`**Technologies:** ${layer.technology}`);
    for (const r of layer.responsibilities) {
      lines.push(`- ${r}`);
    }
    lines.push('');
  }

  lines.push('### 3.1 AI Natural-Language Search Sequence Flow');
  for (const s of AI_SEQUENCE_FLOW) {
    lines.push(`${s.step}. **${s.from} -> ${s.to}**: *${s.action}* — ${s.detail}`);
  }
  lines.push('');

  lines.push('---');
  lines.push('## 4. Module Breakdown (11 Core Modules)');
  for (const mod of CORE_MODULES) {
    lines.push(`### ${mod.code}: ${mod.name}`);
    lines.push(mod.description);
    lines.push(`- **Actors:** ${mod.actors.join(', ')}`);
    lines.push(`- **C++ Classes:** \`${mod.cppClasses.join('`, `')}\``);
    lines.push(`- **Qt Widgets:** \`${mod.qtWidgets.join('`, `')}\``);
    lines.push(`- **SQLite Tables:** \`${mod.sqliteTables.join('`, `')}\``);
    lines.push(`- **Express Endpoints:** \`${mod.expressEndpoints.join('`, `')}\``);
    for (const kr of mod.keyRules) {
      lines.push(`  - ${kr}`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('## 5. SQLite Database Schema (DDL)');
  lines.push('```sql');
  lines.push(SQLITE_SCHEMA_DDL.trim());
  lines.push('```');
  lines.push('');

  lines.push('---');
  lines.push('## 6. Development Roadmap & Dependencies');
  for (const p of ROADMAP_PHASES) {
    lines.push(`### ${p.phase} (${p.weeks}): ${p.title}`);
    lines.push(`- **Dependencies:** ${p.dependencies.join(', ')}`);
    for (const d of p.deliverables) {
      lines.push(`- ${d}`);
    }
    lines.push(`- **Exit Criteria:** ${p.exitCriteria}`);
    lines.push('');
  }

  lines.push('---');
  lines.push('## 7. Risk Register, Security, Database Constraints & Testing');
  lines.push('### 7.1 Risk Register');
  for (const r of RISK_REGISTER) {
    lines.push(`- **${r.id} [${r.category} | L:${r.likelihood} / I:${r.impact}]:** ${r.risk} -> *Mitigation:* ${r.mitigation}`);
  }
  lines.push('');

  lines.push('### 7.2 Security Requirements');
  for (const s of SECURITY_CONTROLS) {
    lines.push(`- **${s.id} (${s.domain}):** Mitigates *${s.threat}* via **${s.control}** (${s.implementationDetail}).`);
  }
  lines.push('');

  lines.push('### 7.3 Database Constraints');
  for (const c of DB_CONSTRAINTS) {
    lines.push(`- **${c.table}:** \`${c.constraint}\` (${c.enforcement}) — ${c.rationale}`);
  }
  lines.push('');

  lines.push('### 7.4 Testing Strategy');
  for (const t of TEST_SUITES) {
    lines.push(`- **${t.layer} (${t.framework}):** ${t.scope} | *Target:* ${t.targetCoverage}`);
  }

  return lines.join('\n');
}
