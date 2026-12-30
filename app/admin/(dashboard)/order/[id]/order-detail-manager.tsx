"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  Field,
  FormActions,
  FormError,
  formatRupiahInput,
  inputClass,
} from "@/components/admin/form-controls";
import { SpringCheck } from "@/components/admin/spring-check";
import { useToast } from "@/components/admin/toast";
import { Card, ServiceStatusBadge } from "@/components/admin/ui";
import { apiRequest } from "@/lib/admin/client-api";
import { equipmentFromFormData } from "@/lib/admin/equipment";
import { emptyToNull, textValue } from "@/lib/admin/form-utils";
import {
  formatDateTime,
  formatRibuan,
  fromJakartaInput,
  parseRibuan,
  serviceStatusLabels,
  cancellationReasonLabels,
  toJakartaInput,
} from "@/lib/admin/format";
import {
  ORDER_SEQUENCE,
  ORDER_STEP_FORM,
  nextOrderStatuses,
  orderStepError,
  pickupInvoiceBlocker,
  warrantyDaysError,
} from "@/lib/admin/status-flow";
import type {
  InvoiceStatus,
  Order,
  ReferralOption,
  ServiceStatus,
  Warranty,
} from "@/lib/admin/types";
import type { WarrantyCard } from "@/lib/admin/whatsapp";
import { waCustomerLink } from "@/lib/admin/whatsapp";
import { cn } from "@/lib/cn";

import { EquipmentField } from "../equipment-field";

const QC_PRESETS = [
  "Unit menyala",
  "Fungsi utama diuji",
  "Unit bersih",
  "Kelengkapan sesuai catatan",
] as const;

/** Status yang layak dikabarkan ke pelanggan; status kecil lain tidak. */
const WA_FOLLOW_UP_STATUSES: readonly ServiceStatus[] = [
  "menunggu_persetujuan",
  "selesai",
  "diambil",
  "batal",
];

