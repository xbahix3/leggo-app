import { useEffect } from 'react';
import { useToast } from './toastStore';

/** A short confirmation that disappears on its own. */
export function ToastHost() {
  const { message, clear } = useToast();
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(clear, 2200);
    return () => clearTimeout(id);
  }, [message, clear]);
  if (!message) return null;
  return (
    <div className="toast toast-quiet" role="status" aria-live="polite">
      <span>{message}</span>
    </div>
  );
}
