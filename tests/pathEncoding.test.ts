import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq } from '../src/client.js';
import type { ConsentType, UpdateBreachInput, UpdateWebhookInput } from '../src/types/index.js';

/**
 * An id the caller passes is one path segment. A value carrying `/`, `..`
 * or `?` must stay inside that segment, so it can never address a
 * different endpoint with the caller's key.
 */

const HOSTILE_ID = '../admin/x?y=1#z';
const ENCODED = encodeURIComponent(HOSTILE_ID);

function okResponse(): Response {
    return {
        ok: true,
        status: 200,
        json: async () => ({}),
        text: async () => '{}',
        headers: { get: () => null },
    } as unknown as Response;
}

describe('Tuteliq: ids in request paths', () => {
    let client: Tuteliq;

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const cases: Array<[string, (c: Tuteliq) => Promise<unknown>, string]> = [
        ['withdrawConsent', (c) => c.withdrawConsent(HOSTILE_ID as ConsentType), `/api/v1/account/consent/${ENCODED}`],
        ['getBreach', (c) => c.getBreach(HOSTILE_ID), `/api/v1/admin/breach/${ENCODED}`],
        ['updateBreachStatus', (c) => c.updateBreachStatus(HOSTILE_ID, {} as UpdateBreachInput), `/api/v1/admin/breach/${ENCODED}`],
        ['updateWebhook', (c) => c.updateWebhook(HOSTILE_ID, {} as UpdateWebhookInput), `/api/v1/webhooks/${ENCODED}`],
        ['deleteWebhook', (c) => c.deleteWebhook(HOSTILE_ID), `/api/v1/webhooks/${ENCODED}`],
        ['regenerateWebhookSecret', (c) => c.regenerateWebhookSecret(HOSTILE_ID), `/api/v1/webhooks/${ENCODED}/regenerate-secret`],
        ['getVerificationSession', (c) => c.getVerificationSession(HOSTILE_ID), `/api/v1/verify/session/${ENCODED}`],
        ['cancelVerificationSession', (c) => c.cancelVerificationSession(HOSTILE_ID), `/api/v1/verify/session/${ENCODED}`],
        ['getAgeVerification', (c) => c.getAgeVerification(HOSTILE_ID), `/api/v1/verify/age/${ENCODED}`],
        ['getIdentityVerification', (c) => c.getIdentityVerification(HOSTILE_ID), `/api/v1/verify/identity/${ENCODED}`],
    ];

    it.each(cases)('%s keeps the id in one path segment', async (_name, call, path) => {
        const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(okResponse());
        await call(client).catch(() => undefined);
        expect(fetchSpy).toHaveBeenCalled();
        expect(fetchSpy.mock.calls[0][0]).toBe(`https://api.tuteliq.ai${path}`);
    });
});
