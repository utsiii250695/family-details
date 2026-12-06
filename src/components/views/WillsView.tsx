import React, { useState } from 'react';
import { Plus, Pencil, ScrollText, AlertTriangle, ChevronDown, ChevronUp, Users, Building, Scale, Archive } from 'lucide-react';
import { BaseRecord, TableName, WillRecord } from '../../types/vault';
import { formatDate, matchesPrimaryPerson } from '../../utils/formatters';

interface WillsViewProps {
  wills: WillRecord[];
  archivedCount?: number;
  memberFilter: string;
  searchQuery: string;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onOpenArchive?: (table: TableName) => void;
}

export const WillsView: React.FC<WillsViewProps> = ({
  wills,
  archivedCount = 0,
  memberFilter,
  searchQuery,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const q = searchQuery.trim().toLowerCase();

  const filtered = wills.filter((w) => {
    if (!matchesPrimaryPerson(w.testator, memberFilter)) return false;
    if (q) {
      const hay = `${w.testator} ${w.primary_bequest} ${w.immovable_assets} ${w.flagged_issues} ${w.full_text}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Family Wills &amp; Estate Directives</h3>
          <p className="text-xs text-slate-500">
            Structured bequest summaries, executors, legal audit flags, and verbatim will text
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {archivedCount > 0 && onOpenArchive && (
            <button
              type="button"
              onClick={() => onOpenArchive('Wills')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              Archive ({archivedCount})
            </button>
          )}
          <button
            onClick={() => onAdd('Wills', { execution_status: 'Unsigned Draft (.doc)' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Will Record
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {filtered.map((w) => {
          const isExpanded = expandedId === w._id;
          return (
            <div key={w._id} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3 bg-slate-50/60">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                    <ScrollText className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900">{w.testator}</h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                        {w.execution_status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Dated {formatDate(w.will_date)} · Age stated: {w.age_stated || '—'} · Residence: {w.residence}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onEdit('Wills', w)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:border-indigo-400 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Will
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {w.flagged_issues && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <div>
                      <div className="font-bold text-rose-900 mb-0.5">Drafting &amp; Legal Audit Flags</div>
                      <p className="leading-relaxed">{w.flagged_issues}</p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Building className="w-3.5 h-3.5 text-indigo-600" /> Primary Bequest
                    </div>
                    <p className="text-slate-600 leading-relaxed">{w.primary_bequest}</p>
                    <div className="pt-1 text-[11px] text-slate-500">
                      <strong>Immovable:</strong> {w.immovable_assets}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5 text-emerald-600" /> Fallback Chain &amp; Executors
                    </div>
                    <p className="text-slate-600 leading-relaxed">{w.fallback_chain}</p>
                    <div className="pt-1 text-[11px] text-slate-500">
                      <strong>Executors:</strong> {w.executors}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <strong>Family listed:</strong> {w.family_listed}
                  </span>
                </div>

                {/* Expandable Full Text */}
                {w.full_text && (
                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : w._id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      {isExpanded ? 'Hide Verbatim Will Text' : 'Read Full Verbatim Will Text'}
                    </button>
                    {isExpanded && (
                      <pre className="mt-3 p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
                        {w.full_text}
                      </pre>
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
