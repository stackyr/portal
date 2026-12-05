import React, { useEffect, useRef, useState } from 'react';
import { useData } from '../../contexts/DataContext';

export default function BrandLogo({ size = 'md', showSubtitle = false, subtitleOverride }) {
  const { db, publicHydrated } = useData();
  const settings = db.companySettings || {};
  const shortName = settings.brandShortName || 'STACKYR';
  const tagline = subtitleOverride || settings.brandTagline || 'Master Operating System';
  const logoUrl = settings.companyLogo || '';

  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(Boolean(imgRef.current?.complete && imgRef.current?.naturalWidth > 0));
  }, [logoUrl]);

  useEffect(() => {
    const targetFavicon = logoUrl && !imgFailed ? logoUrl : '/favicon.svg';
    const iconLink = document.querySelector('link[rel="icon"][type="image/svg+xml"]') || document.querySelector('link[rel="icon"]');
    if (iconLink && iconLink.getAttribute('href') !== targetFavicon) {
      iconLink.setAttribute('href', targetFavicon);
    }
  }, [logoUrl, imgFailed]);

  const boxSize = size === 'lg' ? 'w-11 h-11 text-lg' : 'w-9 h-9 text-sm';
  const showImage = Boolean(logoUrl) && !imgFailed;
  const waitingLogoFetch = !publicHydrated && !logoUrl;

  return (
    <div className="flex items-center gap-2.5 select-none min-w-0">
      {waitingLogoFetch ? (
        <div className={`${boxSize} rounded-2xl glass-shimmer shrink-0`} aria-hidden="true" />
      ) : showImage ? (
        <div className={`relative ${boxSize} rounded-2xl overflow-hidden border border-white/20 shadow-lg shrink-0 bg-white/5`}>
          {!imgLoaded && <div className="absolute inset-0 glass-shimmer" aria-hidden="true" />}
          <img
            ref={imgRef}
            src={logoUrl}
            alt={settings.companyName || shortName}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover transition-opacity duration-200 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </div>
      ) : (
        <div
          className={`${boxSize} rounded-2xl flex items-center justify-center font-extrabold shadow-lg border border-white/20 shrink-0`}
          style={{
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            color: '#060913',
          }}
        >
          {shortName.charAt(0).toUpperCase()}
        </div>
      )}

      <div className={`leading-tight min-w-0 ${size === 'lg' ? '' : 'hidden sm:block'}`}>
        <div className="font-display font-bold tracking-tight text-sm text-[var(--text-primary)] truncate flex items-center gap-1.5">
          <span className="truncate">{shortName}</span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white/10 text-[var(--accent-primary)] shrink-0">
            OS
          </span>
        </div>
        {showSubtitle && (
          <div className="text-[11px] text-[var(--text-secondary)] truncate">{tagline}</div>
        )}
      </div>
    </div>
  );
}
