'use client';

import { ReactNode, useState, useEffect, useMemo } from 'react';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import {
  ArrowUpRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Info,
  LayoutDashboard,
  List,
  Loader2,
  LogOut,
  Menu,
  MessageSquareMore,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Users2,
  Wand2,
  WalletCards,
  X,
  type LucideIcon,
} from 'lucide-react';

import { canAccessFeature, type FeatureKey } from '@/lib/auth/policy';
import { cn } from '@/lib/utils';

const navItems: Array<{
  href: string;
  label: string;
  icon: LucideIcon;
  description: string;
  feature: FeatureKey;
}> = [
  {
    href: '/',
    label: 'Overview',
    icon: LayoutDashboard,
    description: 'Daily command center',
    feature: 'overview',
  },
  {
    href: '/whatsapp',
    label: 'WhatsApp',
    icon: MessageSquareMore,
    description: 'Manage conversations',
    feature: 'whatsapp',
  },
  {
    href: '/database',
    label: 'Database',
    icon: Users2,
    description: 'Profiles, files, and statuses',
    feature: 'database',
  },
  {
    href: '/analytics',
    label: 'Analytics',
    icon: BarChart3,
    description: 'Revenue and operations',
    feature: 'analytics',
  },
  {
    href: '/payments',
    label: 'Payments',
    icon: WalletCards,
    description: 'Nepal gateway preview',
    feature: 'payments',
  },
  {
    href: '/prompts',
    label: 'Prompts',
    icon: Wand2,
    description: 'AI prompt management',
    feature: 'prompts',
  },
  {
    href: '/users',
    label: 'Users',
    icon: Users,
    description: 'Team members and permissions',
    feature: 'users',
  },
  {
    href: '/gemini',
    label: 'NovaAxis AI',
    icon: Sparkles,
    description: 'Chat with NovaAxis AI',
    feature: 'gemini',
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: Settings2,
    description: 'Business configuration',
    feature: 'settings',
  },
];

