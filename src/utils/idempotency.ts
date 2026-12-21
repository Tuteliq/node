/**
 * A new Idempotency-Key: a random UUID v4. Uses Web Crypto where the runtime
 * exposes it (Node 19+, browsers, edge runtimes), else getRandomValues, else
 * Math.random. The key only has to be unique to the call, not secret.
 */
export function newIdempotencyKey(): string {
    const webCrypto = (globalThis as { crypto?: Crypto }).crypto;
    if (typeof webCrypto?.randomUUID === 'function') return webCrypto.randomUUID();

    const bytes = new Uint8Array(16);
    if (typeof webCrypto?.getRandomValues === 'function') {
        webCrypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
