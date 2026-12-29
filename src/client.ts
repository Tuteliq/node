import { SDK_HEADER, SDK_HEADER_VALUE, readSdkUpdate, warnSdkUpdateOnce, type SdkUpdate } from './sdkVersion.js';
import {
    TuteliqOptions,
    Usage,
    RateLimitInfo,
    ApiError,
    // Safety types
    DetectBullyingInput,
    BullyingResult,
    DetectGroomingInput,
    GroomingAgeAndContactFields,
    GroomingResult,
    DetectUnsafeInput,
    UnsafeResult,
    AnalyzeInput,
    AnalyzeResult,
    ContextInput,
    // Analysis types
    AnalyzeEmotionsInput,
    EmotionsResult,
    // Guidance types
    GetActionPlanInput,
    ActionPlanResult,
    // Report types
    GenerateReportInput,
    ReportResult,
    // Policy types
    PolicyConfig,
    PolicyConfigResponse,
    // Usage types
    UsageSummary,
    UsageQuota,
    // Batch types
    BatchAnalyzeInput,
    BatchAnalyzeResult,
    BatchAnalysisType,
    BatchItem,
    BatchGroomingMessage,
    BatchResultItem,
    // Account types
    AccountDeletionResult,
    AccountExportResult,
    RecordConsentInput,
    ConsentStatusResult,
    ConsentActionResult,
    ConsentType,
    RectifyDataInput,
    RectifyDataResult,
    AuditLogsResult,
    GetAuditLogsOptions,
    // Breach types
    LogBreachInput,
    LogBreachResult,
    BreachListResult,
    BreachResult,
    UpdateBreachInput,
    GetBreachesOptions,
    // API key quota
    ApiKeyQuota,
    // Status, fleet, DSA transparency report
    ApiStatus,
    PingResult,
    ComponentPing,
    FleetResult,
    FleetDeviceResult,
    DsaTransparencyReportInput,
    DsaTransparencyReport,
    // Media types
    AnalyzeVoiceInput,
    VoiceAnalysisResult,
    AnalyzeImageInput,
    ImageAnalysisResult,
    // Webhook types
    WebhookListResult,
    CreateWebhookInput,
    CreateWebhookResult,
    UpdateWebhookInput,
    UpdateWebhookResult,
    DeleteWebhookResult,
    TestWebhookResult,
    RegenerateSecretResult,
    // Pricing types
    PricingResult,
    PricingDetailsResult,
    // Usage types
    UsageHistoryResult,
    UsageByToolResult,
    UsageMonthlyResult,
    // Detection types
    DetectionInput,
    AnalyseMultiInput,
    AnalyseMultiResult,
    SocialEngineeringResult,
    AppFraudResult,
    RomanceScamResult,
    MuleRecruitmentResult,
    GamblingHarmResult,
    CoerciveControlResult,
    VulnerabilityExploitationResult,
    RadicalisationResult,
    DistressSignalsResult,
    TFGBVResult,
    DetectNicknameInput,
    NicknameResult,
    DeclaredRecipient,
    TextDetectionRequestFields,
    ConversationGrouping,
    SupportiveOutreachOption,
    ExtractionRequestFields,
    Audience,
    // Video types
    AnalyzeVideoInput,
    VideoAnalysisResult,
    // Document types
    AnalyzeDocumentInput,
    DocumentAnalysisResult,
    // Voice stream types
    VoiceStreamConfig,
    VoiceStreamHandlers,
    VoiceStreamSession,
    // Verification types
    CreateVerificationSessionInput,
    VerificationSession,
    VerificationSessionResult,
    VerificationRetrieveResult,
    AgeVerificationRetrieveResult,
    IdentityRetrieveResult,
    GetVerificationConfigInput,
    VerificationConfig,
    // Synthetic content types
    DetectSyntheticTextInput,
    SyntheticTextResult,
    DetectSyntheticImageInput,
    SyntheticImageResult,
    DetectSyntheticAudioInput,
    SyntheticAudioResult,
    DetectSyntheticVideoInput,
    SyntheticVideoResult,
    SyntheticProfile,
    VerifyImageMatchInput,
    VerifyImageMatchResult,
    SafetyClassification,
    SafetyClassificationResult,
    // Customer-managed encryption keys
    RegisterEncryptionKeyInput,
    CustomerEncryptionKey,
    RevokeEncryptionKeyResult,
    // EU AI Act audit receipts + moderator review
    AuditReceipt,
    ReviewIncidentInput,
    ReviewIncidentResult,
    BatchReviewIncidentsInput,
    BatchReviewIncidentsResult,
    ListIncidentsInput,
    ListIncidentsResult,
    IncidentDetail,
    IncidentsOverviewInput,
    IncidentsOverview,
    IncidentTrendsInput,
    IncidentTrends,
    // Policy automation rules
    CreatePolicyRuleInput,
    UpdatePolicyRuleInput,
    ListPolicyRulesResult,
    PolicyRuleResult,
    DeletePolicyRuleResult,
    EvaluatePolicyRulesInput,
    EvaluatePolicyRulesResult,
    // Detection settings
    DetectionSettings,
    UpdateDetectionSettingsInput,
    UpdateDetectionSettingsResult,
    ResetDetectionSettingsResult,
    // Threat intelligence
    IntelligenceTrendsOptions,
    IntelligenceTrendsResult,
    EmergingThreatsResult,
    WeeklyDigestResult,
    RiskTrendsResult,
    // Retries
    IdempotencyOption,
} from './types/index.js';

import { strongestAction } from './types/safety.js';

import {
    TuteliqError,
    AuthenticationError,
    RateLimitError,
    ValidationError,
    NotFoundError,
    ServerError,
    TimeoutError,
    NetworkError,
    QuotaExceededError,
    TierAccessError,
    VerificationLimitError,
    type ErrorMeta,
} from './errors.js';

import { withRetry } from './utils/retry.js';
import { newIdempotencyKey } from './utils/idempotency.js';
import { createVoiceStream } from './voice-stream.js';
import { resolvePlatform } from './utils/platform.js';

/** Tuteliq API endpoint - locked to official server */
const API_BASE_URL = 'https://api.tuteliq.ai';

const DEFAULT_TIMEOUT = 30000;
const DEFAULT_RETRIES = 3;
const DEFAULT_RETRY_DELAY = 1000;

// Input limits to prevent abuse
const MAX_CONTENT_LENGTH = 50000;  // 50KB max content
const MAX_MESSAGES_COUNT = 100;    // Max messages per request
const MAX_NICKNAME_LENGTH = 64;    // Max display name length for detectNickname
const ACTION_PLAN_AUDIENCES: readonly Audience[] = ['child', 'parent', 'platform'];
const COUNTRY_CODE_PATTERN = /^[A-Za-z]{2}$/;  // ISO 3166-1 alpha-2

type RiskLevel = AnalyzeResult['risk_level'];
const RISK_LEVEL_RANK: Record<RiskLevel, number> = { safe: 0, low: 1, medium: 2, high: 3, critical: 4 };
const SEVERITY_LEVELS: readonly string[] = ['low', 'medium', 'high', 'critical'];

/**
 * Tuteliq - AI-powered child safety analysis
 *
 * @example
 * ```typescript
 * import { Tuteliq } from '@tuteliq/sdk'
 *
 * const tuteliq = new Tuteliq(process.env.TUTELIQ_API_KEY)
 *
 * // Detect bullying
 * const result = await tuteliq.detectBullying({
 *   content: "You're not welcome here",
 *   context: 'chat'
 * })
 *
 * if (result.is_bullying) {
 *   console.log('Severity:', result.severity)
 *   console.log('Rationale:', result.rationale)
 * }
 *
 * // Check usage
 * console.log(tuteliq.usage) // { limit: 10000, used: 5234, remaining: 4766 }
 * ```
 */

/**
 * MIME type for an upload, derived from its filename.
 *
 * `new Blob([buffer])` carries no type, so the multipart part goes out as
 * application/octet-stream and the API rejects it against its per-endpoint
 * allowlist — which broke every Buffer upload, i.e. the documented
 * `readFileSync(...)` pattern. Only pre-typed Blob/File inputs worked.
 *
 * Type also decides behaviour, not just admission: image/gif tells the API to
 * decode the animation and analyse its frames rather than treat it as a still.
 */
const UPLOAD_MIME_TYPES: Record<string, string> = {
    // images
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp',
    // audio
    mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/m4a',
    ogg: 'audio/ogg', flac: 'audio/flac',
    // video
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo',
    // documents
    pdf: 'application/pdf',
};

export function mimeTypeForFilename(filename: string): string | undefined {
    const ext = filename.toLowerCase().split('.').pop();
    return ext ? UPLOAD_MIME_TYPES[ext] : undefined;
}

/** Base64 for a JSON image field; a string is taken as already encoded. */
function toBase64(image: Buffer | Uint8Array | string): string {
    if (typeof image === 'string') return image;
    return Buffer.from(image.buffer, image.byteOffset, image.byteLength).toString('base64');
}

/** True when `bytes` holds `ascii` at `offset`. */
function holds(bytes: Uint8Array, offset: number, ascii: string): boolean {
    if (bytes.length < offset + ascii.length) return false;
    for (let i = 0; i < ascii.length; i++) if (bytes[offset + i] !== ascii.charCodeAt(i)) return false;
    return true;
}

/**
 * MIME type for an upload, read from its first bytes: the file signature of
 * each type the upload methods accept. For a filename with no extension we
 * know (`upload`, `photo`), which would otherwise go out untyped and be
 * refused. Undefined when the bytes match none of them.
 */
export function mimeTypeForBytes(bytes: Uint8Array): string | undefined {
    if (holds(bytes, 0, '\x89PNG\r\n\x1a\n')) return 'image/png';
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (holds(bytes, 0, 'GIF87a') || holds(bytes, 0, 'GIF89a')) return 'image/gif';
    if (holds(bytes, 0, 'RIFF')) {
        if (holds(bytes, 8, 'WEBP')) return 'image/webp';
        if (holds(bytes, 8, 'WAVE')) return 'audio/wav';
        if (holds(bytes, 8, 'AVI ')) return 'video/x-msvideo';
        return undefined;
    }
    if (holds(bytes, 0, '%PDF-')) return 'application/pdf';
    if (holds(bytes, 0, 'ID3')) return 'audio/mpeg';
    // An MPEG audio frame starts with 11 set bits (a JPEG's 0xFF 0xD8 does not).
    if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg';
    if (holds(bytes, 0, 'OggS')) return 'audio/ogg';
    if (holds(bytes, 0, 'fLaC')) return 'audio/flac';
    if (holds(bytes, 4, 'ftyp')) {
        if (holds(bytes, 8, 'qt  ')) return 'video/quicktime';
        if (holds(bytes, 8, 'M4A ')) return 'audio/m4a';
        return 'video/mp4';
    }
    if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm';
    return undefined;
}

/**
 * Blob for an upload, typed so the API accepts it: from the filename's
 * extension, or from the bytes when the extension says nothing.
 */
function typedBlob(file: Buffer, filename: string): Blob {
    const type = mimeTypeForFilename(filename) ?? mimeTypeForBytes(file);
    return new Blob([file as unknown as BlobPart], type ? { type } : undefined);
}

/**
 * Wire shape of POST /api/v1/batch/analyze.
 *
 * Deliberately separate from the public `BatchAnalyzeResult`: the API keys
 * results by the item `id` and reports timing inside `summary`, while callers
 * work in positional indexes and their own `external_id`s. `batch()` maps
 * between the two.
 */
interface BatchApiResponse {
    results?: Array<{
        id: string;
        type: BatchAnalysisType;
        success: boolean;
        result?: unknown;
        error?: string;
        error_code?: string;
        credits_used?: number;
    }>;
    summary?: {
        total: number;
        successful: number;
        failed: number;
        processingTimeMs: number;
        total_credits_used?: number;
    };
}

export class Tuteliq {
    private readonly apiKey: string;
    private readonly timeout: number;
    private readonly retries: number;
    private readonly retryDelay: number;

    private _usage: Usage | null = null;
    private _rateLimit: RateLimitInfo | null = null;
    private _lastRequestId: string | null = null;
    private _lastLatencyMs: number | null = null;
    private _usageWarning: string | null = null;
    private _sdkUpdate: SdkUpdate | null = null;
    private readonly sdkUpdateNotice: 'warn' | 'silent';
    private readonly onSdkUpdate?: (update: SdkUpdate) => void;

    /**
     * Create a new Tuteliq client
     *
     * @param apiKey - Your Tuteliq API key
     * @param options - Optional configuration
     *
     * @example
     * ```typescript
     * // Simple usage
     * const tuteliq = new Tuteliq('your-api-key')
     *
     * // With options
     * const tuteliq = new Tuteliq('your-api-key', {
     *   timeout: 10000
     * })
     * ```
     */
    constructor(apiKey: string, options: TuteliqOptions = {}) {
        if (!apiKey || typeof apiKey !== 'string') {
            throw new Error('API key is required and must be a string');
        }

        if (apiKey.length < 10) {
            throw new Error('API key appears to be invalid (too short)');
        }

        this.apiKey = apiKey;
        this.timeout = options.timeout ?? DEFAULT_TIMEOUT;
        this.retries = options.retries ?? DEFAULT_RETRIES;
        this.retryDelay = options.retryDelay ?? DEFAULT_RETRY_DELAY;
        this.sdkUpdateNotice = options.sdkUpdateNotice ?? 'warn';
        this.onSdkUpdate = options.onSdkUpdate;

        // Validate configuration
        if (this.timeout < 1000 || this.timeout > 120000) {
            throw new Error('Timeout must be between 1000ms and 120000ms');
        }
        if (this.retries < 0 || this.retries > 10) {
            throw new Error('Retries must be between 0 and 10');
        }
    }

    /**
     * Get current monthly usage stats from the last request
     */
    get usage(): Usage | null {
        return this._usage;
    }

    /**
     * A newer SDK release the API reported on the last response that named one,
     * or null. `recommended` means the installed version has a defect a newer
     * release fixes.
     */
    get sdkUpdate(): SdkUpdate | null {
        return this._sdkUpdate;
    }

    /** Record an update the API reported; tell the developer and the callback. Never throws. */
    private noteSdkUpdate(response: Response): void {
        const update = readSdkUpdate(response.headers);
        if (!update) return;
        const first = this._sdkUpdate === null;
        this._sdkUpdate = update;
        if (this.sdkUpdateNotice === 'warn') warnSdkUpdateOnce(update);
        if (first && this.onSdkUpdate) {
            try { this.onSdkUpdate(update); } catch { /* a notice must never fail a request */ }
        }
    }

    /**
     * Get rate limit info from the last request (per-minute limits)
     */
    get rateLimit(): RateLimitInfo | null {
        return this._rateLimit;
    }

