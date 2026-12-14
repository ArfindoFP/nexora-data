"use client";

import Image from "next/image";
import { useState } from "react";

import { buttonSmall, inputClass } from "@/components/admin/form-controls";
import { apiRequest } from "@/lib/admin/client-api";
import { cn } from "@/lib/cn";

type PhotoMode = "upload" | "url";

type TestimonialPhotoPickerProps = {
  value: string | null;
  onChange: (url: string | null) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
};

/**
 * Dua sumber foto pelanggan: unggah berkas ke bucket galeri, atau tempel URL
 * foto profil Google. Keduanya berakhir sebagai satu `avatar_url`.
 */
export function TestimonialPhotoPicker({
  value,
  onChange,
  onError,
  disabled = false,
}: TestimonialPhotoPickerProps) {
  const [mode, setMode] = useState<PhotoMode>("upload");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = disabled || busy;

  async function handleFile(file: File) {
    setBusy(true);
    const formData = new FormData();
    formData.append("file", file);
    const result = await apiRequest<{ url: string }>(
      "/api/admin/testimonials/upload",
      { method: "POST", body: formData },
    );
    setBusy(false);

    if (!result.ok) {
      onError?.(result.message);
      return;
    }
    onChange(result.data.url);
  }

  function applyUrl() {
    const url = draft.trim();
    if (!url.startsWith("https://")) {
      onError?.("URL foto harus diawali https://");
      return;
    }
    onChange(url);
    setDraft("");
  }

  return (
    <div className="space-y-2">
      <select
        aria-label="Sumber foto"
        className={inputClass}
        value={mode}
        disabled={locked}
        onChange={(event) => setMode(event.target.value as PhotoMode)}
      >
        <option value="upload">Unggah foto</option>
        <option value="url">URL foto profil Google</option>
      </select>

      {mode === "upload" ? (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className={inputClass}
          disabled={locked}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Reset agar berkas yang sama bisa dipilih ulang.
            event.target.value = "";
            if (file) void handleFile(file);
          }}
        />
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="url"
            className={cn(inputClass, "min-w-0 flex-1")}
            placeholder="https://lh3.googleusercontent.com/..."
            value={draft}
            disabled={locked}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="button"
            className={buttonSmall}
            disabled={locked || !draft.trim()}
            onClick={applyUrl}
          >
            Gunakan
          </button>
        </div>
      )}

      {busy ? (
        <p className="text-xs text-[color:var(--bjork-text-muted)]">Mengunggah…</p>
      ) : null}

      {value ? (
        <div className="flex items-center gap-2">
          <Image
            src={value}
            alt="Pratinjau foto"
            width={64}
            height={64}
            unoptimized
            className="size-16 rounded-lg border border-[color:var(--bjork-border)] object-cover"
          />
          <button
            type="button"
            className="text-xs text-[color:var(--blk-error)] hover:underline"
            disabled={locked}
            onClick={() => onChange(null)}
          >
            Hapus foto
          </button>
        </div>
      ) : null}
    </div>
  );
}
