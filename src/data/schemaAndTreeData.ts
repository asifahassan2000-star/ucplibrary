export interface FolderNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  purpose: string;
  snippet?: string;
  children?: FolderNode[];
}

export interface RoadmapPhase {
  id: string;
  phase: string;
  title: string;
  weeks: string;
  dependencies: string[];
  deliverables: string[];
  exitCriteria: string;
}

export interface RiskItem {
  id: string;
  category: 'Technical' | 'Security' | 'Operational' | 'AI & Data';
  risk: string;
  likelihood: 'Low' | 'Medium' | 'High';
  impact: 'Medium' | 'High' | 'Critical';
  mitigation: string;
}

export interface SecurityControl {
  id: string;
  domain: string;
  threat: string;
  control: string;
  implementationDetail: string;
}

export interface DbConstraintItem {
  table: string;
  constraint: string;
  enforcement: string;
  rationale: string;
}

export interface TestSuiteSpec {
  layer: string;
  framework: string;
  scope: string;
  keyAssertions: string;
  targetCoverage: string;
}

export const SQLITE_SCHEMA_DDL = `-- ============================================================================
-- University Library Management System (ULMS) — SQLite 3.45+ Production Schema
-- Enforces 3NF, Foreign Keys, WAL Concurrency, FTS5 Search & Integer Cents
-- ============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;

-- 1. Role Lending Policy Matrix
CREATE TABLE IF NOT EXISTS LENDING_POLICY (
    role_name              TEXT PRIMARY KEY CHECK (role_name IN ('Admin', 'Librarian', 'Teacher', 'Student')),
    max_active_loans       INTEGER NOT NULL CHECK (max_active_loans > 0),
    loan_duration_days     INTEGER NOT NULL CHECK (loan_duration_days > 0),
    max_renewals           INTEGER NOT NULL CHECK (max_renewals >= 0),
    grace_period_days      INTEGER NOT NULL DEFAULT 1 CHECK (grace_period_days >= 0),
    daily_fine_cents       INTEGER NOT NULL CHECK (daily_fine_cents >= 0),
    max_unpaid_fine_cents  INTEGER NOT NULL DEFAULT 1000 CHECK (max_unpaid_fine_cents >= 0),
    updated_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 2. System Users & Credentials
CREATE TABLE IF NOT EXISTS USER (
    user_id                INTEGER PRIMARY KEY AUTOINCREMENT,
    university_code        TEXT NOT NULL UNIQUE,
    full_name              TEXT NOT NULL CHECK (length(trim(full_name)) >= 2),
    email                  TEXT NOT NULL UNIQUE,
    password_hash          TEXT NOT NULL, -- Argon2id PHC string
    role_name              TEXT NOT NULL REFERENCES LENDING_POLICY(role_name),
    account_status         TEXT NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active', 'Locked', 'Suspended', 'Archived')),
    failed_login_attempts  INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
    locked_until           TEXT NULL,
    must_change_password   INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
    created_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 3. Academic Patron Profile (1:1 extension for Member details)
CREATE TABLE IF NOT EXISTS MEMBER_PROFILE (
    member_id              INTEGER PRIMARY KEY REFERENCES USER(user_id) ON DELETE CASCADE,
    department             TEXT NOT NULL,
    academic_level         TEXT NOT NULL CHECK (academic_level IN ('Undergraduate', 'Postgraduate', 'Faculty', 'Staff')),
    phone_number           TEXT NULL,
    card_number            TEXT NOT NULL UNIQUE,
    card_expires_on        TEXT NOT NULL,
    standing_notes         TEXT NULL
);

-- 4. Bibliographic Title Catalog
CREATE TABLE IF NOT EXISTS BOOK (
    book_id                INTEGER PRIMARY KEY AUTOINCREMENT,
    isbn13                 TEXT NOT NULL UNIQUE CHECK (length(isbn13) IN (10, 13)),
    title                  TEXT NOT NULL CHECK (length(trim(title)) > 0),
    authors                TEXT NOT NULL,
    publisher              TEXT NOT NULL,
    publication_year       INTEGER NOT NULL CHECK (publication_year BETWEEN 1450 AND 2100),
    edition                TEXT NULL,
    subject_category       TEXT NOT NULL,
    call_number            TEXT NOT NULL, -- Dewey or LCC shelf classification
    language               TEXT NOT NULL DEFAULT 'English',
    replacement_cost_cents INTEGER NOT NULL CHECK (replacement_cost_cents > 0),
    summary                TEXT NULL,
    is_archived            INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    created_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 5. Physical Copy Inventory (1:N from BOOK)
CREATE TABLE IF NOT EXISTS BOOK_COPY (
    copy_id                INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id                INTEGER NOT NULL REFERENCES BOOK(book_id) ON DELETE RESTRICT,
    barcode                TEXT NOT NULL UNIQUE,
    campus_branch          TEXT NOT NULL DEFAULT 'Main Library',
    shelf_location         TEXT NOT NULL,
    condition_grade        TEXT NOT NULL DEFAULT 'Good' CHECK (condition_grade IN ('New', 'Good', 'Fair', 'Damaged')),
    copy_status            TEXT NOT NULL DEFAULT 'Available'
                           CHECK (copy_status IN ('Available', 'Loaned', 'Reserved', 'Maintenance', 'Lost')),
    acquired_on            TEXT NOT NULL DEFAULT (date('now'))
);

-- 6. Circulation Loans
CREATE TABLE IF NOT EXISTS LOAN (
    loan_id                INTEGER PRIMARY KEY AUTOINCREMENT,
    copy_id                INTEGER NOT NULL REFERENCES BOOK_COPY(copy_id) ON DELETE RESTRICT,
    member_id              INTEGER NOT NULL REFERENCES USER(user_id) ON DELETE RESTRICT,
    issued_by_user_id      INTEGER NOT NULL REFERENCES USER(user_id) ON DELETE RESTRICT,
    returned_to_user_id    INTEGER NULL REFERENCES USER(user_id) ON DELETE RESTRICT,
    issued_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    due_at                 TEXT NOT NULL,
    returned_at            TEXT NULL,
    renewal_count          INTEGER NOT NULL DEFAULT 0 CHECK (renewal_count >= 0),
    loan_status            TEXT NOT NULL DEFAULT 'Active' CHECK (loan_status IN ('Active', 'Returned', 'Overdue', 'Lost'))
);

-- Enforce max 1 open loan per physical copy at database level
CREATE UNIQUE INDEX IF NOT EXISTS idx_loan_one_active_per_copy
    ON LOAN(copy_id) WHERE returned_at IS NULL;

-- 7. FIFO Hold Reservations
CREATE TABLE IF NOT EXISTS RESERVATION (
    reservation_id         INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id                INTEGER NOT NULL REFERENCES BOOK(book_id) ON DELETE CASCADE,
    member_id              INTEGER NOT NULL REFERENCES USER(user_id) ON DELETE CASCADE,
    assigned_copy_id       INTEGER NULL REFERENCES BOOK_COPY(copy_id) ON DELETE SET NULL,
    requested_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    expires_at             TEXT NULL,
    reservation_status     TEXT NOT NULL DEFAULT 'Queued'
                           CHECK (reservation_status IN ('Queued', 'ReadyForPickup', 'Fulfilled', 'Cancelled', 'Expired'))
);

-- 8. Fines Ledger (Integer Cents Precision)
CREATE TABLE IF NOT EXISTS FINE (
    fine_id                INTEGER PRIMARY KEY AUTOINCREMENT,
    loan_id                INTEGER NOT NULL UNIQUE REFERENCES LOAN(loan_id) ON DELETE RESTRICT,
    member_id              INTEGER NOT NULL REFERENCES USER(user_id) ON DELETE RESTRICT,
    fine_reason            TEXT NOT NULL CHECK (fine_reason IN ('Overdue', 'LostBook', 'DamagedCopy')),
    assessed_cents         INTEGER NOT NULL CHECK (assessed_cents > 0),
    paid_cents             INTEGER NOT NULL DEFAULT 0 CHECK (paid_cents >= 0),
    waived_cents           INTEGER NOT NULL DEFAULT 0 CHECK (waived_cents >= 0),
    fine_status            TEXT NOT NULL DEFAULT 'Unpaid' CHECK (fine_status IN ('Unpaid', 'Partial', 'Paid', 'Waived')),
    assessed_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    CHECK (paid_cents + waived_cents <= assessed_cents)
);

-- 9. Fine Payment Transactions
CREATE TABLE IF NOT EXISTS PAYMENT_TRANSACTION (
    payment_id             INTEGER PRIMARY KEY AUTOINCREMENT,
    fine_id                INTEGER NOT NULL REFERENCES FINE(fine_id) ON DELETE RESTRICT,
    processed_by_user_id   INTEGER NOT NULL REFERENCES USER(user_id) ON DELETE RESTRICT,
    amount_cents           INTEGER NOT NULL CHECK (amount_cents > 0),
    payment_method         TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'CampusWallet', 'Waiver')),
    receipt_number         TEXT NOT NULL UNIQUE,
    paid_at                TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 10. Immutable Security & Circulation Audit Log
CREATE TABLE IF NOT EXISTS AUDIT_LOG (
    audit_id               INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id          INTEGER NULL REFERENCES USER(user_id) ON DELETE SET NULL,
    event_type             TEXT NOT NULL,
    target_entity          TEXT NOT NULL,
    target_id              TEXT NULL,
    summary                TEXT NOT NULL,
    created_at             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 11. Local 24h Cache for AI Personalized Recommendations
CREATE TABLE IF NOT EXISTS AI_RECOMMENDATION_CACHE (
    member_id              INTEGER PRIMARY KEY REFERENCES USER(user_id) ON DELETE CASCADE,
    recommendations_json   TEXT NOT NULL,
    generated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 12. FTS5 Full-Text Search Index & Sync Triggers
CREATE VIRTUAL TABLE IF NOT EXISTS BOOK_FTS USING fts5(
    title, authors, subject_category, publisher, summary,
    content='BOOK', content_rowid='book_id'
);

CREATE TRIGGER IF NOT EXISTS trg_book_fts_insert AFTER INSERT ON BOOK BEGIN
    INSERT INTO BOOK_FTS(rowid, title, authors, subject_category, publisher, summary)
    VALUES (new.book_id, new.title, new.authors, new.subject_category, new.publisher, coalesce(new.summary, ''));
END;

CREATE TRIGGER IF NOT EXISTS trg_book_fts_update AFTER UPDATE ON BOOK BEGIN
    INSERT INTO BOOK_FTS(BOOK_FTS, rowid, title, authors, subject_category, publisher, summary)
    VALUES ('delete', old.book_id, old.title, old.authors, old.subject_category, old.publisher, coalesce(old.summary, ''));
    INSERT INTO BOOK_FTS(rowid, title, authors, subject_category, publisher, summary)
    VALUES (new.book_id, new.title, new.authors, new.subject_category, new.publisher, coalesce(new.summary, ''));
END;

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_copy_book_status ON BOOK_COPY(book_id, copy_status);
CREATE INDEX IF NOT EXISTS idx_loan_member_status ON LOAN(member_id, loan_status);
CREATE INDEX IF NOT EXISTS idx_fine_member_status ON FINE(member_id, fine_status);
CREATE INDEX IF NOT EXISTS idx_audit_created ON AUDIT_LOG(created_at DESC);
`;

