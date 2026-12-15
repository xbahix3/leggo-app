import { useEffect } from 'react';
import { logActivity } from '../../core/memory/activity';

const TICK = 15_000;
const IDLE = 60_000;

/**
 * Counts reading time honestly: only while the page is visible and you touched, scrolled or typed
 * in the last minute. Time is written every 15 seconds and when you leave.
 */
export function useReadingTime(bookId: string, active: boolean): void {
  useEffect(() => {
    if (!active || !bookId) return;
    let lastInput = Date.now();
    let lastTick = Date.now();
    let pending = 0;
    const onInput = () => {
      lastInput = Date.now();
    };
    const tick = () => {
      const now = Date.now();
      const step = Math.min(now - lastTick, TICK * 2);
      lastTick = now;
      if (document.visibilityState === 'visible' && now - lastInput <= IDLE) pending += step;
    };
    const flush = () => {
      tick();
      const secs = Math.round(pending / 1000);
      pending = 0;
      if (secs > 0) void logActivity(bookId, 'read', secs);
    };
    const events = ['pointerdown', 'scroll', 'keydown', 'touchstart', 'wheel'] as const;
    for (const e of events) window.addEventListener(e, onInput, { passive: true, capture: true });
    const onVis = () => (document.visibilityState === 'hidden' ? flush() : (lastTick = Date.now()));
    document.addEventListener('visibilitychange', onVis);
    const id = setInterval(flush, TICK);
    return () => {
      clearInterval(id);
      flush();
      for (const e of events) window.removeEventListener(e, onInput, { capture: true });
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [bookId, active]);
}
