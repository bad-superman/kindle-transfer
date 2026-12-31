export interface Store<T> {
  getState(): T;
  subscribe(listener: () => void): () => void;
  setState(patch: Partial<T> | ((state: T) => T)): void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setState(patch) {
      state = typeof patch === "function" ? patch(state) : { ...state, ...patch };
      for (const listener of listeners) {
        listener();
      }
    },
  };
}
