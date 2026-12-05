import React, { useEffect, useState } from 'react';
import {
  X,
  UserPlus,
  Save,
  Loader2,
  Trash2,
  FileBadge2,
  Heart,
  ShieldAlert,
  Home,
  Building2,
  CalendarOff,
  FileScan,
} from 'lucide-react';
import { ContactRecord, MedicalRecord } from '../types/vault';
import {
  MemberLifeStatus,
  ParsedMemberMeta,
  parseMemberMeta,
  parseMemberOffice,
  serializeMemberMeta,
  serializeMemberOffice,
} from '../utils/memberMeta';

export type { MemberLifeStatus, ParsedMemberMeta };
export { parseMemberMeta, parseMemberOffice, serializeMemberMeta, serializeMemberOffice };

export interface MemberFormPayload {
  shortName: string;
  fullName: string;
  relationship: string;
  dob: string;
  lifeStatus: MemberLifeStatus;
  dateOfDeath: string;
  /** Alias kept in sync with dateOfDeath */
  dateOfPassing: string;
  bloodGroup: string;
  phone: string;
  email: string;
  residentialAddress: string;
  officeAddress: string;
  notes: string;
  // Optional starter documents when creating a new member
  pan?: string;
  aadhaar?: string;
  passportNo?: string;
  passportIssue?: string;
  passportExpiry?: string;
  dlNo?: string;
  dlExpiry?: string;
}

interface AddMemberModalProps {
  isOpen: boolean;
  existingContact: ContactRecord | null;
  existingBloodRecord: MedicalRecord | null;
  prefillShortName?: string;
  prefillData?: Partial<MemberFormPayload> | null;
  onClose: () => void;
  onSave: (
    payload: MemberFormPayload,
    existingContactId?: string,
    existingBloodId?: string
  ) => Promise<void>;
  onDeleteMemberProfile?: (contactId: string) => Promise<void>;
  onScanDocumentForMember?: (currentValues: Partial<MemberFormPayload>) => void;
}

