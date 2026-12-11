"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type ReactNode } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  Field,
  FormActions,
  FormError,
  buttonPrimary,
  buttonSmall,
  buttonSmallDanger,
  buttonSmallSuccess,
  inputClass,
} from "@/components/admin/form-controls";
import { useToast } from "@/components/admin/toast";
import { Badge, Card, EmptyState } from "@/components/admin/ui";
import { validateAttachment } from "@/lib/admin/attachments";
import { apiRequest } from "@/lib/admin/client-api";
import { cn } from "@/lib/cn";
import { staticHero } from "@/lib/site-content";
import type {
  GalleryItemRow,
  ServiceOfferingRow,
  SiteHeroRow,
} from "@/lib/site-content";

type Tab = "hero" | "layanan" | "galeri";

type UploadResult = { url: string } | { error: string };

async function uploadImage(file: File): Promise<UploadResult> {
  const invalid = validateAttachment(file);
  if (invalid) return { error: invalid };

  const body = new FormData();
  body.append("file", file);

  try {
    const response = await fetch("/api/admin/content/upload", {
      method: "POST",
      body,
    });
    const payload = (await response.json().catch(() => null)) as
      | { data?: { url?: string }; error?: { message?: string } }
      | null;

    if (!response.ok || !payload?.data?.url) {
      return { error: payload?.error?.message ?? "Gagal mengunggah foto." };
    }

    return { url: payload.data.url };
  } catch {
    return { error: "Gagal menghubungi server. Coba lagi." };
  }
}

/** Tombol unggah + pratinjau kecil. Alt diisi terpisah oleh form pemiliknya. */
function ImagePicker({
  label,
  url,
  onChange,
  disabled,
}: {
  label: string;
  url: string;
  onChange: (url: string) => void;
  disabled: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setBusy(true);
    setError(null);
    const result = await uploadImage(file);
    setBusy(false);

    if ("error" in result) setError(result.error);
    else onChange(result.url);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
        {label}
      </span>
      <div className="flex items-center gap-2">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- pratinjau admin, bukan gambar halaman publik
          <img
            src={url}
            alt=""
            className="size-14 rounded-md border border-[color:var(--bjork-border)] object-cover"
          />
        ) : (
          <span className="grid size-14 place-items-center rounded-md border border-dashed border-[color:var(--bjork-border-strong)] text-[10px] text-[color:var(--bjork-text-soft)]">
            Kosong
          </span>
        )}
        <label
          className={cn(
            buttonSmall,
            "cursor-pointer",
            (busy || disabled) && "pointer-events-none opacity-50",
          )}
        >
          {busy ? "Mengunggah…" : url ? "Ganti" : "Unggah"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFile}
            disabled={busy || disabled}
            className="sr-only"
          />
        </label>
      </div>
      <FormError message={error} />
    </div>
  );
}

function optionalText(value: string): string | null {
  const text = value.trim();
  return text === "" ? null : text;
}

function sortOrder(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
}

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------

type HeroDraft = {
  eyebrow: string;
  title: string;
  subtitle: string;
  badge1: string;
  badge2: string;
  badge3: string;
  imageUrl: string;
  imageAlt: string;
};

function makeHeroDraft(row: SiteHeroRow | null): HeroDraft {
  return {
    eyebrow: row?.eyebrow ?? staticHero.eyebrow,
    title: row?.title ?? staticHero.title,
    subtitle: row?.subtitle ?? staticHero.subtitle,
    badge1: row?.badge_1 ?? staticHero.badges[0] ?? "",
    badge2: row?.badge_2 ?? staticHero.badges[1] ?? "",
    badge3: row?.badge_3 ?? staticHero.badges[2] ?? "",
    imageUrl: row?.image_url ?? staticHero.imageUrl,
    imageAlt: row?.image_alt ?? staticHero.imageAlt,
  };
}

