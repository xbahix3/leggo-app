import { useEffect, useRef, type ReactNode } from 'react';
import './sheet.css';

/**
 * Bottom sheet. Closes on Escape, a tap on the scrim, or a downward swipe on the handle.
 * It never covers the tapped line: the reader scrolls that line above the sheet.
 */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, dy: 0 };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !panel.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    panel.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onPointerUp = () => {
    if (!drag.current || !panel.current) return;
    const { dy } = drag.current;
    drag.current = null;
    panel.current.style.transform = '';
    if (dy > 80) onClose();
  };

  return (
    <div className="sheet-root">
      <div className="sheet-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={panel} className="sheet-panel" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="sheet-handle-zone" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <span className="sheet-handle" />
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function SourceChip({ kind, label }: { kind: 'dictionary' | 'leggo' | 'rule' | 'mt' | 'checked'; label: string }) {
  return <span className={`source-chip source-${kind}`}>{label}</span>;
}
