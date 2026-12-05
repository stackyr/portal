import mongoose from 'mongoose';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const companySettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'global' },
    companyName: { type: String, default: 'STACKYR Technologies Pvt. Ltd.' },
    brandShortName: { type: String, default: 'STACKYR' },
    brandTagline: { type: String, default: 'Master Operating System' },
    companyLogo: { type: String, default: '' },
    currency: { type: String, default: 'INR' },
    defaultTaxPercent: { type: Number, default: 18 },
    quotationRates: {
      frontendHourINR: { type: Number, default: 1800 },
      backendHourINR: { type: Number, default: 2200 },
      designHourINR: { type: Number, default: 1500 },
      hostingSetupINR: { type: Number, default: 12000 },
      monthlyMaintenanceINR: { type: Number, default: 15000 },
    },
    playConsolePolicy: {
      closedTestingRequiredDays: { type: Number, default: 14 },
      requiredOptedInTesters: { type: Number, default: 12 },
      policyReferenceLabel: {
        type: String,
        default: 'Google Play Personal Developer Closed Testing Policy (Configurable)',
      },
    },
    appFeeDefaults: {
      iapServiceFeePercent: { type: Number, default: 15 },
      subscriptionServiceFeePercent: { type: Number, default: 15 },
      admobPlatformCutPercent: { type: Number, default: 0 },
    },
    securityPolicy: {
      vaultAutoLockMinutes: { type: Number, default: 5 },
      enforce2FAForRoles: { type: [String], default: ['FOUNDER', 'PAYOUT'] },
    },
    defaultThemeConfig: { type: mongoose.Schema.Types.Mixed, default: {} },
    legalAndDocs: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

companySettingsSchema.plugin(toJsonPlugin);

export const CompanySettings = mongoose.model('CompanySettings', companySettingsSchema);
