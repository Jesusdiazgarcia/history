import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGame } from '../context/GameContext';
import Icon from '../components/Icon';
import ConfirmDialog from '../components/ConfirmDialog';
import { campaignAction } from '../utils/campaignRemoval';
import CampaignSharingStatus from '../components/CampaignSharingStatus';
import CampaignInviteShareButton from '../components/CampaignInviteShareButton';
import EmptyState from '../components/EmptyState';
import campaignBanner from '../assets/art/campaign-banner.jpg';

const action = 'inline-flex min-h-11 items-center justify-center gap-xs rounded-md border-subtle bg-surface-2 px-sm text-label-sm font-semibold hover:text-accent-gold disabled:opacity-50';

export default function CampaignsPage({ onJoin, onBackup, onRestore, busy, syncLabel, syncTitle }) {
  const { campaigns, activeCampaign, switchCampaign, createCampaign, renewCampaignInvite,
    removeCampaign, setDashboardRole, isCampaignLoading, isCloudSync, syncStatus, toast } = useGame();
  const [name, setName] = useState('');
  const nameInputRef = useRef(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [inviteId, setInviteId] = useState('');
  const closeInvite = useCallback(() => setInviteId(''), []);
  const [confirming, setConfirming] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removalError, setRemovalError] = useState('');
  const removeButton = useRef(null);
  const locked = busy || creating || isCampaignLoading || removing;
  const owner = activeCampaign?.role === 'owner';
  const operation = campaignAction(activeCampaign);
  const leaving = operation === 'leave';
  const removalLabel = leaving ? 'Salir de la campaña' : 'Eliminar campaña';
  const cancelRemoval = useCallback(() => {
    setConfirming(null);
    removeButton.current?.focus({ preventScroll: true });
  }, []);
  const confirmRemoval = async () => {
    if (locked || !confirming) return;
    setRemoving(true);
    setConfirming(null);
    setRemovalError('');
    try {
      const result = await removeCampaign(confirming.id, confirming.action);
      if (!result.ok) {
        setRemovalError(result.error);
        return;
      }
      setInviteId('');
      toast(leaving ? 'Saliste de la campaña' : 'Campaña eliminada', 'heal');
      if (result.cleanupFailed) setRemovalError('La operación se completó, pero quedaron datos en este navegador. Revisa sus permisos de almacenamiento.');
    } finally {
      setRemoving(false);
    }
  };
  const create = async event => {
    event.preventDefault();
    if (locked || !name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const created = await createCampaign(name);
      if (!created) {
        setError('Comprueba la conexión y vuelve a intentarlo. El nombre se conserva.');
        return;
      }
      setDashboardRole('dm');
      setName('');
      setInviteId(created.isRemote ? created.id : '');
      toast(`Campaña creada · ${created.name}`, 'heal');
    } catch {
      setError('Conservamos el nombre. Comprueba la conexión y vuelve a intentarlo.');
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
      {campaigns.length ? <ul className="grid min-w-0 gap-xs" aria-label="Elegir campaña">
        {campaigns.map(campaign => {
          const current = campaign.id === activeCampaign?.id;
          return (
            <li key={campaign.id} className="min-w-0">
              <button type="button" aria-pressed={current} disabled={locked}
                onClick={() => { setInviteId(''); setRemovalError(''); switchCampaign(campaign.id); }}
                className={`flex min-h-14 w-full items-center gap-sm rounded-lg border px-md py-sm text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold ${current ? 'border-accent-gold bg-accent-gold/5 text-accent-gold' : 'border-outline/30 bg-surface-1 hover:bg-surface-2'}`}>
                <Icon name="map" size={20} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="block font-semibold">{campaign.name}</span>
                  <span className="block text-label-sm text-text-secondary">{campaign.isRemote ? campaign.role === 'owner' ? 'Compartida · DM' : 'Compartida · Jugador' : 'En este dispositivo'}</span>
                </span>
                {current && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent-gold/35 bg-accent-gold/10 px-sm py-1 text-label-sm font-semibold text-accent-gold">
                  <Icon name="check" size={14} /> Activa
                </span>}
              </button>
            </li>
          );
        })}
      </ul> : <section className="relative isolate flex min-h-56 flex-col justify-end overflow-hidden rounded-xl border border-accent-gold/35 bg-surface-1 p-md sm:min-h-64 sm:p-lg" aria-labelledby="campaign-empty-title">
        <img src={campaignBanner} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-canvas/95 via-canvas/75 to-canvas/25" />
        <p className="text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">Tu mesa de juego</p>
        <h2 id="campaign-empty-title" className="mt-xs max-w-xl font-display text-title-lg text-text-primary sm:text-headline-lg">
          Tu aventura empieza aquí
        </h2>
        <p className="mt-xs max-w-xl text-body-sm leading-relaxed text-text-secondary">
          {isCloudSync
            ? 'Crea una campaña compartida o únete a la del DM con el código de invitación.'
            : 'Crea una campaña para organizar la partida. Se guardará en este dispositivo.'}
        </p>
        <button type="button" onClick={() => nameInputRef.current?.focus()}
          className="mt-md inline-flex min-h-11 w-full items-center justify-center gap-xs rounded-md bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold hover:brightness-110 sm:w-auto sm:self-start">
          Crear campaña <Icon name="arrow_forward" size={17} />
        </button>
      </section>}
      {activeCampaign && <div className="grid min-w-0 gap-sm rounded-lg border-subtle bg-surface-1 p-md">
        <h2 className="text-body-sm font-semibold text-text-primary [overflow-wrap:anywhere]">{activeCampaign.name}</h2>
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
            <p className="mb-sm text-body-sm text-text-secondary">Incluye las fichas, el combate guardado en este dispositivo, las notas privadas del DM y los PDF disponibles. Restaurar reemplaza los datos de esta campaña.</p>
            <div className="flex flex-wrap gap-xs">
              <button disabled={locked} onClick={onBackup} className={action}><Icon name="download" size={18} /> Descargar respaldo</button>
              <button disabled={locked} onClick={onRestore} className={action}><Icon name="upload" size={18} /> Restaurar respaldo</button>
            </div>
          </details>
        )}
        {operation && <button type="button" ref={removeButton} disabled={locked}
          onClick={() => setConfirming({ id: activeCampaign.id, action: operation })}
          className="inline-flex min-h-11 items-center gap-xs justify-self-start rounded-md px-xs text-label-lg font-semibold text-semantic-danger hover:underline disabled:opacity-50">
          <Icon name={leaving ? 'logout' : 'delete_forever'} size={17} />
          {removing ? 'Procesando…' : removalLabel}
        </button>}
        {removalError && <p role="alert" className="text-body-sm text-semantic-danger [overflow-wrap:anywhere]">{removalError}</p>}
      </div>}
      <ConfirmDialog open={confirming?.id === activeCampaign?.id && confirming?.action === operation && !!confirming}
        title={removalLabel}
        message={<span className="[overflow-wrap:anywhere]">
          {leaving
            ? `Perderás el acceso a «${activeCampaign?.name}». Las fichas seguirán en la campaña. Necesitarás una invitación para volver.`
            : operation === 'delete'
              ? `Eliminarás «${activeCampaign?.name}» para todo el grupo, incluidas las fichas, la historia y las invitaciones. No se puede deshacer. Puedes cancelar y descargar un respaldo primero.`
              : `Eliminarás «${activeCampaign?.name}», sus fichas y sus archivos de este dispositivo. Las copias compartidas se mantienen. No se puede deshacer.`}
          {!leaving && campaigns.length === 1 && ' Después podrás crear otra campaña o unirte a una compartida.'}
        </span>}
        confirmLabel={leaving ? 'Salir' : operation === 'delete' ? 'Eliminar para todos' : 'Eliminar del dispositivo'}
        confirmDisabled={locked} onConfirm={confirmRemoval} onCancel={cancelRemoval} />
      <form onSubmit={create} className="grid min-w-0 gap-xs">
        <label htmlFor="campaign-name" className="text-body-sm text-text-secondary">Nueva campaña {isCloudSync ? 'compartida' : 'local'}</label>
        <div className="flex min-w-0 gap-xs">
          <input ref={nameInputRef} id="campaign-name" value={name} disabled={creating || removing} onChange={e => { setName(e.target.value); setError(''); }}
            className="min-h-11 min-w-0 flex-1 rounded border border-outline/30 bg-surface-2 px-sm" />
          <button type="submit" disabled={locked || !name.trim()}
            className="min-h-11 rounded bg-accent-gold px-md font-semibold text-on-accent-gold disabled:opacity-50">{creating ? 'Creando…' : 'Crear'}</button>
        </div>
        {error && <EmptyState compact tone="error" icon="sync_problem"
          title="No se pudo crear la campaña" description={error} />}
      </form>
      <Link to="/cuenta" className="min-h-11 py-sm text-body-sm text-accent-gold">Cuenta y transferencia de campañas</Link>
    </main>
  );
}
