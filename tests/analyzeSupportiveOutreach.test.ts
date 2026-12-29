import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq } from '../src/client.js';

function mockFetchResponse(data: unknown) {
    return { ok: true, status: 200, json: async () => data, headers: { get: () => null } } as unknown as Response;
}

const CLEAN_BULLYING = { is_bullying: false, severity: 'low', risk_score: 0.05, recommended_action: 'none' };
const CLEAN_UNSAFE = { unsafe: false, categories: [], severity: 'low', risk_score: 0.05, recommended_action: 'none' };

/**
 * `analyze()` accepts `supportiveOutreach` and forwards it to the detection it
 * fans out to that offers it (bullying). It was not on `AnalyzeInput`, and the sub-calls never sent it,
 * so a caller using `analyze()` could not opt in.
 */
describe('analyze() supportiveOutreach', () => {
    let client: Tuteliq;
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0, sdkUpdateNotice: 'silent' });
        fetchSpy = vi.spyOn(global, 'fetch')
            .mockResolvedValueOnce(mockFetchResponse(CLEAN_BULLYING))
            .mockResolvedValueOnce(mockFetchResponse(CLEAN_UNSAFE));
    });

    afterEach(() => { vi.restoreAllMocks(); });

    const bodies = () => fetchSpy.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)));

    it('sends it to the bullying detection when set, and not to unsafe, which does not offer it', async () => {
        await client.analyze({ content: 'hello', supportiveOutreach: true });
        const urls = fetchSpy.mock.calls.map(([url]) => String(url));
        const sent = bodies();
        expect(sent).toHaveLength(2);
        expect(sent[urls.findIndex(u => u.endsWith('/bullying'))].options?.supportive_outreach).toBe(true);
        expect(sent[urls.findIndex(u => u.endsWith('/unsafe'))].options?.supportive_outreach).toBeUndefined();
    });

    it('sends nothing when it is not set', async () => {
        await client.analyze({ content: 'hello' });
        for (const body of bodies()) expect(body.options?.supportive_outreach).toBeUndefined();
    });

    it('merges a supportive_outreach result as an action a person should take', async () => {
        fetchSpy.mockReset()
            .mockResolvedValueOnce(mockFetchResponse({ ...CLEAN_BULLYING, is_bullying: true, severity: 'high', risk_score: 0.8, recommended_action: 'supportive_outreach' }))
            .mockResolvedValueOnce(mockFetchResponse(CLEAN_UNSAFE));
        const result = await client.analyze({ content: 'hello', supportiveOutreach: true });
        expect(result.recommended_action).toBe('supportive_outreach');
    });
});
