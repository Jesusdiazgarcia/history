import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PORTRAIT_FOCUS,
  normalizePortraitFocus,
  portraitFocusStyle,
} from './portraitFocus';

describe('portrait focus', () => {
  it('uses a stable default when there is no saved framing', () => {
    expect(normalizePortraitFocus(null)).toEqual(DEFAULT_PORTRAIT_FOCUS);
  });

  it('clamps saved framing values before using them in the UI', () => {
    expect(normalizePortraitFocus({ x: 130, y: -4, zoom: 3 })).toEqual({
      x: 100,
      y: 0,
      zoom: 1.8,
    });
    expect(portraitFocusStyle({ x: 25, y: 60, zoom: 1.25 })).toEqual({
      '--portrait-position': '25% 60%',
      '--portrait-zoom': 1.25,
    });
  });
});
