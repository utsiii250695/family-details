import { TableName } from '../types/vault';
import type { MemberFormPayload } from '../components/AddMemberModal';

export type ScanTarget = 'Family_Member' | TableName;

export interface ParsedExtractionResult {
  target: ScanTarget;
  detectedLabel: string;
  confidence: 'high' | 'medium' | 'low';
  fields: Record<string, string | number>;
  /** All extracted records (1 for single-item docs, N for multi-row schedules/tables) */
  records: Record<string, string | number>[];
  memberPrefill: Partial<MemberFormPayload>;
  highlights: { label: string; value: string }[];
  rawText: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidYMD(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/**
 * Normalizes Indian / international date strings (DD/MM/YYYY, DD-MMM-YYYY, YYYY-MM-DD, etc.)
 * into ISO YYYY-MM-DD.
 */
export function normalizeDateToISO(raw?: string): string {
  if (!raw) return '';
  const s = raw.trim().replace(/\s+/g, ' ');

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/\b((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) {
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (isValidYMD(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  m = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.]((?:19|20)\d{2})\b/);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
    if (isValidYMD(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
    // Fallback if MM/DD/YYYY
    if (isValidYMD(y, d, mo)) return `${y}-${pad2(d)}-${pad2(mo)}`;
  }

  // DD MMM YYYY / DD-MMM-YYYY / DD MMMM YYYY (e.g. 12 Oct 2026 or 21st Apr, 1993)
  m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s,-]+([A-Za-z]{3,9})[\s,-]+((?:19|20)\d{2})\b/);
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_MAP[m[2].toLowerCase()];
    const y = Number(m[3]);
    if (mo && isValidYMD(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  // MMM DD, YYYY (e.g. Oct 12, 2026)
  m = s.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+((?:19|20)\d{2})\b/);
  if (m) {
    const mo = MONTH_MAP[m[1].toLowerCase()];
    const d = Number(m[2]);
    const y = Number(m[3]);
    if (mo && isValidYMD(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  // DD/MM/YY
  m = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})\b/);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]);
    const yy = Number(m[3]);
    const y = yy >= 40 ? 1900 + yy : 2000 + yy;
    if (isValidYMD(y, mo, d)) return `${y}-${pad2(mo)}-${pad2(d)}`;
  }

  return '';
}

/**
 * Parses Indian currency strings like "₹ 15,00,000.00", "Rs. 2.5 Lakhs", "INR 50,000/-".
 */
export function parseIndianAmount(raw?: string): number | '' {
  if (!raw) return '';
  const cleaned = raw.replace(/\/-$/, '').trim();
  const numMatch = cleaned.match(/(\d[\d,]*(?:\.\d+)?)\s*(crore|cr|lakh|lakhs|lac|lacs|k)?/i);
  if (!numMatch) return '';
  const base = parseFloat(numMatch[1].replace(/,/g, ''));
  if (Number.isNaN(base)) return '';
  const unit = (numMatch[2] || '').toLowerCase();
  if (unit === 'crore' || unit === 'cr') return Math.round(base * 10000000);
  if (unit.startsWith('la')) return Math.round(base * 100000);
  if (unit === 'k') return Math.round(base * 1000);
  return Math.round(base * 100) / 100;
}

function cleanLine(s: string): string {
  return s.replace(/[ \t]+/g, ' ').trim();
}

function cleanExtractedName(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/^[:\-\s.]+/, '')
    .replace(/\b(?:s\/o|d\/o|w\/o|c\/o|dob|date of birth|gender|male|female|age|pan|aadhaar)\b.*$/i, '')
    .replace(/[^A-Za-z.\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 80) return '';
  return cleaned;
}

/**
 * Extracts a labeled value on the same line or the immediately following line.
 */
function matchLabeledValue(text: string, labelPatterns: string[]): string {
  const lines = text.split(/\r?\n/).map(cleanLine);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pat of labelPatterns) {
      const re = new RegExp(`(?:^|\\b)(?:${pat})\\s*[:\\-–]?\\s*(.*)$`, 'i');
      const m = line.match(re);
      if (m) {
        const inline = (m[1] || '').trim();
        if (inline && !/^[:\-–]+$/.test(inline)) {
          return inline;
        }
        // Look at next non-empty line if label was standalone
        if (i + 1 < lines.length && lines[i + 1]) {
          return lines[i + 1];
        }
      }
    }
  }
  return '';
}

const STOP_ADDR_LINE_RE =
  /^(?:office\s*address|work\s*address|business\s*address|residential\s*address|residence\s*address|home\s*address|permanent\s*address|phone|mobile|tel|contact|email|e-mail|pan\b|aadhaa?r|passport|date of|dob\b|dod\b|nominee|policy|account|ifsc|signature|authorized|place of issue|www\.|http|help@|toll\s*free)/i;

/**
 * Extracts multi-line address block following one of the given label patterns.
 */
export function extractLabeledAddress(text: string, labelPatterns: string[]): string {
  const lines = text.split(/\r?\n/).map(cleanLine);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pat of labelPatterns) {
      const re = new RegExp(`(?:^|\\b)(?:${pat})\\s*[:\\-–]\\s*(.*)$`, 'i');
      const m = line.match(re);
      if (m) {
        const collected: string[] = [];
        const firstPart = (m[1] || '').trim();
        if (firstPart) collected.push(firstPart);
        let foundPin = /\b[1-9]\d{5}\b/.test(firstPart);
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
          const next = lines[j];
          if (!next) {
            if (collected.length > 0) break;
            continue;
          }
          if (STOP_ADDR_LINE_RE.test(next)) break;
          collected.push(next);
          if (/\b[1-9]\d{5}\b/.test(next)) {
            foundPin = true;
            break;
          }
          if (foundPin && collected.length >= 3) break;
        }
        const joined = collected.join(', ').replace(/,\s*,/g, ', ').replace(/\s+/g, ' ').trim();
        if (joined.length >= 8) return joined;
      }
    }
  }
  return '';
}

