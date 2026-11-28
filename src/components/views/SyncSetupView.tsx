import React, { useRef, useState } from 'react';
import {
  Database,
  RefreshCw,
  Upload,
  Download,
  ExternalLink,
  Check,
  Copy,
  Loader2,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { TABLE_SCHEMAS, TableName, VaultData } from '../../types/vault';
import { normalizeVaultData } from '../../services/vaultApi';
import { downloadFile } from '../../utils/formatters';

interface SyncSetupViewProps {
  mode: 'live' | 'local';
  apiUrl: string;
  spreadsheetName: string;
  spreadsheetUrl: string;
  syncedAt: string;
  data: VaultData;
  onRefresh: () => Promise<void>;
  onBulkImport: (incoming: VaultData, replaceExisting: boolean) => Promise<void>;
}

export const SyncSetupView: React.FC<SyncSetupViewProps> = ({
  mode,
  apiUrl,
  spreadsheetName,
  spreadsheetUrl,
  syncedAt,
  data,
  onRefresh,
  onBulkImport,
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [replaceMode, setReplaceMode] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [copiedBookmark, setCopiedBookmark] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const tables = Object.keys(TABLE_SCHEMAS) as TableName[];
  const totalRecords = tables.reduce((s, t) => s + (data[t]?.length || 0), 0);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrMsg('');
    try {
      await onRefresh();
      setStatusMsg('Synced latest data from Google Sheet.');
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg('');
    setStatusMsg('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = normalizeVaultData(JSON.parse(String(reader.result)));
        setImporting(true);
        await onBulkImport(parsed, replaceMode);
        setStatusMsg(
          mode === 'live'
            ? `Successfully imported ${file.name} into all 13 Google Sheet tabs!`
            : `Loaded ${file.name} into local session!`
        );
      } catch (err) {
        setErrMsg(err instanceof Error ? err.message : 'Failed to parse or import JSON file.');
      } finally {
        setImporting(false);
        if (fileRef.current) fileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleExportJSON = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(JSON.stringify(data, null, 2), `family-vault-backup-${stamp}.json`, 'application/json');
  };

  const handleCopyBookmark = () => {
    const shareUrl = window.location.origin + window.location.pathname;
    navigator.clipboard.writeText(shareUrl);
    setCopiedBookmark(true);
    setTimeout(() => setCopiedBookmark(false), 2000);
  };

  return (
    <div className="space-y-6">
      {totalRecords === 0 && (
        <div className="p-5 rounded-2xl bg-indigo-600 text-white shadow-md flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-bold">Your Google Sheet is connected — populate all 246 family records in 1 click!</div>
            <p className="text-xs text-indigo-100">
              Upload your local <code className="px-1.5 py-0.5 bg-white/15 rounded font-mono">family-vault-seed.json</code> once. After that, anyone in your family simply enters the password and all data loads automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-bold shadow-xs cursor-pointer shrink-0"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {importing ? 'Populating Google Sheet…' : 'Upload family-vault-seed.json'}
          </button>
        </div>
      )}

      {/* Connection Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {mode === 'live' ? spreadsheetName || 'Connected Google Sheet' : 'Offline Local Preview Mode'}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    mode === 'live' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {mode === 'live' ? 'Live Sync Active' : 'Local Only'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {totalRecords} total records across 13 structured sheets
                {syncedAt && ` · Last synced: ${new Date(syncedAt).toLocaleString('en-IN')}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'live' && spreadsheetUrl && (
              <a
                href={spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-indigo-400 text-xs font-semibold text-slate-700"
              >
                Open Google Sheet <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {mode === 'live' && (
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            )}
          </div>
        </div>

        {mode === 'live' && apiUrl && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-slate-700">Family Link (share with family — password-only login)</div>
              <div className="text-[11px] text-slate-500 truncate max-w-xl font-mono mt-0.5">
                {window.location.origin + window.location.pathname}
              </div>
            </div>
            <button
              onClick={handleCopyBookmark}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-indigo-400 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {copiedBookmark ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedBookmark ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        )}
      </div>

      {/* Status / Errors */}
      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          {errMsg}
        </div>
      )}

      {/* Import & Backup Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-3">
          <h4 className="text-sm font-bold text-slate-900">One-Click Populate Google Sheet (Seed JSON Import)</h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Upload your local <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">family-vault-seed.json</code> file to automatically create all 13 formatted tabs and populate every reconciled record directly inside your private Google Sheet.
          </p>
          <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={replaceMode}
              onChange={(e) => setReplaceMode(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Replace existing rows in each sheet tab (recommended for initial seed)
          </label>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {importing ? 'Writing All 13 Tabs to Google Sheet…' : 'Upload & Seed JSON to Sheet'}
          </button>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-3">
          <h4 className="text-sm font-bold text-slate-900">Export Full Offline Backup</h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Download a complete snapshot of all 13 tables ({totalRecords} records) as a local JSON file for archival or restoring later. Keep exported backups encrypted or in private local storage.
          </p>
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download Vault Backup (.json)
          </button>
        </div>
      </div>

      {/* Table Row Counts */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
        <h4 className="text-sm font-bold text-slate-900 mb-3">Database Schema &amp; Tab Row Counts</h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {tables.map((t) => (
            <div key={t} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-slate-700 truncate">{t}</span>
              <span className="ml-2 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold">
                {data[t]?.length || 0}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
