"use client";

import { cn } from "@/lib/cn";

export function SpringCheck({
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
  ariaLabel,
  className,
}: {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex size-11 shrink-0 items-center justify-center active:scale-95 motion-reduce:active:scale-100",
        className,
      )}
    >
      <input
        type="checkbox"
        {...(checked === undefined ? { defaultChecked } : { checked })}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange?.(event.currentTarget.checked)}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0 focus-visible:outline-none disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className="grid size-5 place-items-center rounded border border-[color:var(--bjork-border-strong)] bg-transparent transition-colors duration-200 ease-out before:size-2 before:rotate-45 before:border-r-2 before:border-b-2 before:border-[var(--blk-accent-fill-ink)] before:opacity-0 before:content-[''] before:transition-opacity before:duration-200 peer-checked:border-[var(--blk-accent-fill)] peer-checked:bg-[var(--blk-accent-fill)] peer-checked:before:opacity-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--bjork-accent)] peer-disabled:opacity-50 motion-reduce:transition-none motion-reduce:before:transition-none"
      />
    </span>
  );
}
