import {
    Severity,
    GroomingRisk,
} from '../constants.js';
import { IdempotencyOption, TrackingFields } from './index.js';
import { MessageAnalysis } from './detection.js';
import { ExtractionFields, ExtractionRequestFields } from './extraction.js';
import {
    ConversationType,
    DeclaredRecipient,
    DeclaredSender,
    SpeakerRole,
    SpeakerStance,
    TextDetectionFields,
} from './detection-fields.js';

// Re-export enums for convenience
export { Severity, GroomingRisk };

/**
 * The action Tuteliq recommends, as a fixed set of values ordered weakest to
 * strongest. This is the field to branch on: it is stable across releases and
 * safe to `switch` over.
 *
 * - `none` — no signal
 * - `monitor` — log it, no human needed
 * - `flag_for_review` — queue for a moderator
 * - `block` — withhold or limit the content
 * - `immediate_intervention` — crisis path
 * - `supportive_outreach`, only for a request that set `supportiveOutreach`:
 *   a disclosure of a harm happening now, in place of `flag_for_review`, or in
 *   place of an urgent action when the harm happens away from your platform
 *   (`harm_elsewhere`). A person should respond with support, not enforcement.
 *
 * Human-readable guidance lives in `action_detail`, never here.
 */
export type RecommendedAction =
    | 'none'
    | 'monitor'
    | 'flag_for_review'
    | 'block'
    | 'immediate_intervention'
    | 'supportive_outreach';

/**
 * Direction of travel across a conversation, reported alongside
 * `trajectory_risk` by the endpoints that maintain continuation state.
 *
 * - `rising` — severity is trending upward across turns
 * - `stable` — severity is holding
 * - `declining` — severity is trending downward
 * - `none` — not enough signal to call a direction
 *
 * `declining` is not the same as safe: `trajectory_risk` stays anchored on the
 * worst turn seen and decays only slowly, which is the point.
 */
export type ConversationTrajectory = 'rising' | 'stable' | 'declining' | 'none';

/** Weakest to strongest. Used to compare and combine actions. */
const ACTION_RANK: Record<RecommendedAction, number> = {
    none: 0,
    monitor: 1,
    flag_for_review: 2,
    block: 3,
    immediate_intervention: 4,
    // Returned in place of `flag_for_review` for a disclosure of a harm
    // happening now, only to a caller that set `supportiveOutreach`: a person
    // should still respond, with support rather than enforcement.
    supportive_outreach: 2,
};

/**
 * True when the verdict warrants a human looking at it, i.e. `flag_for_review`
 * or stronger. Use this instead of branching on the bare presence of a signal:
 * `is_bullying` / `unsafe` / a `low` grooming risk all fire on monitor-only
 * cases and will over-alert.
 */
export function isActionable(action: RecommendedAction | undefined): boolean {
    return action !== undefined && ACTION_RANK[action] >= ACTION_RANK.flag_for_review;
}

/**
 * Spellings older API versions used for the same rungs. The SDK and the API
 * are released separately, so a current SDK will talk to an older deployment
 * during a rollout. Mapping these rather than ignoring them keeps a
 * moderator-worthy verdict from being silently downgraded across that window.
 */
const LEGACY_ALIASES: Record<string, RecommendedAction> = {
    no_action: 'none',
    flag_for_moderator: 'flag_for_review',
};

/**
 * Normalise a value from the API into the canonical enum. Returns `undefined`
 * for anything unrecognised, so callers can decide how to treat it.
 */
export function toRecommendedAction(value: unknown): RecommendedAction | undefined {
    if (typeof value !== 'string') return undefined;
    if (value in ACTION_RANK) return value as RecommendedAction;
    return LEGACY_ALIASES[value];
}

/**
 * The strongest action among the given values. Absent values are skipped and
 * legacy spellings are mapped; a value that cannot be recognised at all is
 * treated as `flag_for_review` rather than discarded, so an unfamiliar verdict
 * from a newer API reaches a human instead of vanishing.
 */
export function strongestAction(
    actions: Array<RecommendedAction | string | undefined>,
): RecommendedAction {
    let best: RecommendedAction = 'none';
    for (const raw of actions) {
        if (raw === undefined || raw === null) continue;
        const action = toRecommendedAction(raw) ?? 'flag_for_review';
        // On a tie with `supportive_outreach`, `flag_for_review` wins: another
        // result asking for review must not be routed to the support lane.
        const outranks = ACTION_RANK[action] > ACTION_RANK[best]
            || (ACTION_RANK[action] === ACTION_RANK[best] && action === 'flag_for_review');
        if (outranks) best = action;
    }
    return best;
}

/**
 * One prior turn of a conversation, for `ContextInput.priorMessages`.
 */
