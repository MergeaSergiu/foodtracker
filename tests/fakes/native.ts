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

/** Fișierele de pe telefon: adresa și ora ultimei modificări. */
export const files = new Map<string, number>();
const join = (parts: (string | { uri: string })[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
export const Paths = { document: { uri: 'file:///documente' }, cache: { uri: 'file:///cache' } };

export class File {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = join(parts);
  }
  get name() {
    return this.uri.split('/').pop()!;
  }
  get exists() {
    return files.has(this.uri);
  }
  get lastModified() {
    return files.get(this.uri) ?? null;
  }
  arrayBuffer = async () => new ArrayBuffer(1);
  copy = async (to: File) => void files.set(to.uri, Date.now());
  delete() {
    if (!files.delete(this.uri)) throw new Error('Fișierul nu există');
  }
}
export class Directory {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = join(parts);
  }
  get exists() {
    return this.list().length > 0;
  }
  create() {}
  list = () => [...files.keys()].filter((f) => f.startsWith(`${this.uri}/`)).map((f) => new File(f));
  delete() {
    this.list().forEach((f) => f.delete());
  }
}

/** Navigările cerute, în ordine. */
export const visited: unknown[] = [];
export const router = {
  push: (to: unknown) => void visited.push(to),
  replace: (to: unknown) => void visited.push(to),
  navigate: (to: unknown) => void visited.push(to),
};
