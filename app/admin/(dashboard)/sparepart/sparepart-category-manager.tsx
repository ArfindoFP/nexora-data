"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonPrimary,
  buttonSmall,
  buttonSmallDanger,
  Field,
  FormActions,
  FormError,
  inputClass,
} from "@/components/admin/form-controls";
import { Card, EmptyState } from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import type { SparepartCategory } from "@/lib/admin/types";

export function SparepartCategoryManager({
  categories,
  canDelete,
}: {
  categories: SparepartCategory[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<SparepartCategory | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreating(true);
    const result = await apiRequest<SparepartCategory>(
      "/api/admin/spareparts/categories",
      {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), code: code.trim() }),
      },
    );
    setCreating(false);
    if (!result.ok) {
      setCreateError(result.message);
      return;
    }
    setName("");
    setCode("");
    toast.success(`Kategori "${result.data.name}" ditambahkan.`);
    router.refresh();
  }

  function startEdit(category: SparepartCategory) {
    setEditingId(category.id);
    setEditName(category.name);
    setEditCode(category.code);
    setEditError(null);
  }

  async function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) return;
    setEditError(null);
    setSavingEdit(true);
    const result = await apiRequest<SparepartCategory>(
      `/api/admin/spareparts/categories/${editingId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ name: editName.trim(), code: editCode.trim() }),
      },
    );
    setSavingEdit(false);
    if (!result.ok) {
      setEditError(result.message);
      return;
    }
    setEditingId(null);
    toast.success(`Kategori "${result.data.name}" diperbarui.`);
    router.refresh();
  }

  async function handleDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/spareparts/categories/${pendingDelete.id}`,
      { method: "DELETE" },
    );
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }
    const deletedName = pendingDelete.name;
    setPendingDelete(null);
    toast.success(`Kategori "${deletedName}" dihapus.`);
    router.refresh();
  }

  return (
    <Card>
      <div className="mb-4">
        <h2 className="font-display text-lg font-bold text-[color:var(--bjork-text)]">
          Kelola kategori
        </h2>
        <p className="text-xs text-[color:var(--bjork-text-muted)]">
          Kategori wajib dipilih saat menambah sparepart. Kode dipakai sebagai
          awalan SKU otomatis (NXD-KODE-0001); mengubah kategori tidak mengubah
          SKU sparepart yang sudah ada.
        </p>
      </div>

      <form onSubmit={handleCreate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <Field label="Nama kategori">
            <input
              className={inputClass}
              required
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Kamera"
            />
          </Field>
          <Field label="Kode SKU" hint="2–6 huruf kapital.">
            <input
              className={inputClass}
              required
              maxLength={6}
              pattern="[A-Za-z]{2,6}"
              title="2–6 huruf kapital"
              autoComplete="off"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="KAM"
            />
          </Field>
        </div>
        <FormError message={createError} />
        <FormActions>
          <button type="submit" disabled={creating} className={buttonPrimary}>
            {creating ? "Menambah…" : "Tambah kategori"}
          </button>
        </FormActions>
      </form>

      <div className="mt-5">
        {categories.length === 0 ? (
          <EmptyState
            title="Belum ada kategori"
            description="Tambahkan minimal satu kategori agar sparepart bisa disimpan."
          />
        ) : (
          <ul className="divide-y divide-[color:var(--bjork-border)] rounded-xl border border-[color:var(--bjork-border)]">
            {categories.map((category) => (
              <li
                key={category.id}
                className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingId === category.id ? (
                  <form
                    onSubmit={handleEdit}
                    className="flex w-full flex-col gap-2"
                  >
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
                      <input
                        aria-label="Nama kategori"
                        className={inputClass}
                        required
                        maxLength={80}
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                      />
                      <input
                        aria-label="Kode SKU kategori"
                        className={inputClass}
                        required
                        maxLength={6}
                        pattern="[A-Za-z]{2,6}"
                        title="2–6 huruf kapital"
                        autoComplete="off"
                        value={editCode}
                        onChange={(event) =>
                          setEditCode(event.target.value.toUpperCase())
                        }
                      />
                    </div>
                    <FormError message={editError} />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className={buttonSmall}
                      >
                        {savingEdit ? "Menyimpan…" : "Simpan"}
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        className={buttonSmall}
                        onClick={() => setEditingId(null)}
                      >
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="font-medium text-[color:var(--bjork-text)]">
                        {category.name}
                      </p>
                      <p className="font-mono text-[11px] text-[color:var(--bjork-text-muted)]">
                        Kode SKU: {category.code}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        className={buttonSmall}
                        onClick={() => startEdit(category)}
                      >
                        Ubah
                      </button>
                      {canDelete ? (
                        <button
                          type="button"
                          className={buttonSmallDanger}
                          onClick={() => setPendingDelete(category)}
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus kategori?"
        description={
          pendingDelete
            ? `Kategori "${pendingDelete.name}" akan dihapus. Kategori yang masih dipakai sparepart tidak bisa dihapus.`
            : undefined
        }
        confirmLabel="Hapus kategori"
        tone="danger"
        busy={deleting}
        onConfirm={handleDelete}
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />
    </Card>
  );
}
