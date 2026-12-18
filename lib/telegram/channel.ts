/**
 * Post unit ke channel Telegram + komentar update di bawah post itu.
 * Semua pengiriman best-effort: kegagalan hanya di-log, tidak melempar.
 */

import { ATTACHMENT_BUCKET, MAX_ATTACHMENTS_PER_KIND } from "@/lib/admin/attachments";
import type { EquipmentItem } from "@/lib/admin/equipment";
import { deviceTypeLabels, serviceStatusLabels } from "@/lib/admin/format";
import type { DeviceType, ServiceStatus } from "@/lib/admin/types";
import { trackingUrl } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import {
  sendTelegramMediaGroup,
  sendTelegramMessage,
  sendTelegramPhoto,
} from "./api";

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

export type ChannelMedia =
  | { kind: "text"; text: string }
  | { kind: "photo"; photoUrl: string; caption: string }
  | { kind: "album"; items: { photoUrl: string; caption?: string }[] };

const MAX_ALBUM = 10;

/**
 * Bentuk kiriman channel dari foto: tanpa foto → teks, 1 foto → foto,
 * lebih dari 1 → album dengan caption hanya di item pertama.
 */
export function buildChannelMedia(
  caption: string,
  photoUrls: string[],
): ChannelMedia {
  const urls = photoUrls.slice(0, MAX_ALBUM);
  if (urls.length === 0) return { kind: "text", text: caption };
  if (urls.length === 1) {
    return { kind: "photo", photoUrl: urls[0], caption };
  }
  return {
    kind: "album",
    items: urls.map((photoUrl, index) =>
      index === 0 ? { photoUrl, caption } : { photoUrl },
    ),
  };
}

export type PhotoWindow = {
  after: string | null;
  until: string;
};

/**
 * Rentang foto untuk satu perubahan status: setelah riwayat sebelumnya
 * (bila ada), sampai riwayat yang baru dibuat. Baris urut terbaru dulu.
 */
export function photoWindow(
  history: readonly { created_at: string }[],
): PhotoWindow | null {
  const current = history[0];
  if (!current) return null;
  return {
    after: history[1]?.created_at ?? null,
    until: current.created_at,
  };
}

/**
 * URL foto `Sesudah` yang diunggah sejak perubahan status sebelumnya.
 */
