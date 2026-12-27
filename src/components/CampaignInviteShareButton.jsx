import { useState } from 'react';
import CampaignInviteDialog from './CampaignInviteDialog';
import Icon from './Icon';
import { createInviteLink } from '../utils/inviteLinks';

export default function CampaignInviteShareButton({
  campaign,
  toast,
  className,
  onShareStart,
  autoOpen = false,
  onAutoClose,
  label = 'Invitar jugadores',
}) {
  const [inviteUrl, setInviteUrl] = useState('');
  const [copyFailed, setCopyFailed] = useState(false);
  const autoInviteUrl = autoOpen
    ? createInviteLink(
      new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
      campaign.inviteCode,
    )
    : '';
  const activeInviteUrl = inviteUrl || autoInviteUrl;

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(activeInviteUrl);
      setInviteUrl('');
      setCopyFailed(false);
      if (autoOpen) onAutoClose?.();
      toast('Enlace de invitación copiado.', 'gold');
    } catch (error) {
      console.error('No se pudo copiar el enlace de invitación.', error);
      setCopyFailed(true);
    }
  };

  const openInvite = () => {
    onShareStart?.();
    const appUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
    setInviteUrl(createInviteLink(appUrl, campaign.inviteCode));
  };

  const shareInvite = async () => {
    try {
      await navigator.share({title:campaign.name, url:activeInviteUrl});
      toast('Invitación compartida.', 'gold');
    } catch (error) {
      if (error?.name !== 'AbortError') toast('No se pudo compartir. Puedes copiar el enlace.', 'danger');
    }
  };

  return (
    <>
      <button type="button" onClick={openInvite} className={className}>
        <Icon name="share" size={18} />
        {label}
      </button>
      <CampaignInviteDialog
        open={Boolean(activeInviteUrl)}
        mode="share"
        campaignName={campaign.name}
        inviteUrl={activeInviteUrl}
        copyFailed={copyFailed}
        onCopyLink={copyInviteLink}
        onShare={typeof navigator.share === 'function' ? shareInvite : undefined}
        onClose={() => {
          setInviteUrl('');
          setCopyFailed(false);
          if (autoOpen) onAutoClose?.();
        }}
      />
    </>
  );
}
