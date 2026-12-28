import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGame } from '../context/GameContext';
import Icon from '../components/Icon';
import CampaignSharingStatus from '../components/CampaignSharingStatus';
import CampaignInviteShareButton from '../components/CampaignInviteShareButton';

const action = 'inline-flex min-h-11 items-center justify-center gap-xs rounded-md border-subtle bg-surface-2 px-sm text-label-sm font-semibold hover:text-accent-gold disabled:opacity-50';

export default function CampaignsPage({ onJoin, onBackup, onRestore, busy, syncLabel, syncTitle }) {
  const { campaigns, activeCampaign, switchCampaign, createCampaign, renewCampaignInvite,
    setDashboardRole, isCampaignLoading, isCloudSync, syncStatus, toast } = useGame();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [inviteId, setInviteId] = useState('');
  const closeInvite = useCallback(() => setInviteId(''), []);
  const locked = busy || creating || isCampaignLoading;
  const owner = activeCampaign?.role === 'owner';
  const create = async event => {
    event.preventDefault();
    if (locked || !name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const created = await createCampaign(name);
      if (!created) {
        setError('No se pudo crear la campaña. Comprueba la conexión y vuelve a intentarlo.');
        return;
      }
      setDashboardRole('dm');
      setName('');
      setInviteId(created.isRemote ? created.id : '');
      toast(`Campaña creada · ${created.name}`, 'heal');
    } catch {
      setError('No se pudo crear la campaña. Conservamos el nombre para que puedas reintentar.');
    } finally {
      setCreating(false);
    }
  };
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-md px-md py-lg">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <h1 className="epic-heading text-headline-lg text-accent-gold">Campañas</h1>
        {isCloudSync && <button disabled={locked} className={action} onClick={onJoin}>
          <Icon name="group_add" size={18} /> Unirse con código
        </button>}
      </div>
      <ul className="grid min-w-0 gap-xs" aria-label="Elegir campaña">
        {campaigns.map(campaign => {
          const current = campaign.id === activeCampaign?.id;
          return (
            <li key={campaign.id} className="min-w-0">
              <button type="button" aria-pressed={current} disabled={locked}
                onClick={() => { setInviteId(''); switchCampaign(campaign.id); }}
                className={`flex min-h-14 w-full items-center gap-sm rounded-lg border bg-surface-1 px-md py-sm text-left ${current ? 'border-accent-gold text-accent-gold' : 'border-outline/30 hover:bg-surface-2'}`}>
                <Icon name="map" size={20} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {campaign.name}
                  <span className="block text-label-sm text-text-secondary">{campaign.isRemote ? campaign.role === 'owner' ? 'Compartida · DM' : 'Compartida · Jugador' : 'En este dispositivo'}</span>
                </span>
                {current && <span className="text-label-sm">Activa</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="grid min-w-0 gap-sm rounded-lg border-subtle bg-surface-1 p-md">
        {activeCampaign?.isRemote && <CampaignSharingStatus campaign={activeCampaign} isCloudSync={isCloudSync}
          syncStatus={syncStatus} syncLabel={syncLabel} syncTitle={syncTitle} compact />}
        <div className="flex flex-wrap items-center gap-sm">
          <Link to="/" className="inline-flex min-h-11 items-center gap-xs text-label-lg font-semibold text-accent-gold">
            Ir al inicio <Icon name="arrow_forward" size={18} />
          </Link>
          {owner && activeCampaign.inviteCode && <CampaignInviteShareButton
            campaign={activeCampaign} toast={toast} autoOpen={inviteId === activeCampaign.id}
            onAutoClose={closeInvite} className={action} />}
          {owner && <button className={action} disabled={locked} onClick={() => renewCampaignInvite(activeCampaign.id)}>
            Generar o renovar enlace
          </button>}
        </div>
        {activeCampaign && (!activeCampaign.isRemote || owner) && (
          <details className="border-t border-outline/30">
            <summary className="cursor-pointer py-sm text-label-lg">Respaldo de la campaña activa</summary>
            <p className="mb-sm text-body-sm text-text-secondary">Incluye las fichas, las notas privadas del DM y los PDF disponibles. Restaurar reemplaza los datos de esta campaña.</p>
            <div className="flex flex-wrap gap-xs">
              <button disabled={locked} onClick={onBackup} className={action}><Icon name="download" size={18} /> Descargar respaldo</button>
              <button disabled={locked} onClick={onRestore} className={action}><Icon name="upload" size={18} /> Restaurar respaldo</button>
            </div>
          </details>
        )}
      </div>
      <form onSubmit={create} className="grid min-w-0 gap-xs">
        <label htmlFor="campaign-name" className="text-body-sm text-text-secondary">Nueva campaña {isCloudSync ? 'compartida' : 'local'}</label>
        <div className="flex min-w-0 gap-xs">
          <input id="campaign-name" value={name} disabled={creating} onChange={e => { setName(e.target.value); setError(''); }}
            className="min-h-11 min-w-0 flex-1 rounded border border-outline/30 bg-surface-2 px-sm" />
          <button type="submit" disabled={locked || !name.trim()}
            className="min-h-11 rounded bg-accent-gold px-md font-semibold text-on-accent-gold disabled:opacity-50">{creating ? 'Creando…' : 'Crear'}</button>
        </div>
        {error && <p role="alert" className="text-body-sm text-semantic-danger">{error}</p>}
      </form>
      <Link to="/cuenta" className="min-h-11 py-sm text-body-sm text-accent-gold">Cuenta y transferencia de campañas</Link>
    </main>
  );
}