// shortcut: foto yang diunggah bot setelah RPC /lapor ikut terhitung untuk
// transisi dashboard berikutnya; tambah penanda channel_sent_at di
// service_attachments kalau duplikasi ini mengganggu.
export async function loadStatusUpdatePhotoUrls(
  orderId: string,
): Promise<string[]> {
  const supabase = createSupabaseAdminClient();

  const { data: history, error: historyError } = await supabase
    .from("service_status_history")
    .select("created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(2)
    .returns<{ created_at: string }[]>();

  if (historyError) {
    console.error("rentang foto update status gagal dibaca:", historyError);
    return [];
  }
  const window = photoWindow(history ?? []);
  if (!window) return [];

  const { data: attachments, error: attachmentsError } = await supabase
    .from("service_attachments")
    .select("storage_path")
    .eq("order_id", orderId)
    .eq("kind", "after")
    .gt("created_at", window.after ?? "1970-01-01T00:00:00.000Z")
    .lte("created_at", window.until)
    .order("created_at", { ascending: true })
    .limit(MAX_ALBUM)
    .returns<{ storage_path: string }[]>();

  if (attachmentsError) {
    console.error("foto update status gagal dibaca:", attachmentsError);
    return [];
  }
  if (!attachments || attachments.length === 0) return [];

  const signedUrls = await Promise.all(
    attachments.map(async (attachment) => {
      const { data: signed, error: signedError } = await supabase.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrl(attachment.storage_path, 600);
      if (signedError) {
        console.error("signed URL foto update gagal:", signedError);
      }
      return signed?.signedUrl ?? null;
    }),
  );
  return signedUrls.filter((url): url is string => Boolean(url));
}

export type OrderPostFailure =
  | "channel-config"
  | "token-config"
  | "no-photo"
  | "claim-failed"
  | "signed-url-failed"
  | "data-read-failed"
  | "telegram-failed";

export type OrderPostResult = "posted" | "exists" | OrderPostFailure;

/** Respons error posting channel yang menyebut sebab dan langkah perbaikan. */
export function orderPostFailure(
  result: "posted" | OrderPostFailure,
): { status: number; message: string } | null {
  const map: Record<OrderPostFailure, { status: number; message: string }> = {
    "channel-config": {
      status: 422,
      message:
        "TELEGRAM_CHANNEL_ID belum diisi atau bukan angka di server. Isi env TELEGRAM_CHANNEL_ID dengan ID channel angka lalu restart server.",
    },
    "token-config": {
      status: 422,
      message:
        "TELEGRAM_BOT_TOKEN belum diisi di server. Isi token bot yang benar di environment server lalu coba lagi.",
    },
    "no-photo": {
      status: 422,
      message:
        "Order belum punya foto Before. Unggah minimal 1 foto before dulu lalu kirim ke channel.",
    },
    "claim-failed": {
      status: 500,
      message:
        "Posting channel gagal diklaim di database. Coba kirim lagi beberapa saat lagi.",
    },
    "signed-url-failed": {
      status: 500,
      message:
        "URL foto dari bucket service-photos gagal dibuat. Periksa bucket service-photos lalu coba kirim lagi.",
    },
    "data-read-failed": {
      status: 500,
      message:
        "Data order gagal dibaca untuk posting channel. Muat ulang halaman lalu coba kirim lagi.",
    },
    "telegram-failed": {
      status: 502,
      message:
        "Telegram menolak kiriman ke channel. Periksa bot sudah admin channel dan token benar lalu coba lagi.",
    },
  };
  return result === "posted" ? null : map[result];
}

/**
 * Pastikan order punya tepat satu post channel.
 * Klaim baris dulu (PK order_id), baru kirim, supaya tidak ada post ganda.
 */
export async function ensureOrderPost(
  orderId: string,
): Promise<OrderPostResult> {
  const rawChannelId = process.env.TELEGRAM_CHANNEL_ID;
  if (!rawChannelId) return "channel-config";
  const channelId = Number(rawChannelId);
  if (!Number.isFinite(channelId)) return "channel-config";
  if (!process.env.TELEGRAM_BOT_TOKEN) return "token-config";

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
    return "claim-failed";
  }
  if (!claim) return "exists";

  const { data: attachments } = await supabase
    .from("service_attachments")
    .select("storage_path")
    .eq("order_id", orderId)
    .eq("kind", "before")
    .order("created_at", { ascending: true })
    .limit(MAX_ATTACHMENTS_PER_KIND);

  if (!attachments || attachments.length === 0) {
    await supabase.from("order_channel_posts").delete().eq("order_id", orderId);
    return "no-photo";
  }

  const signedUrls = await Promise.all(
    attachments.map(async (attachment) => {
      const { data: signed, error: signedError } = await supabase.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrl(attachment.storage_path, 600);
      if (signedError) console.error("signed URL foto gagal:", signedError);
      return signed?.signedUrl ?? null;
    }),
  );
  const photoUrls = signedUrls.filter((url): url is string => Boolean(url));

  if (photoUrls.length === 0) {
    // Foto ada tapi tidak satu pun bisa diunduh Telegram: batalkan klaim
    // supaya percobaan berikutnya masih bisa posting.
    await supabase.from("order_channel_posts").delete().eq("order_id", orderId);
    return "signed-url-failed";
  }

  const { data: order, error: orderError } = await supabase
    .from("service_orders")
    .select(
      "id, ticket_number, complaint, action_plan, device_password, customer_note, pickup_scheduled_at, equipment, customer:customers(full_name, phone), device:devices(device_type, brand, model), referral:referral_codes(code)",
    )
    .eq("id", orderId)
    .maybeSingle<RawOrder>();

  if (orderError || !order) {
    if (orderError) console.error("order channel gagal dibaca:", orderError);
    await supabase.from("order_channel_posts").delete().eq("order_id", orderId);
    return "data-read-failed";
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

  const media = buildChannelMedia(caption, photoUrls);

  let messageId: number | null = null;
  if (media.kind === "album") {
    messageId = await sendTelegramMediaGroup({
      chatId: channelId,
      items: media.items,
    });
  } else if (media.kind === "photo") {
    messageId = await sendTelegramPhoto({
      chatId: channelId,
      photoUrl: media.photoUrl,
      caption: media.caption,
    });
  } else {
    messageId = await sendTelegramMessage({
      chatId: channelId,
      text: media.text,
    });
  }

  if (!messageId) {
    await supabase.from("order_channel_posts").delete().eq("order_id", orderId);
    return "telegram-failed";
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
  photoUrls?: string[];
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

  const reply = {
    chatId: mapping.discussion_chat_id,
    replyToMessageId: mapping.discussion_message_id,
    messageThreadId: mapping.discussion_thread_id ?? undefined,
  };

  const media = buildChannelMedia(lines.join("\n"), input.photoUrls ?? []);
  if (media.kind === "album") {
    await sendTelegramMediaGroup({ ...reply, items: media.items });
  } else if (media.kind === "photo") {
    await sendTelegramPhoto({
      ...reply,
      photoUrl: media.photoUrl,
      caption: media.caption,
    });
  } else {
    await sendTelegramMessage({ ...reply, text: media.text });
  }
}
