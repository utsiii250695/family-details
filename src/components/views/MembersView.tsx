import React, { useMemo, useState } from 'react';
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
  CalendarOff,
  ArrowRight,
  AlertTriangle,
  Plus,
  FileCheck2,
  Home,
  Building2,
  Copy,
  Check,
  Users,
  Eye,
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
import { MemberLifeStatus, parseMemberMeta, parseMemberOffice } from '../../utils/memberMeta';
import { DeceasedDossierModal } from '../DeceasedDossierModal';
import { NavTab } from '../Sidebar';

interface MembersViewProps {
  /** Full unfiltered vault data so deceased members & dossiers can be toggled/inspected accurately */
  data: VaultData;
  searchQuery: string;
  privacyMode: boolean;
  showDeceased: boolean;
  onToggleShowDeceased: (show: boolean) => void;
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
  lifeStatus: MemberLifeStatus;
  dateOfDeath: string;
  phone: string;
  email: string;
  residentialAddress: string;
  officeAddress: string;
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
  hasDeathCert: boolean;
  nomineeRefsCount: number;
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-blue-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-slate-600 to-slate-800',
];

function computeAge(dobStr: string, refDateStr?: string): string {
  if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return '';
  const [y, m, d] = dobStr.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  let ref = new Date();
  if (refDateStr && /^\d{4}-\d{2}-\d{2}$/.test(refDateStr)) {
    const [ry, rm, rd] = refDateStr.split('-').map(Number);
    ref = new Date(ry, rm - 1, rd);
  }
  let age = ref.getFullYear() - birth.getFullYear();
  const mDiff = ref.getMonth() - birth.getMonth();
  if (mDiff < 0 || (mDiff === 0 && ref.getDate() < birth.getDate())) age--;
  return age >= 0 ? `${age} yrs` : '';
}

