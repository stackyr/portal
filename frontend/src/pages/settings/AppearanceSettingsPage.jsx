import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  Heart,
  Layout,
  Loader2,
  Palette,
  PanelLeft,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { ROLES } from '../../utils/permissions';
import { ACCENT_PRESETS, DEFAULT_APPEARANCE_PREFS, validateThemeConfig } from '../../styles/themes';
import { apiClient, HAS_PUBLIC_CONFIG_API, USE_MOCK_API } from '../../services/api';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import SearchInput from '../../components/ui/SearchInput';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

const CUSTOM_STARTER_PALETTES = [
  {
    id: 'cosmic',
    label: 'Cosmic Dark',
    mode: 'dark',
    appBackground: '#070B19',
    accentPrimary: '#22D3EE',
    accentSecondary: '#6366F1',
    accentEmerald: '#34D399',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    surfacePrimary: 'rgba(255, 255, 255, 0.05)',
    borderPrimary: 'rgba(255, 255, 255, 0.14)',
  },
  {
    id: 'emerald',
    label: 'Emerald Vault',
    mode: 'dark',
    appBackground: '#04120E',
    accentPrimary: '#10B981',
    accentSecondary: '#34D399',
    accentEmerald: '#22D3EE',
    textPrimary: '#ECFDF5',
    textSecondary: '#86EFAC',
    surfacePrimary: 'rgba(16, 185, 129, 0.06)',
    borderPrimary: 'rgba(16, 185, 129, 0.22)',
  },
  {
    id: 'royal',
    label: 'Royal Plum',
    mode: 'dark',
    appBackground: '#0E071B',
    accentPrimary: '#A78BFA',
    accentSecondary: '#EC4899',
    accentEmerald: '#34D399',
    textPrimary: '#F5F3FF',
    textSecondary: '#C4B5FD',
    surfacePrimary: 'rgba(167, 139, 250, 0.06)',
    borderPrimary: 'rgba(167, 139, 250, 0.22)',
  },
  {
    id: 'sand',
    label: 'Warm Sand',
    mode: 'light',
    appBackground: '#FBF7F0',
    accentPrimary: '#B45309',
    accentSecondary: '#78350F',
    accentEmerald: '#047857',
    textPrimary: '#292524',
    textSecondary: '#6B5E53',
    surfacePrimary: 'rgba(255, 252, 246, 0.76)',
    borderPrimary: 'rgba(120, 53, 15, 0.14)',
  },
  {
    id: 'arctic',
    label: 'Arctic Sky',
    mode: 'light',
    appBackground: '#F0F7FF',
    accentPrimary: '#0284C7',
    accentSecondary: '#6366F1',
    accentEmerald: '#059669',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    surfacePrimary: 'rgba(255, 255, 255, 0.72)',
    borderPrimary: 'rgba(2, 132, 199, 0.16)',
  },
  {
    id: 'rose',
    label: 'Rose Pearl',
    mode: 'light',
    appBackground: '#FFF5F7',
    accentPrimary: '#DB2777',
    accentSecondary: '#9333EA',
    accentEmerald: '#059669',
    textPrimary: '#1F1221',
    textSecondary: '#6B4C62',
    surfacePrimary: 'rgba(255, 255, 255, 0.78)',
    borderPrimary: 'rgba(219, 39, 119, 0.15)',
  },
];

function safePickerHex(val, fallback = '#22D3EE') {
  const s = String(val || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    const toH = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `#${toH(m[1])}${toH(m[2])}${toH(m[3])}`;
  }
  return fallback;
}

function extractAlpha(val, fallback = 0.08) {
  const m = String(val || '').match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/i);
  if (!m) return fallback;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.max(0.02, Math.min(0.95, n)) : fallback;
}