export function OrderDetailManager({
  order,
  warranty,
  canManage,
  canDelete,
  canApproveCancel,
  hasInvoice,
  invoiceStatus,
  canAssign,
  channelPosted,
  beforePhotoCount,
  technicians,
  referrals,
}: {
  order: Order;
  warranty?: WarrantyCard | null;
  canManage: boolean;
  canDelete: boolean;
  canApproveCancel: boolean;
  hasInvoice: boolean;
  invoiceStatus: InvoiceStatus | null;
  canAssign: boolean;
  channelPosted: boolean;
  beforePhotoCount: number;
  technicians: { id: string; full_name: string }[];
  referrals: ReferralOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const equipmentFormRef = useRef<HTMLFormElement>(null);
  const [target, setTarget] = useState<ServiceStatus | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [publicNote, setPublicNote] = useState("");
  const [stepDiagnosis, setStepDiagnosis] = useState("");
  const [stepEstimate, setStepEstimate] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [approval, setApproval] = useState(false);
  const [qcChecks, setQcChecks] = useState<string[]>([]);
  const [qcExtra, setQcExtra] = useState("");
  const [warrantyDays, setWarrantyDays] = useState("");
  const [warrantyTerms, setWarrantyTerms] = useState("");
  const [returnedEquipment, setReturnedEquipment] = useState<string[]>([]);
  const [equipmentSnapshot, setEquipmentSnapshot] = useState<string[]>([]);
  const [cancellationReason, setCancellationReason] = useState<string>("");
  const [cancellationNote, setCancellationNote] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [waFollowUp, setWaFollowUp] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestReason, setRequestReason] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [rejectBusy, setRejectBusy] = useState(false);

  const [channelBusy, setChannelBusy] = useState(false);
  const [channelConfirm, setChannelConfirm] = useState(false);
  const [posted, setPosted] = useState(channelPosted);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [channelInfo, setChannelInfo] = useState<string | null>(null);
  const hasBeforePhoto = beforePhotoCount > 0;

  const options = nextOrderStatuses(order.status).filter(
    (status) => status !== "diambil" || canAssign,
  );
  const forward = options.filter((status) => status !== "batal");
  const cancellable = options.includes("batal");
  const pendingCancel =
    Boolean(order.cancel_requested_at) && order.status !== "batal";
  const seqIndex = ORDER_SEQUENCE.indexOf(order.status);
  const waHref = waCustomerLink(order, order.status, warranty);

  const needsQc = target === "selesai";
  const needsWarranty = target === "diambil";
  const needsCancellation = target === "batal";
  const step = target ? ORDER_STEP_FORM[target] : null;
  // Teknisi tidak boleh menyentuh biaya; pakai nilai yang sudah tersimpan.
  const stepAmount = canAssign ? parseRibuan(amountInput) : order.total_amount;
  const stepError = target
    ? orderStepError(target, {
        diagnosis: stepDiagnosis,
        amount: stepAmount,
        note: statusNote,
        approval,
      })
    : null;
  const invoiceBlocker = needsWarranty
    ? pickupInvoiceBlocker(invoiceStatus)
    : null;
  const invoiceBlocked = invoiceBlocker !== null;
  const qcReady = qcChecks.length > 0 || qcExtra.trim() !== "";
  const warrantyDaysErrorText = warrantyDaysError(warrantyDays);
  const warrantyReady = !needsWarranty || warrantyDaysErrorText === null;
  const cancellationError =
    needsCancellation && !cancellationReason
      ? "Alasan pembatalan wajib dipilih"
      : needsCancellation &&
          cancellationReason === "other" &&
          cancellationNote.trim().length < 10
        ? "Catatan wajib diisi minimal 10 karakter untuk alasan Lainnya"
        : null;
  const statusReady =
    (!needsQc || qcReady) &&
    warrantyReady &&
    !stepError &&
    !invoiceBlocked &&
    !cancellationError;

  function openStatusDialog(status: ServiceStatus) {
    setStatusError(null);
    setStatusNote("");
    setPublicNote("");
    setStepDiagnosis(order.diagnosis ?? "");
    setStepEstimate(toJakartaInput(order.estimated_finish_at));
    setAmountInput(
      order.total_amount > 0 ? formatRibuan(String(order.total_amount)) : "",
    );
    setApproval(false);
    if (status === "diambil") {
      const equipment = order.equipment ?? [];
      setEquipmentSnapshot(equipment.map((item) => item.label));
      setReturnedEquipment(
        equipment.filter((item) => item.returned).map((item) => item.label),
      );
    }
    if (status === "batal") {
      setCancellationReason("");
      setCancellationNote("");
    }
    setTarget(status);
  }

  function closeStatusDialog() {
    setTarget(null);
    setStatusNote("");
    setPublicNote("");
    setStepDiagnosis("");
    setStepEstimate("");
    setAmountInput("");
    setApproval(false);
    setQcChecks([]);
    setQcExtra("");
    setWarrantyDays("");
    setWarrantyTerms("");
    setReturnedEquipment([]);
    setEquipmentSnapshot([]);
  }

  async function handleStatus() {
    if (!target || !statusReady) return;
    if (
      needsWarranty &&
      (equipmentSnapshot.length !== (order.equipment ?? []).length ||
        equipmentSnapshot.some(
          (label, index) => label !== order.equipment?.[index]?.label,
        ))
    ) {
      setStatusError("Perlengkapan berubah. Tutup dialog dan muat ulang order.");
      return;
    }
    setStatusError(null);
    setWaFollowUp(null);
    setStatusBusy(true);

    const patch: Record<string, unknown> = {};
    const equipmentForm = equipmentFormRef.current;
    if (step?.fields.includes("equipment") && canAssign && equipmentForm) {
      const formData = new FormData(equipmentForm);
      patch.equipment = equipmentFromFormData(
        (name) => formData.get(name),
        (name) => formData.getAll(name),
        order.equipment ?? [],
      );
    }
    if (step?.fields.includes("diagnosis")) {
      patch.diagnosis = stepDiagnosis.trim();
    }
    if (step?.fields.includes("estimate")) {
      patch.estimated_finish_at = fromJakartaInput(stepEstimate);
    }
    if (step?.fields.includes("amount") && canAssign) {
      patch.total_amount = parseRibuan(amountInput);
    }

    if (Object.keys(patch).length > 0) {
      const saved = await apiRequest<Order>(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!saved.ok) {
        setStatusBusy(false);
        setStatusError(saved.message);
        return;
      }
    }

    const noteParts: string[] = [];
    if (needsQc) {
      noteParts.push(`QC: ${qcChecks.join("; ") || "-"}`);
      if (qcExtra.trim()) noteParts.push(`QC tambahan: ${qcExtra.trim()}`);
    }
    if (statusNote.trim()) noteParts.push(statusNote.trim());
    // Kolom note dibatasi 500 karakter.
    const note = noteParts.join(". ").slice(0, 500);

    const result = await apiRequest<Order>(
      `/api/admin/orders/${order.id}/status`,
      {
        method: "POST",
        body: JSON.stringify({
          status: target,
          approval,
          note: note || null,
          public_note: publicNote.trim() || null,
          ...(target === "batal"
            ? {
                cancellation_reason: cancellationReason || null,
                cancellation_note: cancellationNote.trim() || null,
              }
            : {}),
          ...(needsWarranty
            ? {
                ...(warrantyDays.trim()
                  ? {
                      warranty_days: Number(warrantyDays),
                      warranty_terms: emptyToNull(warrantyTerms),
                    }
                  : {}),
                equipment_snapshot: equipmentSnapshot,
                returned_equipment: returnedEquipment,
              }
            : {}),
        }),
      },
    );

    setStatusBusy(false);

    if (!result.ok) {
      setStatusError(result.message);
      return;
    }

    let warranty: Warranty | null = null;
    if (target === "diambil") {
      try {
        const saved = await apiRequest<{ items: Warranty[] }>(
          `/api/admin/warranties?order_id=${order.id}`,
        );
        warranty = saved.ok ? (saved.data?.items[0] ?? null) : null;
      } catch {
        // Status sudah tersimpan; kartu garansi dilewati bila query gagal.
      }
    }

    setWaFollowUp(
      WA_FOLLOW_UP_STATUSES.includes(target)
        ? waCustomerLink(order, target, warranty)
        : null,
    );
    closeStatusDialog();
    toast.success(`Status order diubah ke ${serviceStatusLabels[target]}.`);
    router.refresh();
  }

  async function handleChannelPost() {
    setChannelBusy(true);
    setChannelError(null);
    setChannelInfo(null);

    const result = await apiRequest<{ status: string }>(
      `/api/admin/orders/${order.id}/channel-post`,
      { method: "POST" },
    );

    setChannelBusy(false);
    setChannelConfirm(false);
    if (!result.ok) {
      setChannelError(result.message);
      return;
    }
    setPosted(true);
    setChannelInfo("Postingan unit terkirim ke channel.");
  }

  async function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editOpen) return;
    setEditError(null);
    setEditBusy(true);

    const form = new FormData(event.currentTarget);
    const payload = canAssign
      ? {
          complaint: textValue(form.get("complaint")),
          diagnosis: emptyToNull(form.get("diagnosis")),
          estimated_finish_at: fromJakartaInput(
            textValue(form.get("estimated_finish_at")),
          ),
          total_amount: parseRibuan(textValue(form.get("total_amount"))),
          assigned_technician_id:
            textValue(form.get("assigned_technician_id")) || null,
          action_plan: emptyToNull(form.get("action_plan")),
          device_password: emptyToNull(form.get("device_password")),
          customer_note: emptyToNull(form.get("customer_note")),
          pickup_scheduled_at: fromJakartaInput(
            textValue(form.get("pickup_scheduled_at")),
          ),
          referral_code_id: textValue(form.get("referral_code_id")) || null,
          equipment: equipmentFromFormData(
            (name) => form.get(name),
            (name) => form.getAll(name),
            order.equipment ?? [],
          ),
        }
      : {
          diagnosis: emptyToNull(form.get("diagnosis")),
          estimated_finish_at: fromJakartaInput(
            textValue(form.get("estimated_finish_at")),
          ),
        };

    const result = await apiRequest<Order>(`/api/admin/orders/${order.id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });

    setEditBusy(false);

    if (!result.ok) {
      setEditError(result.message);
      return;
    }

    setEditOpen(false);
    router.refresh();
    toast.success("Detail order disimpan.");
  }

  async function handleDelete() {
    setDeleteBusy(true);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/orders/${order.id}`,
      { method: "DELETE" },
    );
    setDeleteBusy(false);

    if (!result.ok) {
      setStatusError(result.message);
      setDeleteOpen(false);
      return;
    }

    toast.success("Order dihapus.");
    router.push("/admin/order");
    router.refresh();
  }

  async function handleRequestCancel() {
    if (requestReason.trim().length < 3) return;
    setRequestError(null);
    setRequestBusy(true);

    const result = await apiRequest<{ id: string }>(
      `/api/admin/orders/${order.id}/cancel-request`,
      {
        method: "POST",
        body: JSON.stringify({ reason: requestReason.trim() }),
      },
    );

    setRequestBusy(false);

    if (!result.ok) {
      setRequestError(result.message);
      return;
    }

    setRequestOpen(false);
    setRequestReason("");
    router.refresh();
    toast.success("Pengajuan pembatalan dikirim.");
  }

  async function handleRejectCancel() {
    setStatusError(null);
    setRejectBusy(true);

    const result = await apiRequest<{ id: string }>(
      `/api/admin/orders/${order.id}/cancel-request`,
      { method: "DELETE" },
    );

    setRejectBusy(false);

    if (!result.ok) {
      setStatusError(result.message);
      return;
    }

    router.refresh();
    toast.success("Pengajuan pembatalan ditolak.");
  }

  return (
    <div className="space-y-4">
      {waFollowUp ? (
        <a
          href={waFollowUp}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[color:var(--blk-success)]/35 bg-[var(--blk-success-soft)] px-4 py-3 text-[13px] font-semibold text-[color:var(--blk-success)] transition-opacity hover:opacity-90"
        >
          Status diperbarui. Kirim update WhatsApp ke pelanggan →
        </a>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13.5px] font-semibold">Alur status</h2>
          <ServiceStatusBadge status={order.status} />
        </div>

        <ol className="mt-4 space-y-0">
          {ORDER_SEQUENCE.map((status, index) => {
            const done = seqIndex >= 0 && index < seqIndex;
            const current = order.status === status;
            const isLast = index === ORDER_SEQUENCE.length - 1;
            return (
              <li key={status} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border text-[9px] font-bold",
                      done
                        ? "border-[var(--color-live)] bg-[var(--blk-success-soft)] text-[color:var(--blk-success)]"
                        : current
                          ? "border-[color:var(--bjork-accent)] bg-[var(--blk-accent-fill)] text-[color:var(--blk-accent-fill-ink)]"
                          : "border-[color:var(--bjork-border-strong)] text-[color:var(--bjork-text-faint)]",
                    )}
                  >
                    {done ? "✓" : index + 1}
                  </span>
                  {!isLast ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "w-px flex-1 bg-[var(--bjork-border)]",
                        done && "bg-[var(--color-live)]/50",
                      )}
                    />
                  ) : null}
                </span>
                <span className={cn("min-w-0", !isLast && "pb-3.5")}>
                  <span
                    className={cn(
                      "block text-[13px] leading-tight",
                      current
                        ? "font-semibold text-[color:var(--bjork-text)]"
                        : "text-[color:var(--bjork-text-muted)]",
                    )}
                  >
                    {serviceStatusLabels[status]}
                  </span>
                  {current ? (
                    <span className="text-[11px] text-[color:var(--blk-accent-ink)]">
                      Status saat ini
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>

        {order.status === "menunggu_sparepart" ? (
          <p className="mt-3 rounded-lg border border-[color:var(--blk-warning)]/35 bg-[var(--blk-warning-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-warning)]">
            Menunggu sparepart. Lanjutkan ke Dikerjakan setelah part tersedia.
          </p>
        ) : null}
        {order.status === "batal" ? (
          <p className="mt-3 rounded-lg border border-[var(--blk-error)]/35 bg-[var(--blk-error-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-error)]">
            Order dibatalkan. Status tidak bisa diubah lagi.
          </p>
        ) : null}

        {pendingCancel ? (
          <div className="mt-3 space-y-1 rounded-lg border border-[color:var(--blk-warning)]/35 bg-[var(--blk-warning-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-warning)]">
            <p className="font-semibold">
              Pengajuan pembatalan menunggu persetujuan owner.
            </p>
            <p className="whitespace-pre-line">
              Alasan: {order.cancel_request_reason}
            </p>
            <p className="text-[11px]">
              Diajukan oleh {order.cancel_requester?.full_name ?? "staf"}
              {order.cancel_requested_at
                ? ` · ${formatDateTime(order.cancel_requested_at)}`
                : ""}
            </p>
          </div>
        ) : null}

        {canManage && forward.length > 0 ? (
          <div className="mt-4 space-y-2 border-t border-[color:var(--bjork-border)] pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
              Langkah berikutnya
            </p>
            <FormActions>
              {forward.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => openStatusDialog(status)}
                  className={buttonPrimary}
                >
                  {serviceStatusLabels[status]}
                </button>
              ))}
            </FormActions>
          </div>
        ) : null}

        {canManage && canApproveCancel && cancellable ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonDanger}
              onClick={() => {
                setStatusError(null);
                setTarget("batal");
              }}
            >
              {pendingCancel ? "Setujui & batalkan" : "Batalkan order"}
            </button>
            {pendingCancel ? (
              <button
                type="button"
                className={buttonGhost}
                onClick={handleRejectCancel}
                disabled={rejectBusy}
              >
                {rejectBusy ? "Menolak…" : "Tolak pengajuan"}
              </button>
            ) : null}
          </div>
        ) : null}

        {canManage && !canApproveCancel && cancellable && !pendingCancel ? (
          <button
            type="button"
            className={`${buttonDanger} mt-3`}
            onClick={() => {
              setRequestError(null);
              setRequestOpen(true);
            }}
          >
            Ajukan pembatalan
          </button>
        ) : null}

        <FormError message={statusError} />
        {waHref ? (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonGhost} mt-3`}
          >
            Update via WhatsApp
          </a>
        ) : null}
        {!canManage ? (
          <p className="mt-3 text-[12px] text-[color:var(--bjork-text-muted)]">
            Anda hanya bisa melihat order ini. Minta owner memberi izin kelola
            order servis untuk mengubah status.
          </p>
        ) : null}
      </Card>

      {canManage ? (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[13.5px] font-semibold">Ubah detail order</h2>
              <p className="mt-0.5 text-[12px] text-[color:var(--bjork-text-muted)]">
                {canAssign
                  ? "Perbarui keluhan, diagnosa, estimasi selesai, biaya, dan teknisi."
                  : "Perbarui diagnosa dan estimasi selesai."}
              </p>
            </div>
            {!editOpen ? (
              <button
                type="button"
                className={buttonGhost}
                onClick={() => {
                  setEditError(null);
                  setEditOpen(true);
                }}
              >
                Ubah detail
              </button>
            ) : null}
          </div>

          <form onSubmit={handleEdit} className="mt-4 space-y-4">
            <fieldset
              disabled={!editOpen}
              className="space-y-4 border-0 p-0"
            >
              {canAssign ? (
                <Field label="Keluhan">
                  <textarea
                    name="complaint"
                    className={inputClass}
                    rows={3}
                    required
                    minLength={3}
                    maxLength={2000}
                    defaultValue={order.complaint}
                  />
                </Field>
              ) : null}

              <Field label="Diagnosa">
                <textarea
                  name="diagnosis"
                  className={inputClass}
                  rows={3}
                  maxLength={2000}
                  defaultValue={order.diagnosis ?? ""}
                />
              </Field>

              <Field label="Estimasi selesai">
                <input
                  name="estimated_finish_at"
                  type="datetime-local"
                  className={inputClass}
                  defaultValue={toJakartaInput(order.estimated_finish_at)}
                />
              </Field>

              {canAssign ? (
                <Field label="Estimasi biaya (Rp)">
                  <input
                    name="total_amount"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    className={inputClass}
                    defaultValue={formatRibuan(String(order.total_amount))}
                    onChange={formatRupiahInput}
                  />
                </Field>
              ) : null}

              {canAssign ? (
                <Field
                  label="Teknisi"
                  hint="Hanya teknisi yang ditugaskan yang bisa membuka order ini."
                >
                  <select
                    name="assigned_technician_id"
                    className={inputClass}
                    defaultValue={order.assigned_technician_id ?? ""}
                  >
                    <option value="">Belum ditugaskan</option>
                    {technicians.map((technician) => (
                      <option key={technician.id} value={technician.id}>
                        {technician.full_name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}

              {canAssign ? (
                <Field label="Tindakan (opsional)" hint="Rencana perbaikan yang akan dikerjakan.">
                  <textarea
                    name="action_plan"
                    className={inputClass}
                    rows={2}
                    maxLength={2000}
                    defaultValue={order.action_plan ?? ""}
                  />
                </Field>
              ) : null}

              {canAssign ? (
                <Field
                  label="Password perangkat (opsional)"
                  hint="Disimpan untuk staf. Di post channel hanya tampil sebagai penanda."
                >
                  <input
                    name="device_password"
                    className={inputClass}
                    maxLength={200}
                    autoComplete="off"
                    defaultValue={order.device_password ?? ""}
                  />
                </Field>
              ) : null}

              {canAssign ? (
                <Field label="Jadwal pengambilan (opsional)">
                  <input
                    name="pickup_scheduled_at"
                    type="datetime-local"
                    className={inputClass}
                    defaultValue={toJakartaInput(order.pickup_scheduled_at)}
                  />
                </Field>
              ) : null}

              {canAssign ? (
                <Field label="Catatan pelanggan (opsional)">
                  <textarea
                    name="customer_note"
                    className={inputClass}
                    rows={2}
                    maxLength={2000}
                    defaultValue={order.customer_note ?? ""}
                  />
                </Field>
              ) : null}

              {canAssign ? (
                <Field label="Kode referral (opsional)">
                  <select
                    name="referral_code_id"
                    className={inputClass}
                    defaultValue={order.referral_code_id ?? ""}
                  >
                    <option value="">Tanpa referral</option>
                    {order.referral_code_id &&
                    order.referral &&
                    !referrals.some((item) => item.id === order.referral_code_id) ? (
                      <option value={order.referral_code_id}>
                        {order.referral.code} (tidak berlaku)
                      </option>
                    ) : null}
                    {referrals.map((referral) => (
                      <option key={referral.id} value={referral.id}>
                        {referral.code}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}

              {canAssign ? (
                <EquipmentField initial={order.equipment ?? []} />
              ) : null}
            </fieldset>

            {canAssign ? (
              <div className="mt-3 space-y-2">
                <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                  {posted
                    ? "Post sudah ada di channel."
                    : !hasBeforePhoto
                      ? "Unggah minimal 1 foto before dulu."
                      : beforePhotoCount === 1
                        ? "1 foto before akan dikirim ke channel."
                        : `${beforePhotoCount} foto before akan dikirim sebagai album.`}
                </p>
                <button
                  type="button"
                  className={buttonGhost}
                  disabled={channelBusy || posted || !hasBeforePhoto}
                  onClick={() => {
                    setChannelError(null);
                    setChannelInfo(null);
                    setChannelConfirm(true);
                  }}
                >
                  {channelBusy
                    ? "Mengirim…"
                    : posted
                      ? "Sudah diposting"
                      : "Posting ke Telegram"}
                </button>
                <FormError message={channelError} />
                {channelInfo ? (
                  <p role="status" className="text-xs text-[color:var(--blk-success)]">
                    {channelInfo}
                  </p>
                ) : null}
              </div>
            ) : null}

            <FormError message={editError} />

            {editOpen ? (
              <FormActions>
                <button
                  type="submit"
                  disabled={editBusy}
                  className={buttonPrimary}
                >
                  {editBusy ? "Menyimpan…" : "Simpan detail"}
                </button>
                <button
                  type="button"
                  className={buttonGhost}
                  disabled={editBusy}
                  onClick={() => {
                    setEditError(null);
                    setEditOpen(false);
                  }}
                >
                  Batal
                </button>
              </FormActions>
            ) : null}
          </form>
        </Card>
      ) : null}

      {canDelete ? (
        <Card>
          <h2 className="text-[13.5px] font-semibold">Zona berbahaya</h2>
          <p className="mt-1 text-[12px] text-[color:var(--bjork-text-muted)]">
            Hapus order hanya jika dibuat salah. Order dengan invoice tidak bisa
            dihapus sebelum invoicenya dihapus.
          </p>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            disabled={deleteBusy}
            className={`${buttonDanger} mt-4`}
          >
            Hapus order
          </button>
        </Card>
      ) : null}

      <ConfirmDialog
        open={target !== null}
        title={
          target === "batal"
            ? "Batalkan order?"
            : `Ubah ke ${target ? serviceStatusLabels[target] : ""}?`
        }
        description={
          target === "batal"
            ? "Order yang dibatalkan tidak bisa dilanjutkan lagi. Riwayat tetap tersimpan."
            : "Status hanya bisa maju sesuai urutan. Perubahan dicatat di riwayat."
        }
        confirmLabel={
          target === "batal"
            ? "Ya, batalkan"
            : `Ya, ubah ke ${target ? serviceStatusLabels[target] : ""}`
        }
        tone={target === "batal" ? "danger" : "default"}
        busy={statusBusy}
        confirmDisabled={!statusReady}
        onClose={() => {
          if (statusBusy) return;
          closeStatusDialog();
        }}
        onConfirm={handleStatus}
      >
        <div className="max-h-[65dvh] overflow-y-auto overscroll-contain pr-1">
          {needsWarranty ? (
            <fieldset className="mb-4 space-y-2">
              <legend className="text-sm font-semibold text-[color:var(--bjork-text)]">
                Perlengkapan yang dikembalikan
              </legend>
              <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                Centang perlengkapan yang diserahkan kembali kepada pelanggan.
              </p>
              {order.equipment?.length ? (
                <ul className="divide-y divide-[color:var(--bjork-border)]">
                  {order.equipment.map((item) => (
                    <li key={item.label}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[13px] text-[color:var(--bjork-text)]">
                        <SpringCheck
                          checked={returnedEquipment.includes(item.label)}
                          onChange={(checked) =>
                            setReturnedEquipment((current) =>
                              checked
                                ? [...current, item.label]
                                : current.filter((label) => label !== item.label),
                            )
                          }
                        />
                        <span>{item.label}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-[color:var(--bjork-border)] px-3 py-3 text-[13px] text-[color:var(--bjork-text-muted)]">
                  Tidak ada perlengkapan yang dicatat untuk dikembalikan.
                </p>
              )}
            </fieldset>
          ) : null}

          {step?.fields.includes("equipment") ? (
          <div className="mb-3 space-y-2">
            <p className="text-[16px] font-bold text-[color:#white(--bjork-text-bolt)]">
              Periksa ulang kelengkapan unit. Tidak wajib ada perubahan.
            </p>
            {canAssign ? (
              <form
                ref={equipmentFormRef}
                onSubmit={(event) => event.preventDefault()}
              >
                <EquipmentField initial={order.equipment ?? []} />
              </form>
            ) : order.equipment && order.equipment.length > 0 ? (
              <ul className="space-y-1 text-[13px] text-[color:var(--bjork-text)]">
                {order.equipment.map((item) => (
                  <li key={item.label}>• {item.label}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-[color:var(--bjork-text-muted)]">
                Tidak ada bawaan yang dicatat.
              </p>
            )}
            <p className="text-[11px] text-[color:var(--bjork-text-muted)]">
              Unggah foto kondisi sebelum servis di kartu Foto sebelum &amp;
              sesudah.
            </p>
          </div>
        ) : null}

        {step?.fields.includes("diagnosis") ? (
          <div className="mb-3">
            <Field
              label="Diagnosa"
              hint="Wajib, minimal 10 karakter. Tersimpan di detail order."
            >
              <textarea
                rows={3}
                maxLength={2000}
                value={stepDiagnosis}
                onChange={(event) => setStepDiagnosis(event.target.value)}
                className={inputClass}
                placeholder="Contoh: LCD pecah, perlu ganti panel."
              />
            </Field>
          </div>
        ) : null}

        {step?.fields.includes("amount") ? (
          <div className="mb-3">
            {canAssign ? (
              <Field
                label="Estimasi biaya (Rp)"
                hint="Wajib diisi. Angka ini yang dikirim ke pelanggan."
              >
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={amountInput}
                  onChange={(event) =>
                    setAmountInput(formatRibuan(event.target.value))
                  }
                  className={inputClass}
                  placeholder="Contoh: 250.000"
                />
              </Field>
            ) : (
              <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                {order.total_amount > 0
                  ? `Estimasi biaya dari admin: ${formatRibuan(String(order.total_amount))}.`
                  : "Estimasi biaya belum diisi admin. Minta admin mengisinya dulu."}
              </p>
            )}
          </div>
        ) : null}

        {step?.fields.includes("estimate") ? (
          <div className="mb-3">
            <Field label="Estimasi selesai (opsional)">
              <input
                type="datetime-local"
                value={stepEstimate}
                onChange={(event) => setStepEstimate(event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        ) : null}

        {step?.requiresApproval ? (
          <label className="mb-3 flex items-start gap-2 text-[13px] text-[color:var(--bjork-text)]">
            <input
              type="checkbox"
              checked={approval}
              onChange={(event) => setApproval(event.target.checked)}
              className="mt-0.5 size-4 accent-[var(--bjork-accent)]"
            />
            Pelanggan sudah setuju biaya dan pengerjaan.
          </label>
        ) : null}

        {invoiceBlocker ? (
          <p className="mb-3 rounded-lg border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-error)]">
            {invoiceBlocker}
          </p>
        ) : null}

        {needsQc ? (
          <div className="mb-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
              Checklist QC
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {QC_PRESETS.map((label) => (
                <label
                  key={label}
                  className="flex items-center gap-2 text-[13px] text-[color:var(--bjork-text)]"
                >
                  <input
                    type="checkbox"
                    checked={qcChecks.includes(label)}
                    onChange={(event) =>
                      setQcChecks((prev) =>
                        event.target.checked
                          ? [...prev, label]
                          : prev.filter((item) => item !== label),
                      )
                    }
                    className="size-4 accent-[var(--bjork-accent)]"
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="mt-2">
              <Field label="Poin QC tambahan (opsional)">
                <input
                  value={qcExtra}
                  onChange={(event) => setQcExtra(event.target.value)}
                  maxLength={150}
                  className={inputClass}
                  placeholder="Contoh: kipas dibersihkan."
                />
              </Field>
            </div>
            {!qcReady ? (
              <p className="mt-1 text-[11px] text-[color:var(--blk-warning)]">
                Centang minimal satu poin atau isi poin tambahan.
              </p>
            ) : null}
          </div>
        ) : null}

        {needsWarranty ? (
          <div className="mb-3 space-y-3">
            <Field
              label="Durasi garansi (hari, opsional)"
              hint="Kosongkan bila unit tidak bergaransi. 1–3650 hari. Garansi bisa ditambahkan nanti di menu Garansi."
            >
              <input
                type="number"
                min={1}
                max={3650}
                value={warrantyDays}
                onChange={(event) => setWarrantyDays(event.target.value)}
                className={inputClass}
                placeholder="Contoh: 30"
              />
            </Field>
            {warrantyDaysErrorText ? (
              <p className="text-[11px] text-[color:var(--blk-warning)]">
                {warrantyDaysErrorText}
              </p>
            ) : null}
            {warrantyDays.trim() ? (
              <Field label="Syarat garansi (opsional)">
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={warrantyTerms}
                  onChange={(event) => setWarrantyTerms(event.target.value)}
                  className={inputClass}
                  placeholder="Contoh: tidak berlaku untuk kerusakan akibat cairan."
                />
              </Field>
            ) : null}
          </div>
        ) : null}

        {target !== "batal" ? (
          <Field
            label={step?.noteRequired ? "Catatan" : "Catatan (opsional)"}
            hint={
              step?.noteRequired
                ? "Wajib, minimal 3 karakter. Hanya internal — tidak dikirim ke pelanggan atau channel."
                : "Hanya internal — tidak dikirim ke pelanggan atau channel."
            }
          >
            <textarea
              className={inputClass}
              rows={2}
              maxLength={500}
              value={statusNote}
              onChange={(event) => setStatusNote(event.target.value)}
              placeholder="Contoh: pelanggan setuju biaya perbaikan."
            />
          </Field>
        ) : null}

        {needsCancellation ? (
          <div className="space-y-3">
            <Field label="Alasan pembatalan" hint="Wajib dipilih">
              <select
                className={inputClass}
                value={cancellationReason}
                onChange={(event) => setCancellationReason(event.target.value)}
              >
                <option value="">— Pilih alasan —</option>
                {Object.entries(cancellationReasonLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={
                cancellationReason === "other"
                  ? "Catatan pembatalan (wajib, minimal 10 karakter)"
                  : "Catatan pembatalan (opsional)"
              }
              hint="Hanya internal — tidak dikirim ke pelanggan atau channel."
            >
              <textarea
                className={inputClass}
                rows={3}
                maxLength={500}
                value={cancellationNote}
                onChange={(event) => setCancellationNote(event.target.value)}
                placeholder={
                  cancellationReason === "other"
                    ? "Jelaskan alasan pembatalan (minimal 10 karakter)"
                    : "Contoh: pelanggan tidak bisa dihubungi setelah 2 minggu"
                }
              />
            </Field>
            {cancellationError ? (
              <p className="text-[11px] text-[color:var(--blk-warning)]">
                {cancellationError}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-3">
          <Field
            label="Catatan publik (opsional)"
            hint="Tampil di pelacakan pelanggan dan komentar channel Telegram."
          >
            <textarea
              className={inputClass}
              rows={2}
              maxLength={500}
              value={publicNote}
              onChange={(event) => setPublicNote(event.target.value)}
              placeholder="Contoh: unit selesai, siap diambil."
            />
          </Field>
          <p className="mt-1 text-[11px] font-medium text-[color:var(--blk-warning)]">
            Peringatan: catatan ini tampil PUBLIK. Jangan tulis info internal — poin QC,
            persetujuan, biaya modal, nomor HP/email, atau penilaian tentang pelanggan.
            Komentar yang sudah terkirim tidak bisa ditarik dari dashboard.
          </p>
          <p className="mt-1 text-[11px] text-[color:var(--bjork-text-muted)]">
            Foto <strong>Sesudah</strong> yang diunggah sejak perubahan status
            sebelumnya otomatis ikut ke komentar channel (publik). Unggah lewat kartu
            Foto sebelum &amp; sesudah sebelum mengubah status.
          </p>
        </div>
        {stepError ? (
          <p className="mt-3 text-[11px] text-[color:var(--blk-warning)]">
            {stepError}
          </p>
        ) : null}
        {statusError ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-error)]"
          >
            {statusError}
          </p>
        ) : null}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={requestOpen}
        title="Ajukan pembatalan order?"
        description="Owner meninjau alasan ini dulu. Status order tidak berubah sampai pengajuan disetujui."
        confirmLabel="Kirim pengajuan"
        tone="danger"
        busy={requestBusy}
        confirmDisabled={requestReason.trim().length < 3}
        onClose={() => {
          if (requestBusy) return;
          setRequestOpen(false);
          setRequestError(null);
        }}
        onConfirm={handleRequestCancel}
      >
        <Field
          label="Alasan pembatalan"
          hint="Wajib diisi, 3–500 karakter. Contoh: pelanggan tidak lanjut servis."
        >
          <textarea
            className={inputClass}
            rows={3}
            maxLength={500}
            value={requestReason}
            onChange={(event) => setRequestReason(event.target.value)}
          />
        </Field>
        {requestError ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-error)]"
          >
            {requestError}
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={channelConfirm}
        title={`Posting order ${order.ticket_number} ke Telegram?`}
        description={`${beforePhotoCount} foto before dikirim ke channel publik. Post yang sudah terkirim tidak bisa diedit dari dashboard.`}
        confirmLabel="Posting sekarang"
        busy={channelBusy}
        onClose={() => {
          if (channelBusy) return;
          setChannelConfirm(false);
        }}
        onConfirm={handleChannelPost}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={`Hapus order ${order.ticket_number}?`}
        description={
          hasInvoice
            ? "Order ini sudah punya invoice. Hapus invoice dulu sebelum menghapus order."
            : "Riwayat status ikut terhapus. Tindakan ini tidak bisa dibatalkan."
        }
        confirmLabel="Hapus permanen"
        confirmMode="hold"
        tone="danger"
        busy={deleteBusy}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
