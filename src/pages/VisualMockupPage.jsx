import { useState } from 'react';
import Icon from '../components/Icon';
import campaignBanner from '../assets/art/campaign-banner.jpg';
import kaelenPortrait from '../assets/art/kaelen.jpg';
import lyraPortrait from '../assets/art/lyra.jpg';
import magePortrait from '../assets/art/classes/mago.jpg';
import paladinPortrait from '../assets/art/classes/paladin.jpg';
import brandLogo from '../../brand/death-and-plays/death-and-plays-logo-horizontal.svg';
import './VisualMockupPage.css';

const party = [
  { name: 'Kaelen Dorn', role: 'Guerrero · nivel 5', image: kaelenPortrait, hp: '42 / 52', state: 'Preparado', tone: 'ready' },
  { name: 'Lyra Voss', role: 'Pícara · nivel 5', image: lyraPortrait, hp: '31 / 36', state: 'En mesa', tone: 'active' },
  { name: 'Aria Velmora', role: 'Maga · nivel 5', image: magePortrait, hp: '18 / 30', state: 'Herida', tone: 'danger' },
  { name: 'Hermano Vex', role: 'Paladín · nivel 5', image: paladinPortrait, hp: '46 / 46', state: 'Preparado', tone: 'ready' },
];

const turns = [
  { name: 'Capitán hobgoblin', initiative: '16', state: 'Actuando', tone: 'enemy' },
  { name: 'Kaelen Dorn', initiative: '15', state: 'Siguiente', tone: 'hero' },
  { name: 'Goblin de ceniza', initiative: '14', state: 'Acechando', tone: 'enemy' },
  { name: 'Lyra Voss', initiative: '12', state: 'Preparada', tone: 'hero' },
];

const tacticalUnits = [
  { id: 'captain', name: 'Capitán hobgoblin', detail: 'Monstruo · CA 17 · iniciativa 16', hp: '45 / 65 PG', token: 'C', tone: 'enemy', x: '68%', y: '27%' },
  { id: 'kaelen', name: 'Kaelen Dorn', detail: 'Guerrero · CA 18 · iniciativa 15', hp: '42 / 52 PG', image: kaelenPortrait, tone: 'hero', x: '35%', y: '58%' },
  { id: 'lyra', name: 'Lyra Voss', detail: 'Pícara · CA 15 · iniciativa 12', hp: '31 / 36 PG', image: lyraPortrait, tone: 'hero', x: '22%', y: '33%' },
  { id: 'goblin', name: 'Goblin de ceniza', detail: 'Monstruo · CA 13 · iniciativa 14', hp: '7 / 7 PG', token: 'G', tone: 'enemy', x: '79%', y: '67%' },
];

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div className="mockup-section-heading">
      <p>{eyebrow}</p>
      <div>
        <h2>{title}</h2>
        <span>{description}</span>
      </div>
    </div>
  );
}

function PartyCard({ member, compact = false }) {
  return (
    <article className={`adventurer-card ${compact ? 'adventurer-card--compact' : ''}`}>
      <img src={member.image} alt={`Retrato de ${member.name}`} />
      <div className="adventurer-card__shade" aria-hidden="true" />
      <div className="adventurer-card__topline">
        <span className={`state-chip state-chip--${member.tone}`}>{member.state}</span>
        <button type="button" aria-label={`Abrir opciones de ${member.name}`}>
          <Icon name="more_horiz" size={19} />
        </button>
      </div>
      <div className="adventurer-card__content">
        <h3>{member.name}</h3>
        <p>{member.role}</p>
        <div className="adventurer-card__hp">
          <span><Icon name="favorite" size={14} /> {member.hp} PG</span>
          <span className="hp-track"><i style={{ width: member.tone === 'danger' ? '52%' : member.tone === 'active' ? '78%' : '92%' }} /></span>
        </div>
      </div>
    </article>
  );
}

function RuneRule() {
  return <div className="rune-rule" aria-hidden="true"><i /><b>✦</b><i /></div>;
}

