import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  BUILT_IN_THEMES,
  DEFAULT_APPEARANCE_PREFS,
  validateThemeConfig,
} from '../styles/themes';
import { apiClient, HAS_PUBLIC_CONFIG_API, USE_MOCK_API } from '../services/api';
import { loadDb } from '../services/mockDb';
import { useAuth } from './AuthContext';

const ThemeContext = createContext(null);

const ORG_DEFAULT_CACHE_KEY = 'stackyr_org_default_cache_v1';
const BOOT_CSS_VARS_KEY = 'stackyr_boot_css_vars_v1';
const LAST_UID_KEY = 'stackyr_last_uid_v1';

function getPrefsKey(userId) {
  return `stackyr_theme_prefs_${userId || 'guest'}`;
}

function mergeOrgDefaultPrefs(org) {
  if (org && typeof org === 'object') {
    return { ...DEFAULT_APPEARANCE_PREFS, ...org };
  }
  return { ...DEFAULT_APPEARANCE_PREFS };
}

function mergeCustomThemes(existing = [], orgDefaults = null) {
  const list = Array.isArray(existing) ? [...existing] : [];
  const custom = orgDefaults?.customThemeData;
  if (custom?.id) {
    const idx = list.findIndex((t) => t.id === custom.id);
    if (idx >= 0) list[idx] = custom;
    else list.unshift(custom);
  }
  return list;
}

function getBootUserIdHint() {
  try {
    return localStorage.getItem(LAST_UID_KEY) || localStorage.getItem('stackyr_session_v1') || null;
  } catch {
    return null;
  }
}

function getOrgDefaultPrefs() {
  try {
    const cachedRaw = localStorage.getItem(ORG_DEFAULT_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && typeof cached === 'object') {
        return mergeOrgDefaultPrefs(cached);
      }
    }
    const db = loadDb();
    return mergeOrgDefaultPrefs(db?.companySettings?.defaultThemeConfig);
  } catch {
    return { ...DEFAULT_APPEARANCE_PREFS };
  }
}

function computeInitialPrefs() {
  const orgDefaults = getOrgDefaultPrefs();
  const hintUid = getBootUserIdHint();
  try {
    const raw = localStorage.getItem(getPrefsKey(hintUid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed._followingCompanyDefault === false) {
        return {
          ...orgDefaults,
          ...parsed,
          customThemes: mergeCustomThemes(parsed.customThemes, orgDefaults),
          _followingCompanyDefault: false,
        };
      }
      return {
        ...orgDefaults,
        favorites: parsed.favorites || orgDefaults.favorites,
        customThemes: mergeCustomThemes(parsed.customThemes, orgDefaults),
        _followingCompanyDefault: true,
      };
    }
  } catch {
    // fallback
  }
  return {
    ...orgDefaults,
    customThemes: mergeCustomThemes(orgDefaults.customThemes, orgDefaults),
    _followingCompanyDefault: true,
  };
}

