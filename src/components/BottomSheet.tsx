"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mobile bottom sheet: backdrop tap, Escape, the close button or a downward
 * drag on the handle closes it. Content scrolls inside; the page does not.
 */
export function BottomSheet({
  open,
  onClose,
  label,
  children,
  testId,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  testId?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    startY.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }, []);
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  }, []);
  const onPointerUp = useCallback(() => {
    if (startY.current === null) return;
    startY.current = null;
    if (dragY > 90) onClose();
    setDragY(0);
  }, [dragY, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40" data-testid={testId}>
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="animate-fade-in absolute inset-0 h-full w-full cursor-default bg-ink/40"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="animate-sheet-in absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col rounded-t-3xl bg-card shadow-2xl outline-none"
        style={{
          maxHeight: "min(85dvh, calc(100dvh - var(--safe-top) - 24px))",
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          paddingBottom: "var(--safe-bottom)",
        }}
      >
        <div
          className="flex shrink-0 touch-none items-center justify-between px-3 pt-2"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className="w-11" />
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-line" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-muted"
          >
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}
