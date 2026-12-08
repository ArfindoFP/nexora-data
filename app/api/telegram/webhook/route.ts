/**
 * Webhook Telegram Bot.
 * Hanya menerima message (chat pribadi) dan callback_query.
 * Secret token divalidasi SEBELUM parsing body.
 */

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  answerCallbackQuery,
  sendTelegramMessage,
} from "@/lib/telegram/api";
import { parseCommand } from "@/lib/telegram/commands";
import { postOrderUpdate } from "@/lib/telegram/channel";
import {
  allowedReportStatuses,
  callbackData,
  parseCallback,
} from "@/lib/telegram/report";
import { resolveStaffByTelegramId, findProfileByEmail, linkStaff } from "@/lib/telegram/bindings";
import type { ServiceStatus } from "@/lib/admin/types";

const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const BOOTSTRAP_SECRET = process.env.TELEGRAM_BOOTSTRAP_SECRET;

function hasBootstrap(): boolean {
  return Boolean(BOOTSTRAP_SECRET && BOOTSTRAP_SECRET.length > 0);
}

type TgMessage = {
  message_id: number;
  from?: { id: number; is_bot?: boolean; first_name?: string };
  chat: { id: number; type: string };
  message_thread_id?: number;
  is_automatic_forward?: boolean;
  forward_from_chat?: { id: number };
  forward_from_message_id?: number;
  text?: string;
};

/**
 * Post channel yang di-auto-forward ke grup diskusi membawa id post aslinya.
 * Simpan grup + thread + id pesan supaya update berikutnya jadi komentar.
 */
