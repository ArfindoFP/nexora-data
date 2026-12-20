/**
 * Webhook Telegram Bot.
 * Hanya menerima message (chat pribadi) dan callback_query.
 * Secret token divalidasi SEBELUM parsing body.
 */

import {
  ATTACHMENT_BUCKET,
  MAX_ATTACHMENTS_PER_KIND,
  MAX_ATTACHMENT_BYTES,
  attachmentPath,
} from "@/lib/admin/attachments";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  answerCallbackQuery,
  downloadTelegramFile,
  editTelegramMessage,
  getTelegramFile,
  sendTelegramMessage,
} from "@/lib/telegram/api";
import { parseCommand } from "@/lib/telegram/commands";
import { channelOrigin } from "@/lib/telegram/discussion";
import { postOrderUpdate } from "@/lib/telegram/channel";
import {
  addPendingMedia,
  pickLargestPhoto,
  type PendingMedia,
  type TelegramPhotoSize,
} from "@/lib/telegram/media";
import {
  QC_PRESETS,
  REPORT_PROMPTS,
  allowedReportStatuses,
  callbackData,
  parseCallback,
  parseQcText,
  parseReportAmount,
  parseReportEquipment,
  parseReportEstimate,
  reportNoteRequired,
  reportSteps,
  type ReportField,
} from "@/lib/telegram/report";
import { resolveStaffByTelegramId, findProfileByEmail, linkStaff } from "@/lib/telegram/bindings";
import type { EquipmentItem } from "@/lib/admin/equipment";
import type { ServiceStatus } from "@/lib/admin/types";
import { safeEqual } from "@/lib/telegram/secret";
import { rateLimit } from "@/lib/supabase/rate-limit";

const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const BOOTSTRAP_SECRET = process.env.TELEGRAM_BOOTSTRAP_SECRET;
const PENDING_TTL_MS = 15 * 60_000;

function hasBootstrap(): boolean {
  return Boolean(BOOTSTRAP_SECRET && BOOTSTRAP_SECRET.length > 0);
}

type TgMessage = {
  message_id: number;
  from?: { id: number; is_bot?: boolean; first_name?: string };
  chat: { id: number; type: string };
  message_thread_id?: number;
  is_automatic_forward?: boolean;
  forward_origin?: {
    type?: string;
    chat?: { id: number };
    message_id?: number;
  };
  forward_from_chat?: { id: number };
  forward_from_message_id?: number;
  text?: string;
  photo?: TelegramPhotoSize[];
};

type PendingData = {
  diagnosis?: string;
  amount?: number;
  estimate?: string;
  equipment?: EquipmentItem[];
  approval?: boolean;
  qc?: string[];
};

type PendingRow = {
  order_id: string;
  status: ServiceStatus;
  created_at: string;
  step: string | null;
  data: PendingData | null;
  media: PendingMedia[] | null;
};

/**
 * Post channel yang di-auto-forward ke grup diskusi membawa id post aslinya.
 * Simpan grup + thread + id pesan supaya update berikutnya jadi komentar.
 */
async function captureDiscussionThread(message: TgMessage): Promise<void> {
  const origin = channelOrigin(message);
  if (!origin) return;
  const { channelChatId, channelMessageId } = origin;

  const supabase = createSupabaseAdminClient();
  const { error } = await supabase
    .from("order_channel_posts")
    .update({
      discussion_chat_id: message.chat.id,
      discussion_thread_id: message.message_thread_id ?? null,
      discussion_message_id: message.message_id,
    })
    .eq("channel_chat_id", channelChatId)
    .eq("channel_message_id", channelMessageId);

  if (error) console.error("simpan grup diskusi gagal:", error);
}

