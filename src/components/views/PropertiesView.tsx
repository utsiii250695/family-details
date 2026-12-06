import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Building2,
  MapPin,
  FileCheck2,
  Users,
  Landmark,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Archive,
  FileScan,
  Car,
  Zap,
  Phone,
  Lock,
  IndianRupee,
  Maximize2,
} from 'lucide-react';
import { BaseRecord, PropertyRecord, TableName } from '../../types/vault';
import { formatDate, formatINR, matchesMemberFilter, toNum } from '../../utils/formatters';
import { SensitiveValue } from '../SensitiveValue';

interface PropertiesViewProps {
  properties: PropertyRecord[];
  archivedCount?: number;
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onScanProperty?: () => void;
  onOpenArchive?: (table: TableName) => void;
}

const PROPERTY_TYPES = [
  'All',
  'Residential Flat (CHS)',
  'Commercial Office / Gala',
  'Shop / Showroom',
  'Bungalow / Plot',
  'Under Redevelopment',
  'Pagdi / Tenancy',
  'Weekend / Agricultural Plot',
  'Other',
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Self-Occupied':
      return 'bg-emerald-100 text-emerald-800';
    case 'Rented / Leased':
      return 'bg-sky-100 text-sky-800';
    case 'Under Redevelopment':
    case 'Under Construction':
      return 'bg-amber-100 text-amber-900';
    case 'Vacant':
      return 'bg-slate-200 text-slate-700';
    default:
      return 'bg-indigo-100 text-indigo-700';
  }
}

