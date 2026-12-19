import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Pill,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  PhoneCall,
  BarChart3,
  Settings,
  LogOut,
  Bell,
  BellRing,
  BellOff,
  Menu,
  X,
  AlertTriangle,
  Volume2,
  CheckCheck,
  FileText,
  Search,
} from 'lucide-react';
import { BrandLogo, Button, Badge } from '../components/ui';
import { residentService } from '../services/careService';
import { useAuth } from '../context/AuthContext';
import { useMedicationAlarms } from '../context/AlarmContext';
import { useNotifications } from '../context/NotificationContext';
import { formatISTClock, formatDateTimeIST, getInitials } from '../utils/formatters';
import AlarmModal from '../components/alarms/AlarmModal';
import EmergencyModal from '../components/emergency/EmergencyModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/residents', label: 'Residents', icon: Users },
  { to: '/medical-reports', label: 'Medical Reports', icon: FileText },
  { to: '/medications', label: 'Medications', icon: Pill },
  { to: '/schedule', label: 'Daily Schedule', icon: CalendarClock },
  { to: '/checklist', label: 'Medication Checklist', icon: CheckSquare },
  { to: '/records', label: 'Administration Records', icon: ClipboardList },
  { to: '/emergency', label: 'Emergency Doctors', icon: PhoneCall },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/dashboard': 'Dashboard',
  '/residents': 'Residents',
  '/medical-reports': 'Medical Reports',
  '/medications': 'Medications',
  '/schedule': 'Daily Schedule',
  '/checklist': 'Medication Checklist',
  '/records': 'Administration Records',
  '/emergency': 'Emergency Doctors',
  '/reports': 'Reports & Analytics',
  '/settings': 'Settings',
};

