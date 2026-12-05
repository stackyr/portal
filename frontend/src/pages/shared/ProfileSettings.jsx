import React, { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, Lock, MailCheck, Save, ShieldCheck } from 'lucide-react';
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
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function ProfileSettings() {
  const { user, refreshCurrentUser } = useAuth();
  const { runAction, service } = useData();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');
  const [twoFA, setTwoFA] = useState(Boolean(user?.twoFactorEnabled));

  useEffect(() => {
    setName(user?.name || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
    setProfileImage(user?.profileImage || '');
    setTwoFA(Boolean(user?.twoFactorEnabled));
  }, [user?.name, user?.email, user?.phone, user?.profileImage, user?.twoFactorEnabled]);
  const [provisioning2FA, setProvisioning2FA] = useState(false);
  const [setupSecretInfo, setSetupSecretInfo] = useState(null);
  const [rotateAuthVerify, setRotateAuthVerify] = useState('');

  // 2-step Password Change via Email OTP + Mandatory 2FA (if enabled)
  const [currentPassword, setCurrentPassword] = useState('');
  const [otpIssued, setOtpIssued] = useState(false);
  const [emailCode, setEmailCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [requestingCode, setRequestingCode] = useState(false);
  const [confirmingPassword, setConfirmingPassword] = useState(false);
  const [sandboxPreviewUrl, setSandboxPreviewUrl] = useState('');

  const isFetching = useFetchLoading([], 220, false);
  const [savingProfile, wrapSaveProfile] = useAsyncSubmit();

  const mandatory2FA = user?.role === ROLES.FOUNDER || user?.role === ROLES.PAYOUT;
  const canEditLoginEmail = user?.role === ROLES.FOUNDER || user?.role === ROLES.ADMIN;
  const requires2FAForPassword = mandatory2FA || Boolean(user?.twoFactorEnabled) || twoFA;

  const handlePhotoChange = async (dataUrl) => {
    setProfileImage(dataUrl);
    try {
      await runAction(service.updateEmployee, user, user.id, { profileImage: dataUrl });
      await refreshCurrentUser();
    } catch (err) {
      toast.error('Error', err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      const updates = {
        phone,
        twoFactorEnabled: mandatory2FA ? true : twoFA,
      };
      if (profileImage !== (user?.profileImage || '')) {
        updates.profileImage = profileImage;
      }
      if (name.trim()) {
        updates.name = name.trim();
      }
      if (canEditLoginEmail && email.trim()) {
        updates.email = email.trim().toLowerCase();
      }
      await runAction(service.updateEmployee, user, user.id, updates);
      await refreshCurrentUser();
      toast.success('Profile Saved', 'Name, contact details & 2FA preferences updated.');
    } catch (err) {
      toast.error('Error', err.message);
    }
  };

  const handleProvision2FA = async () => {
    setProvisioning2FA(true);
    try {
      const trimmedVerify = rotateAuthVerify.trim();
      const payload = trimmedVerify
        ? /^\d{6}$/.test(trimmedVerify)
          ? { currentCode: trimmedVerify }
          : { currentPassword: trimmedVerify }
        : {};
      const res = await service.setup2FA(payload);
      setSetupSecretInfo(res);
      setTwoFA(true);
      setRotateAuthVerify('');
      await refreshCurrentUser();
      toast.success('2FA Configured', 'Save your TOTP authenticator secret cleanly.');
    } catch (err) {
      toast.error('2FA Setup Failed', err.message);
    } finally {
      setProvisioning2FA(false);
    }
  };

  const handleRequestEmailCode = async (e) => {
    e.preventDefault();
    if (!currentPassword.trim()) {
      toast.error('Current Password Required', 'Enter your current password to request an email code.');
      return;
    }
    setRequestingCode(true);
    setSandboxPreviewUrl('');
    try {
      const res = await service.requestPasswordChangeCode(currentPassword);
      setOtpIssued(true);
      if (res?.previewUrl) setSandboxPreviewUrl(res.previewUrl);
      toast.success(
        'Verification Code Sent',
        `A 6-digit code was sent to ${res?.emailMasked || user?.email}.`
      );
    } catch (err) {
      toast.error('Verification Failed', err.message);
    } finally {
      setRequestingCode(false);
    }
  };

  const handleConfirmPasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('Weak Password', 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mismatch', 'New password and confirmation do not match.');
      return;
    }
    if (requires2FAForPassword && !/^\d{6}$/.test(twoFactorCode.trim())) {
      toast.error('2FA Required', 'Enter your 6-digit TOTP Authenticator code to authorize password change.');
      return;
    }
    setConfirmingPassword(true);
    try {
      await service.confirmPasswordChange({
        emailCode: emailCode.trim(),
        newPassword,
        twoFactorCode: requires2FAForPassword ? twoFactorCode.trim() : undefined,
      });
      await refreshCurrentUser();
      setCurrentPassword('');
      setEmailCode('');
      setNewPassword('');
      setConfirmPassword('');
      setTwoFactorCode('');
      setOtpIssued(false);
      setSandboxPreviewUrl('');
      toast.success('Password Changed', 'Your password was rotated via Email OTP + 2FA and older sessions were signed out.');
    } catch (err) {
      toast.error('Password Update Rejected', err.message);
    } finally {
      setConfirmingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Security Settings"
        subtitle="Manage credentials, email OTP password verification, and TOTP two-factor authentication"
        badge={user?.employeeId}
      />

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <LiquidGlassCard loading={isFetching} skeletonLines={6}>
          <form onSubmit={wrapSaveProfile(handleSaveProfile)} className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-primary)]">
              <div>
                <h3 className="text-base font-bold">{user?.name}</h3>
                <p className="text-xs text-[var(--text-secondary)]">{user?.email}</p>
              </div>
              <Badge tone="cyan">{user?.role}</Badge>
            </div>

            <ProfilePhotoPicker user={{ ...user, profileImage }} onChange={handlePhotoChange} />

            <GlassInput
              label="Full Name"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
            />

            {canEditLoginEmail && (
              <GlassInput
                label="Login Email ID (Founder / Admin Editable)"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            )}

            <GlassInput label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />

            <div className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="w-5 h-5 text-[var(--accent-primary)]" />
                  <div>
                    <div className="text-sm font-semibold">TOTP Two-Factor Authentication</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {mandatory2FA
                        ? 'Mandatory for your role (login, vault & password change)'
                        : 'Recommended — required on password changes when enabled'}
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

              <div className="space-y-2.5 pt-2 border-t border-[var(--border-primary)]">
                {user?.twoFactorEnabled && (
                  <GlassInput
                    label="Verify Password or Current 6-Digit Code (Required to Rotate Existing Key)"
                    type="password"
                    value={rotateAuthVerify}
                    onChange={(e) => setRotateAuthVerify(e.target.value)}
                    placeholder="Current password or 6-digit TOTP"
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Authenticator Key Status: {user?.twoFactorEnabled ? 'Configured' : 'Generate new key'}
                  </span>
                  <WaterPillButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    loading={provisioning2FA}
                    onClick={handleProvision2FA}
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Configure Authenticator Secret
                  </WaterPillButton>
                </div>
              </div>

              {setupSecretInfo?.secret && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs space-y-1">
                  <div className="font-semibold text-emerald-300">Add this TOTP Secret to Google/Authy Authenticator:</div>
                  <code className="block font-mono text-[var(--text-primary)] break-all">{setupSecretInfo.secret}</code>
                </div>
              )}
            </div>

            <WaterPillButton type="submit" loading={savingProfile}>
              <Save className="w-4 h-4" /> Save Profile &amp; 2FA Preferences
            </WaterPillButton>
          </form>
        </LiquidGlassCard>

        <div className="space-y-6">
          <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={6}>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-primary)]">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--accent-primary)]" />
                <h3 className="text-base font-bold">High-Security Password Change</h3>
              </div>
              <Badge tone={requires2FAForPassword ? 'amber' : 'cyan'}>
                {requires2FAForPassword ? 'Email OTP + 2FA' : 'Email OTP'}
              </Badge>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Changing your password requires a <strong>6-digit Email Verification Code</strong>
              {requires2FAForPassword ? (
                <> and your <strong>6-digit 2FA Authenticator Code</strong></>
              ) : null}
              . Changing your password signs out all other active sessions.
            </p>

            {!otpIssued ? (
              <form onSubmit={handleRequestEmailCode} className="space-y-3">
                <GlassInput
                  label="Step 1: Verify Current Password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                />
                <WaterPillButton type="submit" loading={requestingCode} loadingText="Sending Email Code...">
                  <MailCheck className="w-4 h-4" /> Send 6-Digit Email Code
                </WaterPillButton>
              </form>
            ) : (
              <form onSubmit={handleConfirmPasswordChange} className="space-y-3">
                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 text-xs text-cyan-200 flex flex-wrap items-center justify-between gap-2">
                  <span>6-digit verification code sent to <strong>{user?.email}</strong></span>
                  {sandboxPreviewUrl && (
                    <a
                      href={sandboxPreviewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline font-semibold text-[var(--accent-primary)]"
                    >
                      Open Free Inbox Preview <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <GlassInput
                  label="6-Digit Email Verification Code"
                  required
                  maxLength={6}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="e.g. 482910"
                />

                <div className="grid sm:grid-cols-2 gap-3">
                  <GlassInput
                    label="New Password (min 8 chars)"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New strong password"
                  />
                  <GlassInput
                    label="Confirm New Password"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                  />
                </div>

                {requires2FAForPassword && (
                  <GlassInput
                    label="2FA Authenticator Code (Required)"
                    required
                    maxLength={6}
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit TOTP code"
                  />
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <WaterPillButton type="submit" loading={confirmingPassword} loadingText="Updating Password...">
                    <ShieldCheck className="w-4 h-4" /> Verify &amp; Update Password
                  </WaterPillButton>
                  <WaterPillButton
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setOtpIssued(false);
                      setEmailCode('');
                      setTwoFactorCode('');
                    }}
                  >
                    Start Over
                  </WaterPillButton>
                </div>
              </form>
            )}
          </LiquidGlassCard>

          <LiquidGlassCard className="space-y-3">
            <h3 className="text-base font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[var(--accent-primary)]" /> Active Session Clearance
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your session permissions are scoped strictly to role <strong>{user?.role}</strong> and division <strong>{user?.division}</strong> with HttpOnly cookies and JWT token version revocation.
            </p>
            <div className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-xs space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">Active Session Binding</div>
              <div className="font-mono text-[11px] text-[var(--accent-primary)] break-all">
                user: {user?.email} • role: {getCookie('stackyr_role') || user?.role} • 2FA: {requires2FAForPassword ? 'ENFORCED' : 'OPTIONAL'}
              </div>
            </div>
          </LiquidGlassCard>
        </div>
      </div>
    </div>
  );
}
