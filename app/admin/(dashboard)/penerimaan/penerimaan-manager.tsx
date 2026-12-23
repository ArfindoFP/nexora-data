"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  buttonGhost,
  buttonPrimary,
  buttonSmall,
  Field,
  FormActions,
  FormError,
  formatRupiahInput,
  inputClass,
} from "@/components/admin/form-controls";
import { Card } from "@/components/admin/ui";
import { apiRequest } from "@/lib/admin/client-api";
import { equipmentFromFormData } from "@/lib/admin/equipment";
import { emptyToNull, textValue } from "@/lib/admin/form-utils";
import {
  deviceTypeLabels,
  fromJakartaInput,
  parseRibuan,
} from "@/lib/admin/format";
import type {
  Customer,
  CustomerOption,
  Device,
  DeviceType,
  Order,
  ReferralOption,
} from "@/lib/admin/types";
import { cn } from "@/lib/cn";

import { EquipmentField } from "../order/equipment-field";

const DEVICE_TYPES = Object.keys(deviceTypeLabels) as DeviceType[];

function StepTitle({ step, title }: { step: number; title: string }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--bjork-text)]">
      <span className="grid size-6 place-items-center rounded-full bg-[var(--blk-accent-fill)] font-mono text-[11px] text-[color:var(--blk-accent-fill-ink)]">
        {step}
      </span>
      {title}
    </h2>
  );
}

