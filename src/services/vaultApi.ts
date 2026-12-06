import { BaseRecord, TableName, VaultData } from '../types/vault';
import {
  PROPERTY_FALLBACK_ID_PREFIX,
  deserializeFallbackRowToProperty,
  hydratePropertiesVaultData,
  isFallbackPropertyLockerRow,
  serializePropertyToFallbackRow,
} from '../utils/propertyStorage';

export interface AuthResult {
  ok: boolean;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  error?: string;
}

export interface FetchAllResult {
  ok: boolean;
  data?: VaultData;
  syncedAt?: string;
  error?: string;
}

export interface MutateResult {
  ok: boolean;
  row?: BaseRecord;
  deletedId?: string;
  syncedAt?: string;
  error?: string;
}

export interface BulkSeedResult {
  ok: boolean;
  summary?: Record<string, number>;
  data?: VaultData;
  syncedAt?: string;
  error?: string;
}

/**
 * Sends a CORS-safe POST request to Google Apps Script Web App.
 * Uses `text/plain;charset=utf-8` to bypass OPTIONS preflight while still sending JSON body
 * (password is sent inside the encrypted HTTPS body, never in URL query strings).
 */
async function postToGas<T>(apiUrl: string, payload: Record<string, unknown>): Promise<T> {
  const cleanUrl = apiUrl.trim();
  if (!cleanUrl) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }
  const resp = await fetch(cleanUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: Unable to reach Apps Script Web App.`);
  }

  const text = await resp.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      'Received an HTML response instead of JSON. Make sure your Apps Script is deployed as a Web App with "Who has access: Anyone" and you used the /exec URL.'
    );
  }
}

export function normalizeVaultData(raw?: Partial<VaultData>): VaultData {
  return hydratePropertiesVaultData(raw);
}

function isUnsupportedPropertiesTableError(error?: string): boolean {
  return Boolean(error && /invalid table:\s*properties/i.test(error));
}

export async function verifyAndPing(apiUrl: string, password: string): Promise<AuthResult> {
  return postToGas<AuthResult>(apiUrl, { action: 'auth', password });
}

export async function fetchAllData(apiUrl: string, password: string): Promise<FetchAllResult> {
  const res = await postToGas<FetchAllResult>(apiUrl, { action: 'getAll', password });
  if (res.ok && res.data) {
    res.data = normalizeVaultData(res.data);
  }
  return res;
}

export async function addRecord(
  apiUrl: string,
  password: string,
  table: TableName,
  row: Record<string, unknown>
): Promise<MutateResult> {
  const res = await postToGas<MutateResult>(apiUrl, { action: 'addRow', password, table, row });
  if (!res.ok && table === 'Properties' && isUnsupportedPropertiesTableError(res.error)) {
    const fbId = `${PROPERTY_FALLBACK_ID_PREFIX}${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const fbRow = serializePropertyToFallbackRow(row, fbId);
    const fbRes = await postToGas<MutateResult>(apiUrl, {
      action: 'addRow',
      password,
      table: 'Lockers_Utilities',
      row: fbRow,
    });
    if (fbRes.ok && fbRes.row) {
      const prop = deserializeFallbackRowToProperty(fbRes.row);
      return { ...fbRes, row: prop || fbRes.row };
    }
    return fbRes;
  }
  return res;
}

export async function updateRecord(
  apiUrl: string,
  password: string,
  table: TableName,
  id: string,
  row: Record<string, unknown>
): Promise<MutateResult> {
  if (table === 'Properties' && id.startsWith(PROPERTY_FALLBACK_ID_PREFIX)) {
    const fbRow = serializePropertyToFallbackRow(row, id);
    const fbRes = await postToGas<MutateResult>(apiUrl, {
      action: 'updateRow',
      password,
      table: 'Lockers_Utilities',
      id,
      row: fbRow,
    });
    if (fbRes.ok && fbRes.row) {
      const prop = deserializeFallbackRowToProperty(fbRes.row);
      return { ...fbRes, row: prop || fbRes.row };
    }
    return fbRes;
  }
  const res = await postToGas<MutateResult>(apiUrl, { action: 'updateRow', password, table, id, row });
  if (!res.ok && table === 'Properties' && isUnsupportedPropertiesTableError(res.error)) {
    const fbRow = serializePropertyToFallbackRow(row, id);
    const fbRes = await postToGas<MutateResult>(apiUrl, {
      action: 'updateRow',
      password,
      table: 'Lockers_Utilities',
      id,
      row: fbRow,
    });
    if (fbRes.ok && fbRes.row) {
      const prop = deserializeFallbackRowToProperty(fbRes.row);
      return { ...fbRes, row: prop || fbRes.row };
    }
    return fbRes;
  }
  return res;
}

