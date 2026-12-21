import { soundLabels } from './gameSound';

// Las voces comparten la salida. Los tiempos están en segundos del reloj de audio.
function voice(ctx, output, source, start, attack, duration, level, filter) {
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(level, start + attack);
  envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
  (filter ? source.connect(filter) : source).connect(envelope).connect(output);
  source.start(start);
  source.stop(start + duration);
}

export function synthesize(ctx, output, cue, now = ctx.currentTime) {
  function tone(hz, offset, duration, level, attack = .008, endHz = hz, type = 'sine') {
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, now + offset);
    if (endHz !== hz) oscillator.frequency.exponentialRampToValueAtTime(endHz, now + offset + duration);
    voice(ctx, output, oscillator, now + offset, attack, duration, level);
  }
  function sweep(offset, duration, startHz, endHz, attack, level) {
    const samples = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const noise = samples.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = 2 * Math.random() - 1;
    const source = ctx.createBufferSource();
    source.buffer = samples;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startHz, now + offset);
    filter.frequency.exponentialRampToValueAtTime(endHz, now + offset + duration);
    voice(ctx, output, source, now + offset, attack, duration, level, filter);
  }
  switch (cue) {
    case 'sword': {
      sweep(0, .24, 2600, 320, .09, .62);
      tone(185, .105, .15, .17, .002, 65, 'triangle');
      [1090, 1682, 2820, 3815].forEach((hz, i) => tone(hz, .11, .58 - i * .09, .075 / (1 + i), .003, hz * .985));
      break;
    }
    case 'bite':
      // Cierre de mandíbula y dos chasquidos breves.
      tone(132, 0, .28, .16, .03, 56, 'triangle');
      sweep(.055, .11, 1350, 320, .004, .75);
      sweep(.098, .075, 2900, 580, .002, .48);
      break;
    case 'claws':
      for (let i = 0; i < 3; i++) sweep(i * .055, .19, 4800 - i * 500, 680, .022, .44);
      break;
    case 'impact':
      sweep(0, .18, 950, 120, .004, .64);
      tone(154, 0, .32, .27, .003, 47, 'triangle');
      tone(315, .008, .12, .09, .003, 145);
      break;
    case 'projectile':
      tone(405, 0, .2, .12, .003, 108, 'triangle');
      sweep(.025, .32, 3800, 650, .06, .35);
      sweep(.27, .09, 1200, 180, .002, .5);
      break;
    case 'magic':
      tone(196, 0, .68, .13, .09, 1174.66, 'triangle');
      [587.33, 880, 1108.73, 1760, 2217.46].forEach((hz, i) => tone(hz, .075 * i, .65, .065, .03, hz * 1.012));
      break;
    case 'heal':
      [329.63, 415.3, 493.88, 659.26].forEach((hz, i) => {
        tone(hz, i * .13, 1.05, .13, .07);
        tone(hz * 2, i * .13, .7, .034, .045);
      });
      break;
    case 'coins':
      [1318, 1760, 1480].forEach((hz, i) => {
        tone(hz, .105 * i, .34, .095, .002);
        tone(hz * 2.32, .105 * i, .18, .025, .002);
      });
      break;
    case 'turn':
      tone(160, 0, .23, .22, .003, 65, 'triangle');
      tone(392, 0, .23, .12);
      tone(587.33, .12, .43, .12);
      break;
    case 'celebrate':
    case 'fumble':
      (cue === 'fumble' ? [220, 146.83] : [293.66, 440, 587.33])
        .forEach((hz, i) => tone(hz, i * .12, .8, .09));
      break;
    case 'alert':
    case 'notice':
      tone(cue === 'alert' ? 220 : 440, 0, .16, .055);
      break;
    case 'explore':
      tone(261.63, 0, .55, .1, .08);
      tone(392, .12, .7, .08, .08);
      tone(523.25, .24, .8, .06, .08);
      break;
    case 'combat':
      tone(146.83, 0, .32, .2, .01, 110, 'triangle');
      tone(220, .08, .3, .16, .01, 164.81, 'triangle');
      sweep(.14, .34, 2200, 480, .02, .3);
      break;
    case 'danger':
      tone(311.13, 0, .25, .16, .01);
      tone(293.66, .16, .4, .16, .01);
      tone(155.56, .32, .6, .13, .01);
      break;
    case 'victory':
      [293.66, 369.99, 440, 587.33].forEach((hz, i) => {
        tone(hz, i * .11, .7, .12, .025);
        tone(hz * 2, i * .11, .5, .035, .02);
      });
      break;
    case 'rest':
      tone(220, 0, .9, .08, .18);
      tone(277.18, .22, 1.1, .07, .2);
      tone(329.63, .44, 1.3, .055, .22);
      break;
  }
}

export function createSoundPlayer() {
  let ctx, output, pendingNotice;
  let volume = 0;
  let lastCue = -Infinity;
  let nextAction = 0;
  const last = new Map();

  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!volume || !Context) return;
    try {
      if (!ctx) {
        ctx = new Context();
        output = ctx.createGain();
        output.gain.value = volume;
        output.connect(ctx.destination);
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') return ctx.resume().catch(() => {});
    } catch { /* Sin Web Audio el juego sigue funcionando. */ }
  }

  function setVolume(percent) {
    volume = Math.min(1, Math.max(0, percent / 100));
    if (!volume) {
      close();
      return;
    }
    if (output) output.gain.setTargetAtTime(volume, ctx.currentTime, .009);
  }

  function play(cue) {
    if (!volume || document.hidden) return;
    if (cue === 'notice' || cue === 'alert') {
      // Da prioridad a la acción que originó el aviso, incluso si el toast llegó primero.
      clearTimeout(pendingNotice);
      pendingNotice = setTimeout(() => {
        if (volume && !document.hidden && ctx?.state === 'running' && ctx.currentTime - lastCue > .35)
          synthesize(ctx, output, cue);
      }, 85);
      return;
    }
    const actions = Array.isArray(cue)
      ? cue.filter(name => typeof name === 'string' && Object.hasOwn(soundLabels, name)) : null;
    if (actions ? !actions.length : !Object.hasOwn(soundLabels, cue) && cue !== 'celebrate' && cue !== 'fumble') return;
    const ready = unlock();
    if (ready) {
      const start = performance.now();
      const pendingContext = ctx;
      ready.then(() => {
        if (ctx === pendingContext && ctx?.state === 'running' && performance.now() - start < 300) play(cue);
      });
      return;
    }
    if (!output || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (actions) {
      // Cada acción tiene un id diferente aunque su efecto sea el mismo.
      // El reloj de Web Audio separa sus inicios incluso entre dos lotes seguidos.
      clearTimeout(pendingNotice);
      nextAction = Math.max(now, nextAction);
      for (const name of actions) {
        synthesize(ctx, output, name, nextAction);
        lastCue = nextAction;
        nextAction += .14;
      }
      return;
    }
    if (now - (last.get(cue) ?? -Infinity) < (cue === 'celebrate' ? .6 : .09)) return;
    clearTimeout(pendingNotice);
    last.set(cue, now);
    lastCue = now;
    synthesize(ctx, output, cue);
  }

  function ambient(hz, duration) {
    if (!volume || document.hidden || ctx?.state !== 'running') return;
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = hz;
    voice(ctx, output, oscillator, ctx.currentTime, duration * .08, duration, .09);
  }

  function close() {
    clearTimeout(pendingNotice);
    if (output) output.disconnect();
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    ctx = null;
    output = null;
    lastCue = -Infinity;
    nextAction = 0;
    last.clear();
  }

  return { unlock, setVolume, play, ambient, close };
}
