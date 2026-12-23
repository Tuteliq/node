import { describe, expectTypeOf, test } from 'vitest';
import type { AgeSource, DetectGroomingInput, GroomingMessage } from '../../src/index.js';
import type { BatchGroomingItem } from '../../src/types/index.js';
import { AGE_SOURCES } from '../../src/index.js';

describe('grooming age sources and first contact (api#1905)', () => {
    test('an age source is one of the four the API accepts', () => {
        expectTypeOf<AgeSource>().toEqualTypeOf<'verified' | 'estimated' | 'self_declared' | 'unknown'>();
        expectTypeOf(AGE_SOURCES).toEqualTypeOf<readonly ['verified', 'estimated', 'self_declared', 'unknown']>();
    });

    test('detectGrooming and its messages take the new fields', () => {
        expectTypeOf<DetectGroomingInput['childAgeSource']>().toEqualTypeOf<AgeSource | undefined>();
        expectTypeOf<DetectGroomingInput['participantAgeSource']>().toEqualTypeOf<AgeSource | undefined>();
        expectTypeOf<DetectGroomingInput['firstContactAt']>().toEqualTypeOf<string | Date | undefined>();
        expectTypeOf<DetectGroomingInput['firstContactElapsedSeconds']>().toEqualTypeOf<number | undefined>();
        expectTypeOf<GroomingMessage['senderAgeSource']>().toEqualTypeOf<AgeSource | undefined>();
    });

    test('a batch grooming item takes the same fields', () => {
        expectTypeOf<BatchGroomingItem['childAgeSource']>().toEqualTypeOf<AgeSource | undefined>();
        expectTypeOf<BatchGroomingItem['participantAge']>().toEqualTypeOf<number | undefined>();
        expectTypeOf<BatchGroomingItem['participantAgeSource']>().toEqualTypeOf<AgeSource | undefined>();
        expectTypeOf<BatchGroomingItem['firstContactAt']>().toEqualTypeOf<string | Date | undefined>();
        expectTypeOf<BatchGroomingItem['firstContactElapsedSeconds']>().toEqualTypeOf<number | undefined>();
        expectTypeOf<BatchGroomingItem['messages'][number]['senderAgeSource']>().toEqualTypeOf<AgeSource | undefined>();
        expectTypeOf<BatchGroomingItem['messages'][number]['timestamp']>().toEqualTypeOf<string | Date | undefined>();
    });

    test('an age source outside the four is refused', () => {
        // @ts-expect-error 'guessed' is not an age source
        const input: DetectGroomingInput = { messages: [], childAge: 12, childAgeSource: 'guessed' };
        void input;
    });
});
