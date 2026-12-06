import React, { useMemo, useState } from 'react';
import { Plus, Pencil, CheckCircle2, RotateCcw, ArrowRight } from 'lucide-react';
import { AlertRecord, BaseRecord, TableName } from '../../types/vault';
import { NavTab } from '../Sidebar';

interface AlertsViewProps {
  alerts: AlertRecord[];
  searchQuery: string;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onQuickToggleStatus: (alert: AlertRecord) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

const SECTION_TO_TAB: Record<string, NavTab> = {
  Documents: 'documents',
  Life_Insurance: 'insurance',
  Mediclaim: 'health',
  Fixed_Deposits: 'fds',
  Bank_Accounts: 'banking',
  Properties: 'properties',
  Wills: 'wills',
  Contacts: 'contacts',
  Lockers_Utilities: 'lockers',
};

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  searchQuery,
  onAdd,
  onEdit,
  onQuickToggleStatus,
  onNavigate,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Open' | 'All' | 'Resolved'>('Open');
  const [busyId, setBusyId] = useState<string | null>(null);
  const q = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    const rank: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
    return alerts
      .filter((a) => {
        if (statusFilter === 'Open' && a.status === 'Resolved') return false;
        if (statusFilter === 'Resolved' && a.status !== 'Resolved') return false;
        if (q) {
          const hay = `${a.severity} ${a.category} ${a.title} ${a.description} ${a.resolution_notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
  }, [alerts, statusFilter, q]);

  const handleToggle = async (a: AlertRecord) => {
    setBusyId(a._id);
    try {
      await onQuickToggleStatus(a);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 p-1 bg-slate-200/70 rounded-xl">
          {(['Open', 'All', 'Resolved'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                statusFilter === s ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <button
          onClick={() =>
            onAdd('Alerts', {
              severity: 'Medium',
              status: 'Open',
              created_date: new Date().toISOString().slice(0, 10),
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Action Item
        </button>
      </div>

      <div className="space-y-3">
        {filtered.map((a) => {
          const resolved = a.status === 'Resolved';
          const targetTab = SECTION_TO_TAB[a.related_section];
          return (
            <div
              key={a._id}
              className={`bg-white rounded-2xl p-4 sm:p-5 border shadow-xs transition-all ${
                resolved ? 'border-slate-200/70 opacity-75' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        a.severity === 'High'
                          ? 'bg-rose-100 text-rose-700'
                          : a.severity === 'Medium'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {a.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                      {a.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        resolved ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <h4 className={`text-sm font-bold ${resolved ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                    {a.title}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{a.description}</p>
                  {a.resolution_notes && (
                    <p className="text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg inline-block">
                      <strong>Resolution:</strong> {a.resolution_notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {targetTab && (
                    <button
                      onClick={() => onNavigate(targetTab)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                    >
                      Open {a.related_section.replace('_', ' ')}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    disabled={busyId === a._id}
                    onClick={() => handleToggle(a)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      resolved
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {resolved ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => onEdit('Alerts', a)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-sm text-slate-400">
            No alerts in this view. Everything looks clean!
          </div>
        )}
      </div>
    </div>
  );
};
