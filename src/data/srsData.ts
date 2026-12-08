export type RoleType = 'Admin' | 'Librarian' | 'Teacher' | 'Student';
export type PriorityLevel = 'Must' | 'Should' | 'Could';

export interface SrsSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  paragraphs: string[];
  bulletPoints?: string[];
}

export interface RoleDefinition {
  role: RoleType;
  borrowQuota: number;
  loanDays: number;
  dailyFineRate: string;
  renewalLimit: number;
  summary: string;
  capabilities: string[];
}

export interface RbacPermissionRow {
  module: string;
  action: string;
  admin: string;
  librarian: string;
  teacher: string;
  student: string;
}

export interface FunctionalRequirement {
  id: string;
  moduleId: string;
  moduleName: string;
  title: string;
  description: string;
  roles: RoleType[];
  priority: PriorityLevel;
  acceptanceCriteria: string;
}

export interface NonFunctionalRequirement {
  id: string;
  category: 'Performance' | 'Security' | 'Reliability' | 'Usability' | 'Maintainability' | 'Portability';
  title: string;
  specification: string;
  verificationMethod: string;
}

export const SRS_OVERVIEW_SECTIONS: SrsSection[] = [
  {
    id: 'purpose',
    number: '1.1',
    title: 'Purpose & Scope',
    summary: 'IEEE 830 / ISO/IEC/IEEE 29148 compliant specification for an enterprise university library desktop platform.',
    paragraphs: [
      'The University Library Management System (ULMS) is a desktop-first, hybrid enterprise application engineered to automate physical catalog governance, multi-tier circulation workflows, academic member administration, fine accounting, and AI-assisted scholarly discovery.',
      'The native client is written in modern C++20 using Qt 6 Widgets and an Object-Oriented layered architecture backed by embedded SQLite 3 in Write-Ahead Logging (WAL) mode. Online AI capabilities—conversational library assistance, natural-language semantic search, and personalized recommendations—are isolated behind a TLS-secured Node.js + Express gateway communicating with the Google Gemini API.'
    ],
    bulletPoints: [
      'Supports four distinct institutional roles: Admin, Librarian, Teacher, and Student.',
      'Separates bibliographic metadata (Book titles) from physical inventory items (BookCopy barcodes) for accurate shelf and condition tracking.',
      'Guarantees offline continuity for all core circulation, search, and billing functions even when the external AI gateway is unreachable.'
    ]
  },
  {
    id: 'perspective',
    number: '1.2',
    title: 'Product Perspective & Hybrid Boundary',
    summary: 'Strict separation between deterministic local desktop transactions and stateless external AI inference.',
    paragraphs: [
      'Core library operations execute deterministically inside the Qt desktop executable against a local or university-networked SQLite database using ACID transactions. No Gemini API keys, prompt templates, or external HTTP credentials reside inside the compiled C++ binary.',
      'When an authenticated user triggers an AI feature, the Qt NetworkAccessManager issues an authenticated HTTPS JSON request (with a short-lived HMAC/JWT session token) to the Node.js + Express AI Gateway. The gateway enforces rate limits, sanitizes PII, injects grounded catalog context, invokes the Gemini API, and returns structured JSON responses.'
    ]
  },
  {
    id: 'constraints',
    number: '1.3',
    title: 'Design & Implementation Constraints',
    summary: 'Architectural boundaries governing language standards, memory management, SQLite concurrency, and AI isolation.',
    paragraphs: [
      'All C++ domain entities and Qt UI controllers must adhere to RAII memory ownership (std::unique_ptr, QObject parent-child ownership), SOLID design principles, and strict separation between presentation (Qt Widgets) and persistence (Repository pattern with prepared SQLite statements).',
      'Database writes must enforce foreign-key integrity (PRAGMA foreign_keys = ON), optimistic or serialized transaction locking (BEGIN IMMEDIATE), and parameterized queries to eliminate SQL injection vectors.'
    ]
  },
  {
    id: 'assumptions',
    number: '1.4',
    title: 'Assumptions & Dependencies',
    summary: 'Operational prerequisites for campus deployment and external AI connectivity.',
    paragraphs: [
      'Workstations run Windows 10/11, Ubuntu 22.04+, or macOS 13+ with Qt 6.5+ runtime libraries and hardware barcode scanners acting as HID keyboard wedges.',
      'Online AI features require campus network access to the institutional Node.js Express server (v20 LTS) and a valid server-side GEMINI_API_KEY configured in the gateway environment. Offline mode gracefully disables AI tabs while keeping 100% of circulation, cataloging, and reporting operational.'
    ]
  }
];

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    role: 'Admin',
    borrowQuota: 15,
    loanDays: 60,
    dailyFineRate: '$0.25',
    renewalLimit: 3,
    summary: 'Full governance over system configuration, staff accounts, RBAC policies, audit logs, backups, and analytics.',
    capabilities: [
      'Create, suspend, and assign roles to Librarians, Teachers, and Students.',
      'Configure global lending policies (quotas, loan periods, daily fine rates, holiday calendars).',
      'Inspect immutable security audit trails and trigger verified SQLite database backups/restores.',
      'View institution-wide circulation, overdue aging, and collection utilization analytics.'
    ]
  },
  {
    role: 'Librarian',
    borrowQuota: 10,
    loanDays: 30,
    dailyFineRate: '$0.50',
    renewalLimit: 2,
    summary: 'Operational authority for cataloging books, managing physical barcodes, issuing/returning loans, and settling fines.',
    capabilities: [
      'Add/edit bibliographic titles and register barcoded physical copies with shelf locations.',
      'Execute barcode-driven Issue, Return, Renew, and Lost/Damaged workflows.',
      'Record fine payments, issue partial waivers (within policy cap), and print receipts.',
      'Manage member registrations, card renewals, and holds/reservations queue.'
    ]
  },
  {
    role: 'Teacher',
    borrowQuota: 15,
    loanDays: 60,
    dailyFineRate: '$0.25',
    renewalLimit: 3,
    summary: 'Faculty privileges with extended borrowing durations, course-reserve requests, and scholarly AI discovery.',
    capabilities: [
      'Search catalog via keyword, faceted filters, or AI natural-language semantic queries.',
      'View personal active loans, due dates, accrued fines, and borrowing history.',
      'Place hold requests on checked-out copies and receive personalized research recommendations.',
      'Consult AI Library Assistant for literature discovery, syllabus alignment, and citation guidance.'
    ]
  },
  {
    role: 'Student',
    borrowQuota: 5,
    loanDays: 14,
    dailyFineRate: '$0.50',
    renewalLimit: 1,
    summary: 'Standard patron self-service discovery, loan tracking, availability alerts, and AI study assistance.',
    capabilities: [
      'Search real-time physical copy availability by campus branch, floor, and call number.',
      'Track personal loans, due dates, renewal eligibility, and outstanding fine balances.',
      'Place holds on unavailable titles and view personalized reading recommendations.',
      'Query the AI Library Assistant for topic guidance and plain-English book discovery.'
    ]
  }
];

