import { USE_MOCK_API } from '../services/api';

let activeMockManifestBlobUrl = null;
let lastAppliedSignature = '';

function hashString(input = '') {
  let h = 2166136261;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function replaceHeadLink(id, rel, attrs = {}) {
  if (typeof document === 'undefined') return null;
  const existingById = document.getElementById(id);
  if (existingById) existingById.remove();

  const el = document.createElement('link');
  el.id = id;
  el.rel = rel;
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') {
      el.setAttribute(k, v);
    }
  });
  document.head.appendChild(el);
  return el;
}

/**
 * Syncs browser favicon, Apple Touch Icon, PWA manifest, and title tags
 * with the active company logo & brand metadata stored in CompanySettings.
 */
export function syncCompanyBrandHead(companySettings = {}) {
  if (typeof document === 'undefined') return;

  const shortName = String(companySettings.brandShortName || 'STACKYR').trim() || 'STACKYR';
  const companyName = String(companySettings.companyName || 'STACKYR Technologies Pvt. Ltd.').trim();
  const tagline = String(companySettings.brandTagline || 'Master Operating System').trim();
  const logoUrl = String(companySettings.companyLogo || '').trim();
  const appShortTitle = shortName.toUpperCase().includes('OS') ? shortName : `${shortName} OS`;

  try {
    localStorage.setItem(
      'stackyr_public_brand_v1',
      JSON.stringify({
        brandShortName: shortName,
        brandTagline: tagline,
        companyName,
        companyLogo: logoUrl,
      })
    );
  } catch {
    // Ignore storage quota errors
  }

  document.title = tagline ? `${shortName} — ${tagline}` : companyName;

  const appleTitleMeta =
    document.getElementById('app-apple-title') ||
    document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitleMeta) {
    appleTitleMeta.setAttribute('content', appShortTitle);
  }

  const versionToken = hashString(`${logoUrl}|${shortName}|${tagline}|${USE_MOCK_API}`);
  if (lastAppliedSignature === versionToken) return;
  lastAppliedSignature = versionToken;

  if (activeMockManifestBlobUrl) {
    URL.revokeObjectURL(activeMockManifestBlobUrl);
    activeMockManifestBlobUrl = null;
  }

  if (!USE_MOCK_API) {
    if (logoUrl) {
      replaceHeadLink('app-favicon-primary', 'icon', {
        type: 'image/png',
        href: `/api/v1/company/app-icon/favicon?v=${versionToken}`,
      });
      replaceHeadLink('app-favicon-shortcut', 'shortcut icon', {
        type: 'image/png',
        href: `/api/v1/company/app-icon/favicon?v=${versionToken}`,
      });
      replaceHeadLink('app-favicon-192', 'icon', {
        type: 'image/png',
        sizes: '192x192',
        href: `/api/v1/company/app-icon/192?v=${versionToken}`,
      });
      replaceHeadLink('app-apple-touch-icon', 'apple-touch-icon', {
        sizes: '180x180',
        href: `/api/v1/company/app-icon/180?v=${versionToken}`,
      });
    } else {
      replaceHeadLink('app-favicon-primary', 'icon', {
        type: 'image/svg+xml',
        href: '/favicon.svg',
      });
      replaceHeadLink('app-favicon-shortcut', 'shortcut icon', {
        type: 'image/svg+xml',
        href: '/favicon.svg',
      });
      replaceHeadLink('app-favicon-192', 'icon', {
        type: 'image/png',
        sizes: '192x192',
        href: '/icons/icon-192.png',
      });
      replaceHeadLink('app-apple-touch-icon', 'apple-touch-icon', {
        sizes: '192x192',
        href: '/icons/icon-192.png',
      });
    }

    replaceHeadLink('app-manifest', 'manifest', {
      href: `/api/v1/company/manifest.webmanifest?v=${versionToken}`,
    });
    return;
  }

  // Mock / offline browser mode
  if (logoUrl) {
    replaceHeadLink('app-favicon-primary', 'icon', { href: logoUrl });
    replaceHeadLink('app-favicon-shortcut', 'shortcut icon', { href: logoUrl });
    replaceHeadLink('app-favicon-192', 'icon', { sizes: '192x192', href: logoUrl });
    replaceHeadLink('app-apple-touch-icon', 'apple-touch-icon', { href: logoUrl });

    if (typeof Blob !== 'undefined') {
      const origin = window.location.origin;
      const manifestPayload = {
        id: '/',
        name: tagline ? `${shortName} — ${tagline}` : companyName,
        short_name: appShortTitle,
        description: `Unified Multi-Division Command Surface for ${shortName}`,
        start_url: `${origin}/dashboard`,
        scope: `${origin}/`,
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#060913',
        theme_color: '#060913',
        icons: [
          { src: logoUrl, sizes: '192x192', purpose: 'any' },
          { src: logoUrl, sizes: '512x512', purpose: 'any' },
        ],
      };
      activeMockManifestBlobUrl = URL.createObjectURL(
        new Blob([JSON.stringify(manifestPayload)], { type: 'application/manifest+json' })
      );
      replaceHeadLink('app-manifest', 'manifest', { href: activeMockManifestBlobUrl });
    }
  } else {
    replaceHeadLink('app-favicon-primary', 'icon', {
      type: 'image/svg+xml',
      href: '/favicon.svg',
    });
    replaceHeadLink('app-favicon-shortcut', 'shortcut icon', {
      type: 'image/svg+xml',
      href: '/favicon.svg',
    });
    replaceHeadLink('app-favicon-192', 'icon', {
      type: 'image/png',
      sizes: '192x192',
      href: '/icons/icon-192.png',
    });
    replaceHeadLink('app-apple-touch-icon', 'apple-touch-icon', {
      sizes: '192x192',
      href: '/icons/icon-192.png',
    });
    replaceHeadLink('app-manifest', 'manifest', { href: '/manifest.webmanifest' });
  }
}
