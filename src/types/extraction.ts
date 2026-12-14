// =============================================================================
// Extraction (`extract` on detectBullying, detectGrooming, detectUnsafe and
// analyseMulti)
// =============================================================================

/**
 * What a detection can return beside its verdict, on request. Nothing is
 * extracted, and none of these fields is returned, unless it is asked for.
 */
export type ExtractKind =
    | 'links'
    | 'encoded_segments'
    | 'contact_handoffs'
    | 'payment_identifiers'
    | 'age_statements';

/** Request field for the routes that can extract. */
export interface ExtractionRequestFields {
    /** Items to return beside the verdict. An empty list asks for nothing. */
    extract?: ExtractKind[];
}

/** The call that assesses a link, ready to make. Present while link assessment is available. */
export interface LinkAssessCall {
    endpoint: string;
    body: { url: string; context?: { age_group?: string } };
}

export interface ExtractedLink {
    url: string;
    /** 1-based index of the message, earlier turns first, as in `message_analysis`. */
    message_index: number;
    obfuscated?: boolean;
    /** The link as written, when it was obfuscated. */
    as_written?: string;
    assess?: LinkAssessCall;
}

export type SegmentEncoding =
    | 'base64'
    | 'base64url'
    | 'base32'
    | 'hex'
    | 'binary'
    | 'morse'
    | 'rot13'
    | 'reverse'
    | 'url_percent'
    | 'unicode_escape';

export interface EncodedSegment {
    message_index: number;
    encoding: SegmentEncoding;
    /** The span as written. */
    text: string;
    /** The decoded text. It is not analysed: send it back to analyse it. */
    decoded: string;
}

export type ContactHandoffType = 'phone' | 'email' | 'handle' | 'app_invite';

export type ContactPlatform =
    | 'discord' | 'snapchat' | 'telegram' | 'whatsapp' | 'instagram' | 'tiktok' | 'signal' | 'kik' | 'skype'
    | 'line' | 'messenger' | 'twitter' | 'x' | 'youtube' | 'twitch' | 'steam' | 'roblox' | 'other';

/** A move of the conversation off the platform. */
export interface ContactHandoff {
    type: ContactHandoffType;
    value: string;
    platform?: ContactPlatform;
    message_index: number;
    obfuscated?: boolean;
}

export type PaymentIdentifierType = 'wallet' | 'bank_account' | 'gift_card' | 'payment_link';

export interface PaymentIdentifier {
    type: PaymentIdentifierType;
    value: string;
    message_index: number;
}

/** An age someone states, which you can verify instead of trusting. */
export interface AgeStatement {
    message_index: number;
    speaker?: string;
    stated_age: number;
    about: 'self' | 'other';
}

/** Response fields of the routes that can extract. Each is present only when requested. */
export interface ExtractionFields {
    links?: ExtractedLink[];
    encoded_segments?: EncodedSegment[];
    contact_handoffs?: ContactHandoff[];
    payment_identifiers?: PaymentIdentifier[];
    age_statements?: AgeStatement[];
    /** True when the extraction could not be produced; the requested fields are then empty. The verdict is unaffected. */
    extraction_incomplete?: boolean;
}