export default function AppLayout() {
  const { user, logout, isAdmin } = useAuth();
  const { audioUnlocked, alarmEnabled, enableAudio, bannerDismissed, setBannerDismissed } = useMedicationAlarms();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [clock, setClock] = useState(() => formatISTClock());
  const [quickQuery, setQuickQuery] = useState('');
  const [quickResults, setQuickResults] = useState([]);
  const [quickOpen, setQuickOpen] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const quickRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setClock(formatISTClock()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const handleClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
      if (quickRef.current && !quickRef.current.contains(e.target)) setQuickOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    const q = quickQuery.trim();
    if (!q) {
      setQuickResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await residentService.list({ search: q, limit: 6 });
        setQuickResults(res.residents || []);
        setQuickOpen(true);
      } catch {
        setQuickResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [quickQuery]);

  const pageTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/residents/') ? 'Resident Profile' : 'ElderCare');

  useEffect(() => {
    document.title = `${pageTitle} | ElderCare`;
  }, [pageTitle]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-primary text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BrandLogo light showTagline={false} size="sm" />
        <button
          type="button"
          className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-secondary text-white shadow-sm'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/80 transition-colors hover:bg-danger/20 hover:text-white"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-primary-dark/50" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-xl p-2 text-primary hover:bg-primary-50 lg:hidden"
            >
              <Menu className="h-6 w-6" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-primary sm:text-lg">{pageTitle}</p>
              <p className="hidden text-xs text-ink-muted sm:block">{clock} IST</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global quick resident search */}
            <div className="relative hidden md:block" ref={quickRef}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
              <input
                type="text"
                value={quickQuery}
                onFocus={() => quickQuery.trim() && setQuickOpen(true)}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Quick resident search…"
                className="min-h-[38px] w-52 rounded-xl border border-border bg-background pl-9 pr-3 text-xs text-ink focus:border-secondary focus:bg-surface focus:outline-none lg:w-64"
              />
              {quickOpen && quickQuery.trim() && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-border bg-surface p-2 shadow-xl">
                  {quickResults.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-ink-muted">No matching residents.</p>
                  ) : (
                    quickResults.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 hover:bg-background"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuickOpen(false);
                            setQuickQuery('');
                            navigate(`/residents/${r.id}`);
                          }}
                          className="min-w-0 text-left"
                        >
                          <p className="truncate text-xs font-bold text-primary">{r.name}</p>
                          <p className="text-[11px] text-ink-muted">
                            {r.resident_id} • Room {r.room_number}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickOpen(false);
                            setQuickQuery('');
                            navigate(`/medical-reports?resident_id=${r.id}`);
                          }}
                          className="shrink-0 rounded-lg bg-secondary-50 px-2 py-1 text-[11px] font-semibold text-secondary-dark hover:bg-secondary-100"
                        >
                          View medical reports
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Always-visible Emergency button */}
            <button
              type="button"
              onClick={() => setEmergencyOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-danger px-3 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-danger-dark sm:px-3.5 sm:text-sm"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Emergency</span>
            </button>

            {/* Alarm Status Indicator */}
            <button
              type="button"
              onClick={() => (!audioUnlocked ? enableAudio() : navigate('/settings'))}
              title={
                !alarmEnabled
                  ? 'Alarms are turned off in Settings'
                  : audioUnlocked
                  ? 'Alarm sound is ON'
                  : 'Click to enable alarm sound'
              }
              className={`hidden min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold sm:inline-flex ${
                alarmEnabled && audioUnlocked
                  ? 'border-success/30 bg-success-light text-success-dark'
                  : 'border-warning/35 bg-warning-light text-warning-dark'
              }`}
            >
              {alarmEnabled && audioUnlocked ? (
                <>
                  <BellRing className="h-4 w-4" /> Sound On
                </>
              ) : (
                <>
                  <BellOff className="h-4 w-4" /> {alarmEnabled ? 'Muted' : 'Off'}
                </>
              )}
            </button>

            {/* Notifications Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-primary hover:bg-primary-50"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-border bg-surface shadow-xl">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <span className="text-sm font-bold text-primary">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-secondary-dark hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-border overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm text-ink-muted">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.is_read) await markRead(n.id);
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`flex w-full flex-col gap-1 px-4 py-3 text-left text-sm transition-colors hover:bg-background ${
                            !n.is_read ? 'bg-secondary-50/60' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className={!n.is_read ? 'font-semibold text-primary' : 'text-ink'}>
                              {n.message}
                            </span>
                            {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-secondary" />}
                          </div>
                          <span className="text-xs text-ink-muted">{formatDateTimeIST(n.created_at)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Avatar Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex min-h-[40px] items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-1.5 hover:bg-primary-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-white">
                  {getInitials(user?.name)}
                </div>
                <div className="hidden text-left md:block">
                  <p className="max-w-[130px] truncate text-xs font-bold text-primary">{user?.name}</p>
                  <p className="text-[11px] capitalize text-ink-muted">{user?.role}</p>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-surface p-2 shadow-xl">
                  <div className="border-b border-border px-3 py-2">
                    <p className="truncate text-sm font-bold text-primary">{user?.name}</p>
                    <p className="truncate text-xs text-ink-muted">{user?.email}</p>
                    <Badge variant={isAdmin ? 'primary' : 'secondary'} className="mt-1.5 capitalize">
                      {user?.role}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-background"
                  >
                    <Settings className="h-4 w-4 text-ink-muted" /> Profile & Settings
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-danger hover:bg-danger-light"
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* One-time Audio Unlock Banner */}
        {alarmEnabled && !audioUnlocked && !bannerDismissed && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-warning/30 bg-warning-light px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 text-sm font-medium text-warning-dark">
              <Volume2 className="h-5 w-5 shrink-0" />
              <span>
                Browsers require one click to unlock sound. Enable alarm sounds to hear audible medication reminders while this tab is open.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" onClick={enableAudio}>
                Enable alarm sounds
              </Button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="rounded-lg p-1 text-warning-dark/70 hover:text-warning-dark"
                aria-label="Dismiss banner"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Global Alarm & Emergency Modals */}
      <AlarmModal />
      <EmergencyModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
    </div>
  );
}
