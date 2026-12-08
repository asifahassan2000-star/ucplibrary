import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AcademicConfig,
  AccountStatus,
  AdminOverviewPayload,
  AuditEvent,
  Book,
  BookCopy,
  BookWithAvailability,
  CollegeClass,
  CopyCondition,
  CopyStatus,
  CurrencyMigrationRecord,
  DashboardPayload,
  DegreeType,
  EnrichedFine,
  EnrichedLoan,
  EnrichedReservation,
  Fine,
  InstitutionCode,
  LegacyFinancialArchiveEntry,
  LendingPolicy,
  LibrarySettings,
  Loan,
  MemberCategory,
  PaymentMethod,
  PaymentTransaction,
  ReportsPayload,
  Reservation,
  RevokedSessionRecord,
  Role,
  UserRecord,
} from '../src/types/library.ts';
import { formatPkr } from '../src/utils/currency.ts';

interface StoredUser extends UserRecord {
  passwordHash: string;
}

interface DatabaseSchema {
  schemaVersion: number;
  currency: 'PKR';
  currencyMigration?: CurrencyMigrationRecord;
  legacyFinancialArchive?: LegacyFinancialArchiveEntry[];
  seq: {
    user: number;
    book: number;
    copy: number;
    loan: number;
    reservation: number;
    fine: number;
    payment: number;
    audit: number;
  };
  users: StoredUser[];
  books: Book[];
  copies: BookCopy[];
  loans: Loan[];
  reservations: Reservation[];
  fines: Fine[];
  payments: PaymentTransaction[];
  policies: LendingPolicy[];
  settings: LibrarySettings;
  academicConfig?: AcademicConfig;
  auditLogs: AuditEvent[];
  revokedSessions?: RevokedSessionRecord[];
}

const SCHEMA_VERSION = 3;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'ulms-store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const revokedJtis = new Map<string, number>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function getRoleHomePath(role: Role): string {
  if (role === 'Admin') return '/admin';
  if (role === 'Librarian') return '/librarian';
  if (role === 'Teacher') return '/faculty';
  return '/student';
}

export function signSessionToken(userId: number, role: Role): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      role,
      jti: crypto.randomUUID(),
      exp: Date.now() + 1000 * 60 * 60 * 12,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: number; role: Role; jti: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid: number;
      role: Role;
      jti?: string;
      exp: number;
    };
    if (!decoded.jti || decoded.exp < Date.now()) return null;
    if (revokedJtis.has(decoded.jti)) return null;
    return { uid: decoded.uid, role: decoded.role, jti: decoded.jti, exp: decoded.exp };
  } catch {
    return null;
  }
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function daysFromIso(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString();
}

function mapCategoryToRole(category: MemberCategory): Role {
  if (category === 'System Administrator') return 'Admin';
  if (category === 'Librarian') return 'Librarian';
  if (category === 'UCP Faculty Member' || category === 'Authorized College Faculty') return 'Teacher';
  return 'Student';
}

export function createDefaultAcademicConfig(): AcademicConfig {
  return {
    ucpProgrammes: [
      { id: 'bs-cs', name: 'BS Computer Science', degreeType: 'Undergraduate', department: 'Computer Science', requiresAcademicYear: false },
      { id: 'bs-se', name: 'BS Software Engineering', degreeType: 'Undergraduate', department: 'Computer Science', requiresAcademicYear: false },
      { id: 'bs-it', name: 'BS Information Technology', degreeType: 'Undergraduate', department: 'Computer Science', requiresAcademicYear: false },
      { id: 'bs-ai', name: 'BS Artificial Intelligence', degreeType: 'Undergraduate', department: 'Computer Science', requiresAcademicYear: false },
      { id: 'bs-ds', name: 'BS Data Science', degreeType: 'Undergraduate', department: 'Computer Science', requiresAcademicYear: false },
      { id: 'bba-hons', name: 'BBA (Hons)', degreeType: 'Undergraduate', department: 'Business Administration', requiresAcademicYear: false },
      { id: 'bs-af', name: 'BS Accounting & Finance', degreeType: 'Undergraduate', department: 'Business Administration', requiresAcademicYear: false },
      { id: 'bs-ee', name: 'BS Electrical Engineering', degreeType: 'Undergraduate', department: 'Electrical Engineering', requiresAcademicYear: true },
      { id: 'llb-5yr', name: 'LL.B (5 Years)', degreeType: 'Undergraduate', department: 'Law & Jurisprudence', requiresAcademicYear: true },
      { id: 'bs-eng', name: 'BS English Literature & Linguistics', degreeType: 'Undergraduate', department: 'English', requiresAcademicYear: false },
      { id: 'bs-biochem', name: 'BS Biochemistry & Biotechnology', degreeType: 'Undergraduate', department: 'Biological Sciences', requiresAcademicYear: false },
      { id: 'bs-math', name: 'BS Mathematics', degreeType: 'Undergraduate', department: 'Mathematics', requiresAcademicYear: false },
      { id: 'bs-econ', name: 'BS Economics', degreeType: 'Undergraduate', department: 'Economics', requiresAcademicYear: false },
      { id: 'adp-cs', name: 'ADP Computer Science', degreeType: 'Associate Degree', department: 'Computer Science', requiresAcademicYear: false },
      { id: 'adp-ba', name: 'ADP Business Administration', degreeType: 'Associate Degree', department: 'Business Administration', requiresAcademicYear: false },
      { id: 'adp-af', name: 'ADP Accounting & Finance', degreeType: 'Associate Degree', department: 'Business Administration', requiresAcademicYear: false },
      { id: 'adp-eng', name: 'ADP English', degreeType: 'Associate Degree', department: 'English', requiresAcademicYear: false },
    ],
    ucpSemesters: [
      'Semester 1',
      'Semester 2',
      'Semester 3',
      'Semester 4',
      'Semester 5',
      'Semester 6',
      'Semester 7',
      'Semester 8',
    ],
    ucpAcademicYears: ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'],
    pgcClasses: ['First Year', 'Second Year'],
    pgcAcademicYears: ['2024-2025', '2025-2026', '2026-2027'],
    pgcSubjectGroups: [
      'F.Sc (Pre-Engineering)',
      'F.Sc (Pre-Medical)',
      'ICS (Computer Science)',
      'I.Com (Commerce)',
      'FA (Humanities)',
    ],
  };
}

function mapSubjectGroupToDepartment(subjectGroup: string): string {
  const lower = subjectGroup.toLowerCase();
  if (lower.includes('pre-engineering')) return 'Pre-Engineering';
  if (lower.includes('pre-medical')) return 'Pre-Medical';
  if (lower.includes('ics') || lower.includes('computer')) return 'Computer Science';
  if (lower.includes('i.com') || lower.includes('commerce')) return 'Commerce';
  if (lower.includes('humanities') || lower.includes('fa')) return 'Humanities';
  return subjectGroup;
}

const DEFAULT_USER_ACADEMICS: Record<string, Partial<UserRecord>> = {
  admin: {
    institution: 'UCP',
    designation: 'Chief Librarian & System Administrator',
    employeeId: 'BWP-EMP-2019-001',
  },
  librarian: {
    institution: 'UCP',
    designation: 'Senior Librarian',
    employeeId: 'BWP-EMP-2021-014',
  },
  faculty: {
    institution: 'UCP',
    designation: 'Professor',
    employeeId: 'BWP-FAC-2020-104',
  },
  student: {
    institution: 'UCP',
    degreeType: 'Undergraduate',
    programme: 'BS Computer Science',
    semester: 'Semester 6',
    academicYear: '3rd Year',
  },
  'h.raza': {
    institution: 'UCP',
    degreeType: 'Undergraduate',
    programme: 'BS Electrical Engineering',
    semester: 'Semester 4',
    academicYear: '2nd Year',
  },
  'college.student': {
    institution: 'PGC',
    collegeClass: 'First Year',
    academicYear: '2025-2026',
    subjectGroup: 'F.Sc (Pre-Engineering)',
  },
  'college.faculty': {
    institution: 'PGC',
    designation: 'Lecturer',
    employeeId: 'PGC-FAC-2022-209',
  },
  'z.nawaz': {
    institution: 'UCP',
    degreeType: 'Undergraduate',
    programme: 'BBA (Hons)',
    semester: 'Semester 5',
    academicYear: '3rd Year',
  },
};

