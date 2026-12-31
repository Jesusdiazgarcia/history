import { useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { encodeCharacterCode } from '../utils/importCharacter';

export default function CharacterShareDialog({ character, onClose, onDownload, toast }) {
  const [status, setStatus] = useState('');
  const codeRef = useRef(null);
  const code = useMemo(() => (character ? encodeCharacterCode(character) : ''), [character]);
  if (!character) return null;

  const copyCode = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
      await navigator.clipboard.writeText(code);
      setStatus('Código copiado. Ya puedes enviárselo a la persona invitada.');
      toast('Código de personaje copiado.', 'heal');
    } catch {
      codeRef.current?.focus();
      codeRef.current?.select();
      setStatus('Seleccionamos el código. Cópialo y envíalo a la persona invitada.');
    }
  };

  const shareCharacter = async () => {
    try {
      const title = `Ficha de ${character.name}`;
      const safeName = character.name.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'personaje';
      const file = typeof File === 'function'
        ? new File([JSON.stringify(character, null, 2)], `death-and-plays-${safeName}.json`, { type: 'application/json' })
        : null;
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title, files: [file] });
      } else {
        await navigator.share({ title, text: code });
      }
      setStatus('Ficha compartida. La otra persona puede importar el archivo o pegar el código en Personajes.');
    } catch (error) {
      if (error?.name !== 'AbortError') setStatus('No se pudo abrir el menú para compartir. Copia el código o descarga la ficha.');
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-canvas/80 p-sm backdrop-blur-sm sm:p-lg"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="character-share-title"
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
        className="modal-enter flex max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] flex-col gap-md overflow-y-auto rounded-xl border border-accent-gold/45 bg-surface-1 p-md shadow-2xl sm:p-lg">
        <div className="flex items-start gap-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-accent-gold/35 bg-accent-gold/10 text-accent-gold"><Icon name="share" size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="character-share-title" className="epic-heading text-title-lg text-accent-gold">Compartir ficha</h2>
            <p className="mt-1 text-label-sm text-text-secondary">{character.name} · {character.classLine || `Nivel ${character.level}`}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar compartir ficha" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border-subtle bg-surface-2 text-text-secondary hover:text-text-primary"><Icon name="close" size={18} /></button>
        </div>
        <p className="text-body-sm text-text-secondary">El código incluye la ficha completa, con historia, equipo, conjuros, notas y retrato. Compártelo solo con quien deba recibir esos datos.</p>
        <label htmlFor="character-share-code" className="text-label-sm font-semibold text-text-primary">Código del personaje</label>
        <textarea id="character-share-code" ref={codeRef} readOnly value={code} rows={5} onFocus={(event) => event.currentTarget.select()}
          className="min-h-28 w-full resize-y break-all rounded-lg border-subtle bg-surface-2 p-sm font-mono text-label-sm text-text-primary" />
        {status && <p role="status" className="text-label-sm text-text-secondary">{status}</p>}
        <div className="flex flex-col-reverse gap-xs sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="min-h-11 rounded px-md text-label-sm text-text-secondary hover:text-text-primary">Cerrar</button>
          <button type="button" onClick={onDownload} className="inline-flex min-h-11 items-center justify-center gap-xs rounded border-subtle bg-surface-2 px-md text-label-sm font-semibold text-text-primary hover:text-accent-gold"><Icon name="download" size={17} /> Descargar ficha</button>
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && <button type="button" onClick={shareCharacter} className="inline-flex min-h-11 items-center justify-center gap-xs rounded border-subtle bg-surface-2 px-md text-label-sm font-semibold text-text-primary hover:text-accent-gold"><Icon name="share" size={17} /> Compartir…</button>}
          <button type="button" onClick={copyCode} className="inline-flex min-h-11 items-center justify-center gap-xs rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold hover:brightness-110"><Icon name="content_copy" size={17} /> Copiar código</button>
        </div>
      </section>
    </div>
  );
}
