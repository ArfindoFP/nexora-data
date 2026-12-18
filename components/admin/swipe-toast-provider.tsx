"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import SwipeToast, { type SwipeToastProps } from "@/components/ui/swipe-toast";

type ToastTone = "success" | "error" | "info";

interface ToastItem extends SwipeToastProps {
  id: number;
  tone: ToastTone;
}

type ToastApi = {
  success: (message: string, title?: ReactNode) => void;
  error: (message: string, title?: ReactNode) => void;
  info: (message: string, title?: ReactNode) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const TONE_CONFIG: Record<ToastTone, Pick<SwipeToastProps, "background" | "color" | "fuseColor" | "icon" | "title">> = {
  success: {
    title: "Berhasil",
    background: "var(--bjork-surface)",
    color: "var(--bjork-text)",
    fuseColor: "var(--blk-success)",
    icon: <svg className="h-5 w-5 text-[var(--blk-success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
  },
  error: {
    title: "Gagal",
    background: "var(--bjork-surface)",
    color: "var(--bjork-text)",
    fuseColor: "var(--blk-error)",
    icon: <svg className="h-5 w-5 text-[var(--blk-error)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
  },
  info: {
    title: "Informasi",
    background: "var(--bjork-surface)",
    color: "var(--bjork-text)",
    fuseColor: "var(--bjork-accent)",
    icon: <svg className="h-5 w-5 text-[var(--bjork-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>,
  },
};

export function SwipeToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const push = useCallback((tone: ToastTone, message: string, title?: ReactNode) => {
    const config = TONE_CONFIG[tone];
    const id = nextId.current++;
    setItems((current) => [...current, { id, tone, description: message, ...config, title: title ?? config.title, duration: 5000 }]);
  }, []);

  const remove = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message, title) => push("success", message, title),
      error: (message, title) => push("error", message, title),
      info: (message, title) => push("info", message, title),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-0 z-[999999999] flex flex-col items-end gap-3 p-4 max-[768px]:justify-start min-[769px]:justify-end print:hidden nx-block"
      >
        {items.map((item) => (
          <SwipeToast
            key={item.id}
            {...item}
            open={true}
            inline={true}
            onClose={() => remove(item.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) {
    throw new Error("useToast harus dipakai di dalam SwipeToastProvider.");
  }
  return api;
}