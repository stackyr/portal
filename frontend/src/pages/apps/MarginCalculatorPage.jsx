import React, { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { calculateAppMargin, formatINR } from '../../utils/calculations';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function MarginCalculatorPage() {
  const isFetching = useFetchLoading([], 200, false);
  const [inputs, setInputs] = useState({
    admobINR: 10000,
    iapINR: 5000,
    otherRevenueINR: 0,
    platformFeeRatePercent: 15,
    customPlatformFeesINR: '',
    adSpendINR: 1000,
    operationalCostINR: 0,
    squadCostINR: 3000,
  });

  const result = useMemo(() => calculateAppMargin(inputs), [inputs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="App Net Margin Calculator"
        subtitle="Simulate AdMob, Play IAP, configurable Google Play service fee tiers, UA spend, and squad costs"
        badge="WHAT-IF SIMULATOR"
      />

      <div className="grid lg:grid-cols-5 gap-6">
        <LiquidGlassCard className="lg:col-span-3 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[var(--accent-primary)]" /> Revenue & Cost Parameters
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <GlassInput label="AdMob Revenue (₹)" type="number" min={0} value={inputs.admobINR} onChange={(e) => setInputs({ ...inputs, admobINR: e.target.value })} />
            <GlassInput label="Google Play IAP Revenue (₹)" type="number" min={0} value={inputs.iapINR} onChange={(e) => setInputs({ ...inputs, iapINR: e.target.value })} />
            <GlassInput label="Other Revenue (₹)" type="number" min={0} value={inputs.otherRevenueINR} onChange={(e) => setInputs({ ...inputs, otherRevenueINR: e.target.value })} />
            <GlassSelect
              label="Applicable Play Service Fee Tier"
              value={inputs.platformFeeRatePercent}
              onChange={(e) => setInputs({ ...inputs, platformFeeRatePercent: Number(e.target.value), customPlatformFeesINR: '' })}
            >
              <option value={15}>15% — First $1M Small Business / Subscriptions</option>
              <option value={30}>30% — Standard Play Billing (&gt; $1M)</option>
              <option value={10}>10% — Play Media Experience Program</option>
              <option value={0}>0% — AdMob Only / Exempt</option>
            </GlassSelect>
            <GlassInput
              label="Override Exact Platform Fee (₹, optional)"
              type="number"
              min={0}
              value={inputs.customPlatformFeesINR}
              onChange={(e) => setInputs({ ...inputs, customPlatformFeesINR: e.target.value })}
              placeholder="Auto-computed from IAP %"
            />
            <GlassInput label="Ad / UA Spend (₹)" type="number" min={0} value={inputs.adSpendINR} onChange={(e) => setInputs({ ...inputs, adSpendINR: e.target.value })} />
            <GlassInput label="Operational / Server / API Cost (₹)" type="number" min={0} value={inputs.operationalCostINR} onChange={(e) => setInputs({ ...inputs, operationalCostINR: e.target.value })} />
            <GlassInput label="App Squad Cost (₹)" type="number" min={0} value={inputs.squadCostINR} onChange={(e) => setInputs({ ...inputs, squadCostINR: e.target.value })} />
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard className="lg:col-span-2 flex flex-col justify-between space-y-4" loading={isFetching} skeletonLines={6}>
          <div className="space-y-3">
            <h3 className="text-base font-bold">Calculated Margin Breakdown</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Gross Revenue</span>
                <span className="font-bold">{formatINR(result.totalRevenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Platform Fees</span>
                <span>- {formatINR(result.platformFeesINR)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Ad / UA Spend</span>
                <span>- {formatINR(result.adSpendINR)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Operational Costs</span>
                <span>- {formatINR(result.operationalCostINR)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Squad Costs</span>
                <span>- {formatINR(result.squadCostINR)}</span>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--accent-primary)]/40 space-y-1">
            <div className="text-xs text-[var(--text-secondary)] uppercase tracking-wider">Net Margin</div>
            <div className={`text-3xl font-extrabold ${result.netMarginINR >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {formatINR(result.netMarginINR)}
            </div>
            <div className="text-xs text-[var(--accent-primary)] font-semibold">Margin Percentage: {result.marginPercent}%</div>
          </div>
        </LiquidGlassCard>
      </div>
    </div>
  );
}
