import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AcademicConfig,
  AcademicProfileRecord,
  AccountStatus,
  AdminOverviewPayload,
  AuditEvent,
  Book,
  BookCopy,
  BookInstitutionLink,
  BookProgrammeLink,
  BookWithAvailability,
  CollegeClass,
  CollegeClassRecord,
  CopyCondition,
  CopyStatus,
  CurrencyMigrationRecord,
  DashboardPayload,
  DegreeType,
  DepartmentRecord,
  EnrichedFine,
  EnrichedLoan,
  EnrichedReservation,
  Fine,
  InstitutionAnalytics,
  InstitutionCode,
  InstitutionDirectoryPayload,
  InstitutionRecord,
  LegacyFinancialArchiveEntry,
  LendingPolicy,
  LibrarySettings,
  Loan,
  MemberCategory,
  MemberCategoryRecord,
  PaymentMethod,
  PaymentTransaction,
  ReportsPayload,
  Reservation,
  RevokedSessionRecord,
  Role,
  UcpProgrammeConfig,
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
    department?: number;
  };
  institutions?: InstitutionRecord[];
  memberCategories?: MemberCategoryRecord[];
  departments?: DepartmentRecord[];
  collegeClasses?: CollegeClassRecord[];
  academicProgrammes?: UcpProgrammeConfig[];
  academicProfiles?: AcademicProfileRecord[];
  bookInstitutions?: BookInstitutionLink[];
  bookProgrammes?: BookProgrammeLink[];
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

const SCHEMA_VERSION = 4;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'ulms-store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const revokedJtis = new Map<string, number>();

export const ALL_MEMBER_CATEGORIES: MemberCategory[] = [
  'UCP Students',
  'UCP Faculty Members',
  'UCP Administrative Staff',
  'UCP Other Authorized Staff',
  'PGC First Year Students',
  'PGC Second Year Students',
  'PGC Faculty Members',
  'PGC Administrative Staff',
];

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
  if (role === 'Faculty') return '/faculty';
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
      role: string;
      jti?: string;
      exp: number;
    };
    if (!decoded.jti || decoded.exp < Date.now()) return null;
    if (revokedJtis.has(decoded.jti)) return null;
    const role = normalizeRole(decoded.role);
    return { uid: decoded.uid, role, jti: decoded.jti, exp: decoded.exp };
  } catch {
    return null;
  }
}

function normalizeRole(raw: string): Role {
  if (raw === 'Admin') return 'Admin';
  if (raw === 'Librarian') return 'Librarian';
  if (raw === 'Faculty' || raw === 'Teacher') return 'Faculty';
  return 'Student';
}

