import React, { useState } from 'react';
import { KeyRound, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { ROLES } from '../../utils/permissions';
import { getCookie } from '../../utils/cookies';
import PageHeader from '../../components/shared/PageHeader';
import ProfilePhotoPicker from '../../components/shared/ProfilePhotoPicker';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function ProfileSettings() {
  const { user, refreshCurrentUser } = useAuth();
  const { runAction, service } = useData();
  const { toast } = useToast();

  const [phone, setPhone] = useState(user?.phone || '');
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');
  const [twoFA, setTwoFA] = useState(Boolean(user?.twoFactorEnabled));
  const [newPassword, setNewPassword] = useState('');
  const isFetching = useFetchLoading([], 220, false);

  const mandatory2FA = user?.role === ROLES.FOUNDER || user?.role === ROLES.PAYOUT;

  const handlePhotoChange = async (dataUrl) => {
    setProfileImage(dataUrl);
    try {
      await runAction(service.updateEmployee, user, user.id, { profileImage: dataUrl });
      await refreshCurrentUser();
    } catch (err) {
      toast.error('Error', err.message);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const updates = { phone, profileImage, twoFactorEnabled: mandatory2FA ? true : twoFA };
      if (newPassword.trim()) updates.password = newPassword.trim();
      await runAction(service.updateEmployee, user, user.id, updates);
      await refreshCurrentUser();
      setNewPassword('');
      toast.success('Profile Saved', 'Security and contact preferences updated.');
    } catch (err) {
      toast.error('Error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Security Settings"
        subtitle="Manage your STACKYR credentials, contact details, and TOTP two-factor authentication"
        badge={user?.employeeId}
      />

      <div className="grid lg:grid-cols-2 gap-6">
        <LiquidGlassCard loading={isFetching} skeletonLines={6}>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-primary)]">
              <div>
                <h3 className="text-base font-bold">{user?.name}</h3>
                <p className="text-xs text-[var(--text-secondary)]">{user?.email}</p>
              </div>
              <Badge tone="cyan">{user?.role}</Badge>
            </div>

            <ProfilePhotoPicker user={{ ...user, profileImage }} onChange={handlePhotoChange} />

            <GlassInput label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <GlassInput
              label="Change Password (Optional)"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Leave blank to keep current password"
            />

            <div className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-[var(--accent-primary)]" />
                <div>
                  <div className="text-sm font-semibold">TOTP Two-Factor Authentication</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {mandatory2FA ? 'Mandatory for your role' : 'Recommended for enhanced account protection'}
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={mandatory2FA ? true : twoFA}
                disabled={mandatory2FA}
                onChange={(e) => setTwoFA(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-primary)]"
              />
            </div>

            <WaterPillButton type="submit">
              <Save className="w-4 h-4" /> Save Account Settings
            </WaterPillButton>
          </form>
        </LiquidGlassCard>

        <LiquidGlassCard className="space-y-3">
          <h3 className="text-base font-bold flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-primary)]" /> Active Session Clearance
          </h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Your session permissions are scoped strictly to role <strong>{user?.role}</strong> and division <strong>{user?.division}</strong>. In Phase 2, authentication transitions to HttpOnly rotating refresh tokens and Speakeasy TOTP verification.
          </p>
          <div className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-xs space-y-1">
            <div className="font-semibold text-[var(--text-primary)]">Active Browser Session Cookie</div>
            <div className="font-mono text-[11px] text-[var(--accent-primary)] break-all">
              stackyr_session_uid: {getCookie('stackyr_session_uid') || 'active'} • stackyr_role: {getCookie('stackyr_role') || user?.role}
            </div>
          </div>
        </LiquidGlassCard>
      </div>
    </div>
  );
}
