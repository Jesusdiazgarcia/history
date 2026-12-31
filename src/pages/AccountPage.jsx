import { pendingInvite, rememberEmailInvite, resumeEmailInvite } from '../utils/inviteLinks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FcGoogle } from 'react-icons/fc';
import { googleEnabled } from '../lib/supabase';
import Icon from '../components/Icon';
import ConfirmDialog from '../components/ConfirmDialog';
import { useGame } from '../context/GameContext';
import UserAvatar from '../components/UserAvatar';
import { getInitialProfile, PROFILE_AVATARS } from '../utils/userProfile';
import './AccountPage.css';

const inputClass = 'min-h-12 w-full rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm text-text-primary placeholder:text-text-muted focus:border-accent-gold focus:outline-none focus:ring-2 focus:ring-accent-gold/20';
const actionClass = 'inline-flex min-h-12 items-center justify-center gap-xs rounded-md bg-accent-gold px-md text-label-lg font-semibold text-on-accent-gold transition-[filter,transform] hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';

function AvatarChoices({ profile, googlePhoto, disabled, onSelect }) {
  const choices = [
    ...(googlePhoto ? [{ key: 'google', label: 'Foto de Google', icon: 'account_circle', avatarKey: null, avatarUrl: googlePhoto }] : []),
    { key: 'initials', label: 'Iniciales', icon: 'person', avatarKey: null, avatarUrl: null },
    ...PROFILE_AVATARS.map((avatar) => ({ ...avatar, icon: avatar.key, avatarKey: avatar.key, avatarUrl: null })),
  ];
  return (
    <details className="mt-sm rounded-lg border border-outline/30 bg-surface-2 p-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-sm font-semibold text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold/70">
        <span className="inline-flex items-center gap-xs"><Icon name="face" size={18} /> Cambiar avatar</span>
        <Icon name="expand_more" size={18} />
      </summary>
      <div className="mt-sm grid grid-cols-2 gap-xs sm:grid-cols-3">
        {choices.map((choice) => {
          const selected = choice.avatarKey === (profile?.avatar_key || null) &&
            (choice.avatarUrl || null) === (profile?.avatar_url || null);
          return (
            <button
              key={choice.key}
              type="button"
              disabled={disabled || selected}
              aria-pressed={selected}
              onClick={() => onSelect(choice.avatarKey, choice.avatarUrl)}
              className="inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-outline/35 bg-surface-1 px-xs py-xs text-center text-label-sm leading-tight text-text-secondary hover:border-accent-gold/50 hover:text-accent-gold aria-pressed:border-accent-gold/60 aria-pressed:bg-accent-gold/10 aria-pressed:text-accent-gold disabled:cursor-default disabled:opacity-70"
            >
              <Icon name={choice.icon} size={17} />
              <span>{choice.label}</span>
            </button>
          );
        })}
      </div>
    </details>
  );
}

function PasswordField({ id, label, value, onChange, autoComplete, minLength, hint }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="grid gap-xs">
      <label className="text-label-sm text-text-secondary" htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          className={`${inputClass} pr-12`}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          minLength={minLength}
          value={value}
          onChange={onChange}
          required
        />
        <button
          type="button"
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 inline-flex min-h-11 w-11 items-center justify-center rounded-r-md text-text-secondary hover:text-accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold/70"
        >
          <Icon name={visible ? 'visibility_off' : 'visibility'} size={19} />
        </button>
      </div>
      {hint && <p className="text-label-sm text-text-muted">{hint}</p>}
    </div>
  );
}