function normalizeMemberCategory(raw: string, collegeClass?: CollegeClass): MemberCategory {
  if (raw === 'UCP Students' || raw === 'UCP Student') return 'UCP Students';
  if (raw === 'UCP Faculty Members' || raw === 'UCP Faculty Member') return 'UCP Faculty Members';
  if (raw === 'UCP Administrative Staff' || raw === 'System Administrator' || raw === 'Librarian') {
    return 'UCP Administrative Staff';
  }
  if (raw === 'UCP Other Authorized Staff') return 'UCP Other Authorized Staff';
  if (raw === 'PGC First Year Students') return 'PGC First Year Students';
  if (raw === 'PGC Second Year Students') return 'PGC Second Year Students';
  if (raw === 'Authorized College Student') {
    return collegeClass === 'Second Year' ? 'PGC Second Year Students' : 'PGC First Year Students';
  }
  if (raw === 'PGC Faculty Members' || raw === 'Authorized College Faculty') return 'PGC Faculty Members';
  if (raw === 'PGC Administrative Staff') return 'PGC Administrative Staff';
  return 'UCP Students';
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function daysFromIso(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString();
}

export function mapCategoryToDefaultRole(category: MemberCategory): Role {
  if (category === 'UCP Faculty Members' || category === 'PGC Faculty Members') return 'Faculty';
  if (category === 'UCP Administrative Staff' || category === 'PGC Administrative Staff') return 'Librarian';
  if (category === 'UCP Other Authorized Staff') return 'Librarian';
  return 'Student';
}

function mapCategoryToInstitution(category: MemberCategory): InstitutionCode {
  if (category.startsWith('PGC')) return 'PGC';
  return 'UCP';
}

function createDefaultInstitutions(): InstitutionRecord[] {
  const createdAt = daysAgoIso(365);
  return [
    {
      id: 1,
      code: 'UCP',
      name: 'University of Central Punjab',
      campusName: 'Bahawalpur Campus',
      shortLabel: 'UCP University',
      active: true,
      createdAt,
    },
    {
      id: 2,
      code: 'PGC',
      name: 'Punjab Group of Colleges',
      campusName: 'Bahawalpur Campus',
      shortLabel: 'PGC College',
      active: true,
      createdAt,
    },
  ];
}

function createDefaultMemberCategories(): MemberCategoryRecord[] {
  return [
    { id: 1, code: 'UCP-STU', name: 'UCP Students', institutionCode: 'UCP', defaultRole: 'Student', sortOrder: 1 },
    { id: 2, code: 'UCP-FAC', name: 'UCP Faculty Members', institutionCode: 'UCP', defaultRole: 'Faculty', sortOrder: 2 },
    { id: 3, code: 'UCP-ADM', name: 'UCP Administrative Staff', institutionCode: 'UCP', defaultRole: 'Librarian', sortOrder: 3 },
    { id: 4, code: 'UCP-OTH', name: 'UCP Other Authorized Staff', institutionCode: 'UCP', defaultRole: 'Librarian', sortOrder: 4 },
    { id: 5, code: 'PGC-FY', name: 'PGC First Year Students', institutionCode: 'PGC', defaultRole: 'Student', sortOrder: 5 },
    { id: 6, code: 'PGC-SY', name: 'PGC Second Year Students', institutionCode: 'PGC', defaultRole: 'Student', sortOrder: 6 },
    { id: 7, code: 'PGC-FAC', name: 'PGC Faculty Members', institutionCode: 'PGC', defaultRole: 'Faculty', sortOrder: 7 },
    { id: 8, code: 'PGC-ADM', name: 'PGC Administrative Staff', institutionCode: 'PGC', defaultRole: 'Librarian', sortOrder: 8 },
  ];
}

function createDefaultCollegeClasses(): CollegeClassRecord[] {
  return [
    { id: 1, name: 'First Year', institutionCode: 'PGC', sortOrder: 1 },
    { id: 2, name: 'Second Year', institutionCode: 'PGC', sortOrder: 2 },
  ];
}

function createDefaultDepartments(): DepartmentRecord[] {
  return [
    { id: 1, code: 'UCP-BA', name: 'Business Administration', institutionCode: 'UCP' },
    { id: 2, code: 'UCP-AF', name: 'Accounting & Finance', institutionCode: 'UCP' },
    { id: 3, code: 'UCP-CS', name: 'Computer Science', institutionCode: 'UCP' },
    { id: 4, code: 'UCP-PSY', name: 'Psychology', institutionCode: 'UCP' },
    { id: 5, code: 'UCP-ENG', name: 'English', institutionCode: 'UCP' },
    { id: 6, code: 'UCP-PHY', name: 'Physics', institutionCode: 'UCP' },
    { id: 7, code: 'UCP-BIO', name: 'Biochemistry & Biotechnology', institutionCode: 'UCP' },
    { id: 8, code: 'UCP-CHM', name: 'Chemistry', institutionCode: 'UCP' },
    { id: 9, code: 'UCP-MTH', name: 'Mathematics', institutionCode: 'UCP' },
    { id: 10, code: 'UCP-ZOO', name: 'Zoology & Biological Sciences', institutionCode: 'UCP' },
    { id: 11, code: 'UCP-SE', name: 'Software Engineering', institutionCode: 'UCP' },
    { id: 12, code: 'UCP-AI', name: 'Artificial Intelligence & Data Science', institutionCode: 'UCP' },
    { id: 13, code: 'UCP-LIB', name: 'Library Administration', institutionCode: 'UCP' },
    { id: 14, code: 'UCP-OPS', name: 'Central Library Operations', institutionCode: 'UCP' },
    { id: 15, code: 'UCP-EE', name: 'Electrical Engineering', institutionCode: 'UCP' },
    { id: 16, code: 'PGC-PE', name: 'Pre-Engineering', institutionCode: 'PGC' },
    { id: 17, code: 'PGC-PM', name: 'Pre-Medical', institutionCode: 'PGC' },
    { id: 18, code: 'PGC-ICS', name: 'Computer Science (ICS)', institutionCode: 'PGC' },
    { id: 19, code: 'PGC-COM', name: 'Commerce (I.Com)', institutionCode: 'PGC' },
    { id: 20, code: 'PGC-HUM', name: 'Humanities (FA)', institutionCode: 'PGC' },
    { id: 21, code: 'PGC-MTH', name: 'Mathematics', institutionCode: 'PGC' },
    { id: 22, code: 'PGC-ADM', name: 'College Administration', institutionCode: 'PGC' },
  ];
}

export function createOfficialUcpProgrammes(): UcpProgrammeConfig[] {
  // Exact official Undergraduate (12) + Associate Degree (13) programmes (no fees, credit hours, or descriptions)
  return [
    { id: 'bs-business-analytics', name: 'BS Business Analytics', degreeType: 'Undergraduate', department: 'Business Administration', departmentId: 1, requiresAcademicYear: false },
    { id: 'bba', name: 'BBA', degreeType: 'Undergraduate', department: 'Business Administration', departmentId: 1, requiresAcademicYear: false },
    { id: 'bs-accounting-finance', name: 'BS Accounting & Finance', degreeType: 'Undergraduate', department: 'Accounting & Finance', departmentId: 2, requiresAcademicYear: false },
    { id: 'bs-computer-science', name: 'BS Computer Science', degreeType: 'Undergraduate', department: 'Computer Science', departmentId: 3, requiresAcademicYear: false },
    { id: 'bs-psychology', name: 'BS Psychology', degreeType: 'Undergraduate', department: 'Psychology', departmentId: 4, requiresAcademicYear: false },
    { id: 'bs-english', name: 'BS English', degreeType: 'Undergraduate', department: 'English', departmentId: 5, requiresAcademicYear: false },
    { id: 'bs-physics', name: 'BS Physics', degreeType: 'Undergraduate', department: 'Physics', departmentId: 6, requiresAcademicYear: false },
    { id: 'bs-biochemistry', name: 'BS Biochemistry', degreeType: 'Undergraduate', department: 'Biochemistry & Biotechnology', departmentId: 7, requiresAcademicYear: false },
    { id: 'bs-biotechnology', name: 'BS Biotechnology', degreeType: 'Undergraduate', department: 'Biochemistry & Biotechnology', departmentId: 7, requiresAcademicYear: false },
    { id: 'bs-chemistry', name: 'BS Chemistry', degreeType: 'Undergraduate', department: 'Chemistry', departmentId: 8, requiresAcademicYear: false },
    { id: 'bs-mathematics', name: 'BS Mathematics', degreeType: 'Undergraduate', department: 'Mathematics', departmentId: 9, requiresAcademicYear: false },
    { id: 'bs-zoology', name: 'BS Zoology', degreeType: 'Undergraduate', department: 'Zoology & Biological Sciences', departmentId: 10, requiresAcademicYear: false },
    { id: 'adp-psychology', name: 'ADP Psychology', degreeType: 'Associate Degree', department: 'Psychology', departmentId: 4, requiresAcademicYear: false },
    { id: 'adp-english', name: 'ADP English', degreeType: 'Associate Degree', department: 'English', departmentId: 5, requiresAcademicYear: false },
    { id: 'adp-business-analytics', name: 'ADP Business Analytics', degreeType: 'Associate Degree', department: 'Business Administration', departmentId: 1, requiresAcademicYear: false },
    { id: 'adp-business-administration', name: 'ADP Business Administration', degreeType: 'Associate Degree', department: 'Business Administration', departmentId: 1, requiresAcademicYear: false },
    { id: 'adp-biotechnology', name: 'ADP Biotechnology', degreeType: 'Associate Degree', department: 'Biochemistry & Biotechnology', departmentId: 7, requiresAcademicYear: false },
    { id: 'adp-accounting-finance', name: 'ADP Accounting & Finance', degreeType: 'Associate Degree', department: 'Accounting & Finance', departmentId: 2, requiresAcademicYear: false },
    { id: 'adp-computer-science', name: 'ADP Computer Science', degreeType: 'Associate Degree', department: 'Computer Science', departmentId: 3, requiresAcademicYear: false },
    { id: 'ads-zoology-botany-chemistry', name: 'ADS Zoology, Botany & Chemistry', degreeType: 'Associate Degree', department: 'Zoology & Biological Sciences', departmentId: 10, requiresAcademicYear: false },
    { id: 'ads-math-a-b-physics', name: 'ADS Mathematics A, Mathematics B & Physics', degreeType: 'Associate Degree', department: 'Mathematics', departmentId: 9, requiresAcademicYear: false },
    { id: 'adp-software-engineering', name: 'ADP Software Engineering', degreeType: 'Associate Degree', department: 'Software Engineering', departmentId: 11, requiresAcademicYear: false },
    { id: 'adp-cyber-security', name: 'ADP Cyber Security', degreeType: 'Associate Degree', department: 'Computer Science', departmentId: 3, requiresAcademicYear: false },
    { id: 'adp-artificial-intelligence', name: 'ADP Artificial Intelligence', degreeType: 'Associate Degree', department: 'Artificial Intelligence & Data Science', departmentId: 12, requiresAcademicYear: false },
    { id: 'adp-data-science', name: 'ADP Data Science', degreeType: 'Associate Degree', department: 'Artificial Intelligence & Data Science', departmentId: 12, requiresAcademicYear: false },
  ];
}

export function createDefaultAcademicConfig(): AcademicConfig {
  return {
    ucpProgrammes: createOfficialUcpProgrammes(),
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
    ucpAcademicYears: ['1st Year', '2nd Year', '3rd Year', '4th Year'],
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
  if (lower.includes('ics') || lower.includes('computer')) return 'Computer Science (ICS)';
  if (lower.includes('i.com') || lower.includes('commerce')) return 'Commerce (I.Com)';
  if (lower.includes('humanities') || lower.includes('fa')) return 'Humanities (FA)';
  return subjectGroup;
}

const DEFAULT_USER_ACADEMICS: Record<string, Partial<UserRecord>> = {
  admin: {
    institution: 'UCP',
    campus: 'Bahawalpur Campus',
    designation: 'Chief Librarian & System Administrator',
    employeeId: 'BWP-EMP-2019-001',
  },
  librarian: {
    institution: 'UCP',
    campus: 'Bahawalpur Campus',
    designation: 'Senior Librarian',
    employeeId: 'BWP-EMP-2021-014',
  },
  faculty: {
    institution: 'UCP',
    campus: 'Bahawalpur Campus',
    designation: 'Professor',
    employeeId: 'BWP-FAC-2020-104',
  },
  student: {
    institution: 'UCP',
    campus: 'Bahawalpur Campus',
    degreeType: 'Undergraduate',
    programme: 'BS Computer Science',
    programmeId: 'bs-computer-science',
    semester: 'Semester 6',
    academicYear: '3rd Year',
  },
  'h.raza': {
    institution: 'UCP',
    campus: 'Bahawalpur Campus',
    degreeType: 'Undergraduate',
    programme: 'BS Physics',
    programmeId: 'bs-physics',
    semester: 'Semester 4',
    academicYear: '2nd Year',
  },
  'college.student': {
    institution: 'PGC',
    campus: 'Punjab College Bahawalpur Campus',
    collegeClass: 'First Year',
    academicYear: '2025-2026',
    subjectGroup: 'F.Sc (Pre-Engineering)',
  },
  'college.faculty': {
    institution: 'PGC',
    campus: 'Punjab College Bahawalpur Campus',
    designation: 'Lecturer',
    employeeId: 'PGC-FAC-2022-209',
  },
  'z.nawaz': {
    institution: 'UCP',
    campus: 'Bahawalpur Campus',
    degreeType: 'Undergraduate',
    programme: 'BBA',
    programmeId: 'bba',
    semester: 'Semester 5',
    academicYear: '3rd Year',
  },
};

function createExpansionSeedBooks(): {
  book: Omit<Book, 'id' | 'createdAt'>;
  institutions: InstitutionCode[];
  programmeIds: string[];
  branch: string;
  copies: number;
}[] {
  return [
    {
      book: {
        isbn13: '9789695001011',
        title: 'Physics Part I (Intermediate First Year)',
        authors: 'Prof. M. Ali, Prof. S. Tariq',
        publisher: 'Punjab Curriculum & Textbook Board',
        publicationYear: 2025,
        edition: 'Revised Edition',
        subject: 'Physics',
        category: 'Physics',
        callNumber: 'QC23 .P491 2025',
        shelfLocation: 'PGC Wing · Rack FY-PH-01',
        language: 'English',
        collegeClass: 'First Year',
        degreeType: null,
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 95000,
        currency: 'PKR',
        summary: 'Official First Year Intermediate Physics textbook covering measurements, vectors, motion, work and energy, circular motion, waves, and thermodynamics.',
        archived: false,
      },
      institutions: ['PGC'],
      programmeIds: [],
      branch: 'PGC College Library – First Year Wing',
      copies: 4,
    },
    {
      book: {
        isbn13: '9789695001028',
        title: 'Chemistry Part I (Intermediate First Year)',
        authors: 'Dr. Akbar Hussain, Prof. Tahir Mehmood',
        publisher: 'Punjab Curriculum & Textbook Board',
        publicationYear: 2025,
        edition: 'Revised Edition',
        subject: 'Chemistry',
        category: 'Chemistry',
        callNumber: 'QD33 .C441 2025',
        shelfLocation: 'PGC Wing · Rack FY-CH-02',
        language: 'English',
        collegeClass: 'First Year',
        degreeType: null,
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 88000,
        currency: 'PKR',
        summary: 'Intermediate First Year Chemistry covering stoichiometry, atomic structure, chemical bonding, thermochemistry, and electrochemistry.',
        archived: false,
      },
      institutions: ['PGC'],
      programmeIds: [],
      branch: 'PGC College Library – First Year Wing',
      copies: 3,
    },
    {
      book: {
        isbn13: '9789695001035',
        title: 'Mathematics Part I (Algebra & Trigonometry)',
        authors: 'Prof. M. R. Bhatti',
        publisher: 'Ilmi Kitab Khana',
        publicationYear: 2025,
        edition: '2025 Edition',
        subject: 'Mathematics',
        category: 'Mathematics',
        callNumber: 'QA154 .M381 2025',
        shelfLocation: 'PGC Wing · Rack FY-MT-01',
        language: 'English',
        collegeClass: 'First Year',
        degreeType: null,
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 110000,
        currency: 'PKR',
        summary: 'Core First Year F.Sc/ICS Mathematics covering sets, matrices, quadratic equations, sequences, permutations, and trigonometry.',
        archived: false,
      },
      institutions: ['PGC'],
      programmeIds: [],
      branch: 'PGC College Library – First Year Wing',
      copies: 3,
    },
    {
      book: {
        isbn13: '9789695002018',
        title: 'English Book II: Modern Prose & Heroes (Second Year)',
        authors: 'Punjab Textbook Board Editorial Board',
        publisher: 'Punjab Curriculum & Textbook Board',
        publicationYear: 2025,
        edition: 'Revised Edition',
        subject: 'English',
        category: 'English',
        callNumber: 'PE1121 .E542 2025',
        shelfLocation: 'PGC Wing · Rack SY-EN-01',
        language: 'English',
        collegeClass: 'Second Year',
        degreeType: null,
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 75000,
        currency: 'PKR',
        summary: 'Intermediate Second Year English anthology featuring modern prose essays, biographical sketches, grammar, and composition exercises.',
        archived: false,
      },
      institutions: ['PGC'],
      programmeIds: [],
      branch: 'PGC College Library – Second Year Wing',
      copies: 4,
    },
    {
      book: {
        isbn13: '9789695002025',
        title: 'Physics Part II (Electromagnetism & Modern Physics)',
        authors: 'Prof. Zafar Iqbal, Dr. Khalid Javed',
        publisher: 'Punjab Curriculum & Textbook Board',
        publicationYear: 2025,
        edition: 'Revised Edition',
        subject: 'Physics',
        category: 'Physics',
        callNumber: 'QC23 .P492 2025',
        shelfLocation: 'PGC Wing · Rack SY-PH-02',
        language: 'English',
        collegeClass: 'Second Year',
        degreeType: null,
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 98000,
        currency: 'PKR',
        summary: 'Second Year Intermediate Physics covering electrostatics, current electricity, electromagnetism, electronics, atomic spectra, and nuclear physics.',
        archived: false,
      },
      institutions: ['PGC'],
      programmeIds: [],
      branch: 'PGC College Library – Second Year Wing',
      copies: 3,
    },
    {
      book: {
        isbn13: '9789695002032',
        title: 'Computer Science Part II (Database & C Programming)',
        authors: 'Prof. Tariq Mahmood, Prof. Adnan Shah',
        publisher: 'Caravan Book House',
        publicationYear: 2025,
        edition: 'Updated Edition',
        subject: 'Computer Science',
        category: 'Computer Science',
        callNumber: 'QA76.73 .C662 2025',
        shelfLocation: 'PGC Wing · Rack SY-CS-01',
        language: 'English',
        collegeClass: 'Second Year',
        degreeType: null,
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 92000,
        currency: 'PKR',
        summary: 'ICS Second Year textbook covering relational database normalization, MS Access concepts, and structured programming in C.',
        archived: false,
      },
      institutions: ['PGC'],
      programmeIds: [],
      branch: 'PGC College Library – Second Year Wing',
      copies: 3,
    },
    {
      book: {
        isbn13: '9780134610993',
        title: 'Artificial Intelligence: A Modern Approach',
        authors: 'Stuart Russell, Peter Norvig',
        publisher: 'Pearson',
        publicationYear: 2021,
        edition: '4th Edition',
        subject: 'Artificial Intelligence',
        category: 'Computer Science',
        callNumber: 'Q335 .R86 2021',
        shelfLocation: 'Wing A · Rack AI-01',
        language: 'English',
        collegeClass: null,
        degreeType: 'Associate Degree',
        isGeneral: false,
        isFacultyReference: false,
        isResearchReference: true,
        replacementCostPaisa: 560000,
        currency: 'PKR',
        summary: 'Authoritative textbook on search algorithms, knowledge representation, probabilistic reasoning, machine learning, and intelligent agents.',
        archived: false,
      },
      institutions: ['UCP'],
      programmeIds: ['adp-artificial-intelligence', 'bs-computer-science', 'adp-data-science'],
      branch: 'Computing & Engineering Wing',
      copies: 3,
    },
    {
      book: {
        isbn13: '9781319190217',
        title: 'Psychology: Exploring Behavior & Cognition',
        authors: 'David G. Myers, C. Nathan DeWall',
        publisher: 'Worth Publishers',
        publicationYear: 2021,
        edition: '13th Edition',
        subject: 'Psychology',
        category: 'Psychology',
        callNumber: 'BF121 .M94 2021',
        shelfLocation: 'Wing C · Rack PS-01',
        language: 'English',
        collegeClass: null,
        degreeType: 'Undergraduate',
        isGeneral: true,
        isFacultyReference: false,
        isResearchReference: false,
        replacementCostPaisa: 340000,
        currency: 'PKR',
        summary: 'Comprehensive introduction to biological psychology, perception, learning, memory, personality, and clinical psychological research.',
        archived: false,
      },
      institutions: ['UCP', 'PGC'],
      programmeIds: ['bs-psychology', 'adp-psychology'],
      branch: 'Central Library – Main Hall',
      copies: 2,
    },
    {
      book: {
        isbn13: '9780134743356',
        title: 'Computer Security: Principles and Practice',
        authors: 'William Stallings, Lawrie Brown',
        publisher: 'Pearson',
        publicationYear: 2023,
        edition: '5th Edition',
        subject: 'Cyber Security',
        category: 'Computer Science',
        callNumber: 'QA76.9.A25 S73 2023',
        shelfLocation: 'Wing A · Rack CS-11',
        language: 'English',
        collegeClass: null,
        degreeType: 'Associate Degree',
        isGeneral: false,
        isFacultyReference: true,
        isResearchReference: true,
        replacementCostPaisa: 470000,
        currency: 'PKR',
        summary: 'Modern enterprise security architecture covering cryptography, network defense, access control models, and secure software engineering.',
        archived: false,
      },
      institutions: ['UCP'],
      programmeIds: ['adp-cyber-security', 'bs-computer-science', 'adp-software-engineering'],
      branch: 'Computing & Engineering Wing',
      copies: 2,
    },
    {
      book: {
        isbn13: '9781119549222',
        title: 'Business Analytics & Decision Modeling',
        authors: 'Jeffrey D. Camm, James J. Cochran',
        publisher: 'Cengage Learning',
        publicationYear: 2022,
        edition: '4th Edition',
        subject: 'Business Analytics',
        category: 'Business & Management',
        callNumber: 'HD30.215 .C36 2022',
        shelfLocation: 'Wing C · Rack MG-05',
        language: 'English',
        collegeClass: null,
        degreeType: 'Undergraduate',
        isGeneral: false,
        isFacultyReference: true,
        isResearchReference: false,
        replacementCostPaisa: 420000,
        currency: 'PKR',
        summary: 'Descriptive, predictive, and prescriptive business analytics using regression, optimization, forecasting, and visualization.',
        archived: false,
      },
      institutions: ['UCP'],
      programmeIds: ['bs-business-analytics', 'adp-business-analytics', 'bba', 'adp-business-administration'],
      branch: 'Management & Law Collection',
      copies: 2,
    },
  ];
}

function getDefaultBookMappings(book: Book): {
  institutions: InstitutionCode[];
  programmeIds: string[];
  subject: string;
  degreeType: DegreeType | null;
  collegeClass: CollegeClass | null;
  isGeneral: boolean;
  isFacultyReference: boolean;
  isResearchReference: boolean;
} {
  const cat = (book.category || '').toLowerCase();
  const title = (book.title || '').toLowerCase();

  if (book.collegeClass === 'First Year' || book.collegeClass === 'Second Year') {
    return {
      institutions: ['PGC'],
      programmeIds: [],
      subject: book.subject || book.category,
      degreeType: null,
      collegeClass: book.collegeClass,
      isGeneral: Boolean(book.isGeneral),
      isFacultyReference: Boolean(book.isFacultyReference),
      isResearchReference: Boolean(book.isResearchReference),
    };
  }

  if (cat.includes('computer')) {
    return {
      institutions: ['UCP'],
      programmeIds: [
        'bs-computer-science',
        'adp-computer-science',
        'adp-software-engineering',
        'adp-artificial-intelligence',
        'adp-cyber-security',
        'adp-data-science',
      ],
      subject: book.subject || 'Computer Science',
      degreeType: book.degreeType ?? 'Undergraduate',
      collegeClass: null,
      isGeneral: Boolean(book.isGeneral),
      isFacultyReference: title.includes('compilers') || title.includes('designing data'),
      isResearchReference: title.includes('compilers') || title.includes('designing data'),
    };
  }

  if (cat.includes('mathematics')) {
    return {
      institutions: ['UCP', 'PGC'],
      programmeIds: ['bs-mathematics', 'ads-math-a-b-physics', 'bs-computer-science', 'adp-data-science'],
      subject: book.subject || 'Mathematics',
      degreeType: 'Undergraduate',
      collegeClass: null,
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: false,
    };
  }

  if (cat.includes('business') || cat.includes('economics')) {
    return {
      institutions: ['UCP'],
      programmeIds: ['bba', 'bs-accounting-finance', 'bs-business-analytics', 'adp-business-administration', 'adp-accounting-finance', 'adp-business-analytics'],
      subject: book.subject || book.category,
      degreeType: 'Undergraduate',
      collegeClass: null,
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: false,
    };
  }

  if (cat.includes('physics') || cat.includes('electrical')) {
    return {
      institutions: ['UCP'],
      programmeIds: ['bs-physics', 'ads-math-a-b-physics'],
      subject: book.subject || book.category,
      degreeType: 'Undergraduate',
      collegeClass: null,
      isGeneral: false,
      isFacultyReference: true,
      isResearchReference: title.includes('quantum'),
    };
  }

  if (cat.includes('biological')) {
    return {
      institutions: ['UCP', 'PGC'],
      programmeIds: ['bs-biochemistry', 'bs-biotechnology', 'bs-zoology', 'adp-biotechnology', 'ads-zoology-botany-chemistry'],
      subject: book.subject || 'Biological Sciences',
      degreeType: 'Undergraduate',
      collegeClass: null,
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: true,
    };
  }

  return {
    institutions: ['UCP', 'PGC'],
    programmeIds: [],
    subject: book.subject || book.category,
    degreeType: 'Undergraduate',
    collegeClass: null,
    isGeneral: true,
    isFacultyReference: false,
    isResearchReference: false,
  };
}

function deduplicateProgrammes(list: UcpProgrammeConfig[]): UcpProgrammeConfig[] {
  const seen = new Set<string>();
  const out: UcpProgrammeConfig[] = [];
  for (const p of list) {
    const cleanName = p.name.trim();
    if (!cleanName) continue;
    const deg: DegreeType = p.degreeType === 'Associate Degree' ? 'Associate Degree' : 'Undergraduate';
    const key = `${cleanName.toLowerCase()}::${deg}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: p.id?.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: cleanName,
      degreeType: deg,
      department: p.department.trim(),
      departmentId: p.departmentId,
      requiresAcademicYear: Boolean(p.requiresAcademicYear),
    });
  }
  return out;
}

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
      memberCategory: 'UCP Administrative Staff',
      status: 'Active',
      department: 'Library Administration',
      institution: 'UCP',
      campus: 'Bahawalpur Campus',
      designation: 'Chief Librarian & System Administrator',
      employeeId: 'BWP-EMP-2019-001',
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
      memberCategory: 'UCP Administrative Staff',
      status: 'Active',
      department: 'Central Library Operations',
      institution: 'UCP',
      campus: 'Bahawalpur Campus',
      designation: 'Senior Librarian',
      employeeId: 'BWP-EMP-2021-014',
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
      role: 'Faculty',
      memberCategory: 'UCP Faculty Members',
      status: 'Active',
      department: 'Computer Science',
      institution: 'UCP',
      campus: 'Bahawalpur Campus',
      designation: 'Professor',
      employeeId: 'BWP-FAC-2020-104',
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
      memberCategory: 'UCP Students',
      status: 'Active',
      department: 'Computer Science',
      institution: 'UCP',
      campus: 'Bahawalpur Campus',
      degreeType: 'Undergraduate',
      programme: 'BS Computer Science',
      programmeId: 'bs-computer-science',
      semester: 'Semester 6',
      academicYear: '3rd Year',
      cardNumber: 'BWP-STU-0402',
      cardExpiresOn: '2027-06-30',
      phone: '+92 321 6804402',
      createdAt: daysAgoIso(180),
      passwordHash: defaultPass,
    },
    {
      id: 5,
      universityCode: 'UCP-STU-418',
      registrationNumber: 'BWP-BSPH-2024-018',
      username: 'h.raza',
      fullName: 'Hamza Raza',
      email: 'hamza.raza@ucp.edu.pk',
      role: 'Student',
      memberCategory: 'UCP Students',
      status: 'Active',
      department: 'Physics',
      institution: 'UCP',
      campus: 'Bahawalpur Campus',
      degreeType: 'Undergraduate',
      programme: 'BS Physics',
      programmeId: 'bs-physics',
      semester: 'Semester 4',
      academicYear: '2nd Year',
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
      memberCategory: 'PGC First Year Students',
      status: 'Active',
      department: 'Pre-Engineering',
      institution: 'PGC',
      campus: 'Punjab College Bahawalpur Campus',
      collegeClass: 'First Year',
      academicYear: '2025-2026',
      subjectGroup: 'F.Sc (Pre-Engineering)',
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
      role: 'Faculty',
      memberCategory: 'PGC Faculty Members',
      status: 'Active',
      department: 'Mathematics',
      institution: 'PGC',
      campus: 'Punjab College Bahawalpur Campus',
      designation: 'Lecturer',
      employeeId: 'PGC-FAC-2022-209',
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
      memberCategory: 'UCP Students',
      status: 'Suspended',
      department: 'Business Administration',
      institution: 'UCP',
      campus: 'Bahawalpur Campus',
      degreeType: 'Undergraduate',
      programme: 'BBA',
      programmeId: 'bba',
      semester: 'Semester 5',
      academicYear: '3rd Year',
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
      subject: 'Algorithms & Data Structures',
      category: 'Computer Science',
      callNumber: 'QA76.6 .C662 2022',
      shelfLocation: 'Wing A · Rack CS-01',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: false,
      isResearchReference: true,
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
      subject: 'Distributed Systems',
      category: 'Computer Science',
      callNumber: 'QA76.9.D3 K58 2017',
      shelfLocation: 'Wing A · Rack CS-04',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: true,
      isResearchReference: true,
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
      subject: 'Operating Systems',
      category: 'Computer Science',
      callNumber: 'QA76.76.O63 S558 2018',
      shelfLocation: 'Wing A · Rack CS-06',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: false,
      isResearchReference: false,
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
      subject: 'Compiler Construction',
      category: 'Computer Science',
      callNumber: 'QA76.76.C65 A37 2006',
      shelfLocation: 'Wing A · Rack CS-08',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: true,
      isResearchReference: true,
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
      subject: 'Mathematics',
      category: 'Mathematics',
      callNumber: 'QA184.2 .S77 2023',
      shelfLocation: 'Wing B · Rack MT-02',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: false,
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
      subject: 'Electronics & Physics',
      category: 'Electrical Engineering',
      callNumber: 'TK7815 .H67 2015',
      shelfLocation: 'Wing B · Rack EE-03',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: true,
      isResearchReference: true,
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
      subject: 'Signals & Systems',
      category: 'Electrical Engineering',
      callNumber: 'TK5102.9 .L38 2018',
      shelfLocation: 'Wing B · Rack EE-05',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: true,
      isResearchReference: false,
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
      subject: 'Corporate Finance',
      category: 'Business & Management',
      callNumber: 'HG4026 .B667 2022',
      shelfLocation: 'Wing C · Rack MG-01',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: false,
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
      subject: 'Economics',
      category: 'Economics',
      callNumber: 'HB172.5 .B57 2021',
      shelfLocation: 'Wing C · Rack EC-04',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: false,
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
      subject: 'Quantum Physics',
      category: 'Physics',
      callNumber: 'QA76.889 .N54 2010',
      shelfLocation: 'Wing B · Rack PH-01',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: false,
      isFacultyReference: true,
      isResearchReference: true,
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
      subject: 'Law & Governance',
      category: 'Law & Jurisprudence',
      callNumber: 'KD3930 .B37 2021',
      shelfLocation: 'Wing C · Rack LW-02',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: false,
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
      subject: 'Cell & Molecular Biology',
      category: 'Biological Sciences',
      callNumber: 'QH581.2 .M64 2022',
      shelfLocation: 'Wing B · Rack BS-07',
      language: 'English',
      degreeType: 'Undergraduate',
      isGeneral: true,
      isFacultyReference: false,
      isResearchReference: true,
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
    { role: 'Librarian', categoryLabel: 'Librarian & Administrative Staff', maxActiveLoans: 10, loanDurationDays: 30, maxRenewals: 2, gracePeriodDays: 2, dailyFinePaisa: 3000, maxUnpaidFinePaisa: 150000, currency: 'PKR' },
    { role: 'Faculty', categoryLabel: 'UCP & PGC Faculty Members', maxActiveLoans: 12, loanDurationDays: 60, maxRenewals: 3, gracePeriodDays: 2, dailyFinePaisa: 2000, maxUnpaidFinePaisa: 200000, currency: 'PKR' },
    { role: 'Student', categoryLabel: 'UCP & PGC Students', maxActiveLoans: 5, loanDurationDays: 14, maxRenewals: 1, gracePeriodDays: 1, dailyFinePaisa: 5000, maxUnpaidFinePaisa: 100000, currency: 'PKR' },
  ];

  const settings: LibrarySettings = {
    institutionName: 'University of Central Punjab & Punjab Group of Colleges',
    campusName: 'Bahawalpur Campus',
    libraryName: 'UCP–PGC Library Services Portal',
    defaultBranch: 'Central Library – Main Hall',
    branches: [
      'Central Library – Main Hall',
      'Computing & Engineering Wing',
      'Management & Law Collection',
      'PGC College Library – First Year Wing',
      'PGC College Library – Second Year Wing',
    ],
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

  const base: DatabaseSchema = {
    schemaVersion: SCHEMA_VERSION,
    currency: 'PKR',
    seq: { user: 8, book: 12, copy: 22, loan: 10, reservation: 2, fine: 3, payment: 2, audit: 4, department: 22 },
    institutions: createDefaultInstitutions(),
    memberCategories: createDefaultMemberCategories(),
    departments: createDefaultDepartments(),
    collegeClasses: createDefaultCollegeClasses(),
    academicProgrammes: createOfficialUcpProgrammes(),
    academicProfiles: [],
    bookInstitutions: [],
    bookProgrammes: [],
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

  return upgradeAndHydrateRelationalSchema(base);
}

export function migrateLegacyStoreToPkr(rawParsed: Record<string, unknown>): DatabaseSchema {
  const nowIso = new Date().toISOString();
  const legacyArchive: LegacyFinancialArchiveEntry[] = [];

  const legacyBooks = Array.isArray(rawParsed.books) ? (rawParsed.books as Record<string, unknown>[]) : [];
  const legacyFines = Array.isArray(rawParsed.fines) ? (rawParsed.fines as Record<string, unknown>[]) : [];
  const legacyPayments = Array.isArray(rawParsed.payments) ? (rawParsed.payments as Record<string, unknown>[]) : [];
  const legacyPolicies = Array.isArray(rawParsed.policies) ? (rawParsed.policies as Record<string, unknown>[]) : [];
  const legacyLogs = Array.isArray(rawParsed.auditLogs) ? (rawParsed.auditLogs as AuditEvent[]) : [];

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
    Faculty: { daily: 2000, max: 200000 },
    Student: { daily: 5000, max: 100000 },
  };

  const migratedPolicies: LendingPolicy[] = legacyPolicies.map((p) => {
    const role = normalizeRole(String(p.role ?? 'Student'));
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
    institutionName: String(rawSettings.institutionName ?? 'University of Central Punjab & Punjab Group of Colleges'),
    campusName: String(rawSettings.campusName ?? 'Bahawalpur Campus'),
    libraryName: 'UCP–PGC Library Services Portal',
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

  return upgradeAndHydrateRelationalSchema({
    schemaVersion: 3,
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
  });
}

function upgradeAndHydrateRelationalSchema(raw: DatabaseSchema): DatabaseSchema {
  const data = raw;
  const wasLegacyVersion = (data.schemaVersion ?? 0) < SCHEMA_VERSION;

  // 1. Ensure relational lookup tables exist
  if (!Array.isArray(data.institutions) || data.institutions.length === 0) {
    data.institutions = createDefaultInstitutions();
  }
  if (!Array.isArray(data.memberCategories) || data.memberCategories.length === 0) {
    data.memberCategories = createDefaultMemberCategories();
  }
  if (!Array.isArray(data.departments) || data.departments.length === 0) {
    data.departments = createDefaultDepartments();
  }
  if (!Array.isArray(data.collegeClasses) || data.collegeClasses.length === 0) {
    data.collegeClasses = createDefaultCollegeClasses();
  }

  // 2. Official 25 programmes (deduplicated)
  const officialProgs = createOfficialUcpProgrammes();
  if (wasLegacyVersion || !Array.isArray(data.academicProgrammes) || data.academicProgrammes.length === 0) {
    data.academicProgrammes = officialProgs;
  } else {
    data.academicProgrammes = deduplicateProgrammes(data.academicProgrammes);
  }

  if (!data.academicConfig) {
    data.academicConfig = createDefaultAcademicConfig();
  }
  data.academicConfig.ucpProgrammes = deduplicateProgrammes(data.academicProgrammes);
  data.academicConfig.pgcClasses = ['First Year', 'Second Year'];

  // 3. Migrate policies role 'Teacher' -> 'Faculty'
  data.policies = data.policies.map((p) => ({
    ...p,
    role: normalizeRole(p.role),
    categoryLabel:
      normalizeRole(p.role) === 'Faculty'
        ? 'UCP & PGC Faculty Members'
        : normalizeRole(p.role) === 'Student'
          ? 'UCP & PGC Students'
          : normalizeRole(p.role) === 'Librarian'
            ? 'Librarian & Administrative Staff'
            : p.categoryLabel,
  }));

  // 4. Migrate audit logs actorRole 'Teacher' -> 'Faculty'
  data.auditLogs = data.auditLogs.map((a) => ({
    ...a,
    actorRole: normalizeRole(a.actorRole),
  }));

  // 5. Update settings libraryName & branches non-destructively
  data.settings.libraryName = 'UCP–PGC Library Services Portal';
  data.settings.institutionName = 'University of Central Punjab & Punjab Group of Colleges';
  const requiredBranches = [
    'Central Library – Main Hall',
    'Computing & Engineering Wing',
    'Management & Law Collection',
    'PGC College Library – First Year Wing',
    'PGC College Library – Second Year Wing',
  ];
  const branchSet = new Set(data.settings.branches || []);
  for (const br of requiredBranches) branchSet.add(br);
  data.settings.branches = Array.from(branchSet);

  // 6. Hydrate users + normalize roles & member categories without altering credentials or IDs
  for (const u of data.users) {
    u.role = normalizeRole(u.role);
    const defaults = DEFAULT_USER_ACADEMICS[u.username];
    if (defaults) {
      for (const [k, v] of Object.entries(defaults)) {
        if ((u as unknown as Record<string, unknown>)[k] === undefined || k === 'programme' || k === 'programmeId') {
          if (k === 'programme' && u.programme === 'BBA (Hons)') {
            u.programme = 'BBA';
            u.programmeId = 'bba';
          } else if (k === 'programme' && u.programme === 'BS Electrical Engineering') {
            u.programme = 'BS Physics';
            u.programmeId = 'bs-physics';
            u.department = 'Physics';
          } else if ((u as unknown as Record<string, unknown>)[k] === undefined) {
            (u as unknown as Record<string, unknown>)[k] = v;
          }
        }
      }
    }
    u.memberCategory = normalizeMemberCategory(u.memberCategory, u.collegeClass);
    if (!u.institution) {
      u.institution = mapCategoryToInstitution(u.memberCategory);
    }
    if (!u.campus) {
      u.campus = u.institution === 'PGC' ? 'Punjab College Bahawalpur Campus' : 'Bahawalpur Campus';
    }
    if (u.memberCategory === 'UCP Students' && u.programme && !u.programmeId) {
      const foundProg = data.academicProgrammes.find((p) => p.name === u.programme);
      if (foundProg) u.programmeId = foundProg.id;
    }
  }

  // 7. Hydrate existing books & bookInstitutions/bookProgrammes + seed expansion books idempotently
  if (!Array.isArray(data.bookInstitutions)) data.bookInstitutions = [];
  if (!Array.isArray(data.bookProgrammes)) data.bookProgrammes = [];

  for (const b of data.books) {
    const defaults = getDefaultBookMappings(b);
    if (!b.subject) b.subject = defaults.subject;
    if (b.degreeType === undefined) b.degreeType = defaults.degreeType;
    if (b.collegeClass === undefined) b.collegeClass = defaults.collegeClass;
    if (typeof b.isGeneral !== 'boolean') b.isGeneral = defaults.isGeneral;
    if (typeof b.isFacultyReference !== 'boolean') b.isFacultyReference = defaults.isFacultyReference;
    if (typeof b.isResearchReference !== 'boolean') b.isResearchReference = defaults.isResearchReference;

    const existingInstLinks = data.bookInstitutions.filter((bi) => bi.bookId === b.id);
    if (existingInstLinks.length === 0) {
      for (const instCode of defaults.institutions) {
        const inst = data.institutions.find((i) => i.code === instCode);
        if (inst) data.bookInstitutions.push({ bookId: b.id, institutionId: inst.id });
      }
    }
    const existingProgLinks = data.bookProgrammes.filter((bp) => bp.bookId === b.id);
    if (existingProgLinks.length === 0) {
      for (const progId of defaults.programmeIds) {
        if (data.academicProgrammes.some((p) => p.id === progId)) {
          data.bookProgrammes.push({ bookId: b.id, programmeId: progId });
        }
      }
    }
  }

  // Add PGC First Year, PGC Second Year, Associate Degree & Programme books idempotently
  const expansionSeed = createExpansionSeedBooks();
  for (const item of expansionSeed) {
    const alreadyExists = data.books.some((b) => b.isbn13 === item.book.isbn13);
    if (alreadyExists) continue;
    data.seq.book += 1;
    const bookId = data.seq.book;
    const createdBook: Book = {
      id: bookId,
      ...item.book,
      createdAt: daysAgoIso(14),
    };
    data.books.push(createdBook);
    for (const instCode of item.institutions) {
      const inst = data.institutions.find((i) => i.code === instCode);
      if (inst) {
        data.bookInstitutions.push({ bookId, institutionId: inst.id });
      }
    }
    for (const progId of item.programmeIds) {
      if (data.academicProgrammes.some((p) => p.id === progId)) {
        data.bookProgrammes.push({ bookId, programmeId: progId });
      }
    }
    for (let c = 0; c < item.copies; c++) {
      data.seq.copy += 1;
      const prefix = item.institutions.includes('PGC') && !item.institutions.includes('UCP') ? 'PGC-BWP' : 'UCP-BWP';
      data.copies.push({
        id: data.seq.copy,
        bookId,
        barcode: `${prefix}-${1000 + data.seq.copy}`,
        branch: item.branch,
        shelfLocation: item.book.shelfLocation,
        condition: 'New',
        status: 'Available',
        acquiredOn: new Date().toISOString().slice(0, 10),
      });
    }
  }

  // 8. Rebuild academic_profiles relational table cleanly from users
  let nextDeptId = Math.max(data.seq.department ?? 0, ...data.departments.map((d) => d.id));
  const ensureDept = (name: string, instCode: InstitutionCode): DepartmentRecord => {
    const clean = name.trim() || 'General Studies';
    let found = data.departments!.find(
      (d) => d.name.toLowerCase() === clean.toLowerCase() && d.institutionCode === instCode
    );
    if (!found) {
      found = data.departments!.find((d) => d.name.toLowerCase() === clean.toLowerCase());
    }
    if (!found) {
      nextDeptId += 1;
      found = {
        id: nextDeptId,
        code: `${instCode}-${clean.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, 'X')}-${nextDeptId}`,
        name: clean,
        institutionCode: instCode,
      };
      data.departments!.push(found);
    }
    return found;
  };

  data.academicProfiles = data.users.map((u) => {
    const inst = data.institutions!.find((i) => i.code === u.institution) ?? data.institutions![0];
    const catRec = data.memberCategories!.find((c) => c.name === u.memberCategory) ?? data.memberCategories![0];
    const dept = ensureDept(u.department, inst.code);
    const progRec = u.programme
      ? data.academicProgrammes!.find((p) => p.name === u.programme || p.id === u.programmeId)
      : undefined;
    const classRec = u.collegeClass
      ? data.collegeClasses!.find((cc) => cc.name === u.collegeClass)
      : undefined;
    return {
      userId: u.id,
      institutionId: inst.id,
      memberCategoryId: catRec.id,
      departmentId: dept.id,
      programmeId: progRec?.id ?? null,
      collegeClassId: classRec?.id ?? null,
      degreeType: u.degreeType,
      semester: u.semester,
      academicYear: u.academicYear,
      subjectGroup: u.subjectGroup,
      campus: u.campus,
      designation: u.designation,
      employeeId: u.employeeId,
    };
  });
  data.seq.department = nextDeptId;

  if (wasLegacyVersion) {
    data.seq.audit += 1;
    data.auditLogs.unshift({
      id: data.seq.audit,
      actorName: 'System Migration Service',
      actorRole: 'Admin',
      eventType: 'SCHEMA_MIGRATION_V4',
      targetEntity: 'DATABASE',
      summary:
        'Migrated database non-destructively to v4 relational schema (institutions, member_categories, departments, college_classes, academic_programmes, academic_profiles, book_institutions, book_programmes).',
      createdAt: new Date().toISOString(),
    });
  }

  data.schemaVersion = SCHEMA_VERSION;
  return data;
}

class LibraryDatabase {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
    this.hydrateRevokedSessions();
    this.syncRelationalIndexes();
  }

  private syncRelationalIndexes(): void {
    // Re-sync academic_profiles and deduplicate programmes on startup if needed
    this.data = upgradeAndHydrateRelationalSchema(this.data);
    this.save();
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
        return upgradeAndHydrateRelationalSchema(parsed as unknown as DatabaseSchema);
      }
      if (parsed.schemaVersion === 3 && parsed.currency === 'PKR') {
        const migrated = upgradeAndHydrateRelationalSchema(parsed as unknown as DatabaseSchema);
        fs.writeFileSync(DB_PATH, JSON.stringify(migrated, null, 2), 'utf8');
        return migrated;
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
    if (this.data.auditLogs.length > 250) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 250);
    }
  }

  private syncUserAcademicProfile(user: StoredUser): void {
    const institutions = this.data.institutions!;
    const categories = this.data.memberCategories!;
    const departments = this.data.departments!;
    const programmes = this.data.academicProgrammes!;
    const classes = this.data.collegeClasses!;

    const inst = institutions.find((i) => i.code === user.institution) ?? institutions[0];
    const cat = categories.find((c) => c.name === user.memberCategory) ?? categories[0];

    let dept = departments.find(
      (d) => d.name.toLowerCase() === user.department.toLowerCase() && d.institutionCode === inst.code
    );
    if (!dept) {
      dept = departments.find((d) => d.name.toLowerCase() === user.department.toLowerCase());
    }
    if (!dept) {
      this.data.seq.department = (this.data.seq.department ?? departments.length) + 1;
      dept = {
        id: this.data.seq.department,
        code: `${inst.code}-${user.department.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, 'X')}-${this.data.seq.department}`,
        name: user.department,
        institutionCode: inst.code,
      };
      departments.push(dept);
    }

    const prog = user.programme
      ? programmes.find((p) => p.name === user.programme || p.id === user.programmeId)
      : undefined;
    const cls = user.collegeClass ? classes.find((c) => c.name === user.collegeClass) : undefined;

    const record: AcademicProfileRecord = {
      userId: user.id,
      institutionId: inst.id,
      memberCategoryId: cat.id,
      departmentId: dept.id,
      programmeId: prog?.id ?? null,
      collegeClassId: cls?.id ?? null,
      degreeType: user.degreeType,
      semester: user.semester,
      academicYear: user.academicYear,
      subjectGroup: user.subjectGroup,
      campus: user.campus,
      designation: user.designation,
      employeeId: user.employeeId,
    };

    const existingIdx = this.data.academicProfiles!.findIndex((p) => p.userId === user.id);
    if (existingIdx >= 0) {
      this.data.academicProfiles![existingIdx] = record;
    } else {
      this.data.academicProfiles!.push(record);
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

  private getBookLinks(bookId: number): {
    institutionCodes: InstitutionCode[];
    programmeIds: string[];
    programmeNames: string[];
  } {
    const instIds = (this.data.bookInstitutions ?? [])
      .filter((bi) => bi.bookId === bookId)
      .map((bi) => bi.institutionId);
    const institutionCodes = (this.data.institutions ?? [])
      .filter((i) => instIds.includes(i.id))
      .map((i) => i.code);

    const progIds = (this.data.bookProgrammes ?? [])
      .filter((bp) => bp.bookId === bookId)
      .map((bp) => bp.programmeId);
    const progMap = new Map((this.data.academicProgrammes ?? []).map((p) => [p.id, p.name]));
    const programmeNames = progIds.map((pid) => progMap.get(pid)).filter((n): n is string => Boolean(n));

    return {
      institutionCodes: institutionCodes.length > 0 ? institutionCodes : ['UCP'],
      programmeIds: progIds,
      programmeNames,
    };
  }

  getBooksWithAvailability(includeArchived = false): BookWithAvailability[] {
    return this.data.books
      .filter((b) => (includeArchived ? true : !b.archived))
      .map((book) => {
        const copies = this.data.copies.filter((c) => c.bookId === book.id);
        const links = this.getBookLinks(book.id);
        return {
          ...book,
          totalCopies: copies.length,
          availableCopies: copies.filter((c) => c.status === 'Available').length,
          loanedCopies: copies.filter((c) => c.status === 'Loaned').length,
          reservedCopies: copies.filter((c) => c.status === 'Reserved').length,
          copies,
          institutionCodes: links.institutionCodes,
          programmeIds: links.programmeIds,
          programmeNames: links.programmeNames,
        };
      });
  }

  canMemberAccessBook(member: UserRecord, book: BookWithAvailability): { allowed: boolean; reason?: string } {
    if (member.role === 'Admin' || member.role === 'Librarian') {
      return { allowed: true };
    }
    if (member.role === 'Faculty') {
      // Faculty members are authorized across University and College collections
      return { allowed: true };
    }
    if (
      member.memberCategory === 'UCP Administrative Staff' ||
      member.memberCategory === 'UCP Other Authorized Staff'
    ) {
      if (book.institutionCodes.includes('UCP') || book.isGeneral) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: `"${book.title}" is restricted to PGC College collections and unavailable for ${member.memberCategory}.`,
      };
    }
    if (member.memberCategory === 'PGC Administrative Staff') {
      if (book.institutionCodes.includes('PGC') || book.isGeneral) {
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: `"${book.title}" is restricted to UCP University collections and unavailable for PGC Administrative Staff.`,
      };
    }

    // PGC First Year Students
    if (member.memberCategory === 'PGC First Year Students') {
      if (book.isFacultyReference && !book.isGeneral) {
        return {
          allowed: false,
          reason: `"${book.title}" is part of the Faculty Reference Collection and cannot be issued to PGC First Year Students.`,
        };
      }
      if (!book.institutionCodes.includes('PGC') && !book.isGeneral) {
        return {
          allowed: false,
          reason: `"${book.title}" belongs exclusively to the UCP University collection and cannot be issued to PGC First Year Students.`,
        };
      }
      if (book.collegeClass === 'Second Year') {
        return {
          allowed: false,
          reason: `"${book.title}" is designated for PGC Second Year Students. PGC First Year Students may borrow First Year or General Academic books.`,
        };
      }
      return { allowed: true };
    }

    // PGC Second Year Students
    if (member.memberCategory === 'PGC Second Year Students') {
      if (book.isFacultyReference && !book.isGeneral) {
        return {
          allowed: false,
          reason: `"${book.title}" is part of the Faculty Reference Collection and cannot be issued to PGC Second Year Students.`,
        };
      }
      if (!book.institutionCodes.includes('PGC') && !book.isGeneral) {
        return {
          allowed: false,
          reason: `"${book.title}" belongs exclusively to the UCP University collection and cannot be issued to PGC Second Year Students.`,
        };
      }
      if (book.collegeClass === 'First Year') {
        return {
          allowed: false,
          reason: `"${book.title}" is designated for PGC First Year Students. PGC Second Year Students may borrow Second Year or General Academic books.`,
        };
      }
      return { allowed: true };
    }

    // UCP Students
    if (book.isFacultyReference && !book.isGeneral && !book.isResearchReference) {
      return {
        allowed: false,
        reason: `"${book.title}" is restricted to the Faculty Reference Collection.`,
      };
    }
    if (!book.institutionCodes.includes('UCP') && !book.isGeneral) {
      return {
        allowed: false,
        reason: `"${book.title}" belongs exclusively to the PGC College Library collection and cannot be issued to UCP Students.`,
      };
    }
    return { allowed: true };
  }

  getPermittedCatalogForUser(userId: number): BookWithAvailability[] {
    const user = this.getUserById(userId);
    const catalog = this.getBooksWithAvailability(false);
    if (!user) return catalog;
    return catalog.filter((book) => this.canMemberAccessBook(user, book).allowed);
  }

  private setBookCollectionLinks(
    bookId: number,
    institutionCodes: InstitutionCode[],
    programmeIds: string[]
  ): void {
    const insts = this.data.institutions ?? [];
    const validInstCodes: InstitutionCode[] =
      institutionCodes.length > 0 ? Array.from(new Set(institutionCodes)) : ['UCP'];

    this.data.bookInstitutions = (this.data.bookInstitutions ?? []).filter((bi) => bi.bookId !== bookId);
    for (const code of validInstCodes) {
      const inst = insts.find((i) => i.code === code);
      if (inst) {
        this.data.bookInstitutions.push({ bookId, institutionId: inst.id });
      }
    }

    const validProgs = new Set((this.data.academicProgrammes ?? []).map((p) => p.id));
    this.data.bookProgrammes = (this.data.bookProgrammes ?? []).filter((bp) => bp.bookId !== bookId);
    for (const pid of Array.from(new Set(programmeIds))) {
      if (validProgs.has(pid)) {
        this.data.bookProgrammes.push({ bookId, programmeId: pid });
      }
    }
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
      subject?: string;
      category: string;
      callNumber: string;
      shelfLocation?: string;
      language?: string;
      collegeClass?: CollegeClass | null;
      degreeType?: DegreeType | null;
      isGeneral?: boolean;
      isFacultyReference?: boolean;
      isResearchReference?: boolean;
      institutionCodes?: InstitutionCode[];
      programmeIds?: string[];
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

    const collegeClass: CollegeClass | null =
      payload.collegeClass === 'First Year' || payload.collegeClass === 'Second Year'
        ? payload.collegeClass
        : null;
    const degreeType: DegreeType | null =
      payload.degreeType === 'Undergraduate' || payload.degreeType === 'Associate Degree'
        ? payload.degreeType
        : null;

    const instCodes: InstitutionCode[] =
      Array.isArray(payload.institutionCodes) && payload.institutionCodes.length > 0
        ? payload.institutionCodes.filter((c): c is InstitutionCode => c === 'UCP' || c === 'PGC')
        : collegeClass
          ? ['PGC']
          : ['UCP'];

    const book: Book = {
      id: this.data.seq.book,
      isbn13: payload.isbn13.trim(),
      title: payload.title.trim(),
      authors: payload.authors.trim(),
      publisher: payload.publisher.trim(),
      publicationYear: Number(payload.publicationYear) || new Date().getFullYear(),
      edition: payload.edition.trim() || '1st Edition',
      subject: payload.subject?.trim() || payload.category.trim(),
      category: payload.category.trim(),
      callNumber: payload.callNumber.trim(),
      shelfLocation: shelfLoc,
      language: payload.language?.trim() || 'English',
      collegeClass,
      degreeType,
      isGeneral: Boolean(payload.isGeneral),
      isFacultyReference: Boolean(payload.isFacultyReference),
      isResearchReference: Boolean(payload.isResearchReference),
      replacementCostPaisa: Number.isSafeInteger(rawCost) && rawCost >= 100 ? rawCost : 350000,
      currency: 'PKR',
      summary: payload.summary.trim(),
      archived: false,
      createdAt: new Date().toISOString(),
    };
    this.data.books.unshift(book);
    this.setBookCollectionLinks(book.id, instCodes, payload.programmeIds ?? []);

    const copyCount = Math.max(1, Math.min(20, Number(payload.initialCopies) || 1));
    const defaultBranch =
      collegeClass === 'First Year'
        ? 'PGC College Library – First Year Wing'
        : collegeClass === 'Second Year'
          ? 'PGC College Library – Second Year Wing'
          : this.data.settings.defaultBranch;
    const barcodePrefix = instCodes.includes('PGC') && !instCodes.includes('UCP') ? 'PGC-BWP' : 'UCP-BWP';

    for (let i = 0; i < copyCount; i++) {
      this.data.seq.copy += 1;
      this.data.copies.push({
        id: this.data.seq.copy,
        bookId: book.id,
        barcode: `${barcodePrefix}-${1000 + this.data.seq.copy}`,
        branch: payload.branch || defaultBranch,
        shelfLocation: shelfLoc,
        condition: 'New',
        status: 'Available',
        acquiredOn: new Date().toISOString().slice(0, 10),
      });
    }

    this.logAudit(
      actor,
      'BOOK_CREATED',
      'BOOK',
      `Cataloged "${book.title}" (${instCodes.join('/')}${collegeClass ? ` · ${collegeClass}` : ''}, ISBN ${book.isbn13}) with ${copyCount} copy(ies).`
    );
    this.save();
    return this.getBooksWithAvailability(true).find((b) => b.id === book.id)!;
  }

  updateBook(
    actorId: number,
    bookId: number,
    updates: Partial<Book> & { institutionCodes?: InstitutionCode[]; programmeIds?: string[] }
  ): BookWithAvailability {
    const actor = this.getStoredUser(actorId);
    const book = this.data.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Book record not found.');
    if (updates.isbn13 && updates.isbn13 !== book.isbn13 && this.data.books.some((b) => b.isbn13 === updates.isbn13)) {
      throw new Error('Another book already uses that ISBN.');
    }
    const nextCost =
      typeof updates.replacementCostPaisa === 'number'
        ? Math.max(100, Math.trunc(updates.replacementCostPaisa))
        : book.replacementCostPaisa;

    Object.assign(book, {
      title: updates.title ?? book.title,
      authors: updates.authors ?? book.authors,
      publisher: updates.publisher ?? book.publisher,
      publicationYear: updates.publicationYear ?? book.publicationYear,
      edition: updates.edition ?? book.edition,
      subject: updates.subject ?? book.subject ?? book.category,
      category: updates.category ?? book.category,
      callNumber: updates.callNumber ?? book.callNumber,
      shelfLocation: updates.shelfLocation ?? book.shelfLocation,
      collegeClass: updates.collegeClass !== undefined ? updates.collegeClass : book.collegeClass,
      degreeType: updates.degreeType !== undefined ? updates.degreeType : book.degreeType,
      isGeneral: typeof updates.isGeneral === 'boolean' ? updates.isGeneral : book.isGeneral,
      isFacultyReference:
        typeof updates.isFacultyReference === 'boolean' ? updates.isFacultyReference : book.isFacultyReference,
      isResearchReference:
        typeof updates.isResearchReference === 'boolean' ? updates.isResearchReference : book.isResearchReference,
      replacementCostPaisa: nextCost,
      currency: 'PKR',
      summary: updates.summary ?? book.summary,
      archived: typeof updates.archived === 'boolean' ? updates.archived : book.archived,
    });

    if (updates.institutionCodes || updates.programmeIds) {
      const currentLinks = this.getBookLinks(book.id);
      this.setBookCollectionLinks(
        book.id,
        updates.institutionCodes ?? currentLinks.institutionCodes,
        updates.programmeIds ?? currentLinks.programmeIds
      );
    }

    this.logAudit(actor, 'BOOK_UPDATED', 'BOOK', `Updated catalog record & collection links for "${book.title}".`);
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
    const links = this.getBookLinks(book.id);
    const prefix = links.institutionCodes.includes('PGC') && !links.institutionCodes.includes('UCP') ? 'PGC-BWP' : 'UCP-BWP';
    const barcode = payload.barcode?.trim() || `${prefix}-${1000 + this.data.seq.copy}`;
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

  private buildAcademicProfile(
    category: MemberCategory,
    input: {
      institution?: InstitutionCode;
      campus?: string;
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
    campus: string;
    department: string;
    degreeType?: DegreeType;
    programme?: string;
    programmeId?: string;
    semester?: string;
    academicYear?: string;
    collegeClass?: CollegeClass;
    subjectGroup?: string;
    designation?: string;
    employeeId?: string;
  } {
    const config = this.getAcademicConfig();

    if (category === 'UCP Students') {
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
        campus: input.campus?.trim() || 'Bahawalpur Campus',
        department: matchingProg.department,
        degreeType,
        programme: matchingProg.name,
        programmeId: matchingProg.id,
        semester,
        academicYear: year && config.ucpAcademicYears.includes(year) ? year : undefined,
      };
    }

    if (category === 'PGC First Year Students' || category === 'PGC Second Year Students') {
      const expectedClass: CollegeClass =
        category === 'PGC Second Year Students' ? 'Second Year' : 'First Year';
      const collegeClass: CollegeClass =
        input.collegeClass === 'First Year' || input.collegeClass === 'Second Year'
          ? input.collegeClass
          : expectedClass;
      if (collegeClass !== expectedClass) {
        throw new Error(`Selected member category "${category}" requires class "${expectedClass}".`);
      }
      const academicYear = input.academicYear?.trim() || config.pgcAcademicYears[0] || '2025-2026';
      if (!config.pgcAcademicYears.includes(academicYear)) {
        throw new Error('Please select a valid configured PGC academic year.');
      }
      const subjectGroup = input.subjectGroup?.trim() || '';
      if (!subjectGroup || !config.pgcSubjectGroups.includes(subjectGroup)) {
        throw new Error('Please select a valid configured PGC subject group.');
      }
      return {
        institution: 'PGC',
        campus: input.campus?.trim() || 'Punjab College Bahawalpur Campus',
        department: input.department?.trim() || mapSubjectGroupToDepartment(subjectGroup),
        collegeClass,
        academicYear,
        subjectGroup,
      };
    }

    // Faculty and Administrative / Authorized Staff (strictly separated)
    const institution = mapCategoryToInstitution(category);
    const department = input.department?.trim() || '';
    const designation = input.designation?.trim() || '';
    const employeeId = input.employeeId?.trim() || '';
    if (!department) throw new Error('Department is required for faculty and staff accounts.');
    if (!designation) throw new Error('Designation is required for faculty and staff accounts.');
    if (!employeeId) throw new Error('Employee ID is required for faculty and staff accounts.');

    return {
      institution,
      campus: input.campus?.trim() || (institution === 'PGC' ? 'Punjab College Bahawalpur Campus' : 'Bahawalpur Campus'),
      department,
      designation,
      employeeId,
    };
  }

  getMembers(): UserRecord[] {
    return this.data.users.map((u) => this.toPublicUser(u));
  }

  createMember(
    actorId: number,
    payload: {
      universityCode: string;
      registrationNumber: string;
      username: string;
      fullName: string;
      email: string;
      memberCategory: MemberCategory | string;
      systemRole?: Role;
      department: string;
      phone: string;
      cardExpiresOn?: string;
      password?: string;
      institution?: InstitutionCode;
      campus?: string;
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
    const memberCategory = normalizeMemberCategory(String(payload.memberCategory), payload.collegeClass);
    const derivedRole = mapCategoryToDefaultRole(memberCategory);
    const requestedRole = payload.systemRole ? normalizeRole(payload.systemRole) : derivedRole;

    if (actor.role !== 'Admin' && requestedRole === 'Admin') {
      throw new Error('Only System Administrators can provision Administrator role accounts.');
    }

    const resolvedReg =
      payload.registrationNumber?.trim() || payload.employeeId?.trim() || '';
    if (!resolvedReg) {
      throw new Error('Registration Number or Employee ID is required.');
    }

    this.data.seq.user += 1;
    const autoCodePrefix =
      memberCategory === 'UCP Students'
        ? 'UCP-STU'
        : memberCategory === 'PGC First Year Students' || memberCategory === 'PGC Second Year Students'
          ? 'COL-STU'
          : memberCategory === 'UCP Faculty Members'
            ? 'UCP-FAC'
            : memberCategory === 'PGC Faculty Members'
              ? 'COL-FAC'
              : memberCategory === 'PGC Administrative Staff'
                ? 'COL-ADM'
                : 'UCP-ADM';
    const universityCode =
      payload.universityCode?.trim() || `${autoCodePrefix}-${String(400 + this.data.seq.user)}`;

    if (
      this.data.users.some(
        (u) =>
          u.username.toLowerCase() === payload.username.trim().toLowerCase() ||
          u.email.toLowerCase() === payload.email.trim().toLowerCase() ||
          u.universityCode.toLowerCase() === universityCode.toLowerCase() ||
          u.registrationNumber.toLowerCase() === resolvedReg.toLowerCase()
      )
    ) {
      this.data.seq.user -= 1;
      throw new Error('Username, email, member ID, or registration number is already registered.');
    }

    let academicProfile: ReturnType<LibraryDatabase['buildAcademicProfile']>;
    try {
      academicProfile = this.buildAcademicProfile(memberCategory, {
        institution: payload.institution,
        campus: payload.campus,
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
    } catch (err) {
      this.data.seq.user -= 1;
      throw err;
    }

    const newUser: StoredUser = {
      id: this.data.seq.user,
      universityCode,
      registrationNumber: resolvedReg,
      username: payload.username.trim(),
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      role: requestedRole,
      memberCategory,
      status: 'Active',
      department: academicProfile.department,
      institution: academicProfile.institution,
      campus: academicProfile.campus,
      degreeType: academicProfile.degreeType,
      programme: academicProfile.programme,
      programmeId: academicProfile.programmeId,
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
    this.syncUserAcademicProfile(newUser);
    this.logAudit(
      actor,
      'MEMBER_CREATED',
      'USER',
      `Registered ${newUser.memberCategory} (Role: ${newUser.role}): ${newUser.fullName} (${newUser.registrationNumber}).`
    );
    this.save();
    return this.toPublicUser(newUser);
  }

  updateMemberAcademicProfile(
    actorId: number,
    memberId: number,
    payload: {
      fullName?: string;
      email?: string;
      phone?: string;
      memberCategory?: MemberCategory | string;
      role?: Role;
      department?: string;
      campus?: string;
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
    const user = this.data.users.find((u) => u.id === memberId);
    if (!user) throw new Error('Member not found.');

    const nextCategory = payload.memberCategory
      ? normalizeMemberCategory(String(payload.memberCategory), payload.collegeClass ?? user.collegeClass)
      : user.memberCategory;

    if (payload.role && payload.role !== user.role) {
      if (actor.role !== 'Admin') {
        throw new Error('Only System Administrators can modify user system roles.');
      }
      if (user.id === actor.id && payload.role !== 'Admin') {
        throw new Error('You cannot downgrade your own Administrator role.');
      }
      user.role = normalizeRole(payload.role);
    }

    const nextProfile = this.buildAcademicProfile(nextCategory, {
      institution: mapCategoryToInstitution(nextCategory),
      campus: payload.campus ?? user.campus,
      department: payload.department ?? user.department,
      degreeType: payload.degreeType ?? user.degreeType,
      programme: payload.programme ?? user.programme,
      semester: payload.semester ?? user.semester,
      academicYear: payload.academicYear ?? user.academicYear,
      collegeClass: payload.collegeClass ?? user.collegeClass,
      subjectGroup: payload.subjectGroup ?? user.subjectGroup,
      designation: payload.designation ?? user.designation,
      employeeId: payload.employeeId ?? user.employeeId ?? user.registrationNumber,
    });

    if (payload.fullName?.trim()) user.fullName = payload.fullName.trim();
    if (payload.email?.trim()) user.email = payload.email.trim();
    if (payload.phone?.trim()) user.phone = payload.phone.trim();

    user.memberCategory = nextCategory;
    user.institution = nextProfile.institution;
    user.campus = nextProfile.campus;
    user.department = nextProfile.department;
    user.degreeType = nextProfile.degreeType;
    user.programme = nextProfile.programme;
    user.programmeId = nextProfile.programmeId;
    user.semester = nextProfile.semester;
    user.academicYear = nextProfile.academicYear;
    user.collegeClass = nextProfile.collegeClass;
    user.subjectGroup = nextProfile.subjectGroup;
    user.designation = nextProfile.designation;
    user.employeeId = nextProfile.employeeId;

    this.syncUserAcademicProfile(user);
    this.logAudit(
      actor,
      'MEMBER_ACADEMIC_UPDATED',
      'USER',
      `Updated academic & institutional record for ${user.fullName} (${user.memberCategory}).`
    );
    this.save();
    return this.toPublicUser(user);
  }

  signupMember(payload: {
    accountType?:
      | MemberCategory
      | 'UCP Student'
      | 'PGC Student'
      | 'Faculty'
      | 'Staff';
    institution?: InstitutionCode;
    campus?: string;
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

    const rawType = String(payload.accountType || '');
    if (rawType === 'UCP Students' || rawType === 'UCP Student') {
      memberCategory = 'UCP Students';
      role = 'Student';
    } else if (rawType === 'PGC First Year Students') {
      memberCategory = 'PGC First Year Students';
      role = 'Student';
    } else if (rawType === 'PGC Second Year Students') {
      memberCategory = 'PGC Second Year Students';
      role = 'Student';
    } else if (rawType === 'PGC Student') {
      memberCategory = payload.collegeClass === 'Second Year' ? 'PGC Second Year Students' : 'PGC First Year Students';
      role = 'Student';
    } else if (rawType === 'UCP Faculty Members') {
      memberCategory = 'UCP Faculty Members';
      role = 'Faculty';
    } else if (rawType === 'PGC Faculty Members') {
      memberCategory = 'PGC Faculty Members';
      role = 'Faculty';
    } else if (rawType === 'Faculty') {
      memberCategory = payload.institution === 'PGC' ? 'PGC Faculty Members' : 'UCP Faculty Members';
      role = 'Faculty';
    } else if (rawType === 'UCP Administrative Staff' || rawType === 'Staff') {
      memberCategory = 'UCP Administrative Staff';
      role = 'Librarian';
      status = 'Suspended';
    } else if (rawType === 'UCP Other Authorized Staff') {
      memberCategory = 'UCP Other Authorized Staff';
      role = 'Librarian';
      status = 'Suspended';
    } else if (rawType === 'PGC Administrative Staff') {
      memberCategory = 'PGC Administrative Staff';
      role = 'Librarian';
      status = 'Suspended';
    } else {
      throw new Error('Invalid account registration category.');
    }

    const isStaffOrFaculty = role === 'Faculty' || role === 'Librarian';
    const regNumber = isStaffOrFaculty
      ? payload.employeeId?.trim() || payload.registrationNumber?.trim() || ''
      : payload.registrationNumber?.trim() || '';

    if (!regNumber) {
      throw new Error(isStaffOrFaculty ? 'Employee ID is required.' : 'Registration number is required.');
    }

    const academicProfile = this.buildAcademicProfile(memberCategory, {
      institution: payload.institution,
      campus: payload.campus,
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
      memberCategory === 'UCP Students'
        ? 'UCP-STU'
        : memberCategory.startsWith('PGC First') || memberCategory.startsWith('PGC Second')
          ? 'COL-STU'
          : memberCategory === 'UCP Faculty Members'
            ? 'UCP-FAC'
            : memberCategory === 'PGC Faculty Members'
              ? 'COL-FAC'
              : memberCategory === 'PGC Administrative Staff'
                ? 'COL-ADM'
                : 'UCP-ADM';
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
      campus: academicProfile.campus,
      degreeType: academicProfile.degreeType,
      programme: academicProfile.programme,
      programmeId: academicProfile.programmeId,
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
    this.syncUserAcademicProfile(newUser);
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
        const links = book ? this.getBookLinks(book.id) : { institutionCodes: ['UCP'] as InstitutionCode[] };
        const dueMs = new Date(loan.dueAt).getTime();
        const compareMs = loan.returnedAt ? new Date(loan.returnedAt).getTime() : now;
        const overdueDays = compareMs > dueMs ? Math.floor((compareMs - dueMs) / 86400000) : 0;
        const isOverdue = !loan.returnedAt && overdueDays > 0;
        return {
          ...loan,
          status: isOverdue ? 'Overdue' : loan.status,
          bookTitle: book?.title ?? 'Unknown Book',
          bookCallNumber: book?.callNumber ?? '',
          bookInstitutionCodes: links.institutionCodes,
          bookCollegeClass: book?.collegeClass ?? null,
          barcode: copy?.barcode ?? '',
          memberName: member?.fullName ?? 'Unknown Member',
          memberCode: member?.universityCode ?? '',
          registrationNumber: member?.registrationNumber ?? '',
          memberCategory: member?.memberCategory ?? 'UCP Students',
          memberInstitution: member?.institution ?? 'UCP',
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

    const bookWithAvail = this.getBooksWithAvailability(true).find((b) => b.id === copy.bookId);
    if (!bookWithAvail) throw new Error('Bibliographic record not found.');

    // Enforce institution / class / faculty collection policy
    const accessCheck = this.canMemberAccessBook(this.toPublicUser(member), bookWithAvail);
    if (!accessCheck.allowed) {
      throw new Error(accessCheck.reason || 'Book collection access restricted for this member category.');
    }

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

    this.logAudit(
      actor,
      'LOAN_ISSUED',
      'LOAN',
      `Issued ${copy.barcode} ("${bookWithAvail.title}") to ${member.fullName} (${member.memberCategory}); due ${dueAt.toISOString().slice(0, 10)}.`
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
          memberInstitution: member?.institution ?? 'UCP',
          assignedBarcode: copy?.barcode ?? null,
        };
      })
      .sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
  }

  createReservation(actorId: number, bookId: number, memberId?: number): EnrichedReservation {
    const actor = this.getStoredUser(actorId);
    const targetMemberId = (actor.role === 'Admin' || actor.role === 'Librarian') && memberId ? memberId : actor.id;
    const targetMember = this.getStoredUser(targetMemberId);
    const bookWithAvail = this.getBooksWithAvailability(false).find((b) => b.id === bookId);
    if (!bookWithAvail) throw new Error('Book not found.');

    const accessCheck = this.canMemberAccessBook(this.toPublicUser(targetMember), bookWithAvail);
    if (!accessCheck.allowed) {
      throw new Error(accessCheck.reason || 'Book collection access restricted for this member category.');
    }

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
      `Placed hold on "${bookWithAvail.title}" for ${targetMember.fullName} (${reservation.status}).`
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
          memberInstitution: member?.institution ?? 'UCP',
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

  private computeInstitutionAnalytics(): InstitutionAnalytics {
    const activeMembers = this.data.users.filter((u) => u.status !== 'Archived');
    const ucpMembers = activeMembers.filter((u) => u.institution === 'UCP').length;
    const pgcMembers = activeMembers.filter((u) => u.institution === 'PGC').length;

    const books = this.getBooksWithAvailability(false);
    const ucpBooks = books.filter((b) => b.institutionCodes.includes('UCP'));
    const pgcBooks = books.filter((b) => b.institutionCodes.includes('PGC'));
    const firstYearBooks = books.filter((b) => b.collegeClass === 'First Year');
    const secondYearBooks = books.filter((b) => b.collegeClass === 'Second Year');

    const enrichedLoans = this.getEnrichedLoans();
    const ucpLoans = enrichedLoans.filter((l) => l.memberInstitution === 'UCP');
    const pgcLoans = enrichedLoans.filter((l) => l.memberInstitution === 'PGC');

    const fines = this.getEnrichedFines();
    const ucpFineCollectionPaisa = fines
      .filter((f) => f.memberInstitution === 'UCP')
      .reduce((sum, f) => sum + f.paidPaisa, 0);
    const pgcFineCollectionPaisa = fines
      .filter((f) => f.memberInstitution === 'PGC')
      .reduce((sum, f) => sum + f.paidPaisa, 0);

    return {
      ucpMembers,
      pgcMembers,
      ucpBooksTitles: ucpBooks.length,
      ucpBooksCopies: ucpBooks.reduce((s, b) => s + b.totalCopies, 0),
      pgcBooksTitles: pgcBooks.length,
      pgcBooksCopies: pgcBooks.reduce((s, b) => s + b.totalCopies, 0),
      firstYearTitles: firstYearBooks.length,
      firstYearCopies: firstYearBooks.reduce((s, b) => s + b.totalCopies, 0),
      firstYearAvailable: firstYearBooks.reduce((s, b) => s + b.availableCopies, 0),
      secondYearTitles: secondYearBooks.length,
      secondYearCopies: secondYearBooks.reduce((s, b) => s + b.totalCopies, 0),
      secondYearAvailable: secondYearBooks.reduce((s, b) => s + b.availableCopies, 0),
      ucpActiveLoans: ucpLoans.filter((l) => !l.returnedAt).length,
      ucpTotalLoans: ucpLoans.length,
      pgcActiveLoans: pgcLoans.filter((l) => !l.returnedAt).length,
      pgcTotalLoans: pgcLoans.length,
      ucpFineCollectionPaisa,
      pgcFineCollectionPaisa,
    };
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
    const ucpStudents = activeMembers.filter((u) => u.memberCategory === 'UCP Students');
    const pgcStudents = activeMembers.filter(
      (u) => u.memberCategory === 'PGC First Year Students' || u.memberCategory === 'PGC Second Year Students'
    );
    const facultyAndStaff = activeMembers.filter(
      (u) => u.role === 'Admin' || u.role === 'Librarian' || u.role === 'Faculty'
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
      const cls = s.collegeClass || (s.memberCategory === 'PGC Second Year Students' ? 'Second Year' : 'First Year');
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
      institutionAnalytics: this.computeInstitutionAnalytics(),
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
      const normalizedRole = normalizeRole(incoming.role);
      const existing = this.data.policies.find((p) => p.role === normalizedRole);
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
    this.logAudit(actor, 'SETTINGS_UPDATED', 'LIBRARY_SETTINGS', 'Updated UCP–PGC Library Services Portal configuration.');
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
    const cleanProgrammes = deduplicateProgrammes(
      (nextConfig.ucpProgrammes || []).filter((p) => p.name?.trim() && p.department?.trim())
    );
    const cleanSemesters = Array.from(new Set((nextConfig.ucpSemesters || []).map((s) => s.trim()).filter(Boolean)));
    const cleanUcpYears = Array.from(new Set((nextConfig.ucpAcademicYears || []).map((s) => s.trim()).filter(Boolean)));
    const cleanPgcYears = Array.from(new Set((nextConfig.pgcAcademicYears || []).map((s) => s.trim()).filter(Boolean)));
    const cleanPgcGroups = Array.from(new Set((nextConfig.pgcSubjectGroups || []).map((s) => s.trim()).filter(Boolean)));

    if (cleanProgrammes.length === 0 || cleanSemesters.length === 0 || cleanPgcYears.length === 0 || cleanPgcGroups.length === 0) {
      throw new Error('Programmes, UCP semesters, PGC academic years, and PGC subject groups must each have at least one option.');
    }

    this.data.academicProgrammes = cleanProgrammes;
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
      'Updated configurable UCP programmes, semesters, and PGC academic cohorts.'
    );
    this.save();
    return this.data.academicConfig;
  }

  getInstitutionDirectory(): InstitutionDirectoryPayload {
    return {
      institutions: this.data.institutions ?? [],
      memberCategories: this.data.memberCategories ?? [],
      departments: this.data.departments ?? [],
      collegeClasses: this.data.collegeClasses ?? [],
      programmes: this.data.academicProgrammes ?? [],
    };
  }

  addDepartment(actorId: number, payload: { name: string; institutionCode: InstitutionCode }): DepartmentRecord {
    const actor = this.getStoredUser(actorId);
    const name = payload.name.trim();
    if (!name) throw new Error('Department name is required.');
    const instCode: InstitutionCode = payload.institutionCode === 'PGC' ? 'PGC' : 'UCP';
    const exists = (this.data.departments ?? []).some(
      (d) => d.name.toLowerCase() === name.toLowerCase() && d.institutionCode === instCode
    );
    if (exists) {
      throw new Error(`Department "${name}" already exists under ${instCode}.`);
    }
    this.data.seq.department = (this.data.seq.department ?? 25) + 1;
    const rec: DepartmentRecord = {
      id: this.data.seq.department,
      code: `${instCode}-${name.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, 'X')}-${this.data.seq.department}`,
      name,
      institutionCode: instCode,
    };
    this.data.departments!.push(rec);
    this.logAudit(actor, 'DEPARTMENT_ADDED', 'DEPARTMENT', `Added ${instCode} department "${name}".`);
    this.save();
    return rec;
  }

  getPatronLoanHistoryTitles(memberId: number): string[] {
    const bookIds = new Set(this.data.loans.filter((l) => l.memberId === memberId).map((l) => l.bookId));
    return this.data.books.filter((b) => bookIds.has(b.id)).map((b) => `${b.title} (${b.category})`);
  }

  getAdminOverview(): AdminOverviewPayload {
    const roles: Role[] = ['Admin', 'Librarian', 'Faculty', 'Student'];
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
      institutionAnalytics: this.computeInstitutionAnalytics(),
    };
  }
}

export const db = new LibraryDatabase();
