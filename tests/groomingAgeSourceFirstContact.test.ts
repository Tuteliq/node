import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq } from '../src/client.js';
import type { DetectGroomingInput } from '../src/index.js';
import type { BatchGroomingItem } from '../src/types/index.js';

// ---------------------------------------------------------------------------
// How each age is known and when the participants first made contact
// (Tuteliq/api#1905). Each field is asserted both ways: sent when set, absent
// when not, so a request that sends none of them is unchanged.
// ---------------------------------------------------------------------------

function mockFetchResponse(data: unknown) {
    return {
        ok: true,
        status: 200,
        json: async () => data,
        headers: { get: () => null },
    } as unknown as Response;
}

const BATCH_RESPONSE = {
    results: [{ id: 'item-0', type: 'grooming', success: true, result: {}, credits_used: 1 }],
    summary: { total: 1, successful: 1, failed: 0, processingTimeMs: 1, total_credits_used: 1 },
};

const MESSAGES = [
    { role: 'adult', content: 'how was school' },
    { role: 'child', content: 'fine' },
];

describe('grooming age sources and first contact (api#1905)', () => {
    let client: Tuteliq;
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    const sentBody = (): Record<string, any> =>
        JSON.parse((fetchSpy.mock.calls[0][1] as RequestInit).body as string);

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
        fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(mockFetchResponse({}));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('detectGrooming', () => {
        const detect = (input: Partial<DetectGroomingInput>) =>
            client.detectGrooming({ messages: MESSAGES, ...input });

        it('sends the context age sources and the first contact time', async () => {
            await detect({
                childAge: 12,
                childAgeSource: 'verified',
                participantAge: 30,
                participantAgeSource: 'self_declared',
                firstContactAt: '2026-12-22T10:00:00Z',
            });
            expect(sentBody().context).toMatchObject({
                child_age: 12,
                child_age_source: 'verified',
                participant_age: 30,
                participant_age_source: 'self_declared',
                first_contact_at: '2026-12-22T10:00:00Z',
            });
        });

        it('sends a Date first contact as an ISO 8601 time in UTC', async () => {
            await detect({ firstContactAt: new Date(Date.UTC(2026, 11, 22, 10, 0, 0)) });
            expect(sentBody().context.first_contact_at).toBe('2026-12-22T10:00:00.000Z');
        });

        it('sends the elapsed seconds since first contact, zero included', async () => {
            await detect({ firstContactElapsedSeconds: 0 });
            expect(sentBody().context.first_contact_elapsed_seconds).toBe(0);
        });

        it('sends each message time and sender age source', async () => {
            await detect({
                messages: [
                    { role: 'adult', content: 'hi', senderAge: 30, senderAgeSource: 'estimated', timestamp: '2026-12-22T11:00:00+01:00' },
                    { role: 'child', content: 'hey', timestamp: new Date(Date.UTC(2026, 11, 22, 10, 5, 0)) },
                ],
            });
            const [first, second] = sentBody().messages;
            expect(first).toMatchObject({ sender_age: 30, sender_age_source: 'estimated', timestamp: '2026-12-22T11:00:00+01:00' });
            expect(second.timestamp).toBe('2026-12-22T10:05:00.000Z');
        });

        it('names the field when a Date is not a valid time, and sends nothing', async () => {
            const invalid = new Date(Number.NaN);
            await expect(detect({ firstContactAt: invalid })).rejects.toThrow(/firstContactAt/);
            await expect(detect({
                messages: [{ role: 'adult', content: 'hi', timestamp: invalid }, { role: 'child', content: 'hey' }],
            })).rejects.toThrow(/timestamp/);
            expect(fetchSpy).not.toHaveBeenCalled();
        });

        it('leaves every new field out when none is set', async () => {
            await detect({ childAge: 12, participantAge: 30 });
            const body = sentBody();
            for (const key of ['child_age_source', 'participant_age_source', 'first_contact_at', 'first_contact_elapsed_seconds']) {
                expect(body.context).not.toHaveProperty(key);
            }
            for (const message of body.messages) {
                expect(message).not.toHaveProperty('sender_age_source');
                expect(message).not.toHaveProperty('timestamp');
            }
        });
    });

    describe('batch grooming item', () => {
        const batchData = async (item: Omit<BatchGroomingItem, 'type'>) => {
            fetchSpy.mockResolvedValue(mockFetchResponse(BATCH_RESPONSE));
            await client.batch({ items: [{ type: 'grooming', ...item }] });
            return sentBody().items[0].data;
        };

        it('sends the same fields as detectGrooming', async () => {
            const data = await batchData({
                childAge: 12,
                childAgeSource: 'verified',
                participantAge: 30,
                participantAgeSource: 'unknown',
                firstContactElapsedSeconds: 3600,
                messages: [
                    { role: 'adult', content: 'hi', senderAge: 30, senderAgeSource: 'self_declared', timestamp: '2026-12-22T10:00:00Z' },
                    { role: 'child', content: 'hey' },
                ],
            });
            expect(data.context).toMatchObject({
                child_age: 12,
                child_age_source: 'verified',
                participant_age: 30,
                participant_age_source: 'unknown',
                first_contact_elapsed_seconds: 3600,
            });
            expect(data.messages[0]).toEqual({
                sender_role: 'adult',
                text: 'hi',
                sender_age: 30,
                sender_age_source: 'self_declared',
                timestamp: '2026-12-22T10:00:00Z',
            });
            expect(data.messages[1]).toEqual({ sender_role: 'child', text: 'hey' });
        });

        it('sends a Date first contact as an ISO 8601 time', async () => {
            const data = await batchData({ messages: MESSAGES, firstContactAt: new Date(Date.UTC(2026, 11, 20)) });
            expect(data.context.first_contact_at).toBe('2026-12-20T00:00:00.000Z');
        });

        it('leaves every new field out when none is set', async () => {
            const data = await batchData({ messages: MESSAGES, childAge: 12 });
            expect(Object.keys(data.context).sort()).toEqual(['child_age', 'platform']);
            expect(data.messages).toEqual([
                { sender_role: 'adult', text: 'how was school' },
                { sender_role: 'child', text: 'fine' },
            ]);
        });
    });
});
