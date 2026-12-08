export interface ArchitectureLayer {
  id: string;
  tier: string;
  name: string;
  technology: string;
  responsibilities: string[];
  interfaces: string[];
}

export interface ModuleSpec {
  id: string;
  code: string;
  name: string;
  actors: string[];
  cppClasses: string[];
  qtWidgets: string[];
  sqliteTables: string[];
  expressEndpoints: string[];
  description: string;
  keyRules: string[];
}

export interface SequenceStep {
  step: number;
  from: string;
  to: string;
  action: string;
  detail: string;
}

export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'presentation',
    tier: 'Tier 1 · Desktop GUI',
    name: 'Qt 6 Widgets Presentation Layer',
    technology: 'C++20 · Qt 6 Widgets · QSortFilterProxyModel · QPdfWriter',
    responsibilities: [
      'Renders role-filtered main workspace (QMainWindow + QStackedWidget + QTabWidget).',
      'Binds large catalog/loan datasets lazily through custom QAbstractTableModel subclasses.',
      'Captures HID barcode scanner events and enforces responsive non-blocking async UI updates via Qt Signals & Slots.'
    ],
    interfaces: ['Calls Application Services via Dependency Injection', 'Subscribes to async Worker signals']
  },
  {
    id: 'application',
    tier: 'Tier 2 · Business & Domain',
    name: 'OOP Domain & Service Layer',
    technology: 'Pure C++20 · STL · Strategy/Repository/Observer Patterns',
    responsibilities: [
      'Enforces RBAC permission guards, borrowing quotas, loan durations, and fine calculation strategies.',
      'Coordinates atomic multi-table circulation workflows via UnitOfWork / SQLite transactions.',
      'Strips PII and builds anonymized candidate context before dispatching AI requests.'
    ],
    interfaces: ['Exposes AuthService, CirculationService, FineService, CatalogService, AiGatewayClient']
  },
  {
    id: 'persistence',
    tier: 'Tier 3 · Local Storage',
    name: 'SQLite WAL Persistence & FTS5 Engine',
    technology: 'SQLite 3.45+ · FTS5 · WAL Journal · Prepared Statements',
    responsibilities: [
      'Maintains 3NF relational integrity with PRAGMA foreign_keys = ON and strict CHECK constraints.',
      'Delivers sub-50ms full-text book search via synchronized FTS5 virtual tables and triggers.',
      'Logs immutable security/circulation events in AUDIT_LOG and caches AI recommendations locally.'
    ],
    interfaces: ['Repository Implementations (SqliteBookRepo, SqliteLoanRepo, etc.)', 'MigrationRunner']
  },
  {
    id: 'gateway',
    tier: 'Tier 4 · Secure AI Proxy',
    name: 'Node.js + Express AI Gateway & Gemini API',
    technology: 'Node.js 20 LTS · Express · TypeScript · Zod · @google/genai',
    responsibilities: [
      'Authenticates desktop clients via short-lived JWT / HMAC tokens and enforces per-user rate limits.',
      'Holds GEMINI_API_KEY securely server-side; executes structured Gemini 2.5 Flash calls with JSON schemas.',
      'Prevents prompt injection and validates AI output schemas before returning results to Qt client.'
    ],
    interfaces: ['POST /api/v1/ai/assistant', 'POST /api/v1/ai/nl-search', 'POST /api/v1/ai/recommendations']
  }
];

