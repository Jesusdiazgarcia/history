import { useLayoutEffect, useRef } from 'react';
import { CLASSES } from '../data/dndData';
import { cardClass, portraitClass } from '../utils/gameArt';
import Icon from './Icon';
import SpellSeal from './SpellSeal';
import './GameArt.css';

const artwork = new Map(CLASSES.map(c => [c.name, c.art]));
const heraldry = {
  Bárbaro: ['local_fire_department', '#f59b76'], Bardo: ['music_note', '#e4a9dc'],
  Brujo: ['visibility', '#cdabff'], Clérigo: ['light_mode', '#ffe4a6'],
  Druida: ['eco', '#94d8a8'], Explorador: ['explore', '#70d8ca'],
  Guerrero: ['swords', '#c1cede'], Hechicero: ['bolt', '#fda68e'],
  Mago: ['auto_stories', '#95c8ff'], Monje: ['self_improvement', '#99d9ec'],
  Paladín: ['shield', '#efc074'], Pícaro: ['dark_mode', '#b6adf2'],
};

export function ClassFrame({ hero, large = false }) {
  const name = portraitClass(hero);
  if (!name) return null;
  const [symbol, metal] = heraldry[name];
  return <>
    {!hero.portrait && <img className="class-fallback" src={artwork.get(name)} alt="" loading="lazy" />}
    <span className={'class-frame' + (large ? ' class-frame-large' : '')} style={{ '--metal': metal }} aria-hidden="true">
      <span><Icon name={symbol} size={large ? 20 : 14} fill /></span>
    </span>
  </>;
}

function motionEnabled() {
  return document.documentElement.dataset.effects === 'true' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AnimatedValue({ value, children, className = '' }) {
  const node = useRef(null);
  const previous = useRef(value);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (!Number.isFinite(value) || !Number.isFinite(before) || value === before ||
        !motionEnabled() || !node.current?.animate) return undefined;

    const element = node.current;
    const color = getComputedStyle(element).color;
    const changeColor = value > before ? 'var(--semantic-hp)' : 'var(--semantic-danger)';
    const animation = element.animate([
      { transform: 'translateY(2px) scale(.96)', color: changeColor, filter: `drop-shadow(0 0 5px ${changeColor})` },
      { transform: 'translateY(-1px) scale(1.04)', color: changeColor, filter: `drop-shadow(0 0 5px ${changeColor})`, offset: 0.42 },
      { transform: 'translateY(0) scale(1)', color, filter: 'none' },
    ], { duration: 360, easing: 'cubic-bezier(.2, 0, 0, 1)' });

    return () => animation.cancel();
  }, [value]);

  return <span ref={node} className={`motion-value ${className}`.trim()}>{children ?? value}</span>;
}

export function ConditionChange({ changeKey, children, className = '', as = 'div', ...props }) {
  const node = useRef(null);
  const previous = useRef(changeKey);
  const Element = as;

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = changeKey;
    if (before === changeKey || !motionEnabled() || !node.current?.animate) return undefined;

    const animation = node.current.animate([
      { opacity: 0.76, transform: 'translateY(2px)', filter: 'drop-shadow(0 0 7px var(--accent-gold-glow))' },
      { opacity: 1, transform: 'translateY(0)', filter: 'none' },
    ], { duration: 320, easing: 'cubic-bezier(.2, 0, 0, 1)' });

    return () => animation.cancel();
  }, [changeKey]);

  return <Element ref={node} className={`condition-change ${className}`.trim()} {...props}>{children}</Element>;
}

const actionSymbols = {
  trade: 'currency_exchange', item: 'backpack', help: 'handshake', other: 'more_horiz',
  dodge: 'directions_run', bonus: 'bolt', inspire: 'music_note',
};

export function CardArt(props) {
  const name = cardClass(props);
  const [symbol, metal] = heraldry[name];
  if (props.spell) return <SpellSeal spell={props.spell} school={name} metal={metal} />;
  return <span className="card-art" style={{ '--metal': metal }} aria-hidden="true">
    <img src={artwork.get(name)} loading="lazy" alt="" />
    <Icon name={actionSymbols[props.action] || symbol} size={15} fill />
  </span>;
}

export function LifeFill({ pct, tone, value }) {
  const previous = useRef(value);
  const delta = useRef(null);
  const track = useRef(null);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (!Number.isFinite(value) || !Number.isFinite(before) || value === before ||
        document.documentElement.dataset.effects !== 'true' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches || !delta.current.animate) return;
    const label = delta.current;
    const change = value - before;
    const color = change > 0 ? 'var(--semantic-hp)' : 'var(--semantic-danger)';
    label.textContent = (change > 0 ? '+' : '−') + Math.abs(change);
    label.style.color = color;
    const number = label.animate([
      { opacity: 0, transform: 'translateY(20%) scale(.8)' },
      { opacity: 1, transform: 'translateY(-25%) scale(1.1)', offset: .17 },
      { opacity: 1, transform: 'translateY(-45%)', offset: .65 },
      { opacity: 0, transform: 'translateY(-95%)' },
    ], 1050);
    const pulse = track.current.animate([
      { boxShadow: '0 0 14px 2px ' + color, backgroundColor: color },
      { boxShadow: '0 0 0 transparent', backgroundColor: 'transparent' },
    ], 600);
    number.onfinish = () => { label.textContent = ''; };
    return () => {
      number.onfinish = null;
      number.cancel();
      pulse.cancel();
      label.textContent = '';
    };
  }, [value]);
  return <span ref={track} aria-hidden="true" className="life-track">
    <span className={'life-fill ' + tone} style={{ width: pct + '%' }} />
    <span className="life-delta" ref={delta} />
  </span>;
}