export function PenerimaanManager({
  referrals,
}: {
  referrals: ReferralOption[];
}) {
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [deviceId, setDeviceId] = useState("");
  const [search, setSearch] = useState("");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showNewDevice, setShowNewDevice] = useState(false);
  const [ticket, setTicket] = useState<Order | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const customerId = customer?.id ?? "";
  const device = devices.find((item) => item.id === deviceId) ?? null;

  useEffect(() => {
    const term = search.trim();
    if (!term) return;
    let active = true;
    const timer = setTimeout(() => {
      void apiRequest<{ items: CustomerOption[] }>(
        `/api/admin/customers?limit=6&search=${encodeURIComponent(term)}`,
      ).then((result) => {
        if (!active) return;
        setSearching(false);
        if (result.ok) {
          setCustomerOptions(result.data.items);
        } else {
          setCustomerOptions([]);
          setOptionsError(result.message);
        }
      });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!customerId) return;
    let active = true;
    void apiRequest<{ items: Device[] }>(
      `/api/admin/devices?customer_id=${customerId}&limit=100`,
    ).then((result) => {
      if (!active) return;
      setDevicesLoading(false);
      if (result.ok) {
        setDevices(result.data.items);
      } else {
        setDevices([]);
        setOptionsError(result.message);
      }
    });
    return () => {
      active = false;
    };
  }, [customerId]);

  const customerDevices = useMemo(
    () => devices.filter((item) => item.customer_id === customerId),
    [devices, customerId],
  );

  function selectCustomer(item: CustomerOption | null) {
    setCustomer(item);
    setDeviceId("");
    setDevices([]);
    setDevicesLoading(Boolean(item));
    setSearch("");
    setCustomerOptions([]);
    setSearching(false);
    setOptionsError(null);
    setShowNewCustomer(false);
    setShowNewDevice(false);
    setError(null);
  }

  function handleSearchChange(value: string) {
    setSearch(value);
    if (!value.trim()) {
      setCustomerOptions([]);
      setSearching(false);
      setOptionsError(null);
      return;
    }
    setSearching(true);
    setOptionsError(null);
  }

  async function handleCreateCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError(null);

    const result = await apiRequest<Customer>("/api/admin/customers", {
      method: "POST",
      body: JSON.stringify({
        full_name: textValue(form.get("full_name")),
        phone: textValue(form.get("phone")),
      }),
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setCustomer(result.data);
    setDeviceId("");
    setDevices([]);
    setDevicesLoading(true);
    setSearch("");
    setCustomerOptions([]);
    setSearching(false);
    setOptionsError(null);
    setShowNewCustomer(false);
    setShowNewDevice(true);
    formEl.reset();
  }

  async function handleCreateDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError(null);

    const result = await apiRequest<Device>("/api/admin/devices", {
      method: "POST",
      body: JSON.stringify({
        customer_id: customerId,
        device_type: textValue(form.get("device_type")),
        brand: textValue(form.get("brand")),
        model: textValue(form.get("model")),
        serial_number: emptyToNull(form.get("serial_number")),
      }),
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setDevices((prev) => [...prev, result.data]);
    setDeviceId(result.data.id);
    setShowNewDevice(false);
    formEl.reset();
  }

  async function handleSubmitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);

    const result = await apiRequest<Order>("/api/admin/orders", {
      method: "POST",
      body: JSON.stringify({
        customer_id: customerId,
        device_id: deviceId,
        complaint: textValue(form.get("complaint")),
        estimated_finish_at: fromJakartaInput(
          textValue(form.get("estimated_finish_at")),
        ),
        total_amount: parseRibuan(textValue(form.get("total_amount"))),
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
        ),
      }),
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setTicket(result.data);
  }

  function resetIntake() {
    setTicket(null);
    setCustomer(null);
    setCustomerOptions([]);
    setSearching(false);
    setOptionsError(null);
    setDevices([]);
    setDevicesLoading(false);
    setDeviceId("");
    setSearch("");
    setShowNewCustomer(false);
    setShowNewDevice(false);
    setError(null);
    setFormKey((value) => value + 1);
  }

  if (ticket) {
    return (
      <Card className="mx-auto mt-6 max-w-xl text-center">
        <p className="text-[10.5px] uppercase tracking-[0.16em] text-[color:var(--bjork-text-soft)]">
          Tiket penerimaan
        </p>
        <p className="mt-2 select-all font-mono text-3xl font-bold tracking-[0.08em] text-[color:var(--bjork-text)] sm:text-4xl">
          {ticket.ticket_number}
        </p>
        <p className="mt-3 text-[13px] text-[color:var(--bjork-text-muted)]">
          Sampaikan nomor ini ke pelanggan. Status servis bisa dicek di halaman
          Cek Status.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            href={`/admin/nota/${ticket.id}`}
            target="_blank"
            rel="noreferrer"
            className={buttonPrimary}
          >
            Cetak nota
          </Link>
          <button type="button" className={buttonGhost} onClick={resetIntake}>
            Terima unit lagi
          </button>
          <Link href={`/admin/order/${ticket.id}`} className={buttonGhost}>
            Buka detail order
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-4">
      <Card>
        <StepTitle step={1} title="Pelanggan" />

        {customer ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[color:var(--bjork-text)]">
                {customer.full_name}
              </p>
              <p className="text-[12px] text-[color:var(--bjork-text-muted)]">
                {customer.phone}
              </p>
            </div>
            <button
              type="button"
              className={buttonSmall}
              onClick={() => selectCustomer(null)}
            >
              Ganti
            </button>
          </div>
        ) : (
          <>
            <div className="mt-3">
              <Field label="Cari pelanggan" hint="Nama atau nomor HP.">
                <input
                  value={search}
                  onChange={(event) => handleSearchChange(event.target.value)}
                  placeholder="Contoh: Budi atau 0812"
                  className={inputClass}
                  autoComplete="off"
                />
              </Field>
            </div>

            {searching ? (
              <p className="mt-2 text-[12px] text-[color:var(--bjork-text-muted)]">
                Mencari…
              </p>
            ) : optionsError ? (
              <p className="mt-2 text-[12px] text-[color:var(--blk-error)]">
                {optionsError}
              </p>
            ) : !search.trim() ? null : customerOptions.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1">
                {customerOptions.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => selectCustomer(item)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-[color:var(--bjork-border)] px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bjork-surface-hover)]"
                    >
                      <span className="truncate text-[color:var(--bjork-text)]">
                        {item.full_name}
                      </span>
                      <span className="shrink-0 font-mono text-[12px] text-[color:var(--bjork-text-muted)]">
                        {item.phone}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-[color:var(--bjork-text-muted)]">
                Belum terdaftar. Tambahkan sebagai pelanggan baru.
              </p>
            )}

            <button
              type="button"
              className={cn(buttonGhost, "mt-3")}
              onClick={() => setShowNewCustomer((value) => !value)}
            >
              {showNewCustomer ? "Batal tambah pelanggan" : "+ Pelanggan baru"}
            </button>

            {showNewCustomer ? (
              <form
                onSubmit={handleCreateCustomer}
                className="mt-3 flex flex-col gap-3 rounded-lg border border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] p-3"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Nama lengkap">
                    <input
                      name="full_name"
                      required
                      minLength={2}
                      maxLength={120}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Nomor HP">
                    <input
                      name="phone"
                      required
                      inputMode="tel"
                      maxLength={20}
                      placeholder="0812xxxxxxx"
                      className={inputClass}
                    />
                  </Field>
                </div>
                <FormError message={error} />
                <FormActions>
                  <button type="submit" className={buttonPrimary} disabled={busy}>
                    {busy ? "Menyimpan..." : "Simpan pelanggan"}
                  </button>
                </FormActions>
              </form>
            ) : null}
          </>
        )}
      </Card>

      {customer ? (
        <Card>
          <StepTitle step={2} title="Perangkat" />

          {optionsError && !devicesLoading ? (
            <p className="mt-2 text-[12px] text-[color:var(--blk-error)]">
              {optionsError}
            </p>
          ) : null}

          {devicesLoading ? (
            <p className="mt-2 text-[12px] text-[color:var(--bjork-text-muted)]">
              Memuat perangkat…
            </p>
          ) : customerDevices.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1">
              {customerDevices.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDeviceId(item.id);
                      setError(null);
                    }}
                    aria-pressed={item.id === deviceId}
                    className={cn(
                      "flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                      item.id === deviceId
                        ? "border-[color:var(--bjork-accent)] bg-[var(--bjork-surface-hover)] text-[color:var(--bjork-text)]"
                        : "border-[color:var(--bjork-border)] text-[color:var(--bjork-text-medium)] hover:bg-[var(--bjork-surface-hover)]",
                    )}
                  >
                    <span>
                      {deviceTypeLabels[item.device_type]} {item.brand}{" "}
                      {item.model}
                    </span>
                    {item.serial_number ? (
                      <span className="font-mono text-[11px] text-[color:var(--bjork-text-muted)]">
                        {item.serial_number}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[12px] text-[color:var(--bjork-text-muted)]">
              Pelanggan ini belum punya perangkat terdaftar.
            </p>
          )}

          <button
            type="button"
            className={cn(buttonGhost, "mt-3")}
            onClick={() => {
              setShowNewDevice((value) => !value);
              setError(null);
            }}
          >
            {showNewDevice ? "Batal tambah perangkat" : "+ Perangkat baru"}
          </button>

          {showNewDevice ? (
            <form
              onSubmit={handleCreateDevice}
              className="mt-3 flex flex-col gap-3 rounded-lg border border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] p-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Jenis">
                  <select name="device_type" className={inputClass} required>
                    {DEVICE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {deviceTypeLabels[type]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Merek">
                  <input
                    name="brand"
                    required
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
                <Field label="Model">
                  <input name="model" maxLength={120} className={inputClass} />
                </Field>
                <Field label="Nomor seri (opsional)">
                  <input
                    name="serial_number"
                    maxLength={120}
                    className={inputClass}
                  />
                </Field>
              </div>
              <FormError message={error} />
              <FormActions>
                <button type="submit" className={buttonPrimary} disabled={busy}>
                  {busy ? "Menyimpan..." : "Simpan perangkat"}
                </button>
              </FormActions>
            </form>
          ) : null}
        </Card>
      ) : null}

      {device ? (
        <Card>
          <form key={formKey} onSubmit={handleSubmitOrder} className="flex flex-col gap-4">
            <StepTitle step={3} title="Keluhan & serah terima" />

            <Field label="Keluhan">
              <textarea
                name="complaint"
                rows={3}
                required
                minLength={3}
                maxLength={2000}
                placeholder="Contoh: layar berkedip dan baterai cepat habis."
                className={inputClass}
              />
            </Field>

            <Field label="Tindakan (opsional)" hint="Rencana perbaikan yang akan dikerjakan.">
              <textarea
                name="action_plan"
                rows={2}
                maxLength={2000}
                placeholder="Contoh: ganti LCD dan cek konektor."
                className={inputClass}
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Password perangkat (opsional)"
                hint="Disimpan untuk staf. Di post channel hanya tampil sebagai penanda."
              >
                <input
                  name="device_password"
                  maxLength={200}
                  autoComplete="off"
                  className={inputClass}
                />
              </Field>
              <Field label="Jadwal pengambilan (opsional)">
                <input
                  name="pickup_scheduled_at"
                  type="datetime-local"
                  className={inputClass}
                />
              </Field>
            </div>

            <Field label="Catatan pelanggan (opsional)">
              <textarea
                name="customer_note"
                rows={2}
                maxLength={2000}
                placeholder="Contoh: titip sampai Sabtu."
                className={inputClass}
              />
            </Field>

            {referrals.length > 0 ? (
              <Field label="Kode referral (opsional)">
                <select name="referral_code_id" className={inputClass} defaultValue="">
                  <option value="">Tanpa referral</option>
                  {referrals.map((referral) => (
                    <option key={referral.id} value={referral.id}>
                      {referral.code}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}

            <EquipmentField initial={[]} />

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Estimasi selesai (opsional)">
                <input
                  name="estimated_finish_at"
                  type="datetime-local"
                  className={inputClass}
                />
              </Field>
              <Field label="Estimasi biaya (Rp)">
                <input
                  name="total_amount"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  defaultValue=""
                  placeholder="Contoh: 250.000"
                  className={inputClass}
                  onChange={formatRupiahInput}
                />
              </Field>
            </div>

            <FormError message={error} />

            <FormActions>
              <button type="submit" className={buttonPrimary} disabled={busy}>
                {busy ? "Membuat tiket..." : "Buat tiket servis"}
              </button>
            </FormActions>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