const RELATIONSHIPS = [
  'Self / Head',
  'Spouse',
  'Father',
  'Mother',
  'Son',
  'Daughter',
  'Daughter-in-Law',
  'Son-in-Law',
  'Grandparent',
  'Grandchild',
  'Sibling',
  'HUF',
  'Other',
];

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  isOpen,
  existingContact,
  existingBloodRecord,
  prefillShortName,
  prefillData,
  onClose,
  onSave,
  onDeleteMemberProfile,
  onScanDocumentForMember,
}) => {
  const isEditing = Boolean(existingContact || prefillShortName);

  const [shortName, setShortName] = useState('');
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [dob, setDob] = useState('');
  const [lifeStatus, setLifeStatus] = useState<MemberLifeStatus>('Living');
  const [dateOfDeath, setDateOfDeath] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [officeAddress, setOfficeAddress] = useState('');
  const [notes, setNotes] = useState('');

  // Optional starter IDs for brand-new members
  const [pan, setPan] = useState('');
  const [aadhaar, setAadhaar] = useState('');
  const [passportNo, setPassportNo] = useState('');
  const [passportIssue, setPassportIssue] = useState('');
  const [passportExpiry, setPassportExpiry] = useState('');
  const [dlNo, setDlNo] = useState('');
  const [dlExpiry, setDlExpiry] = useState('');

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    let initShort = '';
    let initFull = '';
    let initRel = '';
    let initDob = '';
    let initStatus: MemberLifeStatus = 'Living';
    let initDod = '';
    let initPhone = '';
    let initEmail = '';
    let initResAddr = '';
    let initOffAddr = '';
    let initNotes = '';
    let initBlood = String(existingBloodRecord?.dosage_or_id ?? '');

    if (existingContact) {
      const meta = parseMemberMeta(existingContact.residence_address);
      const office = parseMemberOffice(existingContact.office_address, existingContact.name);
      initShort = String(office.shortName ?? '');
      initOffAddr = String(office.officeAddress ?? '');
      initFull = String(existingContact.name ?? '');
      initRel = String(meta.relationship ?? '');
      initDob = String(meta.dob ?? '');
      initStatus = meta.lifeStatus;
      initDod = String(meta.dateOfDeath ?? '');
      initResAddr = String(meta.residentialAddress ?? '');
      initPhone = String(existingContact.phone ?? '');
      initEmail = String(existingContact.email ?? '');
      initNotes = String(existingContact.notes ?? '');
    } else if (prefillShortName) {
      initShort = String(prefillShortName);
      initFull = String(prefillShortName);
    }

    // Overlay any scanned / prefilled fields (preserving existing values where scan didn't find one)
    if (prefillData) {
      if (prefillData.fullName) initFull = String(prefillData.fullName);
      if (prefillData.shortName) initShort = String(prefillData.shortName);
      else if (prefillData.fullName && !initShort) {
        initShort = String(prefillData.fullName).trim().split(/\s+/)[0] || '';
      }
      if (prefillData.relationship) initRel = String(prefillData.relationship);
      if (prefillData.dob) initDob = String(prefillData.dob);
      if (prefillData.dateOfDeath || prefillData.dateOfPassing) {
        initDod = String(prefillData.dateOfDeath || prefillData.dateOfPassing || '');
        initStatus = 'Deceased';
      } else if (prefillData.lifeStatus) {
        initStatus = prefillData.lifeStatus;
      }
      if (prefillData.bloodGroup) initBlood = String(prefillData.bloodGroup);
      if (prefillData.phone) initPhone = String(prefillData.phone);
      if (prefillData.email) initEmail = String(prefillData.email);
      if (prefillData.residentialAddress) initResAddr = String(prefillData.residentialAddress);
      if (prefillData.officeAddress) initOffAddr = String(prefillData.officeAddress);
      if (prefillData.notes) initNotes = String(prefillData.notes);
    }

    setShortName(initShort);
    setFullName(initFull);
    setRelationship(initRel);
    setDob(initDob);
    setLifeStatus(initStatus);
    setDateOfDeath(initDod);
    setBloodGroup(initBlood);
    setPhone(initPhone);
    setEmail(initEmail);
    setResidentialAddress(initResAddr);
    setOfficeAddress(initOffAddr);
    setNotes(initNotes);

    setPan(String(prefillData?.pan ?? ''));
    setAadhaar(String(prefillData?.aadhaar ?? ''));
    setPassportNo(String(prefillData?.passportNo ?? ''));
    setPassportIssue(String(prefillData?.passportIssue ?? ''));
    setPassportExpiry(String(prefillData?.passportExpiry ?? ''));
    setDlNo(String(prefillData?.dlNo ?? ''));
    setDlExpiry(String(prefillData?.dlExpiry ?? ''));

    setError('');
    setConfirmDelete(false);
  }, [isOpen, existingContact, existingBloodRecord, prefillShortName, prefillData]);

  if (!isOpen) return null;

  const handleFullNameChange = (val: string) => {
    setFullName(val);
    if (!existingContact && !prefillShortName) {
      const first = val.trim().split(/\s+/)[0] || '';
      setShortName(first);
    }
  };

  const handleLifeStatusChange = (next: MemberLifeStatus) => {
    setLifeStatus(next);
    if (next === 'Living') {
      setDateOfDeath('');
    }
  };

  const handleDateOfDeathChange = (val: string) => {
    setDateOfDeath(val);
    if (val.trim()) {
      setLifeStatus('Deceased');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const s = (v: unknown) => String(v ?? '').trim();
    const cleanFull = s(fullName);
    const cleanShort = s(shortName) || cleanFull.split(/\s+/)[0] || '';
    if (!cleanFull || !cleanShort) {
      setError('Please enter the member’s full name.');
      return;
    }

    const cleanDod = s(dateOfDeath);
    const effectiveStatus: MemberLifeStatus = cleanDod ? 'Deceased' : lifeStatus;

    setSaving(true);
    try {
      await onSave(
        {
          shortName: cleanShort,
          fullName: cleanFull,
          relationship: s(relationship),
          dob: s(dob),
          lifeStatus: effectiveStatus,
          dateOfDeath: effectiveStatus === 'Deceased' ? cleanDod : '',
          dateOfPassing: effectiveStatus === 'Deceased' ? cleanDod : '',
          bloodGroup: s(bloodGroup),
          phone: s(phone),
          email: s(email),
          residentialAddress: s(residentialAddress),
          officeAddress: s(officeAddress),
          notes: s(notes),
          pan: s(pan).toUpperCase(),
          aadhaar: s(aadhaar),
          passportNo: s(passportNo).toUpperCase(),
          passportIssue: s(passportIssue),
          passportExpiry: s(passportExpiry),
          dlNo: s(dlNo).toUpperCase(),
          dlExpiry: s(dlExpiry),
        },
        existingContact?._id,
        existingBloodRecord?._id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!existingContact?._id || !onDeleteMemberProfile) return;
    setDeleting(true);
    setError('');
    try {
      await onDeleteMemberProfile(existingContact._id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-6">
      <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {existingContact
                  ? `Edit Member Profile — ${existingContact.name}`
                  : prefillShortName
                  ? `Complete Profile — ${prefillShortName}`
                  : 'Add New Family Member'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Saved directly to your Google Sheet &amp; immediately available across all filters
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onScanDocumentForMember && (
              <button
                type="button"
                onClick={() =>
                  onScanDocumentForMember({
                    shortName,
                    fullName,
                    relationship,
                    dob,
                    lifeStatus,
                    dateOfDeath,
                    dateOfPassing: dateOfDeath,
                    bloodGroup,
                    phone,
                    email,
                    residentialAddress,
                    officeAddress,
                    notes,
                    pan,
                    aadhaar,
                    passportNo,
                    passportIssue,
                    passportExpiry,
                    dlNo,
                    dlExpiry,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
                title="Auto-fill member details from Aadhaar, PAN, Passport, DL, or Death Certificate PDF/JPG"
              >
                <FileScan className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Fetch from PDF / JPG</span>
                <span className="sm:hidden">Scan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          {/* Core Profile Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => handleFullNameChange(e.target.value)}
                placeholder="e.g., Full Legal Name"
                autoFocus
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Short / Display Name (for filter bar) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="First name used in filters"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Relationship</label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select relationship…</option>
                {RELATIONSHIPS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-rose-500" />
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Unknown / Select…</option>
                {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Date of Death — always visible & auto-sets Deceased status */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
                <CalendarOff className="w-3.5 h-3.5 text-slate-500" />
                Date of Death
              </label>
              <input
                type="date"
                value={dateOfDeath}
                onChange={(e) => handleDateOfDeathChange(e.target.value)}
                className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                  dateOfDeath
                    ? 'bg-slate-100 border-slate-500 font-semibold text-slate-900'
                    : 'bg-slate-50 border-slate-300'
                }`}
              />
              <p className="text-[10px] text-slate-400 mt-0.5">
                Leave blank for living members. Entering a date automatically sets status to Deceased.
              </p>
            </div>

            {/* Member Status (Living / Deceased) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Member Status</label>
              <select
                value={lifeStatus}
                onChange={(e) => handleLifeStatusChange(e.target.value as MemberLifeStatus)}
                className={`w-full px-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                  lifeStatus === 'Deceased'
                    ? 'bg-slate-800 text-white border-slate-700 font-semibold'
                    : 'bg-slate-50 border-slate-300'
                }`}
              >
                <option value="Living">Living</option>
                <option value="Deceased">Deceased</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {lifeStatus === 'Deceased' && (
              <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <strong>Deceased Member &amp; Estate Mode:</strong> Hidden by default when viewing{' '}
                  <strong>Living Only</strong> details (switch the toggle anytime to view). The system also builds an automatic Relevant Documents &amp; Estate Settlement Dossier (PAN, Aadhaar, Death Certificate, claims, bank transmission &amp; nominee updates).
                </div>
              </div>
            )}

            {/* Residential & Office Addresses */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1.5">
                <Home className="w-3.5 h-3.5 text-indigo-600" />
                Residential Address
              </label>
              <textarea
                rows={2}
                value={residentialAddress}
                onChange={(e) => setResidentialAddress(e.target.value)}
                placeholder="Flat / House No., Building, Street, City, State, PIN Code"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-sky-600" />
                Office Address
              </label>
              <textarea
                rows={2}
                value={officeAddress}
                onChange={(e) => setOfficeAddress(e.target.value)}
                placeholder="Company / Clinic / Business Name, Office Floor, Street, City, PIN Code"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes, emergency details, occupation, etc."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Optional Starter IDs when adding a new member */}
          {!isEditing && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                <FileBadge2 className="w-4 h-4" />
                Quick-Add Starter IDs (Optional — auto-saved to Documents tab)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">PAN Number</label>
                  <input
                    type="text"
                    value={pan}
                    onChange={(e) => setPan(e.target.value)}
                    placeholder="ABCDE1234F"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Aadhaar Number</label>
                  <input
                    type="text"
                    value={aadhaar}
                    onChange={(e) => setAadhaar(e.target.value)}
                    placeholder="XXXX XXXX XXXX"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Passport Number</label>
                  <input
                    type="text"
                    value={passportNo}
                    onChange={(e) => setPassportNo(e.target.value)}
                    placeholder="Passport No."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Passport Issue Date</label>
                  <input
                    type="date"
                    value={passportIssue}
                    onChange={(e) => setPassportIssue(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Passport Valid Till</label>
                  <input
                    type="date"
                    value={passportExpiry}
                    onChange={(e) => setPassportExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Driving License No.</label>
                  <input
                    type="text"
                    value={dlNo}
                    onChange={(e) => setDlNo(e.target.value)}
                    placeholder="MH02 ..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">DL Expiry</label>
                  <input
                    type="date"
                    value={dlExpiry}
                    onChange={(e) => setDlExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              {existingContact && onDeleteMemberProfile && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-rose-700">Remove member profile?</span>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDelete}
                      className="px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 cursor-pointer"
                    >
                      {deleting ? 'Removing…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove Profile
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl shadow-sm cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {existingContact ? 'Save Profile' : 'Save Member to Sheet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
