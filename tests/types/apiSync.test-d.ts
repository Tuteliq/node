import { describe, expectTypeOf, test } from 'vitest';
import type {
    AccountExportResult,
    AnalyseMultiResult,
    BullyingResult,
    DetectionSettings,
    DistressSignalsResult,
    ExtractKind,
    ExtractedLink,
    GroomingResult,
    GroupCoercionTactic,
    MessageMedia,
    RecommendedAction,
    SocialEngineeringResult,
    UnsafeResult,
    UpdateDetectionSettingsInput,
    VerificationFailureCode,
    VerificationResult,
    VoiceAlertIncidentsEvent,
    VoiceStreamEvent,
    VoiceStreamHandlers,
    IncidentLane,
    ListIncidentsInput,
} from '../../src/index.js';
import type { TuteliqError } from '../../src/errors.js';

describe('API sync (#86)', () => {
    test('recommended_action can be supportive_outreach', () => {
        expectTypeOf<'supportive_outreach'>().toMatchTypeOf<RecommendedAction>();
    });

    test('extraction kinds are the ones the API answers today', () => {
        expectTypeOf<ExtractKind>().toEqualTypeOf<'links' | 'encoded_segments' | 'contact_handoffs' | 'payment_identifiers' | 'age_statements'>();
    });

    test('extraction fields are on the results of the routes that take extract', () => {
        expectTypeOf<BullyingResult['links']>().toEqualTypeOf<ExtractedLink[] | undefined>();
        expectTypeOf<GroomingResult['age_statements']>().not.toBeUndefined();
        expectTypeOf<UnsafeResult['extraction_incomplete']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<AnalyseMultiResult['payment_identifiers']>().not.toBeUndefined();
        expectTypeOf<ExtractedLink['message_index']>().toEqualTypeOf<number>();
    });

    test('a message media item is a gif or a sticker', () => {
        expectTypeOf<MessageMedia['type']>().toEqualTypeOf<'gif' | 'sticker'>();
    });

    test('new result adjustments are typed', () => {
        expectTypeOf<BullyingResult['group_coercion_raised']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<BullyingResult['group_coercion_tactics']>().toEqualTypeOf<GroupCoercionTactic[] | undefined>();
        expectTypeOf<BullyingResult['others_conduct_cleared']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<GroomingResult['benign_secrecy_lowered']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<DistressSignalsResult['support_signs_raised_reason']>().toEqualTypeOf<string | undefined>();
        expectTypeOf<DistressSignalsResult['everyday_hyperbole_capped']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<SocialEngineeringResult['hardship_appeal_raised']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<SocialEngineeringResult['disclosure_raised']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<BullyingResult['harm_elsewhere']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<SocialEngineeringResult['harm_elsewhere_reason']>().toEqualTypeOf<string | undefined>();
        expectTypeOf<UnsafeResult['talking_about_capped_steps']>().toEqualTypeOf<string[] | undefined>();
    });

    test('verification results carry stable failure codes', () => {
        expectTypeOf<VerificationResult['failure_codes']>().toEqualTypeOf<VerificationFailureCode[] | undefined>();
        expectTypeOf<VerificationFailureCode>().toEqualTypeOf<'liveness_incomplete' | 'liveness_rejected' | 'face_mismatch' | 'face_unclear'>();
    });

    test('settings, incidents and account export', () => {
        expectTypeOf<DetectionSettings['merge_incidents_by_external_id']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<UpdateDetectionSettingsInput['merge_incidents_by_external_id']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<ListIncidentsInput['lane']>().toEqualTypeOf<IncidentLane | undefined>();
        expectTypeOf<AccountExportResult['undecryptableFields']>().toEqualTypeOf<string[] | undefined>();
    });

    test('the voice stream names the incidents an alert recorded', () => {
        expectTypeOf<VoiceAlertIncidentsEvent>().toMatchTypeOf<VoiceStreamEvent>();
        expectTypeOf<VoiceAlertIncidentsEvent['incident_ids']>().toEqualTypeOf<string[]>();
        expectTypeOf<NonNullable<VoiceStreamHandlers['onAlertIncidents']>>().parameter(0).toEqualTypeOf<VoiceAlertIncidentsEvent>();
    });

    test('errors expose the documented fields', () => {
        expectTypeOf<TuteliqError['retryable']>().toEqualTypeOf<boolean | undefined>();
        expectTypeOf<TuteliqError['retryAfterMs']>().toEqualTypeOf<number | undefined>();
        expectTypeOf<TuteliqError['degradedComponents']>().toEqualTypeOf<string[] | undefined>();
    });
});
