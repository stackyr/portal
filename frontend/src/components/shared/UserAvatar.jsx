import React, { useState } from 'react';

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

export default function UserAvatar({ user, size = 'md', className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;
  const initials = (user?.name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toUpperCase();

  const showImg = Boolean(user?.profileImage) && !imgFailed;

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden flex items-center justify-center font-bold shrink-0 border border-white/20 select-none ${className}`}
      style={{
        background: showImg
          ? 'transparent'
          : user?.avatarColor || 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
        color: '#060913',
      }}
    >
      {showImg ? (
        <img
          src={user.profileImage}
          alt={user?.name || 'User avatar'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
