import { formatPkr } from '../utils/currency';
import type {
  AcademicConfig,
  AdminOverviewPayload,
  BookWithAvailability,
  DashboardPayload,
  DepartmentRecord,
  EnrichedFine,
  EnrichedLoan,
  EnrichedReservation,
  InstitutionCode,
  InstitutionDirectoryPayload,
  LendingPolicy,
  LibrarySettings,
  PaymentMethod,
  RecommendationItem,
  ReportsPayload,
  Role,
  SmartSearchResponse,
  UserRecord,
} from '../types/library';

let inMemorySessionToken: string | null = null;

export function getStoredToken(): string | null {
  return inMemorySessionToken;
}

export function setStoredToken(token: string | null): void {
  inMemorySessionToken = token;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'ULMS-Client',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  login: (username: string, password: string) =>
    apiFetch<{ token: string; user: UserRecord; redirectPath: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  signup: (payload: Record<string, unknown>) =>
    apiFetch<{ user: UserRecord; token?: string; redirectPath?: string; pendingApproval: boolean }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  academicConfig: () => apiFetch<{ academicConfig: AcademicConfig }>('/api/academic-config'),
  logout: async () => {
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },
  me: () =>
    apiFetch<{
      user: UserRecord;
      settings: LibrarySettings;
      policies: LendingPolicy[];
      academicConfig: AcademicConfig;
      redirectPath: string;
    }>('/api/auth/me'),
  adminOverview: () => apiFetch<AdminOverviewPayload>('/api/admin/overview'),
  institutions: () => apiFetch<InstitutionDirectoryPayload>('/api/institutions'),
  addDepartment: (payload: { name: string; institutionCode: InstitutionCode }) =>
    apiFetch<{ department: DepartmentRecord }>('/api/institutions/departments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dashboard: () => apiFetch<DashboardPayload>('/api/dashboard'),

  books: (includeArchived = false) =>
    apiFetch<{ books: BookWithAvailability[] }>(`/api/books?includeArchived=${includeArchived}`),
  createBook: (payload: Record<string, unknown>) =>
    apiFetch<{ book: BookWithAvailability }>('/api/books', { method: 'POST', body: JSON.stringify(payload) }),
  updateBook: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ book: BookWithAvailability }>(`/api/books/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  addCopy: (bookId: number, payload: Record<string, unknown>) =>
    apiFetch(`/api/books/${bookId}/copies`, { method: 'POST', body: JSON.stringify(payload) }),
  updateCopyStatus: (copyId: number, status: string) =>
    apiFetch(`/api/copies/${copyId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  members: () => apiFetch<{ members: UserRecord[] }>('/api/members'),
  createMember: (payload: Record<string, unknown>) =>
    apiFetch<{ member: UserRecord }>('/api/members', { method: 'POST', body: JSON.stringify(payload) }),
  updateMemberStatus: (id: number, status: string) =>
    apiFetch<{ member: UserRecord }>(`/api/members/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  updateMemberAcademic: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ member: UserRecord }>(`/api/members/${id}/academic`, { method: 'PATCH', body: JSON.stringify(payload) }),

  loans: () => apiFetch<{ loans: EnrichedLoan[] }>('/api/loans'),
  issueLoan: (memberId: number, copyId: number, customDueDate?: string) =>
    apiFetch<{ loan: EnrichedLoan }>('/api/loans/issue', {
      method: 'POST',
      body: JSON.stringify({ memberId, copyId, customDueDate }),
    }),
  returnLoan: (loanId: number) =>
    apiFetch<{ loan: EnrichedLoan; fineCreated: { assessedPaisa: number } | null; reservedForMember: string | null }>(
      `/api/loans/${loanId}/return`,
      { method: 'POST' }
    ),
  renewLoan: (loanId: number) => apiFetch<{ loan: EnrichedLoan }>(`/api/loans/${loanId}/renew`, { method: 'POST' }),

  reservations: () => apiFetch<{ reservations: EnrichedReservation[] }>('/api/reservations'),
  createReservation: (bookId: number, memberId?: number) =>
    apiFetch<{ reservation: EnrichedReservation }>('/api/reservations', {
      method: 'POST',
      body: JSON.stringify({ bookId, memberId }),
    }),
  cancelReservation: (id: number) =>
    apiFetch<{ reservation: EnrichedReservation }>(`/api/reservations/${id}/cancel`, { method: 'POST' }),

  fines: () => apiFetch<{ fines: EnrichedFine[] }>('/api/fines'),
  payFine: (fineId: number, amountPaisa: number, method: PaymentMethod) =>
    apiFetch<{ fine: EnrichedFine; payment: { receiptNumber: string; amountPaisa: number; method: PaymentMethod; paidAt: string } }>(
      `/api/fines/${fineId}/pay`,
      { method: 'POST', body: JSON.stringify({ amountPaisa, method }) }
    ),

  reports: (from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return apiFetch<ReportsPayload>(`/api/reports?${params.toString()}`);
  },

  settings: () => apiFetch<{ policies: LendingPolicy[]; settings: LibrarySettings; academicConfig: AcademicConfig }>('/api/settings'),
  updatePolicies: (policies: LendingPolicy[]) =>
    apiFetch<{ policies: LendingPolicy[] }>('/api/settings/policies', {
      method: 'PUT',
      body: JSON.stringify({ policies }),
    }),
  updateGeneralSettings: (settings: Partial<LibrarySettings>) =>
    apiFetch<{ settings: LibrarySettings }>('/api/settings/general', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  updateAcademicConfig: (academicConfig: AcademicConfig) =>
    apiFetch<{ academicConfig: AcademicConfig }>('/api/settings/academic-config', {
      method: 'PUT',
      body: JSON.stringify(academicConfig),
    }),

  aiAssistant: (message: string, history: { role: 'user' | 'assistant'; text: string }[]) =>
    apiFetch<{ answer: string; citedBookIds: number[] }>('/api/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    }),
  aiSmartSearch: (query: string) =>
    apiFetch<SmartSearchResponse>('/api/ai/smart-search', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),
  aiRecommendations: () =>
    apiFetch<{ recommendations: RecommendationItem[]; borrowedCount: number }>('/api/ai/recommendations', {
      method: 'POST',
    }),
};

export function isStaffRole(role: Role): boolean {
  return role === 'Admin' || role === 'Librarian';
}

export function formatMoney(paisa: number, options?: { omitZeroDecimals?: boolean }): string {
  return formatPkr(paisa, options);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