export default function AccountPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isCloudSync,
    accountUser,
    accountReady,
    isPermanentAccount,
    accountProfile,
    accountProfileStatus,
    accountProfileError,
    updateAccountProfile,
    updateAccountAvatar,
    accountCampaigns,
    accountCampaignsStatus,
    accountCampaignsError,
    refreshAccountCampaigns,
    localCampaignSummaries,
    activeCampaign,
    syncStatus,
    retrySync,
    switchCampaign,
    setDashboardRole,
    linkAccount,
    signInAccount,
    signInWithGoogle,
    completeGoogleAccountFlow,
    requestAccountPasswordReset,
    updateRecoveredPassword,
    signOutAccount,
    migrateLocalCampaigns,
  } = useGame();
  const isRecoveryRoute = location.pathname === '/cuenta/recuperar';
  const isGoogleCallbackRoute = location.pathname === '/cuenta/google';
  const isRegisterRoute = location.pathname === '/cuenta/crear';
  const isLoginRoute = location.pathname === '/cuenta/entrar';
  const isAccessRoute = isRegisterRoute || isLoginRoute;
  const [mode, setMode] = useState(isRecoveryRoute ? 'reset' : isRegisterRoute ? 'link' : isLoginRoute ? 'login' : 'choose');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const authFeedback = useRef(null);
  const [selectedCampaignIds, setSelectedCampaignIds] = useState([]);
  const [migrationReport, setMigrationReport] = useState(null);
  const [googleCallbackStatus, setGoogleCallbackStatus] = useState('pending');
  const [googleCallbackMode, setGoogleCallbackMode] = useState('login');
  const [googleCallbackRetry, setGoogleCallbackRetry] = useState(0);
  const googleCallbackRequest = useRef(null);
  const [showGoogle, setShowGoogle] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [switchWarning, setSwitchWarning] = useState(null);
  const [profileName, setProfileName] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  useEffect(() => {
    if (error || message) authFeedback.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [error, message]);

  useEffect(() => {
    setProfileName(accountProfile?.display_name || '');
    setProfileMessage('');
    setProfileError('');
  }, [accountProfile?.id, accountProfile?.display_name, accountProfile?.avatar_url, accountProfile?.avatar_key]);

  useEffect(() => {
    if (!isAccessRoute || isPermanentAccount || !isCloudSync) return;
    const controller = new AbortController();
    googleEnabled(controller.signal).then(enabled => {
      if (!controller.signal.aborted) setShowGoogle(enabled);
    }).catch(() => setShowGoogle(false));
    return () => controller.abort();
  }, [isAccessRoute, isPermanentAccount, isCloudSync]);

  const anonymous = Boolean(accountUser?.is_anonymous);
  useEffect(() => {
    if (isPermanentAccount && !isRecoveryRoute && (!isGoogleCallbackRoute || googleCallbackStatus === 'success') &&
        (pendingInvite(accountUser?.id) || resumeEmailInvite(accountUser?.id))) {
      navigate('/',{replace:true});
    }
  },[accountUser?.id,isPermanentAccount,isRecoveryRoute,isGoogleCallbackRoute,googleCallbackStatus,navigate]);

  useEffect(() => {
    if (!isGoogleCallbackRoute) return undefined;
    let active = true;
    googleCallbackRequest.current ||= completeGoogleAccountFlow();
    googleCallbackRequest.current.then((result) => {
      if (!active) return;
      if (result.ok) {
        setGoogleCallbackMode(result.mode);
        setGoogleCallbackStatus('success');
        setMessage(result.mode === 'link'
          ? 'Google quedó vinculado. Se conservó la sesión y el acceso a esta partida.'
          : 'Sesión iniciada. Tus campañas vinculadas ya están disponibles.');
      } else {
        setGoogleCallbackStatus(result.retryable ? 'retryable-error' : 'error');
        setError(result.error || 'No se pudo completar el acceso con Google.');
      }
    }).catch(() => {
      if (!active) return;
      setGoogleCallbackStatus('retryable-error');
      setError('No se pudo comprobar el acceso con Google. Revisa la conexión e inténtalo otra vez.');
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [completeGoogleAccountFlow, googleCallbackRetry, isGoogleCallbackRoute]);
  const selectedSummaries = useMemo(
    () => localCampaignSummaries.filter((campaign) => selectedCampaignIds.includes(campaign.id)),
    [localCampaignSummaries, selectedCampaignIds],
  );

  const resetFeedback = () => {
    setError('');
    setMessage('');
    setMigrationReport(null);
  };

  const openAccessFlow = (nextMode) => {
    resetFeedback();
    setPassword('');
    setConfirmPassword('');
    navigate(nextMode === 'link' ? '/cuenta/crear' : '/cuenta/entrar');
  };

  const submitAvatar = async (avatarKey, avatarUrl) => {
    if (avatarBusy || accountProfileStatus !== 'ready') return;
    setAvatarBusy(true);
    setProfileError('');
    setProfileMessage('');
    try {
      const result = await updateAccountAvatar(avatarKey, avatarUrl);
      if (result.ok) setProfileMessage('Avatar actualizado.');
      else setProfileError(result.error || 'No se pudo guardar el avatar.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const toggleCampaign = (id) => {
    setSelectedCampaignIds((current) => current.includes(id)
      ? current.filter((campaignId) => campaignId !== id)
      : [...current, id]);
    resetFeedback();
  };

  const submitAuth = async (event, confirmedKey) => {
    event?.preventDefault();
    if (busy || googleBusy) return;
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
          if (result.needsEmailConfirmation) rememberEmailInvite(result.user?.id || accountUser?.id);
          setMessage(result.needsEmailConfirmation
            ? 'Revisa tu correo y confirma la dirección. Esta sesión conserva tus campañas mientras completas la confirmación.'
            : 'Cuenta vinculada. Conservaste el acceso a las campañas de este dispositivo.');
          setPassword('');
          setConfirmPassword('');
        }
      } else if (mode === 'login') {
        result = await signInAccount({ email, password, confirmedKey });
        if (result.warning) {
          setSwitchWarning({ ...result.warning, provider: 'email' });
          return;
        }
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

  const submitGoogle = async (confirmedKey) => {
    if (busy || googleBusy) return;
    resetFeedback();
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle(mode === 'link' ? 'link' : 'login', confirmedKey);
      if (result.warning) setSwitchWarning({ ...result.warning, provider: 'google' });
      else if (!result.ok) setError(result.error || 'No se pudo abrir el acceso con Google.');
      else setMessage('Abriendo el acceso seguro de Google…');
    } catch {
      setError('No se pudo abrir el acceso con Google. Revisa tu conexión e inténtalo otra vez.');
    } finally {
      setGoogleBusy(false);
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

  const submitProfile = async (event) => {
    event.preventDefault();
    if (profileBusy) return;
    setProfileBusy(true);
    setProfileMessage('');
    setProfileError('');
    try {
      const result = await updateAccountProfile(profileName);
      if (result.ok) setProfileMessage('Nombre guardado.');
      else setProfileError(result.error || 'No se pudo guardar el nombre.');
    } catch {
      setProfileError('No se pudo guardar el nombre. Inténtalo otra vez.');
    } finally {
      setProfileBusy(false);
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

  const accountPageTitle = isRecoveryRoute
    ? 'Recuperar acceso'
    : isPermanentAccount
      ? 'Tu cuenta'
      : mode === 'link'
      ? 'Crear cuenta'
      : mode === 'login'
        ? 'Iniciar sesión'
        : mode === 'recover'
          ? 'Recuperar acceso'
          : 'Tu cuenta';
  const accountIntro = isRecoveryRoute
    ? 'Crea una contraseña nueva para tu cuenta. Tus campañas seguirán vinculadas.'
    : isPermanentAccount
      ? 'Tu cuenta está conectada. Aquí puedes abrir tus campañas vinculadas y revisar su sincronización.'
      : mode === 'link'
      ? 'Crea una cuenta vinculada a esta partida para conservar tus campañas y fichas en otros dispositivos.'
      : mode === 'login'
        ? 'Entra con la cuenta que ya usas para recuperar sus campañas y fichas.'
        : mode === 'recover'
          ? 'Te enviaremos un enlace para recuperar el acceso a tu cuenta.'
          : 'Elige si quieres guardar tu progreso en una cuenta o continuar como invitado en este navegador.';
  const handleHeaderBack = () => {
    if (mode === 'recover' && !isRecoveryRoute) {
      setMode('login');
      resetFeedback();
      return;
    }
    navigate(isRecoveryRoute ? '/cuenta/entrar' : isAccessRoute && !isPermanentAccount ? '/cuenta' : '/');
  };
  const headerBackLabel = mode === 'recover' || isRecoveryRoute
    ? 'Volver a iniciar sesión'
    : isAccessRoute && !isPermanentAccount
      ? 'Volver al acceso'
      : 'Volver al inicio';
  const isAuthScreen = isCloudSync && accountReady && (!isPermanentAccount || isRecoveryRoute);
  const feedback = (error || message) && (
    <div ref={authFeedback} className="scroll-my-32">
      {error && <p role="alert" className="rounded-lg border border-semantic-danger/40 bg-semantic-danger/10 p-sm text-body-sm text-semantic-danger">{error}</p>}
      {message && <p role="status" aria-live="polite" className="rounded-lg border border-semantic-hp/35 bg-semantic-hp/10 p-sm text-body-sm text-text-primary">{message}</p>}
    </div>
  );
  const authAsideTitle = isRecoveryRoute || mode === 'recover'
    ? 'Vuelve a entrar con calma.'
    : mode === 'link' || mode === 'choose'
      ? 'Tu partida, contigo.'
      : 'Retoma tu campaña.';
  const authAsideCopy = isRecoveryRoute || mode === 'recover'
    ? 'Recuperar el acceso no altera las fichas, campañas ni permisos.'
    : mode === 'link' || mode === 'choose'
      ? 'Death & Plays guarda el punto de partida; tú decides cuándo dar el siguiente paso.'
      : 'Entra a tu cuenta y vuelve a las campañas que ya tienes vinculadas.';
  const authAsidePoints = isRecoveryRoute || mode === 'recover'
    ? [
        ['mark_email_read', 'Enlace a tu correo', 'Solo desde ahí podrás crear una contraseña nueva.'],
        ['lock', 'Acceso protegido', 'La contraseña nueva la verifica Supabase Auth.'],
      ]
    : mode === 'link' || mode === 'choose'
      ? [
          ['check_circle', 'Progreso conservado', 'Se mantiene la sesión invitada y sus campañas.'],
          ['layers', 'Sin copias paralelas', 'El alta no crea otra campaña ni reemplaza la actual.'],
          ['shield', 'Permisos por campaña', 'El rol de DM o jugador no cambia al crear la cuenta.'],
        ]
      : [
          ['inventory_2', 'Campañas vinculadas', 'Recuperas las campañas asociadas a tu cuenta.'],
          ['shield', 'Permisos por campaña', 'El rol de DM o jugador se mantiene.'],
          ['key', 'Recuperación disponible', 'Puedes pedir un enlace si olvidas tu contraseña.'],
        ];

  if (isGoogleCallbackRoute) {
    return (
      <main className="mx-auto flex min-h-[65vh] w-full max-w-[36rem] items-center px-md py-lg sm:px-lg">
        <section className="w-full rounded-2xl border border-outline/35 bg-surface-1 p-lg shadow-[0_24px_80px_rgba(0,0,0,0.25)] sm:p-xl" aria-live="polite">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-accent-gold/30 bg-accent-gold/10 text-accent-gold">
            {googleCallbackStatus === 'pending'
              ? <Icon name="progress_activity" size={23} className="motion-safe:animate-spin" />
              : <Icon name={googleCallbackStatus === 'success' ? 'verified_user' : 'shield_lock'} size={23} />}
          </span>
          <h1 className="epic-heading mt-md text-title-lg text-text-primary">
            {googleCallbackStatus === 'pending' ? 'Comprobando tu acceso' : googleCallbackStatus === 'success' ? 'Acceso confirmado' : 'No se completó el acceso'}
          </h1>
          <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
            {!isCloudSync
              ? 'La conexión con Supabase no está configurada en esta instalación.'
              : googleCallbackStatus === 'pending'
                ? 'Estamos verificando la respuesta de Google y preparando tu sesión.'
                : error || message}
          </p>
          {googleCallbackStatus === 'success' ? (
            <button type="button" onClick={() => navigate(googleCallbackMode === 'link' ? '/' : '/cuenta', { replace: true })} className={`${actionClass} mt-lg w-full`}>
              <Icon name="arrow_forward" size={18} />
              {googleCallbackMode === 'link' ? 'Volver a la partida' : 'Ver mis campañas'}
            </button>
          ) : googleCallbackStatus === 'retryable-error' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                googleCallbackRequest.current = null;
                setGoogleCallbackStatus('pending');
                setError('');
                setGoogleCallbackRetry((attempt) => attempt + 1);
              }}
              className={`${actionClass} mt-lg w-full`}
            >
              <Icon name={busy ? 'progress_activity' : 'refresh'} size={18} className={busy ? 'motion-safe:animate-spin' : ''} />
              {busy ? 'Comprobando…' : 'Reintentar comprobación'}
            </button>
          ) : null}
          {googleCallbackStatus !== 'success' && (
            <button type="button" onClick={() => navigate('/cuenta', { replace: true })} className="mt-lg inline-flex min-h-11 items-center gap-xs text-label-sm font-semibold text-accent-gold hover:underline">
              <Icon name="arrow_back" size={17} /> Volver al acceso
            </button>
          )}
        </section>
      </main>
    );
  }

  return (
    <>
      <main className={`mx-auto flex w-full ${isAuthScreen ? 'max-w-5xl' : 'max-w-3xl'} flex-col gap-md px-md py-lg pb-28 sm:px-lg`}
        data-login={isAuthScreen && mode === 'login' ? 'true' : undefined}>
        <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline/20 pb-sm">
          <div className="flex min-w-0 items-center gap-sm">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-accent-gold/30 bg-surface-1 text-accent-gold">
              <Icon name={isAuthScreen ? 'shield_lock' : 'person'} size={20} />
            </span>
            <div className="min-w-0">
              <span className="block text-label-sm font-semibold uppercase tracking-[0.12em] text-text-muted">Cuenta</span>
              <span className="block truncate text-body-sm font-semibold text-text-primary">{accountPageTitle}</span>
            </div>
          </div>
          <button type="button" onClick={handleHeaderBack} className="inline-flex min-h-11 items-center gap-xs rounded-lg border border-outline/35 bg-surface-1 px-md text-label-sm font-semibold text-text-secondary transition-colors hover:border-accent-gold/45 hover:text-accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold/70">
            <Icon name="arrow_back" size={17} /> {headerBackLabel}
          </button>
        </div>

        {!isAuthScreen && <section className="rounded-xl border border-accent-gold/35 bg-surface-1 p-md sm:p-lg">
          <span className="inline-flex items-center gap-xs text-label-sm font-semibold uppercase tracking-wider text-accent-gold">
            <Icon name="person" size={16} /> Datos entre dispositivos
          </span>
          <h1 className="epic-heading mt-xs text-headline-lg text-text-primary">{accountPageTitle}</h1>
          <p className="mt-xs max-w-[42rem] text-body-sm leading-relaxed text-text-secondary">
            {accountIntro}
          </p>
        </section>}

        {!isCloudSync ? (
          <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg">
            <h2 className="text-title-md font-semibold text-text-primary">Modo local activo</h2>
            <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
              Esta instalación no tiene Supabase configurado. Tus campañas siguen guardadas en este navegador; configura las variables de Supabase para habilitar cuentas.
            </p>
          </section>
        ) : !accountReady && (syncStatus === 'error' || syncStatus === 'offline') ? (
          <section className="rounded-xl border border-outline/35 bg-surface-1 p-md text-body-sm text-text-secondary">
            <p role="alert">No pudimos preparar el acceso. Comprueba tu conexión y vuelve a intentarlo.</p>
            <button type="button" onClick={retrySync} className={`${actionClass} mt-sm`}>Reintentar acceso</button>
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

            <section className="rounded-xl border border-outline/35 bg-surface-1 p-md sm:p-lg" aria-labelledby="account-profile-heading">
              <div className="grid grid-cols-1 gap-md sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:items-center">
                <div className="flex min-w-0 items-center gap-sm">
                  <UserAvatar profile={accountProfile} />
                  <div className="min-w-0">
                    <span className="text-label-sm font-semibold uppercase tracking-wider text-accent-gold">Tu perfil</span>
                    <h2 id="account-profile-heading" className="mt-0.5 truncate text-title-md font-semibold text-text-primary">
                      {accountProfile?.display_name || 'Aventurero'}
                    </h2>
                    <p className="mt-0.5 text-label-sm text-text-secondary">
                      {accountUser?.app_metadata?.provider === 'google' || accountUser?.identities?.some((identity) => identity.provider === 'google')
                        ? 'Acceso con Google'
                        : 'Acceso con correo y contraseña'}
                    </p>
                  </div>
                </div>
                <form onSubmit={submitProfile} className="grid min-w-0 grid-cols-1 gap-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <label htmlFor="account-display-name" className="grid min-w-0 grid-cols-1 gap-xs text-label-sm text-text-secondary">
                    Nombre visible
                    <input
                      id="account-display-name"
                      className={`${inputClass} min-w-0`}
                      type="text"
                      autoComplete="nickname"
                      value={profileName}
                      maxLength={32}
                      onChange={(event) => {
                        setProfileName(event.target.value);
                        setProfileMessage('');
                        setProfileError('');
                      }}
                      disabled={accountProfileStatus !== 'ready' || profileBusy}
                      aria-describedby="account-display-name-help"
                    />
                  </label>
                  <button type="submit" disabled={accountProfileStatus !== 'ready' || profileBusy || profileName === accountProfile?.display_name} className="inline-flex min-h-12 items-center justify-center gap-xs rounded-md border border-accent-gold/45 bg-accent-gold/10 px-md text-label-sm font-semibold text-accent-gold hover:bg-accent-gold/15 disabled:cursor-not-allowed disabled:opacity-50">
                    <Icon name={profileBusy ? 'progress_activity' : 'save'} size={17} className={profileBusy ? 'motion-safe:animate-spin' : ''} />
                    {profileBusy ? 'Guardando…' : 'Guardar'}
                  </button>
                  <span id="account-display-name-help" className="text-label-sm text-text-muted sm:col-span-2">Este nombre se muestra en tus campañas. Máximo 32 caracteres.</span>
                </form>
              </div>
              <AvatarChoices
                profile={accountProfile}
                googlePhoto={getInitialProfile(accountUser).avatar_url}
                disabled={accountProfileStatus !== 'ready' || profileBusy || avatarBusy}
                onSelect={submitAvatar}
              />
              {accountProfileStatus === 'loading' && (
                <p className="mt-sm text-label-sm text-text-secondary" role="status">Cargando perfil…</p>
              )}
              {accountProfileError && (
                <p className="mt-sm rounded-lg border border-semantic-warning/35 bg-semantic-warning/10 p-sm text-label-sm leading-relaxed text-text-secondary" role="status">
                  {accountProfileError}
                </p>
              )}
              {profileError && <p className="mt-sm text-label-sm text-semantic-danger" role="alert">{profileError}</p>}
              {profileMessage && <p className="mt-sm text-label-sm text-semantic-hp" role="status" aria-live="polite">{profileMessage}</p>}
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
                  <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">Puedes crear una campaña compartida o unirte con el código de tu DM.</p>
                  <button type="button" onClick={() => navigate('/campanas')} className="mt-sm inline-flex min-h-11 items-center gap-xs rounded border border-outline/40 bg-surface-1 px-sm text-label-sm font-semibold text-text-primary hover:border-accent-gold/50 hover:text-accent-gold">
                    <Icon name="map" size={17} /> Abrir Campañas
                  </button>
                </div>
              )}
              {!!accountCampaigns.length && <button type="button" onClick={() => navigate('/campanas')}
                className="mt-sm inline-flex min-h-11 items-center gap-xs text-body-sm font-semibold text-accent-gold hover:underline">
                Gestionar campañas <Icon name="arrow_forward" size={16} />
              </button>}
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
          <section className="overflow-hidden rounded-2xl border border-outline/35 bg-surface-1 shadow-[0_24px_80px_rgba(0,0,0,0.25)]">
            <div className="grid lg:grid-cols-[0.92fr_1.08fr]">
              <aside className={`account-access-aside relative isolate flex min-h-64 flex-col justify-between gap-xl overflow-hidden border-b border-outline/20 p-md sm:p-lg lg:min-h-[34rem] lg:border-b-0 lg:border-r lg:p-xl ${mode === 'login' ? 'max-lg:sr-only' : ''}`}>
                <div className="relative z-10">
                  <span className="inline-flex items-center gap-xs rounded-full border border-accent-gold/25 bg-surface-1/70 px-sm py-xs text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">
                    <Icon name={isRecoveryRoute || mode === 'recover' ? 'lock_reset' : mode === 'login' ? 'login' : 'shield_lock'} size={16} />
                    {isRecoveryRoute || mode === 'recover' ? 'Recuperación segura' : mode === 'login' ? 'Acceso a la cuenta' : 'Continuidad de partida'}
                  </span>
                  <h1 className="epic-heading mt-lg max-w-[14ch] text-headline-lg leading-tight text-text-primary sm:text-display-lg-mobile lg:text-display-lg">
                    {authAsideTitle}
                  </h1>
                  <p className="mt-sm max-w-[36ch] text-body-sm leading-relaxed text-text-secondary">{authAsideCopy}</p>
                  {(mode === 'link' || mode === 'choose') && activeCampaign && (
                    <div className="mt-xl flex items-center gap-sm rounded-xl border border-accent-gold/25 bg-surface-1/75 p-sm">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-gold/10 text-accent-gold">
                        <Icon name="auto_stories" size={20} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-label-sm uppercase tracking-wider text-text-muted">Partida actual</span>
                        <span className="mt-0.5 block truncate text-body-sm font-semibold text-text-primary">{activeCampaign.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
                        {activeCampaign.isRemote ? 'Compartida' : 'Este dispositivo'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="account-access-details relative z-10 border-t border-outline/25 pt-md">
                  <p className="text-label-sm font-semibold uppercase tracking-[0.12em] text-text-muted">
                    {mode === 'login' ? 'Al entrar' : isRecoveryRoute || mode === 'recover' ? 'En este proceso' : 'Lo que queda a salvo'}
                  </p>
                  <ul className="mt-sm grid gap-sm">
                    {authAsidePoints.map(([icon, title, description]) => (
                      <li key={title} className="flex items-start gap-sm">
                        <Icon name={icon} size={18} className="mt-0.5 shrink-0 text-accent-gold" />
                        <span className="min-w-0">
                          <span className="block text-body-sm font-semibold text-text-primary">{title}</span>
                          <span className="mt-0.5 block text-label-sm leading-relaxed text-text-secondary">{description}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
              <div className="flex min-w-0 flex-col p-md sm:p-xl lg:justify-center lg:p-2xl">
            {isRecoveryRoute ? (
              <>
                <h2 className="epic-heading text-title-md text-accent-gold">Crea una contraseña nueva</h2>
                <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">Usa el enlace de recuperación que enviamos a tu correo. Tus campañas y permisos no cambian.</p>
                <div className="mt-md flex items-start gap-sm rounded-lg border border-outline/30 bg-surface-2 p-sm text-body-sm text-text-secondary">
                  <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-accent-gold" />
                  <p>La contraseña la verifica Supabase Auth; no se guarda en tus fichas ni en tus notas de campaña.</p>
                </div>
                <form onSubmit={submitAuth} className="mt-md grid gap-sm">
                  <PasswordField id="account-password" label="Contraseña nueva" autoComplete="new-password" minLength={8} hint="Usa al menos 8 caracteres." value={password} onChange={(event) => setPassword(event.target.value)} />
                  <PasswordField id="account-password-confirm" label="Repetir contraseña" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
                  {feedback}
                  <button className={actionClass} type="submit" disabled={busy || !accountUser || accountUser.is_anonymous}>
                    <Icon name={busy ? 'progress_activity' : 'key'} size={17} className={busy ? 'motion-safe:animate-spin' : ''} />
                    {busy ? 'Actualizando…' : 'Actualizar contraseña'}
                  </button>
                  {!accountUser && <p className="text-label-sm text-text-muted">Esperando la validación del enlace de recuperación…</p>}
                </form>
              </>
            ) : mode === 'choose' ? (
              <>
                {anonymous && (
                  <section className="mb-md rounded-lg border border-outline/30 bg-surface-2 p-sm" aria-labelledby="guest-profile-heading">
                    <div className="flex items-center gap-sm">
                      <UserAvatar profile={accountProfile} size={40} />
                      <div className="min-w-0">
                        <h2 id="guest-profile-heading" className="text-body-sm font-semibold text-text-primary">Tu nombre para esta partida</h2>
                        <p className="text-label-sm text-text-secondary">Opcional. Puedes cambiarlo cuando quieras.</p>
                      </div>
                    </div>
                    <form onSubmit={submitProfile} className="mt-sm grid gap-xs sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <label htmlFor="guest-display-name" className="grid min-w-0 gap-xs text-label-sm text-text-secondary">
                        Nombre visible
                        <input
                          id="guest-display-name"
                          className={inputClass}
                          type="text"
                          autoComplete="nickname"
                          value={profileName}
                          maxLength={32}
                          onChange={(event) => {
                            setProfileName(event.target.value);
                            setProfileMessage('');
                            setProfileError('');
                          }}
                          disabled={accountProfileStatus !== 'ready' || profileBusy}
                          aria-describedby="guest-display-name-help"
                        />
                      </label>
                      <button type="submit" disabled={accountProfileStatus !== 'ready' || profileBusy || profileName === accountProfile?.display_name} className="inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-outline/40 bg-surface-1 px-md text-label-sm font-semibold text-text-primary hover:border-accent-gold/50 hover:text-accent-gold disabled:cursor-not-allowed disabled:opacity-50">
                        <Icon name={profileBusy ? 'progress_activity' : 'save'} size={17} className={profileBusy ? 'motion-safe:animate-spin' : ''} />
                        {profileBusy ? 'Guardando…' : 'Guardar nombre'}
                      </button>
                      <span id="guest-display-name-help" className="text-label-sm text-text-muted sm:col-span-2">No necesitas una cuenta para seguir jugando.</span>
                    </form>
                    <AvatarChoices
                      profile={accountProfile}
                      googlePhoto={getInitialProfile(accountUser).avatar_url}
                      disabled={accountProfileStatus !== 'ready' || profileBusy || avatarBusy}
                      onSelect={submitAvatar}
                    />
                    {accountProfileStatus === 'loading' && <p className="mt-xs text-label-sm text-text-secondary" role="status">Preparando perfil…</p>}
                    {accountProfileError && <p className="mt-xs text-label-sm leading-relaxed text-semantic-warning" role="status">{accountProfileError}</p>}
                    {profileError && <p className="mt-xs text-label-sm text-semantic-danger" role="alert">{profileError}</p>}
                    {profileMessage && <p className="mt-xs text-label-sm text-semantic-hp" role="status" aria-live="polite">{profileMessage}</p>}
                  </section>
                )}
                <h2 className="epic-heading text-title-md text-accent-gold">Elige cómo quieres continuar</h2>
                <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">Son dos recorridos distintos. Puedes guardar esta partida en una cuenta o entrar a una que ya tienes.</p>
                <div className="mt-md grid gap-sm sm:grid-cols-2">
                  <article className="flex flex-col gap-sm rounded-lg border border-accent-gold/35 bg-surface-2 p-md">
                    <div className="flex items-center gap-xs text-accent-gold">
                      <Icon name="save" size={19} />
                      <h3 className="text-body-sm font-semibold text-text-primary">Crear cuenta</h3>
                    </div>
                    <p className="flex-1 text-body-sm leading-relaxed text-text-secondary">Conserva las campañas y fichas de esta sesión invitada para abrirlas en otros dispositivos.</p>
                    <button type="button" onClick={() => openAccessFlow('link')} className={`${actionClass} w-full`}>
                      Crear cuenta y guardar partida
                    </button>
                  </article>
                  <article className="flex flex-col gap-sm rounded-lg border border-outline/30 bg-surface-2 p-md">
                    <div className="flex items-center gap-xs text-text-secondary">
                      <Icon name="login" size={19} />
                      <h3 className="text-body-sm font-semibold text-text-primary">Ya tengo cuenta</h3>
                    </div>
                    <p className="flex-1 text-body-sm leading-relaxed text-text-secondary">Inicia sesión para recuperar las campañas vinculadas a tu cuenta.</p>
                    <button type="button" onClick={() => openAccessFlow('login')} className="inline-flex min-h-12 w-full items-center justify-center gap-xs rounded-md border border-outline/40 bg-surface-1 px-md text-label-lg font-semibold text-text-primary transition-colors hover:border-accent-gold/50 hover:text-accent-gold">
                      Iniciar sesión
                    </button>
                  </article>
                </div>
                <button type="button" onClick={() => navigate('/')} className="mt-md inline-flex min-h-11 items-center gap-xs text-body-sm text-text-secondary underline-offset-2 hover:text-accent-gold hover:underline">
                  <Icon name="arrow_back" size={17} /> Seguir como invitado
                </button>
              </>
            ) : (
              <>
                <h2 className="account-form-title epic-heading text-title-md text-accent-gold">
                  {mode === 'link' ? 'Guardar esta partida en una cuenta' : mode === 'login' ? 'Accede a tus campañas' : 'Recuperar contraseña'}
                </h2>
                <p className={`mt-xs text-body-sm leading-relaxed text-text-secondary ${mode === 'login' ? 'max-lg:hidden' : ''}`}>
                  {mode === 'link'
                    ? 'Conservas el acceso a las campañas compartidas. Después podrás elegir qué campañas locales transferir.'
                    : mode === 'login'
                      ? 'Entra con la cuenta que usas para jugar.'
                      : 'Escribe el correo de tu cuenta. Si está registrada, te enviaremos un enlace para restablecer la contraseña.'}
                </p>
                <div className={`mt-md flex items-start gap-sm rounded-lg border border-outline/30 bg-surface-2 p-sm text-body-sm leading-relaxed text-text-secondary ${mode === 'login' ? 'max-lg:order-last' : ''}`} role="note">
                  <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-accent-gold" />
                  <p>
                    {mode === 'link'
                      ? 'Tu rol de DM o jugador se mantiene en cada campaña.'
                      : mode === 'login'
                        ? 'Cada campaña conserva tu rol de DM o jugador.'
                        : 'Por seguridad, el mensaje no confirma si ese correo está registrado.'}
                  </p>
                </div>
                {showGoogle && (mode === 'link' || mode === 'login') && (
                  <div className="account-google mt-md">
                    <button
                      type="button"
                      disabled={busy || googleBusy}
                      onClick={() => submitGoogle()}
                      aria-busy={googleBusy}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-sm rounded-md border border-white/20 bg-[#f8f9fa] px-md text-label-lg font-semibold text-[#202124] shadow-sm transition-[background-color,transform] hover:bg-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold/70"
                    >
                      {googleBusy
                        ? <Icon name="progress_activity" size={18} className="motion-safe:animate-spin" />
                        : <FcGoogle aria-hidden="true" size={20} className="shrink-0" />}
                      {googleBusy ? 'Conectando con Google…' : 'Continuar con Google'}
                    </button>
                    <p className="mt-xs text-center text-label-sm text-text-muted">
                      {mode === 'link'
                        ? 'Usa una cuenta de Google que aún no hayas vinculado a Death & Plays.'
                        : 'Google puede crear una cuenta en tu primer acceso.'}
                    </p>
                    <div className="my-md flex items-center gap-sm text-label-sm text-text-muted" aria-hidden="true">
                      <span className="h-px flex-1 bg-outline/25" />
                      <span>o usa tu correo</span>
                      <span className="h-px flex-1 bg-outline/25" />
                    </div>
                  </div>
                )}
                <form onSubmit={submitAuth} className="mt-md grid gap-sm">
                  <label className="grid gap-xs text-label-sm text-text-secondary" htmlFor="account-email">
                    Correo
                    <input id="account-email" className={inputClass} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                  </label>
                  {mode !== 'recover' && (
                    <PasswordField
                      id="account-password"
                      label={mode === 'link' ? 'Contraseña nueva' : 'Contraseña'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      minLength={mode === 'link' ? 8 : undefined}
                      hint={mode === 'link' ? 'Usa al menos 8 caracteres.' : undefined}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  )}
                  {mode === 'link' && (
                    <PasswordField
                      id="account-password-confirm"
                      label="Repetir contraseña"
                      autoComplete="new-password"
                      minLength={8}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                    />
                  )}
                  {feedback}
                  <button className={`${actionClass} w-full`} type="submit" disabled={busy || googleBusy}>
                    <Icon name={busy ? 'progress_activity' : mode === 'link' ? 'save' : mode === 'login' ? 'login' : 'mail'} size={17} className={busy ? 'motion-safe:animate-spin' : ''} />
                    {busy ? 'Procesando…' : mode === 'link' ? 'Crear cuenta y conservar partida' : mode === 'login' ? 'Iniciar sesión' : 'Enviar enlace de recuperación'}
                  </button>
                </form>
                <div className="mt-md flex flex-col gap-xs border-t border-outline/25 pt-sm text-body-sm text-text-secondary sm:flex-row sm:items-center sm:justify-between">
                  {mode === 'link' ? (
                    <>
                      <span>¿Ya tienes una cuenta?</span>
                      <button type="button" onClick={() => openAccessFlow('login')} className="min-h-11 self-start font-semibold text-accent-gold hover:underline sm:self-auto">Iniciar sesión</button>
                    </>
                  ) : mode === 'login' ? (
                    <>
                      <button type="button" onClick={() => { setMode('recover'); resetFeedback(); }} className="min-h-11 self-start font-semibold text-text-secondary hover:text-accent-gold">Olvidé mi contraseña</button>
                      {anonymous && <button type="button" onClick={() => openAccessFlow('link')} className="min-h-11 self-start font-semibold text-accent-gold hover:underline sm:self-auto">Crear cuenta y guardar esta partida</button>}
                    </>
                  ) : (
                    <button type="button" onClick={() => { setMode('login'); resetFeedback(); }} className="min-h-11 self-start font-semibold text-accent-gold hover:underline">Volver a iniciar sesión</button>
                  )}
                </div>
              </>
            )}
              </div>
            </div>
          </section>
        )}

        {(!isAuthScreen || mode === 'choose') && feedback}
      </main>
      {switchWarning && anonymous && <ConfirmDialog
        open
        title="¿Entrar con otra cuenta?"
        message={<>
          {switchWarning.count === 1 ? 'Tienes una campaña compartida' : `Tienes ${switchWarning.count} campañas compartidas`} como invitado.
          {' '}Si continúas, podrías perder el acceso. Las campañas no se borran ni se transfieren. Las locales siguen en este dispositivo.
          {switchWarning.pending && <strong className="mt-sm block text-accent-gold">Hay cambios sin sincronizar que podrías perder.</strong>}
          <span className="mt-sm block">{switchWarning.owner
            ? 'Para conservar el control como DM, cancela y vincula la sesión desde Crear cuenta o descarga un respaldo en Campañas.'
            : 'Puedes cancelar y vincular esta sesión desde Crear cuenta o pedir al DM otra invitación después.'}</span>
        </>}
        confirmLabel="Entrar de todas formas"
        variant="warning"
        onCancel={() => setSwitchWarning(null)}
        onConfirm={() => {
          setSwitchWarning(null);
          if (switchWarning.provider === 'google') submitGoogle(switchWarning.key);
          else submitAuth(null, switchWarning.key);
        }}
      />}
    </>
  );
}