export const PROJECT_FOLDER_TREE: FolderNode[] = [
  {
    name: 'ulms-enterprise',
    path: '/',
    type: 'dir',
    purpose: 'Monorepo root containing the C++20/Qt6 desktop application, Express AI Gateway, database migrations, and automated test suites.',
    children: [
      {
        name: 'CMakeLists.txt',
        path: '/CMakeLists.txt',
        type: 'file',
        purpose: 'Top-level CMake 3.24+ build configuration defining C++20 standard, Qt6 Widgets/Network/PrintSupport targets, SQLite3, libsodium, and GoogleTest.',
        snippet: `cmake_minimum_required(VERSION 3.24)
project(UniversityLibrarySystem VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(Qt6 REQUIRED COMPONENTS Widgets Network PrintSupport Test)
find_package(SQLite3 REQUIRED)

add_subdirectory(desktop)`
      },
      {
        name: 'desktop',
        path: '/desktop',
        type: 'dir',
        purpose: 'C++20 / Qt Widgets desktop client structured in clean OOP layers.',
        children: [
          {
            name: 'src',
            path: '/desktop/src',
            type: 'dir',
            purpose: 'Source code separated into domain, repositories, services, ai_client, and ui.',
            children: [
              {
                name: 'main.cpp',
                path: '/desktop/src/main.cpp',
                type: 'file',
                purpose: 'Composition root: initializes SQLite WAL connection, runs pending migrations, wires repositories/services via dependency injection, and launches LoginDialog + MainWindow.'
              },
              {
                name: 'domain',
                path: '/desktop/src/domain',
                type: 'dir',
                purpose: 'Pure C++20 entity classes, value objects, enums, and domain exceptions with zero Qt UI dependencies.',
                children: [
                  { name: 'Role.hpp', path: '/desktop/src/domain/Role.hpp', type: 'file', purpose: 'Strongly typed Role enum (Admin, Librarian, Teacher, Student) and Permission flags.' },
                  { name: 'User.hpp / .cpp', path: '/desktop/src/domain/User.hpp', type: 'file', purpose: 'User & MemberProfile entities with encapsulation and standing validation.' },
                  { name: 'Book.hpp / .cpp', path: '/desktop/src/domain/Book.hpp', type: 'file', purpose: 'Bibliographic Book entity and ISBN-13 check-digit validator.' },
                  { name: 'BookCopy.hpp / .cpp', path: '/desktop/src/domain/BookCopy.hpp', type: 'file', purpose: 'Physical copy entity enforcing valid CopyStatus state transitions.' },
                  { name: 'Loan.hpp / .cpp', path: '/desktop/src/domain/Loan.hpp', type: 'file', purpose: 'Loan & Reservation entities with overdue day calculation.' },
                  { name: 'FineStrategy.hpp', path: '/desktop/src/domain/FineStrategy.hpp', type: 'file', purpose: 'Strategy pattern interface (IFineStrategy) for standard overdue vs lost-book replacement fines.' }
                ]
              },
              {
                name: 'repositories',
                path: '/desktop/src/repositories',
                type: 'dir',
                purpose: 'Abstract repository interfaces and SQLite prepared-statement implementations.',
                children: [
                  { name: 'DatabaseManager.hpp / .cpp', path: '/desktop/src/repositories/DatabaseManager.hpp', type: 'file', purpose: 'RAII sqlite3* handle wrapper, WAL PRAGMA setup, TransactionGuard (BEGIN IMMEDIATE / COMMIT / ROLLBACK).' },
                  { name: 'IBookRepository.hpp', path: '/desktop/src/repositories/IBookRepository.hpp', type: 'file', purpose: 'Pure virtual interface enabling mock/in-memory testing.' },
                  { name: 'SqliteBookRepository.cpp', path: '/desktop/src/repositories/SqliteBookRepository.cpp', type: 'file', purpose: 'CRUD & FTS5 MATCH queries using sqlite3_prepare_v2.' },
                  { name: 'SqliteLoanRepository.cpp', path: '/desktop/src/repositories/SqliteLoanRepository.cpp', type: 'file', purpose: 'Circulation persistence and overdue queries.' },
                  { name: 'SqliteFineRepository.cpp', path: '/desktop/src/repositories/SqliteFineRepository.cpp', type: 'file', purpose: 'Fine ledger and payment transaction queries.' },
                  { name: 'SqliteAuditRepository.cpp', path: '/desktop/src/repositories/SqliteAuditRepository.cpp', type: 'file', purpose: 'Append-only audit trail writer.' }
                ]
              },
              {
                name: 'services',
                path: '/desktop/src/services',
                type: 'dir',
                purpose: 'Application business logic, RBAC guards, circulation rules, and reporting.',
                children: [
                  { name: 'AuthService.hpp / .cpp', path: '/desktop/src/services/AuthService.hpp', type: 'file', purpose: 'Argon2id verification, lockout policy, and immutable SessionContext.' },
                  {
                    name: 'CirculationService.hpp / .cpp',
                    path: '/desktop/src/services/CirculationService.hpp',
                    type: 'file',
                    purpose: 'Atomic checkout, return, renewal, and reservation fulfillment.',
                    snippet: `class CirculationService {
public:
  CirculationService(ILoanRepository& loans, IBookRepository& books,
                     IFineRepository& fines, IAuditRepository& audit);

  LoanReceipt issueCopy(const SessionContext& ctx, const std::string& memberCode,
                        const std::string& copyBarcode);
  ReturnSummary returnCopy(const SessionContext& ctx, const std::string& copyBarcode);
  void renewLoan(const SessionContext& ctx, int64_t loanId);
};`
                  },
                  { name: 'FineService.hpp / .cpp', path: '/desktop/src/services/FineService.hpp', type: 'file', purpose: 'Payment recording, receipt numbering, and policy-capped waivers.' },
                  { name: 'ReportService.hpp / .cpp', path: '/desktop/src/services/ReportService.hpp', type: 'file', purpose: 'Analytics aggregation, QPdfWriter PDF reports, and CSV export.' }
                ]
              },
              {
                name: 'ai_client',
                path: '/desktop/src/ai_client',
                type: 'dir',
                purpose: 'Non-blocking QNetworkAccessManager integration with Node.js/Express AI Gateway.',
                children: [
                  { name: 'AiGatewayClient.hpp / .cpp', path: '/desktop/src/ai_client/AiGatewayClient.hpp', type: 'file', purpose: 'Async HTTPS client with Bearer token injection, 10s timeout, and offline fallback.' },
                  { name: 'PromptContextBuilder.cpp', path: '/desktop/src/ai_client/PromptContextBuilder.cpp', type: 'file', purpose: 'Strips all PII and selects local FTS5 catalog candidates for grounding.' }
                ]
              },
              {
                name: 'ui',
                path: '/desktop/src/ui',
                type: 'dir',
                purpose: 'Qt 6 Widgets views, dialogs, and custom QAbstractTableModel adapters.',
                children: [
                  { name: 'MainWindow.hpp / .cpp', path: '/desktop/src/ui/MainWindow.hpp', type: 'file', purpose: 'Role-adaptive navigation shell and stacked workspace pages.' },
                  { name: 'LoginDialog.cpp', path: '/desktop/src/ui/LoginDialog.cpp', type: 'file', purpose: 'Authentication modal with lockout countdown and password change prompt.' },
                  { name: 'AdminDashboardWidget.cpp', path: '/desktop/src/ui/AdminDashboardWidget.cpp', type: 'file', purpose: 'KPIs, policy editor, audit log viewer, and backup action.' },
                  { name: 'CirculationDeskWidget.cpp', path: '/desktop/src/ui/CirculationDeskWidget.cpp', type: 'file', purpose: 'Keyboard-first barcode Issue/Return desk.' },
                  { name: 'CatalogSearchWidget.cpp', path: '/desktop/src/ui/CatalogSearchWidget.cpp', type: 'file', purpose: 'Dual Classic FTS5 + AI Natural-Language Search workspace.' },
                  { name: 'AiAssistantDockWidget.cpp', path: '/desktop/src/ui/AiAssistantDockWidget.cpp', type: 'file', purpose: 'Conversational reference panel + Personalized Recommendations shelf.' }
                ]
              }
            ]
          },
          {
            name: 'migrations',
            path: '/desktop/migrations',
            type: 'dir',
            purpose: 'Versioned SQLite DDL migration scripts (001_initial_schema.sql, 002_seed_policies.sql).'
          },
          {
            name: 'tests',
            path: '/desktop/tests',
            type: 'dir',
            purpose: 'GoogleTest unit/integration tests for services + QtTest UI/benchmark specs.'
          }
        ]
      },
      {
        name: 'ai-gateway',
        path: '/ai-gateway',
        type: 'dir',
        purpose: 'Stateless Node.js 20 + Express + TypeScript proxy securing Gemini API calls.',
        children: [
          { name: 'package.json', path: '/ai-gateway/package.json', type: 'file', purpose: 'Express, @google/genai, zod, helmet, express-rate-limit, jsonwebtoken.' },
          { name: '.env.example', path: '/ai-gateway/.env.example', type: 'file', purpose: 'Documents GEMINI_API_KEY, GATEWAY_JWT_SECRET, ALLOWED_ORIGIN.' },
          {
            name: 'src',
            path: '/ai-gateway/src',
            type: 'dir',
            purpose: 'Express server, middleware, Zod schemas, and Gemini integration service.',
            children: [
              { name: 'server.ts', path: '/ai-gateway/src/server.ts', type: 'file', purpose: 'Express bootstrap with Helmet, TLS headers, JSON body caps, and route registration.' },
              { name: 'middleware/authJwt.ts', path: '/ai-gateway/src/middleware/authJwt.ts', type: 'file', purpose: 'Verifies short-lived session JWT and per-user rate limit.' },
              { name: 'schemas/aiSchemas.ts', path: '/ai-gateway/src/schemas/aiSchemas.ts', type: 'file', purpose: 'Zod schemas validating requests and structured Gemini JSON responses.' },
              {
                name: 'services/geminiService.ts',
                path: '/ai-gateway/src/services/geminiService.ts',
                type: 'file',
                purpose: 'Encapsulates @google/genai calls for Assistant, NL Search, and Recommendations.',
                snippet: `import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function parseNaturalLanguageSearch(query: string) {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: query,
    config: {
      systemInstruction: 'Extract university catalog search filters. Never output SQL.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          subject: { type: Type.STRING },
          minYear: { type: Type.INTEGER },
          availableOnly: { type: Type.BOOLEAN }
        },
        required: ['keywords', 'availableOnly']
      }
    }
  });
  return JSON.parse(response.text ?? '{}');
}`
              },
              { name: 'routes/aiRoutes.ts', path: '/ai-gateway/src/routes/aiRoutes.ts', type: 'file', purpose: 'POST /assistant, /nl-search, and /recommendations endpoints.' }
            ]
          },
          { name: 'tests', path: '/ai-gateway/tests', type: 'dir', purpose: 'Vitest + Supertest API contract, auth, and schema validation tests.' }
        ]
      }
    ]
  }
];

