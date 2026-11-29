import React, { useEffect, useState } from 'react';
import { X, UserPlus, Save, Loader2, Trash2, FileBadge2, Heart, ShieldAlert } from 'lucide-react';
import { ContactRecord, MedicalRecord } from '../types/vault';

export type MemberLifeStatus = 'Living' | 'Deceased';

export interface MemberFormPayload {
  shortName: string;
  fullName: string;
  relationship: string;
  dob: string;
  lifeStatus: MemberLifeStatus;
  dateOfPassing: string;
  bloodGroup: string;
  phone: string;
  email: string;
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
  onClose: () => void;
  onSave: (
    payload: MemberFormPayload,
    existingContactId?: string,
    existingBloodId?: string
  ) => Promise<void>;
  onDeleteMemberProfile?: (contactId: string) => Promise<void>;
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

export interface ParsedMemberMeta {
  relationship: string;
  dob: string;
  lifeStatus: MemberLifeStatus;
  dateOfPassing: string;
}

export function parseMemberMeta(residenceField?: string): ParsedMemberMeta {
  const raw = String(residenceField || '').trim();
  if (!raw) {
    return { relationship: '', dob: '', lifeStatus: 'Living', dateOfPassing: '' };
  }
  const parts = raw.split('|').map((s) => s.trim());
  let relationship = '';
  let dob = '';
  let lifeStatus: MemberLifeStatus = 'Living';
  let dateOfPassing = '';

  parts.forEach((p) => {
    const low = p.toLowerCase();
    if (low.startsWith('dob:')) {
      dob = p.slice(4).trim();
    } else if (low.startsWith('rel:')) {
      relationship = p.slice(4).trim();
    } else if (low.startsWith('status:')) {
      const val = p.slice(7).trim().toLowerCase();
      lifeStatus = val === 'deceased' ? 'Deceased' : 'Living';
    } else if (low.startsWith('dod:')) {
      dateOfPassing = p.slice(4).trim();
    } else if (!relationship) {
      relationship = p;
    }
  });
  return { relationship, dob, lifeStatus, dateOfPassing };
}

export function serializeMemberMeta(
  relationship: string,
  dob: string,
  lifeStatus: MemberLifeStatus = 'Living',
  dateOfPassing = ''
): string {
  const parts: string[] = [];
  if (relationship.trim()) parts.push(`Rel: ${relationship.trim()}`);
  if (dob.trim()) parts.push(`DOB: ${dob.trim()}`);
  if (lifeStatus === 'Deceased') {
    parts.push('Status: Deceased');
    if (dateOfPassing.trim()) parts.push(`DOD: ${dateOfPassing.trim()}`);
  }
  return parts.join(' | ');
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  isOpen,
  existingContact,
  existingBloodRecord,
  prefillShortName,
  onClose,
  onSave,
  onDeleteMemberProfile,
}) => {
  const isEditing = Boolean(existingContact || prefillShortName);

  const [shortName, setShortName] = useState('');
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [dob, setDob] = useState('');
  const [lifeStatus, setLifeStatus] = useState<MemberLifeStatus>('Living');
  const [dateOfPassing, setDateOfPassing] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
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
    if (existingContact) {
      const meta = parseMemberMeta(existingContact.residence_address);
      setShortName(existingContact.office_address || existingContact.name.split(' ')[0] || '');
      setFullName(existingContact.name || '');
      setRelationship(meta.relationship);
      setDob(meta.dob);
      setLifeStatus(meta.lifeStatus);
      setDateOfPassing(meta.dateOfPassing);
      setPhone(existingContact.phone || '');
      setEmail(existingContact.email || '');
      setNotes(existingContact.notes || '');
    } else if (prefillShortName) {
      setShortName(prefillShortName);
      setFullName(prefillShortName);
      setRelationship('');
      setDob('');
      setLifeStatus('Living');
      setDateOfPassing('');
      setPhone('');
      setEmail('');
      setNotes('');
    } else {
      setShortName('');
      setFullName('');
      setRelationship('');
      setDob('');
      setLifeStatus('Living');
      setDateOfPassing('');
      setPhone('');
      setEmail('');
      setNotes('');
    }
    setBloodGroup(existingBloodRecord?.dosage_or_id || '');
    setPan('');
    setAadhaar('');
    setPassportNo('');
    setPassportIssue('');
    setPassportExpiry('');
    setDlNo('');
    setDlExpiry('');
    setError('');
    setConfirmDelete(false);
  }, [isOpen, existingContact, existingBloodRecord, prefillShortName]);

  if (!isOpen) return null;

  const handleFullNameChange = (val: string) => {
    setFullName(val);
    if (!existingContact && !prefillShortName) {
      const first = val.trim().split(/\s+/)[0] || '';
      setShortName(first);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanFull = fullName.trim();
    const cleanShort = (shortName.trim() || cleanFull.split(/\s+/)[0] || '').trim();
    if (!cleanFull || !cleanShort) {
      setError('Please enter the member’s full name.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          shortName: cleanShort,
          fullName: cleanFull,
          relationship,
          dob,
          lifeStatus,
          dateOfPassing: lifeStatus === 'Deceased' ? dateOfPassing : '',
          bloodGroup,
          phone: phone.trim(),
          email: email.trim(),
          notes: notes.trim(),
          pan: pan.trim().toUpperCase(),
          aadhaar: aadhaar.trim(),
          passportNo: passportNo.trim().toUpperCase(),
          passportIssue,
          passportExpiry,
          dlNo: dlNo.trim().toUpperCase(),
          dlExpiry,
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
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {existingContact
                  ? `Edit Member Profile — ${existingContact.name}`
                  : prefillShortName
                  ? `Complete Profile — ${prefillShortName}`
                  : 'Add New Family Member'}
              </h2>
              <p className="text-xs text-slate-500">
                Saved directly to your Google Sheet &amp; immediately available across all filters
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Member Status (Living / Deceased) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Member Status</label>
              <select
                value={lifeStatus}
                onChange={(e) => setLifeStatus(e.target.value as MemberLifeStatus)}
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

            {lifeStatus === 'Deceased' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Date of Passing (Optional)
                </label>
                <input
                  type="date"
                  value={dateOfPassing}
                  onChange={(e) => setDateOfPassing(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            ) : (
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
            )}

            {lifeStatus === 'Deceased' && (
              <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <strong>Automatic Document &amp; Estate Relevance Activated:</strong> Once saved as{' '}
                  <strong>Deceased</strong>, the system will automatically identify relevant IDs to retain for claims &amp; final tax filing (PAN, Aadhaar, Death Certificate), life insurance claims, bank/PPF/demat transmission, Will executors, nominee updates needed on other members&apos; records, and cards/IDs to cancel — while suppressing irrelevant renewal alerts.
                </div>
              </div>
            )}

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

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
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