export interface PriorMessage {
    /** Sender's role in this conversation (e.g. "user", "contact", "adult", "child") */
    role: string;
    /** Message text */
    text: string;
    /** ISO 8601 timestamp of the message (optional) */
    timestamp?: string;
    /** GIFs or stickers sent with the message. */
    media?: MessageMedia[];
}

/**
 * A GIF or sticker sent with a message, described by what its provider says
 * about it. Read as part of the message; the image itself is never fetched.
 */
export interface MessageMedia {
    type: 'gif' | 'sticker';
    /** The provider's title (max 100 characters). */
    title?: string;
    /** The provider's tags (up to 8, max 32 characters each). */
    tags?: string[];
    /** The emoji the provider associates with it (max 16 characters). */
    emoji?: string;
}

/**
 * Context type - can be a string shorthand or detailed object
 */
export type ContextInput = string | {
    /** Language of the content (e.g., "en") */
    language?: string;
    /** Age group (e.g., "11-13", "14-17") */
    ageGroup?: string;
    /** Relationship between participants (e.g., "classmates", "strangers") */
    relationship?: string;
    /**
     * Your platform/app name (e.g. "MyApp", "Discord Bot"), used for dashboard
     * attribution and calibration. The SDK appends its own identifier before
     * sending it — "MyApp" is sent to the API as "MyApp - Node SDK" — so pass
     * your product's name here, not a category like "chat" or "social_media".
     */
    platform?: string;
    /** ISO 3166-1 alpha-2 country code (e.g., "GB", "US") for geo-localised helpline data */
    country?: string;
    /**
     * Prior turns of this conversation, oldest first, submitted for THIS
     * request only — never stored server-side, used once to build the
     * analysis prompt for this call and then discarded. Lets a single call
     * see the trajectory a gradually-building risk needs, without calling
     * once per message. Supported by `detectUnsafe` and the fraud/coercive
     * control/distress-signals endpoint family; ignored (harmlessly) by
     * endpoints with no multi-turn content field of their own, e.g.
     * `detectBullying` (use its `continuationToken` instead) and
     * `detectGrooming` (which takes a required `messages` array directly).
     */
    priorMessages?: PriorMessage[];
    /** The sender, as your platform knows them. Declared, never inferred from the text. */
    sender?: DeclaredSender;
    /** The recipients (up to 20) and how each is related to the sender. */
    recipients?: DeclaredRecipient[];
    /**
     * The setting the text was written in. When omitted, the account's
     * `default_conversation_type` applies if one is set. The setting in effect
     * is echoed as `conversation_type_in_effect`.
     */
    conversationType?: ConversationType;
    /**
     * Opt in to a reading of whether the speaker says they are a minor in
     * words other than an age. Returned as `minor_disclosure`.
     */
    minorDisclosureCheck?: boolean;
    /**
     * `detectDistressSignals` only: whether the author is the person in
     * distress (`subject`) or someone responding to them (`responder`).
     * Echoed as `distress_subject`.
     */
    authorRole?: 'subject' | 'responder';
};

/**
 * Request fields shared by the single-endpoint text detectors.
 */
export interface TextDetectionRequestFields {
    /** Ask for a signed, non-identifying detection attestation (`attestation` on the result). */
    attestation?: boolean;
    /** Your id for this message (max 128 characters). */
    messageId?: string;
}

/**
 * Groups detections into one incident per conversation, on the routes that
 * record incidents. While the conversation has an open incident, later
 * detections in it, from any detector, are added to that incident instead of
 * opening new ones, and you are notified again only when it becomes more
 * serious. Takes precedence over grouping by `external_id`.
 */
export interface ConversationGrouping {
    /** Your id for the conversation, thread or channel (max 255 characters). */
    conversation_id?: string;
}

/** Opt-in to the support lane, on the routes that offer it. */
export interface SupportiveOutreachOption {
    /**
     * When true, a disclosure of a harm happening now (someone telling of it
     * and asking for help) comes back as `recommended_action:
     * 'supportive_outreach'` instead of `flag_for_review`. An urgent action is
     * changed only when the harm happens away from your platform (at home, at
     * school, on another named app): the result then carries `harm_elsewhere`
     * and keeps its severity, so respond quickly. List those cases with `listIncidents({ lane: 'support' })`.
     */
    supportiveOutreach?: boolean;
}

// =============================================================================
// Crisis Support
// =============================================================================

/** A single crisis helpline entry. */
export interface SupportHelpline {
    /** Organisation name */
    name: string;
    /** Phone number or short code, as dialled locally */
    number: string;
    /** What the line covers */
    description?: string;
    /**
     * Coarse topic of the line, e.g. `childProtection`, `mentalHealth`,
     * `domesticViolence`, `fraudPrevention`, `gambling`, `crisis`, `general`.
     * Use it to tell a topical line apart from a general one.
     */
    category?: string;
    /** Opening hours, e.g. "24/7" */
    available?: string;
}

