import type { ClientConfig } from 'pg';

/**
 * Conexiunea la baza de date, cu identitatea serverului verificată mereu. Fără certificat ne oprim înainte de a trimite parola.
 * Doar baza locală, din Docker, merge fără.
 */
export function connection(url: string, ca: string | undefined): ClientConfig {
  if (!URL.canParse(url)) throw new Error('SUPABASE_DB_URL nu e o adresă validă');
  const address = new URL(url);
  if (['localhost', '127.0.0.1'].includes(address.hostname)) return { connectionString: url };
  if (!ca?.includes('BEGIN CERTIFICATE')) throw new Error('Lipsește certificatul din SUPABASE_DB_CA. Pașii sunt în README.');
  // Un `sslmode` din adresă ar câștiga în fața setărilor de aici și ar putea opri verificarea.
  for (const name of [...address.searchParams.keys()]) if (name.startsWith('ssl')) address.searchParams.delete(name);
  return { connectionString: address.href, ssl: { ca, rejectUnauthorized: true } };
}
