import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Menu,
  CheckCircle2,
  AlertCircle,
  X,
  UserPlus,
  Loader2,
  ShieldCheck,
  FileScan,
  Users,
} from 'lucide-react';
import { DEFAULT_API_URL } from './config';
import {
  AlertRecord,
  BaseRecord,
  ContactRecord,
  EMPTY_VAULT_DATA,
  MedicalRecord,
  TableName,
  VaultData,
} from './types/vault';
import {
  addRecord,
  bulkSeedSheet,
  deleteRecord,
  fetchAllData,
  replaceTableRecords,
  updateRecord,
  verifyAndPing,
} from './services/vaultApi';
import { lockGeminiSession } from './services/geminiKeyVault';
import { LockScreen } from './components/LockScreen';
import { NavTab, Sidebar } from './components/Sidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { InstallAppBanner, InstallAppModal } from './components/InstallAppBanner';
import { UnmaskPasswordModal } from './components/UnmaskPasswordModal';
import { RecordModal } from './components/RecordModal';
import { AddMemberModal, MemberFormPayload } from './components/AddMemberModal';
import {
  DocumentScannerModal,
  MemberFinalisePayload,
  TableFinalisePayload,
} from './components/DocumentScannerModal';
import {
  filterVaultDataForLiving,
  getDeceasedMemberShortNames,
  parseMemberOffice,
  serializeMemberMeta,
  serializeMemberOffice,
} from './utils/memberMeta';
import type { ScanTarget } from './utils/documentParser';
import { OverviewView } from './components/views/OverviewView';
import { MembersView } from './components/views/MembersView';
import { InsuranceView } from './components/views/InsuranceView';
import { FixedDepositsView } from './components/views/FixedDepositsView';
import { BankingView } from './components/views/BankingView';
import { HealthView } from './components/views/HealthView';
import {
  ContactsView,
  DocumentsView,
  LockersUtilitiesView,
} from './components/views/DocumentsContactsView';
import { WillsView } from './components/views/WillsView';
import { PropertiesView } from './components/views/PropertiesView';
import { AlertsView } from './components/views/AlertsView';
import { SyncSetupView } from './components/views/SyncSetupView';
import { ArchiveView } from './components/views/ArchiveView';
import {
  buildArchivedRecordPayload,
  buildRestoredRecordPayload,
  partitionVaultByArchive,
} from './utils/archiveUtils';

const STORAGE_API_KEY = 'family_vault_gas_url';
const SESSION_AUTH_KEY = 'family_vault_session_v1';
const SESSION_CACHE_KEY = 'family_vault_cache_v1';
const SESSION_TAB_KEY = 'family_vault_active_tab';
const PRIVACY_MODE_KEY = 'family_vault_privacy_mode';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days when "Keep me signed in" is checked

interface StoredSession {
  apiUrl: string;
  password: string;
  expiresAt: number;
}

function readStoredSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_AUTH_KEY) || localStorage.getItem(SESSION_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.password || !parsed?.apiUrl) return null;
    if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
      clearStoredSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveStoredSession(apiUrl: string, password: string, rememberDevice: boolean) {
  const payload: StoredSession = {
    apiUrl,
    password,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  const serialized = JSON.stringify(payload);
  sessionStorage.setItem(SESSION_AUTH_KEY, serialized);
  if (rememberDevice) {
    localStorage.setItem(SESSION_AUTH_KEY, serialized);
  } else {
    localStorage.removeItem(SESSION_AUTH_KEY);
  }
}

function clearStoredSession() {
  sessionStorage.removeItem(SESSION_AUTH_KEY);
  sessionStorage.removeItem(SESSION_CACHE_KEY);
  localStorage.removeItem(SESSION_AUTH_KEY);
}

interface CachedSnapshot {
  data: VaultData;
  spreadsheetName: string;
  spreadsheetUrl: string;
  syncedAt: string;
}

function readCachedSnapshot(): CachedSnapshot | null {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedSnapshot;
  } catch {
    return null;
  }
}

function saveCachedSnapshot(snap: CachedSnapshot) {
  try {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors
  }
}

const TAB_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  overview: { title: 'Family Command Center', subtitle: 'Consolidated wealth, policies, cashflow & urgent flags' },
  members: { title: 'Family Members', subtitle: 'Add family members, manage profiles, blood groups & quick-add records' },
  insurance: { title: 'Life Insurance & Premium Schedule', subtitle: 'Active policies, monthly matrix, 10-yr YoY, inflows & Jeevan Dhara' },
  fds: { title: 'Fixed Deposits', subtitle: 'Active Fixed Deposits sorted ascending by maturity date' },
  banking: { title: 'Banking, PPF, Demat & EPF', subtitle: 'Savings, OD, PPF, Post Office NSS, Trading/Demat & UANs' },
  properties: { title: 'Properties (Mumbai)', subtitle: 'CHS Share Certificates, Distinctive Nos., Form 14 Nominees, CTS/Ward, BMC SAC & Registration' },
  health: { title: 'Mediclaim, Cards & Daily Medicines', subtitle: 'Health policies, blood groups, hospital IDs & prescriptions' },
  documents: { title: 'Identity Documents & Cards', subtitle: 'Passports, DL, PAN, Aadhaar, Credit/Debit Cards & memberships' },
  lockers: { title: 'Bank Lockers & Home Utilities', subtitle: 'Bank lockers, electricity & piped gas utility accounts' },
  contacts: { title: 'Ready Reference Contacts', subtitle: 'Doctors, insurance agents, stock brokers & tax advisors' },
  wills: { title: 'Wills & Estate Directives', subtitle: 'Family wills, bequest summaries, legal flags & verbatim text' },
  alerts: { title: 'Alerts & Reconciliation Audit', subtitle: 'Expiries, missing nominees & cross-file discrepancies' },
  sync: { title: 'Google Sheet Sync & Setup', subtitle: 'Live database connection, one-click seed import & backups' },
  archive: { title: 'Archive Data', subtitle: 'Matured FDs, historical health/life policies, expired IDs & replaced records' },
};

