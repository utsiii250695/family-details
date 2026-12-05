import React, { useMemo } from 'react';
import {
  X,
  FileCheck2,
  Landmark,
  ScrollText,
  CreditCard,
  Users,
  Plus,
  Printer,
  HeartPulse,
  CheckCircle2,
  AlertTriangle,
  Home,
  Building2,
} from 'lucide-react';
import { TableName, VaultData } from '../types/vault';
import { formatDate, formatINR, matchesMemberFilter, matchesPrimaryPerson } from '../utils/formatters';
import { SensitiveValue } from './SensitiveValue';

interface DeceasedDossierModalProps {
  isOpen: boolean;
  shortName: string;
  fullName: string;
  dateOfPassing: string;
  residentialAddress?: string;
  officeAddress?: string;
  data: VaultData;
  privacyMode: boolean;
  onClose: () => void;
  onQuickAdd: (table: TableName, defaults: Record<string, string | number>) => void;
}

export interface DocumentRelevanceResult {
  tier: 'essential' | 'cancel' | 'archive';
  badge: string;
  reason: string;
}

/**
 * Classifies how relevant a document is when its holder is marked Deceased.
 */
export function classifyDeceasedDocument(docType: string): DocumentRelevanceResult {
  const t = (docType || '').toLowerCase();
  if (t.includes('death certificate') || t.includes('succession') || t.includes('probate')) {
    return {
      tier: 'essential',
      badge: 'Primary Legal Proof',
      reason: 'Core document required by banks, insurers, demat & authorities for every settlement.',
    };
  }
  if (t.includes('pan')) {
    return {
      tier: 'essential',
      badge: 'Keep for Claims & Final ITR',
      reason: 'Required for legal heir ITR filing, insurance claims & bank/demat transmission. Surrender only after all settlements close.',
    };
  }
  if (t.includes('aadhaar') || t.includes('aadhar')) {
    return {
      tier: 'essential',
      badge: 'Keep for KYC & Claims',
      reason: 'Needed for death certificate verification, EPF/PPF/insurance KYC; lock biometrics & deactivate via UIDAI once claims settle.',
    };
  }
  if (t.includes('ration')) {
    return {
      tier: 'essential',
      badge: 'Update Family Record',
      reason: 'Submit death certificate to update/remove member from the family Ration Card.',
    };
  }
  if (t.includes('credit card') || t.includes('debit card')) {
    return {
      tier: 'cancel',
      badge: 'Cancel Immediately',
      reason: 'Notify issuing bank to block/cancel card, stop auto-debits, and settle final statement.',
    };
  }
  if (t.includes('election') || t.includes('voter')) {
    return {
      tier: 'cancel',
      badge: 'Remove from Roll (Form 7)',
      reason: 'Submit Form 7 on Voter Portal to remove name from the electoral roll.',
    };
  }
  if (t.includes('club') || t.includes('professional')) {
    return {
      tier: 'cancel',
      badge: 'Cancel / Transfer Membership',
      reason: 'Inform club/body to stop renewal fees or check spouse/family transfer rights.',
    };
  }
  if (t.includes('passport')) {
    return {
      tier: 'archive',
      badge: 'Archive / No Renewal Needed',
      reason: 'No longer valid for travel; keep copy for records / surrender if requested.',
    };
  }
  if (t.includes('driving')) {
    return {
      tier: 'archive',
      badge: 'Archive / No Renewal Needed',
      reason: 'No longer active; renewal reminders are automatically disabled.',
    };
  }
  return {
    tier: 'archive',
    badge: 'Review & Archive',
    reason: 'Review whether needed for estate records or safe to archive.',
  };
}