function createSeedDatabase(): DatabaseSchema {
  const seedPass = process.env.SEED_DEFAULT_PASSWORD || 'Library@2026';
  const defaultPass = hashPassword(seedPass);

  const users: StoredUser[] = [
    {
      id: 1,
      universityCode: 'UCP-ADM-01',
      registrationNumber: 'BWP-EMP-2019-001',
      username: 'admin',
      fullName: 'Dr. Tariq Mahmood',
      email: 'tariq.mahmood@ucp.edu.pk',
      role: 'Admin',
      memberCategory: 'System Administrator',
      status: 'Active',
      department: 'Library Administration',
      cardNumber: 'BWP-LIB-0001',
      cardExpiresOn: '2029-12-31',
      phone: '+92 62 2889001',
      createdAt: daysAgoIso(360),
      passwordHash: defaultPass,
    },
    {
      id: 2,
      universityCode: 'UCP-LIB-02',
      registrationNumber: 'BWP-EMP-2021-014',
      username: 'librarian',
      fullName: 'Sanaullah Qureshi',
      email: 'sanaullah.qureshi@ucp.edu.pk',
      role: 'Librarian',
      memberCategory: 'Librarian',
      status: 'Active',
      department: 'Central Library Operations',
      cardNumber: 'BWP-LIB-0002',
      cardExpiresOn: '2029-12-31',
      phone: '+92 62 2889014',
      createdAt: daysAgoIso(320),
      passwordHash: defaultPass,
    },
    {
      id: 3,
      universityCode: 'UCP-FAC-104',
      registrationNumber: 'BWP-FAC-2020-104',
      username: 'faculty',
      fullName: 'Prof. Kamran Siddiqui',
      email: 'kamran.siddiqui@ucp.edu.pk',
      role: 'Teacher',
      memberCategory: 'UCP Faculty Member',
      status: 'Active',
      department: 'Computer Science',
      cardNumber: 'BWP-FAC-0104',
      cardExpiresOn: '2028-08-31',
      phone: '+92 300 8681104',
      createdAt: daysAgoIso(240),
      passwordHash: defaultPass,
    },
    {
      id: 4,
      universityCode: 'UCP-STU-402',
      registrationNumber: 'BWP-BSCS-2023-042',
      username: 'student',
      fullName: 'Ayesha Khalid',
      email: 'ayesha.khalid@ucp.edu.pk',
      role: 'Student',
      memberCategory: 'UCP Student',
      status: 'Active',
      department: 'Computer Science',
      cardNumber: 'BWP-STU-0402',
      cardExpiresOn: '2027-06-30',
      phone: '+92 321 6804402',
      createdAt: daysAgoIso(180),
      passwordHash: defaultPass,
    },
    {
      id: 5,
      universityCode: 'UCP-STU-418',
      registrationNumber: 'BWP-BSEE-2024-018',
      username: 'h.raza',
      fullName: 'Hamza Raza',
      email: 'hamza.raza@ucp.edu.pk',
      role: 'Student',
      memberCategory: 'UCP Student',
      status: 'Active',
      department: 'Electrical Engineering',
      cardNumber: 'BWP-STU-0418',
      cardExpiresOn: '2028-06-30',
      phone: '+92 333 6124418',
      createdAt: daysAgoIso(150),
      passwordHash: defaultPass,
    },
    {
      id: 6,
      universityCode: 'COL-STU-712',
      registrationNumber: 'PGC-BWP-2025-712',
      username: 'college.student',
      fullName: 'Bilal Ahmed Khan',
      email: 'bilal.khan@pgc.edu.pk',
      role: 'Student',
      memberCategory: 'Authorized College Student',
      status: 'Active',
      department: 'Pre-Engineering',
      cardNumber: 'BWP-COL-0712',
      cardExpiresOn: '2027-05-31',
      phone: '+92 301 7780712',
      createdAt: daysAgoIso(110),
      passwordHash: defaultPass,
    },
    {
      id: 7,
      universityCode: 'COL-FAC-209',
      registrationNumber: 'PGC-FAC-2022-209',
      username: 'college.faculty',
      fullName: 'Ms. Nadia Farooq',
      email: 'nadia.farooq@pgc.edu.pk',
      role: 'Teacher',
      memberCategory: 'Authorized College Faculty',
      status: 'Active',
      department: 'Mathematics',
      cardNumber: 'BWP-CFAC-0209',
      cardExpiresOn: '2028-12-31',
      phone: '+92 302 8890209',
      createdAt: daysAgoIso(190),
      passwordHash: defaultPass,
    },
    {
      id: 8,
      universityCode: 'UCP-STU-495',
      registrationNumber: 'BWP-BBA-2023-095',
      username: 'z.nawaz',
      fullName: 'Zainab Nawaz',
      email: 'zainab.nawaz@ucp.edu.pk',
      role: 'Student',
      memberCategory: 'UCP Student',
      status: 'Suspended',
      department: 'Business Administration',
      cardNumber: 'BWP-STU-0495',
      cardExpiresOn: '2027-06-30',
      phone: '+92 345 7710495',
      createdAt: daysAgoIso(130),
      passwordHash: defaultPass,
    },
  ];

  const books: Book[] = [
    {
      id: 1,
      isbn13: '9780262046305',
      title: 'Introduction to Algorithms',
      authors: 'Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein',
      publisher: 'MIT Press',
      publicationYear: 2022,
      edition: '4th Edition',
      category: 'Computer Science',
      callNumber: 'QA76.6 .C662 2022',
      shelfLocation: 'Wing A · Rack CS-01',
      language: 'English',
      replacementCostPaisa: 450000,
      currency: 'PKR',
      summary: 'Comprehensive textbook covering data structures, graph algorithms, dynamic programming, NP-completeness, and parallel algorithms.',
      archived: false,
      createdAt: daysAgoIso(300),
    },
    {
      id: 2,
      isbn13: '9781491950357',
      title: 'Designing Data-Intensive Applications',
      authors: 'Martin Kleppmann',
      publisher: "O'Reilly Media",
      publicationYear: 2017,
      edition: '1st Edition',
      category: 'Computer Science',
      callNumber: 'QA76.9.D3 K58 2017',
      shelfLocation: 'Wing A · Rack CS-04',
      language: 'English',
      replacementCostPaisa: 320000,
      currency: 'PKR',
      summary: 'Architectural principles behind reliable, scalable, and maintainable distributed storage and stream processing systems.',
      archived: false,
      createdAt: daysAgoIso(290),
    },
    {
      id: 3,
      isbn13: '9780134093413',
      title: 'Operating System Concepts',
      authors: 'Abraham Silberschatz, Peter Baer Galvin, Greg Gagne',
      publisher: 'Wiley',
      publicationYear: 2018,
      edition: '10th Edition',
      category: 'Computer Science',
      callNumber: 'QA76.76.O63 S558 2018',
      shelfLocation: 'Wing A · Rack CS-06',
      language: 'English',
      replacementCostPaisa: 480000,
      currency: 'PKR',
      summary: 'Foundational text on process scheduling, virtual memory, concurrency synchronization, file systems, and kernel security.',
      archived: false,
      createdAt: daysAgoIso(280),
    },
    {
      id: 4,
      isbn13: '9780321486813',
      title: 'Compilers: Principles, Techniques, and Tools',
      authors: 'Alfred V. Aho, Monica S. Lam, Ravi Sethi, Jeffrey D. Ullman',
      publisher: 'Addison-Wesley',
      publicationYear: 2006,
      edition: '2nd Edition',
      category: 'Computer Science',
      callNumber: 'QA76.76.C65 A37 2006',
      shelfLocation: 'Wing A · Rack CS-08',
      language: 'English',
      replacementCostPaisa: 520000,
      currency: 'PKR',
      summary: 'Classic reference on lexical analysis, parsing, syntax-directed translation, intermediate code generation, and optimization.',
      archived: false,
      createdAt: daysAgoIso(270),
    },
    {
      id: 5,
      isbn13: '9780980232776',
      title: 'Introduction to Linear Algebra',
      authors: 'Gilbert Strang',
      publisher: 'Wellesley-Cambridge Press',
      publicationYear: 2023,
      edition: '6th Edition',
      category: 'Mathematics',
      callNumber: 'QA184.2 .S77 2023',
      shelfLocation: 'Wing B · Rack MT-02',
      language: 'English',
      replacementCostPaisa: 360000,
      currency: 'PKR',
      summary: 'Rigorous treatment of vector spaces, eigenvalues, singular value decomposition, and applications in data science.',
      archived: false,
      createdAt: daysAgoIso(250),
    },
    {
      id: 6,
      isbn13: '9780521809276',
      title: 'The Art of Electronics',
      authors: 'Paul Horowitz, Winfield Hill',
      publisher: 'Cambridge University Press',
      publicationYear: 2015,
      edition: '3rd Edition',
      category: 'Electrical Engineering',
      callNumber: 'TK7815 .H67 2015',
      shelfLocation: 'Wing B · Rack EE-03',
      language: 'English',
      replacementCostPaisa: 550000,
      currency: 'PKR',
      summary: 'Definitive practical guide to analog and digital circuit design, precision instrumentation, and embedded microcontrollers.',
      archived: false,
      createdAt: daysAgoIso(240),
    },
    {
      id: 7,
      isbn13: '9780199235056',
      title: 'Signal Processing and Linear Systems',
      authors: 'B. P. Lathi',
      publisher: 'Oxford University Press',
      publicationYear: 2018,
      edition: '2nd Edition',
      category: 'Electrical Engineering',
      callNumber: 'TK5102.9 .L38 2018',
      shelfLocation: 'Wing B · Rack EE-05',
      language: 'English',
      replacementCostPaisa: 410000,
      currency: 'PKR',
      summary: 'Continuous and discrete-time signals, Fourier series, Laplace and Z-transforms, and digital filter synthesis.',
      archived: false,
      createdAt: daysAgoIso(230),
    },
    {
      id: 8,
      isbn13: '9780134189000',
      title: 'Principles of Corporate Finance',
      authors: 'Richard A. Brealey, Stewart C. Myers, Franklin Allen',
      publisher: 'McGraw-Hill Education',
      publicationYear: 2022,
      edition: '14th Edition',
      category: 'Business & Management',
      callNumber: 'HG4026 .B667 2022',
      shelfLocation: 'Wing C · Rack MG-01',
      language: 'English',
      replacementCostPaisa: 440000,
      currency: 'PKR',
      summary: 'Authoritative text on capital budgeting, valuation, risk management, corporate governance, and capital structure.',
      archived: false,
      createdAt: daysAgoIso(220),
    },
    {
      id: 9,
      isbn13: '9780691158686',
      title: 'Macroeconomics: Theory and Policy',
      authors: 'Olivier Blanchard, David R. Johnson',
      publisher: 'Princeton University Press',
      publicationYear: 2021,
      edition: '8th Edition',
      category: 'Economics',
      callNumber: 'HB172.5 .B57 2021',
      shelfLocation: 'Wing C · Rack EC-04',
      language: 'English',
      replacementCostPaisa: 380000,
      currency: 'PKR',
      summary: 'Modern monetary policy, fiscal multipliers, sovereign debt sustainability, and open-economy exchange rate dynamics.',
      archived: false,
      createdAt: daysAgoIso(210),
    },
    {
      id: 10,
      isbn13: '9781107002111',
      title: 'Quantum Computation and Quantum Information',
      authors: 'Michael A. Nielsen, Isaac L. Chuang',
      publisher: 'Cambridge University Press',
      publicationYear: 2010,
      edition: '10th Anniversary Edition',
      category: 'Physics',
      callNumber: 'QA76.889 .N54 2010',
      shelfLocation: 'Wing B · Rack PH-01',
      language: 'English',
      replacementCostPaisa: 350000,
      currency: 'PKR',
      summary: 'Standard graduate text covering quantum circuits, Shor and Grover algorithms, quantum error correction, and entanglement.',
      archived: false,
      createdAt: daysAgoIso(200),
    },
    {
      id: 11,
      isbn13: '9780198855101',
      title: 'Constitutional and Administrative Law',
      authors: 'Hilaire Barnett',
      publisher: 'Routledge',
      publicationYear: 2021,
      edition: '14th Edition',
      category: 'Law & Jurisprudence',
      callNumber: 'KD3930 .B37 2021',
      shelfLocation: 'Wing C · Rack LW-02',
      language: 'English',
      replacementCostPaisa: 295000,
      currency: 'PKR',
      summary: 'Foundational analysis of separation of powers, judicial review, statutory interpretation, and constitutional accountability.',
      archived: false,
      createdAt: daysAgoIso(190),
    },
    {
      id: 12,
      isbn13: '9780393603491',
      title: 'Molecular Biology of the Cell',
      authors: 'Bruce Alberts, Rebecca Heald, Alexander Johnson',
      publisher: 'W. W. Norton & Company',
      publicationYear: 2022,
      edition: '7th Edition',
      category: 'Biological Sciences',
      callNumber: 'QH581.2 .M64 2022',
      shelfLocation: 'Wing B · Rack BS-07',
      language: 'English',
      replacementCostPaisa: 620000,
      currency: 'PKR',
      summary: 'Authoritative cellular and molecular genetics textbook covering CRISPR mechanisms, intracellular signaling, and genomics.',
      archived: false,
      createdAt: daysAgoIso(180),
    },
  ];

  const copies: BookCopy[] = [
    { id: 1, bookId: 1, barcode: 'UCP-BWP-1001', branch: 'Central Library – Main Hall', shelfLocation: 'Wing A · Rack CS-01', condition: 'Good', status: 'Loaned', acquiredOn: '2023-09-01' },
    { id: 2, bookId: 1, barcode: 'UCP-BWP-1002', branch: 'Central Library – Main Hall', shelfLocation: 'Wing A · Rack CS-01', condition: 'New', status: 'Available', acquiredOn: '2024-01-15' },
    { id: 3, bookId: 1, barcode: 'UCP-BWP-1003', branch: 'Computing & Engineering Wing', shelfLocation: 'Lab Floor · Rack CS-02', condition: 'Good', status: 'Available', acquiredOn: '2024-01-15' },
    { id: 4, bookId: 2, barcode: 'UCP-BWP-1004', branch: 'Central Library – Main Hall', shelfLocation: 'Wing A · Rack CS-04', condition: 'Good', status: 'Loaned', acquiredOn: '2022-08-20' },
    { id: 5, bookId: 2, barcode: 'UCP-BWP-1005', branch: 'Central Library – Main Hall', shelfLocation: 'Wing A · Rack CS-04', condition: 'Fair', status: 'Reserved', acquiredOn: '2022-08-20' },
    { id: 6, bookId: 3, barcode: 'UCP-BWP-1006', branch: 'Central Library – Main Hall', shelfLocation: 'Wing A · Rack CS-06', condition: 'Good', status: 'Available', acquiredOn: '2023-01-10' },
    { id: 7, bookId: 3, barcode: 'UCP-BWP-1007', branch: 'Central Library – Main Hall', shelfLocation: 'Wing A · Rack CS-06', condition: 'Good', status: 'Loaned', acquiredOn: '2023-01-10' },
    { id: 8, bookId: 4, barcode: 'UCP-BWP-1008', branch: 'Computing & Engineering Wing', shelfLocation: 'Wing A · Rack CS-08', condition: 'Fair', status: 'Available', acquiredOn: '2021-10-05' },
    { id: 9, bookId: 4, barcode: 'UCP-BWP-1009', branch: 'Computing & Engineering Wing', shelfLocation: 'Wing A · Rack CS-08', condition: 'Good', status: 'Available', acquiredOn: '2022-02-18' },
    { id: 10, bookId: 5, barcode: 'UCP-BWP-1010', branch: 'Central Library – Main Hall', shelfLocation: 'Wing B · Rack MT-02', condition: 'New', status: 'Available', acquiredOn: '2024-03-04' },
    { id: 11, bookId: 5, barcode: 'UCP-BWP-1011', branch: 'Central Library – Main Hall', shelfLocation: 'Wing B · Rack MT-02', condition: 'Good', status: 'Loaned', acquiredOn: '2023-05-12' },
    { id: 12, bookId: 6, barcode: 'UCP-BWP-1012', branch: 'Computing & Engineering Wing', shelfLocation: 'Wing B · Rack EE-03', condition: 'Good', status: 'Available', acquiredOn: '2023-06-14' },
    { id: 13, bookId: 6, barcode: 'UCP-BWP-1013', branch: 'Computing & Engineering Wing', shelfLocation: 'Wing B · Rack EE-03', condition: 'Fair', status: 'Maintenance', acquiredOn: '2021-09-22' },
    { id: 14, bookId: 7, barcode: 'UCP-BWP-1014', branch: 'Computing & Engineering Wing', shelfLocation: 'Wing B · Rack EE-05', condition: 'Good', status: 'Available', acquiredOn: '2023-07-03' },
    { id: 15, bookId: 8, barcode: 'UCP-BWP-1015', branch: 'Management & Law Collection', shelfLocation: 'Wing C · Rack MG-01', condition: 'New', status: 'Loaned', acquiredOn: '2024-04-11' },
    { id: 16, bookId: 8, barcode: 'UCP-BWP-1016', branch: 'Management & Law Collection', shelfLocation: 'Wing C · Rack MG-01', condition: 'Good', status: 'Available', acquiredOn: '2024-04-11' },
    { id: 17, bookId: 9, barcode: 'UCP-BWP-1017', branch: 'Management & Law Collection', shelfLocation: 'Wing C · Rack EC-04', condition: 'Good', status: 'Loaned', acquiredOn: '2023-02-28' },
    { id: 18, bookId: 10, barcode: 'UCP-BWP-1018', branch: 'Central Library – Main Hall', shelfLocation: 'Wing B · Rack PH-01', condition: 'New', status: 'Available', acquiredOn: '2024-05-19' },
    { id: 19, bookId: 11, barcode: 'UCP-BWP-1019', branch: 'Management & Law Collection', shelfLocation: 'Wing C · Rack LW-02', condition: 'Good', status: 'Available', acquiredOn: '2023-11-09' },
    { id: 20, bookId: 11, barcode: 'UCP-BWP-1020', branch: 'Management & Law Collection', shelfLocation: 'Wing C · Rack LW-02', condition: 'Good', status: 'Available', acquiredOn: '2023-11-09' },
    { id: 21, bookId: 12, barcode: 'UCP-BWP-1021', branch: 'Central Library – Main Hall', shelfLocation: 'Wing B · Rack BS-07', condition: 'New', status: 'Available', acquiredOn: '2024-06-12' },
    { id: 22, bookId: 12, barcode: 'UCP-BWP-1022', branch: 'Central Library – Main Hall', shelfLocation: 'Wing B · Rack BS-07', condition: 'Good', status: 'Available', acquiredOn: '2024-06-12' },
  ];

  const loans: Loan[] = [
    { id: 1, copyId: 1, bookId: 1, memberId: 4, issuedByUserId: 2, returnedToUserId: null, issuedAt: daysAgoIso(6), dueAt: daysFromIso(8), returnedAt: null, renewalCount: 0, status: 'Active' },
    { id: 2, copyId: 4, bookId: 2, memberId: 3, issuedByUserId: 2, returnedToUserId: null, issuedAt: daysAgoIso(15), dueAt: daysFromIso(45), returnedAt: null, renewalCount: 0, status: 'Active' },
    { id: 3, copyId: 7, bookId: 3, memberId: 5, issuedByUserId: 2, returnedToUserId: null, issuedAt: daysAgoIso(21), dueAt: daysAgoIso(7), returnedAt: null, renewalCount: 1, status: 'Overdue' },
    { id: 4, copyId: 11, bookId: 5, memberId: 7, issuedByUserId: 2, returnedToUserId: null, issuedAt: daysAgoIso(10), dueAt: daysFromIso(50), returnedAt: null, renewalCount: 0, status: 'Active' },
    { id: 5, copyId: 15, bookId: 8, memberId: 8, issuedByUserId: 2, returnedToUserId: null, issuedAt: daysAgoIso(28), dueAt: daysAgoIso(14), returnedAt: null, renewalCount: 0, status: 'Overdue' },
    { id: 6, copyId: 17, bookId: 9, memberId: 6, issuedByUserId: 2, returnedToUserId: null, issuedAt: daysAgoIso(4), dueAt: daysFromIso(10), returnedAt: null, renewalCount: 0, status: 'Active' },
    { id: 7, copyId: 2, bookId: 1, memberId: 5, issuedByUserId: 2, returnedToUserId: 2, issuedAt: daysAgoIso(36), dueAt: daysAgoIso(22), returnedAt: daysAgoIso(18), renewalCount: 0, status: 'Returned' },
    { id: 8, copyId: 12, bookId: 6, memberId: 4, issuedByUserId: 2, returnedToUserId: 2, issuedAt: daysAgoIso(48), dueAt: daysAgoIso(34), returnedAt: daysAgoIso(35), renewalCount: 0, status: 'Returned' },
    { id: 9, copyId: 21, bookId: 12, memberId: 6, issuedByUserId: 2, returnedToUserId: 2, issuedAt: daysAgoIso(70), dueAt: daysAgoIso(56), returnedAt: daysAgoIso(54), renewalCount: 0, status: 'Returned' },
    { id: 10, copyId: 19, bookId: 11, memberId: 3, issuedByUserId: 2, returnedToUserId: 2, issuedAt: daysAgoIso(95), dueAt: daysAgoIso(35), returnedAt: daysAgoIso(38), renewalCount: 0, status: 'Returned' },
  ];

  const reservations: Reservation[] = [
    { id: 1, bookId: 2, memberId: 4, assignedCopyId: 5, requestedAt: daysAgoIso(3), expiresAt: daysFromIso(2), status: 'ReadyForPickup' },
    { id: 2, bookId: 1, memberId: 6, assignedCopyId: null, requestedAt: daysAgoIso(1), expiresAt: null, status: 'Queued' },
  ];

  const fines: Fine[] = [
    { id: 1, loanId: 7, memberId: 5, reason: 'Overdue', assessedPaisa: 20000, paidPaisa: 20000, waivedPaisa: 0, currency: 'PKR', dailyRatePaisaApplied: 5000, status: 'Paid', assessedAt: daysAgoIso(18) },
    { id: 2, loanId: 9, memberId: 6, reason: 'Overdue', assessedPaisa: 10000, paidPaisa: 0, waivedPaisa: 0, currency: 'PKR', dailyRatePaisaApplied: 5000, status: 'Unpaid', assessedAt: daysAgoIso(54) },
    { id: 3, loanId: 5, memberId: 8, reason: 'Overdue', assessedPaisa: 65000, paidPaisa: 25000, waivedPaisa: 0, currency: 'PKR', dailyRatePaisaApplied: 5000, status: 'Partial', assessedAt: daysAgoIso(2) },
  ];

  const payments: PaymentTransaction[] = [
    { id: 1, fineId: 1, memberId: 5, processedByUserId: 2, amountPaisa: 20000, currency: 'PKR', method: 'Cash', receiptNumber: 'UCP-RCP-2026-0001', paidAt: daysAgoIso(17) },
    { id: 2, fineId: 3, memberId: 8, processedByUserId: 2, amountPaisa: 25000, currency: 'PKR', method: 'Card', receiptNumber: 'UCP-RCP-2026-0002', paidAt: daysAgoIso(1) },
  ];

  const policies: LendingPolicy[] = [
    { role: 'Admin', categoryLabel: 'System Administrator', maxActiveLoans: 15, loanDurationDays: 60, maxRenewals: 3, gracePeriodDays: 2, dailyFinePaisa: 2000, maxUnpaidFinePaisa: 250000, currency: 'PKR' },
    { role: 'Librarian', categoryLabel: 'Librarian', maxActiveLoans: 10, loanDurationDays: 30, maxRenewals: 2, gracePeriodDays: 2, dailyFinePaisa: 3000, maxUnpaidFinePaisa: 150000, currency: 'PKR' },
    { role: 'Teacher', categoryLabel: 'UCP & Authorized College Faculty', maxActiveLoans: 12, loanDurationDays: 60, maxRenewals: 3, gracePeriodDays: 2, dailyFinePaisa: 2000, maxUnpaidFinePaisa: 200000, currency: 'PKR' },
    { role: 'Student', categoryLabel: 'UCP & Authorized College Students', maxActiveLoans: 5, loanDurationDays: 14, maxRenewals: 1, gracePeriodDays: 1, dailyFinePaisa: 5000, maxUnpaidFinePaisa: 100000, currency: 'PKR' },
  ];

  const settings: LibrarySettings = {
    institutionName: 'University of Central Punjab',
    campusName: 'Bahawalpur Campus',
    libraryName: 'UCP Bahawalpur Campus – Library Management System',
    defaultBranch: 'Central Library – Main Hall',
    branches: ['Central Library – Main Hall', 'Computing & Engineering Wing', 'Management & Law Collection'],
    holdExpiryDays: 3,
    allowSelfRenewal: true,
    emailAlertsEnabled: true,
    currencyCode: 'PKR',
    currencySymbol: 'Rs.',
  };

  const auditLogs: AuditEvent[] = [
    {
      id: 1,
      actorName: 'Sanaullah Qureshi',
      actorRole: 'Librarian',
      eventType: 'LOAN_ISSUED',
      targetEntity: 'LOAN',
      summary: 'Issued copy UCP-BWP-1017 (Macroeconomics: Theory and Policy) to Bilal Ahmed Khan (COL-STU-712).',
      createdAt: daysAgoIso(4),
    },
    {
      id: 2,
      actorName: 'Dr. Tariq Mahmood',
      actorRole: 'Admin',
      eventType: 'MEMBER_SUSPENDED',
      targetEntity: 'USER',
      summary: 'Suspended borrowing privileges for Zainab Nawaz (UCP-STU-495) pending overdue settlement.',
      createdAt: daysAgoIso(2),
    },
    {
      id: 3,
      actorName: 'Sanaullah Qureshi',
      actorRole: 'Librarian',
      eventType: 'PAYMENT_RECORDED',
      targetEntity: 'FINE',
      summary: 'Recorded Rs. 250.00 Card settlement (Receipt UCP-RCP-2026-0002) for Zainab Nawaz.',
      createdAt: daysAgoIso(1),
    },
    {
      id: 4,
      actorName: 'Sanaullah Qureshi',
      actorRole: 'Librarian',
      eventType: 'RESERVATION_READY',
      targetEntity: 'RESERVATION',
      summary: 'Assigned copy UCP-BWP-1005 (Designing Data-Intensive Applications) to Ayesha Khalid hold shelf.',
      createdAt: daysAgoIso(1),
    },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    currency: 'PKR',
    seq: { user: 8, book: 12, copy: 22, loan: 10, reservation: 2, fine: 3, payment: 2, audit: 4 },
    users,
    books,
    copies,
    loans,
    reservations,
    fines,
    payments,
    policies,
    settings,
    academicConfig: createDefaultAcademicConfig(),
    auditLogs,
  };
}

