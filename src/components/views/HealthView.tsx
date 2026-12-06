import React, { useMemo } from 'react';
import { Plus, Pencil, HeartPulse, Pill, Droplets, CreditCard, Phone, Archive } from 'lucide-react';
import { BaseRecord, MedicalRecord, MediclaimRecord, TableName } from '../../types/vault';
import { formatDate, formatINR, getExpiryInfo, matchesMemberFilter, toNum } from '../../utils/formatters';
import { SensitiveValue } from '../SensitiveValue';

interface HealthViewProps {
  mediclaim: MediclaimRecord[];
  medical: MedicalRecord[];
  archivedMediclaimCount?: number;
  archivedMedicalCount?: number;
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onOpenArchive?: (table: TableName) => void;
}

export const HealthView: React.FC<HealthViewProps> = ({
  mediclaim,
  medical,
  archivedMediclaimCount = 0,
  archivedMedicalCount = 0,
  memberFilter,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | string | undefined) => (privacyMode ? '₹ •••••' : formatINR(v));

  const filteredMediclaim = useMemo(() => {
    return mediclaim.filter((m) => {
      if (!matchesMemberFilter([m.members_cover, m.insurer_tpa], memberFilter)) return false;
      if (q) {
        const hay = `${m.insurer_tpa} ${m.policy_no} ${m.members_cover} ${m.policy_category} ${m.contact_info} ${m.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mediclaim, memberFilter, q]);

  const filteredMedical = useMemo(() => {
    return medical.filter((m) => {
      if (!matchesMemberFilter([m.member], memberFilter)) return false;
      if (q) {
        const hay = `${m.member} ${m.record_type} ${m.name} ${m.dosage_or_id} ${m.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [medical, memberFilter, q]);

  const bloodGroups = filteredMedical.filter((m) => m.record_type === 'Blood Group');
  const medCards = filteredMedical.filter((m) => m.record_type === 'Medical Card');
  const medicines = filteredMedical.filter((m) => m.record_type === 'Medicine');

  const medsByMember = useMemo(() => {
    const map = new Map<string, MedicalRecord[]>();
    medicines.forEach((m) => {
      const k = m.member || 'Other';
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(m);
    });
    return Array.from(map.entries());
  }, [medicines]);

  return (
    <div className="space-y-6">
      {/* SECTION 1: MEDICLAIM POLICIES */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <HeartPulse className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Mediclaim &amp; Health Insurance Policies</h3>
              <p className="text-xs text-slate-500">Base floaters, corporate plans &amp; super top-ups</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {archivedMediclaimCount > 0 && onOpenArchive && (
              <button
                type="button"
                onClick={() => onOpenArchive('Mediclaim')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                title="View expired, lapsed, or replaced health insurance policies in Archive"
              >
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                Archive ({archivedMediclaimCount})
              </button>
            )}
            <button
              onClick={() => onAdd('Mediclaim', { status: 'Active' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Mediclaim
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-4">Insurer / TPA</th>
                <th className="py-3 px-4">Policy No.</th>
                <th className="py-3 px-4">Category &amp; Cover</th>
                <th className="py-3 px-4 text-right">Sum Insured</th>
                <th className="py-3 px-4 text-right">Premium</th>
                <th className="py-3 px-4">Renewal Date</th>
                <th className="py-3 px-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMediclaim.map((m) => {
                const exp = getExpiryInfo(m.renewal_date);
                return (
                  <tr key={m._id} className="hover:bg-rose-50/20">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{m.insurer_tpa}</div>
                      {m.contact_info && (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" /> {m.contact_info}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <SensitiveValue value={m.policy_no} privacyMode={false} />
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700">
                        {m.policy_category}
                      </span>
                      <div className="text-slate-700 mt-0.5 font-medium">{m.members_cover}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                      {money(m.sum_insured)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                      {toNum(m.premium) > 0 ? money(m.premium) : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{formatDate(m.renewal_date)}</div>
                      {exp.state === 'expired' && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                          Needs Renewal Update
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => onEdit('Mediclaim', m)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredMediclaim.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No active Health Insurance policies shown.
                    {archivedMediclaimCount > 0 && onOpenArchive && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => onOpenArchive('Mediclaim')}
                          className="text-slate-600 underline hover:text-indigo-600 font-semibold cursor-pointer"
                        >
                          View {archivedMediclaimCount} archived polic{archivedMediclaimCount === 1 ? 'y' : 'ies'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 2: BLOOD GROUPS & HOSPITAL CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-bold text-slate-900">Blood Groups</h3>
            </div>
            <button
              onClick={() => onAdd('Medical', { record_type: 'Blood Group', status: 'Active' })}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              + Add
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {bloodGroups.map((bg) => (
              <div
                key={bg._id}
                onClick={() => onEdit('Medical', bg)}
                className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200/60 flex items-center justify-between cursor-pointer hover:border-rose-400"
              >
                <span className="text-xs font-semibold text-slate-800">{bg.member}</span>
                <span className="text-base font-extrabold text-rose-700 font-mono">{bg.dosage_or_id}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">Hospital &amp; CGHS Medical Cards</h3>
            </div>
            <button
              onClick={() => onAdd('Medical', { record_type: 'Medical Card', status: 'Active' })}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              + Add Card
            </button>
          </div>
          <div className="space-y-2.5">
            {medCards.map((c) => (
              <div
                key={c._id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {c.member} · <span className="text-sky-700">{c.name}</span>
                  </div>
                  <SensitiveValue value={c.dosage_or_id} privacyMode={false} />
                </div>
                <button
                  onClick={() => onEdit('Medical', c)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 3: DAILY MEDICINES */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Pill className="w-4 h-4 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Daily Medicines &amp; Prescriptions</h3>
              <p className="text-xs text-slate-500">Quick reference for pharmacy refills and hospital emergencies</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {archivedMedicalCount > 0 && onOpenArchive && (
              <button
                type="button"
                onClick={() => onOpenArchive('Medical')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                title="View discontinued or archived medical records"
              >
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                Archive ({archivedMedicalCount})
              </button>
            )}
            <button
              onClick={() => onAdd('Medical', { record_type: 'Medicine', status: 'Active' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Medicine
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {medsByMember.map(([member, list]) => (
            <div key={member} className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-900 text-white text-xs font-bold flex items-center justify-between">
                <span>{member}&apos;s Medications</span>
                <span className="text-slate-300 font-normal">{list.length} items</span>
              </div>
              <div className="divide-y divide-slate-100">
                {list.map((med) => (
                  <div
                    key={med._id}
                    className="px-4 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50"
                  >
                    <div>
                      <div
                        className={`text-xs font-semibold ${
                          med.status === 'Discontinued'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {med.name}
                      </div>
                      <div className="text-[11px] text-indigo-700 font-mono font-medium mt-0.5">
                        {med.dosage_or_id}
                      </div>
                      {med.notes && <div className="text-[11px] text-slate-500 mt-0.5">{med.notes}</div>}
                    </div>
                    <button
                      onClick={() => onEdit('Medical', med)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