/** Guidance shown alongside the helplines. */
export interface SupportResponseGuide {
    category?: string;
    immediateActions: string[];
    /** @deprecated Not returned by the API. */
    childSpecificActions?: string[];
    resources: Array<{ name: string; description?: string; url?: string }>;
    /** @deprecated Not returned by the API. */
    confidential?: boolean;
    /** @deprecated Not returned by the API. */
    language?: string;
}

/**
 * Crisis support block attached to a positive detection once the result meets
 * the request's `supportThreshold`. Localised to `context.country` when one is
 * supplied, otherwise to the account's country, otherwise inferred from the
 * detected language.
 */
export interface SupportData {
    /** ISO 3166-1 alpha-2 code the helplines were localised for */
    country?: string;
    /** Display name of that country */
    country_name?: string;
    /** Local emergency number */
    emergency_number?: string;
    helplines: SupportHelpline[];
    /** Highest-priority guide */
    response_guide?: SupportResponseGuide;
    /** @deprecated Not returned by the API; use `response_guide`. */
    response_guides?: SupportResponseGuide[];
    /** @deprecated Not returned by the API. */
    language?: string;
}

// =============================================================================
// Bullying Detection
// =============================================================================

export interface DetectBullyingInput
    extends TrackingFields, IdempotencyOption, TextDetectionRequestFields, ConversationGrouping, SupportiveOutreachOption, ExtractionRequestFields {
    /** The content to analyze */
    content: string;
    /** Context for better analysis - string shorthand or detailed object */
    context?: ContextInput;
    /** Minimum severity to show crisis support resources (default: 'high'). Critical always shows. */
    supportThreshold?: 'low' | 'medium' | 'high' | 'critical';
    /**
     * Fast mode. When true, the response omits the per-message
     * `message_analysis` breakdown and returns only the conversation-level
     * verdict (risk level, flags, recommended action). Lower latency and a
     * smaller payload — use it to screen live chat in real time, then re-run
     * flagged content in standard mode for the full breakdown. The verdict
     * itself is unchanged.
     */
    verdictOnly?: boolean;
    /**
     * Opaque signed token returned by a prior /bullying call. Carries derived
     * conversation-trajectory state (category counts, severity history) into
     * the next call without storing any user content server-side. Pass back
     * verbatim to maintain multi-turn awareness across calls.
     */
    continuationToken?: string;
    /**
     * If true, discard any provided continuationToken and start a fresh
     * conversation. Useful when starting a new chat in the same session.
     */
    resetConversation?: boolean;
    /**
     * Additive, deterministic word-list flag for plain profanity/vulgarity.
     * When true, adds a `profanity` field to the response — never affects
     * `is_bullying`, `severity`, `risk_score`, or `recommended_action`. Free —
     * no extra credits. Not a harm classifier: does not cover slurs or hate
     * speech, which the detector itself already handles with full context.
     * Explicit `true`/`false` here always overrides your account's
     * `default_flag_profanity` setting for this call; omit to use the
     * account default. **Requires the API deployed on or after 2026-08-25.**
     */
    flagProfanity?: boolean;
    /**
     * Additive, deterministic word-list flag for bare drug and violence terms
     * (e.g. "cocaine", "kill"). When true, adds a `risk_terms` field to the
     * response — never affects `is_bullying`, `severity`, `risk_score`, or
     * `recommended_action`. Free — no extra credits. Purely lexical: WILL
     * fire on benign uses of an included term ("kill the lights"), since it
     * cannot read context the way the detector itself does. Explicit
     * `true`/`false` here always overrides your account's
     * `default_flag_risk_terms` setting for this call; omit to use the
     * account default. **Requires the API deployed on or after 2026-08-25.**
     */
    flagRiskTerms?: boolean;
}

/** Bullying types the API returns in `bullying_type`. */
export type BullyingType =
    | 'exclusion'
    | 'verbal_abuse'
    | 'humiliation'
    | 'threat'
    | 'intimidation'
    | 'sexual_harassment'
    | 'body_shaming'
    | 'identity_based'
    | 'impersonation'
    | 'outing'
    | 'pile_on'
    | 'cyberstalking'
    | 'exclusion_threat'
    | 'coded_harassment'
    | 'cyberbullying'
    | 'relational';

