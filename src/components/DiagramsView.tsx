import React, { useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Info } from 'lucide-react';

export type DiagramKind = 'class' | 'usecase' | 'erd' | 'dfd';

interface DiagramNodeDetail {
  id: string;
  title: string;
  subtitle: string;
  lines: string[];
  relations: string[];
}

const CLASS_NODES: Record<string, DiagramNodeDetail> = {
  User: {
    id: 'User',
    title: 'User (Abstract / Base Entity)',
    subtitle: 'Domain · Encapsulation & Role Binding',
    lines: [
      '- userId: int64_t',
      '- universityCode: std::string',
      '- fullName: std::string',
      '- email: std::string',
      '- role: Role {Admin, Librarian, Teacher, Student}',
      '- status: AccountStatus',
      '+ canBorrow(): bool',
      '+ getMaxQuota(policy): int'
    ],
    relations: ['Specialized/extended by MemberProfile (1:0..1)', 'Referenced by Loan and AuditLog']
  },
  MemberProfile: {
    id: 'MemberProfile',
    title: 'MemberProfile',
    subtitle: 'Domain · Patron Academic Extension',
    lines: [
      '- memberId: int64_t',
      '- department: std::string',
      '- academicLevel: AcademicLevel',
      '- cardNumber: std::string',
      '- cardExpiresOn: QDate',
      '+ isCardValid(today): bool'
    ],
    relations: ['Extends User (1:1)', 'Holds 0..* Loan & 0..* Reservation']
  },
  Book: {
    id: 'Book',
    title: 'Book',
    subtitle: 'Domain · Bibliographic Aggregate Root',
    lines: [
      '- bookId: int64_t',
      '- isbn13: std::string',
      '- title: std::string',
      '- authors: std::vector<std::string>',
      '- callNumber: std::string',
      '- replacementCostCents: int64_t',
      '+ validateIsbn(): bool'
    ],
    relations: ['Composes 1..* BookCopy (Ownership)', 'Referenced by 0..* Reservation']
  },
  BookCopy: {
    id: 'BookCopy',
    title: 'BookCopy',
    subtitle: 'Domain · Physical Inventory Item',
    lines: [
      '- copyId: int64_t',
      '- bookId: int64_t',
      '- barcode: std::string',
      '- shelfLocation: std::string',
      '- status: CopyStatus {Available, Loaned, Reserved, Lost}',
      '+ transitionTo(nextStatus): void'
    ],
    relations: ['Part of Book (Composition)', 'Bound to 0..1 active Loan']
  },
  Loan: {
    id: 'Loan',
    title: 'Loan',
    subtitle: 'Domain · Circulation Aggregate',
    lines: [
      '- loanId: int64_t',
      '- copyId: int64_t',
      '- memberId: int64_t',
      '- issuedAt: QDateTime',
      '- dueAt: QDateTime',
      '- renewalCount: int',
      '+ overdueDays(now, graceDays): int',
      '+ canRenew(maxRenewals, hasHolds): bool'
    ],
    relations: ['Associates Member & BookCopy', 'Generates 0..1 Fine']
  },
  Fine: {
    id: 'Fine',
    title: 'Fine & IFineStrategy',
    subtitle: 'Domain · Strategy Pattern (Integer Cents)',
    lines: [
      '- fineId: int64_t',
      '- loanId: int64_t',
      '- assessedCents: int64_t',
      '- paidCents: int64_t',
      '- waivedCents: int64_t',
      '+ balanceCents(): int64_t',
      '<<interface>> IFineStrategy::computeCents(loan, policy, book)'
    ],
    relations: ['Uses StandardDailyFineStrategy or LostBookFineStrategy', 'Composes 0..* PaymentTransaction']
  },
  CirculationService: {
    id: 'CirculationService',
    title: 'CirculationService',
    subtitle: 'Application Service · ACID Coordinator',
    lines: [
      '- loanRepo: ILoanRepository&',
      '- bookRepo: IBookRepository&',
      '- fineRepo: IFineRepository&',
      '- auditRepo: IAuditRepository&',
      '+ issueCopy(ctx, memberCode, barcode): LoanReceipt',
      '+ returnCopy(ctx, barcode): ReturnSummary',
      '+ renewLoan(ctx, loanId): void'
    ],
    relations: ['Depends on Repository Interfaces (DIP)', 'Invokes PermissionGuard & TransactionGuard']
  },
  AiGatewayClient: {
    id: 'AiGatewayClient',
    title: 'AiGatewayClient',
    subtitle: 'Infrastructure · Async QNetworkAccessManager',
    lines: [
      '- networkManager: QNetworkAccessManager*',
      '- baseUrl: QUrl',
      '- sessionJwt: QString',
      '+ askAssistant(query, catalogContext): void',
      '+ parseNaturalSearch(query): void',
      '+ fetchRecommendations(dept, tags): void'
    ],
    relations: ['Emits Qt signals (nlSearchReady, gatewayError)', 'Communicates via HTTPS with Express Gateway']
  },
  Repositories: {
    id: 'Repositories',
    title: 'IRepository Interfaces & SQLite Impls',
    subtitle: 'Persistence · Dependency Inversion',
    lines: [
      '<<interface>> IBookRepository',
      '<<interface>> ILoanRepository',
      '<<interface>> IFineRepository',
      'SqliteBookRepository (FTS5 + Prepared Stmts)',
      'SqliteLoanRepository (BEGIN IMMEDIATE)',
      'DatabaseManager (WAL + RAII sqlite3*)'
    ],
    relations: ['Implements clean boundary between C++ Domain Services and SQLite C API']
  }
};

