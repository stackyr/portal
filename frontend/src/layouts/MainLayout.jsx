import React, { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, ClipboardCheck, Layers, LayoutDashboard, Menu, Palette } from 'lucide-react';
import FloatingOrbs from '../components/glass/FloatingOrbs';
import TopGlassBar from './TopGlassBar';
import SideGlassNav from './SideGlassNav';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useDivision } from '../contexts/DivisionContext';
import { canAccessApprovalsHub, hasPermission, isNotificationForUser, PERMISSIONS } from '../utils/permissions';
import { PageLoadingScreen, TopProgressBar } from '../components/ui/LoadingSkeleton';

export default function MainLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { prefs } = useTheme();
  const { user } = useAuth();
  const { db, isFetching, triggerFetch } = useData();
  const { division } = useDivision();
  const location = useLocation();
  const mainRef = useRef(null);
  const isInstant = prefs.animationMode === 'none';

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    if (!isInstant) {
      triggerFetch(240, false);
    }
  }, [location.pathname, division, isInstant, triggerFetch]);

  // Silky momentum wheel smoothing on desktop canvas (preserves native touch physics on mobile)
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return undefined;
    const isTouchDevice = window.matchMedia?.('(pointer: coarse)').matches;
    const reduced =
      prefs.animationMode === 'none' ||
      prefs.animationMode === 'reduced' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || isTouchDevice) return undefined;

    let targetTop = el.scrollTop;
    let rafId = null;

    const hasNestedScroll = (node) => {
      let cur = node;
      while (cur && cur !== el) {
        const style = window.getComputedStyle(cur);
        const canScrollY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          cur.scrollHeight > cur.clientHeight + 2;
        if (canScrollY) return true;
        cur = cur.parentElement;
      }
      return false;
    };

    const step = () => {
      const diff = targetTop - el.scrollTop;
      if (Math.abs(diff) < 0.6) {
        el.scrollTop = targetTop;
        rafId = null;
        return;
      }
      el.scrollTop += diff * 0.16;
      rafId = requestAnimationFrame(step);
    };

    const onWheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (hasNestedScroll(e.target)) return;
      e.preventDefault();
      if (!rafId) targetTop = el.scrollTop;
      const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
      targetTop = Math.min(maxTop, Math.max(0, targetTop + e.deltaY));
      if (!rafId) {
        rafId = requestAnimationFrame(step);
      }
    };

    const onNativeScroll = () => {
      if (!rafId) targetTop = el.scrollTop;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', onNativeScroll, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', onNativeScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [prefs.animationMode]);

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

        <main ref={mainRef} className="flex-1 min-w-0 h-full overflow-y-auto glass-scroll touch-pan-y overscroll-y-contain p-5 sm:p-6 lg:p-8 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10">
          <div className={prefs.contentWidth === 'boxed' ? 'max-w-7xl mx-auto' : 'max-w-[1600px] mx-auto'}>
            <motion.div
              key={location.pathname}
              initial={isInstant ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14 }}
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