export const RBAC_MATRIX: RbacPermissionRow[] = [
  { module: '01. Auth & RBAC', action: 'Login / Change Own Password', admin: 'Full', librarian: 'Full', teacher: 'Full', student: 'Full' },
  { module: '01. Auth & RBAC', action: 'Manage Roles & Policies', admin: 'Full', librarian: 'Denied', teacher: 'Denied', student: 'Denied' },
  { module: '02. Admin Dashboard', action: 'System KPIs, Audit Logs & Backup', admin: 'Full', librarian: 'Read Metrics', teacher: 'Denied', student: 'Denied' },
  { module: '03. Book & Copy Mgmt', action: 'Catalog CRUD & Physical Barcodes', admin: 'Full', librarian: 'Full', teacher: 'Read Only', student: 'Read Only' },
  { module: '04. Member Mgmt', action: 'Register / Suspend Members', admin: 'Full', librarian: 'Create/Edit Patrons', teacher: 'Self Read', student: 'Self Read' },
  { module: '05. Issuing & Returning', action: 'Checkout / Return / Renew Desk', admin: 'Full', librarian: 'Full', teacher: 'Self Renew', student: 'Self Renew' },
  { module: '06. Fines & Payments', action: 'Assess / Record Payment / Waive', admin: 'Full + Waive All', librarian: 'Collect + Cap Waive', teacher: 'Self Read', student: 'Self Read' },
  { module: '07. Search & Tracking', action: 'Catalog Search & Copy Shelf Status', admin: 'Full', librarian: 'Full', teacher: 'Full', student: 'Full' },
  { module: '08. Reports & Analytics', action: 'Generate & Export PDF/CSV Reports', admin: 'Full', librarian: 'Operational Reports', teacher: 'Denied', student: 'Denied' },
  { module: '09. AI Assistant', action: 'Conversational Library Q&A', admin: 'Full', librarian: 'Full', teacher: 'Full', student: 'Full' },
  { module: '10. AI NL Search', action: 'Semantic Natural-Language Query', admin: 'Full', librarian: 'Full', teacher: 'Full', student: 'Full' },
  { module: '11. AI Recommendations', action: 'Personalized Reading Suggestions', admin: 'Full', librarian: 'Full', teacher: 'Full', student: 'Full' }
];

