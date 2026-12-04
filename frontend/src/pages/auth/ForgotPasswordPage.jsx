import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';

export default function ForgotPasswordPage() {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    setTimeout(() => {
      setSending(false);
      setSent(true);
    }, 240);
  };

  return (
    <LiquidGlassCard className="max-w-md mx-auto p-8 sm:p-9 space-y-5 !rounded-[28px]">
      <div>
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </Link>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Reset Workspace Password</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Enter your STACKYR corporate email to receive a password recovery token.
        </p>
      </div>

      {sent ? (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 space-y-2">
          <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4" /> Recovery Instructions Dispatched
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            If an account matches <strong>{email}</strong>, a 15-minute reset link has been simulated. In Phase 1 demo mode, use password <code className="text-[var(--text-primary)]">password123</code>.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <GlassInput
            label="Corporate Email"
            type="email"
            icon={Mail}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@stackyr.io"
            inputClassName="py-3 bg-white/[0.04]"
          />
          <WaterPillButton type="submit" className="w-full" loading={sending} loadingText="Dispatching Recovery Link...">
            <Mail className="w-4 h-4" /> Send Recovery Link
          </WaterPillButton>
        </form>
      )}
    </LiquidGlassCard>
  );
}
