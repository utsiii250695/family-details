/**
 * ============================================================================
 * FAMILY VAULT — GOOGLE APPS SCRIPT BACKEND (Server-Side Password + Sheets DB)
 * ============================================================================
 * SETUP INSTRUCTIONS:
 * 1. Open your PRIVATE Google Sheet (keep sharing set to "Restricted").
 * 2. Go to Extensions -> Apps Script.
 * 3. Delete any default code and paste this entire file.
 * 4. Change VAULT_PASSWORD below to your desired hard-coded password!
 * 5. Click Deploy -> New deployment -> Type: Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 *    (Your sheet stays private; every API call requires VAULT_PASSWORD.)
 * 6. Copy the Web App URL (ends with /exec) and paste it into the Dashboard.
 * 7. Log in with your password -> go to "Sync & Setup" -> click
 *    "Import Seed JSON" to populate all 13 database tabs in one click!
 * ============================================================================
 */

// >>> HARD-CODED VAULT PASSWORD — CHANGE THIS BEFORE DEPLOYING <<<
const VAULT_PASSWORD = 'FamilyVault@2026';

// Optional: If deploying as a standalone script instead of bound to the sheet,
// paste your Google Sheet ID here. Leave empty when bound to the sheet.
const SPREADSHEET_ID = '';

// Master schema for all 13 normalized database tabs
const SHEET_SCHEMAS = {
  Contacts: [
    '_id', 'category', 'name', 'office_address', 'residence_address',
    'phone', 'email', 'notes'
  ],
  Documents: [
    '_id', 'doc_type', 'member', 'number', 'issue_date',
    'expiry_date', 'extra_details', 'status', 'notes'
  ],
  Medical: [
    '_id', 'record_type', 'member', 'name', 'dosage_or_id',
    'status', 'notes'
  ],
  Life_Insurance: [
    '_id', 'sr_no', 'status', 'holder', 'nominee', 'insurer',
    'policy_no', 'client_id', 'policy_type', 'sum_assured', 'extra_cover',
    'start_date', 'maturity_date', 'table_term', 'premium_amount',
    'premium_years', 'premium_end_year', 'payment_frequency', 'payment_months',
    'monthly_jan', 'monthly_feb', 'monthly_mar', 'monthly_apr',
    'monthly_may', 'monthly_jun', 'monthly_jul', 'monthly_aug',
    'monthly_sep', 'monthly_oct', 'monthly_nov', 'monthly_dec', 'notes'
  ],
  Jeevan_Dhara: [
    '_id', 'policy_no', 'policy_date', 'table_term', 'premium',
    'annuity', 'give_amount', 'bonus', 'new_give', 'due_date',
    'first_nominee', 'second_nominee', 'highlight_note'
  ],
  Mediclaim: [
    '_id', 'sr_no', 'insurer_tpa', 'policy_no', 'members_cover',
    'sum_insured', 'policy_category', 'renewal_date', 'premium',
    'contact_info', 'status', 'notes'
  ],
  Bank_Accounts: [
    '_id', 'category', 'bank_name', 'branch', 'customer_id',
    'holders', 'nominee', 'account_no', 'notes'
  ],
  Fixed_Deposits: [
    '_id', 'source_group', 'bank', 'account_no', 'holder',
    'joint_holder', 'nominee', 'branch', 'start_date', 'maturity_date',
    'principal', 'interest_rate', 'maturity_amount', 'interest_earned',
    'annual_interest', 'status', 'notes'
  ],
  Premium_Provisions: [
    '_id', 'fy_group', 'provision_type', 'bank_or_source', 'holder',
    'target_month', 'maturity_date', 'amount', 'status', 'notes'
  ],
  Maturity_Inflows: [
    '_id', 'maturity_date', 'holder', 'nominee', 'policy_company',
    'inflow_description', 'estimated_amount', 'category', 'notes'
  ],
  Lockers_Utilities: [
    '_id', 'item_type', 'provider', 'location_or_property', 'identifier_no',
    'holders', 'key_or_code', 'renewal_month', 'nominee', 'contents_or_notes'
  ],
  Properties: [
    '_id', 'property_name', 'property_type', 'status', 'ownership_nature',
    'owners', 'society_nominee', 'society_name', 'share_cert_no', 'distinctive_nos',
    'address', 'area_sqft', 'cts_survey_no', 'registration_no', 'index2_no',
    'rera_oc_cc', 'bmc_property_tax_no', 'maintenance_parking', 'utility_refs',
    'purchase_date', 'purchase_value', 'estimated_value', 'loan_mortgage',
    'society_contact', 'original_docs_held', 'notes'
  ],
  Wills: [
    '_id', 'testator', 'will_date', 'age_stated', 'residence',
    'execution_status', 'family_listed', 'immovable_assets', 'movable_assets',
    'primary_bequest', 'fallback_chain', 'executors', 'flagged_issues', 'full_text'
  ],
  Alerts: [
    '_id', 'severity', 'category', 'title', 'description',
    'related_section', 'status', 'created_date', 'resolution_notes'
  ]
};