export const FUNCTIONAL_REQUIREMENTS: FunctionalRequirement[] = [
  {
    id: 'FR-AUTH-01',
    moduleId: 'M01',
    moduleName: 'Authentication & RBAC',
    title: 'Salted Argon2id Credential Verification',
    description: 'The system shall authenticate users via university ID/email and password verified against Argon2id hashes stored in SQLite.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Must',
    acceptanceCriteria: 'Invalid credentials reject within 150ms; 5 consecutive failures lock account for 15 minutes and write an AUDIT_LOG entry.'
  },
  {
    id: 'FR-AUTH-02',
    moduleId: 'M01',
    moduleName: 'Authentication & RBAC',
    title: 'Session Context & Route Guard Enforcement',
    description: 'Upon login, SessionManager shall hydrate an immutable UserSession object with Role enum and granular permission flags controlling Qt navigation tabs and service methods.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Must',
    acceptanceCriteria: 'Unauthorized service calls throw PermissionDeniedException even if invoked programmatically outside the UI.'
  },
  {
    id: 'FR-AUTH-03',
    moduleId: 'M01',
    moduleName: 'Authentication & RBAC',
    title: 'Mandatory First-Login Password Rotation',
    description: 'Accounts provisioned by Admin/Librarian shall carry must_change_password=1, forcing password update before accessing workspace modules.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Should',
    acceptanceCriteria: 'User cannot dismiss password dialog until minimum 10-character complexity policy is satisfied.'
  },
  {
    id: 'FR-ADM-01',
    moduleId: 'M02',
    moduleName: 'Admin Dashboard',
    title: 'Real-Time Institutional KPI Aggregation',
    description: 'Admin Dashboard shall display active loans, overdue items, unpaid fine totals, total catalog copies, and daily checkouts.',
    roles: ['Admin'],
    priority: 'Must',
    acceptanceCriteria: 'KPIs refresh asynchronously on dashboard mount or manual reload within 300ms for 100k circulation rows.'
  },
  {
    id: 'FR-ADM-02',
    moduleId: 'M02',
    moduleName: 'Admin Dashboard',
    title: 'Lending Policy Matrix Configuration',
    description: 'Admin shall configure per-role borrow quotas, loan durations, grace periods, max renewals, and daily fine rates in LENDING_POLICY.',
    roles: ['Admin'],
    priority: 'Must',
    acceptanceCriteria: 'Updated policy rules immediately govern subsequent checkout transactions without restarting the application.'
  },
  {
    id: 'FR-ADM-03',
    moduleId: 'M02',
    moduleName: 'Admin Dashboard',
    title: 'Hot SQLite Online Backup & Integrity Verification',
    description: 'Admin shall initiate a consistent SQLite backup using sqlite3_backup API followed by PRAGMA integrity_check.',
    roles: ['Admin'],
    priority: 'Should',
    acceptanceCriteria: 'Backup completes without blocking active read sessions and outputs SHA-256 checksum.'
  },
  {
    id: 'FR-CAT-01',
    moduleId: 'M03',
    moduleName: 'Book & Copy Management',
    title: 'Bibliographic Record CRUD with ISBN-13 Validation',
    description: 'Librarians and Admins shall create, update, and archive Book records enforcing valid ISBN-10/ISBN-13 check digits and Dewey/LCC call numbers.',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'Duplicate ISBNs are prevented by UNIQUE constraint; invalid check digits trigger inline validation.'
  },
  {
    id: 'FR-CAT-02',
    moduleId: 'M03',
    moduleName: 'Book & Copy Management',
    title: 'Physical Copy Barcode & Lifecycle Tracking',
    description: 'Each Book title shall map 1:N to BookCopy records tracking unique barcode, shelf location, acquisition cost, condition, and status (Available, Loaned, Reserved, Maintenance, Lost).',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'Deleting a BookCopy with active loans is blocked; copy status transitions follow a validated state machine.'
  },
  {
    id: 'FR-MEM-01',
    moduleId: 'M04',
    moduleName: 'Member Management',
    title: 'Academic Patron Registration & Card Expiry',
    description: 'Staff shall register Teachers and Students with department, university ID, email, card expiration date, and standing status.',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'University ID and email enforce uniqueness; expired or suspended patrons are automatically blocked from checkout.'
  },
  {
    id: 'FR-MEM-02',
    moduleId: 'M04',
    moduleName: 'Member Management',
    title: 'CSV Batch Member Import with Rollback',
    description: 'Admin/Librarian shall bulk-import semester student rosters via CSV inside a single atomic SQLite transaction.',
    roles: ['Admin', 'Librarian'],
    priority: 'Could',
    acceptanceCriteria: 'Malformed rows generate an error report; partial imports do not corrupt existing member tables.'
  },
  {
    id: 'FR-CIRC-01',
    moduleId: 'M05',
    moduleName: 'Issuing & Returning',
    title: 'Atomic Barcode Checkout Workflow',
    description: 'Librarian scans Member ID and Copy Barcode; system verifies active status, borrow quota, overdue holds, and fine ceiling (< $10.00) before issuing.',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'INSERT into LOAN and UPDATE BOOK_COPY status=\'Loaned\' execute in one atomic BEGIN IMMEDIATE transaction.'
  },
  {
    id: 'FR-CIRC-02',
    moduleId: 'M05',
    moduleName: 'Issuing & Returning',
    title: 'Return Processing, Overdue Fine Assessment & Hold Trigger',
    description: 'Scanning a returned copy closes the LOAN record, calculates overdue days minus grace period, creates a FINE row if overdue, and flags pending reservations.',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'If a reservation exists in RESERVATION queue, copy transitions to Reserved and notifies librarian.'
  },
  {
    id: 'FR-CIRC-03',
    moduleId: 'M05',
    moduleName: 'Issuing & Returning',
    title: 'Policy-Aware Loan Renewal',
    description: 'Eligible Teachers and Students may renew active loans provided renewal_count < role max, loan is not overdue, and no active holds exist.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Must',
    acceptanceCriteria: 'Due date extends by role loan_days and increments renewal_count atomically.'
  },
  {
    id: 'FR-FIN-01',
    moduleId: 'M06',
    moduleName: 'Fine Calculation & Payments',
    title: 'Configurable Accrual & Replacement Fee Calculation',
    description: 'Fines shall compute as max(0, (return_date - due_date - grace_days) * daily_rate) capped at book replacement cost, or full replacement cost if marked Lost.',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'Calculations use integer cents in SQLite to prevent IEEE-754 floating-point rounding drift.'
  },
  {
    id: 'FR-FIN-02',
    moduleId: 'M06',
    moduleName: 'Fine Calculation & Payments',
    title: 'Partial/Full Payment Ledger & Receipt Printing',
    description: 'Staff shall record cash/card/campus-wallet payments into PAYMENT_TRANSACTION, updating FINE paid_cents and status (Unpaid, Partial, Paid, Waived).',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'Generates sequential receipt ID and renders printable QPrinter PDF/receipt view.'
  },
  {
    id: 'FR-SRCH-01',
    moduleId: 'M07',
    moduleName: 'Search & Availability Tracking',
    title: 'SQLite FTS5 Multi-Faceted Instant Search',
    description: 'All roles shall search across title, authors, ISBN, subject, and publisher via SQLite FTS5 full-text index with department, year, and availability filters.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Must',
    acceptanceCriteria: 'Returns ranked results under 50ms across 50,000+ catalog titles with live available/total copy counts.'
  },
  {
    id: 'FR-SRCH-02',
    moduleId: 'M07',
    moduleName: 'Search & Availability Tracking',
    title: 'Shelf Location & Copy Queue Reservation',
    description: 'Selecting a book shows every copy barcode, branch floor/aisle call number, and allows patrons to join the FIFO hold queue when 0 copies are available.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Should',
    acceptanceCriteria: 'Hold queue enforces 1 active reservation per member per title.'
  },
  {
    id: 'FR-RPT-01',
    moduleId: 'M08',
    moduleName: 'Reports & Analytics',
    title: 'Circulation, Overdue Aging & Revenue Reporting',
    description: 'Admin and Librarians shall generate date-ranged reports on top borrowed titles, department circulation trends, overdue aging buckets, and fine collections.',
    roles: ['Admin', 'Librarian'],
    priority: 'Must',
    acceptanceCriteria: 'Reports support on-screen QTableView sorting and clean CSV + formatted PDF export via QPdfWriter.'
  },
  {
    id: 'FR-AI-01',
    moduleId: 'M09',
    moduleName: 'AI Library Assistant',
    title: 'Context-Grounded Conversational Reference Desk',
    description: 'Users shall chat with the AI Library Assistant via the Qt panel; Express gateway sends catalog snippets and lending policy context to Gemini to answer availability, policy, and research questions.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Must',
    acceptanceCriteria: 'Assistant cites real catalog Book IDs/call numbers returned by local pre-retrieval and refuses fabricated holdings.'
  },
  {
    id: 'FR-AI-02',
    moduleId: 'M10',
    moduleName: 'AI Natural-Language Search',
    title: 'Intent Extraction to Structured Catalog Query',
    description: 'Users enter natural queries (e.g., "recent distributed systems textbooks available now for a 3rd year CS project"); Gemini returns structured JSON filters executed locally against SQLite FTS5.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Must',
    acceptanceCriteria: 'Express validates Gemini structured output with Zod schema; Qt executes safe parameterized SQLite query on returned descriptors.'
  },
  {
    id: 'FR-AI-03',
    moduleId: 'M11',
    moduleName: 'Personalized Recommendations',
    title: 'Anonymized Reading-History & Department Recommendations',
    description: 'Using anonymized borrowed genres, recent titles, and user department (never student name/ID), Gemini ranks candidate unread catalog titles with tailored explanations.',
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
    priority: 'Should',
    acceptanceCriteria: 'PII (email, full name, university ID) is stripped before leaving the C++ client; recommendations cache locally in SQLite for 24 hours.'
  }
];

