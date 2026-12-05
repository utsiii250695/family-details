import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  FileScan,
  Upload,
  FileText,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  RotateCcw,
  UserPlus,
  Save,
} from 'lucide-react';
import { TABLE_SCHEMAS, TableName } from '../types/vault';
import type { MemberFormPayload } from './AddMemberModal';
import {
  ParsedExtractionResult,
  ScanTarget,
  parseExtractedDocumentText,
} from '../utils/documentParser';
import {
  DocumentExtractionOutput,
  ExtractionProgress,
  GEMINI_KEY_STORAGE,
  PdfPasswordRequiredError,
  extractDataFromFile,
} from '../services/documentExtractor';

interface DocumentScannerModalProps {
  isOpen: boolean;
  /** Optional locked/initial target (e.g. when opened from AddMemberModal or RecordModal) */
  initialTarget?: ScanTarget | 'auto';
  /** Called when user wants to open the pre-filled RecordModal for a table */
  onApplyToTable: (table: TableName, fields: Record<string, string | number>) => void;
  /** Called when user wants to open/pre-fill AddMemberModal */
  onApplyToMember: (prefill: Partial<MemberFormPayload>) => void;
  /** Optional direct save to table */
  onDirectSaveToTable?: (table: TableName, fields: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
}

const TARGET_OPTIONS: { value: ScanTarget | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Auto-Detect Document Type (Recommended)' },
  { value: 'Family_Member', label: 'Family Member Profile (Name, DOB, DOD, Addresses, IDs)' },
  { value: 'Documents', label: 'Identity Document / Card (PAN, Aadhaar, Passport, DL, Death Cert)' },
  { value: 'Life_Insurance', label: 'Life Insurance Policy' },
  { value: 'Mediclaim', label: 'Mediclaim / Health Insurance' },
  { value: 'Fixed_Deposits', label: 'Fixed Deposit Receipt' },
  { value: 'Bank_Accounts', label: 'Bank / PPF / Demat / EPF Account' },
  { value: 'Medical', label: 'Medical Record / Prescription / Blood Group' },
  { value: 'Lockers_Utilities', label: 'Bank Locker / Utility Bill' },
  { value: 'Contacts', label: 'Contact / Visiting Card' },
  { value: 'Wills', label: 'Will / Estate Document' },
];

const MEMBER_FIELD_LABELS: Record<string, string> = {
  fullName: 'Full Name',
  shortName: 'Short Name',
  dob: 'Date of Birth',
  dateOfDeath: 'Date of Death',
  lifeStatus: 'Member Status',
  bloodGroup: 'Blood Group',
  phone: 'Mobile Number',
  email: 'Email Address',
  residentialAddress: 'Residential Address',
  officeAddress: 'Office Address',
  pan: 'PAN Number',
  aadhaar: 'Aadhaar Number',
  passportNo: 'Passport Number',
  dlNo: 'Driving License No.',
};

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  isOpen,
  initialTarget = 'auto',
  onApplyToTable,
  onApplyToMember,
  onDirectSaveToTable,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedTarget, setSelectedTarget] = useState<ScanTarget | 'auto'>(initialTarget);
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [error, setError] = useState('');

  // Password-protected PDF state
  const [needsPdfPassword, setNeedsPdfPassword] = useState(false);
  const [pdfPassword, setPdfPassword] = useState('');

  // Optional Gemini Vision API key (local-only in user's browser)
  const [showAiOptions, setShowAiOptions] = useState(false);
  const [useAiVision, setUseAiVision] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState(
    () => localStorage.getItem(GEMINI_KEY_STORAGE) || ''
  );

  // Extraction result & editable fields
  const [output, setOutput] = useState<DocumentExtractionOutput | null>(null);
  const [activeResultTarget, setActiveResultTarget] = useState<ScanTarget>('Documents');
  const [editableFields, setEditableFields] = useState<Record<string, string>>({});
  const [showRawText, setShowRawText] = useState(false);
  const [savingDirect, setSavingDirect] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedTarget(initialTarget);
  }, [isOpen, initialTarget]);

  // Cleanup preview blob URLs when unmounting or replacing output
  useEffect(() => {
    const url = output?.previewUrl;
    return () => {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, [output?.previewUrl]);

  if (!isOpen) return null;

  const hydrateEditableFields = (parsed: ParsedExtractionResult) => {
    setActiveResultTarget(parsed.target);
    const next: Record<string, string> = {};
    if (parsed.target === 'Family_Member') {
      Object.keys(MEMBER_FIELD_LABELS).forEach((k) => {
        const v = parsed.fields[k];
        next[k] = v !== undefined && v !== null ? String(v) : '';
      });
    } else {
      const schema = TABLE_SCHEMAS[parsed.target];
      schema.fields.forEach((f) => {
        const v = parsed.fields[f.key];
        if (v !== undefined && v !== null && String(v) !== '') {
          next[f.key] = String(v);
        } else if (f.required && f.type === 'select' && f.options?.length) {
          next[f.key] = f.options[0];
        } else {
          next[f.key] = '';
        }
      });
    }
    setEditableFields(next);
  };

  const runExtraction = async (targetFile: File, pwd?: string) => {
    setError('');
    setNeedsPdfPassword(false);
    setExtracting(true);
    setProgress({ stage: 'Starting extraction…', percent: 5 });

    if (useAiVision && geminiApiKey.trim()) {
      localStorage.setItem(GEMINI_KEY_STORAGE, geminiApiKey.trim());
    }

    try {
      const res = await extractDataFromFile(targetFile, {
        forcedTarget: selectedTarget,
        pdfPassword: pwd,
        useGeminiVision: useAiVision && Boolean(geminiApiKey.trim()),
        geminiApiKey: geminiApiKey.trim(),
        onProgress: setProgress,
      });
      setOutput(res);
      hydrateEditableFields(res.parsed);
    } catch (err) {
      if (err instanceof PdfPasswordRequiredError) {
        setNeedsPdfPassword(true);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setExtracting(false);
      setProgress(null);
    }
  };

  const handleSelectFile = (chosen: File) => {
    setFile(chosen);
    setOutput(null);
    setPdfPassword('');
    void runExtraction(chosen);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleSelectFile(f);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleSelectFile(f);
  };

  const handleSwitchResultTarget = (nextTarget: ScanTarget) => {
    if (!output) return;
    const reparsed = parseExtractedDocumentText(
      output.parsed.rawText,
      nextTarget,
      file?.name || ''
    );
    setOutput({ ...output, parsed: reparsed });
    hydrateEditableFields(reparsed);
  };

  const handleReset = () => {
    setFile(null);
    setOutput(null);
    setEditableFields({});
    setError('');
    setNeedsPdfPassword(false);
    setPdfPassword('');
    setShowRawText(false);
  };

  const buildCleanRecordPayload = (): Record<string, string | number> => {
    if (activeResultTarget === 'Family_Member') {
      return { ...editableFields };
    }
    const schema = TABLE_SCHEMAS[activeResultTarget];
    const clean: Record<string, string | number> = {};
    schema.fields.forEach((f) => {
      const raw = String(editableFields[f.key] ?? '').trim();
      if (!raw) return;
      if (f.type === 'number') {
        const n = Number(raw);
        if (!Number.isNaN(n)) clean[f.key] = n;
      } else {
        clean[f.key] = raw;
      }
    });
    return clean;
  };

  const handleOpenInForm = () => {
    if (activeResultTarget === 'Family_Member') {
      const dod = editableFields.dateOfDeath || '';
      onApplyToMember({
        fullName: editableFields.fullName || '',
        shortName: editableFields.shortName || '',
        dob: editableFields.dob || '',
        dateOfDeath: dod,
        dateOfPassing: dod,
        lifeStatus: dod ? 'Deceased' : (editableFields.lifeStatus as 'Living' | 'Deceased') || 'Living',
        bloodGroup: editableFields.bloodGroup || '',
        phone: editableFields.phone || '',
        email: editableFields.email || '',
        residentialAddress: editableFields.residentialAddress || '',
        officeAddress: editableFields.officeAddress || '',
        pan: editableFields.pan || '',
        aadhaar: editableFields.aadhaar || '',
        passportNo: editableFields.passportNo || '',
        dlNo: editableFields.dlNo || '',
      });
      onClose();
      return;
    }

    onApplyToTable(activeResultTarget, buildCleanRecordPayload());
    onClose();
  };

  const handleDirectSave = async () => {
    if (!onDirectSaveToTable || activeResultTarget === 'Family_Member') return;
    const schema = TABLE_SCHEMAS[activeResultTarget];
    for (const f of schema.fields) {
      if (f.required && !String(editableFields[f.key] || '').trim()) {
        setError(`"${f.label}" is required before saving directly. Fill it in below or click "Open in Full Form".`);
        return;
      }
    }
    setSavingDirect(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {};
      schema.fields.forEach((f) => {
        const raw = editableFields[f.key] ?? '';
        payload[f.key] = f.type === 'number' ? (raw === '' ? '' : Number(raw)) : raw;
      });
      await onDirectSaveToTable(activeResultTarget, payload);
      handleReset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingDirect(false);
    }
  };

  const engineLabel = (eng: DocumentExtractionOutput['engine']) => {
    switch (eng) {
      case 'pdf-text':
        return 'PDF Text Reader (On-Device)';
      case 'pdf-ocr':
        return 'Scanned PDF OCR (On-Device)';
      case 'image-ocr':
        return 'Image OCR (On-Device)';
      case 'gemini-vision':
        return 'Gemini AI Vision';
    }
  };

  const fieldsToDisplay =
    activeResultTarget === 'Family_Member'
      ? Object.entries(MEMBER_FIELD_LABELS).map(([key, label]) => ({
          key,
          label,
          type: key === 'dob' || key === 'dateOfDeath'
            ? 'date'
            : key === 'residentialAddress' || key === 'officeAddress'
            ? 'textarea'
            : 'text',
          required: key === 'fullName',
        }))
      : TABLE_SCHEMAS[activeResultTarget].fields.filter((f) => !f.key.startsWith('monthly_'));

  const hasMemberExtras =
    activeResultTarget !== 'Family_Member' &&
    output?.parsed.memberPrefill &&
    Boolean(
      output.parsed.memberPrefill.residentialAddress ||
        output.parsed.memberPrefill.officeAddress ||
        output.parsed.memberPrefill.dateOfDeath ||
        output.parsed.memberPrefill.dob
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-5">
      <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
              <FileScan className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">Fetch Data from PDF / JPG</h2>
              <p className="text-xs text-slate-300 truncate">
                Auto-extract Aadhaar, PAN, Passport, DL, Death Cert, Policies, FDs, Bank Statements &amp; Addresses
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Upload / Dropzone state */}
          {!output && (
            <>
              {/* Target selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Destination Section
                  </label>
                  <select
                    value={selectedTarget}
                    onChange={(e) => setSelectedTarget(e.target.value as ScanTarget | 'auto')}
                    className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {TARGET_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Optional Gemini Vision toggle */}
                <div className="flex justify-start sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAiOptions((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    {useAiVision && geminiApiKey.trim() ? 'AI Vision: ON' : 'Optional: AI Vision Mode'}
                    {showAiOptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {showAiOptions && (
                <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-semibold text-indigo-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useAiVision}
                        onChange={(e) => setUseAiVision(e.target.checked)}
                        className="rounded border-indigo-300 text-indigo-600"
                      />
                      Enable Gemini AI Vision for handwritten / complex scans
                    </label>
                    <span className="text-[10px] font-semibold text-indigo-700 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                      Optional · Local Key Only
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-900/80">
                    Leave unchecked for <strong>100% private offline on-device extraction</strong> (PDF.js + Tesseract OCR). If you have a Gemini API key, paste it below — it is stored only in this browser&apos;s local storage.
                  </p>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => {
                      setGeminiApiKey(e.target.value);
                      if (!e.target.value.trim()) {
                        localStorage.removeItem(GEMINI_KEY_STORAGE);
                      } else {
                        localStorage.setItem(GEMINI_KEY_STORAGE, e.target.value.trim());
                      }
                    }}
                    placeholder="Paste Gemini API Key (optional, saved locally in browser)"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-indigo-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {/* Dropzone */}
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/jpeg,image/jpg,image/png,image/webp,image/*"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => !extracting && fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all cursor-pointer ${
                  dragActive
                    ? 'border-indigo-500 bg-indigo-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
                }`}
              >
                {extracting ? (
                  <div className="space-y-3 max-w-md mx-auto">
                    <Loader2 className="w-10 h-10 text-indigo-600 animate-spin mx-auto" />
                    <div className="text-sm font-bold text-slate-900">
                      {progress?.stage || 'Extracting data…'}
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${progress?.percent ?? 15}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {file?.name} · Running locally in your browser
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="inline-flex items-center justify-center gap-2">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                        <FileText className="w-6 h-6" />
                      </div>
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        Drop a PDF or JPG / PNG here, or click to browse
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Works on digital PDFs, scanned PDFs, and mobile camera JPG photos (Aadhaar, PAN, Passport, DL, Death Certificate, LIC/Insurance, FD Receipts, Bank Statements &amp; Bills)
                      </p>
                    </div>
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-xs">
                        <Upload className="w-4 h-4" />
                        Choose PDF or JPG File
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Password-protected PDF unlock prompt */}
              {needsPdfPassword && file && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Password-Protected PDF ({file.name})</div>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        e-Aadhaar, e-PAN, and bank/policy PDFs often require a password (e.g. first 4 letters of name + birth year).
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      value={pdfPassword}
                      onChange={(e) => setPdfPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && pdfPassword) {
                          e.preventDefault();
                          void runExtraction(file, pdfPassword);
                        }
                      }}
                      placeholder="Enter PDF password…"
                      autoFocus
                      className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={!pdfPassword || extracting}
                      onClick={() => void runExtraction(file, pdfPassword)}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      Unlock &amp; Extract
                    </button>
                  </div>
                </div>
              )}

              {error && !needsPdfPassword && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}

          {/* Review Extracted Fields State */}
          {output && (
            <div className="space-y-4">
              {/* Top Result Summary Bar */}
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-950 flex flex-wrap items-center gap-2">
                      <span>Detected: {output.parsed.detectedLabel}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-emerald-800 border border-emerald-200">
                        {engineLabel(output.engine)}
                      </span>
                      {output.pageCount > 1 && (
                        <span className="text-[11px] font-normal text-emerald-800">
                          ({output.pageCount} pages)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-emerald-800 truncate">
                      Source: {file?.name} · Review or tweak any field below before saving to Google Sheet.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 hover:border-indigo-400 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Scan Another File
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {error}
                </div>
              )}

              {/* Switch destination table without re-running OCR */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-600">Save Into:</span>
                  <select
                    value={activeResultTarget}
                    onChange={(e) => handleSwitchResultTarget(e.target.value as ScanTarget)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {TARGET_OPTIONS.filter((o) => o.value !== 'auto').map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {hasMemberExtras && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyToMember(output.parsed.memberPrefill);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Use Address / DOB / DOD in Member Profile
                  </button>
                )}
              </div>

              {/* Side-by-side Preview & Editable Fields */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Preview & Raw Text */}
                <div className="lg:col-span-5 space-y-3">
                  {output.previewUrl ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-hidden">
                      <img
                        src={output.previewUrl}
                        alt="Document preview"
                        className="w-full max-h-72 object-contain bg-white"
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      <FileText className="w-8 h-8 text-slate-400 mx-auto mb-1.5" />
                      {file?.name}
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowRawText((v) => !v)}
                      className="w-full px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between cursor-pointer"
                    >
                      <span>Raw Extracted Text ({output.parsed.rawText.length} chars)</span>
                      {showRawText ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    {showRawText && (
                      <pre className="p-3 bg-slate-900 text-slate-100 text-[11px] font-mono whitespace-pre-wrap max-h-56 overflow-y-auto">
                        {output.parsed.rawText || '(No text extracted — try a clearer image or enable AI Vision Mode.)'}
                      </pre>
                    )}
                  </div>
                </div>

                {/* Right: Editable Extracted Fields */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Extracted Fields (Editable)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                    {fieldsToDisplay.map((f) => {
                      const val = editableFields[f.key] ?? '';
                      const isWide =
                        f.type === 'textarea' ||
                        f.key === 'extra_details' ||
                        f.key === 'notes' ||
                        f.key === 'residentialAddress' ||
                        f.key === 'officeAddress';
                      return (
                        <div key={f.key} className={isWide ? 'sm:col-span-2' : ''}>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            {f.label}
                            {f.required && <span className="text-rose-500 ml-0.5">*</span>}
                          </label>
                          {f.type === 'textarea' ? (
                            <textarea
                              rows={2}
                              value={val}
                              onChange={(e) =>
                                setEditableFields((prev) => ({ ...prev, [f.key]: e.target.value }))
                              }
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                val ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50 border-slate-300'
                              }`}
                            />
                          ) : (
                            <input
                              type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                              step={f.type === 'number' ? 'any' : undefined}
                              value={val}
                              onChange={(e) =>
                                setEditableFields((prev) => ({ ...prev, [f.key]: e.target.value }))
                              }
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                val ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50 border-slate-300'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Supports PDF (digital &amp; scanned), JPG, PNG, WEBP · Encrypted PDFs supported
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
            >
              Close
            </button>
            {output && (
              <>
                {activeResultTarget !== 'Family_Member' && onDirectSaveToTable && (
                  <button
                    type="button"
                    disabled={savingDirect}
                    onClick={handleDirectSave}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    {savingDirect ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Directly to Sheet
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenInForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {activeResultTarget === 'Family_Member' ? 'Open in Member Form' : 'Open in Full Form'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
