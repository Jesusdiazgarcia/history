import { useEffect, useRef } from 'react';
import Icon from '../Icon';
import { ATTRS, CLASSES } from '../../data/dndData';
import { levelChanges } from '../../utils/progression';
import './Progression.css';

export default function LevelCelebration({ promotion, hero, onClose }) {
  const dialog = useRef(null);
  const { before, className, classLevel, die, subclass, abilities } = promotion;
  const art = CLASSES.find(entry => entry.name === className)?.art;
  const changes = levelChanges(before, hero, ATTRS);
  if (subclass) changes.unshift(['shield', 'Nueva subclase', subclass]);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="level-celebration" aria-labelledby="promotion-title" onCancel={onClose}>
      <div className="promotion-scroll">
        <div className="promotion-art" style={{ '--class-art': art ? 'url("' + art + '")' : 'none' }}>
          <div className="promotion-sparks" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => <i key={i} style={{
              left: (i * 7 + 4) + '%', animationDelay: (i * 3 % 7) * .12 + 's',
            }} />)}
          </div>
          <div className="promotion-medal epic-heading" aria-hidden="true">{hero.level}</div>
          <h2 className="epic-heading" id="promotion-title">¡Nivel {hero.level} alcanzado!</h2>
          <p>{hero.name} · {className} {classLevel}</p>
        </div>
        <div className="promotion-content">
          <div className="promotion-stats">
            <span><Icon name="favorite" size={18} fill /> +{hero.hp.max - before.hp.max} PG máximos</span>
            <span><Icon name="casino" size={18} /> +1 dado de golpe (d{die})</span>
          </div>
          {changes.map(([icon, title, detail]) => (
            <div className="promotion-row" key={title}>
              <Icon name={icon} size={20} />
              <div><strong>{title}</strong><p>{detail}</p></div>
            </div>
          ))}
          {!!abilities.length && <section className="promotion-abilities">
            <h3 className="epic-heading">Nuevas habilidades</h3>
            {abilities.map(([name, desc]) => (
              <div className="promotion-row" key={name}>
                <Icon name="auto_awesome" size={20} />
                <div><strong>{name}</strong><p>{desc}</p></div>
              </div>
            ))}
            <small>Guía de clase · Aplica estos rasgos en mesa con tu DM.</small>
          </section>}
        </div>
      </div>
      <button type="button" onClick={onClose}>Volver a la ficha <Icon name="arrow_forward" size={19} /></button>
    </dialog>
  );
}