export async function POST(request: Request): Promise<Response> {
  // 1. Validasi secret token di header
  const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
  if (!WEBHOOK_SECRET || !secretHeader || !safeEqual(secretHeader, WEBHOOK_SECRET)) {
    return new Response(null, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 200 });
  }

  type TgCallbackQuery = {
    id: string;
    from: { id: number; is_bot?: boolean; first_name?: string };
    data?: string;
    message?: TgMessage;
  };
  type TgUpdate = {
    update_id: number;
    message?: TgMessage;
    callback_query?: TgCallbackQuery;
  };

  const update = body as TgUpdate;
  const updateId = update.update_id ?? 0;

  // 2. Abaikan channel_post, edited_message, message bukan private.
  //    Auto-forward dari channel ke grup diskusi disimpan dulu sebagai peta.
  const message = update.message;
  if (message?.is_automatic_forward) {
    await captureDiscussionThread(message);
    return new Response(null, { status: 200 });
  }
  if (message && message.chat.type !== "private") {
    return new Response(null, { status: 200 });
  }

  const callbackQuery = update.callback_query as Record<string, unknown> | undefined;

  // 3. message → foto laporan, isian sesi, atau perintah
  if (message) {
    const from = message.from as Record<string, unknown> | undefined;
    const telegramUserId = Number(from?.id ?? 0);
    const telegramChatId = Number(message.chat?.id ?? 0);
    const text = String(message.text ?? "").trim();
    const parsedCmd = parseCommand(text);

    if (parsedCmd?.name === "urungkan") {
      await dropPending(telegramUserId);
      await sendTelegramMessage({
        chatId: telegramChatId,
        text: "Sesi laporan dibatalkan.",
      });
      return new Response(null, { status: 200 });
    }

    if (message.photo && message.photo.length > 0) {
      await handlePendingPhoto(telegramUserId, telegramChatId, message.photo);
      return new Response(null, { status: 200 });
    }

    // Bukan perintah atau /lewati-/ya → isian sesi laporan yang sedang berjalan.
    if (
      text &&
      (!parsedCmd || parsedCmd.name === "lewati" || parsedCmd.name === "ya")
    ) {
      await handlePendingText(
        telegramUserId,
        telegramChatId,
        updateId,
        text,
        parsedCmd?.name === "lewati",
      );
      return new Response(null, { status: 200 });
    }

    // Perintah
    const staff = await resolveStaffByTelegramId(telegramUserId);
    const isOwner = staff?.role === "owner";

    switch (parsedCmd?.name) {
      case "start": {
        await sendTelegramMessage({
          chatId: telegramChatId,
          text: `Telegram ID kamu: <code>${telegramUserId}</code>.${hasBootstrap() ? "\n\nMinta owner menjalankan <code>/claim &lt;secret&gt;</code> lalu <code>/ikat &lt;id&gt; &lt;email&gt;</code>." : "\n\nBelum ada bootstrap secret."}`,
        });
        break;
      }

      case "claim": {
        const bootstrapSecret = BOOTSTRAP_SECRET;
        if (!hasBootstrap() || !bootstrapSecret) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Bootstrap secret tidak dikonfigurasi." });
          break;
        }
        const claimLimit = await rateLimit(`telegram-claim:${telegramUserId}`, 5, 15 * 60_000);
        if (!claimLimit.ok) {
          await sendTelegramMessage({
            chatId: telegramChatId,
            text: "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.",
          });
          break;
        }
        const provided = parsedCmd.args[0] ?? "";
        if (!safeEqual(provided, bootstrapSecret)) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Secret salah." });
          break;
        }
        // Cek sudah punya binding owner
        const supabase = createSupabaseAdminClient();
        const { data: existing } = await supabase
          .from("staff_telegram")
          .select("profile_id")
          .eq("telegram_user_id", telegramUserId)
          .maybeSingle();
        if (existing) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Akun ini sudah terikat." });
          break;
        }
        // Cari owner tunggal
        const { data: owner } = await supabase
          .from("profiles")
          .select("id")
          .eq("role", "owner")
          .eq("is_active", true)
          .limit(1)
          .maybeSingle<{ id: string }>();
        if (!owner) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Owner tidak ditemukan." });
          break;
        }
        const res = await linkStaff(telegramUserId, telegramChatId, owner.id);
        await sendTelegramMessage({ chatId: telegramChatId, text: res.message });
        break;
      }

      case "ikat": {
        if (!isOwner) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Hanya owner yang boleh mengikat akun teknisi." });
          break;
        }
        const targetId = Number(parsedCmd.args[0] ?? 0);
        const email = parsedCmd.args[1]?.toLowerCase().trim() ?? "";
        if (!targetId || !email) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Format: /ikat <telegram_id> <email>" });
          break;
        }
        const profile = await findProfileByEmail(email);
        if (!profile) {
          await sendTelegramMessage({ chatId: telegramChatId, text: `Profil dengan email <code>${email}</code> tidak ditemukan atau tidak aktif.` });
          break;
        }
        const res = await linkStaff(targetId, 0, profile.id);
        await sendTelegramMessage({ chatId: telegramChatId, text: res.message });
        break;
      }

      case "lapor": {
        if (!staff) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Kamu belum terdaftar sebagai teknisi. Minta owner menjalankan /ikat." });
          break;
        }
        await dropPending(telegramUserId);
        await showOrderList(staff.profileId, telegramChatId);
        break;
      }

      default: {
        await sendTelegramMessage({ chatId: telegramChatId, text: "Perintah tidak dikenal. Coba /lapor." });
      }
    }
    return new Response(null, { status: 200 });
  }

  // 4. callback_query → pilih order / status / toggle QC
  if (callbackQuery) {
    const cbId = String(callbackQuery.id ?? "");
    const from = callbackQuery.from as Record<string, unknown> | undefined;
    const telegramUserId = Number(from?.id ?? 0);
    const data = String(callbackQuery.data ?? "");
    const cbMessage = callbackQuery.message as TgMessage | undefined;

    await answerCallbackQuery({ callbackQueryId: cbId });

    const staff = await resolveStaffByTelegramId(telegramUserId);
    if (!staff) {
      await sendTelegramMessage({ chatId: telegramUserId, text: "Kamu belum terdaftar sebagai teknisi." });
      return new Response(null, { status: 200 });
    }

    const parsed = parseCallback(data);
    if (!parsed) {
      await sendTelegramMessage({ chatId: telegramUserId, text: "Data callback tidak valid." });
      return new Response(null, { status: 200 });
    }

    if (parsed.kind === "order") {
      await showStatusButtons(staff.profileId, parsed.orderId, telegramUserId);
    } else if (parsed.kind === "status") {
      // Validasi ulang: order milik teknisi & status diizinkan
      const supabase = createSupabaseAdminClient();
      const { data: order } = await supabase
        .from("service_orders")
        .select("id, status, assigned_technician_id")
        .eq("id", parsed.orderId)
        .eq("assigned_technician_id", staff.profileId)
        .maybeSingle<{ id: string; status: ServiceStatus; assigned_technician_id: string }>();

      if (!order) {
        await sendTelegramMessage({ chatId: telegramUserId, text: "Order tidak ditemukan atau bukan tugasmu." });
        return new Response(null, { status: 200 });
      }

      const allowed = allowedReportStatuses(order.status);
      if (!allowed.includes(parsed.status)) {
        await sendTelegramMessage({ chatId: telegramUserId, text: "Status ini tidak boleh dipilih saat ini." });
        return new Response(null, { status: 200 });
      }

      const steps = reportSteps(parsed.status, staff.role !== "teknisi");
      const firstStep = steps[0] ?? "note";
      const { error } = await supabase.from("telegram_pending").upsert({
        telegram_user_id: telegramUserId,
        order_id: parsed.orderId,
        status: parsed.status,
        step: firstStep,
        data: {},
        media: [],
        created_at: new Date().toISOString(),
      });
      if (error) {
        console.error("telegram_pending upsert error:", error);
        await sendTelegramMessage({ chatId: telegramUserId, text: "Gagal menyiapkan laporan. Coba lagi." });
        return new Response(null, { status: 200 });
      }

      await sendStepPrompt(telegramUserId, parsed.status, firstStep, {
        order_id: parsed.orderId,
        status: parsed.status,
        created_at: new Date().toISOString(),
        step: firstStep,
        data: {},
        media: [],
      });
    } else if (parsed.kind === "qc") {
      await handleQcToggle(telegramUserId, parsed.orderId, parsed.index, cbMessage);
    } else if (parsed.kind === "qc-done") {
      await handleQcDone(telegramUserId, parsed.orderId);
    }
    return new Response(null, { status: 200 });
  }

  // 5. Update lain → diam
  return new Response(null, { status: 200 });
}

