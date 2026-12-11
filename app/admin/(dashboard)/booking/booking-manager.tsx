"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { buttonSmall, inputClass } from "@/components/admin/form-controls";
import { useToast } from "@/components/admin/toast";
import { Badge, Card, EmptyState, StatStrip } from "@/components/admin/ui";
import { apiRequest } from "@/lib/admin/client-api";
import {
  formatDateTime,
  fromJakartaInput,
  toJakartaInput,
} from "@/lib/admin/format";
import { BOOKING_FLOW, isBookingConvertible } from "@/lib/admin/status-flow";
import type {
  Booking,
  BookingMethod,
  BookingStatus,
  DeviceType,
} from "@/lib/admin/types";

const STATUS_LABELS: Record<BookingStatus, string> = {
  baru: "Baru",
  dikonfirmasi: "Dikonfirmasi",
  dijadwalkan: "Dijadwalkan",
  dibatalkan: "Dibatalkan",
};

const STATUS_TONES = {
  baru: "blue",
  dikonfirmasi: "green",
  dijadwalkan: "neutral",
  dibatalkan: "red",
} as const;

const METHOD_LABELS: Record<BookingMethod, string> = {
  datang: "Datang ke toko",
  panggil: "Panggil teknisi",
  jemput: "Kurir jemput-antar",
};

const DEVICE_LABELS: Record<DeviceType, string> = {
  hp: "HP",
  laptop: "Laptop",
  pc: "PC",
  printer: "Printer",
};

const FILTERS: Array<{ value: BookingStatus | "semua"; label: string }> = [
  { value: "semua", label: "Semua" },
  { value: "baru", label: "Baru" },
  { value: "dikonfirmasi", label: "Dikonfirmasi" },
  { value: "dijadwalkan", label: "Dijadwalkan" },
  { value: "dibatalkan", label: "Dibatalkan" },
];

/** Nilai awal input jadwal: satu jam dari sekarang, waktu Jakarta. */
function defaultScheduleInput() {
  return toJakartaInput(new Date(Date.now() + 60 * 60_000).toISOString());
}

