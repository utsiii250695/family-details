import React, { useMemo } from 'react';
import {
  UserPlus,
  Pencil,
  Shield,
  Landmark,
  FileBadge2,
  Pill,
  Droplets,
  Phone,
  Mail,
  Calendar,
  ArrowRight,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { ContactRecord, MedicalRecord, TableName, VaultData } from '../../types/vault';
import {
  formatDate,
  formatINR,
  getExpiryInfo,
  matchesMemberFilter,
  matchesPrimaryPerson,
  toNum,
} from '../../utils/formatters';
import { parseMemberMeta } from '../AddMemberModal';
import { NavTab } from '../Sidebar';

interface MembersViewProps {
  data: VaultData;
  searchQuery: string;
  privacyMode: boolean;
  onAddNewMember: () => void;
  onEditMember: (contact: ContactRecord | null, bloodRecord: MedicalRecord | null, shortName?: string) => void;
  onQuickAddRecord: (table: TableName, defaults: Record<string, string | number>) => void;
  onInspectMember: (shortName: string, targetTab: NavTab) => void;
}

interface MemberSummary {
  shortName: string;
  fullName: string;
  relationship: string;
  dob: string;
  phone: string;
  email: string;
  notes: string;
  contactRecord: ContactRecord | null;
  bloodRecord: MedicalRecord | null;
  activePoliciesCount: number;
  lifeCover: number;
  bankAccountsCount: number;
  documentsCount: number;
  expiredDocsCount: number;
  medicinesCount: number;
  hasWill: boolean;
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-blue-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-slate-600 to-slate-800',
];

function computeAge(dobStr: string): string {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return '';
  const [y, m, d] = dobStr.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const mDiff = today.getMonth() - birth.getMonth();
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < birth.getDate())) age--;
  return age >= 0 ? `${age} yrs` : '';
}