function resolvePageTitle(pathname: string, items: typeof navItems) {
  return [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const { data: session } = useSession();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [conversations, setConversations] = useState<Array<{ unreadCount: number }>>([]);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const filteredNavItems = useMemo(() => {
    const role = session?.user?.role;
    const permissions = session?.user?.permissions;

    if (!role) {
      return navItems;
    }

    return navItems.filter((item) =>
      canAccessFeature(
        {
          role,
          permissions,
        },
        item.feature,
      ),
    );
  }, [session?.user?.permissions, session?.user?.role]);

  // Load sidebar state from localStorage only once on mount
  useEffect(() => {
    const isDbDetailPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/database/') && window.location.pathname !== '/database';
    const saved = localStorage.getItem('sidebarCollapsed');
    const initialState = saved ? JSON.parse(saved) : isDbDetailPage;
    setSidebarCollapsed(initialState);
  }, []); // Empty dependency array - only run once on mount

  // Persist sidebar collapsed state to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', JSON.stringify(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const isWhatsAppRoute = pathname === '/whatsapp' || pathname.startsWith('/whatsapp/');
  const isGeminiRoute = pathname === '/gemini' || pathname.startsWith('/gemini/');
  const isFullBleedRoute = isWhatsAppRoute || isGeminiRoute;
  const currentPage = resolvePageTitle(pathname, filteredNavItems);
  const canAccessWhatsApp = canAccessFeature(
    {
      role: session?.user?.role,
      permissions: session?.user?.permissions,
    },
    'whatsapp',
  );
  const canAccessDatabase = canAccessFeature(
    {
      role: session?.user?.role,
      permissions: session?.user?.permissions,
    },
    'database',
  );
  const todayLabel = new Intl.DateTimeFormat('en-NP', {
    dateStyle: 'full',
  }).format(new Date());
  const displayName =
    session?.user?.name?.trim() ||
    session?.user?.username?.trim() ||
    (session?.user?.email ? session.user.email.split('@')[0] : '') ||
    'User';
  const roleLabel =
    session?.user?.position?.trim() ||
    (session?.user?.role
      ? `${session.user.role.charAt(0).toUpperCase()}${session.user.role.slice(1)}`
      : 'Team member');
  const usernameHandle = session?.user?.username ? `@${session.user.username}` : null;
  const userMetaLabel = usernameHandle ? `${roleLabel} • ${usernameHandle}` : roleLabel;
  const initials =
    displayName
      .split(' ')
      .map((segment) => segment.trim())
      .filter(Boolean)
      .slice(0, 2)
      .map((segment) => segment.charAt(0).toUpperCase())
      .join('') || 'NA';
  const rawProfileImage = session?.user?.profileImage?.trim();
  const hasSupportedAvatarSource = Boolean(
    rawProfileImage &&
      (rawProfileImage.startsWith('/') ||
        rawProfileImage.startsWith('http://') ||
        rawProfileImage.startsWith('https://') ||
        rawProfileImage.startsWith('data:image/')),
  );
  const avatarSrc = hasSupportedAvatarSource && !avatarLoadError ? rawProfileImage : null;

  const unreadTotal = useMemo(() => {
    return conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0);
  }, [conversations]);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [rawProfileImage]);

  const handleSignOut = async () => {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);

    try {
      await signOut({
        redirect: true,
        callbackUrl: '/login',
      });
    } catch (error) {
      console.error('Failed to sign out', error);
      setIsSigningOut(false);
    }
  };

  useEffect(() => {
    const loadConversations = async () => {
      try {
        const response = await fetch(`/api/whatsapp/conversations?ts=${Date.now()}`, { cache: 'no-store' });
        if (response.ok) {
          const data = await response.json() as { conversations?: Array<{ unreadCount: number }> };
          const convs = Array.isArray(data.conversations) ? data.conversations : [];
          setConversations(convs);
        }
      } catch {
        // Silently fail if can't load conversations
      }
    };

    loadConversations();
    const interval = setInterval(loadConversations, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div
      className={cn(
        'crm-shell-bg w-full text-slate-900',
        isFullBleedRoute ? 'h-screen overflow-hidden' : 'min-h-screen',
      )}
    >
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 transition-opacity duration-300 xl:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className={cn('flex w-full gap-0', isFullBleedRoute ? 'h-full' : 'min-h-screen')}>
        <aside
          className={cn(
            'crm-panel-dark fixed left-0 top-0 z-50 text-white xl:fixed xl:top-0 xl:z-50 xl:h-screen overflow-y-auto transition-all duration-300 ease-in-out flex-col p-6',
            sidebarOpen ? 'flex translate-x-0 w-[290px]' : 'hidden -translate-x-full xl:translate-x-0 xl:flex',
            sidebarCollapsed ? 'xl:w-20 2xl:w-20' : 'xl:w-[290px] 2xl:w-[320px]',
            !sidebarCollapsed && 'border-r border-white/10',
          )}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className={cn('inline-flex h-14 w-14 items-center justify-center rounded-lg bg-white/10 transition-all', sidebarCollapsed && 'xl:h-10 xl:w-10')}>
                <ShieldCheck className={cn('h-7 w-7', sidebarCollapsed && 'xl:h-5 xl:w-5')} />
              </div>
              <button
                onClick={() => setSidebarOpen(false)}
                className="flex xl:hidden h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-white transition-all duration-200 hover:bg-white/20 active:bg-white/25"
                aria-label="Close sidebar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className={cn('space-y-2', sidebarCollapsed && 'xl:hidden')}>
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-sky-200/90">
                NovaAxis CRM
              </p>
              <h2 className="text-2xl font-semibold tracking-tight">
                Service operations dashboard
              </h2>
              <p className="text-sm leading-6 text-slate-300">
                Manage leads, uploaded documents, payment follow-ups, and daily delivery in one place.
              </p>
            </div>
          </div>

          <nav className={cn('mt-10 space-y-2', sidebarCollapsed && 'xl:space-y-3 xl:mt-8')}>
            {filteredNavItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={cn(
                    'group flex items-center gap-4 rounded-lg border px-4 py-3.5 transition-all duration-300',
                    sidebarCollapsed && 'xl:flex-col xl:gap-1 xl:px-2 xl:py-3',
                    active
                      ? 'border-white/20 bg-white/12 shadow-[0_8px_24px_-16px_rgba(14,165,233,0.4)]'
                      : 'border-transparent bg-white/[0.03] hover:border-white/10 hover:bg-white/[0.07]',
                  )}
                >
                  <div
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors',
                      active ? 'bg-white text-slate-950' : 'bg-white/8 text-slate-200',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className={cn('min-w-0', sidebarCollapsed && 'xl:hidden')}>
                    <p className="text-sm font-semibold text-white">{item.label}</p>
                    <p className="truncate text-xs text-slate-300">{item.description}</p>
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className={cn('mt-auto rounded-lg border border-white/10 bg-white/8 p-5', sidebarCollapsed && 'xl:hidden')}>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200">
              Public intake live
            </p>
            <h3 className="mt-3 text-lg font-semibold">Open your client chat experience</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Use the public intake flow to collect client details first, then ask for all supporting documents in a guided conversation.
            </p>
            <Link
              href="/chat"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-100"
            >
              Open chat flow
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </aside>

        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col gap-0 transition-all duration-300 ease-in-out',
            isFullBleedRoute ? 'h-full' : 'min-h-full',
            sidebarCollapsed ? 'xl:ml-20 2xl:ml-20' : 'xl:ml-[290px] 2xl:ml-[320px]',
          )}
        >
          <header className="crm-panel sticky top-0 z-30 px-4 py-2.5 sm:px-5 sm:py-3 lg:px-6 border-b border-slate-200/60">
            {/* Mobile Menu Toggle */}
            <div className="flex xl:hidden items-center gap-2 mb-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-950 transition-all duration-200 hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100"
                aria-label="Open sidebar menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-semibold text-slate-950">
                {currentPage?.label ?? 'Dashboard'}
              </h2>

              <div className="ml-auto flex items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1 shadow-sm">
                  <span className="relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-[10px] font-semibold text-white">
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={`${displayName} profile`}
                        className="h-full w-full object-cover"
                        onError={() => setAvatarLoadError(true)}
                      />
                    ) : (
                      initials
                    )}
                  </span>
                  <span className="max-w-[88px] truncate text-xs font-medium text-slate-700">
                    {displayName}
                  </span>
                </div>

                <button
                  onClick={handleSignOut}
                  disabled={isSigningOut}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Logout"
                  title="Logout"
                >
                  {isSigningOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Desktop Header */}
            <div className="hidden xl:flex flex-col gap-2.5 2xl:flex-row 2xl:items-center 2xl:justify-between">
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-900 transition-all duration-200 hover:border-slate-300 hover:bg-slate-200 active:bg-slate-300"
                  title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  aria-label="Toggle sidebar"
                >
                  <div className="flex flex-col gap-1.5 w-4">
                    <div className="h-0.5 bg-slate-900 rounded" />
                    <div className="h-0.5 bg-slate-900 rounded" />
                    <div className="h-0.5 bg-slate-900 rounded" />
                  </div>
                </button>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                    {todayLabel}
                  </p>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-950">
                    {currentPage?.label ?? 'Dashboard'}
                  </h1>
                </div>
              </div>

              <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center 2xl:w-auto">
                <div className="relative w-full sm:flex-1 2xl:min-w-[300px] 2xl:max-w-[340px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search clients, files, payments"
                    className="w-full rounded-lg border border-slate-200 bg-white px-10 py-2 text-xs text-slate-700 outline-none ring-0 transition placeholder:text-slate-400 focus:border-sky-400 focus:shadow-md"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 sm:flex-none">
                  {canAccessWhatsApp ? (
                    <Link
                      href="/whatsapp"
                      className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-green-500 text-white transition hover:bg-green-600 shadow-md relative"
                      title="WhatsApp"
                    >
                      <div className="relative">
                        <MessageSquareMore className="h-5 w-5" />
                        {unreadTotal > 0 && (
                          <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white">
                            {unreadTotal > 9 ? '9+' : unreadTotal}
                          </span>
                        )}
                      </div>
                    </Link>
                  ) : null}
                  <a
                    href="https://www.canva.com/design/DAHIKr-I9Fk/Dygs5ZhYvSYem1O2Gu1QFw/edit"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-700 shadow-sm transition hover:bg-sky-100 hover:border-sky-500"
                    title="View list of vacancies"
                  >
                    <List className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">List of Vacancy</span>
                    <span className="inline sm:hidden">LOV</span>
                  </a>
                  <a
                    href="https://www.canva.com/design/DAHITEqwSTQ/7bVjkAL9Sheb_qpAsxEk2A/edit"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-400 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 shadow-sm transition hover:bg-indigo-100 hover:border-indigo-500"
                    title="View vacancy details"
                  >
                    <Info className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Vacancy Details</span>
                    <span className="inline sm:hidden">VD</span>
                  </a>
                  {canAccessDatabase ? (
                    <Link
                      href="/database"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800 shadow-md"
                    >
                      <Users2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Database</span>
                      <span className="inline sm:hidden">DB</span>
                    </Link>
                  ) : null}

                  <div className="ml-1 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
                    <span className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-semibold text-white">
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={`${displayName} profile`}
                          className="h-full w-full object-cover"
                          onError={() => setAvatarLoadError(true)}
                        />
                      ) : (
                        initials
                      )}
                    </span>

                    <div className="min-w-0 max-w-[180px]">
                      <p className="truncate text-xs font-semibold text-slate-900">{displayName}</p>
                      <p className="truncate text-[11px] text-slate-500">{userMetaLabel}</p>
                    </div>

                    <button
                      onClick={handleSignOut}
                      disabled={isSigningOut}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                      aria-label="Logout"
                      title="Logout"
                    >
                      {isSigningOut ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LogOut className="h-3.5 w-3.5" />
                      )}
                      <span>{isSigningOut ? 'Signing out' : 'Logout'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </header>

          <main
            className={cn(
              'flex-1 min-h-0',
              isFullBleedRoute
                ? 'overflow-hidden p-0'
                : 'crm-scrollbar overflow-y-auto p-4 sm:p-5 lg:p-6',
            )}
          >
            {children}
          </main>

          <nav className="crm-panel fixed bottom-3 left-3 right-3 z-40 grid grid-cols-5 gap-1.5 rounded-[26px] p-2 shadow-[0_20px_70px_-30px_rgba(15,23,42,0.45)] xl:hidden">
            {filteredNavItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] px-2 py-2.5 text-center transition',
                    active ? 'bg-slate-950 text-white' : 'text-slate-500 hover:bg-slate-50',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate text-[10px] font-semibold leading-4">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <footer className={cn('hidden px-2 pb-6 text-center text-xs text-slate-500 xl:block', isFullBleedRoute && 'xl:hidden')}>
            © NovaAxis CRM - Client intake, document handling & payment management
          </footer>
        </div>
      </div>
    </div>
  );
}