function extractPhone(text: string): string {
  const labeled = matchLabeledValue(text, ['mobile\\s*(?:no\\.?|number)?', 'phone\\s*(?:no\\.?|number)?', 'contact\\s*(?:no\\.?)?', 'tel']);
  const m1 = labeled.match(/(?:\+91[\s-]?)?[6-9]\d{9}\b/);
  if (m1) return m1[0].replace(/\s+/g, ' ').trim();
  const m2 = text.match(/(?:\+91[\s-]?)[6-9]\d{9}\b/);
  if (m2) return m2[0].replace(/\s+/g, ' ').trim();
  const m3 = text.match(/\b[6-9]\d{9}\b/);
  return m3 ? m3[0] : '';
}

function extractEmail(text: string): string {
  const m = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  return m ? m[0].toLowerCase() : '';
}

function extractBloodGroup(text: string): string {
  const labeled = matchLabeledValue(text, ['blood\\s*group', 'blood\\s*type', 'b\\.?g\\.?']);
  const pattern = /(?:^|[\s:(])(AB|A|B|O)\s*([+-]|pos(?:itive)?|neg(?:ative)?)(?=$|[\s,.;)])/i;
  const m = labeled ? labeled.match(pattern) : null;
  if (m) {
    const grp = m[1].toUpperCase();
    const sign = m[2].toLowerCase().startsWith('n') || m[2] === '-' ? '-' : '+';
    return `${grp}${sign}`;
  }
  // Unlabeled fallback: only match explicit "+ve / -ve / positive / negative" so flat numbers like "A-101" never false-match
  const m2 = text.match(/(?:^|[\s:(])(AB|A|B|O)\s*(\+ve|-ve|pos(?:itive)?|neg(?:ative)?)(?=$|[\s,.;)])/i);
  if (!m2) return '';
  const grp = m2[1].toUpperCase();
  const sign = m2[2].toLowerCase().startsWith('n') || m2[2].startsWith('-') ? '-' : '+';
  return `${grp}${sign}`;
}

function extractPan(text: string): string {
  const m = text.toUpperCase().match(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/);
  return m ? m[0] : '';
}

