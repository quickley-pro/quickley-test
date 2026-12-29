import { useSyncExternalStore } from "react";

type Listener = () => void;
let openCount = 0;
const listeners = new Set<Listener>();

export const chatUiStore = {
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; },
  getSnapshot() { return openCount; },
  open() { openCount++; listeners.forEach(l => l()); },
  close() { openCount = Math.max(0, openCount - 1); listeners.forEach(l => l()); },
};

export function useChatOpen() {
  return useSyncExternalStore(chatUiStore.subscribe, chatUiStore.getSnapshot, () => 0) > 0;
}