export function BookingManager({
  bookings,
  total,
  canManage,
  canConvert,
}: {
  bookings: Booking[];
  total: number;
  canManage: boolean;
  canConvert: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<BookingStatus | "semua">("semua");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scheduleFor, setScheduleFor] = useState<{
    id: string;
    value: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      if (filter !== "semua" && booking.status !== filter) return false;
      if (!term) return true;
      return (
        booking.reference.toLowerCase().includes(term) ||
        booking.full_name.toLowerCase().includes(term) ||
        booking.phone.includes(term)
      );
    });
  }, [bookings, filter, search]);

  const count = (status: BookingStatus) =>
    bookings.filter((booking) => booking.status === status).length;

  async function patchBooking(
    booking: Booking,
    payload: { status?: BookingStatus; scheduled_at?: string | null },
  ) {
    setBusyId(booking.id);
    setError(null);

    const result = await apiRequest(`/api/admin/bookings/${booking.id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });

    setBusyId(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setScheduleFor(null);
    toast.success(
      payload.scheduled_at
        ? "Jadwal booking disimpan."
        : "Status booking diperbarui.",
    );
    router.refresh();
  }

  async function updateStatus(booking: Booking, status: BookingStatus) {
    if (status === "dijadwalkan") {
      setScheduleFor({
        id: booking.id,
        value: toJakartaInput(booking.scheduled_at) || defaultScheduleInput(),
      });
      return;
    }

    await patchBooking(booking, { status });
  }

  async function saveSchedule(booking: Booking) {
    const value = scheduleFor?.id === booking.id ? scheduleFor.value : "";
    const iso = fromJakartaInput(value);

    if (!iso) {
      setError("Jadwal wajib diisi.");
      return;
    }

    await patchBooking(
      booking,
      booking.status === "dijadwalkan"
        ? { scheduled_at: iso }
        : { status: "dijadwalkan", scheduled_at: iso },
    );
  }

  async function convert(booking: Booking) {
    if (
      !window.confirm(
        `Jadikan booking ${booking.reference} sebagai tiket servis? Data pelanggan dan perangkat akan dibuat otomatis.`,
      )
    ) {
      return;
    }

    setBusyId(booking.id);
    setError(null);

    const result = await apiRequest<{ order_id: string }>(
      `/api/admin/bookings/${booking.id}/convert`,
      { method: "POST" },
    );

    setBusyId(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success("Booking dijadikan tiket servis.");
    router.push(`/admin/order/${result.data.order_id}`);
  }

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total booking", value: total },
          { label: "Baru", value: count("baru"), tone: "accent" },
          {
            label: "Dijadwalkan",
            value: count("dikonfirmasi") + count("dijadwalkan"),
            tone: "success",
          },
          {
            label: "Dibatalkan",
            value: count("dibatalkan"),
            tone: "warning",
          },
        ]}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          className={`${inputClass} sm:max-w-sm`}
          placeholder="Cari referensi, nama, atau nomor HP…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={
                filter === item.value
                  ? "rounded-full border border-[color:var(--bjork-accent)]/60 bg-[var(--blk-accent-fill)]/15 px-3 py-1 text-[11px] font-semibold text-[color:var(--blk-accent-ink)]"
                  : "rounded-full border border-[color:var(--bjork-border)] px-3 py-1 text-[11px] font-semibold text-[color:var(--bjork-text-muted)]"
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-[var(--blk-error)]/35 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          {error}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada booking"
            description="Booking dari halaman publik akan muncul di sini."
          />
        </Card>
      ) : (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Referensi</th>
                  <th className="px-4 py-3 font-semibold">Pelanggan</th>
                  <th className="px-4 py-3 font-semibold">Perangkat</th>
                  <th className="px-4 py-3 font-semibold">Metode</th>
                  <th className="px-4 py-3 font-semibold">Masuk</th>
                  <th className="px-4 py-3 font-semibold">Jadwal</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((booking) => (
                  <tr
                    key={booking.id}
                    className="border-t border-[color:var(--bjork-border)] align-top"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[color:var(--bjork-text)]">
                      {booking.reference}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[color:var(--bjork-text)]">
                        {booking.full_name}
                      </p>
                      <p className="text-xs text-[color:var(--bjork-text-muted)]">
                        {booking.phone}
                      </p>
                      {booking.address ? (
                        <p className="mt-1 max-w-[16rem] text-xs text-[color:var(--bjork-text-muted)]">
                          {booking.address}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[color:var(--bjork-text-muted)]">
                      <p>{DEVICE_LABELS[booking.device_type]}</p>
                      <p className="max-w-[14rem] truncate text-xs">
                        {[booking.brand, booking.model]
                          .filter(Boolean)
                          .join(" ") || "—"}
                      </p>
                      <p className="mt-1 max-w-[18rem] line-clamp-2 text-xs">
                        {booking.complaint}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                      {METHOD_LABELS[booking.method]}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                      {formatDateTime(booking.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                      {booking.scheduled_at ? (
                        <>
                          {booking.status !== "dijadwalkan" ? (
                            <span className="block text-[10px] uppercase tracking-[0.12em]">
                              Usulan
                            </span>
                          ) : null}
                          {formatDateTime(booking.scheduled_at)}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-2">
                        <Badge tone={STATUS_TONES[booking.status]}>
                          {STATUS_LABELS[booking.status]}
                        </Badge>

                        {canManage && !booking.order_id ? (
                          scheduleFor?.id === booking.id ? (
                            <div className="flex flex-col gap-1.5">
                              <input
                                type="datetime-local"
                                aria-label={`Jadwal booking ${booking.reference}`}
                                className={inputClass}
                                value={scheduleFor.value}
                                disabled={busyId === booking.id}
                                onChange={(event) =>
                                  setScheduleFor({
                                    id: booking.id,
                                    value: event.target.value,
                                  })
                                }
                              />
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  className={buttonSmall}
                                  disabled={busyId === booking.id}
                                  onClick={() => void saveSchedule(booking)}
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  className={buttonSmall}
                                  disabled={busyId === booking.id}
                                  onClick={() => setScheduleFor(null)}
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-start gap-1.5">
                              {booking.status === "dijadwalkan" ? (
                                <button
                                  type="button"
                                  className={buttonSmall}
                                  onClick={() =>
                                    setScheduleFor({
                                      id: booking.id,
                                      value:
                                        toJakartaInput(booking.scheduled_at) ||
                                        defaultScheduleInput(),
                                    })
                                  }
                                >
                                  Ubah jadwal
                                </button>
                              ) : null}

                              {BOOKING_FLOW[booking.status].length > 0 ? (
                                <select
                                  aria-label={`Ubah status booking ${booking.reference}`}
                                  className={`${inputClass} max-w-[150px]`}
                                  value=""
                                  disabled={busyId === booking.id}
                                  onChange={(event) =>
                                    void updateStatus(
                                      booking,
                                      event.target.value as BookingStatus,
                                    )
                                  }
                                >
                                  <option value="" disabled>
                                    Ubah status…
                                  </option>
                                  {BOOKING_FLOW[booking.status].map((next) => (
                                    <option key={next} value={next}>
                                      {STATUS_LABELS[next]}
                                    </option>
                                  ))}
                                </select>
                              ) : null}
                            </div>
                          )
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {booking.order_id ? (
                          <a
                            href={`/admin/order/${booking.order_id}`}
                            className={buttonSmall}
                          >
                            Lihat tiket
                          </a>
                        ) : canConvert &&
                          isBookingConvertible(booking.status) ? (
                          <button
                            type="button"
                            className={buttonSmall}
                            disabled={busyId === booking.id}
                            onClick={() => void convert(booking)}
                          >
                            {busyId === booking.id ? "…" : "Jadikan tiket"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
