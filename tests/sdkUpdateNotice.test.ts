import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { Tuteliq } from '../src/client.js';
import { SDK_VERSION, resetSdkUpdateNoticeForTests } from '../src/sdkVersion.js';

/**
 * The SDK names its version on every request, and the API answers when a newer
 * release is available or recommended. The developer is told once per process.
 */
function respond(headers: Record<string, string> = {}) {
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    return {
        ok: true,
        status: 200,
        json: async () => ({ is_bullying: false, severity: 'low', risk_score: 0.05, recommended_action: 'none' }),
        headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    } as unknown as Response;
}

const BEHIND = { 'X-Tuteliq-SDK-Latest': '9.9.9', 'X-Tuteliq-SDK-Update': 'recommended' };

describe('SDK update notice', () => {
    let warn: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        resetSdkUpdateNoticeForTests();
        warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('sends the version from package.json', async () => {
        const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
        expect(SDK_VERSION).toBe(pkg.version);
        const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(respond());
        await new Tuteliq('test-api-key', { retries: 0 }).detectBullying({ content: 'hello there' });
        const headers = fetchSpy.mock.calls[0][1]?.headers as Record<string, string>;
        expect(headers['X-Tuteliq-SDK']).toBe(`node/${SDK_VERSION}`);
    });

    it('warns once per process when an update is recommended, naming both versions', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(respond(BEHIND));
        const a = new Tuteliq('test-api-key', { retries: 0 });
        const b = new Tuteliq('test-api-key', { retries: 0 });
        await a.detectBullying({ content: 'one' });
        await a.detectBullying({ content: 'two' });
        await b.detectBullying({ content: 'three' });
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0][0])).toContain(SDK_VERSION);
        expect(String(warn.mock.calls[0][0])).toContain('9.9.9');
        expect(a.sdkUpdate).toEqual({ current: SDK_VERSION, latest: '9.9.9', level: 'recommended' });
    });

    it('also tells a developer when a newer release is only available', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(respond({ 'X-Tuteliq-SDK-Latest': '9.9.9', 'X-Tuteliq-SDK-Update': 'available' }));
        const client = new Tuteliq('test-api-key', { retries: 0 });
        await client.detectBullying({ content: 'hello there' });
        expect(client.sdkUpdate?.level).toBe('available');
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('calls onSdkUpdate, and stays quiet when told to', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(respond(BEHIND));
        const onSdkUpdate = vi.fn();
        const client = new Tuteliq('test-api-key', { retries: 0, sdkUpdateNotice: 'silent', onSdkUpdate });
        await client.detectBullying({ content: 'hello there' });
        expect(onSdkUpdate).toHaveBeenCalledWith({ current: SDK_VERSION, latest: '9.9.9', level: 'recommended' });
        expect(warn).not.toHaveBeenCalled();
    });

    it.each([
        ['no update headers', {}],
        ['an unknown update level', { 'X-Tuteliq-SDK-Latest': '9.9.9', 'X-Tuteliq-SDK-Update': 'whenever' }],
        ['a level with no latest version', { 'X-Tuteliq-SDK-Update': 'recommended' }],
    ])('does nothing with %s', async (_why, headers) => {
        vi.spyOn(global, 'fetch').mockResolvedValue(respond(headers));
        const client = new Tuteliq('test-api-key', { retries: 0 });
        await client.detectBullying({ content: 'hello there' });
        expect(client.sdkUpdate).toBeNull();
        expect(warn).not.toHaveBeenCalled();
    });

    it('never fails a request because of a throwing callback', async () => {
        vi.spyOn(global, 'fetch').mockResolvedValue(respond(BEHIND));
        const client = new Tuteliq('test-api-key', { retries: 0, sdkUpdateNotice: 'silent', onSdkUpdate: () => { throw new Error('boom'); } });
        await expect(client.detectBullying({ content: 'hello there' })).resolves.toBeDefined();
    });
});
