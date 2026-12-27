"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

import { trackEvent } from "@/lib/analytics/tracking";
import { buildBookingDays, toJakartaIso, type BookingDay } from "@/lib/booking-slots";
import { waLink } from "@/lib/site";

const deviceOptions = [
  { value: "hp", label: "HP" },
  { value: "laptop", label: "Laptop" },
  { value: "pc", label: "PC / Desktop" },
  { value: "printer", label: "Printer" },
];

const methods = [
  {
    value: "datang",
    label: "Datang ke toko",
    hint: "Antar sendiri saat jam operasional.",
  },
  {
    value: "panggil",
    label: "Panggil teknisi",
    hint: "Untuk servis di lokasi, sesuai jadwal yang disepakati.",
  },
  {
    value: "jemput",
    label: "Kurir jemput-antar",
    hint: "Perangkat dijemput dan diantar kembali.",
  },
];

const fieldClass =
  "w-full border border-white/12 bg-white/[0.06] px-4 py-3.5 text-[16px] " +
  "text-white placeholder:text-dim transition-colors " +
  "focus:border-electric focus:bg-white/[0.1]";

export function BookingForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [method, setMethod] = useState("datang");
  // Slot dihitung setelah mount karena `new Date()` tidak boleh saat prerender.
  const [days, setDays] = useState<BookingDay[]>([]);
  const [activeDate, setActiveDate] = useState("");
  const [schedule, setSchedule] = useState<{
    date: string;
    time: string;
  } | null>(null);

  useEffect(() => {
    const sync = () => {
      const next = buildBookingDays(new Date());
      setDays(next);
      setActiveDate(next[0]?.date ?? "");
    };

    sync();
  }, []);

  const activeDay = days.find((day) => day.date === activeDate) ?? days[0];
  const scheduleDay = schedule
    ? days.find((day) => day.date === schedule.date)
    : undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const address = String(form.get("address") ?? "").trim();
    const payload = {
      full_name: String(form.get("full_name") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      device_type: String(form.get("device_type") ?? ""),
      brand: String(form.get("brand") ?? "").trim(),
      model: String(form.get("model") ?? "").trim(),
      complaint: String(form.get("complaint") ?? "").trim(),
      method: String(form.get("method") ?? ""),
      ...(address ? { address } : {}),
      ...(schedule
        ? { scheduled_at: toJakartaIso(schedule.date, schedule.time) }
        : {}),
    };

    try {
      const response = await fetch("/api/public/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => null)) as
        | {
            data?: { reference?: string };
            error?: { message?: string; details?: { message?: string }[] };
          }
        | null;

      setBusy(false);

      if (!response.ok || !result?.data?.reference) {
        setError(
          result?.error?.details?.[0]?.message ??
            result?.error?.message ??
            "Booking gagal dikirim. Coba lagi beberapa saat.",
        );
        return;
      }

      setReference(result.data.reference);
      trackEvent("booking_terkirim");
    } catch {
      setBusy(false);
      setError("Tidak bisa menghubungi server. Periksa koneksi internet.");
    }
  }

  const needsAddress = method !== "datang";

  if (reference) {
    return (
      <div className="border border-electric/40 bg-electric/10 p-6 sm:p-8">
        <p className="mt-3 font-display text-[22px] font-semibold tracking-[0.06em] text-chrome">
          {reference}
        </p>
        <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-dim">
          Simpan nomor referensi ini. Admin menghubungi lewat WhatsApp untuk
          konfirmasi jadwal dan kelengkapan perangkat.
        </p>
        <a
          href={waLink(
            `Halo Nexora Data, saya sudah booking servis dengan referensi ${reference}.`,
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="press mt-6 inline-flex bg-[#25D366] px-6 py-3.5 text-[15px] font-semibold text-white hover:bg-navy"
        >
          Konfirmasi via WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <label htmlFor="full_name" className="text-[15px] font-medium text-dim">
            Nama
          </label>
          <input
            id="full_name"
            name="full_name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            placeholder="Nama lengkap"
            className={fieldClass}
          />
        </div>

        <div className="grid gap-2">
          <label htmlFor="phone" className="text-[15px] font-medium text-dim">
            Nomor WhatsApp
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            inputMode="tel"
            autoComplete="tel"
            placeholder="0812xxxxxxx"
            className={fieldClass}
          />
        </div>

        <div className="grid gap-2">
          <label
            htmlFor="device_type"
            className="text-[15px] font-medium text-dim"
          >
            Perangkat
          </label>
          <select
            id="device_type"
            name="device_type"
            required
            defaultValue=""
            className={`${fieldClass} appearance-none`}
          >
            <option value="" disabled className="text-ink">
              Pilih perangkat
            </option>
            {deviceOptions.map((device) => (
              <option key={device.value} value={device.value} className="text-ink">
                {device.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="grid gap-2">
            <label htmlFor="brand" className="text-[15px] font-medium text-dim">
              Merek
            </label>
            <input
              id="brand"
              name="brand"
              type="text"
              maxLength={80}
              placeholder="Asus"
              className={fieldClass}
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor="model" className="text-[15px] font-medium text-dim">
              Tipe
            </label>
            <input
              id="model"
              name="model"
              type="text"
              maxLength={120}
              placeholder="A416"
              className={fieldClass}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-2">
        <label htmlFor="complaint" className="text-[15px] font-medium text-dim">
          Keluhan
        </label>
        <textarea
          id="complaint"
          name="complaint"
          required
          rows={4}
          minLength={10}
          maxLength={2000}
          placeholder="Contoh: laptop menyala tapi layar blank sejak kena air"
          className={`${fieldClass} resize-y`}
        />
      </div>

      <fieldset className="grid gap-3">
        <legend className="text-[15px] font-medium text-dim">
          Metode layanan
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {methods.map((method, index) => (
            <label
              key={method.value}
              className="flex cursor-pointer flex-col gap-1 border border-white/12 bg-white/[0.04] p-3 text-[14px] text-dim transition-colors has-[:checked]:border-electric has-[:checked]:bg-electric/10"
            >
              <span className="flex items-center gap-2 font-semibold text-chrome">
                <input
                  type="radio"
                  name="method"
                  value={method.value}
                  required
                  defaultChecked={index === 0}
                  onChange={() => setMethod(method.value)}
                  className="accent-electric"
                />
                {method.label}
              </span>
              <span className="leading-snug">{method.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {needsAddress ? (
        <p className="border border-white/12 bg-white/[0.04] px-4 py-3 text-[13px] leading-relaxed text-dim">
          <span className="font-semibold text-yellow-600">Catatan:</span>{" "}
          Layanan panggil teknisi dan jemput-antar memiliki{" "}
          <Link
            href="/ketentuan"
            className="font-semibold text-chrome underline decoration-electric decoration-2 underline-offset-4 hover:text-electric-soft"
          >
            syarat &amp; ketentuan
          </Link>{" "}
          (area layanan, biaya kunjungan/antar, dan jadwal) yang dikonfirmasi
          admin lewat WhatsApp sebelum jadwal disepakati.
        </p>
      ) : null}

      <fieldset className="grid gap-3">
        <legend className="text-[15px] font-medium text-dim">
          Usulan jadwal (opsional)
        </legend>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((day) => {
            const active = day.date === activeDay?.date;
            return (
              <button
                key={day.date}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveDate(day.date)}
                className={`min-w-[72px] border px-3 py-2 text-center transition-colors ${
                  active
                    ? "border-electric bg-electric/10 text-white"
                    : "border-white/12 bg-white/[0.04] text-dim hover:border-white/25"
                }`}
              >
                <span className="block text-[12px] uppercase tracking-[0.08em]">
                  {day.weekday}
                </span>
                <span className="block text-[15px] font-semibold">
                  {day.label}
                </span>
              </button>
            );
          })}
        </div>

        {activeDay ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {activeDay.slots.map((time) => {
              const active =
                schedule?.date === activeDay.date && schedule.time === time;
              return (
                <button
                  key={time}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSchedule(
                      active ? null : { date: activeDay.date, time },
                    )
                  }
                  className={`border px-2 py-2 text-[14px] tabular-nums transition-colors ${
                    active
                      ? "border-electric bg-electric/10 text-white"
                      : "border-white/12 bg-white/[0.04] text-dim hover:border-white/25"
                  }`}
                >
                  {time}
                </button>
              );
            })}
          </div>
        ) : null}

        <p className="text-[13px] leading-relaxed text-dim">
          {!activeDay
            ? "Memuat jadwal…"
            : schedule
              ? `Usulan: ${scheduleDay?.weekday ?? ""} ${scheduleDay?.label ?? schedule.date} pukul ${schedule.time} WIB. Admin tetap mengonfirmasi lewat WhatsApp.`
              : "Pilih tanggal lalu jam. Admin tetap mengonfirmasi ketersediaan lewat WhatsApp."}
        </p>
      </fieldset>

      <div className="grid gap-2">
        <label htmlFor="address" className="text-[15px] font-medium text-dim">
          Alamat{needsAddress ? "" : " (opsional)"}
        </label>
        <textarea
          id="address"
          name="address"
          rows={2}
          required={needsAddress}
          minLength={10}
          maxLength={300}
          placeholder="Alamat lengkap untuk panggil teknisi atau jemput-antar"
          className={`${fieldClass} resize-y`}
        />
        <p className="text-[13px] leading-relaxed text-dim">
          {needsAddress
            ? <span className="text-yellow-600">Wajib diisi karena perangkat dijemput atau teknisi datang ke lokasi.</span>
            : "Boleh dikosongkan jika perangkat diantar sendiri ke toko."}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={busy}
          className="press bg-electric px-6 py-4 text-[15px] font-semibold text-white hover:bg-white hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Mengirim…" : "Kirim booking"}
        </button>
        <p className="max-w-[46ch] text-[13px] leading-relaxed text-dim">
          Nomor referensi muncul setelah terkirim. Pengiriman dibatasi untuk
          mencegah spam.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="border border-red-400/40 bg-red-400/10 px-4 py-3 text-[15px] leading-relaxed text-red-200"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
