const INVITE_KEY = 'dd5e-pending-invite-v1';
const validCode = code => typeof code === 'string' && /^[a-f0-9]{32}$/.test(code);

const EMAIL_INVITE = INVITE_KEY+'-email';

export function clearInvite() {
  try {
    const previous = sessionStorage.getItem(INVITE_KEY);
    sessionStorage.removeItem(INVITE_KEY);
    if (previous && localStorage.getItem(EMAIL_INVITE) === previous) localStorage.removeItem(EMAIL_INVITE);
  } catch { /* Sin almacenamiento. */ }
}

// La vinculación por correo conserva el UUID de la identidad invitada.
// Es el único flujo que puede recuperar una invitación fuera de la pestaña inicial.
export function rememberEmailInvite(userId) {
  if (!userId || !pendingInvite()) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(INVITE_KEY));
    const bound = JSON.stringify({...saved,userId});
    localStorage.setItem(EMAIL_INVITE,bound);
    sessionStorage.setItem(INVITE_KEY,bound);
  } catch { /* El enlace se conserva en la pestaña inicial. */ }
}

export function resumeEmailInvite(userId) {
  if (!userId) return '';
  try {
    const raw = localStorage.getItem(EMAIL_INVITE);
    if (!raw) return '';
    const saved = JSON.parse(raw);
    if (!validCode(saved?.code) || !(saved.expires > Date.now())) {
      localStorage.removeItem(EMAIL_INVITE);
      return '';
    }
    if (saved.userId !== userId) return '';
    sessionStorage.setItem(INVITE_KEY,raw);
    return saved.code;
  } catch { return ''; }
}

export function pendingInvite(userId) {
  try {
    const raw = sessionStorage.getItem(INVITE_KEY);
    const saved = JSON.parse(raw);
    if (saved?.userId && ((userId && userId !== saved.userId) || raw !== localStorage.getItem(EMAIL_INVITE))) return '';
    if (validCode(saved?.code) && saved.expires > Date.now()) return saved.code;
    clearInvite();
  } catch { clearInvite(); }
  return '';
}

export function saveInvite(value) {
  const code = extractInviteCode(value,window.location.origin).toLowerCase();
  if (!validCode(code)) return false;
  try {
    sessionStorage.setItem(INVITE_KEY, JSON.stringify({code, expires:Date.now()+30*60*1000}));
    return true;
  } catch { return false; }
}

export const createInviteLink = (currentUrl, inviteCode) => {
  const inviteUrl = new URL(currentUrl);
  inviteUrl.search = '';
  inviteUrl.hash = '';
  inviteUrl.searchParams.set('invite', inviteCode);
  return inviteUrl.toString();
};

export const extractInviteCode = (value, baseUrl) => {
  const input = String(value || '').trim();
  if (!input) return '';

  try {
    const inviteUrl = new URL(input, baseUrl);
    return inviteUrl.searchParams.get('invite') || input;
  } catch {
    return input;
  }
};