    /**
     * Get usage warning message if usage is above 80%
     */
    get usageWarning(): string | null {
        return this._usageWarning;
    }

    /**
     * Get the request ID from the last request
     */
    get lastRequestId(): string | null {
        return this._lastRequestId;
    }

    /**
     * Get the latency from the last request in milliseconds
     */
    get lastLatencyMs(): number | null {
        return this._lastLatencyMs;
    }

    /**
     * Validate content length to prevent abuse
     */
    private validateContent(content: string): void {
        if (!content || typeof content !== 'string') {
            throw new ValidationError('Content is required and must be a string');
        }
        if (content.length > MAX_CONTENT_LENGTH) {
            throw new ValidationError(
                `Content exceeds maximum length of ${MAX_CONTENT_LENGTH} characters`
            );
        }
    }

    /**
     * Validate messages array
     */
    private validateMessages(messages: unknown[]): void {
        if (!Array.isArray(messages) || messages.length === 0) {
            throw new ValidationError('Messages array is required and cannot be empty');
        }
        if (messages.length > MAX_MESSAGES_COUNT) {
            throw new ValidationError(
                `Messages array exceeds maximum count of ${MAX_MESSAGES_COUNT}`
            );
        }
    }

    /** See `resolvePlatform` in utils/platform.ts. */
    private static resolvePlatform(platform?: string): string {
        return resolvePlatform(platform);
    }

    /**
     * Normalize context input to API format
     */
    private normalizeContext(context?: ContextInput): Record<string, unknown> {
        if (!context) return { platform: Tuteliq.resolvePlatform() };
        if (typeof context === 'string') {
            return { platform: Tuteliq.resolvePlatform(context) };
        }
        // priorMessages (idiomatic camelCase, matching every other field on
        // ContextInput) is translated to the wire's prior_messages here --
        // the API only recognizes the snake_case key. Destructured out so
        // the spread below never forwards the untranslated camelCase name.
        const {
            priorMessages,
            sender,
            recipients,
            conversationType,
            minorDisclosureCheck,
            authorRole,
            ...rest
        } = context;
        return {
            ...rest,
            platform: Tuteliq.resolvePlatform(context.platform),
            ...(priorMessages && { prior_messages: priorMessages }),
            ...(sender && { sender: Tuteliq.toWireParticipant(sender) }),
            ...(recipients && { recipients: recipients.map(r => Tuteliq.toWireParticipant(r)) }),
            ...(conversationType && { conversation_type: conversationType }),
            ...(minorDisclosureCheck !== undefined && { minor_disclosure_check: minorDisclosureCheck }),
            ...(authorRole && { author_role: authorRole }),
        };
    }

    /**
     * A grooming message's wire fields shared by `detectGrooming` and batch
     * items. A `Date` time is sent as ISO 8601 in UTC.
     */
    private static groomingWireMessage(message: BatchGroomingMessage): Record<string, unknown> {
        return {
            sender_role: message.role,
            text: message.content,
            ...(message.senderAge !== undefined && { sender_age: message.senderAge }),
            ...(message.senderAgeSource && { sender_age_source: message.senderAgeSource }),
            ...(message.timestamp !== undefined && { timestamp: Tuteliq.isoTime(message.timestamp, 'timestamp') }),
        };
    }

    /**
     * The wire's age sources and first contact (`context.child_age_source`,
     * `participant_age_source`, `first_contact_at`,
     * `first_contact_elapsed_seconds`), each only when set.
     */
    private static groomingAgeAndContact(fields: GroomingAgeAndContactFields): Record<string, unknown> {
        return {
            ...(fields.childAgeSource && { child_age_source: fields.childAgeSource }),
            ...(fields.participantAgeSource && { participant_age_source: fields.participantAgeSource }),
            ...(fields.firstContactAt !== undefined && { first_contact_at: Tuteliq.isoTime(fields.firstContactAt, 'firstContactAt') }),
            ...(fields.firstContactElapsedSeconds !== undefined && { first_contact_elapsed_seconds: fields.firstContactElapsedSeconds }),
        };
    }

    private static isoTime(value: string | Date, field: string): string {
        if (!(value instanceof Date)) return value;
        if (Number.isNaN(value.getTime())) {
            throw new ValidationError(`${field} is not a valid date and time`);
        }
        return value.toISOString();
    }

    /**
     * Translate a declared participant to the wire's snake_case keys. The
     * wire's own names are accepted too; the camelCase name wins when both
     * are set.
     */
    private static toWireParticipant(participant: DeclaredRecipient): Record<string, unknown> {
        const ageGroup = participant.ageGroup ?? participant.age_group;
        const relationship = participant.relationshipToSender ?? participant.relationship_to_sender;
        return {
            ...(participant.role && { role: participant.role }),
            ...(ageGroup && { age_group: ageGroup }),
            ...(relationship && { relationship_to_sender: relationship }),
        };
    }

    /**
     * The emotions route reads only `context.age_group`, so it gets neither
     * the platform nor any other context key.
     */
    private static emotionsContext(context?: ContextInput): Record<string, unknown> | undefined {
        if (!context || typeof context === 'string') return undefined;
        const ageGroup = context.ageGroup ?? (context as { age_group?: string }).age_group;
        return ageGroup ? { age_group: ageGroup } : undefined;
    }

    /**
     * Top-level request fields shared by the single-endpoint text detectors.
     */
    /** The per-request incident options, sent only when set. */
    private static incidentFields(input: { incident_moderation_enabled?: boolean; return_incident_ids?: boolean }): Record<string, unknown> {
        return {
            ...(input.incident_moderation_enabled !== undefined && { incident_moderation_enabled: input.incident_moderation_enabled }),
            ...(input.return_incident_ids && { return_incident_ids: true }),
        };
    }

    /** `conversation_id`, sent only when set. */
    private static conversationField(input: ConversationGrouping): Record<string, unknown> {
        return input.conversation_id ? { conversation_id: input.conversation_id } : {};
    }

    /** The same, as a form field on the multipart routes. */
    private static appendConversationId(formData: FormData, input: ConversationGrouping): void {
        if (input.conversation_id) formData.append('conversation_id', input.conversation_id);
    }

    /**
     * The opt-in `options` of the routes that offer them: `supportive_outreach`
     * only when true, `extract` only when it lists something.
     */
    private static optInOptions(input: Partial<SupportiveOutreachOption & ExtractionRequestFields>): Record<string, unknown> {
        return {
            ...(input.supportiveOutreach === true && { supportive_outreach: true }),
            ...(input.extract && input.extract.length > 0 && { extract: input.extract }),
        };
    }

    private static textDetectionFields(input: TextDetectionRequestFields): Record<string, unknown> {
        return {
            ...(input.attestation !== undefined && { attestation: input.attestation }),
            ...(input.messageId && { message_id: input.messageId }),
        };
    }

    /**
     * Build request body for unified detection endpoints
     */
    private buildDetectionBody(input: DetectionInput): Record<string, unknown> {
        // `includeEvidence` must be forwarded on BOTH true and false — a
        // truthy-only check (the previous `if (input.includeEvidence)`)
        // silently dropped an explicit `includeEvidence: false`, so the
        // caller's choice to exclude evidence never reached the API at all.
        // Leaving the field out entirely (the `undefined` case) is
        // deliberate: it lets the server apply its own default, which is
        // "true" normally but "false" when `verdictOnly` is set — see
        // `DetectionInput.verdictOnly`. Replicating that inference here too
        // would just be a second place for the two to drift apart.
        const options: Record<string, unknown> = {};
        if (input.supportThreshold) options.support_threshold = input.supportThreshold;
        if (input.includeEvidence !== undefined) options.include_evidence = input.includeEvidence;
        if (input.verdictOnly) options.verdict_only = true;
        Object.assign(options, Tuteliq.optInOptions(input));

        return {
            text: input.content,
            ...(input.media && { media: input.media }),
            context: this.normalizeContext(input.context),
            ...(input.includeEvidence !== undefined && { include_evidence: input.includeEvidence }),
            // Every unified detection endpoint accepts these (see the shared
            // body schema); coercive-control, vulnerability-exploitation and
            // distress-signals additionally issue a fresh token back.
            ...(input.continuationToken && { continuation_token: input.continuationToken }),
            ...(input.resetConversation && { reset_conversation: true }),
            ...Tuteliq.textDetectionFields(input),
            ...(input.external_id && { external_id: input.external_id }),
            ...(input.customer_id && { customer_id: input.customer_id }),
            ...(input.metadata && { metadata: input.metadata }),
            ...Tuteliq.incidentFields(input),
            ...Tuteliq.conversationField(input),
            ...(Object.keys(options).length > 0 && { options }),
        };
    }

    /**
     * Make an authenticated request to the API
     */
    private async request<T>(
        method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        path: string,
        body?: unknown,
        headers?: Record<string, string>
    ): Promise<T> {
        return this.send(method, path, body, async (response) => {
            await this.throwIfError(response);
            return await response.json() as T;
        }, headers);
    }

    /**
     * Make an authenticated GET request whose body is text (e.g. a CSV export)
     */
    private async requestText(path: string): Promise<string> {
        return this.send('GET', path, undefined, async (response) => {
            await this.throwIfError(response);
            return await response.text();
        });
    }

    /**
     * GET a status endpoint. A 503 there is an answer (the service or
     * component is down), so it is returned like a 200 instead of thrown.
     */
    private async requestStatus<T>(path: string): Promise<T> {
        return this.send('GET', path, undefined, async (response) => {
            if (response.status !== 503) await this.throwIfError(response);
            return await response.json() as T;
        });
    }

