/**
 * Klien minim Telegram Bot API.
 * Tanpa library eksternal; cukup fetch.
 * Token HANYA di server (env TELEGRAM_BOT_TOKEN).
 */

function getBotToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN belum diisi di environment server.");
  }
  return token;
}

function baseUrl(): string {
  return `https://api.telegram.org/bot${getBotToken()}`;
}

/**
 * Panggil method Bot API dan kembalikan `result` mentah.
 * Gagal di-log saja, tidak dilempar ke pemanggil.
 */
async function callMethod(
  method: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  try {
    const res = await fetch(`${baseUrl()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.error(`${method} gagal:`, res.status, txt);
      return null;
    }
    const body = (await res.json().catch(() => null)) as {
      result?: unknown;
    } | null;
    return body?.result ?? null;
  } catch (e) {
    console.error(`${method} exception:`, e);
    return null;
  }
}

function messageId(result: unknown): number | null {
  const value = (result as { message_id?: unknown } | null)?.message_id;
  return typeof value === "number" ? value : null;
}

/** Panggil method yang mengembalikan satu message. */
async function callMessageMethod(
  method: string,
  payload: Record<string, unknown>,
): Promise<number | null> {
  return messageId(await callMethod(method, payload));
}

/**
 * Kirim pesan teks. Bisa dibalas ke pesan lain (komentar channel).
 * Mengembalikan message_id baru, atau null bila gagal.
 */
export async function sendTelegramMessage(input: {
  chatId: number;
  text: string;
  replyMarkup?: unknown;
  replyToMessageId?: number;
  messageThreadId?: number;
}): Promise<number | null> {
  return callMessageMethod("sendMessage", {
    chat_id: input.chatId,
    text: input.text,
    reply_markup: input.replyMarkup ?? undefined,
    reply_to_message_id: input.replyToMessageId ?? undefined,
    message_thread_id: input.messageThreadId ?? undefined,
    parse_mode: "HTML",
  });
}

/**
 * Kirim foto dengan caption. URL harus bisa diunduh Telegram saat ini juga
 * (pakai signed URL bucket privat). Mengembalikan message_id atau null.
 */
export async function sendTelegramPhoto(input: {
  chatId: number;
  photoUrl: string;
  caption: string;
}): Promise<number | null> {
  return callMessageMethod("sendPhoto", {
    chat_id: input.chatId,
    photo: input.photoUrl,
    caption: input.caption,
    parse_mode: "HTML",
  });
}

/**
 * Kirim album foto dengan caption di item pertama.
 * Mengembalikan message_id item pertama (dipakai untuk komentar), atau null.
 */
export async function sendTelegramMediaGroup(input: {
  chatId: number;
  items: { photoUrl: string; caption?: string }[];
}): Promise<number | null> {
  const result = await callMethod("sendMediaGroup", {
    chat_id: input.chatId,
    media: input.items.map((item) => ({
      type: "photo",
      media: item.photoUrl,
      caption: item.caption,
      parse_mode: item.caption ? "HTML" : undefined,
    })),
  });
  return Array.isArray(result) ? messageId(result[0]) : null;
}

/**
 * Jawab callback query (hentikan spinner di tombol inline).
 */
export async function answerCallbackQuery(input: {
  callbackQueryId: string;
  text?: string;
}): Promise<void> {
  try {
    const res = await fetch(`${baseUrl()}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        callback_query_id: input.callbackQueryId,
        text: input.text,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.error("answerCallbackQuery gagal:", res.status, txt);
    }
  } catch (e) {
    console.error("answerCallbackQuery exception:", e);
  }
}
