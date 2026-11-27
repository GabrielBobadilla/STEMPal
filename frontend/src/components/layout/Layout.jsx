import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  LayoutDashboard,
  Cpu,
  Layers,
  CircleHelp,
  Grid2X2,
  Users,
  Clock,
  Coffee,
  History,
  Trophy,
  Bell,
  LogOut,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';

const navSections = [
  {
    title: 'Overview',
    items: [
      { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'AI Learning',
    items: [
      { path: '/reviewer', label: 'AI Reviewer', icon: Cpu },
      { path: '/flashcards', label: 'Flashcards', icon: Layers },
      { path: '/quiz', label: 'Quiz', icon: CircleHelp },
      { path: '/crossword', label: 'Crossword', icon: Grid2X2 },
      { path: '/multiplayer', label: 'Multiplayer Quiz', icon: Users },
    ],
  },
  {
    title: 'Focus',
    items: [
      { path: '/pomodoro', label: 'Pomodoro', icon: Clock },
      { path: '/breaks', label: 'Smart Break', icon: Coffee },
    ],
  },
  {
    title: 'Progress',
    items: [
      { path: '/history', label: 'History', icon: History },
      { path: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    ],
  },
];

const allNavItems = navSections.flatMap((section) => section.items);

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { user, logout } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isActive = (path) =>
    location.pathname === path || (path === '/quiz' && location.pathname === '/quiz-results');

  const activeItem = allNavItems.find((item) => isActive(item.path));
  const activeSection = navSections.find((section) => section.items.some((item) => isActive(item.path)));
  const pageTitle = activeItem?.label || 'Dashboard';
  const sectionTitle = activeSection?.title || 'Overview';
  const initials = user?.fullname?.charAt(0)?.toUpperCase() || 'U';

  return (
    <div className="min-h-screen flex">
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[280px] flex-shrink-0 transform p-3 transition-all duration-300 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:mr-3 ${
          collapsed ? 'lg:w-[88px]' : 'lg:w-[280px]'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-full w-full flex-col overflow-hidden rounded-[28px] border border-[var(--glass-border)] bg-[var(--glass-bg)] shadow-[var(--shadow-lg)] backdrop-blur-2xl">
          {/* Brand */}
          <div className={`flex items-center gap-3 px-4 pt-6 pb-4 ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}>
            <Link
              to="/dashboard"
              onClick={() => setSidebarOpen(false)}
              className="group flex items-center gap-3"
              title="STEMPal dashboard"
            >
              <div className="relative h-11 w-11 shrink-0 rounded-2xl p-[1px] hero-gradient shadow-lg">
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-[var(--glass-bg-strong)]">
                  <img src="/stempal-logo-new.png" alt="STEMPal" className="h-full w-full object-cover" />
                </div>
              </div>
              {!collapsed && (
                <div className="min-w-0 transition-opacity duration-200">
                  <p className="truncate text-lg font-bold leading-tight gradient-text">STEMPal</p>
                  <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                    Smart Study Platform
                  </p>
                </div>
              )}
            </Link>
          </div>

          {/* AI status */}
          <div className={`px-4 pb-3 ${collapsed ? 'lg:px-0' : ''}`}>
            <div className={`flex items-center gap-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]/50 py-2 ${collapsed ? 'lg:justify-center' : 'px-3'}`}>
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              {!collapsed && (
                <span className="flex items-center gap-1.5 truncate text-[11px] font-medium text-[var(--text-secondary)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Gemini AI connected
                </span>
              )}
            </div>
          </div>

          {/* Navigation */}
          <nav className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-1.5 pb-4">
            {navSections.map((section) => (
              <div key={section.title} className="mb-5">
                {!collapsed && (
                  <p className="mb-2 px-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--text-secondary)]/60">
                    {section.title}
                  </p>
                )}
                <ul className="space-y-1.5">
                  {section.items.map((item) => {
                    const active = isActive(item.path);
                    return (
                      <li key={item.path}>
                        <Link
                          to={item.path}
                          onClick={() => setSidebarOpen(false)}
                          title={collapsed ? item.label : undefined}
                          className={`group relative flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-all duration-200 ${
                            collapsed ? 'lg:justify-center lg:px-0' : ''
                          } ${
                            active
                              ? 'text-white shadow-lg shadow-[var(--glow-blue)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]/70 hover:text-[var(--text-primary)]'
                          }`}
                          style={
                            active
                              ? { background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)' }
                              : undefined
                          }
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-[var(--bg-secondary)]/80 text-[var(--text-secondary)] group-hover:text-[var(--primary)]'
                            }`}
                          >
                            <item.icon className="h-[18px] w-[18px]" strokeWidth={2} />
                          </span>
                          {!collapsed && (
                            <>
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.label}</span>
                              {active && <ChevronRight className="h-4 w-4 shrink-0 text-white/75" />}
                            </>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {/* Profile */}
          <div className={`border-t border-[var(--glass-border)] px-4 py-3 ${collapsed ? 'lg:px-2' : ''}`}>
            <Link
              to="/profile"
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-[var(--bg-secondary)]/70 ${
                collapsed ? 'lg:justify-center' : ''
              }`}
              title={collapsed ? 'Your profile' : undefined}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full hero-gradient text-xs font-bold text-white shadow-md">
                {user?.profile_picture ? (
                  <img src={user.profile_picture} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials
                )}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">
                    {user?.fullname || 'Student'}
                  </span>
                  <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                    {user?.role === 'admin' ? 'Administrator' : 'Student account'}
                  </span>
                </span>
              )}
            </Link>
            <button
              onClick={handleLogout}
              className={`mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-rose-400 transition-colors hover:bg-rose-500/10 ${
                collapsed ? 'lg:justify-center lg:px-0' : ''
              }`}
              title={collapsed ? 'Logout' : undefined}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 mb-6 flex h-[72px] items-center gap-3 border-b border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-3 backdrop-blur-2xl sm:px-6 lg:px-8">
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] transition-colors hover:text-[var(--primary)] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] transition-colors hover:text-[var(--primary)] lg:flex"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--text-secondary)]/70">
              <span>STEMPal</span>
              <ChevronRight className="h-3 w-3" />
              <span className="truncate">{sectionTitle}</span>
            </div>
            <h2 className="truncate text-base font-bold text-[var(--text-primary)]">{pageTitle}</h2>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] transition-all hover:text-[var(--primary)] hover:shadow-md"
            >
              <Bell className="h-[18px] w-[18px]" />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500" />
            </Link>
            <button
              onClick={toggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] transition-all hover:text-[var(--primary)] hover:shadow-md"
            >
              {darkMode ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <Link
              to="/profile"
              aria-label="Your profile"
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl hero-gradient text-xs font-bold text-white shadow-md"
            >
              {user?.profile_picture ? (
                <img src={user.profile_picture} alt="" className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </Link>
          </div>
        </header>

        <main className="px-4 pb-10 sm:px-6 lg:px-8">
          <div className="app-container animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
