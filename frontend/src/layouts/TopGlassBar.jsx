import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Download,
  LogOut,
  Menu,
  Palette,
  Search,
  Share,
  Sparkles,
  User,
  Layers,
  Globe,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useDivision } from '../contexts/DivisionContext';
import { useData } from '../contexts/DataContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import WaterPillButton from '../components/glass/WaterPillButton';
import {
  canAccessApprovalsHub,
  canAccessDivision,
  canViewEmployeeProfile,
  hasPermission,
  isNotificationForUser,
  PERMISSIONS,
} from '../utils/permissions';
import GlassDropdown from '../components/ui/GlassDropdown';
import GlassModal from '../components/modals/GlassModal';
import SearchInput from '../components/ui/SearchInput';
import Badge from '../components/ui/Badge';
import UserAvatar from '../components/shared/UserAvatar';
import BrandLogo from '../components/shared/BrandLogo';

const DIV_META = {
  ALL: { label: 'All Divisions', short: 'ALL', icon: Layers },
  WEB: { label: 'STACKYR Web', short: 'WEB', icon: Globe },
  APPS: { label: 'STACKYR Apps', short: 'APPS', icon: Smartphone },
};

export default function TopGlassBar({ onOpenMobileNav }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { division, setDivision, allowedDivisions } = useDivision();
  const { db, runAction, service } = useData();
  const { allThemes, activeTheme, selectTheme, prefs } = useTheme();
  const { toast } = useToast();
  const { isInstalled, isIos, canInstallNative, guideOpen, setGuideOpen, triggerInstall } = usePwaInstall();

  const brandShort = db.companySettings?.brandShortName || 'STACKYR';
  const brandAppName = brandShort.toUpperCase().includes('OS') ? brandShort : `${brandShort} OS`;
  const appIconPreview = db.companySettings?.companyLogo || '/icons/icon-192.png';

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Role & division filtered notifications (supports direct recipientUserIds + role targeting)
  const visibleNotifications = useMemo(() => {
    return (db.notifications || []).filter((n) => isNotificationForUser(n, user, division));
  }, [db.notifications, user, division]);

  const canApprovals = canAccessApprovalsHub(user, db.workspaces);

  const unreadCount = visibleNotifications.filter((n) => !n.isRead).length;

  // Permission & division aware global search
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results = [];

    // Workspaces
    (db.workspaces || []).forEach((ws) => {
      if (!canAccessDivision(user, ws.division)) return;
      if (division !== 'ALL' && ws.division !== division) return;
      if (ws.name.toLowerCase().includes(q) || ws.clientOrAppInfo.toLowerCase().includes(q)) {
        results.push({ type: 'Workspace', title: ws.name, sub: `${ws.division} • ${ws.stage}`, path: `/workspaces/${ws.id}` });
      }
    });

    // Tasks
    (db.tasks || []).forEach((t) => {
      const ws = db.workspaces.find((w) => w.id === t.workspaceId);
      if (ws && !canAccessDivision(user, ws.division)) return;
      if (ws && division !== 'ALL' && ws.division !== division) return;
      if (t.title.toLowerCase().includes(q)) {
        results.push({ type: 'Task', title: t.title, sub: `${t.status} • ${t.priority}`, path: `/tasks/${t.id}` });
      }
    });

    // Employees
    if (hasPermission(user, PERMISSIONS.EMPLOYEE_READ)) {
      (db.users || []).forEach((u) => {
        if (!canViewEmployeeProfile(user, u, db.workspaces || [])) return;
        if (u.name.toLowerCase().includes(q) || u.designation.toLowerCase().includes(q) || u.employeeId.toLowerCase().includes(q)) {
          results.push({ type: 'Employee', title: u.name, sub: `${u.employeeId} • ${u.designation}`, path: `/employees/${u.id}` });
        }
      });
    }

    // Library
    if (hasPermission(user, PERMISSIONS.LIBRARY_READ_AUTHORIZED)) {
      (db.libraryItems || []).forEach((l) => {
        if (!canAccessDivision(user, l.division)) return;
        if (division !== 'ALL' && l.division !== division) return;
        if (l.title.toLowerCase().includes(q) || l.techStack.join(' ').toLowerCase().includes(q)) {
          results.push({
            type: 'Library',
            title: l.title,
            sub: `${l.category} • ${l.version}`,
            path: l.division === 'APPS' ? '/apps/starters' : `/web/library/${l.id}`,
          });
        }
      });
    }

    // Apps
    if (canAccessDivision(user, 'APPS') && (division === 'ALL' || division === 'APPS')) {
      (db.apps || []).forEach((a) => {
        if (a.name.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q)) {
          results.push({ type: 'App', title: a.name, sub: `${a.platform} • ${a.releaseStage}`, path: `/apps/studio/${a.id}` });
        }
      });
    }

    // Documents
    if (canAccessDivision(user, 'WEB') && (division === 'ALL' || division === 'WEB')) {
      (db.documents || []).forEach((d) => {
        if (d.title.toLowerCase().includes(q)) {
          results.push({ type: 'Document', title: d.title, sub: `${d.documentType} • ${d.status}`, path: '/web/documents' });
        }
      });
    }

    return results.slice(0, 12);
  }, [searchQuery, db, user, division]);

  const quickThemes = allThemes.slice(0, 6);

  const navBgClass =
    prefs.topNavStyle === 'minimal'
      ? 'bg-transparent border-b border-[var(--border-primary)]'
      : prefs.topNavStyle === 'accent'
      ? 'bg-[var(--surface-primary)] border-b border-[var(--accent-primary)]/40'
      : 'bg-[var(--surface-primary)] border-b border-[var(--border-primary)]';

  const navBlurStyle =
    prefs.topNavStyle === 'minimal'
      ? undefined
      : {
          backdropFilter: 'blur(var(--glass-blur)) saturate(140%)',
          WebkitBackdropFilter: 'blur(var(--glass-blur)) saturate(140%)',
        };

  return (
    <>
      <header
        style={navBlurStyle}
        className={`relative shrink-0 z-30 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 ${navBgClass}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-full border border-[var(--border-primary)] bg-[var(--surface-secondary)] text-[var(--text-primary)]"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div
            onClick={() => navigate('/dashboard')}
            className="cursor-pointer min-w-0"
          >
            <BrandLogo showSubtitle subtitleOverride={DIV_META[division]?.label} />
          </div>

          {/* Liquid Glass Division Switcher */}
          <div className="hidden md:flex items-center gap-1 p-1 ml-3 rounded-full bg-[var(--surface-secondary)] border border-[var(--border-primary)]">
            {allowedDivisions.map((divKey) => {
              const meta = DIV_META[divKey];
              const Icon = meta.icon;
              const active = division === divKey;
              return (
                <button
                  key={divKey}
                  type="button"
                  onClick={() => {
                    setDivision(divKey);
                    toast.info('Division Switched', `Active scope: ${meta.label}`);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-primary)]/20 text-[var(--text-primary)] border border-[var(--accent-primary)]/50 shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {/* Global Search Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-xs text-[var(--text-secondary)] transition cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Search STACKYR...</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded-md bg-white/5 border border-[var(--border-primary)]">
              Ctrl K
            </kbd>
          </button>

          {/* App Install Button (Mobile + Desktop PWA) */}
          {!isInstalled && (
            <button
              type="button"
              onClick={async () => {
                const res = await triggerInstall();
                if (res?.outcome === 'accepted') {
                  toast.success('STACKYR Installed', 'App added to your device home screen.');
                }
              }}
              aria-label="Install STACKYR App"
              title="Install STACKYR OS as App"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 hover:bg-[var(--accent-primary)]/25 text-xs font-semibold text-[var(--accent-primary)] transition cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">Install App</span>
            </button>
          )}

          {/* Water-Drop Notification Bell */}
          <GlassDropdown
            trigger={
              <button
                type="button"
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-full flex items-center justify-center bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center bg-[var(--accent-primary)] text-[#060913] shadow">
                    {unreadCount}
                  </span>
                )}
              </button>
            }
          >
            {(close) => (
              <div className="w-full sm:w-80 p-1 space-y-2">
                <div className="flex items-center justify-between px-2 py-1.5 border-b border-[var(--border-primary)]">
                  <span className="text-xs font-bold text-[var(--text-primary)]">Notifications ({unreadCount} unread)</span>
                  <button
                    type="button"
                    onClick={async () => await runAction(service.markAllNotificationsReadForUser, user, division)}
                    className="text-[11px] text-[var(--accent-primary)] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-3 h-3" /> Mark all
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto glass-scroll space-y-1">
                  {visibleNotifications.slice(0, 8).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={async () => {
                        await runAction(service.markNotificationRead, n.id);
                        close();
                        if (n.link) navigate(n.link);
                      }}
                      className={`w-full text-left p-2.5 rounded-2xl transition cursor-pointer ${
                        n.isRead ? 'opacity-65 hover:bg-white/5' : 'bg-[var(--accent-primary)]/10 hover:bg-[var(--accent-primary)]/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{n.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {n.category && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-white/10 text-[var(--accent-primary)]">
                              {n.category}
                            </span>
                          )}
                          {!n.isRead && <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)]" />}
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">{n.message}</p>
                    </button>
                  ))}
                  {visibleNotifications.length === 0 && (
                    <p className="text-xs text-center text-[var(--text-secondary)] py-6">No notifications in this scope.</p>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1 border-t border-[var(--border-primary)]">
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate('/notifications');
                    }}
                    className="flex-1 py-2 text-center text-xs font-semibold text-[var(--accent-primary)] hover:bg-white/5 rounded-xl cursor-pointer"
                  >
                    All Notifications
                  </button>
                  {canApprovals && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate('/approvals');
                      }}
                      className="flex-1 py-2 text-center text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10 rounded-xl cursor-pointer"
                    >
                      Approvals Hub
                    </button>
                  )}
                </div>
              </div>
            )}
          </GlassDropdown>

          {/* Profile & Quick Appearance Dropdown */}
          <GlassDropdown
            trigger={
              <div className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 rounded-full bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] transition cursor-pointer">
                <UserAvatar user={user} size="sm" />
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold text-[var(--text-primary)] max-w-[110px] truncate">{user?.name}</div>
                  <div className="text-[10px] text-[var(--accent-primary)] font-medium">{user?.role}</div>
                </div>
              </div>
            }
          >
            {(close) => (
              <div className="w-full sm:w-64 p-1 space-y-2">
                <div className="px-2.5 py-2 rounded-2xl bg-white/5 border border-[var(--border-primary)] flex items-center gap-2.5">
                  <UserAvatar user={user} size="md" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">{user?.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">{user?.designation}</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Badge>{user?.role}</Badge>
                      <Badge tone="cyan">{user?.division}</Badge>
                    </div>
                  </div>
                </div>

                {/* Mobile Division Switcher inside profile menu */}
                {allowedDivisions.length > 1 && (
                  <div className="md:hidden px-1 space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] px-1.5">Division</span>
                    <div className="flex gap-1">
                      {allowedDivisions.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDivision(d)}
                          className={`flex-1 py-1 rounded-full text-[11px] font-semibold border ${
                            division === d
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]'
                              : 'border-[var(--border-primary)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Theme Switcher */}
                <div className="px-1.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1"><Sparkles className="w-3 h-3 text-[var(--accent-primary)]" /> Quick Theme</span>
                    <span>{activeTheme.name}</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {quickThemes.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        title={t.name}
                        onClick={() => selectTheme(t.id)}
                        className={`h-6 rounded-full border-2 transition cursor-pointer ${
                          activeTheme.id === t.id ? 'border-[var(--accent-primary)] scale-110' : 'border-white/20'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${t.appBackground} 40%, ${t.accentPrimary} 100%)`,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="border-t border-[var(--border-primary)] pt-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate('/settings/profile');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" /> Profile & 2FA Security
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      navigate('/settings/appearance');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
                  >
                    <Palette className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Appearance & Themes
                  </button>
                  {hasPermission(user, PERMISSIONS.SETTINGS_COMPANY) && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate('/settings/company');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Company Policies
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              </div>
            )}
          </GlassDropdown>
        </div>
      </header>

      {/* Global Search Modal */}
      <GlassModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global STACKYR Search"
        subtitle={`Searching authorized ${division} records for ${user?.role}`}
      >
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search projects, tasks, employees, library, apps, documents..."
        />
        <div className="max-h-80 overflow-y-auto glass-scroll space-y-2 mt-2">
          {!searchQuery.trim() && (
            <p className="text-xs text-[var(--text-secondary)] text-center py-8">
              Type a keyword to search across your authorized divisions and modules.
            </p>
          )}
          {searchQuery.trim() && searchResults.length === 0 && (
            <p className="text-xs text-[var(--text-secondary)] text-center py-8">
              No authorized records matched "{searchQuery}".
            </p>
          )}
          {searchResults.map((res, idx) => (
            <button
              key={`${res.path}-${idx}`}
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
                navigate(res.path);
              }}
              className="w-full flex items-center justify-between p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-left transition cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">{res.title}</div>
                <div className="text-xs text-[var(--text-secondary)]">{res.sub}</div>
              </div>
              <Badge tone="cyan">{res.type}</Badge>
            </button>
          ))}
        </div>
      </GlassModal>

      {/* Mobile & Browser App Install Guide Modal */}
      <GlassModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title={`Install ${brandAppName} App`}
        subtitle={`Add ${brandShort} to your phone or desktop home screen with native standalone window`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)]">
            <img
              src={appIconPreview}
              alt={`${brandShort} App Icon`}
              className="w-12 h-12 rounded-2xl object-cover shadow-lg shrink-0 border border-white/15 bg-white/5"
            />
            <div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {db.companySettings?.companyName || `${brandShort} Master OS`}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">Fast launch • Full-screen app icon • Real-time sync</div>
            </div>
          </div>

          {isIos ? (
            <ol className="space-y-2.5 text-xs text-[var(--text-secondary)] list-decimal pl-5">
              <li>
                Tap the <strong className="text-[var(--text-primary)] inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Share</strong> button in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and tap <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="text-[var(--text-primary)]">Add</strong> in the top-right corner to install {brandAppName}.
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5 text-xs text-[var(--text-secondary)] list-decimal pl-5">
              <li>
                {canInstallNative
                  ? 'Tap Install Now below to confirm native browser installation.'
                  : 'Open your browser menu (⋮ in Chrome/Android Edge or install icon in the address bar).'}
              </li>
              <li>
                Tap <strong className="text-[var(--text-primary)]">Install app</strong> or <strong className="text-[var(--text-primary)]">Add to Home screen</strong>.
              </li>
              <li>
                Launch <strong className="text-[var(--text-primary)]">{brandAppName}</strong> directly from your home screen with your company app icon.
              </li>
            </ol>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <WaterPillButton variant="ghost" onClick={() => setGuideOpen(false)}>
              Close
            </WaterPillButton>
            {canInstallNative && (
              <WaterPillButton
                onClick={async () => {
                  const res = await triggerInstall();
                  if (res?.outcome === 'accepted') {
                    setGuideOpen(false);
                    toast.success(`${brandAppName} Installed`, 'App added to your device with your company icon.');
                  }
                }}
              >
                <Download className="w-4 h-4" /> Install Now
              </WaterPillButton>
            )}
          </div>
        </div>
      </GlassModal>
    </>
  );
}