export const ROADMAP_PHASES: RoadmapPhase[] = [
  {
    id: 'P1',
    phase: 'Phase 1',
    title: 'Core Foundation, SQLite Schema & OOP Domain',
    weeks: 'Weeks 1 – 2',
    dependencies: ['None (Project Kickoff)'],
    deliverables: [
      'CMake C++20/Qt6 build pipeline & modular targets (ulms_core, ulms_data, ulms_ui).',
      'SQLite 3 WAL DatabaseManager, MigrationRunner, and 11-table schema + FTS5 triggers.',
      'Core Domain classes (User, Book, BookCopy, Loan, Fine, FineStrategy) + unit tests.'
    ],
    exitCriteria: 'Migrations run cleanly on blank SQLite file; all Domain GoogleTest specs pass.'
  },
  {
    id: 'P2',
    phase: 'Phase 2',
    title: 'Authentication, RBAC & Member Governance',
    weeks: 'Weeks 3 – 4',
    dependencies: ['Phase 1 (USER & LENDING_POLICY tables)'],
    deliverables: [
      'Argon2id password hashing, lockout rules, AuthService, and PermissionGuard.',
      'LoginDialog, ChangePasswordDialog, and role-adaptive MainWindow shell.',
      'MemberDirectoryWidget, Member CRUD, and atomic CSV semester roster importer.'
    ],
    exitCriteria: 'RBAC negative tests prove Teacher/Student cannot invoke Admin/Librarian services.'
  },
  {
    id: 'P3',
    phase: 'Phase 3',
    title: 'Catalog, FTS5 Search & Circulation Desk',
    weeks: 'Weeks 5 – 7',
    dependencies: ['Phase 1 (BOOK/BOOK_COPY)', 'Phase 2 (Auth & Members)'],
    deliverables: [
      'Book & physical barcode copy management + ISBN-13 validator.',
      'FTS5 instant search + shelf availability view + FIFO Reservation queue.',
      'Barcode-driven CirculationService (Issue, Return, Renew) with BEGIN IMMEDIATE ACID locks.'
    ],
    exitCriteria: '100k-copy FTS5 search benchmarks < 80ms; concurrent checkout test prevents double-issue.'
  },
  {
    id: 'P4',
    phase: 'Phase 4',
    title: 'Fine Ledger, Admin Dashboard & Reporting',
    weeks: 'Weeks 8 – 9',
    dependencies: ['Phase 3 (LOAN return events)'],
    deliverables: [
      'FineService (integer cents), PaymentTransaction ledger, waivers, and printable receipts.',
      'AdminDashboardWidget (KPIs, PolicyMatrixEditor, AuditLogViewer, hot SQLite backup).',
      'ReportsAnalyticsWidget with QPdfWriter PDF generation and CSV export.'
    ],
    exitCriteria: 'Fine arithmetic tests verify zero rounding error; PDF/CSV exports validate cleanly.'
  },
  {
    id: 'P5',
    phase: 'Phase 5',
    title: 'Node.js/Express AI Gateway & Gemini Integration',
    weeks: 'Weeks 10 – 11',
    dependencies: ['Phase 2 (Session JWT)', 'Phase 3 (FTS5 Catalog)'],
    deliverables: [
      'Express TypeScript service with Helmet, JWT auth, rate limiting, and Zod validation.',
      'Gemini 2.5 Flash integration for AI Assistant, NL Search, and Personalized Recommendations.',
      'C++ AiGatewayClient (QNetworkAccessManager), PII stripper, and 24h SQLite recommendation cache.'
    ],
    exitCriteria: 'Supertest validates schema safety; Qt client degrades gracefully when gateway is offline.'
  },
  {
    id: 'P6',
    phase: 'Phase 6',
    title: 'End-to-End QA, Security Hardening & Campus Pilot',
    weeks: 'Week 12',
    dependencies: ['Phase 4', 'Phase 5'],
    deliverables: [
      'Full QtTest GUI automation + barcode scanner hardware-in-the-loop verification.',
      'Static binary secret scan, SQLi fuzzing, and WAL recovery drill.',
      'Windows/Linux installer packaging (CPack / windeployqt) and Admin operations manual.'
    ],
    exitCriteria: 'Zero Critical/High defects; >= 80% core coverage; signed release candidate.'
  }
];

