import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from './db';
import { clearPin, hasPin, isValidPin, setPin, verifyPin } from './pin';

describe('PIN local', () => {
  it('se guarda hasheado, se verifica y se desactiva', async () => {
    expect(await hasPin()).toBe(false);
    expect(await verifyPin('0000')).toBe(true); // sin PIN no bloquea
    await setPin('4821');
    const rec = (await db.kv.get('pin_v1'))!.value as { hash: string; salt: string };
    expect(JSON.stringify(rec)).not.toContain('4821');
    expect(await verifyPin('4821')).toBe(true);
    expect(await verifyPin('1234')).toBe(false);
    await clearPin();
    expect(await hasPin()).toBe(false);
  });
  it('solo 4 dígitos', async () => {
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
    await expect(setPin('12345')).rejects.toThrow();
  });
});