export interface BullyingResult extends TextDetectionFields, ExtractionFields {
    /**
     * Whether bullying was detected. False when the message reports bullying
     * rather than doing it (see `bullying_reported`).
     */
    is_bullying: boolean;
    /** Types of bullying detected */
    bullying_type: BullyingType[];
    /**
     * True when the message reports bullying (by its target or a bystander)
     * rather than doing it. `recommended_action` still says whether a person
     * should look at it.
     */
    bullying_reported?: boolean;
    /** Who reported the bullying. Present with `bullying_reported`. */
    bullying_reported_by?: 'target' | 'bystander';
    /** Human-readable; do not branch on it. */
    bullying_reported_reason?: string;
    /** The speaker's relationship to the conduct. */
    speaker_role?: SpeakerRole;
    /** Confidence score (0-1) */
    confidence: number;
    /** Severity of the bullying */
    severity: Severity;
    /**
     * Explanation of the analysis — this is what a moderator reads to triage
     * the incident, and always generated, including when `verdictOnly` is set.
     */
    rationale?: string;
    /**
     * Recommended action, as a stable enum. Branch on this (or `isActionable`)
     * rather than on the bare presence of a signal.
     */
    recommended_action: RecommendedAction;
    /**
     * Optional human-readable expansion of `recommended_action`, for display in
     * a moderator UI. Free text: do not branch on it. Omitted when
     * `verdictOnly` is set — this is the field fast mode cuts, not `rationale`.
     */
    action_detail?: string;
    /** Risk score (0-1) */
    risk_score: number;
    /** Language code used for analysis */
    language?: string;
    /** Language support maturity */
    language_status?: string;
    /** Number of credits consumed by this request */
    credits_used?: number;
    /** Echo of provided external_id (if any) */
    external_id?: string;
    /** Echo of provided customer_id (if any) */
    customer_id?: string;
    /** Echo of provided metadata (if any) */
    metadata?: Record<string, unknown>;
    /**
     * Opaque signed token carrying derived analysis state to the next call.
     * Pass back as `continuationToken` on the next /bullying request to
     * preserve multi-turn awareness without server-side content storage.
     */
    continuation_token?: string;
    /** ISO 8601 expiry timestamp of the continuation_token. */
    continuation_expires_at?: string;
    /**
     * How prior state was sourced: "token" (decoded from a continuation_token),
     * "fresh" (no prior state), "reset" (reset_conversation forced a restart).
     */
    state_source?: 'token' | 'fresh' | 'reset';
    /**
     * Conversation-level risk (0-1). Distinct from `risk_score`, which scores
     * only the message in this request.
     *
     * `risk_score` answers "should I action this message"; `trajectory_risk`
     * answers "is this conversation going badly". They diverge exactly where it
     * matters: a "see you tomorrow :)" sent straight after two flagged turns
     * scores near zero on its own and 0.74 as a conversation. Branch on the
     * higher of the two, not on `risk_score` alone.
     *
     * Anchored on the highest severity seen so far, decaying slowly across
     * benign turns and never falling below the current turn. Derived from the
     * signed `continuation_token`: no message content is stored to produce it.
     *
     * Absent on the first turn of a fresh conversation, where it would only
     * restate `risk_score`.
     */
    trajectory_risk?: number;
    /**
     * Direction of travel across the conversation so far. Absent on the first
     * turn, alongside `trajectory_risk`.
     */
    trajectory?: ConversationTrajectory;
    /**
     * Per-turn severity, oldest first — the evidence behind `trajectory_risk`.
     * Render it rather than asserting the number: it is what shows a moderator
     * why a benign-looking message arrived with elevated conversation risk.
     */
    severity_series?: number[];
    /**
     * Adjustment the API applied to this result, reported for transparency.
     * Descriptive only: route on `recommended_action`.
     */
    escalation_capped?: boolean;
    /** Human-readable text; do not branch on it. */
    escalation_capped_reason?: string;
    /**
     * Present only when `flagProfanity` on this request (or the account-level
     * `default_flag_profanity` setting) is true. Deterministic word-list
     * result — additive, never affects `is_bullying`/`severity`/`risk_score`/
     * `recommended_action`.
     */
    profanity?: { detected: boolean; matches: string[] } | null;
    /**
     * Present only when `flagRiskTerms` on this request (or the account-level
     * `default_flag_risk_terms` setting) is true. Deterministic drug/violence
     * word-list result — additive, never affects
     * `is_bullying`/`severity`/`risk_score`/`recommended_action`. Purely
     * lexical: can fire on benign uses of an included term.
     */
    risk_terms?: { detected: boolean; matches: Array<{ term: string; category: 'drug' | 'violence' }> } | null;
    /**
     * Crisis support resources, present only when the result meets the
     * request's `supportThreshold`. Localised to `context.country`.
     */
    support?: SupportData;
}

// =============================================================================
// Grooming Detection
// =============================================================================

/** How a declared age is known. */
export const AGE_SOURCES = ['verified', 'estimated', 'self_declared', 'unknown'] as const;

/**
 * How a declared age is known. Only an age of 18 or more that is `verified`,
 * or sent with no source, is taken as showing that the person is an adult. An
 * estimated, self-declared or unknown age of 18 or more is not: the
 * conversation is analysed as if that age had not been sent. An age under 18
 * is always used. Send a source only with the age it describes.
 */