async function loadPending(telegramUserId: number): Promise<PendingRow | null> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("telegram_pending")
    .select("order_id, status, created_at, step, data, media")
    .eq("telegram_user_id", telegramUserId)
    .maybeSingle<PendingRow>();
  return data ?? null;
}

async function dropPending(telegramUserId: number): Promise<void> {
  const supabase = createSupabaseAdminClient();
  await supabase.from("telegram_pending").delete().eq("telegram_user_id", telegramUserId);
}

/** Cek sesi kedaluwarsa; hapus dan beri tahu bila ya. */
async function checkExpired(
  telegramUserId: number,
  pending: PendingRow,
): Promise<boolean> {
  const ageMs = Date.now() - new Date(pending.created_at).getTime();
  if (ageMs < PENDING_TTL_MS) return false;
  await dropPending(telegramUserId);
  await sendTelegramMessage({
    chatId: telegramUserId,
    text: "Sesi laporan kedaluwarsa. Kirim /lapor lagi.",
  });
  return true;
}

function notePrompt(target: ServiceStatus, photoCount: number): string {
  const photo = photoCount > 0 ? ` ${photoCount} foto akan dikirim sebagai komentar.` : "";
  if (reportNoteRequired(target)) {
    return `Kirim catatan untuk pelanggan (minimal 3 karakter).${photo}`;
  }
  return `Kirim catatan untuk pelanggan (maks 1000 karakter), atau /lewati untuk tanpa catatan.${photo}`;
}

