import React, { useEffect, useRef, useState } from 'react';

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

export default function UserAvatar({ user, size = 'md', className = '', loading = false }) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef(null);
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;
  const initials = (user?.name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toUpperCase();

  const imgUrl = user?.profileImage || '';
  const showImg = Boolean(imgUrl) && !imgFailed && !loading;

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(Boolean(imgRef.current?.complete && imgRef.current?.naturalWidth > 0));
  }, [imgUrl]);

  if (loading) {
    return (
      <div
        className={`${sizeClass} rounded-full glass-shimmer shrink-0 ${className}`}
        aria-busy="true"
        aria-label="Loading user avatar"
      />
    );
  }

  return (
    <div
      className={`relative ${sizeClass} rounded-full overflow-hidden flex items-center justify-center font-bold shrink-0 border border-white/20 select-none ${className}`}
      style={{
        background: showImg
          ? 'transparent'
          : user?.avatarColor || 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
        color: '#060913',
      }}
    >
      {showImg ? (
        <>
          {!imgLoaded && <div className="absolute inset-0 rounded-full glass-shimmer" aria-hidden="true" />}
          <img
            ref={imgRef}
            src={imgUrl}
            alt={user?.name || 'User avatar'}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover transition-opacity duration-200 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </>
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