export const MembersView: React.FC<MembersViewProps> = ({
  data,
  searchQuery,
  privacyMode,
  showDeceased,
  onToggleShowDeceased,
  onAddNewMember,
  onEditMember,
  onQuickAddRecord,
  onInspectMember,
}) => {
  const [dossierMember, setDossierMember] = useState<MemberSummary | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const q = searchQuery.trim().toLowerCase();

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const allMembers = useMemo<MemberSummary[]>(() => {
    const map = new Map<string, { shortName: string; contact: ContactRecord | null }>();

    // 1. Explicit Family Member profiles stored in Contacts (category === 'Family Member')
    data.Contacts.filter((c) => c.category === 'Family Member').forEach((c) => {
      const { shortName } = parseMemberOffice(c.office_address, c.name);
      if (shortName) {
        map.set(shortName.toLowerCase(), { shortName, contact: c });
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
        const office = parseMemberOffice(contact?.office_address, contact?.name);
        const bloodRecord =
          data.Medical.find(
            (m) =>
              m.record_type === 'Blood Group' &&
              String(m.member ?? '').trim().toLowerCase() === shortName.toLowerCase()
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
        const hasDeathCert = memberDocs.some((d) => d.doc_type.toLowerCase().includes('death certificate'));
        const expiredDocsCount =
          meta.lifeStatus === 'Deceased'
            ? 0
            : memberDocs.filter((d) => getExpiryInfo(d.expiry_date).state === 'expired').length;

        const medicinesCount = data.Medical.filter(
          (m) => m.record_type === 'Medicine' && matchesPrimaryPerson(m.member, shortName)
        ).length;

        const hasWill = data.Wills.some((w) => matchesPrimaryPerson(w.testator, shortName));

        const nomineeRefsCount =
          data.Life_Insurance.filter(
            (p) =>
              p.status !== 'Matured' &&
              !matchesPrimaryPerson(p.holder, shortName) &&
              matchesMemberFilter([p.nominee], shortName)
          ).length +
          data.Bank_Accounts.filter(
            (b) => !matchesMemberFilter([b.holders], shortName) && matchesMemberFilter([b.nominee], shortName)
          ).length;

        // Infer full name from Wills or Life Insurance using FIRST-name match only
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
          lifeStatus: meta.lifeStatus,
          dateOfDeath: meta.dateOfDeath,
          phone: String(contact?.phone ?? ''),
          email: String(contact?.email ?? ''),
          residentialAddress: String(meta.residentialAddress ?? ''),
          officeAddress: String(office.officeAddress ?? ''),
          notes: String(contact?.notes ?? ''),
          contactRecord: contact,
          bloodRecord,
          activePoliciesCount: memberPolicies.length,
          lifeCover,
          bankAccountsCount,
          documentsCount: memberDocs.length,
          expiredDocsCount,
          medicinesCount,
          hasWill,
          hasDeathCert,
          nomineeRefsCount,
        };
      })
      .sort((a, b) => {
        if (a.lifeStatus !== b.lifeStatus) return a.lifeStatus === 'Living' ? -1 : 1;
        return a.shortName.localeCompare(b.shortName);
      });
  }, [data]);

  const livingCount = useMemo(
    () => allMembers.filter((m) => m.lifeStatus === 'Living').length,
    [allMembers]
  );
  const deceasedCount = useMemo(
    () => allMembers.filter((m) => m.lifeStatus === 'Deceased').length,
    [allMembers]
  );

  const members = useMemo(() => {
    return allMembers
      .filter((m) => (showDeceased ? true : m.lifeStatus === 'Living'))
      .filter((m) => {
        if (!q) return true;
        return `${m.fullName} ${m.shortName} ${m.relationship} ${m.lifeStatus} ${m.dateOfDeath} ${m.phone} ${m.email} ${m.residentialAddress} ${m.officeAddress} ${m.notes}`
          .toLowerCase()
          .includes(q);
      });
  }, [allMembers, showDeceased, q]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">
              Family Members Directory ({members.length})
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {showDeceased
                ? `All Members (${livingCount} Living · ${deceasedCount} Deceased)`
                : `Living Only (${livingCount})`}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing living members by default. Manage residential &amp; office addresses, DOB, Date of Death &amp; estate dossiers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Living Only / Include Deceased Toggle */}
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onToggleShowDeceased(false)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                !showDeceased
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-600" />
              Living Only ({livingCount})
            </button>
            <button
              type="button"
              onClick={() => onToggleShowDeceased(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                showDeceased
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Include Deceased ({deceasedCount})
            </button>
          </div>

          <button
            onClick={onAddNewMember}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add Family Member
          </button>
        </div>
      </div>

      {/* Subtle banner when deceased members are hidden */}
      {!showDeceased && deceasedCount > 0 && (
        <div className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            <strong>{deceasedCount}</strong> deceased member{deceasedCount > 1 ? 's' : ''} hidden under default{' '}
            <strong>Living Only</strong> view across the vault.
          </span>
          <button
            type="button"
            onClick={() => onToggleShowDeceased(true)}
            className="text-indigo-700 font-semibold hover:underline cursor-pointer"
          >
            Show Deceased Members &amp; Estate Dossiers →
          </button>
        </div>
      )}

      {/* Member Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {members.map((m, idx) => {
          const isDeceased = m.lifeStatus === 'Deceased';
          const initials = m.fullName
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || '')
            .join('');
          const age = computeAge(m.dob, isDeceased ? m.dateOfDeath : undefined);

          return (
            <div
              key={m.shortName}
              className={`rounded-2xl border shadow-xs overflow-hidden flex flex-col ${
                isDeceased
                  ? 'bg-slate-50/70 border-slate-300'
                  : 'bg-white border-slate-200/80'
              }`}
            >
              {/* Card Header */}
              <div className="p-5 flex items-start justify-between gap-3 border-b border-slate-100">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${
                      isDeceased
                        ? 'from-slate-600 to-slate-800'
                        : AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length]
                    } text-white font-bold text-base flex items-center justify-center shrink-0 shadow-xs`}
                  >
                    {initials || m.shortName[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900 truncate">{m.fullName}</h4>
                      {isDeceased && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-100 text-[10px] font-bold uppercase tracking-wider">
                          Deceased
                        </span>
                      )}
                      {!isDeceased && m.bloodRecord?.dosage_or_id && (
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
                        <span className="text-[11px] text-slate-400 italic">Click Edit to add relation, addresses, DOB or DOD</span>
                      )}
                      {m.dob && (
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <Calendar className="w-3 h-3" />
                          DOB: {formatDate(m.dob)} {age && `(${age})`}
                        </span>
                      )}
                      {isDeceased && m.dateOfDeath && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-800 text-[11px] font-semibold">
                          <CalendarOff className="w-3 h-3 text-slate-600" />
                          Date of Death: {formatDate(m.dateOfDeath)}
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

              {/* Deceased Relevant Documents & Estate Action Callout */}
              {isDeceased && (
                <div className="px-5 py-3.5 bg-amber-50/90 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-amber-700 shrink-0" />
                      Relevant Documents &amp; Estate Settlement Plan Ready
                    </div>
                    <p className="text-[11px] text-amber-800">
                      {!m.hasDeathCert ? 'Death Certificate pending · ' : 'Death Cert recorded · '}
                      {m.activePoliciesCount} policies · {m.bankAccountsCount} accounts
                      {m.nomineeRefsCount > 0 ? ` · ${m.nomineeRefsCount} nominee updates` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDossierMember(m)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs cursor-pointer shrink-0"
                  >
                    View Relevant Docs
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Contact & Addresses strip (if available) */}
              {(m.phone || m.email || m.residentialAddress || m.officeAddress || m.notes) && (
                <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 space-y-2 text-xs text-slate-600">
                  {(m.phone || m.email) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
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
                    </div>
                  )}

                  {m.residentialAddress && (
                    <div className="flex items-start justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200/70">
                      <div className="flex items-start gap-2 min-w-0">
                        <Home className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Residential Address
                          </span>
                          <span className="text-xs text-slate-700 whitespace-pre-line break-words">
                            {m.residentialAddress}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(`${m.shortName}-res`, m.residentialAddress)}
                        title="Copy residential address"
                        className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 shrink-0 cursor-pointer"
                      >
                        {copiedKey === `${m.shortName}-res` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}

                  {m.officeAddress && (
                    <div className="flex items-start justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200/70">
                      <div className="flex items-start gap-2 min-w-0">
                        <Building2 className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Office Address
                          </span>
                          <span className="text-xs text-slate-700 whitespace-pre-line break-words">
                            {m.officeAddress}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(`${m.shortName}-off`, m.officeAddress)}
                        title="Copy office address"
                        className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 shrink-0 cursor-pointer"
                      >
                        {copiedKey === `${m.shortName}-off` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}

                  {m.notes && <div className="text-[11px] text-slate-500">{m.notes}</div>}
                </div>
              )}

              {/* Stats Grid */}
              <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <button
                  onClick={() => onInspectMember(m.shortName, 'insurance')}
                  className="p-3 rounded-xl bg-white hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Shield className="w-3.5 h-3.5 text-indigo-600" /> {isDeceased ? 'Claims' : 'Life Cover'}
                  </div>
                  <div className="font-bold text-slate-900 mt-1">
                    {privacyMode ? '₹ ••••' : formatINR(m.lifeCover, true)}
                  </div>
                  <div className="text-[10px] text-slate-500">{m.activePoliciesCount} policies</div>
                </button>

                <button
                  onClick={() => onInspectMember(m.shortName, 'banking')}
                  className="p-3 rounded-xl bg-white hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Landmark className="w-3.5 h-3.5 text-sky-600" /> Accounts
                  </div>
                  <div className="font-bold text-slate-900 mt-1">{m.bankAccountsCount}</div>
                  <div className="text-[10px] text-slate-500">
                    {isDeceased ? 'Transmit / Close' : 'Bank / PPF / Demat'}
                  </div>
                </button>

                <button
                  onClick={() => (isDeceased ? setDossierMember(m) : onInspectMember(m.shortName, 'documents'))}
                  className="p-3 rounded-xl bg-white hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <FileBadge2 className="w-3.5 h-3.5 text-violet-600" /> IDs &amp; Docs
                  </div>
                  <div className="font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                    {m.documentsCount}
                    {!isDeceased && m.expiredDocsCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                        <AlertTriangle className="w-2.5 h-2.5" /> {m.expiredDocsCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isDeceased
                      ? 'Auto-classified'
                      : m.expiredDocsCount > 0
                      ? `${m.expiredDocsCount} expired`
                      : 'All valid'}
                  </div>
                </button>

                <button
                  onClick={() => onInspectMember(m.shortName, isDeceased ? 'wills' : 'health')}
                  className="p-3 rounded-xl bg-white hover:bg-indigo-50/60 border border-slate-200/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                    <Pill className="w-3.5 h-3.5 text-emerald-600" /> {isDeceased ? 'Will / Estate' : 'Health'}
                  </div>
                  <div className="font-bold text-slate-900 mt-1">
                    {isDeceased ? (m.hasWill ? 'On File' : 'None') : `${m.medicinesCount} meds`}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isDeceased ? 'View executors' : m.hasWill ? 'Will on file' : 'No Will yet'}
                  </div>
                </button>
              </div>

              {/* Quick-Add Footer */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 mt-auto">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 mr-1">Quick add:</span>
                  {isDeceased ? (
                    <>
                      <button
                        onClick={() =>
                          onQuickAddRecord('Documents', {
                            doc_type: 'Death Certificate',
                            member: m.shortName,
                            issue_date: m.dateOfDeath || '',
                            status: 'Keep for Claims',
                            notes: m.dateOfDeath ? `Date of Death: ${m.dateOfDeath}` : '',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-indigo-400 text-[11px] font-semibold text-slate-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-indigo-600" /> Death Certificate
                      </button>
                      <button
                        onClick={() =>
                          onQuickAddRecord('Documents', {
                            doc_type: 'Succession / Probate',
                            member: m.shortName,
                            status: 'Keep for Claims',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-indigo-600" /> Succession Doc
                      </button>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
                </div>

                <button
                  onClick={() => (isDeceased ? setDossierMember(m) : onInspectMember(m.shortName, 'documents'))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  {isDeceased ? 'Open Dossier' : 'View Records'} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {members.length === 0 && (
          <div className="lg:col-span-2 bg-white rounded-2xl p-10 text-center border border-slate-200 space-y-2">
            <p className="text-sm font-semibold text-slate-600">No members match the current filter.</p>
            {!showDeceased && deceasedCount > 0 && (
              <button
                type="button"
                onClick={() => onToggleShowDeceased(true)}
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                Include {deceasedCount} deceased member{deceasedCount > 1 ? 's' : ''}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Deceased Member Relevant Documents & Settlement Dossier Modal */}
      {dossierMember && (
        <DeceasedDossierModal
          isOpen={Boolean(dossierMember)}
          shortName={dossierMember.shortName}
          fullName={dossierMember.fullName}
          dateOfPassing={dossierMember.dateOfDeath}
          residentialAddress={dossierMember.residentialAddress}
          officeAddress={dossierMember.officeAddress}
          data={data}
          privacyMode={privacyMode}
          onClose={() => setDossierMember(null)}
          onQuickAdd={onQuickAddRecord}
        />
      )}
    </div>
  );
};
