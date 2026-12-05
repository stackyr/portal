import { USE_MOCK_API } from '../services/api';

let activeMockManifestBlobUrl = null;

function hashString(input = '') {
  let h = 2166136261;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function getOrCreateHeadLink(id, rel, extras = {}) {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(id) || document.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.id = id;
    el.rel = rel;
    Object.entries(extras).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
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

  const versionToken = hashString(`${logoUrl}|${shortName}|${tagline}`);

  const primaryIcon = getOrCreateHeadLink('app-favicon-primary', 'icon');
  const png192Icon = getOrCreateHeadLink('app-favicon-192', 'icon', { sizes: '192x192' });
  const appleTouchIcon = getOrCreateHeadLink('app-apple-touch-icon', 'apple-touch-icon', {
    sizes: '180x180',
  });
  const manifestLink = getOrCreateHeadLink('app-manifest', 'manifest');

  if (activeMockManifestBlobUrl) {
    URL.revokeObjectURL(activeMockManifestBlobUrl);
    activeMockManifestBlobUrl = null;
  }

  if (!USE_MOCK_API) {
    if (logoUrl) {
      if (primaryIcon) {
        primaryIcon.removeAttribute('type');
        primaryIcon.setAttribute('href', `/api/v1/company/app-icon/favicon?v=${versionToken}`);
      }
      if (png192Icon) {
        png192Icon.setAttribute('type', 'image/png');
        png192Icon.setAttribute('sizes', '192x192');
        png192Icon.setAttribute('href', `/api/v1/company/app-icon/192?v=${versionToken}`);
      }
      if (appleTouchIcon) {
        appleTouchIcon.setAttribute('sizes', '180x180');
        appleTouchIcon.setAttribute('href', `/api/v1/company/app-icon/180?v=${versionToken}`);
      }
    } else {
      if (primaryIcon) {
        primaryIcon.setAttribute('type', 'image/svg+xml');
        primaryIcon.setAttribute('href', '/favicon.svg');
      }
      if (png192Icon) {
        png192Icon.setAttribute('type', 'image/png');
        png192Icon.setAttribute('sizes', '192x192');
        png192Icon.setAttribute('href', '/icons/icon-192.png');
      }
      if (appleTouchIcon) {
        appleTouchIcon.setAttribute('sizes', '192x192');
        appleTouchIcon.setAttribute('href', '/icons/icon-192.png');
      }
    }

    if (manifestLink) {
      manifestLink.setAttribute('href', `/api/v1/company/manifest.webmanifest?v=${versionToken}`);
    }
    return;
  }

  // Mock / offline browser mode
  if (logoUrl) {
    if (primaryIcon) {
      primaryIcon.removeAttribute('type');
      primaryIcon.setAttribute('href', logoUrl);
    }
    if (png192Icon) {
      png192Icon.removeAttribute('type');
      png192Icon.setAttribute('href', logoUrl);
    }
    if (appleTouchIcon) {
      appleTouchIcon.setAttribute('href', logoUrl);
    }
    if (manifestLink && typeof Blob !== 'undefined') {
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
      manifestLink.setAttribute('href', activeMockManifestBlobUrl);
    }
  } else {
    if (primaryIcon) {
      primaryIcon.setAttribute('type', 'image/svg+xml');
      primaryIcon.setAttribute('href', '/favicon.svg');
    }
    if (png192Icon) {
      png192Icon.setAttribute('type', 'image/png');
      png192Icon.setAttribute('sizes', '192x192');
      png192Icon.setAttribute('href', '/icons/icon-192.png');
    }
    if (appleTouchIcon) {
      appleTouchIcon.setAttribute('sizes', '192x192');
      appleTouchIcon.setAttribute('href', '/icons/icon-192.png');
    }
    if (manifestLink) {
      manifestLink.setAttribute('href', '/manifest.webmanifest');
    }
  }
}
