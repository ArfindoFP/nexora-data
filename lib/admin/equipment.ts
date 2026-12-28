export type EquipmentItem = { label: string; returned: boolean };

/** Bawaan yang paling sering dititipkan. Sisanya lewat isian bebas. */
export const EQUIPMENT_PRESETS = [
  "Charger",
  "Kabel USB",
  "Tas",
  "SIM card",
  "Kartu memori",
  "case",
] as const;

const MAX_ITEMS = 10;
const MAX_LABEL = 40;

/** Buang label kosong/duplikat, potong panjang, batasi jumlah item. */
export function normalizeEquipment(
  items: { label: string; returned?: boolean }[],
): EquipmentItem[] {
  const seen = new Set<string>();
  const result: EquipmentItem[] = [];

  for (const item of items) {
    const label = item.label.trim().slice(0, MAX_LABEL);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;

    seen.add(key);
    result.push({ label, returned: item.returned === true });
    if (result.length === MAX_ITEMS) break;
  }

  return result;
}

/**
 * Baca checkbox `equipment` dan isian bebas dari form. Status kembali label
 * yang masih ada dipertahankan agar edit kepala order tidak menghapusnya.
 */
export function equipmentFromFormData(
  get: (name: string) => FormDataEntryValue | null,
  getAll: (name: string) => FormDataEntryValue[],
  initial: EquipmentItem[] = [],
): EquipmentItem[] {
  const returnedByLabel = new Map(
    initial.map((item) => [item.label.trim().toLowerCase(), item.returned]),
  );
  const items = normalizeEquipment(
    [
      ...getAll("equipment").map((label) => ({ label: String(label) })),
      ...(String(get("equipment_other") ?? "").trim()
        ? [{ label: String(get("equipment_other")) }]
        : []),
    ].map((item) => ({
      ...item,
      returned: returnedByLabel.get(item.label.trim().toLowerCase()) === true,
    })),
  );
  return items;
}
