import Icon from './Icon';

export function CampaignSyncBadge({ campaign, isCloudSync, syncStatus, syncLabel, syncTitle, className = '' }) {
  if (!campaign) return null;

  const local = !isCloudSync || !campaign.isRemote;
  const icon = local ? 'cloud_off'
    : syncStatus === 'error' ? 'sync_problem'
      : syncStatus === 'offline' ? 'cloud_off'
        : syncStatus === 'synced' ? 'cloud_done' : 'sync';
  const label = local ? 'Solo local'
    : syncStatus === 'error' ? 'Error de sincronización'
      : syncStatus === 'offline' ? 'Sin conexión'
        : syncLabel || 'Conectando…';
  const accessibleTitle = local
    ? isCloudSync
      ? 'Esta campaña solo está guardada en este dispositivo.'
      : 'La sincronización de campañas no está configurada en este despliegue.'
    : syncTitle || label;
  const tone = local || syncStatus === 'offline' || syncStatus === 'pending' || syncStatus === 'syncing'
    ? 'border-semantic-warning/35 bg-semantic-warning/10 text-semantic-warning'
    : syncStatus === 'error'
      ? 'border-semantic-danger/35 bg-semantic-danger/10 text-semantic-danger'
      : syncStatus === 'synced'
        ? 'border-semantic-hp/35 bg-semantic-hp/10 text-semantic-hp'
        : 'border-outline/35 bg-surface-2 text-text-secondary';

  return <span role="status" title={accessibleTitle} data-state={local ? 'local' : syncStatus || 'connecting'}
    className={`inline-flex min-h-8 max-w-full items-center gap-xs rounded-full border px-sm py-1 text-label-sm font-semibold ${tone} ${className}`}>
    <Icon name={icon} size={15} className="shrink-0" />
    <span className="min-w-0 truncate">{label}</span>
  </span>;
}

export default function CampaignSharingStatus({
  campaign,
  isCloudSync,
  syncStatus,
  syncLabel,
  syncTitle,
  compact = false,
}) {
  if (!campaign) return null;

  let title;
  let description;
  let icon;
  let tone;

  if (!isCloudSync) {
    title = 'La sincronización no está disponible';
    description = 'Esta campaña se guarda en este dispositivo. Pide al administrador de la app que habilite la sincronización para compartirla.';
    icon = 'cloud_off';
    tone = 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning';
  } else if (!campaign.isRemote) {
    title = 'Esta campaña solo está guardada en este dispositivo';
    description = 'Las campañas locales no se pueden convertir. Crea una campaña compartida desde el selector para invitar al grupo.';
    icon = 'cloud_off';
    tone = 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning';
  } else if (syncStatus === 'error') {
    title = 'La campaña compartida tiene un error de sincronización';
    description = 'Revisa el aviso de error y tu conexión antes de continuar.';
    icon = 'sync_problem';
    tone = 'border-semantic-danger/40 bg-semantic-danger/10 text-semantic-danger';
  } else if (syncStatus === 'offline') {
    title = 'Campaña compartida sin conexión';
    description = 'Los cambios pendientes se sincronizarán cuando vuelva la conexión.';
    icon = 'cloud_off';
    tone = 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning';
  } else {
    title = syncStatus === 'synced' ? 'Campaña compartida' : 'Sincronización de campaña';
    description = syncStatus === 'synced'
      ? 'Los cambios están sincronizados.'
      : syncLabel || 'La campaña se está sincronizando.';
    icon = syncStatus === 'synced' ? 'cloud_done' : 'sync';
    tone = syncStatus === 'synced'
      ? 'border-semantic-hp/40 bg-semantic-hp/10 text-semantic-hp'
      : 'border-outline/40 bg-surface-2 text-text-secondary';
  }

  return (
    <aside
      role="status"
      title={syncTitle}
      className={`flex items-start gap-sm rounded-lg border ${compact ? 'p-sm' : 'p-md'} ${tone}`}
    >
      <Icon name={icon} size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-body-sm font-semibold">{title}</p>
        <p className="mt-xs text-label-sm text-text-secondary">{description}</p>
      </div>
    </aside>
  );
}
