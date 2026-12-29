// Main export
export { Tuteliq, TuteliqClient, mimeTypeForFilename, mimeTypeForBytes } from './client.js';

// Constants and enums export
export {
    Severity,
    GroomingRisk,
    RiskLevel,
    RiskCategory,
    AnalysisType,
    EmotionTrend,
    IncidentStatus,
    ToolName,
    WebhookEventType,
    ErrorCode,
    Tier,
    TIER_MONTHLY_LIMITS,
    VerificationMode,
    DocumentType,
    VerificationStatus,
    VerificationSessionStatus,
    ChipPolicy,
    VerificationCheck,
    DocumentEvidence,
    Detection,
    CONVERSATION_TYPES,
} from './constants.js';
export type { ConversationType, DetectionName } from './constants.js';

// Error exports
export {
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
} from './errors.js';
export type { ErrorMeta, SubscriptionErrorDetails, VerificationLimitDetails } from './errors.js';

// Webhook signature verification
export { verifyWebhookSignature } from './webhooks.js';
export { SDK_VERSION } from './sdkVersion.js';
export type { SdkUpdate, SdkUpdateLevel } from './sdkVersion.js';
export type { VerifyWebhookSignatureOptions } from './webhooks.js';

// Type exports
export type {
    // Client options
    TuteliqOptions,
    TuteliqClientOptions,
    Usage,
    RequestMeta,
    ApiError,
    IdempotencyOption,

    // Safety types
    RecommendedAction,
    ConversationTrajectory,
    ContextInput,
    DetectBullyingInput,
    BullyingResult,
    GroomingMessage,
    AgeSource,
    GroomingAgeAndContactFields,
    DetectGroomingInput,
    GroomingResult,
    DetectUnsafeInput,
    UnsafeResult,
    TextDetectionRequestFields,
    ConversationGrouping,
    SupportiveOutreachOption,
    MessageMedia,
    PriorMessage,
    BullyingType,
    GroomingFlag,
    AnalyzeInput,
    AnalyzeResult,

    // Analysis types
    EmotionMessage,
    AnalyzeEmotionsInput,
    EmotionsResult,

    // Guidance types
    Audience,
    GetActionPlanInput,
    ActionPlanResult,

    // Report types
    ReportMessage,
    GenerateReportInput,
    ReportResult,

    // Policy types
    PolicyConfig,
    PolicyConfigResponse,
    ThresholdConfig,
    BullyingPolicyConfig,
    GroomingPolicyConfig,
    SelfHarmPolicyConfig,
    HateSpeechPolicyConfig,
    ThreatsPolicyConfig,
    SexualContentPolicyConfig,
    ViolencePolicyConfig,
    EmotionMonitoringConfig,
    IncidentReportingConfig,

    // Detection types (Fraud + Safety Extended)
    DetectionInput,
    DetectionResult,
    DetectionCategory,
    DetectionEvidence,
    AgeCalibration,
    AnalyseMultiInput,
    AnalyseMultiResult,
    AnalyseMultiSummary,
    MultiDetectionResult,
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
    NicknameCategory,
    NicknameStrictness,

    // Shared text detection fields
    ParticipantRole,
    ParticipantRelationship,
    DeclaredSender,
    DeclaredRecipient,
    AttestationReason,
    DetectionAttestation,
    AttestationFields,
    ParticipantsApplied,
    MinorDisclosure,
    DeclaredContextFields,
    SpeakerRole,
    SpeakerStance,
    ResultAdjustments,
    GroupCoercionTactic,
    TextDetectionFields,

    // Extraction (`extract`)
    ExtractKind,
    ExtractionRequestFields,
    ExtractionFields,
    ExtractedLink,
    LinkAssessCall,
    EncodedSegment,
    SegmentEncoding,
    ContactHandoff,
    ContactHandoffType,
    ContactPlatform,
    PaymentIdentifier,
    PaymentIdentifierType,
    AgeStatement,

    // Media types
    AnalyzeVoiceInput,
    VoiceAnalysisResult,
    TranscriptionResult,
    TranscriptionSegment,
    AnalyzeVideoInput,
    VideoAnalysisResult,
    VideoFrameResult,
    VideoFlaggedTimestamp,
    AnalyzeImageInput,
    ImageAnalysisResult,
    VisionResult,
    DocumentEndpointName,
    AnalyzeDocumentInput,
    DocumentAnalysisResult,
    DocumentExtractionSummary,
    DocumentPageResult,
    DocumentPageEndpointResult,
    DocumentFlaggedPage,
    MediaRiskTerms,
    ImageMatchCheck,
    VerifyImageMatchInput,
    VerifyImageMatchResult,

    // Safety classification types
    SafetyClassification,
    SafetyClassificationBand,
    SafetyClassificationComponent,
    SafetyClassificationEvidence,
    SafetyClassificationResult,

    // Webhook types
    Webhook,
    WebhookListResult,
    CreateWebhookInput,
    CreateWebhookResult,
    UpdateWebhookInput,
    UpdateWebhookResult,
    DeleteWebhookResult,
    TestWebhookResult,
    WebhookPayload,
    WebhookEventData,
    VerificationWebhookData,
    RegenerateSecretResult,

    // Pricing types
    PricingPlan,
    PricingResult,
    PricingDetailPlan,
    PricingDetailsResult,

    // Usage types
    UsageSummary,
    UsageQuota,
    UsageDay,
    UsageHistoryResult,
    UsageByToolResult,
    UsageMonthlyResult,
    VerificationUsage,
    ApiKeyQuota,

    // Account types (GDPR)
    AccountDeletionResult,
    AccountExportResult,

    // Consent types (GDPR)
    ConsentType,
    ConsentStatus,
    RecordConsentInput,
    ConsentRecord,
    ConsentStatusResult,
    ConsentActionResult,

    // Rectification types (GDPR)
    RectifyDataInput,
    RectifyDataResult,

    // Audit log types (GDPR)
    AuditAction,
    AuditLogEntry,
    AuditLogsResult,
    GetAuditLogsOptions,

    // Breach management types (GDPR)
    BreachSeverity,
    BreachStatus,
    BreachNotificationStatus,
    LogBreachInput,
    UpdateBreachInput,
    BreachRecord,
    LogBreachResult,
    BreachListResult,
    BreachResult,
    GetBreachesOptions,

    // Voice stream types
    VoiceStreamConfig,
    VoiceStreamHandlers,
    VoiceStreamSession,
    VoiceStreamEvent,
    VoiceReadyEvent,
    VoiceTranscriptionEvent,
    VoiceTranscriptionSegment,
    VoiceAlertEvent,
    VoiceAlertIncidentsEvent,
    VoiceFrameAnalysisEvent,
    VoiceStreamAnalysisType,
    VoiceStreamServerConfig,
    VoiceSessionSummaryEvent,
    VoiceConfigUpdatedEvent,
    VoiceErrorEvent,

    // Verification types
    CreateVerificationSessionInput,
    VerificationSession,
    VerificationSessionResult,
    VerificationResult,
    VerificationFailureCode,
    DocumentDetails,
    MrzFields,
    BarcodeResult,
    DocumentAuthenticityResult,
    FaceMatchResult,
    LivenessResult,
    AgeVerificationResult,
    IdentityVerificationResult,
    VerificationRetrieveResult,
    AgeVerificationRetrieveResult,
    IdentityRetrieveResult,
    GetVerificationConfigInput,
    VerificationConfig,
    CaptureSummary,
    AgeRange,
    NationalIdResult,

    // Synthetic content types
    SyntheticClassification,
    DetectSyntheticTextInput,
    SyntheticTextResult,
    DetectSyntheticImageInput,
    SyntheticImageResult,
    SyntheticVisionResult,
    MetadataAnalysis,
    ProvenanceResult,
    ForensicSignals,
    KnownSyntheticMatch,
    DetectSyntheticAudioInput,
    SyntheticAudioResult,
    AudioStats,
    SyntheticTranscription,
    ScreenshotDetection,
    DetectSyntheticVideoInput,
    SyntheticVideoResult,
    TemporalConsistency,
    LipSyncResult,
    SyntheticProfile,

    // Customer-managed end-to-end encryption (#35)
    CustomerKeyAlgorithm,
    RegisterEncryptionKeyInput,
    CustomerEncryptionKey,
    RevokeEncryptionKeyResult,

    // EU AI Act audit receipts (#33) + moderator review (#24)
    AuditReceiptAlgorithm,
    RetentionClass,
    AuditReceiptSignature,
    AuditReceiptPayload,
    AuditReceipt,
    ModeratorAction,
    ModeratorReasonCode,
    ReviewIncidentInput,
    ReviewIncidentResult,
    BatchReviewIncidentsInput,
    BatchReviewItemResult,
    BatchReviewIncidentsResult,

    // Incidents
    IncidentSource,
    IncidentLane,
    IncidentSeverity,
    IncidentCategory,
    ListIncidentsInput,
    IncidentSummaryRow,
    ListIncidentsResult,
    IncidentDetail,
    IncidentsOverviewInput,
    IncidentsOverview,
    IncidentTrendsInput,
    IncidentTrendsBucket,
    IncidentTrends,

    // DSA transparency report
    DsaTransparencyReportInput,
    DsaTransparencyReport,
    DsaAvailability,
    DsaPartialReason,
    DsaReportField,
    DsaReportSection,
    DsaModerationCounts,
    DsaCategory,
    DsaCategoryRow,
    DsaUnmappedRow,
    DsaMappingRow,

    // Agent fleet
    AttestationRuleResult,
    FleetDevice,
    FleetResult,
    FleetDeviceResult,

    // Status
    StatusComponent,
    ApiStatus,
    PingResult,
    ComponentPing,

    // Legacy type aliases (backwards compatibility)
    DetectBullyingRequest,
    DetectBullyingResponse,
    DetectGroomingRequest,
    DetectGroomingResponse,
    DetectUnsafeRequest,
    DetectUnsafeResponse,
    EmotionSummaryRequest,
    EmotionSummaryResponse,
    ActionPlanRole,
    ActionPlanRequest,
    ActionPlanResponse,
    IncidentMessage,
    IncidentReportRequest,
    IncidentReportResponse,
} from './types/index.js';

// Policy automation, detection settings, threat intelligence (v2.15.0)
export type * from './types/automation.js';
export type * from './types/settings.js';
export type * from './types/intelligence.js';

// Re-export ContentSeverity from constants
export { ContentSeverity } from './constants.js';

// Action helpers (v2.17.0). `recommended_action` is the routing key to branch
// on; these are the runtime helpers for reading and combining it.
export { isActionable, strongestAction, toRecommendedAction } from './types/safety.js';

// The values `AgeSource` takes, for validating input at runtime.
export { AGE_SOURCES } from './types/safety.js';