export const RISK_REGISTER: RiskItem[] = [
  {
    id: 'RSK-01',
    category: 'Technical',
    risk: 'SQLite SQLITE_BUSY write contention under multi-desk simultaneous checkouts',
    likelihood: 'Medium',
    impact: 'High',
    mitigation: 'Enable PRAGMA journal_mode=WAL, busy_timeout=5000, keep transactions short using BEGIN IMMEDIATE, or deploy shared desk workstations against a dedicated local/LAN circulation server.'
  },
  {
    id: 'RSK-02',
    category: 'AI & Data',
    risk: 'Gemini API hallucinating non-existent books or shelf availability',
    likelihood: 'High',
    impact: 'High',
    mitigation: 'Use Retrieval-Augmented Grounding: C++ pre-queries local FTS5 first, passes verified catalog snippets to Express, and renders availability strictly from local SQLite queries.'
  },
  {
    id: 'RSK-03',
    category: 'Security',
    risk: 'Reverse-engineering Gemini API key from compiled C++ desktop binary',
    likelihood: 'High',
    impact: 'Critical',
    mitigation: 'Zero API keys in C++ client. All Gemini calls proxy through the institutional Node.js/Express server holding GEMINI_API_KEY in server environment variables.'
  },
  {
    id: 'RSK-04',
    category: 'Security',
    risk: 'Transmission of student PII (names, university IDs) to external LLM APIs',
    likelihood: 'Medium',
    impact: 'Critical',
    mitigation: 'PromptContextBuilder in C++ strips all personal identifiers, sending only department name, subject tags, and anonymized book titles.'
  },
  {
    id: 'RSK-05',
    category: 'Operational',
    risk: 'Campus internet outage disrupting library desk operations',
    likelihood: 'Medium',
    impact: 'Medium',
    mitigation: 'Strict decoupled architecture: 100% of circulation, cataloging, search, and fines run locally on SQLite; AI features fail gracefully with a clear offline notice.'
  },
  {
    id: 'RSK-06',
    category: 'Technical',
    risk: 'Qt UI thread freezing during large report aggregations or AI network calls',
    likelihood: 'Medium',
    impact: 'Medium',
    mitigation: 'Execute heavy SQLite queries on QThreadPool workers and AI HTTP calls via asynchronous QNetworkAccessManager signals.'
  }
];