function qcKeyboard(orderId: string, selected: string[]) {
  const rows = QC_PRESETS.map((label, index) => [
    {
      text: `${selected.includes(label) ? "☑" : "☐"} ${label}`,
      callback_data: callbackData("qc", orderId, index),
    },
  ]);
  rows.push([{ text: "Lanjut", callback_data: callbackData("qc-done", orderId) }]);
  return { inline_keyboard: rows };
}

function qcText(selected: string[]): string {
  return `QC sebelum selesai:\n${QC_PRESETS.map(
    (label) => `${selected.includes(label) ? "☑" : "☐"} ${label}`,
  ).join("\n")}`;
}

async function sendStepPrompt(
  chatId: number,
  target: ServiceStatus,
  step: string,
  pending: PendingRow,
): Promise<void> {
  if (step === "note") {
    await sendTelegramMessage({
      chatId,
      text: notePrompt(target, pending.media?.length ?? 0),
      replyMarkup: { force_reply: true, selective: true },
    });
    return;
  }
  if (step === "qc") {
    const selected = pending.data?.qc ?? [];
    await sendTelegramMessage({
      chatId,
      text: qcText(selected),
      replyMarkup: qcKeyboard(pending.order_id, selected),
    });
    return;
  }
  const field = step as ReportField;
  await sendTelegramMessage({
    chatId,
    text: REPORT_PROMPTS[field],
    replyMarkup: { force_reply: true, selective: true },
  });
}

/** Simpan jawaban satu langkah lalu lanjut ke langkah berikutnya. */
async function advanceStep(
  telegramUserId: number,
  chatId: number,
  pending: PendingRow,
  data: PendingData,
): Promise<void> {
  const supabase = createSupabaseAdminClient();
  const staff = await resolveStaffByTelegramId(telegramUserId);
  const steps = reportSteps(pending.status, staff?.role !== "teknisi");
  const current = pending.step as ReportField | "note" | null;
  const index = current ? steps.indexOf(current as ReportField) : -1;
  const next = index >= 0 ? (steps[index + 1] ?? "note") : "note";

  await supabase
    .from("telegram_pending")
    .update({
      data,
      step: next,
      created_at: new Date().toISOString(),
    })
    .eq("telegram_user_id", telegramUserId);

  await sendStepPrompt(chatId, pending.status, next, { ...pending, data, step: next });
}