const ERD_NODES: Record<string, DiagramNodeDetail> = {
  LENDING_POLICY: {
    id: 'LENDING_POLICY',
    title: 'LENDING_POLICY',
    subtitle: 'Role-Based Lending Rules',
    lines: [
      'PK role_name TEXT',
      'max_active_loans INTEGER',
      'loan_duration_days INTEGER',
      'max_renewals INTEGER',
      'grace_period_days INTEGER',
      'daily_fine_cents INTEGER',
      'max_unpaid_fine_cents INTEGER'
    ],
    relations: ['1:N -> USER (role_name)']
  },
  USER: {
    id: 'USER',
    title: 'USER',
    subtitle: 'Identity & Credentials',
    lines: [
      'PK user_id INTEGER',
      'UQ university_code TEXT',
      'UQ email TEXT',
      'password_hash TEXT (Argon2id)',
      'FK role_name TEXT',
      'account_status TEXT',
      'failed_login_attempts INTEGER'
    ],
    relations: ['1:0..1 -> MEMBER_PROFILE', '1:N -> LOAN', '1:N -> AUDIT_LOG']
  },
  MEMBER_PROFILE: {
    id: 'MEMBER_PROFILE',
    title: 'MEMBER_PROFILE',
    subtitle: 'Patron Academic Metadata',
    lines: [
      'PK,FK member_id INTEGER',
      'department TEXT',
      'academic_level TEXT',
      'UQ card_number TEXT',
      'card_expires_on TEXT'
    ],
    relations: ['1:1 <- USER (ON DELETE CASCADE)']
  },
  BOOK: {
    id: 'BOOK',
    title: 'BOOK & BOOK_FTS',
    subtitle: 'Bibliographic Title + FTS5 Index',
    lines: [
      'PK book_id INTEGER',
      'UQ isbn13 TEXT',
      'title TEXT',
      'authors TEXT',
      'subject_category TEXT',
      'call_number TEXT',
      'replacement_cost_cents INTEGER'
    ],
    relations: ['1:N -> BOOK_COPY (ON DELETE RESTRICT)', '1:1 trigger sync -> BOOK_FTS', '1:N -> RESERVATION']
  },
  BOOK_COPY: {
    id: 'BOOK_COPY',
    title: 'BOOK_COPY',
    subtitle: 'Physical Shelf Barcodes',
    lines: [
      'PK copy_id INTEGER',
      'FK book_id INTEGER',
      'UQ barcode TEXT',
      'campus_branch TEXT',
      'shelf_location TEXT',
      'copy_status TEXT'
    ],
    relations: ['N:1 -> BOOK', '1:N -> LOAN (Partial Unique open loan index)']
  },
  LOAN: {
    id: 'LOAN',
    title: 'LOAN',
    subtitle: 'Circulation Ledger',
    lines: [
      'PK loan_id INTEGER',
      'FK copy_id INTEGER',
      'FK member_id INTEGER',
      'FK issued_by_user_id INTEGER',
      'issued_at / due_at / returned_at TEXT',
      'renewal_count INTEGER',
      'loan_status TEXT'
    ],
    relations: ['N:1 -> BOOK_COPY', 'N:1 -> USER', '1:0..1 -> FINE']
  },
  RESERVATION: {
    id: 'RESERVATION',
    title: 'RESERVATION',
    subtitle: 'FIFO Hold Queue',
    lines: [
      'PK reservation_id INTEGER',
      'FK book_id INTEGER',
      'FK member_id INTEGER',
      'FK assigned_copy_id INTEGER NULL',
      'reservation_status TEXT'
    ],
    relations: ['N:1 -> BOOK', 'N:1 -> USER']
  },
  FINE: {
    id: 'FINE & PAYMENT_TRANSACTION',
    title: 'FINE & PAYMENT_TRANSACTION',
    subtitle: 'Integer-Cent Accounting Ledger',
    lines: [
      'PK fine_id INTEGER',
      'UQ,FK loan_id INTEGER',
      'FK member_id INTEGER',
      'assessed_cents / paid_cents / waived_cents INTEGER',
      '---',
      'PK payment_id INTEGER',
      'FK fine_id INTEGER',
      'UQ receipt_number TEXT'
    ],
    relations: ['1:1 <- LOAN', '1:N -> PAYMENT_TRANSACTION']
  },
  AUDIT_AND_AI: {
    id: 'AUDIT_AND_AI',
    title: 'AUDIT_LOG & AI_RECOMMENDATION_CACHE',
    subtitle: 'Governance & Local AI Cache',
    lines: [
      'AUDIT_LOG(audit_id, actor_user_id, event_type, target_entity, summary)',
      'AI_RECOMMENDATION_CACHE(member_id PK, recommendations_json, generated_at)'
    ],
    relations: ['References USER(user_id)']
  }
};

