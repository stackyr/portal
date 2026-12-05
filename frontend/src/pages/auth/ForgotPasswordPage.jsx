import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ExternalLink, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { service } = useData();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [step, setStep] = useState('REQUEST');
  const [requires2FA, setRequires2FA] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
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
      const res = await service.forgotPassword(email.trim());
      setRequires2FA(Boolean(res?.requires2FA));
      setPreviewUrl(res?.previewUrl || '');
      setStep('VERIFY');
      toast.success('Recovery Code Issued', 'Check your email inbox for your 6-digit recovery code.');
    } catch (err) {
      toast.error('Recovery Failed', err.message);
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
    setSending(true);
    try {
      await service.resetPasswordWithCode({
        email: email.trim(),
        emailCode: emailCode.trim(),
        newPassword,
        twoFactorCode: twoFactorCode.trim() || undefined,
      });
      setStep('DONE');
      toast.success('Password Reset', 'Sign in using your updated password.');
    } catch (err) {
      toast.error('Reset Rejected', err.message);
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
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Reset Workspace Password</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Verify your corporate email code {requires2FA ? 'and TOTP 2FA authenticator' : '(plus 2FA if enabled on your account)'} to reset your password.
        </p>
      </div>

      {step === 'DONE' ? (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 space-y-3">
          <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4" /> Password Successfully Updated
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            All previous sessions for <strong>{email}</strong> have been invalidated.
          </p>
          <WaterPillButton type="button" className="w-full" onClick={() => navigate('/login')}>
            Continue to Sign In
          </WaterPillButton>
        </div>
      ) : step === 'VERIFY' ? (
        <form onSubmit={handleConfirmReset} className="space-y-4">
          <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 text-xs text-cyan-200 space-y-1">
            <div>Recovery code sent to <strong>{email}</strong></div>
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
            label="6-Digit Email Recovery Code"
            required
            maxLength={6}
            value={emailCode}
            onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
          />

          <GlassInput
            label="New Password (min 8 chars)"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter strong new password"
          />

          <GlassInput
            label={requires2FA ? '6-Digit 2FA Authenticator Code (Required)' : '2FA Code (Required if 2FA Enabled)'}
            icon={KeyRound}
            required={requires2FA}
            maxLength={6}
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="6-digit TOTP code"
          />

          <WaterPillButton type="submit" className="w-full" loading={sending} loadingText="Resetting Password...">
            <ShieldCheck className="w-4 h-4" /> Verify &amp; Reset Password
          </WaterPillButton>
        </form>
      ) : (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <GlassInput
            label="Corporate Email"
            type="email"
            icon={Mail}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="aarav@stackyr.io"
            inputClassName="py-3 bg-white/[0.04]"
          />
          <WaterPillButton type="submit" className="w-full" loading={sending} loadingText="Sending Email Code...">
            <Mail className="w-4 h-4" /> Send 6-Digit Recovery Code
          </WaterPillButton>
        </form>
      )}
    </LiquidGlassCard>
  );
}