export const SECURITY_CONTROLS: SecurityControl[] = [
  {
    id: 'SEC-01',
    domain: 'Credential Storage',
    threat: 'Offline database dump exposing user passwords',
    control: 'Argon2id Memory-Hard Hashing',
    implementationDetail: 'Per-user 16-byte CSPRNG salt via libsodium crypto_pwhash_str (OPSLIMIT=3, MEMLIMIT=64MB).'
  },
  {
    id: 'SEC-02',
    domain: 'Database Access',
    threat: 'SQL Injection via search bar or CSV import',
    control: '100% Parameterized Prepared Statements',
    implementationDetail: 'Every SQLite query binds parameters via sqlite3_prepare_v2 + sqlite3_bind_*; FTS5 inputs are phrase-escaped.'
  },
  {
    id: 'SEC-03',
    domain: 'Authorization',
    threat: 'Privilege escalation or UI bypass',
    control: 'Service-Layer RBAC Enforcement',
    implementationDetail: 'Every C++ Service method verifies SessionContext.hasPermission(...) before opening a database transaction.'
  },
  {
    id: 'SEC-04',
    domain: 'AI Gateway',
    threat: 'API quota abuse or unauthorized Express calls',
    control: 'Short-Lived JWT + Rate Limiting',
    implementationDetail: 'Express requires valid HMAC/JWT Bearer token (15m TTL) and enforces 30 requests/minute per user.'
  },
  {
    id: 'SEC-05',
    domain: 'Prompt Safety',
    threat: 'Prompt injection attempting SQL generation or policy override',
    control: 'Structured Output Schema + Zod Validation',
    implementationDetail: 'Gemini is bound to strict responseSchema JSON; Express validates via Zod and never passes raw text into SQL.'
  },
  {
    id: 'SEC-06',
    domain: 'Accountability',
    threat: 'Unattributed fine waivers or deleted records',
    control: 'Immutable Append-Only AUDIT_LOG',
    implementationDetail: 'Login failures, role changes, policy updates, checkouts, and fine waivers emit actor-attributed audit rows.'
  }
];