function getSpreadsheet_() {
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim() !== '') {
    return SpreadsheetApp.openById(SPREADSHEET_ID.trim());
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Constant-time-style password verification (server-side only).
 */
function verifyPassword_(candidate) {
  if (typeof candidate !== 'string' || !VAULT_PASSWORD) return false;
  if (candidate.length !== VAULT_PASSWORD.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ VAULT_PASSWORD.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Health check endpoint (returns no data, never exposes password).
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'Family Vault API',
    version: '1.0.0',
    tables: Object.keys(SHEET_SCHEMAS)
  });
}

/**
 * Main API endpoint — accepts POST with Content-Type: text/plain;charset=utf-8
 * (avoids browser CORS preflight OPTIONS requests with Apps Script).
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    if (!verifyPassword_(payload.password)) {
      return jsonResponse_({ ok: false, error: 'INVALID_PASSWORD' });
    }

    const action = payload.action || 'getAll';

    if (action === 'ping' || action === 'auth') {
      const ss = getSpreadsheet_();
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        tables: Object.keys(SHEET_SCHEMAS)
      });
    }

    if (action === 'getAll') {
      return jsonResponse_({
        ok: true,
        data: readAllTables_(),
        syncedAt: new Date().toISOString()
      });
    }

    // Write operations acquire a script lock to prevent concurrent corruption
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      if (action === 'initSchema') {
        ensureAllSheets_();
        return jsonResponse_({ ok: true, message: 'All 13 sheets initialized.' });
      }

      if (action === 'addRow') {
        const created = addRow_(payload.table, payload.row || {});
        return jsonResponse_({ ok: true, row: created, syncedAt: new Date().toISOString() });
      }

      if (action === 'updateRow') {
        const updated = updateRow_(payload.table, payload.id, payload.row || {});
        return jsonResponse_({ ok: true, row: updated, syncedAt: new Date().toISOString() });
      }

      if (action === 'deleteRow') {
        deleteRow_(payload.table, payload.id);
        return jsonResponse_({ ok: true, deletedId: payload.id, syncedAt: new Date().toISOString() });
      }

      if (action === 'bulkSeed') {
        const summary = bulkSeed_(payload.data || {}, Boolean(payload.replaceExisting));
        return jsonResponse_({
          ok: true,
          summary: summary,
          data: readAllTables_(),
          syncedAt: new Date().toISOString()
        });
      }

      if (action === 'replaceTable') {
        const rows = replaceTable_(payload.table, payload.rows || []);
        return jsonResponse_({
          ok: true,
          table: payload.table,
          rows: rows,
          data: readAllTables_(),
          syncedAt: new Date().toISOString()
        });
      }

      return jsonResponse_({ ok: false, error: 'UNKNOWN_ACTION: ' + action });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function ensureSheet_(ss, tableName) {
  const cols = SHEET_SCHEMAS[tableName];
  if (!cols) throw new Error('Invalid table: ' + tableName);
  let sheet = ss.getSheetByName(tableName);
  if (!sheet) {
    sheet = ss.insertSheet(tableName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
    formatHeaderRow_(sheet, cols.length);
  }
  return sheet;
}

function formatHeaderRow_(sheet, numCols) {
  const headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange
    .setBackground('#1e293b')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
}

function ensureAllSheets_() {
  const ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    ensureSheet_(ss, name);
  });
  // Clean up default empty "Sheet1" if we created our structured tabs
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }
}

function formatCellValue_(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }
  return val;
}

function readAllTables_() {
  const ss = getSpreadsheet_();
  const result = {};
  Object.keys(SHEET_SCHEMAS).forEach(function (tableName) {
    const cols = SHEET_SCHEMAS[tableName];
    const sheet = ss.getSheetByName(tableName);
    if (!sheet || sheet.getLastRow() <= 1) {
      result[tableName] = [];
      return;
    }
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(function (h) { return String(h).trim(); });
    const rows = [];
    for (let r = 1; r < values.length; r++) {
      const rowVals = values[r];
      const hasData = rowVals.some(function (v) { return v !== '' && v !== null && v !== undefined; });
      if (!hasData) continue;
      const obj = {};
      cols.forEach(function (col) { obj[col] = ''; });
      headers.forEach(function (h, idx) {
        if (h) obj[h] = formatCellValue_(rowVals[idx]);
      });
      if (!obj._id) {
        obj._id = tableName.toLowerCase() + '_row_' + (r + 1);
      }
      rows.push(obj);
    }
    result[tableName] = rows;
  });
  return result;
}

function generateId_(tableName) {
  return tableName.toLowerCase().slice(0, 4) + '_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
}

function sanitizeCellForWrite_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val);
  // Keep long numeric IDs (bank accounts, Aadhaar, policy numbers) as text so Sheets doesn't lose precision
  if (/^\d{11,}$/.test(s) || /^0\d+/.test(s)) {
    return "'" + s;
  }
  return s;
}

function addRow_(tableName, rowObj) {
  const ss = getSpreadsheet_();
  const sheet = ensureSheet_(ss, tableName);
  const cols = SHEET_SCHEMAS[tableName];
  const record = Object.assign({}, rowObj);
  if (!record._id) record._id = generateId_(tableName);

  const rowValues = cols.map(function (col) {
    return sanitizeCellForWrite_(record[col]);
  });
  sheet.appendRow(rowValues);
  return record;
}

function updateRow_(tableName, id, rowObj) {
  if (!id) throw new Error('Missing row id');
  const ss = getSpreadsheet_();
  const sheet = ensureSheet_(ss, tableName);
  const cols = SHEET_SCHEMAS[tableName];
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('Row not found: ' + id);

  const idValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let targetRowNum = -1;
  for (let i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0]) === String(id)) {
      targetRowNum = i + 2;
      break;
    }
  }
  if (targetRowNum === -1) throw new Error('Row not found: ' + id);

  const record = Object.assign({}, rowObj, { _id: id });
  const rowValues = cols.map(function (col) {
    return sanitizeCellForWrite_(record[col]);
  });
  sheet.getRange(targetRowNum, 1, 1, cols.length).setValues([rowValues]);
  return record;
}

function deleteRow_(tableName, id) {
  if (!id) throw new Error('Missing row id');
  const ss = getSpreadsheet_();
  const sheet = ensureSheet_(ss, tableName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('Row not found: ' + id);

  const idValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      return;
    }
  }
  throw new Error('Row not found: ' + id);
}

function bulkSeed_(dataMap, replaceExisting) {
  const ss = getSpreadsheet_();
  const counts = {};
  Object.keys(SHEET_SCHEMAS).forEach(function (tableName) {
    const cols = SHEET_SCHEMAS[tableName];
    const sheet = ensureSheet_(ss, tableName);
    const incoming = Array.isArray(dataMap[tableName]) ? dataMap[tableName] : [];

    if (replaceExisting) {
      sheet.clearContents();
      sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
      formatHeaderRow_(sheet, cols.length);
    }

    if (incoming.length > 0) {
      const matrix = incoming.map(function (item, idx) {
        const rec = Object.assign({}, item);
        if (!rec._id) rec._id = tableName.toLowerCase().slice(0, 4) + '_' + (idx + 1);
        return cols.map(function (col) {
          return sanitizeCellForWrite_(rec[col]);
        });
      });
      const startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, matrix.length, cols.length).setValues(matrix);
    }
    counts[tableName] = incoming.length;
  });

  // Remove empty default Sheet1 if present
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }
  return counts;
}

function replaceTable_(tableName, rowsArray) {
  const ss = getSpreadsheet_();
  const cols = SHEET_SCHEMAS[tableName];
  if (!cols) throw new Error('Invalid table: ' + tableName);
  const sheet = ensureSheet_(ss, tableName);

  sheet.clearContents();
  sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
  formatHeaderRow_(sheet, cols.length);

  const incoming = Array.isArray(rowsArray) ? rowsArray : [];
  const written = [];
  if (incoming.length > 0) {
    const matrix = incoming.map(function (item) {
      const rec = Object.assign({}, item);
      if (!rec._id) rec._id = generateId_(tableName);
      written.push(rec);
      return cols.map(function (col) {
        return sanitizeCellForWrite_(rec[col]);
      });
    });
    sheet.getRange(2, 1, matrix.length, cols.length).setValues(matrix);
  }
  return written;
}
