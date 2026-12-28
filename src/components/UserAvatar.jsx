import { useState } from 'react';
import { getProfileInitials, PROFILE_AVATARS } from '../utils/userProfile';
import Icon from './Icon';

export default function UserAvatar({ profile, size = 56 }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const preset = PROFILE_AVATARS.find((avatar) => avatar.key === profile?.avatar_key);
  const url = profile?.avatar_url;
  const style = { width: size, height: size };
  const frame = 'shrink-0 rounded-full border border-accent-gold/35';
  if (!preset && url && url !== failedUrl) {
    return (
      <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)}
        style={style} className={`${frame} bg-surface-2 object-cover`} />
    );
  }
  return (
    <span aria-hidden="true" style={style}
      className={`${frame} inline-flex items-center justify-center bg-accent-gold/10 font-semibold text-accent-gold ${size < 40 ? 'text-xs' : 'text-title-md'}`}>
      {preset ? <Icon name={preset.key} size={size < 40 ? 16 : size === 40 ? 19 : 23} /> : getProfileInitials(profile?.display_name)}
    </span>
  );
}
