/**
 * Generates a locally scoped unique Player ID without requiring registration or network calls.
 * Uses crypto.randomUUID when available, falling back to a deterministic-format random string.
 */
export function generateLocalPlayerId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    const raw = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    return `CSG-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  }

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segment = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `CSG-${segment(4)}-${segment(4)}-${segment(4)}`;
}
