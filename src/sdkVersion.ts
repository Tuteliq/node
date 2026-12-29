/**
 * The SDK's own version, sent on every request as `X-Tuteliq-SDK: node/<version>`
 * so the API can say when a newer release is available or recommended.
 * A test pins it to package.json.
 */
export const SDK_VERSION = '3.7.1';

export const SDK_HEADER = 'X-Tuteliq-SDK';
export const SDK_HEADER_VALUE = `node/${SDK_VERSION}`;

const CHANGELOG_URL = 'https://github.com/Tuteliq/node/blob/main/CHANGELOG.md';

/** `recommended`: the installed version has a defect a newer release fixes. `available`: a newer release exists. */
export type SdkUpdateLevel = 'available' | 'recommended';

export interface SdkUpdate {
    /** The installed SDK version. */
    current: string;
    /** The latest SDK version the API knows of. */
    latest: string;
    level: SdkUpdateLevel;
}

const LEVELS: ReadonlySet<string> = new Set<SdkUpdateLevel>(['available', 'recommended']);
const VERSION = /^\d+\.\d+\.\d+$/;

/** The update the API reported, or null when it reported none or nothing readable. */
export function readSdkUpdate(headers: { get(name: string): string | null }): SdkUpdate | null {
    const level = headers.get('x-tuteliq-sdk-update');
    const latest = headers.get('x-tuteliq-sdk-latest');
    if (!level || !LEVELS.has(level) || !latest || !VERSION.test(latest)) return null;
    return { current: SDK_VERSION, latest, level: level as SdkUpdateLevel };
}

let warned = false;

/** Warns once per process, however many clients or requests. */
export function warnSdkUpdateOnce(update: SdkUpdate): void {
    if (warned) return;
    warned = true;
    const why = update.level === 'recommended'
        ? 'An update is recommended: a newer release fixes how results are read.'
        : 'A newer release is available.';
    console.warn(`[@tuteliq/sdk] You are using ${update.current}; the latest is ${update.latest}. ${why} See ${CHANGELOG_URL}`);
}

/** @internal Tests only. */
export function resetSdkUpdateNoticeForTests(): void {
    warned = false;
}