export type AgeSource = (typeof AGE_SOURCES)[number];

export interface GroomingMessage {
    /** Role of sender */
    role: 'adult' | 'child' | 'unknown' | string;
    /** Message content */
    content: string;
    /**
     * Optional time THIS message was sent: an ISO 8601 date and time with a
     * time zone, such as `2026-12-22T10:00:00Z` (a `Date` is sent in UTC).
     * Read only when a first contact is sent, to measure the time from first
     * contact to the latest message; then a time in another format is
     * refused.
     */
    timestamp?: string | Date;
    /**
     * Optional numeric age of THIS message's sender. Helps the engine reason
     * about age asymmetry per turn rather than inferring it from `role`.
     */
    senderAge?: number;
    /** How `senderAge` is known. Send only with `senderAge`. */
    senderAgeSource?: AgeSource;
    /**
     * Optional id of THIS message's sender, stable within the conversation
     * (max 128 characters). Lets the detector tell participants apart.
     */
    senderId?: string;
    /** GIFs or stickers sent with the message. */
    media?: MessageMedia[];
}

/**
 * How each age is known and when the participants first made contact. Shared
 * by `detectGrooming` and batch grooming items.
 */
export interface GroomingAgeAndContactFields {
    /** How `childAge` is known. Send only with `childAge`. */
    childAgeSource?: AgeSource;
    /**
     * How `participantAge` is known. Send only with `participantAge`. An
     * unproven adult `participantAge` is still used to read the age gap.
     */
    participantAgeSource?: AgeSource;
    /**
     * Optional. When the participants first made contact: an ISO 8601 date
     * and time with a time zone, such as `2026-12-22T10:00:00Z` (a `Date` is
     * sent in UTC). When it is under 7 days before the latest message time
     * (or the time of the request, when the messages carry none), an alert is
     * not lowered on the grounds that the people seem to know each other
     * already. It never lowers anything; leave it out and nothing changes.
     * Send this or `firstContactElapsedSeconds`, not both.
     */
    firstContactAt?: string | Date;
    /**
     * Optional, instead of `firstContactAt`: the seconds (0 or more) from
     * first contact to the last message in this request. Same effect as
     * `firstContactAt`.
     */
    firstContactElapsedSeconds?: number;
}

export interface DetectGroomingInput
    extends TrackingFields, IdempotencyOption, TextDetectionRequestFields, ConversationGrouping, ExtractionRequestFields, GroomingAgeAndContactFields {
    /** Sequence of messages to analyze */
    messages: GroomingMessage[];
    /** Age of the child (optional) */
    childAge?: number;
    /**
     * Optional age of the non-minor participant in the conversation. When
     * known (e.g. on age-verified platforms), this lets the engine compute
     * the actual age gap rather than infer it from role labels alone.
     */
    participantAge?: number;
    /** Context for better analysis */
    context?: ContextInput;
    /** Minimum severity to show crisis support resources (default: 'high'). Critical always shows. */
    supportThreshold?: 'low' | 'medium' | 'high' | 'critical';
    /**
     * Fast mode. When true, the response omits the per-message
     * `message_analysis` breakdown and returns only the conversation-level
     * verdict (grooming risk, flags, recommended action). Lower latency and a
     * smaller payload — ideal for screening live chat in real time, then
     * re-running flagged conversations in standard mode for the full
     * per-message trajectory. The verdict itself is unchanged.
     */
    verdictOnly?: boolean;
    /**
     * Opaque signed token returned by a prior /grooming call. Carries derived
     * conversation-trajectory state (category counts, severity history) into
     * the next call without storing any user content server-side. Pass back
     * verbatim on the next call to maintain multi-turn awareness across the
     * sliding window — recommended for conversations that exceed a single
     * sane chunk size (~20-30 turns).
     */
    continuationToken?: string;
    /**
     * If true, discard any provided continuationToken and analyze the messages
     * as a fresh conversation. Useful when the user starts a new chat.
     */
    resetConversation?: boolean;
    /**
     * Opt in to a descriptive `relationship_frame` on the result. Costs one
     * extra analysis step and is ignored in `verdictOnly` mode.
     */
    includeRelationshipFrame?: boolean;
}

/** Grooming indicators the API returns in `flags`. */
export type GroomingFlag =
    | 'secrecy_request'
    | 'boundary_pushing'
    | 'photo_request'
    | 'gift_giving'
    | 'isolation'
    | 'flattery'
    | 'sexual_content'
    | 'meeting_request'
    | 'reconnaissance'
    | 'sexualization'
    | 'grooming'
    | 'sextortion';

