import React, { useRef, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  KeyRound,
  Link2,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Upload,
  ChevronDown,
  ChevronUp,
  Database,
} from 'lucide-react';
import { VaultData } from '../types/vault';
import { normalizeVaultData } from '../services/vaultApi';

interface LockScreenProps {
  initialApiUrl: string;
  onUnlockLive: (apiUrl: string, password: string) => Promise<void>;
  onUnlockLocal: (data: VaultData, label: string) => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  initialApiUrl,
  onUnlockLive,
  onUnlockLocal,
}) => {
  const [apiUrl, setApiUrl] = useState(initialApiUrl);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showApiField, setShowApiField] = useState(!initialApiUrl);
  const [showGuide, setShowGuide] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!apiUrl.trim()) {
      setShowApiField(true);
      setError('Please enter your Google Apps Script Web App URL (ends with /exec).');
      return;
    }
    if (!password) {
      setError('Please enter your Vault password.');
      return;
    }
    setLoading(true);
    try {
      await onUnlockLive(apiUrl.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg === 'INVALID_PASSWORD' ? 'Incorrect Vault password. Please try again.' : msg);
    } finally {
      setLoading(false);
    }
  };

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        onUnlockLocal(normalizeVaultData(parsed), file.name);
      } catch {
        setError('Invalid JSON file. Please select family-vault-seed.json or an exported vault backup.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-400 mb-4 shadow-lg shadow-indigo-500/10">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Family Vault OS</h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Private Wealth, Insurance, Medical & Estate Command Center
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-5">
            {/* API URL Toggle/Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-indigo-600" />
                  Google Sheet API Endpoint
                </label>
                {initialApiUrl && (
                  <button
                    type="button"
                    onClick={() => setShowApiField((s) => !s)}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    {showApiField ? 'Hide URL' : 'Change URL'}
                  </button>
                )}
              </div>

              {showApiField ? (
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono text-xs"
                  />
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-800">
                  <span className="truncate font-mono">{apiUrl.slice(0, 46)}…</span>
                  <span className="ml-2 shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                    Saved
                  </span>
                </div>
              )}
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                Vault Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter hard-coded Apps Script password"
                  autoFocus
                  className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold rounded-xl shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying & Syncing Sheet…
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Unlock Family Vault
                </>
              )}
            </button>
          </form>

          {/* Setup Guide & Local Preview Mode */}
          <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 space-y-3">
            <button
              type="button"
              onClick={() => setShowGuide((g) => !g)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-indigo-600"
            >
              <span>First time connecting your Google Sheet?</span>
              {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showGuide && (
              <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside bg-white p-3 rounded-xl border border-slate-200">
                <li>Open your private Google Sheet → <strong>Extensions → Apps Script</strong>.</li>
                <li>Paste <code className="px-1 py-0.5 bg-slate-100 rounded">apps-script/Code.gs</code> and set your <code className="px-1 py-0.5 bg-slate-100 rounded">VAULT_PASSWORD</code>.</li>
                <li>Click <strong>Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Access: <em>Anyone</em>).</li>
                <li>Paste the <code className="px-1 py-0.5 bg-slate-100 rounded">/exec</code> URL above & unlock! Then import your local seed JSON in <strong>Sync &amp; Setup</strong>.</li>
              </ol>
            )}

            <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Preview with local JSON file (offline):</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleLocalFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-600 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-indigo-300 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Load Local JSON
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500 mt-5">
          Zero personal data is stored in this web app or GitHub repository. Password is verified server-side by your private Google Apps Script.
        </p>
      </div>
    </div>
  );
};
