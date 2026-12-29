import type { ContextInput, GroomingAgeAndContactFields, GroomingMessage } from './safety.js';

// Re-export all types
export * from './safety.js';
export * from './extraction.js';
export * from './analysis.js';
export * from './guidance.js';
export * from './reports.js';
export * from './policy.js';
export * from './account.js';
export * from './media.js';
export * from './webhooks.js';
export * from './pricing.js';
export * from './status.js';
export * from './fleet.js';
export * from './compliance.js';
export * from './voice-stream.js';
export * from './detection.js';
export * from './detection-fields.js';
export * from './verification.js';
export * from './synthetic.js';
export * from './encryption.js';
export * from './audit.js';
export * from './incidents.js';
export * from './automation.js';
export * from './settings.js';
export * from './intelligence.js';
export * from './safety-classification.js';

// =============================================================================
// Common Types
// =============================================================================

/**
 * Tracking fields for correlating requests with your systems
 */
export interface TrackingFields {
    /**
     * Your unique identifier for this request (e.g., message ID, user ID, session ID)
     * Maximum 255 characters. Echoed back in response and included in webhooks.
     */
    external_id?: string;
    /**
     * Your end-customer identifier for multi-tenant / B2B2C scenarios.
     * Maximum 255 characters. Echoed back in response and included in webhooks,
     * enabling you to route alerts to the correct customer from a single webhook endpoint.
     */
    customer_id?: string;
    /**
     * Custom key-value pairs for additional context
     * Stored with detection results and included in webhooks.
     */
    metadata?: Record<string, unknown>;
    /**
     * Per-call override of your account's incident logging setting.
     * When set, it takes precedence over the account-level flag for THIS request:
     * `true` forces the incident to be persisted, `false` suppresses persistence.
     * Omit to use your account default (which itself defaults to enabled).
     * Useful to suppress logging for test traffic or to opt specific calls in or out.
     */
    incident_moderation_enabled?: boolean;
    /**
     * When true, the result includes `incident_ids`: the incidents this request
     * recorded (possibly none), so you can review or close them from your own
     * tool. The response waits for the incidents to be written, so only ask
     * when you need the ids.
     */
    return_incident_ids?: boolean;
}

/**
 * On every call that can record an incident. The SDK sends one
 * `Idempotency-Key` per call, the same on each automatic retry, so a retried
 * request returns the incident the first attempt recorded instead of opening
 * another (within 24 hours, per account and harm category).
 */
export interface IdempotencyOption {
    /**
     * Your own key for this call (at most 255 characters), sent instead of
     * the generated one. Reuse it when you send the same request again
     * yourself, e.g. from a job queue, to keep a single incident.
     */
    idempotencyKey?: string;
}

export interface ApiError {
    error: {
        code: string;
        message: string;
        details?: unknown;
        suggestion?: string;
        links?: Record<string, string>;
        request_id?: string;
        retryable?: boolean;
        retry_after_ms?: number;
        status_url?: string;
        documentation_url?: string;
        degraded_components?: string[];
    };
}

export interface TuteliqOptions {
    /** Request timeout in milliseconds (defaults to 30000) */
    timeout?: number;
    /** Number of retry attempts (defaults to 3) */
    retries?: number;
    /** Initial retry delay in milliseconds (defaults to 1000) */
    retryDelay?: number;
    /**
     * `warn` (default) prints one console warning per process when the API reports
     * a newer SDK release; `silent` prints nothing. `client.sdkUpdate` is set either way.
     */
    sdkUpdateNotice?: 'warn' | 'silent';
    /** Called once per client when the API first reports a newer SDK release. */
    onSdkUpdate?: (update: import('../sdkVersion.js').SdkUpdate) => void;
}

export interface Usage {
    /** Total monthly message limit */
    limit: number;
    /** Messages used this month */
    used: number;
    /** Messages remaining this month */
    remaining: number;
}

export interface RateLimitInfo {
    /** Rate limit per minute */
    limit: number;
    /** Remaining requests this minute */
    remaining: number;
    /** Unix timestamp when limit resets */
    reset?: number;
}

// =============================================================================
// Usage Types
// =============================================================================

/**
 * GET /api/v1/usage/summary: one day's request counts for this API key, with
 * the tier's limits.
 *
 * Earlier versions of this type declared billing-period fields the API never
 * sent on this endpoint; they are kept below, deprecated, so existing code
 * still compiles. Billing-period figures are on `getUsageMonthly()`.
 */
