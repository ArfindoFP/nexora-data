"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  Field,
  FormActions,
  FormError,
  buttonPrimary,
  inputClass,
} from "@/components/admin/form-controls";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import type { Testimonial } from "@/lib/admin/types";

/** Tempel ulasan yang disalin dari Google Maps; langsung disetujui dan tayang. */
export function TestimonialCreateForm() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [rating, setRating] = useState("5");
  const [reviewDate, setReviewDate] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [message, setMessage] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    // Upload avatar first if present
    let avatarUrl: string | null = null;
    if (avatarFile) {
      const formData = new FormData();
      formData.append("file", avatarFile);
      const uploadResult = await apiRequest<{ url: string }>(
        "/api/admin/testimonials/upload",
        { method: "POST", body: formData },
      );
      if (!uploadResult.ok) {
        setError(uploadResult.message);
        setBusy(false);
        return;
      }
      avatarUrl = uploadResult.data.url;
    }

    const result = await apiRequest<Testimonial>("/api/admin/testimonials", {
      method: "POST",
      body: JSON.stringify({
        customer_name: name.trim(),
        rating: Number(rating),
        message: message.trim(),
        ...(sourceUrl.trim() ? { source_url: sourceUrl.trim() } : {}),
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        ...(reviewDate ? { created_at: reviewDate } : {}),
      }),
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success("Testimoni Google ditambahkan.");
    setName("");
    setRating("5");
    setReviewDate("");
    setSourceUrl("");
    setMessage("");
    setAvatarFile(null);
    setAvatarPreview(null);
    router.refresh();
  }

  function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setAvatarFile(file);
    if (file) {
      setAvatarPreview(URL.createObjectURL(file));
    } else {
      setAvatarPreview(null);
    }
  }

  function clearAvatar() {
    setAvatarFile(null);
    setAvatarPreview(null);
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Nama di Google">
          <input
            className={inputClass}
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Rating">
          <select
            className={inputClass}
            value={rating}
            onChange={(event) => setRating(event.target.value)}
          >
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} bintang
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal ulasan" hint="Opsional. Kosong = hari ini.">
          <input
            type="date"
            className={inputClass}
            value={reviewDate}
            onChange={(event) => setReviewDate(event.target.value)}
          />
        </Field>
      </div>

      <Field
        label="Tautan ulasan Google"
        hint="Opsional, hanya untuk tombol “Lihat di Google”. Salin dari Google Maps."
      >
        <input
          type="url"
          className={inputClass}
          placeholder="https://maps.app.goo.gl/..."
          value={sourceUrl}
          onChange={(event) => setSourceUrl(event.target.value)}
        />
      </Field>

      <Field label="Foto pelanggan" hint="Opsional. Maks 5 MB. JPG, PNG, atau WebP.">
        <div className="space-y-2">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={inputClass}
            onChange={handleAvatarChange}
          />
          {avatarPreview && (
            <div className="flex items-center gap-2">
              <Image
                src={avatarPreview}
                alt="Pratinjau foto"
                width={64}
                height={64}
                className="rounded-lg object-cover border border-line"
              />
              <button
                type="button"
                onClick={clearAvatar}
                className="text-xs text-blk-error hover:underline"
              >
                Hapus foto
              </button>
            </div>
          )}
        </div>
      </Field>

      <Field label="Isi ulasan">
        <textarea
          className={`${inputClass} min-h-24`}
          required
          minLength={10}
          maxLength={2000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </Field>

      <FormError message={error} />

      <FormActions>
        <button type="submit" className={buttonPrimary} disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan testimoni"}
        </button>
      </FormActions>
    </form>
  );
}