import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  History,
  Mail,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { canAccessDivision, hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput, GlassSelect, GlassTextarea } from '../../components/forms/FormControls';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import DataTable from '../../components/tables/DataTable';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { useFetchLoading } from '../../hooks/useFetchLoading';

const FREE_PROVIDER_PRESETS = [
  {
    id: 'AUTO_FREE',
    name: 'Auto Free Tier',
    badge: 'RECOMMENDED',
    desc: 'Uses Gmail / Brevo SMTP if configured, otherwise zero-config Ethereal free sandbox preview.',
    host: '',
    port: 587,
    secure: false,
  },
  {
    id: 'GMAIL_SMTP',
    name: 'Gmail Free SMTP',
    badge: '500 / DAY FREE',
    desc: 'Uses your Gmail + Google App Password via smtp.gmail.com:465 (TLS).',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
  },
  {
    id: 'BREVO_SMTP',
    name: 'Brevo Free Relay',
    badge: '300 / DAY FREE',
    desc: 'Uses Brevo transactional SMTP relay (smtp-relay.brevo.com:587).',
    host: 'smtp-relay.brevo.com',
    port: 587,
    secure: false,
  },
  {
    id: 'MAILTRAP_SMTP',
    name: 'Mailtrap Free',
    badge: 'SANDBOX',
    desc: 'Uses Mailtrap SMTP inbox for staging & QA verification.',
    host: 'sandbox.smtp.mailtrap.io',
    port: 587,
    secure: false,
  },
  {
    id: 'ETHEREAL_FREE',
    name: 'Ethereal Free Sandbox',
    badge: 'ZERO CONFIG',
    desc: 'Generates instant free preview URLs without any external SMTP account.',
    host: '',
    port: 587,
    secure: false,
  },
];

const ALERT_TOGGLE_LABELS = [
  { key: 'approvals', label: 'Approvals Hub & Sign-Offs', desc: 'Payroll, Quotations, Releases, Library & Task approvals' },
  { key: 'payrollAndPayout', label: 'Payroll & Payout Disbursements', desc: 'HR drafts, Founder approvals, UTR disbursements & holds' },
  { key: 'tasksAndWorkspaces', label: 'Workspaces & Kanban Tasks', desc: 'Squad creations, task assignments & review gates' },
  { key: 'leavesAndAttendance', label: 'Leave Desk & Attendance Alerts', desc: 'Leave applications, HR decisions & shift anomalies' },
  { key: 'appsAndReleases', label: 'Mobile Apps & Closed Testing', desc: '14-day Play Console testing, store releases & bonuses' },
  { key: 'webAndQuotations', label: 'Web Intake, Quotes & Docs', desc: 'Client intakes, quotation reviews & document updates' },
  { key: 'securityAndAuth', label: 'Zero-Trust Security Alerts', desc: 'Password OTPs, 2FA failures, vault reveals & role updates' },
  { key: 'companyUpdates', label: 'Company Branding & Policies', desc: 'Global configuration & document updates' },
];

