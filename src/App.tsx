import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookCheck,
  BookOpen,
  BookmarkCheck,
  Bot,
  Boxes,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  SearchCode,
  Settings,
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
import { IssueBooksView, ReservationsView, ReturnBooksView } from './components/CirculationViews';
import { FinesView } from './components/FinesView';
import { AiAssistantView } from './components/AiAssistantView';
import { RecommendationsView, SmartSearchView } from './components/DiscoveryViews';
import { ReportsView, SettingsView } from './components/ReportsAndSettingsViews';

type NavId =
  | 'dashboard'
  | 'catalogue'
  | 'inventory'
  | 'members'
  | 'issue-books'
  | 'return-books'
  | 'reservations'
  | 'fines'
  | 'ai-assistant'
  | 'smart-search'
  | 'recommendations'
  | 'reports'
  | 'settings';

interface SidebarItem {
  id: NavId;
  label: string;
  pageTitle: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    pageTitle: 'Executive Library Dashboard',
    subtitle: 'UCP Bahawalpur Campus catalog totals, monthly circulation, and operational summary',
    icon: LayoutDashboard,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'catalogue',
    label: 'Book Catalogue',
    pageTitle: 'Book Catalogue',
    subtitle: 'Bibliographic records, ISBN metadata, shelf locations, and availability counts',
    icon: BookOpen,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'inventory',
    label: 'Book Inventory',
    pageTitle: 'Physical Book Inventory',
    subtitle: 'Barcoded copy tracking across campus wings, shelf locations, and physical condition',
    icon: Boxes,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'members',
    label: 'Members',
    pageTitle: 'Library Member Directory',
    subtitle: 'UCP students, faculty, librarians, and authorized college member accounts',
    icon: Users,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'issue-books',
    label: 'Issue Books',
    pageTitle: 'Issue Books',
    subtitle: 'Member eligibility verification, copy availability check, and loan checkout',
    icon: ArrowLeftRight,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'return-books',
    label: 'Return Books',
    pageTitle: 'Return Books',
    subtitle: 'Loan check-in, overdue status calculation, fine assessment preview, and renewals',
    icon: BookCheck,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'reservations',
    label: 'Reservations',
    pageTitle: 'Reservations & Hold Queue',
    subtitle: 'Queued patron reservations and shelf pickup readiness tracking',
    icon: BookmarkCheck,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'fines',
    label: 'Fine Management',
    pageTitle: 'Fine Management',
    subtitle: 'Overdue assessments, settlement recording, and official payment receipts',
    icon: Receipt,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'ai-assistant',
    label: 'AI Library Assistant',
    pageTitle: 'AI Library Assistant',
    subtitle: 'Academic reference guidance grounded in UCP Bahawalpur Campus holdings',
    icon: Bot,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'smart-search',
    label: 'Smart Book Search',
    pageTitle: 'Smart Book Search',
    subtitle: 'Natural-language discovery mapped directly to available campus holdings',
    icon: SearchCode,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'recommendations',
    label: 'Recommendations',
    pageTitle: 'Academic Recommendations',
    subtitle: 'Personalized book suggestions tailored to your department and reading history',
    icon: Compass,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
  {
    id: 'reports',
    label: 'Reports & Analytics',
    pageTitle: 'Reports & Analytics',
    subtitle: 'Department utilization, overdue aging analysis, and CSV/PDF export',
    icon: BarChart3,
    roles: ['Admin', 'Librarian'],
  },
  {
    id: 'settings',
    label: 'Settings',
    pageTitle: 'Configurable Policies & System Settings',
    subtitle: 'Adjustable borrowing limits, fine rules, and UCP Bahawalpur Campus defaults',
    icon: Settings,
    roles: ['Admin', 'Librarian', 'Teacher', 'Student'],
  },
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
  if (role === 'Teacher') return '/faculty';
  return '/student';
}

function getRoleDisplayTitle(role: Role): string {
  if (role === 'Admin') return 'Administrator';
  if (role === 'Librarian') return 'Librarian';
  if (role === 'Teacher') return 'Faculty';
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
            detail: `${formatMoney(totalOutstanding)} total balance · Review in Fine Management`,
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

  const visibleNavItems = SIDEBAR_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentItem = visibleNavItems.find((i) => i.id === activeTab) ?? visibleNavItems[0];
  const headerPageTitle =
    currentItem.id === 'dashboard' && user.role === 'Admin'
      ? 'Administrator Control Dashboard'
      : currentItem.id === 'dashboard' && user.role === 'Librarian'
        ? 'Librarian Operations Dashboard'
        : currentItem.id === 'dashboard' && user.role === 'Teacher'
          ? 'Faculty Library Dashboard'
          : currentItem.id === 'dashboard' && user.role === 'Student'
            ? 'Student Library Dashboard'
            : currentItem.pageTitle;

  const headerSubtitle =
    currentItem.id === 'dashboard' && user.role === 'Admin'
      ? 'System administration, role governance, lending policies, audit logs, and campus metrics'
      : currentItem.subtitle;

  const renderSidebarContent = (onSelectClose?: () => void) => (
    <div className="flex flex-col h-full bg-[#0A1931] text-white">
      <div className="px-5 py-4 border-b border-white/10 space-y-1.5">
        <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-white leading-tight">
          University of Central Punjab
        </p>
        <p className="text-[11px] font-medium tracking-wider uppercase text-slate-300">
          Bahawalpur Campus
        </p>
        <div className="h-0.5 w-8 bg-[#C8102E]" />
        <p className="text-[11px] text-slate-400 pt-0.5">Library Management System</p>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5" aria-label="Primary Sidebar Navigation">
        {visibleNavItems.map((item) => {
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
                active
                  ? 'bg-[#183B65] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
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
                UCP Bahawalpur Campus
              </span>
              <span className="text-[#CBD5E1] hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-[#737D8A] whitespace-nowrap hidden md:inline">
                Library Management System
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
                {user.memberCategory} · {user.registrationNumber}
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
          {currentItem.id === 'catalogue' && <BooksView user={user} />}
          {currentItem.id === 'inventory' && <BookInventoryView user={user} />}
          {currentItem.id === 'members' && <MembersView user={user} />}
          {currentItem.id === 'issue-books' && <IssueBooksView user={user} />}
          {currentItem.id === 'return-books' && <ReturnBooksView user={user} />}
          {currentItem.id === 'reservations' && <ReservationsView user={user} />}
          {currentItem.id === 'fines' && <FinesView user={user} />}
          {currentItem.id === 'ai-assistant' && <AiAssistantView user={user} />}
          {currentItem.id === 'smart-search' && <SmartSearchView />}
          {currentItem.id === 'recommendations' && <RecommendationsView user={user} />}
          {currentItem.id === 'reports' && <ReportsView />}
          {currentItem.id === 'settings' && <SettingsView user={user} />}
        </main>
      </div>
    </div>
  );
}
