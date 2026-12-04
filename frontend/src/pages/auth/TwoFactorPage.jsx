import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';
import UserAvatar from '../../components/shared/UserAvatar';
import Badge from '../../components/ui/Badge';

export default function TwoFactorPage() {
  const navigate = useNavigate();
  const { user, pending2FAUser, verify2FA, setPending2FAUser } = useAuth();
  const { toast } = useToast();
  const [code, setCode] = useState('123456');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Must check `user` FIRST so completing 2FA redirects straight to /dashboard instead of /login
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!pending2FAUser) {
    return <Navigate to="/login" replace />;
  }

  const handleVerify = (e) => {
    e.preventDefault();
    setError('');
    setVerifying(true);
    setTimeout(() => {
      try {
        const verifiedUser = verify2FA(code);
        toast.success('2FA Verified', `Authenticated as ${verifiedUser.name} (Session Cookie Active)`);
        navigate('/dashboard', { replace: true });
      } catch (err) {
        setError(err.message);
      } finally {
        setVerifying(false);
      }
    }, 220);
  };

  return (
    <LiquidGlassCard className="max-w-md mx-auto p-8 sm:p-9 space-y-6 !rounded-[28px] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-20 w-48 h-48 rounded-full blur-3xl opacity-25"
        style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
      />

      <div className="relative z-10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setPending2FAUser(null);
            navigate('/login', { replace: true });
          }}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Switch Account
        </button>
        <Badge tone="amber">2FA REQUIRED</Badge>
      </div>

      <div className="relative z-10 flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/[0.04] border border-[var(--border-primary)]">
        <UserAvatar user={pending2FAUser} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[var(--text-primary)] truncate">{pending2FAUser.name}</h2>
            <Badge tone="cyan">{pending2FAUser.role}</Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)] truncate">{pending2FAUser.email}</p>
        </div>
        <ShieldCheck className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
      </div>

      <div className="relative z-10 space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">Enter Authenticator Code</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Enter your 6-digit TOTP verification code (sandbox: <code className="text-[var(--accent-primary)] font-mono">123456</code>).
        </p>
      </div>

      <form onSubmit={handleVerify} className="relative z-10 space-y-4">
        <GlassInput
          label="6-Digit TOTP Code"
          icon={KeyRound}
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          placeholder="123456"
          inputClassName="py-3 font-mono text-lg tracking-[0.35em] text-center bg-white/[0.04]"
        />
        {error && (
          <div className="p-3 rounded-2xl bg-red-500/15 border border-red-400/35 text-xs text-red-200">
            {error}
          </div>
        )}
        <WaterPillButton
          type="submit"
          size="lg"
          className="w-full py-3.5"
          loading={verifying}
          loadingText="Verifying Clearance..."
        >
          Verify &amp; Enter STACKYR OS
        </WaterPillButton>
      </form>
    </LiquidGlassCard>
  );
}