export const PropertiesView: React.FC<PropertiesViewProps> = ({
  properties,
  archivedCount = 0,
  memberFilter,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onScanProperty,
  onOpenArchive,
}) => {
  const [typeFilter, setTypeFilter] = useState('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | string | undefined, compact = true) =>
    privacyMode ? '₹ •••••' : formatINR(v, compact);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const filtered = useMemo(() => {
    return properties.filter((p) => {
      if (typeFilter !== 'All' && p.property_type !== typeFilter) return false;
      if (!matchesMemberFilter([p.owners, p.society_nominee], memberFilter)) return false;
      if (q) {
        const hay = [
          p.property_name,
          p.property_type,
          p.status,
          p.ownership_nature,
          p.owners,
          p.society_nominee,
          p.society_name,
          p.share_cert_no,
          p.distinctive_nos,
          p.address,
          p.area_sqft,
          p.cts_survey_no,
          p.registration_no,
          p.index2_no,
          p.rera_oc_cc,
          p.bmc_property_tax_no,
          p.maintenance_parking,
          p.utility_refs,
          p.loan_mortgage,
          p.society_contact,
          p.original_docs_held,
          p.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [properties, typeFilter, memberFilter, q]);

  const totals = useMemo(() => {
    let estValue = 0;
    let purchaseCost = 0;
    let missingNominee = 0;
    let missingShareCert = 0;
    for (const p of filtered) {
      estValue += toNum(p.estimated_value);
      purchaseCost += toNum(p.purchase_value);
      if (!String(p.society_nominee || '').trim()) missingNominee++;
      if (
        p.property_type !== 'Weekend / Agricultural Plot' &&
        !String(p.share_cert_no || '').trim()
      ) {
        missingShareCert++;
      }
    }
    return { estValue, purchaseCost, missingNominee, missingShareCert };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      {properties.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Active Properties
              </span>
              <Building2 className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">{filtered.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {filtered.filter((p) => p.status === 'Self-Occupied').length} Self-Occupied ·{' '}
              {filtered.filter((p) => p.status === 'Rented / Leased').length} Rented
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Estimated Market Value
              </span>
              <IndianRupee className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {totals.estValue > 0 ? money(totals.estValue) : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Combined estimated valuation</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Purchase Cost Basis
              </span>
              <Landmark className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {totals.purchaseCost > 0 ? money(totals.purchaseCost) : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Agreement / acquisition cost</div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                CHS Compliance Check
              </span>
              <ShieldAlert
                className={`w-4 h-4 ${
                  totals.missingNominee > 0 || totals.missingShareCert > 0
                    ? 'text-amber-600'
                    : 'text-emerald-600'
                }`}
              />
            </div>
            <div className="text-sm font-bold text-slate-900 mt-2">
              {totals.missingNominee === 0 && totals.missingShareCert === 0
                ? 'All Docs Recorded'
                : `${totals.missingNominee} Missing Nominee`}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {totals.missingShareCert > 0
                ? `${totals.missingShareCert} missing Share Cert No.`
                : 'Share Certificate & Form 14 Nominee check'}
            </div>
          </div>
        </div>
      )}

      {/* Filter & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PROPERTY_TYPES.map((t) => {
            const cnt =
              t === 'All'
                ? properties.length
                : properties.filter((p) => p.property_type === t).length;
            if (cnt === 0 && t !== 'All') return null;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  typeFilter === t
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-indigo-300'
                }`}
              >
                {t} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {archivedCount > 0 && onOpenArchive && (
            <button
              type="button"
              onClick={() => onOpenArchive('Properties')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
              title="View sold or archived properties"
            >
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              Archive ({archivedCount})
            </button>
          )}
          {onScanProperty && (
            <button
              type="button"
              onClick={onScanProperty}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileScan className="w-4 h-4" />
              Scan Property PDF / JPG
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onAdd('Properties', {
                property_type: 'Residential Flat (CHS)',
                status: 'Self-Occupied',
                ownership_nature: 'Co-op Housing Society (Conveyed)',
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Property
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">
              {properties.length === 0
                ? 'Add Your Mumbai Properties & CHS Records'
                : 'No properties match your current filter'}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Store Co-op Housing Society (CHS) <strong>Share Certificate No.</strong>,{' '}
              <strong>Distinctive Share Nos.</strong>, <strong>Form 14 Nominee</strong>,{' '}
              <strong>CTS / Survey No. &amp; BMC Ward</strong>,{' '}
              <strong>BMC Property Tax SAC No.</strong>, <strong>Agreement Registration &amp; Index II</strong>,{' '}
              <strong>MahaRERA / OC / CC / Conveyance</strong>, parking, and original title deed custody.
            </p>
          </div>
          {properties.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  onAdd('Properties', {
                    property_type: 'Residential Flat (CHS)',
                    status: 'Self-Occupied',
                    ownership_nature: 'Co-op Housing Society (Conveyed)',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add First Property
              </button>
              {onScanProperty && (
                <button
                  type="button"
                  onClick={onScanProperty}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-semibold cursor-pointer"
                >
                  <FileScan className="w-4 h-4" />
                  Scan Share Cert / Index II PDF
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Property Cards */}
      <div className="grid grid-cols-1 gap-5">
        {filtered.map((p) => {
          const isExpanded = expandedId === p._id;
          const missingNominee = !String(p.society_nominee || '').trim();
          const hasExtraDetails = Boolean(
            p.registration_no ||
              p.index2_no ||
              p.rera_oc_cc ||
              p.utility_refs ||
              p.loan_mortgage ||
              p.society_contact ||
              p.original_docs_held ||
              p.notes
          );

          return (
            <div
              key={p._id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
            >
              {/* Card Header */}
              <div className="p-5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{p.property_name}</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                        {p.property_type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass(
                          p.status
                        )}`}
                      >
                        {p.status}
                      </span>
                      {p.ownership_nature && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/70 text-slate-700">
                          {p.ownership_nature}
                        </span>
                      )}
                    </div>

                    {p.society_name && (
                      <div className="text-xs font-semibold text-slate-700 mt-1">
                        CHS: {p.society_name}
                      </div>
                    )}

                    {p.address && (
                      <div className="flex items-start gap-1.5 text-xs text-slate-500 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{p.address}</span>
                        <button
                          type="button"
                          onClick={() => copyText(`addr_${p._id}`, p.address)}
                          className="p-0.5 rounded text-slate-400 hover:text-indigo-600 cursor-pointer shrink-0"
                          title="Copy address"
                        >
                          {copiedKey === `addr_${p._id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onEdit('Properties', p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:border-indigo-400 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>

              {/* Card Body — Key Mumbai CHS & Property Grid */}
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {/* Share Certificate & Distinctive Nos */}
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/60 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                      <FileCheck2 className="w-3.5 h-3.5" />
                      Share Certificate No.
                    </div>
                    <div className="font-bold text-slate-900">
                      {p.share_cert_no ? (
                        <SensitiveValue value={p.share_cert_no} privacyMode={privacyMode} />
                      ) : (
                        <span className="text-amber-700 font-medium">Not recorded</span>
                      )}
                    </div>
                    {p.distinctive_nos && (
                      <div className="text-[11px] text-slate-600">
                        Shares: <span className="font-mono font-medium">{p.distinctive_nos}</span>
                      </div>
                    )}
                  </div>

                  {/* Owners & CHS Nominee (Form 14) */}
                  <div
                    className={`p-3 rounded-xl border space-y-1 ${
                      missingNominee
                        ? 'bg-amber-50/60 border-amber-200'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      Owners &amp; CHS Nominee (Form 14)
                    </div>
                    <div className="font-semibold text-slate-900">{p.owners || '—'}</div>
                    <div className="text-[11px]">
                      {p.society_nominee ? (
                        <span className="text-emerald-700 font-semibold">
                          Nominee: {p.society_nominee}
                        </span>
                      ) : (
                        <span className="text-amber-800 font-semibold">
                          ⚠ Form 14 Nominee not recorded
                        </span>
                      )}
                    </div>
                  </div>

                  {/* BMC Property Tax SAC & CTS/Survey No */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Landmark className="w-3.5 h-3.5 text-sky-600" />
                      BMC SAC No. &amp; CTS / Ward
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">SAC:</span>
                      {p.bmc_property_tax_no ? (
                        <SensitiveValue value={p.bmc_property_tax_no} privacyMode={false} />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                    {p.cts_survey_no && (
                      <div className="text-[11px] text-slate-700 font-medium">
                        {p.cts_survey_no}
                      </div>
                    )}
                  </div>

                  {/* Area & Parking / Maintenance */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Maximize2 className="w-3.5 h-3.5 text-teal-600" />
                      Area, Maintenance &amp; Parking
                    </div>
                    <div className="font-semibold text-slate-900">{p.area_sqft || '—'}</div>
                    {p.maintenance_parking && (
                      <div className="text-[11px] text-slate-600 flex items-center gap-1">
                        <Car className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{p.maintenance_parking}</span>
                      </div>
                    )}
                  </div>

                  {/* Valuation & Purchase Info */}
                  <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/70 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5" />
                      Valuation &amp; Purchase
                    </div>
                    <div className="font-bold text-slate-900">
                      Est. Value:{' '}
                      {toNum(p.estimated_value) > 0 ? money(p.estimated_value, false) : '—'}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Cost: {toNum(p.purchase_value) > 0 ? money(p.purchase_value, false) : '—'}
                      {p.purchase_date ? ` · ${formatDate(p.purchase_date)}` : ''}
                    </div>
                  </div>

                  {/* Registration / OC Quick Summary */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-violet-600" />
                      Registration &amp; Custody
                    </div>
                    <div className="font-semibold text-slate-800 truncate" title={p.registration_no}>
                      {p.registration_no ? `Reg: ${p.registration_no}` : 'Registration not entered'}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate" title={p.loan_mortgage}>
                      {p.loan_mortgage || p.rera_oc_cc || '—'}
                    </div>
                  </div>
                </div>

                {/* Expandable Full Mumbai Legal, Utility & Docs Drawer */}
                {hasExtraDetails && (
                  <div className="border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : p._id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          Hide Legal, Index II, Utilities &amp; Document Details
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          View Registration, Index II, OC/CC, Utilities &amp; Original Docs
                        </>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {p.registration_no && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500">
                              Agreement Registration No. &amp; SRO
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{p.registration_no}</div>
                          </div>
                        )}
                        {p.index2_no && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500">
                              Index II / Stamp Duty Reference
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{p.index2_no}</div>
                          </div>
                        )}
                        {p.rera_oc_cc && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500">
                              MahaRERA / OC / CC / Conveyance
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{p.rera_oc_cc}</div>
                          </div>
                        )}
                        {p.utility_refs && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                              <Zap className="w-3 h-3 text-sky-600" />
                              Electricity &amp; MGL Gas References
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{p.utility_refs}</div>
                          </div>
                        )}
                        {p.loan_mortgage && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500">
                              Home Loan / Mortgage &amp; Title Custody
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{p.loan_mortgage}</div>
                          </div>
                        )}
                        {p.society_contact && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-emerald-600" />
                              Society Office / Secretary Contact
                            </div>
                            <div className="text-slate-900 font-medium mt-0.5">{p.society_contact}</div>
                          </div>
                        )}
                        {p.original_docs_held && (
                          <div className="md:col-span-2 p-3 rounded-xl bg-emerald-50/40 border border-emerald-200/70">
                            <div className="text-[10px] font-bold uppercase text-emerald-800">
                              Original Documents Held / Custody Checklist
                            </div>
                            <div className="text-slate-800 mt-0.5 whitespace-pre-line">
                              {p.original_docs_held}
                            </div>
                          </div>
                        )}
                        {p.notes && (
                          <div className="md:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="text-[10px] font-bold uppercase text-slate-500">
                              Redevelopment / Tenant (Leave &amp; License) / Notes
                            </div>
                            <div className="text-slate-700 mt-0.5 whitespace-pre-line">{p.notes}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