export const NON_FUNCTIONAL_REQUIREMENTS: NonFunctionalRequirement[] = [
  {
    id: 'NFR-PERF-01',
    category: 'Performance',
    title: 'Local Query & UI Responsiveness',
    specification: 'FTS5 catalog searches and barcode checkouts must complete within <= 80ms (p95) on 100,000 book copies without blocking the Qt main event thread.',
    verificationMethod: 'QtTest QBENCHMARK suite on seeded 100k-row SQLite fixture + async QThreadPool worker verification.'
  },
  {
    id: 'NFR-PERF-02',
    category: 'Performance',
    title: 'AI Gateway Latency Budget',
    specification: 'Online AI endpoints shall return responses within <= 3.5s (p95) with immediate non-blocking UI spinner and user cancellation support.',
    verificationMethod: 'Express Supertest timing assertions and Qt QNetworkReply timeout handling (10s hard cap).'
  },
  {
    id: 'NFR-SEC-01',
    category: 'Security',
    title: 'Zero Embedded Secrets & TLS Transport',
    specification: 'GEMINI_API_KEY must exist strictly in server-side Express environment variables. Desktop-to-Express traffic requires HTTPS/TLS 1.3 and HMAC-SHA256 / JWT bearer tokens.',
    verificationMethod: 'Static binary string audit confirming no API keys in C++ executable; Express middleware integration tests.'
  },
  {
    id: 'NFR-SEC-02',
    category: 'Security',
    title: 'PII Minimization & Prompt Injection Guardrails',
    specification: 'User names, emails, and university IDs must never be transmitted to Gemini. Express enforces strict JSON schema output and input length/rate limits (30 req/min/user).',
    verificationMethod: 'Express payload inspection tests and Zod schema validation unit tests.'
  },
  {
    id: 'NFR-SEC-03',
    category: 'Security',
    title: 'Password Hashing & SQL Injection Prevention',
    specification: 'Passwords hashed with Argon2id (t=3, m=65536KB, p=1). 100% of SQLite queries must use sqlite3_prepare_v2 parameter binding.',
    verificationMethod: 'Code review checklist, unit test verifying salt uniqueness, and negative SQLi test suite.'
  },
  {
    id: 'NFR-REL-01',
    category: 'Reliability',
    title: 'ACID Consistency & Graceful Offline Degradation',
    specification: 'SQLite operates in WAL mode with synchronous=NORMAL and foreign_keys=ON. Network outage to Express/Gemini must never crash or degrade local circulation workflows.',
    verificationMethod: 'Fault-injection tests simulating mid-transaction power failure and unreachable Express gateway.'
  },
  {
    id: 'NFR-USE-01',
    category: 'Usability',
    title: 'Keyboard-First & Barcode Scanner Ergonomics',
    specification: 'Issue/Return desk supports zero-mouse barcode workflows (Enter-advance focus), WCAG AA contrast (4.5:1), and clear status indicators with explicit text labels.',
    verificationMethod: 'Usability walkthrough with simulated HID barcode input and Qt QShortcut tab-order audit.'
  },
  {
    id: 'NFR-MAINT-01',
    category: 'Maintainability',
    title: 'SOLID OOP & Decoupled Repository Architecture',
    specification: 'Domain services depend strictly on abstract C++ Repository interfaces (IBookRepository, ILoanRepository), enabling deterministic in-memory SQLite unit testing.',
    verificationMethod: 'CMake modular library targets (`ulms_core`, `ulms_data`, `ulms_ai`, `ulms_ui`) with >= 80% core unit test coverage.'
  },
  {
    id: 'NFR-PORT-01',
    category: 'Portability',
    title: 'Cross-Platform CMake & Qt 6 Build',
    specification: 'C++20 codebase compiles cleanly with zero warnings on MSVC/MinGW (Windows), GCC/Clang (Linux), and Clang (macOS) using CMake 3.24+.',
    verificationMethod: 'CI build matrix executing cmake --build and ctest across target compilers.'
  }
];
