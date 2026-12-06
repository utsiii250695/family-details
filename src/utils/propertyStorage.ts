import {
  BaseRecord,
  EMPTY_VAULT_DATA,
  LockerUtilityRecord,
  PropertyRecord,
  VaultData,
} from '../types/vault';

export const PROPERTY_FALLBACK_ITEM_TYPE = 'Property';
export const PROPERTY_FALLBACK_PREFIX = '[PROPERTY_V1]';
export const PROPERTY_FALLBACK_ID_PREFIX = 'prop_fb_';

const PROPERTY_KEYS: (keyof PropertyRecord)[] = [
  'property_name',
  'property_type',
  'status',
  'ownership_nature',
  'owners',
  'society_nominee',
  'society_name',
  'share_cert_no',
  'distinctive_nos',
  'address',
  'area_sqft',
  'cts_survey_no',
  'registration_no',
  'index2_no',
  'rera_oc_cc',
  'bmc_property_tax_no',
  'maintenance_parking',
  'utility_refs',
  'purchase_date',
  'purchase_value',
  'estimated_value',
  'loan_mortgage',
  'society_contact',
  'original_docs_held',
  'notes',
];

function asStr(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

export function isFallbackPropertyLockerRow(row: BaseRecord): boolean {
  const itemType = asStr(row.item_type);
  const notes = asStr(row.contents_or_notes);
  return itemType === PROPERTY_FALLBACK_ITEM_TYPE && notes.startsWith(PROPERTY_FALLBACK_PREFIX);
}

/**
 * Serializes a PropertyRecord into a Lockers_Utilities row so Properties work
 * immediately on already-deployed Google Apps Script backends that don't yet have
 * the 14th "Properties" tab deployed, while still keeping human-readable summary
 * columns in the Google Sheet!
 */
export function serializePropertyToFallbackRow(
  row: Record<string, unknown>,
  existingId?: string
): Record<string, unknown> {
  const cleanPayload: Record<string, string | number> = {};
  for (const key of PROPERTY_KEYS) {
    const val = row[key];
    if (key === 'purchase_value' || key === 'estimated_value') {
      const s = asStr(val);
      cleanPayload[key] = s === '' ? '' : Number.isNaN(Number(s)) ? s : Number(s);
    } else {
      cleanPayload[key] = asStr(val);
    }
  }

  const out: Record<string, unknown> = {
    item_type: PROPERTY_FALLBACK_ITEM_TYPE,
    provider: asStr(row.property_name) || asStr(row.society_name) || 'Property',
    location_or_property: asStr(row.address),
    identifier_no: asStr(row.share_cert_no) || asStr(row.registration_no),
    holders: asStr(row.owners),
    key_or_code: asStr(row.bmc_property_tax_no) || asStr(row.cts_survey_no),
    renewal_month: asStr(row.status) || 'Self-Occupied',
    nominee: asStr(row.society_nominee),
    contents_or_notes: `${PROPERTY_FALLBACK_PREFIX}${JSON.stringify(cleanPayload)}`,
  };
  if (existingId) {
    out._id = existingId;
  }
  return out;
}

export function deserializeFallbackRowToProperty(row: BaseRecord): PropertyRecord | null {
  if (!isFallbackPropertyLockerRow(row)) return null;
  const rawNotes = asStr(row.contents_or_notes);
  const jsonPart = rawNotes.slice(PROPERTY_FALLBACK_PREFIX.length);
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(jsonPart) as Record<string, unknown>;
  } catch {
    return null;
  }

  const result: Record<string, string | number> = {
    _id: String(row._id || `${PROPERTY_FALLBACK_ID_PREFIX}${Date.now()}`),
  };
  for (const key of PROPERTY_KEYS) {
    const v = parsed[key];
    result[key] = v === null || v === undefined ? '' : (v as string | number);
  }
  return result as unknown as PropertyRecord;
}

/**
 * Extracts any fallback-stored Properties from Lockers_Utilities into VaultData.Properties
 * and hides those internal rows from Lockers_Utilities.
 */
export function hydratePropertiesVaultData(raw?: Partial<VaultData>): VaultData {
  const base: VaultData = {
    ...EMPTY_VAULT_DATA,
    ...(raw || {}),
  };

  const nativeProps = Array.isArray(base.Properties) ? [...base.Properties] : [];
  const existingPropIds = new Set(nativeProps.map((p) => p._id));
  const cleanLockers: LockerUtilityRecord[] = [];

  for (const row of base.Lockers_Utilities || []) {
    if (isFallbackPropertyLockerRow(row)) {
      const prop = deserializeFallbackRowToProperty(row);
      if (prop && !existingPropIds.has(prop._id)) {
        nativeProps.push(prop);
        existingPropIds.add(prop._id);
      }
    } else {
      cleanLockers.push(row);
    }
  }

  return {
    ...base,
    Lockers_Utilities: cleanLockers,
    Properties: nativeProps,
  };
}
