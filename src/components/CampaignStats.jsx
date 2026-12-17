import { useState } from 'react';
import { campaignRecap, campaignStats } from '../utils/campaignStats';

export default function CampaignStats({ results, rolls, hero, dm, campaignId }) {
  const [group, setGroup] = useState(false);
  const [status, setStatus] = useState('');
  const storageKey = 'dd5e-badge-' + campaignId + '-' + hero?.id;
  const [badge, setBadge] = useState(() => {
    try { return localStorage.getItem(storageKey); } catch { return ''; }
  });
  const personal = hero && !(dm && group);
  if (!personal && !dm) return null;
  const stats = campaignStats(results, rolls, personal ? hero.id : null);
  const title = personal ? hero.name : 'Grupo';
  const recap = title + '\n' + campaignRecap(stats);
  const pinned = personal && stats.badges.find(b => b.name === badge);
  async function copy() {
    try { await navigator.clipboard.writeText(recap); setStatus('Resumen copiado'); }
    catch { setStatus('Selecciona el texto y cópialo manualmente.'); }
  }
  return <details className="rounded-lg border-subtle bg-surface-1 p-md">
    <summary className="cursor-pointer py-sm text-accent-gold font-semibold">Estadísticas y logros {pinned && '· ✦ ' + pinned.name}</summary>
    <div className="grid gap-md text-body-sm">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <strong className="epic-heading">{title}</strong>
        {dm && hero && <button className="text-accent-gold" onClick={() => { setGroup(!group); setStatus(''); }}>{group ? 'Ver personaje' : 'Ver grupo'}</button>}
      </div>
      <p className="whitespace-pre-line break-words">{campaignRecap(stats)}</p>
      <p className="text-text-secondary">{stats.rolls} tiradas en el registro reciente · {stats.critical} marcadas como críticas</p>
      <div className="flex flex-wrap gap-sm">
        {stats.badges.map(b => <div key={b.name} className="rounded border-subtle bg-surface-2 p-sm">
          <strong className="text-accent-gold">✦ {b.name}</strong><p>{b.description}</p>
          {personal && <button className="py-xs text-label-sm" aria-pressed={badge === b.name} onClick={() => {
            const next = badge === b.name ? '' : b.name;
            setBadge(next);
            try { localStorage.setItem(storageKey, next); } catch { /* Solo esta visita */ }
          }}>{badge === b.name ? 'Quitar destacado' : 'Destacar en este dispositivo'}</button>}
        </div>)}
        {!stats.badges.length && <p>Completa un encuentro para desbloquear el primer logro.</p>}
      </div>
      <button className="justify-self-start text-accent-gold" onClick={copy}>Copiar resumen</button>
      <small role="status">{status}</small>
    </div>
  </details>;
}