export default function EmailNotificationHub() {
  const { user } = useAuth();
  const { db, service, refresh } = useData();
  const { toast } = useToast();
  const isFounder = user?.role === ROLES.FOUNDER;
  const canConfig = hasPermission(user, PERMISSIONS.EMAIL_HUB_CONFIG);

  const [activeTab, setActiveTab] = useState('COMPOSE');
  const [overview, setOverview] = useState({ config: null, templates: [], logs: [] });
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [sending, setSending] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [deleteLogTarget, setDeleteLogTarget] = useState(null);

  const isFetching = useFetchLoading([activeTab], 220, false) || loadingOverview;

  const [compose, setCompose] = useState({
    audienceMode: 'ALL_STAFF',
    targetRoles: ['FOUNDER', 'ADMIN', 'HR', 'PAYOUT', 'STAFF'],
    targetDivision: 'ALL',
    targetUserIds: [],
    customEmailsText: '',
    templateKey: 'EXECUTIVE_ANNOUNCEMENT',
    priority: 'NORMAL',
    badgeText: 'ANNOUNCEMENT',
    subject: '',
    headline: '',
    bodyText: '',
    ctaLabel: 'Open STACKYR Portal',
    ctaPath: '/dashboard',
    alsoPushInPortal: true,
  });

  const [configForm, setConfigForm] = useState({
    enabled: true,
    provider: 'AUTO_FREE',
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPassword: '',
    clearSmtpPassword: false,
    hasSmtpPassword: false,
    fromName: 'STACKYR Master OS',
    fromEmail: '',
    portalUrl: 'http://localhost:5173',
    portalAlerts: {
      approvals: true,
      payrollAndPayout: true,
      tasksAndWorkspaces: true,
      leavesAndAttendance: true,
      appsAndReleases: true,
      webAndQuotations: true,
      securityAndAuth: true,
      companyUpdates: true,
    },
  });

  const [testRecipient, setTestRecipient] = useState(user?.email || '');

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await service.getEmailHubOverview();
      if (data) {
        setOverview(data);
        if (data.config && isFounder) {
          setConfigForm((prev) => ({
            ...prev,
            ...data.config,
            smtpPassword: '',
            clearSmtpPassword: false,
            portalAlerts: {
              ...prev.portalAlerts,
              ...(data.config.portalAlerts || {}),
            },
          }));
        }
      }
    } catch (err) {
      toast.error('Email Hub Load Error', err.message);
    } finally {
      setLoadingOverview(false);
    }
  }, [service, isFounder, toast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const templates = overview.templates || [];
  const logs = overview.logs || [];

  const eligibleUsers = useMemo(
    () =>
      (db.users || []).filter(
        (u) => u.status !== 'SUSPENDED' && u.status !== 'INACTIVE' && (isFounder || canAccessDivision(user, u.division))
      ),
    [db.users, isFounder, user]
  );

  const previewRecipientCount = useMemo(() => {
    if (compose.audienceMode === 'ALL_STAFF') return eligibleUsers.length;
    if (compose.audienceMode === 'ROLE') {
      return eligibleUsers.filter((u) => compose.targetRoles.includes(u.role)).length;
    }
    if (compose.audienceMode === 'DIVISION') {
      return eligibleUsers.filter((u) => canAccessDivision(u, compose.targetDivision)).length;
    }
    if (compose.audienceMode === 'USERS') return compose.targetUserIds.length;
    if (compose.audienceMode === 'CUSTOM') {
      return compose.customEmailsText
        .split(/[\s,;]+/)
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())).length;
    }
    return 0;
  }, [compose, eligibleUsers]);

  const stats = useMemo(() => {
    const sent = logs.filter((l) => l.status === 'SENT').length;
    const preview = logs.filter((l) => l.status === 'ETHEREAL_PREVIEW').length;
    const failed = logs.filter((l) => l.status === 'FAILED').length;
    return { total: logs.length, sent, preview, failed };
  }, [logs]);

  const handleTemplateSelect = (key) => {
    const t = templates.find((item) => item.key === key);
    setCompose((prev) => ({
      ...prev,
      templateKey: key,
      badgeText: t?.defaultBadge || prev.badgeText,
      subject: prev.subject || t?.defaultSubject || '',
    }));
  };

  const handleSendEmail = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const customEmails = compose.customEmailsText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await service.sendHubEmail({
        audienceMode: compose.audienceMode,
        targetRoles: compose.targetRoles,
        targetDivision: compose.targetDivision,
        targetUserIds: compose.targetUserIds,
        customEmails,
        templateKey: compose.templateKey,
        subject: compose.subject,
        headline: compose.headline || compose.subject,
        badgeText: compose.badgeText,
        priority: compose.priority,
        bodyText: compose.bodyText,
        ctaLabel: compose.ctaLabel,
        ctaPath: compose.ctaPath,
        alsoPushInPortal: compose.alsoPushInPortal,
      });

      toast.success(
        'Email Dispatched',
        res?.previewUrl
          ? `Sent via Free Sandbox (${res.recipients?.length || 1} recipient). Open Delivery History to inspect preview.`
          : `Sent to ${res?.recipients?.length || 1} recipient(s).`
      );
      setCompose((prev) => ({ ...prev, subject: '', headline: '', bodyText: '' }));
      await loadOverview();
      await refresh(false);
    } catch (err) {
      toast.error('Dispatch Failed', err.message);
    } finally {
      setSending(false);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const payload = {
        enabled: configForm.enabled,
        provider: configForm.provider,
        smtpHost: configForm.smtpHost,
        smtpPort: Number(configForm.smtpPort) || 587,
        smtpSecure: Boolean(configForm.smtpSecure),
        smtpUser: configForm.smtpUser,
        fromName: configForm.fromName,
        fromEmail: configForm.fromEmail,
        portalUrl: configForm.portalUrl,
        portalAlerts: configForm.portalAlerts,
        clearSmtpPassword: configForm.clearSmtpPassword,
      };
      if (configForm.smtpPassword.trim()) {
        payload.smtpPassword = configForm.smtpPassword.trim();
      }
      await service.updateEmailConfig(payload);
      toast.success('Email Settings Saved', 'Encrypted SMTP transport & portal alert preferences updated.');
      await loadOverview();
    } catch (err) {
      toast.error('Configuration Error', err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    try {
      const log = await service.sendDiagnosticTestEmail(testRecipient);
      toast.success(
        'Diagnostic Email Sent',
        log?.previewUrl ? 'Delivered to Free Ethereal Sandbox — check logs for preview link.' : `Delivered via ${log?.provider}`
      );
      await loadOverview();
    } catch (err) {
      toast.error('Transport Test Failed', err.message);
    } finally {
      setTestingEmail(false);
    }
  };

  const logColumns = [
    {
      key: 'subject',
      label: 'Email Subject & Template',
      sortable: true,
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="font-semibold text-[var(--text-primary)]">{row.subject}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {row.templateKey} • By {row.sentByName}
          </div>
        </div>
      ),
    },
    {
      key: 'recipients',
      label: 'Recipients',
      render: (row) => (
        <div className="text-xs text-[var(--text-secondary)] max-w-[220px] truncate" title={(row.recipients || []).join(', ')}>
          {(row.recipients || []).length} ({(row.recipients || []).slice(0, 2).join(', ')}{(row.recipients || []).length > 2 ? '…' : ''})
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={row.status === 'SENT' ? 'emerald' : row.status === 'FAILED' ? 'amber' : 'cyan'}>
            {row.status}
          </Badge>
          <span className="text-[10px] font-mono text-[var(--text-secondary)]">{row.provider}</span>
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Dispatched / Preview',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--text-secondary)]">{formatDate(row.createdAt, true)}</span>
          {row.previewUrl && (
            <a
              href={row.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/15 text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
            >
              Preview <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      ),
    },
    ...(canConfig
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
              <div onClick={(e) => e.stopPropagation()}>
                <WaterPillButton
                  size="sm"
                  variant="danger"
                  onClick={() => setDeleteLogTarget(row)}
                  title="Delete Email Log"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </WaterPillButton>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email Notification Hub"
        subtitle="Dispatch executive HTML communications, manage portal-wide feature alerts & configure free SMTP delivery"
        badge={overview.config?.provider || 'FREE SMTP HUB'}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard loading={isFetching} label="Total Dispatches" value={stats.total} sub="Logged portal emails" icon={Mail} />
        <StatCard loading={isFetching} label="SMTP Delivered" value={stats.sent} sub="Live SMTP inbox" icon={CheckCircle2} />
        <StatCard loading={isFetching} label="Sandbox Previews" value={stats.preview} sub="Ethereal free inbox" icon={Sparkles} />
        <StatCard loading={isFetching} label="Delivery Failures" value={stats.failed} sub="Monitored alerts" icon={ShieldAlert} />
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'COMPOSE', label: 'Compose Professional Email', icon: Send },
          { id: 'LOGS', label: 'Delivery History', icon: History, count: logs.length },
          ...(canConfig ? [{ id: 'CONFIG', label: 'Free Email Service & Alerts', icon: Settings2 }] : []),
        ]}
      />

      {activeTab === 'COMPOSE' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start min-w-0">
          <LiquidGlassCard className="lg:col-span-7 min-w-0 w-full max-w-full space-y-4" loading={isFetching} skeletonLines={8}>
            <form onSubmit={handleSendEmail} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-primary)]">
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">Executive Email Composer</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Clean HTML template automatically escapes unsafe markup & logs delivery
                  </p>
                </div>
                <Badge tone="cyan">{previewRecipientCount} Recipient(s)</Badge>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <GlassSelect
                  label="Target Audience"
                  value={compose.audienceMode}
                  onChange={(e) => setCompose((p) => ({ ...p, audienceMode: e.target.value }))}
                >
                  <option value="ALL_STAFF">All Active Portal Members</option>
                  <option value="ROLE">Specific Roles</option>
                  <option value="DIVISION">Specific Division (Web / Apps)</option>
                  <option value="USERS">Selected Individuals</option>
                  {isFounder && <option value="CUSTOM">Custom External Emails (Founder)</option>}
                </GlassSelect>

                <GlassSelect
                  label="Email Template Preset"
                  value={compose.templateKey}
                  onChange={(e) => handleTemplateSelect(e.target.value)}
                >
                  {templates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </GlassSelect>
              </div>

              {compose.audienceMode === 'ROLE' && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Select Target Roles</span>
                  <div className="flex flex-wrap gap-2">
                    {Object.values(ROLES).map((role) => {
                      const active = compose.targetRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() =>
                            setCompose((p) => ({
                              ...p,
                              targetRoles: active
                                ? p.targetRoles.filter((r) => r !== role)
                                : [...p.targetRoles, role],
                            }))
                          }
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? 'bg-[var(--accent-primary)]/20 border-[var(--accent-primary)] text-[var(--text-primary)]'
                              : 'bg-white/[0.03] border-[var(--border-primary)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {role}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {compose.audienceMode === 'DIVISION' && (
                <GlassSelect
                  label="Target Division"
                  value={compose.targetDivision}
                  onChange={(e) => setCompose((p) => ({ ...p, targetDivision: e.target.value }))}
                >
                  <option value="ALL">ALL Divisions</option>
                  <option value="WEB">STACKYR Web Division</option>
                  <option value="APPS">STACKYR Apps Studio</option>
                </GlassSelect>
              )}

              {compose.audienceMode === 'USERS' && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Select Employees
                  </span>
                  <div className="max-h-40 overflow-y-auto glass-scroll p-2.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] grid sm:grid-cols-2 gap-1.5">
                    {eligibleUsers.map((emp) => {
                      const checked = compose.targetUserIds.includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/5 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCompose((p) => ({
                                ...p,
                                targetUserIds: checked
                                  ? p.targetUserIds.filter((id) => id !== emp.id)
                                  : [...p.targetUserIds, emp.id],
                              }))
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          <span className="truncate font-medium">{emp.name}</span>
                          <span className="text-[10px] text-[var(--text-secondary)] ml-auto">{emp.role}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {compose.audienceMode === 'CUSTOM' && (
                <GlassInput
                  label="Recipient Emails (comma or space separated)"
                  value={compose.customEmailsText}
                  onChange={(e) => setCompose((p) => ({ ...p, customEmailsText: e.target.value }))}
                  placeholder="client@company.com, partner@domain.com"
                />
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <GlassInput
                  label="Email Subject"
                  required
                  value={compose.subject}
                  onChange={(e) => setCompose((p) => ({ ...p, subject: e.target.value }))}
                  placeholder="Q4 Security & Release Update"
                  className="sm:col-span-2"
                />
                <GlassSelect
                  label="Priority"
                  value={compose.priority}
                  onChange={(e) => setCompose((p) => ({ ...p, priority: e.target.value }))}
                >
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High Priority</option>
                  <option value="CRITICAL">Critical Security</option>
                </GlassSelect>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <GlassInput
                  label="Header Headline (Optional)"
                  value={compose.headline}
                  onChange={(e) => setCompose((p) => ({ ...p, headline: e.target.value }))}
                  placeholder="Matches subject if left blank"
                />
                <GlassInput
                  label="Header Badge Tag"
                  value={compose.badgeText}
                  onChange={(e) => setCompose((p) => ({ ...p, badgeText: e.target.value }))}
                  placeholder="ANNOUNCEMENT"
                />
              </div>

              <GlassTextarea
                label="Message Body"
                required
                rows={5}
                value={compose.bodyText}
                onChange={(e) => setCompose((p) => ({ ...p, bodyText: e.target.value }))}
                placeholder="Write a clear, structured executive message. Line breaks are preserved neatly in the HTML template."
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <GlassInput
                  label="CTA Button Text (Optional)"
                  value={compose.ctaLabel}
                  onChange={(e) => setCompose((p) => ({ ...p, ctaLabel: e.target.value }))}
                  placeholder="Open STACKYR Portal"
                />
                <GlassInput
                  label="Portal Route / Path"
                  value={compose.ctaPath}
                  onChange={(e) => setCompose((p) => ({ ...p, ctaPath: e.target.value }))}
                  placeholder="/dashboard"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={compose.alsoPushInPortal}
                  onChange={(e) => setCompose((p) => ({ ...p, alsoPushInPortal: e.target.checked }))}
                  className="accent-[var(--accent-primary)]"
                />
                Also mirror this broadcast into the In-Portal Notification Center
              </label>

              <WaterPillButton type="submit" loading={sending} loadingText="Dispatching Email..." className="w-full sm:w-auto">
                <Send className="w-4 h-4" /> Send Professional Email ({previewRecipientCount})
              </WaterPillButton>
            </form>
          </LiquidGlassCard>

          {/* Live Branded Email Preview */}
          <LiquidGlassCard className="lg:col-span-5 min-w-0 w-full max-w-full overflow-hidden space-y-3" loading={isFetching} skeletonLines={7}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Live HTML Email Preview</h3>
              <Badge tone="cyan">Modern Clean Card</Badge>
            </div>
            <div className="w-full max-w-full p-3 sm:p-4 rounded-2xl bg-slate-100 border border-[var(--border-primary)] overflow-hidden box-border">
              <div className="w-full max-w-full rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm text-slate-900">
                <div
                  className={`h-1 w-full ${
                    compose.priority === 'CRITICAL'
                      ? 'bg-gradient-to-r from-rose-600 to-orange-500'
                      : compose.priority === 'HIGH'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                      : 'bg-gradient-to-r from-cyan-500 to-indigo-600'
                  }`}
                />
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {db.companySettings?.companyLogo ? (
                      <img
                        src={db.companySettings.companyLogo}
                        alt={db.companySettings?.companyName || 'Company Logo'}
                        className="w-7 h-7 rounded-lg object-cover shrink-0 border border-slate-200 bg-slate-900"
                      />
                    ) : (
                      <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                        {(db.companySettings?.brandShortName || 'S').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="font-bold text-xs sm:text-sm tracking-tight text-slate-900 truncate">
                      {db.companySettings?.companyName || 'STACKYR Technologies Pvt. Ltd.'}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 max-w-full truncate ${
                      compose.priority === 'CRITICAL'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : compose.priority === 'HIGH'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-cyan-50 text-cyan-700 border-cyan-200'
                    }`}
                  >
                    {compose.badgeText || 'ANNOUNCEMENT'}
                  </span>
                </div>

                <div className="p-4 sm:p-5 space-y-3.5 min-w-0">
                  <div className="text-[11px] text-slate-500 break-words [overflow-wrap:anywhere]">
                    Subject: <strong className="text-slate-700">{compose.subject || '(No subject yet)'}</strong>
                  </div>
                  <h4 className="text-base font-bold text-slate-900 leading-snug tracking-tight break-words [overflow-wrap:anywhere]">
                    {compose.headline || compose.subject || 'Official STACKYR Communication'}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
                    {compose.bodyText || 'Your clean formatted message preview updates live here as you type.'}
                  </p>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 shrink-0">Dispatched By</span>
                      <span className="font-semibold text-slate-800 text-right break-words min-w-0 [overflow-wrap:anywhere]">{user?.name} ({user?.role})</span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 shrink-0">Audience</span>
                      <span className="font-semibold text-slate-800 text-right break-words min-w-0">{previewRecipientCount} Recipient(s)</span>
                    </div>
                  </div>
                  {compose.ctaLabel && (
                    <div className="pt-1">
                      <span className="inline-block max-w-full truncate px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white">
                        {compose.ctaLabel} →
                      </span>
                    </div>
                  )}
                </div>

                <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-500 break-words">
                  STACKYR Master OS • Verified Corporate Communication
                </div>
              </div>
            </div>
          </LiquidGlassCard>
        </div>
      )}

      {activeTab === 'LOGS' && (
        <DataTable
          loading={isFetching}
          columns={logColumns}
          data={logs}
          searchableKeys={['subject', 'templateKey', 'status', 'provider', 'sentByName']}
          searchPlaceholder="Search email logs by subject, template, provider..."
          emptyTitle="No Email Dispatches Logged Yet"
          emptyDescription="Once portal alerts, OTP codes, or Email Hub dispatches run, delivery records appear here."
        />
      )}

      {activeTab === 'CONFIG' && canConfig && (
        <div className="grid lg:grid-cols-12 gap-6 items-start min-w-0">
          <LiquidGlassCard className="lg:col-span-7 min-w-0 w-full space-y-5" loading={isFetching} skeletonLines={8}>
            <form onSubmit={handleSaveConfig} className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-primary)]">
                <div>
                  <h3 className="text-base font-bold">Free Email Service Presets</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Configure Gmail App Password (500/day free), Brevo (300/day free), or Ethereal Sandbox
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configForm.enabled}
                    onChange={(e) => setConfigForm((p) => ({ ...p, enabled: e.target.checked }))}
                    className="accent-[var(--accent-primary)]"
                  />
                  Master Email Dispatch Enabled
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {FREE_PROVIDER_PRESETS.map((preset) => {
                  const selected = configForm.provider === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setConfigForm((p) => ({
                          ...p,
                          provider: preset.id,
                          smtpHost: preset.host || p.smtpHost,
                          smtpPort: preset.port,
                          smtpSecure: preset.secure,
                        }))
                      }
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent-primary)]/15 border-[var(--accent-primary)]'
                          : 'bg-[var(--surface-secondary)] border-[var(--border-primary)] hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-[var(--text-primary)]">{preset.name}</span>
                        <Badge tone={selected ? 'cyan' : 'indigo'}>{preset.badge}</Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{preset.desc}</p>
                    </button>
                  );
                })}
              </div>

              {configForm.provider !== 'ETHEREAL_FREE' && (
                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <GlassInput
                    label="SMTP Host"
                    value={configForm.smtpHost}
                    onChange={(e) => setConfigForm((p) => ({ ...p, smtpHost: e.target.value }))}
                    placeholder="smtp.gmail.com"
                  />
                  <GlassInput
                    label="SMTP Port"
                    type="number"
                    value={configForm.smtpPort}
                    onChange={(e) => setConfigForm((p) => ({ ...p, smtpPort: e.target.value }))}
                  />
                  <GlassInput
                    label="SMTP Username / Gmail Address"
                    value={configForm.smtpUser}
                    onChange={(e) => setConfigForm((p) => ({ ...p, smtpUser: e.target.value }))}
                    placeholder="yourname@gmail.com"
                  />
                  <GlassInput
                    label={
                      configForm.hasSmtpPassword
                        ? 'SMTP Password / App Password (Encrypted Saved ✓)'
                        : 'SMTP Password / Google App Password'
                    }
                    type="password"
                    value={configForm.smtpPassword}
                    onChange={(e) => setConfigForm((p) => ({ ...p, smtpPassword: e.target.value }))}
                    placeholder={configForm.hasSmtpPassword ? 'Leave blank to keep stored key' : '16-char Google App Password'}
                  />
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <GlassInput
                  label="Sender Display Name"
                  value={configForm.fromName}
                  onChange={(e) => setConfigForm((p) => ({ ...p, fromName: e.target.value }))}
                />
                <GlassInput
                  label="From Email"
                  value={configForm.fromEmail}
                  onChange={(e) => setConfigForm((p) => ({ ...p, fromEmail: e.target.value }))}
                  placeholder="noreply@stackyr.io"
                />
                <GlassInput
                  label="Portal Base URL"
                  value={configForm.portalUrl}
                  onChange={(e) => setConfigForm((p) => ({ ...p, portalUrl: e.target.value }))}
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--border-primary)]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Portal-Wide Automatic Email Alerts (All Modules)
                </h4>
                <div className="grid sm:grid-cols-2 gap-2">
                  {ALERT_TOGGLE_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start gap-2.5 p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(configForm.portalAlerts?.[item.key])}
                        onChange={(e) =>
                          setConfigForm((p) => ({
                            ...p,
                            portalAlerts: {
                              ...p.portalAlerts,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="mt-0.5 accent-[var(--accent-primary)]"
                      />
                      <div>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">{item.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <WaterPillButton type="submit" loading={savingConfig} loadingText="Saving Email Settings...">
                <Settings2 className="w-4 h-4" /> Save Provider & Alert Settings
              </WaterPillButton>
            </form>
          </LiquidGlassCard>

          <LiquidGlassCard className="lg:col-span-5 space-y-4">
            <h3 className="text-base font-bold">Verify Free SMTP Delivery</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Send a diagnostic test email to confirm your SMTP relay or Ethereal free sandbox works end-to-end.
              For Gmail, generate a 16-character <strong>App Password</strong> inside your Google Account Security settings (no credit card required).
            </p>
            <GlassInput
              label="Test Recipient Email"
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder={user?.email || 'founder@company.com'}
            />
            <WaterPillButton
              type="button"
              variant="ghost"
              loading={testingEmail}
              loadingText="Testing Transport..."
              onClick={handleTestEmail}
            >
              <Mail className="w-4 h-4" /> Send Diagnostic Test Email
            </WaterPillButton>
          </LiquidGlassCard>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteLogTarget)}
        onClose={() => setDeleteLogTarget(null)}
        title="Delete Email Log"
        message={`Delete delivery log "${deleteLogTarget?.subject || ''}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteLogTarget) return;
          try {
            await service.deleteEmailLog(user, deleteLogTarget.id);
            toast.success('Email Log Deleted', deleteLogTarget.subject);
            await loadOverview();
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
