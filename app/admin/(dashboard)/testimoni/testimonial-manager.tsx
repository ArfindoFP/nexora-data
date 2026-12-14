"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonSmall,
  buttonSmallDanger,
  buttonSmallSuccess,
  inputClass,
} from "@/components/admin/form-controls";
import {
  Badge,
  Card,
  EmptyState,
  StatStrip,
  TestimonialStatusBadge,
} from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import {
  formatDateTime,
  testimonialStatusLabels,
} from "@/lib/admin/format";
import type {
  Testimonial,
  TestimonialStatus,
} from "@/lib/admin/types";

import { TestimonialCreateForm } from "./testimonial-create-form";

const STATUSES = Object.keys(testimonialStatusLabels) as TestimonialStatus[];

function Stars({ rating }: { rating: number }) {
  const filled = Math.min(Math.max(rating, 0), 5);
  return (
    <span className="text-sm text-[color:var(--blk-warning)]">
      <span aria-hidden>
        {"★".repeat(filled)}
        <span className="text-white/20">{"★".repeat(5 - filled)}</span>
      </span>
      <span className="sr-only">Rating {filled} dari 5</span>
    </span>
  );
}

export function TestimonialManager({
  testimonials,
  total,
  canManage,
  canDelete,
}: {
  testimonials: Testimonial[];
  total: number;
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | TestimonialStatus
  >("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Testimonial | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return testimonials.filter((testimonial) => {
      if (statusFilter !== "all" && testimonial.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        testimonial.customer_name.toLowerCase().includes(term) ||
        testimonial.message.toLowerCase().includes(term) ||
        (testimonial.phone ?? "").includes(term) ||
        (testimonial.order?.ticket_number ?? "").toLowerCase().includes(term)
      );
    });
  }, [testimonials, search, statusFilter]);

  async function patchTestimonial(
    testimonial: Testimonial,
    payload: { status?: TestimonialStatus; featured?: boolean; avatar_url?: string | null },
    successMessage: string,
  ) {
    setBusyId(testimonial.id);
    const result = await apiRequest<Testimonial>(
      `/api/admin/testimonials/${testimonial.id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      return;
    }

    toast.success(successMessage);
    router.refresh();
  }

  function moderate(testimonial: Testimonial, status: TestimonialStatus) {
    const message =
      status === "menunggu"
        ? `Testimoni ${testimonial.customer_name} ditarik dari situs.`
        : status === "disetujui"
          ? `Testimoni ${testimonial.customer_name} disetujui.`
          : `Testimoni ${testimonial.customer_name} ditolak.`;
    return patchTestimonial(testimonial, { status }, message);
  }

  async function uploadAvatar(testimonial: Testimonial, file: File) {
    setBusyId(testimonial.id);
    const formData = new FormData();
    formData.append("file", file);
    const uploadResult = await apiRequest<{ url: string }>(
      "/api/admin/testimonials/upload",
      { method: "POST", body: formData },
    );
    setBusyId(null);

    if (!uploadResult.ok) {
      toast.error(uploadResult.message);
      return;
    }

    const result = await apiRequest<Testimonial>(
      `/api/admin/testimonials/${testimonial.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: uploadResult.data.url }),
      },
    );

    if (!result.ok) {
      toast.error(result.message);
      return;
    }

    toast.success(`Foto ${testimonial.customer_name} diperbarui.`);
    router.refresh();
  }

  async function handleDelete(testimonial: Testimonial) {
    setBusyId(testimonial.id);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/testimonials/${testimonial.id}`,
      { method: "DELETE" },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }

    setPendingDelete(null);
    toast.success(`Testimoni ${testimonial.customer_name} dihapus.`);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {canManage ? (
        <details className="rounded-xl border border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] p-4">
          <summary className="cursor-pointer text-sm font-semibold text-[color:var(--bjork-text)]">
            Tambah dari Google Maps
          </summary>
          <div className="mt-4">
            <TestimonialCreateForm />
          </div>
        </details>
      ) : null}

      <StatStrip
        items={[
          { label: "Total testimoni", value: total },
          {
            label: "Menunggu",
            value: testimonials.filter((item) => item.status === "menunggu")
              .length,
            tone: "warning",
          },
          {
            label: "Disetujui",
            value: testimonials.filter((item) => item.status === "disetujui")
              .length,
            tone: "success",
          },
          {
            label: "Ditolak",
            value: testimonials.filter((item) => item.status === "ditolak")
              .length,
            tone: "danger",
          },
        ]}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          className={`${inputClass} sm:max-w-sm`}
          placeholder="Cari nama, isi testimoni, nomor HP, tiket…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className={`${inputClass} sm:max-w-[11rem]`}
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as "all" | TestimonialStatus)
          }
        >
          <option value="all">Semua status</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {testimonialStatusLabels[status]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada testimoni"
          description="Testimoni dari pelanggan akan muncul di sini untuk dimoderasi."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((testimonial) => (
            <Card key={testimonial.id} className="flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-base font-bold text-[color:var(--bjork-text)]">
                    {testimonial.customer_name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Stars rating={testimonial.rating} />
                    <span className="text-xs text-[color:var(--bjork-text-muted)]">
                      {testimonial.phone ?? "tanpa nomor HP"}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <TestimonialStatusBadge status={testimonial.status} />
                  {testimonial.source === "google_maps" ? (
                    <Badge tone="blue">Google Maps</Badge>
                  ) : null}
                  {testimonial.featured ? <Badge tone="amber">Sorotan</Badge> : null}
                </div>
              </div>

              <p className="mt-3 flex-1 whitespace-pre-line text-sm text-[color:var(--bjork-text)]">
                {testimonial.message}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:var(--bjork-border)] pt-3 text-[11px] text-[color:var(--bjork-text-muted)]">
                <span>Masuk {formatDateTime(testimonial.created_at)}</span>
                {testimonial.order?.ticket_number ? (
                  <span className="font-mono">
                    {testimonial.order.ticket_number}
                  </span>
                ) : null}
                {testimonial.source_url ? (
                  <a
                    className="underline decoration-white/20 underline-offset-2 hover:text-[color:var(--bjork-text)]"
                    href={testimonial.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Lihat di Google
                  </a>
                ) : null}
                {testimonial.moderated_at ? (
                  <span>
                    Dimoderasi {formatDateTime(testimonial.moderated_at)}
                  </span>
                ) : null}
              </div>

              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {canManage ? (
                  <>
                    {testimonial.status === "disetujui" ? (
                      <>
                        <button
                          type="button"
                          className={buttonSmall}
                          disabled={busyId === testimonial.id}
                          onClick={() =>
                            patchTestimonial(
                              testimonial,
                              { featured: !testimonial.featured },
                              testimonial.featured
                                ? `Sorotan ${testimonial.customer_name} dilepas.`
                                : `${testimonial.customer_name} ditandai sebagai sorotan.`,
                            )
                          }
                        >
                          {testimonial.featured ? "Lepas sorotan" : "Tandai sorotan"}
                        </button>
                        <label className={buttonSmall}>
                          Foto
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={busyId === testimonial.id}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) uploadAvatar(testimonial, file);
                            }}
                          />
                        </label>
                      </>
                    ) : null}
                    <button
                      type="button"
                      className={buttonSmallSuccess}
                      disabled={busyId === testimonial.id}
                      onClick={() => moderate(testimonial, "disetujui")}
                    >
                      Setujui
                    </button>
                    <button
                      type="button"
                      className={buttonSmallDanger}
                      disabled={busyId === testimonial.id}
                      onClick={() => moderate(testimonial, "ditolak")}
                    >
                      Tolak
                    </button>
                    {testimonial.status === "disetujui" ? (
                      <button
                        type="button"
                        className={buttonSmall}
                        disabled={busyId === testimonial.id}
                        onClick={() => moderate(testimonial, "menunggu")}
                      >
                        Tarik dari situs
                      </button>
                    ) : null}
                  </>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    className={buttonSmall}
                    disabled={busyId === testimonial.id}
                    onClick={() => setPendingDelete(testimonial)}
                  >
                    {busyId === testimonial.id ? "…" : "Hapus"}
                  </button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      {!canDelete ? (
        <p className="text-xs text-[color:var(--bjork-text-muted)]">
          Hapus testimoni hanya tersedia untuk owner.
        </p>
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Hapus testimoni dari "${pendingDelete?.customer_name ?? ""}"?`}
        description="Tindakan ini permanen."
        confirmLabel="Hapus permanen"
        confirmMode="hold"
        tone="danger"
        busy={pendingDelete ? busyId === pendingDelete.id : false}
        onClose={() => {
          if (busyId === null) setPendingDelete(null);
        }}
        onConfirm={() => pendingDelete && handleDelete(pendingDelete)}
      />
    </div>
  );
}
