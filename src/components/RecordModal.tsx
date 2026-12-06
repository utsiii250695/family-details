import React, { useEffect, useState } from 'react';
import { X, Save, Trash2, Loader2, Sparkles, FileScan, Archive, RotateCcw } from 'lucide-react';
import { BaseRecord, TABLE_SCHEMAS, TableName } from '../types/vault';
import { MONTHS, toNum } from '../utils/formatters';
import { isRecordArchived } from '../utils/archiveUtils';

interface RecordModalProps {
  isOpen: boolean;
  table: TableName;
  record: BaseRecord | null; // null = Add mode
  initialDefaults?: Record<string, string | number>;
  memberSuggestions?: string[];
  onClose: () => void;
  onSave: (table: TableName, values: Record<string, unknown>, existingId?: string) => Promise<void>;
  onDelete?: (table: TableName, id: string) => Promise<void>;
  onArchiveToggle?: (table: TableName, record: BaseRecord, currentlyArchived: boolean) => Promise<void>;
  onScanForTable?: (table: TableName, currentValues: Record<string, string>) => void;
}

const MEMBER_FIELD_KEYS = new Set(['member', 'holder', 'nominee', 'holders', 'owners', 'society_nominee', 'testator', 'first_nominee', 'second_nominee']);

export const RecordModal: React.FC<RecordModalProps> = ({
  isOpen,
  table,
  record,
  initialDefaults,
  memberSuggestions = [],
  onClose,
  onSave,
  onDelete,
  onArchiveToggle,
  onScanForTable,
}) => {
  const schema = TABLE_SCHEMAS[table];
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const recordIsArchived = Boolean(record && isRecordArchived(table, record));

  useEffect(() => {
    if (!isOpen) return;
    const init: Record<string, string> = {};
    schema.fields.forEach((f) => {
      if (initialDefaults && initialDefaults[f.key] !== undefined && String(initialDefaults[f.key]) !== '') {
        init[f.key] = String(initialDefaults[f.key]);
      } else if (record && record[f.key] !== undefined && record[f.key] !== null) {
        init[f.key] = String(record[f.key]);
      } else if (initialDefaults && initialDefaults[f.key] !== undefined) {
        init[f.key] = String(initialDefaults[f.key]);
      } else if (f.type === 'select' && f.options && f.options.length > 0 && f.required) {
        init[f.key] = f.options[0];
      } else {
        init[f.key] = '';
      }
    });
    setFormValues(init);
    setError('');
    setConfirmDelete(false);
  }, [isOpen, table, record, initialDefaults, schema]);

  if (!isOpen) return null;

  const handleChange = (key: string, val: string) => {
    setFormValues((prev) => ({ ...prev, [key]: val }));
  };

  // Helper: Auto-fill monthly_jan..monthly_dec for Life_Insurance based on premium_amount, payment_frequency, payment_months
  const autoFillMonthlySchedule = () => {
    const prem = toNum(formValues.premium_amount);
    const freq = (formValues.payment_frequency || '').toLowerCase();
    const monthsStr = (formValues.payment_months || '').toLowerCase();
    const updated: Record<string, string> = { ...formValues };
    MONTHS.forEach((m) => {
      updated[m.key] = '0';
    });
    if (freq === 'monthly') {
      const perMonth = Math.round((prem / 12) * 100) / 100;
      MONTHS.forEach((m) => {
        updated[m.key] = String(perMonth);
      });
    } else if (freq !== 'paid-up' && freq !== 'single pay') {
      MONTHS.forEach((m) => {
        if (monthsStr.includes(m.short.toLowerCase())) {
          updated[m.key] = String(prem);
        }
      });
    }
    setFormValues(updated);
  };

  // Helper: Auto-calculate FD interest_earned
  const autoCalcFDInterest = () => {
    const p = toNum(formValues.principal);
    const m = toNum(formValues.maturity_amount);
    const r = toNum(formValues.interest_rate);
    setFormValues((prev) => ({
      ...prev,
      interest_earned: m > p ? String(Math.round((m - p) * 100) / 100) : prev.interest_earned,
      annual_interest: p > 0 && r > 0 ? String(Math.round((p * r) / 100)) : prev.annual_interest,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    for (const f of schema.fields) {
      if (f.required && !String(formValues[f.key] ?? '').trim()) {
        setError(`"${f.label}" is required.`);
        return;
      }
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      schema.fields.forEach((f) => {
        const raw = formValues[f.key] ?? '';
        if (f.type === 'number') {
          payload[f.key] = raw === '' ? '' : Number(raw);
        } else {
          payload[f.key] = raw;
        }
      });
      await onSave(table, payload, record?._id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!record?._id || !onDelete) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(table, record._id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!record?._id || !onArchiveToggle) return;
    setArchiving(true);
    setError('');
    try {
      await onArchiveToggle(table, record, recordIsArchived);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-6">
      <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">
              {record ? `Edit ${schema.singular}` : `Add New ${schema.singular}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Synced directly to sheet tab <span className="font-mono font-semibold text-indigo-700">{table}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onScanForTable && (
              <button
                type="button"
                onClick={() => onScanForTable(table, formValues)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
                title="Auto-fill this form from a PDF or JPG document"
              >
                <FileScan className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Fetch from PDF / JPG</span>
                <span className="sm:hidden">Scan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {table === 'Life_Insurance' && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800">
              <span>Fill Premium, Frequency &amp; Due Month(s), then click to populate Jan–Dec schedule:</span>
              <button
                type="button"
                onClick={autoFillMonthlySchedule}
                className="ml-3 shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-Fill Months
              </button>
            </div>
          )}

          {table === 'Fixed_Deposits' && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800">
              <span>Auto-compute Total Interest &amp; Annual Interest from Principal, Maturity &amp; Rate:</span>
              <button
                type="button"
                onClick={autoCalcFDInterest}
                className="ml-3 shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Calculate Interest
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {memberSuggestions.length > 0 && (
              <datalist id="vault-member-suggestions">
                {memberSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            )}
            {schema.fields.map((field) => {
              const isMonthly = field.key.startsWith('monthly_');
              const useMemberList = field.type === 'text' && MEMBER_FIELD_KEYS.has(field.key) && memberSuggestions.length > 0;
              return (
                <div
                  key={field.key}
                  className={field.fullWidth ? 'sm:col-span-2' : isMonthly ? 'sm:col-span-1' : ''}
                >
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {field.label}
                    {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                  </label>

                  {field.type === 'select' ? (
                    <select
                      value={formValues[field.key] ?? ''}
                      onChange={(e) => handleChange(field.key, e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Select…</option>
                      {field.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {formValues[field.key] &&
                        field.options &&
                        !field.options.includes(formValues[field.key]) && (
                          <option value={formValues[field.key]}>{formValues[field.key]}</option>
                        )}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={field.key === 'full_text' ? 8 : 3}
                      value={formValues[field.key] ?? ''}
                      onChange={(e) => handleChange(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  ) : (
                    <input
                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                      step={field.type === 'number' ? 'any' : undefined}
                      list={useMemberList ? 'vault-member-suggestions' : undefined}
                      value={formValues[field.key] ?? ''}
                      onChange={(e) => handleChange(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 mt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {record && onArchiveToggle && (
                <button
                  type="button"
                  disabled={archiving || saving || deleting}
                  onClick={handleArchiveToggle}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 ${
                    recordIsArchived
                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                      : 'text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200'
                  }`}
                >
                  {archiving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : recordIsArchived ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <Archive className="w-3.5 h-3.5" />
                  )}
                  {recordIsArchived ? 'Restore to Active' : 'Archive'}
                </button>
              )}
              {record && onDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-rose-700">Delete permanently?</span>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDelete}
                      className="px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 cursor-pointer"
                    >
                      {deleting ? 'Deleting…' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Record
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-sm transition-all cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {record ? 'Save Changes' : 'Add to Sheet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
