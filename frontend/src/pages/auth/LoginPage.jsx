import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { USE_MOCK_API } from '../../services/api';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import UserAvatar from '../../components/shared/UserAvatar';
import BrandLogo from '../../components/shared/BrandLogo';

const ROLE_TONE = {
  FOUNDER: 'cyan',
  PAYOUT: 'emerald',
  HR: 'indigo',
  ADMIN: 'amber',
  STAFF: 'cyan',
};

export default function LoginPage() {
  const navigate = useNavigate();
  const { user, login, quickLoginDemo } = useAuth();
  const { db } = useData();
  const { toast } = useToast();

  const [email, setEmail] = useState('aarav@stackyr.io');
  const [password, setPassword] = useState('password123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [quickLoadingId, setQuickLoadingId] = useState(null);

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

  const handleQuickLogin = async (acc) => {
    if (quickLoadingId) return;
    setQuickLoadingId(acc.id);
    try {
      const res = await quickLoginDemo(acc.id, false);
      if (res.requires2FA) {
        toast.info('2FA Gate', `Enter your 6-digit authenticator code (dev: 123456) for ${acc.name}.`);
        navigate('/2fa');
      } else {
        toast.success('Signed In', `${acc.name} (${acc.role})`);
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      toast.error('Login Failed', err.message);
    } finally {
      setQuickLoadingId(null);
    }
  };

  const fallbackDemos = USE_MOCK_API
    ? [
        { id: 'usr_founder', name: 'Aarav Mehta', email: 'aarav@stackyr.io', role: 'FOUNDER', division: 'ALL', designation: 'Founder & Chief Architect', avatarColor: '#22D3EE' },
        { id: 'usr_payout', name: 'Riya Kapoor', email: 'riya@stackyr.io', role: 'PAYOUT', division: 'ALL', designation: 'Finance & Disbursement Lead', avatarColor: '#34D399' },
        { id: 'usr_hr', name: 'Neha Sharma', email: 'neha@stackyr.io', role: 'HR', division: 'ALL', designation: 'Head of People & Payroll', avatarColor: '#A855F7' },
        { id: 'usr_admin_web', name: 'Vikram Nair', email: 'vikram@stackyr.io', role: 'ADMIN', division: 'WEB', designation: 'Principal Engineering Lead', avatarColor: '#6366F1' },
        { id: 'usr_staff_web', name: 'Ananya Iyer', email: 'ananya@stackyr.io', role: 'STAFF', division: 'WEB', designation: 'Frontend Developer', avatarColor: '#22D3EE' },
        { id: 'usr_staff_apps', name: 'Meera Kulkarni', email: 'meera@stackyr.io', role: 'STAFF', division: 'APPS', designation: 'Android Developer', avatarColor: '#34D399' },
      ]
    : [
        {
          id: 'usr_founder',
          name: 'Aarav Mehta',
          email: 'aarav@stackyr.io',
          role: 'FOUNDER',
          division: 'ALL',
          designation: 'Founder & Chief Architect',
          avatarColor: '#22D3EE',
        },
      ];

  const demoAccounts = db.users?.length
    ? [
        db.users.find((u) => u.role === 'FOUNDER'),
        db.users.find((u) => u.role === 'PAYOUT'),
        db.users.find((u) => u.role === 'HR'),
        db.users.find((u) => u.role === 'ADMIN' && u.division === 'WEB'),
        db.users.find((u) => u.role === 'STAFF' && u.division === 'WEB'),
        db.users.find((u) => u.role === 'STAFF' && u.division === 'APPS'),
      ].filter(Boolean)
    : fallbackDemos;

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Primary Auth Card */}
      <LiquidGlassCard className="lg:col-span-7 relative overflow-hidden p-7 sm:p-10 flex flex-col justify-between gap-7 !rounded-[28px]">
        {/* Ambient corner highlight inside card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full blur-3xl opacity-25"
          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
        />

        <div className="relative z-10 space-y-6">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BrandLogo size="lg" showSubtitle />
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              2FA + RBAC Protected
            </div>
          </div>

          {/* Editorial Title */}
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-[34px] font-extrabold tracking-tight leading-tight text-[var(--text-primary)]">
              Welcome back to{' '}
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

          {/* Division Capability Pills */}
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

          {/* Sign-In Form */}
          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            <GlassInput
              label="Work Email"
              type="email"
              icon={Mail}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@stackyr.io"
              inputClassName="py-3 bg-white/[0.04]"
            />

            <GlassInput
              label="Password"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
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
              <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-400/35 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
              <span className="text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                TOTP 2FA mandatory for Founder &amp; Payout
              </span>
              <Link to="/forgot-password" className="text-[var(--accent-primary)] font-medium hover:underline">
                Forgot password?
              </Link>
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

        {/* Footer Legal Bar */}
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

      {/* Right Role Access Deck */}
      <LiquidGlassCard className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5 !rounded-[28px]">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--accent-primary)]">
              <Sparkles className="w-3.5 h-3.5" /> {USE_MOCK_API ? 'Quick Role Access' : 'Founder Access'}
            </div>
            {USE_MOCK_API && (
              <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-white/[0.06] border border-[var(--border-primary)] text-[var(--text-secondary)]">
                pw: password123
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {USE_MOCK_API
              ? 'Select any workspace clearance below to launch an isolated role session immediately.'
              : 'Fresh production bootstrap active with Founder account. Employees onboarded by Founder/HR sign in using their corporate credentials on the left.'}
          </p>

          <div className="space-y-2">
            {demoAccounts.map((acc) => {
              const isBusy = quickLoadingId === acc.id;
              const requires2fa = acc.twoFactorEnabled || acc.role === 'FOUNDER' || acc.role === 'PAYOUT';
              return (
                <button
                  key={acc.id}
                  type="button"
                  disabled={Boolean(quickLoadingId)}
                  onClick={() => handleQuickLogin(acc)}
                  className="group w-full p-3 rounded-2xl bg-white/[0.03] hover:bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)]/60 text-left transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar user={acc} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate flex items-center gap-1.5">
                        <span className="truncate">{acc.name}</span>
                        {requires2fa && (
                          <Lock className="w-3 h-3 text-amber-400 shrink-0" title="2FA Required" />
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">{acc.email}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex flex-col items-end gap-0.5">
                      <Badge tone={ROLE_TONE[acc.role] || 'cyan'}>{acc.role}</Badge>
                      <span className="text-[10px] font-mono text-[var(--text-secondary)]">{acc.division}</span>
                    </div>
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 text-[var(--accent-primary)] animate-spin" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--accent-primary)] group-hover:translate-x-0.5 transition" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-[var(--border-primary)] flex items-center justify-between gap-3 text-[11px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <span className="truncate">Sandbox 2FA Verification Code</span>
          </div>
          <code className="px-2.5 py-1 rounded-lg bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/35 text-[var(--accent-primary)] font-mono font-bold shrink-0">
            123456
          </code>
        </div>
      </LiquidGlassCard>
    </div>
  );
}
