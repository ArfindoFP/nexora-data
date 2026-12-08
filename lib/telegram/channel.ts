/**
 * Post unit ke channel Telegram + komentar update di bawah post itu.
 * Semua pengiriman best-effort: kegagalan hanya di-log, tidak melempar.
 */

import { ATTACHMENT_BUCKET } from "@/lib/admin/attachments";
import type { EquipmentItem } from "@/lib/admin/equipment";
import { deviceTypeLabels, serviceStatusLabels } from "@/lib/admin/format";
import type { DeviceType, ServiceStatus } from "@/lib/admin/types";
import { trackingUrl } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { sendTelegramMessage, sendTelegramPhoto } from "./api";

const MAX_CAPTION = 1024;
const LONG_FIELDS = ["Catatan", "Keluhan", "Tindakan"] as const;

export type OrderPostData = {
  ticket_number: string;
  complaint: string | null;
  action_plan: string | null;
  customer_note: string | null;
  pickup_scheduled_at: string | null;
  equipment: { label: string }[] | null;
  has_password: boolean;
  referral_code: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  device_type: DeviceType | null;
  device_brand: string | null;
  device_model: string | null;
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** 081234567849 → 0812******49 */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 6) return digits || null;
  const stars = "*".repeat(Math.max(4, digits.length - 6));
  return `${digits.slice(0, 4)}${stars}${digits.slice(-2)}`;
}

function pickupText(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  })
    .format(date)
    .replace(",", "");
}

function unitText(order: OrderPostData): string | null {
  if (!order.device_type && !order.device_brand) return null;
  const kind = order.device_type ? deviceTypeLabels[order.device_type] : "";
  const name = [order.device_brand, order.device_model].filter(Boolean).join(" ");
  return [kind, name].filter(Boolean).join(" · ");
}

/** Caption post unit. Baris kosong tidak ditampilkan. Batas 1024 karakter. */
export function buildOrderCaption(order: OrderPostData): string {
  const lines: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null) => {
    if (value && value.trim() !== "") lines.push({ label, value: value.trim() });
  };

  lines.push({ label: "NEXORA DATA", value: "UNIT MASUK" });
  add("No. Tiket", order.ticket_number);
  add("Pelanggan", order.customer_name);
  add("No. HP", maskPhone(order.customer_phone));
  add("Unit", unitText(order));
  add("Tindakan", order.action_plan);
  add(
    "Kelengkapan",
    order.equipment?.map((item) => item.label).join(", ") ?? null,
  );
  add("Password", order.has_password ? "ada (dashboard)" : null);
  add("Pengambilan", pickupText(order.pickup_scheduled_at));
  add("Referral", order.referral_code);
  add("Catatan", order.customer_note);
  add("Keluhan", order.complaint);
  add("Cek status", trackingUrl(order.ticket_number));

  let text = lines.map((line) => `${line.label}: ${line.value}`).join("\n");

  // Panjang dihitung sebelum escape: Telegram menghitung entitas sebagai 1 char.
  if (text.length > MAX_CAPTION) {
    for (const label of LONG_FIELDS) {
      const line = lines.find((item) => item.label === label);
      if (!line || line.value.length <= 40) continue;
      line.value = `${line.value.slice(0, 160).trimEnd()}…`;
      text = lines.map((item) => `${item.label}: ${item.value}`).join("\n");
      if (text.length <= MAX_CAPTION) break;
    }
  }
  if (text.length > MAX_CAPTION) {
    text = `${text.slice(0, MAX_CAPTION - 1).trimEnd()}…`;
  }

  return escapeHtml(text);
}

type RawOrder = {
  id: string;
  ticket_number: string;
  complaint: string | null;
  action_plan: string | null;
  device_password: string | null;
  customer_note: string | null;
  pickup_scheduled_at: string | null;
  equipment: EquipmentItem[] | null;
  customer: { full_name: string; phone: string | null } | null;
  device: { device_type: DeviceType; brand: string; model: string } | null;
  referral: { code: string } | null;
};

/**
 * Pastikan order punya tepat satu post channel.
 * Klaim baris dulu (PK order_id), baru kirim, supaya tidak ada post ganda.
 */
