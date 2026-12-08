export type Role = 'Admin' | 'Librarian' | 'Faculty' | 'Student';

export type MemberCategory =
  | 'UCP Students'
  | 'UCP Faculty Members'
  | 'UCP Administrative Staff'
  | 'UCP Other Authorized Staff'
  | 'PGC First Year Students'
  | 'PGC Second Year Students'
  | 'PGC Faculty Members'
  | 'PGC Administrative Staff';

export type AccountStatus = 'Active' | 'Suspended' | 'Archived';
export type CopyCondition = 'New' | 'Good' | 'Fair' | 'Damaged';
export type CopyStatus = 'Available' | 'Loaned' | 'Reserved' | 'Maintenance' | 'Lost';
export type LoanStatus = 'Active' | 'Returned' | 'Overdue' | 'Lost';
export type ReservationStatus = 'Queued' | 'ReadyForPickup' | 'Fulfilled' | 'Cancelled' | 'Expired';
export type FineReason = 'Overdue' | 'LostBook' | 'DamagedCopy';
export type FineStatus = 'Unpaid' | 'Partial' | 'Paid' | 'Waived';
export type PaymentMethod = 'Cash' | 'Card' | 'CampusWallet' | 'Waiver';
export type CurrencyCode = 'PKR';
export type InstitutionCode = 'UCP' | 'PGC';
export type DegreeType = 'Undergraduate' | 'Associate Degree';
export type CollegeClass = 'First Year' | 'Second Year';

export interface InstitutionRecord {
  id: number;
  code: InstitutionCode;
  name: string;
  campusName: string;
  shortLabel: string;
  active: boolean;
  createdAt: string;
}

export interface MemberCategoryRecord {
  id: number;
  code: string;
  name: MemberCategory;
  institutionCode: InstitutionCode;
  defaultRole: Role;
  sortOrder: number;
}

export interface DepartmentRecord {
  id: number;
  code: string;
  name: string;
  institutionCode: InstitutionCode;
}

export interface CollegeClassRecord {
  id: number;
  name: CollegeClass;
  institutionCode: 'PGC';
  sortOrder: number;
}

export interface UcpProgrammeConfig {
  id: string;
  name: string;
  degreeType: DegreeType;
  department: string;
  departmentId?: number;
  requiresAcademicYear: boolean;
}

export interface AcademicProfileRecord {
  userId: number;
  institutionId: number;
  memberCategoryId: number;
  departmentId: number;
  programmeId: string | null;
  collegeClassId: number | null;
  degreeType?: DegreeType;
  semester?: string;
  academicYear?: string;
  subjectGroup?: string;
  campus?: string;
  designation?: string;
  employeeId?: string;
}

export interface BookInstitutionLink {
  bookId: number;
  institutionId: number;
}

export interface BookProgrammeLink {
  bookId: number;
  programmeId: string;
}

export interface AcademicConfig {
  ucpProgrammes: UcpProgrammeConfig[];
  ucpSemesters: string[];
  ucpAcademicYears: string[];
  pgcClasses: CollegeClass[];
  pgcAcademicYears: string[];
  pgcSubjectGroups: string[];
}

export interface UserRecord {
  id: number;
  universityCode: string;
  registrationNumber: string;
  username: string;
  fullName: string;
  email: string;
  role: Role;
  memberCategory: MemberCategory;
  status: AccountStatus;
  department: string;
  institution: InstitutionCode;
  campus?: string;
  degreeType?: DegreeType;
  programme?: string;
  programmeId?: string;
  semester?: string;
  academicYear?: string;
  collegeClass?: CollegeClass;
  subjectGroup?: string;
  designation?: string;
  employeeId?: string;
  cardNumber: string;
  cardExpiresOn: string;
  phone: string;
  activeLoansCount?: number;
  createdAt: string;
}

export interface Book {
  id: number;
  isbn13: string;
  title: string;
  authors: string;
  publisher: string;
  publicationYear: number;
  edition: string;
  subject?: string;
  category: string;
  callNumber: string;
  shelfLocation: string;
  language: string;
  collegeClass?: CollegeClass | null;
  degreeType?: DegreeType | null;
  isGeneral?: boolean;
  isFacultyReference?: boolean;
  isResearchReference?: boolean;
  replacementCostPaisa: number;
  currency: CurrencyCode;
  summary: string;
  archived: boolean;
  createdAt: string;
}