function VisualMockupPage() {
  const [combatView, setCombatView] = useState('table');
  const [selectedToken, setSelectedToken] = useState('kaelen');
  const selectedCombatant = tacticalUnits.find((unit) => unit.id === selectedToken) || tacticalUnits[1];

  return (
    <main className="visual-mockup" id="top">
      <header className="mockup-nav">
        <a className="mockup-nav__brand" href="#campana" aria-label="Death & Plays, maqueta visual">
          <img src={brandLogo} alt="Death & Plays" />
          <span>Compendio de campaña</span>
        </a>
        <nav aria-label="Secciones de la maqueta">
          <a href="#campana" aria-current="page">Campaña</a>
          <a href="#ficha">Ficha</a>
          <a href="#combate">Combate</a>
          <a href="#mesa-dm">Mesa del DM</a>
        </nav>
        <div className="mockup-nav__tools">
          <button type="button" aria-label="Buscar en la campaña"><Icon name="search" size={18} /></button>
          <button type="button" className="mockup-nav__profile">
            <img src={lyraPortrait} alt="" />
            <span>Lyra</span>
            <Icon name="expand_more" size={17} />
          </button>
        </div>
      </header>

      <section className="campaign-hero" id="campana">
        <div className="campaign-hero__copy">
          <span className="section-kicker"><Icon name="auto_stories" size={16} /> Capítulo 6 · sesión en curso</span>
          <h1>La caída de<br />Vhalemir</h1>
          <p>Tu grupo ha cruzado el mar negro. La ciudad todavía arde bajo el eclipse.</p>
          <div className="campaign-hero__actions">
            <button type="button" className="mockup-button mockup-button--primary">Abrir la mesa <Icon name="arrow_forward" size={18} /></button>
            <button type="button" className="mockup-button mockup-button--quiet"><Icon name="menu_book" size={18} /> Leer el diario</button>
          </div>
          <dl className="campaign-facts">
            <div><dt>Personajes</dt><dd>4 héroes</dd></div>
            <div><dt>Próxima sesión</dt><dd>Domingo · 19:30</dd></div>
            <div><dt>Estado</dt><dd><i /> En curso</dd></div>
          </dl>
        </div>
        <div className="campaign-hero__art campaign-tabletop" aria-label="Mapa de campaña del puerto de Vhalemir">
          <img src={campaignBanner} alt="Ciudad gótica junto al mar bajo un eclipse rojo" />
          <div className="campaign-tabletop__grid" aria-hidden="true" />
          <span className="campaign-tabletop__label"><Icon name="map" size={15} /> Puerto de Vhalemir</span>
          <button type="button" className="campaign-tabletop__mini campaign-tabletop__mini--lyra" aria-label="Miniatura de Lyra Voss"><img src={lyraPortrait} alt="" /></button>
          <button type="button" className="campaign-tabletop__mini campaign-tabletop__mini--kaelen" aria-label="Miniatura de Kaelen Dorn"><img src={kaelenPortrait} alt="" /></button>
          <span className="campaign-tabletop__objective"><Icon name="location_on" size={17} /> Faro sin vigía</span>
          <article className="campaign-tabletop__quest">
            <span><Icon name="bookmark" size={15} /> Objetivo activo</span>
            <b>Encuentra la llave de sal</b>
            <small>1 pista encontrada · 2 por resolver</small>
          </article>
          <div className="campaign-hero__seal" aria-hidden="true"><span>6</span><small>Capítulo</small></div>
        </div>
      </section>

      <section className="mockup-screen campaign-screen">
        <SectionHeading
          eyebrow="La compañía"
          title="Personajes listos para la aventura"
          description="Cada ficha muestra identidad, salud y el siguiente paso sin abrir un panel adicional."
        />
        <div className="campaign-screen__layout">
          <div className="party-grid">
            {party.map((member) => <PartyCard key={member.name} member={member} />)}
          </div>
          <aside className="quest-ledger">
            <div className="quest-ledger__head">
              <span><Icon name="bookmark" size={17} /> Bitácora de campaña</span>
              <button type="button">Ver todo <Icon name="arrow_forward" size={16} /></button>
            </div>
            <div className="quest-ledger__entry quest-ledger__entry--featured">
              <span className="quest-mark"><Icon name="castle" size={20} /></span>
              <div><b>El faro sin vigía</b><p>Encuentra la llave de sal antes de que llegue la flota.</p></div>
              <em>Principal</em>
            </div>
            <div className="quest-ledger__entry">
              <span className="quest-mark"><Icon name="visibility" size={20} /></span>
              <div><b>Una puerta bajo el muelle</b><p>Lyra vio símbolos iguales en el mercado.</p></div>
              <em>Pista</em>
            </div>
            <div className="quest-ledger__footer">
              <span><Icon name="groups" size={17} /> 4 aventureros preparados</span>
              <button type="button" className="mockup-button mockup-button--quiet"><Icon name="add" size={17} /> Añadir personaje</button>
            </div>
          </aside>
        </div>
      </section>

      <section className="mockup-screen sheet-screen" id="ficha">
        <SectionHeading
          eyebrow="Ficha de aventurero"
          title="Toda la información importante, con aire para decidir"
          description="Una ficha construida como un códice: el personaje primero, los números siempre a mano."
        />
        <article className="character-sheet">
          <header className="character-sheet__banner">
            <img src={kaelenPortrait} alt="Kaelen Dorn con armadura y espada" />
            <div className="character-sheet__banner-copy">
              <span><Icon name="shield" size={16} /> Héroe de la compañía</span>
              <h3>Kaelen Dorn</h3>
              <p>Guerrero humano · nivel 5 · trasfondo: guardia caído</p>
            </div>
            <button type="button" className="mockup-button mockup-button--quiet"><Icon name="edit" size={17} /> Editar ficha</button>
          </header>
          <div className="character-sheet__body">
            <section className="sheet-vitals" aria-label="Estadísticas principales de Kaelen">
              <div className="vital-card vital-card--hp"><span>Salud</span><strong>42 <small>/ 52</small></strong><i><b /></i><em><Icon name="favorite" size={14} /> 10 PG temporales</em></div>
              <div className="vital-card"><span>Clase de armadura</span><strong>18</strong><em><Icon name="shield" size={14} /> Armadura de placas</em></div>
              <div className="vital-card"><span>Iniciativa</span><strong>+2</strong><em><Icon name="bolt" size={14} /> Destreza</em></div>
              <div className="vital-card"><span>Velocidad</span><strong>9 <small>m</small></strong><em><Icon name="directions_run" size={14} /> Movimiento</em></div>
            </section>
            <section className="sheet-abilities">
              <div className="sheet-panel sheet-panel--attributes">
                <div className="sheet-panel__head"><h4>Atributos</h4><span>Modificadores</span></div>
                <div className="attribute-row"><b>Fue</b><strong>18</strong><em>+4</em></div>
                <div className="attribute-row"><b>Des</b><strong>14</strong><em>+2</em></div>
                <div className="attribute-row"><b>Con</b><strong>16</strong><em>+3</em></div>
                <div className="attribute-row"><b>Int</b><strong>10</strong><em>+0</em></div>
                <div className="attribute-row"><b>Sab</b><strong>12</strong><em>+1</em></div>
                <div className="attribute-row"><b>Car</b><strong>11</strong><em>+0</em></div>
              </div>
              <div className="sheet-panel sheet-panel--actions">
                <div className="sheet-panel__head"><h4>Acciones rápidas</h4><button type="button"><Icon name="more_horiz" size={18} /></button></div>
                <button type="button" className="action-line"><span className="action-line__icon"><Icon name="swords" size={19} /></span><span><b>Espada larga</b><small>+7 al ataque · 1d8 + 4 cortante</small></span><Icon name="chevron_right" size={20} /></button>
                <button type="button" className="action-line"><span className="action-line__icon action-line__icon--warm"><Icon name="shield" size={19} /></span><span><b>Segundo aliento</b><small>1d10 + 5 PG · descanso corto</small></span><Icon name="chevron_right" size={20} /></button>
                <button type="button" className="action-line"><span className="action-line__icon action-line__icon--arcane"><Icon name="auto_awesome" size={19} /></span><span><b>Runa de contención</b><small>Usos: 1 / 1 · reacción</small></span><Icon name="chevron_right" size={20} /></button>
              </div>
              <div className="sheet-panel sheet-panel--conditions">
                <div className="sheet-panel__head"><h4>Estado actual</h4><span className="state-chip state-chip--ready">En forma</span></div>
                <div className="condition-list"><span><Icon name="done" size={16} /> Sin condiciones activas</span><span><Icon name="adjust" size={16} /> Concentración disponible</span><span><Icon name="bedtime" size={16} /> Agotamiento 0</span></div>
                <button type="button" className="mockup-button mockup-button--quiet"><Icon name="hotel" size={16} /> Gestionar descanso</button>
              </div>
            </section>
          </div>
        </article>
      </section>

      <section className="mockup-screen combat-screen" id="combate">
        <SectionHeading
          eyebrow="Encuentro en curso"
          title="El combate se lee como un turno de videojuego, no como una planilla"
          description="La decisión inmediata domina; el orden y el registro siguen visibles sin disputar el foco."
        />
        <div className="combat-view-switch" role="tablist" aria-label="Vista de combate">
          <button type="button" role="tab" aria-selected={combatView === 'table'} onClick={() => setCombatView('table')}><Icon name="map" size={17} /> Mesa táctica</button>
          <button type="button" role="tab" aria-selected={combatView === 'quick'} onClick={() => setCombatView('quick')}><Icon name="dashboard" size={17} /> Control rápido</button>
        </div>
        <div className={`combat-board combat-board--${combatView}`}>
          {combatView === 'table' ? (
            <>
              <section className="tactical-table" aria-label="Mapa táctico del encuentro">
                <header className="tactical-table__head"><span><Icon name="terrain" size={17} /> Cubierta del puerto</span><b>Ronda 3</b><span>1 casilla = 1,5 m</span></header>
                <div className="tactical-table__map">
                  <img src={campaignBanner} alt="Mapa de combate sobre las murallas del puerto de Vhalemir" />
                  <div className="tactical-table__grid" aria-hidden="true" />
                  <span className="tactical-table__range" aria-hidden="true" />
                  {tacticalUnits.map((unit) => (
                    <button
                      type="button"
                      key={unit.id}
                      className={`tactical-token tactical-token--${unit.tone} ${selectedToken === unit.id ? 'is-selected' : ''}`}
                      style={{ '--token-x': unit.x, '--token-y': unit.y }}
                      onClick={() => setSelectedToken(unit.id)}
                      aria-pressed={selectedToken === unit.id}
                      aria-label={`Seleccionar miniatura de ${unit.name}`}
                    >
                      {unit.image ? <img src={unit.image} alt="" /> : <span>{unit.token}</span>}
                      <small>{unit.name.split(' ')[0]}</small>
                    </button>
                  ))}
                  <span className="tactical-table__threat"><Icon name="warning" size={16} /> Ataque de oportunidad</span>
                </div>
              </section>
              <aside className="initiative-panel">
                <div className="initiative-panel__head"><span>Orden de turnos</span><button type="button" aria-label="Opciones de iniciativa"><Icon name="more_horiz" size={18} /></button></div>
                <ol>{turns.map((turn, index) => <li key={turn.name} className={index === 0 ? 'is-current' : ''}><span className={`turn-token turn-token--${turn.tone}`}>{turn.name.charAt(0)}</span><div><b>{turn.name}</b><small>{turn.state}</small></div><em>{turn.initiative}</em></li>)}</ol>
                <button type="button" className="initiative-panel__add"><Icon name="add" size={17} /> Añadir combatiente</button>
              </aside>
              <section className="tactical-inspector">
                <div className={`tactical-inspector__portrait tactical-inspector__portrait--${selectedCombatant.tone}`}>{selectedCombatant.image ? <img src={selectedCombatant.image} alt="" /> : <span>{selectedCombatant.token}</span>}</div>
                <div><span>{selectedCombatant.tone === 'enemy' ? 'Enemigo seleccionado' : 'Héroe seleccionado'}</span><h3>{selectedCombatant.name}</h3><p>{selectedCombatant.detail}</p></div>
                <strong>{selectedCombatant.hp}</strong>
                <div className="tactical-inspector__actions"><button type="button"><Icon name="open_with" size={18} /> Mover</button><button type="button"><Icon name="visibility" size={18} /> Ver ficha</button><button type="button"><Icon name="more_horiz" size={18} /> Opciones</button></div>
              </section>
              <section className="combat-log"><span><Icon name="history" size={17} /> Registro de mesa</span><p><b>Kaelen Dorn</b> acertó con espada larga: 11 de daño cortante.</p><p><b>Lyra Voss</b> marcó al Capitán hobgoblin como objetivo.</p></section>
            </>
          ) : (
            <>
              <section className="combat-current">
                <div className="combat-current__scene" aria-hidden="true"><img src={campaignBanner} alt="" /></div>
                <div className="combat-current__topline"><span className="state-chip state-chip--danger"><Icon name="warning" size={14} /> Turno enemigo</span><span>Ronda 3 · turno 2 de 7</span></div>
                <div className="combat-current__content"><div className="combat-current__badge">C</div><div><p>Actuando ahora</p><h3>Capitán hobgoblin</h3><span>Monstruo · CA 17 · iniciativa 16</span></div></div>
                <div className="combat-current__life"><div><span>Puntos de golpe</span><strong>45 <small>/ 65</small></strong></div><i><b /></i></div>
                <div className="combat-current__intent"><Icon name="campaign" size={19} /><span><b>Intención observada</b> · avanza hacia Kaelen con espada alzada</span></div>
              </section>
              <aside className="initiative-panel">
                <div className="initiative-panel__head"><span>Orden de turnos</span><button type="button" aria-label="Opciones de iniciativa"><Icon name="more_horiz" size={18} /></button></div>
                <ol>{turns.map((turn, index) => <li key={turn.name} className={index === 0 ? 'is-current' : ''}><span className={`turn-token turn-token--${turn.tone}`}>{turn.name.charAt(0)}</span><div><b>{turn.name}</b><small>{turn.state}</small></div><em>{turn.initiative}</em></li>)}</ol>
                <button type="button" className="initiative-panel__add"><Icon name="add" size={17} /> Añadir combatiente</button>
              </aside>
              <section className="combat-actions"><div className="combat-actions__head"><span>Acciones del turno</span><b>Capitán hobgoblin</b></div><div className="combat-actions__grid"><button type="button"><Icon name="swords" size={19} /> Aplicar daño</button><button type="button"><Icon name="healing" size={19} /> Aplicar curación</button><button type="button"><Icon name="playlist_add" size={19} /> Añadir estado</button><button type="button" className="mockup-button mockup-button--primary">Siguiente turno <Icon name="arrow_forward" size={18} /></button></div></section>
              <section className="combat-log"><span><Icon name="history" size={17} /> Registro</span><p><b>Kaelen Dorn</b> acertó con espada larga: 11 de daño cortante.</p><p><b>Lyra Voss</b> marcó al Capitán hobgoblin como objetivo.</p></section>
            </>
          )}
        </div>
      </section>

      <section className="mockup-screen dm-screen" id="mesa-dm">
        <SectionHeading
          eyebrow="Mesa del director"
          title="Una mesa de mando que distingue lo que preparas de lo que compartes"
          description="El DM conserva contexto y secretos sin convertir la partida en una pared de controles."
        />
        <div className="dm-console">
          <aside className="dm-rail">
            <span className="dm-rail__title">La caída de Vhalemir</span>
            <button type="button" className="is-selected"><Icon name="dashboard" size={19} /> Resumen</button>
            <button type="button"><Icon name="auto_stories" size={19} /> Preparar</button>
            <button type="button"><Icon name="theater_comedy" size={19} /> En mesa</button>
            <hr />
            <button type="button"><Icon name="groups" size={19} /> PNJ y facciones</button>
            <button type="button"><Icon name="bookmark" size={19} /> Pistas</button>
            <button type="button"><Icon name="swords" size={19} /> Encuentros</button>
            <div className="dm-rail__profile"><img src={paladinPortrait} alt="" /><span>DM · Mara</span><Icon name="expand_more" size={16} /></div>
          </aside>
          <div className="dm-workspace">
            <header><div><p>Resumen de sesión</p><h3>El faro sin vigía</h3></div><div className="dm-workspace__actions"><button type="button" className="mockup-button mockup-button--quiet"><Icon name="visibility" size={17} /> Vista jugador</button><button type="button" className="mockup-button mockup-button--primary"><Icon name="play_arrow" size={17} /> Publicar escena</button></div></header>
            <div className="dm-workspace__grid">
              <article className="dm-scene-card">
                <img src={campaignBanner} alt="Vista de Vhalemir bajo el eclipse" />
                <div><span className="section-kicker"><Icon name="public" size={14} /> Visible para el grupo</span><h4>El puerto bajo el eclipse</h4><p>Las campanas doblan en la ciudad baja. Tres embarcaciones se acercan desde el mar.</p><button type="button" className="mockup-button mockup-button--quiet">Editar escena <Icon name="arrow_forward" size={16} /></button></div>
              </article>
              <article className="dm-secret-card">
                <div className="dm-secret-card__head"><span><Icon name="lock" size={16} /> Solo DM</span><button type="button" aria-label="Opciones de secreto"><Icon name="more_horiz" size={17} /></button></div>
                <h4>La voz del faro</h4><p>El almirante está usando a los vigías como anclas para un ritual. Si los héroes destruyen la lente, pierde el control.</p><div className="dm-secret-card__tags"><span>Arco principal</span><span>Revelar en escena 3</span></div>
              </article>
              <article className="dm-checklist-card"><div className="dm-checklist-card__head"><h4>Preparación</h4><span>3 / 4</span></div><label><input type="checkbox" defaultChecked /> Abrir escena del puerto</label><label><input type="checkbox" defaultChecked /> Preparar ficha del almirante</label><label><input type="checkbox" defaultChecked /> Enviar pista a Lyra</label><label><input type="checkbox" /> Elegir botín del faro</label></article>
              <article className="dm-alert-card"><span><Icon name="notifications_active" size={20} /> Avisos de mesa</span><b>Aria pidió ayuda</b><p>La jugadora marcó que necesita orientación con sus conjuros.</p><button type="button">Ver aviso <Icon name="arrow_forward" size={16} /></button></article>
            </div>
          </div>
        </div>
      </section>

      <section className="mockup-screen system-screen" id="sistema">
        <SectionHeading
          eyebrow="Lenguaje del sistema"
          title="Una familia visual para aprender, explorar y jugar"
          description="El sistema se mantiene sobrio: la ambientación vive en las imágenes, los materiales y la jerarquía, no en obstáculos para jugar."
        />
        <div className="system-screen__grid">
          <article className="module-card module-card--forge"><span><Icon name="construction" size={21} /></span><h3>Forja de héroes</h3><p>Etapas claras, retrato persistente y una decisión importante por bloque.</p><div className="stepper"><b>1</b><i /><b className="is-current">2</b><i /><b>3</b><i /><b>4</b></div></article>
          <article className="module-card module-card--spell"><span><Icon name="auto_stories" size={21} /></span><h3>Grimorio</h3><p>Los conjuros se consultan como un catálogo arcano: búsqueda evidente, lectura cómoda.</p><div className="spell-row"><Icon name="search" size={16} /><span>Buscar conjuros</span><kbd>⌘ K</kbd></div></article>
          <article className="module-card module-card--learn"><span><Icon name="school" size={21} /></span><h3>Aprender jugando</h3><p>Guías breves y ejercicios que muestran la regla justo antes de necesitarla.</p><button type="button">Practicar una tirada <Icon name="arrow_forward" size={16} /></button></article>
          <article className="state-board"><h3>Estados con significado</h3><div><span className="state-chip state-chip--ready"><Icon name="done" size={14} /> Normal</span><span className="state-chip state-chip--active"><Icon name="bolt" size={14} /> Activo</span><span className="state-chip state-chip--danger"><Icon name="warning" size={14} /> Peligro</span></div><div className="state-board__empty"><Icon name="inventory_2" size={20} /><span>Sin objetos equipados</span><button type="button" disabled>Equipar objeto</button></div></article>
        </div>
        <RuneRule />
        <p className="mockup-notes"><span>Notas de la maqueta</span> En escritorio, el contexto comparte espacio con la acción. En móvil, la navegación baja a la base, las tarjetas se apilan y la acción actual queda fija en el primer plano.</p>
      </section>

      <nav className="mobile-nav-demo" aria-label="Navegación móvil de ejemplo">
        <a href="#campana" aria-current="page"><Icon name="home" size={20} /><span>Campaña</span></a>
        <a href="#ficha"><Icon name="badge" size={20} /><span>Ficha</span></a>
        <a href="#combate"><Icon name="swords" size={20} /><span>Combate</span></a>
        <a href="#mesa-dm"><Icon name="theater_comedy" size={20} /><span>Mesa</span></a>
      </nav>
    </main>
  );
}

export default VisualMockupPage;