export async function deleteRecord(
  apiUrl: string,
  password: string,
  table: TableName,
  id: string
): Promise<MutateResult> {
  if (table === 'Properties' && id.startsWith(PROPERTY_FALLBACK_ID_PREFIX)) {
    return postToGas<MutateResult>(apiUrl, {
      action: 'deleteRow',
      password,
      table: 'Lockers_Utilities',
      id,
    });
  }
  const res = await postToGas<MutateResult>(apiUrl, { action: 'deleteRow', password, table, id });
  if (!res.ok && table === 'Properties' && isUnsupportedPropertiesTableError(res.error)) {
    return postToGas<MutateResult>(apiUrl, {
      action: 'deleteRow',
      password,
      table: 'Lockers_Utilities',
      id,
    });
  }
  return res;
}

export async function bulkSeedSheet(
  apiUrl: string,
  password: string,
  data: VaultData,
  replaceExisting: boolean
): Promise<BulkSeedResult> {
  const res = await postToGas<BulkSeedResult>(apiUrl, {
    action: 'bulkSeed',
    password,
    data,
    replaceExisting,
  });
  if (res.ok && res.data) {
    res.data = normalizeVaultData(res.data);
  }
  return res;
}

/**
 * Replaces all rows in a SINGLE table atomically without affecting the other tabs.
 * Uses the `replaceTable` Apps Script action when available, and seamlessly falls back
 * for already-deployed Apps Script instances (including Properties fallback storage).
 */
export async function replaceTableRecords(
  apiUrl: string,
  password: string,
  table: TableName,
  rows: Record<string, unknown>[]
): Promise<BulkSeedResult> {
  const direct = await postToGas<BulkSeedResult>(apiUrl, {
    action: 'replaceTable',
    password,
    table,
    rows,
  });
  if (direct.ok) {
    if (direct.data) direct.data = normalizeVaultData(direct.data);
    return direct;
  }

  // Backward-compatible fallback for Apps Script deployments without `replaceTable` or `Properties` tab
  if (
    direct.error &&
    (direct.error.includes('UNKNOWN_ACTION') || isUnsupportedPropertiesTableError(direct.error))
  ) {
    const rawLatest = await postToGas<FetchAllResult>(apiUrl, { action: 'getAll', password });
    if (!rawLatest.ok || !rawLatest.data) {
      return { ok: false, error: rawLatest.error || 'Unable to fetch latest sheet snapshot before replacing.' };
    }

    const rawLockers = Array.isArray(rawLatest.data.Lockers_Utilities)
      ? rawLatest.data.Lockers_Utilities
      : [];

    if (table === 'Properties') {
      const nonPropertyLockers = rawLockers.filter((r) => !isFallbackPropertyLockerRow(r));
      const serializedProps = rows.map((r, idx) => {
        const id =
          typeof r._id === 'string' && r._id.startsWith(PROPERTY_FALLBACK_ID_PREFIX)
            ? r._id
            : `${PROPERTY_FALLBACK_ID_PREFIX}${Date.now()}_${idx}_${Math.floor(Math.random() * 10000)}`;
        return serializePropertyToFallbackRow(r, id);
      });
      const mergedData: VaultData = {
        ...rawLatest.data,
        Lockers_Utilities: [...nonPropertyLockers, ...(serializedProps as BaseRecord[])] as VaultData['Lockers_Utilities'],
      };
      return bulkSeedSheet(apiUrl, password, mergedData, true);
    }

    if (table === 'Lockers_Utilities') {
      const preservedFallbackProps = rawLockers.filter((r) => isFallbackPropertyLockerRow(r));
      const mergedData: VaultData = {
        ...rawLatest.data,
        Lockers_Utilities: [...preservedFallbackProps, ...(rows as BaseRecord[])] as VaultData['Lockers_Utilities'],
      };
      return bulkSeedSheet(apiUrl, password, mergedData, true);
    }

    const mergedData: VaultData = {
      ...rawLatest.data,
      [table]: rows as BaseRecord[],
    };
    return bulkSeedSheet(apiUrl, password, mergedData, true);
  }

  return direct;
}
