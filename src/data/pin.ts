import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

/**
 * PIN de 4 dígitos: SOLO en este dispositivo (no se sincroniza ni va en el backup).
 * Se guarda el hash SHA-256 de (sal + PIN), nunca el PIN.
 * Es un candado contra miradas curiosas, no cifrado: los datos siguen en IndexedDB.
 */
const KEY = 'pin_v1';

interface PinRecord {
  salt: string;
  hash: string;
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const isValidPin = (pin: string) => /^\d{4}$/.test(pin);

export async function setPin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('El PIN tiene que tener 4 dígitos');
  const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await db.kv.put({ key: KEY, value: { salt, hash: await sha256(salt + pin) } satisfies PinRecord });
}

export async function clearPin(): Promise<void> {
  await db.kv.delete(KEY);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const rec = (await db.kv.get(KEY))?.value as PinRecord | undefined;
  if (!rec) return true;
  return (await sha256(rec.salt + pin)) === rec.hash;
}

export async function hasPin(): Promise<boolean> {
  return !!(await db.kv.get(KEY));
}

/** true/false; undefined mientras carga. */
export function usePinEnabled(): boolean | undefined {
  const r = useLiveQuery(async () => !!(await db.kv.get(KEY)), []);
  return r;
}
