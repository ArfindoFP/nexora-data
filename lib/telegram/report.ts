/**
 * Logika status laporan yang boleh dikirim bot.
 * Mengikuti ORDER_FLOW tapi tanpa status terlarang (diambil, batal).
 */

import { normalizeEquipment, type EquipmentItem } from "@/lib/admin/equipment";
import { parseRibuan } from "@/lib/admin/format";
import { ORDER_STEP_FORM, nextOrderStatuses } from "@/lib/admin/status-flow";
import type { ServiceStatus } from "@/lib/admin/types";

/** Status yang boleh dilaporkan teknisi lewat bot. */
export function allowedReportStatuses(current: ServiceStatus): ServiceStatus[] {
  const next = nextOrderStatuses(current);
  const forbidden = new Set<ServiceStatus>(["diambil", "batal"]);
  return next.filter((s) => !forbidden.has(s));
}

/** Field isian tambahan per status, sama dengan popup dashboard + QC. */
export type ReportField =
  | "diagnosis"
  | "amount"
  | "estimate"
  | "equipment"
  | "approval"
  | "qc";

const REPORT_FIELDS: Partial<Record<ServiceStatus, readonly ReportField[]>> = {
  diagnosa: ["equipment"],
  menunggu_persetujuan: ["diagnosis", "amount", "estimate"],
  dikerjakan: ["approval"],
  menunggu_sparepart: ["estimate"],
  selesai: ["qc"],
};

export function reportSteps(
  target: ServiceStatus,
  canAssign: boolean = true,
): ReportField[] {
  const fields = REPORT_FIELDS[target] ?? [];
  // Teknisi tidak boleh menyentuh biaya dan kelengkapan (sama dengan popup).
  return canAssign
    ? [...fields]
    : fields.filter((field) => field !== "amount" && field !== "equipment");
}

/** Catatan wajib untuk status ini (sama dengan popup). */
export function reportNoteRequired(target: ServiceStatus): boolean {
  return ORDER_STEP_FORM[target].noteRequired === true;
}

export const QC_PRESETS = [
  "Unit menyala",
  "Fungsi utama diuji",
  "Unit bersih",
  "Kelengkapan sesuai catatan",
] as const;

export const REPORT_PROMPTS: Record<ReportField, string> = {
  equipment:
    "Kirim kelengkapan unit dipisah koma (mis. <i>Charger, Kabel USB</i>), atau ketik /lewati bila tidak ada.",
  diagnosis: "Kirim hasil diagnosa (minimal 10 karakter).",
  amount:
    "Kirim estimasi biaya, contoh <code>150000</code> atau <code>150.000</code>.",
  estimate:
    "Kirim estimasi selesai format <code>DD-MM-YYYY HH:mm</code> (WIB), contoh <code>12-12-2026 17:00</code>.",
  approval: "Pelanggan sudah setuju? Ketik /ya untuk melanjutkan.",
  qc: "Pilih item QC lewat tombol, lalu tekan Lanjut. Bisa juga ketik tambahan dipisah koma.",
};

/** "Charger, Kabel USB" → daftar kelengkapan (maks 10, unik). */
export function parseReportEquipment(text: string): EquipmentItem[] {
  return normalizeEquipment(
    text
      .split(",")
      .map((label) => ({ label }))
      .filter((item) => item.label.trim() !== ""),
  );
}

/** "150.000" → 150000. Nol/kosong dianggap tidak valid. */
export function parseReportAmount(text: string): number | null {
  const amount = parseRibuan(text);
  return amount > 0 ? amount : null;
}

function jakartaParts(date: Date): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

/** "12-12-2026 17:00" (WIB) → ISO UTC. Null bila format salah, tanggal tidak ada, atau sudah lewat. */
export function parseReportEstimate(
  text: string,
  now: number = Date.now(),
): string | null {
  const match = text
    .trim()
    .match(/^(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  const pad = (value: number) => String(value).padStart(2, "0");
  const date = new Date(
    `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+07:00`,
  );
  if (Number.isNaN(date.getTime())) return null;

  // Tolak tanggal yang "meluber" (31-02, 25:00) dengan membandingkan balik.
  const check = jakartaParts(date);
  if (
    check.year !== year ||
    check.month !== month ||
    check.day !== day ||
    check.hour !== hour ||
    check.minute !== minute
  ) {
    return null;
  }
  if (date.getTime() <= now) return null;

  return date.toISOString();
}

/** Teks QC dipisah koma → daftar unik, maks 10 item. */
export function parseQcText(text: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of text.split(",")) {
    const item = raw.trim().slice(0, 60);
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
    if (items.length === 10) break;
  }
  return items;
}

/** Format callback data untuk inline keyboard. */
export function callbackData(
  kind: "order" | "status" | "qc" | "qc-done",
  orderId: string,
  extra?: string | number,
): string {
  if (kind === "order") return `o:${orderId}`;
  if (kind === "status") return `s:${orderId}:${extra}`;
  if (kind === "qc") return `q:${orderId}:${extra}`;
  return `qd:${orderId}`;
}

/** Parse callback data, validasi uuid & status. */
export function parseCallback(
  data: string,
):
  | { kind: "order"; orderId: string }
  | { kind: "status"; orderId: string; status: ServiceStatus }
  | { kind: "qc"; orderId: string; index: number }
  | { kind: "qc-done"; orderId: string }
  | null {
  if (!data) return null;

  // o:<uuid>
  const orderMatch = data.match(/^o:([0-9a-f-]{36})$/i);
  if (orderMatch) return { kind: "order", orderId: orderMatch[1] };

  // s:<uuid>:<status>
  const statusMatch = data.match(/^s:([0-9a-f-]{36}):(.+)$/i);
  if (statusMatch) {
    const orderId = statusMatch[1];
    const status = statusMatch[2] as ServiceStatus;
    const validStatuses: ServiceStatus[] = [
      "masuk",
      "diagnosa",
      "menunggu_persetujuan",
      "dikerjakan",
      "menunggu_sparepart",
      "selesai",
      "diambil",
      "batal",
    ];
    if (validStatuses.includes(status)) {
      return { kind: "status", orderId, status };
    }
  }

  // q:<uuid>:<index>
  const qcMatch = data.match(/^q:([0-9a-f-]{36}):(\d{1,2})$/i);
  if (qcMatch) {
    return { kind: "qc", orderId: qcMatch[1], index: Number(qcMatch[2]) };
  }

  // qd:<uuid>
  const qcDoneMatch = data.match(/^qd:([0-9a-f-]{36})$/i);
  if (qcDoneMatch) return { kind: "qc-done", orderId: qcDoneMatch[1] };

  return null;
}
