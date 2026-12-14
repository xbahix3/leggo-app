import { create } from 'zustand';

interface ToastState {
  message: string | null;
  show: (m: string) => void;
  clear: () => void;
}

export const useToast = create<ToastState>((set) => ({
  message: null,
  show: (message) => set({ message }),
  clear: () => set({ message: null })
}));
