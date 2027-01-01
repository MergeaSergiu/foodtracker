import { describe, expect, it } from 'vitest';

import { connection } from '../scripts/db-connection';

const REMOTE = 'postgresql://postgres.abc:pa%40rola@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
const CA = '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----';

describe('conexiunea importului', () => {
  it('se oprește fără certificat', () => {
    for (const ca of [undefined, '', '  ', 'altceva']) expect(() => connection(REMOTE, ca)).toThrow('SUPABASE_DB_CA');
  });
  it('verifică serverul, chiar dacă adresa cere altceva', () => {
    const expected = { connectionString: REMOTE, ssl: { ca: CA, rejectUnauthorized: true } };
    expect(connection(REMOTE, CA)).toEqual(expected);
    expect(connection(`${REMOTE}?sslmode=no-verify&ssl=0`, CA)).toEqual(expected);
  });
  it('lasă baza locală fără certificat, dar nu și o adresă care doar îi seamănă', () => {
    expect(connection('postgresql://postgres:postgres@127.0.0.1:54322/postgres', undefined).ssl).toBeUndefined();
    expect(() => connection('postgresql://postgres:x@localhost.exemplu.ro:5432/postgres', undefined)).toThrow();
  });
  it('nu arată parola când adresa e greșită', () => {
    expect(() => connection('postgresql://u:secret@[', CA)).toThrow(/^SUPABASE_DB_URL nu e o adresă validă$/);
  });
});
