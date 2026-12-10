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
