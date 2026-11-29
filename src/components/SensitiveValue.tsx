import React, { useState } from 'react';
import { Check, Copy, Eye } from 'lucide-react';
import { maskSensitive } from '../utils/formatters';

interface SensitiveValueProps {
  value: string | number | undefined;
  privacyMode: boolean;
  copyable?: boolean;
  mono?: boolean;
  className?: string;
}

export const SensitiveValue: React.FC<SensitiveValueProps> = ({
  value,
  privacyMode,
  copyable = true,
  mono = true,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const raw = String(value ?? '').trim();
  if (!raw) return <span className="text-slate-400">—</span>;

  const isHidden = privacyMode;
  const display = isHidden ? maskSensitive(raw) : raw;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleRequestUnmask = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('vault-request-unmask'));
  };

  return (
    <span className={`inline-flex items-center gap-1.5 group ${className}`}>
      <span className={`${mono ? 'font-mono text-[13px]' : ''} ${isHidden ? 'tracking-wider text-slate-500' : 'text-slate-800'}`}>
        {display}
      </span>
      {isHidden ? (
        <button
          type="button"
          onClick={handleRequestUnmask}
          title="Enter password to reveal"
          className="p-0.5 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>
      ) : (
        copyable && (
          <button
            type="button"
            onClick={handleCopy}
            title="Copy to clipboard"
            className="p-0.5 text-slate-400 hover:text-indigo-600 opacity-60 group-hover:opacity-100 transition-all cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        )
      )}
    </span>
  );
};
