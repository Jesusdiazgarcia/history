import { useCallback, useEffect, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icon';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const formatDate = (value) =>
  new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

const activityLabel = (eventType) => {
  if (eventType === 'member_joined') return 'Una persona se unió a la campaña.';
  if (eventType === 'member_left') return 'Una persona salió de la campaña.';
  return 'Actividad de campaña.';
};

const isMissingMigration = (error) =>
  error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === 'PGRST202';

export default function CampaignHistoryPanel({ campaignId, isRemote, isOwner, toast }) {
  const [isOpen, setIsOpen] = useState(false);
  const [snapshots, setSnapshots] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingSnapshot, setPendingSnapshot] = useState(null);
  const requestIdRef = useRef(0);

  const loadHistory = useCallback(async () => {
    if (!isOpen || !isRemote) return;
    if (!isSupabaseConfigured || !supabase) {
      setErrorMessage('Configura Supabase para consultar el historial de esta campaña.');
      return;
    }
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setErrorMessage('');
    try {
      const [activityResult, snapshotResult] = await Promise.all([
        supabase
          .from('campaign_activity')
          .select('id, event_type, created_at')
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: false })
          .limit(168),
        isOwner
          ? supabase
              .from('campaign_snapshots')
              .select('id, captured_at')
              .eq('campaign_id', campaignId)
              .order('captured_at', { ascending: false })
              .limit(10)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (requestId !== requestIdRef.current) return;
      const failedResult = [activityResult, snapshotResult].find((result) => result.error);
      if (failedResult) {
        if (isMissingMigration(failedResult.error)) {
          setErrorMessage('Para activar el historial, ejecuta supabase_improvements.sql en Supabase.');
        } else {
          console.error('No se pudo cargar el historial de campaña.', failedResult.error);
          setErrorMessage('No se pudo cargar el historial. Inténtalo de nuevo.');
        }
        return;
      }

      setActivity(activityResult.data || []);
      setSnapshots(snapshotResult.data || []);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error('No se pudo cargar el historial de campaña.', error);
      setErrorMessage('No se pudo cargar el historial. Inténtalo de nuevo.');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [campaignId, isOpen, isOwner, isRemote]);

  useEffect(() => {
    if (!isOpen) return undefined;
    loadHistory();
    return () => {
      requestIdRef.current += 1;
    };
  }, [isOpen, loadHistory]);

  useEffect(() => {
    setPendingSnapshot(null);
  }, [campaignId]);

  if (!isRemote) return null;

  const restoreSnapshot = async () => {
    if (!pendingSnapshot || !supabase) return;
    if (pendingSnapshot.campaignId !== campaignId) {
      setPendingSnapshot(null);
      toast('Cambió la campaña seleccionada. Vuelve a elegir una copia para restaurar.', 'danger');
      return;
    }
    setRestoring(true);
    try {
      const { error } = await supabase.rpc('restore_campaign_snapshot', {
        p_snapshot_id: pendingSnapshot.id,
      });
      if (error) {
        if (isMissingMigration(error)) {
          setErrorMessage('Para restaurar copias, ejecuta supabase_improvements.sql en Supabase.');
        } else {
          console.error('No se pudo restaurar la copia de campaña.', error);
          setErrorMessage('No se pudo restaurar esa copia. Inténtalo de nuevo.');
        }
        return;
      }
      toast('La copia de campaña fue restaurada.', 'heal');
      setPendingSnapshot(null);
      await loadHistory();
    } catch (error) {
      console.error('No se pudo restaurar la copia de campaña.', error);
      setErrorMessage('No se pudo restaurar esa copia. Inténtalo de nuevo.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <>
      <details
        className="group rounded-lg border border-outline/40 bg-surface-1 p-md"
        onToggle={(event) => setIsOpen(event.currentTarget.open)}
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
          <span className="flex items-center gap-sm">
            <Icon name="history" size={18} className="text-accent-gold" />
            <span>
              <span className="epic-heading block text-title-md text-accent-gold">
                Historial de campaña
              </span>
              <span className="text-body-sm text-text-secondary">
                Copias automáticas y actividad reciente
              </span>
            </span>
          </span>
          <Icon
            name="expand_more"
            size={18}
            className="shrink-0 text-text-secondary transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="mt-md flex flex-col gap-md">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <p className="text-body-sm text-text-secondary">
              {isOwner
                ? 'Se conserva hasta una semana de copias para que puedas recuperar la campaña.'
                : 'El DM puede recuperar una copia anterior de la campaña.'}
            </p>
            <button
              type="button"
              onClick={loadHistory}
              disabled={loading}
              className="inline-flex min-h-11 items-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md text-label-sm text-text-primary transition-colors hover:border-accent-gold/50 hover:text-accent-gold disabled:opacity-50"
            >
              <Icon name="refresh" size={16} />
              Actualizar
            </button>
          </div>

          {errorMessage && (
            <p role="alert" className="rounded border border-semantic-warning/35 bg-semantic-warning/10 p-sm text-body-sm text-semantic-warning">
              {errorMessage}
            </p>
          )}
          {loading && <p role="status" className="text-body-sm text-text-secondary">Cargando historial…</p>}

          {isOwner && (
            <section aria-labelledby="campaign-snapshots-heading">
              <h3 id="campaign-snapshots-heading" className="text-label-lg font-semibold text-text-primary">
                Copias de seguridad
              </h3>
              {snapshots.length ? (
                <ul className="mt-xs max-h-80 overflow-y-auto flex flex-col gap-xs">
                  {snapshots.map((snapshot) => (
                    <li
                      key={snapshot.id}
                      className="flex flex-wrap items-center justify-between gap-sm rounded bg-surface-2 px-sm py-xs"
                    >
                      <span className="text-body-sm text-text-secondary">
                        {formatDate(snapshot.captured_at)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingSnapshot({ ...snapshot, campaignId })}
                        className="inline-flex min-h-11 items-center gap-xs rounded px-sm text-label-sm font-semibold text-accent-gold transition-colors hover:bg-surface-hover"
                      >
                        <Icon name="restore" size={16} />
                        Restaurar
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-xs text-body-sm text-text-secondary">
                  {loading ? 'Buscando copias…' : 'Aún no hay copias. Se guardará una al hacer cambios en la campaña.'}
                </p>
              )}
            </section>
          )}

          <section aria-labelledby="campaign-activity-heading">
            <h3 id="campaign-activity-heading" className="text-label-lg font-semibold text-text-primary">
              Actividad reciente
            </h3>
            {activity.length ? (
              <ol className="mt-xs flex flex-col gap-xs">
                {activity.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-sm rounded bg-surface-2 px-sm py-xs">
                    <Icon name="group" size={16} className="shrink-0 text-accent-gold" />
                    <span className="min-w-0 flex-1 text-body-sm text-text-secondary">
                      {activityLabel(entry.event_type)}
                    </span>
                    <time className="shrink-0 text-label-sm text-text-muted" dateTime={entry.created_at}>
                      {formatDate(entry.created_at)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-xs text-body-sm text-text-secondary">
                {loading ? 'Buscando actividad…' : 'Todavía no hay actividad registrada.'}
              </p>
            )}
          </section>
        </div>
      </details>

      <ConfirmDialog
        open={Boolean(pendingSnapshot)}
        title="Restaurar copia"
        message="Se reemplazarán los personajes, datos compartidos y notas privadas de la campaña por esta versión anterior."
        confirmLabel={restoring ? 'Restaurando…' : 'Restaurar copia'}
        confirmDisabled={restoring}
        onConfirm={restoreSnapshot}
        onCancel={() => {
          if (!restoring) setPendingSnapshot(null);
        }}
        variant="info"
      />
    </>
  );
}
