import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { parsePhysicalDiceResults } from '../utils/diceRoll';

const delay = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export default function DiceRollDialog({ request, onComplete }) {
  const [mode, setMode] = useState('choose');
  const [physicalValues, setPhysicalValues] = useState('');
  const [faces, setFaces] = useState([]);
  const [error, setError] = useState('');
  const physicalInputRef = useRef(null);

  useEffect(() => {
    if (!request || mode !== 'physical') return undefined;
    physicalInputRef.current?.focus();
    return undefined;
  }, [mode, request]);

  useEffect(() => {
    if (!request) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && mode !== 'rolling') onComplete(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onComplete, request]);

  if (!request) return null;

  const rollVirtually = async () => {
    const results = request.dice.map((sides) => Math.floor(Math.random() * sides) + 1);
    setFaces(results);
    setMode('rolling');
    await delay(1100);
    onComplete({ rolls: results, manual: false });
  };

  const previewPhysical = (event) => {
    event.preventDefault();
    const values = parsePhysicalDiceResults(physicalValues, request.dice);
    if (!values) {
      setError(`Introduce ${request.dice.length} resultado${request.dice.length === 1 ? '' : 's'} válido${request.dice.length === 1 ? '' : 's'} en el orden indicado.`);
      return;
    }
    setFaces(values);
    setError('');
    setMode('confirm');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-sm backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dice-roll-title"
        className="modal-enter w-full max-w-[28rem] rounded-xl border border-accent-gold/45 bg-surface-1 p-lg shadow-2xl"
      >
        <div className="flex items-start justify-between gap-sm">
          <div>
            <p className="text-label-sm uppercase tracking-widest text-accent-gold">Tirada</p>
            <h2 id="dice-roll-title" className="mt-xs text-title-lg font-bold text-text-primary">
              {request.title || 'Tirada de dados'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cancelar tirada"
            onClick={() => onComplete(null)}
            disabled={mode === 'rolling'}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:bg-surface-2 disabled:opacity-50"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div
          className="my-lg flex max-h-40 flex-wrap items-center justify-center gap-sm overflow-y-auto"
          aria-live="polite"
          aria-label={faces.length ? `Resultados: ${faces.join(', ')}` : 'Dados listos para tirar'}
        >
          {(faces.length ? faces : request.dice.map(() => null)).map((face, index) => (
            <div
              key={`${request.id}-${index}`}
              className={`dice-facet flex h-24 w-24 flex-col items-center justify-center text-accent-gold ${mode === 'rolling' ? 'dice-roll' : ''}`}
            >
              <span className="text-stat-xl font-black tabular-nums">{face ?? '?'}</span>
              <span className="text-label-sm font-bold">d{request.dice[index]}</span>
            </div>
          ))}
        </div>

        {mode === 'choose' && (
          <div className="grid gap-sm sm:grid-cols-2">
            <button
              type="button"
              onClick={rollVirtually}
              className="min-h-12 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold hover:brightness-110"
            >
              Tirar dados
            </button>
            <button
              type="button"
              onClick={() => setMode('physical')}
              className="min-h-12 rounded-lg border border-accent-gold/45 bg-surface-2 px-md font-semibold text-accent-gold hover:bg-surface-hover"
            >
              Usar dados físicos
            </button>
          </div>
        )}

        {mode === 'physical' && (
          <form onSubmit={previewPhysical} className="flex flex-col gap-sm">
            <label htmlFor="physical-dice-values" className="text-body-sm text-text-secondary">
              Introduce los resultados en orden, separados por comas
            </label>
            <input
              ref={physicalInputRef}
              id="physical-dice-values"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={physicalValues}
              onChange={(event) => setPhysicalValues(event.target.value)}
              placeholder={request.dice.map((sides) => `1–${sides}`).join(', ')}
              className="min-h-12 rounded-lg border-subtle bg-surface-2 px-md text-body-md text-text-primary"
              aria-describedby={error ? 'physical-dice-error' : 'physical-dice-help'}
            />
            <p id="physical-dice-help" className="text-label-sm text-text-muted">
              {request.dice.map((sides, index) => `d${sides}${index < request.dice.length - 1 ? ' · ' : ''}`).join('')}
            </p>
            {error && <p id="physical-dice-error" role="alert" className="text-label-sm text-semantic-danger">{error}</p>}
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() => { setError(''); setMode('choose'); }}
                className="min-h-11 rounded-lg bg-surface-2 px-md text-body-sm text-text-primary"
              >
                Volver
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold"
              >
                Revisar resultado
              </button>
            </div>
          </form>
        )}

        {mode === 'confirm' && (
          <div className="flex flex-col gap-sm">
            <p className="text-center text-body-sm text-text-secondary">
              Resultado físico: <strong className="text-text-primary">{faces.join(', ')}</strong>. No se añadirá al registro de tiradas.
            </p>
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                onClick={() => { setFaces([]); setError(''); setMode('physical'); }}
                className="min-h-11 rounded-lg bg-surface-2 px-md text-body-sm text-text-primary"
              >
                Corregir
              </button>
              <button
                type="button"
                onClick={() => onComplete({ rolls: faces, manual: true })}
                className="min-h-11 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold"
              >
                Usar resultado
              </button>
            </div>
          </div>
        )}

        {mode === 'rolling' && (
          <p className="text-center text-body-sm text-text-secondary">Los dados ruedan…</p>
        )}
      </section>
    </div>
  );
}
