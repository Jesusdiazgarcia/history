import { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';

const scenes = {
  quiet: ['Sin ambiente', '', []],
  tavern: ['Taberna', '#d77a26', [146.83, 220, 293.66, 369.99, 329.63, 220]],
  forest: ['Bosque', '#208764', [196, 293.66, 392, 440, 329.63, 293.66]],
  crypt: ['Cripta', '#7652a6', [110, 164.81, 220, 261.63, 246.94, 164.81]],
};
const key = 'dd5e-atmosphere-v1';
function preferences() {
  try {
    const p = JSON.parse(localStorage.getItem(key));
    return { volume: Math.min(100, Math.max(0, Number(p?.volume) || 0)), effects: p?.effects !== false };
  } catch { return { volume: 0, effects: true }; }
}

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
  const [prefs, setPrefs] = useState(preferences);
  function change(patch) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Solo esta visita */ }
    window.dispatchEvent(new CustomEvent('table-settings', { detail: next }));
  }
  return <fieldset className="grid gap-xs py-sm text-body-sm">
    <label className="flex items-center gap-sm"><input type="checkbox" checked={prefs.effects} onChange={e => change({ effects: e.target.checked })} /> Efectos visuales</label>
    <label className="grid gap-xs">Sonido · {prefs.volume ? prefs.volume + '%' : 'Silenciado'}
      <input type="range" min="0" max="100" value={prefs.volume} onChange={e => change({ volume: Number(e.target.value) })} />
    </label>
  </fieldset>;
}

function note(ctx, hz, offset, duration) {
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  const t = ctx.currentTime + offset;
  oscillator.frequency.value = hz;
  envelope.gain.setValueAtTime(0, t);
  envelope.gain.linearRampToValueAtTime(0.09, t + duration * 0.08);
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  oscillator.connect(envelope).connect(ctx.master);
  oscillator.start(t);
  oscillator.stop(t + duration);
}

export default function Atmosphere() {
  const { campaignState } = useGame();
  const [prefs, setPrefs] = useState(preferences);
  const [event, setEvent] = useState(null);
  const audio = useRef(null);
  const [title, color, notes] = Object.hasOwn(scenes, campaignState.ambience) ? scenes[campaignState.ambience] : scenes.quiet;
  const audible = prefs.volume > 0;
  useEffect(() => {
    const update = e => setPrefs(e.detail);
    window.addEventListener('table-settings', update);
    return () => window.removeEventListener('table-settings', update);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--scene-light', prefs.effects && color ? color : 'transparent');
    root.dataset.effects = String(prefs.effects);
    return () => { root.style.removeProperty('--scene-light'); delete root.dataset.effects; };
  }, [prefs.effects, color]);
  useEffect(() => {
    if (!audible || !window.AudioContext) return;
    const ctx = new AudioContext();
    audio.current = ctx;
    ctx.master = ctx.createGain();
    ctx.master.gain.value = 0;
    ctx.master.connect(ctx.destination);
    const resume = () => { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
    let index = 0;
    function play() {
      if (!notes.length || document.hidden || ctx.state !== 'running') return;
      note(ctx, notes[index % notes.length], 0, 4);
      if (index % 3 === 0) note(ctx, notes[0] / 2, 0, 7);
      index++;
    }
    ctx.onstatechange = play;
    play();
    const timer = setInterval(play, title === 'Taberna' ? 1450 : 2600);
    return () => {
      clearInterval(timer);
      ctx.onstatechange = null;
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      audio.current = null;
      ctx.close();
    };
  }, [audible, notes, title]);
  useEffect(() => {
    const ctx = audio.current;
    if (ctx) ctx.master.gain.setTargetAtTime(prefs.volume / 100, ctx.currentTime, 0.04);
  }, [prefs.volume, notes]);
  useEffect(() => {
    let timeout;
    const show = e => {
      clearTimeout(timeout);
      setEvent(e.detail);
      timeout = setTimeout(() => setEvent(null), 1800);
      const ctx = audio.current;
      if (ctx) (e.detail === '1 natural' ? [220, 146.83] : [293.66, 440, 587.33]).forEach((hz, i) => note(ctx, hz, i * 0.12, 0.8));
    };
    window.addEventListener('table-event', show);
    return () => { clearTimeout(timeout); window.removeEventListener('table-event', show); };
  }, []);
  return event && prefs.effects ? <div className="table-celebration" aria-hidden="true">✦ {event} ✦</div> : null;
}