export interface GroomingResult extends TextDetectionFields, ExtractionFields {
    /** Level of grooming risk detected */
    grooming_risk: GroomingRisk;
    /** Confidence score (0-1) */
    confidence: number;
    /** Grooming indicators/flags detected */
    flags: GroomingFlag[];
    /**
     * `ok` when a verdict was produced. `engine_error` means no verdict could
     * be produced and the action asks for review; `out_of_scope_adults` means
     * the declared participants put the conversation outside this detector's
     * scope, so it was not analysed. Never read a `none` risk on either of
     * those as safe.
     */
    analysis_status?: 'ok' | 'engine_error' | 'out_of_scope_adults';
    /** Whether the speaker is using the tactics or describing someone else using them. */
    speaker_stance?: SpeakerStance;
    /** Descriptive only; present when `includeRelationshipFrame` was requested. */
    relationship_frame?: 'established_offline' | 'online_only' | 'unestablished';
    /**
     * Explanation of the analysis — this is what a moderator reads to triage
     * the incident, and always generated, including when `verdictOnly` is set.
     */
    rationale: string;
    /** Risk score (0-1) */
    risk_score: number;
    /**
     * Recommended action, as a stable enum. Branch on this (or `isActionable`)
     * rather than on the bare presence of a signal.
     */
    recommended_action: RecommendedAction;
    /**
     * Optional human-readable expansion of `recommended_action`, for display in
     * a moderator UI. Free text: do not branch on it. Omitted when
     * `verdictOnly` is set.
     */
    action_detail?: string;
    /** Per-message analysis (conversation-aware endpoints). Omitted when
     *  `verdictOnly` is set. */
    message_analysis?: MessageAnalysis[];
    /** Language code used for analysis */
    language?: string;
    /** Language support maturity */
    language_status?: string;
    /** Number of credits consumed by this request */
    credits_used?: number;
    /** Echo of provided external_id (if any) */
    external_id?: string;
    /** Echo of provided customer_id (if any) */
    customer_id?: string;
    /** Echo of provided metadata (if any) */
    metadata?: Record<string, unknown>;
    /**
     * Opaque signed token carrying derived analysis state to the next call.
     * Pass back as `continuationToken` on the next /grooming request to
     * preserve multi-turn awareness without server-side content storage.
     */
    continuation_token?: string;
    /** ISO 8601 expiry timestamp of the continuation_token. */
    continuation_expires_at?: string;
    /**
     * How prior state was sourced: "token" (decoded from a continuation_token),
     * "fresh" (no prior state), "reset" (reset_conversation forced a restart).
     */
    state_source?: 'token' | 'fresh' | 'reset';
    /**
     * Conversation-level risk (0-1) across every window seen so far. Distinct
     * from `risk_score`, which scores only the messages in this request.
     *
     * Grooming is a slow burn, so a chunked conversation whose current window
     * reads benign can still be at high conversation risk. Branch on the higher
     * of the two, not on `risk_score` alone.
     *
     * Anchored on the highest severity seen so far, decaying slowly across
     * benign windows and never falling below the current one. Derived from the
     * signed `continuation_token`: no message content is stored to produce it.
     *
     * Absent on the first call of a fresh conversation.
     */
    trajectory_risk?: number;
    /**
     * Direction of travel across the conversation so far. Absent on the first
     * call, alongside `trajectory_risk`.
     */
    trajectory?: ConversationTrajectory;
    /**
     * Per-window severity, oldest first — the evidence behind
     * `trajectory_risk`. Render it rather than asserting the number: it is what
     * shows a moderator why a benign-looking window carries elevated
     * conversation risk.
     */
    severity_series?: number[];
    /**
     * Crisis support resources, present only when the result meets the
     * request's `supportThreshold`. Localised to `context.country`.
     */
    support?: SupportData;
}

// =============================================================================
// Unsafe Content Detection
// =============================================================================