async function captureDiscussionThread(message: TgMessage): Promise<void> {
  const channelChatId = message.forward_from_chat?.id;
  const channelMessageId = message.forward_from_message_id;
  if (!channelChatId || !channelMessageId) return;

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
  if (!WEBHOOK_SECRET || secretHeader !== WEBHOOK_SECRET) {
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
  if (message) {
    if (message.chat.type !== "private") {
      return new Response(null, { status: 200 });
    }
  }

  const callbackQuery = update.callback_query as Record<string, unknown> | undefined;

  // 3. message → perintah atau catatan pending
  if (message) {
    const from = message.from as Record<string, unknown> | undefined;
    const telegramUserId = Number(from?.id ?? 0);
    const telegramChatId = Number(message.chat?.id ?? 0);
    const text = String(message.text ?? "").trim();

    // Bukan perintah → cek apakah ada pending catatan.
    // /lewati juga masuk ke sini supaya bisa mengosongkan catatan.
    const parsedCmd = parseCommand(text);
    if (!parsedCmd || parsedCmd.name === "lewati") {
      await handlePendingNote(telegramUserId, updateId, text);
      return new Response(null, { status: 200 });
    }

    // Perintah
    const staff = await resolveStaffByTelegramId(telegramUserId);
    const isOwner = staff?.role === "owner";

    switch (parsedCmd.name) {
      case "start": {
        await sendTelegramMessage({
          chatId: telegramChatId,
          text: `Telegram ID kamu: <code>${telegramUserId}</code>.${hasBootstrap() ? "\n\nMinta owner menjalankan <code>/claim &lt;secret&gt;</code> lalu <code>/ikat &lt;id&gt; &lt;email&gt;</code>." : "\n\nBelum ada bootstrap secret."}`,
        });
        break;
      }

      case "claim": {
        if (!hasBootstrap()) {
          await sendTelegramMessage({ chatId: telegramChatId, text: "Bootstrap secret tidak dikonfigurasi." });
          break;
        }
        const provided = parsedCmd.args[0] ?? "";
        if (provided !== BOOTSTRAP_SECRET) {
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
        await showOrderList(staff.profileId, telegramChatId);
        break;
      }

      default: {
        await sendTelegramMessage({ chatId: telegramChatId, text: "Perintah tidak dikenal. Coba /lapor." });
      }
    }
    return new Response(null, { status: 200 });
  }

  // 4. callback_query → pilih order / pilih status
  if (callbackQuery) {
    const cbId = String(callbackQuery.id ?? "");
    const from = callbackQuery.from as Record<string, unknown> | undefined;
    const telegramUserId = Number(from?.id ?? 0);
    const data = String(callbackQuery.data ?? "");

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

      // Simpan pending, minta catatan
      const { error } = await supabase.from("telegram_pending").upsert({
        telegram_user_id: telegramUserId,
        order_id: parsed.orderId,
        status: parsed.status,
      });
      if (error) {
        console.error("telegram_pending upsert error:", error);
        await sendTelegramMessage({ chatId: telegramUserId, text: "Gagal menyiapkan laporan. Coba lagi." });
        return new Response(null, { status: 200 });
      }

      await sendTelegramMessage({
        chatId: telegramUserId,
        text: `Status dipilih: <b>${parsed.status}</b>.\nBalas pesan ini dengan catatan untuk pelanggan (maks 1000 karakter), atau kirim <code>/lewati</code> untuk tanpa catatan.`,
        replyMarkup: { force_reply: true, selective: true },
      });
    }
    return new Response(null, { status: 200 });
  }

  // 5. Update lain → diam
  return new Response(null, { status: 200 });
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
    .in("status", ["masuk", "diagnosa", "menunggu_persetujuan", "dikerjakan", "menunggu_sparepart", "selesai"])
    .order("created_at", { ascending: false })
    .limit(8)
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

/**
 * Tangani catatan yang dibalas teknisi (force_reply).
 */
async function handlePendingNote(
  telegramUserId: number,
  updateId: number,
  text: string,
): Promise<void> {
  const supabase = createSupabaseAdminClient();

  const { data: pending } = await supabase
    .from("telegram_pending")
    .select("order_id, status, created_at")
    .eq("telegram_user_id", telegramUserId)
    .maybeSingle<{ order_id: string; status: ServiceStatus; created_at: string }>();

  if (!pending) return; // bukan catatan laporan, abaikan

  // Pending kedaluwarsa setelah 15 menit
  const ageMs = Date.now() - new Date(pending.created_at).getTime();
  if (!(ageMs < 15 * 60_000)) {
    await supabase.from("telegram_pending").delete().eq("telegram_user_id", telegramUserId);
    await sendTelegramMessage({
      chatId: telegramUserId,
      text: "Sesi laporan kedaluwarsa. Kirim /lapor lagi.",
    });
    return;
  }

  // Validasi ulang status sebelum menulis (order bisa berubah sejak tombol ditekan)
  const { data: current } = await supabase
    .from("service_orders")
    .select("id, status, assigned_technician_id")
    .eq("id", pending.order_id)
    .maybeSingle<{ id: string; status: ServiceStatus; assigned_technician_id: string | null }>();

  const staff = await resolveStaffByTelegramId(telegramUserId);
  if (
    !current ||
    !staff ||
    current.assigned_technician_id !== staff.profileId ||
    !allowedReportStatuses(current.status).includes(pending.status)
  ) {
    await supabase.from("telegram_pending").delete().eq("telegram_user_id", telegramUserId);
    await sendTelegramMessage({
      chatId: telegramUserId,
      text: "Status order sudah berubah. Kirim /lapor lagi untuk melihat pilihan terbaru.",
    });
    return;
  }

  // /lewati = catatan kosong
  const publicNote = text === "/lewati" ? null : text.slice(0, 1000);

  // Retry webhook dengan update_id sama: jangan tulis & komentari dua kali.
  const { data: existingHistory } = await supabase
    .from("service_status_history")
    .select("id")
    .eq("telegram_update_id", updateId)
    .maybeSingle();
  if (existingHistory) {
    await supabase.from("telegram_pending").delete().eq("telegram_user_id", telegramUserId);
    await sendTelegramMessage({
      chatId: telegramUserId,
      text: "Laporan ini sudah diproses sebelumnya.",
    });
    return;
  }

  // Panggil RPC telegram_apply_order_status
  const { data, error } = await supabase.rpc("telegram_apply_order_status", {
    p_order_id: pending.order_id,
    p_new_status: pending.status,
    p_public_note: publicNote,
    p_update_id: updateId,
  });

  if (error) {
    console.error("telegram_apply_order_status error:", error);
    let msg = "Gagal menyimpan laporan.";
    if (error.code === "P0002") msg = "Order tidak ditemukan.";
    else if (error.code === "42501") msg = "Kamu tidak boleh mengubah order ini atau status tidak diizinkan.";
    else if (error.code === "22023") msg = "Status tidak berubah atau transisi tidak valid.";
    await sendTelegramMessage({ chatId: telegramUserId, text: msg });

    // Hapus pending hanya untuk error final
    if (error.code === "P0002" || error.code === "42501") {
      await supabase.from("telegram_pending").delete().eq("telegram_user_id", telegramUserId);
    }
    return;
  }

  // Sukses
  await supabase.from("telegram_pending").delete().eq("telegram_user_id", telegramUserId);

  const order = data as { ticket_number: string } | null;
  await sendTelegramMessage({
    chatId: telegramUserId,
    text: `Tersimpan: <code>${order?.ticket_number ?? pending.order_id}</code> → <b>${pending.status}</b>.`,
  });

  // Komentar di bawah post order (order lama tanpa post → diam)
  if (order?.ticket_number) {
    await postOrderUpdate({
      orderId: pending.order_id,
      ticket: order.ticket_number,
      status: pending.status,
      note: publicNote,
    });
  }
}