export const DiagramsView: React.FC<{ activeDiagram: DiagramKind; onChangeDiagram: (d: DiagramKind) => void }> = ({
  activeDiagram,
  onChangeDiagram,
}) => {
  const [zoom, setZoom] = useState(1);
  const [dfdLevel, setDfdLevel] = useState<'level0' | 'level1'>('level1');
  const [selectedKey, setSelectedKey] = useState<string>('CirculationService');

  const currentDetail: DiagramNodeDetail | null =
    activeDiagram === 'class'
      ? CLASS_NODES[selectedKey] ?? CLASS_NODES.CirculationService
      : activeDiagram === 'erd'
        ? ERD_NODES[selectedKey] ?? ERD_NODES.LOAN
        : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {(
            [
              ['class', 'UML Class Diagram'],
              ['usecase', 'UML Use-Case Diagram'],
              ['erd', 'Database ERD (SQLite)'],
              ['dfd', 'Data Flow Diagrams'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                onChangeDiagram(id);
                if (id === 'class') setSelectedKey('CirculationService');
                if (id === 'erd') setSelectedKey('LOAN');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeDiagram === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {activeDiagram === 'dfd' && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg mr-2">
              <button
                onClick={() => setDfdLevel('level0')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dfdLevel === 'level0' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Level 0 (Context)
              </button>
              <button
                onClick={() => setDfdLevel('level1')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dfdLevel === 'level1' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Level 1 (System Processes)
              </button>
            </div>
          )}
          <button
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out diagram"
            className="p-2 border border-slate-200 bg-white rounded-md text-slate-700 hover:bg-slate-50"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-600 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in diagram"
            className="p-2 border border-slate-200 bg-white rounded-md text-slate-700 hover:bg-slate-50"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom(1)}
            aria-label="Reset diagram zoom"
            className="p-2 border border-slate-200 bg-white rounded-md text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className={`${currentDetail ? 'xl:col-span-8' : 'xl:col-span-12'} bg-white border border-slate-200 rounded-lg overflow-auto p-4`}>
          <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left', width: `${100 / zoom}%` }}>
            {activeDiagram === 'class' && (
              <svg viewBox="0 0 1040 690" className="w-full h-auto select-none" role="img" aria-label="UML Class Diagram">
                <defs>
                  <marker id="arrowOpen" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto">
                    <path d="M1,1 L9,5 L1,9" fill="none" stroke="#475569" strokeWidth="1.5" />
                  </marker>
                  <marker id="diamondSolid" markerWidth="14" markerHeight="10" refX="1" refY="5" orient="auto">
                    <polygon points="1,5 7,1 13,5 7,9" fill="#0f172a" />
                  </marker>
                  <marker id="triangleInherit" markerWidth="12" markerHeight="12" refX="11" refY="6" orient="auto">
                    <polygon points="1,1 11,6 1,11" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.5" />
                  </marker>
                </defs>

                {/* Connectors */}
                <line x1="255" y1="95" x2="310" y2="95" stroke="#1d4ed8" strokeWidth="1.6" markerEnd="url(#triangleInherit)" />
                <line x1="560" y1="95" x2="625" y2="95" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrowOpen)" />
                <line x1="745" y1="168" x2="745" y2="235" stroke="#0f172a" strokeWidth="1.5" markerStart="url(#diamondSolid)" />
                <line x1="625" y1="305" x2="545" y2="305" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrowOpen)" />
                <line x1="405" y1="172" x2="405" y2="235" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrowOpen)" />
                <line x1="295" y1="310" x2="245" y2="310" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrowOpen)" />
                <line x1="420" y1="395" x2="420" y2="458" stroke="#475569" strokeWidth="1.5" strokeDasharray="5,4" markerEnd="url(#arrowOpen)" />
                <line x1="745" y1="395" x2="745" y2="458" stroke="#475569" strokeWidth="1.5" strokeDasharray="5,4" markerEnd="url(#arrowOpen)" />
                <line x1="565" y1="535" x2="625" y2="535" stroke="#475569" strokeWidth="1.5" strokeDasharray="5,4" markerEnd="url(#arrowOpen)" />

                {/* Cardinality labels */}
                <text x="568" y="88" className="fill-slate-500 text-[11px] font-mono">1</text>
                <text x="605" y="88" className="fill-slate-500 text-[11px] font-mono">0..*</text>
                <text x="752" y="190" className="fill-slate-500 text-[11px] font-mono">1</text>
                <text x="752" y="226" className="fill-slate-500 text-[11px] font-mono">1..*</text>
                <text x="415" y="210" className="fill-slate-500 text-[11px] font-mono">1..*</text>
                <text x="255" y="302" className="fill-slate-500 text-[11px] font-mono">0..1</text>
                <text x="430" y="432" className="fill-slate-500 text-[10px] font-mono">&lt;&lt;uses&gt;&gt;</text>
                <text x="755" y="432" className="fill-slate-500 text-[10px] font-mono">&lt;&lt;persists&gt;&gt;</text>

                {/* MemberProfile */}
                <g onClick={() => setSelectedKey('MemberProfile')} className="cursor-pointer">
                  <rect x="20" y="25" width="235" height="145" rx="6" fill={selectedKey === 'MemberProfile' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'MemberProfile' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="20" y="25" width="235" height="32" rx="6" fill="#f1f5f9" />
                  <text x="137" y="45" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">MemberProfile</text>
                  <line x1="20" y1="57" x2="255" y2="57" stroke="#cbd5e1" />
                  <text x="32" y="76" className="fill-slate-700 text-[11px] font-mono">- department: string</text>
                  <text x="32" y="93" className="fill-slate-700 text-[11px] font-mono">- academicLevel: enum</text>
                  <text x="32" y="110" className="fill-slate-700 text-[11px] font-mono">- cardNumber: string</text>
                  <text x="32" y="127" className="fill-slate-700 text-[11px] font-mono">- cardExpiresOn: QDate</text>
                  <line x1="20" y1="138" x2="255" y2="138" stroke="#e2e8f0" />
                  <text x="32" y="156" className="fill-blue-700 text-[11px] font-mono">+ isCardValid(): bool</text>
                </g>

                {/* User */}
                <g onClick={() => setSelectedKey('User')} className="cursor-pointer">
                  <rect x="310" y="25" width="250" height="147" rx="6" fill={selectedKey === 'User' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'User' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="310" y="25" width="250" height="32" rx="6" fill="#f1f5f9" />
                  <text x="435" y="45" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">User</text>
                  <line x1="310" y1="57" x2="560" y2="57" stroke="#cbd5e1" />
                  <text x="322" y="76" className="fill-slate-700 text-[11px] font-mono">- userId: int64_t</text>
                  <text x="322" y="93" className="fill-slate-700 text-[11px] font-mono">- universityCode: string</text>
                  <text x="322" y="110" className="fill-slate-700 text-[11px] font-mono">- role: Role</text>
                  <text x="322" y="127" className="fill-slate-700 text-[11px] font-mono">- status: AccountStatus</text>
                  <line x1="310" y1="138" x2="560" y2="138" stroke="#e2e8f0" />
                  <text x="322" y="156" className="fill-blue-700 text-[11px] font-mono">+ canBorrow(policy): bool</text>
                </g>

                {/* Book */}
                <g onClick={() => setSelectedKey('Book')} className="cursor-pointer">
                  <rect x="625" y="25" width="250" height="143" rx="6" fill={selectedKey === 'Book' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'Book' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="625" y="25" width="250" height="32" rx="6" fill="#f1f5f9" />
                  <text x="750" y="45" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Book</text>
                  <line x1="625" y1="57" x2="875" y2="57" stroke="#cbd5e1" />
                  <text x="637" y="76" className="fill-slate-700 text-[11px] font-mono">- bookId: int64_t</text>
                  <text x="637" y="93" className="fill-slate-700 text-[11px] font-mono">- isbn13: string</text>
                  <text x="637" y="110" className="fill-slate-700 text-[11px] font-mono">- callNumber: string</text>
                  <text x="637" y="127" className="fill-slate-700 text-[11px] font-mono">- replacementCents: int64</text>
                  <line x1="625" y1="138" x2="875" y2="138" stroke="#e2e8f0" />
                  <text x="637" y="156" className="fill-blue-700 text-[11px] font-mono">+ validateIsbn(): bool</text>
                </g>

                {/* Fine & Strategy */}
                <g onClick={() => setSelectedKey('Fine')} className="cursor-pointer">
                  <rect x="20" y="235" width="225" height="160" rx="6" fill={selectedKey === 'Fine' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'Fine' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="20" y="235" width="225" height="34" rx="6" fill="#f1f5f9" />
                  <text x="132" y="256" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Fine &amp; IFineStrategy</text>
                  <line x1="20" y1="269" x2="245" y2="269" stroke="#cbd5e1" />
                  <text x="32" y="288" className="fill-slate-700 text-[11px] font-mono">- fineId: int64_t</text>
                  <text x="32" y="305" className="fill-slate-700 text-[11px] font-mono">- assessedCents: int64_t</text>
                  <text x="32" y="322" className="fill-slate-700 text-[11px] font-mono">- paidCents: int64_t</text>
                  <text x="32" y="339" className="fill-slate-700 text-[11px] font-mono">- waivedCents: int64_t</text>
                  <line x1="20" y1="352" x2="245" y2="352" stroke="#e2e8f0" />
                  <text x="32" y="370" className="fill-blue-700 text-[11px] font-mono">+ computeCents(): int64</text>
                  <text x="32" y="385" className="fill-blue-700 text-[11px] font-mono">+ balanceCents(): int64</text>
                </g>

                {/* Loan */}
                <g onClick={() => setSelectedKey('Loan')} className="cursor-pointer">
                  <rect x="295" y="235" width="250" height="160" rx="6" fill={selectedKey === 'Loan' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'Loan' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="295" y="235" width="250" height="34" rx="6" fill="#f1f5f9" />
                  <text x="420" y="256" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Loan</text>
                  <line x1="295" y1="269" x2="545" y2="269" stroke="#cbd5e1" />
                  <text x="307" y="288" className="fill-slate-700 text-[11px] font-mono">- loanId: int64_t</text>
                  <text x="307" y="305" className="fill-slate-700 text-[11px] font-mono">- copyId / memberId</text>
                  <text x="307" y="322" className="fill-slate-700 text-[11px] font-mono">- dueAt: QDateTime</text>
                  <text x="307" y="339" className="fill-slate-700 text-[11px] font-mono">- renewalCount: int</text>
                  <line x1="295" y1="352" x2="545" y2="352" stroke="#e2e8f0" />
                  <text x="307" y="370" className="fill-blue-700 text-[11px] font-mono">+ overdueDays(): int</text>
                  <text x="307" y="385" className="fill-blue-700 text-[11px] font-mono">+ canRenew(): bool</text>
                </g>

                {/* BookCopy */}
                <g onClick={() => setSelectedKey('BookCopy')} className="cursor-pointer">
                  <rect x="625" y="235" width="250" height="160" rx="6" fill={selectedKey === 'BookCopy' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'BookCopy' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="625" y="235" width="250" height="34" rx="6" fill="#f1f5f9" />
                  <text x="750" y="256" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">BookCopy</text>
                  <line x1="625" y1="269" x2="875" y2="269" stroke="#cbd5e1" />
                  <text x="637" y="288" className="fill-slate-700 text-[11px] font-mono">- copyId: int64_t</text>
                  <text x="637" y="305" className="fill-slate-700 text-[11px] font-mono">- barcode: string</text>
                  <text x="637" y="322" className="fill-slate-700 text-[11px] font-mono">- shelfLocation: string</text>
                  <text x="637" y="339" className="fill-slate-700 text-[11px] font-mono">- status: CopyStatus</text>
                  <line x1="625" y1="352" x2="875" y2="352" stroke="#e2e8f0" />
                  <text x="637" y="370" className="fill-blue-700 text-[11px] font-mono">+ transitionTo(st): void</text>
                  <text x="637" y="385" className="fill-blue-700 text-[11px] font-mono">+ isAvailable(): bool</text>
                </g>

                {/* CirculationService */}
                <g onClick={() => setSelectedKey('CirculationService')} className="cursor-pointer">
                  <rect x="275" y="458" width="290" height="165" rx="6" fill={selectedKey === 'CirculationService' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'CirculationService' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="275" y="458" width="290" height="36" rx="6" fill="#0f172a" />
                  <text x="420" y="480" textAnchor="middle" className="fill-white text-[12px] font-semibold">CirculationService &amp; AuthService</text>
                  <text x="288" y="514" className="fill-slate-700 text-[11px] font-mono">- loanRepo: ILoanRepository&amp;</text>
                  <text x="288" y="531" className="fill-slate-700 text-[11px] font-mono">- bookRepo: IBookRepository&amp;</text>
                  <text x="288" y="548" className="fill-slate-700 text-[11px] font-mono">- fineRepo: IFineRepository&amp;</text>
                  <line x1="275" y1="560" x2="565" y2="560" stroke="#e2e8f0" />
                  <text x="288" y="578" className="fill-blue-700 text-[11px] font-mono">+ issueCopy(ctx, id, barcode)</text>
                  <text x="288" y="595" className="fill-blue-700 text-[11px] font-mono">+ returnCopy(ctx, barcode)</text>
                  <text x="288" y="612" className="fill-blue-700 text-[11px] font-mono">+ renewLoan(ctx, loanId)</text>
                </g>

                {/* Repositories */}
                <g onClick={() => setSelectedKey('Repositories')} className="cursor-pointer">
                  <rect x="625" y="458" width="380" height="165" rx="6" fill={selectedKey === 'Repositories' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'Repositories' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="625" y="458" width="380" height="36" rx="6" fill="#1e293b" />
                  <text x="815" y="480" textAnchor="middle" className="fill-white text-[12px] font-semibold">&lt;&lt;interface&gt;&gt; IRepository / SqliteImpl</text>
                  <text x="638" y="514" className="fill-slate-700 text-[11px] font-mono">IBookRepository &lt;|-- SqliteBookRepository</text>
                  <text x="638" y="533" className="fill-slate-700 text-[11px] font-mono">ILoanRepository &lt;|-- SqliteLoanRepository</text>
                  <text x="638" y="552" className="fill-slate-700 text-[11px] font-mono">IFineRepository &lt;|-- SqliteFineRepository</text>
                  <line x1="625" y1="566" x2="1005" y2="566" stroke="#e2e8f0" />
                  <text x="638" y="586" className="fill-blue-700 text-[11px] font-mono">DatabaseManager (WAL, FTS5, TransactionGuard)</text>
                  <text x="638" y="605" className="fill-slate-500 text-[11px] font-mono">+ beginImmediate() / commit() / rollback()</text>
                </g>

                {/* AiGatewayClient */}
                <g onClick={() => setSelectedKey('AiGatewayClient')} className="cursor-pointer">
                  <rect x="20" y="458" width="225" height="165" rx="6" fill={selectedKey === 'AiGatewayClient' ? '#eff6ff' : '#ffffff'} stroke={selectedKey === 'AiGatewayClient' ? '#1d4ed8' : '#cbd5e1'} strokeWidth="1.5" />
                  <rect x="20" y="458" width="225" height="36" rx="6" fill="#1d4ed8" />
                  <text x="132" y="480" textAnchor="middle" className="fill-white text-[12px] font-semibold">AiGatewayClient</text>
                  <text x="32" y="514" className="fill-slate-700 text-[11px] font-mono">- net: QNetworkAccessManager</text>
                  <text x="32" y="531" className="fill-slate-700 text-[11px] font-mono">- gatewayUrl: QUrl</text>
                  <line x1="20" y1="548" x2="245" y2="548" stroke="#e2e8f0" />
                  <text x="32" y="568" className="fill-blue-700 text-[11px] font-mono">+ askAssistant(q, ctx)</text>
                  <text x="32" y="586" className="fill-blue-700 text-[11px] font-mono">+ parseNlSearch(q)</text>
                  <text x="32" y="604" className="fill-blue-700 text-[11px] font-mono">+ getRecommendations()</text>
                </g>
              </svg>
            )}

            {activeDiagram === 'usecase' && (
              <svg viewBox="0 0 1000 660" className="w-full h-auto select-none" role="img" aria-label="UML Use Case Diagram">
                {/* System Boundary */}
                <rect x="210" y="24" width="560" height="612" rx="8" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
                <text x="490" y="48" textAnchor="middle" className="fill-slate-900 text-[13px] font-semibold">
                  University Library Management System (Desktop + Express AI Gateway)
                </text>

                {/* Actors Left */}
                {[
                  { name: 'Admin', y: 120 },
                  { name: 'Librarian', y: 295 },
                  { name: 'Teacher', y: 465 },
                  { name: 'Student', y: 580 },
                ].map((actor) => (
                  <g key={actor.name}>
                    <circle cx="80" cy={actor.y - 24} r="14" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
                    <line x1="80" y1={actor.y - 10} x2="80" y2={actor.y + 18} stroke="#0f172a" strokeWidth="1.8" />
                    <line x1="58" y1={actor.y} x2="102" y2={actor.y} stroke="#0f172a" strokeWidth="1.8" />
                    <line x1="80" y1={actor.y + 18} x2="62" y2={actor.y + 40} stroke="#0f172a" strokeWidth="1.8" />
                    <line x1="80" y1={actor.y + 18} x2="98" y2={actor.y + 40} stroke="#0f172a" strokeWidth="1.8" />
                    <text x="80" y={actor.y + 58} textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">
                      {actor.name}
                    </text>
                  </g>
                ))}

                {/* Actor Right: Gemini API */}
                <g>
                  <rect x="830" y="455" width="145" height="64" rx="6" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.5" />
                  <text x="902" y="482" textAnchor="middle" className="fill-blue-900 text-[11px] font-mono">&lt;&lt;external system&gt;&gt;</text>
                  <text x="902" y="502" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Gemini API</text>
                </g>

                {/* Use Cases */}
                {[
                  { id: 'UC1', label: 'Authenticate & Manage RBAC', x: 380, y: 88, rx: 120 },
                  { id: 'UC2', label: 'Configure Policies, Audit & Backups', x: 585, y: 145, rx: 135 },
                  { id: 'UC3', label: 'Manage Catalog & Physical Copies', x: 380, y: 205, rx: 130 },
                  { id: 'UC4', label: 'Manage Members & CSV Rosters', x: 585, y: 265, rx: 130 },
                  { id: 'UC5', label: 'Issue, Return & Renew Books', x: 380, y: 325, rx: 125 },
                  { id: 'UC6', label: 'Calculate Fines & Record Payments', x: 585, y: 385, rx: 135 },
                  { id: 'UC7', label: 'Generate Analytics & PDF Reports', x: 380, y: 440, rx: 130 },
                  { id: 'UC8', label: 'Search Catalog & Track Availability', x: 365, y: 510, rx: 130 },
                  { id: 'UC9', label: 'AI Assistant & NL Book Search', x: 610, y: 500, rx: 130 },
                  { id: 'UC10', label: 'Personalized Recommendations', x: 530, y: 585, rx: 135 },
                ].map((uc) => (
                  <g key={uc.id}>
                    <ellipse cx={uc.x} cy={uc.y} rx={uc.rx} ry="23" fill="#ffffff" stroke="#334155" strokeWidth="1.4" />
                    <text x={uc.x} y={uc.y + 4} textAnchor="middle" className="fill-slate-900 text-[11.5px] font-medium">
                      {uc.label}
                    </text>
                  </g>
                ))}

                {/* Actor Associations */}
                <line x1="108" y1="115" x2="260" y2="88" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="120" x2="450" y2="145" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="125" x2="250" y2="438" stroke="#475569" strokeWidth="1.2" />

                <line x1="108" y1="290" x2="250" y2="205" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="295" x2="455" y2="265" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="300" x2="255" y2="325" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="305" x2="450" y2="385" stroke="#475569" strokeWidth="1.2" />

                <line x1="108" y1="465" x2="235" y2="510" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="470" x2="480" y2="500" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="475" x2="395" y2="585" stroke="#475569" strokeWidth="1.2" />

                <line x1="108" y1="578" x2="235" y2="515" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="582" x2="480" y2="505" stroke="#475569" strokeWidth="1.2" />
                <line x1="108" y1="585" x2="395" y2="585" stroke="#475569" strokeWidth="1.2" />

                {/* External Gemini Links */}
                <line x1="740" y1="500" x2="830" y2="487" stroke="#1d4ed8" strokeWidth="1.4" />
                <line x1="665" y1="585" x2="830" y2="495" stroke="#1d4ed8" strokeWidth="1.4" />

                {/* Include / Extend dashed lines */}
                <line x1="470" y1="342" x2="525" y2="368" stroke="#64748b" strokeWidth="1.2" strokeDasharray="4,3" />
                <text x="498" y="348" className="fill-slate-500 text-[10px] font-mono">&lt;&lt;extend&gt;&gt;</text>
                <line x1="490" y1="510" x2="480" y2="502" stroke="#64748b" strokeWidth="1.2" strokeDasharray="4,3" />
              </svg>
            )}

            {activeDiagram === 'erd' && (
              <svg viewBox="0 0 1040 650" className="w-full h-auto select-none" role="img" aria-label="Database Entity Relationship Diagram">
                {/* Lines */}
                <line x1="220" y1="90" x2="290" y2="90" stroke="#475569" strokeWidth="1.5" />
                <line x1="510" y1="90" x2="585" y2="90" stroke="#475569" strokeWidth="1.5" />
                <line x1="400" y1="168" x2="400" y2="235" stroke="#475569" strokeWidth="1.5" />
                <line x1="515" y1="315" x2="585" y2="315" stroke="#475569" strokeWidth="1.5" />
                <line x1="720" y1="395" x2="720" y2="455" stroke="#475569" strokeWidth="1.5" />
                <line x1="400" y1="395" x2="400" y2="455" stroke="#475569" strokeWidth="1.5" />
                <line x1="285" y1="315" x2="220" y2="315" stroke="#475569" strokeWidth="1.5" />
                <line x1="120" y1="395" x2="120" y2="455" stroke="#475569" strokeWidth="1.5" />

                {/* Relationship Notation */}
                <text x="232" y="82" className="fill-slate-600 text-[10px] font-mono">1 : N</text>
                <text x="525" y="82" className="fill-slate-600 text-[10px] font-mono">1 : 0..1</text>
                <text x="408" y="208" className="fill-slate-600 text-[10px] font-mono">1 : N</text>
                <text x="530" y="307" className="fill-slate-600 text-[10px] font-mono">N : 1</text>
                <text x="728" y="430" className="fill-slate-600 text-[10px] font-mono">N : 1</text>
                <text x="408" y="430" className="fill-slate-600 text-[10px] font-mono">1 : 0..1</text>
                <text x="232" y="307" className="fill-slate-600 text-[10px] font-mono">1 : N</text>

                {[
                  { id: 'LENDING_POLICY', x: 20, y: 25, w: 200, h: 140, title: 'LENDING_POLICY', fields: ['PK role_name', 'max_active_loans', 'loan_duration_days', 'daily_fine_cents'] },
                  { id: 'USER', x: 290, y: 25, w: 220, h: 143, title: 'USER', fields: ['PK user_id', 'UQ university_code', 'FK role_name', 'password_hash (Argon2id)'] },
                  { id: 'MEMBER_PROFILE', x: 585, y: 25, w: 230, h: 140, title: 'MEMBER_PROFILE', fields: ['PK,FK member_id', 'department', 'academic_level', 'UQ card_number'] },
                  { id: 'AUDIT_AND_AI', x: 20, y: 235, w: 200, h: 160, title: 'RESERVATION', fields: ['PK reservation_id', 'FK book_id', 'FK member_id', 'reservation_status'] },
                  { id: 'LOAN', x: 285, y: 235, w: 230, h: 160, title: 'LOAN', fields: ['PK loan_id', 'FK copy_id (1 open)', 'FK member_id', 'due_at / returned_at'] },
                  { id: 'BOOK_COPY', x: 585, y: 235, w: 250, h: 160, title: 'BOOK_COPY', fields: ['PK copy_id', 'FK book_id', 'UQ barcode', 'copy_status / shelf_loc'] },
                  { id: 'FINE', x: 285, y: 455, w: 230, h: 165, title: 'FINE & PAYMENT_TX', fields: ['PK fine_id / UQ loan_id', 'assessed_cents / paid_cents', 'PK payment_id', 'UQ receipt_number'] },
                  { id: 'BOOK', x: 585, y: 455, w: 250, h: 165, title: 'BOOK & BOOK_FTS', fields: ['PK book_id', 'UQ isbn13', 'title / authors / subject', 'FTS5 Trigger Synced'] },
                  { id: 'AUDIT_AND_AI_2', keyRef: 'AUDIT_AND_AI', x: 20, y: 455, w: 200, h: 165, title: 'AUDIT_LOG & AI_CACHE', fields: ['PK audit_id', 'FK actor_user_id', 'event_type / summary', 'AI_RECOMMENDATION_CACHE'] },
                ].map((tbl) => {
                  const key = tbl.keyRef ?? tbl.id;
                  const active = selectedKey === key;
                  return (
                    <g key={tbl.id} onClick={() => setSelectedKey(key)} className="cursor-pointer">
                      <rect
                        x={tbl.x}
                        y={tbl.y}
                        width={tbl.w}
                        height={tbl.h}
                        rx="6"
                        fill={active ? '#eff6ff' : '#ffffff'}
                        stroke={active ? '#1d4ed8' : '#cbd5e1'}
                        strokeWidth="1.5"
                      />
                      <rect x={tbl.x} y={tbl.y} width={tbl.w} height="32" rx="6" fill={active ? '#1d4ed8' : '#0f172a'} />
                      <text x={tbl.x + tbl.w / 2} y={tbl.y + 20} textAnchor="middle" className="fill-white text-[11.5px] font-semibold">
                        {tbl.title}
                      </text>
                      {tbl.fields.map((f, idx) => (
                        <text key={f} x={tbl.x + 12} y={tbl.y + 54 + idx * 24} className="fill-slate-700 text-[11px] font-mono">
                          {f}
                        </text>
                      ))}
                    </g>
                  );
                })}
              </svg>
            )}

            {activeDiagram === 'dfd' && dfdLevel === 'level0' && (
              <svg viewBox="0 0 980 460" className="w-full h-auto select-none" role="img" aria-label="Level 0 Context Data Flow Diagram">
                <defs>
                  <marker id="dfdArrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <path d="M1,1 L9,5 L1,9" fill="none" stroke="#334155" strokeWidth="1.5" />
                  </marker>
                </defs>

                {/* External Entities */}
                <rect x="30" y="60" width="190" height="68" rx="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
                <text x="125" y="90" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Admin &amp; Librarian</text>
                <text x="125" y="109" textAnchor="middle" className="fill-slate-500 text-[10.5px]">Staff &amp; Barcode Scanner</text>

                <rect x="30" y="310" width="190" height="68" rx="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
                <text x="125" y="340" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">Teacher &amp; Student</text>
                <text x="125" y="359" textAnchor="middle" className="fill-slate-500 text-[10.5px]">Academic Patrons</text>

                <rect x="760" y="185" width="190" height="72" rx="6" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.5" />
                <text x="855" y="216" textAnchor="middle" className="fill-blue-900 text-[12px] font-semibold">Google Gemini API</text>
                <text x="855" y="236" textAnchor="middle" className="fill-slate-600 text-[10.5px]">Via Node.js/Express Proxy</text>

                {/* Central Process 0 */}
                <circle cx="485" cy="220" r="105" fill="#0f172a" />
                <text x="485" y="205" textAnchor="middle" className="fill-blue-300 text-[11px] font-mono">Process 0.0</text>
                <text x="485" y="226" textAnchor="middle" className="fill-white text-[14px] font-semibold">University Library</text>
                <text x="485" y="246" textAnchor="middle" className="fill-white text-[14px] font-semibold">Management System</text>

                {/* Flows */}
                <line x1="220" y1="82" x2="392" y2="165" stroke="#334155" strokeWidth="1.5" markerEnd="url(#dfdArrow)" />
                <text x="275" y="105" className="fill-slate-700 text-[10.5px]">Catalog CRUD, Issue/Return, Payments</text>

                <line x1="382" y1="190" x2="220" y2="112" stroke="#334155" strokeWidth="1.5" markerEnd="url(#dfdArrow)" />
                <text x="240" y="168" className="fill-slate-700 text-[10.5px]">Receipts, KPIs, PDF/CSV Reports</text>

                <line x1="220" y1="330" x2="385" y2="255" stroke="#334155" strokeWidth="1.5" markerEnd="url(#dfdArrow)" />
                <text x="235" y="278" className="fill-slate-700 text-[10.5px]">Search, NL Query, Holds, Renewals</text>

                <line x1="395" y1="280" x2="220" y2="358" stroke="#334155" strokeWidth="1.5" markerEnd="url(#dfdArrow)" />
                <text x="265" y="346" className="fill-slate-700 text-[10.5px]">Availability, AI Answers, Recs</text>

                <line x1="590" y1="205" x2="760" y2="205" stroke="#1d4ed8" strokeWidth="1.5" markerEnd="url(#dfdArrow)" />
                <text x="612" y="196" className="fill-blue-800 text-[10.5px]">PII-Free Context &amp; Query</text>

                <line x1="760" y1="238" x2="590" y2="238" stroke="#1d4ed8" strokeWidth="1.5" markerEnd="url(#dfdArrow)" />
                <text x="612" y="256" className="fill-blue-800 text-[10.5px]">Structured JSON &amp; Guidance</text>
              </svg>
            )}

            {activeDiagram === 'dfd' && dfdLevel === 'level1' && (
              <svg viewBox="0 0 1040 620" className="w-full h-auto select-none" role="img" aria-label="Level 1 System Data Flow Diagram">
                <defs>
                  <marker id="dfd1Arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                    <path d="M1,1 L9,5 L1,9" fill="none" stroke="#334155" strokeWidth="1.5" />
                  </marker>
                </defs>

                {/* External Entities */}
                <rect x="20" y="55" width="150" height="58" rx="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
                <text x="95" y="88" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">All 4 User Roles</text>

                <rect x="855" y="455" width="165" height="64" rx="6" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.5" />
                <text x="937" y="483" textAnchor="middle" className="fill-blue-900 text-[12px] font-semibold">Gemini API</text>
                <text x="937" y="502" textAnchor="middle" className="fill-slate-600 text-[10px]">Stateless Inference</text>

                {/* Processes */}
                {[
                  { x: 255, y: 45, title: '1.0 Auth & RBAC', sub: 'Argon2id + SessionCtx' },
                  { x: 255, y: 185, title: '2.0 Catalog & FTS5', sub: 'Books & Barcodes' },
                  { x: 255, y: 335, title: '3.0 Circulation', sub: 'Issue / Return / Hold' },
                  { x: 255, y: 485, title: '4.0 Fines & Reports', sub: 'Cents Ledger & PDF' },
                  { x: 560, y: 460, title: '5.0 Express AI Proxy', sub: 'JWT, Zod, PII Strip' },
                ].map((proc) => (
                  <g key={proc.title}>
                    <rect x={proc.x} y={proc.y} width="205" height="72" rx="18" fill="#0f172a" />
                    <text x={proc.x + 102} y={proc.y + 30} textAnchor="middle" className="fill-white text-[12px] font-semibold">{proc.title}</text>
                    <text x={proc.x + 102} y={proc.y + 50} textAnchor="middle" className="fill-slate-300 text-[10.5px]">{proc.sub}</text>
                  </g>
                ))}

                {/* Data Stores (Open-ended parallel lines DFD style) */}
                {[
                  { x: 645, y: 50, title: 'D1: USER & LENDING_POLICY' },
                  { x: 645, y: 185, title: 'D2: BOOK, BOOK_COPY, BOOK_FTS' },
                  { x: 645, y: 325, title: 'D3: LOAN & RESERVATION' },
                  { x: 20, y: 495, title: 'D4: FINE, PAYMENT_TX, AUDIT_LOG' },
                ].map((ds) => (
                  <g key={ds.title}>
                    <line x1={ds.x} y1={ds.y} x2={ds.x + 280} y2={ds.y} stroke="#1d4ed8" strokeWidth="1.6" />
                    <line x1={ds.x} y1={ds.y + 42} x2={ds.x + 280} y2={ds.y + 42} stroke="#1d4ed8" strokeWidth="1.6" />
                    <text x={ds.x + 12} y={ds.y + 26} className="fill-slate-900 text-[11px] font-mono font-medium">{ds.title}</text>
                  </g>
                ))}

                {/* Flow Arrows */}
                <line x1="170" y1="84" x2="255" y2="84" stroke="#334155" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <line x1="460" y1="74" x2="645" y2="74" stroke="#334155" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <line x1="460" y1="212" x2="645" y2="212" stroke="#334155" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <line x1="460" y1="355" x2="645" y2="355" stroke="#334155" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <line x1="357" y1="407" x2="357" y2="485" stroke="#334155" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <text x="366" y="452" className="fill-slate-600 text-[10px]">Overdue fine trigger</text>
                <line x1="255" y1="518" x2="300" y2="518" stroke="#334155" strokeWidth="1.4" />
                <line x1="460" y1="515" x2="560" y2="505" stroke="#1d4ed8" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <line x1="765" y1="490" x2="855" y2="490" stroke="#1d4ed8" strokeWidth="1.4" markerEnd="url(#dfd1Arrow)" />
                <line x1="660" y1="460" x2="660" y2="228" stroke="#1d4ed8" strokeWidth="1.4" strokeDasharray="4,3" markerEnd="url(#dfd1Arrow)" />
                <text x="668" y="295" className="fill-blue-700 text-[10px]">Grounded Catalog Snippets</text>
              </svg>
            )}
          </div>
        </div>

        {currentDetail && (
          <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-medium text-blue-700">{currentDetail.subtitle}</p>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">{currentDetail.title}</h3>
              </div>
              <Info className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">
                {activeDiagram === 'class' ? 'Attributes & Methods' : 'Schema Columns'}
              </h4>
              <ul className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-md p-3">
                {currentDetail.lines.map((line) => (
                  <li key={line} className="text-xs font-mono text-slate-800 break-words">
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">Relationships</h4>
              <ul className="space-y-1.5">
                {currentDetail.relations.map((rel) => (
                  <li key={rel} className="text-xs text-slate-700 leading-relaxed">
                    • {rel}
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              Click any entity box in the diagram to inspect its contract and relationships.
            </p>
          </aside>
        )}
      </div>
    </div>
  );
};