function hexToRgba(hex, alpha = 0.08) {
  const h = safePickerHex(hex, '#FFFFFF').slice(1);
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha).toFixed(2)})`;
}

export default function AppearanceSettingsPage() {
  const { user } = useAuth();
  const { runAction, service } = useData();
  const {
    prefs,
    companyDefaultConfig,
    refreshCompanyDefault,
    allThemes,
    activeTheme,
    selectTheme,
    updatePref,
    updateMultiplePrefs,
    toggleFavoriteTheme,
    saveCustomTheme,
    deleteCustomTheme,
    duplicateTheme,
    resetAppearance,
  } = useTheme();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState(
    ['gallery', 'controls', 'sidebar', 'layout'].includes(initialTab) ? initialTab : 'gallery'
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && ['gallery', 'controls', 'sidebar', 'layout'].includes(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const handleTabChange = (nextTab) => {
    setTab(nextTab);
    setSearchParams(nextTab === 'gallery' ? {} : { tab: nextTab }, { replace: true });
  };

  const canSetCompanyDefault = user?.role === ROLES.FOUNDER || user?.role === ROLES.ADMIN;
  const isFetching = useFetchLoading([], 220, false);

  const [publishingThemeId, setPublishingThemeId] = useState(null);

  const handleSetOrgDefault = async (themeOverride = null) => {
    const targetTheme = themeOverride || activeTheme;
    setPublishingThemeId(targetTheme.id);
    try {
      const isCardDefault = Boolean(themeOverride);
      const publishedAt = new Date().toISOString();
      const payload = {
        themeId: targetTheme.id,
        customThemeData: targetTheme.category === 'CUSTOM' ? targetTheme : null,
        appearanceMode: isCardDefault ? targetTheme.mode || 'dark' : prefs.appearanceMode,
        accentColor: isCardDefault ? null : prefs.accentColor,
        backgroundStyle: isCardDefault ? DEFAULT_APPEARANCE_PREFS.backgroundStyle : prefs.backgroundStyle,
        glassIntensity: isCardDefault ? DEFAULT_APPEARANCE_PREFS.glassIntensity : prefs.glassIntensity,
        glassBlur: isCardDefault ? DEFAULT_APPEARANCE_PREFS.glassBlur : prefs.glassBlur,
        borderRadius: isCardDefault ? DEFAULT_APPEARANCE_PREFS.borderRadius : prefs.borderRadius,
        interfaceDensity: isCardDefault ? DEFAULT_APPEARANCE_PREFS.interfaceDensity : prefs.interfaceDensity,
        typography: isCardDefault ? DEFAULT_APPEARANCE_PREFS.typography : prefs.typography,
        animationMode: isCardDefault ? DEFAULT_APPEARANCE_PREFS.animationMode : prefs.animationMode,
        badgeStyle: isCardDefault ? 'best-match' : prefs.badgeStyle || 'best-match',
        badgeColors: isCardDefault ? DEFAULT_APPEARANCE_PREFS.badgeColors : prefs.badgeColors || {},
        sidebarTheme: isCardDefault ? 'match' : prefs.sidebarTheme,
        sidebarCustomColor: isCardDefault ? DEFAULT_APPEARANCE_PREFS.sidebarCustomColor : prefs.sidebarCustomColor,
        sidebarActiveStyle: isCardDefault ? DEFAULT_APPEARANCE_PREFS.sidebarActiveStyle : prefs.sidebarActiveStyle,
        sidebarGlassOpacity: isCardDefault ? DEFAULT_APPEARANCE_PREFS.sidebarGlassOpacity : prefs.sidebarGlassOpacity,
        sidebarStyle: isCardDefault ? DEFAULT_APPEARANCE_PREFS.sidebarStyle : prefs.sidebarStyle,
        sidebarPosition: isCardDefault ? DEFAULT_APPEARANCE_PREFS.sidebarPosition : prefs.sidebarPosition,
        iconStyle: isCardDefault ? DEFAULT_APPEARANCE_PREFS.iconStyle : prefs.iconStyle,
        publishedAt,
      };
      const savedConfig = await runAction(service.setCompanyDefaultTheme, user, payload);
      if (USE_MOCK_API && HAS_PUBLIC_CONFIG_API) {
        try {
          await apiClient.put('/company/default-theme', payload);
        } catch {
          // If backend session cookie isn't active yet, local published default still updates cleanly
        }
      }
      refreshCompanyDefault(savedConfig, { applyToCurrentUser: true });
      toast.success(
        'Published as Company Default',
        `"${targetTheme.name}" is now the published default UI across all devices. Reset Default will restore this UI.`
      );
    } catch (err) {
      const msg = err?.response?.data?.error || err.message || 'Unable to update default theme.';
      const isPermErr = err?.response?.status === 403 || /permission|only admin|founder|unauthorized/i.test(msg);
      toast.error(isPermErr ? 'Permission Denied' : 'Failed to Publish Default Theme', msg);
    } finally {
      setPublishingThemeId(null);
    }
  };

  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [savingTheme, wrapSaveTheme] = useAsyncSubmit();

  const [customForm, setCustomForm] = useState({
    id: '',
    name: 'My Custom Glass',
    mode: 'dark',
    description: 'User-crafted STACKYR workspace theme',
    appBackground: '#070B19',
    surfacePrimary: 'rgba(255, 255, 255, 0.05)',
    surfaceSecondary: 'rgba(255, 255, 255, 0.09)',
    accentPrimary: '#22D3EE',
    accentSecondary: '#A855F7',
    accentEmerald: '#34D399',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    borderPrimary: 'rgba(255, 255, 255, 0.14)',
  });

  const filteredThemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allThemes.filter((t) => {
      if (categoryFilter === 'FAVORITES' && !(prefs.favorites || []).includes(t.id)) return false;
      else if (categoryFilter === 'RECENT' && !(prefs.recentlyUsed || []).includes(t.id)) return false;
      else if (!['ALL', 'FAVORITES', 'RECENT'].includes(categoryFilter) && t.category !== categoryFilter) return false;
      if (q && !t.name.toLowerCase().includes(q) && !(t.description || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allThemes, categoryFilter, search, prefs.favorites, prefs.recentlyUsed]);

  const handleSaveCustom = (e) => {
    e.preventDefault();
    try {
      const saved = saveCustomTheme(customForm);
      toast.success('Custom Theme Applied', `"${saved.name}" saved to your personal profile.`);
      setCreatorOpen(false);
    } catch (err) {
      toast.error('Invalid Theme Config', err.message);
    }
  };

  const handleExportTheme = () => {
    const payload = JSON.stringify(activeTheme, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stackyr-theme-${activeTheme.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Theme Exported', `Downloaded ${activeTheme.name} JSON.`);
  };

  const handleImportTheme = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateThemeConfig(parsed);
      if (!check.valid) throw new Error(check.error);
      const saved = saveCustomTheme({ ...parsed, id: `custom_${Date.now().toString(36)}` });
      toast.success('Theme Imported', `Applied "${saved.name}".`);
    } catch (err) {
      toast.error('Import Rejected', err.message || 'Malformed JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appearance & Multi-Theme Engine"
        subtitle="Personalize your STACKYR workspace independently with 16 built-in themes, live controls, and custom JSON themes"
        badge={`ACTIVE: ${activeTheme.name}`}
        actions={
          <>
            <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportTheme} />
            <WaterPillButton variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" /> Import JSON
            </WaterPillButton>
            <WaterPillButton variant="ghost" size="sm" onClick={handleExportTheme}>
              <Download className="w-3.5 h-3.5" /> Export JSON
            </WaterPillButton>
            <WaterPillButton
              variant="ghost"
              size="sm"
              onClick={async () => {
                const org = await resetAppearance();
                const orgTheme = allThemes.find((t) => t.id === org?.themeId) || org?.customThemeData;
                toast.info(
                  'Company Default Restored',
                  `Applied organization default UI (${orgTheme?.name || org?.themeId || 'Cosmic Glass'}).`
                );
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </WaterPillButton>
            {canSetCompanyDefault && (
              <WaterPillButton variant="emerald" size="sm" onClick={() => handleSetOrgDefault(null)}>
                <ShieldCheck className="w-3.5 h-3.5" /> Publish Company Default
              </WaterPillButton>
            )}
            <WaterPillButton
              size="sm"
              onClick={() => {
                setCustomForm({ ...customForm, id: '', name: 'My Custom Glass' });
                setCreatorOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" /> Create Theme
            </WaterPillButton>
          </>
        }
      />

      {/* Live Miniature Dashboard Preview */}
      <LiquidGlassCard noBlur className="space-y-3" loading={isFetching} skeletonLines={4}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            <Sparkles className="w-4 h-4" /> Real-Time Component Preview
          </div>
          <span className="text-xs text-[var(--text-secondary)]">Changes apply instantaneously across all modules</span>
        </div>

        <div className="relative isolate overflow-hidden grid sm:grid-cols-3 gap-3 p-4 rounded-2xl border border-[var(--border-primary)] bg-[var(--app-background-secondary)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 left-12 w-44 h-44 rounded-full opacity-75"
            style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 right-16 w-40 h-40 rounded-full opacity-70"
            style={{ background: 'linear-gradient(135deg, var(--accent-emerald), var(--accent-primary))' }}
          />
          <div className="relative z-10 liquid-glass p-4 space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">Net Margin</span>
            <div className="text-lg font-bold text-[var(--text-primary)]">₹1,24,500</div>
            <Badge tone="emerald">+18.4% MoM</Badge>
          </div>
          <div className="relative z-10 liquid-glass p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[var(--text-primary)]">Liquid Glass & Water Pill</div>
            <div className="flex items-center gap-2 mt-3">
              <WaterPillButton size="sm">Primary Action</WaterPillButton>
              <WaterPillButton size="sm" variant="ghost">Ghost</WaterPillButton>
            </div>
          </div>
          <div className="relative z-10 liquid-glass p-4 space-y-2">
            <div className="flex justify-between text-xs">
              <span>Glass Blur</span>
              <span className="font-mono text-[var(--accent-primary)]">{prefs.glassBlur}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span>Density</span>
              <span className="font-mono text-[var(--accent-primary)]">{prefs.interfaceDensity}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span>Background</span>
              <span className="font-mono text-[var(--accent-primary)]">{prefs.backgroundStyle}</span>
            </div>
          </div>
        </div>
      </LiquidGlassCard>

      <Tabs
        activeTab={tab}
        onChange={handleTabChange}
        tabs={[
          { id: 'gallery', label: 'Theme Gallery (16+)', icon: Palette },
          { id: 'controls', label: 'Glass, Accent & Motion', icon: Sliders },
          { id: 'sidebar', label: 'Sidebar Theme & Style', icon: PanelLeft },
          { id: 'layout', label: 'Workspace & Tables', icon: Layout },
        ]}
      />

      {/* TAB 1: THEME GALLERY */}
      {tab === 'gallery' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Search themes (Cosmic, Arctic, Emerald...)" className="md:w-80" />
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'DARK', 'LIGHT', 'SPECIAL', 'CUSTOM', 'FAVORITES', 'RECENT'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    categoryFilter === cat
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]'
                      : 'border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredThemes.map((t) => {
              const isSelected = activeTheme.id === t.id;
              const isFav = (prefs.favorites || []).includes(t.id);
              return (
                <div
                  key={t.id}
                  onClick={() => {
                    selectTheme(t.id);
                    toast.success('Theme Applied', `${t.name} active`);
                  }}
                  className={`liquid-glass p-4 cursor-pointer transition flex flex-col justify-between gap-3 ${
                    isSelected ? '!border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40' : ''
                  }`}
                >
                  {/* Mini Visual Theme Swatch */}
                  <div
                    className="h-24 rounded-2xl p-3 flex flex-col justify-between border relative overflow-hidden"
                    style={{
                      background: t.appBackground,
                      borderColor: t.borderPrimary,
                      color: t.textPrimary,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: t.surfaceSecondary }}>
                        {t.category}
                      </span>
                      <div className="flex gap-1">
                        <span className="w-3 h-3 rounded-full" style={{ background: t.accentPrimary }} />
                        <span className="w-3 h-3 rounded-full" style={{ background: t.accentSecondary || t.accentPrimary }} />
                      </div>
                    </div>
                    <div
                      className="h-7 rounded-xl border flex items-center px-2.5 justify-between text-[10px]"
                      style={{ background: t.surfacePrimary, borderColor: t.borderPrimary }}
                    >
                      <span>STACKYR</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold" style={{ background: t.accentPrimary, color: '#060913' }}>
                        {isSelected ? 'ACTIVE' : 'APPLY'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[var(--text-primary)] truncate">{t.name}</h4>
                      <div className="flex items-center gap-1 shrink-0">
                        {companyDefaultConfig?.themeId === t.id && (
                          <Badge tone="emerald">DEFAULT</Badge>
                        )}
                        {isSelected && <Check className="w-4 h-4 text-[var(--accent-primary)]" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">{t.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-primary)]" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleFavoriteTheme(t.id)}
                        className={`p-1.5 rounded-full hover:bg-white/10 cursor-pointer ${isFav ? 'text-rose-400' : 'text-[var(--text-secondary)]'}`}
                        title="Favorite theme"
                      >
                        <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                      {canSetCompanyDefault && companyDefaultConfig?.themeId !== t.id && (
                        <button
                          type="button"
                          disabled={publishingThemeId === t.id}
                          onClick={() => handleSetOrgDefault(t)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/25 disabled:opacity-70 cursor-pointer"
                          title="Publish as default theme for all users and devices"
                        >
                          {publishingThemeId === t.id ? (
                            <>
                              <Loader2 className="w-2.5 h-2.5 animate-spin" /> Publishing...
                            </>
                          ) : (
                            'Publish Default'
                          )}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const dup = duplicateTheme(t.id);
                          if (dup) toast.success('Theme Duplicated', `Created "${dup.name}"`);
                        }}
                        className="p-1.5 rounded-full hover:bg-white/10 text-[var(--text-secondary)] cursor-pointer"
                        title="Duplicate as custom theme"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {t.category === 'CUSTOM' && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteCustomTheme(t.id);
                            toast.info('Theme Deleted', `Removed "${t.name}"`);
                          }}
                          className="p-1.5 rounded-full hover:bg-red-500/15 text-red-400 cursor-pointer"
                          title="Delete custom theme"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: GLASS, ACCENT & MOTION CONTROLS */}
      {tab === 'controls' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <LiquidGlassCard className="space-y-5">
            <h3 className="text-base font-bold">Mode & Accent Overrides</h3>
            <GlassSelect
              label="Appearance Mode"
              value={prefs.appearanceMode}
              onChange={(e) => updatePref('appearanceMode', e.target.value)}
            >
              <option value="dark">Dark Mode</option>
              <option value="light">Light Mode</option>
              <option value="system">System Default</option>
            </GlassSelect>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Accent Color Preset</span>
              <div className="flex flex-wrap gap-2">
                {ACCENT_PRESETS.map((a) => {
                  const active = prefs.accentColor === a.hex;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => updatePref('accentColor', a.hex)}
                      className={`px-3 py-1.5 rounded-full text-xs border flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20'
                          : 'border-[var(--border-primary)] bg-[var(--surface-secondary)]'
                      }`}
                    >
                      {a.hex && <span className="w-3 h-3 rounded-full" style={{ background: a.hex }} />}
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--text-secondary)]">Custom HEX Accent:</span>
              <input
                type="color"
                value={prefs.accentColor || activeTheme.accentPrimary}
                onChange={(e) => updatePref('accentColor', e.target.value)}
                className="w-10 h-8 rounded-lg cursor-pointer bg-transparent border-0"
              />
              <span className="font-mono text-xs">{prefs.accentColor || activeTheme.accentPrimary}</span>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Background Style</span>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'liquid', label: 'Liquid Glass' },
                  { id: 'aurora', label: 'Aurora' },
                  { id: 'ambient', label: 'Ambient Glow' },
                  { id: 'gradient', label: 'Gradient' },
                  { id: 'solid', label: 'Solid' },
                ].map((bg) => {
                  const active = prefs.backgroundStyle === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => updatePref('backgroundStyle', bg.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]'
                          : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {bg.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </LiquidGlassCard>

          <LiquidGlassCard className="space-y-4">
            <h3 className="text-base font-bold">Surface Geometry, Typography & Motion</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <GlassSelect label="Glass Intensity" value={prefs.glassIntensity} onChange={(e) => updatePref('glassIntensity', e.target.value)}>
                <option value="subtle">Subtle</option>
                <option value="medium">Medium</option>
                <option value="strong">Strong</option>
              </GlassSelect>
              <GlassSelect label="Glass Blur" value={prefs.glassBlur} onChange={(e) => updatePref('glassBlur', e.target.value)}>
                <option value="none">None (0px)</option>
                <option value="low">Low (8px)</option>
                <option value="medium">Medium (20px)</option>
                <option value="high">High (40px)</option>
              </GlassSelect>
              <GlassSelect label="Border Radius" value={prefs.borderRadius} onChange={(e) => updatePref('borderRadius', e.target.value)}>
                <option value="compact">Compact (12px)</option>
                <option value="rounded">Rounded (16px)</option>
                <option value="extra">Extra Rounded (22px)</option>
                <option value="full">Ultra Soft (28px)</option>
              </GlassSelect>
              <GlassSelect label="Interface Density" value={prefs.interfaceDensity} onChange={(e) => updatePref('interfaceDensity', e.target.value)}>
                <option value="compact">Compact</option>
                <option value="comfortable">Comfortable</option>
                <option value="spacious">Spacious</option>
              </GlassSelect>
              <GlassSelect label="Typography" value={prefs.typography} onChange={(e) => updatePref('typography', e.target.value)}>
                <option value="default">Default (Inter + Jakarta)</option>
                <option value="modern">Modern (Plus Jakarta)</option>
                <option value="professional">Professional (System Sans)</option>
              </GlassSelect>
              <GlassSelect label="Animation Mode" value={prefs.animationMode} onChange={(e) => updatePref('animationMode', e.target.value)}>
                <option value="smooth">Smooth</option>
                <option value="dynamic">Dynamic</option>
                <option value="reduced">Reduced Motion</option>
                <option value="none">None</option>
              </GlassSelect>
            </div>
          </LiquidGlassCard>

          {/* Badge & Status Highlight Customization */}
          <LiquidGlassCard className="lg:col-span-2 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold">Badge, Tag &amp; Status Highlight Colors</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Best Match automatically harmonizes badges &amp; green/blue pills with light &amp; dark themes, or override each color manually
                </p>
              </div>
              <WaterPillButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  updateMultiplePrefs({
                    badgeStyle: 'best-match',
                    badgeColors: {
                      primary: null,
                      success: null,
                      secondary: null,
                      warning: null,
                      danger: null,
                    },
                  });
                  toast.info('Badges Matched to Theme', `Harmonized with ${activeTheme.name}`);
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Match Active Theme
              </WaterPillButton>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                { id: 'best-match', label: 'Theme Best Match', desc: 'Adapts to active theme & light/dark contrast' },
                { id: 'semantic', label: 'Classic Semantic', desc: 'Crisp sky-blue, emerald, amber & crimson' },
                { id: 'monochrome', label: 'Theme Monochrome', desc: 'Unified accent tone across badges' },
                { id: 'custom', label: 'Custom Colors', desc: 'Pick exact HEX for every status pill' },
              ].map((opt) => {
                const active = (prefs.badgeStyle || 'best-match') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updatePref('badgeStyle', opt.id)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15'
                        : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">{opt.label}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
              {[
                { key: 'primary', label: 'Primary / Active', fallback: prefs.accentColor || activeTheme.accentPrimary },
                { key: 'success', label: 'Success / Green', fallback: activeTheme.accentEmerald || '#10B981' },
                { key: 'secondary', label: 'Secondary / Tag', fallback: activeTheme.accentSecondary || '#6366F1' },
                { key: 'warning', label: 'Review / Warning', fallback: '#D97706' },
                { key: 'danger', label: 'Alert / Danger', fallback: '#EF4444' },
              ].map((item) => {
                const currentHex = prefs.badgeColors?.[item.key] || item.fallback;
                return (
                  <div
                    key={item.key}
                    className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{item.label}</div>
                      <div className="text-[10px] font-mono text-[var(--text-secondary)]">{currentHex}</div>
                    </div>
                    <input
                      type="color"
                      value={currentHex}
                      onChange={(e) => {
                        updateMultiplePrefs({
                          badgeStyle: 'custom',
                          badgeColors: {
                            ...(prefs.badgeColors || {}),
                            [item.key]: e.target.value,
                          },
                        });
                      }}
                      className="w-9 h-7 rounded-lg cursor-pointer bg-transparent border-0 shrink-0"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-primary)]">
              <span className="text-[11px] text-[var(--text-secondary)] mr-1">Live Badge Preview:</span>
              <Badge tone="cyan">ACTIVE / WEB</Badge>
              <Badge tone="emerald">APPROVED / +18.4%</Badge>
              <Badge tone="indigo">SQUAD / APPS</Badge>
              <Badge tone="amber">PENDING REVIEW</Badge>
              <Badge tone="red">URGENT / REJECTED</Badge>
              <Badge tone="neutral">NEUTRAL</Badge>
            </div>
          </LiquidGlassCard>
        </div>
      )}

      {/* TAB 3: SIDEBAR THEME & STYLE */}
      {tab === 'sidebar' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <LiquidGlassCard className="lg:col-span-2 space-y-5">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <PanelLeft className="w-4 h-4 text-[var(--accent-primary)]" /> Sidebar Theme & Visual Customization
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Customize sidebar surface color, frosted opacity, active item highlight, position, and dock mode
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Sidebar Surface Theme</span>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {[
                  { id: 'match', label: 'Match Active Theme', preview: 'var(--surface-secondary)' },
                  { id: 'frosted-accent', label: 'Frosted Accent Tint', preview: 'linear-gradient(135deg, rgba(34,211,238,0.28), rgba(99,102,241,0.24))' },
                  { id: 'obsidian', label: 'Deep Obsidian Rail', preview: 'linear-gradient(180deg, #0B1020, #05070D)' },
                  { id: 'aurora', label: 'Aurora Glass Wave', preview: 'linear-gradient(160deg, rgba(34,211,238,0.24), rgba(168,85,247,0.28), rgba(52,211,153,0.18))' },
                  { id: 'emerald', label: 'Emerald Frost', preview: 'linear-gradient(180deg, rgba(6,78,59,0.55), rgba(6,24,20,0.9))' },
                  { id: 'custom', label: 'Custom Color', preview: prefs.sidebarCustomColor || '#0B1020' },
                ].map((opt) => {
                  const active = (prefs.sidebarTheme || 'match') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePref('sidebarTheme', opt.id)}
                      className={`p-3 rounded-2xl border text-left transition flex items-center gap-2.5 cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15'
                          : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] hover:border-[var(--accent-primary)]/50'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-lg border border-white/20 shrink-0"
                        style={{ background: opt.preview }}
                      />
                      <span className="text-xs font-semibold truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {prefs.sidebarTheme === 'custom' && (
              <div className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Custom Sidebar HEX:</span>
                <input
                  type="color"
                  value={prefs.sidebarCustomColor || '#0B1020'}
                  onChange={(e) => updatePref('sidebarCustomColor', e.target.value)}
                  className="w-10 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                />
                <span className="font-mono text-xs">{prefs.sidebarCustomColor || '#0B1020'}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <GlassSelect label="Sidebar Visual Style" value={prefs.sidebarStyle} onChange={(e) => updatePref('sidebarStyle', e.target.value)}>
                <option value="glass">Liquid Glass</option>
                <option value="floating">Floating Dock</option>
                <option value="solid">Solid Surface</option>
              </GlassSelect>
              <GlassSelect label="Active Item Style" value={prefs.sidebarActiveStyle || 'pill-glow'} onChange={(e) => updatePref('sidebarActiveStyle', e.target.value)}>
                <option value="pill-glow">Glow Pill + Bar</option>
                <option value="solid-accent">Solid Accent Fill</option>
                <option value="minimal-dot">Minimal Accent Highlight</option>
              </GlassSelect>
              <GlassSelect label="Sidebar Surface Opacity" value={prefs.sidebarGlassOpacity || 'medium'} onChange={(e) => updatePref('sidebarGlassOpacity', e.target.value)}>
                <option value="subtle">Translucent (68%)</option>
                <option value="medium">Balanced Glass (82%)</option>
                <option value="strong">Rich Frosted (94%)</option>
              </GlassSelect>
              <GlassSelect label="Sidebar Position" value={prefs.sidebarPosition} onChange={(e) => updatePref('sidebarPosition', e.target.value)}>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </GlassSelect>
              <GlassSelect
                label="Sidebar State"
                value={prefs.sidebarCollapsed ? 'collapsed' : 'expanded'}
                onChange={(e) => updatePref('sidebarCollapsed', e.target.value === 'collapsed')}
              >
                <option value="expanded">Expanded</option>
                <option value="collapsed">Collapsed (Icon Rail)</option>
              </GlassSelect>
              <GlassSelect label="Navigation Icon Style" value={prefs.iconStyle} onChange={(e) => updatePref('iconStyle', e.target.value)}>
                <option value="outline">Clean Outline</option>
                <option value="duotone">Accent Tinted</option>
                <option value="pill">Glass Pill Badge</option>
              </GlassSelect>
            </div>
          </LiquidGlassCard>

          {/* Live Sidebar Mini Preview */}
          <LiquidGlassCard className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Live Sidebar Summary
            </div>
            <div className="p-4 rounded-2xl border border-[var(--border-primary)] bg-[var(--app-background-secondary)] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Theme Tone</span>
                <span className="font-mono text-[var(--accent-primary)]">{prefs.sidebarTheme || 'match'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Visual Style</span>
                <span className="font-mono text-[var(--accent-primary)]">{prefs.sidebarStyle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Active Link</span>
                <span className="font-mono text-[var(--accent-primary)]">{prefs.sidebarActiveStyle || 'pill-glow'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Position &amp; Rail</span>
                <span className="font-mono text-[var(--accent-primary)]">
                  {prefs.sidebarPosition} • {prefs.sidebarCollapsed ? 'collapsed' : 'expanded'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Icon Style</span>
                <span className="font-mono text-[var(--accent-primary)]">{prefs.iconStyle}</span>
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Changes apply instantaneously to the desktop sidebar and mobile drawer. Admin &amp; Founder can click &ldquo;Set as Company Default&rdquo; above to save this sidebar look for new users.
            </p>
          </LiquidGlassCard>
        </div>
      )}

      {/* TAB 4: WORKSPACE & TABLES */}
      {tab === 'layout' && (
        <LiquidGlassCard className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <GlassSelect label="Top Navigation Style" value={prefs.topNavStyle} onChange={(e) => updatePref('topNavStyle', e.target.value)}>
            <option value="glass">Liquid Glass</option>
            <option value="accent">Accent Specular Border</option>
            <option value="minimal">Minimal Transparent</option>
          </GlassSelect>
          <GlassSelect label="Content Width" value={prefs.contentWidth} onChange={(e) => updatePref('contentWidth', e.target.value)}>
            <option value="full">Full Fluid Width</option>
            <option value="boxed">Centered Boxed (Max 1280px)</option>
          </GlassSelect>
          <GlassSelect label="Table Row Density" value={prefs.tableDensity} onChange={(e) => updatePref('tableDensity', e.target.value)}>
            <option value="compact">Compact</option>
            <option value="comfortable">Comfortable</option>
            <option value="spacious">Spacious</option>
          </GlassSelect>
        </LiquidGlassCard>
      )}

      {/* Custom Theme Builder Modal */}
      <GlassModal
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        title="Create Custom STACKYR Theme"
        subtitle="Pick a starter palette or customize every HEX & Glass RGBA surface visually"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={wrapSaveTheme(handleSaveCustom)} className="space-y-4">
          {/* Starter Color Palettes */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Starter Color Palettes</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {CUSTOM_STARTER_PALETTES.map((pal) => (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() =>
                    setCustomForm((prev) => ({
                      ...prev,
                      mode: pal.mode,
                      appBackground: pal.appBackground,
                      accentPrimary: pal.accentPrimary,
                      accentSecondary: pal.accentSecondary,
                      accentEmerald: pal.accentEmerald,
                      textPrimary: pal.textPrimary,
                      textSecondary: pal.textSecondary,
                      surfacePrimary: pal.surfacePrimary,
                      borderPrimary: pal.borderPrimary,
                    }))
                  }
                  className="p-2 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-left transition space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: pal.appBackground }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: pal.accentPrimary }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: pal.accentSecondary }} />
                    <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ background: pal.accentEmerald }} />
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{pal.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Live Mini Theme Preview */}
          <div
            className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
            style={{
              background: customForm.appBackground,
              borderColor: customForm.borderPrimary,
              color: customForm.textPrimary,
            }}
          >
            <div
              className="px-3.5 py-2.5 rounded-xl border flex-1 min-w-[200px]"
              style={{
                background: customForm.surfacePrimary,
                borderColor: customForm.borderPrimary,
              }}
            >
              <div className="text-xs font-bold">{customForm.name || 'Custom Theme'} Preview</div>
              <div className="text-[11px]" style={{ color: customForm.textSecondary }}>
                Live contrast &amp; accent swatch verification
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  background: customForm.accentPrimary,
                  color: customForm.mode === 'light' ? '#FFFFFF' : '#060913',
                }}
              >
                Primary
              </span>
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  background: customForm.accentSecondary,
                  color: '#FFFFFF',
                }}
              >
                Secondary
              </span>
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  background: customForm.accentEmerald || '#34D399',
                  color: '#060913',
                }}
              >
                Success
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <GlassInput label="Theme Name" required value={customForm.name} onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })} />
            <GlassSelect
              label="Base Mode"
              value={customForm.mode}
              onChange={(e) => {
                const nextMode = e.target.value;
                setCustomForm((prev) => ({
                  ...prev,
                  mode: nextMode,
                  ...(nextMode === 'light' && prev.appBackground.startsWith('#0')
                    ? {
                        appBackground: '#FBF7F0',
                        textPrimary: '#1E293B',
                        textSecondary: '#475569',
                        surfacePrimary: 'rgba(255, 255, 255, 0.72)',
                        borderPrimary: 'rgba(15, 23, 42, 0.14)',
                      }
                    : nextMode === 'dark' && prev.appBackground.toUpperCase().startsWith('#F')
                    ? {
                        appBackground: '#070B19',
                        textPrimary: '#F8FAFC',
                        textSecondary: '#94A3B8',
                        surfacePrimary: 'rgba(255, 255, 255, 0.05)',
                        borderPrimary: 'rgba(255, 255, 255, 0.14)',
                      }
                    : {}),
                }));
              }}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </GlassSelect>

            {[
              { key: 'appBackground', label: 'Background HEX' },
              { key: 'accentPrimary', label: 'Primary Accent HEX' },
              { key: 'accentSecondary', label: 'Secondary Accent HEX' },
              { key: 'accentEmerald', label: 'Success / Emerald HEX' },
              { key: 'textPrimary', label: 'Primary Text HEX' },
              { key: 'textSecondary', label: 'Muted Text HEX' },
            ].map((field) => (
              <GlassInput
                key={field.key}
                label={field.label}
                value={customForm[field.key] || ''}
                onChange={(e) => setCustomForm({ ...customForm, [field.key]: e.target.value })}
                rightSlot={
                  <input
                    type="color"
                    aria-label={`Pick ${field.label}`}
                    value={safePickerHex(customForm[field.key], '#22D3EE')}
                    onChange={(e) => setCustomForm({ ...customForm, [field.key]: e.target.value })}
                    className="w-7 h-6 rounded-md cursor-pointer bg-transparent border-0"
                  />
                }
              />
            ))}

            {[
              { key: 'surfacePrimary', label: 'Glass Surface RGBA', defaultAlpha: 0.06 },
              { key: 'borderPrimary', label: 'Border RGBA', defaultAlpha: 0.14 },
            ].map((rgbaField) => {
              const alpha = extractAlpha(customForm[rgbaField.key], rgbaField.defaultAlpha);
              const hexColor = safePickerHex(customForm[rgbaField.key], '#FFFFFF');
              return (
                <div key={rgbaField.key} className="space-y-1.5">
                  <GlassInput
                    label={rgbaField.label}
                    value={customForm[rgbaField.key]}
                    onChange={(e) => setCustomForm({ ...customForm, [rgbaField.key]: e.target.value })}
                    rightSlot={
                      <input
                        type="color"
                        aria-label={`Pick ${rgbaField.label}`}
                        value={hexColor}
                        onChange={(e) =>
                          setCustomForm({
                            ...customForm,
                            [rgbaField.key]: hexToRgba(e.target.value, alpha),
                          })
                        }
                        className="w-7 h-6 rounded-md cursor-pointer bg-transparent border-0"
                      />
                    }
                  />
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[10px] text-[var(--text-secondary)]">Opacity: {Math.round(alpha * 100)}%</span>
                    <input
                      type="range"
                      min={0.02}
                      max={0.95}
                      step={0.01}
                      value={alpha}
                      onChange={(e) =>
                        setCustomForm({
                          ...customForm,
                          [rgbaField.key]: hexToRgba(hexColor, Number(e.target.value)),
                        })
                      }
                      className="flex-1 accent-[var(--accent-primary)] h-1 cursor-pointer"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-primary)]">
            <WaterPillButton variant="ghost" onClick={() => setCreatorOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={savingTheme}>Save & Apply Theme</WaterPillButton>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
