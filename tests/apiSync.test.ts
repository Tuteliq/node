import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq } from '../src/client.js';
import { RateLimitError, ServerError, ValidationError } from '../src/errors.js';
import { isActionable, strongestAction, toRecommendedAction } from '../src/types/safety.js';

// ---------------------------------------------------------------------------
// Request fields and error fields added to the API after v3.3.0 (#86). Each
// request field is asserted both ways: sent when set, absent when not, so the
// API's own default applies.
// ---------------------------------------------------------------------------

function mockFetchResponse(data: unknown, init: { ok?: boolean; status?: number; headers?: Record<string, string> } = {}) {
    const headers = init.headers ?? {};
    return {
        ok: init.ok ?? true,
        status: init.status ?? 200,
        json: async () => data,
        headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    } as unknown as Response;
}

type FetchSpy = ReturnType<typeof vi.spyOn>;

function sentBody(spy: FetchSpy): Record<string, any> {
    return JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
}

function sentForm(spy: FetchSpy): FormData {
    return (spy.mock.calls[0][1] as RequestInit).body as FormData;
}

function sentUrl(spy: FetchSpy): URL {
    return new URL(spy.mock.calls[0][0] as string);
}

const file = Buffer.from('fake bytes');
const GIF = { type: 'gif' as const, title: 'waving cat', tags: ['hello', 'wave'], emoji: '👋' };