export function migrateLegacyStoreToPkr(rawParsed: Record<string, unknown>): DatabaseSchema {
  const nowIso = new Date().toISOString();
  const legacyArchive: LegacyFinancialArchiveEntry[] = [];

  const legacyBooks = Array.isArray(rawParsed.books) ? (rawParsed.books as Record<string, unknown>[]) : [];
  const legacyFines = Array.isArray(rawParsed.fines) ? (rawParsed.fines as Record<string, unknown>[]) : [];
  const legacyPayments = Array.isArray(rawParsed.payments) ? (rawParsed.payments as Record<string, unknown>[]) : [];
  const legacyPolicies = Array.isArray(rawParsed.policies) ? (rawParsed.policies as Record<string, unknown>[]) : [];
  const legacyLogs = Array.isArray(rawParsed.auditLogs) ? (rawParsed.auditLogs as AuditEvent[]) : [];

  // Explicit migration policy: never silently relabel or FX-convert historical foreign-currency fine/payment records.
  // Preserve structural relationships (IDs, loans, reservations, users, books) while isolating legacy minor-unit values.
  for (const lf of legacyFines) {
    const rawAssessed = Number(lf.assessedCents ?? lf.assessedPaisa ?? 0);
    legacyArchive.push({
      recordType: 'fine',
      originalId: Number(lf.id ?? 0),
      linkedLoanId: Number(lf.loanId ?? 0),
      linkedMemberId: Number(lf.memberId ?? 0),
      originalCurrencyUnit: 'LEGACY_MINOR_UNIT',
      originalMinorUnits: Math.trunc(rawAssessed),
      migrationNote: 'Archived without silent conversion during PKR standardization; requires explicit administrative reassessment if active.',
      archivedAt: nowIso,
    });
  }

  for (const lp of legacyPayments) {
    const rawAmt = Number(lp.amountCents ?? lp.amountPaisa ?? 0);
    legacyArchive.push({
      recordType: 'payment',
      originalId: Number(lp.id ?? 0),
      linkedFineId: Number(lp.fineId ?? 0),
      linkedMemberId: Number(lp.memberId ?? 0),
      originalCurrencyUnit: 'LEGACY_MINOR_UNIT',
      originalMinorUnits: Math.trunc(rawAmt),
      migrationNote: 'Archived historical payment receipt without silent currency conversion.',
      archivedAt: nowIso,
    });
  }

  const migratedBooks: Book[] = legacyBooks.map((b) => {
    const { replacementCostCents: oldCost, ...rest } = b;
    if (typeof oldCost === 'number') {
      legacyArchive.push({
        recordType: 'bookCost',
        originalId: Number(b.id ?? 0),
        originalCurrencyUnit: 'LEGACY_MINOR_UNIT',
        originalMinorUnits: Math.trunc(oldCost),
        migrationNote: 'Legacy catalog replacement valuation archived; default PKR valuation assigned pending review.',
        archivedAt: nowIso,
      });
    }
    return {
      ...(rest as unknown as Book),
      replacementCostPaisa: typeof b.replacementCostPaisa === 'number' ? Math.trunc(b.replacementCostPaisa) : 350000,
      currency: 'PKR',
    };
  });

  const pkrDefaults: Record<Role, { daily: number; max: number }> = {
    Admin: { daily: 2000, max: 250000 },
    Librarian: { daily: 3000, max: 150000 },
    Teacher: { daily: 2000, max: 200000 },
    Student: { daily: 5000, max: 100000 },
  };

  const migratedPolicies: LendingPolicy[] = legacyPolicies.map((p) => {
    const role = (p.role as Role) || 'Student';
    const def = pkrDefaults[role] ?? pkrDefaults.Student;
    return {
      role,
      categoryLabel: String(p.categoryLabel ?? role),
      maxActiveLoans: Number(p.maxActiveLoans ?? 5),
      loanDurationDays: Number(p.loanDurationDays ?? 14),
      maxRenewals: Number(p.maxRenewals ?? 1),
      gracePeriodDays: Number(p.gracePeriodDays ?? 1),
      dailyFinePaisa: typeof p.dailyFinePaisa === 'number' ? Math.trunc(p.dailyFinePaisa) : def.daily,
      maxUnpaidFinePaisa: typeof p.maxUnpaidFinePaisa === 'number' ? Math.trunc(p.maxUnpaidFinePaisa) : def.max,
      currency: 'PKR',
    };
  });

  const rawSettings = (rawParsed.settings ?? {}) as Record<string, unknown>;
  const migratedSettings: LibrarySettings = {
    institutionName: String(rawSettings.institutionName ?? 'University of Central Punjab'),
    campusName: String(rawSettings.campusName ?? 'Bahawalpur Campus'),
    libraryName: String(rawSettings.libraryName ?? 'UCP Bahawalpur Campus – Library Management System'),
    defaultBranch: String(rawSettings.defaultBranch ?? 'Central Library – Main Hall'),
    branches: Array.isArray(rawSettings.branches)
      ? (rawSettings.branches as string[])
      : ['Central Library – Main Hall', 'Computing & Engineering Wing', 'Management & Law Collection'],
    holdExpiryDays: Number(rawSettings.holdExpiryDays ?? 3),
    allowSelfRenewal: Boolean(rawSettings.allowSelfRenewal ?? true),
    emailAlertsEnabled: Boolean(rawSettings.emailAlertsEnabled ?? true),
    currencyCode: 'PKR',
    currencySymbol: 'Rs.',
  };

  const seqRaw = (rawParsed.seq ?? {}) as Record<string, number>;
  const nextAuditId = Number(seqRaw.audit ?? legacyLogs.length) + 1;
  const migrationAudit: AuditEvent = {
    id: nextAuditId,
    actorName: 'System Migration Service',
    actorRole: 'Admin',
    eventType: 'CURRENCY_MIGRATION_RECORDED',
    targetEntity: 'DATABASE',
    summary: `Standardized active ledger to PKR (integer paisa); archived ${legacyArchive.length} legacy pre-PKR monetary records without silent conversion.`,
    createdAt: nowIso,
  };

  return {
    schemaVersion: SCHEMA_VERSION,
    currency: 'PKR',
    currencyMigration: {
      fromSchemaVersion: Number(rawParsed.schemaVersion ?? 2),
      toSchemaVersion: SCHEMA_VERSION,
      targetCurrency: 'PKR',
      policyApplied: 'ARCHIVE_LEGACY_WITHOUT_SILENT_CONVERSION',
      archivedRecordCount: legacyArchive.length,
      migratedAt: nowIso,
    },
    legacyFinancialArchive: legacyArchive,
    seq: {
      user: Number(seqRaw.user ?? 8),
      book: Number(seqRaw.book ?? 12),
      copy: Number(seqRaw.copy ?? 22),
      loan: Number(seqRaw.loan ?? 10),
      reservation: Number(seqRaw.reservation ?? 2),
      fine: Number(seqRaw.fine ?? 0),
      payment: Number(seqRaw.payment ?? 0),
      audit: nextAuditId,
    },
    users: (rawParsed.users as StoredUser[]) ?? [],
    books: migratedBooks,
    copies: (rawParsed.copies as BookCopy[]) ?? [],
    loans: (rawParsed.loans as Loan[]) ?? [],
    reservations: (rawParsed.reservations as Reservation[]) ?? [],
    fines: [],
    payments: [],
    policies: migratedPolicies,
    settings: migratedSettings,
    auditLogs: [migrationAudit, ...legacyLogs.filter((l) => !l.summary.includes('$') && !l.summary.includes('USD'))],
  };
}

