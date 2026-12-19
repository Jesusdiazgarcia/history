import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { parsePhysicalDiceResults } from '../utils/diceRoll';
import DiceAppearance, { DicePreview } from './DiceAppearance';
import { dieColor, readDiceStyle, saveDiceStyle } from '../utils/diceStyle';
import { startDiceTrail } from '../utils/diceTrail';

function supportsWebGL() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  if (!context) return false;
  context.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}

export default function DiceRollDialog({ request, onComplete, effects }) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const [style, setStyle] = useState(readDiceStyle);
  const trail = useRef(null);
  const stopTrail = useRef(null);
  const changeStyle = next => {
    setStyle(next);
    saveDiceStyle(next);
  };
  const [engineLoading, setEngineLoading] = useState(false);
  const [engineError, setEngineError] = useState('');
  const diceBoxRef = useRef(null);
  const enginePromiseRef = useRef(null);

  useLayoutEffect(() => {
    if (!request) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    const initial = dialog.querySelector('[data-dice-initial]:not(:disabled)');
    if (initial) initial.focus();
    return () => dialog.close();
  }, [request]);

  // La cruz, Escape y el gesto de volver comparten el mismo bloqueo.
  const cancel = event => {
    event.preventDefault();
    cancelRef.current?.click();
  };

  // Escape se intercepta antes de que el navegador cierre el diálogo.
  useEffect(() => {
    if (!request) return undefined;
    const blockEscape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      cancelRef.current?.click();
    };
    window.addEventListener('keydown', blockEscape, true);
    return () => window.removeEventListener('keydown', blockEscape, true);
  }, [request]);

  // Dice Box mide el canvas en cada resize, incluso entre tiradas. Mantener
  // sus dimensiones evita enviar una relación 0/0 al motor de físicas.
  useEffect(() => {
    if (!request) diceBoxRef.current?.clear();
  }, [request]);

  useEffect(() => () => {
    stopTrail.current?.();
    diceBoxRef.current?.hide();
  }, []);

  const getDiceBox = async () => {
    if (diceBoxRef.current) return diceBoxRef.current;
    if (enginePromiseRef.current) return enginePromiseRef.current;
    if (!supportsWebGL()) {
      const error = new Error('WebGL no está disponible en este navegador.');
      setEngineError('Los dados 3D no están disponibles en este navegador. Puedes introducir los resultados de dados físicos.');
      throw error;
    }

    setEngineLoading(true);
    setEngineError('');
    const initialization = (async () => {
      const { default: DiceBox } = await import('@3d-dice/dice-box');
      const diceBox = new DiceBox({
        assetPath: '/assets/',
        container: '#dice-box-stage',
        id: 'dice-box-canvas',
        theme: 'default',
        offscreen: false,
        scale: 9,
        gravity: 0.9,
        friction: 0.85,
        restitution: 0.1,
        angularDamping: 0.35,
        linearDamping: 0.35,
        spinForce: 5,
        throwForce: 4.5,
        startingHeight: 7,
        delay: 80,
        settleTimeout: 3500,
        enableShadows: true,
        shadowTransparency: 0.55,
      });
      diceBoxRef.current = diceBox;
      await diceBox.init();
      return diceBox;
    })();

    enginePromiseRef.current = initialization;
    try {
      const diceBox = await initialization;
      return diceBox;
    } catch (error) {
      enginePromiseRef.current = null;
      diceBoxRef.current?.clear();
      diceBoxRef.current?.canvas?.remove();
      diceBoxRef.current = null;
      setEngineError('No se pudieron iniciar los dados 3D. Vuelve a intentarlo o introduce resultados de dados físicos.');
      console.error('Dice Box initialization failed:', error);
      throw error;
    } finally {
      setEngineLoading(false);
    }
  };

  const rollVirtualDice = async (dice) => {
    try {
      const diceBox = await getDiceBox();
      const { material, trails } = style;
      const theme = await diceBox.loadTheme(material.id);
      if (effects && trails && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        stopTrail.current = startDiceTrail(diceBox.canvas, trail.current, material.light);
      }
      const rolledDice = await diceBox.roll(dice.map(sides => ({
        sides,
        qty: 1,
        theme: theme ? material.id : 'default',
        themeColor: dieColor(material, sides),
      })));
      const results = rolledDice.map((roll) => roll.value);
      if (
        results.length !== dice.length
        || results.some((value, index) => !Number.isInteger(value) || value < 1 || value > dice[index])
      ) {
        throw new Error('Dice Box returned an invalid result set.');
      }
      setEngineError('');
      return results;
    } catch (error) {
      setEngineError('No se pudo completar la tirada 3D. Vuelve a intentarlo o introduce resultados de dados físicos.');
      console.error('Dice Box roll failed:', error);
      throw error;
    } finally {
      stopTrail.current?.();
      stopTrail.current = null;
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="dice-overlay"
      aria-labelledby="dice-roll-title"
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') cancel(event);
      }}
      aria-hidden={!request}
      inert={!request}
    >
      <section
        className={`${request ? 'modal-enter ' : ''}dice-dialog relative z-10 max-h-[calc(100dvh-1rem)] w-full max-w-[34rem] overflow-y-auto rounded-xl border border-accent-gold/45 bg-surface-1 p-lg shadow-2xl`}
      >
        <div className="dice-viewport" aria-hidden="true">
          <div className="dice-box-stage dice-stage" style={{ '--aura': style.material.light }}>
            <div id="dice-box-stage" />
            <canvas ref={trail} className="magic-trail" />
            {request && <DicePreview material={style.material} sides={request.dice[0]} />}
            {engineLoading && <span className="dice-box-stage-hint">Preparando los dados…</span>}
          </div>
        </div>
        {request && (
          <DiceRollDialogContent
            key={request.id}
            cancelRef={cancelRef}
            request={request}
            engineError={engineError}
            effects={effects}
            style={style}
            changeStyle={changeStyle}
            onVirtualRoll={rollVirtualDice}
            onComplete={onComplete}
          />
        )}
      </section>
    </dialog>
  );
}

