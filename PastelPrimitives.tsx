import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  CloudOff,
  HeartPulse,
  Info,
  LogOut,
  Menu,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  severity: string;
  isRead: boolean;
  createdAt: string;
}

export function StatusTag({
  status,
  label,
}: {
  status:
    | 'normal'
    | 'attention'
    | 'warning'
    | 'critical'
    | 'approved'
    | 'pending'
    | 'rejected'
    | 'active'
    | 'deactivated'
    | 'connected'
    | 'disconnected'
    | 'simulating'
    | 'open'
    | 'reviewed'
    | 'resolved'
    | 'acknowledged'
    | 'completed'
    | 'frozen'
    | 'recovering'
    | 'reopened'
    | 'stable'
    | 'missed'
    | 'paused'
    | 'discontinued';
  label?: string;
}) {
  const map: Record<
    string,
    { bg: string; text: string; Icon: React.ComponentType<{ className?: string }>; defaultText: string }
  > = {
    normal: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Normal' },
    stable: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Stable' },
    approved: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Approved' },
    active: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Active' },
    connected: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Connected' },
    resolved: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Resolved' },
    completed: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2, defaultText: 'Completed' },
    reopened: { bg: 'bg-[#C9DFF0]', text: 'text-[#19324D]', Icon: CheckCircle2, defaultText: 'Reopened' },
    reviewed: { bg: 'bg-[#C9DFF0]', text: 'text-[#19324D]', Icon: Info, defaultText: 'Reviewed' },
    acknowledged: { bg: 'bg-[#C9DFF0]', text: 'text-[#19324D]', Icon: CheckCircle2, defaultText: 'Acknowledged' },
    recovering: { bg: 'bg-[#C9DFF0]', text: 'text-[#19324D]', Icon: RefreshCw, defaultText: 'Recovering' },
    simulating: { bg: 'bg-[#D9D0F0]', text: 'text-[#243B53]', Icon: Activity, defaultText: 'Simulating' },
    attention: { bg: 'bg-[#F6E5AE]', text: 'text-[#92400E]', Icon: AlertTriangle, defaultText: 'Needs Attention' },
    warning: { bg: 'bg-[#F6E5AE]', text: 'text-[#92400E]', Icon: AlertTriangle, defaultText: 'Warning' },
    pending: { bg: 'bg-[#F6E5AE]', text: 'text-[#92400E]', Icon: Clock, defaultText: 'Pending' },
    open: { bg: 'bg-[#F5D5C5]', text: 'text-[#92400E]', Icon: AlertTriangle, defaultText: 'Open' },
    frozen: { bg: 'bg-[#F5D5C5]', text: 'text-[#92400E]', Icon: ShieldAlert, defaultText: 'Baseline Frozen' },
    critical: { bg: 'bg-[#F2B8B5]', text: 'text-[#991B1B]', Icon: ShieldAlert, defaultText: 'Critical Alert' },
    rejected: { bg: 'bg-[#F2B8B5]', text: 'text-[#991B1B]', Icon: ShieldAlert, defaultText: 'Declined' },
    missed: { bg: 'bg-[#F2B8B5]', text: 'text-[#991B1B]', Icon: AlertTriangle, defaultText: 'Missed' },
    paused: { bg: 'bg-[#ECE9E2]', text: 'text-[#475569]', Icon: Clock, defaultText: 'Paused' },
    discontinued: { bg: 'bg-[#ECE9E2]', text: 'text-[#475569]', Icon: Info, defaultText: 'Discontinued' },
    deactivated: { bg: 'bg-[#ECE9E2]', text: 'text-[#475569]', Icon: Info, defaultText: 'Deactivated' },
    disconnected: { bg: 'bg-[#ECE9E2]', text: 'text-[#475569]', Icon: Info, defaultText: 'Disconnected' },
  };
  const cfg = map[status] ?? map['normal'];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label ?? cfg.defaultText}</span>
    </span>
  );
}

export function DataQualityTag({ status }: { status?: string | null }) {
  const s = (status ?? 'GOOD').toUpperCase();
  const cfg: Record<string, { bg: string; text: string; Icon: React.ComponentType<{ className?: string }> }> = {
    GOOD: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', Icon: CheckCircle2 },
    NOISY: { bg: 'bg-[#F6E5AE]', text: 'text-[#92400E]', Icon: AlertTriangle },
    MISSING: { bg: 'bg-[#F2B8B5]', text: 'text-[#991B1B]', Icon: WifiOff },
    STALE: { bg: 'bg-[#F5D5C5]', text: 'text-[#92400E]', Icon: Clock },
  };
  const c = cfg[s] ?? cfg['GOOD'];
  const Icon = c.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${c.bg} ${c.text}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>Quality: {s}</span>
    </span>
  );
}

