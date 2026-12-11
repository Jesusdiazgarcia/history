export const DEFAULT_PORTRAIT_FOCUS = Object.freeze({ x: 50, y: 28, zoom: 1 });

const clamp = (value, min, max, fallback) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function normalizePortraitFocus(value) {
  const focus = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    x: clamp(focus.x, 0, 100, DEFAULT_PORTRAIT_FOCUS.x),
    y: clamp(focus.y, 0, 100, DEFAULT_PORTRAIT_FOCUS.y),
    zoom: clamp(focus.zoom, 1, 1.8, DEFAULT_PORTRAIT_FOCUS.zoom),
  };
}

export function portraitFocusStyle(value) {
  const focus = normalizePortraitFocus(value);
  return {
    '--portrait-position': `${focus.x}% ${focus.y}%`,
    '--portrait-zoom': focus.zoom,
  };
}