function HeroPanel({
  hero,
  canManage,
}: {
  hero: SiteHeroRow | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<HeroDraft>(() => makeHeroDraft(hero));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function set<K extends keyof HeroDraft>(key: K, value: HeroDraft[K]) {
    setSaved(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  const complete = Boolean(
    draft.eyebrow.trim() &&
      draft.title.trim() &&
      draft.subtitle.trim() &&
      draft.imageUrl &&
      draft.imageAlt.trim(),
  );

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);

    const result = await apiRequest<SiteHeroRow>("/api/admin/content/hero", {
      method: "PATCH",
      body: JSON.stringify({
        eyebrow: draft.eyebrow.trim(),
        title: draft.title.trim(),
        subtitle: draft.subtitle.trim(),
        badge_1: optionalText(draft.badge1),
        badge_2: optionalText(draft.badge2),
        badge_3: optionalText(draft.badge3),
        image_url: draft.imageUrl,
        image_alt: draft.imageAlt.trim(),
      }),
    });

    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <Card>
      <h2 className="text-[13.5px] font-semibold">Hero beranda</h2>
      <p className="mt-0.5 text-[12px] text-[color:var(--bjork-text-muted)]">
        Teks utama yang pertama dilihat pengunjung. Kosongkan badge bila tidak
        dipakai.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Eyebrow" hint="Baris kecil di atas judul.">
          <input
            className={inputClass}
            value={draft.eyebrow}
            maxLength={80}
            onChange={(event) => set("eyebrow", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <Field label="Judul">
          <input
            className={inputClass}
            value={draft.title}
            maxLength={90}
            onChange={(event) => set("title", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <Field label="Subjudul" className="sm:col-span-2">
          <textarea
            className={inputClass}
            rows={3}
            value={draft.subtitle}
            maxLength={300}
            onChange={(event) => set("subtitle", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <Field label="Badge 1">
          <input
            className={inputClass}
            value={draft.badge1}
            maxLength={60}
            onChange={(event) => set("badge1", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <Field label="Badge 2">
          <input
            className={inputClass}
            value={draft.badge2}
            maxLength={60}
            onChange={(event) => set("badge2", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <Field label="Badge 3">
          <input
            className={inputClass}
            value={draft.badge3}
            maxLength={60}
            onChange={(event) => set("badge3", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <Field label="Teks alt foto" hint="Wajib, untuk pembaca layar.">
          <input
            className={inputClass}
            value={draft.imageAlt}
            maxLength={160}
            onChange={(event) => set("imageAlt", event.target.value)}
            disabled={!canManage || busy}
          />
        </Field>
        <div className="sm:col-span-2">
          <ImagePicker
            label="Foto hero"
            url={draft.imageUrl}
            onChange={(url) => set("imageUrl", url)}
            disabled={!canManage || busy}
          />
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <FormError message={error} />
        {saved ? (
          <p role="status" className="text-xs text-[color:var(--blk-success)]">
            Hero tersimpan.
          </p>
        ) : null}
      </div>

      {canManage ? (
        <FormActions>
          <button
            type="button"
            className={buttonPrimary}
            onClick={save}
            disabled={busy || !complete}
          >
            {busy ? "Menyimpan…" : "Simpan hero"}
          </button>
        </FormActions>
      ) : null}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Layanan
// ---------------------------------------------------------------------------

type ServiceKind = ServiceOfferingRow["kind"];

const kindLabels: Record<ServiceKind, string> = {
  tambahan: "Layanan tambahan",
  detail: "Layanan utama",
};

type ServiceDraft = {
  key: string;
  id: string | null;
  kind: ServiceKind;
  slug: string;
  title: string;
  description: string;
  href: string;
  slugTouched: boolean;
  hrefTouched: boolean;
  imageUrl: string;
  imageAlt: string;
  sortOrder: string;
  isActive: boolean;
};

function makeServiceDraft(row: ServiceOfferingRow): ServiceDraft {
  return {
    key: row.id,
    id: row.id,
    kind: row.kind,
    slug: row.slug,
    title: row.title,
    description: row.description ?? "",
    href: row.href ?? "",
    slugTouched: false,
    hrefTouched: false,
    imageUrl: row.image_url ?? "",
    imageAlt: row.image_alt ?? "",
    sortOrder: String(row.sort_order ?? 0),
    isActive: row.is_active,
  };
}

function blankServiceDraft(): ServiceDraft {
  return {
    key: `baru-${crypto.randomUUID()}`,
    id: null,
    kind: "tambahan",
    slug: "",
    title: "",
    description: "",
    href: "",
    slugTouched: false,
    hrefTouched: false,
    imageUrl: "",
    imageAlt: "",
    sortOrder: "0",
    isActive: true,
  };
}

function serviceComplete(draft: ServiceDraft): boolean {
  if (!draft.slug.trim() || !draft.title.trim()) return false;
  if (draft.kind === "detail") {
    return Boolean(draft.imageUrl && draft.imageAlt.trim());
  }
  if (!draft.href.trim()) return false;
  return draft.imageUrl === "" || Boolean(draft.imageAlt.trim());
}

function servicePayload(draft: ServiceDraft) {
  return {
    kind: draft.kind,
    slug: draft.slug.trim(),
    title: draft.title.trim(),
    description: optionalText(draft.description),
    href: optionalText(draft.href),
    image_url: optionalText(draft.imageUrl),
    image_alt: optionalText(draft.imageAlt),
    sort_order: sortOrder(draft.sortOrder),
    is_active: draft.isActive,
  };
}

function ServicesPanel({
  services,
  canManage,
  canDelete,
}: {
  services: ServiceOfferingRow[];
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [drafts, setDrafts] = useState<ServiceDraft[]>(() =>
    services.map(makeServiceDraft),
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ServiceDraft | null>(null);

  function update(key: string, patch: Partial<ServiceDraft>) {
    setDrafts((prev) =>
      prev.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
  }

  async function save(draft: ServiceDraft) {
    setBusyKey(draft.key);
    setError(null);

    const body = JSON.stringify(servicePayload(draft));
    const result = draft.id
      ? await apiRequest<ServiceOfferingRow>(
          `/api/admin/content/services/${draft.id}`,
          { method: "PATCH", body },
        )
      : await apiRequest<ServiceOfferingRow>("/api/admin/content/services", {
          method: "POST",
          body,
        });

    setBusyKey(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setDrafts((prev) =>
      prev.map((item) =>
        item.key === draft.key ? makeServiceDraft(result.data) : item,
      ),
    );
    router.refresh();
    toast.success(draft.id ? "Layanan disimpan." : "Layanan ditambahkan.");
  }

  async function remove(draft: ServiceDraft) {
    if (!draft.id) {
      setDrafts((prev) => prev.filter((item) => item.key !== draft.key));
      setPendingDelete(null);
      return;
    }

    setBusyKey(draft.key);
    setError(null);
    const result = await apiRequest<{ id: string }>(
      `/api/admin/content/services/${draft.id}`,
      { method: "DELETE" },
    );
    setBusyKey(null);
    setPendingDelete(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setDrafts((prev) => prev.filter((item) => item.key !== draft.key));
    router.refresh();
    toast.success("Layanan dihapus.");
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[13.5px] font-semibold">Layanan</h2>
          <p className="mt-0.5 text-[12px] text-[color:var(--bjork-text-muted)]">
            Layanan utama dan layanan tambahan di beranda dan halaman /layanan.
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            className={buttonSmallSuccess}
            onClick={() => setDrafts((prev) => [...prev, blankServiceDraft()])}
          >
            + Tambah baris
          </button>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        {drafts.length === 0 ? (
          <EmptyState
            title="Belum ada baris layanan"
            description="Situs publik memakai data contoh sampai baris pertama disimpan."
          />
        ) : (
          drafts.map((draft) => (
            <ServiceRow
              key={draft.key}
              draft={draft}
              disabled={!canManage || busyKey === draft.key}
              canDelete={canDelete}
              onChange={(patch) => update(draft.key, patch)}
              onSave={() => save(draft)}
              onDelete={() => setPendingDelete(draft)}
            />
          ))
        )}
      </div>

      <div className="mt-3">
        <FormError message={error} />
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus baris layanan?"
        description="Foto yang hanya dipakai baris ini ikut dihapus dari Storage."
        confirmLabel="Hapus"
        confirmMode="hold"
        tone="danger"
        busy={busyKey !== null}
        onConfirm={() => pendingDelete && remove(pendingDelete)}
        onClose={() => {
          if (busyKey === null) setPendingDelete(null);
        }}
      />
    </Card>
  );
}

function ServiceRow({
  draft,
  disabled,
  canDelete,
  onChange,
  onSave,
  onDelete,
}: {
  draft: ServiceDraft;
  disabled: boolean;
  canDelete: boolean;
  onChange: (patch: Partial<ServiceDraft>) => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-lg border border-[color:var(--bjork-border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={draft.kind === "detail" ? "blue" : "neutral"}>
          {kindLabels[draft.kind]}
        </Badge>
        {draft.isActive ? null : <Badge tone="amber">Nonaktif</Badge>}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Jenis">
          <select
            className={inputClass}
            value={draft.kind}
            onChange={(event) =>
              onChange({ kind: event.target.value as ServiceKind })
            }
            disabled={disabled}
          >
            {(Object.keys(kindLabels) as ServiceKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {kindLabels[kind]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Slug" hint="Layanan utama: hp, laptop, pc, atau printer. Layanan tambahan: bebas.">
          <input
            className={inputClass}
            value={draft.slug}
            maxLength={40}
            onChange={(event) => {
              const slug = event.target.value;
              const patch: Partial<ServiceDraft> = { slug, slugTouched: true };
              if (draft.kind === "tambahan" && !draft.hrefTouched) {
                patch.href = `/layanan#${slug.trim()}`;
              }
              onChange(patch);
            }}
            disabled={disabled}
          />
        </Field>
        <Field label="Judul" hint="Slug dan tautan terisi otomatis saat judul ditulis.">
          <input
            className={inputClass}
            value={draft.title}
            maxLength={80}
            onChange={(event) => {
              const title = event.target.value;
              const patch: Partial<ServiceDraft> = { title };
              const slugified = title
                .toLowerCase()
                .trim()
                .replace(/[^a-z0-9\s-]/g, "")
                .replace(/\s+/g, "-")
                .replace(/-+/g, "-")
                .replace(/^-|-$/g, "");
              if (!draft.slugTouched && slugified) {
                patch.slug = slugified;
                if (draft.kind === "tambahan" && !draft.hrefTouched) {
                  patch.href = `/layanan#${slugified}`;
                }
              }
              onChange(patch);
            }}
            disabled={disabled}
          />
        </Field>
        <Field label="Tautan" hint="Path lokal (/layanan#hp) atau https://.">
          <input
            className={inputClass}
            value={draft.href}
            maxLength={200}
            onChange={(event) => onChange({ href: event.target.value, hrefTouched: true })}
            disabled={disabled}
          />
        </Field>
        <Field label="Deskripsi" className="sm:col-span-2">
          <textarea
            className={inputClass}
            rows={2}
            value={draft.description}
            maxLength={300}
            onChange={(event) => onChange({ description: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Teks alt foto">
          <input
            className={inputClass}
            value={draft.imageAlt}
            maxLength={160}
            onChange={(event) => onChange({ imageAlt: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Urutan">
          <input
            type="number"
            min={0}
            max={9999}
            className={inputClass}
            value={draft.sortOrder}
            onChange={(event) => onChange({ sortOrder: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <div className="sm:col-span-2">
          <ImagePicker
            label="Foto (wajib untuk layanan utama)"
            url={draft.imageUrl}
            onChange={(url) => onChange({ imageUrl: url })}
            disabled={disabled}
          />
        </div>
        <label className="flex items-center gap-2 text-[12.5px] text-[color:var(--bjork-text)]">
          <input
            type="checkbox"
            checked={draft.isActive}
            onChange={(event) => onChange({ isActive: event.target.checked })}
            disabled={disabled}
          />
          Tampilkan di situs
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonSmall}
          onClick={onSave}
          disabled={disabled || !serviceComplete(draft)}
        >
          {disabled ? "Memproses…" : "Simpan"}
        </button>
        {canDelete ? (
          <button
            type="button"
            className={buttonSmallDanger}
            onClick={onDelete}
            disabled={disabled}
          >
            Hapus
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Galeri
// ---------------------------------------------------------------------------

type GalleryDraft = {
  key: string;
  id: string | null;
  device: GalleryItemRow["device"];
  deviceModel: string;
  title: string;
  complaint: string;
  solution: string;
  duration: string;
  beforeUrl: string;
  beforeAlt: string;
  afterUrl: string;
  afterAlt: string;
  sortOrder: string;
  isActive: boolean;
};

const deviceLabels: Record<GalleryItemRow["device"], string> = {
  hp: "HP",
  laptop: "Laptop",
  pc: "PC",
  printer: "Printer",
};

function makeGalleryDraft(row: GalleryItemRow): GalleryDraft {
  return {
    key: row.id,
    id: row.id,
    device: row.device,
    deviceModel: row.device_model,
    title: row.title,
    complaint: row.complaint,
    solution: row.solution,
    duration: row.duration,
    beforeUrl: row.before_url,
    beforeAlt: row.before_alt,
    afterUrl: row.after_url,
    afterAlt: row.after_alt,
    sortOrder: String(row.sort_order ?? 0),
    isActive: row.is_active,
  };
}

function blankGalleryDraft(): GalleryDraft {
  return {
    key: `baru-${crypto.randomUUID()}`,
    id: null,
    device: "hp",
    deviceModel: "",
    title: "",
    complaint: "",
    solution: "",
    duration: "",
    beforeUrl: "",
    beforeAlt: "",
    afterUrl: "",
    afterAlt: "",
    sortOrder: "0",
    isActive: true,
  };
}

function galleryComplete(draft: GalleryDraft): boolean {
  return Boolean(
    draft.deviceModel.trim() &&
      draft.title.trim() &&
      draft.complaint.trim() &&
      draft.solution.trim() &&
      draft.duration.trim() &&
      draft.beforeUrl &&
      draft.beforeAlt.trim() &&
      draft.afterUrl &&
      draft.afterAlt.trim(),
  );
}

function galleryPayload(draft: GalleryDraft) {
  return {
    device: draft.device,
    device_model: draft.deviceModel.trim(),
    title: draft.title.trim(),
    complaint: draft.complaint.trim(),
    solution: draft.solution.trim(),
    duration: draft.duration.trim(),
    before_url: draft.beforeUrl,
    before_alt: draft.beforeAlt.trim(),
    after_url: draft.afterUrl,
    after_alt: draft.afterAlt.trim(),
    sort_order: sortOrder(draft.sortOrder),
    is_active: draft.isActive,
  };
}

function GalleryPanel({
  gallery,
  canManage,
  canDelete,
}: {
  gallery: GalleryItemRow[];
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [drafts, setDrafts] = useState<GalleryDraft[]>(() =>
    gallery.map(makeGalleryDraft),
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<GalleryDraft | null>(null);

  function update(key: string, patch: Partial<GalleryDraft>) {
    setDrafts((prev) =>
      prev.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)),
    );
  }

  async function save(draft: GalleryDraft) {
    setBusyKey(draft.key);
    setError(null);

    const body = JSON.stringify(galleryPayload(draft));
    const result = draft.id
      ? await apiRequest<GalleryItemRow>(
          `/api/admin/content/gallery/${draft.id}`,
          { method: "PATCH", body },
        )
      : await apiRequest<GalleryItemRow>("/api/admin/content/gallery", {
          method: "POST",
          body,
        });

    setBusyKey(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setDrafts((prev) =>
      prev.map((item) =>
        item.key === draft.key ? makeGalleryDraft(result.data) : item,
      ),
    );
    router.refresh();
    toast.success(draft.id ? "Kasus galeri disimpan." : "Kasus galeri ditambahkan.");
  }

  async function remove(draft: GalleryDraft) {
    if (!draft.id) {
      setDrafts((prev) => prev.filter((item) => item.key !== draft.key));
      setPendingDelete(null);
      return;
    }

    setBusyKey(draft.key);
    setError(null);
    const result = await apiRequest<{ id: string }>(
      `/api/admin/content/gallery/${draft.id}`,
      { method: "DELETE" },
    );
    setBusyKey(null);
    setPendingDelete(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setDrafts((prev) => prev.filter((item) => item.key !== draft.key));
    router.refresh();
    toast.success("Kasus galeri dihapus.");
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[13.5px] font-semibold">Galeri sebelum &amp; sesudah</h2>
          <p className="mt-0.5 text-[12px] text-[color:var(--bjork-text-muted)]">
            Menyembunyikan semua baris membuat galeri di beranda kosong.
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            className={buttonSmallSuccess}
            onClick={() => setDrafts((prev) => [...prev, blankGalleryDraft()])}
          >
            + Tambah kasus
          </button>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        {drafts.length === 0 ? (
          <EmptyState
            title="Belum ada kasus galeri"
            description="Situs publik memakai empat contoh sampai kasus pertama disimpan."
          />
        ) : (
          drafts.map((draft) => (
            <GalleryRow
              key={draft.key}
              draft={draft}
              disabled={!canManage || busyKey === draft.key}
              canDelete={canDelete}
              onChange={(patch) => update(draft.key, patch)}
              onSave={() => save(draft)}
              onDelete={() => setPendingDelete(draft)}
            />
          ))
        )}
      </div>

      <div className="mt-3">
        <FormError message={error} />
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus kasus galeri?"
        description="Kedua fotonya ikut dihapus dari Storage bila tidak dipakai konten lain."
        confirmLabel="Hapus"
        confirmMode="hold"
        tone="danger"
        busy={busyKey !== null}
        onConfirm={() => pendingDelete && remove(pendingDelete)}
        onClose={() => {
          if (busyKey === null) setPendingDelete(null);
        }}
      />
    </Card>
  );
}

function GalleryRow({
  draft,
  disabled,
  canDelete,
  onChange,
  onSave,
  onDelete,
}: {
  draft: GalleryDraft;
  disabled: boolean;
  canDelete: boolean;
  onChange: (patch: Partial<GalleryDraft>) => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-lg border border-[color:var(--bjork-border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="blue">{deviceLabels[draft.device]}</Badge>
        <span className="text-[13px] font-semibold text-[color:var(--bjork-text)]">
          {draft.title || "Kasus baru"}
        </span>
        {draft.isActive ? null : <Badge tone="amber">Nonaktif</Badge>}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Perangkat">
          <select
            className={inputClass}
            value={draft.device}
            onChange={(event) =>
              onChange({ device: event.target.value as GalleryDraft["device"] })
            }
            disabled={disabled}
          >
            {(Object.keys(deviceLabels) as GalleryDraft["device"][]).map(
              (device) => (
                <option key={device} value={device}>
                  {deviceLabels[device]}
                </option>
              ),
            )}
          </select>
        </Field>
        <Field label="Model">
          <input
            className={inputClass}
            value={draft.deviceModel}
            maxLength={60}
            onChange={(event) => onChange({ deviceModel: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Judul kasus">
          <input
            className={inputClass}
            value={draft.title}
            maxLength={90}
            onChange={(event) => onChange({ title: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Durasi">
          <input
            className={inputClass}
            value={draft.duration}
            maxLength={30}
            onChange={(event) => onChange({ duration: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Keluhan" className="sm:col-span-2">
          <textarea
            className={inputClass}
            rows={2}
            value={draft.complaint}
            maxLength={300}
            onChange={(event) => onChange({ complaint: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Solusi" className="sm:col-span-2">
          <textarea
            className={inputClass}
            rows={2}
            value={draft.solution}
            maxLength={300}
            onChange={(event) => onChange({ solution: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <ImagePicker
          label="Foto sebelum"
          url={draft.beforeUrl}
          onChange={(url) => onChange({ beforeUrl: url })}
          disabled={disabled}
        />
        <Field label="Teks alt foto sebelum">
          <input
            className={inputClass}
            value={draft.beforeAlt}
            maxLength={160}
            onChange={(event) => onChange({ beforeAlt: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <ImagePicker
          label="Foto sesudah"
          url={draft.afterUrl}
          onChange={(url) => onChange({ afterUrl: url })}
          disabled={disabled}
        />
        <Field label="Teks alt foto sesudah">
          <input
            className={inputClass}
            value={draft.afterAlt}
            maxLength={160}
            onChange={(event) => onChange({ afterAlt: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <Field label="Urutan">
          <input
            type="number"
            min={0}
            max={9999}
            className={inputClass}
            value={draft.sortOrder}
            onChange={(event) => onChange({ sortOrder: event.target.value })}
            disabled={disabled}
          />
        </Field>
        <label className="flex items-center gap-2 text-[12.5px] text-[color:var(--bjork-text)]">
          <input
            type="checkbox"
            checked={draft.isActive}
            onChange={(event) => onChange({ isActive: event.target.checked })}
            disabled={disabled}
          />
          Tampilkan di beranda
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonSmall}
          onClick={onSave}
          disabled={disabled || !galleryComplete(draft)}
        >
          {disabled ? "Memproses…" : "Simpan"}
        </button>
        {canDelete ? (
          <button
            type="button"
            className={buttonSmallDanger}
            onClick={onDelete}
            disabled={disabled}
          >
            Hapus
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const tabs: Array<{ key: Tab; label: string }> = [
  { key: "hero", label: "Hero" },
  { key: "layanan", label: "Layanan" },
  { key: "galeri", label: "Galeri" },
];

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
        active
          ? "bg-[var(--bjork-surface-active)] text-[color:var(--bjork-text)]"
          : "text-[color:var(--bjork-text-muted)] hover:bg-[var(--bjork-surface-hover)]",
      )}
    >
      {children}
    </button>
  );
}

export function ContentManager({
  hero,
  services,
  gallery,
  canManage,
  canDelete,
}: {
  hero: SiteHeroRow | null;
  services: ServiceOfferingRow[];
  gallery: GalleryItemRow[];
  canManage: boolean;
  canDelete: boolean;
}) {
  const [tab, setTab] = useState<Tab>("hero");

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Bagian konten" className="flex gap-1">
        {tabs.map((item) => (
          <TabButton
            key={item.key}
            active={tab === item.key}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </TabButton>
        ))}
      </div>

      {!canManage ? (
        <p className="text-xs text-[color:var(--bjork-text-muted)]">
          Kamu hanya bisa melihat konten. Perubahan memerlukan izin kelola modul
          Konten.
        </p>
      ) : null}

      {tab === "hero" ? <HeroPanel hero={hero} canManage={canManage} /> : null}
      {tab === "layanan" ? (
        <ServicesPanel
          services={services}
          canManage={canManage}
          canDelete={canDelete}
        />
      ) : null}
      {tab === "galeri" ? (
        <GalleryPanel
          gallery={gallery}
          canManage={canManage}
          canDelete={canDelete}
        />
      ) : null}
    </div>
  );
}