function DiceRollDialogContent({ request, cancelRef, engineError, effects, style, changeStyle, onVirtualRoll, onComplete }) {
  const [mode, setMode] = useState('choose');
  const [physicalValues, setPhysicalValues] = useState('');
  const [faces, setFaces] = useState([]);
  const [error, setError] = useState('');
  const physicalInputRef = useRef(null);

  useEffect(() => {
    if (mode === 'physical') physicalInputRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (mode !== 'reveal') return;
    const animate = effects && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => onComplete({ rolls: faces, manual: false }), animate ? 1000 : 0);
    return () => clearTimeout(timer);
  }, [effects, faces, mode, onComplete]);

  const rollVirtually = async () => {
    setMode('rolling');
    try {
      const results = await onVirtualRoll(request.dice);
      setFaces(results);
      setMode('reveal');
    } catch {
      setMode('choose');
    }
  };

  const rollQuick = () => {
    const results = request.dice.map((sides) => 1 + Math.floor(Math.random() * sides));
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
    <>
      <div data-dice-step={mode} className="flex items-start justify-between gap-sm">
        <div>
          <p className="text-label-sm uppercase tracking-widest text-accent-gold">Tirada</p>
          <h2 id="dice-roll-title" className="mt-xs text-title-lg font-bold text-text-primary">
            {request.title || 'Tirada de dados'}
          </h2>
        </div>
        <button
          ref={cancelRef}
          type="button"
          aria-label="Cancelar tirada"
          onClick={() => onComplete(null)}
          disabled={mode === 'rolling' || mode === 'reveal'}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:bg-surface-2 disabled:opacity-50"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <p className="mt-sm text-center text-label-sm text-text-muted" aria-live="polite">
        {mode === 'rolling' && 'Los dados ruedan…'}
        {mode === 'reveal' && `Resultado: ${faces.join(', ')}`}
        {mode !== 'rolling' && mode !== 'reveal' && request.dice.map((sides) => `d${sides}`).join(' · ')}
      </p>

      {mode === 'choose' && <DiceAppearance style={style} sides={request.dice[0]} onChange={changeStyle} effects={effects} />}
      {mode === 'choose' && (
        <>
          {engineError && (
            <p role="alert" className="mb-sm text-center text-label-sm text-semantic-danger">
              {engineError}
            </p>
          )}
          <div className="mt-md grid gap-sm sm:grid-cols-2">
            <button
              type="button"
              data-dice-initial
              onClick={rollVirtually}
              disabled={Boolean(engineError)}
              className="min-h-12 rounded-lg bg-accent-gold px-md font-bold text-on-accent-gold hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Tirar dados 3D
            </button>
            <button
              type="button"
              data-dice-initial
              onClick={() => setMode('physical')}
              className="min-h-12 rounded-lg border border-accent-gold/45 bg-surface-2 px-md font-semibold text-accent-gold hover:bg-surface-hover"
            >
              Usar dados físicos
            </button>
          </div>
          <button
            type="button"
            onClick={rollQuick}
            className="mt-sm min-h-11 w-full rounded-lg border border-outline/40 bg-surface-2 px-md text-body-sm text-text-primary hover:bg-surface-hover"
          >
            Tirada rápida, sin animación
          </button>
          {engineError && (
            <button
              type="button"
              onClick={rollVirtually}
              className="mt-sm min-h-11 w-full rounded-lg bg-surface-2 px-md text-body-sm text-text-primary"
            >
              Reintentar dados 3D
            </button>
          )}
        </>
      )}

      {mode === 'physical' && (
        <form onSubmit={previewPhysical} className="mt-md flex flex-col gap-sm">
          <label htmlFor="physical-dice-values" className="text-body-sm text-text-secondary">
            Introduce los resultados en orden, separados por comas
          </label>
          <input
            ref={physicalInputRef}
            id="physical-dice-values"
            type="text"
            inputMode={request.dice.length === 1 ? 'numeric' : 'text'}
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
        <div className="mt-md flex flex-col gap-sm">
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

    </>
  );
}
