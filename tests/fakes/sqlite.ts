import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** `expo-sqlite` peste baza SQLite din Node: aceleași comenzi SQL, în memorie. */
export const raw = new DatabaseSync(':memory:');
/** Câte comenzi a trimis aplicația, pentru testele de viteză. */
export const stats = { calls: 0 };

const prepare = (sql: string) => {
  stats.calls++;
  return raw.prepare(sql);
};

export async function openDatabaseAsync() {
  return {
    execAsync: async (sql: string) => raw.exec(sql),
    getAllAsync: async (sql: string, args: SQLInputValue[] = []) => prepare(sql).all(...args),
    getFirstAsync: async (sql: string, args: SQLInputValue[] = []) => prepare(sql).get(...args) ?? null,
    runAsync: async (sql: string, args: SQLInputValue[] = []) => ({ changes: Number(prepare(sql).run(...args).changes) }),
    withTransactionAsync: async (work: () => Promise<void>) => {
      raw.exec('begin');
      try {
        await work();
        raw.exec('commit');
      } catch (error) {
        raw.exec('rollback');
        throw error;
      }
    },
  };
}
