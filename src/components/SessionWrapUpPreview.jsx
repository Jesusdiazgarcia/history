import { useState } from 'react';
import Icon from './Icon';
import BeginnerTip from './BeginnerTip';
import { formatPublicShareText } from '../utils/sessionWrapUp';

/**
 * Vista previa aislada de cierre de sesión (privada del DM vs pública para la party).
 * No publica ni reparte recompensas por sí misma; recibe el resultado de analyzeSessionWrapUp().
 */
export default function SessionWrapUpPreview({
  analysis,
  onArchive,
  onPublish,
  archiveLabel = 'Guardar en el archivo privado',
  publishLabel = 'Publicar recap público',
}) {
  const [view, setView] = useState('private');
  const [shareFormat, setShareFormat] = useState('plain');
  const [copyStatus, setCopyStatus] = useState('');
  if (!analysis || !analysis.privatePreview || !analysis.publicPreview) return null;

  const { privatePreview, publicPreview, reviewItems } = analysis;
  const publicText = formatPublicShareText(publicPreview, shareFormat);
  const copyPublicText = async () => {
    if (!publicText) return;
    if (!navigator.clipboard?.writeText) {
      setCopyStatus('El portapapeles no está disponible; copia el texto manualmente.');
      return;
    }
    try {
      await navigator.clipboard.writeText(publicText);
      setCopyStatus(shareFormat === 'discord' ? 'Copiado en formato Discord.' : 'Copiado como texto limpio.');
    } catch {
      setCopyStatus('No se pudo copiar automáticamente; selecciona y copia el texto.');
    }
  };
  const undatedTotal =
    (reviewItems?.undatedJournal?.length || 0) +
    (reviewItems?.undatedDecisions?.length || 0) +
    (reviewItems?.undatedEncounters?.length || 0);

  return (
    <section
      aria-label="Vista previa de cierre de sesión"
      className="flex min-w-0 flex-col gap-sm rounded-lg border border-accent-gold/35 bg-surface-1 p-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="min-w-0">
          <h3 className="epic-heading text-title-md text-accent-gold">
            Vista previa · {privatePreview.title}
          </h3>
          <p className="mt-xs text-label-sm text-text-secondary">
            Revisa qué queda en el archivo privado del DM y qué verá el grupo antes de confirmar.
          </p>
        </div>
        <BeginnerTip compact title="Cierre y privacidad del resumen">
          <p>La vista privada conserva decisiones, pistas internas, asuntos pendientes y entradas sin fecha.</p>
          <p className="mt-xs">La vista pública solo incluye título, resumen revisado y recompensas confirmadas de esta sesión.</p>
        </BeginnerTip>
      </div>

      <div
        role="tablist"
        aria-label="Cambiar entre vista privada y pública"
        className="grid grid-cols-2 gap-xs rounded-lg border border-outline/35 bg-surface-2 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={view === 'private'}
          onClick={() => setView('private')}
          className={`inline-flex min-h-11 items-center justify-center gap-xs rounded px-sm text-label-sm font-semibold transition-colors ${
            view === 'private'
              ? 'bg-accent-gold/15 text-accent-gold'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <Icon name="lock" size={16} />
          Solo DM
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'public'}
          onClick={() => setView('public')}
          className={`inline-flex min-h-11 items-center justify-center gap-xs rounded px-sm text-label-sm font-semibold transition-colors ${
            view === 'public'
              ? 'bg-semantic-magic/15 text-semantic-magic'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <Icon name="visibility" size={16} />
          Lo que verá el grupo
        </button>
      </div>

      {view === 'private' ? (
        <div role="tabpanel" className="flex flex-col gap-sm text-body-sm">
          {privatePreview.publishedSummary && (
            <div className="rounded bg-surface-2 p-sm">
              <p className="text-label-sm font-semibold text-semantic-magic">Resumen ya publicado</p>
              <p className="mt-xs whitespace-pre-wrap text-text-secondary">{privatePreview.publishedSummary}</p>
            </div>
          )}
          <div className="rounded bg-surface-2 p-sm">
            <p className="text-label-sm font-semibold text-text-primary">
              Hechos nuevos de la sesión ({privatePreview.newFacts.length})
            </p>
            {privatePreview.newFacts.length > 0 ? (
              <ul className="mt-xs flex flex-col gap-xs text-text-secondary">
                {privatePreview.newFacts.map((line, index) => (
                  <li key={`${line}-${index}`}>• {line}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-xs text-label-sm text-text-muted">No hay hechos nuevos registrados en esta sesión.</p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
            <div className="rounded bg-surface-2 p-sm">
              <p className="text-label-sm font-semibold text-semantic-magic">
                Decisiones (privado · {privatePreview.decisions.length})
              </p>
              {privatePreview.decisions.length > 0 ? (
                <ul className="mt-xs flex flex-col gap-xs text-text-secondary">
                  {privatePreview.decisions.map((line, index) => (
                    <li key={`${line}-${index}`}>• {line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-xs text-label-sm text-text-muted">Sin decisiones registradas en esta sesión.</p>
              )}
            </div>
            <div className="rounded bg-surface-2 p-sm">
              <p className="text-label-sm font-semibold text-accent-gold">Asuntos pendientes</p>
              {privatePreview.pending.length > 0 ? (
                <ul className="mt-xs flex flex-col gap-xs text-text-secondary">
                  {privatePreview.pending.map((line, index) => (
                    <li key={`${line}-${index}`}>• {line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-xs text-label-sm text-text-muted">Sin objetivos pendientes.</p>
              )}
              {privatePreview.privateClues.length > 0 && (
                <>
                  <p className="mt-sm text-label-sm font-semibold text-semantic-warning">
                    Pistas privadas del DM ({privatePreview.privateClues.length})
                  </p>
                  <ul className="mt-xs flex flex-col gap-xs text-text-secondary">
                    {privatePreview.privateClues.map((line, index) => (
                      <li key={`${line}-${index}`}>• {line}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
          <div className="rounded bg-surface-2 p-sm">
            <p className="text-label-sm font-semibold text-accent-gold">Recompensas y botín</p>
            <p className="mt-xs text-text-primary">
              {privatePreview.confirmedRewards
                ? `Confirmadas en la sesión: ${privatePreview.confirmedRewards}`
                : 'No hay recompensas confirmadas para esta sesión.'}
            </p>
            {privatePreview.accumulatedPoolLabel && (
              <p className="mt-xs text-label-sm text-text-secondary">
                {privatePreview.accumulatedPoolLabel}
              </p>
            )}
          </div>
          {privatePreview.attendance && (
            <div className="rounded bg-surface-2 p-sm">
              <p className="text-label-sm font-semibold text-text-primary">
                Asistencia {privatePreview.attendanceSource === 'captured' ? '(capturada al iniciar)' : '(lista actual)'}
              </p>
              <p className="mt-xs whitespace-pre-wrap text-text-secondary">{privatePreview.attendance}</p>
            </div>
          )}
          {undatedTotal > 0 && (
            <details className="rounded border border-semantic-warning/35 bg-semantic-warning/10 p-sm">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-sm text-label-sm font-semibold text-semantic-warning">
                <span>Datos sin fecha por revisar ({undatedTotal}) — no atribuidos a esta sesión</span>
                <Icon name="expand_more" size={16} />
              </summary>
              <div className="mt-xs flex flex-col gap-xs text-label-sm text-text-secondary">
                {reviewItems.undatedJournal.map((item, idx) => (
                  <p key={item.id || idx}>Diario: {item.text}</p>
                ))}
                {reviewItems.undatedDecisions.map((item, idx) => (
                  <p key={item.id || idx}>Decisión: {item.text}</p>
                ))}
                {reviewItems.undatedEncounters.length > 0 && (
                  <p>{reviewItems.undatedEncounters.length} encuentro(s) sin fecha válida.</p>
                )}
              </div>
            </details>
          )}
        </div>
      ) : (
        <div role="tabpanel" className="flex flex-col gap-sm text-body-sm">
          <div className="rounded border border-semantic-magic/35 bg-surface-2 p-sm">
            <div className="flex flex-wrap items-center justify-between gap-xs">
              <p className="text-label-sm font-semibold text-semantic-magic">
                Vista pública · sin decisiones, pistas privadas ni pendientes
              </p>
              <div className="flex flex-wrap items-center gap-xs" role="group" aria-label="Formato para compartir">
                {[
                  ['plain', 'Texto limpio'],
                  ['discord', 'Discord'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={shareFormat === value}
                    onClick={() => { setShareFormat(value); setCopyStatus(''); }}
                    className={`min-h-11 rounded border px-sm text-label-sm font-semibold transition-colors ${
                      shareFormat === value
                        ? 'border-semantic-magic/60 bg-semantic-magic/15 text-semantic-magic'
                        : 'border-outline/35 bg-surface-1 text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!publicText}
                  onClick={copyPublicText}
                  className="inline-flex min-h-11 items-center gap-xs rounded border border-accent-gold/40 bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold hover:bg-surface-hover disabled:opacity-40"
                >
                  <Icon name="content_copy" size={16} />
                  Copiar resumen
                </button>
              </div>
            </div>
            <pre className="mt-xs whitespace-pre-wrap font-sans text-body-sm text-text-primary">
              {publicText || 'No hay texto público listo para compartir.'}
            </pre>
            {copyStatus && (
              <p role="status" className="mt-xs text-label-sm text-text-secondary">
                {copyStatus}
              </p>
            )}
          </div>
          {publicPreview.attendanceSummary && (
            <p className="text-label-sm text-text-muted">
              Asistencia de referencia (opcional): {publicPreview.attendanceSummary.replace(/\n/g, ' · ')}
            </p>
          )}
        </div>
      )}

      {(onArchive || onPublish) && (
        <div className="flex flex-wrap gap-xs pt-xs">
          {onArchive && (
            <button
              type="button"
              onClick={() => onArchive(analysis.draft)}
              className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
            >
              {archiveLabel}
            </button>
          )}
          {onPublish && (
            <button
              type="button"
              onClick={() => onPublish(publicPreview)}
              className="min-h-11 rounded border border-semantic-magic/40 bg-semantic-magic/15 px-md text-label-sm font-semibold text-semantic-magic"
            >
              {publishLabel}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
