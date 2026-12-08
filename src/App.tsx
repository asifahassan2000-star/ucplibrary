import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  BookmarkCheck,
  Bot,
  Boxes,
  Building2,
  Compass,
  FolderKanban,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { api, formatMoney, isStaffRole, setStoredToken } from './services/api';
import type { Role, UserRecord } from './types/library';
import { LoginView } from './components/LoginView';
import { SignUpView } from './components/SignUpView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { DashboardView } from './components/DashboardView';
import { BookInventoryView, BooksView } from './components/BooksView';
import { MembersView } from './components/MembersView';
import { CirculationDeskView, ReservationsView } from './components/CirculationViews';
import { FinesView } from './components/FinesView';
import { AiAssistantView } from './components/AiAssistantView';
import { RecommendationsView, SmartSearchView } from './components/DiscoveryViews';
import { ReportsView, SettingsView } from './components/ReportsAndSettingsViews';
import { AcademicProgrammesView, InstitutionManagementView } from './components/AdminGovernanceViews';

type NavGroup = 'TOP' | 'UNIVERSITY LIBRARY' | 'COLLEGE LIBRARY' | 'LIBRARY OPERATIONS' | 'ADMINISTRATION';

type NavId =
  | 'dashboard'
  | 'ucp-undergrad'
  | 'ucp-adp'
  | 'ucp-programme'
  | 'ucp-general-research'
  | 'ucp-faculty'
  | 'pgc-first-year'
  | 'pgc-second-year'
  | 'pgc-inventory'
  | 'members'
  | 'issue-return'
  | 'reservations'
  | 'fines'
  | 'reports'
  | 'ai-assistant'
  | 'user-management'
  | 'academic-programmes'
  | 'institution-management'
  | 'library-settings'
  // Backward-compatible route aliases
  | 'catalogue'
  | 'inventory'
  | 'issue-books'
  | 'return-books'
  | 'smart-search'
  | 'recommendations'
  | 'settings';

interface SidebarItem {
  id: NavId;
  group: NavGroup;
  label: string;
  pageTitle: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  hiddenInSidebar?: boolean;
}

const ALL_ROLES: Role[] = ['Admin', 'Librarian', 'Faculty', 'Student'];
const STAFF_ROLES: Role[] = ['Admin', 'Librarian'];

