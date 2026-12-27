"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import ShinyText from "@/components/ShinyText";

import StarBorder from "@/components/StarBorder";
import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { cn } from "@/lib/cn";
import { waLink } from "@/lib/site";
import {
  TICKET_NUMBER_PLACEHOLDER,
  isTicketNumber,
} from "@/lib/tickets/ticket-number";

type DeviceType = "hp" | "laptop" | "pc" | "printer";

type WarrantyResult = {
  ticket_number: string;
  device_type: DeviceType | null;
  duration_days: number;
  starts_at: string;
  expires_at: string;
  terms: string | null;
  active: boolean;
};

const deviceLabels: Record<DeviceType, string> = {
  hp: "HP",
  laptop: "Laptop",
  pc: "PC",
  printer: "Printer",
};

const fieldClass =
  "w-full border border-white/12 bg-white/[0.06] px-4 py-3.5 text-[16px] " +
  "text-white placeholder:text-dim transition-colors " +
  "focus:border-electric focus:bg-white/[0.1]";

const dateOnly = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateOnly.format(date);
}

type CheckOutcome =
  | { ok: true; data: WarrantyResult }
  | { ok: false; message: string };

async function fetchWarranty(
  ticketNumber: string,
  phone: string,
): Promise<CheckOutcome> {
  try {
    const response = await fetch("/api/public/warranty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_number: ticketNumber.trim().toUpperCase(),
        phone,
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | { data?: WarrantyResult; error?: { message?: string } }
      | null;

    if (!response.ok) {
      return {
        ok: false,
        message:
          payload?.error?.message ??
          "Gagal mengecek garansi. Coba lagi beberapa saat.",
      };
    }

    if (!payload?.data) {
      return { ok: false, message: "Data garansi tidak lengkap. Coba lagi." };
    }

    return { ok: true, data: payload.data };
  } catch {
    return {
      ok: false,
      message: "Tidak bisa menghubungi server. Periksa koneksi internet.",
    };
  }
}

export function WarrantyChecker() {
  const [ticket, setTicket] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<WarrantyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);

    const outcome = await fetchWarranty(ticket, phone);
    setBusy(false);

    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }

    setResult(outcome.data);
  }

  return (
    <div className="border border-white/12 bg-white/[0.04] p-6 sm:p-8">
      <h2 className="font-display text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold tracking-[-0.02em] text-chrome"><ShinyText>Cek masa garansi</ShinyText></h2>
      <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-dim">
        Masukkan nomor tiket servis dan nomor WhatsApp terdaftar untuk melihat
        sisa masa garansi.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 grid gap-5">
        <div className="grid gap-2">
          <label
            htmlFor="warranty_ticket_number"
            className="text-[15px] font-medium text-dim"
          >
            Nomor tiket
          </label>
          <input
            id="warranty_ticket_number"
            name="ticket_number"
            type="text"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={24}
            placeholder={TICKET_NUMBER_PLACEHOLDER}
            value={ticket}
            onChange={(event) =>
              setTicket(event.target.value.toUpperCase().replace(/\s+/g, ""))
            }
            className={`${fieldClass} font-mono tracking-[0.06em]`}
          />
        </div>

        <div className="grid gap-2">
          <label
            htmlFor="warranty_phone"
            className="text-[15px] font-medium text-dim"
          >
            Nomor WhatsApp terdaftar
          </label>
          <input
            id="warranty_phone"
            name="phone"
            type="tel"
            required
            inputMode="numeric"
            autoComplete="tel"
            placeholder="08xxxxxxxxxx"
            value={phone}
            onChange={(event) =>
              setPhone(event.target.value.replace(/\D/g, ""))
            }
            className={fieldClass}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={busy || !isTicketNumber(ticket) || phone.length < 8}
            className="press bg-electric px-6 py-4 text-[15px] font-semibold text-white hover:bg-white hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Mencari…" : "Cek garansi"}
          </button>
          <p className="max-w-[40ch] text-[13px] leading-relaxed text-dim">
            Setiap pengecekan dibatasi untuk mencegah percobaan nomor tiket
            secara acak. Baca{" "}
            <Link
              href="/ketentuan"
              className="underline decoration-electric decoration-2 underline-offset-4 hover:text-chrome"
            >
              ketentuan layanan
            </Link>{" "}
            dan{" "}
            <Link
              href="/privasi"
              className="underline decoration-electric decoration-2 underline-offset-4 hover:text-chrome"
            >
              kebijakan privasi
            </Link>
            .
          </p>
        </div>
      </form>

      <div aria-live="polite" aria-busy={busy}>
        {error ? (
          <p
            role="alert"
            className="mt-6 border border-red-400/40 bg-red-400/10 px-4 py-3 text-[15px] leading-relaxed text-red-200"
          >
            {error}
          </p>
        ) : null}

        {result ? (
          <div className="mt-7 border-t border-white/12 pt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[13px] tracking-[0.08em] text-electric-soft">
                  {result.ticket_number}
                </p>
                <p className="mt-1 text-[15px] text-dim">
                  {result.device_type
                    ? deviceLabels[result.device_type]
                    : "Perangkat"}
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex border px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]",
                  result.active
                    ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-200"
                    : "border-amber-300/40 bg-amber-300/10 text-amber-200",
                )}
              >
                {result.active ? "Garansi aktif" : "Garansi berakhir"}
              </span>
            </div>

            <dl className="mt-6 grid gap-px overflow-hidden border border-white/12 bg-white/12 sm:grid-cols-3">
              <div className="bg-navy p-4">
                <dt className="text-[11px] uppercase tracking-[0.12em] text-dim">
                  Mulai
                </dt>
                <dd className="mt-1 text-[15px] font-semibold text-chrome">
                  {formatDate(result.starts_at)}
                </dd>
              </div>
              <div className="bg-navy p-4">
                <dt className="text-[11px] uppercase tracking-[0.12em] text-dim">
                  Berakhir
                </dt>
                <dd className="mt-1 text-[15px] font-semibold text-chrome">
                  {formatDate(result.expires_at)}
                </dd>
              </div>
              <div className="bg-navy p-4">
                <dt className="text-[11px] uppercase tracking-[0.12em] text-dim">
                  Durasi
                </dt>
                <dd className="mt-1 text-[15px] font-semibold text-chrome">
                  {result.duration_days} hari
                </dd>
              </div>
            </dl>

            <div className="mt-5 border border-white/12 p-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-electric-soft">
                Syarat garansi
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-dim">
                {result.terms?.trim() ||
                  "Garansi menutup jasa pemasangan dan part yang kami sediakan. Kerusakan baru akibat jatuh atau cairan tidak termasuk."}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 border-t border-white/12 pt-5">
              <StarBorder
                as="a"
                href={waLink(
                  `Halo Nexora Data, saya mau tanya klaim garansi tiket ${result.ticket_number}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                backgroundColor="#25D366"
                textColor="#090B10"
                borderColor="rgba(9,11,16,0.18)"
                radius={999}
                className="w-fit text-[14px] font-semibold"
              >
                <BrandWhatsAppIcon className="h-5 w-5" />
                Ajukan klaim via WhatsApp
              </StarBorder>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