export interface BookCopy {
  id: number;
  bookId: number;
  barcode: string;
  branch: string;
  shelfLocation: string;
  condition: CopyCondition;
  status: CopyStatus;
  acquiredOn: string;
}

export interface BookWithAvailability extends Book {
  totalCopies: number;
  availableCopies: number;
  loanedCopies: number;
  reservedCopies: number;
  copies: BookCopy[];
  institutionCodes: InstitutionCode[];
  programmeIds: string[];
  programmeNames: string[];
}

export interface Loan {
  id: number;
  copyId: number;
  bookId: number;
  memberId: number;
  issuedByUserId: number;
  returnedToUserId: number | null;
  issuedAt: string;
  dueAt: string;
  returnedAt: string | null;
  renewalCount: number;
  status: LoanStatus;
}

export interface EnrichedLoan extends Loan {
  bookTitle: string;
  bookCallNumber: string;
  bookInstitutionCodes: InstitutionCode[];
  bookCollegeClass?: CollegeClass | null;
  barcode: string;
  memberName: string;
  memberCode: string;
  registrationNumber: string;
  memberCategory: MemberCategory;
  memberInstitution: InstitutionCode;
  memberRole: Role;
  isOverdue: boolean;
  overdueDays: number;
}

export interface Reservation {
  id: number;
  bookId: number;
  memberId: number;
  assignedCopyId: number | null;
  requestedAt: string;
  expiresAt: string | null;
  status: ReservationStatus;
}

export interface EnrichedReservation extends Reservation {
  bookTitle: string;
  bookCallNumber: string;
  memberName: string;
  memberCode: string;
  memberInstitution: InstitutionCode;
  assignedBarcode: string | null;
}

export interface Fine {
  id: number;
  loanId: number;
  memberId: number;
  reason: FineReason;
  assessedPaisa: number;
  paidPaisa: number;
  waivedPaisa: number;
  currency: CurrencyCode;
  dailyRatePaisaApplied?: number;
  status: FineStatus;
  assessedAt: string;
}

export interface PaymentTransaction {
  id: number;
  fineId: number;
  memberId: number;
  processedByUserId: number;
  amountPaisa: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  receiptNumber: string;
  paidAt: string;
}

export interface EnrichedFine extends Fine {
  balancePaisa: number;
  memberName: string;
  memberCode: string;
  memberInstitution: InstitutionCode;
  bookTitle: string;
  barcode: string;
  payments: (PaymentTransaction & { processedByName: string })[];
}

export interface LendingPolicy {
  role: Role;
  categoryLabel: string;
  maxActiveLoans: number;
  loanDurationDays: number;
  maxRenewals: number;
  gracePeriodDays: number;
  dailyFinePaisa: number;
  maxUnpaidFinePaisa: number;
  currency: CurrencyCode;
}

export interface LibrarySettings {
  institutionName: string;
  campusName: string;
  libraryName: string;
  defaultBranch: string;
  branches: string[];
  holdExpiryDays: number;
  allowSelfRenewal: boolean;
  emailAlertsEnabled: boolean;
  currencyCode: CurrencyCode;
  currencySymbol: 'Rs.';
}

export interface LegacyFinancialArchiveEntry {
  recordType: 'fine' | 'payment' | 'bookCost';
  originalId: number;
  linkedLoanId?: number;
  linkedMemberId?: number;
  linkedFineId?: number;
  originalCurrencyUnit: string;
  originalMinorUnits: number;
  migrationNote: string;
  archivedAt: string;
}

export interface CurrencyMigrationRecord {
  fromSchemaVersion: number;
  toSchemaVersion: number;
  targetCurrency: CurrencyCode;
  policyApplied: string;
  archivedRecordCount: number;
  migratedAt: string;
}

export interface AuditEvent {
  id: number;
  actorName: string;
  actorRole: Role;
  eventType: string;
  targetEntity: string;
  summary: string;
  createdAt: string;
}