async function handlePendingText(
  telegramUserId: number,
  chatId: number,
  updateId: number,
  text: string,
  isSkip: boolean,
): Promise<void> {
  const pending = await loadPending(telegramUserId);
  if (!pending) return; // bukan bagian laporan, abaikan
  if (await checkExpired(telegramUserId, pending)) return;

  const step = pending.step ?? "note";
  const data: PendingData = pending.data ?? {};

  if (isSkip) {
    if (step === "equipment") {
      await advanceStep(telegramUserId, chatId, pending, data);
      return;
    }
    if (step !== "note") {
      await sendTelegramMessage({
        chatId,
        text: "/lewati tidak berlaku untuk langkah ini.",
      });
      return;
    }
    if (reportNoteRequired(pending.status) || (pending.media?.length ?? 0) > 0) {
      await sendTelegramMessage({
        chatId,
        text:
          (pending.media?.length ?? 0) > 0
            ? "Laporan berfoto wajib punya catatan. Kirim catatan minimal 3 karakter."
            : "Status ini wajib punya catatan. Kirim catatan minimal 3 karakter.",
      });
      return;
    }
    await finalizeReport(telegramUserId, chatId, updateId, pending, null);
    return;
  }

  if (step === "note") {
    await finalizeReport(
      telegramUserId,
      chatId,
      updateId,
      pending,
      text.slice(0, 1000),
    );
    return;
  }

  if (step === "diagnosis") {
    const diagnosis = text.trim();
    if (diagnosis.length < 10) {
      await sendTelegramMessage({
        chatId,
        text: "Diagnosa minimal 10 karakter. Coba lagi.",
        replyMarkup: { force_reply: true, selective: true },
      });
      return;
    }
    await advanceStep(telegramUserId, chatId, pending, { ...data, diagnosis });
    return;
  }

  if (step === "amount") {
    const amount = parseReportAmount(text);
    if (amount === null) {
      await sendTelegramMessage({
        chatId,
        text: "Nominal tidak valid. Kirim angka lebih dari 0, contoh <code>150000</code>.",
        replyMarkup: { force_reply: true, selective: true },
      });
      return;
    }
    await advanceStep(telegramUserId, chatId, pending, { ...data, amount });
    return;
  }

  if (step === "estimate") {
    const estimate = parseReportEstimate(text);
    if (!estimate) {
      await sendTelegramMessage({
        chatId,
        text: "Format salah atau waktu sudah lewat. Kirim <code>DD-MM-YYYY HH:mm</code> (WIB), contoh <code>12-12-2026 17:00</code>.",
        replyMarkup: { force_reply: true, selective: true },
      });
      return;
    }
    await advanceStep(telegramUserId, chatId, pending, { ...data, estimate });
    return;
  }

  if (step === "approval") {
    if (text.trim().toLowerCase() !== "/ya") {
      await sendTelegramMessage({
        chatId,
        text: "Ketik /ya bila pelanggan sudah setuju.",
        replyMarkup: { force_reply: true, selective: true },
      });
      return;
    }
    await advanceStep(telegramUserId, chatId, pending, { ...data, approval: true });
    return;
  }

  if (step === "equipment") {
    const equipment = parseReportEquipment(text);
    await advanceStep(telegramUserId, chatId, pending, { ...data, equipment });
    return;
  }

  if (step === "qc") {
    const extra = parseQcText(text);
    const qc = [...new Set([...(data.qc ?? []), ...extra])].slice(0, 10);
    if (qc.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "Pilih minimal satu item QC.",
      });
      return;
    }
    await advanceStep(telegramUserId, chatId, pending, { ...data, qc });
    return;
  }
}

async function handlePendingPhoto(
  telegramUserId: number,
  chatId: number,
  photos: TelegramPhotoSize[],
): Promise<void> {
  const pending = await loadPending(telegramUserId);
  if (!pending) {
    await sendTelegramMessage({
      chatId,
      text: "Foto belum masuk laporan. Kirim /lapor dulu.",
    });
    return;
  }
  if (await checkExpired(telegramUserId, pending)) return;

  const largest = pickLargestPhoto(photos);
  if (!largest) return;

  const media = pending.media ?? [];
  if (media.length >= MAX_ATTACHMENTS_PER_KIND) {
    await sendTelegramMessage({
      chatId,
      text: `Maksimal ${MAX_ATTACHMENTS_PER_KIND} foto per order.`,
    });
    return;
  }

  // Kuota gabungan dengan foto yang sudah tersimpan di galeri.
  const supabase = createSupabaseAdminClient();
  const { count } = await supabase
    .from("service_attachments")
    .select("id", { count: "exact", head: true })
    .eq("order_id", pending.order_id)
    .eq("kind", "after");
  if ((count ?? 0) + media.length >= MAX_ATTACHMENTS_PER_KIND) {
    await sendTelegramMessage({
      chatId,
      text: `Kuota ${MAX_ATTACHMENTS_PER_KIND} foto after untuk order ini sudah penuh.`,
    });
    return;
  }

  const result = addPendingMedia(media, {
    fileId: largest.file_id,
    uniqueId: largest.file_unique_id,
  });
  if (!result.added) {
    await sendTelegramMessage({
      chatId,
      text: "Foto ini sudah diterima.",
    });
    return;
  }

  await supabase
    .from("telegram_pending")
    .update({ media: result.list, created_at: new Date().toISOString() })
    .eq("telegram_user_id", telegramUserId);

  await sendTelegramMessage({
    chatId,
    text: `${result.list.length} foto diterima. Kirim foto lain, atau lanjutkan isian laporan.`,
  });
}

