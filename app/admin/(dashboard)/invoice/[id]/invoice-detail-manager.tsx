"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonDanger,
  buttonGhost,
  buttonPrimary,
  buttonSmallDanger,
  Field,
  FormActions,
  FormError,
  formatRupiahInput,
  inputClass,
} from "@/components/admin/form-controls";
import { useToast } from "@/components/admin/toast";
import {
  Card,
  InvoiceStatusBadge,
} from "@/components/admin/ui";
import { apiRequest } from "@/lib/admin/client-api";
import { emptyToNull, textValue } from "@/lib/admin/form-utils";
import { paymentRowsError } from "@/lib/admin/payment";
import {
  formatDateTime,
  formatRibuan,
  formatRupiah,
  fromJakartaInput,
  parseRibuan,
  paymentMethodLabels,
  toJakartaInput,
} from "@/lib/admin/format";
import type {
  InvoiceDetail,
  InvoiceItem,
  InvoiceStatus,
  Payment,
  PaymentMethod,
  Sparepart,
} from "@/lib/admin/types";
import { cn } from "@/lib/cn";

const PAYMENT_METHODS = Object.keys(paymentMethodLabels) as PaymentMethod[];

const STATUS_RANK: Record<InvoiceStatus, number> = {
  draft: 0,
  terkirim: 1,
  lunas: 2,
  batal: -1,
};

type PendingAction =
  | { kind: "send" }
  | { kind: "cancel" }
  | { kind: "delete-invoice" }
  | { kind: "clear-referral" }
  | { kind: "delete-item"; item: InvoiceItem }
  | { kind: "delete-payment"; payment: Payment };

type PaymentDraft = {
  amount: string;
  method: PaymentMethod;
  reference: string;
};

const emptyPaymentRow: PaymentDraft = {
  amount: "",
  method: "tunai",
  reference: "",
};

