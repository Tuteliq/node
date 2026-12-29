import { describe, expectTypeOf, test } from 'vitest';
import type { DeclaredRecipient, DeclaredSender, ParticipantRelationship } from '../../src/index.js';

describe('declared participants accept the API\'s snake_case names', () => {
    test('age_group and relationship_to_sender are typed aliases', () => {
        expectTypeOf<DeclaredSender['age_group']>().toEqualTypeOf<string | undefined>();
        expectTypeOf<DeclaredRecipient['relationship_to_sender']>().toEqualTypeOf<ParticipantRelationship | undefined>();
    });

    test('a relationship outside the enum is refused', () => {
        // @ts-expect-error not a relationship the API accepts
        const recipient: DeclaredRecipient = { relationship_to_sender: 'stranger' };
        void recipient;
    });
});