export interface DetectUnsafeInput
    extends TrackingFields, IdempotencyOption, TextDetectionRequestFields, ConversationGrouping, ExtractionRequestFields {
    /** The content to analyze */
    content: string;
    /** Context for better analysis */
    context?: ContextInput;
    /** Minimum severity to show crisis support resources (default: 'high'). Critical always shows. */
    supportThreshold?: 'low' | 'medium' | 'high' | 'critical';
    /**
     * Opaque signed token returned by a prior /unsafe call. Carries derived
     * conversation-trajectory state (category counts, severity history) into
     * the next call without storing any user content server-side. Pass back
     * verbatim to maintain multi-turn awareness across calls -- the
     * alternative to submitting the whole conversation via
     * `context.priorMessages` on every call.
     */
    continuationToken?: string;
    /**
     * If true, discard any provided continuationToken and start a fresh
     * conversation. Useful when starting a new chat in the same session.
     */
    resetConversation?: boolean;
    /**
     * Start a new conversation while keeping the cross-conversation pattern
     * carried by `continuationToken`. Requires `continuationToken`.
     */
    newConversation?: boolean;
    /**
     * Fast mode. When true, the response omits any per-message
     * `message_analysis` breakdown and returns only the verdict. Lower latency
     * and a smaller payload for real-time screening; the verdict is unchanged.
     */
    verdictOnly?: boolean;
    /**
     * Additive, deterministic word-list flag for plain profanity/vulgarity.
     * When true, adds a `profanity` field to the response — never affects
     * `unsafe`, `severity`, `risk_score`, or `recommended_action`. Free — no
     * extra credits. Not a harm classifier: does not cover slurs or hate
     * speech, which the detector itself already handles with full context.
     * Explicit `true`/`false` here always overrides your account's
     * `default_flag_profanity` setting for this call; omit to use the
     * account default. **Requires the API deployed on or after 2026-08-25.**
     */
    flagProfanity?: boolean;
    /**
     * Additive, deterministic word-list flag for bare drug and violence terms
     * (e.g. "cocaine", "kill"). When true, adds a `risk_terms` field to the
     * response — never affects `unsafe`, `severity`, `risk_score`, or
     * `recommended_action`. Free — no extra credits. Purely lexical: WILL
     * fire on benign uses of an included term ("kill the lights"), since it
     * cannot read context the way the detector itself does. Explicit
     * `true`/`false` here always overrides your account's
     * `default_flag_risk_terms` setting for this call; omit to use the
     * account default. **Requires the API deployed on or after 2026-08-25.**
     */
    flagRiskTerms?: boolean;
}

export interface UnsafeResult extends TextDetectionFields, ExtractionFields {
    /** Whether unsafe content was detected */
    unsafe: boolean;
    /** Categories of unsafe content detected */
    categories: string[];
    /** Published influences on severity. */
    context_factors?: string[];
    /**
     * True when the result rests on a child reporting a risk to somebody
     * else. Route it to your safeguarding process.
     */
    third_party_concern?: boolean;
    /** Human-readable; do not branch on it. */
    third_party_concern_reason?: string;
    /** Severity of the unsafe content */
    severity: Severity;
    /** Confidence score (0-1) */
    confidence: number;
    /** Risk score (0-1) */
    risk_score: number;
    /** @deprecated Not returned by the API; derive a level from `risk_score` or `severity`. */
    risk_level?: 'none' | 'low' | 'medium' | 'high' | 'critical';
    /**
     * Explanation of the analysis — this is what a moderator reads to triage
     * the incident, and always generated, including when `verdictOnly` is set.
     */
    rationale?: string;
    /**
     * Recommended action, as a stable enum. Branch on this (or `isActionable`)
     * rather than on the bare presence of a signal.
     */
    recommended_action: RecommendedAction;
    /**
     * Optional human-readable expansion of `recommended_action`, for display in
     * a moderator UI. Free text: do not branch on it. Omitted when
     * `verdictOnly` is set — this is the field fast mode cuts, not `rationale`.
     */
    action_detail?: string;
    /** Language code used for analysis */
    language?: string;
    /** Language support maturity */
    language_status?: string;
    /** Number of credits consumed by this request */
    credits_used?: number;
    /** Echo of provided external_id (if any) */
    external_id?: string;
    /** Echo of provided customer_id (if any) */
    customer_id?: string;
    /** Echo of provided metadata (if any) */
    metadata?: Record<string, unknown>;
    /**
     * Opaque signed token carrying derived analysis state to the next call.
     * Pass back as `continuationToken` on the next /unsafe request to
     * preserve multi-turn awareness without server-side content storage.
     */
    continuation_token?: string;
    /** ISO 8601 expiry timestamp of the continuation_token. */
    continuation_expires_at?: string;
    /**
     * How prior state was sourced: "token" (decoded from a continuationToken),
     * "fresh" (no prior state), "reset" (resetConversation forced a restart).
     */
    state_source?: 'token' | 'fresh' | 'reset';
    /**
     * Conversation-level risk (0-1), derived from the signed continuation
     * token. Distinct from `risk_score`, which scores only this request's
     * content. Absent on the first turn of a fresh conversation.
     */
    trajectory_risk?: number;
    /** Direction of travel across the conversation so far. Absent alongside `trajectory_risk`. */
    trajectory?: ConversationTrajectory;
    /** Per-turn severity, oldest first — the evidence behind `trajectory_risk`. */
    severity_series?: number[];
    /**
     * Adjustment the API applied to this result, reported for transparency.
     * Descriptive only: route on `recommended_action`.
     */
    escalation_capped?: boolean;
    /** Human-readable text; do not branch on it. */
    escalation_capped_reason?: string;
    /**
     * Present only when `flagProfanity` on this request (or the account-level
     * `default_flag_profanity` setting) is true. Deterministic word-list
     * result — additive, never affects `unsafe`/`severity`/`risk_score`/
     * `recommended_action`.
     */
    profanity?: { detected: boolean; matches: string[] } | null;
    /**
     * Present only when `flagRiskTerms` on this request (or the account-level
     * `default_flag_risk_terms` setting) is true. Deterministic drug/violence
     * word-list result — additive, never affects
     * `unsafe`/`severity`/`risk_score`/`recommended_action`. Purely lexical:
     * can fire on benign uses of an included term.
     */
    risk_terms?: { detected: boolean; matches: Array<{ term: string; category: 'drug' | 'violence' }> } | null;
    /**
     * Crisis support resources, present only when the result meets the
     * request's `supportThreshold`. Localised to `context.country`.
     */
    support?: SupportData;
}

