import React, { useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function ClientCredentialVaultPage({ divisionScope = 'WEB' }) {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const [revealedMap, setRevealedMap] = useState({});
  const [totpTarget, setTotpTarget] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const isFetching = useFetchLoading([divisionScope], 240, false);
  const [unlockingVault, wrapRevealVault] = useAsyncSubmit();
  const [addingVault, wrapAddVault] = useAsyncSubmit();

  const [form, setForm] = useState({
    label: '',
    provider: divisionScope === 'APPS' ? 'Play Signing Keystore' : 'Vercel',
    environment: 'Production',
    usernameOrKeyId: '',
    secretValue: '',
  });

  const autoLockSeconds = (db.companySettings?.securityPolicy?.vaultAutoLockMinutes || 5) * 60;

  // Auto-lock countdown when any secret is revealed
  useEffect(() => {
    const hasOpen = Object.keys(revealedMap).length > 0;
    if (!hasOpen) {
      setLockSecondsLeft(0);
      return undefined;
    }
    setLockSecondsLeft(autoLockSeconds);
    const interval = setInterval(() => {
      setLockSecondsLeft((prev) => {
        if (prev <= 1) {
          setRevealedMap({});
          toast.info('Vault Auto-Locked', 'Secrets masked due to inactivity policy.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [Object.keys(revealedMap).length, autoLockSeconds]);

  const entries = (db.vaultCredentials || []).filter(
    (v) => !divisionScope || divisionScope === 'ALL' || v.division === divisionScope
  );

  const handleRevealSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await runAction(service.revealVaultSecret, user, totpTarget.id, totpCode);
      setRevealedMap((prev) => ({ ...prev, [res.id]: res.secretValue }));
      toast.success('2FA Verified', `Revealed "${totpTarget.label}" (audited).`);
      setTotpTarget(null);
      setTotpCode('');
    } catch (err) {
      toast.error('2FA Failed', err.message);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await runAction(service.addVaultEntry, user, { ...form, division: divisionScope });
      toast.success('Encrypted Entry Stored', 'Saved with AES-256-GCM encryption.');
      setAddOpen(false);
      setForm({ ...form, label: '', usernameOrKeyId: '', secretValue: '' });
    } catch (err) {
      toast.error('Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={divisionScope === 'APPS' ? 'Keystore & AdMob Security Vault' : 'Client Hosting & Credential Vault'}
        subtitle="2FA-gated secret reveal, inactivity auto-lock, and immutable access trail"
        badge={lockSecondsLeft > 0 ? `AUTO-LOCK IN ${lockSecondsLeft}s` : 'VAULT LOCKED'}
        actions={
          <>
            {Object.keys(revealedMap).length > 0 && (
              <WaterPillButton variant="ghost" onClick={() => setRevealedMap({})}>
                <Lock className="w-4 h-4" /> Lock All Secrets
              </WaterPillButton>
            )}
            <WaterPillButton onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" /> Store New Secret
            </WaterPillButton>
          </>
        }
      />

      {isFetching ? (
        <CardGridSkeleton count={4} colsClass="grid md:grid-cols-2 gap-5" />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {entries.map((entry) => {
          const revealed = revealedMap[entry.id];
          return (
            <LiquidGlassCard key={entry.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge tone="cyan">{entry.provider}</Badge>
                    <Badge tone="indigo">{entry.environment}</Badge>
                  </div>
                  <h3 className="text-base font-bold">{entry.label}</h3>
                  <p className="text-xs font-mono text-[var(--text-secondary)] mt-0.5">{entry.usernameOrKeyId}</p>
                </div>
                <KeyRound className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
              </div>

              <div className="p-3 rounded-2xl bg-black/40 border border-[var(--border-primary)] font-mono text-xs flex items-center justify-between gap-2">
                <span className="truncate text-emerald-300">
                  {revealed || entry.encryptedPreview}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {revealed ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(revealed);
                          toast.success('Secret Copied', 'Copied to clipboard securely.');
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--accent-primary)] cursor-pointer"
                        title="Copy decrypted secret"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...revealedMap };
                          delete next[entry.id];
                          setRevealedMap(next);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--text-secondary)] cursor-pointer"
                        title="Mask secret"
                      >
                        <EyeOff className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <WaterPillButton size="sm" onClick={() => setTotpTarget(entry)}>
                      <Eye className="w-3.5 h-3.5" /> 2FA Reveal
                    </WaterPillButton>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-primary)]">
                <span>
                  Last accessed: {entry.lastRevealedAt ? formatDate(entry.lastRevealedAt, true) : 'Never'} ({entry.revealHistory?.length || 0} events)
                </span>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(entry)}
                  className="text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Purge
                </button>
              </div>
            </LiquidGlassCard>
          );
        })}
        </div>
      )}

      {/* 2FA Modal */}
      <GlassModal
        open={Boolean(totpTarget)}
        onClose={() => setTotpTarget(null)}
        title="2FA Vault Unlock Verification"
        subtitle={`Unlocking "${totpTarget?.label}" will be logged in Audit Logs`}
        maxWidth="max-w-md"
      >
        <form onSubmit={wrapRevealVault(handleRevealSubmit)} className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-[var(--accent-primary)]">
            <ShieldCheck className="w-4 h-4" /> Enter your 6-digit TOTP Authenticator Code
          </div>
          <GlassInput
            label="TOTP Code"
            maxLength={6}
            required
            placeholder="000000"
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
          />
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setTotpTarget(null)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={unlockingVault}>Verify & Decrypt</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      {/* Add Vault Entry */}
      <GlassModal open={addOpen} onClose={() => setAddOpen(false)} title="Encrypt & Store Credential">
        <form onSubmit={wrapAddVault(handleAdd)} className="space-y-3">
          <GlassInput label="Credential Label" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <GlassSelect label="Provider" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
              {(divisionScope === 'APPS'
                ? ['Play Signing Keystore', 'AdMob', 'Firebase', 'Play Console Service JSON']
                : ['Vercel', 'Render', 'Cloudflare', 'MongoDB Atlas', 'AWS']
              ).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </GlassSelect>
            <GlassSelect label="Environment" value={form.environment} onChange={(e) => setForm({ ...form, environment: e.target.value })}>
              <option value="Production">Production</option>
              <option value="Staging">Staging</option>
            </GlassSelect>
          </div>
          <GlassInput label="Key Alias / Username / ID" required value={form.usernameOrKeyId} onChange={(e) => setForm({ ...form, usernameOrKeyId: e.target.value })} />
          <GlassInput label="Secret Value / Password / JSON" type="password" required value={form.secretValue} onChange={(e) => setForm({ ...form, secretValue: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <WaterPillButton variant="ghost" onClick={() => setAddOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={addingVault}>Encrypt & Store</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Purge Encrypted Secret?"
        message={`Permanently delete "${deleteTarget?.label}" from the vault? This action is audited and irreversible.`}
        confirmLabel="Purge Secret"
        onConfirm={async () => {
          await runAction(service.deleteVaultEntry, user, deleteTarget.id);
          toast.info('Vault Entry Purged', deleteTarget.label);
        }}
      />
    </div>
  );
}
