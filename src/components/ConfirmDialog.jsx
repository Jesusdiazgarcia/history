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

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    cancelRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center p-lg bg-canvas/80 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-enter bg-surface-1 border-ornate rounded-lg p-lg w-full max-w-[26rem] flex flex-col gap-md shadow-2xl"
      >
        <div className="flex items-start gap-md">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
            variant === 'danger' ? 'bg-semantic-danger/15 text-semantic-danger' : 'bg-semantic-info/15 text-semantic-info'
          }`}>
            {variant === 'danger' ? (
              <Icon name="delete_forever" size={22} />
            ) : (
              <Icon name="upload_file" size={22} />
            )}
          </div>
          <div className="min-w-0">
            <h2 id="confirm-title" className="epic-heading text-title-md text-text-primary">
              {title}
            </h2>
            <p className="text-body-sm text-text-secondary mt-xs">{message}</p>
          </div>
        </div>
        <div className="flex gap-sm justify-end">
          <button
            ref={cancelRef}
            onClick={onCancel}
            className="px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-text-primary text-label-lg"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={`px-md py-sm rounded font-semibold text-label-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${
              variant === 'danger'
                ? 'bg-semantic-danger text-on-semantic-danger hover:brightness-110'
                : 'bg-semantic-info text-on-semantic-info hover:brightness-110'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
