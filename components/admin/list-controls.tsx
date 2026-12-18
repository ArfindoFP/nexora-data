"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  listHref,
  type ListFilters,
  type ListState,
} from "@/lib/admin/list-params";

import { buttonSmall, inputClass } from "./form-controls";

/** Form pencarian GET; `cari` selalu kembali ke halaman 1 dan filter lain terbawa. */
export function ListSearch({
  path,
  state,
  filters = {},
  placeholder,
}: {
  path: string;
  state: ListState;
  filters?: ListFilters;
  placeholder: string;
}) {
  const base = listHref(path, state, filters, { page: 1, search: "" });
  const query = base.includes("?") ? base.slice(base.indexOf("?") + 1) : "";
  const hidden = [...new URLSearchParams(query).entries()];

  return (
    <form
      method="get"
      action={path}
      className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md"
    >
      {hidden.map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <input
        key={state.search}
        type="search"
        name="cari"
        defaultValue={state.search}
        maxLength={120}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${inputClass} min-w-0 flex-1`}
      />
      <button type="submit" className={`${buttonSmall} shrink-0`}>
        Cari
      </button>
      {state.search ? (
        <Link
          href={listHref(path, state, filters, { page: 1, search: "" })}
          className={`${buttonSmall} shrink-0`}
        >
          Reset
        </Link>
      ) : null}
    </form>
  );
}

/** Dropdown filter yang langsung pindah URL dan kembali ke halaman 1. */
export function ListSelect({
  path,
  state,
  filters = {},
  name,
  value,
  label,
  options,
}: {
  path: string;
  state: ListState;
  filters?: ListFilters;
  name: string;
  value: string;
  label: string;
  options: Array<{ value: string; label: string }>;
}) {
  const router = useRouter();

  return (
    <select
      aria-label={label}
      className={`${inputClass} sm:max-w-[13rem]`}
      value={value}
      onChange={(event) => {
        const next = ["all", "semua", ""].includes(event.target.value)
          ? undefined
          : event.target.value;
        router.push(listHref(path, state, filters, { page: 1, [name]: next }));
      }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
