import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Tuteliq, mimeTypeForBytes } from '../src/client.js';

// ---------------------------------------------------------------------------
// The content type of a Buffer upload (#83). The API refuses a part sent as
// application/octet-stream, so a Buffer is typed from its filename's
// extension, or from its first bytes when the extension says nothing. The
// bytes are file signatures only, padded; no real media.
// ---------------------------------------------------------------------------

const pad = (head: number[] | string, total = 32): Buffer => {
    const start = typeof head === 'string' ? Buffer.from(head, 'latin1') : Buffer.from(head);
    return Buffer.concat([start, Buffer.alloc(Math.max(0, total - start.length))]);
};
const riff = (form: string) => pad(`RIFF\0\0\0\0${form}`);
const isoMedia = (brand: string) => pad(`\0\0\0\x18ftyp${brand}`);

const SIGNATURES: Array<[string, Buffer, string]> = [
    ['png', pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ['jpeg', pad([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    ['gif', pad('GIF89a'), 'image/gif'],
    ['webp', riff('WEBP'), 'image/webp'],
    ['pdf', pad('%PDF-1.7'), 'application/pdf'],
    ['wav', riff('WAVE'), 'audio/wav'],
    ['mp3 with a tag', pad('ID3\x04'), 'audio/mpeg'],
    ['mp3 frame', pad([0xff, 0xfb, 0x90, 0x44]), 'audio/mpeg'],
    ['ogg', pad('OggS'), 'audio/ogg'],
    ['flac', pad('fLaC'), 'audio/flac'],
    ['m4a', isoMedia('M4A '), 'audio/m4a'],
    ['mp4', isoMedia('isom'), 'video/mp4'],
    ['mov', isoMedia('qt  '), 'video/quicktime'],
    ['webm', pad([0x1a, 0x45, 0xdf, 0xa3]), 'video/webm'],
    ['avi', riff('AVI '), 'video/x-msvideo'],
];

describe('mimeTypeForBytes', () => {
    it.each(SIGNATURES)('reads %s from its signature', (_name, bytes, type) => {
        expect(mimeTypeForBytes(bytes)).toBe(type);
    });

    it('answers nothing for bytes it does not know, or too few of them', () => {
        expect(mimeTypeForBytes(Buffer.from('plain text, not a media file'))).toBeUndefined();
        expect(mimeTypeForBytes(Buffer.from([0x89, 0x50]))).toBeUndefined();
        expect(mimeTypeForBytes(Buffer.alloc(0))).toBeUndefined();
    });
});

function mockFetchResponse(data: unknown) {
    return { ok: true, status: 200, json: async () => data, headers: { get: () => null } } as Response;
}

const PNG = SIGNATURES[0][1];
const MP3 = SIGNATURES[6][1];
const MP4 = SIGNATURES[11][1];
const PDF = SIGNATURES[4][1];

type Upload = (client: Tuteliq, file: Buffer, filename: string) => Promise<unknown>;
const METHODS: Array<[string, Upload, Buffer, string]> = [
    ['analyzeImage', (c, file, filename) => c.analyzeImage({ file, filename }), PNG, 'image/png'],
    ['analyzeVoice', (c, file, filename) => c.analyzeVoice({ file, filename }), MP3, 'audio/mpeg'],
    ['analyzeVideo', (c, file, filename) => c.analyzeVideo({ file, filename }), MP4, 'video/mp4'],
    ['analyzeDocument', (c, file, filename) => c.analyzeDocument({ file, filename }), PDF, 'application/pdf'],
    ['detectSyntheticImage', (c, file, filename) => c.detectSyntheticImage({ file, filename }), PNG, 'image/png'],
    ['detectSyntheticAudio', (c, file, filename) => c.detectSyntheticAudio({ file, filename }), MP3, 'audio/mpeg'],
    ['detectSyntheticVideo', (c, file, filename) => c.detectSyntheticVideo({ file, filename }), MP4, 'video/mp4'],
];

describe.each(METHODS)('%s with a Buffer', (_name, upload, bytes, type) => {
    let client: Tuteliq;
    let fetchSpy: ReturnType<typeof vi.spyOn>;
    const sentType = () => ((fetchSpy.mock.calls[0][1]?.body as FormData).get('file') as Blob).type;

    beforeEach(() => {
        client = new Tuteliq('test-api-key', { timeout: 5000, retries: 0 });
        fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(mockFetchResponse({}));
    });
    afterEach(() => { vi.restoreAllMocks(); });

    it('types it from the filename extension', async () => {
        const ext = { 'image/png': 'png', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4', 'application/pdf': 'pdf' }[type];
        await upload(client, bytes, `upload.${ext?.toUpperCase()}`);
        expect(sentType()).toBe(type);
    });

    it('types it from its bytes when the filename has no extension it knows', async () => {
        await upload(client, bytes, 'upload');
        expect(sentType()).toBe(type);
    });

    it('lets a known extension decide over the bytes', async () => {
        await upload(client, bytes, 'clip.webm');
        expect(sentType()).toBe('video/webm');
    });

    it('sends no type when neither the filename nor the bytes say', async () => {
        await upload(client, Buffer.from('plain text, not a media file'), 'upload');
        expect(sentType()).toBe('');
    });
});