export function AlertCategoryTag({ category }: { category?: string | null }) {
  const c = (category ?? 'MONITOR_WATCH').toUpperCase();
  const map: Record<string, { bg: string; text: string; label: string }> = {
    NONE: { bg: 'bg-[#DCEDE2]', text: 'text-[#166534]', label: 'Normal' },
    MONITOR_WATCH: { bg: 'bg-[#C9DFF0]', text: 'text-[#19324D]', label: 'Monitor Watch' },
    RECHECK: { bg: 'bg-[#F6E5AE]', text: 'text-[#92400E]', label: 'Recheck Requested' },
    CLINICAL_REVIEW: { bg: 'bg-[#F5D5C5]', text: 'text-[#92400E]', label: 'Clinical Review' },
    SOS_URGENT: { bg: 'bg-[#F2B8B5]', text: 'text-[#991B1B]', label: 'SOS Urgent' },
  };
  const item = map[c] ?? map['MONITOR_WATCH'];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${item.bg} ${item.text}`}
    >
      <span>{item.label}</span>
    </span>
  );
}

export function OfflineSyncBar({
  isOnline,
  simulatedOffline,
  onToggleOffline,
  pendingCount,
  syncing,
  lastSyncedAt,
  onSyncNow,
}: {
  isOnline: boolean;
  simulatedOffline: boolean;
  onToggleOffline: () => void;
  pendingCount: number;
  syncing: boolean;
  lastSyncedAt: string | null;
  onSyncNow: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onToggleOffline}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isOnline
            ? 'bg-[#DCEDE2] text-[#166534] hover:bg-[#CBE3D3]'
            : 'bg-[#F5D5C5] text-[#92400E] hover:bg-[#EFC3AD]'
        }`}
        title="Toggle offline edge buffering mode"
      >
        {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
        <span>{isOnline ? 'Online' : simulatedOffline ? 'Offline (Simulated)' : 'Offline'}</span>
      </button>

      {pendingCount > 0 && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={!isOnline || syncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D9D0F0] text-[#243B53] text-xs font-semibold hover:bg-[#CBC0EA] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span className="font-mono tabular-nums">
            {syncing ? 'Syncing…' : `Sync Queue (${pendingCount})`}
          </span>
        </button>
      )}

      {lastSyncedAt && pendingCount === 0 && (
        <span className="hidden xl:inline text-xs text-[#64748B] tabular-nums whitespace-nowrap">
          Synced {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  );
}

export function DemoDataNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl bg-[#D9D0F0]/55 text-[#243B53] border border-[#C8BCE8] ${
        compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <Info className="w-4 h-4 shrink-0" />
      <span className="font-medium">
        DEMO DATA · Simulated wearable readings for demonstration only, not physical hardware measurements.
      </span>
    </div>
  );
}

export function MedicalDisclaimerBanner() {
  return (
    <div className="rounded-[18px] bg-[#F5D5C5]/45 border border-[#EBC3AF] px-4 py-3 text-xs sm:text-sm text-[#92400E] flex items-start gap-3">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#92400E]" />
      <p>
        Clinical Decision Support Notice: NEWS2 scores, protected adaptive baselines, environmental readings, and demonstration thresholds are supportive monitoring aids and do not diagnose medical conditions. Always consult qualified medical professionals for concerning symptoms.
      </p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[20px] bg-white border border-[#E8E4DC] p-8 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-[#FAF9F6] border border-[#E8E4DC] flex items-center justify-center text-[#64748B]">
        <HeartPulse className="w-5 h-5" />
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="font-display font-semibold text-base text-[#243B53]">{title}</h3>
        <p className="text-sm text-[#64748B]">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function PortalShell({
  portalTheme,
  portalLabel,
  userName,
  userSubtitle,
  navItems,
  activeTab,
  onSelectTab,
  notifications,
  onMarkNotificationRead,
  onMarkAllRead,
  onLogout,
  headerActions,
  sidebarFooterExtra,
  children,
}: {
  portalTheme: 'patient' | 'doctor' | 'admin';
  portalLabel: string;
  userName: string;
  userSubtitle: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: number) => void;
  onMarkAllRead: () => void;
  onLogout: () => void;
  headerActions?: React.ReactNode;
  sidebarFooterExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const theme = {
    patient: {
      sidebarBg: 'bg-[#F5F2EC]',
      activeBg: 'bg-[#DCEDE2] text-[#166534]',
      accentBadge: 'bg-[#F5D5C5] text-[#92400E]',
      brandBg: 'bg-[#A8C3AD] text-[#19324D]',
    },
    doctor: {
      sidebarBg: 'bg-[#F5F4FA]',
      activeBg: 'bg-[#D9D0F0]/75 text-[#19324D]',
      accentBadge: 'bg-[#C9DFF0] text-[#19324D]',
      brandBg: 'bg-[#C9DFF0] text-[#19324D]',
    },
    admin: {
      sidebarBg: 'bg-[#F3F5F2]',
      activeBg: 'bg-[#DCEDE2] text-[#166534]',
      accentBadge: 'bg-[#D9D0F0] text-[#19324D]',
      brandBg: 'bg-[#D9D0F0] text-[#19324D]',
    },
  }[portalTheme];

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#475569] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-64 xl:w-72 shrink-0 flex-col justify-between border-r border-[#E6E2D8] ${theme.sidebarBg} p-5`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${theme.brandBg}`}>
                <HeartPulse className="w-5 h-5" />
              </span>
              <div className="leading-tight">
                <span className="block font-display font-bold text-base tracking-tight text-[#19324D]">
                  PulseCare
                </span>
                <span className="block text-[11px] text-[#64748B]">VitaGuard Engine</span>
              </div>
            </Link>
          </div>

          <div className="px-2">
            <p className="text-xs font-medium text-[#64748B]">{portalLabel}</p>
          </div>

          <nav className="space-y-1" aria-label="Portal Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? theme.activeBg
                      : 'text-[#475569] hover:bg-white/70 hover:text-[#19324D]'
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-xs font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-md bg-white/80 text-[#19324D]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#E6E2D8] space-y-3">
          {sidebarFooterExtra}
          <div className="px-2">
            <p className="text-sm font-semibold text-[#19324D] truncate">{userName}</p>
            <p className="text-xs text-[#64748B] truncate">{userSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#991B1B] hover:bg-[#F2B8B5]/45 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#343A40]/30 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className={`relative z-10 w-72 max-w-[85vw] ${theme.sidebarBg} p-5 flex flex-col justify-between`}>
            <div className="space-y-5 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-lg text-[#19324D]">PulseCare</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-xl text-[#334155] hover:bg-white/70"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        active ? theme.activeBg : 'text-[#475569] hover:bg-white/70'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="text-xs font-mono tabular-nums">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-2 pt-3 border-t border-[#E6E2D8]">
              {sidebarFooterExtra}
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#991B1B] hover:bg-[#F2B8B5]/45"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E6E2D8] px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#E6E2D8] bg-white text-[#243B53]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#64748B] truncate">
                {portalLabel} · {todayFormatted}
              </p>
              <h1 className="font-display font-bold text-base sm:text-lg text-[#19324D] truncate">
                Welcome back, {userName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {headerActions}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2.5 rounded-xl bg-white border border-[#E6E2D8] hover:bg-[#F5F2EC] transition-colors cursor-pointer"
                aria-label="Toggle notifications"
              >
                <Bell className="w-4 h-4 text-[#243B53]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-[#F2B8B5] text-[#991B1B] text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[75vh] overflow-y-auto rounded-[18px] bg-white border border-[#E6E2D8] shadow-[0_12px_32px_rgba(52,58,64,0.1)] p-4 z-50">
                  <div className="flex items-center justify-between pb-3 border-b border-[#EFECE4]">
                    <h2 className="font-display font-semibold text-sm text-[#243B53]">
                      Notifications ({unreadCount} unread)
                    </h2>
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="text-xs font-medium text-[#166534] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="divide-y divide-[#F2EFE8]">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[#64748B]">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => onMarkNotificationRead(n.id)}
                          className={`w-full text-left py-3 px-2 rounded-lg transition-colors cursor-pointer ${
                            n.isRead ? 'opacity-90' : 'bg-[#FAF9F6]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-semibold ${n.isRead ? 'text-[#475569]' : 'text-[#243B53]'}`}>
                              {n.title}
                            </span>
                            <span className="text-[11px] text-[#64748B] shrink-0 tabular-nums">
                              {new Date(n.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
