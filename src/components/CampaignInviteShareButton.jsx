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

  const shareInvite = async () => {
    onShareStart?.();
    const appUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
    const link = createInviteLink(appUrl, campaign.inviteCode);

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Invitación a ${campaign.name}`,
          text: `Únete a la campaña «${campaign.name}».`,
          url: link,
        });
        toast('Invitación compartida.', 'gold');
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
        console.error('No se pudo abrir el menú para compartir la invitación.', error);
      }
    }

    try {
      await navigator.clipboard.writeText(link);
      toast('Enlace copiado. Envíalo a los jugadores para que se unan.', 'gold');
    } catch (error) {
      console.error('No se pudo copiar el enlace de invitación.', error);
      setCopyFailed(true);
      setInviteUrl(link);
    }
  };

  return (
    <>
      <button type="button" onClick={shareInvite} className={className}>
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
        onClose={() => {
          setInviteUrl('');
          setCopyFailed(false);
          if (autoOpen) onAutoClose?.();
        }}
      />
    </>
  );
}
