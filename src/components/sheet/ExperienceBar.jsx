import { useEffect, useRef, useState } from 'react';
import { rewardProgress } from '../../utils/encounterRewards';
import './Progression.css';

const format = value => value.toLocaleString('es-ES');

export default function ExperienceBar({ hero, award = 0 }) {
  const { exp, goal, ready, max, percent } = rewardProgress(hero, 0);
  const [shown, setShown] = useState(() => Math.max(0, exp - award));
  const current = useRef(shown);
  const previous = useRef(exp);
  const [gain, setGain] = useState(0);

  useEffect(() => {
    const from = current.current;
    const delta = exp - previous.current;
    previous.current = exp;
    const animate = document.documentElement.dataset.effects === 'true'
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && exp > from;
    const start = performance.now();
    let frame;
    let timer;
    function tick(now) {
      const t = animate ? Math.min(1, Math.max(0, now - start) / 750) : 1;
      current.current = t === 1 ? exp : Math.round(from + (exp - from) * (1 - (1 - t) ** 3));
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(now => {
      setGain(delta > 0 && !award ? delta : 0);
      if (delta > 0 && !award) timer = setTimeout(() => setGain(0), 2000);
      tick(now);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [exp, award]);

  const displayedPercent = shown === exp ? percent : rewardProgress(hero, shown - exp).percent;
  const status = max ? 'Nivel máximo' : ready ? 'Nivel ' + (Number(hero.level) + 1) + ' disponible'
    : goal - exp === 1 ? 'Falta 1 PX' : 'Faltan ' + format(goal - exp) + ' PX';
  return (
    <div className="xp-meter" data-ready={ready || max}>
      <div className="xp-meter-label" aria-hidden="true">
        <strong>{format(shown)}{!max && ' / ' + format(goal)} PX</strong>
        <span>{gain ? '+' + format(gain) + ' PX' : status}</span>
      </div>
      <div role="progressbar" aria-label="Experiencia de personaje" aria-valuemin={0}
        aria-valuemax={100} aria-valuenow={Math.floor(percent)}
        aria-valuetext={format(exp) + ' PX · ' + status}>
        <div style={{ width: displayedPercent + '%' }} />
      </div>
      <span className="sr-only" role="status">{format(exp)} PX · {status}</span>
    </div>
  );
}
