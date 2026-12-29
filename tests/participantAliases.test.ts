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

function sentContext(spy: ReturnType<typeof vi.spyOn>): Record<string, any> {
    return JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string).context;
}

/**
 * The declared participants accept the API's own snake_case names too. SDK
 * versions before participant support forwarded them unchanged; the camelCase
 * translation then dropped them without an error.
 */
describe('declared participants: snake_case aliases', () => {
    let client: Tuteliq;

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('sends snake_case age_group and relationship_to_sender', async () => {
        const spy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(mockFetchResponse({}));
        await client.detectUnsafe({
            content: 'hello',
            context: {
                sender: { role: 'guardian', age_group: '35-44' },
                recipients: [{ role: 'child', age_group: '11-13', relationship_to_sender: 'child_of_sender' }],
            },
        });
        expect(sentContext(spy)).toMatchObject({
            sender: { role: 'guardian', age_group: '35-44' },
            recipients: [{ role: 'child', age_group: '11-13', relationship_to_sender: 'child_of_sender' }],
        });
    });

    it('still sends the camelCase names', async () => {
        const spy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(mockFetchResponse({}));
        await client.detectUnsafe({
            content: 'hello',
            context: {
                sender: { role: 'guardian', ageGroup: '35-44' },
                recipients: [{ role: 'child', ageGroup: '11-13', relationshipToSender: 'child_of_sender' }],
            },
        });
        expect(sentContext(spy)).toMatchObject({
            sender: { role: 'guardian', age_group: '35-44' },
            recipients: [{ role: 'child', age_group: '11-13', relationship_to_sender: 'child_of_sender' }],
        });
    });

    it('prefers the camelCase name when both are given', async () => {
        const spy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(mockFetchResponse({}));
        await client.detectUnsafe({
            content: 'hello',
            context: {
                sender: { ageGroup: '35-44', age_group: '18-24' },
                recipients: [{
                    ageGroup: '11-13', age_group: '14-17',
                    relationshipToSender: 'child_of_sender', relationship_to_sender: 'peer',
                }],
            },
        });
        const context = sentContext(spy);
        expect(context.sender).toEqual({ age_group: '35-44' });
        expect(context.recipients).toEqual([{ age_group: '11-13', relationship_to_sender: 'child_of_sender' }]);
    });

    it('forwards the other snake_case context keys, camelCase winning on a clash', async () => {
        const spy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(mockFetchResponse({}));
        await client.detectUnsafe({
            content: 'hello',
            context: {
                conversation_type: 'education',
                prior_messages: [{ role: 'user', text: 'hi' }],
                minor_disclosure_check: true,
                author_role: 'subject',
                conversationType: 'family',
            } as any,
        });
        expect(sentContext(spy)).toMatchObject({
            conversation_type: 'family',
            prior_messages: [{ role: 'user', text: 'hi' }],
            minor_disclosure_check: true,
            author_role: 'subject',
        });
    });

    it('sends a snake_case context age_group to the emotions route', async () => {
        const spy = vi.spyOn(global, 'fetch').mockResolvedValueOnce(mockFetchResponse({}));
        await client.analyzeEmotions({ content: 'hello', context: { age_group: '11-13' } as any });
        expect(sentContext(spy)).toEqual({ age_group: '11-13' });
    });
});
