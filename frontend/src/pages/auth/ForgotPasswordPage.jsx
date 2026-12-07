import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';

export default function ForgotPasswordPage({ mode = 'reset' }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { service } = useData();
  const { toast } = useToast();

  const isCreateMode = mode === 'create' || searchParams.get('mode') === 'create';

  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [step, setStep] = useState('REQUEST');
  const [requires2FA, setRequires2FA] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [sending, setSending] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleRequestCode = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    try {
      const res = await service.forgotPassword(email.trim(), isCreateMode ? 'create' : 'reset');
      setRequires2FA(Boolean(res?.requires2FA));
      setPreviewUrl(res?.previewUrl || '');
      setStep('VERIFY');
      toast.success(
        isCreateMode ? 'Verification OTP Sent' : 'Recovery Code Issued',
        `Check your email inbox (${email.trim()}) for the 6-digit OTP.`
      );
    } catch (err) {
      toast.error(isCreateMode ? 'OTP Request Failed' : 'Recovery Failed', err.message);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('Weak Password', 'Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mismatch', 'Password and Confirm Password do not match.');
      return;
    }
    setSending(true);
    try {
      await service.resetPasswordWithCode({
        email: email.trim(),
        emailCode: emailCode.trim(),
        newPassword,
        twoFactorCode: requires2FA && twoFactorCode.trim() ? twoFactorCode.trim() : undefined,
      });
      setStep('DONE');
      toast.success(
        isCreateMode ? 'Password Created' : 'Password Reset',
        'You can now sign in with your email and password.'
      );
    } catch (err) {
      toast.error(isCreateMode ? 'Password Creation Failed' : 'Reset Rejected', err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <LiquidGlassCard className="max-w-md mx-auto p-8 sm:p-9 space-y-5 !rounded-[28px]">
      <div>
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </Link>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          {isCreateMode ? 'Create Workspace Password' : 'Reset Workspace Password'}
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          {isCreateMode
            ? 'Verify your onboarded corporate email via 6-digit OTP to create your login password.'
            : `Verify your corporate email code ${requires2FA ? 'and TOTP 2FA authenticator' : '(plus 2FA if enabled on your account)'} to reset your password.`}
        </p>
      </div>

      {step === 'DONE' ? (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 space-y-3">
          <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4" />{' '}
            {isCreateMode ? 'Password Successfully Created' : 'Password Successfully Updated'}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Your workspace login for <strong>{email}</strong> is now ready.
          </p>
          <WaterPillButton
            type="button"
            className="w-full"
            onClick={() => navigate(`/login?email=${encodeURIComponent(email.trim())}`)}
          >
            Continue to Sign In
          </WaterPillButton>
        </div>
      ) : step === 'VERIFY' ? (
        <form onSubmit={handleConfirmReset} className="space-y-4">
          <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 text-xs text-cyan-200 space-y-1">
            <div>
              6-digit OTP sent to <strong>{email}</strong>
            </div>
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline font-semibold text-[var(--accent-primary)]"
              >
                Open Free Sandbox Preview <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <GlassInput
            label="6-Digit Email OTP Code"
            required
            maxLength={6}
            value={emailCode}
            onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            inputClassName="font-mono tracking-[0.3em] text-center"
          />

          <GlassInput
            label={isCreateMode ? 'Create Password (min 8 chars)' : 'New Password (min 8 chars)'}
            type={showPass ? 'text' : 'password'}
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter strong password"
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />

          <GlassInput
            label="Confirm Password"
            type={showPass ? 'text' : 'password'}
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
          />

          {requires2FA && (
            <GlassInput
              label="6-Digit 2FA Authenticator Code (Required)"
              icon={KeyRound}
              required
              maxLength={6}
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit TOTP code"
            />
          )}

          <div className="flex gap-2">
            <WaterPillButton
              type="button"
              variant="ghost"
              onClick={() => setStep('REQUEST')}
              disabled={sending}
            >
              Resend OTP
            </WaterPillButton>
            <WaterPillButton
              type="submit"
              className="flex-1"
              loading={sending}
              loadingText={isCreateMode ? 'Creating Password...' : 'Resetting Password...'}
            >
              <ShieldCheck className="w-4 h-4" />{' '}
              {isCreateMode ? 'Verify OTP & Create Password' : 'Verify & Reset Password'}
            </WaterPillButton>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <GlassInput
            label="Corporate / Work Email"
            type="email"
            icon={Mail}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="employee@company.com"
            inputClassName="py-3 bg-white/[0.04]"
          />
          <WaterPillButton type="submit" className="w-full" loading={sending} loadingText="Sending Email OTP...">
            <Mail className="w-4 h-4" />{' '}
            {isCreateMode ? 'Send 6-Digit Email OTP' : 'Send 6-Digit Recovery Code'}
          </WaterPillButton>
        </form>
      )}
    </LiquidGlassCard>
  );
}
