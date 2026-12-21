import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import './Atmosphere.css';
import { useGame } from '../context/GameContext';
import { playSound, soundLabels } from '../utils/gameSound';
import { createSoundPlayer } from '../utils/soundPlayer';
import { AMBIENCE_MODES, ambientPattern } from '../utils/dynamicAmbience';
import useAutomaticAmbience from './useAutomaticAmbience';

const scenes = {
  quiet: ['Sin ambiente', '', []],
  tavern: ['Taberna', '#d77a26', [146.83, 220, 293.66, 369.99, 329.63, 220]],
  forest: ['Bosque', '#208764', [196, 293.66, 392, 440, 329.63, 293.66]],
  crypt: ['Cripta', '#7652a6', [110, 164.81, 220, 261.63, 246.94, 164.81]],
};

export function SceneMusic() {
  const { campaignState, updateCampaignState } = useGame();
  return <label className="flex flex-wrap items-center gap-sm text-body-sm">
    Ambiente de la mesa
    <select className="rounded bg-surface-2 p-sm" value={campaignState.ambience || 'quiet'}
      onChange={e => updateCampaignState({ ambience: e.target.value })}>
      {Object.entries(scenes).map(([id, [title]]) => <option key={id} value={id}>{title}</option>)}
    </select>
    <small>Cada jugador controla el volumen en Preferencias.</small>
  </label>;
}

export function SoundControls() {
  const { soundSettings: prefs, changeSound, toggleSound } = useGame();
  return <fieldset className="grid gap-xs py-sm text-body-sm">
    <label className="flex min-h-11 items-center gap-sm">
      <input type="checkbox" checked={prefs.effects} onChange={e => changeSound({ effects: e.target.checked })} />
      Efectos visuales
    </label>
    <div className="flex items-center justify-between gap-xs">
      <label htmlFor="game-volume">Sonido · {prefs.volume ? prefs.volume + '%' : 'Silenciado'}</label>
      <button type="button" onClick={toggleSound} aria-label={prefs.volume ? 'Silenciar audio' : 'Activar audio'}
        className="grid h-11 w-11 place-items-center rounded bg-surface-2 text-accent-gold">
        <Icon name={prefs.volume ? 'volume_up' : 'volume_off'} size={21} />
      </button>
    </div>
    <input id="game-volume" className="min-h-8 w-full accent-accent-gold" type="range" min="0" max="100"
      aria-label="Volumen general" aria-valuetext={prefs.volume + '%'} value={prefs.volume}
      onChange={e => changeSound({ volume: Number(e.target.value) })} />
    <details>
      <summary className="min-h-11 cursor-pointer py-sm font-semibold text-accent-gold">Probar sonidos</summary>
      {!prefs.volume && <p className="mb-xs text-label-sm text-text-secondary">Activa el audio para escuchar los efectos.</p>}
      <div className="grid grid-cols-2 gap-xs">
        {Object.entries(soundLabels).map(([cue, label]) =>
          <button type="button" key={cue} disabled={!prefs.volume} onClick={() => playSound(cue)}
            className="flex min-h-11 items-center gap-xs rounded bg-surface-2 px-sm hover:text-accent-gold disabled:opacity-50">
            <Icon name="play_arrow" size={16} />{label}
          </button>)}
      </div>
    </details>
  </fieldset>;
}