export const MembersView: React.FC<MembersViewProps> = ({
  data,
  searchQuery,
  privacyMode,
  onAddNewMember,
  onEditMember,
  onQuickAddRecord,
  onInspectMember,
}) => {
  const q = searchQuery.trim().toLowerCase();

  const members = useMemo<MemberSummary[]>(() => {
    const map = new Map<string, { shortName: string; contact: ContactRecord | null }>();

    // 1. Explicit Family Member profiles stored in Contacts (category === 'Family Member')
    data.Contacts.filter((c) => c.category === 'Family Member').forEach((c) => {
      const short = (c.office_address || c.name.split(/\s+/)[0] || c.name).trim();
      if (short) {
        map.set(short.toLowerCase(), { shortName: short, contact: c });
      }
    });

    // 2. Auto-detect existing members from Documents & Medical
    const registerAuto = (raw?: string) => {
      const name = String(raw || '').trim();
      if (!name) return;
      const lower = name.toLowerCase();
      if (lower === 'family' || lower === 'all' || lower.includes('huf')) return;
      if (!map.has(lower)) {
        map.set(lower, { shortName: name, contact: null });
      }
    };

    data.Documents.forEach((d) => registerAuto(d.member));
    data.Medical.forEach((m) => registerAuto(m.member));

    // Build full 360° profile stats for every member
    return Array.from(map.values())
      .map(({ shortName, contact }) => {
        const meta = parseMemberMeta(contact?.residence_address);
        const bloodRecord =
          data.Medical.find(
            (m) =>
              m.record_type === 'Blood Group' &&
              m.member.trim().toLowerCase() === shortName.toLowerCase()
          ) || null;

        const memberPolicies = data.Life_Insurance.filter(
          (p) =>
            (p.status === 'Active' || p.status === 'Paid-Up' || p.status === 'Annuity') &&
            matchesPrimaryPerson(p.holder, shortName)
        );
        const lifeCover = memberPolicies.reduce((s, p) => s + toNum(p.sum_assured), 0);

        const bankAccountsCount = data.Bank_Accounts.filter((b) =>
          matchesMemberFilter([b.holders], shortName)
        ).length;

        const memberDocs = data.Documents.filter((d) => matchesPrimaryPerson(d.member, shortName));
        const expiredDocsCount = memberDocs.filter(
          (d) => getExpiryInfo(d.expiry_date).state === 'expired'
        ).length;

        const medicinesCount = data.Medical.filter(
          (m) => m.record_type === 'Medicine' && matchesPrimaryPerson(m.member, shortName)
        ).length;

        const hasWill = data.Wills.some((w) => matchesPrimaryPerson(w.testator, shortName));

        // Infer full name from Wills or Life Insurance using FIRST-name match only
        // (avoids matching patronymic middle names like father's/husband's name)
        let inferredFullName = contact?.name || shortName;
        if (!contact) {
          const matchingWill = data.Wills.find((w) => matchesPrimaryPerson(w.testator, shortName));
          if (matchingWill) inferredFullName = matchingWill.testator;
          else {
            const matchingPol = data.Life_Insurance.find((p) =>
              matchesPrimaryPerson(p.holder, shortName)
            );
            if (matchingPol) inferredFullName = matchingPol.holder;
          }
        }

        return {
          shortName,
          fullName: inferredFullName,
          relationship: meta.relationship,
          dob: meta.dob,
          phone: contact?.phone || '',
          email: contact?.email || '',
          notes: contact?.notes || '',
          contactRecord: contact,
          bloodRecord,
          activePoliciesCount: memberPolicies.length,
          lifeCover,
          bankAccountsCount,
          documentsCount: memberDocs.length,
          expiredDocsCount,
          medicinesCount,
          hasWill,
        };
      })
      .filter((m) => {
        if (!q) return true;
        return `${m.fullName} ${m.shortName} ${m.relationship} ${m.phone} ${m.email} ${m.notes}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.shortName.localeCompare(b.shortName));
  }, [data, q]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Family Members Directory ({members.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Add new family members, edit contact/DOB/blood group details, or quick-add their IDs, policies &amp; accounts.
          </p>
        </div>
        <button
          onClick={onAddNewMember}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Add Family Member
        </button>
      </div>

      {/* Member Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {members.map((m, idx) => {
          const initials = m.fullName
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || '')
            .join('');
          const age = computeAge(m.dob);

          return (
            <div
              key={m.shortName}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col"
            >
              {/* Card Header */}
              <div className="p-5 flex items-start justify-between gap-3 border-b border-slate-100">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${
                      AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length]
                    } text-white font-bold text-base flex items-center justify-center shrink-0 shadow-xs`}
                  >
                    {initials || m.shortName[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900 truncate">{m.fullName}</h4>
                      {m.bloodRecord?.dosage_or_id && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold font-mono">
                          <Droplets className="w-3 h-3" />
                          {m.bloodRecord.dosage_or_id}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                      {m.relationship ? (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold text-[11px]">
                          {m.relationship}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Click Edit to add relation &amp; DOB</span>
                      )}
                      {m.dob && (
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <Calendar className="w-3 h-3" />
                          {formatDate(m.dob)} {age && `(${age})`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onEditMember(m.contactRecord, m.bloodRecord, m.shortName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:border-indigo-400 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {m.contactRecord ? 'Edit' : 'Add Details'}
                </button>
              </div>

              {/* Contact info strip (if available) */}
              {(m.phone || m.email || m.notes) && (
                <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  {m.phone && (
                    <a href={`tel:${m.phone}`} className="inline-flex items-center gap-1.5 hover:text-indigo-600">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="font-mono">{m.phone}</span>
                    </a>
                  )}
                  {m.email && (
                    <a href={`mailto:${m.email}`} className="inline-flex items-center gap-1.5 hover:text-indigo-600">
                      <Mail className="w-3.5 h-3.5 text-sky-600" />
                      <span>{m.email}</span>
                    </a>
                  )}
                  {m.notes && <span className="text-[11px] text-slate-500 w-full">{m.notes}</span>}
                </div>
              )}

              {/* Stats Grid */}
              <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <button
                  onClick={() => onInspectMember(m.shortName, 'insurance')}
                  className="p-3 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Shield className="w-3.5 h-3.5 text-indigo-600" /> Life Cover
                  </div>
                  <div className="font-bold text-slate-900 mt-1">
                    {privacyMode ? '₹ ••••' : formatINR(m.lifeCover, true)}
                  </div>
                  <div className="text-[10px] text-slate-500">{m.activePoliciesCount} policies</div>
                </button>

                <button
                  onClick={() => onInspectMember(m.shortName, 'banking')}
                  className="p-3 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Landmark className="w-3.5 h-3.5 text-sky-600" /> Accounts
                  </div>
                  <div className="font-bold text-slate-900 mt-1">{m.bankAccountsCount}</div>
                  <div className="text-[10px] text-slate-500">Bank / PPF / Demat</div>
                </button>

                <button
                  onClick={() => onInspectMember(m.shortName, 'documents')}
                  className="p-3 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <FileBadge2 className="w-3.5 h-3.5 text-violet-600" /> IDs &amp; Cards
                  </div>
                  <div className="font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                    {m.documentsCount}
                    {m.expiredDocsCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                        <AlertTriangle className="w-2.5 h-2.5" /> {m.expiredDocsCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {m.expiredDocsCount > 0 ? `${m.expiredDocsCount} expired` : 'All valid'}
                  </div>
                </button>

                <button
                  onClick={() => onInspectMember(m.shortName, 'health')}
                  className="p-3 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Pill className="w-3.5 h-3.5 text-emerald-600" /> Health
                  </div>
                  <div className="font-bold text-slate-900 mt-1">{m.medicinesCount} meds</div>
                  <div className="text-[10px] text-slate-500">{m.hasWill ? 'Will on file' : 'No Will yet'}</div>
                </button>
              </div>

              {/* Quick-Add Footer */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 mt-auto">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 mr-1">Quick add:</span>
                  <button
                    onClick={() => onQuickAddRecord('Documents', { member: m.shortName, status: 'Valid' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-indigo-600" /> ID / Card
                  </button>
                  <button
                    onClick={() => onQuickAddRecord('Life_Insurance', { holder: m.fullName, status: 'Active' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-indigo-600" /> Policy
                  </button>
                  <button
                    onClick={() => onQuickAddRecord('Bank_Accounts', { holders: m.shortName, category: 'Savings' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-indigo-600" /> Account
                  </button>
                  <button
                    onClick={() =>
                      onQuickAddRecord('Medical', {
                        member: m.shortName,
                        record_type: 'Medicine',
                        status: 'Active',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-emerald-600" /> Medicine
                  </button>
                </div>

                <button
                  onClick={() => onInspectMember(m.shortName, 'documents')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  View Records <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
