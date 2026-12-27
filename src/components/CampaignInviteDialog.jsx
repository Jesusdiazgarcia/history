import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../lib/supabase';
import { extractInviteCode } from '../utils/inviteLinks';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

export default function CampaignInviteDialog({
  open,
  mode,
  campaignName = '',
  inviteCode = '',
  inviteUrl = '',
  copyFailed = false,
  isJoining = false,
  errorMessage = '',
  onInviteCodeChange,
  onJoin,
  onCopyLink,
  onShare,
  onLogin,
  onClose,
}) {
  const dialogRef = useRef(null);
  const [preview,setPreview] = useState(null);
  const code = extractInviteCode(inviteCode,window.location.origin).toLowerCase();
  useEffect(()=>{
    if (!open || !supabase || !/^[a-f0-9]{32}$/.test(code)) return;
    let current=true;
    supabase.rpc('preview_campaign_invite',{code}).then(({data})=>{
      if (current) setPreview({code,name:data});
    });
    return ()=>{current=false;};
  },[open,code]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  const isShareMode = mode === 'share';
  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = dialogRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled)');
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-canvas/85 p-sm backdrop-blur-md sm:p-lg">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-invite-title"
        aria-describedby={
          !isShareMode && errorMessage
            ? 'campaign-invite-description campaign-invite-error'
            : 'campaign-invite-description'
        }
        onKeyDown={handleKeyDown}
        className="modal-enter max-h-[calc(100dvh-2rem)] w-full max-w-[30rem] overflow-y-auto rounded-xl border border-accent-gold/40 bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start gap-md">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-accent-gold/30 bg-accent-gold/10 text-accent-gold">
            <Icon name={isShareMode ? 'link' : 'group_add'} size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-label-lg font-semibold uppercase tracking-wide text-accent-gold">
              Campaña compartida
            </p>
            <h2 id="campaign-invite-title" className="mt-xs font-display text-title-lg text-text-primary">
              {isShareMode ? 'Invitación lista' : 'Únete a la campaña'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-outline/40 bg-surface-2 text-text-secondary hover:text-text-primary"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <p id="campaign-invite-description" className="mt-md text-body-sm leading-relaxed text-text-secondary">
          {isShareMode
            ? `Envía este enlace para invitar a tu grupo${campaignName ? ` a «${campaignName}»` : ''}.`
            : 'Pega el enlace o el código que te compartió quien dirige la partida.'}
        </p>

        {isShareMode ? (
          <div className="mt-md">
            <QRCodeSVG value={inviteUrl} title="Escanea para unirte a la campaña" size={180} marginSize={4} className="mx-auto mb-md h-auto max-w-full rounded" />
            <label htmlFor="campaign-invite-url" className="text-body-sm font-semibold text-text-primary">
              Enlace de invitación
            </label>
            <input
              ref={inputRef}
              id="campaign-invite-url"
              type="url"
              readOnly
              value={inviteUrl}
              onFocus={(event) => event.currentTarget.select()}
              onClick={(event) => event.currentTarget.select()}
              className="mt-xs min-h-12 w-full rounded-lg border border-outline/50 bg-surface-2 px-sm text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
            />
            {copyFailed && (
              <p className="mt-xs text-body-sm text-semantic-warning">
                No se pudo copiar automáticamente. Toca el enlace, selecciónalo y elige «Copiar».
              </p>
            )}
            <div className="mt-md flex flex-col-reverse gap-xs sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
              >
                Cerrar
              </button>
              {onShare && <button type="button" className="min-h-11 px-sm text-body-sm text-accent-gold" onClick={onShare}>Compartir</button>}
              <button
                type="button"
                onClick={onCopyLink}
                className="inline-flex min-h-11 items-center justify-center gap-xs rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110"
              >
                <Icon name="content_copy" size={18} />
                Copiar enlace
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={onJoin} className="mt-md">
            <label htmlFor="campaign-invite-code" className="text-body-sm font-semibold text-text-primary">
              Enlace o código de invitación
            </label>
            <input
              ref={inputRef}
              id="campaign-invite-code"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck="false"
              value={inviteCode}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? 'campaign-invite-help campaign-invite-error' : 'campaign-invite-help'}
              onChange={(event) => onInviteCodeChange(event.target.value)}
              placeholder="Pega aquí el enlace o el código"
              className="mt-xs min-h-12 w-full rounded-lg border border-outline/50 bg-surface-2 px-sm text-body-sm text-text-primary placeholder:text-text-muted focus:border-accent-gold focus:outline-none"
            />
            <p id="campaign-invite-help" className="mt-xs text-label-lg leading-relaxed text-text-muted">
              Al unirte, esta campaña aparecerá en el selector de arriba.
            </p>
            {preview?.code === code && preview.name && <p role="status" className="mt-sm break-words font-semibold text-accent-gold">{preview.name}</p>}
            {onLogin && code && <button type="button" onClick={onLogin} disabled={isJoining} className="min-h-11 text-body-sm font-semibold text-accent-gold">Iniciar sesión antes de unirme</button>}
            {errorMessage && (
              <p id="campaign-invite-error" role="alert" className="mt-xs text-body-sm text-semantic-danger">
                {errorMessage}
              </p>
            )}
            <div className="mt-md flex flex-col-reverse gap-xs sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded px-md text-body-sm font-semibold text-text-secondary hover:text-text-primary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!inviteCode.trim() || isJoining}
                className="inline-flex min-h-11 items-center justify-center gap-xs rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name={isJoining ? 'progress_activity' : 'login'} size={18} />
                {isJoining ? 'Conectando…' : onLogin ? 'Unirme como invitado' : 'Unirme a la campaña'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>,
    document.body,
  );
}
