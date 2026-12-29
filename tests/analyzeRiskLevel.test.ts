import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq } from '../src/client.js';

function mockFetchResponse(data: unknown) {
    return {
        ok: true,
        status: 200,
        json: async () => data,
        headers: { get: () => null },
    } as unknown as Response;
}

const CLEAN_BULLYING = { is_bullying: false, severity: 'low', risk_score: 0.05, recommended_action: 'none' };
const CLEAN_UNSAFE = { unsafe: false, categories: [], severity: 'low', risk_score: 0.05, recommended_action: 'none' };

/**
 * `analyze()` merges its sub-results' own levels. It used to derive the level
 * from score bands alone, so a `high` sub-result scored 0.9 came back
 * `critical`: more severe than anything a detector returned.
 */
describe('analyze() risk_level', () => {
    let client: Tuteliq;

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    function respond(bullying: unknown, unsafe: unknown) {
        vi.spyOn(global, 'fetch')
            .mockResolvedValueOnce(mockFetchResponse(bullying))
            .mockResolvedValueOnce(mockFetchResponse(unsafe));
    }

    it('is never more severe than the most severe sub-result', async () => {
        respond(CLEAN_BULLYING, {
            unsafe: true, categories: ['violence'], severity: 'high', risk_score: 0.9, recommended_action: 'block',
        });

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('high');
        expect(result.risk_score).toBe(0.9);
        expect(result.recommended_action).toBe('block');
    });

    it('is critical when a sub-result is critical', async () => {
        respond(
            { is_bullying: true, severity: 'medium', risk_score: 0.6, recommended_action: 'flag_for_review' },
            { unsafe: true, categories: ['self_harm'], severity: 'critical', risk_score: 0.8, recommended_action: 'immediate_intervention' },
        );

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('critical');
    });

    it('takes the most severe of two findings', async () => {
        respond(
            { is_bullying: true, severity: 'medium', risk_score: 0.95, recommended_action: 'flag_for_review' },
            { unsafe: true, categories: ['violence'], severity: 'high', risk_score: 0.7, recommended_action: 'block' },
        );

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('high');
    });

    it('is safe when neither sub-result found anything', async () => {
        respond(CLEAN_BULLYING, CLEAN_UNSAFE);

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('safe');
        expect(result.recommended_action).toBe('none');
    });

    it('counts a sub-result whose only finding is its action', async () => {
        respond(
            { is_bullying: false, severity: 'low', risk_score: 0.2, recommended_action: 'monitor' },
            CLEAN_UNSAFE,
        );

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('low');
    });

    it('uses the one detector it ran', async () => {
        const spy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(mockFetchResponse({
            unsafe: true, categories: ['violence'], severity: 'high', risk_score: 0.9, recommended_action: 'block',
        }));

        const result = await client.analyze({ content: 'hello', include: ['unsafe'] });

        expect(spy).toHaveBeenCalledTimes(1);
        expect(result.bullying).toBeUndefined();
        expect(result.risk_level).toBe('high');
    });

    it('falls back to the score for a finding without a severity', async () => {
        respond(
            { is_bullying: true, risk_score: 0.75, recommended_action: 'flag_for_review' },
            CLEAN_UNSAFE,
        );

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('high');
    });

    it('reads a finding without a severity and with a low score as low, never safe', async () => {
        respond(
            { is_bullying: true, risk_score: 0.1, recommended_action: 'monitor' },
            CLEAN_UNSAFE,
        );

        const result = await client.analyze('hello');

        expect(result.risk_level).toBe('low');
    });
});