export const CORE_MODULES: ModuleSpec[] = [
  {
    id: 'M01',
    code: 'Module 01',
    name: 'Authentication & Role-Based Access Control',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['AuthService', 'SessionManager', 'PasswordHasher', 'PermissionGuard'],
    qtWidgets: ['LoginDialog', 'ChangePasswordDialog', 'MainWindow'],
    sqliteTables: ['USER', 'LENDING_POLICY', 'AUDIT_LOG'],
    expressEndpoints: ['POST /api/v1/auth/gateway-token'],
    description: 'Verifies Argon2id credentials, enforces account lockouts after 5 failed attempts, hydrates role permissions, and issues signed session tokens for the AI gateway.',
    keyRules: [
      'Never store plaintext passwords or unsalted hashes.',
      'Enforce RBAC checks inside C++ Service methods, not merely by hiding Qt menu buttons.'
    ]
  },
  {
    id: 'M02',
    code: 'Module 02',
    name: 'Admin Dashboard & System Governance',
    actors: ['Admin'],
    cppClasses: ['AdminService', 'PolicyService', 'BackupManager', 'AuditRepository'],
    qtWidgets: ['AdminDashboardWidget', 'PolicyMatrixEditor', 'AuditLogViewerWidget'],
    sqliteTables: ['LENDING_POLICY', 'AUDIT_LOG', 'LOAN', 'FINE', 'BOOK_COPY'],
    expressEndpoints: ['GET /api/v1/health'],
    description: 'Central command console for university library administrators to inspect live circulation KPIs, edit per-role lending rules, review immutable audit logs, and run hot SQLite backups.',
    keyRules: [
      'Audit log rows are append-only; neither Admin nor Librarian can edit or delete audit entries.',
      'Backups use sqlite3_backup_init/step APIs to guarantee snapshot consistency under WAL.'
    ]
  },
  {
    id: 'M03',
    code: 'Module 03',
    name: 'Book & Physical Copy Management',
    actors: ['Admin', 'Librarian'],
    cppClasses: ['CatalogService', 'Book', 'BookCopy', 'IsbnValidator', 'BookRepository'],
    qtWidgets: ['CatalogManagerWidget', 'BookEditorDialog', 'CopyBarcodeDialog'],
    sqliteTables: ['BOOK', 'BOOK_COPY', 'BOOK_FTS'],
    expressEndpoints: ['None (Local ACID)'],
    description: 'Manages bibliographic records (ISBN-13, title, author, edition, Dewey/LCC call number) separately from physical copy inventory (barcodes, condition, shelf aisle, lifecycle status).',
    keyRules: [
      'Synchronizes BOOK_FTS automatically via AFTER INSERT/UPDATE/DELETE triggers.',
      'Prevents deletion of titles with active or historical loan references (soft-archive instead).'
    ]
  },
  {
    id: 'M04',
    code: 'Module 04',
    name: 'Member Management',
    actors: ['Admin', 'Librarian'],
    cppClasses: ['MemberService', 'MemberProfile', 'UserRepository', 'CsvRosterImporter'],
    qtWidgets: ['MemberDirectoryWidget', 'MemberFormDialog', 'MemberDetailDrawer'],
    sqliteTables: ['USER', 'MEMBER_PROFILE', 'LOAN', 'FINE'],
    expressEndpoints: ['None (Local ACID)'],
    description: 'Administers university faculty and student profiles, department affiliations, library card validity, standing status (Active, Suspended, Graduated), and bulk semester CSV onboarding.',
    keyRules: [
      'Suspending a patron blocks new issues and renewals immediately while allowing fine settlement.',
      'Librarians can create/edit Teachers and Students but cannot elevate any user to Admin.'
    ]
  },
  {
    id: 'M05',
    code: 'Module 05',
    name: 'Book Issuing & Returning Desk',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['CirculationService', 'Loan', 'Reservation', 'TransactionGuard'],
    qtWidgets: ['CirculationDeskWidget', 'MyLoansWidget', 'HoldQueueWidget'],
    sqliteTables: ['LOAN', 'BOOK_COPY', 'RESERVATION', 'LENDING_POLICY', 'FINE'],
    expressEndpoints: ['None (Local ACID)'],
    description: 'High-speed barcode checkout, return check-in, FIFO reservation fulfillment, and policy-checked renewals backed by serialized SQLite transactions.',
    keyRules: [
      'Checkout checks: active member, unpaid fines <= threshold, active loans < role quota, copy status == Available.',
      'Return atomically updates copy status (Available or Reserved if hold queue non-empty) and assesses overdue fines.'
    ]
  },
  {
    id: 'M06',
    code: 'Module 06',
    name: 'Fine Calculation & Payment Recording',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['FineService', 'FineStrategy', 'StandardDailyFineStrategy', 'PaymentReceiptPrinter'],
    qtWidgets: ['FinesLedgerWidget', 'RecordPaymentDialog', 'ReceiptPreviewDialog'],
    sqliteTables: ['FINE', 'PAYMENT_TRANSACTION', 'LOAN', 'AUDIT_LOG'],
    expressEndpoints: ['None (Local ACID)'],
    description: 'Computes overdue and lost-book penalties using integer-cent precision, records partial/full settlements, supports policy-capped waivers, and exports printable receipts.',
    keyRules: [
      'All monetary amounts stored as INTEGER cents (e.g., 250 = $2.50) to eliminate floating-point errors.',
      'Waivers exceeding Librarian threshold ($25.00) require Admin approval.'
    ]
  },
  {
    id: 'M07',
    code: 'Module 07',
    name: 'Search & Availability Tracking',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['SearchService', 'CatalogSearchQuery', 'BookAvailabilityModel'],
    qtWidgets: ['CatalogSearchWidget', 'BookDetailPanel', 'ShelfAvailabilityTable'],
    sqliteTables: ['BOOK', 'BOOK_FTS', 'BOOK_COPY', 'RESERVATION'],
    expressEndpoints: ['None (Local FTS5)'],
    description: 'Instant keyword and faceted search across the university catalog showing live available copy counts, branch floor/aisle locations, earliest expected return dates, and hold placement.',
    keyRules: [
      'Queries run off the UI thread via QThreadPool and update QTableView via queued signals.',
      'Sanitizes FTS5 operators to prevent malformed MATCH syntax crashes.'
    ]
  },
  {
    id: 'M08',
    code: 'Module 08',
    name: 'Reports & Analytics',
    actors: ['Admin', 'Librarian'],
    cppClasses: ['ReportService', 'CirculationReportBuilder', 'PdfReportExporter', 'CsvExporter'],
    qtWidgets: ['ReportsAnalyticsWidget', 'DateRangeFilterBar', 'ReportPreviewWidget'],
    sqliteTables: ['LOAN', 'FINE', 'PAYMENT_TRANSACTION', 'BOOK', 'MEMBER_PROFILE'],
    expressEndpoints: ['None (Local SQL Aggregations)'],
    description: 'Generates structured operational and executive reports: top circulating titles, department utilization, overdue aging buckets (1-7, 8-30, 30+ days), and monthly fine revenue.',
    keyRules: [
      'Exports cleanly formatted PDF reports via QPdfWriter and UTF-8 BOM CSV files for Excel.',
      'Long-running aggregations display progress indicators and support cancellation.'
    ]
  },
  {
    id: 'M09',
    code: 'Module 09',
    name: 'AI Library Assistant',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['AiAssistantService', 'AiGatewayClient', 'PromptContextBuilder'],
    qtWidgets: ['AiAssistantDockWidget', 'CitationCardWidget'],
    sqliteTables: ['BOOK_FTS', 'BOOK_COPY', 'LENDING_POLICY'],
    expressEndpoints: ['POST /api/v1/ai/assistant'],
    description: 'Grounded conversational reference assistant. C++ performs local FTS5 pre-retrieval on the user topic, forwards anonymized catalog candidates + question to Express/Gemini, and displays clickable local book cards.',
    keyRules: [
      'Strict grounding: Gemini is instructed to cite only provided catalog book_id entries.',
      'Graceful fallback banner shown if Express gateway is offline.'
    ]
  },
  {
    id: 'M10',
    code: 'Module 10',
    name: 'AI Natural-Language Book Search',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['AiSearchService', 'NlSearchIntent', 'CatalogService'],
    qtWidgets: ['SmartSearchBar', 'ParsedFilterStrip', 'CatalogResultsTable'],
    sqliteTables: ['BOOK', 'BOOK_FTS', 'BOOK_COPY'],
    expressEndpoints: ['POST /api/v1/ai/nl-search'],
    description: 'Translates natural-language academic queries ("undergraduate compiler design books published after 2018 currently on shelf") into typed JSON search facets executed locally against SQLite.',
    keyRules: [
      'Gemini never generates raw SQL; Express returns validated JSON intent fields (keywords, subject, minYear, availableOnly).',
      'C++ builds a parameterized sqlite3_prepare_v2 query from the validated JSON.'
    ]
  },
  {
    id: 'M11',
    code: 'Module 11',
    name: 'Personalized Book Recommendations',
    actors: ['Admin', 'Librarian', 'Teacher', 'Student'],
    cppClasses: ['RecommendationService', 'AiGatewayClient', 'AiRecommendationCacheRepo'],
    qtWidgets: ['RecommendationsShelfWidget', 'RecommendationCard'],
    sqliteTables: ['LOAN', 'BOOK', 'AI_RECOMMENDATION_CACHE'],
    expressEndpoints: ['POST /api/v1/ai/recommendations'],
    description: 'Computes personalized academic reading suggestions from anonymized past subject categories, course department, and unread candidate pool, cached locally for 24 hours.',
    keyRules: [
      'Zero PII leaves the workstation—only department name, subject tags, and anonymous borrowed book titles.',
      'Cached in AI_RECOMMENDATION_CACHE to conserve API quota and keep startup instant.'
    ]
  }
];

