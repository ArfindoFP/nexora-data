"use client";

import { useEffect, useState, type FormEvent } from "react";
import ShinyText from "@/components/ShinyText";

import PeekRating from "@/components/PeekRating";
import {
  TICKET_NUMBER_PLACEHOLDER,
  isTicketNumber,
} from "@/lib/tickets/ticket-number";

const fieldClass =
  "w-full border border-white/12 bg-white/[0.06] px-4 py-3.5 text-[16px] " +
  "text-white placeholder:text-dim transition-colors " +
  "focus:border-electric focus:bg-white/[0.1]";

const labelClass = "text-[15px] font-medium text-dim";

export function TestimonialForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [ticket, setTicket] = useState("");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [fromInvite, setFromInvite] = useState(false);

  // Tautan ajakan ulasan dari WhatsApp membawa ?kode=; isi nomor tiketnya
  // supaya pelanggan tidak perlu mengetik ulang.
  useEffect(() => {
    const kode = (new URLSearchParams(window.location.search).get("kode") ?? "")
      .trim()
      .toUpperCase();
    if (!isTicketNumber(kode)) return;

    // Query string hanya bisa dibaca setelah mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTicket(kode);
    setFromInvite(true);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError("Nama minimal 2 karakter.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Isi testimoni minimal 10 karakter.");
      return;
    }
    if (rating < 1) {
      setError("Pilih rating 1 sampai 5 bintang.");
      return;
    }

    const digits = phone.replace(/\D/g, "");
    if (digits && (digits.length < 8 || digits.length > 15)) {
      setError("Nomor HP harus 8-15 digit.");
      return;
    }

    const ticketNumber = ticket.trim().toUpperCase();
    if (ticketNumber && !isTicketNumber(ticketNumber)) {
      setError(`Format nomor tiket seperti ${TICKET_NUMBER_PLACEHOLDER}.`);
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/public/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name.trim(),
          rating,
          message: message.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(ticketNumber ? { ticket_number: ticketNumber } : {}),
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        setError(payload?.error?.message ?? "Gagal mengirim testimoni.");
        return;
      }

      setSent(true);
      setName("");
      setPhone("");
      setTicket("");
      setRating(0);
      setMessage("");
      setFromInvite(false);
    } catch {
      setError("Tidak bisa menghubungi server. Periksa koneksi internet.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="border border-white/12 bg-white/[0.04] p-6 sm:p-8">
        <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-electric-soft">
          Terkirim
        </p>
        <h2 className="mt-3 font-display text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold tracking-[-0.02em] text-chrome"><ShinyText>Terima kasih atas ulasannya</ShinyText></h2>
        <p className="mt-2 max-w-[48ch] text-[15px] leading-relaxed text-dim">
          Testimoni Anda menunggu pemeriksaan admin. Setelah disetujui, ulasan
          tampil di halaman depan dengan nama yang disingkat. Biasanya tayang
          dalam 1×24 jam.
        </p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-6 border border-white/20 px-5 py-3 text-[14px] font-semibold text-chrome transition-colors hover:border-white/50"
        >
          Kirim testimoni lain
        </button>
      </div>
    );
  }

  return (
    <div className="border border-white/12 bg-white/[0.04] p-6 sm:p-8">
      <h2 className="font-display text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold tracking-[-0.02em] text-chrome"><ShinyText>Kirim testimoni</ShinyText></h2>
      <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-dim">
        Cukup 30 detik. Kritik juga kami baca — testimoni tampil setelah
        diperiksa admin.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 grid gap-5">
        <div className="grid gap-2">
          <label htmlFor="testimonial_name" className={labelClass}>
            Nama
          </label>
          <input
            id="testimonial_name"
            name="customer_name"
            type="text"
            required
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={fieldClass}
          />
        </div>

        {fromInvite ? (
          <p className="border border-electric/40 bg-electric/10 px-4 py-3 text-[14px] leading-relaxed text-electric-soft">
            Ulasan untuk tiket <span className="font-mono">{ticket}</span>.
          </p>
        ) : null}

        <fieldset className="grid gap-2">
          <legend className={labelClass}>Rating (wajib)</legend>
          <PeekRating
            value={rating}
            onChange={setRating}
            count={5}
            shape="star"
            allowClear={false}
            activeColor="#fbbf24"
            idleColor="rgba(255,255,255,0.5)"
            size={28}
            ariaLabel="Rating testimoni"
          />
        </fieldset>

        <div className="grid gap-2">
          <label htmlFor="testimonial_message" className={labelClass}>
            Isi testimoni
          </label>
          <textarea
            id="testimonial_message"
            name="message"
            required
            rows={5}
            minLength={10}
            maxLength={2000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className={`${fieldClass} resize-y`}
          />
          <p className="text-[13px] leading-relaxed text-dim">
            Jangan tulis nomor HP, alamat, atau data pribadi lain di isi
            testimoni karena akan tampil apa adanya.
          </p>
          <p className="text-right text-[12px] text-dim tabular-nums">
            {message.trim().length}/2000
          </p>
        </div>

        <details className="border border-white/12 bg-white/[0.02]">
          <summary className="cursor-pointer px-4 py-3 text-[14px] font-medium text-dim">
            Tambah detail (opsional)
          </summary>
          <div className="grid gap-5 border-t border-white/12 p-4">
            <div className="grid gap-2">
              <label htmlFor="testimonial_phone" className={labelClass}>
                Nomor HP <span className="text-dim">(opsional)</span>
              </label>
              <input
                id="testimonial_phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                placeholder="0812…"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className={fieldClass}
              />
              <p className="text-[13px] leading-relaxed text-dim">
                Tidak dipublikasikan. Dipakai admin kalau perlu konfirmasi.
              </p>
            </div>

            {fromInvite ? null : (
              <div className="grid gap-2">
                <label htmlFor="testimonial_ticket" className={labelClass}>
                  Nomor tiket <span className="text-dim">(opsional)</span>
                </label>
                <input
                  id="testimonial_ticket"
                  name="ticket_number"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={24}
                  placeholder={TICKET_NUMBER_PLACEHOLDER}
                  value={ticket}
                  onChange={(event) =>
                    setTicket(
                      event.target.value.toUpperCase().replace(/\s+/g, ""),
                    )
                  }
                  className={`${fieldClass} font-mono tracking-[0.06em]`}
                />
                <p className="text-[13px] leading-relaxed text-dim">
                  Sertakan nomor tiket dan nomor HP yang dipakai saat servis
                  supaya ulasan tertaut ke order Anda.
                </p>
              </div>
            )}
          </div>
        </details>

        {error ? (
          <p
            role="alert"
            className="border border-red-400/40 bg-red-400/10 px-4 py-3 text-[15px] leading-relaxed text-red-200"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="press w-full bg-electric px-6 py-4 text-[15px] font-semibold text-white hover:bg-white hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 sm:w-fit"
        >
          {busy ? "Mengirim…" : "Kirim testimoni"}
        </button>
      </form>
    </div>
  );
}
