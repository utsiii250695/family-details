import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Unlock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  UserPlus,
  Save,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Layers,
  GitMerge,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Cpu,
  Archive,
} from 'lucide-react';
import {
  BaseRecord,
  ContactRecord,
  MedicalRecord,
  TABLE_SCHEMAS,
  TableName,
  VaultData,
} from '../types/vault';
import type { MemberFormPayload } from './AddMemberModal';
import {
  ParsedExtractionResult,
  ScanTarget,
  parseExtractedDocumentText,
} from '../utils/documentParser';
import {
  DocumentExtractionOutput,
  ExtractionProgress,
  PdfPasswordRequiredError,
  extractDataFromFile,
} from '../services/documentExtractor';
import {
  getGeminiAuthMode,
  hasPreconfiguredGeminiKey,
  isGeminiSessionUnlocked,
  lockGeminiSession,
  unlockGeminiWithPassword,
} from '../services/geminiKeyVault';
import { parseMemberMeta, parseMemberOffice } from '../utils/memberMeta';
import { buildArchivedRecordPayload, isRecordArchived } from '../utils/archiveUtils';
import {
  FieldChangeStatus,
  MEMBER_PROFILE_FIELDS,
  MemberSaveMode,
  TableSaveMode,
  computeMemberDiff,
  computeTableRecordDiff,
  detectCommonMemberName,
  extractExistingMemberValues,
  findMatchingMemberContact,
  findMatchingRecords,
  formatRecordSummary,
  getMemberFieldKeyForTable,
  getPreviewColumnsForTable,
  normalizeTablePayload,
  recordBelongsToMember,
} from '../utils/scanMergePreview';

export interface TableFinalisePayload {
  table: TableName;
  mode: TableSaveMode;
  records: Record<string, unknown>[];
  targetRecordId?: string;
  /** Original record being replaced when mode === 'replace_record' */
  replacedOriginalRecord?: BaseRecord | null;
  /** When true (default), replaced records are moved to Archive Data instead of permanently deleted */
  archiveReplaced?: boolean;
  /** Complete final table rows when mode === 'replace_table' (supports full or member-scoped replace) */
  finalTableRows?: Record<string, unknown>[];
  removedCount?: number;
  scopeLabel?: string;
}

export interface MemberFinalisePayload {
  mode: MemberSaveMode;
  memberPayload: MemberFormPayload;
  existingContactId?: string;
  existingBloodId?: string;
}

interface DocumentScannerModalProps {
  isOpen: boolean;
  /** Full vault dataset used for smart matching, Append vs Replace, and Before/After preview */
  vaultData: VaultData;
  /** Optional locked/initial target (e.g. when opened from AddMemberModal or RecordModal) */
  initialTarget?: ScanTarget | 'auto';
  /** Context when launched from an existing RecordModal (add or edit) */
  contextRecord?: {
    table: TableName;
    record: BaseRecord | null;
    currentValues: Record<string, string>;
  };
  /** Context when launched from AddMemberModal (add or edit) */
  contextMember?: {
    contact: ContactRecord | null;
    bloodRecord: MedicalRecord | null;
    prefillShortName?: string;
    currentValues: Partial<MemberFormPayload>;
  };
  /** Verifies the user-entered password before unlocking the pre-configured .env Gemini API key */
  onVerifyPassword: (candidatePassword: string) => Promise<boolean>;
  /** Called when user wants to open the previewed single-record result in RecordModal */
  onApplyToTable: (
    table: TableName,
    fields: Record<string, string | number>,
    targetRecord?: BaseRecord | null
  ) => void;
  /** Called when user wants to open the previewed member result in AddMemberModal */
  onApplyToMember: (
    prefill: Partial<MemberFormPayload>,
    targetContact?: ContactRecord | null,
    targetBlood?: MedicalRecord | null
  ) => void;
  /** Finalises Append / Merge / Replace Record / Full Replace Table directly to Google Sheet */
  onFinaliseTable: (payload: TableFinalisePayload) => Promise<void>;
  /** Finalises New / Merge / Replace Family Member directly to Google Sheet */
  onFinaliseMember: (payload: MemberFinalisePayload) => Promise<void>;
  onClose: () => void;
}

const TARGET_OPTIONS: { value: ScanTarget | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Auto-Detect Document Type (Recommended)' },
  { value: 'Family_Member', label: 'Family Member Profile (Name, DOB, DOD, Addresses, IDs)' },
  { value: 'Documents', label: 'Identity Document / Card (PAN, Aadhaar, Passport, DL, Death Cert)' },
  { value: 'Life_Insurance', label: 'Life Insurance Policy' },
  { value: 'Jeevan_Dhara', label: 'LIC Jeevan Dhara Policy' },
  { value: 'Mediclaim', label: 'Mediclaim / Health Insurance' },
  { value: 'Fixed_Deposits', label: 'Fixed Deposit Receipt / Portfolio' },
  { value: 'Bank_Accounts', label: 'Bank / PPF / Demat / EPF Account' },
  { value: 'Premium_Provisions', label: 'Premium Funding Provision' },
  { value: 'Maturity_Inflows', label: 'Policy Maturity Inflow' },
  { value: 'Medical', label: 'Medical Record / Prescription / Blood Group' },
  { value: 'Lockers_Utilities', label: 'Bank Locker / Utility Bill' },
  { value: 'Properties', label: 'Property / Share Certificate / Index II / BMC Tax (Mumbai)' },
  { value: 'Contacts', label: 'Contact / Visiting Card' },
  { value: 'Wills', label: 'Will / Estate Document' },
  { value: 'Alerts', label: 'Alert / Audit Action Item' },
];

type ModalStep = 'upload' | 'review' | 'preview';

interface MemberOption {
  value: string;
  shortName: string;
  fullName: string;
  label: string;
  contactId?: string;
  isDeceased?: boolean;
}

function applyMemberOptionToRecords(
  target: ScanTarget,
  records: Record<string, string>[],
  memberOpt: MemberOption | null
): Record<string, string>[] {
  if (!memberOpt) return records;

  if (target === 'Family_Member') {
    if (memberOpt.value === 'family') return records;
    return records.map((rec) => ({
      ...rec,
      shortName: memberOpt.shortName || rec.shortName || '',
      fullName: memberOpt.fullName || rec.fullName || '',
    }));
  }

  const fieldKey = getMemberFieldKeyForTable(target);
  if (!fieldKey) return records;

  const valueToApply =
    target === 'Documents' || target === 'Medical'
      ? memberOpt.shortName
      : memberOpt.fullName || memberOpt.shortName;

  if (!valueToApply) return records;
  return records.map((rec) => ({
    ...rec,
    [fieldKey]: valueToApply,
  }));
}

function buildEmptyRecordForTarget(target: ScanTarget): Record<string, string> {
  const next: Record<string, string> = {};
  if (target === 'Family_Member') {
    MEMBER_PROFILE_FIELDS.forEach((f) => {
      next[f.key] = f.key === 'lifeStatus' ? 'Living' : '';
    });
    return next;
  }
  const schema = TABLE_SCHEMAS[target];
  schema.fields.forEach((f) => {
    if (f.required && f.type === 'select' && f.options?.length) {
      next[f.key] = f.options[0];
    } else {
      next[f.key] = '';
    }
  });
  return next;
}

function hydrateRecordsForTarget(
  target: ScanTarget,
  rawRecords: Record<string, string | number>[]
): Record<string, string>[] {
  const source = rawRecords.length > 0 ? rawRecords : [{}];
  return source.map((raw) => {
    const row = buildEmptyRecordForTarget(target);
    if (target === 'Family_Member') {
      MEMBER_PROFILE_FIELDS.forEach((f) => {
        const v = raw[f.key];
        if (v !== undefined && v !== null && String(v) !== '') {
          row[f.key] = String(v);
        }
      });
      if (row.dateOfDeath) row.lifeStatus = 'Deceased';
      return row;
    }
    const schema = TABLE_SCHEMAS[target];
    schema.fields.forEach((f) => {
      const v = raw[f.key];
      if (v !== undefined && v !== null && String(v) !== '') {
        row[f.key] = String(v);
      }
    });
    return row;
  });
}

