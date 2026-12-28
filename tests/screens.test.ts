import { describe, expect, it } from 'vitest';
import { waitTag } from '../src/ui/format';
import { gestureKnown } from '../src/ui/swipe';

describe('carte : attente écrite sur la carte', () => {
  it('écrit l’attente des attractions ouvertes, la panne, et rien sinon', () => {
    expect(waitTag({ status: 'OPERATING', standby: 25 })).toBe('25 min');
    expect(waitTag({ status: 'OPERATING', standby: 12.6 })).toBe('13 min');
    expect(waitTag({ status: 'OPERATING', standby: 5000 })).toBe('999 min');
    expect(waitTag({ status: 'OPERATING', standby: -3 })).toBe('0 min');
    expect(waitTag({ status: 'DOWN', standby: null })).toBe('panne');
    expect(waitTag({ status: 'OPERATING', standby: null })).toBeNull();
    expect(waitTag({ status: 'CLOSED', standby: 10 })).toBeNull();
    expect(waitTag(undefined)).toBeNull();
  });
});

describe('astuce du geste', () => {
  it('disparaît une fois le geste utilisé, et sans stockage reste affichée', () => {
    expect(gestureKnown({ getItem: () => '1' })).toBe(true);
    expect(gestureKnown({ getItem: () => null })).toBe(false);
    expect(gestureKnown({ getItem: () => 'oui' })).toBe(false);
    expect(
      gestureKnown({
        getItem: () => {
          throw new Error('stockage privé');
        },
      }),
    ).toBe(false);
    expect(gestureKnown(null)).toBe(false);
  });
});
