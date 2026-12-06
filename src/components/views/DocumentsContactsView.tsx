import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Phone, MapPin, KeyRound, Zap, Flame, Building2, FileScan, Archive } from 'lucide-react';
import {
  BaseRecord,
  ContactRecord,
  DocumentRecord,
  LockerUtilityRecord,
  TableName,
} from '../../types/vault';
import { formatDate, getExpiryInfo, matchesMemberFilter } from '../../utils/formatters';
import { SensitiveValue } from '../SensitiveValue';
import { classifyDeceasedDocument } from '../DeceasedDossierModal';

interface DocumentsViewProps {
  documents: DocumentRecord[];
  deceasedMembers: Set<string>;
  archivedCount?: number;
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onScanDocument?: () => void;
  onOpenArchive?: (table: TableName) => void;
}

const DOC_TYPES = [
  'All',
  'Passport',
  'Driving License',
  'PAN Card',
  'Aadhaar Card',
  'Death Certificate',
  'Succession / Probate',
  'Credit Card',
  'Debit Card',
  'Election Card',
  'Ration Card',
  'Club / Professional',
];

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  documents,
  deceasedMembers,
  archivedCount = 0,
  memberFilter,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onScanDocument,
  onOpenArchive,
}) => {
  const [typeFilter, setTypeFilter] = useState('All');
  const q = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      if (typeFilter !== 'All' && d.doc_type !== typeFilter) return false;
      if (!matchesMemberFilter([d.member], memberFilter)) return false;
      if (q) {
        const hay = `${d.doc_type} ${d.member} ${d.number} ${d.extra_details} ${d.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, typeFilter, memberFilter, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {DOC_TYPES.map((t) => {
            const cnt = t === 'All' ? documents.length : documents.filter((d) => d.doc_type === t).length;
            if (cnt === 0 && t !== 'All') return null;
            return (
              <button
                key={t}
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
              onClick={() => onOpenArchive('Documents')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
              title="View expired, cancelled, or archived documents"
            >
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              Archive ({archivedCount})
            </button>
          )}
          {onScanDocument && (
            <button
              type="button"
              onClick={onScanDocument}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileScan className="w-4 h-4" />
              Fetch from PDF / JPG
            </button>
          )}
          <button
            onClick={() =>
              onAdd('Documents', { doc_type: typeFilter === 'All' ? 'Passport' : typeFilter, status: 'Valid' })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Document / Card
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Number / ID</th>
                <th className="py-3 px-4">Expiry</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Details / Notes</th>
                <th className="py-3 px-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((d) => {
                const isDeceasedDoc = deceasedMembers.has(String(d.member || '').trim().toLowerCase());
                const deceasedInfo = isDeceasedDoc ? classifyDeceasedDocument(d.doc_type) : null;
                const exp = getExpiryInfo(d.expiry_date);
                const isCardOrSensitive =
                  d.doc_type.includes('Card') || d.doc_type === 'Passport' || d.doc_type === 'Driving License';
                return (
                  <tr key={d._id} className={`hover:bg-indigo-50/30 ${isDeceasedDoc ? 'bg-slate-50/60' : ''}`}>
                    <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">{d.doc_type}</td>
                    <td className="py-3 px-4 font-medium text-indigo-700 whitespace-nowrap">
                      <span>{d.member}</span>
                      {isDeceasedDoc && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-800 text-slate-100 text-[9px] font-bold uppercase">
                          Deceased
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <SensitiveValue value={d.number} privacyMode={privacyMode && isCardOrSensitive} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      {d.expiry_date ? formatDate(d.expiry_date) : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {deceasedInfo ? (
                        <span
                          title={deceasedInfo.reason}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            deceasedInfo.tier === 'essential'
                              ? 'bg-emerald-100 text-emerald-800'
                              : deceasedInfo.tier === 'cancel'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {deceasedInfo.badge}
                        </span>
                      ) : exp.state === 'expired' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                          {exp.label}
                        </span>
                      ) : exp.state === 'soon' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          {exp.label}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">
                          {d.status || 'Valid'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 max-w-[260px]">
                      <div>{d.extra_details}</div>
                      {deceasedInfo && (
                        <div className="text-[11px] text-slate-600 mt-0.5">{deceasedInfo.reason}</div>
                      )}
                      {d.notes && <div className="text-[11px] text-slate-400">{d.notes}</div>}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => onEdit('Documents', d)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface LockersUtilitiesViewProps {
  items: LockerUtilityRecord[];
  archivedCount?: number;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onScanDocument?: () => void;
  onOpenArchive?: (table: TableName) => void;
}

export const LockersUtilitiesView: React.FC<LockersUtilitiesViewProps> = ({
  items,
  archivedCount = 0,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const q = searchQuery.trim().toLowerCase();
  const filtered = items.filter((i) =>
    !q
      ? true
      : `${i.item_type} ${i.provider} ${i.location_or_property} ${i.identifier_no} ${i.contents_or_notes}`
          .toLowerCase()
          .includes(q)
  );

  const iconFor = (type: string) => {
    if (type.toLowerCase().includes('locker')) return <KeyRound className="w-5 h-5 text-amber-600" />;
    if (type.toLowerCase().includes('electric')) return <Zap className="w-5 h-5 text-sky-600" />;
    if (type.toLowerCase().includes('gas')) return <Flame className="w-5 h-5 text-orange-600" />;
    return <Building2 className="w-5 h-5 text-indigo-600" />;
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        {archivedCount > 0 && onOpenArchive && (
          <button
            type="button"
            onClick={() => onOpenArchive('Lockers_Utilities')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5 text-slate-500" />
            Archive ({archivedCount})
          </button>
        )}
        <button
          onClick={() => onAdd('Lockers_Utilities')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Locker / Utility
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div key={item._id} className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center">
                  {iconFor(item.item_type)}
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                    {item.item_type}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{item.provider}</h3>
                </div>
              </div>
              <button
                onClick={() => onEdit('Lockers_Utilities', item)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs pt-2 border-t border-slate-100">
              <div className="flex justify-between">
                <span className="text-slate-500">Property / Branch</span>
                <span className="font-semibold text-slate-800">{item.location_or_property}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">ID / Customer No.</span>
                <SensitiveValue value={item.identifier_no} privacyMode={privacyMode} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Holders</span>
                <span className="font-medium text-slate-800">{item.holders || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Renewal / Cycle</span>
                <span className="font-medium text-slate-800">{item.renewal_month || '—'}</span>
              </div>
              {item.key_or_code && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Key / Meter</span>
                  <span className="font-mono text-slate-800">{item.key_or_code}</span>
                </div>
              )}
              {item.contents_or_notes && (
                <div className="pt-2 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl mt-2">
                  {item.contents_or_notes}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface ContactsViewProps {
  contacts: ContactRecord[];
  archivedCount?: number;
  searchQuery: string;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onScanDocument?: () => void;
  onOpenArchive?: (table: TableName) => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts,
  archivedCount = 0,
  searchQuery,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const q = searchQuery.trim().toLowerCase();
  const filtered = contacts
    .filter((c) => c.category !== 'Family Member')
    .filter((c) =>
      !q
        ? true
        : `${c.category} ${c.name} ${c.phone} ${c.office_address} ${c.residence_address} ${c.notes}`
            .toLowerCase()
            .includes(q)
    );

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        {archivedCount > 0 && onOpenArchive && (
          <button
            type="button"
            onClick={() => onOpenArchive('Contacts')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5 text-slate-500" />
            Archive ({archivedCount})
          </button>
        )}
        <button
          onClick={() => onAdd('Contacts')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Contact
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => (
          <div key={c._id} className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 mb-1">
                  {c.category}
                </span>
                <h3 className="text-base font-bold text-slate-900">{c.name}</h3>
              </div>
              <button
                onClick={() => onEdit('Contacts', c)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>

            {c.phone && (
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <SensitiveValue value={c.phone} privacyMode={false} />
              </div>
            )}
            {c.office_address && (
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-700">Office:</strong> {c.office_address}
                </span>
              </div>
            )}
            {c.residence_address && (
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-700">Residence:</strong> {c.residence_address}
                </span>
              </div>
            )}
            {c.notes && <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl">{c.notes}</p>}
          </div>
        ))}
      </div>
    </div>
  );
};