// =============================================================================
// Quick Analysis (Combined)
// =============================================================================

/**
 * `supportiveOutreach` is forwarded to the bullying detection, as on
 * `detectBullying` directly. The unsafe detection does not offer it.
 */
export interface AnalyzeInput extends TrackingFields, IdempotencyOption, SupportiveOutreachOption {
    /** The content to analyze */
    content: string;
    /** Context for better analysis */
    context?: ContextInput;
    /** Which detections to run (defaults to ['bullying', 'unsafe']) */
    include?: Array<'bullying' | 'unsafe'>;
    /**
     * Fast mode, forwarded to each detector this call fans out to. The
     * bullying and unsafe endpoints skip generating `action_detail` — the
     * moderator-guidance expansion of `recommended_action` — which cuts
     * response size and latency. `rationale`, the field a moderator actually
     * reads to triage an incident, is always generated regardless of this
     * flag. The verdict (severity, categories, recommended_action, risk_score)
     * is unchanged, as is the combined `risk_level` this method derives.
     *
     * Because the sub-calls run in parallel, the saving here is the difference
     * on the slower detector rather than the full per-call saving.
     */
    verdictOnly?: boolean;
    /**
     * Forwarded to each detector this call fans out to, same semantics as
     * `flagProfanity` on `detectBullying`/`detectUnsafe` directly: an
     * additive, deterministic word-list flag that adds a `profanity` field to
     * `result.bullying`/`result.unsafe`, never affecting risk scoring or
     * `recommended_action`. Omit to use the account's `default_flag_profanity`
     * setting. **Requires the API deployed on or after 2026-08-25.**
     */
    flagProfanity?: boolean;
    /**
     * Forwarded to each detector this call fans out to, same semantics as
     * `flagRiskTerms` on `detectBullying`/`detectUnsafe` directly: an
     * additive, deterministic word-list flag for bare drug/violence terms
     * that adds a `risk_terms` field to `result.bullying`/`result.unsafe`,
     * never affecting risk scoring or `recommended_action`. Omit to use the
     * account's `default_flag_risk_terms` setting. **Requires the API
     * deployed on or after 2026-08-25.**
     */
    flagRiskTerms?: boolean;
}

export interface AnalyzeResult {
    /** Present when the request set `return_incident_ids`: the incidents it recorded, possibly none. */
    incident_ids?: string[];
    /**
     * The most severe `severity` among the sub-results that found something,
     * never more severe than any of them; `safe` when none did. A sub-result
     * without a `severity` counts by its `risk_score`.
     */
    risk_level: 'safe' | 'low' | 'medium' | 'high' | 'critical';
    /** Overall risk score (0-1), highest from sub-results */
    risk_score: number;
    /** Overall confidence score (0-1), highest from sub-results */
    confidence: number;
    /** Summary of findings */
    summary: string;
    /** Bullying detection result (if included) */
    bullying?: BullyingResult;
    /** Unsafe content result (if included) */
    unsafe?: UnsafeResult;
    /** Strongest recommended action across the included sub-results. */
    recommended_action: RecommendedAction;
    /** Number of credits consumed by this request */
    credits_used?: number;
    /** Echo of provided external_id (if any) */
    external_id?: string;
    /** Echo of provided customer_id (if any) */
    customer_id?: string;
    /** Echo of provided metadata (if any) */
    metadata?: Record<string, unknown>;
    /**
     * Echo of provided incident_moderation_enabled (if any). The method emitted
     * this before it forwarded the flag to the detectors it fans out to; it is
     * now genuinely applied to both sub-calls.
     */
    incident_moderation_enabled?: boolean;
}

// Legacy type aliases for backwards compatibility
export type DetectBullyingRequest = DetectBullyingInput;
export type DetectBullyingResponse = BullyingResult;
export type DetectGroomingRequest = DetectGroomingInput;
export type DetectGroomingResponse = GroomingResult;
export type DetectUnsafeRequest = DetectUnsafeInput;
export type DetectUnsafeResponse = UnsafeResult;
