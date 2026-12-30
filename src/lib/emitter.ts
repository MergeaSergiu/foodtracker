/** O listă de ascultători: `subscribe` întoarce funcția care îl scoate din listă. */
export function emitter() {
  const listeners = new Set<() => void>();
  return {
    emit: () => listeners.forEach((f) => f()),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
