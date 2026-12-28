import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGame } from '../context/GameContext';
import { supabase } from '../lib/supabase';
import { rewardProgress } from '../utils/encounterRewards';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icon';

const action = 'inline-flex min-h-11 items-center justify-center gap-xs rounded px-sm text-label-sm font-semibold text-accent-gold hover:bg-surface-hover disabled:opacity-60';
const labels = {
  assigned: 'Personaje asignado', approved: 'Solicitud aprobada', declined: 'Solicitud de ficha rechazada',
  released: 'El DM ha liberado tu ficha', xp: 'Experiencia recibida', inventory: 'Nuevo equipo',
  reward: 'Resultados de encuentro', recap: 'Resumen de sesión publicado', quest: 'Misiones actualizadas',
};

// Cada instancia se monta con una clave de cuenta y campaña. Los eventos solo invalidan
// la consulta, nunca se incorporan directamente al estado visible.
function useCampaignFeed(cid, table, includeFree = false) {
  const [items, setItems] = useState([]);
  const [free, setFree] = useState([]);
  const [status, setStatus] = useState('loading');
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++revision.current;
    const [list, available] = await Promise.all([
      table === 'user_activity'
        ? supabase.from(table).select('id,kind,character_id,read_at,created_at').eq('campaign_id',cid).order('created_at',{ascending:false}).limit(50)
        : supabase.from(table).select('character_id,user_id').eq('campaign_id',cid),
      includeFree ? supabase.rpc('available_characters',{cid}) : null,
    ]);
    if (id !== revision.current) return;
    const error = list.error || available?.error;
    setStatus(error ? ['42P01','PGRST205','PGRST202'].includes(error.code) ? 'unavailable' : 'error' : 'ready');
    setItems(list.data || []);
    setFree(available?.data || []);
  }, [cid, table, includeFree]);
  useEffect(() => {
    if (!supabase) return;
    const timer = setTimeout(refresh, 0);
    const channel = supabase.channel('feed-'+table+'-'+cid)
      .on('postgres_changes',{event:'*',schema:'public',table,filter:'campaign_id=eq.'+cid},refresh);
    if (includeFree) channel.on('postgres_changes',{event:'*',schema:'public',table:'user_activity',filter:'campaign_id=eq.'+cid},refresh);
    channel.subscribe(state => { if (state === 'SUBSCRIBED') void refresh(); });
    window.addEventListener('focus',refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus',refresh);
      supabase.removeChannel(channel);
    };
  }, [cid,refresh,table,includeFree]);
  return {items,free,status,refresh};
}

export function CampaignActivity({ cid }) {
  const { characters, toast } = useGame();
  const {items,status,refresh} = useCampaignFeed(cid,'user_activity');
  const unread = items.filter(item=>!item.read_at).length;
  const mark = async (id=null) => {
    const {error} = await supabase.rpc('read_user_activity',{cid,event_id:id});
    if (error) toast('No se pudo marcar la actividad. Vuelve a intentarlo.', 'danger');
    else await refresh();
  };
  if (status === 'unavailable' || status === 'loading') return null;
  return <details className="min-w-0 rounded-lg border border-outline/30 bg-surface-1 text-body-sm">
    <summary className="flex min-h-11 cursor-pointer items-center gap-sm px-md font-semibold">
      <Icon name="notifications" size={18} /> Actividad de la campaña
      {unread > 0 && <span className="ml-auto text-label-sm text-accent-gold">{unread} sin leer</span>}
    </summary>
    <div className="max-h-[50dvh] overflow-auto overscroll-contain px-md pb-sm">
      {status === 'error' ? <button className={action} onClick={refresh}>Reintentar carga</button>
        : !items.length ? <p className="text-text-secondary">Aquí verás asignaciones, recompensas y novedades de la partida.</p>
        : unread > 0 && <button className={action} onClick={()=>mark()}>Marcar todo como leído</button>}
      {items.map(event=>{
        const hero = characters.find(h=>h.id===event.character_id);
        const route = hero ? '/hoja/'+encodeURIComponent(hero.id)+(event.kind==='inventory'?'#equipo':event.kind==='xp'?'#progreso':'')
          : event.kind==='recap' ? '/#resumen' : '/mesa';
        return <Link key={event.id} to={route} onClick={()=>{if (!event.read_at) void mark(event.id);}}
          className="flex min-h-11 items-center justify-between gap-sm border-t border-outline/25 py-sm hover:text-accent-gold">
          <span className="min-w-0 break-words">
            {!event.read_at && <span className="text-accent-gold">• </span>}
            {labels[event.kind] || 'Novedad'}{hero && ' · '+hero.name}
            {hero && event.kind==='xp' && rewardProgress(hero,0).ready && ' · Puedes subir de nivel'}
          </span>
          <time className="shrink-0 text-label-sm text-text-muted" dateTime={event.created_at}>
            {new Date(event.created_at).toLocaleDateString('es',{day:'numeric',month:'short'})}
          </time>
        </Link>;
      })}
    </div>
  </details>;
}

