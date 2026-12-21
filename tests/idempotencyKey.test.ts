import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq } from '../src/client.js';

// The SDK retries a timed-out or failed call on its own. Each call that can
// record an incident carries one Idempotency-Key on every attempt, so a retry
// returns the incident the first attempt opened instead of recording another.

function json(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
const serverError = () => json({ error: { code: 'INTERNAL', message: 'invented failure' } }, 500);

type FetchSpy = ReturnType<typeof vi.spyOn>;
const keySentIn = (spy: FetchSpy, call: number): string | undefined =>
    (spy.mock.calls[call][1]?.headers as Record<string, string> | undefined)?.['Idempotency-Key'];
const keysSentIn = (spy: FetchSpy): Array<string | undefined> =>
    spy.mock.calls.map((_, i) => keySentIn(spy, i));

const file = Buffer.from('invented bytes');
const messages = [{ role: 'adult' as const, content: 'invented' }, { role: 'child' as const, content: 'invented' }];

/** Every call that can record an incident, with the caller's key passed through. */
const incidentCalls = (client: Tuteliq, idempotencyKey?: string): Array<[string, () => Promise<unknown>]> => [
    ['detectBullying', () => client.detectBullying({ content: 'invented', idempotencyKey })],
    ['detectGrooming', () => client.detectGrooming({ messages, idempotencyKey })],
    ['detectUnsafe', () => client.detectUnsafe({ content: 'invented', idempotencyKey })],
    ['detectSocialEngineering', () => client.detectSocialEngineering({ content: 'invented', idempotencyKey })],
    ['detectAppFraud', () => client.detectAppFraud({ content: 'invented', idempotencyKey })],
    ['detectRomanceScam', () => client.detectRomanceScam({ content: 'invented', idempotencyKey })],
    ['detectMuleRecruitment', () => client.detectMuleRecruitment({ content: 'invented', idempotencyKey })],
    ['detectGamblingHarm', () => client.detectGamblingHarm({ content: 'invented', idempotencyKey })],
    ['detectCoerciveControl', () => client.detectCoerciveControl({ content: 'invented', idempotencyKey })],
    ['detectVulnerabilityExploitation', () => client.detectVulnerabilityExploitation({ content: 'invented', idempotencyKey })],
    ['detectRadicalisation', () => client.detectRadicalisation({ content: 'invented', idempotencyKey })],
    ['detectDistressSignals', () => client.detectDistressSignals({ content: 'invented', idempotencyKey })],
    ['detectTFGBV', () => client.detectTFGBV({ content: 'invented', idempotencyKey })],
    ['analyseMulti', () => client.analyseMulti({ content: 'invented', detections: ['bullying', 'unsafe'], idempotencyKey })],
    ['batch', () => client.batch({ items: [{ type: 'unsafe', content: 'invented' }], idempotencyKey })],
    ['detectSyntheticText', () => client.detectSyntheticText({ content: 'invented '.repeat(20), idempotencyKey })],
    ['analyzeVoice', () => client.analyzeVoice({ file, filename: 'a.mp3', idempotencyKey })],
    ['analyzeImage', () => client.analyzeImage({ file, filename: 'a.png', idempotencyKey })],
    ['analyzeVideo', () => client.analyzeVideo({ file, filename: 'a.mp4', idempotencyKey })],
    ['analyzeDocument', () => client.analyzeDocument({ file, filename: 'a.pdf', idempotencyKey })],
    ['detectSyntheticImage', () => client.detectSyntheticImage({ file, filename: 'a.png', idempotencyKey })],
    ['detectSyntheticAudio', () => client.detectSyntheticAudio({ file, filename: 'a.mp3', idempotencyKey })],
    ['detectSyntheticVideo', () => client.detectSyntheticVideo({ file, filename: 'a.mp4', idempotencyKey })],
];

describe('Idempotency-Key', () => {
    let fetchSpy: FetchSpy;

    beforeEach(() => {
        fetchSpy = vi.spyOn(global, 'fetch');
    });
    afterEach(() => vi.restoreAllMocks());

    describe('without retries', () => {
        let client: Tuteliq;
        beforeEach(() => {
            client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
            fetchSpy.mockImplementation(async () => json({ results: [], summary: {} }));
        });

        it.each(incidentCalls(new Tuteliq('placeholder-key')).map(([name]) => name))(
            '%s sends a generated key, and a new one on the next call',
            async (name) => {
                const call = incidentCalls(client).find(([n]) => n === name)![1];
                await call().catch(() => undefined);
                await call().catch(() => undefined);
                const [first, second] = keysSentIn(fetchSpy);
                expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
                expect(second).toMatch(/^[0-9a-f-]{36}$/);
                expect(second).not.toBe(first);
            },
        );

        it.each(incidentCalls(new Tuteliq('placeholder-key')).map(([name]) => name))(
            '%s sends the caller\'s key as given',
            async (name) => {
                const call = incidentCalls(client, 'caller-key-42').find(([n]) => n === name)![1];
                await call().catch(() => undefined);
                expect(keySentIn(fetchSpy, 0)).toBe('caller-key-42');
            },
        );

        it('analyze forwards the caller\'s key to both detections it runs', async () => {
            await client.analyze({ content: 'invented', idempotencyKey: 'caller-key-7' });
            expect(keysSentIn(fetchSpy)).toEqual(['caller-key-7', 'caller-key-7']);
        });

        it('read-only calls and calls that never record an incident send no key', async () => {
            fetchSpy.mockImplementation(async () => json({}));
            await client.getUsageSummary();
            await client.listIncidents();
            await client.getIncident('inc-1');
            await client.getPolicy();
            await client.listWebhooks();
            await client.getDetectionSettings();
            await client.createWebhook({ name: 'invented', url: 'https://example.com/hook', events: [] }).catch(() => undefined);
            await client.getActionPlan({ situation: 'invented' }).catch(() => undefined);
            await client.analyzeEmotions({ content: 'invented' }).catch(() => undefined);
            await client.detectNickname({ name: 'invented' }).catch(() => undefined);
            expect(fetchSpy.mock.calls.length).toBe(10);
            expect(keysSentIn(fetchSpy).every((key) => key === undefined)).toBe(true);
        });
    });

    describe('with retries', () => {
        let client: Tuteliq;
        beforeEach(() => {
            client = new Tuteliq('test-api-key', { timeout: 5000, retries: 3, retryDelay: 1 });
        });

        it('a JSON detection reuses one key across its retries, and the next call gets a new one', async () => {
            fetchSpy
                .mockResolvedValueOnce(serverError())
                .mockRejectedValueOnce(new TypeError('fetch failed'))
                .mockResolvedValueOnce(json({ unsafe: true, risk_score: 0.9 }))
                .mockResolvedValueOnce(json({ unsafe: false, risk_score: 0 }));

            await client.detectUnsafe({ content: 'invented' });
            await client.detectUnsafe({ content: 'invented' });

            const keys = keysSentIn(fetchSpy);
            expect(keys).toHaveLength(4);
            expect(keys[0]).toBeDefined();
            expect(keys[1]).toBe(keys[0]);
            expect(keys[2]).toBe(keys[0]);
            expect(keys[3]).toBeDefined();
            expect(keys[3]).not.toBe(keys[0]);
        });

        it('a multipart analysis reuses one key across its retries', async () => {
            fetchSpy
                .mockResolvedValueOnce(serverError())
                .mockResolvedValueOnce(json({ overall_risk_score: 0 }));

            await client.analyzeImage({ file, filename: 'a.png' });

            const keys = keysSentIn(fetchSpy);
            expect(keys).toHaveLength(2);
            expect(keys[0]).toBeDefined();
            expect(keys[1]).toBe(keys[0]);
        });

        it('a caller-supplied key is sent on every retry', async () => {
            fetchSpy
                .mockResolvedValueOnce(serverError())
                .mockResolvedValueOnce(json({ results: {}, summary: {} }));

            await client.analyseMulti({ content: 'invented', detections: ['bullying'], idempotencyKey: 'caller-key-9' }).catch(() => undefined);

            expect(keysSentIn(fetchSpy)).toEqual(['caller-key-9', 'caller-key-9']);
        });
    });
});

describe('newIdempotencyKey', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('builds a UUID v4 where the runtime has no crypto.randomUUID', async () => {
        const { newIdempotencyKey } = await import('../src/utils/idempotency.js');
        vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xff) });
        expect(newIdempotencyKey()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
        vi.stubGlobal('crypto', undefined);
        expect(newIdempotencyKey()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });
});