export interface InstitutionAnalytics {
  ucpMembers: number;
  pgcMembers: number;
  ucpBooksTitles: number;
  ucpBooksCopies: number;
  pgcBooksTitles: number;
  pgcBooksCopies: number;
  firstYearTitles: number;
  firstYearCopies: number;
  firstYearAvailable: number;
  secondYearTitles: number;
  secondYearCopies: number;
  secondYearAvailable: number;
  ucpActiveLoans: number;
  ucpTotalLoans: number;
  pgcActiveLoans: number;
  pgcTotalLoans: number;
  ucpFineCollectionPaisa: number;
  pgcFineCollectionPaisa: number;
}

export interface DashboardPayload {
  kpis: {
    totalBookTitles: number;
    totalPhysicalCopies: number;
    availableCopies: number;
    issuedBooks: number;
    registeredMembers: number;
    activeLoans: number;
    overdueBooks: number;
    fineCollectionPaisa: number;
    outstandingFinesPaisa: number;
  };
  monthlyCirculationSeries: { label: string; issued: number; returned: number }[];
  categoryBreakdown: { category: string; titles: number; copies: number; available: number }[];
  popularBooks: {
    bookId: number;
    title: string;
    authors: string;
    category: string;
    loanCount: number;
    availableCopies: number;
    totalCopies: number;
  }[];
  recentlyIssued: EnrichedLoan[];
  recentlyReturned: EnrichedLoan[];
  overdueSummary: EnrichedLoan[];
  recentActivities: AuditEvent[];
  academicSummary?: {
    ucpStudentsTotal: number;
    pgcStudentsTotal: number;
    facultyAndStaffTotal: number;
    ucpByProgramme: { programme: string; degreeType: string; count: number }[];
    ucpBySemester: { semester: string; count: number }[];
    pgcByCohort: { collegeClass: string; subjectGroup: string; academicYear: string; count: number }[];
  };
  institutionAnalytics?: InstitutionAnalytics;
}

export interface ReportsPayload {
  summary: {
    totalLoansInRange: number;
    returnedOnTimeRate: number;
    totalFineAssessedPaisa: number;
    totalFineCollectedPaisa: number;
    totalFineOutstandingPaisa: number;
    activeReservations: number;
  };
  departmentStats: { department: string; memberCount: number; activeLoans: number; totalLoans: number }[];
  overdueAging: { bucket: string; count: number; estimatedPaisa: number }[];
  topTitles: { bookId: number; title: string; category: string; loanCount: number }[];
}

export interface SmartSearchResponse {
  filters: {
    keywords: string[];
    institution?: InstitutionCode;
    collegeClass?: CollegeClass;
    programme?: string;
    degreeType?: DegreeType;
    collectionType?: string;
    category?: string;
    minYear?: number;
    availableOnly: boolean;
    reasoning: string;
  };
  results: BookWithAvailability[];
}

export interface RecommendationItem {
  bookId: number;
  title: string;
  authors: string;
  category: string;
  callNumber: string;
  availableCopies: number;
  totalCopies: number;
  institutionCodes: InstitutionCode[];
  explanation: string;
  matchBasis: string;
}

export interface RevokedSessionRecord {
  jti: string;
  exp: number;
}

export interface AdminOverviewPayload {
  roleDistribution: {
    role: Role;
    count: number;
    activeCount: number;
    suspendedCount: number;
  }[];
  policyMatrix: LendingPolicy[];
  systemHealth: {
    schemaVersion: number;
    currencyCode: CurrencyCode;
    totalAuditEvents: number;
    revokedSessionCount: number;
    migrationPolicyApplied: string | null;
  };
  recentAdminAuditLogs: AuditEvent[];
  institutionAnalytics: InstitutionAnalytics;
}

export interface InstitutionDirectoryPayload {
  institutions: InstitutionRecord[];
  memberCategories: MemberCategoryRecord[];
  departments: DepartmentRecord[];
  collegeClasses: CollegeClassRecord[];
  programmes: UcpProgrammeConfig[];
}
