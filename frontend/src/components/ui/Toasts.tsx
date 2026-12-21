import React, { useSyncExternalStore } from 'react';
import { Icon } from './Icon';

interface Toast {
  id: number;
  text: string;
}

let toasts: Toast[] = [];
let lastId = 0;
const listeners = new Set<() => void>();
const publish = (next: Toast[]) => {
  toasts = next;
  listeners.forEach((l) => l());
};
const dismiss = (id: number) => publish(toasts.filter((t) => t.id !== id));

/** Confirms something that worked. Problems are shown next to what caused them instead, where they stay. */
export function toast(text: string) {
  lastId += 1;
  const id = lastId;
  publish([...toasts.slice(-2), { id, text }]);
  setTimeout(() => dismiss(id), 7000);
}
export const clearToasts = () => publish([]);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const Toasts: React.FC = () => {
  const shown = useSyncExternalStore(subscribe, () => toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {shown.map((t) => (
        <div key={t.id} className="toast">
          <Icon name="check" />
          <span>{t.text}</span>
          <button type="button" className="btn btn-icon" aria-label="Dismiss" onClick={() => dismiss(t.id)}><Icon name="close" size={16} /></button>
        </div>
      ))}
    </div>
  );
};