async function handleQcToggle(
  telegramUserId: number,
  orderId: string,
  index: number,
  cbMessage: TgMessage | undefined,
): Promise<void> {
  const pending = await loadPending(telegramUserId);
  if (
    !pending ||
    pending.order_id !== orderId ||
    (pending.step ?? "") !== "qc"
  ) {
    await sendTelegramMessage({
      chatId: telegramUserId,
      text: "Sesi QC tidak aktif. Kirim /lapor lagi.",
    });
    return;
  }

  const label = QC_PRESETS[index];
  if (!label) return;

  const data: PendingData = pending.data ?? {};
  const selected = new Set(data.qc ?? []);
  if (selected.has(label)) selected.delete(label);
  else selected.add(label);
  const qc = [...selected].slice(0, 10);

  const supabase = createSupabaseAdminClient();
  await supabase
    .from("telegram_pending")
    .update({ data: { ...data, qc }, created_at: new Date().toISOString() })
    .eq("telegram_user_id", telegramUserId);

  if (cbMessage) {
    await editTelegramMessage({
      chatId: telegramUserId,
      messageId: cbMessage.message_id,
      text: qcText(qc),
      replyMarkup: qcKeyboard(orderId, qc),
    });
  }
}

async function handleQcDone(
  telegramUserId: number,
  orderId: string,
): Promise<void> {
  const pending = await loadPending(telegramUserId);
  if (
    !pending ||
    pending.order_id !== orderId ||
    (pending.step ?? "") !== "qc"
  ) {
    await sendTelegramMessage({
      chatId: telegramUserId,
      text: "Sesi QC tidak aktif. Kirim /lapor lagi.",
    });
    return;
  }

  const qc = pending.data?.qc ?? [];
  if (qc.length === 0) {
    await sendTelegramMessage({
      chatId: telegramUserId,
      text: "Pilih minimal satu item QC dulu.",
    });
    return;
  }

  const supabase = createSupabaseAdminClient();
  await supabase
    .from("telegram_pending")
    .update({ step: "note", created_at: new Date().toISOString() })
    .eq("telegram_user_id", telegramUserId);

  await sendStepPrompt(telegramUserId, pending.status, "note", pending);
}

type StoredPhoto = { key: string; url: string };

const EXTENSION_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Unduh foto Telegram → bucket galeri `after`, kembalikan signed URL komentar. */
async function storePendingPhotos(
  orderId: string,
  media: PendingMedia[],
  uploadedBy: string,
): Promise<StoredPhoto[]> {
  if (media.length === 0) return [];
  const supabase = createSupabaseAdminClient();
  const stored: StoredPhoto[] = [];

  for (const item of media) {
    const file = await getTelegramFile(item.fileId);
    if (!file) continue;
    if (file.fileSize !== null && file.fileSize > MAX_ATTACHMENT_BYTES) {
      console.warn("foto Telegram terlalu besar, dilewati:", file.filePath);
      continue;
    }

    const extension = file.filePath.split(".").pop()?.toLowerCase() ?? "";
    const mime = EXTENSION_MIME[extension];
    if (!mime) {
      console.warn("format foto Telegram tidak didukung:", file.filePath);
      continue;
    }

    const buffer = await downloadTelegramFile(file.filePath);
    if (!buffer || buffer.byteLength > MAX_ATTACHMENT_BYTES) continue;

    const path = attachmentPath(orderId, "after", mime);
    const { error: uploadError } = await supabase.storage
      .from(ATTACHMENT_BUCKET)
      .upload(path, buffer, { contentType: mime, upsert: false });
    if (uploadError) {
      console.error("unggah foto laporan gagal:", uploadError);
      continue;
    }

    const { error: insertError } = await supabase
      .from("service_attachments")
      .insert({
        order_id: orderId,
        kind: "after",
        storage_path: path,
        uploaded_by: uploadedBy,
      });
    if (insertError) {
      console.error("simpan lampiran laporan gagal:", insertError);
      continue;
    }

    const { data: signed } = await supabase.storage
      .from(ATTACHMENT_BUCKET)
      .createSignedUrl(path, 600);
    if (signed?.signedUrl) stored.push({ key: path, url: signed.signedUrl });
  }

  return stored;
}