function extractAadhaar(text: string): string {
  // Prefer formatted 4-4-4 digits starting with 2-9 (UIDAI rule; avoids 16-digit VIDs & card numbers)
  const m1 = text.match(/(?<!\d)([2-9]\d{3}[\s-]\d{4}[\s-]\d{4})(?!\d)/);
  if (m1) return m1[1].replace(/-/g, ' ');
  const labeled = matchLabeledValue(text, ['aadhaa?r\\s*(?:no\\.?|number)?', 'uid\\s*(?:no\\.?)?']);
  const m2 = labeled.match(/(?<!\d)([2-9]\d{11})(?!\d)/);
  if (m2) {
    const d = m2[1];
    return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8, 12)}`;
  }
  return '';
}

function extractDrivingLicense(text: string): string {
  const m = text.toUpperCase().match(/\b([A-Z]{2}[-\s]?\d{2}[-\s]?(?:19|20)\d{2}\d{7})\b/);
  if (m) return m[1].replace(/\s+/g, ' ');
  const m2 = text.toUpperCase().match(/\b([A-Z]{2}\d{2}\s?\d{11})\b/);
  return m2 ? m2[1] : '';
}

interface MrzParsed {
  passportNo: string;
  fullName: string;
  dob: string;
  expiryDate: string;
}

function parsePassportMRZ(text: string): MrzParsed | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, '').toUpperCase())
    .filter((l) => l.length >= 30);

  let line1 = '';
  let line2 = '';
  for (let i = 0; i < lines.length; i++) {
    if (/^P<[A-Z]{3}/.test(lines[i])) {
      line1 = lines[i];
      if (i + 1 < lines.length) line2 = lines[i + 1];
      break;
    }
  }
  if (!line1 || !line2) return null;

  const nameRaw = line1.slice(5);
  const [surnameRaw, givenRaw] = nameRaw.split('<<');
  const surname = (surnameRaw || '').replace(/<+/g, ' ').trim();
  const given = (givenRaw || '').replace(/<+/g, ' ').trim();
  const fullName = [given, surname]
    .filter(Boolean)
    .join(' ')
    .replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase());

  const passportNo = line2.slice(0, 9).replace(/</g, '').trim();
  const dobYYMMDD = line2.slice(13, 19);
  const expYYMMDD = line2.slice(21, 27);

  const parseYYMMDD = (s: string, isExpiry: boolean): string => {
    if (!/^\d{6}$/.test(s)) return '';
    const yy = Number(s.slice(0, 2));
    const mm = Number(s.slice(2, 4));
    const dd = Number(s.slice(4, 6));
    const currYY = new Date().getFullYear() % 100;
    const yyyy = isExpiry ? 2000 + yy : yy > currYY ? 1900 + yy : 2000 + yy;
    return isValidYMD(yyyy, mm, dd) ? `${yyyy}-${pad2(mm)}-${pad2(dd)}` : '';
  };

  return {
    passportNo,
    fullName,
    dob: parseYYMMDD(dobYYMMDD, false),
    expiryDate: parseYYMMDD(expYYMMDD, true),
  };
}

function detectInsurer(text: string): string {
  const low = text.toLowerCase();
  if (low.includes('life insurance corporation') || /\blic\b/.test(low)) return 'LIC';
  if (low.includes('hdfc life') || low.includes('hdfc standard')) return 'HDFC Life';
  if (low.includes('icici prudential') || low.includes('icici pru')) return 'ICICI Prudential';
  if (low.includes('tata aia')) return 'TATA AIA';
  if (low.includes('pramerica')) return 'Pramerica Life';
  if (low.includes('max life')) return 'Max Life';
  if (low.includes('sbi life')) return 'SBI Life';
  return 'Other';
}

function detectBankName(text: string): string {
  const banks = [
    'HDFC Bank',
    'ICICI Bank',
    'State Bank of India',
    'SBI',
    'Axis Bank',
    'Kotak Mahindra Bank',
    'Bank of Baroda',
    'Punjab National Bank',
    'Canara Bank',
    'Union Bank of India',
    'IndusInd Bank',
    'IDFC FIRST Bank',
    'Yes Bank',
    'Bank of India',
    'Central Bank of India',
    'Federal Bank',
    'Standard Chartered',
    'Citibank',
    'HSBC',
    'Post Office',
    'Zerodha',
    'ICICI Direct',
    'HDFC Securities',
    'Motilal Oswal',
    'Sharekhan',
    'EPFO',
  ];
  const low = text.toLowerCase();
  for (const b of banks) {
    if (low.includes(b.toLowerCase())) return b === 'State Bank of India' ? 'SBI' : b;
  }
  return '';
}

function extractCommonMemberPrefill(text: string): Partial<MemberFormPayload> {
  const prefill: Partial<MemberFormPayload> = {};
  const mrz = parsePassportMRZ(text);

  const rawName =
    mrz?.fullName ||
    cleanExtractedName(
      matchLabeledValue(text, [
        'name of (?:the )?deceased',
        'deceased name',
        'policy\\s*holder(?:\\s*name)?',
        'life\\s*assured',
        'proposer\\s*name',
        'account\\s*holder(?:\\s*name)?',
        'full\\s*name',
        'holder\\s*name',
        'card\\s*holder',
        'name',
      ])
    );

  if (rawName) {
    prefill.fullName = rawName;
    prefill.shortName = rawName.split(/\s+/)[0] || '';
  }

  const dobRaw =
    mrz?.dob ||
    matchLabeledValue(text, ['date of birth', 'd\\.?o\\.?b\\.?', 'birth\\s*date', 'born']);
  const dobIso = normalizeDateToISO(dobRaw);
  if (dobIso) prefill.dob = dobIso;

  const dodRaw = matchLabeledValue(text, [
    'date of death',
    'date of passing',
    'date of demise',
    'd\\.?o\\.?d\\.?',
    'died on',
    'expired on',
  ]);
  const dodIso = normalizeDateToISO(dodRaw);
  if (dodIso) {
    prefill.dateOfDeath = dodIso;
    prefill.dateOfPassing = dodIso;
    prefill.lifeStatus = 'Deceased';
  }

  const resAddr = extractLabeledAddress(text, [
    'residential\\s*address',
    'residence\\s*address',
    'home\\s*address',
    'permanent\\s*address',
    'present\\s*address',
    'communication\\s*address',
    'correspondence\\s*address',
    'address of (?:the )?deceased',
    'address',
  ]);
  if (resAddr) prefill.residentialAddress = resAddr;

  const offAddr = extractLabeledAddress(text, [
    'office\\s*address',
    'work\\s*address',
    'business\\s*address',
    'company\\s*address',
    'employer\\s*address',
    'clinic\\s*address',
    'registered\\s*office',
  ]);
  if (offAddr) prefill.officeAddress = offAddr;

  const phone = extractPhone(text);
  if (phone) prefill.phone = phone;

  const email = extractEmail(text);
  if (email) prefill.email = email;

  const bg = extractBloodGroup(text);
  if (bg) prefill.bloodGroup = bg;

  const pan = extractPan(text);
  if (pan) prefill.pan = pan;

  const aadhaar = extractAadhaar(text);
  if (aadhaar) prefill.aadhaar = aadhaar;

  const dl = extractDrivingLicense(text);
  if (dl) prefill.dlNo = dl;

  if (mrz?.passportNo) {
    prefill.passportNo = mrz.passportNo;
    if (mrz.expiryDate) prefill.passportExpiry = mrz.expiryDate;
  }

  return prefill;
}

function autoDetectTarget(text: string, fileName = ''): { target: ScanTarget; subType: string } {
  const low = `${fileName}\n${text}`.toLowerCase();

  // 1. Death Certificate
  if (
    /death\s*certificate|certificate\s*of\s*death|registrar\s*of\s*births\s*(?:&|and)\s*deaths|date\s*of\s*death|date\s*of\s*demise/.test(
      low
    )
  ) {
    return { target: 'Documents', subType: 'Death Certificate' };
  }

  // 2. Passport
  if (/republic\s*of\s*india[\s\S]{0,80}passport|p<ind|passport\s*no\.?|date\s*of\s*expiry[\s\S]{0,60}nationality/.test(low)) {
    return { target: 'Documents', subType: 'Passport' };
  }

  // 3. Driving License
  if (/driving\s*licen[cs]e|motor\s*vehicles|transport\s*department/.test(low) || Boolean(extractDrivingLicense(text))) {
    return { target: 'Documents', subType: 'Driving License' };
  }

  // 4. PAN Card
  if (/income\s*tax\s*department|permanent\s*account\s*number/.test(low)) {
    return { target: 'Documents', subType: 'PAN Card' };
  }

  // 5. Aadhaar Card
  if (/unique\s*identification|uidai|aadhaa?r|mera\s*aadhaa?r/.test(low) || Boolean(extractAadhaar(text))) {
    return { target: 'Documents', subType: 'Aadhaar Card' };
  }

  // 6. Will / Testament
  if (/last\s*will\s*(?:and|&)\s*testament|bequeath|testator/.test(low)) {
    return { target: 'Wills', subType: 'Will Record' };
  }

  // 6b. Mumbai Property / Share Certificate / Index II / BMC Property Tax / Sale Deed
  if (
    /share\s*certificate|co[\s-]?op(?:erative)?\s*housing\s*society|\bchs\b|index\s*(?:ii|2)\b|brihanmumbai|\bbmc\b[\s\S]{0,60}property\s*tax|sac\s*no\.?|distinctive\s*no|maharera|conveyance\s*deed|agreement\s*for\s*sale|leave\s*and\s*licen[cs]e|cts\s*no\.?/.test(
      low
    )
  ) {
    return { target: 'Properties', subType: 'Property / Share Certificate' };
  }

  // 7. Mediclaim / Health Insurance (check before Life Insurance)
  if (
    /mediclaim|health\s*insurance|health\s*policy|family\s*floater|super\s*top[\s-]?up|star\s*health|hdfc\s*ergo|icici\s*lombard|niva\s*bupa|care\s*health|medi\s*assist|vidal\s*health|sum\s*insured/.test(
      low
    )
  ) {
    return { target: 'Mediclaim', subType: 'Mediclaim Policy' };
  }

  // 8. Life Insurance
  if (
    /life\s*insurance|sum\s*assured|life\s*assured|policy\s*schedule|premium\s*paying\s*term|hdfc\s*life|icici\s*prudential|tata\s*aia|sbi\s*life|max\s*life|pramerica|life\s*insurance\s*corporation/.test(
      low
    )
  ) {
    return { target: 'Life_Insurance', subType: 'Life Insurance Policy' };
  }

  // 9. Fixed Deposit
  if (
    /fixed\s*deposit|term\s*deposit|deposit\s*receipt|fd\s*advice|fd\s*receipt|\btdr\b|\bstdr\b|maturity\s*amount[\s\S]{0,120}(?:interest|principal)/.test(
      low
    )
  ) {
    return { target: 'Fixed_Deposits', subType: 'Fixed Deposit Receipt' };
  }

  // 10. Bank / PPF / Demat / EPF Account
  if (
    /\bifsc\b|account\s*statement|savings\s*account|current\s*account|passbook|public\s*provident\s*fund|\bppf\b|demat|bo\s*id|dp\s*id|\buan\b|epfo/.test(
      low
    )
  ) {
    return { target: 'Bank_Accounts', subType: 'Bank / Investment Account' };
  }

  // 11. Utilities / Locker
  if (
    /adani\s*electricity|tata\s*power|msedcl|mahanagar\s*gas|\bmgl\b|\bigl\b|electricity\s*bill|piped\s*gas|bank\s*locker|safe\s*deposit\s*locker/.test(
      low
    )
  ) {
    return { target: 'Lockers_Utilities', subType: 'Locker / Utility' };
  }

  // 12. Medical / Prescription
  if (/prescription|\brx\b|blood\s*group|cghs|dosage|tab\.|cap\.|pathology|hospital\s*id/.test(low)) {
    return { target: 'Medical', subType: 'Medical Record' };
  }

  // Fallback: if PAN regex alone matches
  if (extractPan(text)) {
    return { target: 'Documents', subType: 'PAN Card' };
  }

  // Fallback: if residential or office address / phone / email detected -> Family Member / Contact
  if (extractPhone(text) || extractEmail(text)) {
    return { target: 'Family_Member', subType: 'Member / Contact Profile' };
  }

  return { target: 'Documents', subType: 'Document / Card' };
}

function buildHighlights(fields: Record<string, string | number>): { label: string; value: string }[] {
  return Object.entries(fields)
    .filter(([, v]) => v !== '' && v !== undefined && v !== null)
    .slice(0, 8)
    .map(([k, v]) => ({
      label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value: String(v),
    }));
}

/**
 * Parses extracted raw text (from PDF.js or Tesseract OCR) into structured fields
 * matching a specific Family Vault table or Family Member profile.
 */
export function parseExtractedDocumentText(
  rawText: string,
  forcedTarget: ScanTarget | 'auto' = 'auto',
  fileName = ''
): ParsedExtractionResult {
  const text = rawText || '';
  const detected = autoDetectTarget(text, fileName);
  const target: ScanTarget = forcedTarget === 'auto' ? detected.target : forcedTarget;
  const subType = forcedTarget === 'auto' ? detected.subType : target.replace(/_/g, ' ');
  const memberPrefill = extractCommonMemberPrefill(text);

  let fields: Record<string, string | number> = {};
  let detectedLabel = subType;

  if (target === 'Family_Member') {
    detectedLabel = 'Family Member Profile';
    fields = {
      fullName: memberPrefill.fullName || '',
      shortName: memberPrefill.shortName || '',
      dob: memberPrefill.dob || '',
      dateOfDeath: memberPrefill.dateOfDeath || '',
      lifeStatus: memberPrefill.dateOfDeath ? 'Deceased' : 'Living',
      bloodGroup: memberPrefill.bloodGroup || '',
      phone: memberPrefill.phone || '',
      email: memberPrefill.email || '',
      residentialAddress: memberPrefill.residentialAddress || '',
      officeAddress: memberPrefill.officeAddress || '',
      pan: memberPrefill.pan || '',
      aadhaar: memberPrefill.aadhaar || '',
      passportNo: memberPrefill.passportNo || '',
      dlNo: memberPrefill.dlNo || '',
    };
  } else if (target === 'Documents') {
    const mrz = parsePassportMRZ(text);
    const low = `${fileName}\n${text}`.toLowerCase();
    let docType = detected.target === 'Documents' ? detected.subType : 'Other';
    let docNumber = '';
    let issueDate = normalizeDateToISO(
      matchLabeledValue(text, ['date of issue', 'issue\\s*date', 'issued\\s*on', 'date of registration'])
    );
    let expiryDate = normalizeDateToISO(
      matchLabeledValue(text, ['date of expiry', 'expiry\\s*date', 'valid\\s*(?:till|upto|up to|until)', 'nt\\s*valid'])
    );
    let extraDetails = '';
    let status = 'Valid';
    let notes = '';

    if (docType === 'Death Certificate' || /death\s*certificate|date\s*of\s*death/.test(low)) {
      docType = 'Death Certificate';
      detectedLabel = 'Death Certificate';
      docNumber = matchLabeledValue(text, [
        'registration\\s*(?:no\\.?|number)',
        'certificate\\s*(?:no\\.?|number)',
        'reg\\.?\\s*no\\.?',
      ]).split(/\s{2,}/)[0] || '';
      const placeOfDeath = matchLabeledValue(text, ['place of death', 'hospital']);
      status = 'Keep for Claims';
      extraDetails = [placeOfDeath, memberPrefill.residentialAddress].filter(Boolean).join(' · ');
      notes = memberPrefill.dateOfDeath ? `Date of Death: ${memberPrefill.dateOfDeath}` : '';
      if (!issueDate && memberPrefill.dateOfDeath) issueDate = memberPrefill.dateOfDeath;
    } else if (docType === 'Passport' || mrz) {
      docType = 'Passport';
      detectedLabel = 'Passport';
      docNumber =
        mrz?.passportNo ||
        matchLabeledValue(text, ['passport\\s*(?:no\\.?|number)']).match(/[A-Z][0-9]{7}/i)?.[0]?.toUpperCase() ||
        text.toUpperCase().match(/\b[A-Z][0-9]{7}\b/)?.[0] ||
        '';
      if (!expiryDate && mrz?.expiryDate) expiryDate = mrz.expiryDate;
      const placeOfIssue = matchLabeledValue(text, ['place of issue']);
      extraDetails = [placeOfIssue, memberPrefill.residentialAddress].filter(Boolean).join(' · ');
    } else if (docType === 'Driving License' || extractDrivingLicense(text)) {
      docType = 'Driving License';
      detectedLabel = 'Driving License';
      docNumber = extractDrivingLicense(text);
      extraDetails = [
        memberPrefill.bloodGroup ? `Blood Group: ${memberPrefill.bloodGroup}` : '',
        memberPrefill.residentialAddress,
      ]
        .filter(Boolean)
        .join(' · ');
    } else if (docType === 'PAN Card' || extractPan(text)) {
      docType = 'PAN Card';
      detectedLabel = 'PAN Card';
      docNumber = extractPan(text);
      extraDetails = 'Income Tax PAN';
    } else if (docType === 'Aadhaar Card' || extractAadhaar(text)) {
      docType = 'Aadhaar Card';
      detectedLabel = 'Aadhaar Card';
      docNumber = extractAadhaar(text);
      extraDetails = memberPrefill.residentialAddress || 'UIDAI Aadhaar';
    } else {
      // Credit / Debit card check
      const cardMatch = text.match(/\b(?:\d{4}[\s-]){3}\d{4}\b/);
      if (cardMatch) {
        docType = low.includes('debit') ? 'Debit Card' : 'Credit Card';
        detectedLabel = docType;
        docNumber = cardMatch[0];
      }
      extraDetails = memberPrefill.residentialAddress || '';
    }

    fields = {
      doc_type: docType,
      member: memberPrefill.shortName || memberPrefill.fullName || '',
      number: docNumber,
      issue_date: issueDate,
      expiry_date: expiryDate,
      extra_details: extraDetails,
      status,
      notes,
    };
  } else if (target === 'Life_Insurance') {
    detectedLabel = 'Life Insurance Policy';
    const insurer = detectInsurer(text);
    const policyNo =
      matchLabeledValue(text, ['policy\\s*(?:no\\.?|number)', 'certificate\\s*no\\.?'])
        .match(/[A-Z0-9/-]{6,22}/i)?.[0] || '';
    const clientId =
      matchLabeledValue(text, ['client\\s*id', 'customer\\s*id', 'proposer\\s*id']).match(/[A-Z0-9-]{4,20}/i)?.[0] || '';
    const holder = cleanExtractedName(
      matchLabeledValue(text, ['life\\s*assured', 'policy\\s*holder', 'insured\\s*name', 'proposer\\s*name'])
    ) || memberPrefill.fullName || '';
    const nominee = cleanExtractedName(matchLabeledValue(text, ['nominee(?:\\s*name)?', 'beneficiary']));
    const planName = matchLabeledValue(text, ['plan\\s*name', 'policy\\s*name', 'product\\s*name', 'scheme\\s*name']);
    const sumAssured = parseIndianAmount(
      matchLabeledValue(text, ['sum\\s*assured', 'basic\\s*sum\\s*assured', 'death\\s*benefit', 'cover\\s*amount'])
    );
    const premium = parseIndianAmount(
      matchLabeledValue(text, [
        'installment\\s*premium',
        'annual(?:ized)?\\s*premium',
        'modal\\s*premium',
        'total\\s*premium',
        'premium\\s*amount',
        'premium',
      ])
    );
    const startDate = normalizeDateToISO(
      matchLabeledValue(text, ['date of commencement', 'commencement\\s*date', 'risk\\s*start\\s*date', 'policy\\s*date', 'start\\s*date', 'issue\\s*date'])
    );
    const maturityDate = normalizeDateToISO(
      matchLabeledValue(text, ['date of maturity', 'maturity\\s*date', 'policy\\s*end\\s*date'])
    );
    const term = matchLabeledValue(text, ['table\\s*(?:&|and)?\\s*term', 'policy\\s*term', 'term\\s*/\\s*ppt']);
    const pptRaw = matchLabeledValue(text, ['premium\\s*paying\\s*term', '\\bppt\\b']);
    const pptYears = pptRaw.match(/\b(\d{1,2})\b/)?.[1] || '';

    const low = text.toLowerCase();
    let frequency = 'Annual';
    if (/half[\s-]?yearly|semi[\s-]?annual/.test(low)) frequency = 'Half-Yearly';
    else if (/quarterly/.test(low)) frequency = 'Quarterly';
    else if (/monthly/.test(low) && !/monthly\s*income/.test(low)) frequency = 'Monthly';
    else if (/single\s*pay|single\s*premium/.test(low)) frequency = 'Single Pay';

    let paymentMonths = '';
    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      const mIdx = Number(startDate.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        paymentMonths =
          frequency === 'Half-Yearly'
            ? `${MONTH_SHORT[mIdx]}, ${MONTH_SHORT[(mIdx + 6) % 12]}`
            : frequency === 'Monthly'
            ? 'All'
            : MONTH_SHORT[mIdx];
      }
    }

    const premiumEndYear =
      startDate && pptYears ? String(Number(startDate.slice(0, 4)) + Number(pptYears) - 1) : '';

    fields = {
      status: 'Active',
      holder,
      nominee,
      insurer,
      policy_no: policyNo,
      client_id: clientId,
      policy_type: planName,
      sum_assured: sumAssured,
      start_date: startDate,
      maturity_date: maturityDate,
      table_term: term,
      premium_amount: premium,
      premium_years: pptYears ? Number(pptYears) : '',
      premium_end_year: premiumEndYear ? Number(premiumEndYear) : '',
      payment_frequency: frequency,
      payment_months: paymentMonths,
    };
  } else if (target === 'Mediclaim') {
    detectedLabel = 'Mediclaim / Health Insurance';
    const insurerMatch = text.match(
      /(Star Health|HDFC ERGO|ICICI Lombard|Niva Bupa|Care Health|New India Assurance|United India Insurance|Oriental Insurance|National Insurance|Bajaj Allianz|Tata AIG|ManipalCigna|Aditya Birla Health)[^\n,]*/i
    );
    const tpaMatch = text.match(/(Medi Assist|Vidal Health|Paramount Health|FHPL|MDIndia|Raksha TPA|Heritage Health)[^\n,]*/i);
    const insurerTpa = [insurerMatch?.[0]?.trim(), tpaMatch?.[0]?.trim()].filter(Boolean).join(' / ');
    const policyNo =
      matchLabeledValue(text, ['policy\\s*(?:no\\.?|number)', 'certificate\\s*no\\.?'])
        .match(/[A-Z0-9/-]{6,26}/i)?.[0] || '';
    const sumInsured = parseIndianAmount(matchLabeledValue(text, ['sum\\s*insured', 'base\\s*cover', 'coverage\\s*amount']));
    const premium = parseIndianAmount(matchLabeledValue(text, ['total\\s*premium', 'gross\\s*premium', 'net\\s*premium', 'premium']));
    const renewalDate = normalizeDateToISO(
      matchLabeledValue(text, ['policy\\s*end\\s*date', 'expiry\\s*date', 'valid\\s*(?:till|upto|to)', 'renewal\\s*date', 'period\\s*to'])
    );
    const membersCover =
      cleanExtractedName(matchLabeledValue(text, ['insured\\s*person(?:s)?', 'member(?:s)?\\s*covered', 'proposer\\s*name'])) ||
      memberPrefill.fullName ||
      '';
    const low = text.toLowerCase();
    const policyCategory = low.includes('super top')
      ? 'Super Top-Up'
      : low.includes('top-up') || low.includes('top up')
      ? 'Top-Up'
      : low.includes('floater')
      ? 'Base / Floater'
      : low.includes('group') || low.includes('corporate')
      ? 'Corporate / Group'
      : 'Base Individual';

    fields = {
      insurer_tpa: insurerTpa,
      policy_no: policyNo,
      policy_category: policyCategory,
      members_cover: membersCover,
      sum_insured: sumInsured,
      renewal_date: renewalDate,
      premium,
      contact_info: [extractPhone(text), extractEmail(text)].filter(Boolean).join(' | '),
      status: 'Active',
    };
  } else if (target === 'Fixed_Deposits') {
    detectedLabel = 'Fixed Deposit Receipt';
    const bank = detectBankName(text);
    const branch = matchLabeledValue(text, ['branch(?:\\s*name)?']);
    const fdNo =
      matchLabeledValue(text, ['fd\\s*(?:no\\.?|number|account)', 'deposit\\s*(?:no\\.?|number|account)', 'receipt\\s*no\\.?', 'account\\s*(?:no\\.?|number)'])
        .match(/[A-Z0-9/-]{6,22}/i)?.[0] || '';
    const holder = cleanExtractedName(
      matchLabeledValue(text, ['primary\\s*holder', 'depositor\\s*name', 'account\\s*holder', 'customer\\s*name', 'name'])
    ) || memberPrefill.fullName || '';
    const jointHolder = cleanExtractedName(matchLabeledValue(text, ['joint\\s*holder', '2nd\\s*holder', 'second\\s*holder']));
    const nominee = cleanExtractedName(matchLabeledValue(text, ['nominee(?:\\s*name)?']));
    const startDate = normalizeDateToISO(
      matchLabeledValue(text, ['deposit\\s*date', 'value\\s*date', 'start\\s*date', 'open(?:ing)?\\s*date', 'issue\\s*date'])
    );
    const maturityDate = normalizeDateToISO(
      matchLabeledValue(text, ['maturity\\s*date', 'due\\s*date', 'date of maturity'])
    );
    const principal = parseIndianAmount(
      matchLabeledValue(text, ['principal\\s*amount', 'deposit\\s*amount', 'amount\\s*deposited', 'fd\\s*amount', 'principal'])
    );
    const maturityAmount = parseIndianAmount(
      matchLabeledValue(text, ['maturity\\s*amount', 'maturity\\s*value', 'payable\\s*on\\s*maturity'])
    );
    const rateRaw = matchLabeledValue(text, ['rate\\s*of\\s*interest', 'interest\\s*rate', '\\broi\\b']);
    const rateMatch = (rateRaw || text).match(/(\d{1,2}(?:\.\d{1,2})?)\s*%/);
    const interestRate = rateMatch ? Number(rateMatch[1]) : '';
    const interestEarned =
      typeof principal === 'number' && typeof maturityAmount === 'number' && maturityAmount > principal
        ? Math.round((maturityAmount - principal) * 100) / 100
        : '';
    const annualInterest =
      typeof principal === 'number' && typeof interestRate === 'number'
        ? Math.round((principal * interestRate) / 100)
        : '';

    fields = {
      source_group: 'Active Portfolio',
      bank,
      account_no: fdNo,
      holder,
      joint_holder: jointHolder,
      nominee,
      branch,
      start_date: startDate,
      maturity_date: maturityDate,
      principal,
      interest_rate: interestRate,
      maturity_amount: maturityAmount,
      interest_earned: interestEarned,
      annual_interest: annualInterest,
      status: 'Active',
    };
  } else if (target === 'Bank_Accounts') {
    detectedLabel = 'Bank / Investment Account';
    const low = text.toLowerCase();
    let category = 'Savings';
    if (/\bppf\b|public\s*provident/.test(low)) category = 'PPF';
    else if (/demat|bo\s*id|dp\s*id|cdsl|nsdl|trading/.test(low)) category = 'Demat / Trading';
    else if (/\buan\b|epfo|employees.*provident/.test(low)) category = 'EPF / PF';
    else if (/current\s*account|overdraft|\bod\b/.test(low)) category = 'Current (OD)';
    else if (/national\s*pension|\bnps\b|pran/.test(low)) category = 'NPS';
    else if (/post\s*office|\bnss\b/.test(low)) category = 'Post Office NSS';

    const bankName = detectBankName(text);
    const branch = matchLabeledValue(text, ['branch(?:\\s*name)?']);
    const accountNo =
      matchLabeledValue(text, ['account\\s*(?:no\\.?|number)', 'a\\/c\\s*no\\.?', '\\buan\\b', 'bo\\s*id', 'ppf\\s*(?:no\\.?|account)'])
        .match(/[A-Z0-9]{8,20}/i)?.[0] || '';
    const customerId =
      matchLabeledValue(text, ['customer\\s*id', '\\bcif\\b(?:\\s*no\\.?)?', 'client\\s*id', 'dp\\s*id'])
        .match(/[A-Z0-9-]{5,18}/i)?.[0] || '';
    const ifsc = text.toUpperCase().match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/)?.[0] || '';
    const holders = cleanExtractedName(
      matchLabeledValue(text, ['account\\s*holder(?:s)?', 'customer\\s*name', 'member\\s*name', 'name'])
    ) || memberPrefill.fullName || '';
    const nominee = cleanExtractedName(matchLabeledValue(text, ['nominee(?:\\s*name)?']));

    fields = {
      category,
      bank_name: bankName,
      branch,
      account_no: accountNo,
      customer_id: customerId,
      holders,
      nominee,
      notes: ifsc ? `IFSC: ${ifsc}` : '',
    };
  } else if (target === 'Lockers_Utilities') {
    detectedLabel = 'Locker / Home Utility';
    const low = text.toLowerCase();
    const itemType = /locker/.test(low)
      ? 'Bank Locker'
      : /gas|mgl|igl/.test(low)
      ? 'Piped Gas'
      : /electric|power|msedcl|bescom|adani/.test(low)
      ? 'Electricity'
      : /broadband|fiber|jio|airtel|internet/.test(low)
      ? 'Internet / Broadband'
      : 'Other';
    const providerMatch = text.match(
      /(Adani Electricity|Tata Power|BEST|MSEDCL|BESCOM|Mahanagar Gas|MGL|IGL|Airtel|JioFiber|HDFC Bank|SBI|ICICI Bank|Axis Bank)/i
    );
    const idNo =
      matchLabeledValue(text, ['ca\\s*(?:no\\.?|number)', 'consumer\\s*(?:no\\.?|number)', 'bp\\s*(?:no\\.?|number)', 'customer\\s*(?:no\\.?|id)', 'locker\\s*(?:no\\.?|number)'])
        .match(/[A-Z0-9/-]{4,20}/i)?.[0] || '';
    const meterNo = matchLabeledValue(text, ['meter\\s*(?:no\\.?|number)', 'key\\s*no\\.?']).match(/[A-Z0-9-]{4,18}/i)?.[0] || '';

    fields = {
      item_type: itemType,
      provider: providerMatch?.[0] || detectBankName(text),
      location_or_property: memberPrefill.residentialAddress || matchLabeledValue(text, ['branch', 'property', 'supply\\s*address']),
      identifier_no: idNo,
      holders: memberPrefill.fullName || '',
      key_or_code: meterNo,
    };
  } else if (target === 'Medical') {
    detectedLabel = 'Medical Record';
    const bg = extractBloodGroup(text);
    const isCard = /cghs|hospital\s*id|uhid|mrn|medical\s*card/i.test(text);
    const recordType = isCard ? 'Medical Card' : bg && !/tab\.|cap\.|mg\b/i.test(text) ? 'Blood Group' : 'Medicine';
    const cardId = matchLabeledValue(text, ['uhid', 'mrn', 'card\\s*(?:no\\.?|id)', 'patient\\s*id']).match(/[A-Z0-9/-]{4,20}/i)?.[0] || '';
    const medMatch = text.match(/(?:Tab\.?|Cap\.?|Syrup|Inj\.?)\s+([A-Za-z0-9\s-]{3,35})/i);
    const dosageMatch = text.match(/\b([01]-[01]-[01](?:-[01])?|\d+\s*mg|OD|BD|TDS|HS)\b/i);

    fields = {
      record_type: recordType,
      member: memberPrefill.shortName || memberPrefill.fullName || '',
      name: recordType === 'Blood Group' ? 'Blood Group' : medMatch?.[0]?.trim() || matchLabeledValue(text, ['hospital', 'clinic']) || '',
      dosage_or_id: recordType === 'Blood Group' ? bg : recordType === 'Medical Card' ? cardId : dosageMatch?.[0] || '',
      status: 'Active',
      notes: '',
    };
  } else if (target === 'Contacts') {
    detectedLabel = 'Contact Details';
    const low = text.toLowerCase();
    const category = /dr\.|doctor|clinic|mbbs|md\b|hospital/.test(low)
      ? 'Family Doctor'
      : /ca\b|chartered\s*accountant|tax|advocate|lawyer/.test(low)
      ? 'Tax Consultant'
      : /insurance|lic\s*agent|advisor/.test(low)
      ? 'Insurance Agent'
      : /broker|securities|wealth/.test(low)
      ? 'Stock Broker'
      : 'Other';
    fields = {
      category,
      name: memberPrefill.fullName || '',
      phone: memberPrefill.phone || '',
      email: memberPrefill.email || '',
      office_address: memberPrefill.officeAddress || '',
      residence_address: memberPrefill.residentialAddress || '',
      notes: '',
    };
  } else if (target === 'Properties') {
    detectedLabel = 'Mumbai Property / CHS Document';
    const shareCertNo =
      matchLabeledValue(text, ['share\\s*certificate\\s*(?:no\\.?|number)', 'certificate\\s*(?:no\\.?|number)'])
        .match(/[A-Z0-9/-]{1,20}/i)?.[0] || '';
    const distinctiveNos = matchLabeledValue(text, ['distinctive\\s*(?:no\\.?s?|numbers?)', 'from\\s*no\\.?']);
    const societyName = matchLabeledValue(text, ['society\\s*name', 'name\\s*of\\s*(?:the\\s*)?society', 'co[\\s-]?op(?:erative)?\\s*housing\\s*society']);
    const bmcSac =
      matchLabeledValue(text, ['sac\\s*(?:no\\.?|number)', 'property\\s*account\\s*(?:no\\.?|number)', 'assessment\\s*no\\.?'])
        .match(/[A-Z0-9/-]{6,22}/i)?.[0] || '';
    const ctsNo = matchLabeledValue(text, ['c\\.?t\\.?s\\.?\\s*(?:no\\.?|number)', 'c\\.?s\\.?\\s*(?:no\\.?|number)', 'survey\\s*(?:no\\.?|number)']);
    const regNo = matchLabeledValue(text, ['registration\\s*(?:no\\.?|number)', 'document\\s*(?:no\\.?|number)', 'doc\\.?\\s*no\\.?']);
    const index2 = matchLabeledValue(text, ['index\\s*(?:ii|2)', 'sub[\\s-]?registrar']);
    const areaSqft = matchLabeledValue(text, ['carpet\\s*area', 'built[\\s-]?up\\s*area', 'area']);
    const reraNo = text.toUpperCase().match(/\bP5[12]\d{9}\b/)?.[0] || '';
    const purchaseVal = parseIndianAmount(
      matchLabeledValue(text, ['consideration', 'agreement\\s*value', 'market\\s*value', 'purchase\\s*price'])
    );
    const purchaseDate = normalizeDateToISO(
      matchLabeledValue(text, ['date\\s*of\\s*registration', 'date\\s*of\\s*agreement', 'dated', 'date\\s*of\\s*issue'])
    );
    const nominee = cleanExtractedName(matchLabeledValue(text, ['nominee(?:\\s*name)?']));
    const flatNo = matchLabeledValue(text, ['flat\\s*(?:no\\.?|number)', 'unit\\s*(?:no\\.?|number)', 'office\\s*(?:no\\.?|number)']);

    fields = {
      property_name: [flatNo ? `Flat ${flatNo}` : '', societyName].filter(Boolean).join(', '),
      property_type: /office|commercial|gala/i.test(text)
        ? 'Commercial Office / Gala'
        : /shop|showroom/i.test(text)
        ? 'Shop / Showroom'
        : 'Residential Flat (CHS)',
      status: 'Self-Occupied',
      ownership_nature: /deemed\s*conveyance/i.test(text)
        ? 'Deemed Conveyance CHS'
        : /mhada/i.test(text)
        ? 'MHADA'
        : /collector|leasehold/i.test(text)
        ? 'Collector / Leasehold Land'
        : 'Co-op Housing Society (Conveyed)',
      owners: memberPrefill.fullName || '',
      society_nominee: nominee,
      society_name: societyName,
      share_cert_no: shareCertNo,
      distinctive_nos: distinctiveNos,
      address: memberPrefill.residentialAddress || '',
      area_sqft: areaSqft,
      cts_survey_no: ctsNo,
      registration_no: regNo,
      index2_no: index2,
      rera_oc_cc: reraNo ? `MahaRERA: ${reraNo}` : '',
      bmc_property_tax_no: bmcSac,
      purchase_date: purchaseDate,
      purchase_value: purchaseVal,
    };
  } else if (target === 'Wills') {
    detectedLabel = 'Will / Estate Document';
    fields = {
      testator: memberPrefill.fullName || '',
      will_date: normalizeDateToISO(matchLabeledValue(text, ['dated', 'date', 'executed\\s*on'])),
      residence: memberPrefill.residentialAddress || '',
      execution_status: /registered/i.test(text) ? 'Signed & Registered' : 'Signed (Unregistered)',
      executors: cleanExtractedName(matchLabeledValue(text, ['executor(?:s)?'])),
      full_text: text.slice(0, 15000),
    };
  } else {
    // Generic fallback for remaining tables (Premium_Provisions, Maturity_Inflows, Jeevan_Dhara, Alerts)
    fields = {
      holder: memberPrefill.fullName || '',
      notes: text.slice(0, 500),
    };
  }

  const nonEmptyCount = Object.values(fields).filter((v) => v !== '' && v !== undefined && v !== null).length;
  const confidence: 'high' | 'medium' | 'low' =
    nonEmptyCount >= 4 ? 'high' : nonEmptyCount >= 2 ? 'medium' : 'low';

  return {
    target,
    detectedLabel,
    confidence,
    fields,
    records: [fields],
    memberPrefill,
    highlights: buildHighlights(fields),
    rawText: text,
  };
}