export default function Atmosphere() {
  const { campaignState, soundSettings: prefs, characters } = useGame();
  const [localTable, setLocalTable] = useState(null);
  useEffect(() => {
    const receive = e => setLocalTable(e.detail);
    window.addEventListener('local-combat-ambience', receive);
    return () => window.removeEventListener('local-combat-ambience', receive);
  }, []);
  const mode = useAutomaticAmbience({ ...campaignState, liveTable: campaignState.liveTable || localTable }, characters);
  const [event, setEvent] = useState(null);
  const audio = useRef(null);
  const [title, color, notes] = Object.hasOwn(scenes, campaignState.ambience) ? scenes[campaignState.ambience] : scenes.quiet;
  const audible = prefs.volume > 0;
  useEffect(() => {
    const player = createSoundPlayer();
    audio.current = player;
    const onSound = e => player.play(e.detail);
    window.addEventListener('game-sound', onSound);
    window.addEventListener('pointerdown', player.unlock);
    window.addEventListener('keydown', player.unlock);
    return () => {
      window.removeEventListener('game-sound', onSound);
      window.removeEventListener('pointerdown', player.unlock);
      window.removeEventListener('keydown', player.unlock);
      player.close();
      audio.current = null;
    };
  }, []);
  useEffect(() => { audio.current.setVolume(prefs.volume); }, [prefs.volume]);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--scene-light', prefs.effects && color ? color : 'transparent');
    root.dataset.effects = String(prefs.effects);
    return () => { root.style.removeProperty('--scene-light'); delete root.dataset.effects; };
  }, [prefs.effects, color]);
  useEffect(() => {
    if (!audible || !notes.length) return;
    const { melody, interval } = ambientPattern(mode, notes, title === 'Taberna' ? 1450 : 2600);
    let index = 0;
    function play() {
      audio.current.ambient(melody[index % melody.length], Math.min(4, interval / 500));
      if (index % 3 === 0) audio.current.ambient(notes[0] / 2, 7);
      index++;
    }
    play();
    const timer = setInterval(play, interval);
    return () => clearInterval(timer);
  }, [audible, notes, title, mode]);
  useEffect(() => {
    let timeout;
    const show = e => {
      clearTimeout(timeout);
      const isStage = e.type === 'table-stage';
      setEvent({ text: e.detail, stage: isStage, id: e.timeStamp });
      timeout = setTimeout(() => setEvent(null), 1800);
      if (isStage) return;
      audio.current.play(e.detail === '1 natural' || e.detail === '¡Pifia!' ? 'fumble' : 'celebrate');
    };
    window.addEventListener('table-event', show);
    window.addEventListener('table-stage', show);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('table-event', show);
      window.removeEventListener('table-stage', show);
    };
  }, []);
  const previousMode = useRef(mode);
  useEffect(() => {
    if (previousMode.current !== mode) {
      previousMode.current = mode;
      const info = AMBIENCE_MODES[mode];
      if (info?.cue && audible && notes.length) playSound(info.cue);
      window.dispatchEvent(new CustomEvent('table-stage', { detail: info?.label || 'Exploración' }));
    }
  }, [mode, audible, notes]);
  if (!event || !prefs.effects || event.text === 'Victoria') return null;
  if (event.stage) {
    const stageIcon = event.text === 'Combate'
      ? 'swords'
      : event.text === 'Peligro'
        ? 'warning'
        : /Descanso/.test(event.text)
          ? 'camping'
          : event.text === 'Exploración'
            ? 'explore'
            : 'auto_awesome';
    return <div key={event.id} aria-hidden="true" className="scene-change epic-heading">
      <Icon name={stageIcon} size={23} />
      {event.text}
    </div>;
  }
  const fumble = event.text === '1 natural' || event.text === '¡Pifia!';
  if (fumble || event.text === '20 natural' || event.text === '¡Golpe crítico!') {
    return <div key={event.id} className="critical-strike epic-heading" data-fumble={fumble} role="status">
      <div className="die-burst" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => <i key={i} style={{
          left: (i * 37 % 88 + 6) + '%',
          '--drift': (i * 17 % 56 - 28) + 'px',
          '--distance': (i * 31 % 70 + 32) * (fumble ? 1 : -1) + 'px',
          animationDelay: (i % 6) * 55 + 'ms',
        }} />)}
      </div>
      <Icon name={fumble ? 'heart_broken' : event.text === '20 natural' ? 'auto_awesome' : 'swords'} size={32} fill />
      {event.text}
    </div>;
  }
  return <div key={event.id} className="table-celebration" aria-hidden="true">✦ {event.text} ✦</div>;
}
