import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';
import BrandLogo from '../../components/shared/BrandLogo';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, login } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await login(email, password);
      if (res.requires2FA) {
        toast.info('2FA Verification Required', 'Enter your 6-digit authenticator code.');
        navigate('/2fa');
      } else {
        toast.success('Welcome to STACKYR OS', `Signed in as ${res.user.name}`);
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-stretch max-w-5xl mx-auto">
      {/* Left Primary Auth Card */}
      <LiquidGlassCard className="lg:col-span-7 relative overflow-hidden p-7 sm:p-10 flex flex-col justify-between gap-7 !rounded-[28px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full blur-3xl opacity-25"
          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
        />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BrandLogo size="lg" showSubtitle />
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Zero-Trust Auth Active
            </div>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-[34px] font-extrabold tracking-tight leading-tight text-[var(--text-primary)]">
              Sign in to{' '}
              <span
                className="bg-clip-text text-transparent"
                style={{
                  backgroundImage: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                }}
              >
                STACKYR OS
              </span>
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
              Unified command surface across Web Engineering, Mobile App Studio, Approvals, Payroll &amp; Encrypted Vaults.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-[var(--text-secondary)]">
              <Globe className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> STACKYR Web
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-[var(--text-secondary)]">
              <Smartphone className="w-3.5 h-3.5 text-[var(--accent-secondary)]" /> STACKYR Apps
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-[var(--text-secondary)]">
              <Layers className="w-3.5 h-3.5 text-emerald-400" /> Unified Approvals
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            <GlassInput
              label="Corporate Email"
              type="email"
              icon={Mail}
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              inputClassName="py-3 bg-white/[0.04]"
            />

            <GlassInput
              label="Password"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              inputClassName="py-3 bg-white/[0.04]"
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            {error && (
              <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-400/35 text-xs text-red-200 space-y-2">
                <div>{error}</div>
                {/create password|not set yet/i.test(error) && (
                  <Link
                    to={`/create-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Create Password with Email OTP →
                  </Link>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
              <span className="text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                New member? Set login password via Email OTP
              </span>
              <div className="flex items-center gap-3">
                <Link
                  to={`/create-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`}
                  className="inline-flex items-center gap-1 text-[var(--accent-emerald,#34D399)] font-semibold hover:underline"
                >
                  <KeyRound className="w-3 h-3" /> Create Password
                </Link>
                <span className="text-[var(--border-primary)]">•</span>
                <Link
                  to={`/forgot-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`}
                  className="text-[var(--accent-primary)] font-medium hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <WaterPillButton
              type="submit"
              size="lg"
              className="w-full py-3.5 text-sm font-semibold tracking-wide"
              loading={submitting}
              loadingText="Authenticating Session..."
            >
              Authenticate Session <ArrowRight className="w-4 h-4" />
            </WaterPillButton>
          </form>
        </div>

        <div className="relative z-10 pt-4 border-t border-[var(--border-primary)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-3.5">
            <Link to="/about" className="hover:text-[var(--accent-primary)] transition">About</Link>
            <Link to="/privacy-policy" className="hover:text-[var(--accent-primary)] transition">Privacy</Link>
            <Link to="/terms" className="hover:text-[var(--accent-primary)] transition">Terms</Link>
            <Link to="/staff-discipline" className="hover:text-[var(--accent-primary)] transition">Staff Discipline</Link>
          </div>
          <span className="font-mono text-[10px] text-[var(--text-secondary)]">STACKYR v1.0 • Cookie Session</span>
        </div>
      </LiquidGlassCard>

      {/* Right Security & Workspace Clearance Overview */}
      <LiquidGlassCard className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5 !rounded-[28px]">
        <div className="space-y-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--accent-primary)]">
            <ShieldCheck className="w-4 h-4" /> Enterprise Security Gate
          </div>

          <h2 className="text-xl font-bold text-[var(--text-primary)] leading-snug">
            Authenticated Organization Workspace
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Access is restricted to authorized organization members provisioned by the Founder, Admin, or HR. Credentials are verified against encrypted session cookies with role &amp; division isolation.
          </p>

          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-[var(--border-primary)] space-y-1">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <KeyRound className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Hardware / App 2FA Enforcement
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                High-clearance accounts require 6-digit TOTP authenticator verification at sign-in, vault reveal, and password change.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-[var(--border-primary)] space-y-1">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[var(--accent-secondary)]" /> Real-Time Email Audit Alerts
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Password rotations, email address changes, and security actions automatically dispatch verified email alerts and audit logs.
              </p>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-[var(--border-primary)] text-[11px] text-[var(--text-secondary)]">
          Need access or forgot your credentials? Contact your workspace <strong>Founder / Admin</strong> or use{' '}
          <Link to="/forgot-password" className="text-[var(--accent-primary)] hover:underline font-medium">
            Email Recovery
          </Link>.
        </div>
      </LiquidGlassCard>
    </div>
  );
}
