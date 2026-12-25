import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppHeader, { BrandMark } from '../components/AppHeader';
import Icon from '../components/Icon';
import { useGame } from '../context/GameContext';

const inputClass = 'min-h-12 w-full rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm text-text-primary placeholder:text-text-muted focus:border-accent-gold focus:outline-none focus:ring-2 focus:ring-accent-gold/20';
const actionClass = 'inline-flex min-h-12 items-center justify-center gap-xs rounded-md bg-accent-gold px-md text-label-lg font-semibold text-on-accent-gold transition-[filter,transform] hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';

export default function AccountPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isCloudSync,
    accountUser,
    accountReady,
    isPermanentAccount,
    accountCampaigns,
    accountCampaignsStatus,
    accountCampaignsError,
    refreshAccountCampaigns,
    localCampaignSummaries,
    activeCampaign,
    syncStatus,
    switchCampaign,
    setDashboardRole,
    linkAccount,
    signInAccount,
    requestAccountPasswordReset,
    updateRecoveredPassword,
    signOutAccount,
    migrateLocalCampaigns,
  } = useGame();
  const isRecoveryRoute = location.pathname === '/cuenta/recuperar';
  const [mode, setMode] = useState(isRecoveryRoute ? 'reset' : 'link');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedCampaignIds, setSelectedCampaignIds] = useState([]);
  const [migrationReport, setMigrationReport] = useState(null);

  const anonymous = Boolean(accountUser?.is_anonymous);
  const selectedSummaries = useMemo(
    () => localCampaignSummaries.filter((campaign) => selectedCampaignIds.includes(campaign.id)),
    [localCampaignSummaries, selectedCampaignIds],
  );

  useEffect(() => {
    if (isRecoveryRoute) setMode('reset');
  }, [isRecoveryRoute]);

  const resetFeedback = () => {
    setError('');
    setMessage('');
    setMigrationReport(null);
  };

  const toggleCampaign = (id) => {
    setSelectedCampaignIds((current) => current.includes(id)
      ? current.filter((campaignId) => campaignId !== id)
      : [...current, id]);
    resetFeedback();
  };

  const submitAuth = async (event) => {
    event.preventDefault();
    resetFeedback();
    if ((mode === 'link' || mode === 'reset') && password.length < 8) {
      setError('Usa una contraseña de al menos 8 caracteres.');
      return;
    }
    if ((mode === 'link' || mode === 'reset') && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      let result;
      if (mode === 'link') {
        result = await linkAccount({ email, password });
        if (result.ok) {
          setMessage(result.needsEmailConfirmation
            ? 'Revisa tu correo y confirma la dirección. Esta sesión conserva tus campañas mientras completas la confirmación.'
            : 'Cuenta vinculada. Conservaste el acceso a las campañas de este dispositivo.');
          setPassword('');
          setConfirmPassword('');
        }
      } else if (mode === 'login') {
        result = await signInAccount({ email, password });
        if (result.ok) {
          setMessage('Sesión iniciada. Buscando las campañas asociadas a tu cuenta.');
          setPassword('');
        }
      } else if (mode === 'recover') {
        result = await requestAccountPasswordReset(email);
        if (result.ok) setMessage('Si el correo está registrado, recibirás un enlace para restablecer la contraseña.');
      } else {
        result = await updateRecoveredPassword(password);
        if (result.ok) {
          setMessage('Contraseña actualizada. Ya puedes volver a la app.');
          setPassword('');
          setConfirmPassword('');
        }
      }
      if (!result?.ok) setError(result?.error || 'No se pudo completar la operación.');
    } catch {
      setError('No se pudo completar la operación. Revisa tu conexión e inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const submitSignOut = async () => {
    resetFeedback();
    setBusy(true);
    try {
      const result = await signOutAccount();
      if (!result.ok) setError(result.error);
      else setMessage('Cuenta cerrada. Este navegador continúa en modo invitado; tus datos remotos siguen vinculados a tu cuenta.');
    } catch {
      setError('No se pudo cerrar la sesión de forma segura. Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const submitMigration = async () => {
    resetFeedback();
    setBusy(true);
    try {
      const result = await migrateLocalCampaigns(selectedCampaignIds);
      setMigrationReport(result);
      if (result.errors?.length) setError(result.errors.join(' '));
      else setMessage(`Se transfirieron ${result.migrated.length} ${result.migrated.length === 1 ? 'campaña' : 'campañas'}. La copia local se conservó.`);
    } catch {
      setError('La transferencia se interrumpió. La copia local se conservó; puedes reintentar.');
    } finally {
      setBusy(false);
    }
  };

  const openCampaign = (campaign) => {
    setDashboardRole(campaign.role === 'owner' ? 'dm' : 'player');
    switchCampaign(campaign.id);
    navigate('/');
  };

  return (
    <>
      <AppHeader>
        <BrandMark subtitle="Cuenta y campañas" />
        <button type="button" onClick={() => navigate('/')} className="inline-flex min-h-11 items-center gap-xs self-start rounded border border-outline/40 bg-surface-2 px-md text-label-sm font-semibold text-text-primary hover:border-accent-gold/50 hover:text-accent-gold lg:self-auto">
          <Icon name="arrow_back" size={17} /> Volver al grupo
        </button>
      </AppHeader>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-md px-md py-lg pb-28 sm:px-lg">
        <section className="rounded-xl border border-accent-gold/35 bg-surface-1 p-md sm:p-lg">
          <span className="inline-flex items-center gap-xs text-label-sm font-semibold uppercase tracking-wider text-accent-gold">
            <Icon name="person" size={16} /> Datos entre dispositivos
          </span>
          <h1 className="epic-heading mt-xs text-headline-lg text-text-primary">Tu cuenta</h1>
          <p className="mt-xs max-w-2xl text-body-sm leading-relaxed text-text-secondary">
            Vincula este navegador para recuperar tus campañas desde otros dispositivos. También puedes seguir jugando como invitado.
          </p>
        </section>

        {!isCloudSync ? (
          <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg">
            <h2 className="text-title-md font-semibold text-text-primary">Modo local activo</h2>
            <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
              Esta instalación no tiene Supabase configurado. Tus campañas siguen guardadas en este navegador; configura las variables de Supabase para habilitar cuentas.
            </p>
          </section>
        ) : !accountReady ? (
          <section className="rounded-xl border border-outline/35 bg-surface-1 p-md text-body-sm text-text-secondary" role="status" aria-live="polite">
            <Icon name="progress_activity" size={18} className="mr-xs inline motion-safe:animate-spin text-accent-gold" />
            Preparando la sesión segura…
          </section>
        ) : isPermanentAccount && !isRecoveryRoute ? (
          <>
            <section className="rounded-xl border border-semantic-hp/35 bg-surface-1 p-md sm:p-lg">
              <div className="flex flex-col gap-md sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-semantic-hp">Cuenta conectada</span>
                  <h2 className="mt-xs break-words text-title-md font-semibold text-text-primary">{accountUser?.email || 'Cuenta de Death & Plays'}</h2>
                  <p className="mt-xs text-body-sm text-text-secondary">Los permisos de DM y jugador se mantienen por campaña.</p>
                </div>
                <button type="button" disabled={busy} onClick={submitSignOut} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-xs rounded border border-outline/40 bg-surface-2 px-md text-label-sm font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50">
                  <Icon name="logout" size={17} /> Cerrar sesión
                </button>
              </div>
            </section>

            <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg">
              <div className="flex items-start justify-between gap-sm">
                <div>
                  <h2 className="epic-heading text-title-md text-accent-gold">Campañas de la cuenta</h2>
                  <p className="mt-xs text-body-sm text-text-secondary">Se recuperan desde las membresías vinculadas a tu identidad de Supabase.</p>
                </div>
                <span className="rounded-full border border-outline/40 bg-surface-2 px-sm py-xs text-label-sm tabular-data text-text-secondary">{accountCampaigns.length}</span>
              </div>
              {accountCampaignsStatus === 'loading' ? (
                <p className="mt-md rounded-lg border border-outline/30 bg-surface-2 p-sm text-body-sm text-text-secondary" role="status" aria-live="polite">
                  <Icon name="progress_activity" size={17} className="mr-xs inline motion-safe:animate-spin text-accent-gold" />
                  Cargando tus campañas…
                </p>
              ) : accountCampaignsStatus === 'error' ? (
                <div className="mt-md rounded-lg border border-semantic-danger/35 bg-semantic-danger/10 p-sm" role="alert">
                  <p className="text-body-sm text-text-primary">{accountCampaignsError || 'No se pudo cargar la lista de campañas.'}</p>
                  <button
                    type="button"
                    onClick={refreshAccountCampaigns}
                    className="mt-sm inline-flex min-h-11 items-center gap-xs rounded border border-outline/40 bg-surface-1 px-sm text-label-sm font-semibold text-text-primary hover:border-accent-gold/50 hover:text-accent-gold"
                  >
                    <Icon name="refresh" size={17} /> Reintentar
                  </button>
                </div>
              ) : accountCampaigns.length ? (
                <ul className="mt-md grid gap-xs sm:grid-cols-2">
                  {accountCampaigns.map((campaign) => (
                    <li key={campaign.id} className="flex min-h-28 flex-col items-start justify-between gap-sm rounded-lg border border-outline/25 bg-surface-2 p-sm">
                      <div className="flex w-full min-w-0 items-start justify-between gap-sm">
                        <div className="min-w-0">
                          <span className="block break-words text-body-sm font-semibold text-text-primary">{campaign.name}</span>
                          <span className="mt-xs block text-label-sm text-text-secondary">
                            {campaign.id === activeCampaign?.id
                              ? syncStatus === 'synced' ? 'Sincronizada' : syncStatus === 'syncing' ? 'Sincronizando…' : syncStatus === 'error' ? 'Revisar sincronización' : syncStatus === 'offline' ? 'Sin conexión' : 'Campaña compartida'
                              : 'Campaña compartida'}
                          </span>
                        </div>
                        <span className={`shrink-0 rounded-full px-sm py-0.5 text-label-sm font-semibold ${campaign.role === 'owner' ? 'bg-accent-gold/15 text-accent-gold' : 'bg-semantic-info/15 text-semantic-info'}`}>
                          {campaign.role === 'owner' ? 'DM' : 'Jugador'}
                        </span>
                      </div>
                      <button type="button" onClick={() => openCampaign(campaign)} className="inline-flex min-h-11 w-full items-center justify-center gap-xs rounded border border-accent-gold/40 bg-accent-gold/10 px-sm text-label-sm font-semibold text-accent-gold transition-colors hover:bg-accent-gold/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold/70">
                        <Icon name="play_arrow" size={18} /> Abrir campaña
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-md rounded-lg border border-dashed border-outline/35 bg-surface-2/50 p-md">
                  <p className="text-body-sm text-text-primary">Todavía no hay campañas vinculadas a esta cuenta.</p>
                  <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">Si eres DM, vuelve al grupo y crea una campaña compartida. Si eres jugador, pide al DM un enlace de invitación y únete desde el menú de campañas.</p>
                  <button type="button" onClick={() => navigate('/')} className="mt-sm inline-flex min-h-11 items-center gap-xs rounded border border-outline/40 bg-surface-1 px-sm text-label-sm font-semibold text-text-primary hover:border-accent-gold/50 hover:text-accent-gold">
                    <Icon name="arrow_back" size={17} /> Volver al grupo
                  </button>
                </div>
              )}
            </section>

            {localCampaignSummaries.length > 0 && (
              <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg">
                <h2 className="epic-heading text-title-md text-accent-gold">Transferir campañas locales</h2>
                <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
                  Elige qué campañas de este navegador quieres copiar a tu cuenta. La copia local no se borra y las campañas remotas existentes no se sobrescriben.
                </p>
                <div className="mt-md grid gap-xs">
                  {localCampaignSummaries.map((campaign) => (
                    <label key={campaign.id} className={`flex min-h-16 cursor-pointer items-center gap-sm rounded-lg border px-sm py-xs transition-colors ${selectedCampaignIds.includes(campaign.id) ? 'border-accent-gold/50 bg-accent-gold/5' : 'border-outline/25 bg-surface-2 hover:border-outline/50'}`}>
                      <input type="checkbox" checked={selectedCampaignIds.includes(campaign.id)} onChange={() => toggleCampaign(campaign.id)} className="h-5 w-5 accent-[var(--accent-gold)]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body-sm font-semibold text-text-primary">{campaign.name}</span>
                        <span className="mt-0.5 block text-label-sm text-text-secondary">
                          {campaign.characterCount} {campaign.characterCount === 1 ? 'personaje' : 'personajes'}
                          {campaign.localPdfCount > 0 ? ` · ${campaign.localPdfCount} PDF${campaign.localPdfCount === 1 ? '' : 's'} solo en este navegador` : ''}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {selectedSummaries.some((campaign) => campaign.localPdfCount > 0) && (
                  <p className="mt-sm rounded-lg border border-semantic-warning/35 bg-semantic-warning/10 p-sm text-body-sm text-text-secondary">
                    Los originales de esos PDF están en IndexedDB de este navegador. Se conservan aquí y no estarán disponibles en otro dispositivo todavía; no se transferirán como si estuvieran respaldados.
                  </p>
                )}
                <div className="mt-md flex flex-col gap-sm border-t border-outline/25 pt-md sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-label-sm text-text-secondary">{selectedSummaries.length} seleccionadas · {selectedSummaries.reduce((sum, campaign) => sum + campaign.characterCount, 0)} personajes</p>
                  <button type="button" disabled={busy || !selectedCampaignIds.length} onClick={submitMigration} className={actionClass}>
                    <Icon name={busy ? 'progress_activity' : 'cloud_upload'} size={17} className={busy ? 'motion-safe:animate-spin' : ''} />
                    {busy ? 'Transfiriendo…' : 'Transferir seleccionadas'}
                  </button>
                </div>
                {migrationReport?.migrated?.length > 0 && (
                  <ul className="mt-sm grid gap-xs" aria-label="Campañas transferidas">
                    {migrationReport.migrated.map((campaign) => (
                      <li key={campaign.localId} className="flex items-center gap-xs text-body-sm text-semantic-hp">
                        <Icon name="check_circle" size={17} /> {campaign.name}{campaign.alreadyMigrated ? ' · ya estaba vinculada' : ' · copiada'}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        ) : (
          <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg">
            {isRecoveryRoute ? (
              <>
                <h2 className="epic-heading text-title-md text-accent-gold">Crear contraseña nueva</h2>
                <p className="mt-xs text-body-sm text-text-secondary">Usa el enlace que enviamos a tu correo. Esta acción no cambia tus campañas.</p>
                <form onSubmit={submitAuth} className="mt-md grid gap-sm">
                  <label className="grid gap-xs text-label-sm text-text-secondary" htmlFor="account-password">Contraseña nueva
                    <input id="account-password" className={inputClass} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
                  </label>
                  <label className="grid gap-xs text-label-sm text-text-secondary" htmlFor="account-password-confirm">Repetir contraseña
                    <input id="account-password-confirm" className={inputClass} type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
                  </label>
                  <button className={actionClass} type="submit" disabled={busy || !accountUser || accountUser.is_anonymous}>
                    <Icon name="key" size={17} /> Actualizar contraseña
                  </button>
                  {!accountUser && <p className="text-label-sm text-text-muted">Esperando la validación del enlace de recuperación…</p>}
                </form>
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-xs border-b border-outline/25 pb-sm" role="tablist" aria-label="Opciones de cuenta">
                  {anonymous && [
                    ['link', 'Vincular este dispositivo'],
                    ['login', 'Ya tengo cuenta'],
                  ].map(([nextMode, label]) => (
                    <button key={nextMode} type="button" role="tab" aria-selected={mode === nextMode} onClick={() => { setMode(nextMode); resetFeedback(); }} className={`min-h-11 rounded px-sm text-label-sm font-semibold ${mode === nextMode ? 'bg-accent-gold/15 text-accent-gold' : 'bg-surface-2 text-text-secondary hover:text-text-primary'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mt-md">
                  <h2 className="epic-heading text-title-md text-accent-gold">{mode === 'link' ? 'Conservar esta sesión' : mode === 'login' ? 'Iniciar sesión' : 'Recuperar acceso'}</h2>
                  <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
                    {mode === 'link'
                      ? 'Convertiremos la sesión invitada actual en una cuenta; Supabase conserva el mismo identificador y las campañas que ya pertenecen a este navegador.'
                      : mode === 'login'
                        ? 'En un dispositivo nuevo, inicia sesión para recuperar las campañas vinculadas a tu cuenta.'
                        : 'Te enviaremos un enlace seguro para elegir una contraseña nueva.'}
                  </p>
                  <form onSubmit={submitAuth} className="mt-md grid gap-sm">
                    <label className="grid gap-xs text-label-sm text-text-secondary" htmlFor="account-email">Correo
                      <input id="account-email" className={inputClass} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                    </label>
                    {mode !== 'recover' && <label className="grid gap-xs text-label-sm text-text-secondary" htmlFor="account-password">Contraseña
                      <input id="account-password" className={inputClass} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 8} value={password} onChange={(event) => setPassword(event.target.value)} required />
                    </label>}
                    {mode === 'link' && <label className="grid gap-xs text-label-sm text-text-secondary" htmlFor="account-password-confirm">Repetir contraseña
                      <input id="account-password-confirm" className={inputClass} type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
                    </label>}
                    <button className={actionClass} type="submit" disabled={busy}>
                      <Icon name={busy ? 'progress_activity' : mode === 'link' ? 'link' : mode === 'login' ? 'login' : 'mail'} size={17} className={busy ? 'motion-safe:animate-spin' : ''} />
                      {busy ? 'Procesando…' : mode === 'link' ? 'Vincular cuenta' : mode === 'login' ? 'Iniciar sesión' : 'Enviar enlace de recuperación'}
                    </button>
                    {mode === 'login' && <button type="button" onClick={() => { setMode('recover'); resetFeedback(); }} className="min-h-11 justify-self-start text-label-sm text-text-secondary underline-offset-2 hover:text-accent-gold hover:underline">Olvidé mi contraseña</button>}
                  </form>
                </div>
              </>
            )}
          </section>
        )}

        {error && <p role="alert" className="rounded-lg border border-semantic-danger/40 bg-semantic-danger/10 p-sm text-body-sm text-semantic-danger">{error}</p>}
        {message && <p role="status" aria-live="polite" className="rounded-lg border border-semantic-hp/35 bg-semantic-hp/10 p-sm text-body-sm text-text-primary">{message}</p>}
      </main>
    </>
  );
}