describe('API sync (#86)', () => {
    let client: Tuteliq;
    let fetchSpy: FetchSpy;

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
        fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(mockFetchResponse({}));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('conversation_id on JSON detection routes', () => {
        const cases: Array<[string, (id?: string) => Promise<unknown>]> = [
            ['detectSocialEngineering', (id) => client.detectSocialEngineering({ content: 'hi', conversation_id: id })],
            ['detectDistressSignals', (id) => client.detectDistressSignals({ content: 'hi', conversation_id: id })],
            ['detectBullying', (id) => client.detectBullying({ content: 'hi', conversation_id: id })],
            ['detectGrooming', (id) => client.detectGrooming({ messages: [{ role: 'child', content: 'hi' }], conversation_id: id })],
            ['detectUnsafe', (id) => client.detectUnsafe({ content: 'hi', conversation_id: id })],
            ['analyseMulti', (id) => client.analyseMulti({ content: 'hi', detections: ['bullying'], conversation_id: id })],
            ['detectSyntheticText', (id) => client.detectSyntheticText({ content: 'hi', conversation_id: id })],
        ];

        it.each(cases)('%s sends conversation_id when set', async (_name, call) => {
            await call('thread-42');
            expect(sentBody(fetchSpy).conversation_id).toBe('thread-42');
        });

        it.each(cases)('%s leaves conversation_id out when not set', async (_name, call) => {
            await call(undefined);
            expect(sentBody(fetchSpy)).not.toHaveProperty('conversation_id');
        });
    });

    describe('conversation_id on multipart routes', () => {
        const cases: Array<[string, (id?: string) => Promise<unknown>]> = [
            ['analyzeVoice', (id) => client.analyzeVoice({ file, filename: 'a.mp3', conversation_id: id })],
            ['analyzeImage', (id) => client.analyzeImage({ file, filename: 'a.png', conversation_id: id })],
            ['analyzeVideo', (id) => client.analyzeVideo({ file, filename: 'a.mp4', conversation_id: id })],
            ['analyzeDocument', (id) => client.analyzeDocument({ file, filename: 'a.pdf', conversation_id: id })],
            ['detectSyntheticImage', (id) => client.detectSyntheticImage({ file, filename: 'a.png', conversation_id: id })],
            ['detectSyntheticAudio', (id) => client.detectSyntheticAudio({ file, filename: 'a.mp3', conversation_id: id })],
            ['detectSyntheticVideo', (id) => client.detectSyntheticVideo({ file, filename: 'a.mp4', conversation_id: id })],
        ];

        it.each(cases)('%s sends conversation_id when set', async (_name, call) => {
            await call('thread-42');
            expect(sentForm(fetchSpy).get('conversation_id')).toBe('thread-42');
        });

        it.each(cases)('%s leaves conversation_id out when not set', async (_name, call) => {
            await call(undefined);
            expect(sentForm(fetchSpy).has('conversation_id')).toBe(false);
        });
    });

    describe('supportiveOutreach', () => {
        const cases: Array<[string, (on?: boolean) => Promise<unknown>]> = [
            ['detectBullying', (on) => client.detectBullying({ content: 'hi', supportiveOutreach: on })],
            ['detectCoerciveControl', (on) => client.detectCoerciveControl({ content: 'hi', supportiveOutreach: on })],
            ['analyseMulti', (on) => client.analyseMulti({ content: 'hi', detections: ['bullying'], supportiveOutreach: on })],
        ];

        it.each(cases)('%s sends options.supportive_outreach when true', async (_name, call) => {
            await call(true);
            expect(sentBody(fetchSpy).options.supportive_outreach).toBe(true);
        });

        it.each(cases)('%s sends nothing when unset or false', async (_name, call) => {
            await call(undefined);
            expect(sentBody(fetchSpy).options?.supportive_outreach).toBeUndefined();
            fetchSpy.mockClear();
            await call(false);
            expect(sentBody(fetchSpy).options?.supportive_outreach).toBeUndefined();
        });
    });

    describe('extract', () => {
        const cases: Array<[string, (kinds?: Array<'links' | 'age_statements'>) => Promise<unknown>]> = [
            ['detectBullying', (k) => client.detectBullying({ content: 'hi', extract: k })],
            ['detectGrooming', (k) => client.detectGrooming({ messages: [{ role: 'child', content: 'hi' }], extract: k })],
            ['detectUnsafe', (k) => client.detectUnsafe({ content: 'hi', extract: k })],
            ['analyseMulti', (k) => client.analyseMulti({ content: 'hi', detections: ['bullying'], extract: k })],
        ];

        it.each(cases)('%s sends options.extract when it lists kinds', async (_name, call) => {
            await call(['links', 'age_statements']);
            expect(sentBody(fetchSpy).options.extract).toEqual(['links', 'age_statements']);
        });

        it.each(cases)('%s sends nothing for an empty or missing list', async (_name, call) => {
            await call(undefined);
            expect(sentBody(fetchSpy).options?.extract).toBeUndefined();
            fetchSpy.mockClear();
            await call([]);
            expect(sentBody(fetchSpy).options?.extract).toBeUndefined();
        });
    });

    describe('message media', () => {
        it('sends media on the message of a unified detection', async () => {
            await client.detectSocialEngineering({ content: 'hi', media: [GIF] });
            expect(sentBody(fetchSpy).media).toEqual([GIF]);
        });

        it('sends media on analyseMulti', async () => {
            await client.analyseMulti({ content: 'hi', detections: ['bullying'], media: [GIF] });
            expect(sentBody(fetchSpy).media).toEqual([GIF]);
        });

        it('leaves media out when not set', async () => {
            await client.detectSocialEngineering({ content: 'hi' });
            expect(sentBody(fetchSpy)).not.toHaveProperty('media');
        });

        it('sends media on earlier turns', async () => {
            await client.detectBullying({
                content: 'hi',
                context: { priorMessages: [{ role: 'contact', text: 'look', media: [GIF] }] },
            });
            expect(sentBody(fetchSpy).context.prior_messages[0].media).toEqual([GIF]);
        });

        it('sends media and sender_id on grooming messages, and leaves them out when not set', async () => {
            await client.detectGrooming({
                messages: [
                    { role: 'adult', content: 'hi', senderId: 'u1', media: [GIF] },
                    { role: 'child', content: 'hey' },
                ],
            });
            const [first, second] = sentBody(fetchSpy).messages;
            expect(first.sender_id).toBe('u1');
            expect(first.media).toEqual([GIF]);
            expect(second).not.toHaveProperty('sender_id');
            expect(second).not.toHaveProperty('media');
        });
    });

    describe('listIncidents lane', () => {
        it('sends lane as a query parameter when set', async () => {
            await client.listIncidents({ lane: 'support' });
            expect(sentUrl(fetchSpy).searchParams.get('lane')).toBe('support');
        });

        it('leaves lane out when not set, so the moderation queue is listed', async () => {
            await client.listIncidents({});
            expect(sentUrl(fetchSpy).searchParams.has('lane')).toBe(false);
        });
    });

    describe('verification session document_country', () => {
        const SESSION = { session_id: 's', mobile_url: 'https://x', expires_at: 1, mode: 'age' };

        it('sends document_country when set', async () => {
            fetchSpy.mockResolvedValue(mockFetchResponse(SESSION));
            await client.createVerificationSession({ mode: 'age', document_country: 'SE' });
            expect(sentBody(fetchSpy).document_country).toBe('SE');
        });

        it('leaves document_country out when not set', async () => {
            fetchSpy.mockResolvedValue(mockFetchResponse(SESSION));
            await client.createVerificationSession({ mode: 'age' });
            expect(sentBody(fetchSpy)).not.toHaveProperty('document_country');
        });
    });

    describe('documented error fields', () => {
        const envelope = {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Try again shortly',
            request_id: 'req_1',
            retryable: true,
            retry_after_ms: 5000,
            status_url: 'https://tuteliq.ai/status',
            documentation_url: 'https://docs.tuteliq.ai/error-handling',
            degraded_components: ['detection'],
        };

        it('exposes retryable, retry delay, status and docs links and degraded components', async () => {
            fetchSpy.mockResolvedValue(mockFetchResponse({ error: envelope }, { ok: false, status: 503 }));
            const error = await client.detectBullying({ content: 'hi' }).catch((e) => e);
            expect(error).toBeInstanceOf(ServerError);
            expect(error.requestId).toBe('req_1');
            expect(error.retryable).toBe(true);
            expect(error.retryAfterMs).toBe(5000);
            expect(error.statusUrl).toBe('https://tuteliq.ai/status');
            expect(error.documentationUrl).toBe('https://docs.tuteliq.ai/error-handling');
            expect(error.degradedComponents).toEqual(['detection']);
        });

        it('leaves them undefined when an older API does not send them', async () => {
            fetchSpy.mockResolvedValue(mockFetchResponse({ error: { code: 'X', message: 'bad' } }, { ok: false, status: 400 }));
            const error = await client.detectBullying({ content: 'hi' }).catch((e) => e);
            expect(error).toBeInstanceOf(ValidationError);
            expect(error.retryable).toBeUndefined();
            expect(error.retryAfterMs).toBeUndefined();
            expect(error.documentationUrl).toBeUndefined();
        });

        it('fills RateLimitError.retryAfter from retry_after_ms when the header is missing', async () => {
            const body = { error: { code: 'RATE_LIMIT', message: 'slow down', retryable: true, retry_after_ms: 1500 } };
            fetchSpy.mockResolvedValue(mockFetchResponse(body, { ok: false, status: 429 }));
            const error = await client.detectBullying({ content: 'hi' }).catch((e) => e);
            expect(error).toBeInstanceOf(RateLimitError);
            expect(error.retryAfter).toBe(2);
        });

        it('prefers the Retry-After header for RateLimitError.retryAfter', async () => {
            const body = { error: { code: 'RATE_LIMIT', message: 'slow down', retry_after_ms: 1500 } };
            fetchSpy.mockResolvedValue(mockFetchResponse(body, { ok: false, status: 429, headers: { 'retry-after': '30' } }));
            const error = await client.detectBullying({ content: 'hi' }).catch((e) => e);
            expect(error.retryAfter).toBe(30);
        });
    });
});

describe('supportive_outreach action', () => {
    it('is recognised', () => {
        expect(toRecommendedAction('supportive_outreach')).toBe('supportive_outreach');
    });

    it('asks for a person, as the review it replaces does', () => {
        expect(isActionable('supportive_outreach')).toBe(true);
    });

    it('ranks with flag_for_review, and flag_for_review wins a tie in either order', () => {
        expect(strongestAction(['monitor', 'supportive_outreach'])).toBe('supportive_outreach');
        expect(strongestAction(['supportive_outreach', 'flag_for_review'])).toBe('flag_for_review');
        expect(strongestAction(['flag_for_review', 'supportive_outreach'])).toBe('flag_for_review');
        expect(strongestAction(['supportive_outreach', 'block'])).toBe('block');
    });
});