export interface UsageSummary {
    apiKeyId: string;
    /** Current tier */
    tier: string;
    /** The day these counts cover, YYYY-MM-DD */
    date: string;
    usage: {
        totalRequests: number;
        successRequests: number;
        errorRequests: number;
    };
    quota: {
        requestsPerMinute: number;
        /** -1 = no limit */
        requestsPerMonth: number;
        /** -1 on paid tiers: there is no daily limit. A sandbox key reports its daily cap. */
        requestsPerDay: number;
        /** -1 when there is no daily limit */
        remainingToday: number;
    };
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().usage.used`. */
    messages_used?: number;
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().usage.limit`. */
    message_limit?: number;
    /** @deprecated Never sent by this endpoint. */
    purchased_credits?: number;
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().usage.limit`. */
    total_available?: number;
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().usage.percent_used`. */
    usage_percentage?: number;
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().billing.current_period_start`. */
    period_start?: string;
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().billing.current_period_end`. */
    period_end?: string;
    /** @deprecated Never sent by this endpoint. Use `getUsageMonthly().billing.days_remaining`. */
    days_remaining?: number;
}

/**
 * GET /api/v1/usage/quota, as the API actually returns it.
 *
 * Earlier versions of this type declared flat `rate_limit` / `remaining` /
 * `reset_in_seconds` fields the API never sent, so every consumer reading
 * them got `undefined` (the MCP server's quota tool printed "undefined/min").
 * The nested shape below is what is on the wire; `resetsInSeconds` was added
 * to the API on 2026-09-21 and is absent on older deployments.
 */
export interface UsageQuota {
    apiKeyId?: string;
    /** Current tier */
    tier: string;
    limits: {
        requestsPerMinute: number;
        /** -1 = unlimited */
        requestsPerMonth: number;
        /** -1 = unlimited */
        requestsPerDay: number;
    };
    current: {
        requestsThisMinute: number;
        requestsToday: number;
    };
    remaining: {
        requestsThisMinute: number;
        /** -1 = unlimited */
        requestsToday: number;
    };
    /** Seconds until the per-minute window resets. Absent on API versions before 2026-09-21. */
    resetsInSeconds?: number;
}

/** A single day's usage data. */
export interface UsageDay {
    /** Date in YYYY-MM-DD format */
    date: string;
    /** Total requests on this day */
    total_requests: number;
    /** Successful requests */
    success_requests: number;
    /** Failed requests */
    error_requests: number;
}

/** Result from `GET /api/v1/usage/history`. */
export interface UsageHistoryResult {
    /** API key ID */
    api_key_id: string;
    /** Daily usage data */
    days: UsageDay[];
}

/** Result from `GET /api/v1/usage/by-tool`. */
export interface UsageByToolResult {
    /** Date in YYYY-MM-DD format */
    date: string;
    /** Request counts per tool */
    tools: Record<string, number>;
    /** Request counts per endpoint */
    endpoints: Record<string, number>;
}

/** Result from `GET /api/v1/usage/monthly`. */
export interface UsageMonthlyResult {
    /** Current tier */
    tier: string;
    /** Tier display name */
    tier_display_name: string;
    /** Billing period info */
    billing: {
        current_period_start: string;
        current_period_end: string;
        days_remaining: number;
    };
    /** Monthly usage stats */
    usage: {
        used: number;
        limit: number;
        remaining: number;
        percent_used: number;
    };
    /** Rate limit info */
    rate_limit: {
        requests_per_minute: number;
    };
    /** Upgrade recommendations (null if not applicable) */
    recommendations: {
        should_upgrade: boolean;
        reason: string;
        suggested_tier: string;
        upgrade_url: string;
    } | null;
    /** Useful links */
    links: {
        dashboard: string;
        pricing: string;
        buy_credits: string;
    };
    /**
     * Present only on an enterprise verification plan. `usage.used` and
     * `usage.limit` then count verifications rather than credits, and
     * `tier_display_name` is the plan name.
     */
    verification?: VerificationUsage;
}

/** Verification allowance for the current period (enterprise verification plans). */
export interface VerificationUsage {
    /** YYYY-MM */
    period: string;
    usage_timezone: string;
    next_period_start: string;
    included_per_month: number;
    included_used: number;
    /** Verifications taken from packs this period */
    pack_used: number;
    /** Remaining balance across your verification packs */
    packs_remaining: number;
    remaining: number;
    limit_reached: boolean;
    /** Completed verifications this period */
    total: number;
    /** Verifications started and not finished yet */
    in_progress: number;
    sandbox_count: number;
    /** Per API key: completed and sandbox counts */
    by_key: Record<string, { total: number; sandbox: number }>;
}