export async function ensureOrderPost(
  orderId: string,
): Promise<"posted" | "exists" | "skipped" | "failed"> {
  const rawChannelId = process.env.TELEGRAM_CHANNEL_ID;
  if (!rawChannelId) return "skipped";
  const channelId = Number(rawChannelId);
  if (!Number.isFinite(channelId)) return "skipped";

  const supabase = createSupabaseAdminClient();

  const { data: claim, error: claimError } = await supabase
    .from("order_channel_posts")
    .upsert(
      { order_id: orderId, channel_chat_id: channelId },
      { onConflict: "order_id", ignoreDuplicates: true },
    )
    .select("order_id")
    .maybeSingle();

  if (claimError) {
    console.error("order_channel_posts klaim gagal:", claimError);
    return "failed";
  }
  if (!claim) return "exists";

  const { data: order } = await supabase
    .from("service_orders")
    .select(
      "id, ticket_number, complaint, action_plan, device_password, customer_note, pickup_scheduled_at, equipment, customer:customers(full_name, phone), device:devices(device_type, brand, model), referral:referral_codes(code)",
    )
    .eq("id", orderId)
    .maybeSingle<RawOrder>();

  if (!order) {
    await supabase.from("order_channel_posts").delete().eq("order_id", orderId);
    return "failed";
  }

  const { data: attachment } = await supabase
    .from("service_attachments")
    .select("storage_path")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<{ storage_path: string }>();

  let photoUrl: string | null = null;
  if (attachment) {
    const { data: signed, error: signedError } = await supabase.storage
      .from(ATTACHMENT_BUCKET)
      .createSignedUrl(attachment.storage_path, 600);
    if (signedError) console.error("signed URL foto gagal:", signedError);
    photoUrl = signed?.signedUrl ?? null;
  }

  const caption = buildOrderCaption({
    ticket_number: order.ticket_number,
    complaint: order.complaint,
    action_plan: order.action_plan,
    customer_note: order.customer_note,
    pickup_scheduled_at: order.pickup_scheduled_at,
    equipment: order.equipment,
    has_password: Boolean(order.device_password),
    referral_code: order.referral?.code ?? null,
    customer_name: order.customer?.full_name ?? null,
    customer_phone: order.customer?.phone ?? null,
    device_type: order.device?.device_type ?? null,
    device_brand: order.device?.brand ?? null,
    device_model: order.device?.model ?? null,
  });

  let messageId: number | null = null;
  if (photoUrl) {
    messageId = await sendTelegramPhoto({ chatId: channelId, photoUrl, caption });
  }
  if (!messageId) {
    // Foto ditolak/tidak ada: kirim sebagai teks biasa.
    messageId = await sendTelegramMessage({ chatId: channelId, text: caption });
  }

  if (!messageId) {
    await supabase.from("order_channel_posts").delete().eq("order_id", orderId);
    return "failed";
  }

  const { error: updateError } = await supabase
    .from("order_channel_posts")
    .update({ channel_message_id: messageId })
    .eq("order_id", orderId);
  if (updateError) console.error("simpan message_id channel gagal:", updateError);

  return "posted";
}

/**
 * Kirim update status sebagai komentar di bawah post order.
 * Tanpa mapping post channel → diam (order lama tidak disentuh).
 */
export async function postOrderUpdate(input: {
  orderId: string;
  ticket: string;
  status: ServiceStatus;
  note: string | null;
}): Promise<void> {
  const supabase = createSupabaseAdminClient();

  const { data: mapping } = await supabase
    .from("order_channel_posts")
    .select("discussion_chat_id, discussion_message_id, discussion_thread_id")
    .eq("order_id", input.orderId)
    .maybeSingle<{
      discussion_chat_id: number | null;
      discussion_message_id: number | null;
      discussion_thread_id: number | null;
    }>();

  if (!mapping?.discussion_chat_id || !mapping.discussion_message_id) {
    console.info("Update Telegram tanpa post channel, dilewati:", input.orderId);
    return;
  }

  const lines = [
    `UPDATE · ${escapeHtml(input.ticket)}`,
    `Status: ${escapeHtml(serviceStatusLabels[input.status] ?? input.status)}`,
  ];
  if (input.note) lines.push(`Catatan: ${escapeHtml(input.note)}`);

  await sendTelegramMessage({
    chatId: mapping.discussion_chat_id,
    text: lines.join("\n"),
    replyToMessageId: mapping.discussion_message_id,
    messageThreadId: mapping.discussion_thread_id ?? undefined,
  });
}
