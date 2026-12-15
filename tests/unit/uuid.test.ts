import { describe, expect, it, vi } from 'vitest';
import { generateUuid } from '@/lib/utils/uuid';

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('generateUuid', () => {
  it('returns a valid v4 UUID using crypto.randomUUID when available', () => {
    const id = generateUuid();
    expect(id).toMatch(UUID_V4_RE);
  });

  it('falls back to crypto.getRandomValues when crypto.randomUUID is unavailable (HTTP LAN)', () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', {
      getRandomValues: (arr: Uint8Array) => originalCrypto.getRandomValues(arr),
    });

    try {
      const id1 = generateUuid();
      const id2 = generateUuid();
      expect(id1).toMatch(UUID_V4_RE);
      expect(id2).toMatch(UUID_V4_RE);
      expect(id1).not.toBe(id2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