export const DB_CONSTRAINTS: DbConstraintItem[] = [
  {
    table: 'LOAN',
    constraint: 'Partial Unique Index idx_loan_one_active_per_copy ON LOAN(copy_id) WHERE returned_at IS NULL',
    enforcement: 'SQLite Engine Level',
    rationale: 'Mathematically prevents two patrons from holding active loans on the same physical barcode copy simultaneously.'
  },
  {
    table: 'BOOK_COPY',
    constraint: 'FOREIGN KEY (book_id) REFERENCES BOOK(book_id) ON DELETE RESTRICT',
    enforcement: 'PRAGMA foreign_keys = ON',
    rationale: 'Prevents accidental deletion of bibliographic titles that still have physical inventory copies.'
  },
  {
    table: 'FINE',
    constraint: 'CHECK (paid_cents + waived_cents <= assessed_cents) & Integer Cents',
    enforcement: 'SQLite CHECK Constraint',
    rationale: 'Eliminates IEEE-754 floating-point penny drift and prevents over-payment or over-waiver corruption.'
  },
  {
    table: 'USER & LENDING_POLICY',
    constraint: 'CHECK (role_name IN (\'Admin\',\'Librarian\',\'Teacher\',\'Student\')) + FK',
    enforcement: 'SQLite CHECK + Foreign Key',
    rationale: 'Guarantees every user is bound to an active lending policy row with valid quotas and fine rates.'
  },
  {
    table: 'BOOK & BOOK_FTS',
    constraint: 'AFTER INSERT / UPDATE Synchronization Triggers',
    enforcement: 'SQLite Trigger',
    rationale: 'Keeps the FTS5 full-text search index strictly synchronized with the relational BOOK table inside the same ACID transaction.'
  }
];