export function InvoiceDetailManager({
  invoice,
  spareparts,
  referralCodes,
  canManage,
  canDelete,
  canDeletePayments,
}: {
  invoice: InvoiceDetail;
  spareparts: Sparepart[];
  referralCodes: string[];
  canManage: boolean;
  canDelete: boolean;
  canDeletePayments: boolean;
}) {
  const router = useRouter();
  const toast = useToast();

  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);

  const [itemSparepartId, setItemSparepartId] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemQuantity, setItemQuantity] = useState("1");
  const [itemUnitPrice, setItemUnitPrice] = useState("0");
  const [itemError, setItemError] = useState<string | null>(null);
  const [itemBusy, setItemBusy] = useState(false);

  const [paymentRows, setPaymentRows] = useState<PaymentDraft[]>([
    emptyPaymentRow,
  ]);
  const [paymentPaidAt, setPaymentPaidAt] = useState("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [referralCode, setReferralCode] = useState("");
  const [referralError, setReferralError] = useState<string | null>(null);
  const [referralBusy, setReferralBusy] = useState(false);

  const remaining = invoice.total_amount - invoice.paid_amount;
  const isDraft = invoice.status === "draft";
  const isSent = invoice.status === "terkirim";
  const isPaid = invoice.status === "lunas";
  const isCancelled = invoice.status === "batal";
  const canEditItems = canManage && !isCancelled && !isPaid;
  const canRecordPayment = canManage && isSent && remaining > 0;

  async function patchInvoice(
    payload: Record<string, unknown>,
  ): Promise<string | null> {
    const result = await apiRequest<InvoiceDetail>(
      `/api/admin/invoices/${invoice.id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    return result.ok ? null : result.message;
  }

  async function handleSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettingsError(null);
    setSettingsBusy(true);

    const form = new FormData(event.currentTarget);
    const error = await patchInvoice({
      discount_amount: invoice.referral_code
        ? invoice.discount_amount
        : parseRibuan(textValue(form.get("discount_amount"))),
      pph21_enabled: form.get("pph21_enabled") === "on",
      due_at: fromJakartaInput(textValue(form.get("due_at"))),
      notes: emptyToNull(form.get("notes")),
    });

    setSettingsBusy(false);
    if (error) {
      setSettingsError(error);
      return;
    }
    router.refresh();
    toast.success("Pengaturan invoice disimpan.");
  }

  async function applyReferral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReferralError(null);
    setReferralBusy(true);

    const result = await apiRequest<InvoiceDetail>(
      `/api/admin/invoices/${invoice.id}/referral`,
      { method: "POST", body: JSON.stringify({ code: referralCode.trim() }) },
    );
    setReferralBusy(false);

    if (!result.ok) {
      setReferralError(result.message);
      return;
    }
    setReferralCode("");
    router.refresh();
    toast.success("Kode referral diterapkan.");
  }

  function pickSparepart(id: string) {
    setItemSparepartId(id);
    const sparepart = spareparts.find((item) => item.id === id);
    if (!sparepart) return;
    setItemDescription(sparepart.name);
    setItemUnitPrice(String(sparepart.sell_price));
  }

  async function handleAddItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setItemError(null);

    const quantity = Number(itemQuantity);
    const unitPrice = parseRibuan(itemUnitPrice);

    if (!Number.isInteger(quantity) || quantity < 1) {
      setItemError("Jumlah item minimal 1. Isi jumlah lalu simpan lagi.");
      return;
    }
    if (!Number.isInteger(unitPrice) || unitPrice < 0) {
      setItemError("Harga satuan tidak valid. Isi nominal 0 atau lebih lalu simpan lagi.");
      return;
    }
    if (itemDescription.trim().length === 0) {
      setItemError("Deskripsi item wajib diisi. Lengkapi deskripsi lalu simpan lagi.");
      return;
    }

    setItemBusy(true);
    const result = await apiRequest<InvoiceItem>(
      `/api/admin/invoices/${invoice.id}/items`,
      {
        method: "POST",
        body: JSON.stringify({
          sparepart_id: itemSparepartId || null,
          description: itemDescription.trim(),
          quantity,
          unit_price: unitPrice,
        }),
      },
    );
    setItemBusy(false);

    if (!result.ok) {
      setItemError(result.message);
      return;
    }

    setItemSparepartId("");
    setItemDescription("");
    setItemQuantity("1");
    setItemUnitPrice("0");
    router.refresh();
    toast.success("Item invoice ditambahkan.");
  }

  function updatePaymentRow(index: number, patch: Partial<PaymentDraft>) {
    setPaymentRows((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }

  function removePaymentRow(index: number) {
    setPaymentRows((rows) => rows.filter((_, i) => i !== index));
  }

  async function handleAddPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPaymentError(null);

    const rows = paymentRows.map((row) => ({
      amount: parseRibuan(row.amount),
      method: row.method,
      reference: emptyToNull(row.reference),
    }));

    if (rows.some((row) => !Number.isInteger(row.amount) || row.amount < 1)) {
      setPaymentError("Setiap baris pembayaran minimal Rp1. Isi nominal pembayaran lalu coba lagi.");
      return;
    }

    const overpayError = paymentRowsError(
      remaining,
      rows.map((row) => row.amount),
    );
    if (overpayError) {
      setPaymentError(overpayError);
      return;
    }

    const paidAt = fromJakartaInput(paymentPaidAt);
    setPaymentBusy(true);

    for (const [index, row] of rows.entries()) {
      const payload: Record<string, unknown> = { ...row };
      if (paidAt) payload.paid_at = paidAt;

      const result = await apiRequest<Payment>(
        `/api/admin/invoices/${invoice.id}/payments`,
        { method: "POST", body: JSON.stringify(payload) },
      );

      if (!result.ok) {
        // Baris sebelum index sudah tersimpan; sisakan baris yang gagal & sesudahnya.
        setPaymentRows((current) => current.slice(index));
        setPaymentBusy(false);
        setPaymentError(result.message);
        router.refresh();
        return;
      }
    }

    setPaymentBusy(false);
    setPaymentRows([emptyPaymentRow]);
    setPaymentPaidAt("");
    router.refresh();
    toast.success("Pembayaran dicatat.");
  }

  async function runPending() {
    if (!pending) return;
    setActionError(null);
    setActionBusy(true);

    let message: string | null = null;

    if (pending.kind === "send") {
      message = await patchInvoice({ status: "terkirim" satisfies InvoiceStatus });
    } else if (pending.kind === "cancel") {
      message = await patchInvoice({ status: "batal" satisfies InvoiceStatus });
    } else if (pending.kind === "delete-invoice") {
      const result = await apiRequest<{ deleted: boolean }>(
        `/api/admin/invoices/${invoice.id}`,
        { method: "DELETE" },
      );
      if (!result.ok) message = result.message;
      else {
        setActionBusy(false);
        toast.success("Invoice dihapus.");
        router.push("/admin/invoice");
        router.refresh();
        return;
      }
    } else if (pending.kind === "delete-item") {
      const result = await apiRequest<{ deleted: boolean }>(
        `/api/admin/invoice-items/${pending.item.id}`,
        { method: "DELETE" },
      );
      if (!result.ok) message = result.message;
    } else if (pending.kind === "clear-referral") {
      const result = await apiRequest<InvoiceDetail>(
        `/api/admin/invoices/${invoice.id}/referral`,
        { method: "DELETE" },
      );
      if (!result.ok) message = result.message;
    } else {
      const result = await apiRequest<{ deleted: boolean }>(
        `/api/admin/payments/${pending.payment.id}`,
        { method: "DELETE" },
      );
      if (!result.ok) message = result.message;
    }

    setActionBusy(false);

    const successMessage =
      pending.kind === "send"
        ? "Invoice dikirim."
        : pending.kind === "cancel"
          ? "Invoice dibatalkan."
          : pending.kind === "delete-item"
            ? "Item invoice dihapus."
            : pending.kind === "clear-referral"
              ? "Kode referral dilepas."
              : "Pembayaran dihapus.";

    if (message) {
      setActionError(message);
      return;
    }

    toast.success(successMessage);
    setPending(null);
    router.refresh();
  }

  const pendingCopy = (() => {
    if (!pending) return null;
    switch (pending.kind) {
      case "send":
        return {
          title: "Kirim invoice ke pelanggan?",
          description:
            "Status menjadi Terkirim. Pembayaran baru bisa dicatat setelah invoice terkirim, dan status ini tidak bisa kembali ke draft.",
          confirmLabel: "Ya, kirim",
          tone: "default" as const,
        };
      case "cancel":
        return {
          title: "Batalkan invoice?",
          description:
            "Invoice batal tidak bisa diubah lagi. Hanya owner yang boleh melakukan ini.",
          confirmLabel: "Ya, batalkan",
          tone: "danger" as const,
        };
      case "delete-invoice":
        return {
          title: `Hapus invoice ${invoice.invoice_number}?`,
          description:
            "Item dan pembayaran harus sudah dihapus. Tindakan ini tidak bisa dibatalkan.",
          confirmLabel: "Hapus permanen",
          tone: "danger" as const,
        };
      case "clear-referral":
        return {
          title: `Lepas kode ${invoice.referral_code}?`,
          description: `Diskon ${formatRupiah(invoice.discount_amount)} akan menjadi Rp 0. Diskon manual yang dipasang sebelum kode ini tidak bisa dikembalikan.`,
          confirmLabel: "Lepas dan nolkan diskon",
          tone: "danger" as const,
        };
      case "delete-item":
        return {
          title: `Hapus item "${pending.item.description}"?`,
          description: "Stok sparepart pada item ini dikembalikan otomatis.",
          confirmLabel: "Hapus item",
          tone: "danger" as const,
        };
      case "delete-payment":
        return {
          title: `Hapus pembayaran ${formatRupiah(pending.payment.amount)}?`,
          description:
            "Status lunas akan kembali menjadi Terkirim bila total pembayaran turun di bawah total invoice.",
          confirmLabel: "Hapus pembayaran",
          tone: "danger" as const,
        };
    }
  })();

  return (
    <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
      <div className="space-y-4">
        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-[color:var(--bjork-border)] px-5 py-4">
            <div>
              <h2 className="text-[13.5px] font-semibold">Item invoice</h2>
              <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                Item sparepart otomatis memotong stok.
              </p>
            </div>
            <span className="text-xs text-[color:var(--bjork-text-muted)]">
              {invoice.invoice_items.length} item
            </span>
          </div>

          {invoice.invoice_items.length === 0 ? (
            <p className="px-5 py-6 text-sm text-[color:var(--bjork-text-muted)]">
              Belum ada item. Tambahkan jasa atau sparepart di bawah.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] uppercase tracking-[0.12em] text-[color:var(--bjork-text-soft)]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Deskripsi</th>
                    <th className="px-5 py-3 font-semibold">Qty</th>
                    <th className="px-5 py-3 font-semibold">Harga</th>
                    <th className="px-5 py-3 font-semibold">Total</th>
                    <th className="px-5 py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.invoice_items.map((item) => (
                    <tr
                      key={item.id}
                      className="border-t border-[color:var(--bjork-border)]"
                    >
                      <td className="px-5 py-3 text-[color:var(--bjork-text)]">
                        {item.description}
                        {item.sparepart_id ? (
                          <span className="ml-2 text-[11px] text-[color:var(--bjork-text-muted)]">
                            (sparepart)
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-[color:var(--bjork-text-muted)]">
                        {item.quantity}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-[color:var(--bjork-text-muted)]">
                        {formatRupiah(item.unit_price)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-[color:var(--bjork-text)]">
                        {formatRupiah(item.line_total)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {canDelete && canEditItems ? (
                          <button
                            type="button"
                            className={buttonSmallDanger}
                            onClick={() =>
                              setPending({ kind: "delete-item", item })
                            }
                          >
                            Hapus
                          </button>
                        ) : (
                          <span className="text-xs text-[color:var(--bjork-text-faint)]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {canEditItems ? (
            <form
              onSubmit={handleAddItem}
              className="space-y-4 border-t border-[color:var(--bjork-border)] px-5 py-5"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Sparepart (opsional)">
                  <select
                    className={inputClass}
                    value={itemSparepartId}
                    onChange={(event) => pickSparepart(event.target.value)}
                  >
                    <option value="">Tanpa sparepart / jasa</option>
                    {spareparts.map((sparepart) => (
                      <option key={sparepart.id} value={sparepart.id}>
                        {sparepart.name} · stok {sparepart.stock_quantity}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Deskripsi">
                  <input
                    className={inputClass}
                    required
                    maxLength={300}
                    value={itemDescription}
                    onChange={(event) => setItemDescription(event.target.value)}
                    placeholder="Contoh: Jasa ganti LCD"
                  />
                </Field>

                <Field label="Jumlah">
                  <input
                    className={inputClass}
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    required
                    value={itemQuantity}
                    onChange={(event) => setItemQuantity(event.target.value)}
                  />
                </Field>

                <Field label="Harga satuan (Rp)">
                  <input
                    className={inputClass}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    placeholder="Contoh: 250.000"
                    value={itemUnitPrice}
                    onChange={(event) =>
                      setItemUnitPrice(formatRibuan(event.target.value))
                    }
                  />
                </Field>
              </div>

              <FormError message={itemError} />

              <FormActions>
                <button
                  type="submit"
                  disabled={itemBusy}
                  className={buttonPrimary}
                >
                  {itemBusy ? "Menambah…" : "Tambah item"}
                </button>
              </FormActions>
            </form>
          ) : null}
        </Card>

        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-[color:var(--bjork-border)] px-5 py-4">
            <div>
              <h2 className="text-[13.5px] font-semibold">Pembayaran</h2>
              <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                Status lunas otomatis saat total pembayaran menutup total
                invoice.
              </p>
            </div>
            <span className="text-xs text-[color:var(--bjork-text-muted)]">
              {invoice.payments.length} transaksi
            </span>
          </div>

          {invoice.payments.length === 0 ? (
            <p className="px-5 py-6 text-sm text-[color:var(--bjork-text-muted)]">
              Belum ada pembayaran tercatat.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] uppercase tracking-[0.12em] text-[color:var(--bjork-text-soft)]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Waktu</th>
                    <th className="px-5 py-3 font-semibold">Metode</th>
                    <th className="px-5 py-3 font-semibold">Referensi</th>
                    <th className="px-5 py-3 font-semibold">Jumlah</th>
                    <th className="px-5 py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.payments.map((payment) => (
                    <tr
                      key={payment.id}
                      className="border-t border-[color:var(--bjork-border)]"
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-[color:var(--bjork-text-muted)]">
                        {formatDateTime(payment.paid_at)}
                      </td>
                      <td className="px-5 py-3 text-[color:var(--bjork-text)]">
                        {paymentMethodLabels[payment.method]}
                      </td>
                      <td className="px-5 py-3 text-[color:var(--bjork-text-muted)]">
                        {payment.reference ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-[color:var(--bjork-text)]">
                        {formatRupiah(payment.amount)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {canDeletePayments ? (
                          <button
                            type="button"
                            className={buttonSmallDanger}
                            onClick={() =>
                              setPending({ kind: "delete-payment", payment })
                            }
                          >
                            Hapus
                          </button>
                        ) : (
                          <span className="text-xs text-[color:var(--bjork-text-faint)]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {canRecordPayment ? (
            <form
              onSubmit={handleAddPayment}
              className="space-y-4 border-t border-[color:var(--bjork-border)] px-5 py-5"
            >
              <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                Sisa tagihan:{" "}
                <span className="font-semibold text-[color:var(--blk-warning)]">
                  {formatRupiah(Math.max(remaining, 0))}
                </span>
              </p>

              <div className="space-y-3">
                {paymentRows.map((row, index) => (
                  <div
                    key={index}
                    className="grid gap-3 md:grid-cols-[1fr_170px_1fr_auto] md:items-end"
                  >
                    <Field label="Nominal (Rp)">
                      <input
                        className={inputClass}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={row.amount}
                        onChange={(event) =>
                          updatePaymentRow(index, {
                            amount: formatRibuan(event.target.value),
                          })
                        }
                        placeholder={formatRibuan(String(Math.max(remaining, 0)))}
                      />
                    </Field>

                    <Field label="Metode">
                      <select
                        className={inputClass}
                        value={row.method}
                        onChange={(event) =>
                          updatePaymentRow(index, {
                            method: event.target.value as PaymentMethod,
                          })
                        }
                      >
                        {PAYMENT_METHODS.map((method) => (
                          <option key={method} value={method}>
                            {paymentMethodLabels[method]}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Referensi (opsional)">
                      <input
                        className={inputClass}
                        maxLength={120}
                        value={row.reference}
                        onChange={(event) =>
                          updatePaymentRow(index, {
                            reference: event.target.value,
                          })
                        }
                        placeholder="No. transfer / ID QRIS"
                      />
                    </Field>

                    {paymentRows.length > 1 ? (
                      <button
                        type="button"
                        className={buttonSmallDanger}
                        onClick={() => removePaymentRow(index)}
                        aria-label={`Hapus metode pembayaran ${index + 1}`}
                      >
                        Hapus
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              <Field
                label="Waktu bayar (kosongkan = sekarang)"
                className="md:max-w-[280px]"
              >
                <input
                  className={inputClass}
                  type="datetime-local"
                  value={paymentPaidAt}
                  onChange={(event) => setPaymentPaidAt(event.target.value)}
                />
              </Field>

              <FormError message={paymentError} />

              <FormActions>
                <button
                  type="submit"
                  disabled={paymentBusy}
                  className={buttonPrimary}
                >
                  {paymentBusy ? "Menyimpan…" : "Catat pembayaran"}
                </button>
                <button
                  type="button"
                  className={buttonGhost}
                  onClick={() =>
                    setPaymentRows((rows) => [...rows, emptyPaymentRow])
                  }
                >
                  + Tambah metode
                </button>
              </FormActions>
            </form>
          ) : (
            <p className="border-t border-[color:var(--bjork-border)] px-5 py-3 text-[12px] text-[color:var(--bjork-text-muted)]">
              {isDraft
                ? "Kirim invoice dulu sebelum mencatat pembayaran."
                : isPaid
                  ? "Invoice sudah lunas."
                  : isCancelled
                    ? "Invoice batal tidak menerima pembayaran."
                    : !canManage
                      ? "Anda tidak punya izin mencatat pembayaran."
                      : "Tidak ada sisa tagihan."}
            </p>
          )}
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13.5px] font-semibold">Status invoice</h2>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
          <ol className="mt-4 flex items-center gap-1 text-[11px]">
            {(
              [
                ["draft", "Draft"],
                ["terkirim", "Terkirim"],
                ["lunas", "Lunas"],
              ] as const
            ).map(([key, label]) => {
              const active =
                !isCancelled && STATUS_RANK[invoice.status] >= STATUS_RANK[key];
              return (
                <li
                  key={key}
                  className={cn(
                    "flex-1 rounded-md border px-2 py-1.5 text-center font-medium",
                    active
                      ? "border-[color:var(--bjork-accent)]/50 bg-[var(--blk-accent-fill)]/15 text-[color:var(--blk-accent-ink)]"
                      : "border-[color:var(--bjork-border)] text-[color:var(--bjork-text-faint)]",
                  )}
                >
                  {label}
                </li>
              );
            })}
          </ol>
          {isPaid ? (
            <p className="mt-3 text-[12px] text-[color:var(--bjork-text-muted)]">
              Lunas otomatis dari total pembayaran. Hapus pembayaran untuk
              kembali ke Terkirim.
            </p>
          ) : null}

          <FormError message={actionError} />

          {canManage && isDraft ? (
            <button
              type="button"
              className={`${buttonPrimary} mt-4 w-full`}
              onClick={() => {
                setActionError(null);
                setPending({ kind: "send" });
              }}
            >
              Kirim invoice
            </button>
          ) : null}

          {canDelete && !isCancelled && !isPaid ? (
            <button
              type="button"
              className={`${buttonDanger} mt-2 w-full`}
              onClick={() => {
                setActionError(null);
                setPending({ kind: "cancel" });
              }}
            >
              Batalkan invoice
            </button>
          ) : null}
        </Card>

        <Card>
          <h2 className="text-[13.5px] font-semibold">Ringkasan</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[color:var(--bjork-text-muted)]">Subtotal</dt>
              <dd className="text-[color:var(--bjork-text)]">
                {formatRupiah(invoice.subtotal)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[color:var(--bjork-text-muted)]">Diskon</dt>
              <dd className="text-[color:var(--bjork-text)]">
                {formatRupiah(invoice.discount_amount)}
              </dd>
            </div>
            {invoice.pph21_enabled ? (
              <div className="flex justify-between gap-3">
                <dt className="text-[color:var(--bjork-text-muted)]">
                  PPh 21 (2,5%)
                </dt>
                <dd className="text-[color:var(--bjork-text)]">
                  −{formatRupiah(invoice.pph21_amount)}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3 border-t border-[color:var(--bjork-border)] pt-2">
              <dt className="font-semibold text-[color:var(--bjork-text)]">
                Total
              </dt>
              <dd className="font-semibold text-[color:var(--bjork-text)]">
                {formatRupiah(invoice.total_amount)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[color:var(--bjork-text-muted)]">Dibayar</dt>
              <dd className="text-[color:var(--blk-success)]">
                {formatRupiah(invoice.paid_amount)}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-[color:var(--bjork-border)] pt-2">
              <dt className="font-semibold text-[color:var(--bjork-text)]">
                Sisa
              </dt>
              <dd
                className={cn(
                  "font-semibold",
                  remaining > 0
                    ? "text-[color:var(--blk-warning)]"
                    : "text-[color:var(--blk-success)]",
                )}
              >
                {formatRupiah(Math.max(remaining, 0))}
              </dd>
            </div>
          </dl>
          {remaining < 0 ? (
            <p className="mt-3 rounded-lg border border-[color:var(--blk-warning)]/30 bg-[var(--blk-warning-soft)] px-3 py-2 text-xs text-[color:var(--blk-warning)]">
              Pembayaran melebihi total invoice. Periksa kembali nominal yang
              dicatat.
            </p>
          ) : null}
        </Card>

        {canManage && isDraft ? (
          <Card>
            <h2 className="text-[13.5px] font-semibold">Pengaturan draft</h2>
            <form onSubmit={handleSettings} className="mt-4 space-y-4">
              <Field
                label="Diskon (Rp)"
                hint={
                  invoice.referral_code
                    ? `Dikunci oleh kode ${invoice.referral_code}. Lepas referral untuk mengubah diskon manual.`
                    : undefined
                }
              >
                <input
                  name="discount_amount"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  readOnly={Boolean(invoice.referral_code)}
                  className={cn(
                    inputClass,
                    invoice.referral_code && "opacity-70",
                  )}
                  defaultValue={formatRibuan(String(invoice.discount_amount))}
                  onChange={formatRupiahInput}
                />
              </Field>

              <Field label="Jatuh tempo">
                <input
                  name="due_at"
                  type="datetime-local"
                  className={inputClass}
                  defaultValue={toJakartaInput(invoice.due_at)}
                />
              </Field>

              <label className="flex items-start gap-2 text-[13px] text-[color:var(--bjork-text)]">
                <input
                  type="checkbox"
                  name="pph21_enabled"
                  defaultChecked={invoice.pph21_enabled}
                  className="mt-0.5 size-4 accent-[var(--bjork-accent)]"
                />
                <span>
                  Klien memotong PPh 21 (2,5%)
                  <span className="block text-[11px] text-[color:var(--bjork-text-muted)]">
                    Centang hanya untuk perusahaan/instansi. Total tagihan
                    dikurangi PPh.
                  </span>
                </span>
              </label>

              <Field label="Catatan">
                <textarea
                  name="notes"
                  rows={3}
                  maxLength={1000}
                  className={inputClass}
                  defaultValue={invoice.notes ?? ""}
                />
              </Field>

              <FormError message={settingsError} />

              <FormActions>
                <button
                  type="submit"
                  disabled={settingsBusy}
                  className={buttonPrimary}
                >
                  {settingsBusy ? "Menyimpan…" : "Simpan pengaturan"}
                </button>
              </FormActions>
            </form>

            <div className="mt-4 border-t border-[color:var(--bjork-border)] pt-4">
              <h3 className="text-[13px] font-semibold">Referral</h3>
              {invoice.referral_code ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] text-[color:var(--bjork-text)]">
                    Kode aktif:{" "}
                    <span className="font-mono font-semibold">
                      {invoice.referral_code}
                    </span>
                  </p>
                  <button
                    type="button"
                    className={buttonGhost}
                    onClick={() => setPending({ kind: "clear-referral" })}
                  >
                    Lepas referral
                  </button>
                </div>
              ) : referralCodes.length === 0 ? (
                <p className="mt-2 text-[13px] text-[color:var(--bjork-text-muted)]">
                  Belum ada kode referral aktif.
                </p>
              ) : (
                <form onSubmit={applyReferral} className="mt-2 space-y-3">
                  <Field
                    label="Kode referral"
                    hint="Diskon persen mengikuti subtotal terbaru. Diskon nominal tetap."
                  >
                    <select
                      className={inputClass}
                      value={referralCode}
                      onChange={(event) => setReferralCode(event.target.value)}
                      required
                    >
                      <option value="" disabled>
                        Pilih kode referral
                      </option>
                      {referralCodes.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <FormActions>
                    <button
                      type="submit"
                      className={buttonPrimary}
                      disabled={referralBusy}
                    >
                      {referralBusy ? "Memproses…" : "Terapkan referral"}
                    </button>
                  </FormActions>
                </form>
              )}
              <FormError message={referralError} />
            </div>
          </Card>
        ) : (
          <Card>
            <h2 className="text-[13.5px] font-semibold">Catatan invoice</h2>
            <p className="mt-2 whitespace-pre-line text-[13px] text-[color:var(--bjork-text-muted)]">
              {invoice.notes || "Tidak ada catatan."}
            </p>
            <p className="mt-2 text-[12px] text-[color:var(--bjork-text-muted)]">
              Jatuh tempo: {formatDateTime(invoice.due_at)}
            </p>
            {!isDraft && !isCancelled ? (
              <p className="mt-2 text-[12px] text-[color:var(--bjork-text-faint)]">
                Diskon dan jatuh tempo terkunci setelah invoice dikirim.
              </p>
            ) : null}
          </Card>
        )}

        {canDelete ? (
          <Card>
            <h2 className="text-[13.5px] font-semibold">Zona berbahaya</h2>
            <p className="mt-1 text-[12px] text-[color:var(--bjork-text-muted)]">
              Invoice dengan pembayaran tidak bisa dihapus sebelum pembayarannya
              dihapus.
            </p>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setPending({ kind: "delete-invoice" });
              }}
              className={`${buttonDanger} mt-4`}
            >
              Hapus invoice
            </button>
          </Card>
        ) : null}
      </div>

      <ConfirmDialog
        open={pending !== null}
        title={pendingCopy?.title ?? ""}
        description={pendingCopy?.description}
        confirmLabel={pendingCopy?.confirmLabel}
        confirmMode={
          pending?.kind === "delete-invoice" ||
          pending?.kind === "delete-item" ||
          pending?.kind === "delete-payment"
            ? "hold"
            : "click"
        }
        tone={pendingCopy?.tone}
        busy={actionBusy}
        onClose={() => {
          if (actionBusy) return;
          setPending(null);
          setActionError(null);
        }}
        onConfirm={runPending}
      >
        {actionError ? (
          <p
            role="alert"
            className="rounded-lg border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-3 py-2 text-[12px] text-[color:var(--blk-error)]"
          >
            {actionError}
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