export function ThemeProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const [companyDefaultConfig, setCompanyDefaultConfig] = useState(() => getOrgDefaultPrefs());
  const [prefs, setPrefs] = useState(() => computeInitialPrefs());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  // Watch OS color-scheme when appearanceMode === 'system'
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const persistPrefs = useCallback(
    (next) => {
      setPrefs(next);
      try {
        localStorage.setItem(getPrefsKey(user?.id), JSON.stringify(next));
      } catch (e) {
        console.warn('Could not persist theme prefs', e);
      }
    },
    [user?.id]
  );

  const fetchCompanyDefault = useCallback(async () => {
    let orgDefaults = getOrgDefaultPrefs();
    if (HAS_PUBLIC_CONFIG_API) {
      try {
        const res = await apiClient.get(`/company/public-config?t=${Date.now()}`, {
          timeout: 10000,
        });
        const pubData = res?.data?.data;
        if (pubData) {
          try {
            localStorage.setItem(
              'stackyr_public_brand_v1',
              JSON.stringify({ brandShortName: pubData.brandShortName, companyLogo: pubData.companyLogo })
            );
          } catch {}
        }
        const remoteOrg = pubData?.defaultThemeConfig;
        if (remoteOrg && typeof remoteOrg === 'object') {
          orgDefaults = mergeOrgDefaultPrefs(remoteOrg);
          try {
            localStorage.setItem(ORG_DEFAULT_CACHE_KEY, JSON.stringify(remoteOrg));
          } catch {}
        }
      } catch {
        // fallback to local org default if backend is unreachable
      }
    }
    setCompanyDefaultConfig(orgDefaults);
    return orgDefaults;
  }, []);

  // Load user-specific preferences or apply fetched Admin/Founder company default
  useEffect(() => {
    if (authLoading) return undefined;
    let active = true;
    const resolvedUid = user?.id || null;
    const applyLoadedPrefs = (orgDefaults) => {
      if (!active) return;
      const orgStamp = orgDefaults.publishedAt || orgDefaults.updatedAt || null;
      try {
        const raw = localStorage.getItem(getPrefsKey(resolvedUid));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed._followingCompanyDefault === false) {
            setPrefs({
              ...orgDefaults,
              ...parsed,
              customThemes: mergeCustomThemes(parsed.customThemes, orgDefaults),
              _followingCompanyDefault: false,
            });
            return;
          }
          const next = {
            ...orgDefaults,
            favorites: parsed.favorites || orgDefaults.favorites,
            customThemes: mergeCustomThemes(parsed.customThemes, orgDefaults),
            _followingCompanyDefault: true,
            _orgPublishedAt: orgStamp,
          };
          setPrefs(next);
          return;
        }
      } catch {
        // ignore storage errors
      }
      setPrefs({
        ...orgDefaults,
        customThemes: mergeCustomThemes(orgDefaults.customThemes, orgDefaults),
        _followingCompanyDefault: true,
        _orgPublishedAt: orgStamp,
      });
    };

    const localOrg = getOrgDefaultPrefs();
    setCompanyDefaultConfig(localOrg);
    applyLoadedPrefs(localOrg);

    if (HAS_PUBLIC_CONFIG_API) {
      fetchCompanyDefault().then((remoteOrg) => {
        applyLoadedPrefs(remoteOrg);
      });
    }

    const onStorageSync = (e) => {
      if (e.key === 'stackyr_db_v1' || e.key === ORG_DEFAULT_CACHE_KEY) {
        const updatedOrg = getOrgDefaultPrefs();
        setCompanyDefaultConfig(updatedOrg);
        applyLoadedPrefs(updatedOrg);
      }
    };
    const onWindowFocus = () => {
      if (HAS_PUBLIC_CONFIG_API) {
        fetchCompanyDefault().then((remoteOrg) => {
          applyLoadedPrefs(remoteOrg);
        });
      }
    };
    window.addEventListener('storage', onStorageSync);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      active = false;
      window.removeEventListener('storage', onStorageSync);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [authLoading, user?.id, fetchCompanyDefault]);

  const refreshCompanyDefault = useCallback(
    (explicitOrg = null, { applyToCurrentUser = false } = {}) => {
      const orgDefaults = explicitOrg ? mergeOrgDefaultPrefs(explicitOrg) : getOrgDefaultPrefs();
      if (explicitOrg && typeof explicitOrg === 'object') {
        try {
          localStorage.setItem(ORG_DEFAULT_CACHE_KEY, JSON.stringify(explicitOrg));
        } catch {}
      }
      const orgStamp = orgDefaults.publishedAt || orgDefaults.updatedAt || null;
      setCompanyDefaultConfig(orgDefaults);
      setPrefs((prev) => {
        if (!applyToCurrentUser && prev?._followingCompanyDefault === false) {
          return {
            ...prev,
            customThemes: mergeCustomThemes(prev.customThemes, orgDefaults),
          };
        }
        const next = {
          ...DEFAULT_APPEARANCE_PREFS,
          ...orgDefaults,
          favorites: prev?.favorites || orgDefaults.favorites || DEFAULT_APPEARANCE_PREFS.favorites,
          customThemes: mergeCustomThemes(prev?.customThemes, orgDefaults),
          _followingCompanyDefault: true,
          _orgPublishedAt: orgStamp,
        };
        try {
          localStorage.setItem(getPrefsKey(user?.id), JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [user?.id]
  );

  const allThemes = useMemo(
    () => [...BUILT_IN_THEMES, ...mergeCustomThemes(prefs.customThemes, companyDefaultConfig)],
    [prefs.customThemes, companyDefaultConfig]
  );

  const activeTheme = useMemo(() => {
    const found = allThemes.find((t) => t.id === prefs.themeId);
    if (found) return found;
    return BUILT_IN_THEMES[0];
  }, [allThemes, prefs.themeId]);

  const effectiveMode = useMemo(() => {
    if (prefs.appearanceMode === 'system') {
      return systemPrefersDark ? 'dark' : 'light';
    }
    return prefs.appearanceMode || activeTheme.mode || 'dark';
  }, [prefs.appearanceMode, activeTheme.mode, systemPrefersDark]);

  // Apply CSS Custom Properties globally to :root
  useEffect(() => {
    const root = document.documentElement;
    // If user explicitly toggled light/dark mode that differs from active theme's native mode, adapt background/text safely
    const themeMatchesMode = activeTheme.mode === effectiveMode;
    const fallbackLight = BUILT_IN_THEMES.find((t) => t.id === 'arctic-white');
    const fallbackDark = BUILT_IN_THEMES.find((t) => t.id === 'cosmic-glass');
    const base = themeMatchesMode ? activeTheme : effectiveMode === 'light' ? fallbackLight : fallbackDark;

    const blurMap = { none: '0px', low: '8px', medium: '15px', high: '24px' };
    const radiusMap = { compact: '12px', rounded: '16px', extra: '22px', full: '28px' };
    const densityPadMap = { compact: '1rem', comfortable: '1.35rem', spacious: '1.75rem' };
    const fontMap = {
      default: "'Inter', system-ui, sans-serif",
      modern: "'Plus Jakarta Sans', 'Inter', sans-serif",
      professional: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    };

    const intensityScale = prefs.glassIntensity === 'subtle' ? 0.65 : prefs.glassIntensity === 'strong' ? 1.55 : 1;
    const accentPrimary = prefs.accentColor || activeTheme.accentPrimary;

    const bootVars = {
      mode: effectiveMode,
      '--app-background': base.appBackground,
      '--app-background-secondary': base.appBackgroundSecondary || base.appBackground,
      '--surface-primary': scaleRgbaAlpha(base.surfacePrimary, intensityScale),
      '--surface-secondary': scaleRgbaAlpha(base.surfaceSecondary || base.surfacePrimary, intensityScale),
      '--surface-elevated': base.surfaceElevated || base.appBackgroundSecondary,
      '--accent-primary': accentPrimary,
      '--accent-secondary': activeTheme.accentSecondary || accentPrimary,
      '--accent-emerald': activeTheme.accentEmerald || '#34D399',
      '--text-primary': base.textPrimary,
      '--text-secondary': base.textSecondary,
      '--border-primary': base.borderPrimary,
      '--glass-blur': blurMap[prefs.glassBlur] || '24px',
      '--card-radius': radiusMap[prefs.borderRadius] || '28px',
      '--density-pad': densityPadMap[prefs.interfaceDensity] || '1.25rem',
      '--font-sans': fontMap[prefs.typography] || fontMap.default,
      '--orb-1': prefs.accentColor
        ? `color-mix(in srgb, ${accentPrimary} 28%, transparent)`
        : activeTheme.orb1 || 'rgba(34,211,238,0.22)',
      '--orb-2': activeTheme.orb2 || 'rgba(99,102,241,0.20)',
      '--orb-3': activeTheme.orb3 || 'rgba(52,211,153,0.16)',
    };
    Object.entries(bootVars).forEach(([k, v]) => {
      if (k.startsWith('--')) root.style.setProperty(k, v);
    });
    try {
      localStorage.setItem(BOOT_CSS_VARS_KEY, JSON.stringify(bootVars));
    } catch {}

    root.setAttribute('data-theme-mode', effectiveMode);
    root.setAttribute('data-animation', prefs.animationMode || 'smooth');
    root.setAttribute('data-density', prefs.interfaceDensity || 'comfortable');

    // Adaptive Theme-Matched & Customizable Badge / Status Palette
    const badgeMode = prefs.badgeStyle || 'best-match';
    const customBadges = prefs.badgeColors || {};
    const isLightMode = effectiveMode === 'light';

    const resolvedPrimary =
      badgeMode === 'custom' && customBadges.primary
        ? customBadges.primary
        : badgeMode === 'semantic'
        ? isLightMode ? '#0284C7' : '#22D3EE'
        : accentPrimary;

    const resolvedSecondary =
      badgeMode === 'custom' && customBadges.secondary
        ? customBadges.secondary
        : badgeMode === 'semantic'
        ? isLightMode ? '#4F46E5' : '#818CF8'
        : base.accentSecondary || accentPrimary;

    const resolvedSuccess =
      badgeMode === 'custom' && customBadges.success
        ? customBadges.success
        : badgeMode === 'monochrome'
        ? accentPrimary
        : badgeMode === 'semantic'
        ? isLightMode ? '#059669' : '#34D399'
        : base.accentEmerald || (isLightMode ? '#047857' : '#34D399');

    const resolvedWarning =
      badgeMode === 'custom' && customBadges.warning
        ? customBadges.warning
        : badgeMode === 'monochrome'
        ? base.accentSecondary || accentPrimary
        : isLightMode ? '#B45309' : '#FBBF24';

    const resolvedDanger =
      badgeMode === 'custom' && customBadges.danger
        ? customBadges.danger
        : isLightMode ? '#DC2626' : '#F87171';

    const resolvedPurple =
      badgeMode === 'monochrome'
        ? accentPrimary
        : badgeMode === 'best-match' && base.accentSecondary
        ? base.accentSecondary
        : isLightMode ? '#7C3AED' : '#C084FC';

    const setBadgeVars = (name, hex) => {
      const textMix = isLightMode
        ? `color-mix(in srgb, ${hex} 80%, #09090B)`
        : `color-mix(in srgb, ${hex} 78%, #FFFFFF)`;
      const bgAlpha = isLightMode ? '14%' : '17%';
      const borderAlpha = isLightMode ? '32%' : '36%';
      root.style.setProperty(`--badge-${name}-bg`, `color-mix(in srgb, ${hex} ${bgAlpha}, transparent)`);
      root.style.setProperty(`--badge-${name}-text`, textMix);
      root.style.setProperty(`--badge-${name}-border`, `color-mix(in srgb, ${hex} ${borderAlpha}, transparent)`);
    };

    setBadgeVars('cyan', resolvedPrimary);
    setBadgeVars('indigo', resolvedSecondary);
    setBadgeVars('emerald', resolvedSuccess);
    setBadgeVars('amber', resolvedWarning);
    setBadgeVars('red', resolvedDanger);
    setBadgeVars('purple', resolvedPurple);
    root.style.setProperty(
      '--badge-neutral-bg',
      isLightMode ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.09)'
    );
    root.style.setProperty('--badge-neutral-text', base.textSecondary);
    root.style.setProperty('--badge-neutral-border', base.borderPrimary);
  }, [activeTheme, effectiveMode, prefs]);

  const selectTheme = useCallback(
    (themeId) => {
      const target = allThemes.find((t) => t.id === themeId);
      if (!target) return;
      const nextRecent = [themeId, ...(prefs.recentlyUsed || []).filter((id) => id !== themeId)].slice(0, 6);
      persistPrefs({
        ...prefs,
        themeId,
        appearanceMode: target.mode || prefs.appearanceMode,
        recentlyUsed: nextRecent,
        _followingCompanyDefault: false,
      });
    },
    [allThemes, prefs, persistPrefs]
  );

  const updatePref = useCallback(
    (key, value) => {
      persistPrefs({ ...prefs, [key]: value, _followingCompanyDefault: false });
    },
    [prefs, persistPrefs]
  );

  const updateMultiplePrefs = useCallback(
    (updates) => {
      persistPrefs({ ...prefs, ...updates, _followingCompanyDefault: false });
    },
    [prefs, persistPrefs]
  );

  const toggleFavoriteTheme = useCallback(
    (themeId) => {
      const exists = (prefs.favorites || []).includes(themeId);
      const favorites = exists
        ? prefs.favorites.filter((id) => id !== themeId)
        : [themeId, ...(prefs.favorites || [])];
      persistPrefs({ ...prefs, favorites });
    },
    [prefs, persistPrefs]
  );

  const saveCustomTheme = useCallback(
    (themeObj) => {
      const check = validateThemeConfig(themeObj);
      if (!check.valid) throw new Error(check.error);
      const id = themeObj.id || `custom_${Date.now().toString(36)}`;
      const fullTheme = {
        ...themeObj,
        id,
        category: 'CUSTOM',
        mode: themeObj.mode || 'dark',
        appBackgroundSecondary: themeObj.appBackgroundSecondary || themeObj.appBackground,
        surfaceElevated: themeObj.surfaceElevated || themeObj.appBackground,
        orb1: `${themeObj.accentPrimary}33`,
        orb2: `${themeObj.accentSecondary || themeObj.accentPrimary}33`,
        orb3: '#34D39924',
      };
      const existingIdx = (prefs.customThemes || []).findIndex((t) => t.id === id);
      const customThemes = [...(prefs.customThemes || [])];
      if (existingIdx >= 0) customThemes[existingIdx] = fullTheme;
      else customThemes.unshift(fullTheme);
      persistPrefs({
        ...prefs,
        customThemes,
        themeId: id,
        appearanceMode: fullTheme.mode,
        _followingCompanyDefault: false,
      });
      return fullTheme;
    },
    [prefs, persistPrefs]
  );

  const deleteCustomTheme = useCallback(
    (themeId) => {
      const customThemes = (prefs.customThemes || []).filter((t) => t.id !== themeId);
      const nextThemeId = prefs.themeId === themeId ? 'cosmic-glass' : prefs.themeId;
      persistPrefs({ ...prefs, customThemes, themeId: nextThemeId });
    },
    [prefs, persistPrefs]
  );

  const duplicateTheme = useCallback(
    (themeId) => {
      const source = allThemes.find((t) => t.id === themeId);
      if (!source) return null;
      return saveCustomTheme({
        ...source,
        id: `custom_${Date.now().toString(36)}`,
        name: `${source.name} Copy`,
      });
    },
    [allThemes, saveCustomTheme]
  );

  const resetAppearance = useCallback(async () => {
    const orgDefaults = await fetchCompanyDefault();
    const mergedCustomThemes = mergeCustomThemes(prefs.customThemes, orgDefaults);
    persistPrefs({
      ...DEFAULT_APPEARANCE_PREFS,
      ...orgDefaults,
      favorites: prefs.favorites || orgDefaults.favorites || DEFAULT_APPEARANCE_PREFS.favorites,
      customThemes: mergedCustomThemes,
      _followingCompanyDefault: true,
    });
    return orgDefaults;
  }, [fetchCompanyDefault, persistPrefs, prefs.customThemes, prefs.favorites]);

  const toggleWidgetVisibility = useCallback(
    (widgetId) => {
      const hidden = prefs.hiddenWidgets || [];
      const next = hidden.includes(widgetId)
        ? hidden.filter((w) => w !== widgetId)
        : [...hidden, widgetId];
      persistPrefs({ ...prefs, hiddenWidgets: next });
    },
    [prefs, persistPrefs]
  );

  const moveWidgetOrder = useCallback(
    (fromIndex, toIndex) => {
      const list = [...(prefs.widgetOrder || DEFAULT_APPEARANCE_PREFS.widgetOrder)];
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) return;
      const [item] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, item);
      persistPrefs({ ...prefs, widgetOrder: list });
    },
    [prefs, persistPrefs]
  );

  return (
    <ThemeContext.Provider
      value={{
        prefs,
        companyDefaultConfig,
        refreshCompanyDefault,
        fetchCompanyDefault,
        allThemes,
        activeTheme,
        effectiveMode,
        selectTheme,
        updatePref,
        updateMultiplePrefs,
        toggleFavoriteTheme,
        saveCustomTheme,
        deleteCustomTheme,
        duplicateTheme,
        resetAppearance,
        toggleWidgetVisibility,
        moveWidgetOrder,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

function scaleRgbaAlpha(color, scale) {
  if (!color || !color.startsWith('rgba(')) return color;
  const parts = color.replace('rgba(', '').replace(')', '').split(',').map((s) => s.trim());
  if (parts.length !== 4) return color;
  const alpha = Math.min(0.95, Math.max(0.02, Number(parts[3]) * scale));
  return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha.toFixed(3)})`;
}
