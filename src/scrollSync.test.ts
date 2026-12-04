import { describe, it, expect } from 'vitest';
import { cleanAnchors, interpolate } from './scrollSync';

describe('scrollSync', () => {
  it('interpolates both ways between anchors', () => {
    const a = cleanAnchors([{ line: 10, top: 500 }, { line: 12, top: 400 } /* goes back up: dropped */], 20, 1000);
    expect(a).toEqual([{ line: 0, top: 0 }, { line: 10, top: 500 }, { line: 20, top: 1000 }]);
    expect(interpolate(a, 5, 'line')).toBe(250);
    expect(interpolate(a, 750, 'top')).toBe(15);
    expect(interpolate(a, 99, 'line')).toBe(1000);
  });
});
