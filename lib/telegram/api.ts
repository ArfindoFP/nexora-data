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
 * Kirim pesan teks.
 * Gagal di-log saja, tidak dilempar ke pemanggil.
 */
export async function sendTelegramMessage(input: {
  chatId: number;
  text: string;
  replyMarkup?: unknown;
}): Promise<void> {
  try {
    const res = await fetch(`${baseUrl()}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        chat_id: input.chatId,
        text: input.text,
        reply_markup: input.replyMarkup ?? undefined,
        parse_mode: "HTML",
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.error("sendTelegramMessage gagal:", res.status, txt);
    }
  } catch (e) {
    console.error("sendTelegramMessage exception:", e);
  }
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