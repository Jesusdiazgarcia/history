import { useEffect, useState } from 'react';
import Icon from './Icon';

const SECTIONS = [
  {
    id: 'inicio',
    label: 'Primeros Pasos',
    items: [
      ['Tu Turno en Combate', 'Tienes: Movimiento (tu velocidad en metros, puedes dividirlo), 1 Acción (Atacar, Conjuro, Correr, Esquivar, Ayudar), 1 Acción Adicional (si un rasgo/conjuro lo indica) y 1 Reacción (fuera de tu turno).'],
      ['Cómo funcionan los Dados', 'Para atacar, salvar o usar habilidades tiras 1d20 + tu bono. Ventaja = tiras 2d20 y usas el mayor; Desventaja = usas el menor.'],
      ['Crítico (20) y Pifia (1)', 'Un 20 natural en ataque siempre impacta y duplica los dados de daño (sin duplicar el bono fijo). Un 1 natural siempre falla.'],
      ['Descanso Corto vs. Largo', 'Corto (1 h): gastas Dados de Golpe para curarte y recuperas rasgos/ranuras de Pacto. Largo (8 h): recuperas todos los PG, conjuros y mitad de Dados de Golpe.'],
      ['Al llegar a 0 PG', 'Caes Inconsciente. Al inicio de tu turno tira 1d20 sin bonos: 10+ es éxito (3 éxitos = estable), 9 o menos es fallo (3 fallos = muerte). Un 20 te devuelve 1 PG.'],
    ],
  },
  {
    id: 'condiciones',
    label: 'Condiciones',
    items: [
      ['Agarrado', 'Velocidad 0. Termina si el agresor queda incapacitado o se aleja del alcance.'],
      ['Apresado', 'Velocidad 0, ataques contra ti con ventaja, tus ataques con desventaja, desventaja en salv. DES.'],
      ['Asustado', 'Desventaja en pruebas y ataques mientras veas a la fuente del miedo; no puedes acercarte a ella.'],
      ['Aturdido', 'Incapacitado, no puedes moverte, fallas salv. FUE y DES, ataques contra ti con ventaja.'],
      ['Cegado', 'Fallas pruebas que requieran vista. Tus ataques con desventaja; ataques contra ti con ventaja.'],
      ['Derribado', 'Solo puedes arrastrarte; levantarte cuesta mitad del movimiento. Ataques cuerpo a cuerpo a 1,5 m con ventaja, a distancia con desventaja.'],
      ['Envenenado', 'Desventaja en tiradas de ataque y pruebas de característica.'],
      ['Incapacitado', 'No puedes realizar acciones ni reacciones.'],
      ['Inconsciente', 'Incapacitado, caído, fallas salv. FUE y DES, ataques con ventaja; golpes a 1,5 m son críticos automáticos.'],
      ['Invisible', 'Imposible de ver sin sentido especial. Tus ataques con ventaja; ataques contra ti con desventaja.'],
      ['Paralizado', 'Incapacitado, no te mueves ni hablas, fallas salv. FUE y DES, golpes a 1,5 m son críticos.'],
    ],
  },
  {
    id: 'cobertura',
    label: 'Cobertura y Luz',
    items: [
      ['Cobertura Media', '+2 a la CA y a tiradas de salvación de Destreza (muro bajo, mueble, otra criatura).'],
      ['Cobertura Tres Cuartos', '+5 a la CA y a tiradas de salvación de Destreza (aspillera, tronco grueso).'],
      ['Cobertura Total', 'No puedes ser objetivo directo de un ataque o conjuro.'],
      ['Luz Tenue', 'Oscurecimiento ligero: desventaja en pruebas de Sabiduría (Percepción) basadas en la vista.'],
      ['Oscuridad', 'Oscurecimiento total: sufres la condición Cegado salvo que tengas Visión en la oscuridad.'],
      ['Concentración', 'Al recibir daño, tira salv. de CON con CD = máx(10, mitad del daño). Se pierde al quedar incapacitado o lanzar otro conjuro de concentración.'],
    ],
  },
  {
    id: 'agotamiento',
    label: 'Agotamiento (1–6)',
    items: [
      ['Nivel 1', 'Desventaja en pruebas de característica.'],
      ['Nivel 2', 'Velocidad reducida a la mitad.'],
      ['Nivel 3', 'Desventaja en tiradas de ataque y tiradas de salvación.'],
      ['Nivel 4', 'Puntos de golpe máximos reducidos a la mitad.'],
      ['Nivel 5', 'Velocidad reducida a 0.'],
      ['Nivel 6', 'Muerte. (Un descanso largo reduce 1 nivel si comes y bebes).'],
    ],
  },
  {
    id: 'acciones',
    label: 'Acciones en Combate',
    items: [
      ['Atacar', 'Realizas un ataque cuerpo a cuerpo o a distancia (o varios si tienes Ataque Extra).'],
      ['Ayudar', 'Das ventaja a un aliado en su próxima prueba o ataque antes de tu siguiente turno.'],
      ['Correr (Dash)', 'Ganas movimiento adicional igual a tu velocidad actual.'],
      ['Destrabarse', 'Tu movimiento no provoca ataques de oportunidad durante este turno.'],
      ['Esquivar', 'Hasta tu próximo turno, ataques contra ti con desventaja y ventaja en salv. DES.'],
      ['Esconderse / Buscar', 'Tirada de Sigilo para ocultarte o Percepción/Investigación para localizar.'],
      ['Preparar', 'Defines un desencadenante para usar tu reacción antes de tu siguiente turno.'],
    ],
  },
];

export default function RulesModal({ open, onClose }) {
  const [tab, setTab] = useState('condiciones');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const current = SECTIONS.find((s) => s.id === tab) || SECTIONS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-lg bg-canvas/80 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-1 border-ornate rounded-lg p-lg w-full max-w-[40rem] max-h-[85vh] flex flex-col gap-md shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-outline/40 pb-md">
          <div className="flex items-center gap-sm">
            <Icon name="menu_book" size={20} className="text-accent-gold" />
            <h2 id="rules-modal-title" className="epic-heading text-headline-lg text-accent-gold">
              Compendio Rápido D&D 5e
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar compendio"
            className="p-xs rounded text-text-secondary hover:text-accent-gold"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar regla, condición o acción..."
          aria-label="Buscar en el compendio"
          className="w-full px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
        />

        <div className="flex flex-wrap gap-xs">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setTab(s.id)}
              className={`px-md py-xs rounded-full text-label-sm font-semibold ${
                tab === s.id
                  ? 'bg-accent-gold text-on-accent-gold'
                  : 'bg-surface-2 text-text-secondary hover:text-text-primary'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-outline/20 pr-xs">
          {(query.trim()
            ? SECTIONS.flatMap((section) =>
                section.items
                  .filter(([title, desc]) =>
                    `${title} ${desc} ${section.label}`
                      .toLocaleLowerCase('es')
                      .includes(query.trim().toLocaleLowerCase('es')),
                  )
                  .map(([title, desc]) => [section.label, title, desc]),
              )
            : current.items.map(([title, desc]) => [current.label, title, desc])
          ).map(([sectionLabel, title, desc]) => (
            <div key={`${sectionLabel}-${title}`} className="py-sm">
              <span className="text-label-sm text-text-muted">{sectionLabel}</span>
              <h3 className="text-body-md font-semibold text-accent-gold">{title}</h3>
              <p className="text-body-sm text-text-secondary mt-0.5">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
