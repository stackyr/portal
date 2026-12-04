import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Palette,
  PanelLeft,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useDivision } from '../contexts/DivisionContext';
import { useTheme } from '../contexts/ThemeContext';
import { canAccessDivision, hasPermission, PERMISSIONS, ROLES } from '../utils/permissions';
import { getVisibleNavSections } from './navConfig';

const SECTION_DOT = {
  shared: 'bg-emerald-400',
  web: 'bg-cyan-400',
  apps: 'bg-indigo-400',
  system: 'bg-purple-400',
};

export default function SideGlassNav({ mobileOpen, onCloseMobile }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db } = useData();
  const { division } = useDivision();
  const { prefs, activeTheme, updatePref } = useTheme();

  const collapsed = Boolean(prefs.sidebarCollapsed);
  const sections = getVisibleNavSections(user, division, db.workspaces);
  const [collapsedSections, setCollapsedSections] = useState({});
  const canManageWorkspaces = hasPermission(user, PERMISSIONS.WORKSPACE_MANAGE);

  const sidebarWorkspaces = (db.workspaces || []).filter((ws) => {
    if (!canAccessDivision(user, ws.division)) return false;
    if (division !== 'ALL' && ws.division !== division) return false;
    if (user?.role === ROLES.STAFF && !ws.memberIds?.includes(user.id)) return false;
    return true;
  });

  const pendingApprovalsCount = (() => {
    if (!user) return 0;
    let count = 0;
    count += (db.tasks || []).filter((t) => {
      if (t.status !== 'REVIEW') return false;
      const ws = (db.workspaces || []).find((w) => w.id === t.workspaceId);
      if (ws && !canAccessDivision(user, ws.division)) return false;
      return user.role === ROLES.FOUNDER || user.role === ROLES.ADMIN || ws?.teamLeaderId === user.id;
    }).length;
    if (hasPermission(user, PERMISSIONS.LIBRARY_PUBLISH)) {
      count += (db.libraryItems || []).filter((i) => !i.isPublished && i.approvalStatus !== 'REJECTED' && canAccessDivision(user, i.division)).length;
    }
    if (hasPermission(user, PERMISSIONS.LEAVE_APPROVE)) {
      count += (db.leaves || []).filter((l) => l.status === 'PENDING').length;
    }
    if (hasPermission(user, PERMISSIONS.PAYROLL_APPROVE)) {
      count += (db.payrolls || []).filter((p) => p.status === 'FOUNDER_REVIEW').length;
    }
    if (hasPermission(user, PERMISSIONS.QUOTATION_APPROVE)) {
      count += (db.quotations || []).filter((q) => q.status === 'PENDING_FOUNDER').length;
    }
    if (hasPermission(user, PERMISSIONS.RELEASE_APPROVE)) {
      count += (db.apps || []).filter((a) => !a.founderReleaseApproved && a.releaseStage !== 'LIVE').length;
    }
    return count;
  })();

  const toggleSection = (secId) => {
    setCollapsedSections((prev) => ({ ...prev, [secId]: !prev[secId] }));
  };

  const borderEdge = prefs.sidebarPosition === 'right' ? 'border-l' : 'border-r';
  const sidebarStyleClass =
    prefs.sidebarStyle === 'solid'
      ? `${borderEdge} border-[var(--border-primary)] h-full`
      : prefs.sidebarStyle === 'floating'
      ? `liquid-glass rounded-2xl ${prefs.sidebarPosition === 'right' ? 'mr-3' : 'ml-3'} my-3 h-[calc(100%-1.5rem)]`
      : `${borderEdge} border-[var(--border-primary)] h-full`;

  const getSidebarThemeBackground = (isDrawer = false) => {
    const opacityMix =
      prefs.sidebarGlassOpacity === 'subtle' ? '68%' : prefs.sidebarGlassOpacity === 'strong' ? '95%' : '84%';
    const baseSurface = isDrawer ? 'var(--surface-elevated)' : 'var(--app-background-secondary)';

    switch (prefs.sidebarTheme) {
      case 'frosted-accent':
        return isDrawer
          ? `linear-gradient(180deg, color-mix(in srgb, var(--accent-primary) 14%, var(--surface-elevated)), color-mix(in srgb, var(--accent-secondary) 10%, var(--surface-elevated)))`
          : `linear-gradient(180deg, color-mix(in srgb, var(--accent-primary) 16%, var(--surface-secondary)), color-mix(in srgb, var(--accent-secondary) 12%, var(--surface-primary)))`;
      case 'obsidian':
        return `linear-gradient(180deg, rgba(8, 11, 20, 0.94), rgba(5, 7, 13, 0.98))`;
      case 'aurora':
        return `linear-gradient(170deg, color-mix(in srgb, var(--accent-primary) 18%, var(--app-background-secondary)), color-mix(in srgb, var(--accent-secondary) 20%, var(--app-background)) 55%, color-mix(in srgb, var(--accent-emerald) 14%, var(--app-background)))`;
      case 'emerald':
        return `linear-gradient(180deg, rgba(6, 78, 59, 0.38), rgba(6, 18, 16, 0.90))`;
      case 'custom': {
        const hex = prefs.sidebarCustomColor || '#0B1020';
        return isDrawer
          ? `color-mix(in srgb, ${hex} 92%, ${baseSurface})`
          : `color-mix(in srgb, ${hex} ${opacityMix}, transparent)`;
      }
      case 'match':
      default:
        if (isDrawer) {
          return 'color-mix(in srgb, var(--surface-elevated) 95%, var(--surface-secondary))';
        }
        return prefs.sidebarStyle === 'solid'
          ? 'var(--app-background-secondary)'
          : `color-mix(in srgb, var(--surface-elevated) ${opacityMix}, var(--surface-primary))`;
    }
  };

  const makeSidebarStyle = (isDrawer = false) => ({
    background: getSidebarThemeBackground(isDrawer),
    ...(prefs.sidebarStyle !== 'solid' || isDrawer
      ? {
          backdropFilter: 'blur(var(--glass-blur)) saturate(150%)',
          WebkitBackdropFilter: 'blur(var(--glass-blur)) saturate(150%)',
        }
      : {}),
  });

  const getNavItemClass = (isActive, isCompact) => {
    const base = 'group relative flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-medium transition-all duration-150';
    const compactCls = isCompact ? 'justify-center px-0' : '';
    if (!isActive) {
      return `${base} text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.05] border border-transparent ${compactCls}`;
    }
    if (prefs.sidebarActiveStyle === 'solid-accent') {
      return `${base} text-[#060913] font-semibold border border-[var(--accent-primary)] shadow-[0_6px_22px_-6px_var(--accent-primary)] ${compactCls}`;
    }
    if (prefs.sidebarActiveStyle === 'minimal-dot') {
      return `${base} text-[var(--accent-primary)] font-semibold bg-white/[0.04] border border-[var(--border-primary)] ${compactCls}`;
    }
    return `${base} text-[var(--text-primary)] bg-gradient-to-r from-[var(--accent-primary)]/20 to-[var(--accent-secondary)]/10 border border-[var(--accent-primary)]/45 shadow-[0_4px_20px_-8px_var(--accent-primary)] ${compactCls}`;
  };

  const navContent = (isMobile = false) => {
    const isCompact = collapsed && !isMobile;

    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Top Sidebar Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-primary)] shrink-0">
          {!isCompact && (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
                Navigation
              </span>
            </div>
          )}
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updatePref('sidebarCollapsed', !collapsed)}
              aria-label="Toggle sidebar"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`p-1.5 rounded-full bg-white/5 hover:bg-[var(--accent-primary)]/20 border border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer ${
                isCompact ? 'mx-auto' : 'ml-auto'
              }`}
            >
              {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Scrollable Navigation Sections */}
        <nav className="flex-1 min-h-0 overflow-y-auto glass-scroll touch-pan-y overscroll-contain px-2.5 py-3 space-y-4">
          {sections.map((sec) => {
            const secHidden = !isCompact && Boolean(collapsedSections[sec.id]);
            return (
              <div key={sec.id} className="space-y-1">
                {!isCompact ? (
                  <button
                    type="button"
                    onClick={() => toggleSection(sec.id)}
                    className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[var(--text-secondary)]/85 hover:text-[var(--text-primary)] transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full ${SECTION_DOT[sec.id] || 'bg-cyan-400'}`} />
                      {sec.label}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 ${secHidden ? '-rotate-90' : ''}`}
                    />
                  </button>
                ) : (
                  <div className="h-px bg-[var(--border-primary)] mx-2 my-2" />
                )}

                {!secHidden && (
                  <div className="space-y-0.5">
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          onClick={() => isMobile && onCloseMobile?.()}
                          title={isCompact ? item.label : undefined}
                          className={({ isActive }) => getNavItemClass(isActive, isCompact)}
                          style={({ isActive }) =>
                            isActive && prefs.sidebarActiveStyle === 'solid-accent'
                              ? {
                                  background:
                                    'linear-gradient(135deg, var(--accent-primary), color-mix(in srgb, var(--accent-secondary) 75%, var(--accent-primary)))',
                                }
                              : undefined
                          }
                        >
                          {({ isActive }) => (
                            <>
                              {isActive && !isCompact && prefs.sidebarActiveStyle !== 'solid-accent' && (
                                <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-primary)]" />
                              )}
                              <span
                                className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition ${
                                  isActive
                                    ? prefs.sidebarActiveStyle === 'solid-accent'
                                      ? 'bg-black/15 text-[#060913]'
                                      : 'bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]'
                                    : prefs.iconStyle === 'pill'
                                    ? 'bg-white/[0.05] text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)]'
                                    : prefs.iconStyle === 'duotone'
                                    ? 'text-[var(--accent-primary)]'
                                    : 'text-current group-hover:text-[var(--accent-primary)]'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              {!isCompact && (
                                <span className="flex-1 flex items-center justify-between gap-2 min-w-0">
                                  <span className="truncate">{item.label}</span>
                                  {item.approvalsHub && pendingApprovalsCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-primary)] text-[#060913] shrink-0">
                                      {pendingApprovalsCount}
                                    </span>
                                  )}
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Project Team-Wise Progress & Manage Section */}
          {!isCompact && sidebarWorkspaces.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-primary)] space-y-2">
              <div className="flex items-center justify-between px-2.5">
                <button
                  type="button"
                  onClick={() => toggleSection('team_progress')}
                  className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[var(--text-secondary)]/85 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                  Team Progress ({sidebarWorkspaces.length})
                </button>
                {canManageWorkspaces && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isMobile) onCloseMobile?.();
                      navigate('/workspaces');
                    }}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/35 hover:bg-[var(--accent-primary)]/25 cursor-pointer"
                  >
                    Manage
                  </button>
                )}
              </div>

              {!collapsedSections.team_progress && (
                <div className="space-y-1.5 px-1">
                  {sidebarWorkspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        if (isMobile) onCloseMobile?.();
                        navigate(`/workspaces/${ws.id}`);
                      }}
                      className="w-full text-left p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-[var(--border-primary)] hover:border-[var(--accent-primary)]/50 transition space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                          {ws.name}
                        </span>
                        <span className="text-[10px] font-bold text-[var(--accent-primary)] shrink-0">
                          {ws.progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${ws.progressPercent}%`,
                            background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                        <span className="truncate">{ws.division} • {ws.memberIds?.length || 0} members</span>
                        <span className="truncate">{ws.status || ws.stage}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Bottom Modern Glass Footer Card */}
        <div
          className={`p-2.5 border-t border-[var(--border-primary)] shrink-0 ${
            isMobile ? 'pb-[calc(0.65rem+env(safe-area-inset-bottom))]' : ''
          }`}
        >
          {!isCompact ? (
            <div className="w-full p-2 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (isMobile) onCloseMobile?.();
                  navigate('/settings/appearance');
                }}
                className="flex-1 flex items-center gap-2.5 min-w-0 p-0.5 rounded-xl hover:opacity-90 transition cursor-pointer"
                title="Open Theme Gallery"
              >
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] shrink-0">
                  <Palette className="w-4 h-4" />
                </div>
                <div className="text-left min-w-0">
                  <div className="text-[11px] font-bold text-[var(--text-primary)] truncate">{activeTheme.name}</div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    {user?.role} • {division} Scope
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isMobile) onCloseMobile?.();
                  navigate('/settings/appearance?tab=sidebar');
                }}
                title="Customize Sidebar Theme & Style"
                className="p-2 rounded-xl hover:bg-[var(--accent-primary)]/20 text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition cursor-pointer shrink-0"
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              title={`Theme: ${activeTheme.name} (Click for Sidebar & Theme Settings)`}
              onClick={() => navigate('/settings/appearance?tab=sidebar')}
              className="w-10 h-10 mx-auto rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] flex items-center justify-center text-[var(--accent-primary)] transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Pinned Sidebar */}
      <aside
        style={makeSidebarStyle(false)}
        className={`hidden lg:flex flex-col shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[78px]' : 'w-[268px]'
        } ${sidebarStyleClass}`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile Slide-Out Drawer (Portaled to document.body above TopBar & Bottom Dock) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileOpen && (
              <div className="fixed inset-0 z-[70] lg:hidden flex">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={onCloseMobile}
                  className="fixed inset-0 bg-black/45 backdrop-blur-md"
                />
                <motion.aside
                  initial={{ x: -290 }}
                  animate={{ x: 0 }}
                  exit={{ x: -290 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  className="relative z-10 w-72 max-w-[85vw] h-[100dvh] liquid-glass rounded-none rounded-r-3xl border-y-0 border-l-0 flex flex-col"
                  style={makeSidebarStyle(true)}
                >
                  {navContent(true)}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