function statusBadgeStyle(status: FieldChangeStatus): { label: string; cls: string } {
  switch (status) {
    case 'added':
      return { label: 'Added', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    case 'appended':
      return { label: 'Appended', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' };
    case 'replaced':
      return { label: 'Replaced', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    case 'cleared':
      return { label: 'Cleared', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    case 'kept':
      return { label: 'Kept Existing', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    default:
      return { label: 'Unchanged', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
}

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  isOpen,
  vaultData,
  initialTarget = 'auto',
  contextRecord,
  contextMember,
  onVerifyPassword,
  onApplyToTable,
  onApplyToMember,
  onFinaliseTable,
  onFinaliseMember,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<ModalStep>('upload');
  const [selectedTarget, setSelectedTarget] = useState<ScanTarget | 'auto'>(initialTarget);
  const [selectedMemberVal, setSelectedMemberVal] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [error, setError] = useState('');

  // Password-protected PDF state
  const [needsPdfPassword, setNeedsPdfPassword] = useState(false);
  const [pdfPassword, setPdfPassword] = useState('');

  // Pre-configured .env Gemini AI Vision (password-gated)
  const envKeyConfigured = hasPreconfiguredGeminiKey();
  const geminiAuthMode = getGeminiAuthMode();
  const [aiUnlocked, setAiUnlocked] = useState<boolean>(() => isGeminiSessionUnlocked());
  const [useAiVision, setUseAiVision] = useState<boolean>(() => isGeminiSessionUnlocked());
  const [showAiUnlockPrompt, setShowAiUnlockPrompt] = useState(false);
  const [aiPasswordInput, setAiPasswordInput] = useState('');
  const [showAiPwdText, setShowAiPwdText] = useState(false);
  const [aiUnlocking, setAiUnlocking] = useState(false);
  const [aiUnlockError, setAiUnlockError] = useState('');

  // Extraction result & editable multi-record state
  const [output, setOutput] = useState<DocumentExtractionOutput | null>(null);
  const [activeResultTarget, setActiveResultTarget] = useState<ScanTarget>('Documents');
  const [editableRecords, setEditableRecords] = useState<Record<string, string>[]>([]);
  const [activeRecordIdx, setActiveRecordIdx] = useState(0);
  const [showRawText, setShowRawText] = useState(false);

  // Append vs Replace mode state
  const [tableSaveMode, setTableSaveMode] = useState<TableSaveMode>('append_rows');
  const [selectedExistingId, setSelectedExistingId] = useState<string>('');
  const [replaceScope, setReplaceScope] = useState<'all' | 'member'>('all');
  const [memberSaveMode, setMemberSaveMode] = useState<MemberSaveMode>('append_new_member');
  const [selectedMemberContactId, setSelectedMemberContactId] = useState<string>('');

  // Preview step state
  const [showChangedOnly, setShowChangedOnly] = useState(false);
  const [showRemovedRows, setShowRemovedRows] = useState(false);
  const [archiveReplaced, setArchiveReplaced] = useState(true);
  const [confirmFullReplace, setConfirmFullReplace] = useState(false);
  const [saving, setSaving] = useState(false);

  const familyMemberContacts = useMemo<ContactRecord[]>(
    () => vaultData.Contacts.filter((c) => c.category === 'Family Member'),
    [vaultData.Contacts]
  );

  // Build deduplicated list of family members (+ Family / HUF) for the optional member selector
  const memberOptions = useMemo<MemberOption[]>(() => {
    const map = new Map<string, MemberOption>();
    familyMemberContacts.forEach((c) => {
      const { shortName } = parseMemberOffice(c.office_address, c.name);
      const meta = parseMemberMeta(c.residence_address);
      const key = (shortName || c.name || c._id).trim().toLowerCase();
      if (!key) return;
      const fullName = String(c.name || shortName || '').trim();
      const shortClean = String(shortName || fullName.split(/\s+/)[0] || '').trim();
      const isDeceased = meta.lifeStatus === 'Deceased';
      const displayLabel =
        fullName && fullName.toLowerCase() !== shortClean.toLowerCase()
          ? `${shortClean} (${fullName})${isDeceased ? ' · Deceased' : ''}`
          : `${shortClean}${isDeceased ? ' · Deceased' : ''}`;
      map.set(key, {
        value: `contact:${c._id}`,
        shortName: shortClean,
        fullName,
        label: displayLabel,
        contactId: c._id,
        isDeceased,
      });
    });

    const addAutoMember = (raw?: string) => {
      const m = String(raw || '').trim();
      if (!m) return;
      const low = m.toLowerCase();
      if (low === 'family' || low === 'all' || low.includes('huf')) return;
      if (!map.has(low)) {
        map.set(low, {
          value: `name:${m}`,
          shortName: m,
          fullName: m,
          label: m,
          isDeceased: false,
        });
      }
    };

    vaultData.Documents.forEach((d) => addAutoMember(d.member));
    vaultData.Medical.forEach((m) => addAutoMember(m.member));

    const sorted = Array.from(map.values()).sort((a, b) => {
      if (Boolean(a.isDeceased) !== Boolean(b.isDeceased)) {
        return a.isDeceased ? 1 : -1;
      }
      return a.shortName.localeCompare(b.shortName);
    });

    sorted.push({
      value: 'family',
      shortName: 'Family',
      fullName: 'Family',
      label: 'Family / HUF (Shared)',
    });

    return sorted;
  }, [familyMemberContacts, vaultData.Documents, vaultData.Medical]);

  const selectedMemberOption = useMemo<MemberOption | null>(
    () => memberOptions.find((m) => m.value === selectedMemberVal) || null,
    [memberOptions, selectedMemberVal]
  );

  const wasOpenRef = useRef(false);

  // Sync unlock status, initial target & optional member preselection when modal opens
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setSelectedTarget(initialTarget);

    // Auto-preselect member if launched from an existing member/record form
    let initialMemberVal = '';
    if (contextMember?.contact?._id) {
      initialMemberVal = `contact:${contextMember.contact._id}`;
    } else if (contextMember?.prefillShortName) {
      const low = contextMember.prefillShortName.trim().toLowerCase();
      const found = memberOptions.find((m) => m.shortName.toLowerCase() === low);
      if (found) initialMemberVal = found.value;
    } else if (contextRecord) {
      const mKey = getMemberFieldKeyForTable(contextRecord.table);
      const rawVal = mKey ? String(contextRecord.currentValues?.[mKey] ?? '').trim().toLowerCase() : '';
      if (rawVal) {
        const found = memberOptions.find(
          (m) =>
            m.shortName.toLowerCase() === rawVal ||
            m.fullName.toLowerCase() === rawVal ||
            rawVal.startsWith(m.shortName.toLowerCase() + ' ')
        );
        if (found) initialMemberVal = found.value;
      }
    }
    setSelectedMemberVal(initialMemberVal);

    const unlockedNow = isGeminiSessionUnlocked();
    setAiUnlocked(unlockedNow);
    if (!unlockedNow) {
      setUseAiVision(false);
    }
    setAiUnlockError('');
    setAiPasswordInput('');
    setShowAiUnlockPrompt(false);
  }, [isOpen, initialTarget, contextMember, contextRecord, memberOptions]);

  // Cleanup preview blob URLs when unmounting or replacing output
  useEffect(() => {
    const url = output?.previewUrl;
    return () => {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, [output?.previewUrl]);

  // Active (non-archived) rows shown in main tabs vs already-archived rows preserved safely
  const currentTableExistingRows = useMemo<BaseRecord[]>(() => {
    if (activeResultTarget === 'Family_Member') return [];
    return (vaultData[activeResultTarget] || []).filter(
      (r) =>
        !(activeResultTarget === 'Contacts' && r.category === 'Family Member') &&
        !isRecordArchived(activeResultTarget, r)
    );
  }, [activeResultTarget, vaultData]);

  const preservedHiddenTableRows = useMemo<BaseRecord[]>(() => {
    if (activeResultTarget === 'Family_Member') return [];
    return (vaultData[activeResultTarget] || []).filter(
      (r) =>
        (activeResultTarget === 'Contacts' && r.category === 'Family Member') ||
        isRecordArchived(activeResultTarget, r)
    );
  }, [activeResultTarget, vaultData]);

  const primaryEditableRecord = editableRecords[0] || {};
  const activeEditableRecord = editableRecords[activeRecordIdx] || editableRecords[0] || {};

  // Smart matching candidates for the first extracted record
  const matchedCandidates = useMemo(() => {
    if (activeResultTarget === 'Family_Member' || editableRecords.length === 0) return [];
    return findMatchingRecords(activeResultTarget, primaryEditableRecord, currentTableExistingRows);
  }, [activeResultTarget, editableRecords.length, primaryEditableRecord, currentTableExistingRows]);

  const bestTableMatch = matchedCandidates[0] || null;

  const detectedCommonMember = useMemo(() => {
    if (activeResultTarget === 'Family_Member') return '';
    if (selectedMemberOption && selectedMemberOption.value !== 'family') {
      return selectedMemberOption.shortName;
    }
    return detectCommonMemberName(activeResultTarget, editableRecords);
  }, [activeResultTarget, editableRecords, selectedMemberOption]);

  const memberScopedRowsToRemove = useMemo(() => {
    if (activeResultTarget === 'Family_Member' || !detectedCommonMember) return [];
    return currentTableExistingRows.filter((row) =>
      recordBelongsToMember(activeResultTarget, row, detectedCommonMember)
    );
  }, [activeResultTarget, currentTableExistingRows, detectedCommonMember]);

  const selectedExistingRecord = useMemo(() => {
    if (activeResultTarget === 'Family_Member') return null;
    if (contextRecord && contextRecord.table === activeResultTarget && contextRecord.record && !selectedExistingId) {
      return contextRecord.record;
    }
    return currentTableExistingRows.find((r) => r._id === selectedExistingId) || null;
  }, [activeResultTarget, contextRecord, currentTableExistingRows, selectedExistingId]);

  const selectedMemberContact = useMemo(() => {
    if (activeResultTarget !== 'Family_Member') return null;
    return familyMemberContacts.find((c) => c._id === selectedMemberContactId) || null;
  }, [activeResultTarget, familyMemberContacts, selectedMemberContactId]);

  const selectedMemberBloodRecord = useMemo<MedicalRecord | null>(() => {
    if (!selectedMemberContact) return contextMember?.bloodRecord || null;
    const { shortName } = parseMemberOffice(selectedMemberContact.office_address, selectedMemberContact.name);
    if (!shortName) return null;
    return (
      vaultData.Medical.find(
        (m) =>
          m.record_type === 'Blood Group' &&
          String(m.member ?? '').trim().toLowerCase() === shortName.trim().toLowerCase()
      ) || null
    );
  }, [selectedMemberContact, contextMember?.bloodRecord, vaultData.Medical]);

  // Compute before/after diff preview for table single-record update (merge or replace)
  const tableRecordDiff = useMemo(() => {
    if (
      activeResultTarget === 'Family_Member' ||
      (tableSaveMode !== 'merge_record' && tableSaveMode !== 'replace_record')
    ) {
      return null;
    }
    const baseRecord: Record<string, unknown> =
      selectedExistingRecord ||
      (contextRecord && contextRecord.table === activeResultTarget ? contextRecord.currentValues : {});
    return computeTableRecordDiff(
      activeResultTarget,
      baseRecord,
      primaryEditableRecord,
      tableSaveMode === 'merge_record' ? 'merge' : 'replace'
    );
  }, [activeResultTarget, tableSaveMode, selectedExistingRecord, contextRecord, primaryEditableRecord]);

  // Compute before/after diff preview for Family Member update (merge or replace)
  const memberDiff = useMemo(() => {
    if (activeResultTarget !== 'Family_Member' || memberSaveMode === 'append_new_member') {
      return null;
    }
    let existingVals: Record<string, string>;
    if (selectedMemberContact) {
      existingVals = extractExistingMemberValues(
        selectedMemberContact,
        String(selectedMemberBloodRecord?.dosage_or_id ?? '')
      );
    } else if (contextMember) {
      existingVals = {
        ...extractExistingMemberValues(null),
        ...(Object.fromEntries(
          Object.entries(contextMember.currentValues || {}).map(([k, v]) => [k, String(v ?? '')])
        ) as Record<string, string>),
      };
    } else {
      existingVals = extractExistingMemberValues(null);
    }
    return computeMemberDiff(
      existingVals,
      primaryEditableRecord,
      memberSaveMode === 'merge_member' ? 'merge' : 'replace'
    );
  }, [activeResultTarget, memberSaveMode, selectedMemberContact, selectedMemberBloodRecord, contextMember, primaryEditableRecord]);

  // Rows affected in replace_table mode
  const tableReplacePlan = useMemo(() => {
    if (activeResultTarget === 'Family_Member' || tableSaveMode !== 'replace_table') return null;
    const useMemberScope = replaceScope === 'member' && Boolean(detectedCommonMember) && memberScopedRowsToRemove.length > 0;
    const removedRows = useMemberScope ? memberScopedRowsToRemove : currentTableExistingRows;
    const removedIds = new Set(removedRows.map((r) => r._id));
    const keptRows = currentTableExistingRows.filter((r) => !removedIds.has(r._id));
    const incomingNormalized = editableRecords.map((rec) => normalizeTablePayload(activeResultTarget, rec));
    const archivedFromReplaced = archiveReplaced
      ? removedRows.map((r) =>
          buildArchivedRecordPayload(activeResultTarget, r, 'Replaced via PDF')
        )
      : [];
    return {
      useMemberScope,
      scopeLabel: useMemberScope
        ? `${detectedCommonMember}’s active rows in ${activeResultTarget}`
        : `all active rows in ${activeResultTarget}`,
      removedRows,
      keptRows,
      incomingNormalized,
      activeTotalAfter: keptRows.length + incomingNormalized.length,
      finalTableRows: [
        ...preservedHiddenTableRows,
        ...archivedFromReplaced,
        ...keptRows,
        ...incomingNormalized,
      ],
    };
  }, [
    activeResultTarget,
    tableSaveMode,
    replaceScope,
    detectedCommonMember,
    memberScopedRowsToRemove,
    currentTableExistingRows,
    preservedHiddenTableRows,
    archiveReplaced,
    editableRecords,
  ]);

  if (!isOpen) return null;

  const configureDefaultsForExtraction = (
    target: ScanTarget,
    hydratedRaw: Record<string, string>[],
    memberOpt: MemberOption | null = selectedMemberOption
  ) => {
    const hydrated = applyMemberOptionToRecords(target, hydratedRaw, memberOpt);
    setActiveResultTarget(target);
    setEditableRecords(hydrated);
    setActiveRecordIdx(0);
    setConfirmFullReplace(false);
    setShowRemovedRows(false);
    setShowChangedOnly(false);

    if (target === 'Family_Member') {
      const explicitContact = memberOpt?.contactId
        ? familyMemberContacts.find((c) => c._id === memberOpt.contactId) || null
        : null;
      const ctxContact = contextMember?.contact || null;
      const autoMatched =
        explicitContact ||
        ctxContact ||
        findMatchingMemberContact(hydrated[0] || {}, familyMemberContacts);
      if (autoMatched) {
        setSelectedMemberContactId(autoMatched._id);
        setMemberSaveMode('merge_member');
      } else if (contextMember && Object.values(contextMember.currentValues || {}).some((v) => String(v ?? '').trim() !== '')) {
        setSelectedMemberContactId('');
        setMemberSaveMode('merge_member');
      } else {
        setSelectedMemberContactId('');
        setMemberSaveMode('append_new_member');
      }
      return;
    }

    const existingRows = (vaultData[target] || []).filter(
      (r) => !(target === 'Contacts' && r.category === 'Family Member') && !isRecordArchived(target, r)
    );
    const ctxRec = contextRecord && contextRecord.table === target ? contextRecord.record : null;

    if (hydrated.length === 1) {
      if (ctxRec) {
        setSelectedExistingId(ctxRec._id);
        setTableSaveMode('merge_record');
      } else {
        const matches = findMatchingRecords(target, hydrated[0] || {}, existingRows);
        if (matches.length > 0 && matches[0].score >= 80) {
          setSelectedExistingId(matches[0].record._id);
          // Default to Append (safe) unless editing an existing record, while highlighting the match!
          setTableSaveMode('append_rows');
        } else {
          setSelectedExistingId(matches[0]?.record._id || existingRows[0]?._id || '');
          setTableSaveMode('append_rows');
        }
      }
    } else {
      // Multi-record PDF: default to Append rows (user can easily switch to Full Replace!)
      setSelectedExistingId(existingRows[0]?._id || '');
      setTableSaveMode('append_rows');
    }
    setReplaceScope('all');
  };

  const handleUnlockAi = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setAiUnlockError('');
    if (!aiPasswordInput) {
      setAiUnlockError('Please enter the password to unlock Gemini AI Vision.');
      return;
    }
    setAiUnlocking(true);
    try {
      const res = await unlockGeminiWithPassword(aiPasswordInput, onVerifyPassword);
      if (res.ok) {
        setAiUnlocked(true);
        setUseAiVision(true);
        setShowAiUnlockPrompt(false);
        setAiPasswordInput('');
        setShowAiPwdText(false);
      } else {
        setAiUnlockError(res.error || 'Incorrect password. Gemini AI Vision remains locked.');
      }
    } catch (err) {
      setAiUnlockError(err instanceof Error ? err.message : 'Unable to verify password.');
    } finally {
      setAiUnlocking(false);
    }
  };

  const handleLockAi = () => {
    lockGeminiSession();
    setAiUnlocked(false);
    setUseAiVision(false);
    setShowAiUnlockPrompt(false);
    setAiPasswordInput('');
    setAiUnlockError('');
  };

  const handleSelectGeminiEngine = () => {
    if (!envKeyConfigured) return;
    if (aiUnlocked) {
      setUseAiVision(true);
      setShowAiUnlockPrompt(false);
    } else {
      setShowAiUnlockPrompt(true);
      setAiUnlockError('');
    }
  };

  const runExtraction = async (targetFile: File, pwd?: string) => {
    setError('');
    setNeedsPdfPassword(false);
    setExtracting(true);
    setProgress({ stage: 'Starting extraction…', percent: 5 });

    try {
      const memberHintStr = selectedMemberOption
        ? selectedMemberOption.fullName &&
          selectedMemberOption.fullName.toLowerCase() !== selectedMemberOption.shortName.toLowerCase()
          ? `${selectedMemberOption.fullName} (short name: ${selectedMemberOption.shortName})`
          : selectedMemberOption.shortName
        : undefined;

      const res = await extractDataFromFile(targetFile, {
        forcedTarget: selectedTarget,
        memberHint: memberHintStr,
        pdfPassword: pwd,
        useGeminiVision: useAiVision && aiUnlocked,
        onProgress: setProgress,
      });
      setOutput(res);
      const rawRecs =
        res.parsed.records && res.parsed.records.length > 0
          ? res.parsed.records
          : [res.parsed.fields];
      const hydrated = hydrateRecordsForTarget(res.parsed.target, rawRecs);
      configureDefaultsForExtraction(res.parsed.target, hydrated);
      setStep('review');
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
    setError('');
    if (nextTarget === 'Family_Member' && output.parsed.memberPrefill) {
      const pre = output.parsed.memberPrefill;
      const memberFields: Record<string, string | number> = {
        fullName: pre.fullName || '',
        shortName: pre.shortName || '',
        relationship: pre.relationship || '',
        dob: pre.dob || '',
        dateOfDeath: pre.dateOfDeath || pre.dateOfPassing || '',
        lifeStatus: pre.dateOfDeath || pre.dateOfPassing ? 'Deceased' : pre.lifeStatus || 'Living',
        bloodGroup: pre.bloodGroup || '',
        phone: pre.phone || '',
        email: pre.email || '',
        residentialAddress: pre.residentialAddress || '',
        officeAddress: pre.officeAddress || '',
        notes: pre.notes || '',
        pan: pre.pan || '',
        aadhaar: pre.aadhaar || '',
        passportNo: pre.passportNo || '',
        dlNo: pre.dlNo || '',
      };
      const hydrated = hydrateRecordsForTarget('Family_Member', [memberFields]);
      configureDefaultsForExtraction('Family_Member', hydrated);
      return;
    }

    const reparsed: ParsedExtractionResult = parseExtractedDocumentText(
      output.parsed.rawText,
      nextTarget,
      file?.name || ''
    );
    setOutput({ ...output, parsed: reparsed });
    const hydrated = hydrateRecordsForTarget(nextTarget, reparsed.records || [reparsed.fields]);
    configureDefaultsForExtraction(nextTarget, hydrated);
  };

  const handleChangeSelectedMemberInReview = (nextVal: string) => {
    setSelectedMemberVal(nextVal);
    const nextOpt = memberOptions.find((m) => m.value === nextVal) || null;
    if (!nextOpt) return;
    setEditableRecords((prev) => applyMemberOptionToRecords(activeResultTarget, prev, nextOpt));
    if (activeResultTarget === 'Family_Member' && nextOpt.contactId) {
      setSelectedMemberContactId(nextOpt.contactId);
      if (memberSaveMode === 'append_new_member') {
        setMemberSaveMode('merge_member');
      }
    }
  };

  const handleReset = () => {
    setStep('upload');
    setFile(null);
    setOutput(null);
    setEditableRecords([]);
    setActiveRecordIdx(0);
    setError('');
    setNeedsPdfPassword(false);
    setPdfPassword('');
    setShowRawText(false);
    setConfirmFullReplace(false);
  };

  const updateFieldInActiveRecord = (key: string, value: string) => {
    setEditableRecords((prev) =>
      prev.map((row, idx) => {
        if (idx !== activeRecordIdx) return row;
        const next = { ...row, [key]: value };
        if (activeResultTarget === 'Family_Member' && key === 'dateOfDeath' && value.trim()) {
          next.lifeStatus = 'Deceased';
        }
        return next;
      })
    );
  };

  const handleAddExtractedRow = () => {
    if (activeResultTarget === 'Family_Member') return;
    const nextIdx = editableRecords.length;
    const newRow = applyMemberOptionToRecords(
      activeResultTarget,
      [buildEmptyRecordForTarget(activeResultTarget)],
      selectedMemberOption
    )[0];
    setEditableRecords((prev) => [...prev, newRow]);
    setActiveRecordIdx(nextIdx);
    if (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') {
      setTableSaveMode('append_rows');
    }
  };

  const handleRemoveExtractedRow = (idxToRemove: number) => {
    if (editableRecords.length <= 1) return;
    setEditableRecords((prev) => prev.filter((_, idx) => idx !== idxToRemove));
    setActiveRecordIdx((prev) => Math.max(0, prev >= idxToRemove ? prev - 1 : prev));
  };

  const validateBeforePreview = (): boolean => {
    setError('');
    if (editableRecords.length === 0) {
      setError('No extracted records to save.');
      return false;
    }

    if (activeResultTarget === 'Family_Member') {
      if (
        (memberSaveMode === 'merge_member' || memberSaveMode === 'replace_member') &&
        !selectedMemberContact &&
        !contextMember
      ) {
        setError('Please select an existing Family Member to update, or choose "Add as New Family Member".');
        return false;
      }
      const effectiveFullName =
        memberSaveMode === 'append_new_member'
          ? (primaryEditableRecord.fullName || '').trim()
          : (memberDiff?.finalValues.fullName || primaryEditableRecord.fullName || '').trim();
      if (!effectiveFullName) {
        setError('Full Name is required before previewing and saving.');
        return false;
      }
      return true;
    }

    if (
      (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') &&
      !selectedExistingRecord &&
      !(contextRecord && contextRecord.table === activeResultTarget)
    ) {
      setError('Please select an existing record to update/replace, or switch to Append.');
      return false;
    }

    // Validate required fields on the resulting payload(s)
    const schema = TABLE_SCHEMAS[activeResultTarget];
    if (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') {
      const checkVals = tableRecordDiff?.finalStringValues || primaryEditableRecord;
      for (const f of schema.fields) {
        if (f.required && !String(checkVals[f.key] ?? '').trim()) {
          setError(
            `"${f.label}" is required in the resulting record. Fill it in above before previewing.`
          );
          return false;
        }
      }
    } else {
      for (let i = 0; i < editableRecords.length; i++) {
        const rec = editableRecords[i];
        for (const f of schema.fields) {
          if (f.required && !String(rec[f.key] ?? '').trim()) {
            setActiveRecordIdx(i);
            setError(
              `Record #${i + 1}: "${f.label}" is required before previewing. Fill it in above.`
            );
            return false;
          }
        }
      }
    }

    return true;
  };

  const handleProceedToPreview = () => {
    if (!validateBeforePreview()) return;
    setConfirmFullReplace(false);
    setShowRemovedRows(false);
    setStep('preview');
  };

  const buildMemberPayloadFromValues = (vals: Record<string, string>): MemberFormPayload => {
    const dod = (vals.dateOfDeath || '').trim();
    const fullName = (vals.fullName || '').trim();
    const shortName = (vals.shortName || '').trim() || fullName.split(/\s+/)[0] || '';
    return {
      fullName,
      shortName,
      relationship: (vals.relationship || '').trim(),
      dob: (vals.dob || '').trim(),
      dateOfDeath: dod,
      dateOfPassing: dod,
      lifeStatus: dod ? 'Deceased' : ((vals.lifeStatus as 'Living' | 'Deceased') || 'Living'),
      bloodGroup: (vals.bloodGroup || '').trim(),
      phone: (vals.phone || '').trim(),
      email: (vals.email || '').trim(),
      residentialAddress: (vals.residentialAddress || '').trim(),
      officeAddress: (vals.officeAddress || '').trim(),
      notes: (vals.notes || '').trim(),
      pan: (vals.pan || '').trim().toUpperCase(),
      aadhaar: (vals.aadhaar || '').trim(),
      passportNo: (vals.passportNo || '').trim().toUpperCase(),
      dlNo: (vals.dlNo || '').trim().toUpperCase(),
    };
  };

  const handleLoadIntoFullForm = () => {
    if (activeResultTarget === 'Family_Member') {
      const vals =
        memberSaveMode === 'append_new_member'
          ? primaryEditableRecord
          : memberDiff?.finalValues || primaryEditableRecord;
      onApplyToMember(
        buildMemberPayloadFromValues(vals),
        memberSaveMode === 'append_new_member' ? null : selectedMemberContact || contextMember?.contact || null,
        memberSaveMode === 'append_new_member' ? null : selectedMemberBloodRecord
      );
      onClose();
      return;
    }

    const finalStr =
      (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') && tableRecordDiff
        ? tableRecordDiff.finalStringValues
        : primaryEditableRecord;
    const schema = TABLE_SCHEMAS[activeResultTarget];
    const clean: Record<string, string | number> = {};
    schema.fields.forEach((f) => {
      const raw = String(finalStr[f.key] ?? '').trim();
      if (!raw) return;
      if (f.type === 'number') {
        const n = Number(raw);
        if (!Number.isNaN(n)) clean[f.key] = n;
      } else {
        clean[f.key] = raw;
      }
    });
    const targetRec =
      tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record'
        ? selectedExistingRecord || (contextRecord?.table === activeResultTarget ? contextRecord.record : null)
        : null;
    onApplyToTable(activeResultTarget, clean, targetRec);
    onClose();
  };

  const handleConfirmFinalise = async () => {
    setError('');
    setSaving(true);
    try {
      if (activeResultTarget === 'Family_Member') {
        const vals =
          memberSaveMode === 'append_new_member'
            ? primaryEditableRecord
            : memberDiff?.finalValues || primaryEditableRecord;
        await onFinaliseMember({
          mode: memberSaveMode,
          memberPayload: buildMemberPayloadFromValues(vals),
          existingContactId:
            memberSaveMode === 'append_new_member'
              ? undefined
              : selectedMemberContact?._id || contextMember?.contact?._id,
          existingBloodId:
            memberSaveMode === 'append_new_member'
              ? undefined
              : selectedMemberBloodRecord?._id,
        });
        handleReset();
        onClose();
        return;
      }

      if (tableSaveMode === 'append_rows') {
        const normalizedRows = editableRecords.map((rec) =>
          normalizeTablePayload(activeResultTarget, rec)
        );
        await onFinaliseTable({
          table: activeResultTarget,
          mode: 'append_rows',
          records: normalizedRows,
        });
      } else if (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') {
        if (!tableRecordDiff) throw new Error('Unable to compute record preview.');
        const targetRec =
          selectedExistingRecord ||
          (contextRecord?.table === activeResultTarget ? contextRecord.record : null);
        await onFinaliseTable({
          table: activeResultTarget,
          mode: tableSaveMode,
          records: [tableRecordDiff.finalPayload],
          targetRecordId: targetRec?._id,
          replacedOriginalRecord: tableSaveMode === 'replace_record' ? targetRec : null,
          archiveReplaced: tableSaveMode === 'replace_record' ? archiveReplaced : false,
        });
      } else if (tableSaveMode === 'replace_table') {
        if (!tableReplacePlan) throw new Error('Unable to compute table replacement plan.');
        await onFinaliseTable({
          table: activeResultTarget,
          mode: 'replace_table',
          records: tableReplacePlan.incomingNormalized,
          archiveReplaced,
          finalTableRows: tableReplacePlan.finalTableRows,
          removedCount: tableReplacePlan.removedRows.length,
          scopeLabel: tableReplacePlan.scopeLabel,
        });
      }

      handleReset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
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
      ? MEMBER_PROFILE_FIELDS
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

  const previewColumns =
    activeResultTarget !== 'Family_Member' ? getPreviewColumnsForTable(activeResultTarget) : [];

  const activeDiffRows =
    activeResultTarget === 'Family_Member'
      ? memberDiff?.diffs || []
      : tableRecordDiff?.diffs || [];

  const visibleDiffRows = showChangedOnly
    ? activeDiffRows.filter((d) => d.status !== 'unchanged' && d.status !== 'kept')
    : activeDiffRows;

  const isDestructiveReplaceTable =
    activeResultTarget !== 'Family_Member' &&
    tableSaveMode === 'replace_table' &&
    Boolean(tableReplacePlan && tableReplacePlan.removedRows.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-5">
      <div className="bg-white w-full max-w-5xl max-h-[93vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header + 3-Step Indicator */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-900 text-white space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
                <FileScan className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold truncate">Fetch Data from PDF / JPG</h2>
                <p className="text-xs text-slate-300 truncate">
                  Password-gated Gemini AI Vision or Offline OCR · Append vs Replace with Preview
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

          {/* 3-Step Progress Bar */}
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {(
              [
                { id: 'upload', num: 1, label: 'Upload & Extract' },
                { id: 'review', num: 2, label: 'Edit & Append / Replace' },
                { id: 'preview', num: 3, label: 'Preview & Finalise' },
              ] as const
            ).map((s, idx) => {
              const order = { upload: 0, review: 1, preview: 2 };
              const activeIdx = order[step];
              const isCurrent = step === s.id;
              const isDone = activeIdx > idx;
              return (
                <React.Fragment key={s.id}>
                  <div
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors ${
                      isCurrent
                        ? 'bg-indigo-500 text-white'
                        : isDone
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-black/20 flex items-center justify-center text-[10px]">
                      {isDone ? '✓' : s.num}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </div>
                  {idx < 2 && <div className="flex-1 h-px bg-slate-700" />}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* ===================== STEP 1: UPLOAD & EXTRACT ===================== */}
          {step === 'upload' && (
            <>
              {/* Extraction Engine Chooser (On-Device vs Password-Gated Gemini AI) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Extraction Engine
                  </label>
                  {aiUnlocked && (
                    <button
                      type="button"
                      onClick={handleLockAi}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                      Lock Gemini AI
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Card 1: On-Device OCR */}
                  <button
                    type="button"
                    onClick={() => {
                      setUseAiVision(false);
                      setShowAiUnlockPrompt(false);
                    }}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      !useAiVision
                        ? 'border-indigo-500 bg-indigo-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                        <Cpu className="w-4 h-4 text-slate-600" />
                        On-Device OCR (Offline)
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        Free · No Password
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Runs PDF.js &amp; Tesseract locally in your browser. Best for clean digital text PDFs.
                    </p>
                  </button>

                  {/* Card 2: Pre-configured Gemini AI Vision (Password Protected) */}
                  <button
                    type="button"
                    disabled={!envKeyConfigured}
                    onClick={handleSelectGeminiEngine}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all ${
                      !envKeyConfigured
                        ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                        : useAiVision && aiUnlocked
                        ? 'border-indigo-600 bg-indigo-50/70 shadow-xs cursor-pointer'
                        : 'border-slate-200 bg-white hover:border-indigo-300 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        Gemini AI Vision
                      </div>
                      {!envKeyConfigured ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">
                          Key Not in .env
                        </span>
                      ) : aiUnlocked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          <Unlock className="w-3 h-3" />
                          Unlocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          <Lock className="w-3 h-3" />
                          Password Required
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      {!envKeyConfigured
                        ? 'Configure GEMINI_API_KEY in .env to enable password-protected AI extraction.'
                        : aiUnlocked
                        ? 'Pre-configured .env key active for this session. Extracts multi-row tables, scans & photos accurately.'
                        : 'Uses pre-configured .env Gemini key. Click & enter password to unlock high-accuracy AI & multi-row PDFs.'}
                    </p>
                  </button>
                </div>

                {/* Inline Password Verification Gate for Gemini AI Vision */}
                {showAiUnlockPrompt && envKeyConfigured && !aiUnlocked && (
                  <form
                    onSubmit={handleUnlockAi}
                    className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 space-y-3"
                  >
                    <div className="flex items-start gap-2.5 text-xs text-amber-950">
                      <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">Unlock Pre-configured Gemini AI Vision</div>
                        <p className="text-[11px] text-amber-900/80 mt-0.5">
                          {geminiAuthMode === 'aes-gcm'
                            ? 'Enter the Gemini AI access password to decrypt and unlock AI Vision for this session.'
                            : 'Enter your Family Vault password to authorize using the pre-configured Gemini API key for this session.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <div className="relative flex-1 min-w-[220px]">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showAiPwdText ? 'text' : 'password'}
                          value={aiPasswordInput}
                          onChange={(e) => setAiPasswordInput(e.target.value)}
                          placeholder="Enter password to unlock Gemini AI…"
                          autoFocus
                          autoComplete="current-password"
                          className="w-full pl-9 pr-9 py-2 text-xs bg-white border border-amber-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAiPwdText((s) => !s)}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label={showAiPwdText ? 'Hide password' : 'Show password'}
                        >
                          {showAiPwdText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={aiUnlocking}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {aiUnlocking ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                        Verify &amp; Unlock AI
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAiUnlockPrompt(false);
                          setAiPasswordInput('');
                          setAiUnlockError('');
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-amber-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    {aiUnlockError && (
                      <div className="flex items-center gap-1.5 text-xs text-rose-700 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{aiUnlockError}</span>
                      </div>
                    )}
                  </form>
                )}
              </div>

              {/* Document Type & Optional Member Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Document Type / Destination Section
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

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Applies to Family Member{' '}
                    <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <select
                    value={selectedMemberVal}
                    onChange={(e) => setSelectedMemberVal(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Auto-Detect from Document (Optional)</option>
                    {memberOptions.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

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
                      {file?.name} ·{' '}
                      {useAiVision && aiUnlocked
                        ? 'Using Gemini AI Vision (password-authorized)'
                        : 'Running locally in your browser'}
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
                        Works on digital PDFs, scanned PDFs, encrypted e-Aadhaar/e-PAN PDFs, multi-row FD/policy statements &amp; mobile photos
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

          {/* ===================== STEP 2: REVIEW, EDIT & CHOOSE APPEND VS REPLACE ===================== */}
          {step === 'review' && output && (
            <div className="space-y-5">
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
                      {editableRecords.length > 1 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                          {editableRecords.length} Records Extracted
                        </span>
                      )}
                      {output.pageCount > 1 && (
                        <span className="text-[11px] font-normal text-emerald-800">
                          ({output.pageCount} pages)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-emerald-800 truncate">
                      Source: {file?.name} · Edit fields below, choose Append vs Replace, then preview changes before saving.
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
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Switch destination table or assigned member without re-running OCR */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-600">Document Type:</span>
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

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-600">Member (Optional):</span>
                    <select
                      value={selectedMemberVal}
                      onChange={(e) => handleChangeSelectedMemberInReview(e.target.value)}
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Auto / As Extracted</option>
                      {memberOptions.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {hasMemberExtras && (
                  <button
                    type="button"
                    onClick={() => handleSwitchResultTarget('Family_Member')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Map Address / DOB / DOD to Member Profile
                  </button>
                )}
              </div>

              {/* Side-by-side Preview & Editable Extracted Fields */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Preview & Raw Text */}
                <div className="lg:col-span-4 space-y-3">
                  {output.previewUrl ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-hidden">
                      <img
                        src={output.previewUrl}
                        alt="Document preview"
                        className="w-full max-h-64 object-contain bg-white"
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
                      <pre className="p-3 bg-slate-900 text-slate-100 text-[11px] font-mono whitespace-pre-wrap max-h-52 overflow-y-auto">
                        {output.parsed.rawText || '(No raw text available.)'}
                      </pre>
                    )}
                  </div>
                </div>

                {/* Right: Editable Extracted Fields (with Multi-Record Tabs) */}
                <div className="lg:col-span-8 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Extracted Fields (Editable)
                    </div>
                    {activeResultTarget !== 'Family_Member' && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {editableRecords.length > 1 &&
                          editableRecords.map((_, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setActiveRecordIdx(idx)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                activeRecordIdx === idx
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              #{idx + 1}
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={handleAddExtractedRow}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer"
                          title="Add another extracted record row"
                        >
                          <Plus className="w-3 h-3" />
                          Add Row
                        </button>
                        {editableRecords.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveExtractedRow(activeRecordIdx)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer"
                            title="Remove this extracted row"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove #{activeRecordIdx + 1}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto pr-1">
                    {fieldsToDisplay.map((f) => {
                      const val = activeEditableRecord[f.key] ?? '';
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
                              onChange={(e) => updateFieldInActiveRecord(f.key, e.target.value)}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                val ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50 border-slate-300'
                              }`}
                            />
                          ) : f.type === 'select' && f.options ? (
                            <select
                              value={val}
                              onChange={(e) => updateFieldInActiveRecord(f.key, e.target.value)}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                val ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50 border-slate-300'
                              }`}
                            >
                              <option value="">Select…</option>
                              {f.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              {val && !f.options.includes(val) && <option value={val}>{val}</option>}
                            </select>
                          ) : (
                            <input
                              type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                              step={f.type === 'number' ? 'any' : undefined}
                              value={val}
                              onChange={(e) => updateFieldInActiveRecord(f.key, e.target.value)}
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

              {/* ===================== APPEND VS REPLACE SELECTOR ===================== */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      How should this data be saved? (Append vs Full Replace)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Choose whether to append new data or replace existing data — you will see a full Before/After preview in the next step before anything is saved.
                    </p>
                  </div>
                  {activeResultTarget !== 'Family_Member' && (
                    <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600">
                      {currentTableExistingRows.length} existing row{currentTableExistingRows.length === 1 ? '' : 's'} in {activeResultTarget}
                    </span>
                  )}
                </div>

                {/* Case A: Vault Table Save Modes */}
                {activeResultTarget !== 'Family_Member' && (
                  <>
                    {bestTableMatch && bestTableMatch.score >= 80 && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <div className="flex items-center gap-2 min-w-0">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="truncate">
                            <strong>Existing match detected ({bestTableMatch.reason}):</strong>{' '}
                            {formatRecordSummary(activeResultTarget, bestTableMatch.record)}
                          </span>
                        </div>
                        {tableSaveMode === 'append_rows' && editableRecords.length === 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedExistingId(bestTableMatch.record._id);
                              setTableSaveMode('replace_record');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            Switch to Replace This Record
                          </button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* 1. Append as New Record(s) */}
                      <button
                        type="button"
                        onClick={() => setTableSaveMode('append_rows')}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          tableSaveMode === 'append_rows'
                            ? 'border-emerald-500 bg-emerald-50/70'
                            : 'border-slate-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <Plus className="w-4 h-4 text-emerald-600" />
                          Append — Add as New Record{editableRecords.length > 1 ? `s (${editableRecords.length})` : ''}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Adds {editableRecords.length} new row{editableRecords.length === 1 ? '' : 's'} to <strong>{activeResultTarget}</strong>. All {currentTableExistingRows.length} existing rows stay untouched.
                        </p>
                      </button>

                      {/* 2. Append / Merge into Specific Existing Record (single-record scans) */}
                      {editableRecords.length === 1 && currentTableExistingRows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTableSaveMode('merge_record');
                            if (!selectedExistingId) {
                              setSelectedExistingId(bestTableMatch?.record._id || currentTableExistingRows[0]._id);
                            }
                          }}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            tableSaveMode === 'merge_record'
                              ? 'border-indigo-500 bg-indigo-50/70'
                              : 'border-slate-200 bg-white hover:border-indigo-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                            <GitMerge className="w-4 h-4 text-indigo-600" />
                            Append / Merge into Existing Record
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">
                            Fills only blank fields &amp; appends notes on an existing row without overwriting existing values.
                          </p>
                        </button>
                      )}

                      {/* 3. Replace Specific Existing Record (single-record scans) */}
                      {editableRecords.length === 1 && currentTableExistingRows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTableSaveMode('replace_record');
                            if (!selectedExistingId) {
                              setSelectedExistingId(bestTableMatch?.record._id || currentTableExistingRows[0]._id);
                            }
                          }}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            tableSaveMode === 'replace_record'
                              ? 'border-amber-500 bg-amber-50/70'
                              : 'border-slate-200 bg-white hover:border-amber-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                            <RefreshCw className="w-4 h-4 text-amber-600" />
                            Replace Existing Record
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">
                            Overwrites all fields of one selected record (e.g., renewed Passport, policy, or updated FD).
                          </p>
                        </button>
                      )}

                      {/* 4. Full Replace Entire Section / Table */}
                      <button
                        type="button"
                        onClick={() => setTableSaveMode('replace_table')}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          tableSaveMode === 'replace_table'
                            ? 'border-rose-500 bg-rose-50/70'
                            : 'border-slate-200 bg-white hover:border-rose-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <Layers className="w-4 h-4 text-rose-600" />
                          Full Replace Section ({activeResultTarget})
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Replaces existing rows in <strong>{activeResultTarget}</strong> with the {editableRecords.length} record{editableRecords.length === 1 ? '' : 's'} extracted from this PDF.
                        </p>
                      </button>
                    </div>

                    {/* Picker for Target Existing Record */}
                    {(tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') && (
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                        <label className="block text-[11px] font-bold text-slate-700">
                          Select Existing Record in {activeResultTarget} to{' '}
                          {tableSaveMode === 'merge_record' ? 'Merge Into' : 'Replace'}:
                        </label>
                        <select
                          value={selectedExistingId}
                          onChange={(e) => setSelectedExistingId(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="">Choose a record…</option>
                          {matchedCandidates.length > 0 && (
                            <optgroup label="Recommended Matches">
                              {matchedCandidates.map((m) => (
                                <option key={`m-${m.record._id}`} value={m.record._id}>
                                  ★ {formatRecordSummary(activeResultTarget, m.record)} ({m.reason})
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label={`All Records in ${activeResultTarget}`}>
                            {currentTableExistingRows.map((row) => (
                              <option key={row._id} value={row._id}>
                                {formatRecordSummary(activeResultTarget, row)}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>
                    )}

                    {/* Scope Picker for Full Replace Table when a common member is detected */}
                    {tableSaveMode === 'replace_table' &&
                      detectedCommonMember &&
                      memberScopedRowsToRemove.length > 0 &&
                      memberScopedRowsToRemove.length < currentTableExistingRows.length && (
                        <div className="p-3 rounded-xl bg-white border border-rose-200 space-y-2 text-xs">
                          <div className="font-bold text-rose-900">Choose Full Replace Scope:</div>
                          <div className="flex flex-wrap gap-3">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name="replace-scope"
                                checked={replaceScope === 'member'}
                                onChange={() => setReplaceScope('member')}
                                className="text-rose-600"
                              />
                              <span>
                                Only <strong>{detectedCommonMember}</strong>&apos;s{' '}
                                <strong>{memberScopedRowsToRemove.length}</strong> row
                                {memberScopedRowsToRemove.length === 1 ? '' : 's'} (keep other family members&apos;{' '}
                                {currentTableExistingRows.length - memberScopedRowsToRemove.length} rows)
                              </span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name="replace-scope"
                                checked={replaceScope === 'all'}
                                onChange={() => setReplaceScope('all')}
                                className="text-rose-600"
                              />
                              <span>
                                Entire <strong>{activeResultTarget}</strong> tab (all{' '}
                                <strong>{currentTableExistingRows.length}</strong> rows)
                              </span>
                            </label>
                          </div>
                        </div>
                      )}
                  </>
                )}

                {/* Case B: Family Member Save Modes */}
                {activeResultTarget === 'Family_Member' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMemberSaveMode('append_new_member')}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          memberSaveMode === 'append_new_member'
                            ? 'border-emerald-500 bg-emerald-50/70'
                            : 'border-slate-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <UserPlus className="w-4 h-4 text-emerald-600" />
                          Append — New Member
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Create a brand new Family Member profile (+ any extracted starter IDs).
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={familyMemberContacts.length === 0 && !contextMember}
                        onClick={() => {
                          setMemberSaveMode('merge_member');
                          if (!selectedMemberContactId && familyMemberContacts.length > 0) {
                            setSelectedMemberContactId(familyMemberContacts[0]._id);
                          }
                        }}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer disabled:opacity-50 ${
                          memberSaveMode === 'merge_member'
                            ? 'border-indigo-500 bg-indigo-50/70'
                            : 'border-slate-200 bg-white hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <GitMerge className="w-4 h-4 text-indigo-600" />
                          Append / Merge Profile
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Keep existing profile values; only fill empty fields &amp; append notes.
                        </p>
                      </button>

                      <button
                        type="button"
                        disabled={familyMemberContacts.length === 0 && !contextMember}
                        onClick={() => {
                          setMemberSaveMode('replace_member');
                          if (!selectedMemberContactId && familyMemberContacts.length > 0) {
                            setSelectedMemberContactId(familyMemberContacts[0]._id);
                          }
                        }}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer disabled:opacity-50 ${
                          memberSaveMode === 'replace_member'
                            ? 'border-amber-500 bg-amber-50/70'
                            : 'border-slate-200 bg-white hover:border-amber-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <RefreshCw className="w-4 h-4 text-amber-600" />
                          Full Replace Profile
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Overwrite existing member details with the newly extracted PDF values.
                        </p>
                      </button>
                    </div>

                    {(memberSaveMode === 'merge_member' || memberSaveMode === 'replace_member') &&
                      familyMemberContacts.length > 0 && (
                        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                          <label className="block text-[11px] font-bold text-slate-700">
                            Select Existing Family Member:
                          </label>
                          <select
                            value={selectedMemberContactId}
                            onChange={(e) => setSelectedMemberContactId(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">Choose a family member…</option>
                            {familyMemberContacts.map((c) => {
                              const { shortName } = parseMemberOffice(c.office_address, c.name);
                              return (
                                <option key={c._id} value={c._id}>
                                  {c.name} ({shortName})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* ===================== STEP 3: PREVIEW BEFORE FINALISING ===================== */}
          {step === 'preview' && output && (
            <div className="space-y-4">
              {/* Action Summary Banner */}
              {activeResultTarget !== 'Family_Member' && tableSaveMode === 'append_rows' && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Plus className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-emerald-950">
                        Preview: Append +{editableRecords.length} New Record
                        {editableRecords.length === 1 ? '' : 's'} to {activeResultTarget}
                      </div>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        Existing <strong>{currentTableExistingRows.length}</strong> row
                        {currentTableExistingRows.length === 1 ? '' : 's'} remain completely untouched. New total will be{' '}
                        <strong>{currentTableExistingRows.length + editableRecords.length}</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeResultTarget !== 'Family_Member' &&
                (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record') &&
                tableRecordDiff && (
                  <div
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      tableSaveMode === 'merge_record'
                        ? 'bg-indigo-50 border-indigo-200'
                        : 'bg-amber-50 border-amber-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {tableSaveMode === 'merge_record' ? (
                        <GitMerge className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                      ) : (
                        <RefreshCw className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          Preview:{' '}
                          {tableSaveMode === 'merge_record'
                            ? 'Append / Merge into Existing Record'
                            : 'Full Replace Existing Record'}{' '}
                          ({activeResultTarget})
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5">
                          Target:{' '}
                          <strong>
                            {selectedExistingRecord
                              ? formatRecordSummary(activeResultTarget, selectedExistingRecord)
                              : 'Current Form Record'}
                          </strong>{' '}
                          · {tableRecordDiff.addedCount} added, {tableRecordDiff.appendedCount} appended,{' '}
                          {tableRecordDiff.replacedCount} replaced, {tableRecordDiff.clearedCount} cleared.
                        </p>
                      </div>
                    </div>
                    {tableSaveMode === 'replace_record' && selectedExistingRecord && (
                      <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={archiveReplaced}
                          onChange={(e) => setArchiveReplaced(e.target.checked)}
                          className="rounded border-amber-400 text-indigo-600"
                        />
                        <span>
                          Keep previous version safely in <strong>Archive Data</strong> before replacing (Recommended)
                        </span>
                      </label>
                    )}
                  </div>
                )}

              {activeResultTarget !== 'Family_Member' &&
                tableSaveMode === 'replace_table' &&
                tableReplacePlan && (
                  <div
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      archiveReplaced
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-rose-50 border-rose-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {archiveReplaced ? (
                        <Archive className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          Preview: Full Replace ({tableReplacePlan.scopeLabel})
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5">
                          <strong>{tableReplacePlan.removedRows.length}</strong> active row
                          {tableReplacePlan.removedRows.length === 1 ? '' : 's'} will be{' '}
                          <strong>
                            {archiveReplaced
                              ? 'removed from the main tab and moved to Archive Data'
                              : 'permanently deleted'}
                          </strong>{' '}
                          and replaced by{' '}
                          <strong>{tableReplacePlan.incomingNormalized.length}</strong> row
                          {tableReplacePlan.incomingNormalized.length === 1 ? '' : 's'} from this PDF.
                          {tableReplacePlan.keptRows.length > 0 && (
                            <>
                              {' '}
                              ({tableReplacePlan.keptRows.length} other family members&apos; active rows in{' '}
                              {activeResultTarget} stay untouched.)
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-bold">
                      <span
                        className={`px-2.5 py-1 rounded-lg ${
                          archiveReplaced
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {archiveReplaced ? 'Moving to Archive' : 'Deleting'}:{' '}
                        {tableReplacePlan.removedRows.length}
                      </span>
                      {tableReplacePlan.keptRows.length > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-sky-100 text-sky-800">
                          Kept Active: {tableReplacePlan.keptRows.length}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">
                        New Active from PDF: +{tableReplacePlan.incomingNormalized.length}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                        Active in Main Tab After Save: {tableReplacePlan.activeTotalAfter}
                      </span>
                    </div>
                    {tableReplacePlan.removedRows.length > 0 && (
                      <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={archiveReplaced}
                          onChange={(e) => setArchiveReplaced(e.target.checked)}
                          className="rounded border-slate-400 text-indigo-600"
                        />
                        <span>
                          Move replaced row{tableReplacePlan.removedRows.length === 1 ? '' : 's'} to{' '}
                          <strong>Archive Data</strong> instead of permanently deleting (Recommended)
                        </span>
                      </label>
                    )}
                  </div>
                )}

              {activeResultTarget === 'Family_Member' && (
                <div
                  className={`p-4 rounded-xl border flex items-start gap-2.5 ${
                    memberSaveMode === 'append_new_member'
                      ? 'bg-emerald-50 border-emerald-200'
                      : memberSaveMode === 'merge_member'
                      ? 'bg-indigo-50 border-indigo-200'
                      : 'bg-amber-50 border-amber-300'
                  }`}
                >
                  {memberSaveMode === 'append_new_member' ? (
                    <UserPlus className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : memberSaveMode === 'merge_member' ? (
                    <GitMerge className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  ) : (
                    <RefreshCw className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      Preview:{' '}
                      {memberSaveMode === 'append_new_member'
                        ? `Add New Family Member — ${primaryEditableRecord.fullName}`
                        : memberSaveMode === 'merge_member'
                        ? `Append / Merge Member Profile — ${selectedMemberContact?.name || primaryEditableRecord.fullName}`
                        : `Full Replace Member Profile — ${selectedMemberContact?.name || primaryEditableRecord.fullName}`}
                    </div>
                    <p className="text-xs text-slate-700 mt-0.5">
                      {memberSaveMode === 'append_new_member'
                        ? 'A new Family Member profile will be appended to Contacts (plus Blood Group / Starter IDs if present).'
                        : memberDiff
                        ? `${memberDiff.addedCount} added, ${memberDiff.appendedCount} appended, ${memberDiff.replacedCount} replaced, ${memberDiff.clearedCount} cleared.`
                        : ''}
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Duplicate Warning in Append Mode */}
              {activeResultTarget !== 'Family_Member' &&
                tableSaveMode === 'append_rows' &&
                bestTableMatch &&
                bestTableMatch.score >= 80 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Possible duplicate:</strong> An existing row already matches ({bestTableMatch.reason}:{' '}
                      <em>{formatRecordSummary(activeResultTarget, bestTableMatch.record)}</em>). Click{' '}
                      <strong>Back to Edit</strong> if you prefer to replace it instead of appending a new row.
                    </span>
                  </div>
                )}

              {/* PREVIEW CONTENT A: Field-by-Field Before -> After Diff Table */}
              {((activeResultTarget !== 'Family_Member' &&
                (tableSaveMode === 'merge_record' || tableSaveMode === 'replace_record')) ||
                (activeResultTarget === 'Family_Member' && memberSaveMode !== 'append_new_member')) && (
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Before → After Field Comparison
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showChangedOnly}
                        onChange={(e) => setShowChangedOnly(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      Show changed fields only
                    </label>
                  </div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase text-slate-500 font-bold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Field</th>
                          <th className="py-2 px-3">Current Value (Before)</th>
                          <th className="py-2 px-3">After Finalising (Preview)</th>
                          <th className="py-2 px-3 text-right">Change</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleDiffRows.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-6 text-center text-slate-500">
                              No fields will change with the current selection.
                            </td>
                          </tr>
                        ) : (
                          visibleDiffRows.map((d) => {
                            const badge = statusBadgeStyle(d.status);
                            const rowBg =
                              d.status === 'replaced'
                                ? 'bg-amber-50/40'
                                : d.status === 'cleared'
                                ? 'bg-rose-50/40'
                                : d.status === 'added' || d.status === 'appended'
                                ? 'bg-emerald-50/40'
                                : '';
                            return (
                              <tr key={d.key} className={rowBg}>
                                <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                                  {d.label}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 max-w-[220px] break-words">
                                  {d.before ? (
                                    <span
                                      className={
                                        d.status === 'replaced' || d.status === 'cleared'
                                          ? 'line-through text-rose-700/80'
                                          : ''
                                      }
                                    >
                                      {d.before}
                                    </span>
                                  ) : (
                                    <span className="italic text-slate-400">(empty)</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 max-w-[240px] break-words">
                                  {d.after ? (
                                    <span
                                      className={
                                        d.status === 'added' ||
                                        d.status === 'appended' ||
                                        d.status === 'replaced'
                                          ? 'font-semibold text-slate-900'
                                          : 'text-slate-700'
                                      }
                                    >
                                      {d.after}
                                    </span>
                                  ) : (
                                    <span className="italic text-rose-500">(empty / cleared)</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}
                                  >
                                    {badge.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PREVIEW CONTENT B: New Family Member Card Preview */}
              {activeResultTarget === 'Family_Member' && memberSaveMode === 'append_new_member' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                    New Family Member Profile Preview
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {MEMBER_PROFILE_FIELDS.filter((f) => String(primaryEditableRecord[f.key] || '').trim() !== '').map(
                      (f) => (
                        <div key={f.key} className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200/70">
                          <div className="text-[10px] font-bold uppercase text-slate-500">{f.label}</div>
                          <div className="text-slate-900 font-semibold mt-0.5 break-words">
                            {primaryEditableRecord[f.key]}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* PREVIEW CONTENT C: Rows Being Added / Replaced (for append_rows and replace_table) */}
              {activeResultTarget !== 'Family_Member' &&
                (tableSaveMode === 'append_rows' || tableSaveMode === 'replace_table') && (
                  <div className="space-y-3">
                    {/* Expandable list of rows being removed on Full Replace */}
                    {tableSaveMode === 'replace_table' &&
                      tableReplacePlan &&
                      tableReplacePlan.removedRows.length > 0 && (
                        <div className="rounded-xl border border-rose-200 overflow-hidden bg-white">
                          <button
                            type="button"
                            onClick={() => setShowRemovedRows((v) => !v)}
                            className="w-full px-4 py-2.5 bg-rose-50 hover:bg-rose-100/70 text-xs font-bold text-rose-900 flex items-center justify-between cursor-pointer"
                          >
                            <span>
                              Existing Rows Being Removed ({tableReplacePlan.removedRows.length})
                            </span>
                            {showRemovedRows ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                          {showRemovedRows && (
                            <div className="max-h-48 overflow-y-auto divide-y divide-rose-100 text-xs">
                              {tableReplacePlan.removedRows.map((row, i) => (
                                <div
                                  key={row._id || i}
                                  className="px-4 py-2 text-rose-800/90 line-through bg-rose-50/30"
                                >
                                  {formatRecordSummary(activeResultTarget, row)}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                    {/* Preview table of incoming rows */}
                    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                        {tableSaveMode === 'append_rows'
                          ? `New Record${editableRecords.length === 1 ? '' : 's'} to Append (${editableRecords.length})`
                          : `Replacement Record${editableRecords.length === 1 ? '' : 's'} from PDF (${editableRecords.length})`}
                      </div>
                      {editableRecords.length === 1 ? (
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {TABLE_SCHEMAS[activeResultTarget].fields
                            .filter((f) => String(primaryEditableRecord[f.key] ?? '').trim() !== '')
                            .map((f) => (
                              <div
                                key={f.key}
                                className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200/70"
                              >
                                <div className="text-[10px] font-bold uppercase text-slate-500">
                                  {f.label}
                                </div>
                                <div className="text-slate-900 font-semibold mt-0.5 break-words">
                                  {primaryEditableRecord[f.key]}
                                </div>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <div className="overflow-x-auto max-h-72 overflow-y-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase text-slate-500 font-bold border-b border-slate-200">
                              <tr>
                                <th className="py-2 px-3">#</th>
                                {previewColumns.map((col) => (
                                  <th key={col.key} className="py-2 px-3 whitespace-nowrap">
                                    {col.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {editableRecords.map((rec, idx) => (
                                <tr key={idx} className="bg-emerald-50/30">
                                  <td className="py-2 px-3 font-bold text-slate-500">{idx + 1}</td>
                                  {previewColumns.map((col) => (
                                    <td key={col.key} className="py-2 px-3 text-slate-800">
                                      {rec[col.key] || <span className="text-slate-400">—</span>}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Confirmation checkbox for Full Table Replace */}
                    {isDestructiveReplaceTable && tableReplacePlan && (
                      <label
                        className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          archiveReplaced
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-rose-50 border-rose-300 text-rose-950'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={confirmFullReplace}
                          onChange={(e) => setConfirmFullReplace(e.target.checked)}
                          className="mt-0.5 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          I have reviewed the preview above and confirm{' '}
                          {archiveReplaced
                            ? `moving ${tableReplacePlan.removedRows.length} active row${
                                tableReplacePlan.removedRows.length === 1 ? '' : 's'
                              } (${tableReplacePlan.scopeLabel}) to Archive Data and replacing them`
                            : `permanently deleting ${tableReplacePlan.removedRows.length} existing row${
                                tableReplacePlan.removedRows.length === 1 ? '' : 's'
                              } (${tableReplacePlan.scopeLabel}) and replacing them`}{' '}
                          with {tableReplacePlan.incomingNormalized.length} row
                          {tableReplacePlan.incomingNormalized.length === 1 ? '' : 's'} from this PDF.
                        </span>
                      </label>
                    )}
                  </div>
                )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            {step === 'upload' &&
              (useAiVision && aiUnlocked
                ? 'Gemini AI Vision active (password-authorized for this session)'
                : 'On-device extraction · Unlock Gemini AI Vision with password for complex/multi-row PDFs')}
            {step === 'review' && 'Step 2 of 3 · Preview changes on the next screen before anything is written'}
            {step === 'preview' && 'Step 3 of 3 · Nothing is saved to Google Sheet until you confirm'}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {step === 'upload' && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
              >
                Close
              </button>
            )}

            {step === 'review' && (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProceedToPreview}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Preview Changes Before Finalising
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {step === 'preview' && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setError('');
                    setStep('review');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Edit
                </button>

                {/* Open in Full Form option for single-record / member edits */}
                {(activeResultTarget === 'Family_Member' ||
                  (editableRecords.length === 1 && tableSaveMode !== 'replace_table')) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleLoadIntoFullForm}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    {activeResultTarget === 'Family_Member' ? 'Open in Member Form' : 'Open in Full Form'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={saving || (isDestructiveReplaceTable && !confirmFullReplace)}
                  onClick={handleConfirmFinalise}
                  className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    tableSaveMode === 'replace_table' && activeResultTarget !== 'Family_Member'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : (tableSaveMode === 'replace_record' && activeResultTarget !== 'Family_Member') ||
                        (memberSaveMode === 'replace_member' && activeResultTarget === 'Family_Member')
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {saving
                    ? 'Saving to Google Sheet…'
                    : activeResultTarget === 'Family_Member'
                    ? memberSaveMode === 'append_new_member'
                      ? 'Confirm & Add Member'
                      : memberSaveMode === 'merge_member'
                      ? 'Confirm & Merge Member'
                      : 'Confirm & Replace Member'
                    : tableSaveMode === 'append_rows'
                    ? `Confirm & Append (+${editableRecords.length})`
                    : tableSaveMode === 'merge_record'
                    ? 'Confirm & Merge Record'
                    : tableSaveMode === 'replace_record'
                    ? 'Confirm & Replace Record'
                    : 'Confirm Full Replace'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