    /**
     * Throw the typed error for a non-2xx response
     */
    private async throwIfError(response: Response): Promise<void> {
        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({})) as ApiError;
            this.handleErrorResponse(response.status, errorBody, response.headers);
        }
    }

    /**
     * Send a request, record response metadata and hand the response to
     * `read`. Network failures and timeouts become typed errors.
     */
    private async send<T>(
        method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        path: string,
        body: unknown,
        read: (response: Response) => Promise<T>,
        headers: Record<string, string> = {}
    ): Promise<T> {
        const url = `${API_BASE_URL}${path}`;
        const startTime = Date.now();

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        try {
            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                    [SDK_HEADER]: SDK_HEADER_VALUE,
                    ...headers,
                },
                body: body ? JSON.stringify(body) : undefined,
                signal: controller.signal,
            });

            clearTimeout(timeoutId);
            this._lastLatencyMs = Date.now() - startTime;

            // Extract metadata from headers
            this._lastRequestId = response.headers.get('x-request-id');
            this.noteSdkUpdate(response);

            // Monthly usage headers (X-Monthly-*)
            const monthlyLimit = response.headers.get('x-monthly-limit');
            const monthlyUsed = response.headers.get('x-monthly-used');
            const monthlyRemaining = response.headers.get('x-monthly-remaining');

            if (monthlyLimit && monthlyUsed && monthlyRemaining) {
                this._usage = {
                    limit: parseInt(monthlyLimit, 10),
                    used: parseInt(monthlyUsed, 10),
                    remaining: parseInt(monthlyRemaining, 10),
                };
            }

            // Rate limit headers (X-RateLimit-*)
            const rateLimitLimit = response.headers.get('x-ratelimit-limit');
            const rateLimitRemaining = response.headers.get('x-ratelimit-remaining');
            const rateLimitReset = response.headers.get('x-ratelimit-reset');

            if (rateLimitLimit && rateLimitRemaining) {
                this._rateLimit = {
                    limit: parseInt(rateLimitLimit, 10),
                    remaining: parseInt(rateLimitRemaining, 10),
                    reset: rateLimitReset ? parseInt(rateLimitReset, 10) : undefined,
                };
            }

            // Usage warning header
            this._usageWarning = response.headers.get('x-usage-warning');

            return await read(response);
        } catch (error) {
            clearTimeout(timeoutId);
            this._lastLatencyMs = Date.now() - startTime;

            if (error instanceof TuteliqError) {
                throw error;
            }

            if (error instanceof Error) {
                if (error.name === 'AbortError') {
                    throw new TimeoutError(`Request timed out after ${this.timeout}ms`);
                }

                // Detect network errors across runtimes (Node, browsers, edge)
                if (
                    error instanceof TypeError ||
                    error.name === 'TypeError' ||
                    error.message.includes('fetch') ||
                    error.message.includes('network') ||
                    error.message.includes('ECONNREFUSED') ||
                    error.message.includes('ECONNRESET') ||
                    error.message.includes('ENOTFOUND') ||
                    error.message.includes('ERR_NETWORK') ||
                    error.message.includes('Failed to fetch') ||
                    error.message.includes('Network request failed')
                ) {
                    throw new NetworkError(error.message);
                }
            }

            throw new TuteliqError(
                error instanceof Error ? error.message : 'Unknown error occurred'
            );
        }
    }

    /**
     * Handle error responses from the API
     */
    /** The documented error fields, renamed to camelCase. Each is undefined when an older API leaves it out. */
    private static errorMeta(body: ApiError): ErrorMeta {
        const error = body.error;
        return {
            code: error?.code,
            suggestion: error?.suggestion,
            links: error?.links,
            requestId: error?.request_id,
            retryable: error?.retryable,
            retryAfterMs: error?.retry_after_ms,
            statusUrl: error?.status_url,
            documentationUrl: error?.documentation_url,
            degradedComponents: error?.degraded_components,
        };
    }

    /** Seconds to wait: the Retry-After header, else `retry_after_ms` rounded up. */
    private static retryAfterSeconds(headers: Headers, meta: ErrorMeta): number | undefined {
        const header = headers.get('retry-after');
        if (header) return parseInt(header, 10);
        return meta.retryAfterMs !== undefined ? Math.ceil(meta.retryAfterMs / 1000) : undefined;
    }

    private handleErrorResponse(status: number, body: ApiError, headers: Headers): never {
        const message = body.error?.message || 'Unknown error';
        const details = body.error?.details;
        const meta = Tuteliq.errorMeta(body);
        const code = meta.code;

        switch (status) {
            case 400:
                throw new ValidationError(message, details, meta);
            case 401:
                throw new AuthenticationError(message, meta);
            case 402:
                if (code === 'VERIFY_11014') {
                    throw new VerificationLimitError(message, { ...meta, details: details as never });
                }
                throw new TuteliqError(message, status, details, meta);
            case 403:
                throw new TierAccessError(message, { ...meta, details: details as never });
            case 404:
                throw new NotFoundError(message, meta);
            case 429: {
                if (code === 'RATE_2003' || code === 'QUOTA_EXCEEDED') {
                    throw new QuotaExceededError(message, meta);
                }
                throw new RateLimitError(message, Tuteliq.retryAfterSeconds(headers, meta), meta);
            }
            default:
                if (status >= 500) {
                    throw new ServerError(message, status, meta);
                }
                throw new TuteliqError(message, status, details, meta);
        }
    }

    /**
     * Make a request with retry logic
     */
    private async requestWithRetry<T>(
        method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        path: string,
        body?: unknown,
        headers?: Record<string, string>
    ): Promise<T> {
        return withRetry(
            () => this.request<T>(method, path, body, headers),
            {
                maxRetries: this.retries,
                initialDelay: this.retryDelay,
            }
        );
    }

    /**
     * POST a request that can record an incident. One Idempotency-Key is
     * chosen here, before the first attempt, so every retry of this call
     * carries the same key and the API records at most one incident for it.
     */
    private async detect<T>(path: string, body: unknown, input: IdempotencyOption): Promise<T> {
        return this.requestWithRetry<T>('POST', path, body, Tuteliq.idempotencyHeader(input));
    }

    /** The same, for the multipart media routes. */
    private async detectMultipart<T>(path: string, formData: FormData, input: IdempotencyOption): Promise<T> {
        const headers = Tuteliq.idempotencyHeader(input);
        return withRetry(
            () => this.multipartRequest<T>(path, formData, headers),
            { maxRetries: this.retries, initialDelay: this.retryDelay }
        );
    }

    /** The caller's key, else a new one for this call. */
    private static idempotencyHeader(input: IdempotencyOption): Record<string, string> {
        return { 'Idempotency-Key': input.idempotencyKey ?? newIdempotencyKey() };
    }

    /**
     * Make an authenticated multipart request to the API
     */
    private async multipartRequest<T>(path: string, formData: FormData, headers: Record<string, string> = {}): Promise<T> {
        const url = `${API_BASE_URL}${path}`;
        const startTime = Date.now();

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    [SDK_HEADER]: SDK_HEADER_VALUE,
                    ...headers,
                },
                body: formData,
                signal: controller.signal,
            });

            clearTimeout(timeoutId);
            this._lastLatencyMs = Date.now() - startTime;

            // Extract metadata from headers
            this._lastRequestId = response.headers.get('x-request-id');
            this.noteSdkUpdate(response);

            const monthlyLimit = response.headers.get('x-monthly-limit');
            const monthlyUsed = response.headers.get('x-monthly-used');
            const monthlyRemaining = response.headers.get('x-monthly-remaining');

            if (monthlyLimit && monthlyUsed && monthlyRemaining) {
                this._usage = {
                    limit: parseInt(monthlyLimit, 10),
                    used: parseInt(monthlyUsed, 10),
                    remaining: parseInt(monthlyRemaining, 10),
                };
            }

            const rateLimitLimit = response.headers.get('x-ratelimit-limit');
            const rateLimitRemaining = response.headers.get('x-ratelimit-remaining');
            const rateLimitReset = response.headers.get('x-ratelimit-reset');

            if (rateLimitLimit && rateLimitRemaining) {
                this._rateLimit = {
                    limit: parseInt(rateLimitLimit, 10),
                    remaining: parseInt(rateLimitRemaining, 10),
                    reset: rateLimitReset ? parseInt(rateLimitReset, 10) : undefined,
                };
            }

            this._usageWarning = response.headers.get('x-usage-warning');

            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({})) as ApiError;
                this.handleErrorResponse(response.status, errorBody, response.headers);
            }

            return await response.json() as T;
        } catch (error) {
            clearTimeout(timeoutId);
            this._lastLatencyMs = Date.now() - startTime;

            if (error instanceof TuteliqError) {
                throw error;
            }

            if (error instanceof Error) {
                if (error.name === 'AbortError') {
                    throw new TimeoutError(`Request timed out after ${this.timeout}ms`);
                }

                if (
                    error instanceof TypeError ||
                    error.name === 'TypeError' ||
                    error.message.includes('fetch') ||
                    error.message.includes('network') ||
                    error.message.includes('ECONNREFUSED') ||
                    error.message.includes('ECONNRESET') ||
                    error.message.includes('ENOTFOUND') ||
                    error.message.includes('ERR_NETWORK') ||
                    error.message.includes('Failed to fetch') ||
                    error.message.includes('Network request failed')
                ) {
                    throw new NetworkError(error.message);
                }
            }

            throw new TuteliqError(
                error instanceof Error ? error.message : 'Unknown error occurred'
            );
        }
    }

    // =========================================================================
    // Safety Detection Methods
    // =========================================================================

    /**
     * Detect bullying in content
     *
     * Branching guidance: the top-level `is_bullying` boolean fires whenever
     * the model observes ANY signal, including low-severity monitor-only
     * cases, and is false when the message reports bullying rather than
     * doing it (`bullying_reported`), even though that report may still need
     * a person. For production branching use `result.recommended_action`
     * (`flag_for_review` / `block` / `immediate_intervention`), or the
     * `isActionable` helper.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.detectBullying({
     *   content: "Nobody likes you, loser",
     *   context: 'chat'
     * })
     *
     * // Recommended: branch on recommended_action
     * if (isActionable(result.recommended_action)) {
     *   console.log('Bullying requires moderator action')
     *   console.log('Rationale:', result.rationale)
     * }
     * ```
     */
    async detectBullying(input: DetectBullyingInput): Promise<BullyingResult> {
        this.validateContent(input.content);

        const options: Record<string, unknown> = {};
        if (input.supportThreshold) options.support_threshold = input.supportThreshold;
        if (input.verdictOnly) options.verdict_only = true;
        if (input.flagProfanity !== undefined) options.flag_profanity = input.flagProfanity;
        if (input.flagRiskTerms !== undefined) options.flag_risk_terms = input.flagRiskTerms;
        Object.assign(options, Tuteliq.optInOptions(input));

        return this.detect<BullyingResult>(
            '/api/v1/safety/bullying',
            {
                text: input.content,
                context: this.normalizeContext(input.context),
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
                ...Tuteliq.conversationField(input),
                ...(input.continuationToken && { continuation_token: input.continuationToken }),
                ...(input.resetConversation && { reset_conversation: true }),
                ...Tuteliq.textDetectionFields(input),
                ...(Object.keys(options).length > 0 && { options }),
            },
            input
        );
    }

    /**
     * Detect grooming patterns in a conversation
     *
     * Branching guidance: `grooming_risk: "low"` is a monitor-only signal — do
     * not treat it as actionable. For production branching use
     * `result.recommended_action` (`flag_for_review` /
     * `immediate_intervention`; this endpoint does not return `block`), or the
     * `isActionable` helper. Check `analysis_status` too: a `none` risk with
     * `engine_error` is not a safe verdict.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.detectGrooming({
     *   messages: [
     *     { role: 'adult', content: "Don't tell your parents" },
     *     { role: 'child', content: "Ok" }
     *   ],
     *   childAge: 12
     * })
     *
     * // Recommended: branch on recommended_action
     * if (isActionable(result.recommended_action)) {
     *   console.log('Flags:', result.flags)
     * }
     * ```
     */
    async detectGrooming(input: DetectGroomingInput): Promise<GroomingResult> {
        this.validateMessages(input.messages);

        const options: Record<string, unknown> = {};
        if (input.supportThreshold) options.support_threshold = input.supportThreshold;
        if (input.verdictOnly) options.verdict_only = true;
        if (input.includeRelationshipFrame) options.include_relationship_frame = true;
        Object.assign(options, Tuteliq.optInOptions(input));

        return this.detect<GroomingResult>(
            '/api/v1/safety/grooming',
            {
                messages: input.messages.map(m => ({
                    ...Tuteliq.groomingWireMessage(m),
                    ...(m.senderId && { sender_id: m.senderId }),
                    ...(m.media && { media: m.media }),
                })),
                context: {
                    child_age: input.childAge,
                    ...(input.participantAge !== undefined && { participant_age: input.participantAge }),
                    ...Tuteliq.groomingAgeAndContact(input),
                    ...this.normalizeContext(input.context),
                },
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
                ...Tuteliq.conversationField(input),
                ...(input.continuationToken && { continuation_token: input.continuationToken }),
                ...(input.resetConversation && { reset_conversation: true }),
                ...Tuteliq.textDetectionFields(input),
                ...(Object.keys(options).length > 0 && { options }),
            },
            input
        );
    }

    /**
     * Detect unsafe content (self-harm, violence, hate speech, etc.)
     *
     * Branching guidance: the top-level `unsafe` boolean fires whenever the
     * model observes ANY signal — including low-severity monitor-only cases
     * (e.g. "today was the worst" / venting). For production branching use
     * `result.recommended_action` (`flag_for_review` / `block` /
     * `immediate_intervention`), or the `isActionable` helper.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.detectUnsafe({
     *   content: "I want to hurt myself"
     * })
     *
     * // Recommended: branch on recommended_action
     * if (isActionable(result.recommended_action) && result.categories.includes('self_harm')) {
     *   console.log('Show crisis resources')
     * }
     * ```
     */
    async detectUnsafe(input: DetectUnsafeInput): Promise<UnsafeResult> {
        this.validateContent(input.content);

        const options: Record<string, unknown> = {};
        if (input.supportThreshold) options.support_threshold = input.supportThreshold;
        if (input.verdictOnly) options.verdict_only = true;
        if (input.flagProfanity !== undefined) options.flag_profanity = input.flagProfanity;
        if (input.flagRiskTerms !== undefined) options.flag_risk_terms = input.flagRiskTerms;
        Object.assign(options, Tuteliq.optInOptions(input));

        return this.detect<UnsafeResult>(
            '/api/v1/safety/unsafe',
            {
                text: input.content,
                context: this.normalizeContext(input.context),
                ...(input.newConversation && { new_conversation: true }),
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
                ...Tuteliq.conversationField(input),
                ...(input.continuationToken && { continuation_token: input.continuationToken }),
                ...(input.resetConversation && { reset_conversation: true }),
                ...Tuteliq.textDetectionFields(input),
                ...(Object.keys(options).length > 0 && { options }),
            },
            input
        );
    }

    /**
     * Quick analysis - runs bullying and unsafe detection, returns combined result
     *
     * @example
     * ```typescript
     * const result = await tuteliq.analyze("Some user message")
     *
     * if (result.risk_level !== 'safe') {
     *   console.log('Risk:', result.risk_level)
     *   console.log('Summary:', result.summary)
     * }
     * ```
     */
    async analyze(content: string, context?: ContextInput): Promise<AnalyzeResult>;
    async analyze(input: AnalyzeInput): Promise<AnalyzeResult>;
    async analyze(
        contentOrInput: string | AnalyzeInput,
        context?: ContextInput
    ): Promise<AnalyzeResult> {
        const input: AnalyzeInput = typeof contentOrInput === 'string'
            ? { content: contentOrInput, context }
            : contentOrInput;

        const include = input.include || ['bullying', 'unsafe'];

        // Run detections in parallel
        const promises: Promise<unknown>[] = [];
        const types: string[] = [];

        if (include.includes('bullying')) {
            types.push('bullying');
            promises.push(this.detectBullying({
                content: input.content,
                context: input.context,
                verdictOnly: input.verdictOnly,
                external_id: input.external_id,
                customer_id: input.customer_id,
                metadata: input.metadata,
                // Forwarded, not just echoed. `analyze()` used to accept this
                // (it is on the shared TrackingFields), drop it on the way out,
                // and then copy it into its own result — so `false` read back
                // as honoured while both sub-calls still logged an incident.
                incident_moderation_enabled: input.incident_moderation_enabled,
                return_incident_ids: input.return_incident_ids,
                // Same gap verdictOnly had before it: accepted on AnalyzeInput
                // but never reached the detectors it fans out to.
                flagProfanity: input.flagProfanity,
                flagRiskTerms: input.flagRiskTerms,
                supportiveOutreach: input.supportiveOutreach,
                idempotencyKey: input.idempotencyKey,
            }));
        }

        if (include.includes('unsafe')) {
            types.push('unsafe');
            promises.push(this.detectUnsafe({
                content: input.content,
                context: input.context,
                verdictOnly: input.verdictOnly,
                external_id: input.external_id,
                customer_id: input.customer_id,
                metadata: input.metadata,
                incident_moderation_enabled: input.incident_moderation_enabled,
                return_incident_ids: input.return_incident_ids,
                flagProfanity: input.flagProfanity,
                flagRiskTerms: input.flagRiskTerms,
                idempotencyKey: input.idempotencyKey,
            }));
        }

        const results = await Promise.all(promises);

        // Combine results
        let bullyingResult: BullyingResult | undefined;
        let unsafeResult: UnsafeResult | undefined;
        let maxRiskScore = 0;
        let maxConfidence = 0;

        results.forEach((result, i) => {
            if (types[i] === 'bullying') {
                bullyingResult = result as BullyingResult;
                maxRiskScore = Math.max(maxRiskScore, bullyingResult.risk_score);
                maxConfidence = Math.max(maxConfidence, bullyingResult.confidence ?? 0);
            } else if (types[i] === 'unsafe') {
                unsafeResult = result as UnsafeResult;
                maxRiskScore = Math.max(maxRiskScore, unsafeResult.risk_score);
                maxConfidence = Math.max(maxConfidence, unsafeResult.confidence ?? 0);
            }
        });

        // The most severe level a sub-result reported, never more: score
        // bands alone turned a `high` scored 0.9 into `critical`.
        const risk_level = Tuteliq.mostSevereLevel([
            bullyingResult && Tuteliq.subResultLevel(bullyingResult.is_bullying === true, bullyingResult),
            unsafeResult && Tuteliq.subResultLevel(unsafeResult.unsafe === true, unsafeResult),
        ]);

        // Build summary
        const findings: string[] = [];
        if (bullyingResult?.is_bullying) {
            findings.push(`Bullying detected (${bullyingResult.severity})`);
        }
        if (unsafeResult?.unsafe) {
            findings.push(`Unsafe content: ${unsafeResult.categories.join(', ')}`);
        }

        const summary = findings.length > 0
            ? findings.join('. ')
            : 'No safety concerns detected.';

        // Combined action = the strongest of the sub-results.
        //
        // Previously this was a hand-written if/else chain matching literal
        // strings, one of which (`flag_for_moderator`) the API never emitted —
        // so a moderator-worthy verdict silently aggregated to `none`. Ranking
        // over the shared enum means a value that is not recognised can no
        // longer be dropped on the floor.
        const recommended_action = strongestAction([
            bullyingResult?.recommended_action,
            unsafeResult?.recommended_action,
        ]);

        return {
            risk_level,
            risk_score: maxRiskScore,
            confidence: maxConfidence,
            summary,
            bullying: bullyingResult,
            unsafe: unsafeResult,
            recommended_action,
            ...(input.external_id && { external_id: input.external_id }),
            ...(input.customer_id && { customer_id: input.customer_id }),
            ...(input.metadata && { metadata: input.metadata }),
            ...(input.incident_moderation_enabled !== undefined && { incident_moderation_enabled: input.incident_moderation_enabled }),
            ...(input.return_incident_ids && { incident_ids: [...(bullyingResult?.incident_ids ?? []), ...(unsafeResult?.incident_ids ?? [])] }),
        };
    }

    /**
     * A sub-result's own level for `analyze()`: its `severity`, or, when that
     * is missing, the level its score falls in. `undefined` when it found
     * nothing (no flag and no action stronger than `none`).
     */
    private static subResultLevel(
        flagged: boolean,
        result: { severity?: string; risk_score: number; recommended_action?: string },
    ): RiskLevel | undefined {
        if (!flagged && strongestAction([result.recommended_action]) === 'none') return undefined;
        return result.severity && SEVERITY_LEVELS.includes(result.severity)
            ? result.severity as RiskLevel
            : Tuteliq.scoreLevel(result.risk_score);
    }

    /** The level a score falls in, at least `low`: only for a sub-result that found something. */
    private static scoreLevel(score: number): RiskLevel {
        if (score >= 0.9) return 'critical';
        if (score >= 0.7) return 'high';
        if (score >= 0.5) return 'medium';
        return 'low';
    }

    /** The most severe of the given levels, `safe` when there are none. */
    private static mostSevereLevel(levels: Array<RiskLevel | undefined>): RiskLevel {
        let best: RiskLevel = 'safe';
        for (const level of levels) {
            if (level && RISK_LEVEL_RANK[level] > RISK_LEVEL_RANK[best]) best = level;
        }
        return best;
    }

    // =========================================================================
    // Analysis Methods
    // =========================================================================

    /**
     * Analyze emotions in content or conversation
     *
     * @example
     * ```typescript
     * const result = await tuteliq.analyzeEmotions({
     *   content: "I'm so stressed about everything"
     * })
     *
     * console.log('Emotions:', result.dominant_emotions)
     * console.log('Trend:', result.trend)
     * ```
     */
    async analyzeEmotions(input: AnalyzeEmotionsInput): Promise<EmotionsResult> {
        if (input.content) {
            this.validateContent(input.content);
        } else if (input.messages) {
            this.validateMessages(input.messages);
        } else {
            throw new ValidationError('Either content or messages is required');
        }

        const body: Record<string, unknown> = {};

        if (input.content) {
            body.messages = [{ sender: 'user', text: input.content }];
        } else if (input.messages) {
            body.messages = input.messages.map(m => ({
                sender: m.sender,
                text: m.content,
            }));
        }

        const context = Tuteliq.emotionsContext(input.context);
        if (context) {
            body.context = context;
        }

        if (input.external_id) {
            body.external_id = input.external_id;
        }
        if (input.customer_id) {
            body.customer_id = input.customer_id;
        }
        if (input.metadata) {
            body.metadata = input.metadata;
        }
        if (input.incident_moderation_enabled !== undefined) {
            body.incident_moderation_enabled = input.incident_moderation_enabled;
        }

        return this.requestWithRetry<EmotionsResult>(
            'POST',
            '/api/v1/analysis/emotions',
            body
        );
    }

    // =========================================================================
    // Guidance Methods
    // =========================================================================

    /**
     * Get age-appropriate action guidance for a situation
     *
     * @example
     * ```typescript
     * const plan = await tuteliq.getActionPlan({
     *   situation: 'Someone is spreading rumors about me',
     *   childAge: 12,
     *   audience: 'child'
     * })
     *
     * console.log('Steps:', plan.steps)
     * ```
     */
    async getActionPlan(input: GetActionPlanInput): Promise<ActionPlanResult> {
        if (!input.situation || typeof input.situation !== 'string') {
            throw new ValidationError('Situation description is required');
        }
        this.validateContent(input.situation);
        if (input.audience !== undefined && !ACTION_PLAN_AUDIENCES.includes(input.audience)) {
            throw new ValidationError(`audience must be one of: ${ACTION_PLAN_AUDIENCES.join(', ')}`);
        }
        if (input.country !== undefined && !COUNTRY_CODE_PATTERN.test(input.country)) {
            throw new ValidationError('country must be a two-letter ISO 3166-1 alpha-2 code');
        }

        const plan = await this.requestWithRetry<ActionPlanResult>(
            'POST',
            '/api/v1/guidance/action-plan',
            {
                role: input.audience || 'parent',
                situation: input.situation,
                child_age: input.childAge,
                severity: input.severity,
                ...(input.country !== undefined && { country: input.country.toUpperCase() }),
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
            }
        );
        // `reading_level` is the name this SDK used before it matched the
        // API's `approx_reading_level`; keep it populated for existing callers.
        return plan.approx_reading_level !== undefined && plan.reading_level === undefined
            ? { ...plan, reading_level: plan.approx_reading_level }
            : plan;
    }

    // =========================================================================
    // Report Methods
    // =========================================================================

    /**
     * Generate an incident report from messages
     *
     * @example
     * ```typescript
     * const report = await tuteliq.generateReport({
     *   messages: [
     *     { sender: 'user1', content: 'Harmful message' },
     *     { sender: 'child', content: 'Response' }
     *   ],
     *   childAge: 14
     * })
     *
     * console.log('Summary:', report.summary)
     * console.log('Risk:', report.risk_level)
     * console.log('Next steps:', report.recommended_next_steps)
     * ```
     */
    async generateReport(input: GenerateReportInput): Promise<ReportResult> {
        this.validateMessages(input.messages);

        return this.requestWithRetry<ReportResult>(
            'POST',
            '/api/v1/reports/incident',
            {
                messages: input.messages.map(m => ({
                    sender: m.sender,
                    text: m.content,
                })),
                meta: {
                    child_age: input.childAge,
                    ...(input.conversationId && { conversation_id: input.conversationId }),
                    ...(input.timestampRange && { timestamp_range: input.timestampRange }),
                },
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
            }
        );
    }

    // =========================================================================
    // Policy Methods
    // =========================================================================

    /**
     * Get the current policy configuration
     *
     * @example
     * ```typescript
     * const policy = await tuteliq.getPolicy()
     * console.log('Bullying enabled:', policy.config?.bullying.enabled)
     * ```
     */
    async getPolicy(): Promise<PolicyConfigResponse> {
        return this.requestWithRetry<PolicyConfigResponse>(
            'GET',
            '/api/v1/policy'
        );
    }

    /**
     * Update the policy configuration
     *
     * @example
     * ```typescript
     * await tuteliq.setPolicy({
     *   bullying: {
     *     enabled: true,
     *     minRiskScoreToFlag: 0.5
     *   }
     * })
     * ```
     */
    async setPolicy(config: PolicyConfig): Promise<PolicyConfigResponse> {
        return this.requestWithRetry<PolicyConfigResponse>(
            'PUT',
            '/api/v1/policy',
            { config }
        );
    }

    // =========================================================================
    // Policy Automation Rules
    // =========================================================================

    /**
     * List all policy automation rules for your account.
     *
     * @example
     * ```typescript
     * const { rules } = await tuteliq.listPolicyRules()
     * rules.forEach(r => console.log(r.name, r.enabled))
     * ```
     */
    async listPolicyRules(): Promise<ListPolicyRulesResult> {
        return this.requestWithRetry<ListPolicyRulesResult>(
            'GET',
            '/api/v1/policy/automation'
        );
    }

    /**
     * Create a policy automation rule. When a detection result matches the
     * rule's conditions, the configured action (block / flag / escalate /
     * notify / log_only) is applied automatically.
     *
     * @example
     * ```typescript
     * const { rule } = await tuteliq.createPolicyRule({
     *   name: 'Auto-escalate critical grooming',
     *   enabled: true,
     *   endpoints: ['grooming'],
     *   conditions: { min_severity: 'critical' },
     *   action: { type: 'escalate', escalate_to: 'safety-team' },
     *   priority: 0,
     * })
     * ```
     */
    async createPolicyRule(input: CreatePolicyRuleInput): Promise<PolicyRuleResult> {
        return this.requestWithRetry<PolicyRuleResult>(
            'POST',
            '/api/v1/policy/automation',
            input as unknown as Record<string, unknown>
        );
    }

    /** Get a single policy automation rule by ID. */
    async getPolicyRule(ruleId: string): Promise<PolicyRuleResult> {
        if (!ruleId) throw new ValidationError('Rule ID is required');
        return this.requestWithRetry<PolicyRuleResult>(
            'GET',
            `/api/v1/policy/automation/${encodeURIComponent(ruleId)}`
        );
    }

    /** Update a policy automation rule. Accepts any subset of rule fields. */
    async updatePolicyRule(ruleId: string, input: UpdatePolicyRuleInput): Promise<PolicyRuleResult> {
        if (!ruleId) throw new ValidationError('Rule ID is required');
        return this.requestWithRetry<PolicyRuleResult>(
            'PUT',
            `/api/v1/policy/automation/${encodeURIComponent(ruleId)}`,
            input as unknown as Record<string, unknown>
        );
    }

    /** Delete a policy automation rule. */
    async deletePolicyRule(ruleId: string): Promise<DeletePolicyRuleResult> {
        if (!ruleId) throw new ValidationError('Rule ID is required');
        return this.requestWithRetry<DeletePolicyRuleResult>(
            'DELETE',
            `/api/v1/policy/automation/${encodeURIComponent(ruleId)}`
        );
    }

    /**
     * Test-evaluate your policy rules against a hypothetical detection result
     * without running a real detection. Returns which rules matched and the
     * winning action after priority resolution.
     *
     * @example
     * ```typescript
     * const { evaluation } = await tuteliq.evaluatePolicyRules({
     *   endpoint: 'grooming',
     *   risk_score: 0.92,
     *   severity: 'critical',
     *   categories: ['isolation'],
     * })
     * console.log(evaluation.policy_action) // 'escalate'
     * ```
     */
    async evaluatePolicyRules(input: EvaluatePolicyRulesInput): Promise<EvaluatePolicyRulesResult> {
        return this.requestWithRetry<EvaluatePolicyRulesResult>(
            'POST',
            '/api/v1/policy/automation/evaluate',
            input as unknown as Record<string, unknown>
        );
    }

    // =========================================================================
    // Detection Settings
    // =========================================================================

    /**
     * Get the account's detection settings: which endpoints are enabled or
     * disabled, and the default context merged into detection requests.
     */
    async getDetectionSettings(): Promise<DetectionSettings> {
        return this.requestWithRetry<DetectionSettings>(
            'GET',
            '/api/v1/settings/detection'
        );
    }

    /**
     * Update the account's detection settings. `enabled_endpoints` and
     * `disabled_endpoints` are mutually exclusive — provide at most one.
     *
     * @example
     * ```typescript
     * await tuteliq.updateDetectionSettings({
     *   disabled_endpoints: ['gambling-harm'],
     *   default_context: { age_group: '13_17', platform: 'discord' },
     * })
     * ```
     */
    async updateDetectionSettings(input: UpdateDetectionSettingsInput): Promise<UpdateDetectionSettingsResult> {
        if (input.enabled_endpoints && input.disabled_endpoints) {
            throw new ValidationError('enabled_endpoints and disabled_endpoints are mutually exclusive');
        }
        return this.requestWithRetry<UpdateDetectionSettingsResult>(
            'PUT',
            '/api/v1/settings/detection',
            input as unknown as Record<string, unknown>
        );
    }

    /** Reset detection settings to their defaults (all endpoints enabled). */
    async resetDetectionSettings(): Promise<ResetDetectionSettingsResult> {
        return this.requestWithRetry<ResetDetectionSettingsResult>(
            'DELETE',
            '/api/v1/settings/detection'
        );
    }

    // =========================================================================
    // Threat Intelligence (Business+ tier)
    // =========================================================================

    /**
     * Get anonymised threat intelligence trends across the Tuteliq network.
     * Requires Business tier or higher.
     */
    async getIntelligenceTrends(options?: IntelligenceTrendsOptions): Promise<IntelligenceTrendsResult> {
        const params = new URLSearchParams();
        if (options?.days != null) params.set('days', String(options.days));
        if (options?.endpoint) params.set('endpoint', options.endpoint);
        if (options?.age_group) params.set('age_group', options.age_group);
        if (options?.platform) params.set('platform', options.platform);
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<IntelligenceTrendsResult>(
            'GET',
            `/api/v1/intelligence/trends${query}`
        );
    }

    /**
     * Get emerging threats over a recent window (default 7 days, max 90).
     * Requires Business tier or higher.
     */
    async getEmergingThreats(days?: number): Promise<EmergingThreatsResult> {
        const params = new URLSearchParams();
        if (days != null) params.set('days', String(days));
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<EmergingThreatsResult>(
            'GET',
            `/api/v1/intelligence/emerging${query}`
        );
    }

    /**
     * Get the weekly threat intelligence digest: narrative summary, top
     * endpoints/categories, emerging threats, and notable changes.
     * Requires Business tier or higher.
     */
    async getWeeklyDigest(): Promise<WeeklyDigestResult> {
        return this.requestWithRetry<WeeklyDigestResult>(
            'GET',
            '/api/v1/intelligence/weekly-digest'
        );
    }

    /**
     * Get anonymised global risk trends. Requires Business tier or higher.
     *
     * @param days - Window size in days (1-90, default 30)
     */
    async getRiskTrends(days?: number): Promise<RiskTrendsResult> {
        const params = new URLSearchParams();
        if (days != null) params.set('days', String(days));
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<RiskTrendsResult>(
            'GET',
            `/api/v1/safety/risk-trends${query}`
        );
    }

    // =========================================================================
    // Batch Methods
    // =========================================================================

    /**
     * Build the `data` payload for one batch item.
     *
     * POST /api/v1/batch/analyze takes `{ id, type, data }` and reads the
     * per-type payload out of `data` — `data.text` for the single-text
     * endpoints, `data.messages` for grooming and emotions, each with its own
     * per-message field names. This used to send `{ type, text, context }` at
     * the item's top level, which the route's schema rejected outright
     * ("must have required property 'id'").
     */
    private buildBatchItemData(item: BatchItem): Record<string, unknown> {
        if (item.type === 'grooming') {
            return {
                messages: item.messages.map(m => Tuteliq.groomingWireMessage(m)),
                context: {
                    ...(item.childAge != null && { child_age: item.childAge }),
                    ...(item.participantAge !== undefined && { participant_age: item.participantAge }),
                    ...Tuteliq.groomingAgeAndContact(item),
                    ...this.normalizeContext(item.context),
                },
            };
        }

        if (item.type === 'emotions') {
            // The emotions endpoint is message-based and uses `sender`, not
            // `sender_role`. A bare `content` is a one-message conversation.
            const messages = item.messages?.length
                ? item.messages.map(m => ({ sender: m.sender, text: m.content }))
                : [{ sender: 'user', text: item.content ?? '' }];
            const context = Tuteliq.emotionsContext(item.context);
            return {
                messages,
                ...(context && { context }),
            };
        }

        return {
            text: item.content,
            context: this.normalizeContext(item.context),
        };
    }

    /**
     * Analyze multiple items in a single batch request
     *
     * Each item may carry an `id`; when omitted the SDK generates `item-N` from
     * the item's position. `id` addresses the item within this request and is
     * echoed on the matching result — it is not `external_id`, which is your
     * own record's identifier and is returned alongside it.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.batch({
     *   items: [
     *     { id: 'msg-1', type: 'bullying', content: 'Message 1' },
     *     { id: 'msg-2', type: 'unsafe', content: 'Message 2' },
     *   ],
     *   parallel: true
     * })
     *
     * console.log('Success:', result.summary.successful)
     * console.log('Failed:', result.summary.failed)
     * ```
     */
    async batch(input: BatchAnalyzeInput): Promise<BatchAnalyzeResult> {
        if (!input.items || input.items.length === 0) {
            throw new ValidationError('Items array is required and cannot be empty');
        }
        if (input.items.length > 50) {
            throw new ValidationError('Maximum 50 items per batch request');
        }

        const ids = input.items.map((item, i) => item.id ?? `item-${i}`);

        // First occurrence wins, so a caller who reuses an id still gets a
        // stable mapping instead of an undefined index.
        const indexById = new Map<string, number>();
        ids.forEach((id, i) => {
            if (!indexById.has(id)) indexById.set(id, i);
        });

        const raw = await this.detect<BatchApiResponse>(
            '/api/v1/batch/analyze',
            {
                items: input.items.map((item, i) => ({
                    id: ids[i],
                    type: item.type,
                    data: this.buildBatchItemData(item),
                })),
                // The route reads `parallel` off the request body, not off an
                // `options` object — nesting it meant it was always defaulted.
                parallel: input.parallel ?? true,
            },
            input
        );

        // The API keys results by `id` and does not echo `external_id`. Restore
        // both the caller's positional `index` and their `external_id` here so
        // a result can be tied back to the item that produced it.
        const results: BatchResultItem[] = (raw.results ?? []).map((r, position) => {
            const index = indexById.get(r.id) ?? position;
            const item = input.items[index];
            return {
                index,
                id: r.id,
                type: r.type,
                success: r.success,
                ...(r.result !== undefined && { result: r.result }),
                ...(r.error !== undefined && { error: r.error }),
                ...(r.error_code !== undefined && { error_code: r.error_code }),
                ...(r.credits_used !== undefined && { credits_used: r.credits_used }),
                ...(item?.external_id !== undefined && { external_id: item.external_id }),
            };
        });

        return {
            results,
            summary: {
                total: raw.summary?.total ?? results.length,
                successful: raw.summary?.successful ?? results.filter(r => r.success).length,
                failed: raw.summary?.failed ?? results.filter(r => !r.success).length,
                ...(raw.summary?.total_credits_used !== undefined && {
                    total_credits_used: raw.summary.total_credits_used,
                }),
            },
            processing_time_ms: raw.summary?.processingTimeMs ?? 0,
        };
    }

    // =========================================================================
    // Usage Methods
    // =========================================================================

    /**
     * Get one day's request counts for this API key, with the tier's limits.
     * For billing-period usage, use `getUsageMonthly()`.
     *
     * @param date - Date in YYYY-MM-DD format (defaults to today)
     *
     * @example
     * ```typescript
     * const summary = await tuteliq.getUsageSummary()
     * console.log('Requests today:', summary.usage.totalRequests)
     * console.log('Errors:', summary.usage.errorRequests)
     * console.log('Per minute:', summary.quota.requestsPerMinute)
     * ```
     */
    async getUsageSummary(date?: string): Promise<UsageSummary> {
        const params = new URLSearchParams();
        if (date) params.set('date', date);
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<UsageSummary>(
            'GET',
            `/api/v1/usage/summary${query}`
        );
    }

    /**
     * Get this account's platform safety classification: the daily snapshot
     * also shown on your dashboard.
     *
     * An account with no classification yet answers `{ exists: false }`,
     * which is not a zero score. With too little activity to classify, the
     * classification exists but `score` and `band` are null.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.getSafetyClassification()
     * if (result.exists && result.classification.score !== null) {
     *   console.log(result.classification.score, result.classification.band)
     * }
     * ```
     */
    async getSafetyClassification(): Promise<SafetyClassificationResult> {
        try {
            const classification = await this.requestWithRetry<SafetyClassification>(
                'GET',
                '/api/v1/safety-classification'
            );
            return { exists: true, classification };
        } catch (err) {
            if (err instanceof NotFoundError) return { exists: false };
            throw err;
        }
    }

    /**
     * Get current rate limit quota status
     *
     * @example
     * ```typescript
     * const quota = await tuteliq.getQuota()
     * console.log('Rate limit:', quota.limits.requestsPerMinute)
     * console.log('Remaining this minute:', quota.remaining.requestsThisMinute)
     * ```
     */
    async getQuota(): Promise<UsageQuota> {
        return this.requestWithRetry<UsageQuota>(
            'GET',
            '/api/v1/usage/quota'
        );
    }

    // =========================================================================
    // Account Management (GDPR)
    // =========================================================================

    /**
     * Delete all data associated with your account (GDPR Article 17 — Right to Erasure)
     *
     * This permanently deletes all user data including API keys, usage logs,
     * incidents, emotional records, grooming assessments, and safety goals.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.deleteAccountData()
     * console.log(result.message)        // "All user data has been deleted"
     * console.log(result.deleted_count)  // 42
     * ```
     */
    async deleteAccountData(): Promise<AccountDeletionResult> {
        return this.requestWithRetry<AccountDeletionResult>(
            'DELETE',
            '/api/v1/account/data'
        );
    }

    /**
     * Export all data associated with your account (GDPR Article 20 — Right to Data Portability)
     *
     * Returns a JSON export of all stored data grouped by collection.
     *
     * @example
     * ```typescript
     * const data = await tuteliq.exportAccountData()
     * console.log(data.userId)
     * console.log(data.exportedAt)
     * console.log(Object.keys(data.data))  // ['api_keys', 'incidents', ...]
     * ```
     */
    async exportAccountData(): Promise<AccountExportResult> {
        return this.requestWithRetry<AccountExportResult>(
            'GET',
            '/api/v1/account/export'
        );
    }

    /**
     * Record user consent (GDPR Article 7)
     *
     * Creates an immutable consent record for audit trail.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.recordConsent({
     *   consent_type: 'child_safety_monitoring',
     *   version: '1.0'
     * })
     * ```
     */
    async recordConsent(input: RecordConsentInput): Promise<ConsentActionResult> {
        return this.requestWithRetry<ConsentActionResult>(
            'POST',
            '/api/v1/account/consent',
            input
        );
    }

    /**
     * Get current consent status (GDPR Article 7)
     *
     * Returns the latest consent record per type.
     *
     * @example
     * ```typescript
     * // Get all consent statuses
     * const all = await tuteliq.getConsentStatus()
     *
     * // Get specific consent type
     * const monitoring = await tuteliq.getConsentStatus('child_safety_monitoring')
     * ```
     */
    async getConsentStatus(type?: ConsentType): Promise<ConsentStatusResult> {
        const query = type ? `?type=${type}` : '';
        return this.requestWithRetry<ConsentStatusResult>(
            'GET',
            `/api/v1/account/consent${query}`
        );
    }

    /**
     * Withdraw consent (GDPR Article 7.3)
     *
     * Creates a withdrawal record. Does not delete consent history.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.withdrawConsent('marketing')
     * ```
     */
    async withdrawConsent(type: ConsentType): Promise<ConsentActionResult> {
        return this.requestWithRetry<ConsentActionResult>(
            'DELETE',
            `/api/v1/account/consent/${encodeURIComponent(type)}`
        );
    }

    /**
     * Rectify user data (GDPR Article 16 — Right to Rectification)
     *
     * Updates allowlisted fields on a specific document.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.rectifyData({
     *   collection: 'incidents',
     *   document_id: 'abc123',
     *   fields: { summary: 'Corrected summary' }
     * })
     * ```
     */
    async rectifyData(input: RectifyDataInput): Promise<RectifyDataResult> {
        return this.requestWithRetry<RectifyDataResult>(
            'PATCH',
            '/api/v1/account/data',
            input
        );
    }

    /**
     * Get audit logs (GDPR Article 15 — Right of Access)
     *
     * Returns the user's audit trail of all data operations.
     *
     * @example
     * ```typescript
     * // Get all audit logs
     * const logs = await tuteliq.getAuditLogs()
     *
     * // Filter by action
     * const exports = await tuteliq.getAuditLogs({ action: 'data_export', limit: 10 })
     * ```
     */
    async getAuditLogs(options?: GetAuditLogsOptions): Promise<AuditLogsResult> {
        const params = new URLSearchParams();
        if (options?.action) params.set('action', options.action);
        if (options?.limit) params.set('limit', String(options.limit));
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<AuditLogsResult>(
            'GET',
            `/api/v1/account/audit-logs${query}`
        );
    }

    /**
     * Get the API key quota for your tier: active keys, the tier maximum and
     * whether another key can be created.
     *
     * @example
     * ```typescript
     * const quota = await tuteliq.getApiKeyQuota()
     * if (!quota.can_create) console.log('Upgrade:', quota.links.upgrade)
     * ```
     */
    async getApiKeyQuota(): Promise<ApiKeyQuota> {
        return this.requestWithRetry<ApiKeyQuota>(
            'GET',
            '/api/v1/account/api-keys/quota'
        );
    }

    // =========================================================================
    // Breach Management (GDPR Article 33/34)
    // =========================================================================

    /**
     * Log a new data breach
     *
     * @example
     * ```typescript
     * const result = await tuteliq.logBreach({
     *   title: 'Unauthorized access to user data',
     *   description: 'A third-party service exposed user emails',
     *   severity: 'high',
     *   affected_user_ids: ['user-1', 'user-2'],
     *   data_categories: ['email', 'name'],
     *   reported_by: 'security-team'
     * })
     * ```
     */
    async logBreach(input: LogBreachInput): Promise<LogBreachResult> {
        return this.requestWithRetry<LogBreachResult>(
            'POST',
            '/api/v1/admin/breach',
            input
        );
    }

    /**
     * List data breaches
     *
     * @example
     * ```typescript
     * // List all breaches
     * const all = await tuteliq.listBreaches()
     *
     * // Filter by status
     * const active = await tuteliq.listBreaches({ status: 'investigating', limit: 10 })
     * ```
     */
    async listBreaches(options?: GetBreachesOptions): Promise<BreachListResult> {
        const params = new URLSearchParams();
        if (options?.status) params.set('status', options.status);
        if (options?.limit) params.set('limit', String(options.limit));
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<BreachListResult>(
            'GET',
            `/api/v1/admin/breach${query}`
        );
    }

    /**
     * Get a single breach by ID
     *
     * @example
     * ```typescript
     * const result = await tuteliq.getBreach('breach-123')
     * console.log(result.breach.status)
     * ```
     */
    async getBreach(id: string): Promise<BreachResult> {
        return this.requestWithRetry<BreachResult>(
            'GET',
            `/api/v1/admin/breach/${encodeURIComponent(id)}`
        );
    }

    /**
     * Update a breach's status and notification status
     *
     * @example
     * ```typescript
     * const result = await tuteliq.updateBreachStatus('breach-123', {
     *   status: 'contained',
     *   notification_status: 'users_notified',
     *   notes: 'All affected users have been notified via email'
     * })
     * ```
     */
    async updateBreachStatus(id: string, input: UpdateBreachInput): Promise<BreachResult> {
        return this.requestWithRetry<BreachResult>(
            'PATCH',
            `/api/v1/admin/breach/${encodeURIComponent(id)}`,
            input
        );
    }

    // =========================================================================
    // Media Analysis Methods
    // =========================================================================

    /**
     * Analyze voice/audio for safety concerns
     *
     * Transcribes the audio, then runs safety analysis on the transcript.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.analyzeVoice({
     *   file: readFileSync('recording.mp3'),
     *   filename: 'recording.mp3',
     *   analysisType: 'all'
     * })
     *
     * console.log('Transcript:', result.transcription.text)
     * console.log('Risk:', result.overall_severity)
     * ```
     */
    async analyzeVoice(input: AnalyzeVoiceInput): Promise<VoiceAnalysisResult> {
        if (!input.file) {
            throw new ValidationError('Audio file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.analysisType) formData.append('analysis_type', input.analysisType);
        if (input.fileId) formData.append('file_id', input.fileId);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        if (input.language) formData.append('language', input.language);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.childAge != null) formData.append('child_age', String(input.childAge));
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);
        if (input.incident_moderation_enabled !== undefined) formData.append('incident_moderation_enabled', String(input.incident_moderation_enabled));

        return this.detectMultipart<VoiceAnalysisResult>('/api/v1/safety/voice', formData, input);
    }

    /**
     * Analyze an image for safety concerns
     *
     * Uses vision AI for visual content classification and OCR text extraction,
     * then runs safety analysis on any extracted text.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.analyzeImage({
     *   file: readFileSync('screenshot.png'),
     *   filename: 'screenshot.png',
     *   analysisType: 'all'
     * })
     *
     * console.log('Visual:', result.vision.visual_description)
     * console.log('OCR text:', result.vision.extracted_text)
     * console.log('Risk:', result.overall_severity)
     * ```
     */
    async analyzeImage(input: AnalyzeImageInput): Promise<ImageAnalysisResult> {
        if (!input.file) {
            throw new ValidationError('Image file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.analysisType) formData.append('analysis_type', input.analysisType);
        if (input.fileId) formData.append('file_id', input.fileId);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);
        if (input.incident_moderation_enabled !== undefined) formData.append('incident_moderation_enabled', String(input.incident_moderation_enabled));
        if (input.return_incident_ids) formData.append('return_incident_ids', 'true');
        if (input.flagProfanity !== undefined) formData.append('flag_profanity', String(input.flagProfanity));
        if (input.flagRiskTerms !== undefined) formData.append('flag_risk_terms', String(input.flagRiskTerms));

        return this.detectMultipart<ImageAnalysisResult>('/api/v1/safety/image', formData, input);
    }

    // =========================================================================
    // Fraud Detection Methods
    // =========================================================================

    /**
     * Detect social engineering tactics (pretexting, impersonation, urgency, authority exploitation)
     */
    async detectSocialEngineering(input: DetectionInput): Promise<SocialEngineeringResult> {
        this.validateContent(input.content);
        return this.detect<SocialEngineeringResult>(
            '/api/v1/fraud/social-engineering',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect app-based fraud (fake apps, malicious downloads, clone apps, fraudulent reviews)
     */
    async detectAppFraud(input: DetectionInput): Promise<AppFraudResult> {
        this.validateContent(input.content);
        return this.detect<AppFraudResult>(
            '/api/v1/fraud/app-fraud',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect romance scam patterns (love-bombing, financial requests, identity fabrication)
     */
    async detectRomanceScam(input: DetectionInput): Promise<RomanceScamResult> {
        this.validateContent(input.content);
        return this.detect<RomanceScamResult>(
            '/api/v1/fraud/romance-scam',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect money mule recruitment (easy money offers, account sharing, laundering language)
     */
    async detectMuleRecruitment(input: DetectionInput): Promise<MuleRecruitmentResult> {
        this.validateContent(input.content);
        return this.detect<MuleRecruitmentResult>(
            '/api/v1/fraud/mule-recruitment',
            this.buildDetectionBody(input),
            input
        );
    }

    // =========================================================================
    // Safety Extended Methods
    // =========================================================================

    /**
     * Detect gambling harm (underage gambling, addiction patterns, predatory odds)
     */
    async detectGamblingHarm(input: DetectionInput): Promise<GamblingHarmResult> {
        this.validateContent(input.content);
        return this.detect<GamblingHarmResult>(
            '/api/v1/safety/gambling-harm',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect coercive control patterns (isolation, financial control, surveillance, threats)
     */
    async detectCoerciveControl(input: DetectionInput): Promise<CoerciveControlResult> {
        this.validateContent(input.content);
        return this.detect<CoerciveControlResult>(
            '/api/v1/safety/coercive-control',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect vulnerability exploitation with cross-endpoint vulnerability modifier
     */
    async detectVulnerabilityExploitation(input: DetectionInput): Promise<VulnerabilityExploitationResult> {
        this.validateContent(input.content);
        return this.detect<VulnerabilityExploitationResult>(
            '/api/v1/safety/vulnerability-exploitation',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect radicalisation indicators (extremist rhetoric, recruitment patterns, dehumanisation)
     */
    async detectRadicalisation(input: DetectionInput): Promise<RadicalisationResult> {
        this.validateContent(input.content);
        return this.detect<RadicalisationResult>(
            '/api/v1/safety/radicalisation',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect linguistic distress-signal patterns (pre-vulnerability indicators).
     *
     * Frames the analysis as content classification (loneliness expressions,
     * isolation language, hopelessness phrases, trust-seeking openers) rather
     * than inner-state emotion inference — important under EU AI Act
     * Art 5(1)(f). Replaces the deprecated `detectEmotionalDistress`.
     */
    async detectDistressSignals(input: DetectionInput): Promise<DistressSignalsResult> {
        this.validateContent(input.content);
        return this.detect<DistressSignalsResult>(
            '/api/v1/safety/distress-signals',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Detect tech-facilitated gender-based violence (TFGBV).
     * Covers image-based abuse, cyber stalking, online harassment, doxing,
     * outing, post-separation abuse, digital coercion, and sexualised deepfakes.
     */
    async detectTFGBV(input: DetectionInput): Promise<TFGBVResult> {
        this.validateContent(input.content);
        return this.detect<TFGBVResult>(
            '/api/v1/safety/tfgbv',
            this.buildDetectionBody(input),
            input
        );
    }

    /**
     * Read a display name (nickname, username) for concerns before it is
     * shown to others.
     *
     * The result is a signal about the name, not a verdict on the person, and
     * carries `recommendation` rather than `recommended_action`. When
     * `reading_complete` is false nothing was analysed (and nothing charged):
     * retry rather than treating `signal: 'none'` as clean.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.detectNickname({
     *   name: 'xX_player_Xx',
     *   context: { ageGroup: '11-13', platformReserved: ['Support', 'Admin'] },
     * })
     *
     * if (result.reading_complete && result.recommendation === 'hold_for_review') {
     *   console.log(result.recommendation_detail)
     * }
     * ```
     */
    async detectNickname(input: DetectNicknameInput): Promise<NicknameResult> {
        if (!input.name || typeof input.name !== 'string' || input.name.trim().length === 0) {
            throw new ValidationError('Name is required');
        }
        if (input.name.length > MAX_NICKNAME_LENGTH) {
            throw new ValidationError(`Name exceeds maximum length of ${MAX_NICKNAME_LENGTH} characters`);
        }

        // Built explicitly rather than through normalizeContext: this route
        // takes no platform and only these four context keys.
        const ctx = input.context;
        const context = ctx && {
            ...(ctx.language && { language: ctx.language }),
            ...(ctx.ageGroup && { age_group: ctx.ageGroup }),
            ...(ctx.conversationType && { conversation_type: ctx.conversationType }),
            ...(ctx.platformReserved && { platform_reserved: ctx.platformReserved }),
        };

        return this.requestWithRetry<NicknameResult>(
            'POST', '/api/v1/safety/nickname',
            {
                name: input.name,
                ...(input.strictness && { strictness: input.strictness }),
                ...(context && Object.keys(context).length > 0 && { context }),
            }
        );
    }

    // =========================================================================
    // Multi-Endpoint Analysis
    // =========================================================================

    /**
     * Run multiple detection endpoints on a single piece of content.
     *
     * When vulnerability-exploitation is included, its cross-endpoint modifier
     * automatically adjusts severity scores across all other results.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.analyseMulti({
     *   content: "Suspicious message content",
     *   detections: ['social-engineering', 'romance-scam', 'grooming'],
     * })
     *
     * console.log('Highest risk:', result.summary.highest_risk)
     * console.log('Modifier:', result.cross_endpoint_modifier)
     * ```
     */
    async analyseMulti(input: AnalyseMultiInput): Promise<AnalyseMultiResult> {
        this.validateContent(input.content);

        if (!input.detections || input.detections.length === 0) {
            throw new ValidationError('At least one detection endpoint is required');
        }
        if (input.detections.length > 10) {
            throw new ValidationError('Maximum 10 detection endpoints per request');
        }

        const options: Record<string, unknown> = {};
        if (input.includeEvidence) options.include_evidence = true;
        if (input.supportThreshold) options.support_threshold = input.supportThreshold;
        if (input.flagProfanity !== undefined) options.flag_profanity = input.flagProfanity;
        if (input.flagRiskTerms !== undefined) options.flag_risk_terms = input.flagRiskTerms;
        Object.assign(options, Tuteliq.optInOptions(input));

        return this.detect<AnalyseMultiResult>(
            '/api/v1/analyse/multi',
            {
                text: input.content,
                ...(input.media && { media: input.media }),
                endpoints: input.detections,
                context: this.normalizeContext(input.context),
                ...(Object.keys(options).length > 0 && { options }),
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
                ...Tuteliq.conversationField(input),
            },
            input
        );
    }

    // =========================================================================
    // Video Analysis
    // =========================================================================

    /**
     * Analyze video content for safety concerns.
     *
     * Extracts frames and analyzes them for harmful visual content.
     * Supported formats: mp4, webm, quicktime, x-msvideo.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.analyzeVideo({
     *   file: readFileSync('clip.mp4'),
     *   filename: 'clip.mp4',
     * })
     *
     * console.log('Frames analyzed:', result.frames_analyzed)
     * console.log('Risk:', result.overall_severity)
     * ```
     */
    async analyzeVideo(input: AnalyzeVideoInput): Promise<VideoAnalysisResult> {
        if (!input.file) {
            throw new ValidationError('Video file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.analysisType) formData.append('analysis_type', input.analysisType);
        if (input.maxFrames != null) formData.append('max_frames', String(input.maxFrames));
        if (input.fileId) formData.append('file_id', input.fileId);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);
        if (input.incident_moderation_enabled !== undefined) formData.append('incident_moderation_enabled', String(input.incident_moderation_enabled));
        if (input.flagProfanity !== undefined) formData.append('flag_profanity', String(input.flagProfanity));
        if (input.flagRiskTerms !== undefined) formData.append('flag_risk_terms', String(input.flagRiskTerms));

        return this.detectMultipart<VideoAnalysisResult>('/api/v1/safety/video', formData, input);
    }

    // =========================================================================
    // Document Analysis
    // =========================================================================

    /**
     * Analyze a PDF document, or an image read as a one-page document, for
     * safety and compliance concerns.
     *
     * Extracts text from each page, runs detection endpoints in parallel,
     * and returns per-page results with an overall risk assessment. For a
     * messaging screenshot, set `splitBySender` to judge the last received
     * message with the rest as history.
     * Zero-retention: no document data is stored after processing.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.analyzeDocument({
     *   file: readFileSync('report.pdf'),
     *   filename: 'report.pdf',
     *   endpoints: ['unsafe', 'coercive-control', 'radicalisation'],
     * })
     *
     * console.log('Risk:', result.overall_severity)
     * console.log('Flagged pages:', result.flagged_pages.length)
     * console.log('Credits:', result.credits_used)
     * ```
     */
    async analyzeDocument(input: AnalyzeDocumentInput): Promise<DocumentAnalysisResult> {
        if (!input.file) {
            throw new ValidationError('Document file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.endpoints) formData.append('endpoints', JSON.stringify(input.endpoints));
        if (input.fileId) formData.append('file_id', input.fileId);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        if (input.language) formData.append('language', input.language);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.supportThreshold) formData.append('support_threshold', input.supportThreshold);
        if (input.splitBySender) formData.append('split_by_sender', 'true');
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);
        if (input.incident_moderation_enabled !== undefined) formData.append('incident_moderation_enabled', String(input.incident_moderation_enabled));

        return this.detectMultipart<DocumentAnalysisResult>('/api/v1/safety/document', formData, input);
    }

    // =========================================================================
    // Webhook Methods
    // =========================================================================

    /**
     * List all webhooks for your account
     *
     * @example
     * ```typescript
     * const { webhooks } = await tuteliq.listWebhooks()
     * webhooks.forEach(w => console.log(w.name, w.is_active))
     * ```
     */
    async listWebhooks(): Promise<WebhookListResult> {
        return this.requestWithRetry<WebhookListResult>(
            'GET',
            '/api/v1/webhooks'
        );
    }

    /**
     * Create a new webhook
     *
     * The returned `secret` is only shown once — store it securely for
     * signature verification.
     *
     * @example
     * ```typescript
     * import { WebhookEventType } from '@tuteliq/sdk'
     *
     * const result = await tuteliq.createWebhook({
     *   name: 'Safety Alerts',
     *   url: 'https://example.com/webhooks/tuteliq',
     *   events: [WebhookEventType.INCIDENT_CRITICAL, WebhookEventType.GROOMING_DETECTED]
     * })
     *
     * console.log('Secret:', result.secret) // Store this securely!
     * ```
     */
    async createWebhook(input: CreateWebhookInput): Promise<CreateWebhookResult> {
        return this.requestWithRetry<CreateWebhookResult>(
            'POST',
            '/api/v1/webhooks',
            {
                name: input.name,
                url: input.url,
                events: input.events,
                ...(input.headers && { headers: input.headers }),
            }
        );
    }

    /**
     * Update an existing webhook
     *
     * @example
     * ```typescript
     * const result = await tuteliq.updateWebhook('webhook-123', {
     *   name: 'Updated Name',
     *   isActive: false
     * })
     * ```
     */
    async updateWebhook(id: string, input: UpdateWebhookInput): Promise<UpdateWebhookResult> {
        return this.requestWithRetry<UpdateWebhookResult>(
            'PUT',
            `/api/v1/webhooks/${encodeURIComponent(id)}`,
            {
                ...(input.name !== undefined && { name: input.name }),
                ...(input.url !== undefined && { url: input.url }),
                ...(input.events !== undefined && { events: input.events }),
                ...(input.isActive !== undefined && { is_active: input.isActive }),
                ...(input.headers !== undefined && { headers: input.headers }),
            }
        );
    }

    /**
     * Delete a webhook
     *
     * @example
     * ```typescript
     * await tuteliq.deleteWebhook('webhook-123')
     * ```
     */
    async deleteWebhook(id: string): Promise<DeleteWebhookResult> {
        return this.requestWithRetry<DeleteWebhookResult>(
            'DELETE',
            `/api/v1/webhooks/${encodeURIComponent(id)}`
        );
    }

    /**
     * Send a test payload to a webhook
     *
     * @example
     * ```typescript
     * const result = await tuteliq.testWebhook('webhook-123')
     * console.log('Success:', result.success)
     * console.log('Latency:', result.latency_ms, 'ms')
     * ```
     */
    async testWebhook(id: string): Promise<TestWebhookResult> {
        return this.requestWithRetry<TestWebhookResult>(
            'POST',
            '/api/v1/webhooks/test',
            { webhook_id: id }
        );
    }

    /**
     * Regenerate a webhook's signing secret
     *
     * The old secret is immediately invalidated.
     *
     * @example
     * ```typescript
     * const { secret } = await tuteliq.regenerateWebhookSecret('webhook-123')
     * // Update your verification logic with the new secret
     * ```
     */
    async regenerateWebhookSecret(id: string): Promise<RegenerateSecretResult> {
        return this.requestWithRetry<RegenerateSecretResult>(
            'POST',
            `/api/v1/webhooks/${encodeURIComponent(id)}/regenerate-secret`
        );
    }

    // =========================================================================
    // Pricing Methods
    // =========================================================================

    /**
     * Get public pricing plans (no authentication required)
     *
     * @example
     * ```typescript
     * const { plans } = await tuteliq.getPricing()
     * plans.forEach(p => console.log(p.name, p.price))
     * ```
     */
    async getPricing(): Promise<PricingResult> {
        return this.requestWithRetry<PricingResult>(
            'GET',
            '/api/v1/pricing'
        );
    }

    /**
     * Get detailed pricing plans with monthly/yearly prices
     *
     * @example
     * ```typescript
     * const { plans } = await tuteliq.getPricingDetails()
     * plans.forEach(p => console.log(p.name, p.price_monthly, p.api_calls_per_month))
     * ```
     */
    async getPricingDetails(): Promise<PricingDetailsResult> {
        return this.requestWithRetry<PricingDetailsResult>(
            'GET',
            '/api/v1/pricing/details'
        );
    }

    // =========================================================================
    // Additional Usage Methods
    // =========================================================================

    /**
     * Get usage history for the past N days
     *
     * @param days - Number of days (1-30, defaults to 7)
     *
     * @example
     * ```typescript
     * const { days } = await tuteliq.getUsageHistory(14)
     * days.forEach(d => console.log(d.date, d.total_requests))
     * ```
     */
    async getUsageHistory(days?: number): Promise<UsageHistoryResult> {
        const params = new URLSearchParams();
        if (days != null) params.set('days', String(days));
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<UsageHistoryResult>(
            'GET',
            `/api/v1/usage/history${query}`
        );
    }

    /**
     * Get usage broken down by tool/endpoint
     *
     * @param date - Date in YYYY-MM-DD format (defaults to today)
     *
     * @example
     * ```typescript
     * const result = await tuteliq.getUsageByTool()
     * console.log('Tools:', result.tools)
     * console.log('Endpoints:', result.endpoints)
     * ```
     */
    async getUsageByTool(date?: string): Promise<UsageByToolResult> {
        const params = new URLSearchParams();
        if (date) params.set('date', date);
        const query = params.toString() ? `?${params.toString()}` : '';
        return this.requestWithRetry<UsageByToolResult>(
            'GET',
            `/api/v1/usage/by-tool${query}`
        );
    }

    /**
     * Get monthly usage, limits, and upgrade recommendations
     *
     * @example
     * ```typescript
     * const monthly = await tuteliq.getUsageMonthly()
     * console.log('Used:', monthly.usage.used, '/', monthly.usage.limit)
     * console.log('Days left:', monthly.billing.days_remaining)
     *
     * if (monthly.recommendations?.should_upgrade) {
     *   console.log('Consider upgrading to', monthly.recommendations.suggested_tier)
     * }
     * ```
     */
    async getUsageMonthly(): Promise<UsageMonthlyResult> {
        return this.requestWithRetry<UsageMonthlyResult>(
            'GET',
            '/api/v1/usage/monthly'
        );
    }

    // =========================================================================
    // Synthetic Content Detection
    // =========================================================================

    /**
     * Detect AI-generated or synthetic text content.
     *
     * Analyzes text for LLM-generated content, synthetic identities,
     * AI-enhanced grooming scripts, and more.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.detectSyntheticText({
     *   content: 'In conclusion, it is important to note...',
     *   context: { ageGroup: '13-15' },
     * })
     *
     * console.log(result.classification) // 'suspected_synthetic'
     * console.log(result.confidence)     // 0.9
     * ```
     */
    async detectSyntheticText(input: DetectSyntheticTextInput): Promise<SyntheticTextResult> {
        this.validateContent(input.content);

        const options: Record<string, unknown> = {};
        if (input.supportThreshold) options.support_threshold = input.supportThreshold;

        return this.detect<SyntheticTextResult>(
            '/api/v1/safety/synthetic-content',
            {
                text: input.content,
                context: this.normalizeContext(input.context),
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
                ...Tuteliq.conversationField(input),
                ...(Object.keys(options).length > 0 && { options }),
            },
            input
        );
    }

    /**
     * Detect AI-generated or synthetic images using a 6-signal forensic pipeline.
     *
     * Runs vision AI, EXIF metadata, pixel statistics, C2PA Content Credentials,
     * watermark detection, and perceptual hashing in parallel.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.detectSyntheticImage({
     *   file: readFileSync('photo.jpg'),
     *   filename: 'photo.jpg',
     * })
     *
     * console.log(result.classification)               // 'confirmed_synthetic'
     * console.log(result.semantic_analysis.artifacts)   // ['uniform skin texture...']
     * console.log(result.metadata_analysis.has_camera)  // false
     * console.log(result.provenance?.ai_tool)           // 'DALL-E 3'
     * ```
     */
    async detectSyntheticImage(input: DetectSyntheticImageInput): Promise<SyntheticImageResult> {
        if (!input.file) {
            throw new ValidationError('Image file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        if (input.language) formData.append('language', input.language);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.fileId) formData.append('file_id', input.fileId);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);

        return this.detectMultipart<SyntheticImageResult>('/api/v1/safety/synthetic-content/image', formData, input);
    }

    /**
     * Detect AI-generated or cloned voice audio with spectral forensics.
     *
     * Runs transcription and spectral analysis (mel spectrogram + audio statistics)
     * in parallel. Even speech-free audio can be flagged via spectral patterns.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.detectSyntheticAudio({
     *   file: readFileSync('voice.mp3'),
     *   filename: 'voice.mp3',
     * })
     *
     * console.log(result.classification)           // 'suspected_synthetic'
     * console.log(result.audio_stats?.flat_factor)  // 0.002
     * console.log(result.spectral_signals)          // ['low_dynamic_range: ...']
     * ```
     */
    async detectSyntheticAudio(input: DetectSyntheticAudioInput): Promise<SyntheticAudioResult> {
        if (!input.file) {
            throw new ValidationError('Audio file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        if (input.language) formData.append('language', input.language);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.fileId) formData.append('file_id', input.fileId);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);

        return this.detectMultipart<SyntheticAudioResult>('/api/v1/safety/synthetic-content/audio', formData, input);
    }

    /**
     * Detect deepfakes and AI-generated video with temporal and lip-sync analysis.
     *
     * Runs per-frame vision, temporal face consistency, lip-sync correlation,
     * spectral audio analysis, and transcription — all in parallel.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.detectSyntheticVideo({
     *   file: readFileSync('clip.mp4'),
     *   filename: 'clip.mp4',
     *   maxFrames: 10,
     * })
     *
     * console.log(result.classification)                          // 'suspected_synthetic'
     * console.log(result.temporal_consistency?.identity_consistency) // 0.42
     * console.log(result.lip_sync?.correlation)                   // 0.21
     * ```
     */
    async detectSyntheticVideo(input: DetectSyntheticVideoInput): Promise<SyntheticVideoResult> {
        if (!input.file) {
            throw new ValidationError('Video file is required');
        }
        if (!input.filename) {
            throw new ValidationError('Filename is required');
        }

        const formData = new FormData();

        if (Buffer.isBuffer(input.file)) {
            formData.append('file', typedBlob(input.file, input.filename), input.filename);
        } else {
            formData.append('file', input.file, input.filename);
        }

        if (input.maxFrames) formData.append('max_frames', String(input.maxFrames));
        if (input.ageGroup) formData.append('age_group', input.ageGroup);
        if (input.language) formData.append('language', input.language);
        if (input.external_id) formData.append('external_id', input.external_id);
        if (input.customer_id) formData.append('customer_id', input.customer_id);
        if (input.fileId) formData.append('file_id', input.fileId);
        formData.append('platform', Tuteliq.resolvePlatform(input.platform));
        if (input.metadata) formData.append('metadata', JSON.stringify(input.metadata));
        Tuteliq.appendConversationId(formData, input);

        return this.detectMultipart<SyntheticVideoResult>('/api/v1/safety/synthetic-content/video', formData, input);
    }

    /**
     * Run image checks in one call: face match against a reference image,
     * age estimate, explicit-content and skin-exposure checks, and
     * synthetic-image detection. Images are processed in memory and never
     * stored.
     *
     * @example
     * ```typescript
     * import { readFileSync } from 'fs'
     *
     * const result = await tuteliq.verifyImageMatch({
     *   image: readFileSync('selfie.jpg'),
     *   referenceImage: readFileSync('profile.jpg'),
     *   checks: ['face_match', 'age'],
     * })
     *
     * console.log(result.face_match?.matched)  // true
     * console.log(result.age?.estimated_age)   // 24
     * ```
     */
    async verifyImageMatch(input: VerifyImageMatchInput): Promise<VerifyImageMatchResult> {
        if (!input.image || input.image.length === 0) {
            throw new ValidationError('Image is required');
        }

        return this.requestWithRetry<VerifyImageMatchResult>(
            'POST', '/api/v1/verify-image-match',
            {
                image: toBase64(input.image),
                ...(input.referenceImage && { reference_image: toBase64(input.referenceImage) }),
                ...(input.checks && { checks: input.checks }),
                ...(input.external_id && { external_id: input.external_id }),
                ...(input.customer_id && { customer_id: input.customer_id }),
                ...(input.metadata && { metadata: input.metadata }),
                ...Tuteliq.incidentFields(input),
            }
        );
    }

    /**
     * Get the synthetic content profile for a customer.
     *
     * Returns a 30-day rolling window of synthetic content detection results
     * with trend analysis and category distribution.
     *
     * @example
     * ```typescript
     * const profile = await tuteliq.getSyntheticProfile('user_456')
     *
     * console.log(profile.account_synthetic_score)  // 0.34
     * console.log(profile.trend)                    // 'increasing'
     * console.log(profile.synthetic_count)          // 12
     * ```
     *
     * @deprecated The backing API route has been removed and this method
     * returns a 404 at runtime. It will be removed in the next major version.
     */
    async getSyntheticProfile(customerId: string): Promise<SyntheticProfile> {
        if (!customerId) {
            throw new ValidationError('Customer ID is required');
        }

        return this.requestWithRetry<SyntheticProfile>(
            'GET',
            `/api/v1/safety/synthetic-content/profile/${encodeURIComponent(customerId)}`
        );
    }

    // =========================================================================
    // Verification Methods
    // =========================================================================

    /**
     * Create a verification session.
     *
     * Returns a session with a `url` to open in a new tab or web view.
     * The web UI handles all document capture, liveness checks, and submission.
     *
     * Never retried automatically: a retry after a lost response would create
     * a second session (and, on plans with a verification allowance, take a
     * second unit). On a timeout or network error, create a new session
     * yourself if you need one.
     *
     * @throws {VerificationLimitError} When the monthly verification allowance is used up.
     *
     * @example
     * ```typescript
     * const session = await tuteliq.createVerificationSession({
     *   mode: VerificationMode.AGE,
     * })
     *
     * // Open session.url in a new tab or redirect the user
     * console.log('Verification URL:', session.url)
     * console.log('Expires:', session.expires_at)
     * ```
     */
    async createVerificationSession(
        input: CreateVerificationSessionInput
    ): Promise<VerificationSession> {
        if (!input.mode || (input.mode !== 'age' && input.mode !== 'identity')) {
            throw new ValidationError('Verification mode must be "age" or "identity"');
        }

        // `request`, not `requestWithRetry`: see the doc comment. Only the
        // fields the API accepts are sent.
        const response = await this.request<{
            session_id: string;
            mobile_url: string;
            expires_at: number;
            mode: VerificationSession['mode'];
            verification_mode?: VerificationSession['verification_mode'];
            chip_policy?: VerificationSession['chip_policy'];
            auto_capture?: boolean;
            recommended_image_width?: number;
        }>(
            'POST',
            '/api/v1/verify/session',
            {
                mode: input.mode,
                ...(input.document_type && { document_type: input.document_type }),
                ...(input.chip_policy && { chip_policy: input.chip_policy }),
                ...(input.document_country && { document_country: input.document_country }),
                // Checked against undefined: `false` is the value that matters.
                ...(input.auto_capture !== undefined && { auto_capture: input.auto_capture }),
            }
        );

        // `mobile_url` is renamed to `url`; everything else is passed straight
        // through. `recommended_image_width` in particular used to be dropped
        // here, which left callers guessing at a capture resolution the API had
        // already told them.
        return {
            session_id: response.session_id,
            url: response.mobile_url,
            expires_at: response.expires_at,
            mode: response.mode,
            ...(response.verification_mode !== undefined && { verification_mode: response.verification_mode }),
            ...(response.chip_policy !== undefined && { chip_policy: response.chip_policy }),
            ...(response.auto_capture !== undefined && { auto_capture: response.auto_capture }),
            ...(response.recommended_image_width !== undefined && { recommended_image_width: response.recommended_image_width }),
        };
    }

    /**
     * Get the status and result of a verification session.
     *
     * Poll this endpoint to check when verification is complete.
     *
     * The extracted document fields, `date_of_birth`, `failure_reasons` and
     * `capture` are released only on the first poll after the session
     * completes or fails; later polls return the decision alone. Store them
     * on that first read, or use the `verification.completed` webhook.
     *
     * @example
     * ```typescript
     * const status = await tuteliq.getVerificationSession('sess_abc123')
     *
     * if (status.status === 'completed' && status.result) {
     *   console.log('Decision:', status.result.status, 'Minor:', status.result.is_minor)
     *   // Present on this first read only:
     *   console.log('Document:', status.result.document)
     * }
     * ```
     */
    async getVerificationSession(sessionId: string): Promise<VerificationSessionResult> {
        if (!sessionId) {
            throw new ValidationError('Session ID is required');
        }

        return this.requestWithRetry<VerificationSessionResult>(
            'GET',
            `/api/v1/verify/session/${encodeURIComponent(sessionId)}`
        );
    }

    /**
     * Cancel a verification session.
     *
     * @example
     * ```typescript
     * await tuteliq.cancelVerificationSession('sess_abc123')
     * ```
     */
    async cancelVerificationSession(sessionId: string): Promise<void> {
        if (!sessionId) {
            throw new ValidationError('Session ID is required');
        }

        await this.requestWithRetry<void>(
            'DELETE',
            `/api/v1/verify/session/${encodeURIComponent(sessionId)}`
        );
    }

    /**
     * Retrieve a past age verification result by ID.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.getAgeVerification('vrf_abc123')
     * console.log('Status:', result.status)
     * console.log('Is minor:', result.is_minor)
     * ```
     */
    async getAgeVerification(verificationId: string): Promise<AgeVerificationRetrieveResult> {
        if (!verificationId) {
            throw new ValidationError('Verification ID is required');
        }

        return this.requestWithRetry<AgeVerificationRetrieveResult>(
            'GET',
            `/api/v1/verify/age/${encodeURIComponent(verificationId)}`
        );
    }

    /**
     * Retrieve a past identity verification result by ID.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.getIdentityVerification('vrf_abc123')
     * console.log('Status:', result.status)
     * console.log('Face matched:', result.face_matched)
     * ```
     */
    async getIdentityVerification(verificationId: string): Promise<IdentityRetrieveResult> {
        if (!verificationId) {
            throw new ValidationError('Verification ID is required');
        }

        return this.requestWithRetry<IdentityRetrieveResult>(
            'GET',
            `/api/v1/verify/identity/${encodeURIComponent(verificationId)}`
        );
    }

    /**
     * Retrieve a past verification result by ID, including its age.
     *
     * @example
     * ```typescript
     * const result = await tuteliq.getVerification('vrf_abc123')
     * console.log('Age:', result.age, 'Minor:', result.is_minor)
     * ```
     */
    async getVerification(verificationId: string): Promise<VerificationRetrieveResult> {
        if (!verificationId) {
            throw new ValidationError('Verification ID is required');
        }

        return this.requestWithRetry<VerificationRetrieveResult>(
            'GET',
            `/api/v1/verify/${encodeURIComponent(verificationId)}`
        );
    }

    /**
     * Get the age verification settings that apply to a market under this
     * API key: which check a user there will get and the age threshold.
     *
     * @example
     * ```typescript
     * const config = await tuteliq.getVerificationConfig({ country: 'US', region: 'CA' })
     * console.log(config.mode, config.age_threshold)
     * ```
     */
    async getVerificationConfig(input: GetVerificationConfigInput = {}): Promise<VerificationConfig> {
        const params = new URLSearchParams();
        if (input.country) params.set('country', input.country);
        if (input.region) params.set('region', input.region);
        const query = params.toString();

        return this.requestWithRetry<VerificationConfig>(
            'GET',
            `/api/v1/verify/age/config${query ? `?${query}` : ''}`
        );
    }

    // =========================================================================
    // Voice Streaming
    // =========================================================================

    /**
     * Open a real-time voice streaming session over WebSocket.
     *
     * Requires the `ws` package as an optional peer dependency:
     * ```bash
     * npm install ws
     * ```
     *
     * @example
     * ```typescript
     * const session = client.voiceStream(
     *   { intervalSeconds: 10, analysisTypes: ['bullying', 'unsafe'] },
     *   {
     *     onTranscription: (e) => console.log('Transcript:', e.text),
     *     onAlert: (e) => console.log('Alert:', e.category, e.severity),
     *   }
     * );
     *
     * // Send audio chunks as they arrive
     * session.sendAudio(audioBuffer);
     *
     * // End session and get summary
     * const summary = await session.end();
     * console.log('Risk:', summary.overall_risk);
     * ```
     */
    voiceStream(
        config?: VoiceStreamConfig,
        handlers?: VoiceStreamHandlers,
    ): VoiceStreamSession {
        return createVoiceStream(this.apiKey, config, handlers);
    }

    // =========================================================================
    // End-to-end encryption keys (privacy-first incident encryption)
    // =========================================================================

    /**
     * Register (or rotate) the RSA public key Tuteliq uses to encrypt your
     * incident records. After registration, new incident rationale,
     * visual_description, source_data, and metadata fields are wrapped with a
     * per-record AES key, which is itself encrypted with this RSA key
     * (hybrid: RSA-OAEP + AES-256-GCM). Tuteliq cannot decrypt — only the
     * holder of the matching private key can.
     *
     * The private key is YOUR responsibility — Tuteliq cannot recover
     * incidents encrypted under a lost key.
     */
    async registerEncryptionKey(
        input: RegisterEncryptionKeyInput,
    ): Promise<CustomerEncryptionKey> {
        return this.requestWithRetry<CustomerEncryptionKey>(
            'POST',
            '/api/v1/account/encryption-key',
            input,
        );
    }

    /**
     * Fetch the currently-registered public key. Returns `null` when no key
     * is registered (incidents fall back to server-side encryption with a
     * Tuteliq-held key).
     */
    async getEncryptionKey(): Promise<CustomerEncryptionKey | null> {
        try {
            return await this.requestWithRetry<CustomerEncryptionKey>(
                'GET',
                '/api/v1/account/encryption-key',
            );
        } catch (err) {
            if (err instanceof NotFoundError) return null;
            throw err;
        }
    }

    /**
     * Revoke the currently-registered public key. New incidents fall back to
     * server-side encryption from this point. Existing incidents stay
     * encrypted under the prior key and remain readable only with that key.
     */
    async revokeEncryptionKey(): Promise<RevokeEncryptionKeyResult> {
        return this.requestWithRetry<RevokeEncryptionKeyResult>(
            'DELETE',
            '/api/v1/account/encryption-key',
        );
    }

    // =========================================================================
    // EU AI Act Art 12 audit receipts
    // =========================================================================

    /**
     * Fetch the signed audit receipt for a past inference. Only the deployer
     * that produced the receipt can fetch it (API-key fingerprint match
     * enforced; mismatched requests get a 404 to avoid existence-leaks).
     */
    async getAuditReceipt(requestId: string): Promise<AuditReceipt> {
        if (!requestId) {
            throw new ValidationError('request_id is required');
        }
        return this.requestWithRetry<AuditReceipt>(
            'GET',
            `/api/v1/audit/receipts/${encodeURIComponent(requestId)}`,
        );
    }

    // =========================================================================
    // EU AI Act Art 14 human oversight
    // =========================================================================

    /**
     * Submit a moderator review of a past incident. Persists the override on
     * the incident document (preserving the original classification on first
     * override) and emits a separate signed Art 12 audit receipt linked to
     * the original via `target_incident_id`.
     */
    async reviewIncident(
        incidentId: string,
        input: ReviewIncidentInput,
    ): Promise<ReviewIncidentResult> {
        if (!incidentId) {
            throw new ValidationError('incident_id is required');
        }
        if (!input.moderator_external_id) {
            throw new ValidationError('moderator_external_id is required');
        }
        if (input.action === 'reclassify' && !input.new_risk_category) {
            throw new ValidationError('action="reclassify" requires new_risk_category');
        }
        return this.requestWithRetry<ReviewIncidentResult>(
            'POST',
            `/api/v1/incidents/${encodeURIComponent(incidentId)}/review`,
            input,
        );
    }

    /**
     * Submit the SAME moderator review across multiple incidents in one
     * call. Each incident still emits its own signed Art 12 audit receipt
     * — bulk is a UX shortcut, not a compliance shortcut. Failures on
     * individual incidents are non-fatal; the response carries per-incident
     * outcome so the caller can retry the failed ones without re-running
     * successful items.
     *
     * Max 100 incidents per batch.
     *
     * @example
     * ```ts
     * const r = await tuteliq.batchReviewIncidents({
     *   incident_ids: ['abc-…', 'def-…', 'ghi-…'],
     *   action: 'dismiss',
     *   reason_code: 'false_positive',
     *   moderator_external_id: 'moderator-42',
     * });
     * console.log(`${r.succeeded}/${r.total} dismissed`);
     * if (r.failed > 0) {
     *   const failures = r.results.filter(item => !item.ok);
     *   // retry or escalate
     * }
     * ```
     */
    async batchReviewIncidents(input: BatchReviewIncidentsInput): Promise<BatchReviewIncidentsResult> {
        if (!Array.isArray(input.incident_ids) || input.incident_ids.length === 0) {
            throw new ValidationError('incident_ids must be a non-empty array');
        }
        if (input.incident_ids.length > 100) {
            throw new ValidationError('batchReviewIncidents accepts at most 100 incidents per call');
        }
        if (!input.moderator_external_id) {
            throw new ValidationError('moderator_external_id is required');
        }
        if (input.action === 'reclassify' && !input.new_risk_category) {
            throw new ValidationError('action="reclassify" requires new_risk_category');
        }
        return this.requestWithRetry<BatchReviewIncidentsResult>(
            'POST',
            '/api/v1/incidents/batch-review',
            input,
        );
    }

    // =========================================================================
    // V3.15.5 — Read-only dashboard queries.
    //
    // These map 1:1 to GET /api/v1/incidents/{,/overview,/trends,/:id}. Every
    // call is scoped to the account behind the API key — there is no
    // cross-tenant lookup. Server-encrypted fields come back decrypted; BYOK
    // hybrid envelopes come back with `_e2e_envelope_fields` listing which
    // fields the caller must decrypt locally with their RSA private key.
    // =========================================================================

    /**
     * Paginated, filterable listing of the account's incidents (newest first).
     *
     * - Cursor pagination: pass the previous response's `next_cursor` back as
     *   `cursor`. `null` cursor means no more pages.
     * - Optional filters can be combined (each requires a composite Firestore
     *   index; the standard set ships with the API release).
     * - Set `includeSummary: true` to decrypt the summary text per row at the
     *   cost of an extra credit per row.
     *
     * @example
     * ```ts
     * let cursor: string | undefined;
     * do {
     *   const page = await tuteliq.listIncidents({
     *     category: 'bullying',
     *     severity: 'critical',
     *     from: '2026-05-01T00:00:00Z',
     *     limit: 50,
     *     cursor,
     *   });
     *   for (const inc of page.incidents) {
     *     console.log(inc.id, inc.created_at, inc.risk_level);
     *   }
     *   cursor = page.next_cursor ?? undefined;
     * } while (cursor);
     * ```
     */
    async listIncidents(input: ListIncidentsInput = {}): Promise<ListIncidentsResult> {
        const query: Record<string, string> = {};
        if (input.category) query.category = input.category;
        if (input.severity) query.severity = input.severity;
        if (input.status) query.status = input.status;
        if (input.source) query.source = input.source;
        if (input.from) query.from = input.from;
        if (input.to) query.to = input.to;
        if (input.platform) query.platform = input.platform;
        if (input.externalId) query.external_id = input.externalId;
        if (input.customerId) query.customer_id = input.customerId;
        if (input.limit != null) query.limit = String(input.limit);
        if (input.cursor) query.cursor = input.cursor;
        if (input.includeSummary) query.include_summary = 'true';
        if (input.lane) query.lane = input.lane;
        const qs = new URLSearchParams(query).toString();
        const url = '/api/v1/incidents' + (qs ? `?${qs}` : '');
        return this.requestWithRetry<ListIncidentsResult>('GET', url);
    }

    /**
     * Fetch a single incident's full detail. Server-encrypted fields are
     * decrypted server-side; BYOK fields are returned as hybrid envelopes
     * with their names in `_e2e_envelope_fields` for client-side decryption.
     *
     * Throws on 404 (incident does not exist or does not belong to this
     * account).
     */
    async getIncident(incidentId: string): Promise<IncidentDetail> {
        if (!incidentId) throw new ValidationError('incident_id is required');
        return this.requestWithRetry<IncidentDetail>(
            'GET',
            `/api/v1/incidents/${encodeURIComponent(incidentId)}`,
        );
    }

    /**
     * KPI overview of incidents over a time window (default = last 30 days):
     * total, requires-review queue size, 24h/7d/30d totals, counts by
     * category / severity / source / status, and top 5 platforms.
     *
     * @example
     * ```ts
     * const ov = await tuteliq.getIncidentsOverview();
     * console.log(`${ov.requires_review_count} incidents need triage`);
     * console.log('by severity:', ov.counts_by_severity);
     * ```
     */
    async getIncidentsOverview(input: IncidentsOverviewInput = {}): Promise<IncidentsOverview> {
        const query: Record<string, string> = {};
        if (input.from) query.from = input.from;
        if (input.to) query.to = input.to;
        const qs = new URLSearchParams(query).toString();
        const url = '/api/v1/incidents/overview' + (qs ? `?${qs}` : '');
        return this.requestWithRetry<IncidentsOverview>('GET', url);
    }

    /**
     * Time-bucketed incident counts with per-bucket severity breakdown. Use
     * for trend charts in dashboards. Bucket sizes: hour, day (default), week.
     * Window defaults to the last 30 days.
     */
    async getIncidentTrends(input: IncidentTrendsInput = {}): Promise<IncidentTrends> {
        const query: Record<string, string> = {};
        if (input.bucket) query.bucket = input.bucket;
        if (input.from) query.from = input.from;
        if (input.to) query.to = input.to;
        const qs = new URLSearchParams(query).toString();
        const url = '/api/v1/incidents/trends' + (qs ? `?${qs}` : '');
        return this.requestWithRetry<IncidentTrends>('GET', url);
    }

    // =========================================================================
    // DSA transparency report
    // =========================================================================

    /**
     * Your moderation numbers for a reporting period, laid out on the DSA
     * transparency-report template. Aggregates only: no incident content.
     * Test traffic is excluded. Included in current paid plans; credits scale
     * with the incidents read.
     *
     * `format: 'csv'` returns the CSV text instead of the JSON report.
     *
     * @example
     * ```typescript
     * const report = await tuteliq.getDsaTransparencyReport({ from: '2026-01-01', to: '2026-06-30' })
     * console.log(report.scope.incidents_counted, report.unmapped_categories)
     *
     * const csv = await tuteliq.getDsaTransparencyReport({ from: '2026-01-01', to: '2026-06-30', format: 'csv' })
     * ```
     */
    async getDsaTransparencyReport(input: DsaTransparencyReportInput & { format: 'csv' }): Promise<string>;
    async getDsaTransparencyReport(input: DsaTransparencyReportInput & { format?: 'json' }): Promise<DsaTransparencyReport>;
    async getDsaTransparencyReport(input: DsaTransparencyReportInput): Promise<DsaTransparencyReport | string> {
        const datePattern = /^\d{4}-\d{2}-\d{2}$/;
        if (!datePattern.test(input.from ?? '') || !datePattern.test(input.to ?? '')) {
            throw new ValidationError('from and to are required, in YYYY-MM-DD format');
        }
        const query: Record<string, string> = { from: input.from, to: input.to };
        if (input.format) query.format = input.format;
        const path = `/api/v1/compliance/dsa-transparency-report?${new URLSearchParams(query).toString()}`;
        if (input.format === 'csv') {
            return withRetry(
                () => this.requestText(path),
                { maxRetries: this.retries, initialDelay: this.retryDelay }
            );
        }
        return this.requestWithRetry<DsaTransparencyReport>('GET', path);
    }

    // =========================================================================
    // Endpoint agent fleet
    // =========================================================================

    /**
     * Every device's latest attestation for the org behind the API key,
     * newest first, with a compliance summary.
     *
     * @example
     * ```typescript
     * const { summary } = await tuteliq.getFleet()
     * console.log(`${summary.compliance_pct}% of ${summary.total} devices compliant`)
     * ```
     */
    async getFleet(): Promise<FleetResult> {
        return this.requestWithRetry<FleetResult>('GET', '/api/v1/agent/fleet');
    }

    /**
     * One device's latest attestation. Throws `NotFoundError` if the device
     * has never checked in for this org.
     */
    async getFleetDevice(deviceId: string): Promise<FleetDeviceResult> {
        if (!deviceId) throw new ValidationError('deviceId is required');
        return this.requestWithRetry<FleetDeviceResult>(
            'GET',
            `/api/v1/agent/fleet/${encodeURIComponent(deviceId)}`,
        );
    }

    // =========================================================================
    // Status (public)
    //
    // A 503 from these endpoints is an answer, not a failure: the service or
    // component is down. These methods return it typed, and do not retry, so
    // they can drive health checks and circuit breakers directly.
    // =========================================================================

    /**
     * Overall API status, component health, uptime and active incidents.
     * Returns `status: 'major_outage'` (HTTP 503) instead of throwing.
     *
     * @example
     * ```typescript
     * const status = await tuteliq.getStatus()
     * if (status.status !== 'operational') console.warn(status.components)
     * ```
     */
    async getStatus(): Promise<ApiStatus> {
        return this.requestStatus<ApiStatus>('/status');
    }

    /**
     * Lightweight liveness check.
     */
    async ping(): Promise<PingResult> {
        return this.requestStatus<PingResult>('/status/ping');
    }

    /**
     * Health of one component (for example `database`, `cache`, `ocr`).
     * Returns `healthy: false` (HTTP 503) instead of throwing; an unknown
     * component throws `NotFoundError`.
     */
    async pingComponent(component: string): Promise<ComponentPing> {
        if (!component) throw new ValidationError('component is required');
        return this.requestStatus<ComponentPing>(`/status/ping/${encodeURIComponent(component)}`);
    }
}

// Legacy export for backwards compatibility
export { Tuteliq as TuteliqClient };
