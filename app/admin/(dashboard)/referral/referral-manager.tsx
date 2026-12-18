"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonGhost,
  buttonPrimary,
  buttonSmall,
  buttonSmallDanger,
  Field,
  FormActions,
  FormError,
  formatRupiahInput,
  inputClass,
} from "@/components/admin/form-controls";
import { Badge, Card, EmptyState, StatStrip } from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import { emptyToNull, textValue } from "@/lib/admin/form-utils";
import {
  formatDateTime,
  formatRibuan,
  formatRupiah,
  fromJakartaInput,
  parseRibuan,
  toJakartaInput,
} from "@/lib/admin/format";
import type { Referral, ReferralDiscountType } from "@/lib/admin/types";
import { cn } from "@/lib/cn";

export type ReferralListed = Referral & { is_current: boolean };

function discountText(referral: Referral): string {
  return referral.discount_type === "percent"
    ? `${referral.discount_value}%`
    : formatRupiah(referral.discount_value);
}

function periodText(referral: Referral): string {
  if (!referral.starts_at && !referral.ends_at) return "Tanpa batas";
  return `${formatDateTime(referral.starts_at)} sampai ${formatDateTime(referral.ends_at)}`;
}

export function ReferralManager({
  referrals,
  canManage,
  canDelete,
}: {
  referrals: ReferralListed[];
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [editing, setEditing] = useState<Referral | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Referral | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  const activeCount = referrals.filter((item) => item.is_current).length;
  const inactiveCount = referrals.filter((item) => !item.is_active).length;
  const expiredCount = referrals.filter(
    (item) => item.is_active && !item.is_current,
  ).length;
  const orderCount = referrals.reduce(
    (total, item) => total + (item.order_count ?? 0),
    0,
  );

  function startEdit(referral: Referral) {
    setEditing(referral);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
      formRef.current
        ?.querySelector<HTMLInputElement>('input[name="code"]')
        ?.focus();
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const form = new FormData(event.currentTarget);
    const payload = {
      code: textValue(form.get("code")),
      owner_name: emptyToNull(form.get("owner_name")),
      description: emptyToNull(form.get("description")),
      discount_type: textValue(form.get("discount_type")) as ReferralDiscountType,
      discount_value: parseRibuan(textValue(form.get("discount_value"))),
      starts_at: fromJakartaInput(textValue(form.get("starts_at"))),
      ends_at: fromJakartaInput(textValue(form.get("ends_at"))),
      is_active: form.get("is_active") === "on",
    };

    if (payload.discount_value < 1) {
      setFormError("Nilai diskon minimal 1. Isi diskon 1 atau lebih lalu simpan lagi.");
      return;
    }

    setFormBusy(true);
    const result = await apiRequest<Referral>(
      editing
        ? `/api/admin/referrals/${editing.id}`
        : "/api/admin/referrals",
      {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      },
    );
    setFormBusy(false);

    if (!result.ok) {
      setFormError(result.message);
      return;
    }

    toast.success(
      editing ? `Kode ${result.data.code} diperbarui.` : `Kode ${result.data.code} ditambahkan.`,
    );
    setEditing(null);
    router.refresh();
  }

  async function toggleActive(referral: Referral) {
    setBusyId(referral.id);
    const result = await apiRequest<Referral>(
      `/api/admin/referrals/${referral.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active: !referral.is_active }),
      },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(
      `Kode ${referral.code} ${referral.is_active ? "dinonaktifkan" : "diaktifkan"}.`,
    );
    router.refresh();
  }

  async function handleDelete(referral: Referral) {
    setBusyId(referral.id);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/referrals/${referral.id}`,
      { method: "DELETE" },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }
    setPendingDelete(null);
    toast.success(`Kode ${referral.code} dihapus.`);
    if (editing?.id === referral.id) setEditing(null);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total kode", value: referrals.length },
          { label: "Berlaku sekarang", value: activeCount, tone: "success" },
          {
            label: "Tidak berlaku",
            value: inactiveCount + expiredCount,
            hint: `${inactiveCount} nonaktif, ${expiredCount} di luar masa aktif`,
            tone: "warning",
          },
          { label: "Order lewat referral", value: orderCount },
        ]}
      />

      {canManage ? (
        <Card>
          <h2 className="text-[13.5px] font-semibold">
            {editing ? `Edit kode ${editing.code}` : "Tambah kode referral"}
          </h2>
          <form
            ref={formRef}
            key={editing?.id ?? "baru"}
            className="mt-4 space-y-4"
            onSubmit={handleSubmit}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kode" hint="Huruf, angka, _ dan -">
                <input
                  className={inputClass}
                  name="code"
                  required
                  minLength={2}
                  maxLength={40}
                  defaultValue={editing?.code ?? ""}
                />
              </Field>
              <Field label="Pemilik">
                <input
                  className={inputClass}
                  name="owner_name"
                  maxLength={120}
                  defaultValue={editing?.owner_name ?? ""}
                />
              </Field>
              <Field label="Tipe diskon">
                <select
                  className={inputClass}
                  name="discount_type"
                  defaultValue={editing?.discount_type ?? "percent"}
                >
                  <option value="percent">Persen (%)</option>
                  <option value="amount">Nominal (Rp)</option>
                </select>
              </Field>
              <Field label="Nilai diskon" hint="Persen maksimal 100">
                <input
                  className={inputClass}
                  name="discount_value"
                  required
                  inputMode="numeric"
                  defaultValue={formatRibuan(String(editing?.discount_value ?? ""))}
                  onChange={formatRupiahInput}
                />
              </Field>
              <Field label="Mulai berlaku" hint="Waktu Jakarta (WIB)">
                <input
                  type="datetime-local"
                  className={inputClass}
                  name="starts_at"
                  defaultValue={toJakartaInput(editing?.starts_at)}
                />
              </Field>
              <Field label="Selesai berlaku" hint="Waktu Jakarta (WIB)">
                <input
                  type="datetime-local"
                  className={inputClass}
                  name="ends_at"
                  defaultValue={toJakartaInput(editing?.ends_at)}
                />
              </Field>
            </div>
            <Field label="Deskripsi">
              <input
                className={inputClass}
                name="description"
                maxLength={500}
                defaultValue={editing?.description ?? ""}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-[color:var(--bjork-text)]">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked={editing?.is_active ?? true}
              />
              Aktif
            </label>
            <FormError message={formError} />
            <FormActions>
              <button type="submit" className={buttonPrimary} disabled={formBusy}>
                {formBusy ? "Menyimpan…" : editing ? "Simpan perubahan" : "Tambah kode"}
              </button>
              {editing ? (
                <button
                  type="button"
                  className={buttonGhost}
                  onClick={() => setEditing(null)}
                >
                  Batal edit
                </button>
              ) : null}
            </FormActions>
          </form>
        </Card>
      ) : null}

      {referrals.length === 0 ? (
        <EmptyState
          title="Belum ada kode referral"
          description="Tambahkan kode untuk melacak order dari mitra atau pelanggan yang merekomendasikan."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[color:var(--bjork-border)]">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <caption className="sr-only">
              Daftar kode referral beserta pemilik, diskon, masa aktif, dan
              jumlah order.
            </caption>
            <thead className="bg-[var(--bjork-surface-hover)] text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
              <tr>
                <th scope="col" className="px-4 py-3">Kode</th>
                <th scope="col" className="px-4 py-3">Pemilik</th>
                <th scope="col" className="px-4 py-3">Diskon</th>
                <th scope="col" className="px-4 py-3">Masa aktif</th>
                <th scope="col" className="px-4 py-3">Order</th>
                <th scope="col" className="px-4 py-3">Status</th>
                {canManage ? <th scope="col" className="px-4 py-3">Aksi</th> : null}
              </tr>
            </thead>
            <tbody>
              {referrals.map((referral) => (
                <tr
                  key={referral.id}
                  className={cn(
                    "border-t border-[color:var(--bjork-border)] align-top",
                    editing?.id === referral.id &&
                      "bg-[var(--bjork-surface-hover)]",
                  )}
                >
                  <td className="px-4 py-3">
                    <p className="font-mono text-[13px] font-semibold text-[color:var(--bjork-text)]">
                      {referral.code}
                    </p>
                    {editing?.id === referral.id ? (
                      <div className="mt-1">
                        <Badge tone="blue">Sedang diedit</Badge>
                      </div>
                    ) : null}
                    {referral.description ? (
                      <p className="mt-1 max-w-[16rem] text-xs text-[color:var(--bjork-text-muted)]">
                        {referral.description}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-[color:var(--bjork-text-muted)]">
                    {referral.owner_name ?? "-"}
                  </td>
                  <td className="px-4 py-3">{discountText(referral)}</td>
                  <td className="px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                    {periodText(referral)}
                  </td>
                  <td className="px-4 py-3">{referral.order_count ?? 0}</td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        !referral.is_active
                          ? "dark"
                          : referral.is_current
                            ? "green"
                            : "amber"
                      }
                      dot
                    >
                      {!referral.is_active
                        ? "Nonaktif"
                        : referral.is_current
                          ? "Berlaku"
                          : "Di luar masa aktif"}
                    </Badge>
                  </td>
                  {canManage ? (
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={buttonSmall}
                          onClick={() => startEdit(referral)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={buttonSmall}
                          disabled={busyId === referral.id}
                          onClick={() => toggleActive(referral)}
                        >
                          {referral.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        {canDelete ? (
                          <button
                            type="button"
                            className={buttonSmallDanger}
                            disabled={busyId === referral.id}
                            onClick={() => setPendingDelete(referral)}
                          >
                            Hapus
                          </button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Hapus kode ${pendingDelete?.code ?? ""}?`}
        description="Kode yang sudah dipakai order tidak bisa dihapus."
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
