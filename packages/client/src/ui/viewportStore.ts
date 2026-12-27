import { useSyncExternalStore } from "react";

export interface ViewportStore<T> {
  get(): T;
  set(next: T): void;
  subscribe(listener: () => void): () => void;
}

export function createViewportStore<T>(initial: T): ViewportStore<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T): void {
      if (Object.is(value, next)) return;
      value = next;
      listeners.forEach((fn) => fn());
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}

export function useViewportStore<T>(store: ViewportStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
