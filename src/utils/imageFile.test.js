import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_FILE_BYTES, validateImageFile } from './imageFile';

describe('image file validation', () => {
  it('accepts image files under the size limit', () => {
    expect(() => validateImageFile({ type: 'image/jpeg', size: MAX_IMAGE_FILE_BYTES })).not.toThrow();
  });

  it('rejects non-image and oversized files with clear errors', () => {
    expect(() => validateImageFile({ type: 'text/plain', size: 10 })).toThrow('El archivo debe ser una imagen.');
    expect(() => validateImageFile({ type: 'image/png', size: 0 })).toThrow('La imagen está vacía');
    expect(() => validateImageFile({ type: 'image/png', size: MAX_IMAGE_FILE_BYTES + 1 })).toThrow('600 KB o menos');
  });
});