const TABLE_TO_NAV_TAB: Record<TableName, NavTab> = {
  Contacts: 'contacts',
  Documents: 'documents',
  Medical: 'health',
  Life_Insurance: 'insurance',
  Jeevan_Dhara: 'insurance',
  Mediclaim: 'health',
  Bank_Accounts: 'banking',
  Fixed_Deposits: 'fds',
  Premium_Provisions: 'fds',
  Maturity_Inflows: 'insurance',
  Lockers_Utilities: 'lockers',
  Properties: 'properties',
  Wills: 'wills',
  Alerts: 'alerts',
};

export function App() {
  const initialSession = useMemo(() => readStoredSession(), []);
  const initialCache = useMemo(() => (initialSession ? readCachedSnapshot() : null), [initialSession]);

  // Always use the pre-configured Google Apps Script URL (overrideable via ?api= if ever needed)
  const [apiUrl, setApiUrl] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromParam = params.get('api');
    if (fromParam) {
      localStorage.setItem(STORAGE_API_KEY, fromParam);
      return fromParam;
    }
    return initialSession?.apiUrl || DEFAULT_API_URL;
  });

  const [unlocked, setUnlocked] = useState<boolean>(Boolean(initialSession && initialCache));
  const [restoring, setRestoring] = useState<boolean>(Boolean(initialSession && !initialCache));
  const [mode, setMode] = useState<'live' | 'local'>('live');
  const [password, setPassword] = useState<string>(initialSession?.password || '');
  const [spreadsheetName, setSpreadsheetName] = useState<string>(initialCache?.spreadsheetName || '');
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string>(initialCache?.spreadsheetUrl || '');
  const [syncedAt, setSyncedAt] = useState<string>(initialCache?.syncedAt || '');
  const [data, setData] = useState<VaultData>(initialCache?.data || EMPTY_VAULT_DATA);

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    const saved = sessionStorage.getItem(SESSION_TAB_KEY) as NavTab | null;
    return saved && saved in TAB_TITLES ? saved : 'overview';
  });
  const [archiveSectionFilter, setArchiveSectionFilter] = useState<TableName | 'All'>('All');
  const [memberFilter, setMemberFilter] = useState('All');
  const [showDeceased, setShowDeceased] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [privacyMode, setPrivacyMode] = useState<boolean>(
    () => localStorage.getItem(PRIVACY_MODE_KEY) === '1'
  );
  const [unmaskModalOpen, setUnmaskModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Modal state
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    table: TableName;
    record: BaseRecord | null;
    defaults?: Record<string, string | number>;
  }>({ isOpen: false, table: 'Contacts', record: null });

  // Add/Edit Family Member Modal state
  const [memberModalState, setMemberModalState] = useState<{
    isOpen: boolean;
    contact: ContactRecord | null;
    bloodRecord: MedicalRecord | null;
    prefillShortName?: string;
    prefillData?: Partial<MemberFormPayload> | null;
  }>({ isOpen: false, contact: null, bloodRecord: null, prefillData: null });

  // PDF / JPG Document Scanner Modal state
  const [scannerState, setScannerState] = useState<{
    isOpen: boolean;
    initialTarget: ScanTarget | 'auto';
    returnToMember?: {
      contact: ContactRecord | null;
      bloodRecord: MedicalRecord | null;
      prefillShortName?: string;
      currentValues: Partial<MemberFormPayload>;
    };
    returnToRecord?: {
      table: TableName;
      record: BaseRecord | null;
      currentValues: Record<string, string>;
    };
  }>({ isOpen: false, initialTarget: 'auto' });

  // Toast state
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  // Keyboard shortcut Cmd/Ctrl+K for search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('vault-global-search')?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Persist active tab across page refreshes
  useEffect(() => {
    sessionStorage.setItem(SESSION_TAB_KEY, activeTab);
  }, [activeTab]);

  // Persist masked state so refreshing cannot bypass the unmask password requirement
  useEffect(() => {
    if (privacyMode) {
      localStorage.setItem(PRIVACY_MODE_KEY, '1');
    } else {
      localStorage.removeItem(PRIVACY_MODE_KEY);
    }
  }, [privacyMode]);

  // Listen for inline SensitiveValue reveal clicks when masked
  useEffect(() => {
    const onRequestUnmask = () => {
      if (privacyMode) {
        setUnmaskModalOpen(true);
      }
    };
    window.addEventListener('vault-request-unmask', onRequestUnmask);
    return () => window.removeEventListener('vault-request-unmask', onRequestUnmask);
  }, [privacyMode]);

  // Keep session cache fresh whenever data changes while unlocked
  useEffect(() => {
    if (unlocked && mode === 'live') {
      saveCachedSnapshot({ data, spreadsheetName, spreadsheetUrl, syncedAt });
    }
  }, [unlocked, mode, data, spreadsheetName, spreadsheetUrl, syncedAt]);

  // Silently restore & re-sync saved session on mount/refresh
  useEffect(() => {
    if (!initialSession) return;
    let cancelled = false;
    const restore = async () => {
      setRefreshing(true);
      try {
        const [auth, fetched] = await Promise.all([
          verifyAndPing(initialSession.apiUrl, initialSession.password),
          fetchAllData(initialSession.apiUrl, initialSession.password),
        ]);
        if (cancelled) return;
        if (!auth.ok || !fetched.ok || !fetched.data) {
          if (auth.error === 'INVALID_PASSWORD' || fetched.error === 'INVALID_PASSWORD') {
            clearStoredSession();
            setUnlocked(false);
            setPassword('');
            setData(EMPTY_VAULT_DATA);
          }
          return;
        }
        const name = auth.spreadsheetName || 'Family Vault Sheet';
        const sUrl = auth.spreadsheetUrl || '';
        const stamp = fetched.syncedAt || new Date().toISOString();
        setApiUrl(initialSession.apiUrl);
        setPassword(initialSession.password);
        setMode('live');
        setSpreadsheetName(name);
        setSpreadsheetUrl(sUrl);
        setData(fetched.data);
        setSyncedAt(stamp);
        setUnlocked(true);
        saveCachedSnapshot({ data: fetched.data, spreadsheetName: name, spreadsheetUrl: sUrl, syncedAt: stamp });
      } catch {
        // Keep cached view if already unlocked; if not yet unlocked, fall back to lock screen
        if (!cancelled && !initialCache) {
          setUnlocked(false);
        }
      } finally {
        if (!cancelled) {
          setRestoring(false);
          setRefreshing(false);
        }
      }
    };
    restore();
    return () => {
      cancelled = true;
    };
  }, [initialSession, initialCache]);

  const handleUnlockLive = async (url: string, pwd: string, rememberDevice: boolean) => {
    const auth = await verifyAndPing(url, pwd);
    if (!auth.ok) {
      throw new Error(auth.error || 'Authentication failed');
    }
    const fetched = await fetchAllData(url, pwd);
    if (!fetched.ok || !fetched.data) {
      throw new Error(fetched.error || 'Failed to load data from Google Sheet');
    }
    const name = auth.spreadsheetName || 'Family Vault Sheet';
    const sUrl = auth.spreadsheetUrl || '';
    const stamp = fetched.syncedAt || new Date().toISOString();

    localStorage.setItem(STORAGE_API_KEY, url);
    saveStoredSession(url, pwd, rememberDevice);
    saveCachedSnapshot({ data: fetched.data, spreadsheetName: name, spreadsheetUrl: sUrl, syncedAt: stamp });

    setApiUrl(url);
    setPassword(pwd);
    setMode('live');
    setSpreadsheetName(name);
    setSpreadsheetUrl(sUrl);
    setData(fetched.data);
    setSyncedAt(stamp);
    setUnlocked(true);

    // If sheet is completely empty on first login, route user straight to Sync & Setup so they can 1-click seed!
    const totalRows = Object.values(fetched.data).reduce((sum, arr) => sum + arr.length, 0);
    if (totalRows === 0) {
      setActiveTab('sync');
      showToast('success', 'Connected! Upload family-vault-seed.json below to populate your Google Sheet.');
    } else {
      showToast('success', `Unlocked & synced ${totalRows} records from Google Sheet.`);
    }
  };

  const handleLock = () => {
    clearStoredSession();
    lockGeminiSession();
    localStorage.removeItem(PRIVACY_MODE_KEY);
    setPrivacyMode(false);
    setUnmaskModalOpen(false);
    setUnlocked(false);
    setRestoring(false);
    setPassword('');
    setData(EMPTY_VAULT_DATA);
    setSearchQuery('');
  };

  const handleTogglePrivacy = () => {
    if (privacyMode) {
      // Currently masked -> require password to reveal!
      setUnmaskModalOpen(true);
    } else {
      // Currently visible -> mask immediately with 1 click
      setPrivacyMode(true);
      showToast('success', 'Data masked. Password will be required to reveal.');
    }
  };

  const handleVerifyVaultPassword = async (candidate: string): Promise<boolean> => {
    if (password && candidate === password) {
      return true;
    }
    // Also verify against Apps Script in case password was rotated on server
    if (mode === 'live' && apiUrl) {
      const auth = await verifyAndPing(apiUrl, candidate);
      if (auth.ok) {
        setPassword(candidate);
        return true;
      }
    }
    return false;
  };

  const handleVerifyUnmask = async (candidate: string): Promise<boolean> => {
    const ok = await handleVerifyVaultPassword(candidate);
    if (ok) {
      setPrivacyMode(false);
      showToast('success', 'Password verified — sensitive values revealed.');
      return true;
    }
    return false;
  };

  const handleRefresh = async () => {
    if (mode !== 'live') return;
    setRefreshing(true);
    try {
      const fetched = await fetchAllData(apiUrl, password);
      if (!fetched.ok || !fetched.data) throw new Error(fetched.error || 'Sync failed');
      setData(fetched.data);
      setSyncedAt(fetched.syncedAt || new Date().toISOString());
      showToast('success', 'Synced latest changes from Google Sheet.');
    } catch (e) {
      showToast('error', e instanceof Error ? e.message : 'Sync failed');
    } finally {
      setRefreshing(false);
    }
  };

  const openAddModal = (table: TableName, defaults?: Record<string, string | number>) => {
    setModalState({ isOpen: true, table, record: null, defaults });
  };

  const openEditModal = (table: TableName, record: BaseRecord) => {
    setModalState({ isOpen: true, table, record });
  };

  const handleSaveRecord = async (
    table: TableName,
    values: Record<string, unknown>,
    existingId?: string
  ) => {
    if (mode === 'live') {
      if (existingId) {
        const res = await updateRecord(apiUrl, password, table, existingId, values);
        if (!res.ok || !res.row) throw new Error(res.error || 'Update failed');
        setData((prev) => ({
          ...prev,
          [table]: prev[table].map((item) => (item._id === existingId ? res.row! : item)),
        }));
        if (res.syncedAt) setSyncedAt(res.syncedAt);
        showToast('success', `Updated record in ${table}.`);
      } else {
        const res = await addRecord(apiUrl, password, table, values);
        if (!res.ok || !res.row) throw new Error(res.error || 'Insert failed');
        setData((prev) => ({
          ...prev,
          [table]: [...prev[table], res.row!],
        }));
        if (res.syncedAt) setSyncedAt(res.syncedAt);
        showToast('success', `Added new record to ${table}.`);
      }
    } else {
      // Local mode CRUD
      if (existingId) {
        const updated = { ...values, _id: existingId } as BaseRecord;
        setData((prev) => ({
          ...prev,
          [table]: prev[table].map((item) => (item._id === existingId ? updated : item)),
        }));
        showToast('success', `Updated record locally (not synced to Google Sheet).`);
      } else {
        const created = {
          ...values,
          _id: `${table.toLowerCase().slice(0, 4)}_${Date.now()}`,
        } as BaseRecord;
        setData((prev) => ({
          ...prev,
          [table]: [...prev[table], created],
        }));
        showToast('success', `Added record locally (export backup to save).`);
      }
    }
  };

  const handleDeleteRecord = async (table: TableName, id: string) => {
    if (mode === 'live') {
      const res = await deleteRecord(apiUrl, password, table, id);
      if (!res.ok) throw new Error(res.error || 'Delete failed');
      if (res.syncedAt) setSyncedAt(res.syncedAt);
    }
    setData((prev) => ({
      ...prev,
      [table]: prev[table].filter((item) => item._id !== id),
    }));
    showToast('success', `Deleted record from ${table}.`);
  };

  const handleQuickToggleAlert = async (alert: AlertRecord) => {
    const nextStatus = alert.status === 'Resolved' ? 'Open' : 'Resolved';
    const nextNotes =
      nextStatus === 'Resolved' && !alert.resolution_notes
        ? `Resolved on ${new Date().toISOString().slice(0, 10)}`
        : alert.resolution_notes;
    await handleSaveRecord('Alerts', { ...alert, status: nextStatus, resolution_notes: nextNotes }, alert._id);
  };

  const handleBulkImport = async (incoming: VaultData, replaceExisting: boolean) => {
    if (mode === 'live') {
      const res = await bulkSeedSheet(apiUrl, password, incoming, replaceExisting);
      if (!res.ok || !res.data) throw new Error(res.error || 'Bulk seed failed');
      setData(res.data);
      setSyncedAt(res.syncedAt || new Date().toISOString());
      setActiveTab('overview');
      showToast('success', 'All 13 Google Sheet tabs populated!');
    } else {
      setData(incoming);
      setSyncedAt(new Date().toISOString());
      showToast('success', 'Loaded dataset into local preview.');
    }
  };

  const handleSaveMember = async (
    payload: MemberFormPayload,
    existingContactId?: string,
    existingBloodId?: string
  ) => {
    // 1. Save / Update Family Member profile in Contacts tab (category = 'Family Member')
    const contactValues: Record<string, unknown> = {
      category: 'Family Member',
      name: payload.fullName,
      office_address: serializeMemberOffice(payload.shortName, payload.officeAddress),
      residence_address: serializeMemberMeta(
        payload.relationship,
        payload.dob,
        payload.lifeStatus,
        payload.dateOfDeath || payload.dateOfPassing,
        payload.residentialAddress
      ),
      phone: payload.phone,
      email: payload.email,
      notes: payload.notes,
    };
    await handleSaveRecord('Contacts', contactValues, existingContactId);

    // 2. Save / Update Blood Group in Medical tab if provided
    if (payload.bloodGroup) {
      const bloodValues: Record<string, unknown> = {
        record_type: 'Blood Group',
        member: payload.shortName,
        name: 'Blood Group',
        dosage_or_id: payload.bloodGroup,
        status: 'Active',
        notes: '',
      };
      await handleSaveRecord('Medical', bloodValues, existingBloodId);
    }

    // 3. Optionally create starter IDs in Documents tab when adding a new member
    const starterDocs: Record<string, unknown>[] = [];
    if (payload.pan) {
      starterDocs.push({
        doc_type: 'PAN Card',
        member: payload.shortName,
        number: payload.pan,
        issue_date: '',
        expiry_date: '',
        extra_details: 'Income Tax PAN',
        status: 'Valid',
        notes: '',
      });
    }
    if (payload.aadhaar) {
      starterDocs.push({
        doc_type: 'Aadhaar Card',
        member: payload.shortName,
        number: payload.aadhaar,
        issue_date: '',
        expiry_date: '',
        extra_details: 'UIDAI Aadhaar',
        status: 'Valid',
        notes: '',
      });
    }
    if (payload.passportNo) {
      starterDocs.push({
        doc_type: 'Passport',
        member: payload.shortName,
        number: payload.passportNo,
        issue_date: payload.passportIssue || '',
        expiry_date: payload.passportExpiry || '',
        extra_details: '',
        status: 'Valid',
        notes: '',
      });
    }
    if (payload.dlNo) {
      starterDocs.push({
        doc_type: 'Driving License',
        member: payload.shortName,
        number: payload.dlNo,
        issue_date: '',
        expiry_date: payload.dlExpiry || '',
        extra_details: '',
        status: 'Valid',
        notes: '',
      });
    }

    for (const doc of starterDocs) {
      await handleSaveRecord('Documents', doc);
    }

    showToast(
      'success',
      existingContactId
        ? `Updated profile for ${payload.fullName}.`
        : `Added ${payload.fullName} to Family Vault${starterDocs.length ? ` (+${starterDocs.length} IDs)` : ''}!`
    );
  };

  const handleDeleteMemberProfile = async (contactId: string) => {
    await handleDeleteRecord('Contacts', contactId);
  };

  const openAlertsCount = useMemo(
    () => data.Alerts.filter((a) => a.status !== 'Resolved' && a.status !== 'Archived').length,
    [data.Alerts]
  );

  // Set of lowercase short names of members marked Deceased (or with a Date of Death)
  const deceasedMembers = useMemo(
    () => getDeceasedMemberShortNames(data.Contacts),
    [data.Contacts]
  );

  // By default (showDeceased === false), filter vault data to Living persons' details only
  const livingFilteredData = useMemo(
    () => (showDeceased ? data : filterVaultDataForLiving(data, deceasedMembers)),
    [data, showDeceased, deceasedMembers]
  );

  // Separate active records (shown in main tabs & KPIs) from archived/historical records (Archive Data)
  const {
    activeData: visibleData,
    archivedData,
    archivedCounts,
    totalArchived,
  } = useMemo(() => partitionVaultByArchive(livingFilteredData), [livingFilteredData]);

  // If Living Only mode is turned back on while a deceased member is selected, reset filter to All
  useEffect(() => {
    if (!showDeceased && memberFilter !== 'All' && deceasedMembers.has(memberFilter.toLowerCase())) {
      setMemberFilter('All');
    }
  }, [showDeceased, memberFilter, deceasedMembers]);

  const handleToggleShowDeceased = (next: boolean) => {
    setShowDeceased(next);
    showToast(
      'success',
      next
        ? 'Showing all records including deceased members.'
        : 'Showing living family members’ details only.'
    );
  };

  // Dynamically derive family member filter pills from living (non-deceased) profiles + Documents + Medical
  const dynamicMembers = useMemo(() => {
    const map = new Map<string, string>();
    const addName = (raw?: string) => {
      const m = String(raw || '').trim();
      if (!m) return;
      const low = m.toLowerCase();
      if (low === 'family' || low === 'all' || low.includes('huf')) return;
      if (!showDeceased && deceasedMembers.has(low)) return;
      if (!map.has(low)) map.set(low, m);
    };
    livingFilteredData.Contacts.filter((c) => c.category === 'Family Member').forEach((c) => {
      const { shortName } = parseMemberOffice(c.office_address, c.name);
      addName(shortName);
    });
    livingFilteredData.Documents.forEach((d) => addName(d.member));
    livingFilteredData.Medical.forEach((m) => addName(m.member));
    return ['All', ...Array.from(map.values()).sort(), 'HUF / Family'];
  }, [livingFilteredData.Contacts, livingFilteredData.Documents, livingFilteredData.Medical, showDeceased, deceasedMembers]);

  const handleOpenArchive = (section: TableName | 'All' = 'All') => {
    setArchiveSectionFilter(section);
    setActiveTab('archive');
  };

  const handleArchiveToggle = async (
    table: TableName,
    record: BaseRecord,
    currentlyArchived: boolean
  ) => {
    const nextPayload = currentlyArchived
      ? buildRestoredRecordPayload(table, record)
      : buildArchivedRecordPayload(table, record);
    await handleSaveRecord(table, nextPayload, record._id);
    showToast(
      'success',
      currentlyArchived
        ? `Restored record back to active ${table.replace('_', ' ')}.`
        : `Moved record to Archive Data.`
    );
  };

  const handleRestoreArchived = async (table: TableName, record: BaseRecord) => {
    await handleArchiveToggle(table, record, true);
  };

  // Suggestions for RecordModal autocomplete (both short names and full names)
  const memberSuggestions = useMemo(() => {
    const set = new Set<string>();
    dynamicMembers.forEach((m) => {
      if (m !== 'All' && m !== 'HUF / Family') set.add(m);
    });
    data.Contacts.filter((c) => c.category === 'Family Member').forEach((c) => {
      if (c.name) set.add(c.name);
      const { shortName } = parseMemberOffice(c.office_address, c.name);
      if (shortName) set.add(shortName);
    });
    set.add('Family');
    return Array.from(set).sort();
  }, [dynamicMembers, data.Contacts]);

  const openScanner = (initialTarget: ScanTarget | 'auto' = 'auto') => {
    setScannerState({ isOpen: true, initialTarget });
  };

  const handleApplyScanToTable = (
    table: TableName,
    fields: Record<string, string | number>,
    targetRecord?: BaseRecord | null
  ) => {
    const ret = scannerState.returnToRecord;
    const resolvedRecord =
      targetRecord !== undefined
        ? targetRecord
        : ret && ret.table === table
        ? ret.record
        : null;
    setModalState({ isOpen: true, table, record: resolvedRecord, defaults: fields });
    setScannerState({ isOpen: false, initialTarget: 'auto' });
    showToast(
      'success',
      resolvedRecord
        ? `Preview loaded into ${table.replace('_', ' ')} edit form — review & save.`
        : `Extracted fields loaded into ${table.replace('_', ' ')} form — review & save.`
    );
  };

  const handleApplyScanToMember = (
    scanned: Partial<MemberFormPayload>,
    targetContact?: ContactRecord | null,
    targetBlood?: MedicalRecord | null
  ) => {
    const ret = scannerState.returnToMember;
    const resolvedContact =
      targetContact !== undefined ? targetContact : ret ? ret.contact : null;
    const resolvedBlood =
      targetBlood !== undefined ? targetBlood : ret ? ret.bloodRecord : null;

    setMemberModalState({
      isOpen: true,
      contact: resolvedContact,
      bloodRecord: resolvedBlood,
      prefillShortName: ret?.prefillShortName,
      prefillData: scanned,
    });
    setScannerState({ isOpen: false, initialTarget: 'auto' });
    showToast(
      'success',
      resolvedContact
        ? `Preview loaded into ${resolvedContact.name}’s profile — review & Save.`
        : 'Extracted PDF/JPG details loaded into New Member form.'
    );
  };

  const handleFinaliseScanTable = async (payload: TableFinalisePayload) => {
    const {
      table,
      mode: saveMode,
      records,
      targetRecordId,
      replacedOriginalRecord,
      archiveReplaced,
      finalTableRows,
      removedCount,
      scopeLabel,
    } = payload;
    const makeId = (idx: number) =>
      `${table.toLowerCase().slice(0, 4)}_${Date.now()}_${idx}_${Math.floor(Math.random() * 10000)}`;

    if (saveMode === 'append_rows') {
      if (records.length === 1 || table === 'Properties') {
        for (const rec of records) {
          await handleSaveRecord(table, rec);
        }
        return;
      }
      const rowsWithIds = records.map((r, idx) => ({ ...r, _id: makeId(idx) }));
      if (mode === 'live') {
        const partialPayload: VaultData = {
          ...EMPTY_VAULT_DATA,
          [table]: rowsWithIds as BaseRecord[],
        };
        const res = await bulkSeedSheet(apiUrl, password, partialPayload, false);
        if (!res.ok || !res.data) throw new Error(res.error || 'Failed to append extracted records.');
        setData(res.data);
        if (res.syncedAt) setSyncedAt(res.syncedAt);
        showToast('success', `Appended ${records.length} new records to ${table}.`);
      } else {
        setData((prev) => ({
          ...prev,
          [table]: [...prev[table], ...(rowsWithIds as BaseRecord[])],
        }));
        showToast('success', `Appended ${records.length} records locally to ${table}.`);
      }
      return;
    }

    if (saveMode === 'merge_record' || saveMode === 'replace_record') {
      if (saveMode === 'replace_record' && archiveReplaced && replacedOriginalRecord) {
        const archivedCopy = buildArchivedRecordPayload(
          table,
          replacedOriginalRecord,
          'Replaced via PDF'
        );
        delete archivedCopy._id;
        await handleSaveRecord(table, archivedCopy);
      }
      await handleSaveRecord(table, records[0], targetRecordId);
      showToast(
        'success',
        saveMode === 'merge_record'
          ? `Merged extracted fields into ${table}.`
          : archiveReplaced && replacedOriginalRecord
          ? `Replaced record in ${table} (previous version saved to Archive Data).`
          : `Replaced existing record in ${table}.`
      );
      return;
    }

    if (saveMode === 'replace_table') {
      const finalRows = (finalTableRows || records).map((r, idx) =>
        r._id ? r : { ...r, _id: makeId(idx) }
      );
      if (mode === 'live') {
        const res = await replaceTableRecords(apiUrl, password, table, finalRows);
        if (!res.ok || !res.data) throw new Error(res.error || `Failed to replace ${table}.`);
        setData(res.data);
        if (res.syncedAt) setSyncedAt(res.syncedAt);
      } else {
        setData((prev) => ({
          ...prev,
          [table]: finalRows as BaseRecord[],
        }));
      }
      showToast(
        'success',
        archiveReplaced
          ? `Moved ${removedCount ?? 0} row(s) (${scopeLabel || table}) to Archive Data & loaded ${records.length} new record(s).`
          : `Replaced ${removedCount ?? 0} row(s) (${scopeLabel || table}) with ${records.length} extracted record(s).`
      );
    }
  };

  const handleFinaliseScanMember = async (payload: MemberFinalisePayload) => {
    const { mode: saveMode, memberPayload, existingContactId, existingBloodId } = payload;

    if (saveMode === 'append_new_member' || !existingContactId) {
      await handleSaveMember(memberPayload);
      return;
    }

    // Save core profile + blood group without auto-duplicating starter IDs
    const { pan, aadhaar, passportNo, passportIssue, passportExpiry, dlNo, dlExpiry, ...coreProfile } =
      memberPayload;
    await handleSaveMember(
      { ...coreProfile, pan: '', aadhaar: '', passportNo: '', dlNo: '' },
      existingContactId,
      existingBloodId
    );

    // Handle any extracted identity documents cleanly (merge = only add if missing; replace = overwrite existing)
    const idCandidates: { doc_type: string; number: string; issue_date?: string; expiry_date?: string; extra_details: string }[] = [];
    if (pan) idCandidates.push({ doc_type: 'PAN Card', number: pan, extra_details: 'Income Tax PAN' });
    if (aadhaar) idCandidates.push({ doc_type: 'Aadhaar Card', number: aadhaar, extra_details: 'UIDAI Aadhaar' });
    if (passportNo) {
      idCandidates.push({
        doc_type: 'Passport',
        number: passportNo,
        issue_date: passportIssue || '',
        expiry_date: passportExpiry || '',
        extra_details: '',
      });
    }
    if (dlNo) {
      idCandidates.push({
        doc_type: 'Driving License',
        number: dlNo,
        expiry_date: dlExpiry || '',
        extra_details: '',
      });
    }

    const memberShortLow = memberPayload.shortName.trim().toLowerCase();
    for (const idDoc of idCandidates) {
      const existingDoc = data.Documents.find(
        (d) =>
          String(d.doc_type ?? '').trim().toLowerCase() === idDoc.doc_type.toLowerCase() &&
          String(d.member ?? '').trim().toLowerCase() === memberShortLow
      );
      if (!existingDoc) {
        await handleSaveRecord('Documents', {
          doc_type: idDoc.doc_type,
          member: memberPayload.shortName,
          number: idDoc.number,
          issue_date: idDoc.issue_date || '',
          expiry_date: idDoc.expiry_date || '',
          extra_details: idDoc.extra_details,
          status: 'Valid',
          notes: '',
        });
      } else if (saveMode === 'replace_member') {
        await handleSaveRecord(
          'Documents',
          {
            ...existingDoc,
            number: idDoc.number,
            issue_date: idDoc.issue_date || existingDoc.issue_date || '',
            expiry_date: idDoc.expiry_date || existingDoc.expiry_date || '',
          },
          existingDoc._id
        );
      }
    }

    showToast(
      'success',
      saveMode === 'merge_member'
        ? `Merged extracted details into ${memberPayload.fullName}’s profile.`
        : `Replaced profile for ${memberPayload.fullName}.`
    );
  };

  if (restoring) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-400">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div className="flex items-center justify-center gap-2 text-white font-semibold text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            Restoring Family Vault…
          </div>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <LockScreen
        apiUrl={apiUrl}
        onUnlockLive={handleUnlockLive}
      />
    );
  }

  const meta = TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelect={(tab) => {
          if (tab === 'archive') setArchiveSectionFilter('All');
          setActiveTab(tab);
        }}
        openAlertsCount={openAlertsCount}
        archivedCount={totalArchived}
        mode={mode}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenInstallApp={() => setInstallModalOpen(true)}
        onOpenScanner={() => openScanner('auto')}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">{meta.title}</h1>
                <p className="text-xs text-slate-500 hidden sm:block truncate">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              {/* Search */}
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="vault-global-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search vault… (⌘K)"
                  className="w-full pl-9 pr-7 py-2 text-xs bg-slate-100 border border-transparent focus:bg-white focus:border-indigo-400 rounded-xl focus:outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Fetch Data from PDF / JPG */}
              <button
                type="button"
                onClick={() => openScanner('auto')}
                title="Extract data from a PDF or JPG document into the vault"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 transition-colors cursor-pointer shrink-0"
              >
                <FileScan className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Scan PDF/JPG</span>
              </button>

              {/* Living Only / Include Deceased Global Toggle */}
              <button
                type="button"
                onClick={() => handleToggleShowDeceased(!showDeceased)}
                title={
                  showDeceased
                    ? 'Showing all members (Living + Deceased). Click to show Living Only.'
                    : 'Showing Living members only (default). Click to include Deceased members.'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                  showDeceased
                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                    : 'bg-white border-slate-300 text-slate-700 hover:border-emerald-400'
                }`}
              >
                <Users className={`w-3.5 h-3.5 ${showDeceased ? 'text-amber-600' : 'text-emerald-600'}`} />
                <span className="hidden md:inline">
                  {showDeceased
                    ? `All${deceasedMembers.size > 0 ? ` (+${deceasedMembers.size} Dec.)` : ''}`
                    : `Living Only${deceasedMembers.size > 0 ? ` (${deceasedMembers.size} hidden)` : ''}`}
                </span>
              </button>

              {/* Privacy Mask Toggle */}
              <button
                type="button"
                onClick={handleTogglePrivacy}
                title={privacyMode ? 'Enter password to reveal sensitive data' : 'Mask sensitive numbers & amounts'}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                  privacyMode
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-300'
                }`}
              >
                {privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{privacyMode ? 'Masked' : 'Visible'}</span>
              </button>

              {mode === 'live' && (
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  title="Sync from Google Sheet"
                  className="p-2 rounded-xl border border-slate-300 bg-white hover:border-indigo-400 text-slate-600 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              )}

              <button
                type="button"
                onClick={handleLock}
                title="Lock Vault"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Lock</span>
              </button>
            </div>
          </div>

          {/* Family Member Filter Pills */}
          {['insurance', 'fds', 'banking', 'properties', 'health', 'documents', 'wills', 'archive'].includes(activeTab) && (
            <div className="flex items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-100 overflow-x-auto">
              <span className="text-[11px] font-semibold text-slate-400 mr-1 shrink-0">Member:</span>
              {dynamicMembers.map((m) => (
                <button
                  key={m}
                  onClick={() => setMemberFilter(m)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    memberFilter === m
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setMemberModalState({ isOpen: true, contact: null, bloodRecord: null, prefillData: null })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer shrink-0 ml-1"
              >
                <UserPlus className="w-3 h-3" />
                Add Member
              </button>
            </div>
          )}
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
          <InstallAppBanner onOpenInstallModal={() => setInstallModalOpen(true)} />
          {activeTab === 'overview' && (
            <OverviewView data={visibleData} privacyMode={privacyMode} onNavigate={setActiveTab} />
          )}
          {activeTab === 'members' && (
            <MembersView
              data={data}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              showDeceased={showDeceased}
              onToggleShowDeceased={handleToggleShowDeceased}
              onAddNewMember={() =>
                setMemberModalState({ isOpen: true, contact: null, bloodRecord: null, prefillData: null })
              }
              onEditMember={(contact, bloodRecord, shortName) =>
                setMemberModalState({
                  isOpen: true,
                  contact,
                  bloodRecord,
                  prefillShortName: shortName,
                  prefillData: null,
                })
              }
              onQuickAddRecord={openAddModal}
              onInspectMember={(shortName, targetTab) => {
                if (deceasedMembers.has(shortName.toLowerCase())) {
                  setShowDeceased(true);
                }
                setMemberFilter(shortName);
                setActiveTab(targetTab);
              }}
            />
          )}
          {activeTab === 'insurance' && (
            <InsuranceView
              policies={visibleData.Life_Insurance}
              provisions={visibleData.Premium_Provisions}
              inflows={visibleData.Maturity_Inflows}
              jeevanDhara={visibleData.Jeevan_Dhara}
              archivedPoliciesCount={archivedCounts.Life_Insurance}
              archivedInflowsCount={archivedCounts.Maturity_Inflows}
              archivedJeevanDharaCount={archivedCounts.Jeevan_Dhara}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'fds' && (
            <FixedDepositsView
              fds={visibleData.Fixed_Deposits}
              provisions={visibleData.Premium_Provisions}
              archivedFdsCount={archivedCounts.Fixed_Deposits}
              archivedProvisionsCount={archivedCounts.Premium_Provisions}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'banking' && (
            <BankingView
              accounts={visibleData.Bank_Accounts}
              archivedCount={archivedCounts.Bank_Accounts}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'properties' && (
            <PropertiesView
              properties={visibleData.Properties}
              archivedCount={archivedCounts.Properties}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onScanProperty={() => openScanner('Properties')}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'health' && (
            <HealthView
              mediclaim={visibleData.Mediclaim}
              medical={visibleData.Medical}
              archivedMediclaimCount={archivedCounts.Mediclaim}
              archivedMedicalCount={archivedCounts.Medical}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'documents' && (
            <DocumentsView
              documents={visibleData.Documents}
              deceasedMembers={deceasedMembers}
              archivedCount={archivedCounts.Documents}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onScanDocument={() => openScanner('Documents')}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'lockers' && (
            <LockersUtilitiesView
              items={visibleData.Lockers_Utilities}
              archivedCount={archivedCounts.Lockers_Utilities}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'contacts' && (
            <ContactsView
              contacts={visibleData.Contacts}
              archivedCount={archivedCounts.Contacts}
              searchQuery={searchQuery}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'wills' && (
            <WillsView
              wills={visibleData.Wills}
              archivedCount={archivedCounts.Wills}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onOpenArchive={handleOpenArchive}
            />
          )}
          {activeTab === 'alerts' && (
            <AlertsView
              alerts={visibleData.Alerts}
              searchQuery={searchQuery}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onQuickToggleStatus={handleQuickToggleAlert}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'sync' && (
            <SyncSetupView
              mode={mode}
              apiUrl={apiUrl}
              spreadsheetName={spreadsheetName}
              spreadsheetUrl={spreadsheetUrl}
              syncedAt={syncedAt}
              data={data}
              onRefresh={handleRefresh}
              onBulkImport={handleBulkImport}
            />
          )}
          {activeTab === 'archive' && (
            <ArchiveView
              archivedData={archivedData}
              initialSection={archiveSectionFilter}
              memberFilter={memberFilter}
              searchQuery={searchQuery}
              privacyMode={privacyMode}
              onEdit={openEditModal}
              onRestore={handleRestoreArchived}
              onNavigateToActiveSection={(table) => setActiveTab(TABLE_TO_NAV_TAB[table])}
            />
          )}
        </main>
      </div>

      {/* Universal Add/Edit/Delete Modal */}
      <RecordModal
        isOpen={modalState.isOpen}
        table={modalState.table}
        record={modalState.record}
        initialDefaults={modalState.defaults}
        memberSuggestions={memberSuggestions}
        onClose={() => setModalState((s) => ({ ...s, isOpen: false }))}
        onSave={handleSaveRecord}
        onDelete={handleDeleteRecord}
        onArchiveToggle={handleArchiveToggle}
        onScanForTable={(table, currentValues) => {
          const rec = modalState.record;
          setModalState((s) => ({ ...s, isOpen: false }));
          setScannerState({
            isOpen: true,
            initialTarget: table,
            returnToRecord: { table, record: rec, currentValues },
          });
        }}
      />

      {/* Add / Edit Family Member Modal */}
      <AddMemberModal
        isOpen={memberModalState.isOpen}
        existingContact={memberModalState.contact}
        existingBloodRecord={memberModalState.bloodRecord}
        prefillShortName={memberModalState.prefillShortName}
        prefillData={memberModalState.prefillData}
        onClose={() => setMemberModalState((s) => ({ ...s, isOpen: false, prefillData: null }))}
        onSave={handleSaveMember}
        onDeleteMemberProfile={handleDeleteMemberProfile}
        onScanDocumentForMember={(currentValues) => {
          const snapshot = {
            contact: memberModalState.contact,
            bloodRecord: memberModalState.bloodRecord,
            prefillShortName: memberModalState.prefillShortName,
            currentValues,
          };
          setMemberModalState((s) => ({ ...s, isOpen: false }));
          setScannerState({
            isOpen: true,
            initialTarget: 'Family_Member',
            returnToMember: snapshot,
          });
        }}
      />

      {/* PDF / JPG Data Fetch & OCR Extraction Modal */}
      <DocumentScannerModal
        isOpen={scannerState.isOpen}
        vaultData={data}
        initialTarget={scannerState.initialTarget}
        contextRecord={scannerState.returnToRecord}
        contextMember={scannerState.returnToMember}
        onVerifyPassword={handleVerifyVaultPassword}
        onApplyToTable={handleApplyScanToTable}
        onApplyToMember={handleApplyScanToMember}
        onFinaliseTable={handleFinaliseScanTable}
        onFinaliseMember={handleFinaliseScanMember}
        onClose={() => setScannerState({ isOpen: false, initialTarget: 'auto' })}
      />

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelect={(tab) => {
          if (tab === 'archive') setArchiveSectionFilter('All');
          setActiveTab(tab);
        }}
        openAlertsCount={openAlertsCount}
        archivedCount={totalArchived}
        onOpenInstallApp={() => setInstallModalOpen(true)}
        onOpenScanner={() => openScanner('auto')}
      />

      {/* Always-accessible Install App Guide / Trigger Modal */}
      <InstallAppModal
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
      />

      {/* Re-verify Password Modal when Unmasking */}
      <UnmaskPasswordModal
        isOpen={unmaskModalOpen}
        onClose={() => setUnmaskModalOpen(false)}
        onVerify={handleVerifyUnmask}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-5 right-4 sm:right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-slate-900 text-white border-slate-700'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 text-white" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default App;