const SIDEBAR_ITEMS: SidebarItem[] = [
  {
    id: 'dashboard',
    group: 'TOP',
    label: 'Dashboard',
    pageTitle: 'UCP–PGC Library Services Portal',
    subtitle: 'Integrated University of Central Punjab & Punjab Group of Colleges library overview',
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  // UNIVERSITY LIBRARY
  {
    id: 'ucp-undergrad',
    group: 'UNIVERSITY LIBRARY',
    label: 'Undergraduate Books',
    pageTitle: 'UCP Undergraduate Books',
    subtitle: 'Curated textbooks and scholarly holdings for UCP Undergraduate degree programmes',
    icon: BookOpen,
    roles: ALL_ROLES,
  },
  {
    id: 'ucp-adp',
    group: 'UNIVERSITY LIBRARY',
    label: 'Associate Degree Books',
    pageTitle: 'UCP Associate Degree Books',
    subtitle: 'Holdings supporting UCP Associate Degree (ADP / ADS) programmes',
    icon: Layers,
    roles: ALL_ROLES,
  },
  {
    id: 'ucp-programme',
    group: 'UNIVERSITY LIBRARY',
    label: 'Programme Catalogue',
    pageTitle: 'UCP Programme Catalogue',
    subtitle: 'Browse holdings mapped to the 25 official UCP Undergraduate and Associate Degree programmes',
    icon: GraduationCap,
    roles: ALL_ROLES,
  },
  {
    id: 'ucp-general-research',
    group: 'UNIVERSITY LIBRARY',
    label: 'General & Research',
    pageTitle: 'General Academic & Research Collection',
    subtitle: 'Cross-disciplinary General Academic holdings and Research & Reference works',
    icon: Library,
    roles: ALL_ROLES,
  },
  {
    id: 'ucp-faculty',
    group: 'UNIVERSITY LIBRARY',
    label: 'Faculty Collection',
    pageTitle: 'Faculty Reference Collection',
    subtitle: 'Restricted instructional and faculty-designated academic reference resources',
    icon: ShieldCheck,
    roles: ['Admin', 'Librarian', 'Faculty'],
  },
  // COLLEGE LIBRARY
  {
    id: 'pgc-first-year',
    group: 'COLLEGE LIBRARY',
    label: 'First Year Books',
    pageTitle: 'PGC First Year Books',
    subtitle: 'Punjab Group of Colleges Intermediate Part-I textbooks and study guides',
    icon: BookOpen,
    roles: ALL_ROLES,
  },
  {
    id: 'pgc-second-year',
    group: 'COLLEGE LIBRARY',
    label: 'Second Year Books',
    pageTitle: 'PGC Second Year Books',
    subtitle: 'Punjab Group of Colleges Intermediate Part-II textbooks and board preparation titles',
    icon: Layers,
    roles: ALL_ROLES,
  },
  {
    id: 'pgc-inventory',
    group: 'COLLEGE LIBRARY',
    label: 'College Inventory',
    pageTitle: 'PGC College Library Inventory',
    subtitle: 'College book inventory, subject categories, search, and issue & return records',
    icon: Boxes,
    roles: ALL_ROLES,
  },
  // LIBRARY OPERATIONS
  {
    id: 'members',
    group: 'LIBRARY OPERATIONS',
    label: 'Members',
    pageTitle: 'Institutional Member Directory',
    subtitle: 'UCP and PGC students, faculty members, administrative staff, and borrowing profiles',
    icon: Users,
    roles: ALL_ROLES,
  },
  {
    id: 'issue-return',
    group: 'LIBRARY OPERATIONS',
    label: 'Issue & Return',
    pageTitle: 'Circulation Desk — Issue & Return',
    subtitle: 'Member eligibility checks, collection access verification, checkout, return, and renewals',
    icon: ArrowLeftRight,
    roles: ALL_ROLES,
  },
  {
    id: 'reservations',
    group: 'LIBRARY OPERATIONS',
    label: 'Reservations',
    pageTitle: 'Reservations & Hold Queue',
    subtitle: 'Queued patron holds and shelf pickup readiness across UCP and PGC holdings',
    icon: BookmarkCheck,
    roles: ALL_ROLES,
  },
  {
    id: 'fines',
    group: 'LIBRARY OPERATIONS',
    label: 'Fines',
    pageTitle: 'Fine Management (PKR)',
    subtitle: 'Overdue assessments, settlement recording in PKR (Rs.), and official receipts',
    icon: Receipt,
    roles: ALL_ROLES,
  },
  {
    id: 'reports',
    group: 'LIBRARY OPERATIONS',
    label: 'Reports',
    pageTitle: 'Reports & Institutional Analytics',
    subtitle: 'Department utilization, overdue aging exposure in PKR, and CSV/PDF export',
    icon: BarChart3,
    roles: STAFF_ROLES,
  },
  {
    id: 'ai-assistant',
    group: 'LIBRARY OPERATIONS',
    label: 'AI Assistant',
    pageTitle: 'AI Library Assistant & Discovery',
    subtitle: 'Reference guidance, natural-language book search, and personalized recommendations',
    icon: Bot,
    roles: ALL_ROLES,
  },
  // ADMINISTRATION
  {
    id: 'user-management',
    group: 'ADMINISTRATION',
    label: 'User Management',
    pageTitle: 'User Management & Role Governance',
    subtitle: 'Approve pending registrations, enforce role separation, and update academic profiles',
    icon: ShieldCheck,
    roles: ['Admin'],
  },
  {
    id: 'academic-programmes',
    group: 'ADMINISTRATION',
    label: 'Academic Programmes',
    pageTitle: 'Academic Programmes Directory',
    subtitle: 'Official 12 Undergraduate & 13 Associate Degree UCP programmes and PGC cohort classes',
    icon: FolderKanban,
    roles: STAFF_ROLES,
  },
  {
    id: 'institution-management',
    group: 'ADMINISTRATION',
    label: 'Institution Management',
    pageTitle: 'Institution & Department Governance',
    subtitle: 'UCP & PGC institutional registry, 8 official member categories, and departments',
    icon: Building2,
    roles: ['Admin'],
  },
  {
    id: 'library-settings',
    group: 'ADMINISTRATION',
    label: 'Library Settings',
    pageTitle: 'Configurable Policies & Library Settings',
    subtitle: 'PKR borrowing limits, overdue rates, campus branches, and academic configuration',
    icon: Settings,
    roles: ALL_ROLES,
  },
  // Route aliases (hidden from sidebar, kept for direct URL navigation)
  {
    id: 'catalogue',
    group: 'UNIVERSITY LIBRARY',
    label: 'Book Catalogue',
    pageTitle: 'Unified Book Catalogue',
    subtitle: 'All bibliographic holdings across UCP and PGC collections',
    icon: BookOpen,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
  {
    id: 'inventory',
    group: 'COLLEGE LIBRARY',
    label: 'Physical Inventory',
    pageTitle: 'Physical Copy Inventory',
    subtitle: 'Barcoded physical copies across campus shelves and condition audit',
    icon: Boxes,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
  {
    id: 'issue-books',
    group: 'LIBRARY OPERATIONS',
    label: 'Issue Books',
    pageTitle: 'Issue Books',
    subtitle: 'Loan checkout with UCP–PGC borrowing rule enforcement',
    icon: ArrowLeftRight,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
  {
    id: 'return-books',
    group: 'LIBRARY OPERATIONS',
    label: 'Return Books',
    pageTitle: 'Return & Renew Books',
    subtitle: 'Loan check-in, PKR overdue fine assessment, and renewals',
    icon: ArrowLeftRight,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
  {
    id: 'smart-search',
    group: 'LIBRARY OPERATIONS',
    label: 'Smart Book Search',
    pageTitle: 'Smart Book Search',
    subtitle: 'Natural-language discovery mapped to permitted holdings',
    icon: Bot,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
  {
    id: 'recommendations',
    group: 'LIBRARY OPERATIONS',
    label: 'Recommendations',
    pageTitle: 'Academic Recommendations',
    subtitle: 'Personalized suggestions tailored to your institution, programme, and reading history',
    icon: Compass,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
  {
    id: 'settings',
    group: 'ADMINISTRATION',
    label: 'Library Settings',
    pageTitle: 'Configurable Policies & Library Settings',
    subtitle: 'PKR borrowing limits, overdue rates, campus branches, and academic configuration',
    icon: Settings,
    roles: ALL_ROLES,
    hiddenInSidebar: true,
  },
];

const SIDEBAR_GROUPS: NavGroup[] = [
  'UNIVERSITY LIBRARY',
  'COLLEGE LIBRARY',
  'LIBRARY OPERATIONS',
  'ADMINISTRATION',
];

interface AppNotification {
  id: string;
  title: string;
  detail: string;
  target: NavId;
}

function getRoleBasePath(role: Role): string {
  if (role === 'Admin') return '/admin';
  if (role === 'Librarian') return '/librarian';
  if (role === 'Faculty') return '/faculty';
  return '/student';
}

function getRoleDisplayTitle(role: Role): string {
  if (role === 'Admin') return 'Administrator';
  if (role === 'Librarian') return 'Librarian';
  if (role === 'Faculty') return 'Faculty';
  return 'Student';
}

function resolveRouteForRole(
  pathname: string,
  role: Role
): { tab: NavId; canonicalPath: string; redirectedUnauthorized: boolean } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const base = getRoleBasePath(role);
  const allowedIds = new Set(SIDEBAR_ITEMS.filter((i) => i.roles.includes(role)).map((i) => i.id));

  if (clean === base) {
    return { tab: 'dashboard', canonicalPath: base, redirectedUnauthorized: false };
  }

  if (clean.startsWith(`${base}/`)) {
    const sub = clean.slice(base.length + 1) as NavId;
    if (allowedIds.has(sub)) {
      return { tab: sub, canonicalPath: `${base}/${sub}`, redirectedUnauthorized: false };
    }
    return { tab: 'dashboard', canonicalPath: base, redirectedUnauthorized: true };
  }

  const protectedRolePrefix = ['/admin', '/librarian', '/faculty', '/student'].some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
  return {
    tab: 'dashboard',
    canonicalPath: base,
    redirectedUnauthorized: protectedRolePrefix,
  };
}

export default function App() {
  const [user, setUser] = useState<UserRecord | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<NavId>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [routeNotice, setRouteNotice] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [authScreen, setAuthScreen] = useState<'login' | 'signup'>(() =>
    window.location.pathname.replace(/\/+$/, '') === '/signup' ? 'signup' : 'login'
  );

  const formattedCurrentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const syncPathForAuthenticatedUser = useCallback((u: UserRecord, pathname: string) => {
    const resolved = resolveRouteForRole(pathname, u.role);
    if (window.location.pathname !== resolved.canonicalPath) {
      window.history.replaceState(null, '', resolved.canonicalPath);
    }
    setActiveTab(resolved.tab);
    if (resolved.redirectedUnauthorized) {
      setRouteNotice(`Access restricted. Redirected to your authorized ${getRoleDisplayTitle(u.role)} workspace.`);
    }
  }, []);

  useEffect(() => {
    const requestedPath = window.location.pathname;
    const cleanRequested = requestedPath.replace(/\/+$/, '') || '/';
    const isProtectedAttempt = ['/admin', '/librarian', '/faculty', '/student'].some(
      (prefix) => requestedPath === prefix || requestedPath.startsWith(`${prefix}/`)
    );

    api
      .me()
      .then((res) => {
        setUser(res.user);
        setLoginNotice(null);
        syncPathForAuthenticatedUser(res.user, requestedPath);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
        if (cleanRequested === '/signup') {
          setAuthScreen('signup');
          if (window.location.pathname !== '/signup') {
            window.history.replaceState(null, '', '/signup');
          }
        } else {
          setAuthScreen('login');
          if (window.location.pathname !== '/login') {
            window.history.replaceState(null, '', '/login');
          }
          if (isProtectedAttempt) {
            setLoginNotice('Authentication required. Please sign in to continue.');
          }
        }
      })
      .finally(() => setBooting(false));
  }, [syncPathForAuthenticatedUser]);

  useEffect(() => {
    const onPopState = () => {
      if (!user) {
        const clean = window.location.pathname.replace(/\/+$/, '') || '/';
        if (clean === '/signup') {
          setAuthScreen('signup');
        } else {
          setAuthScreen('login');
          if (window.location.pathname !== '/login') {
            window.history.replaceState(null, '', '/login');
          }
        }
        return;
      }
      syncPathForAuthenticatedUser(user, window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user, syncPathForAuthenticatedUser]);

  useEffect(() => {
    if (!user) return;
    Promise.all([api.loans(), api.reservations(), api.fines()])
      .then(([lRes, rRes, fRes]) => {
        const list: AppNotification[] = [];
        const overdue = lRes.loans.filter((l) => l.isOverdue);
        if (overdue.length > 0) {
          list.push({
            id: 'notif-overdue',
            title: `${overdue.length} Overdue Loan${overdue.length > 1 ? 's' : ''}`,
            detail: `${overdue[0].bookTitle} (${overdue[0].overdueDays}d past due)`,
            target: 'return-books',
          });
        }
        const ready = rRes.reservations.filter((r) => r.status === 'ReadyForPickup');
        if (ready.length > 0) {
          list.push({
            id: 'notif-ready',
            title: `${ready.length} Hold Ready for Pickup`,
            detail: `${ready[0].bookTitle} · ${ready[0].assignedBarcode ?? ''}`,
            target: 'reservations',
          });
        }
        const unpaid = fRes.fines.filter((f) => f.balancePaisa > 0);
        if (unpaid.length > 0) {
          const totalOutstanding = unpaid.reduce((sum, f) => sum + f.balancePaisa, 0);
          list.push({
            id: 'notif-fines',
            title: `${unpaid.length} Unsettled Fine Account${unpaid.length > 1 ? 's' : ''}`,
            detail: `${formatMoney(totalOutstanding)} total balance · Review in Fines`,
            target: 'fines',
          });
        }
        setNotifications(list);
      })
      .catch(() => {});
  }, [user, activeTab]);

  const navigateToTab = useCallback(
    (nextTab: NavId) => {
      if (!user) return;
      const allowed = SIDEBAR_ITEMS.some((item) => item.id === nextTab && item.roles.includes(user.role));
      const targetTab: NavId = allowed ? nextTab : 'dashboard';
      const base = getRoleBasePath(user.role);
      const nextPath = targetTab === 'dashboard' ? base : `${base}/${targetTab}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
      setActiveTab(targetTab);
      setRouteNotice(null);
    },
    [user]
  );

  const handleLoginSuccess = (authenticatedUser: UserRecord, redirectPath: string) => {
    const trustedPath = redirectPath || getRoleBasePath(authenticatedUser.role);
    setUser(authenticatedUser);
    setActiveTab('dashboard');
    setRouteNotice(null);
    setLoginNotice(null);
    window.history.replaceState(null, '', trustedPath);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setActiveTab('dashboard');
    setNotifications([]);
    setNotifOpen(false);
    setRouteNotice(null);
    setAuthScreen('login');
    setLoginNotice('You have been securely signed out.');
    window.history.replaceState(null, '', '/login');
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center text-xs text-[#737D8A]">
        Verifying session credentials...
      </div>
    );
  }

  if (!user) {
    if (authScreen === 'signup') {
      return (
        <SignUpView
          onSuccess={handleLoginSuccess}
          onGoToLogin={(notice) => {
            setAuthScreen('login');
            setLoginNotice(notice ?? null);
            window.history.pushState(null, '', '/login');
          }}
        />
      );
    }
    return (
      <LoginView
        onSuccess={handleLoginSuccess}
        onGoToSignUp={() => {
          setAuthScreen('signup');
          setLoginNotice(null);
          window.history.pushState(null, '', '/signup');
        }}
        sessionNotice={loginNotice}
      />
    );
  }

  const allowedNavItems = SIDEBAR_ITEMS.filter((item) => item.roles.includes(user.role));
  const sidebarItems = allowedNavItems.filter((item) => !item.hiddenInSidebar);
  const currentItem = allowedNavItems.find((i) => i.id === activeTab) ?? allowedNavItems[0];
  const topDashboardItem = sidebarItems.find((i) => i.id === 'dashboard');

  const headerPageTitle =
    currentItem.id === 'dashboard' ? 'UCP–PGC Library Services Portal' : currentItem.pageTitle;

  const headerSubtitle =
    currentItem.id === 'dashboard'
      ? `${getRoleDisplayTitle(user.role)} Workspace · [${user.institution}] ${user.memberCategory} · Bahawalpur Campus`
      : currentItem.subtitle;

  const renderNavButton = (item: SidebarItem, onSelectClose?: () => void) => {
    const Icon = item.icon;
    const active = item.id === currentItem.id;
    return (
      <button
        key={item.id}
        onClick={() => {
          navigateToTab(item.id);
          if (onSelectClose) onSelectClose();
        }}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-sm text-xs font-medium transition-colors text-left ${
          active ? 'bg-[#183B65] text-white' : 'text-slate-300 hover:text-white hover:bg-white/8'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const renderSidebarContent = (onSelectClose?: () => void) => (
    <div className="flex flex-col h-full bg-[#0A1931] text-white">
      <div className="px-5 py-4 border-b border-white/10 space-y-1.5">
        <p className="text-xs font-bold tracking-[0.06em] uppercase text-white leading-tight">
          UCP–PGC Library Services Portal
        </p>
        <p className="text-[10px] font-medium tracking-wider uppercase text-slate-300">
          UCP Bahawalpur · Punjab Group of Colleges
        </p>
        <div className="h-0.5 w-8 bg-[#C8102E]" />
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4" aria-label="Primary Sidebar Navigation">
        {topDashboardItem && <div className="space-y-0.5">{renderNavButton(topDashboardItem, onSelectClose)}</div>}

        {SIDEBAR_GROUPS.map((groupName) => {
          const items = sidebarItems.filter((i) => i.group === groupName);
          if (items.length === 0) return null;
          return (
            <div key={groupName} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold tracking-[0.12em] uppercase text-slate-400">
                {groupName}
              </p>
              <div className="space-y-0.5">{items.map((item) => renderNavButton(item, onSelectClose))}</div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-sm text-xs font-medium text-slate-300 hover:text-white hover:bg-white/8 transition-colors"
        >
          <LogOut className="w-4 h-4 text-[#C8102E] shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F6F8] text-[#1E293B]">
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0A1931]/55" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="relative z-50 w-64 max-w-[85vw] h-full">
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className="absolute right-3 top-3 p-1.5 text-slate-300 hover:text-white z-10"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-[#DCE1E8] px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-[#1E293B]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold text-[#0A1931] whitespace-nowrap hidden sm:inline">
                UCP–PGC Library Services Portal
              </span>
              <span className="text-[#CBD5E1] hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-[#737D8A] whitespace-nowrap hidden md:inline">
                Bahawalpur Campus
              </span>
              <span className="text-[#CBD5E1] hidden md:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-[#183B65] truncate">{currentItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden xl:inline text-xs font-mono tabular-nums text-[#737D8A] border-r border-[#E2E8F0] pr-4">
              {formattedCurrentDate}
            </span>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Library notifications"
                className="relative p-2 text-[#737D8A] hover:text-[#0A1931] border border-[#E2E8F0] rounded-sm bg-white"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#C8102E] text-white text-[10px] font-bold rounded-xs flex items-center justify-center tabular-nums">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#DCE1E8] rounded-sm shadow-lg z-30 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#EEF1F5] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0A1931]">Library Notifications</span>
                    <button onClick={() => setNotifOpen(false)} className="text-[11px] text-[#737D8A] hover:text-[#0A1931]">
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-[#737D8A]">No pending overdue items or reservation alerts.</p>
                  ) : (
                    <div className="divide-y divide-[#EEF1F5]">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            navigateToTab(n.target);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-[#F8FAFC] space-y-0.5"
                        >
                          <p className="text-xs font-semibold text-[#0A1931]">{n.title}</p>
                          <p className="text-xs text-[#737D8A]">{n.detail}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="text-right border-l border-[#E2E8F0] pl-4">
              <p className="text-xs font-semibold text-[#0A1931] whitespace-nowrap">{user.fullName}</p>
              <p className="text-[11px] text-[#737D8A] font-mono whitespace-nowrap">
                [{user.institution}] {user.memberCategory} · {user.registrationNumber}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {routeNotice && (
            <div
              role="status"
              className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-2.5 rounded-sm flex items-center justify-between"
            >
              <span>{routeNotice}</span>
              <button onClick={() => setRouteNotice(null)} className="underline ml-4 shrink-0">
                Dismiss
              </button>
            </div>
          )}

          <div className="border-b border-[#DCE1E8] pb-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#0A1931]">{headerPageTitle}</h1>
              <p className="text-xs text-[#737D8A] mt-1">{headerSubtitle}</p>
            </div>
            {isStaffRole(user.role) && currentItem.id === 'dashboard' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigateToTab('issue-books')}
                  className="px-3.5 py-2 text-xs font-medium bg-[#0A1931] text-white rounded-sm hover:bg-[#183B65] whitespace-nowrap"
                >
                  Issue Book
                </button>
                <button
                  onClick={() => navigateToTab('return-books')}
                  className="px-3.5 py-2 text-xs font-medium border border-[#CBD5E1] bg-white text-[#0A1931] rounded-sm hover:bg-slate-50 whitespace-nowrap"
                >
                  Return Book
                </button>
              </div>
            )}
          </div>

          {currentItem.id === 'dashboard' && user.role === 'Admin' && (
            <AdminDashboardView user={user} onNavigate={(t) => navigateToTab(t as NavId)} />
          )}
          {currentItem.id === 'dashboard' && user.role !== 'Admin' && (
            <DashboardView user={user} onNavigate={(t) => navigateToTab(t as NavId)} />
          )}

          {/* UNIVERSITY LIBRARY */}
          {currentItem.id === 'ucp-undergrad' && <BooksView user={user} collectionMode="ucp-undergrad" />}
          {currentItem.id === 'ucp-adp' && <BooksView user={user} collectionMode="ucp-adp" />}
          {currentItem.id === 'ucp-programme' && <BooksView user={user} collectionMode="ucp-programme" />}
          {currentItem.id === 'ucp-general-research' && (
            <BooksView user={user} collectionMode="ucp-general-research" />
          )}
          {currentItem.id === 'ucp-faculty' && <BooksView user={user} collectionMode="ucp-faculty" />}

          {/* COLLEGE LIBRARY */}
          {currentItem.id === 'pgc-first-year' && <BooksView user={user} collectionMode="pgc-first-year" />}
          {currentItem.id === 'pgc-second-year' && <BooksView user={user} collectionMode="pgc-second-year" />}
          {currentItem.id === 'pgc-inventory' && <BooksView user={user} collectionMode="pgc-inventory" />}

          {/* LIBRARY OPERATIONS */}
          {currentItem.id === 'members' && <MembersView user={user} viewMode="directory" />}
          {currentItem.id === 'issue-return' && <CirculationDeskView user={user} initialMode="issue" />}
          {currentItem.id === 'reservations' && <ReservationsView user={user} />}
          {currentItem.id === 'fines' && <FinesView user={user} />}
          {currentItem.id === 'reports' && <ReportsView />}
          {currentItem.id === 'ai-assistant' && <AiAssistantView user={user} />}

          {/* ADMINISTRATION */}
          {currentItem.id === 'user-management' && <MembersView user={user} viewMode="user-management" />}
          {currentItem.id === 'academic-programmes' && <AcademicProgrammesView user={user} />}
          {currentItem.id === 'institution-management' && <InstitutionManagementView user={user} />}
          {currentItem.id === 'library-settings' && <SettingsView user={user} />}

          {/* Backward-compatible route views */}
          {currentItem.id === 'catalogue' && <BooksView user={user} collectionMode="all" />}
          {currentItem.id === 'inventory' && <BookInventoryView user={user} />}
          {currentItem.id === 'issue-books' && <CirculationDeskView user={user} initialMode="issue" />}
          {currentItem.id === 'return-books' && <CirculationDeskView user={user} initialMode="return" />}
          {currentItem.id === 'smart-search' && <SmartSearchView />}
          {currentItem.id === 'recommendations' && <RecommendationsView user={user} />}
          {currentItem.id === 'settings' && <SettingsView user={user} />}
        </main>
      </div>
    </div>
  );
}
