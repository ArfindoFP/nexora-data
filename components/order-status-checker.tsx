"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import ShinyText from "@/components/ShinyText";

import StarBorder from "@/components/StarBorder";
import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { cn } from "@/lib/cn";
import { Check } from "lucide-react";
import { waLink } from "@/lib/site";
import {
  TICKET_NUMBER_PLACEHOLDER,
  isTicketNumber,
} from "@/lib/tickets/ticket-number";

type ServiceStatus =
  | "masuk"
  | "diagnosa"
  | "menunggu_persetujuan"
  | "dikerjakan"
  | "menunggu_sparepart"
  | "selesai"
  | "diambil"
  | "batal";

type DeviceType = "hp" | "laptop" | "pc" | "printer";

type TimelineEntry = {
  status: ServiceStatus;
  note: string | null;
  created_at: string;
};

type StatusResult = {
  ticket_number: string;
  device_type: DeviceType | null;
  status: ServiceStatus;
  estimated_finish_at: string | null;
  timeline: TimelineEntry[];
};

const statusLabels: Record<ServiceStatus, string> = {
  masuk: "Masuk",
  diagnosa: "Diagnosa",
  menunggu_persetujuan: "Menunggu persetujuan",
  dikerjakan: "Dikerjakan",
  menunggu_sparepart: "Menunggu sparepart",
  selesai: "Selesai",
  diambil: "Diambil",
  batal: "Dibatalkan",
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

const dateTime = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function formatDateTime(value: string | null): string {
  if (!value) return "Belum ditentukan";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Belum ditentukan";
  return dateTime.format(date);
}

type CheckOutcome =
  | { ok: true; data: StatusResult }
  | { ok: false; message: string };

async function fetchStatus(ticketNumber: string, phone: string): Promise<CheckOutcome> {
  try {
    const response = await fetch("/api/public/service-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_number: ticketNumber.trim().toUpperCase(),
        phone,
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | { data?: StatusResult; error?: { message?: string } }
      | null;

    if (!response.ok) {
      return {
        ok: false,
        message:
          payload?.error?.message ??
          "Gagal mengecek status. Coba lagi beberapa saat.",
      };
    }

    if (!payload?.data) {
      return { ok: false, message: "Data status tidak lengkap. Coba lagi." };
    }

    return { ok: true, data: payload.data };
  } catch {
    return {
      ok: false,
      message: "Tidak bisa menghubungi server. Periksa koneksi internet.",
    };
  }
}

export function OrderStatusChecker() {
  const [ticket, setTicket] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<StatusResult | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runCheck = useCallback(async (ticketValue: string, phoneValue: string) => {
    setBusy(true);
    setError(null);
    setResult(null);

    const outcome = await fetchStatus(ticketValue, phoneValue);
    setBusy(false);

    if (!outcome.ok) {
      setError(outcome.message);
      return;
    }

    setResult(outcome.data);
    setCheckedAt(new Date().toISOString());
  }, []);

  // QR pada nota membawa kode servis: prefill tiket saja
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const kode = (params.get("kode") ?? "").trim().toUpperCase();
    if (!isTicketNumber(kode)) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill sekali dari URL, bukan cascading render
    setTicket(kode);
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runCheck(ticket, phone);
  }

  return (
    <div className="border border-white/12 bg-white/[0.04] p-6 sm:p-8">
      <h2 className="font-display text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold tracking-[-0.02em] text-chrome"><ShinyText>Lacak progres perbaikan</ShinyText></h2>
      <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-dim">
        Masukkan nomor tiket dan nomor WhatsApp yang terdaftar. Data pelanggan tidak
        ditampilkan.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 grid gap-5">
        <div className="grid gap-2">
          <label
            htmlFor="ticket_number"
            className="text-[15px] font-medium text-dim"
          >
            Nomor tiket
          </label>
          <input
            id="ticket_number"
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
            htmlFor="phone"
            className="text-[15px] font-medium text-dim"
          >
            Nomor WhatsApp terdaftar
          </label>
          <input
            id="phone"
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
            {busy ? "Mencari…" : "Cek status"}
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
                    : "Perangkat"}{" "}
                  · Estimasi selesai:{" "}
                  <span className="text-chrome">
                    {formatDateTime(result.estimated_finish_at)}
                  </span>
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex border px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]",
                  result.status === "batal"
                    ? "border-red-400/40 bg-red-400/10 text-red-200"
                    : result.status === "selesai" ||
                        result.status === "diambil"
                    ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-200"
                    : "border-electric/50 bg-electric/15 text-electric-soft",
                )}
              >
                {statusLabels[result.status]}
              </span>
            </div>

            {result.status === "batal" ? (
              <div className="mt-6 border border-red-400/40 bg-red-400/10 p-5">
                <p className="text-[15px] font-semibold text-red-200">
                  Servis dibatalkan
                </p>
                <p className="mt-1 text-[14px] leading-relaxed text-red-200/80">
                  Hubungi admin lewat WhatsApp untuk informasi lebih lanjut
                  mengenai perangkat Anda.
                </p>
              </div>
            ) : (
              <ol className="mt-7 space-y-6">
                {result.timeline.length > 0 ? (
                  result.timeline.map((entry, idx) => {
                    const done = idx < result.timeline.length - 1;
                    const active = idx === result.timeline.length - 1;
                    return (
                      <li
                        key={`${entry.status}-${entry.created_at}`}
                        className="relative flex gap-4"
                      >
                        {idx < result.timeline.length - 1 ? (
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-px",
                              done ? "bg-electric" : "bg-white/15",
                            )}
                          />
                        ) : null}

                        <span
                          className={cn(
                            "relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-semibold",
                            done
                              ? "border-electric bg-electric text-white"
                              : active
                              ? "border-electric bg-navy text-electric-soft"
                              : "border-white/20 bg-navy text-dim",
                          )}
                        >
                          {done ? (
                            <Check
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                              strokeWidth={3}
                            />
                          ) : (
                            idx + 1
                          )}
                        </span>

                        <div className="min-w-0 pb-1">
                          <p
                            className={cn(
                              "text-[15px] font-semibold",
                              done || active ? "text-chrome" : "text-dim",
                            )}
                          >
                            {statusLabels[entry.status as ServiceStatus] ?? entry.status}
                            {active ? (
                              <span className="ml-2 text-[11px] font-medium uppercase tracking-[0.1em] text-amber-200">
                                berlangsung
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-dim">
                            {formatDateTime(entry.created_at)}
                            {entry.note ? (
                              <> · {entry.note}</>
                            ) : null}
                          </p>
                        </div>
                      </li>
                    );
                  })
                ) : (
                  <li className="relative flex gap-4">
                    <span
                      aria-hidden="true"
                      className="absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-px bg-white/15"
                    />
                    <span
                      className="relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-semibold border-electric bg-navy text-electric-soft"
                    >
                      1
                    </span>
                    <div className="min-w-0 pb-1">
                      <p className="text-[15px] font-semibold text-chrome">
                        Unit diterima
                        <span className="ml-2 text-[11px] font-medium uppercase tracking-[0.1em] text-amber-200">
                          berlangsung
                        </span>
                      </p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-dim">
                        Perkiraan masuk ke sistem, belum ada update teknisi.
                      </p>
                    </div>
                  </li>
                )}
              </ol>
            )}

            <div className="mt-6 flex flex-col gap-3 border-t border-white/12 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <StarBorder
                as="a"
                href={waLink(
                  `Halo Nexora Data, saya mau tanya progres servis tiket ${result.ticket_number}.`,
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
                Tanya admin via WhatsApp
              </StarBorder>
              {checkedAt ? (
                <p className="text-[12px] text-dim">
                  Dicek {formatDateTime(checkedAt)}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}