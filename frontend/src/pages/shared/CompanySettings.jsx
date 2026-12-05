import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Camera, Edit3, RotateCcw, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { apiClient, USE_MOCK_API } from '../../services/api';
import { processProfilePhotoFile } from '../../utils/imageUpload';
import PageHeader from '../../components/shared/PageHeader';
import BrandLogo from '../../components/shared/BrandLogo';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput } from '../../components/forms/FormControls';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function CompanySettings() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, resetAllData, refresh, service } = useData();
  const { toast } = useToast();
  const logoInputRef = useRef(null);

  const [settings, setSettings] = useState(db.companySettings);
  const [confirmReset, setConfirmReset] = useState(false);
  const isFetching = useFetchLoading([], 220, false);
  const [savingSettings, wrapSaveSettings] = useAsyncSubmit();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [resettingLogo, wrapResetLogo] = useAsyncSubmit();

  useEffect(() => {
    setSettings(db.companySettings);
  }, [db.companySettings]);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      if (!USE_MOCK_API) {
        const form = new FormData();
        form.append('logo', file);
        const res = await apiClient.post('/company/logo', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const updated = res?.data?.data;
        if (updated) setSettings(updated);
        await refresh(false);
      } else {
        const dataUrl = await processProfilePhotoFile(file, 256);
        const next = { ...settings, companyLogo: dataUrl };
        setSettings(next);
        await runAction(service.updateCompanySettings, user, next);
      }
      toast.success(
        'Company Logo Updated',
        'Applied across Navbar, Browser Favicon, and PWA App Icon.'
      );
    } catch (err) {
      toast.error('Logo Upload Failed', err?.response?.data?.error || err.message);
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await runAction(service.updateCompanySettings, user, settings);
      toast.success('Company Settings Saved', 'Updated branding, quotation rates, GST, and Play Console policies.');
    } catch (err) {
      toast.error('Unauthorized', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Branding, Settings & Policies"
        subtitle="Edit company name, logo, public policies, financial rates, and Play Console targets"
        badge="FOUNDER GOVERNANCE"
        actions={
          <WaterPillButton variant="danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw className="w-4 h-4" /> Reset Sandbox Seed Data
          </WaterPillButton>
        }
      />

      <form onSubmit={wrapSaveSettings(handleSave)} className="space-y-6">
        {/* Branding & Identity */}
        <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={5}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-primary)]">
            <div className="flex items-center gap-3">
              <Building2 className="w-5 h-5 text-[var(--accent-primary)]" />
              <div>
                <h3 className="text-base font-bold">Company Identity & Logo</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Reflected in the Top Navbar, Login Screen, Browser Favicon &amp; App Icon
                </p>
              </div>
            </div>
            <BrandLogo size="lg" showSubtitle subtitleOverride={settings.companyName} />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <GlassInput
              label="Legal Organization Name"
              required
              value={settings.companyName || ''}
              onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
            />
            <GlassInput
              label="Short Brand Name"
              required
              value={settings.brandShortName || ''}
              onChange={(e) => setSettings({ ...settings, brandShortName: e.target.value })}
            />
            <GlassInput
              label="Platform Tagline"
              value={settings.brandTagline || ''}
              onChange={(e) => setSettings({ ...settings, brandTagline: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <WaterPillButton
              type="button"
              size="sm"
              loading={uploadingLogo}
              loadingText="Uploading..."
              onClick={() => logoInputRef.current?.click()}
            >
              <Camera className="w-3.5 h-3.5" /> Upload Company Logo
            </WaterPillButton>
            {settings.companyLogo && (
              <WaterPillButton
                type="button"
                size="sm"
                variant="ghost"
                loading={resettingLogo}
                loadingText="Resetting..."
                onClick={wrapResetLogo(async () => {
                  const next = { ...settings, companyLogo: '' };
                  setSettings(next);
                  await runAction(service.updateCompanySettings, user, next);
                  toast.info(
                    'Logo Removed',
                    'Restored default STACKYR icon across Navbar, Favicon & App Icon.'
                  );
                })}
              >
                <Trash2 className="w-3.5 h-3.5" /> Reset to Monogram
              </WaterPillButton>
            )}
          </div>
        </LiquidGlassCard>

        <div className="grid lg:grid-cols-2 gap-6">
          <LiquidGlassCard className="space-y-4">
            <h3 className="text-base font-bold">Quotation & Tax Defaults (INR)</h3>
            <div className="grid grid-cols-2 gap-3">
              <GlassInput
                label="Default GST / Tax (%)"
                type="number"
                value={settings.defaultTaxPercent}
                onChange={(e) => setSettings({ ...settings, defaultTaxPercent: Number(e.target.value) })}
              />
              <GlassInput
                label="Frontend Hourly Rate (₹)"
                type="number"
                value={settings.quotationRates.frontendHourINR}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quotationRates: { ...settings.quotationRates, frontendHourINR: Number(e.target.value) },
                  })
                }
              />
              <GlassInput
                label="Backend Hourly Rate (₹)"
                type="number"
                value={settings.quotationRates.backendHourINR}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quotationRates: { ...settings.quotationRates, backendHourINR: Number(e.target.value) },
                  })
                }
              />
              <GlassInput
                label="Hosting Setup Base (₹)"
                type="number"
                value={settings.quotationRates.hostingSetupINR}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quotationRates: { ...settings.quotationRates, hostingSetupINR: Number(e.target.value) },
                  })
                }
              />
            </div>
          </LiquidGlassCard>

          <LiquidGlassCard className="space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" /> Play Console & Fee Policies
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <GlassInput
                label="Closed Testing Required Days"
                type="number"
                min={1}
                value={settings.playConsolePolicy.closedTestingRequiredDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    playConsolePolicy: {
                      ...settings.playConsolePolicy,
                      closedTestingRequiredDays: Number(e.target.value),
                    },
                  })
                }
              />
              <GlassInput
                label="Required Opted-In Testers Target"
                type="number"
                min={1}
                value={settings.playConsolePolicy.requiredOptedInTesters}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    playConsolePolicy: {
                      ...settings.playConsolePolicy,
                      requiredOptedInTesters: Number(e.target.value),
                    },
                  })
                }
              />
              <GlassInput
                label="Default Play IAP Service Fee (%)"
                type="number"
                min={0}
                max={100}
                value={settings.appFeeDefaults.iapServiceFeePercent}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    appFeeDefaults: {
                      ...settings.appFeeDefaults,
                      iapServiceFeePercent: Number(e.target.value),
                    },
                  })
                }
              />
              <GlassInput
                label="Vault Auto-Lock (Minutes)"
                type="number"
                min={1}
                value={settings.securityPolicy.vaultAutoLockMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    securityPolicy: {
                      ...settings.securityPolicy,
                      vaultAutoLockMinutes: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div className="pt-2">
              <WaterPillButton type="submit" loading={savingSettings}>
                <Save className="w-4 h-4" /> Save All Settings
              </WaterPillButton>
            </div>
          </LiquidGlassCard>
        </div>
      </form>

      {/* Direct Founder Editors for Company Pages */}
      <LiquidGlassCard className="space-y-3">
        <h3 className="text-base font-bold">Company & Staff Policy Pages (Founder Editable)</h3>
        <p className="text-xs text-[var(--text-secondary)]">
          Visible to all roles and divisions across the company. Click any page below to edit its sections live.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'About Company', path: '/about' },
            { label: 'Privacy Policy', path: '/privacy-policy' },
            { label: 'Terms & Conditions', path: '/terms' },
            { label: 'Staff Discipline', path: '/staff-discipline' },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] flex items-center justify-between text-xs font-semibold transition cursor-pointer"
            >
              <span>{item.label}</span>
              <Edit3 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            </button>
          ))}
        </div>
      </LiquidGlassCard>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset All Mock Data?"
        message="This will restore the initial STACKYR seed dataset in localStorage. Any test records you added will be cleared."
        confirmLabel="Reset Database"
        onConfirm={async () => {
          await resetAllData();
          const snap = await service.getSnapshot();
          if (snap?.companySettings) setSettings(snap.companySettings);
          toast.info('Database Restored', 'All records refreshed cleanly.');
        }}
      />
    </div>
  );
}