async function finalizeReport(
  telegramUserId: number,
  chatId: number,
  updateId: number,
  pending: PendingRow,
  note: string | null,
): Promise<void> {
  const supabase = createSupabaseAdminClient();

  // Validasi ulang status (order bisa berubah sejak tombol ditekan).
  const { data: current } = await supabase
    .from("service_orders")
    .select("id, status, ticket_number, total_amount, assigned_technician_id")
    .eq("id", pending.order_id)
    .maybeSingle<{
      id: string;
      status: ServiceStatus;
      ticket_number: string;
      total_amount: number;
      assigned_technician_id: string | null;
    }>();

  const staff = await resolveStaffByTelegramId(telegramUserId);
  if (
    !current ||
    !staff ||
    current.assigned_technician_id !== staff.profileId ||
    !allowedReportStatuses(current.status).includes(pending.status)
  ) {
    await dropPending(telegramUserId);
    await sendTelegramMessage({
      chatId,
      text: "Status order sudah berubah. Kirim /lapor lagi untuk melihat pilihan terbaru.",
    });
    return;
  }

  if (pending.status === "selesai" && (pending.data?.qc ?? []).length === 0) {
    await sendTelegramMessage({
      chatId,
      text: "Item QC belum dipilih. Kirim /lapor lagi.",
    });
    return;
  }

  // Sama dengan popup: menunggu_persetujuan wajib punya estimasi biaya.
  const effectiveAmount =
    typeof pending.data?.amount === "number"
      ? pending.data.amount
      : current.total_amount;
  if (pending.status === "menunggu_persetujuan" && effectiveAmount <= 0) {
    await dropPending(telegramUserId);
    await sendTelegramMessage({
      chatId,
      text: "Estimasi biaya belum diisi. Minta admin mengisi biaya order di dashboard.",
    });
    return;
  }

  if (
    (reportNoteRequired(pending.status) || (pending.media?.length ?? 0) > 0) &&
    (!note || note.trim().length < 3)
  ) {
    await sendTelegramMessage({
      chatId,
      text:
        (pending.media?.length ?? 0) > 0
          ? "Laporan berfoto wajib punya catatan minimal 3 karakter."
          : "Status ini wajib punya catatan minimal 3 karakter.",
      replyMarkup: { force_reply: true, selective: true },
    });
    return;
  }

  // Retry webhook dengan update_id sama: jangan tulis & komentari dua kali.
  const { data: existingHistory } = await supabase
    .from("service_status_history")
    .select("id")
    .eq("telegram_update_id", updateId)
    .maybeSingle();
  if (existingHistory) {
    await dropPending(telegramUserId);
    await sendTelegramMessage({
      chatId,
      text: "Laporan ini sudah diproses sebelumnya.",
    });
    return;
  }

  const data = pending.data ?? {};
  const canAssign = staff.role !== "teknisi";
  const noteParts: string[] = [];
  if (data.approval === true) noteParts.push("Pelanggan setuju");
  if ((data.qc ?? []).length > 0) noteParts.push(`QC: ${(data.qc ?? []).join("; ")}`);
  if (note) noteParts.push(note);

  const { data: row, error } = await supabase.rpc("telegram_apply_order_status_v2", {
    p_order_id: pending.order_id,
    p_new_status: pending.status,
    p_public_note: note,
    p_note: noteParts.join(". ").slice(0, 500) || null,
    p_update_id: updateId,
    p_diagnosis: data.diagnosis ?? null,
    p_estimated_finish_at: data.estimate ?? null,
    p_total_amount: canAssign && typeof data.amount === "number" ? data.amount : null,
    p_equipment:
      canAssign && data.equipment && data.equipment.length > 0
        ? data.equipment
        : null,
  });

  if (error) {
    console.error("telegram_apply_order_status_v2 error:", error);
    let msg = "Gagal menyimpan laporan.";
    if (error.code === "P0002") msg = "Order tidak ditemukan.";
    else if (error.code === "42501") msg = "Kamu tidak boleh mengubah order ini atau status tidak diizinkan.";
    else if (error.code === "22023") msg = "Status tidak berubah atau transisi tidak valid.";
    await sendTelegramMessage({ chatId, text: msg });

    // Hapus pending hanya untuk error final
    if (error.code === "P0002" || error.code === "42501") {
      await dropPending(telegramUserId);
    }
    return;
  }

  await dropPending(telegramUserId);

  const stored = await storePendingPhotos(
    pending.order_id,
    pending.media ?? [],
    staff.profileId,
  );

  const order = row as { ticket_number?: string } | null;
  const ticket = order?.ticket_number ?? current.ticket_number;

  const photoInfo =
    stored.length > 0 ? ` ${stored.length} foto masuk galeri.` : "";
  await sendTelegramMessage({
    chatId,
    text: `Tersimpan: <code>${ticket}</code> → <b>${pending.status.replace(/_/g, " ")}</b>.${photoInfo}`,
  });

  // Komentar di bawah post order (order lama tanpa post → diam)
  await postOrderUpdate({
    orderId: pending.order_id,
    ticket,
    status: pending.status,
    note,
    photoUrls: stored.map((photo) => photo.url),
  });

  // Foto yang gagal diunduh/disimpan sudah di-log; galeri tetap konsisten.
  const failed = (pending.media?.length ?? 0) - stored.length;
  if (failed > 0) {
    console.warn(`laporan ${ticket}: ${failed} foto gagal disimpan.`);
  }
}