class LibraryDatabase {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
    this.hydrateRevokedSessions();
    this.hydrateAcademicMetadata();
  }

  private hydrateAcademicMetadata(): void {
    let changed = false;
    if (!this.data.academicConfig) {
      this.data.academicConfig = createDefaultAcademicConfig();
      changed = true;
    }
    for (const u of this.data.users) {
      const defaults = DEFAULT_USER_ACADEMICS[u.username];
      if (!u.institution) {
        u.institution =
          u.memberCategory === 'Authorized College Student' || u.memberCategory === 'Authorized College Faculty'
            ? 'PGC'
            : 'UCP';
        changed = true;
      }
      if (defaults) {
        for (const [k, v] of Object.entries(defaults)) {
          if ((u as unknown as Record<string, unknown>)[k] === undefined) {
            (u as unknown as Record<string, unknown>)[k] = v;
            changed = true;
          }
        }
      }
    }
    if (changed) {
      this.save();
    }
  }

  private hydrateRevokedSessions(): void {
    const now = Date.now();
    const list = Array.isArray(this.data.revokedSessions) ? this.data.revokedSessions : [];
    const active = list.filter((entry) => entry.exp > now);
    for (const entry of active) {
      revokedJtis.set(entry.jti, entry.exp);
    }
    this.data.revokedSessions = active;
  }

  private load(): DatabaseSchema {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      const seed = createSeedDatabase();
      fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    }
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed.schemaVersion === SCHEMA_VERSION && parsed.currency === 'PKR') {
        return parsed as unknown as DatabaseSchema;
      }
      if (parsed.schemaVersion === 2) {
        const migrated = migrateLegacyStoreToPkr(parsed);
        fs.writeFileSync(DB_PATH, JSON.stringify(migrated, null, 2), 'utf8');
        return migrated;
      }
      const seed = createSeedDatabase();
      fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    } catch {
      const seed = createSeedDatabase();
      fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    }
  }

  private save(): void {
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, DB_PATH);
  }

  private toPublicUser(u: StoredUser): UserRecord {
    const { passwordHash: _ignored, ...rest } = u;
    const activeLoansCount = this.data.loans.filter((l) => l.memberId === u.id && !l.returnedAt).length;
    return { ...rest, activeLoansCount };
  }

  private logAudit(actor: StoredUser, eventType: string, targetEntity: string, summary: string): void {
    this.data.seq.audit += 1;
    this.data.auditLogs.unshift({
      id: this.data.seq.audit,
      actorName: actor.fullName,
      actorRole: actor.role,
      eventType,
      targetEntity,
      summary,
      createdAt: new Date().toISOString(),
    });
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 200);
    }
  }

  authenticate(
    usernameOrEmail: string,
    password: string
  ): { token: string; user: UserRecord; redirectPath: string } | null {
    const key = usernameOrEmail.trim().toLowerCase();
    const user = this.data.users.find(
      (u) =>
        u.username.toLowerCase() === key ||
        u.email.toLowerCase() === key ||
        u.universityCode.toLowerCase() === key ||
        u.registrationNumber.toLowerCase() === key
    );
    if (!user || user.status === 'Archived') return null;
    if (!verifyPassword(password, user.passwordHash)) return null;
    if ((user.role === 'Admin' || user.role === 'Librarian') && user.status !== 'Active') {
      throw new Error('This staff account is pending System Administrator activation.');
    }
    const token = signSessionToken(user.id, user.role);
    return {
      token,
      user: this.toPublicUser(user),
      redirectPath: getRoleHomePath(user.role),
    };
  }

  revokeSessionToken(token: string): boolean {
    const verified = verifySessionToken(token);
    if (!verified) return false;
    const now = Date.now();
    revokedJtis.set(verified.jti, verified.exp);
    for (const [key, exp] of revokedJtis.entries()) {
      if (exp <= now) revokedJtis.delete(key);
    }
    const existing = Array.isArray(this.data.revokedSessions) ? this.data.revokedSessions : [];
    const active = existing.filter((entry) => entry.exp > now && entry.jti !== verified.jti);
    active.push({ jti: verified.jti, exp: verified.exp });
    this.data.revokedSessions = active;
    this.save();
    return true;
  }

  getUserById(id: number): UserRecord | null {
    const u = this.data.users.find((item) => item.id === id);
    return u ? this.toPublicUser(u) : null;
  }

  private getStoredUser(id: number): StoredUser {
    const u = this.data.users.find((item) => item.id === id);
    if (!u) throw new Error('Authenticated user record not found.');
    return u;
  }

  getBooksWithAvailability(includeArchived = false): BookWithAvailability[] {
    return this.data.books
      .filter((b) => (includeArchived ? true : !b.archived))
      .map((book) => {
        const copies = this.data.copies.filter((c) => c.bookId === book.id);
        return {
          ...book,
          totalCopies: copies.length,
          availableCopies: copies.filter((c) => c.status === 'Available').length,
          loanedCopies: copies.filter((c) => c.status === 'Loaned').length,
          reservedCopies: copies.filter((c) => c.status === 'Reserved').length,
          copies,
        };
      });
  }

  createBook(
    actorId: number,
    payload: {
      isbn13: string;
      title: string;
      authors: string;
      publisher: string;
      publicationYear: number;
      edition: string;
      category: string;
      callNumber: string;
      shelfLocation?: string;
      language?: string;
      replacementCostPaisa: number;
      summary: string;
      initialCopies?: number;
      branch?: string;
    }
  ): BookWithAvailability {
    const actor = this.getStoredUser(actorId);
    if (this.data.books.some((b) => b.isbn13 === payload.isbn13.trim())) {
      throw new Error('A bibliographic record with this ISBN already exists.');
    }
    this.data.seq.book += 1;
    const shelfLoc = payload.shelfLocation?.trim() || 'Wing A · New Acquisitions';
    const rawCost = Math.trunc(Number(payload.replacementCostPaisa));
    const book: Book = {
      id: this.data.seq.book,
      isbn13: payload.isbn13.trim(),
      title: payload.title.trim(),
      authors: payload.authors.trim(),
      publisher: payload.publisher.trim(),
      publicationYear: Number(payload.publicationYear),
      edition: payload.edition.trim() || '1st Edition',
      category: payload.category.trim(),
      callNumber: payload.callNumber.trim(),
      shelfLocation: shelfLoc,
      language: payload.language?.trim() || 'English',
      replacementCostPaisa: Number.isSafeInteger(rawCost) && rawCost >= 100 ? rawCost : 350000,
      currency: 'PKR',
      summary: payload.summary.trim(),
      archived: false,
      createdAt: new Date().toISOString(),
    };
    this.data.books.unshift(book);

    const copyCount = Math.max(1, Math.min(20, Number(payload.initialCopies) || 1));
    for (let i = 0; i < copyCount; i++) {
      this.data.seq.copy += 1;
      this.data.copies.push({
        id: this.data.seq.copy,
        bookId: book.id,
        barcode: `UCP-BWP-${1000 + this.data.seq.copy}`,
        branch: payload.branch || this.data.settings.defaultBranch,
        shelfLocation: shelfLoc,
        condition: 'New',
        status: 'Available',
        acquiredOn: new Date().toISOString().slice(0, 10),
      });
    }

    this.logAudit(actor, 'BOOK_CREATED', 'BOOK', `Cataloged "${book.title}" (ISBN ${book.isbn13}) with ${copyCount} physical copy(ies).`);
    this.save();
    return this.getBooksWithAvailability(true).find((b) => b.id === book.id)!;
  }

  updateBook(actorId: number, bookId: number, updates: Partial<Book>): BookWithAvailability {
    const actor = this.getStoredUser(actorId);
    const book = this.data.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Book record not found.');
    if (updates.isbn13 && updates.isbn13 !== book.isbn13 && this.data.books.some((b) => b.isbn13 === updates.isbn13)) {
      throw new Error('Another book already uses that ISBN.');
    }
    const nextCost = typeof updates.replacementCostPaisa === 'number'
      ? Math.max(100, Math.trunc(updates.replacementCostPaisa))
      : book.replacementCostPaisa;
    Object.assign(book, {
      title: updates.title ?? book.title,
      authors: updates.authors ?? book.authors,
      publisher: updates.publisher ?? book.publisher,
      publicationYear: updates.publicationYear ?? book.publicationYear,
      edition: updates.edition ?? book.edition,
      category: updates.category ?? book.category,
      callNumber: updates.callNumber ?? book.callNumber,
      shelfLocation: updates.shelfLocation ?? book.shelfLocation,
      replacementCostPaisa: nextCost,
      currency: 'PKR',
      summary: updates.summary ?? book.summary,
      archived: typeof updates.archived === 'boolean' ? updates.archived : book.archived,
    });
    this.logAudit(actor, 'BOOK_UPDATED', 'BOOK', `Updated catalog record for "${book.title}".`);
    this.save();
    return this.getBooksWithAvailability(true).find((b) => b.id === book.id)!;
  }

  addBookCopy(
    actorId: number,
    bookId: number,
    payload: { barcode?: string; branch: string; shelfLocation: string; condition: CopyCondition }
  ): BookCopy {
    const actor = this.getStoredUser(actorId);
    const book = this.data.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Book record not found.');
    this.data.seq.copy += 1;
    const barcode = payload.barcode?.trim() || `UCP-BWP-${1000 + this.data.seq.copy}`;
    if (this.data.copies.some((c) => c.barcode === barcode)) {
      throw new Error(`Barcode ${barcode} already exists.`);
    }
    const copy: BookCopy = {
      id: this.data.seq.copy,
      bookId,
      barcode,
      branch: payload.branch,
      shelfLocation: payload.shelfLocation,
      condition: payload.condition || 'New',
      status: 'Available',
      acquiredOn: new Date().toISOString().slice(0, 10),
    };
    this.data.copies.push(copy);
    this.logAudit(actor, 'COPY_ADDED', 'BOOK_COPY', `Added physical copy ${barcode} for "${book.title}" at ${copy.branch}.`);
    this.save();
    return copy;
  }

  updateCopyStatus(actorId: number, copyId: number, status: CopyStatus): BookCopy {
    const actor = this.getStoredUser(actorId);
    const copy = this.data.copies.find((c) => c.id === copyId);
    if (!copy) throw new Error('Physical copy not found.');
    if (copy.status === 'Loaned' && status !== 'Loaned') {
      const openLoan = this.data.loans.find((l) => l.copyId === copyId && !l.returnedAt);
      if (openLoan) throw new Error('Cannot change status manually while copy has an active loan.');
    }
    copy.status = status;
    this.logAudit(actor, 'COPY_STATUS_CHANGED', 'BOOK_COPY', `Changed copy ${copy.barcode} status to ${status}.`);
    this.save();
    return copy;
  }

  getMembers(): UserRecord[] {
    return this.data.users.map((u) => this.toPublicUser(u));
  }

  private buildAcademicProfile(
    category: MemberCategory,
    input: {
      institution?: InstitutionCode;
      department?: string;
      degreeType?: DegreeType;
      programme?: string;
      semester?: string;
      academicYear?: string;
      collegeClass?: CollegeClass;
      subjectGroup?: string;
      designation?: string;
      employeeId?: string;
    }
  ): {
    institution: InstitutionCode;
    department: string;
    degreeType?: DegreeType;
    programme?: string;
    semester?: string;
    academicYear?: string;
    collegeClass?: CollegeClass;
    subjectGroup?: string;
    designation?: string;
    employeeId?: string;
  } {
    const config = this.getAcademicConfig();

    if (category === 'UCP Student') {
      const degreeType: DegreeType = input.degreeType === 'Associate Degree' ? 'Associate Degree' : 'Undergraduate';
      const matchingProg = config.ucpProgrammes.find(
        (p) => p.name === input.programme && p.degreeType === degreeType
      );
      if (!matchingProg) {
        throw new Error('Please select a valid official UCP programme for the chosen degree type.');
      }
      const semester = input.semester?.trim() || '';
      if (!semester || !config.ucpSemesters.includes(semester)) {
        throw new Error('Please select a valid configured semester.');
      }
      const year = input.academicYear?.trim();
      if (matchingProg.requiresAcademicYear && (!year || !config.ucpAcademicYears.includes(year))) {
        throw new Error(`Academic year / class is required for ${matchingProg.name}.`);
      }
      return {
        institution: 'UCP',
        department: matchingProg.department,
        degreeType,
        programme: matchingProg.name,
        semester,
        academicYear: year && config.ucpAcademicYears.includes(year) ? year : undefined,
      };
    }

    if (category === 'Authorized College Student') {
      const collegeClass = input.collegeClass;
      if (!collegeClass || !config.pgcClasses.includes(collegeClass)) {
        throw new Error('Please select First Year or Second Year for PGC college students.');
      }
      const academicYear = input.academicYear?.trim() || '';
      if (!academicYear || !config.pgcAcademicYears.includes(academicYear)) {
        throw new Error('Please select a valid configured PGC academic year.');
      }
      const subjectGroup = input.subjectGroup?.trim() || '';
      if (!subjectGroup || !config.pgcSubjectGroups.includes(subjectGroup)) {
        throw new Error('Please select a valid configured PGC subject group.');
      }
      return {
        institution: 'PGC',
        department: input.department?.trim() || mapSubjectGroupToDepartment(subjectGroup),
        collegeClass,
        academicYear,
        subjectGroup,
      };
    }

    // Faculty and Staff
    const department = input.department?.trim() || '';
    const designation = input.designation?.trim() || '';
    const employeeId = input.employeeId?.trim() || '';
    if (!department) throw new Error('Department is required for faculty and staff accounts.');
    if (!designation) throw new Error('Designation is required for faculty and staff accounts.');
    if (!employeeId) throw new Error('Employee ID is required for faculty and staff accounts.');

    const institution: InstitutionCode =
      category === 'Authorized College Faculty' || input.institution === 'PGC' ? 'PGC' : 'UCP';

    return {
      institution,
      department,
      designation,
      employeeId,
    };
  }

  createMember(
    actorId: number,
    payload: {
      universityCode: string;
      registrationNumber: string;
      username: string;
      fullName: string;
      email: string;
      memberCategory: MemberCategory;
      department: string;
      phone: string;
      cardExpiresOn: string;
      password?: string;
      institution?: InstitutionCode;
      degreeType?: DegreeType;
      programme?: string;
      semester?: string;
      academicYear?: string;
      collegeClass?: CollegeClass;
      subjectGroup?: string;
      designation?: string;
      employeeId?: string;
    }
  ): UserRecord {
    const actor = this.getStoredUser(actorId);
    const role = mapCategoryToRole(payload.memberCategory);
    if (actor.role === 'Librarian' && role === 'Admin') {
      throw new Error('Only System Administrators can provision Administrator accounts.');
    }
    const resolvedReg =
      payload.registrationNumber?.trim() || payload.employeeId?.trim() || '';
    if (!resolvedReg) {
      throw new Error('Registration Number or Employee ID is required.');
    }
    if (
      this.data.users.some(
        (u) =>
          u.username.toLowerCase() === payload.username.trim().toLowerCase() ||
          u.email.toLowerCase() === payload.email.trim().toLowerCase() ||
          u.universityCode.toLowerCase() === payload.universityCode.trim().toLowerCase() ||
          u.registrationNumber.toLowerCase() === resolvedReg.toLowerCase()
      )
    ) {
      throw new Error('Username, email, member ID, or registration number is already registered.');
    }

    const academicProfile = this.buildAcademicProfile(payload.memberCategory, {
      institution: payload.institution,
      department: payload.department,
      degreeType: payload.degreeType,
      programme: payload.programme,
      semester: payload.semester,
      academicYear: payload.academicYear,
      collegeClass: payload.collegeClass,
      subjectGroup: payload.subjectGroup,
      designation: payload.designation,
      employeeId: payload.employeeId || resolvedReg,
    });

    this.data.seq.user += 1;
    const newUser: StoredUser = {
      id: this.data.seq.user,
      universityCode: payload.universityCode.trim(),
      registrationNumber: resolvedReg,
      username: payload.username.trim(),
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      role,
      memberCategory: payload.memberCategory,
      status: 'Active',
      department: academicProfile.department,
      institution: academicProfile.institution,
      degreeType: academicProfile.degreeType,
      programme: academicProfile.programme,
      semester: academicProfile.semester,
      academicYear: academicProfile.academicYear,
      collegeClass: academicProfile.collegeClass,
      subjectGroup: academicProfile.subjectGroup,
      designation: academicProfile.designation,
      employeeId: academicProfile.employeeId,
      cardNumber: `BWP-LIB-${String(this.data.seq.user).padStart(4, '0')}`,
      cardExpiresOn: payload.cardExpiresOn || '2028-06-30',
      phone: payload.phone.trim(),
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(
        payload.password && payload.password.trim().length >= 8
          ? payload.password.trim()
          : crypto.randomBytes(12).toString('base64url')
      ),
    };
    this.data.users.unshift(newUser);
    this.logAudit(
      actor,
      'MEMBER_CREATED',
      'USER',
      `Registered ${newUser.memberCategory}: ${newUser.fullName} (${newUser.registrationNumber}).`
    );
    this.save();
    return this.toPublicUser(newUser);
  }

  signupMember(payload: {
    accountType: 'UCP Student' | 'PGC Student' | 'Faculty' | 'Staff';
    institution?: InstitutionCode;
    fullName: string;
    username: string;
    email: string;
    phone: string;
    password: string;
    registrationNumber?: string;
    department?: string;
    degreeType?: DegreeType;
    programme?: string;
    semester?: string;
    academicYear?: string;
    collegeClass?: CollegeClass;
    subjectGroup?: string;
    designation?: string;
    employeeId?: string;
  }): { user: UserRecord; token?: string; redirectPath?: string; pendingApproval: boolean } {
    const fullName = payload.fullName?.trim() || '';
    const username = payload.username?.trim() || '';
    const email = payload.email?.trim() || '';
    const phone = payload.phone?.trim() || '';
    const password = payload.password || '';

    if (!fullName || !username || !email || !phone) {
      throw new Error('Full name, username, email, and contact phone are required.');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    let memberCategory: MemberCategory;
    let role: Role;
    let status: AccountStatus = 'Active';

    if (payload.accountType === 'UCP Student') {
      memberCategory = 'UCP Student';
      role = 'Student';
    } else if (payload.accountType === 'PGC Student') {
      memberCategory = 'Authorized College Student';
      role = 'Student';
    } else if (payload.accountType === 'Faculty') {
      const inst: InstitutionCode = payload.institution === 'PGC' ? 'PGC' : 'UCP';
      memberCategory = inst === 'PGC' ? 'Authorized College Faculty' : 'UCP Faculty Member';
      role = 'Teacher';
    } else if (payload.accountType === 'Staff') {
      memberCategory = 'Librarian';
      role = 'Librarian';
      // Staff self-signups require Administrator activation before receiving Librarian workspace access
      status = 'Suspended';
    } else {
      throw new Error('Invalid account registration category.');
    }

    const regNumber =
      payload.accountType === 'Faculty' || payload.accountType === 'Staff'
        ? payload.employeeId?.trim() || payload.registrationNumber?.trim() || ''
        : payload.registrationNumber?.trim() || '';

    if (!regNumber) {
      throw new Error(
        payload.accountType === 'Faculty' || payload.accountType === 'Staff'
          ? 'Employee ID is required.'
          : 'Registration number is required.'
      );
    }

    const academicProfile = this.buildAcademicProfile(memberCategory, {
      institution: payload.institution,
      department: payload.department,
      degreeType: payload.degreeType,
      programme: payload.programme,
      semester: payload.semester,
      academicYear: payload.academicYear,
      collegeClass: payload.collegeClass,
      subjectGroup: payload.subjectGroup,
      designation: payload.designation,
      employeeId: payload.employeeId || regNumber,
    });

    if (
      this.data.users.some(
        (u) =>
          u.username.toLowerCase() === username.toLowerCase() ||
          u.email.toLowerCase() === email.toLowerCase() ||
          u.registrationNumber.toLowerCase() === regNumber.toLowerCase() ||
          (academicProfile.employeeId && u.employeeId?.toLowerCase() === academicProfile.employeeId.toLowerCase())
      )
    ) {
      throw new Error('Username, email, or registration/employee ID is already registered.');
    }

    this.data.seq.user += 1;
    const prefix =
      memberCategory === 'UCP Student'
        ? 'UCP-STU'
        : memberCategory === 'Authorized College Student'
          ? 'COL-STU'
          : memberCategory === 'UCP Faculty Member'
            ? 'UCP-FAC'
            : memberCategory === 'Authorized College Faculty'
              ? 'COL-FAC'
              : 'UCP-LIB';
    const universityCode = `${prefix}-${String(400 + this.data.seq.user)}`;

    const newUser: StoredUser = {
      id: this.data.seq.user,
      universityCode,
      registrationNumber: regNumber,
      username,
      fullName,
      email,
      role,
      memberCategory,
      status,
      department: academicProfile.department,
      institution: academicProfile.institution,
      degreeType: academicProfile.degreeType,
      programme: academicProfile.programme,
      semester: academicProfile.semester,
      academicYear: academicProfile.academicYear,
      collegeClass: academicProfile.collegeClass,
      subjectGroup: academicProfile.subjectGroup,
      designation: academicProfile.designation,
      employeeId: academicProfile.employeeId,
      cardNumber: `BWP-LIB-${String(this.data.seq.user).padStart(4, '0')}`,
      cardExpiresOn: '2028-06-30',
      phone,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    this.data.users.unshift(newUser);
    this.logAudit(
      newUser,
      'MEMBER_SIGNUP',
      'USER',
      `Self-registered ${newUser.memberCategory}: ${newUser.fullName} (${newUser.registrationNumber})${
        status === 'Suspended' ? ' [Pending Admin Activation]' : ''
      }.`
    );
    this.save();

    if (status !== 'Active') {
      return { user: this.toPublicUser(newUser), pendingApproval: true };
    }
    const token = signSessionToken(newUser.id, newUser.role);
    return {
      user: this.toPublicUser(newUser),
      token,
      redirectPath: getRoleHomePath(newUser.role),
      pendingApproval: false,
    };
  }

  updateMemberStatus(actorId: number, memberId: number, status: AccountStatus): UserRecord {
    const actor = this.getStoredUser(actorId);
    const user = this.data.users.find((u) => u.id === memberId);
    if (!user) throw new Error('Member not found.');
    if (user.id === actor.id && status !== 'Active') {
      throw new Error('You cannot suspend or archive your own active session account.');
    }
    user.status = status;
    this.logAudit(actor, 'MEMBER_STATUS_CHANGED', 'USER', `Updated account status for ${user.fullName} (${user.universityCode}) to ${status}.`);
    this.save();
    return this.toPublicUser(user);
  }

  getEnrichedLoans(): EnrichedLoan[] {
    const now = Date.now();
    return this.data.loans
      .map((loan) => {
        const book = this.data.books.find((b) => b.id === loan.bookId);
        const copy = this.data.copies.find((c) => c.id === loan.copyId);
        const member = this.data.users.find((u) => u.id === loan.memberId);
        const dueMs = new Date(loan.dueAt).getTime();
        const compareMs = loan.returnedAt ? new Date(loan.returnedAt).getTime() : now;
        const overdueDays = compareMs > dueMs ? Math.floor((compareMs - dueMs) / 86400000) : 0;
        const isOverdue = !loan.returnedAt && overdueDays > 0;
        return {
          ...loan,
          status: isOverdue ? 'Overdue' : loan.status,
          bookTitle: book?.title ?? 'Unknown Book',
          bookCallNumber: book?.callNumber ?? '',
          barcode: copy?.barcode ?? '',
          memberName: member?.fullName ?? 'Unknown Member',
          memberCode: member?.universityCode ?? '',
          registrationNumber: member?.registrationNumber ?? '',
          memberCategory: member?.memberCategory ?? 'UCP Student',
          memberRole: member?.role ?? 'Student',
          isOverdue,
          overdueDays,
        };
      })
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  }

  issueCopy(actorId: number, memberId: number, copyId: number, customDueDate?: string): EnrichedLoan {
    const actor = this.getStoredUser(actorId);
    const member = this.data.users.find((u) => u.id === memberId);
    if (!member) throw new Error('Selected member does not exist.');
    if (member.status !== 'Active') throw new Error(`Member ${member.fullName} is ${member.status} and cannot borrow books.`);

    const policy = this.data.policies.find((p) => p.role === member.role);
    if (!policy) throw new Error(`No lending policy configured for ${member.memberCategory}.`);

    const activeLoansCount = this.data.loans.filter((l) => l.memberId === member.id && !l.returnedAt).length;
    if (activeLoansCount >= policy.maxActiveLoans) {
      throw new Error(`${member.fullName} has reached the configured limit of ${policy.maxActiveLoans} active loans.`);
    }

    const unpaidPaisa = this.data.fines
      .filter((f) => f.memberId === member.id && (f.status === 'Unpaid' || f.status === 'Partial'))
      .reduce((sum, f) => sum + Math.max(0, f.assessedPaisa - f.paidPaisa - f.waivedPaisa), 0);
    if (unpaidPaisa > policy.maxUnpaidFinePaisa) {
      throw new Error(
        `${member.fullName} has ${formatPkr(unpaidPaisa)} in unpaid fines exceeding the ${formatPkr(policy.maxUnpaidFinePaisa)} policy limit.`
      );
    }

    const copy = this.data.copies.find((c) => c.id === copyId);
    if (!copy) throw new Error('Physical copy not found.');
    const readyRes = this.data.reservations.find(
      (r) => r.assignedCopyId === copy.id && r.status === 'ReadyForPickup'
    );
    if (copy.status === 'Reserved' && readyRes && readyRes.memberId === member.id) {
      readyRes.status = 'Fulfilled';
    } else if (copy.status !== 'Available') {
      throw new Error(`Copy ${copy.barcode} is currently ${copy.status} and unavailable for issue.`);
    }

    const issuedAt = new Date();
    const dueAt = customDueDate
      ? new Date(`${customDueDate}T23:59:59Z`)
      : new Date(issuedAt.getTime() + policy.loanDurationDays * 86400000);

    this.data.seq.loan += 1;
    const loan: Loan = {
      id: this.data.seq.loan,
      copyId: copy.id,
      bookId: copy.bookId,
      memberId: member.id,
      issuedByUserId: actor.id,
      returnedToUserId: null,
      issuedAt: issuedAt.toISOString(),
      dueAt: dueAt.toISOString(),
      returnedAt: null,
      renewalCount: 0,
      status: 'Active',
    };
    copy.status = 'Loaned';
    this.data.loans.unshift(loan);

    const book = this.data.books.find((b) => b.id === copy.bookId);
    this.logAudit(
      actor,
      'LOAN_ISSUED',
      'LOAN',
      `Issued ${copy.barcode} ("${book?.title ?? 'Book'}") to ${member.fullName} (${member.registrationNumber}); due ${dueAt.toISOString().slice(0, 10)}.`
    );
    this.save();
    return this.getEnrichedLoans().find((l) => l.id === loan.id)!;
  }

  returnLoan(actorId: number, loanId: number): { loan: EnrichedLoan; fineCreated: Fine | null; reservedForMember: string | null } {
    const actor = this.getStoredUser(actorId);
    const loan = this.data.loans.find((l) => l.id === loanId);
    if (!loan || loan.returnedAt) throw new Error('Active loan record not found.');

    const copy = this.data.copies.find((c) => c.id === loan.copyId);
    const book = this.data.books.find((b) => b.id === loan.bookId);
    const member = this.data.users.find((u) => u.id === loan.memberId);
    const policy = this.data.policies.find((p) => p.role === member?.role) ?? this.data.policies[3];

    const now = new Date();
    loan.returnedAt = now.toISOString();
    loan.returnedToUserId = actor.id;
    loan.status = 'Returned';

    const dueMs = new Date(loan.dueAt).getTime();
    const rawDaysLate = now.getTime() > dueMs ? Math.floor((now.getTime() - dueMs) / 86400000) : 0;
    const chargeableDays = Math.max(0, rawDaysLate - policy.gracePeriodDays);

    let fineCreated: Fine | null = null;
    const alreadyFinedForLoan = this.data.fines.some(
      (f) => f.loanId === loan.id && f.reason === 'Overdue'
    );
    if (!alreadyFinedForLoan && chargeableDays > 0 && policy.dailyFinePaisa > 0) {
      const cap = book?.replacementCostPaisa ?? 350000;
      const assessed = Math.min(cap, chargeableDays * policy.dailyFinePaisa);
      this.data.seq.fine += 1;
      fineCreated = {
        id: this.data.seq.fine,
        loanId: loan.id,
        memberId: loan.memberId,
        reason: 'Overdue',
        assessedPaisa: assessed,
        paidPaisa: 0,
        waivedPaisa: 0,
        currency: 'PKR',
        dailyRatePaisaApplied: policy.dailyFinePaisa,
        status: 'Unpaid',
        assessedAt: now.toISOString(),
      };
      this.data.fines.unshift(fineCreated);
    }

    let reservedForMember: string | null = null;
    const queued = this.data.reservations
      .filter((r) => r.bookId === loan.bookId && r.status === 'Queued')
      .sort((a, b) => new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime())[0];

    if (copy) {
      if (queued) {
        copy.status = 'Reserved';
        queued.status = 'ReadyForPickup';
        queued.assignedCopyId = copy.id;
        queued.expiresAt = new Date(now.getTime() + this.data.settings.holdExpiryDays * 86400000).toISOString();
        const resMember = this.data.users.find((u) => u.id === queued.memberId);
        reservedForMember = resMember?.fullName ?? null;
      } else {
        copy.status = 'Available';
      }
    }

    this.logAudit(
      actor,
      'RETURN_PROCESSED',
      'LOAN',
      `Returned ${copy?.barcode ?? ''} ("${book?.title ?? ''}") from ${member?.fullName ?? ''}${
        fineCreated ? ` · Assessed ${formatPkr(fineCreated.assessedPaisa)} overdue fine` : ''
      }${reservedForMember ? ` · Assigned to ${reservedForMember} hold` : ''}.`
    );
    this.save();
    return {
      loan: this.getEnrichedLoans().find((l) => l.id === loan.id)!,
      fineCreated,
      reservedForMember,
    };
  }

  renewLoan(actorId: number, loanId: number): EnrichedLoan {
    const actor = this.getStoredUser(actorId);
    const loan = this.data.loans.find((l) => l.id === loanId);
    if (!loan || loan.returnedAt) throw new Error('Active loan not found.');
    if (actor.role !== 'Admin' && actor.role !== 'Librarian' && loan.memberId !== actor.id) {
      throw new Error('You may only renew your own active loans.');
    }
    const member = this.data.users.find((u) => u.id === loan.memberId);
    const policy = this.data.policies.find((p) => p.role === member?.role) ?? this.data.policies[3];

    if (loan.renewalCount >= policy.maxRenewals) {
      throw new Error(`Maximum renewals (${policy.maxRenewals}) reached for this loan.`);
    }
    if (new Date(loan.dueAt).getTime() < Date.now()) {
      throw new Error('Overdue loans cannot be renewed. Please return the copy to the circulation desk.');
    }
    const hasHold = this.data.reservations.some((r) => r.bookId === loan.bookId && r.status === 'Queued');
    if (hasHold) {
      throw new Error('Cannot renew because another member has an active reservation on this title.');
    }

    const nextDue = new Date(new Date(loan.dueAt).getTime() + policy.loanDurationDays * 86400000);
    loan.dueAt = nextDue.toISOString();
    loan.renewalCount += 1;

    this.logAudit(actor, 'LOAN_RENEWED', 'LOAN', `Renewed loan #${loan.id} for ${member?.fullName ?? ''}; new due date ${loan.dueAt.slice(0, 10)}.`);
    this.save();
    return this.getEnrichedLoans().find((l) => l.id === loan.id)!;
  }

  getEnrichedReservations(): EnrichedReservation[] {
    return this.data.reservations
      .map((res) => {
        const book = this.data.books.find((b) => b.id === res.bookId);
        const member = this.data.users.find((u) => u.id === res.memberId);
        const copy = res.assignedCopyId ? this.data.copies.find((c) => c.id === res.assignedCopyId) : null;
        return {
          ...res,
          bookTitle: book?.title ?? 'Unknown Title',
          bookCallNumber: book?.callNumber ?? '',
          memberName: member?.fullName ?? 'Unknown Member',
          memberCode: member?.universityCode ?? '',
          assignedBarcode: copy?.barcode ?? null,
        };
      })
      .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
  }

  createReservation(actorId: number, bookId: number, memberId?: number): EnrichedReservation {
    const actor = this.getStoredUser(actorId);
    const targetMemberId = (actor.role === 'Admin' || actor.role === 'Librarian') && memberId ? memberId : actor.id;
    const targetMember = this.getStoredUser(targetMemberId);
    const book = this.data.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Book not found.');

    const existing = this.data.reservations.find(
      (r) => r.bookId === bookId && r.memberId === targetMemberId && (r.status === 'Queued' || r.status === 'ReadyForPickup')
    );
    if (existing) throw new Error('This member already has an active reservation for this title.');

    const availableCopy = this.data.copies.find((c) => c.bookId === bookId && c.status === 'Available');
    this.data.seq.reservation += 1;
    const now = new Date();
    const reservation: Reservation = {
      id: this.data.seq.reservation,
      bookId,
      memberId: targetMemberId,
      assignedCopyId: availableCopy ? availableCopy.id : null,
      requestedAt: now.toISOString(),
      expiresAt: availableCopy ? new Date(now.getTime() + this.data.settings.holdExpiryDays * 86400000).toISOString() : null,
      status: availableCopy ? 'ReadyForPickup' : 'Queued',
    };
    if (availableCopy) {
      availableCopy.status = 'Reserved';
    }
    this.data.reservations.unshift(reservation);
    this.logAudit(
      actor,
      'RESERVATION_CREATED',
      'RESERVATION',
      `Placed hold on "${book.title}" for ${targetMember.fullName} (${reservation.status}).`
    );
    this.save();
    return this.getEnrichedReservations().find((r) => r.id === reservation.id)!;
  }

  cancelReservation(actorId: number, reservationId: number): EnrichedReservation {
    const actor = this.getStoredUser(actorId);
    const res = this.data.reservations.find((r) => r.id === reservationId);
    if (!res) throw new Error('Reservation not found.');
    if (actor.role !== 'Admin' && actor.role !== 'Librarian' && res.memberId !== actor.id) {
      throw new Error('Unauthorized to cancel another member reservation.');
    }
    if (res.assignedCopyId) {
      const copy = this.data.copies.find((c) => c.id === res.assignedCopyId);
      if (copy && copy.status === 'Reserved') {
        copy.status = 'Available';
      }
    }
    res.status = 'Cancelled';
    this.logAudit(actor, 'RESERVATION_CANCELLED', 'RESERVATION', `Cancelled reservation #${res.id}.`);
    this.save();
    return this.getEnrichedReservations().find((r) => r.id === res.id)!;
  }

  getEnrichedFines(): EnrichedFine[] {
    return this.data.fines
      .map((fine) => {
        const loan = this.data.loans.find((l) => l.id === fine.loanId);
        const book = loan ? this.data.books.find((b) => b.id === loan.bookId) : null;
        const copy = loan ? this.data.copies.find((c) => c.id === loan.copyId) : null;
        const member = this.data.users.find((u) => u.id === fine.memberId);
        const payments = this.data.payments
          .filter((p) => p.fineId === fine.id)
          .map((p) => ({
            ...p,
            processedByName: this.data.users.find((u) => u.id === p.processedByUserId)?.fullName ?? 'Staff',
          }));
        return {
          ...fine,
          balancePaisa: Math.max(0, fine.assessedPaisa - fine.paidPaisa - fine.waivedPaisa),
          memberName: member?.fullName ?? 'Unknown',
          memberCode: member?.universityCode ?? '',
          bookTitle: book?.title ?? 'Catalog Title',
          barcode: copy?.barcode ?? '',
          payments,
        };
      })
      .sort((a, b) => new Date(b.assessedAt).getTime() - new Date(a.assessedAt).getTime());
  }

  recordFinePayment(
    actorId: number,
    fineId: number,
    amountPaisaInput: number,
    method: PaymentMethod
  ): { fine: EnrichedFine; payment: PaymentTransaction } {
    const actor = this.getStoredUser(actorId);
    const fine = this.data.fines.find((f) => f.id === fineId);
    if (!fine) throw new Error('Fine record not found.');

    if (!Number.isSafeInteger(amountPaisaInput)) {
      throw new Error('Payment amount must be expressed in whole paisa integers.');
    }

    const remaining = fine.assessedPaisa - fine.paidPaisa - fine.waivedPaisa;
    if (remaining <= 0) {
      throw new Error('This fine is already settled in full.');
    }
    if (amountPaisaInput <= 0 || amountPaisaInput > remaining) {
      throw new Error(`Payment amount must be between Rs. 0.01 and ${formatPkr(remaining)}.`);
    }
    if (method === 'Waiver' && actor.role === 'Librarian' && amountPaisaInput > 250000) {
      throw new Error('Librarians may waive up to Rs. 2,500.00; larger waivers require System Administrator approval.');
    }

    this.data.seq.payment += 1;
    const receiptNumber = `UCP-RCP-2026-${String(this.data.seq.payment).padStart(4, '0')}`;
    const payment: PaymentTransaction = {
      id: this.data.seq.payment,
      fineId: fine.id,
      memberId: fine.memberId,
      processedByUserId: actor.id,
      amountPaisa: amountPaisaInput,
      currency: 'PKR',
      method,
      receiptNumber,
      paidAt: new Date().toISOString(),
    };
    this.data.payments.unshift(payment);

    if (method === 'Waiver') {
      fine.waivedPaisa += amountPaisaInput;
    } else {
      fine.paidPaisa += amountPaisaInput;
    }

    const newRemaining = fine.assessedPaisa - fine.paidPaisa - fine.waivedPaisa;
    if (newRemaining === 0) {
      fine.status = fine.paidPaisa === 0 && fine.waivedPaisa > 0 ? 'Waived' : 'Paid';
    } else {
      fine.status = 'Partial';
    }

    const member = this.data.users.find((u) => u.id === fine.memberId);
    this.logAudit(
      actor,
      'PAYMENT_RECORDED',
      'FINE',
      `Recorded ${method} ${formatPkr(amountPaisaInput)} (${receiptNumber}) for ${member?.fullName ?? 'member'}.`
    );
    this.save();
    return { fine: this.getEnrichedFines().find((f) => f.id === fine.id)!, payment };
  }

  getDashboardData(): DashboardPayload {
    const activeBooks = this.data.books.filter((b) => !b.archived);
    const activeBookIds = new Set(activeBooks.map((b) => b.id));
    const activeCopies = this.data.copies.filter((c) => activeBookIds.has(c.bookId));
    const enrichedLoans = this.getEnrichedLoans();
    const activeLoans = enrichedLoans.filter((l) => !l.returnedAt);
    const overdueSummary = activeLoans.filter((l) => l.isOverdue);

    const fineCollectionPaisa = this.data.fines.reduce((sum, f) => sum + f.paidPaisa, 0);
    const outstandingFinesPaisa = this.data.fines.reduce(
      (sum, f) => sum + Math.max(0, f.assessedPaisa - f.paidPaisa - f.waivedPaisa),
      0
    );

    const categoriesMap = new Map<string, { category: string; titles: number; copies: number; available: number }>();
    for (const book of activeBooks) {
      const copies = activeCopies.filter((c) => c.bookId === book.id);
      const curr = categoriesMap.get(book.category) ?? { category: book.category, titles: 0, copies: 0, available: 0 };
      curr.titles += 1;
      curr.copies += copies.length;
      curr.available += copies.filter((c) => c.status === 'Available').length;
      categoriesMap.set(book.category, curr);
    }

    const loanCountByBook = new Map<number, number>();
    for (const loan of this.data.loans) {
      loanCountByBook.set(loan.bookId, (loanCountByBook.get(loan.bookId) ?? 0) + 1);
    }

    const popularBooks = activeBooks
      .map((book) => {
        const copies = activeCopies.filter((c) => c.bookId === book.id);
        return {
          bookId: book.id,
          title: book.title,
          authors: book.authors,
          category: book.category,
          loanCount: loanCountByBook.get(book.id) ?? 0,
          availableCopies: copies.filter((c) => c.status === 'Available').length,
          totalCopies: copies.length,
        };
      })
      .sort((a, b) => b.loanCount - a.loanCount)
      .slice(0, 6);

    const monthlyCirculationSeries: { label: string; issued: number; returned: number }[] = [];
    const now = new Date();
    for (let m = 5; m >= 0; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const issued = this.data.loans.filter((l) => l.issuedAt.slice(0, 7) === ym).length;
      const returned = this.data.loans.filter((l) => l.returnedAt?.slice(0, 7) === ym).length;
      monthlyCirculationSeries.push({ label, issued, returned });
    }

    const recentlyIssued = enrichedLoans.slice(0, 5);
    const recentlyReturned = enrichedLoans
      .filter((l) => Boolean(l.returnedAt))
      .sort((a, b) => new Date(b.returnedAt!).getTime() - new Date(a.returnedAt!).getTime())
      .slice(0, 5);

    const activeMembers = this.data.users.filter((u) => u.status !== 'Archived');
    const ucpStudents = activeMembers.filter((u) => u.memberCategory === 'UCP Student');
    const pgcStudents = activeMembers.filter((u) => u.memberCategory === 'Authorized College Student');
    const facultyAndStaff = activeMembers.filter(
      (u) =>
        u.role === 'Admin' ||
        u.role === 'Librarian' ||
        u.role === 'Teacher'
    );

    const progMap = new Map<string, { programme: string; degreeType: string; count: number }>();
    for (const s of ucpStudents) {
      const prog = s.programme || s.department || 'Undeclared Programme';
      const deg = s.degreeType || 'Undergraduate';
      const key = `${prog}::${deg}`;
      const existing = progMap.get(key) ?? { programme: prog, degreeType: deg, count: 0 };
      existing.count += 1;
      progMap.set(key, existing);
    }

    const semMap = new Map<string, number>();
    for (const s of ucpStudents) {
      const sem = s.semester || 'Unassigned';
      semMap.set(sem, (semMap.get(sem) ?? 0) + 1);
    }

    const pgcMap = new Map<string, { collegeClass: string; subjectGroup: string; academicYear: string; count: number }>();
    for (const s of pgcStudents) {
      const cls = s.collegeClass || 'First Year';
      const grp = s.subjectGroup || s.department || 'General';
      const yr = s.academicYear || 'Current';
      const key = `${cls}::${grp}::${yr}`;
      const existing = pgcMap.get(key) ?? { collegeClass: cls, subjectGroup: grp, academicYear: yr, count: 0 };
      existing.count += 1;
      pgcMap.set(key, existing);
    }

    return {
      kpis: {
        totalBookTitles: activeBooks.length,
        totalPhysicalCopies: activeCopies.length,
        availableCopies: activeCopies.filter((c) => c.status === 'Available').length,
        issuedBooks: activeCopies.filter((c) => c.status === 'Loaned').length,
        registeredMembers: activeMembers.length,
        activeLoans: activeLoans.length,
        overdueBooks: overdueSummary.length,
        fineCollectionPaisa,
        outstandingFinesPaisa,
      },
      monthlyCirculationSeries,
      categoryBreakdown: Array.from(categoriesMap.values()).sort((a, b) => b.copies - a.copies),
      popularBooks,
      recentlyIssued,
      recentlyReturned,
      overdueSummary,
      recentActivities: this.data.auditLogs.slice(0, 8),
      academicSummary: {
        ucpStudentsTotal: ucpStudents.length,
        pgcStudentsTotal: pgcStudents.length,
        facultyAndStaffTotal: facultyAndStaff.length,
        ucpByProgramme: Array.from(progMap.values()).sort((a, b) => b.count - a.count),
        ucpBySemester: Array.from(semMap.entries())
          .map(([semester, count]) => ({ semester, count }))
          .sort((a, b) => a.semester.localeCompare(b.semester)),
        pgcByCohort: Array.from(pgcMap.values()).sort((a, b) => b.count - a.count),
      },
    };
  }

  getReportsData(fromDate?: string, toDate?: string): ReportsPayload {
    const fromMs = fromDate ? new Date(fromDate).getTime() : 0;
    const toMs = toDate ? new Date(`${toDate}T23:59:59Z`).getTime() : Number.MAX_SAFE_INTEGER;
    const loansInRange = this.data.loans.filter((l) => {
      const t = new Date(l.issuedAt).getTime();
      return t >= fromMs && t <= toMs;
    });

    const returnedLoans = loansInRange.filter((l) => l.returnedAt);
    const onTime = returnedLoans.filter((l) => new Date(l.returnedAt!).getTime() <= new Date(l.dueAt).getTime()).length;
    const returnedOnTimeRate = returnedLoans.length > 0 ? Math.round((onTime / returnedLoans.length) * 100) : 100;

    const deptMap = new Map<string, { department: string; memberCount: number; activeLoans: number; totalLoans: number }>();
    for (const user of this.data.users) {
      const curr = deptMap.get(user.department) ?? { department: user.department, memberCount: 0, activeLoans: 0, totalLoans: 0 };
      curr.memberCount += 1;
      const userLoans = loansInRange.filter((l) => l.memberId === user.id);
      curr.totalLoans += userLoans.length;
      curr.activeLoans += userLoans.filter((l) => !l.returnedAt).length;
      deptMap.set(user.department, curr);
    }

    const enrichedLoans = this.getEnrichedLoans();
    const overdue = enrichedLoans.filter((l) => l.isOverdue);
    const buckets = [
      { bucket: '1 – 7 Days Overdue', min: 1, max: 7 },
      { bucket: '8 – 30 Days Overdue', min: 8, max: 30 },
      { bucket: '31+ Days Overdue', min: 31, max: 9999 },
    ].map((b) => {
      const matches = overdue.filter((l) => l.overdueDays >= b.min && l.overdueDays <= b.max);
      const estimatedPaisa = matches.reduce((sum, l) => {
        const policy = this.data.policies.find((p) => p.role === l.memberRole) ?? this.data.policies[3];
        const book = this.data.books.find((bk) => bk.id === l.bookId);
        const chargeable = Math.max(0, l.overdueDays - (policy?.gracePeriodDays ?? 0));
        const dailyRate = policy?.dailyFinePaisa ?? 0;
        const cap = book?.replacementCostPaisa ?? 350000;
        return sum + Math.min(cap, chargeable * dailyRate);
      }, 0);
      return { bucket: b.bucket, count: matches.length, estimatedPaisa };
    });

    const titleMap = new Map<number, number>();
    for (const l of loansInRange) {
      titleMap.set(l.bookId, (titleMap.get(l.bookId) ?? 0) + 1);
    }
    const topTitles = Array.from(titleMap.entries())
      .map(([bookId, loanCount]) => {
        const b = this.data.books.find((item) => item.id === bookId);
        return { bookId, title: b?.title ?? 'Unknown', category: b?.category ?? 'General', loanCount };
      })
      .sort((a, b) => b.loanCount - a.loanCount)
      .slice(0, 8);

    const totalFineAssessedPaisa = this.data.fines.reduce((s, f) => s + f.assessedPaisa, 0);
    const totalFineCollectedPaisa = this.data.fines.reduce((s, f) => s + f.paidPaisa, 0);
    const totalFineOutstandingPaisa = this.data.fines.reduce(
      (s, f) => s + Math.max(0, f.assessedPaisa - f.paidPaisa - f.waivedPaisa),
      0
    );

    return {
      summary: {
        totalLoansInRange: loansInRange.length,
        returnedOnTimeRate,
        totalFineAssessedPaisa,
        totalFineCollectedPaisa,
        totalFineOutstandingPaisa,
        activeReservations: this.data.reservations.filter((r) => r.status === 'Queued' || r.status === 'ReadyForPickup').length,
      },
      departmentStats: Array.from(deptMap.values()).sort((a, b) => b.totalLoans - a.totalLoans),
      overdueAging: buckets,
      topTitles,
    };
  }

  getPolicies(): LendingPolicy[] {
    return this.data.policies;
  }

  updatePolicies(actorId: number, policies: LendingPolicy[]): LendingPolicy[] {
    const actor = this.getStoredUser(actorId);
    for (const incoming of policies) {
      const existing = this.data.policies.find((p) => p.role === incoming.role);
      if (existing) {
        existing.categoryLabel = incoming.categoryLabel?.trim() || existing.categoryLabel;
        existing.maxActiveLoans = Math.max(1, Math.trunc(Number(incoming.maxActiveLoans)));
        existing.loanDurationDays = Math.max(1, Math.trunc(Number(incoming.loanDurationDays)));
        existing.maxRenewals = Math.max(0, Math.trunc(Number(incoming.maxRenewals)));
        existing.gracePeriodDays = Math.max(0, Math.trunc(Number(incoming.gracePeriodDays)));
        existing.dailyFinePaisa = Math.max(0, Math.trunc(Number(incoming.dailyFinePaisa)));
        existing.maxUnpaidFinePaisa = Math.max(0, Math.trunc(Number(incoming.maxUnpaidFinePaisa)));
        existing.currency = 'PKR';
      }
    }
    this.logAudit(actor, 'POLICIES_UPDATED', 'LENDING_POLICY', 'Updated configurable PKR borrowing limits and daily overdue fine rates.');
    this.save();
    return this.data.policies;
  }

  getSettings(): LibrarySettings {
    return this.data.settings;
  }

  updateSettings(actorId: number, settings: Partial<LibrarySettings>): LibrarySettings {
    const actor = this.getStoredUser(actorId);
    Object.assign(this.data.settings, settings);
    this.logAudit(actor, 'SETTINGS_UPDATED', 'LIBRARY_SETTINGS', 'Updated UCP Bahawalpur Campus library configuration.');
    this.save();
    return this.data.settings;
  }

  getAcademicConfig(): AcademicConfig {
    if (!this.data.academicConfig) {
      this.data.academicConfig = createDefaultAcademicConfig();
      this.save();
    }
    return this.data.academicConfig;
  }

  updateAcademicConfig(actorId: number, nextConfig: AcademicConfig): AcademicConfig {
    const actor = this.getStoredUser(actorId);
    const cleanProgrammes = (nextConfig.ucpProgrammes || [])
      .filter((p) => p.name?.trim() && p.department?.trim())
      .map((p) => ({
        id: p.id?.trim() || p.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name: p.name.trim(),
        degreeType: (p.degreeType === 'Associate Degree' ? 'Associate Degree' : 'Undergraduate') as DegreeType,
        department: p.department.trim(),
        requiresAcademicYear: Boolean(p.requiresAcademicYear),
      }));
    const cleanSemesters = (nextConfig.ucpSemesters || []).map((s) => s.trim()).filter(Boolean);
    const cleanUcpYears = (nextConfig.ucpAcademicYears || []).map((s) => s.trim()).filter(Boolean);
    const cleanPgcYears = (nextConfig.pgcAcademicYears || []).map((s) => s.trim()).filter(Boolean);
    const cleanPgcGroups = (nextConfig.pgcSubjectGroups || []).map((s) => s.trim()).filter(Boolean);

    if (cleanProgrammes.length === 0 || cleanSemesters.length === 0 || cleanPgcYears.length === 0 || cleanPgcGroups.length === 0) {
      throw new Error('Programmes, UCP semesters, PGC academic years, and PGC subject groups must each have at least one option.');
    }

    this.data.academicConfig = {
      ucpProgrammes: cleanProgrammes,
      ucpSemesters: cleanSemesters,
      ucpAcademicYears: cleanUcpYears.length > 0 ? cleanUcpYears : ['1st Year', '2nd Year', '3rd Year', '4th Year'],
      pgcClasses: ['First Year', 'Second Year'],
      pgcAcademicYears: cleanPgcYears,
      pgcSubjectGroups: cleanPgcGroups,
    };
    this.logAudit(
      actor,
      'ACADEMIC_CONFIG_UPDATED',
      'ACADEMIC_CONFIG',
      'Updated configurable UCP semesters, academic years, programmes, and PGC subject groups.'
    );
    this.save();
    return this.data.academicConfig;
  }

  getPatronLoanHistoryTitles(memberId: number): string[] {
    const bookIds = new Set(this.data.loans.filter((l) => l.memberId === memberId).map((l) => l.bookId));
    return this.data.books.filter((b) => bookIds.has(b.id)).map((b) => `${b.title} (${b.category})`);
  }

  getAdminOverview(): AdminOverviewPayload {
    const roles: Role[] = ['Admin', 'Librarian', 'Teacher', 'Student'];
    const roleDistribution = roles.map((role) => {
      const matching = this.data.users.filter((u) => u.role === role && u.status !== 'Archived');
      return {
        role,
        count: matching.length,
        activeCount: matching.filter((u) => u.status === 'Active').length,
        suspendedCount: matching.filter((u) => u.status === 'Suspended').length,
      };
    });

    const now = Date.now();
    const activeRevoked = (this.data.revokedSessions ?? []).filter((entry) => entry.exp > now).length;

    return {
      roleDistribution,
      policyMatrix: this.data.policies,
      systemHealth: {
        schemaVersion: this.data.schemaVersion,
        currencyCode: this.data.currency,
        totalAuditEvents: this.data.auditLogs.length,
        revokedSessionCount: activeRevoked,
        migrationPolicyApplied: this.data.currencyMigration?.policyApplied ?? null,
      },
      recentAdminAuditLogs: this.data.auditLogs.slice(0, 12),
    };
  }
}

export const db = new LibraryDatabase();

