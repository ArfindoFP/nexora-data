"use client";

import { useEffect, useMemo, useState } from "react";

import { buttonSmall, inputClass } from "@/components/admin/form-controls";
import { validateAttachment } from "@/lib/admin/attachments";
import { cn } from "@/lib/cn";

type PhotoMode = "upload" | "url";

export type AvatarDraft = {
  url: string | null;
  file: File | null;
};

type TestimonialPhotoPickerProps = {
  draft: AvatarDraft;
  onChange: (draft: AvatarDraft) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
};

/**
 * Dua sumber foto pelanggan: unggah berkas ke bucket galeri, atau tempel URL
 * foto profil Google. Keduanya berakhir sebagai satu `avatar_url`.
 */
export function TestimonialPhotoPicker({
  draft,
  onChange,
  onError,
  disabled = false,
}: TestimonialPhotoPickerProps) {
  const [mode, setMode] = useState<PhotoMode>("upload");
  const [urlInput, setUrlInput] = useState("");
  const previewUrl = useMemo(
    () => (draft.file ? URL.createObjectURL(draft.file) : null),
    [draft.file],
  );

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function handleFile(file: File) {
    const invalid = validateAttachment(file);
    if (invalid) {
      onError?.(invalid);
      return;
    }
    onChange({ url: draft.url, file });
  }

  function applyUrl() {
    const url = urlInput.trim();
    if (!url.startsWith("https://")) {
      onError?.("URL foto harus diawali https://");
      return;
    }
    onChange({ url, file: null });
    setUrlInput("");
  }

  const shownUrl = previewUrl ?? draft.url;

  return (
    <div className="space-y-2">
      <select
        aria-label="Sumber foto"
        className={inputClass}
        value={mode}
        disabled={disabled}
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
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Reset agar berkas yang sama bisa dipilih ulang.
            event.target.value = "";
            if (file) handleFile(file);
          }}
        />
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="url"
            className={cn(inputClass, "min-w-0 flex-1")}
            placeholder="https://lh3.googleusercontent.com/..."
            value={urlInput}
            disabled={disabled}
            onChange={(event) => setUrlInput(event.target.value)}
          />
          <button
            type="button"
            className={buttonSmall}
            disabled={disabled || !urlInput.trim()}
            onClick={applyUrl}
          >
            Gunakan
          </button>
        </div>
      )}

      {draft.file ? (
        <p className="text-xs text-[color:var(--bjork-text-muted)]">
          Pratinjau belum diunggah — klik Simpan foto untuk mengunggah.
        </p>
      ) : null}

      {shownUrl ? (
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau admin, bukan gambar halaman publik */}
          <img
            src={shownUrl}
            alt="Pratinjau foto"
            className="size-16 rounded-lg border border-[color:var(--bjork-border)] object-cover"
          />
          <button
            type="button"
            className="text-xs text-[color:var(--blk-error)] hover:underline"
            disabled={disabled}
            onClick={() => onChange({ url: null, file: null })}
          >
            Hapus foto
          </button>
        </div>
      ) : null}
    </div>
  );
}
