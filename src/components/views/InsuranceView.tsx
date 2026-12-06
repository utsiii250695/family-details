import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Shield, Calendar, TrendingUp, Coins, Award, Info, Archive } from 'lucide-react';
import {
  BaseRecord,
  JeevanDharaRecord,
  LifeInsuranceRecord,
  MaturityInflowRecord,
  PremiumProvisionRecord,
  TableName,
} from '../../types/vault';
import {
  MONTHS,
  computeYoYSchedule,
  formatDate,
  formatINR,
  matchesMemberFilter,
  toNum,
} from '../../utils/formatters';
import { SensitiveValue } from '../SensitiveValue';

interface InsuranceViewProps {
  policies: LifeInsuranceRecord[];
  provisions: PremiumProvisionRecord[];
  inflows: MaturityInflowRecord[];
  jeevanDhara: JeevanDharaRecord[];
  archivedPoliciesCount?: number;
  archivedInflowsCount?: number;
  archivedJeevanDharaCount?: number;
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onOpenArchive?: (table: TableName) => void;
}

type SubTab = 'policies' | 'monthly' | 'yoy' | 'inflows' | 'jeevan_dhara';

export const InsuranceView: React.FC<InsuranceViewProps> = ({
  policies,
  provisions,
  inflows,
  jeevanDhara,
  archivedPoliciesCount = 0,
  archivedInflowsCount = 0,
  archivedJeevanDharaCount = 0,
  memberFilter,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('policies');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [insurerFilter, setInsurerFilter] = useState<string>('All');
  const [provisionFY, setProvisionFY] = useState<string>('FY 2026-27');

  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | string | undefined, compact = false) =>
    privacyMode ? '₹ •••••' : formatINR(v, compact);

  const insurers = useMemo(() => {
    const s = new Set<string>();
    policies.forEach((p) => p.insurer && s.add(p.insurer));
    return ['All', ...Array.from(s).sort()];
  }, [policies]);

  const filteredPolicies = useMemo(() => {
    return policies.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (insurerFilter !== 'All' && p.insurer !== insurerFilter) return false;
      if (!matchesMemberFilter([p.holder, p.nominee], memberFilter)) return false;
      if (q) {
        const hay = `${p.holder} ${p.nominee} ${p.insurer} ${p.policy_no} ${p.client_id} ${p.policy_type} ${p.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [policies, statusFilter, insurerFilter, memberFilter, q]);

  const activePayingPolicies = useMemo(
    () =>
      policies.filter(
        (p) =>
          p.status === 'Active' &&
          MONTHS.some((m) => toNum(p[m.key]) > 0) &&
          matchesMemberFilter([p.holder, p.nominee], memberFilter)
      ),
    [policies, memberFilter]
  );

  const monthlyTotals = useMemo(() => {
    const out: Record<string, number> = {};
    const prov: Record<string, number> = {};
    MONTHS.forEach((m) => {
      out[m.short] = activePayingPolicies.reduce((s, p) => s + toNum(p[m.key]), 0);
      prov[m.short] = provisions
        .filter(
          (pr) =>
            pr.fy_group === provisionFY &&
            pr.provision_type !== 'LIC Maturity Inflow' &&
            pr.target_month === m.short
        )
        .reduce((s, pr) => s + toNum(pr.amount), 0);
    });
    return { out, prov };
  }, [activePayingPolicies, provisions, provisionFY]);

  const yoyRows = useMemo(() => computeYoYSchedule(policies, provisions), [policies, provisions]);

  const filteredInflows = useMemo(() => {
    return inflows
      .filter((inf) => {
        if (!matchesMemberFilter([inf.holder, inf.nominee], memberFilter)) return false;
        if (q) {
          const hay = `${inf.holder} ${inf.nominee} ${inf.policy_company} ${inf.inflow_description} ${inf.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.maturity_date || '').localeCompare(b.maturity_date || ''));
  }, [inflows, memberFilter, q]);

  const filteredJD = useMemo(() => {
    return jeevanDhara.filter((j) => {
      if (q) {
        const hay = `${j.policy_no} ${j.table_term} ${j.first_nominee} ${j.second_nominee} ${j.highlight_note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jeevanDhara, q]);

  const jdTotals = useMemo(
    () =>
      filteredJD.reduce(
        (acc, r) => ({
          premium: acc.premium + toNum(r.premium),
          annuity: acc.annuity + toNum(r.annuity),
          give: acc.give + toNum(r.give_amount),
          bonus: acc.bonus + toNum(r.bonus),
          newGive: acc.newGive + toNum(r.new_give),
        }),
        { premium: 0, annuity: 0, give: 0, bonus: 0, newGive: 0 }
      ),
    [filteredJD]
  );

  const statusBadge = (st: string) => {
    switch (st) {
      case 'Active':
        return 'bg-emerald-100 text-emerald-700';
      case 'Paid-Up':
        return 'bg-sky-100 text-sky-700';
      case 'Annuity':
        return 'bg-violet-100 text-violet-700';
      case 'Matured':
        return 'bg-slate-200 text-slate-600';
      default:
        return 'bg-amber-100 text-amber-700';
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-xl">
          {[
            { id: 'policies', label: `All Policies (${policies.length})`, icon: Shield },
            { id: 'monthly', label: 'Monthly Calendar', icon: Calendar },
            { id: 'yoy', label: 'YoY 2025–2034', icon: TrendingUp },
            { id: 'inflows', label: `Maturity Inflows (${inflows.length})`, icon: Coins },
            { id: 'jeevan_dhara', label: `Jeevan Dhara (${jeevanDhara.length})`, icon: Award },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id as SubTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  subTab === t.id
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenArchive &&
            ((subTab === 'policies' && archivedPoliciesCount > 0) ||
              (subTab === 'inflows' && archivedInflowsCount > 0) ||
              (subTab === 'jeevan_dhara' && archivedJeevanDharaCount > 0)) && (
              <button
                type="button"
                onClick={() =>
                  onOpenArchive(
                    subTab === 'jeevan_dhara'
                      ? 'Jeevan_Dhara'
                      : subTab === 'inflows'
                      ? 'Maturity_Inflows'
                      : 'Life_Insurance'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                title="View matured, surrendered, or archived records"
              >
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                Archive (
                {subTab === 'jeevan_dhara'
                  ? archivedJeevanDharaCount
                  : subTab === 'inflows'
                  ? archivedInflowsCount
                  : archivedPoliciesCount}
                )
              </button>
            )}
          <button
            onClick={() => {
              if (subTab === 'jeevan_dhara') onAdd('Jeevan_Dhara');
              else if (subTab === 'inflows') onAdd('Maturity_Inflows');
              else onAdd('Life_Insurance', { status: 'Active', sr_no: policies.length + 1 });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {subTab === 'jeevan_dhara'
              ? 'Add Jeevan Dhara'
              : subTab === 'inflows'
              ? 'Add Maturity Inflow'
              : 'Add Life Policy'}
          </button>
        </div>
      </div>

      {/* TAB 1: POLICIES TABLE */}
      {subTab === 'policies' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex flex-wrap items-center gap-2">
              {['All', 'Active', 'Paid-Up', 'Annuity'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-300 text-slate-600 hover:border-indigo-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Insurer:</span>
              <select
                value={insurerFilter}
                onChange={(e) => setInsurerFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-medium"
              >
                {insurers.map((ins) => (
                  <option key={ins} value={ins}>
                    {ins}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Holder / Nominee</th>
                  <th className="py-3 px-4">Insurer &amp; Policy No.</th>
                  <th className="py-3 px-4">Plan &amp; Term</th>
                  <th className="py-3 px-4 text-right">Sum Assured</th>
                  <th className="py-3 px-4 text-right">Premium</th>
                  <th className="py-3 px-4">Due / End Yr</th>
                  <th className="py-3 px-4">Maturity</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPolicies.map((p) => (
                  <tr key={p._id} className="hover:bg-indigo-50/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.holder}</div>
                      <div className="text-[11px] text-slate-500">Nominee: {p.nominee || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-indigo-700">{p.insurer}</div>
                      <SensitiveValue value={p.policy_no} privacyMode={false} />
                      {p.client_id && (
                        <div className="text-[10px] text-slate-400 font-mono">Client: {p.client_id}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <div className="font-medium text-slate-800">{p.policy_type}</div>
                      <div className="text-[11px] text-slate-500">{p.table_term || '—'}</div>
                      {p.extra_cover && (
                        <div className="text-[10px] text-emerald-700 font-medium mt-0.5">
                          + {p.extra_cover}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {money(p.sum_assured)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="font-semibold text-slate-900">
                        {toNum(p.premium_amount) > 0 ? money(p.premium_amount) : '—'}
                      </div>
                      <div className="text-[10px] text-slate-500">{p.payment_frequency}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-slate-800 font-medium">{p.payment_months || '—'}</div>
                      {toNum(p.premium_end_year) > 0 && (
                        <div className="text-[10px] text-slate-500">Ends {p.premium_end_year}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      {formatDate(p.maturity_date)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadge(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => onEdit('Life_Insurance', p)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        title="Edit policy"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredPolicies.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      No policies match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MONTHLY SCHEDULE MATRIX */}
      {subTab === 'monthly' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monthly Premium Payment Matrix (Jan–Dec)</h3>
              <p className="text-xs text-slate-500">Mirrors your Excel Summary sheet with live Shortfall/Surplus comparison</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">Compare against Provisions:</span>
              <select
                value={provisionFY}
                onChange={(e) => setProvisionFY(e.target.value)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="FY 2025-26">FY 2025-26</option>
                <option value="FY 2026-27">FY 2026-27</option>
                <option value="FY 2027-28">FY 2027-28</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <th className="py-2.5 px-3 sticky left-0 bg-slate-100 min-w-[180px]">Policy</th>
                  {MONTHS.map((m) => (
                    <th key={m.short} className="py-2.5 px-2 text-right">
                      {m.short}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right bg-indigo-50 text-indigo-800">Annual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activePayingPolicies.map((p) => {
                  const rowSum = MONTHS.reduce((s, m) => s + toNum(p[m.key]), 0);
                  return (
                    <tr
                      key={p._id}
                      onClick={() => onEdit('Life_Insurance', p)}
                      className="hover:bg-indigo-50/40 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 sticky left-0 bg-white border-r border-slate-100">
                        <div className="font-semibold text-slate-800 truncate max-w-[190px]">
                          {p.insurer} · {p.policy_no}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate max-w-[190px]">
                          {p.holder} ({p.policy_type})
                        </div>
                      </td>
                      {MONTHS.map((m) => {
                        const v = toNum(p[m.key]);
                        return (
                          <td
                            key={m.short}
                            className={`py-2.5 px-2 text-right font-mono text-[11px] whitespace-nowrap ${
                              v > 0 ? 'font-semibold text-slate-900 bg-amber-50/50' : 'text-slate-300'
                            }`}
                          >
                            {v > 0 ? (privacyMode ? '••' : v.toLocaleString('en-IN')) : '·'}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right font-bold text-indigo-700 bg-indigo-50/40 whitespace-nowrap">
                        {money(rowSum)}
                      </td>
                    </tr>
                  );
                })}
                {/* Total Outflow Row */}
                <tr className="bg-slate-900 text-white font-bold">
                  <td className="py-3 px-3 sticky left-0 bg-slate-900">TOTAL OUTFLOW</td>
                  {MONTHS.map((m) => (
                    <td key={m.short} className="py-3 px-2 text-right font-mono text-[11px] whitespace-nowrap">
                      {monthlyTotals.out[m.short] > 0
                        ? privacyMode
                          ? '••'
                          : monthlyTotals.out[m.short].toLocaleString('en-IN')
                        : '0'}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    {money(Object.values(monthlyTotals.out).reduce((a, b) => a + b, 0))}
                  </td>
                </tr>
                {/* Provisions Row */}
                <tr className="bg-emerald-50 text-emerald-900 font-semibold">
                  <td className="py-2.5 px-3 sticky left-0 bg-emerald-50">PROVISIONS ({provisionFY})</td>
                  {MONTHS.map((m) => (
                    <td key={m.short} className="py-2.5 px-2 text-right font-mono text-[11px] whitespace-nowrap">
                      {monthlyTotals.prov[m.short] > 0
                        ? privacyMode
                          ? '••'
                          : monthlyTotals.prov[m.short].toLocaleString('en-IN')
                        : '0'}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {money(Object.values(monthlyTotals.prov).reduce((a, b) => a + b, 0))}
                  </td>
                </tr>
                {/* Shortfall / Surplus Row */}
                <tr className="bg-slate-50 font-bold">
                  <td className="py-2.5 px-3 sticky left-0 bg-slate-50 text-slate-700">SHORTFALL (+Need / -Surplus)</td>
                  {MONTHS.map((m) => {
                    const diff = monthlyTotals.out[m.short] - monthlyTotals.prov[m.short];
                    return (
                      <td
                        key={m.short}
                        className={`py-2.5 px-2 text-right font-mono text-[11px] whitespace-nowrap ${
                          diff > 0 ? 'text-rose-600' : diff < 0 ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {privacyMode ? '••' : diff.toLocaleString('en-IN')}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-900">
                    {money(
                      Object.values(monthlyTotals.out).reduce((a, b) => a + b, 0) -
                        Object.values(monthlyTotals.prov).reduce((a, b) => a + b, 0)
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE YoY 2025-2034 */}
      {subTab === 'yoy' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-start gap-2.5 text-xs text-indigo-900">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600" />
            <div>
              <strong>Live 10-Year Projection:</strong> Dynamically computed from all active life insurance policies (including monthly &amp; term plans) and matched against earmarked FD/maturity provisions by year. Any policy or provision you add updates this projection instantly.
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Year</th>
                    <th className="py-3 px-3 text-right">Mar Peak</th>
                    <th className="py-3 px-3 text-right">Jul</th>
                    <th className="py-3 px-3 text-right">Oct</th>
                    <th className="py-3 px-3 text-right">Other Months</th>
                    <th className="py-3 px-4 text-right text-indigo-700">Total Premium Outflow</th>
                    <th className="py-3 px-4 text-right text-emerald-700">Provisioned</th>
                    <th className="py-3 px-4 text-right">Pending Gap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {yoyRows.map((row) => {
                    const otherMonths =
                      row.totalPremium - (row.months['Mar'] || 0) - (row.months['Jul'] || 0) - (row.months['Oct'] || 0);
                    return (
                      <tr key={row.year} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">{row.year}</td>
                        <td className="py-3 px-3 text-right font-mono">{money(row.months['Mar'] || 0)}</td>
                        <td className="py-3 px-3 text-right font-mono">{money(row.months['Jul'] || 0)}</td>
                        <td className="py-3 px-3 text-right font-mono">{money(row.months['Oct'] || 0)}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-600">{money(otherMonths)}</td>
                        <td className="py-3 px-4 text-right font-bold text-indigo-700">{money(row.totalPremium)}</td>
                        <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                          {row.provisioned > 0 ? money(row.provisioned) : '—'}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold ${
                            row.gap > 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {money(row.gap)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MATURITY INFLOWS */}
      {subTab === 'inflows' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Maturity Date</th>
                  <th className="py-3 px-4">Holder (Nominee)</th>
                  <th className="py-3 px-4">Policy / Insurer</th>
                  <th className="py-3 px-4">Inflow Description</th>
                  <th className="py-3 px-4 text-right">Est. Value</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInflows.map((inf) => (
                  <tr key={inf._id} className="hover:bg-indigo-50/30">
                    <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                      {formatDate(inf.maturity_date)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{inf.holder}</div>
                      <div className="text-[11px] text-slate-500">Nom: {inf.nominee || '—'}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-indigo-700">{inf.policy_company}</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{inf.inflow_description}</div>
                      {inf.notes && <div className="text-[11px] text-slate-500">{inf.notes}</div>}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                      {toNum(inf.estimated_amount) > 0 ? money(inf.estimated_amount) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                        {inf.category}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => onEdit('Maturity_Inflows', inf)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: JEEVAN DHARA */}
      {subTab === 'jeevan_dhara' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">LIC Jeevan Dhara Policies</h3>
              <p className="text-xs text-slate-500">Legacy LIC annuity &amp; corpus policies ({jeevanDhara.length} records)</p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="px-3 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-semibold">
                Total Premium: {money(jdTotals.premium)}
              </span>
              <span className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">
                Total New Give: {money(jdTotals.newGive)}
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3">Policy No.</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Table</th>
                  <th className="py-3 px-3 text-right">Premium</th>
                  <th className="py-3 px-3 text-right">Annuity</th>
                  <th className="py-3 px-3 text-right">GIVE</th>
                  <th className="py-3 px-3 text-right">Bonus</th>
                  <th className="py-3 px-3 text-right">New GIVE</th>
                  <th className="py-3 px-3">Due Date</th>
                  <th className="py-3 px-3">Nominees (1st / 2nd)</th>
                  <th className="py-3 px-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJD.map((r) => (
                  <tr key={r._id} className="hover:bg-indigo-50/30">
                    <td className="py-2.5 px-3">
                      <SensitiveValue value={r.policy_no} privacyMode={false} />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{formatDate(r.policy_date)}</td>
                    <td className="py-2.5 px-3 font-mono">{r.table_term}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{money(r.premium)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{money(r.annuity)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{money(r.give_amount)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {toNum(r.bonus) > 0 ? money(r.bonus) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 font-mono">
                      {money(r.new_give)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{formatDate(r.due_date)}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-slate-800">{r.first_nominee}</span>
                      {r.second_nominee && (
                        <span className="text-slate-500"> / {r.second_nominee}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => onEdit('Jeevan_Dhara', r)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-900 text-white font-bold">
                  <td colSpan={3} className="py-3 px-3">TOTAL ({filteredJD.length} Policies)</td>
                  <td className="py-3 px-3 text-right font-mono">{money(jdTotals.premium)}</td>
                  <td className="py-3 px-3 text-right font-mono">{money(jdTotals.annuity)}</td>
                  <td className="py-3 px-3 text-right font-mono">{money(jdTotals.give)}</td>
                  <td className="py-3 px-3 text-right font-mono">{money(jdTotals.bonus)}</td>
                  <td className="py-3 px-3 text-right font-mono">{money(jdTotals.newGive)}</td>
                  <td colSpan={3} />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
