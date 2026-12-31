import { useEffect, useRef } from 'react';
import Icon from './Icon';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Eliminar',
  confirmDisabled = false,
  onConfirm,
  onCancel,
  variant = 'danger',
}) {
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);
  const warning = variant === 'warning';

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Tab') {
        e.preventDefault();
        const next = document.activeElement === cancelRef.current && !confirmDisabled ? confirmRef : cancelRef;
        next.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    if (!cancelRef.current?.parentElement.contains(document.activeElement)) cancelRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel, confirmDisabled]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-sm bg-canvas/80 backdrop-blur-md sm:p-lg"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-enter max-h-[calc(100dvh-2rem)] w-full max-w-[26rem] overflow-y-auto bg-surface-1 border-ornate rounded-lg p-md sm:p-lg flex flex-col gap-md shadow-2xl"
      >
        <div className="flex items-start gap-md">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
            variant === 'danger' ? 'bg-semantic-danger/15 text-semantic-danger' : warning ? 'bg-accent-gold/15 text-accent-gold' : 'bg-semantic-info/15 text-semantic-info'
          }`}>
            {variant === 'danger' ? (
              <Icon name="delete_forever" size={22} />
            ) : (
              <Icon name={warning ? 'warning' : 'upload_file'} size={22} />
            )}
          </div>
          <div className="min-w-0">
            <h2 id="confirm-title" className="epic-heading text-title-md text-text-primary">
              {title}
            </h2>
            <p className="text-body-sm text-text-secondary mt-xs">{message}</p>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-sm justify-end sm:flex-row">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded bg-surface-2 px-md text-label-lg text-text-secondary hover:text-text-primary"
          >
            Cancelar
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={`min-h-11 rounded px-md font-semibold text-label-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${
              variant === 'danger'
                ? 'bg-semantic-danger text-on-semantic-danger hover:brightness-110'
                : warning ? 'bg-accent-gold text-on-accent-gold' : 'bg-semantic-info text-on-semantic-info hover:brightness-110'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