export const AI_SEQUENCE_FLOW: SequenceStep[] = [
  {
    step: 1,
    from: 'Qt Search UI',
    to: 'AiSearchService (C++)',
    action: 'Submit natural-language query',
    detail: 'User types "Introductory quantum computing books available in Science Library" and clicks Smart Search.'
  },
  {
    step: 2,
    from: 'AiSearchService (C++)',
    to: 'AiGatewayClient (QNetwork)',
    action: 'POST /api/v1/ai/nl-search',
    detail: 'Attaches short-lived Bearer JWT + sanitized query string (no user PII) over TLS 1.3.'
  },
  {
    step: 3,
    from: 'Express Gateway',
    to: 'RateLimiter & AuthMiddleware',
    action: 'Validate JWT & quota',
    detail: 'Verifies HMAC/JWT signature, role claim, and 30 req/min sliding window limit.'
  },
  {
    step: 4,
    from: 'Express Gateway',
    to: 'Gemini API (@google/genai)',
    action: 'Structured JSON Intent Extraction',
    detail: 'Calls gemini-2.5-flash with responseSchema enforcing { keywords[], subjects[], branch?, availableOnly, minYear? }.'
  },
  {
    step: 5,
    from: 'Express Gateway',
    to: 'AiSearchService (C++)',
    action: '200 OK validated JSON',
    detail: 'Zod validates response schema; strips unexpected fields; returns typed JSON to Qt worker.'
  },
  {
    step: 6,
    from: 'CatalogService (C++)',
    to: 'SQLite WAL + FTS5',
    action: 'Parameterized local execution',
    detail: 'Binds extracted keywords and branch filters into sqlite3_prepare_v2 query; updates Qt table model.'
  }
];
