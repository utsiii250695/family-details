import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Shield,
  IndianRupee,
  PiggyBank,
  AlertTriangle,
  CalendarClock,
  ArrowUpRight,
  Landmark,
  HeartPulse,
  Building2,
} from 'lucide-react';
import { VaultData } from '../../types/vault';
import { MONTHS, computeYoYSchedule, formatDate, formatINR, toNum } from '../../utils/formatters';
import { NavTab } from '../Sidebar';

interface OverviewViewProps {
  data: VaultData;
  privacyMode: boolean;
  onNavigate: (tab: NavTab) => void;
}

const PIE_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

export const OverviewView: React.FC<OverviewViewProps> = ({ data, privacyMode, onNavigate }) => {
  const activePolicies = useMemo(
    () => data.Life_Insurance.filter((p) => p.status === 'Active' || p.status === 'Paid-Up' || p.status === 'Annuity'),
    [data.Life_Insurance]
  );

  const totalLifeCover = useMemo(
    () => activePolicies.reduce((sum, p) => sum + toNum(p.sum_assured), 0),
    [activePolicies]
  );

  const annualPremiumSchedule = useMemo(() => {
    return MONTHS.map((m) => {
      const outflow = data.Life_Insurance.filter((p) => p.status === 'Active').reduce(
        (sum, p) => sum + toNum(p[m.key]),
        0
      );
      const provFY2627 = data.Premium_Provisions.filter(
        (pr) => pr.fy_group === 'FY 2026-27' && pr.target_month === m.short
      ).reduce((sum, pr) => sum + toNum(pr.amount), 0);
      const provFY2526 = data.Premium_Provisions.filter(
        (pr) => pr.fy_group === 'FY 2025-26' && pr.provision_type === 'FD Provision' && pr.target_month === m.short
      ).reduce((sum, pr) => sum + toNum(pr.amount), 0);
      return {
        month: m.short,
        outflow,
        provFY2526,
        provFY2627,
      };
    });
  }, [data.Life_Insurance, data.Premium_Provisions]);

  const totalCurrentAnnualOutflow = useMemo(
    () => annualPremiumSchedule.reduce((s, x) => s + x.outflow, 0),
    [annualPremiumSchedule]
  );

  const yoyData = useMemo(
    () => computeYoYSchedule(data.Life_Insurance, data.Premium_Provisions),
    [data.Life_Insurance, data.Premium_Provisions]
  );

  const activeProvisionsTotal = useMemo(
    () =>
      data.Premium_Provisions.filter((p) => p.status === 'Active').reduce(
        (s, p) => s + toNum(p.amount),
        0
      ),
    [data.Premium_Provisions]
  );

  const activeFDsTotal = useMemo(
    () =>
      data.Fixed_Deposits.filter((f) => f.status === 'Active').reduce(
        (s, f) => s + toNum(f.maturity_amount || f.principal),
        0
      ),
    [data.Fixed_Deposits]
  );

  const insurerBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    activePolicies.forEach((p) => {
      const k = p.insurer || 'Other';
      map.set(k, (map.get(k) || 0) + toNum(p.sum_assured));
    });
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [activePolicies]);

  const openAlerts = useMemo(
    () => data.Alerts.filter((a) => a.status !== 'Resolved'),
    [data.Alerts]
  );

  const upcomingProvisions = useMemo(() => {
    return data.Premium_Provisions.filter((p) => p.status === 'Active')
      .sort((a, b) => (a.maturity_date || '').localeCompare(b.maturity_date || ''))
      .slice(0, 6);
  }, [data.Premium_Provisions]);

  const maskMoney = (v: number, compact = true) => (privacyMode ? '₹ ••••••' : formatINR(v, compact));

  const totalMediclaimCover = useMemo(
    () => data.Mediclaim.reduce((s, m) => s + toNum(m.sum_insured), 0),
    [data.Mediclaim]
  );

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('insurance')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-indigo-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Life Cover
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{maskMoney(totalLifeCover)}</div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>{activePolicies.length} active/paid-up policies</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('insurance')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-indigo-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Annual Premium Schedule
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">
            {maskMoney(totalCurrentAnnualOutflow)}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Peak: Mar ({maskMoney(annualPremiumSchedule[2]?.outflow || 0)})</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-amber-500 opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('fds')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-indigo-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Earmarked Provisions
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PiggyBank className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">
            {maskMoney(activeProvisionsTotal)}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>+ {maskMoney(activeFDsTotal)} active FDs</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('alerts')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-rose-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Open Action Items
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{openAlerts.length}</div>
          <div className="text-xs text-rose-600 font-medium mt-1 flex items-center justify-between">
            <span>{openAlerts.filter((a) => a.severity === 'High').length} High Priority items</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </div>
      </div>

      {/* Quick Counts Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <button
          onClick={() => onNavigate('banking')}
          className="flex items-center gap-3 p-3.5 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 text-left cursor-pointer"
        >
          <Landmark className="w-4 h-4 text-sky-600 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Bank / PPF / Demat</div>
            <div className="text-sm font-bold text-slate-800">{data.Bank_Accounts.length} Accounts</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('properties')}
          className="flex items-center gap-3 p-3.5 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 text-left cursor-pointer"
        >
          <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Properties</div>
            <div className="text-sm font-bold text-slate-800">
              {data.Properties.length} {data.Properties.length === 1 ? 'Property' : 'Properties'}
            </div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('health')}
          className="flex items-center gap-3 p-3.5 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 text-left cursor-pointer"
        >
          <HeartPulse className="w-4 h-4 text-rose-600 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Mediclaim Policies</div>
            <div className="text-sm font-bold text-slate-800">
              {data.Mediclaim.length} ({maskMoney(totalMediclaimCover)})
            </div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('insurance')}
          className="flex items-center gap-3 p-3.5 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 text-left cursor-pointer"
        >
          <Shield className="w-4 h-4 text-violet-600 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Jeevan Dhara</div>
            <div className="text-sm font-bold text-slate-800">{data.Jeevan_Dhara.length} LIC Policies</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('wills')}
          className="flex items-center gap-3 p-3.5 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 text-left cursor-pointer"
        >
          <CalendarClock className="w-4 h-4 text-amber-600 shrink-0" />
          <div>
            <div className="text-xs text-slate-500">Estate Wills</div>
            <div className="text-sm font-bold text-slate-800">{data.Wills.length} Records</div>
          </div>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Monthly Outflow vs Provisions */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monthly Premium Schedule vs. FY 26–27 Provisions</h3>
              <p className="text-xs text-slate-500">Scheduled monthly outflows compared against active earmarked FDs</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={annualPremiumSchedule} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => (privacyMode ? '••' : `${(v / 100000).toFixed(0)}L`)}
                />
                <Tooltip
                  formatter={(v: number) => (privacyMode ? '₹ ••••••' : formatINR(v))}
                  contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="outflow" name="Scheduled Outflow" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="provFY2627" name="FY 26-27 Provisions" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 10-Year YoY Projection */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">10-Year Premium Outflow Projection (2025–2034)</h3>
              <p className="text-xs text-slate-500">Live auto-computed schedule from all active policies &amp; provisions</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={yoyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="premGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="provGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => (privacyMode ? '••' : `${(v / 100000).toFixed(0)}L`)}
                />
                <Tooltip
                  formatter={(v: number) => (privacyMode ? '₹ ••••••' : formatINR(v))}
                  contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="totalPremium"
                  name="Total Premium Outflow"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#premGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="provisioned"
                  name="Earmarked Provisions"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#provGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Insurer Mix + Upcoming Provisions + Priority Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Insurer Cover Breakdown */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Life Cover by Insurer</h3>
          <p className="text-xs text-slate-500 mb-3">Active &amp; Paid-Up Sum Assured distribution</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={insurerBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {insurerBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => (privacyMode ? '₹ ••••••' : formatINR(v, true))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2">
            {insurerBreakdown.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}
                </span>
                <span className="font-semibold text-slate-900">{maskMoney(item.value)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Active Provisions */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Upcoming Earmarked Maturities</h3>
              <p className="text-xs text-slate-500">Active FDs &amp; policies funding 2027 premiums</p>
            </div>
            <button
              onClick={() => onNavigate('fds')}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="space-y-2.5">
            {upcomingProvisions.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No active provisions scheduled.</p>
            ) : (
              upcomingProvisions.map((p) => (
                <div
                  key={p._id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {p.bank_or_source} • {p.holder}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatDate(p.maturity_date)} · Target: {p.target_month} ({p.fy_group})
                    </div>
                  </div>
                  <div className="text-xs font-bold text-emerald-700 shrink-0">
                    {maskMoney(toNum(p.amount), true)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Urgent Alerts */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Priority Alerts &amp; Audit Flags</h3>
              <p className="text-xs text-slate-500">Expiries &amp; discrepancies needing attention</p>
            </div>
            <button
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          <div className="space-y-2.5">
            {openAlerts.slice(0, 5).map((a) => (
              <div
                key={a._id}
                onClick={() => onNavigate('alerts')}
                className="p-3 rounded-xl bg-slate-50 hover:bg-rose-50/40 border border-slate-200/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-0.5">
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold uppercase rounded ${
                      a.severity === 'High'
                        ? 'bg-rose-100 text-rose-700'
                        : a.severity === 'Medium'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {a.severity}
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate">{a.title}</span>
                </div>
                <p className="text-[11px] text-slate-500 line-clamp-2">{a.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
