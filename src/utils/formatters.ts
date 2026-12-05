import { LifeInsuranceRecord, PremiumProvisionRecord } from '../types/vault';

export const MONTHS = [
  { key: 'monthly_jan', short: 'Jan', index: 0 },
  { key: 'monthly_feb', short: 'Feb', index: 1 },
  { key: 'monthly_mar', short: 'Mar', index: 2 },
  { key: 'monthly_apr', short: 'Apr', index: 3 },
  { key: 'monthly_may', short: 'May', index: 4 },
  { key: 'monthly_jun', short: 'Jun', index: 5 },
  { key: 'monthly_jul', short: 'Jul', index: 6 },
  { key: 'monthly_aug', short: 'Aug', index: 7 },
  { key: 'monthly_sep', short: 'Sep', index: 8 },
  { key: 'monthly_oct', short: 'Oct', index: 9 },
  { key: 'monthly_nov', short: 'Nov', index: 10 },
  { key: 'monthly_dec', short: 'Dec', index: 11 },
] as const;

export function toNum(val: unknown): number {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[₹,\s]/g, '');
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

export function formatINR(amount: number | string | undefined, compact = false): string {
  const n = toNum(amount);
  if (compact) {
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`;
    if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}K`;
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
  }
  const hasDecimals = Math.abs(n % 1) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(n);
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getExpiryInfo(dateStr?: string): {
  state: 'expired' | 'soon' | 'valid' | 'none';
  label: string;
  daysDiff: number | null;
} {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { state: 'none', label: '', daysDiff: null };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { state: 'expired', label: `Expired (${Math.abs(diffDays)}d ago)`, daysDiff: diffDays };
  }
  if (diffDays <= 90) {
    return { state: 'soon', label: `Due in ${diffDays}d`, daysDiff: diffDays };
  }
  return { state: 'valid', label: 'Valid', daysDiff: diffDays };
}

export function maskSensitive(val: string | number | undefined): string {
  const s = String(val ?? '').trim();
  if (!s) return '—';
  if (s.length <= 4) return '••••';
  return '•••• ' + s.slice(-4);
}

export function matchesMemberFilter(textParts: (string | number | undefined)[], memberFilter: string): boolean {
  if (!memberFilter || memberFilter === 'All') return true;
  const combined = textParts.map((x) => String(x ?? '')).join(' ').toLowerCase();
  const target = memberFilter.toLowerCase();
  if (target === 'huf / family') return combined.includes('huf') || combined.includes('family') || combined.includes('all');
  return combined.includes(target);
}

/**
 * Matches a single person's full name (e.g. "First Middle Last") by FIRST name only,
 * preventing Indian patronymic middle names (father/husband name) from false-matching another member.
 */
export function matchesPrimaryPerson(fullName: string | number | undefined, memberShortName: string): boolean {
  if (!memberShortName || memberShortName === 'All') return true;
  const cleanFull = String(fullName ?? '').trim().toLowerCase();
  const cleanTarget = String(memberShortName ?? '').trim().toLowerCase();
  if (!cleanFull || !cleanTarget) return false;
  if (cleanTarget === 'huf / family') return cleanFull.includes('huf') || cleanFull.includes('family');
  return (
    cleanFull === cleanTarget ||
    cleanFull.startsWith(`${cleanTarget} `) ||
    cleanFull.startsWith(`${cleanTarget}(`) ||
    cleanFull.startsWith(`${cleanTarget},`)
  );
}

export interface YoYYearSummary {
  year: number;
  months: Record<string, number>;
  totalPremium: number;
  provisioned: number;
  gap: number;
}

/**
 * Dynamically computes 2025–2034 Year-over-Year premium outflows from all Life Insurance policies
 * and maps active FD/Maturity provisions by maturity year.
 */
export function computeYoYSchedule(
  policies: LifeInsuranceRecord[],
  provisions: PremiumProvisionRecord[]
): YoYYearSummary[] {
  const years = Array.from({ length: 10 }, (_, i) => 2025 + i);

  return years.map((year) => {
    const months: Record<string, number> = {};
    MONTHS.forEach((m) => {
      months[m.short] = 0;
    });

    policies.forEach((p) => {
      if (p.status === 'Annuity' || p.status === 'Paid-Up' || p.status === 'Surrendered') return;
      const startYear = p.start_date && /^\d{4}/.test(p.start_date) ? parseInt(p.start_date.slice(0, 4), 10) : 1990;
      const endYear = toNum(p.premium_end_year) || 2099;

      if (year < startYear || year > endYear) return;

      let addedFromMonthly = 0;
      MONTHS.forEach((m) => {
        const amt = toNum(p[m.key]);
        if (amt > 0) {
          months[m.short] += amt;
          addedFromMonthly += amt;
        }
      });

      if (addedFromMonthly === 0 && p.status === 'Matured' && year <= endYear) {
        const prem = toNum(p.premium_amount);
        const dueStr = String(p.payment_months || '').toLowerCase();
        if (dueStr.includes('nov') && year === 2025) months['Nov'] += prem;
        if (dueStr.includes('mar') && year <= 2026) months['Mar'] += prem;
        if (dueStr.includes('sep') && year === 2025) months['Sep'] += prem;
      }
    });

    const totalPremium = Object.values(months).reduce((a, b) => a + b, 0);

    const provisioned = provisions
      .filter((pr) => {
        if (pr.provision_type === 'LIC Maturity Inflow') return false;
        if (!pr.maturity_date || !/^\d{4}/.test(pr.maturity_date)) return false;
        const mYear = parseInt(pr.maturity_date.slice(0, 4), 10);
        return mYear === year;
      })
      .reduce((acc, pr) => acc + toNum(pr.amount), 0);

    return {
      year,
      months,
      totalPremium,
      provisioned,
      gap: totalPremium - provisioned,
    };
  });
}

export function downloadFile(content: string, filename: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
