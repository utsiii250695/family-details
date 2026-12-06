import { BaseRecord, EMPTY_VAULT_DATA, TableName, VaultData } from '../types/vault';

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
  return {
    ...EMPTY_VAULT_DATA,
    ...(raw || {}),
  };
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
  return postToGas<MutateResult>(apiUrl, { action: 'addRow', password, table, row });
}

export async function updateRecord(
  apiUrl: string,
  password: string,
  table: TableName,
  id: string,
  row: Record<string, unknown>
): Promise<MutateResult> {
  return postToGas<MutateResult>(apiUrl, { action: 'updateRow', password, table, id, row });
}

export async function deleteRecord(
  apiUrl: string,
  password: string,
  table: TableName,
  id: string
): Promise<MutateResult> {
  return postToGas<MutateResult>(apiUrl, { action: 'deleteRow', password, table, id });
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
 * Replaces all rows in a SINGLE table atomically without affecting the other 12 tabs.
 * Uses the `replaceTable` Apps Script action when available, and seamlessly falls back
 * to fetching the latest full snapshot + replacing only the target table via `bulkSeed`
 * for already-deployed Apps Script instances.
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

  // Backward-compatible fallback for Apps Script deployments without `replaceTable`
  if (direct.error && direct.error.includes('UNKNOWN_ACTION')) {
    const latest = await fetchAllData(apiUrl, password);
    if (!latest.ok || !latest.data) {
      return { ok: false, error: latest.error || 'Unable to fetch latest sheet snapshot before replacing.' };
    }
    const mergedData: VaultData = {
      ...latest.data,
      [table]: rows as BaseRecord[],
    };
    return bulkSeedSheet(apiUrl, password, mergedData, true);
  }

  return direct;
}