export const TEST_SUITES: TestSuiteSpec[] = [
  {
    layer: 'Domain & Business Rules',
    framework: 'GoogleTest (C++20)',
    scope: 'ISBN-13 validation, FineStrategy math, Loan overdue rules, CopyStatus state transitions, RBAC PermissionGuard.',
    keyAssertions: 'Verify Teacher 60-day vs Student 14-day due dates, grace period exemption, replacement cap, and unauthorized role rejection.',
    targetCoverage: '>= 90% branch coverage'
  },
  {
    layer: 'SQLite Repositories & Concurrency',
    framework: 'GoogleTest + :memory: & temp WAL SQLite',
    scope: 'Prepared statement CRUD, FTS5 ranking, idx_loan_one_active_per_copy constraint, rollback on mid-checkout failure.',
    keyAssertions: 'Verify double-issue of same barcode fails atomically and leaves copy_status unchanged.',
    targetCoverage: '>= 85% line coverage'
  },
  {
    layer: 'Qt Widgets & Async UI',
    framework: 'QtTest (QTestLib + QSignalSpy)',
    scope: 'LoginDialog lockout flow, CirculationDesk barcode Enter-advance, non-blocking search model updates.',
    keyAssertions: 'Verify Student login hides Admin tab; QBENCHMARK FTS5 search < 80ms on 100k seeded copies.',
    targetCoverage: 'All critical user journeys'
  },
  {
    layer: 'Node.js / Express AI Gateway',
    framework: 'Vitest + Supertest (Mocked @google/genai)',
    scope: 'JWT authentication, rate-limiter 429 responses, Zod validation on malformed Gemini payloads, PII rejection.',
    keyAssertions: 'Confirm missing Bearer token returns 401; malformed AI JSON returns 502 without leaking stack traces.',
    targetCoverage: '>= 90% route & middleware coverage'
  }
];