/**
 * Tampilkan daftar order teknisi sebagai inline keyboard.
 */
async function showOrderList(technicianId: string, chatId: number): Promise<void> {
  const supabase = createSupabaseAdminClient();

  type OrderWithDevice = {
    id: string;
    ticket_number: string;
    device: { device_type: string } | null;
    status: string;
    created_at: string;
  };

  const { data: orders, error } = await supabase
    .from("service_orders")
    .select("id, ticket_number, device:devices(device_type), status, created_at")
    .eq("assigned_technician_id", technicianId)
    .in("status", ["masuk", "diagnosa", "menunggu_persetujuan", "dikerjakan", "menunggu_sparepart"])
    .order("created_at", { ascending: false })
    .returns<OrderWithDevice[]>();

  if (error) {
    console.error("showOrderList query error:", error);
    await sendTelegramMessage({ chatId, text: "Gagal memuat daftar order." });
    return;
  }

  if (!orders || orders.length === 0) {
    await sendTelegramMessage({ chatId, text: "Tidak ada order yang ditugaskan ke kamu saat ini." });
    return;
  }

  const keyboard = orders.map((o) => ([{
    text: `${o.ticket_number} · ${o.device?.device_type ?? "-"} · ${o.status}`,
    callback_data: callbackData("order", o.id),
  }]));

  await sendTelegramMessage({
    chatId,
    text: "Pilih order untuk dilaporkan:",
    replyMarkup: { inline_keyboard: keyboard },
  });
}

/**
 * Tampilkan tombol status yang diizinkan untuk order tsb.
 */
async function showStatusButtons(technicianId: string, orderId: string, chatId: number): Promise<void> {
  const supabase = createSupabaseAdminClient();

  const { data: order, error } = await supabase
    .from("service_orders")
    .select("id, status, assigned_technician_id, ticket_number")
    .eq("id", orderId)
    .eq("assigned_technician_id", technicianId)
    .maybeSingle<{ id: string; status: ServiceStatus; assigned_technician_id: string; ticket_number: string }>();

  if (error || !order) {
    await sendTelegramMessage({ chatId, text: "Order tidak ditemukan atau bukan tugasmu." });
    return;
  }

  const allowed = allowedReportStatuses(order.status);
  if (allowed.length === 0) {
    await sendTelegramMessage({ chatId, text: `Order <code>${order.ticket_number}</code> sudah di status final.` });
    return;
  }

  const keyboard = allowed.map((s) => ([{
    text: s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    callback_data: callbackData("status", orderId, s),
  }]));

  await sendTelegramMessage({
    chatId,
    text: `Order <code>${order.ticket_number}</code> (status sekarang: <b>${order.status}</b>).\nPilih status baru:`,
    replyMarkup: { inline_keyboard: keyboard },
  });
}
