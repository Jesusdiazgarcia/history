import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInviteLink, extractInviteCode, saveInvite, pendingInvite, clearInvite, rememberEmailInvite, resumeEmailInvite } from './inviteLinks';

describe('campaign invite links', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('recupera solo el código durante el acceso y lo olvida al cancelar o caducar', () => {
    const data = new Map();
    vi.useFakeTimers();
    vi.stubGlobal('window',{location:{origin:'https://example.test'}});
    vi.stubGlobal('sessionStorage',{setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k),removeItem:k=>data.delete(k)});
    const code = 'f'.repeat(32);
    expect(saveInvite('https://example.test/?invite='+code+'&other=private')).toBe(true);
    expect(pendingInvite()).toBe(code);
    expect([...data.values()].join('')).not.toContain('private');
    clearInvite();
    expect(pendingInvite()).toBe('');
    expect(saveInvite('https://example.test/?invite=mal')).toBe(false);
    expect(saveInvite(code)).toBe(true);
    vi.advanceTimersByTime(1800001);
    expect(pendingInvite()).toBe('');
    expect(data.size).toBe(0);
  });
  it('solo devuelve la invitación de confirmación de correo a la misma identidad',()=>{
    const storage = () => {
      const map = new Map();
      return {setItem:(k,v)=>map.set(k,v), getItem:k=>map.get(k), removeItem:k=>map.delete(k)};
    };
    vi.stubGlobal('window',{location:{origin:'https://example.test'}});
    vi.stubGlobal('sessionStorage',storage());
    vi.stubGlobal('localStorage',storage());
    const code='b'.repeat(32);
    expect(saveInvite(code)).toBe(true);
    rememberEmailInvite('guest');
    expect(pendingInvite('another')).toBe('');
    vi.stubGlobal('sessionStorage',storage());
    expect(resumeEmailInvite('another')).toBe('');
    expect(pendingInvite()).toBe('');
    expect(resumeEmailInvite('guest')).toBe(code);
    expect(pendingInvite()).toBe(code);
    clearInvite();
    expect(resumeEmailInvite('guest')).toBe('');
  });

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
