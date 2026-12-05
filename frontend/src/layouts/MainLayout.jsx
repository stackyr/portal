import React, { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowDown, Bell, ClipboardCheck, Layers, LayoutDashboard, Loader2, Menu, Palette, RefreshCw } from 'lucide-react';
import FloatingOrbs from '../components/glass/FloatingOrbs';
import TopGlassBar from './TopGlassBar';
import SideGlassNav from './SideGlassNav';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useDivision } from '../contexts/DivisionContext';
import { canAccessApprovalsHub, hasPermission, isNotificationForUser, PERMISSIONS } from '../utils/permissions';
import { PageLoadingScreen, TopProgressBar } from '../components/ui/LoadingSkeleton';

const PULL_THRESHOLD = 54;

export default function MainLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { prefs } = useTheme();
  const { user, refreshCurrentUser } = useAuth();
  const { db, isFetching, refresh } = useData();
  const { division } = useDivision();
  const location = useLocation();
  const mainRef = useRef(null);
  const touchStartYRef = useRef(0);
  const pullArmedRef = useRef(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const isInstant = prefs.animationMode === 'none';

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname, division]);

  const handleTouchStart = (e) => {
    if (pullRefreshing) return;
    if (!mainRef.current || mainRef.current.scrollTop > 1) return;
    if (e.touches?.length !== 1) return;
    if (e.target?.closest?.('[role="dialog"], input, textarea, select')) return;
    touchStartYRef.current = e.touches[0].clientY;
    pullArmedRef.current = true;
  };

  const handleTouchMove = (e) => {
    if (!pullArmedRef.current || pullRefreshing) return;
    if (!mainRef.current || mainRef.current.scrollTop > 1) {
      pullArmedRef.current = false;
      if (pullDistance !== 0) setPullDistance(0);
      return;
    }
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy <= 0) {
      if (pullDistance !== 0) setPullDistance(0);
      return;
    }
    if (dy > 8) {
      const resisted = Math.min(86, Math.round((dy - 8) * 0.48));
      setPullDistance(resisted);
    }
  };

  const handleTouchEnd = async () => {
    if (!pullArmedRef.current) return;
    pullArmedRef.current = false;
    if (pullDistance >= PULL_THRESHOLD && !pullRefreshing) {
      setPullRefreshing(true);
      setPullDistance(52);
      try {
        navigator.vibrate?.(12);
      } catch {}
      try {
        await Promise.all([refresh(true), refreshCurrentUser()]);
      } finally {
        setPullRefreshing(false);
        setPullDistance(0);
      }
      return;
    }
    setPullDistance(0);
  };

  const canWorkspaces = hasPermission(user, PERMISSIONS.WORKSPACE_READ);

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col relative">
      <TopProgressBar active={isFetching} />
      <FloatingOrbs />
      <TopGlassBar onOpenMobileNav={() => setMobileNavOpen(true)} />

      <div
        className={`relative z-10 flex flex-1 min-h-0 min-w-0 ${
          prefs.sidebarPosition === 'right' ? 'lg:flex-row-reverse' : 'lg:flex-row'
        }`}
      >
        <SideGlassNav mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />

        <main
          ref={mainRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex-1 min-w-0 h-full overflow-y-auto glass-scroll touch-pan-y overscroll-y-contain p-5 sm:p-6 lg:p-8 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10"
        >
          {(pullDistance > 0 || pullRefreshing) && (
            <div
              className="flex items-center justify-center overflow-hidden transition-[height,opacity] duration-150 ease-out"
              style={{ height: `${pullDistance}px`, opacity: Math.min(1, pullDistance / 36) }}
              aria-live="polite"
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-primary)] shadow-lg text-xs font-semibold text-[var(--text-primary)]">
                {pullRefreshing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin" />
                    <span>Refreshing workspace...</span>
                  </>
                ) : pullDistance >= PULL_THRESHOLD ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span className="text-[var(--accent-primary)]">Release to refresh</span>
                  </>
                ) : (
                  <>
                    <ArrowDown
                      className="w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform"
                      style={{ transform: `rotate(${Math.min(180, (pullDistance / PULL_THRESHOLD) * 180)}deg)` }}
                    />
                    <span className="text-[var(--text-secondary)]">Pull to refresh</span>
                  </>
                )}
              </div>
            </div>
          )}

          <div className={prefs.contentWidth === 'boxed' ? 'max-w-7xl mx-auto' : 'max-w-[1600px] mx-auto'}>
            <motion.div
              key={location.pathname}
              initial={isInstant ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.1 }}
            >
              <Suspense fallback={<PageLoadingScreen />}>
                <Outlet />
              </Suspense>
            </motion.div>

            <footer className="mt-10 pt-5 border-t border-[var(--border-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
              <span>{db.companySettings?.companyName || 'STACKYR Technologies Pvt. Ltd.'}</span>
              <div className="flex flex-wrap items-center gap-4">
                <Link to="/about" className="hover:text-[var(--accent-primary)] transition">About Company</Link>
                <Link to="/privacy-policy" className="hover:text-[var(--accent-primary)] transition">Privacy Policy</Link>
                <Link to="/terms" className="hover:text-[var(--accent-primary)] transition">Terms & Conditions</Link>
                <Link to="/staff-discipline" className="hover:text-[var(--accent-primary)] transition">Staff Discipline</Link>
              </div>
            </footer>
          </div>
        </main>
      </div>

      {/* Floating Liquid Glass Water-Drop Mobile Dock */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 max-w-md mx-auto z-30 water-dock px-2 py-1.5 flex items-center justify-around gap-1"
      >
        {[
          { to: '/dashboard', label: 'Home', icon: LayoutDashboard, show: true },
          { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, show: canAccessApprovalsHub(user, db.workspaces) },
          { to: '/workspaces', label: 'Squads', icon: Layers, show: canWorkspaces },
          {
            to: '/notifications',
            label: 'Alerts',
            icon: Bell,
            show: true,
            dot: (db.notifications || []).some((n) => !n.isRead && isNotificationForUser(n, user, division)),
          },
          { to: '/settings/appearance', label: 'Themes', icon: Palette, show: true },
        ]
          .filter((item) => item.show)
          .map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to !== '/dashboard' && location.pathname.startsWith(item.to));
            return (
              <NavLink key={item.to} to={item.to} className="relative flex-1 min-w-0">
                <motion.div
                  whileHover={isInstant ? undefined : { y: -3, scale: 1.07 }}
                  whileTap={isInstant ? undefined : { scale: 0.91 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.06]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobileDockWaterDrop"
                      transition={
                        isInstant
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 28, mass: 0.8 }
                      }
                      className="absolute inset-0 water-dock-drop"
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center">
                    <Icon className={`w-4 h-4 transition-transform ${active ? 'scale-110 text-[var(--accent-primary)]' : ''}`} />
                    {item.dot && (
                      <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-primary)]" />
                    )}
                  </span>
                  <span className="relative z-10 truncate">{item.label}</span>
                </motion.div>
              </NavLink>
            );
          })}

        <motion.button
          type="button"
          whileHover={isInstant ? undefined : { y: -3, scale: 1.07 }}
          whileTap={isInstant ? undefined : { scale: 0.91 }}
          transition={{ type: 'spring', stiffness: 450, damping: 24 }}
          onClick={() => setMobileNavOpen(true)}
          className="relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-full text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </motion.button>
      </nav>
    </div>
  );
}