// =============================================================================
// Batch Types
// =============================================================================

/**
 * Analysis types accepted by POST /api/v1/batch/analyze.
 *
 * All of them take a single `text` except `grooming` and `emotions`, which
 * take a message array (with different per-message field names — see
 * `BatchGroomingItem` / `BatchEmotionsItem`).
 */
export const BATCH_TEXT_TYPES = [
    'bullying',
    'unsafe',
    'social_engineering',
    'app_fraud',
    'romance_scam',
    'mule_recruitment',
    'gambling_harm',
    'coercive_control',
    'vulnerability_exploitation',
    'radicalisation',
] as const;

export type BatchTextType = (typeof BATCH_TEXT_TYPES)[number];

export type BatchAnalysisType = BatchTextType | 'grooming' | 'emotions';

export interface BatchItemBase {
    /**
     * Your identifier for this item. The API requires one per item; when it is
     * omitted the SDK generates a positional id (`item-0`, `item-1`, …) so the
     * request stays valid. It is what the API echoes back on each result.
     *
     * This is NOT `external_id`: `id` addresses the item inside this one batch
     * request, `external_id` is your own record's identifier for correlation
     * and is echoed back untouched.
     */
    id?: string;
    /**
     * Optional context - string shorthand or detailed object, as on the
     * single-item methods. Emotions items use only `ageGroup`.
     */
    context?: ContextInput;
    /** Optional external ID for correlation */
    external_id?: string;
}

export interface BatchTextItem extends BatchItemBase {
    /** Analysis type to perform */
    type: BatchTextType;
    /** Content to analyze */
    content: string;
}

/** A batch grooming message: the `GroomingMessage` fields the batch route reads. */
export type BatchGroomingMessage = Pick<GroomingMessage, 'role' | 'content' | 'timestamp' | 'senderAge' | 'senderAgeSource'>;

export interface BatchGroomingItem extends BatchItemBase, GroomingAgeAndContactFields {
    /** Grooming analysis type */
    type: 'grooming';
    /** Messages to analyze for grooming patterns */
    messages: BatchGroomingMessage[];
    /** Age of the child */
    childAge?: number;
    /** Optional age of the non-minor participant, as on `detectGrooming`. */
    participantAge?: number;
}

export interface BatchEmotionsItem extends BatchItemBase {
    /** Emotion analysis type */
    type: 'emotions';
    /**
     * Conversation to analyze. The emotions endpoint is message-based; pass
     * `content` instead for a single message and the SDK wraps it.
     */
    messages?: Array<{ sender: string; content: string }>;
    /** Single message to analyze, wrapped into a one-message conversation. */
    content?: string;
}

export type BatchItem = BatchTextItem | BatchGroomingItem | BatchEmotionsItem;

export interface BatchAnalyzeInput extends IdempotencyOption {
    /** Items to analyze (max 50) */
    items: BatchItem[];
    /** Process items in parallel (default: true) */
    parallel?: boolean;
    /** @deprecated Not accepted by the API and not sent; items always fail independently. */
    continueOnError?: boolean;
}

export interface BatchResultItem {
    /** Index of the item in the original array */
    index: number;
    /** The item id (yours if you supplied one, otherwise the generated `item-N`) */
    id: string;
    /** Analysis type that was run */
    type: BatchAnalysisType;
    /** Whether analysis succeeded */
    success: boolean;
    /** Analysis result (if successful) */
    result?: unknown;
    /** Error message (if failed) */
    error?: string;
    /** Error code (if failed), as on an error response */
    error_code?: string;
    /** Credits consumed by this item (if successful) */
    credits_used?: number;
    /** External ID (if provided) */
    external_id?: string;
}

export interface BatchAnalyzeResult {
    /** Individual results */
    results: BatchResultItem[];
    /** Summary statistics */
    summary: {
        total: number;
        successful: number;
        failed: number;
        /** Total credits consumed across all items */
        total_credits_used?: number;
    };
    /** Total processing time in ms */
    processing_time_ms: number;
}

export interface RequestMeta {
    /** Request correlation ID */
    requestId: string;
    /** Request latency in milliseconds */
    latencyMs: number;
    /** Current usage stats */
    usage?: Usage;
}

/**
 * @deprecated Use `TuteliqOptions` instead. The API key is passed as the first
 * argument to the `Tuteliq` constructor, not as an option.
 */
export type TuteliqClientOptions = TuteliqOptions;
