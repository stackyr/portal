import React, { useRef } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { buildPresetAvatarSvg, processProfilePhotoFile } from '../../utils/imageUpload';
import UserAvatar from './UserAvatar';
import WaterPillButton from '../glass/WaterPillButton';

const AVATAR_GRADIENTS = [
  ['#22D3EE', '#6366F1'],
  ['#34D399', '#0EA5E9'],
  ['#A855F7', '#EC4899'],
  ['#F59E0B', '#F43F5E'],
];

export default function ProfilePhotoPicker({ user, onChange }) {
  const fileRef = useRef(null);
  const { toast } = useToast();

  const initials = (user?.name || 'ST')
    .split(' ')
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toUpperCase();

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processProfilePhotoFile(file, 256);
      onChange(dataUrl);
      toast.success('Photo Ready', 'Profile photo updated (persisted locally).');
    } catch (err) {
      toast.error('Upload Failed', err.message);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)]">
      <UserAvatar user={user} size="xl" />
      <div className="flex-1 space-y-2.5">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Profile Photo</div>
          <p className="text-xs text-[var(--text-secondary)]">
            Upload a square/portrait photo (auto-optimized to 256×256) or pick an avatar badge.
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFile}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-2">
          <WaterPillButton size="sm" onClick={() => fileRef.current?.click()}>
            <Camera className="w-3.5 h-3.5" /> Upload Photo
          </WaterPillButton>
          {user?.profileImage && (
            <WaterPillButton size="sm" variant="ghost" onClick={() => onChange('')}>
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </WaterPillButton>
          )}
          <div className="flex items-center gap-1.5 ml-1">
            {AVATAR_GRADIENTS.map(([c1, c2], idx) => (
              <button
                key={idx}
                type="button"
                title="Use preset gradient avatar"
                onClick={() => onChange(buildPresetAvatarSvg(initials, c1, c2))}
                className="w-6 h-6 rounded-full border border-white/30 hover:scale-110 transition cursor-pointer"
                style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
