import { useEffect, useRef } from 'react';

export default function PromptDialog({
  open,
  title,
  label,
  value,
  onChange,
  onConfirm,
  onCancel,
  confirmLabel = 'Aceptar',
  placeholder,
  error,
  multiline = false,
  inputMode,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const submit = (event) => {
    event.preventDefault();
    onConfirm();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-dialog-title"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel();
        }}
        className="w-full max-w-[28rem] rounded-xl border border-accent-gold/45 bg-surface-1 p-lg shadow-2xl"
      >
        <h2 id="prompt-dialog-title" className="epic-heading text-title-md text-text-primary">
          {title}
        </h2>
        <label className="mt-sm flex flex-col gap-xs text-label-sm text-text-secondary">
          {label}
          {multiline ? (
            <textarea
              ref={inputRef}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              placeholder={placeholder}
              rows={4}
              className="rounded-lg border-subtle bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
            />
          ) : (
            <input
              ref={inputRef}
              value={value}
              inputMode={inputMode}
              autoComplete="off"
              spellCheck="false"
              onChange={(event) => onChange(event.target.value)}
              placeholder={placeholder}
              className="min-h-11 rounded-lg border-subtle bg-surface-2 px-sm text-body-md text-text-primary"
            />
          )}
        </label>
        {error && (
          <p role="alert" className="mt-xs text-label-sm text-semantic-danger">
            {error}
          </p>
        )}
        <div className="mt-md grid grid-cols-2 gap-sm">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-lg bg-surface-2 px-md text-body-sm text-text-primary hover:bg-surface-hover"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold hover:brightness-110"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
