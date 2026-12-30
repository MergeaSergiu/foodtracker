/** Bucățile din telefon de care au nevoie `src/db` și `src/hooks`: react-native, expo-crypto, expo-file-system, expo-router. */
const appListeners = new Set<(state: string) => void>();
export const AppState = {
  addEventListener: (_: string, listener: (state: string) => void) => {
    appListeners.add(listener);
    return { remove: () => void appListeners.delete(listener) };
  },
};
/** Utilizatorul revine în aplicație. */
export const openApp = () => appListeners.forEach((f) => f('active'));
export const Platform = { OS: 'android' };

export { randomUUID } from 'node:crypto';
export const getRandomValues = <T>(array: T) => array;

export class File {
  exists: boolean;
  constructor(uri: string) {
    this.exists = !uri.includes('lipsa');
  }
  arrayBuffer = async () => new ArrayBuffer(1);
}

/** Navigările cerute, în ordine. */
export const visited: unknown[] = [];
export const router = {
  push: (to: unknown) => void visited.push(to),
  replace: (to: unknown) => void visited.push(to),
  navigate: (to: unknown) => void visited.push(to),
};