export const DeceasedDossierModal: React.FC<DeceasedDossierModalProps> = ({
  isOpen,
  shortName,
  fullName,
  dateOfPassing,
  residentialAddress,
  officeAddress,
  data,
  privacyMode,
  onClose,
  onQuickAdd,
}) => {
  const money = (v: number | string | undefined) => (privacyMode ? '₹ •••••' : formatINR(v));

  const analysis = useMemo(() => {
    // 1. Member's Documents classified by relevance
    const memberDocs = data.Documents.filter((d) => matchesPrimaryPerson(d.member, shortName));
    const hasDeathCert = memberDocs.some((d) => d.doc_type.toLowerCase().includes('death certificate'));
    const essentialDocs = memberDocs.filter((d) => classifyDeceasedDocument(d.doc_type).tier === 'essential');
    const cancelDocs = memberDocs.filter((d) => classifyDeceasedDocument(d.doc_type).tier === 'cancel');
    const archiveDocs = memberDocs.filter((d) => classifyDeceasedDocument(d.doc_type).tier === 'archive');

    // 2. Member's own Will
    const ownWill = data.Wills.find((w) => matchesPrimaryPerson(w.testator, shortName)) || null;

    // 3. Life Insurance & Jeevan Dhara policies HELD by deceased (Death Claim!)
    const policiesToClaim = data.Life_Insurance.filter(
      (p) =>
        (p.status === 'Active' || p.status === 'Paid-Up' || p.status === 'Annuity') &&
        matchesPrimaryPerson(p.holder, shortName)
    );

    // 4. Bank, PPF, NSS, Demat, EPF accounts involving deceased
    const memberAccounts = data.Bank_Accounts.filter((b) => matchesMemberFilter([b.holders], shortName));

    // 5. Active FDs & Active Provisions involving deceased
    const activeFDs = data.Fixed_Deposits.filter(
      (f) => f.status === 'Active' && matchesMemberFilter([f.holder, f.joint_holder], shortName)
    );
    const activeProvisions = data.Premium_Provisions.filter(
      (p) => p.status === 'Active' && matchesMemberFilter([p.holder], shortName)
    );

    // 6. Bank Lockers involving deceased
    const lockers = data.Lockers_Utilities.filter(
      (l) =>
        l.item_type.toLowerCase().includes('locker') &&
        (matchesMemberFilter([l.holders], shortName) || String(l.holders || '').toLowerCase() === 'all')
    );

    // 7. Mediclaim policies covering deceased
    const mediclaim = data.Mediclaim.filter((m) => matchesMemberFilter([m.members_cover], shortName));

    // 8. NOMINEE / BENEFICIARY UPDATES NEEDED on OTHER family members' records!
    const nomineeOnPolicies = data.Life_Insurance.filter(
      (p) =>
        p.status !== 'Matured' &&
        !matchesPrimaryPerson(p.holder, shortName) &&
        matchesMemberFilter([p.nominee], shortName)
    );
    const nomineeOnJeevanDhara = data.Jeevan_Dhara.filter((j) =>
      matchesMemberFilter([j.first_nominee, j.second_nominee], shortName)
    );
    const nomineeOnBanks = data.Bank_Accounts.filter(
      (b) => !matchesMemberFilter([b.holders], shortName) && matchesMemberFilter([b.nominee], shortName)
    );
    const beneficiaryInOtherWills = data.Wills.filter(
      (w) =>
        !matchesPrimaryPerson(w.testator, shortName) &&
        matchesMemberFilter([w.primary_bequest, w.fallback_chain, w.executors], shortName)
    );

    // 9. Medical cards & medicines (Archive / Stop)
    const medicalItems = data.Medical.filter(
      (m) => m.record_type !== 'Blood Group' && matchesPrimaryPerson(m.member, shortName)
    );

    return {
      hasDeathCert,
      essentialDocs,
      cancelDocs,
      archiveDocs,
      ownWill,
      policiesToClaim,
      memberAccounts,
      activeFDs,
      activeProvisions,
      lockers,
      mediclaim,
      nomineeOnPolicies,
      nomineeOnJeevanDhara,
      nomineeOnBanks,
      beneficiaryInOtherWills,
      medicalItems,
    };
  }, [data, shortName]);

  if (!isOpen) return null;

  const totalActionItems =
    (analysis.hasDeathCert ? 0 : 1) +
    analysis.policiesToClaim.length +
    analysis.memberAccounts.length +
    analysis.activeFDs.length +
    analysis.cancelDocs.length +
    analysis.nomineeOnPolicies.length +
    analysis.nomineeOnBanks.length +
    analysis.beneficiaryInOtherWills.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-5">
      <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-700 text-slate-200">
                Deceased · Estate &amp; Document Relevance
              </span>
              {dateOfPassing && (
                <span className="text-xs font-semibold text-amber-200">
                  Date of Death: {formatDate(dateOfPassing)}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold mt-1">{fullName} — Relevant Documents &amp; Action Plan</h2>
            <p className="text-xs text-slate-400">
              Automatically scanned all 13 vault tabs · {totalActionItems} key settlement / update items identified
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs">
          {/* Last Recorded Residential & Office Addresses (for claims & legal forms) */}
          {(residentialAddress || officeAddress) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {residentialAddress && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                  <Home className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Last Residential Address
                    </div>
                    <p className="text-xs text-slate-800 mt-0.5 whitespace-pre-line">{residentialAddress}</p>
                  </div>
                </div>
              )}
              {officeAddress && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Last Office Address
                    </div>
                    <p className="text-xs text-slate-800 mt-0.5 whitespace-pre-line">{officeAddress}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Missing Death Certificate Prompt */}
          {!analysis.hasDeathCert && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-rose-900">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Death Certificate Not Yet Recorded</div>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Record the Municipal Death Certificate registration number here so all family members have it handy for bank, LIC, PPF &amp; demat claims.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onQuickAdd('Documents', {
                    doc_type: 'Death Certificate',
                    member: shortName,
                    issue_date: dateOfPassing || '',
                    status: 'Keep for Claims',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Death Certificate
              </button>
            </div>
          )}

          {/* SECTION 1: ESSENTIAL DOCUMENTS TO RETAIN FOR CLAIMS & TAX */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-emerald-600" />
              1. Essential Documents to Keep Ready (Claims, Transmission &amp; Final ITR)
            </h3>
            {analysis.essentialDocs.length === 0 ? (
              <p className="text-slate-400 italic pl-6">No PAN, Aadhaar, Death Certificate, or Ration Card found for {shortName}.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysis.essentialDocs.map((doc) => {
                  const info = classifyDeceasedDocument(doc.doc_type);
                  return (
                    <div key={doc._id} className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{doc.doc_type}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          {info.badge}
                        </span>
                      </div>
                      <SensitiveValue value={doc.number} privacyMode={privacyMode} />
                      <p className="text-[11px] text-slate-600">{info.reason}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* SECTION 2: WILL & ESTATE EXECUTION */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-indigo-600" />
              2. Will &amp; Estate Execution
            </h3>
            {analysis.ownWill ? (
              <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-indigo-950">
                    Will of {analysis.ownWill.testator} (Dated {formatDate(analysis.ownWill.will_date)})
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                    {analysis.ownWill.execution_status}
                  </span>
                </div>
                <p className="text-slate-700">
                  <strong>Primary Bequest:</strong> {analysis.ownWill.primary_bequest}
                </p>
                <p className="text-slate-700">
                  <strong>Executors to Contact:</strong> {analysis.ownWill.executors}
                </p>
                {analysis.ownWill.flagged_issues && (
                  <p className="text-rose-700 bg-rose-50 p-2 rounded-lg border border-rose-200">
                    <strong>Note / Legal Flags:</strong> {analysis.ownWill.flagged_issues}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
                No Will recorded for {fullName} in the vault. Asset transmission will follow nominee records / legal heir succession.
              </div>
            )}
          </section>

          {/* SECTION 3: FINANCIAL CLAIMS & ACCOUNT TRANSMISSION */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Landmark className="w-4 h-4 text-sky-600" />
              3. Financial Claims, Bank Transmission &amp; Closures
            </h3>

            {/* Life Policies Held */}
            {analysis.policiesToClaim.length > 0 && (
              <div className="rounded-xl border border-indigo-200 overflow-hidden">
                <div className="px-4 py-2 bg-indigo-50 text-indigo-900 font-bold flex items-center justify-between">
                  <span>Life Insurance Death / Annuity Claims ({analysis.policiesToClaim.length})</span>
                  <span>Submit Death Cert + Policy Bond + Nominee KYC</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {analysis.policiesToClaim.map((p) => (
                    <div key={p._id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">{p.insurer}</span> · {p.policy_type} (
                        <SensitiveValue value={p.policy_no} privacyMode={false} />)
                        <div className="text-[11px] text-slate-500">Nominee: {p.nominee || 'Not listed'}</div>
                      </div>
                      <div className="font-bold text-emerald-700">{money(p.sum_assured)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bank, PPF, NSS, Demat, EPF Accounts */}
            {analysis.memberAccounts.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2 bg-slate-100 text-slate-800 font-bold flex items-center justify-between">
                  <span>Bank, PPF, NSS, Demat &amp; EPF Accounts ({analysis.memberAccounts.length})</span>
                  <span>Delete Deceased Name / Transmit / Close PPF</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {analysis.memberAccounts.map((a) => {
                    const isPPF = a.category === 'PPF';
                    const isJoint = /and|,/i.test(a.holders);
                    return (
                      <div key={a._id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-700 mr-1.5">
                            {a.category}
                          </span>
                          <span className="font-semibold text-slate-900">{a.bank_name}</span> ({a.branch}) ·{' '}
                          <SensitiveValue value={a.account_no} privacyMode={privacyMode} />
                          <div className="text-[11px] text-slate-500">
                            Holders: {a.holders} · Nominee: {a.nominee || 'None recorded'}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPPF
                              ? 'bg-rose-100 text-rose-700'
                              : isJoint
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isPPF
                            ? 'Mandatory PPF Closure'
                            : isJoint
                            ? 'Joint — Request Name Deletion'
                            : 'Sole — Claim via Nominee/Heir'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Active FDs, Active Provisions & Lockers */}
            {(analysis.activeFDs.length > 0 || analysis.activeProvisions.length > 0 || analysis.lockers.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysis.activeFDs.map((f) => (
                  <div key={f._id} className="p-3 rounded-xl bg-amber-50/60 border border-amber-200">
                    <div className="font-bold text-slate-900">
                      Active FD: {f.bank} (<SensitiveValue value={f.account_no} privacyMode={privacyMode} />)
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Principal {money(f.principal)} · Matures {formatDate(f.maturity_date)} · Jt: {f.joint_holder || 'Sole'}
                    </div>
                  </div>
                ))}
                {analysis.lockers.map((l) => (
                  <div key={l._id} className="p-3 rounded-xl bg-amber-50/60 border border-amber-200">
                    <div className="font-bold text-slate-900">
                      Bank Locker: {l.provider} — {l.identifier_no}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Holders: {l.holders} · Notify branch for survivor access / name deletion.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* SECTION 4: NOMINEE & BENEFICIARY UPDATES NEEDED ON SURVIVING MEMBERS' RECORDS */}
          {(analysis.nomineeOnPolicies.length > 0 ||
            analysis.nomineeOnJeevanDhara.length > 0 ||
            analysis.nomineeOnBanks.length > 0 ||
            analysis.beneficiaryInOtherWills.length > 0) && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-600" />
                4. Update Nominee / Beneficiary on Surviving Members&apos; Records
              </h3>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-amber-950">
                <p className="text-[11px] text-amber-800">
                  {fullName} is still listed as a <strong>Nominee / Beneficiary</strong> on the following records — update these to a living nominee:
                </p>
                <ul className="space-y-1.5 list-disc list-inside">
                  {analysis.nomineeOnPolicies.map((p) => (
                    <li key={p._id}>
                      <strong>Life Policy:</strong> {p.holder}&apos;s {p.insurer} ({p.policy_no}) — currently lists <em>{p.nominee}</em>
                    </li>
                  ))}
                  {analysis.nomineeOnJeevanDhara.length > 0 && (
                    <li>
                      <strong>LIC Jeevan Dhara:</strong> {analysis.nomineeOnJeevanDhara.length} policies list {shortName} as 1st/2nd nominee (
                      {analysis.nomineeOnJeevanDhara.map((j) => j.policy_no).slice(0, 4).join(', ')}
                      {analysis.nomineeOnJeevanDhara.length > 4 ? '…' : ''})
                    </li>
                  )}
                  {analysis.nomineeOnBanks.map((b) => (
                    <li key={b._id}>
                      <strong>{b.category} ({b.bank_name}):</strong> {b.holders}&apos;s account ({b.account_no}) — currently lists <em>{b.nominee}</em>
                    </li>
                  ))}
                  {analysis.beneficiaryInOtherWills.map((w) => (
                    <li key={w._id}>
                      <strong>Will Revision Needed:</strong> {w.testator}&apos;s Will mentions {shortName} in bequests/fallback.
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* SECTION 5: CARDS, IDs, MEDICLAIM & MEDICINES TO CANCEL / ARCHIVE */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-rose-600" />
              5. Cancel, Surrender &amp; Archive (No Longer Active)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.cancelDocs.map((doc) => {
                const info = classifyDeceasedDocument(doc.doc_type);
                return (
                  <div key={doc._id} className="p-3 rounded-xl bg-rose-50/50 border border-rose-200 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{doc.doc_type}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                        {info.badge}
                      </span>
                    </div>
                    <SensitiveValue value={doc.number} privacyMode={privacyMode} />
                    <p className="text-[11px] text-slate-600">{info.reason}</p>
                  </div>
                );
              })}

              {analysis.archiveDocs.map((doc) => {
                const info = classifyDeceasedDocument(doc.doc_type);
                return (
                  <div key={doc._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">{doc.doc_type}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700">
                        {info.badge}
                      </span>
                    </div>
                    <SensitiveValue value={doc.number} privacyMode={privacyMode} />
                    <p className="text-[11px] text-slate-500">{info.reason}</p>
                  </div>
                );
              })}

              {analysis.mediclaim.map((m) => (
                <div key={m._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5 text-rose-500" /> Mediclaim: {m.insurer_tpa}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                      Update at Renewal
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Policy {m.policy_no} · Claim any final hospital bills, then remove member before renewal.
                  </div>
                </div>
              ))}

              {analysis.medicalItems.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">
                      Hospital Cards &amp; Medications ({analysis.medicalItems.length} items)
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700">
                      Archive / Surrender CGHS
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Stop pharmacy refills. If CGHS / corporate medical card is held, notify issuing office to surrender.
                  </p>
                </div>
              )}
            </div>
          </section>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-[11px] text-slate-500">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Passport &amp; Driving License expiry alerts are automatically silenced for deceased members across the vault.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
