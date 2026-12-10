import { describe, expect, it } from 'vitest';
import { createInviteLink, extractInviteCode } from './inviteLinks';

describe('campaign invite links', () => {
  it('creates an invite link that preserves the app path', () => {
    expect(createInviteLink('https://example.test/nasa/?old=value#section', 'a'.repeat(32)))
      .toBe(`https://example.test/nasa/?invite=${'a'.repeat(32)}`);
  });

  it('accepts either a raw invitation code or a shared link', () => {
    const code = 'a'.repeat(32);
    const link = createInviteLink('https://example.test/', code);

    expect(extractInviteCode(code, 'https://example.test')).toBe(code);
    expect(extractInviteCode(link, 'https://example.test')).toBe(code);
  });
});