export function CharacterRequests({cid, participants, onChange}) {
  const {characters,toast} = useGame();
  const {items,free,status,refresh} = useCampaignFeed(cid,'character_requests',!participants);
  const [decision,setDecision] = useState(null);
  const [busy,setBusy] = useState(false);
  const submit = async ({hero, requester, approved}) => {
    if (busy) return;
    setBusy(true);
    const {error} = requester
      ? await supabase.rpc('review_character_request',{cid,hero_id:hero,requester,approved})
      : await supabase.rpc('request_character',{cid,hero_id:hero});
    setDecision(null);
    setBusy(false);
    if (error) toast('No se pudo completar la solicitud. Comprueba si la ficha sigue libre.', 'danger');
    else {
      toast(requester ? 'Solicitud resuelta.' : 'Solicitud enviada al DM.','heal');
      onChange?.();
    }
    await refresh();
  };
  if (status==='unavailable') return null;
  if (status==='error') return <button className={action} onClick={refresh}>Reintentar carga de solicitudes</button>;
  if (participants && !items.length) return null;
  return <section className="mt-sm rounded-lg border border-outline/30 bg-surface-1 p-md text-body-sm">
    <h3 className="font-semibold text-text-primary">{participants ? 'Solicitudes pendientes' : 'Elige tu personaje'}</h3>
    {participants ? items.map(({character_id:hero,user_id:requester})=>{
      const name = participants.find(p=>p.user_id===requester)?.display_name || 'Un jugador';
      const title = characters.find(c=>c.id===hero)?.name || 'la ficha';
      return <div key={hero+requester} className="flex flex-wrap items-center gap-xs border-b border-outline/20">
        <span className="mr-auto break-words">{name} solicita {title}</span>
        {[true,false].map(approved=><button key={String(approved)} className={action} disabled={busy}
          onClick={()=>setDecision({hero,requester,approved,name,title})}>{approved?'Aprobar':'Rechazar'}</button>)}
      </div>;
    }) : <>
      {status==='loading' ? <p role="status">Buscando fichas libres…</p> : !free.length &&
        <p className="mt-xs text-text-secondary">No hay fichas libres. Puedes crear una o pedir al DM que te asigne una.</p>}
      {free.map(hero=>{
        const pending = items.some(item=>item.character_id===hero.character_id);
        return <div key={hero.character_id} className="flex flex-wrap items-center justify-between gap-xs border-b border-outline/20 py-xs">
          <span className="min-w-0 break-words">{hero.character_name}<small className="block text-text-secondary">{hero.class_line}</small></span>
          <button disabled={pending || busy} className={action} onClick={()=>submit({hero:hero.character_id})}>{pending?'Pendiente del DM':'Solicitar al DM'}</button>
        </div>;
      })}
      <Link to="/forja" className={action}>Crear personaje</Link>
      <button className={action} onClick={refresh}>Actualizar</button>
    </>}
    <ConfirmDialog open={!!decision} title={decision?.approved?'Aprobar solicitud':'Rechazar solicitud'}
      message={decision?.approved ? `Se asignará ${decision.title} a ${decision.name}. Se cerrarán las demás solicitudes de esta ficha.` : `Se rechazará la solicitud de ${decision?.name} para ${decision?.title}.`}
      variant={decision?.approved?'info':'danger'} confirmLabel={decision?.approved?'Asignar':'Rechazar'} confirmDisabled={busy}
      onCancel={()=>setDecision(null)} onConfirm={()=>submit(decision)} />
  </section>;
}

export function RemoveParticipant({cid,participant,onChange}) {
  const {toast,refreshAccountCampaigns} = useGame();
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    const {error} = await supabase.rpc('remove_campaign_participant',{cid,participant:participant.user_id});
    setOpen(false);
    setBusy(false);
    if (error) return toast('No se pudo retirar el acceso. Actualiza el grupo y vuelve a intentarlo.','danger');
    onChange();
    void refreshAccountCampaigns();
    toast('Acceso retirado. Renueva el enlace para volver a invitar.','gold');
  };
  return <details className="mt-xs text-label-sm">
    <summary className="flex min-h-11 cursor-pointer items-center text-text-secondary">Gestionar acceso</summary>
    <button className={action+' text-semantic-danger'} onClick={()=>setOpen(true)}>Retirar del grupo</button>
    <ConfirmDialog open={open} title="Retirar acceso" confirmLabel="Retirar acceso" confirmDisabled={busy}
      message={`${participant.display_name} perderá el acceso. Sus fichas seguirán en la campaña. El enlace actual caducará para todos.`}
      onCancel={()=>setOpen(false)} onConfirm={remove} />
  </details>;
}
