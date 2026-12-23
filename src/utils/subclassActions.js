import { classInfo } from './progression';
import { mod, profBonus, effectiveCurrentHp, effectiveMaxHp, healCharacter, effectiveRollMode, attackCriticalMinimum,
  jumpDistances, isMeleeWeapon, endConcentration, bardInspirationDie } from './character';
import { resourceBalance, spendResource } from './classResources';
import { grantedSpells } from './subclassSpells';
import { SPELLS, SUBCLASSES } from '../data/dndData';
import { adjustedDamage } from './monsterRules';
import { isEncounterEnemy } from './combatNavigation';

const sum = values => values.reduce((total, value) => total + value, 0);
const die = (size, count = 1) => Array(count).fill(size);
const signed = n => n > 0 ? '+' + n : String(n);
const inspiration = 'Inspiración Bárdica';
const focus = 'Puntos de concentración';
const channel = 'Canalizar Divinidad';
const oath = channel + ' (Paladín)';
const shape = 'Forma salvaje';
const points = 'Puntos de Hechicería';
const types = {
  'Furia divina': ['Radiante', 'Necrótico'], 'Resplandor del alba': ['Radiante'],
  'Resplandor lunar': ['Radiante'], 'Auxilio de la tierra': ['Necrótico'], 'Mano dañina': ['Necrótico'],
  'Ira del mar': ['Frío'], 'Oleada posterior': ['Frío'], 'Golpe psiónico': ['Fuerza'],
  'Hoja psíquica': ['Psíquico'], 'Hoja secundaria': ['Psíquico'], 'Golpes temibles': ['Psíquico'],
  'Golpe aterrador': ['Psíquico'], 'Arquero': ['Radiante'],
  'Estallido elemental': ['Ácido', 'Frío', 'Fuego', 'Relámpago', 'Trueno'],
};
const areaDamage = new Set(['Resplandor del alba', 'Auxilio de la tierra', 'Estallido elemental']);

// Un rasgo opcional se resuelve solo después de confirmar su disparador.
// Las tiradas de daño son adicionales a un impacto ya resuelto, no un segundo ataque.
function kit(hero, { name, level: n, subclass: sub }) {
  const actions = [];
  const passive = [];
  const stat = key => mod(hero.stats[key] ?? 10);
  const car = stat('car'), sab = stat('sab'), int = stat('int'), des = stat('des');
  const pb = profBonus(hero.level);
  const dc = bonus => 8 + pb + bonus;
  const rageDamage = n >= 16 ? 4 : n >= 9 ? 3 : 2;
  const bard = bardInspirationDie(n);
  const monk = n >= 17 ? 12 : n >= 11 ? 10 : n >= 5 ? 8 : 6;
  const psi = n >= 17 ? 12 : n >= 11 ? 10 : n >= 5 ? 8 : 6;
  const add = (title, hint, effect, dice = [], bonus = 0, pool = null, config = {}) => {
    const balance = pool && resourceBalance(hero, pool);
    const options = { ...config };
    if (options.variable) {
      options.variable = Math.max(1, Math.min(options.variable, balance?.max ?? options.variable));
    }
    actions.push({ key: sub + '/' + title, title, hint, effect, dice, bonus, pool, balance,
      cost: pool ? 1 : 0, types: types[title], areaDamage: areaDamage.has(title), ...options });
  };
  const note = text => passive.push(text);
  const spend = (title, hint, pool, cost = 1) => add(title, hint, 'use', [], 0, pool, { cost });
  const activate = (title, hint, pool, mode, minutes, options) =>
    add(title, hint, 'activate', [], 0, pool, { mode, minutes, ...options });
  const telepathy = title => activate(title, 'Elige una criatura visible a 9 m. Alcance del vínculo · ' +
    Math.max(1, car) + ' millas. Debéis compartir un idioma.', null, sub, n, { link: true });
  const magic = () => note('Magia de mago · Ataque ' + signed(pb + int) + ' · CD ' + dc(int) + ' · Espacios según tu nivel de ' + name.toLowerCase() + '.');
  switch (sub) {
    case 'Senda del Berserker':
      add('Frenesí', 'En furia, primer impacto con Fuerza de tu turno tras usar Ataque temerario.', 'damage', die(6, rageDamage), 0, null, { needsRage: true });
      break;
    case 'Senda del Fanático':
      add('Furia divina', 'Primer impacto de tu turno en furia. Elige radiante o necrótico.', 'damage', [6], Math.floor(n / 2), null, { needsRage: true });
      add('Guerrero de los dioses', 'Acción adicional para curarte. Gastas dados de tu reserva de d12.', 'heal', [12], 0, 'Guerrero de los dioses', { self: true, variable: 7 });
      break;
    case 'Senda del Árbol del Mundo':
      add('Vitalidad del árbol', 'Al entrar en furia. Los PG temporales no se suman.', 'temp', [], n, 'Furia', { self: true, mode: 'rage', minutes: 1 });
      add('Fuerza vital', 'Al inicio del turno en furia. Otro aliado a 3 m. Caduca al terminar la furia.', 'temp', [6], rageDamage, null, { ally: true, needsRage: true });
      break;
    case 'Senda del Corazón Salvaje':
      for (const [animal, effect] of [['Oso', 'Resiste el daño salvo fuerza, necrótico, psíquico y radiante.'],
        ['Águila', 'Puedes correr y destrabarte al entrar en furia.'], ['Lobo', 'Ayuda a atacar a enemigos a 1,5 m de ti.']]) {
        activate('Furia · ' + animal, effect, 'Furia', 'rage', 1);
      }
      break;
    case 'Colegio del Conocimiento':
      add('Palabras cortantes', 'Reacción. Resta el resultado a una prueba, ataque o daño enemigo.', 'subtract', [bard], 0, inspiration);
      break;
    case 'Colegio del Valor':
      note('Inspiración de combate · d' + bard + ' para la defensa o el daño del aliado inspirado.');
      add('Inspirar en combate', 'Entrega un d' + bard + ' a un aliado que pueda verte u oírte.', 'inspire', [], bard, inspiration, { ally: true });
      if (n >= 6) note('Dos ataques al Atacar. Puedes sustituir uno por un truco.');
      break;
    case 'Colegio de la Danza':
      note('Sin armadura ni escudo · CA ' + (10 + des + car) + '. Golpe sin armas ' + signed(pb + des) + ' al ataque.');
      add('Golpe de danza', 'Daño de un golpe sin armas que haya impactado.', 'damage', [bard], des);
      if (n >= 6) add('Juego de pies en equipo', 'Suma este resultado a la iniciativa del grupo cercano.', 'bonus', [bard], 0, inspiration);
      break;
    case 'Colegio del Glamour':
      add('Manto de inspiración', 'Elige otros aliados a 18 m. Cada uno puede moverse con su reacción.', 'temp', [bard], 0, inspiration,
        { ally: true, targets: Math.max(1, car), multiplier: 2 });
      break;
    case 'Dominio de la Vida':
      add('Preservar la vida', 'Reparte hasta ' + n * 5 + ' PG entre criaturas maltrechas a 9 m. Cada una puede llegar a la mitad de sus PG.', 'preserve', [], n * 5, channel);
      break;
    case 'Dominio de la Luz':
      add('Resplandor del alba', 'Radio 9 m. CON CD ' + dc(sab) + ' para recibir la mitad de daño radiante.', 'damage', [10, 10], n, channel);
      if (n >= 6) add('Destello protector', 'Reacción. Desventaja al ataque y PG temporales para el objetivo.', 'temp', [6, 6], sab, 'Destello protector');
      else spend('Destello protector', 'Reacción. Impón desventaja a un ataque a 9 m.', 'Destello protector');
      break;
    case 'Dominio del Engaño':
      activate('Invocar duplicidad', 'Acción adicional. Sitúa tu doble a 9 m.', channel, 'duplicate', 1);
      break;
    case 'Dominio de la Guerra':
      add('Golpe guiado', 'Después de fallar un ataque. Suma el bono a la tirada.', 'bonus', [], 10, channel);
      spend('Sacerdote de guerra', 'Ataque adicional con arma o sin armas.', 'Sacerdote de guerra');
      break;
    case 'Círculo de la Luna':
      add('Forma lunar', 'Al transformarte, usa la mejor CA entre la bestia y ' + (13 + sab) + '. VD máximo ' + Math.floor(n / 3) + '.', 'temp', [], n * 3, shape, { self: true });
      if (n >= 14) add('Resplandor lunar', 'Una vez por turno, al impactar transformado.', 'damage', [10, 10]);
      break;
    case 'Círculo de la Tierra':
      add('Auxilio de la tierra', 'Cura a una criatura y tira daño necrótico en el área. CON CD ' + dc(sab) + ' para recibir la mitad.', 'land', die(6, n >= 14 ? 4 : n >= 10 ? 3 : 2), 0, shape);
      break;
    case 'Círculo del Mar':
      if (hero.subclassEffects?.sea) add('Oleada posterior', 'CON CD ' + dc(sab) + ' para evitar el daño.', 'damage', die(6, Math.max(1, sab)));
      else add('Ira del mar', 'Activación. CON CD ' + dc(sab) + ' o daño de frío y posible empujón.', 'damage', die(6, Math.max(1, sab)), 0, shape, { mode: 'sea', minutes: 10 });
      break;
    case 'Círculo de las Estrellas':
      for (const form of ['Arquero', 'Cáliz', 'Dragón']) {
        if (hero.subclassEffects?.stars?.form === form) {
          if (form === 'Arquero') add(form, 'Tras impactar con ataque de conjuro ' + signed(sab + pb) + '.', 'damage', die(8, n >= 10 ? 2 : 1), sab);
          if (form === 'Cáliz') add(form, 'Tras curar con un espacio de conjuro.', 'heal', die(8, n >= 10 ? 2 : 1), sab);
          if (form === 'Dragón') note('Mínimo 10 en el d20 de concentración y pruebas de Inteligencia o Sabiduría.');
        } else activate('Forma · ' + form, 'Activa esta constelación en lugar de la anterior.', shape, 'stars', 10, { form });
      }
      break;
    case 'Cazador':
      add('Azote de colosos', 'Si elegiste esta técnica, una vez por turno contra una criatura herida al impactar con arma.', 'damage', [8]);
      break;
    case 'Señor de las Bestias':
      for (const [type, hp] of [['Tierra', 5], ['Mar', 5], ['Cielo', 4]]) {
        add('Bestia · ' + type, 'CA ' + (13 + sab) + ' · ' + hp * (n + 1) + ' PG · Ataque ' + signed(sab + pb) + '. Tira el daño de su golpe.', 'damage', [type === 'Cielo' ? 4 : 8], 3 + sab);
      }
      break;
    case 'Errante Feérico':
      note('Pruebas de Carisma ' + signed(Math.max(1, sab)) + ' adicional.');
      add('Golpes temibles', 'Daño psíquico con arma, una vez por criatura y turno.', 'damage', [n >= 11 ? 6 : 4], 0, null, { oncePerTarget: true });
      break;
    case 'Acechador de las Sombras':
      note('Iniciativa ' + signed(sab) + ' adicional por Sabiduría.');
      add('Golpe aterrador', 'Daño psíquico al impactar con arma, una vez por turno.', 'damage', n >= 11 ? [8, 8] : [6, 6], 0, 'Golpe aterrador');
      break;
    case 'Campeón':
      note('Crítico con arma o sin armas desde ' + attackCriticalMinimum(hero, {}) + '. Ventaja en iniciativa y Atletismo con Fuerza.');
      if (n >= 18) add('Superviviente', 'Al inicio de tu turno si estás maltrecho y tienes al menos 1 PG.', 'heal', [], 5 + stat('con'), null, { self: true, bloodied: true });
      break;
    case 'Caballero Arcano':
    case 'Bribón Arcano': magic(); break;
    case 'Maestro de Batalla': {
      const size = n >= 18 ? 12 : n >= 10 ? 10 : 8;
      note('CD de maniobras ' + dc(Math.max(stat('fue'), des)) + '.');
      add('Maniobra de daño', 'Cuando la maniobra añade el dado al daño del impacto.', 'damage', [size], 0, 'Dados de superioridad');
      add('Ataque de precisión', 'Añade el resultado al ataque fallido.', 'bonus', [size], 0, 'Dados de superioridad');
      break;
    }
    case 'Guerrero Psiónico':
      add('Golpe psiónico', 'Una vez por turno tras infligir daño con arma a 9 m. Daño de fuerza.', 'damage', [psi], int, 'Dados de energía psiónica (Guerrero)', { separate: true });
      add('Campo protector', 'Reacción. Reduce daño antes de aplicarlo a ti o a un aliado a 9 m.', 'subtract', [psi], int, 'Dados de energía psiónica (Guerrero)');
      break;
    case 'Linaje Dracónido': note('Resistencia dracónica · +' + n + ' PG de clase y CA sin armadura ' + (10 + des + car) + '.'); break;
    case 'Magia Salvaje':
      add('Oleada de magia', 'Tras usar un espacio de hechicero. Con un 20, consulta la tabla de magia salvaje.', 'surge', [20]);
      if (n >= 6) add('Torcer la suerte', 'Reacción. Suma o resta el resultado a la prueba de otra criatura.', 'bonus', [4], 0, points);
      break;
    case 'Hechicería Mecánica':
      spend('Restaurar el equilibrio', 'Reacción. Anula ventaja o desventaja antes de tirar.', 'Restaurar el equilibrio');
      if (n >= 6) add('Bastión de la ley', 'Cada punto genera un dado de protección. Tira al reducir el daño.', 'subtract', [8], 0, points, { variable: 5 });
      break;
    case 'Hechicería Aberrante':
      telepathy('Habla telepática');
      note('Vínculo telepático · ' + n + ' minutos. Alcance inicial 9 m. CD de hechicero ' + dc(car) + '.');
      if (n >= 6) for (let i = 1; i <= Math.min(5, Math.ceil(n / 2)); i++) spend('Hechicería psiónica · nivel ' + i, 'Solo para un conjuro psiónico de ese nivel. Sustituye el espacio.', points, i);
      break;
    case 'Escuela de Abjuración': note('Protección arcana · ' + (hero.arcaneWard || 0) + '/' + (2 * n + int) + ' PG. Se activa al gastar un espacio de abjuración.'); break;
    case 'Escuela de Adivinación':
      if (!hero.portents) add('Portento', 'Tira después de un descanso largo para reservar tus resultados.', 'portents', die(20, n >= 14 ? 3 : 2));
      else {
        note('Portentos · ' + (hero.portents.length ? hero.portents.join(' · ') : 'Agotados hasta el descanso largo.'));
        hero.portents.forEach((value, index) => add('Sustituir por ' + value + ' · ' + (index + 1), 'Antes de tirar, sustituye un d20 por este resultado.', 'portent', [], value, null, { index }));
      }
      break;
    case 'Escuela de Evocación':
      add('Truco potente', 'Si el truco falla o superan la salvación, introduce el daño total para aplicar la mitad.', 'half');
      if (n >= 6) note('Esculpir conjuros · Protege hasta 1 + nivel del conjuro de evocación.');
      if (n >= 10) add('Evocación potenciada', 'Añade Inteligencia a una tirada de daño de una evocación de mago.', 'bonus', [], int);
      break;
    case 'Escuela de Ilusión':
      add('Ilusiones mejoradas', 'Omite los componentes verbales. Introduce el alcance original en metros. CD ' + dc(int) + '.', 'range');
      if (n >= 10) spend('Yo ilusorio', 'Reacción. Convierte en fallo un ataque que te impacta.', 'Yo ilusorio');
      break;
    case 'Camino de la Mano Abierta':
      note('Ráfaga de golpes · CD ' + dc(sab) + ' con Fuerza para evitar empujón o Destreza para evitar derribo.');
      add('Derribar', 'Tras impactar con Ráfaga de golpes, confirma el fallo de DES CD ' + dc(sab) + '.', 'condition', [], 0, null, { condition: 'Derribado' });
      if (n >= 6) add('Plenitud corporal', 'Acción adicional. Recupera PG.', 'heal', [monk], sab, 'Plenitud corporal', { self: true });
      break;
    case 'Camino de la Sombra': activate('Oscuridad', 'Lanza Oscuridad con concentración sin gastar espacio.', focus, 'darkness', 10); break;
    case 'Camino de la Misericordia':
      add('Mano sanadora', 'Toca a una criatura para curarla.', 'heal', [monk], sab, focus);
      add('Mano dañina', 'Daño necrótico al impactar sin armas una vez por turno.', 'damage', [monk], sab, focus);
      break;
    case 'Camino de los Elementos':
      activate('Sintonía elemental', '+3 m a golpes sin armas. Fuerza CD ' + dc(sab) + ' para evitar desplazamiento.', focus, 'elements', 10);
      if (n >= 6) add('Estallido elemental', 'Destreza CD ' + dc(sab) + ' para recibir la mitad.', 'damage', die(monk, 3), 0, focus, { cost: 2 });
      break;
    case 'Juramento de Devoción': activate('Arma sagrada', 'Al atacar, +' + Math.max(1, car) + ' al impacto con el arma cuerpo a cuerpo que empuñas.', oath, 'sacred', 10); break;
    case 'Juramento de Venganza': activate('Voto de enemistad', 'Ventaja al atacar al objetivo elegido.', oath, 'vow', 1); break;
    case 'Juramento de los Antiguos': add('Ira de la naturaleza', 'Fuerza CD ' + dc(car) + '. Aplica el estado a quienes fallen la salvación.', 'condition', [], 0, oath, { condition: 'Restringido', area: true }); break;
    case 'Juramento de Gloria': add('Castigo inspirador', 'Tras un castigo divino, reparte esta reserva de PG temporales entre criaturas a 9 m.', 'share', [8, 8], n, oath); break;
    case 'Ladrón': note('Trepa a tu velocidad. Salto con carrera · ' + jumpDistances(hero).longJump + ' m usando la mejor de Fuerza y Destreza.'); break;
    case 'Asesino':
      note('Ventaja en iniciativa. Ventaja en la primera ronda contra quien aún no haya actuado.');
      add('Asesinar', 'Al infligir daño furtivo en la primera ronda.', 'damage', [], n);
      break;
    case 'Cuchillo del Alma':
      add('Hoja psíquica', 'Tras impactar con la hoja principal. Ataque ' + signed(pb + Math.max(des, stat('fue'))) + '.', 'damage', [6], Math.max(des, stat('fue')));
      add('Hoja secundaria', 'Acción adicional después de la hoja principal.', 'damage', [4], Math.max(des, stat('fue')));
      spend('Susurros psíquicos', 'Hasta ' + pb + ' criaturas. Primera conexión gratuita tras un descanso largo.',
        resourceBalance(hero, 'Susurros psíquicos gratuitos')?.current ? 'Susurros psíquicos gratuitos' : 'Dados de energía psiónica (Pícaro)');
      break;
    case 'El Celestial':
      add('Luz curativa', 'Acción adicional. Cura a una criatura a 18 m.', 'heal', [6], 0, 'Luz curativa', { variable: Math.max(1, car) });
      break;
    case 'El Infernal':
      add('Bendición del Oscuro', 'Cuando derribas a un enemigo o un enemigo a 3 m cae a 0 PG.', 'temp', [], Math.max(1, n + car), null, { self: true });
      if (n >= 6) add('Suerte del Oscuro', 'Mejora una prueba o salvación después de ver el d20.', 'bonus', [10], 0, 'Suerte del Oscuro');
      break;
    case 'El Archifey':
      add('Paso refrescante', 'Paso brumoso sin gastar espacio. Elige quién obtiene PG temporales al llegar.', 'temp', [10], 0, 'Pasos feéricos');
      spend('Paso provocador', 'Paso brumoso sin gastar espacio. Sabiduría CD ' + dc(car) + ' para evitar la provocación.', 'Pasos feéricos');
      break;
    case 'El Gran Antiguo':
      telepathy('Mente despierta');
      note('CD de brujo ' + dc(car) + '. Puedes convertir el daño de brujo en psíquico.');
      break;
    default: return null;
  }
  return { sub, name, level: n, passive, actions };
}

export function subclassKits(hero) {
  const { classes, valid } = classInfo(hero);
  if (!valid) return [];
  return classes.filter(c => c.level >= 3 && SUBCLASSES[c.name]?.includes(c.subclass))
    .map(c => kit(hero, c)).filter(Boolean);
}

export function grantedNames(hero) {
  const ids = grantedSpells(hero);
  return SPELLS.filter(sp => ids.has(sp.id)).map(sp => sp.name);
}

const once = new Set(['Frenesí', 'Furia divina', 'Fuerza vital', 'Golpe psiónico', 'Mano dañina',
  'Azote de colosos', 'Golpe aterrador', 'Oleada de magia', 'Asesinar', 'Superviviente', 'Oleada posterior', 'Resplandor lunar']);
const onceTargets = new Set(['Golpes temibles']);
export const isRaging = (hero) => Boolean(hero?.conditions?.includes('Furia') || hero?.subclassEffects?.rage);
export const benefitTypes = ['temp', 'heal', 'land', 'preserve', 'inspire'];

export function tempDistribution(action, rolls, shares, allies) {
  const budget = action.bonus + sum(rolls);
  const chosen = Object.entries(shares || {}).filter(([, amount]) => amount !== 0);
  if (!chosen.length) return { budget, error: 'Asigna PG temporales a una o más criaturas.' };
  if (chosen.some(([id, amount]) => !Number.isInteger(amount) || amount < 1 ||
    !allies.some(c => c.id === id && !c.dead && !c.deathSaves?.dead))) {
    return { budget, error: 'Revisa los objetivos y las cantidades del reparto.' };
  }
  const left = budget - sum(chosen.map(([, amount]) => amount));
  return { budget, left, chosen, error: left < 0 ? 'Has superado la reserva de PG temporales.' : '' };
}

export function endFeature(hero, mode) {
  const effects = { ...hero.subclassEffects };
  const previous = effects[mode];
  if (!previous) return hero;
  delete effects[mode];
  const next = { ...hero, subclassEffects: effects };
  return mode === 'darkness' && previous.id === hero.concentrationId ? endConcentration(next) : next;
}

// El tiempo de juego avanza por rondas y por el reloj del DM, nunca por tiempo real.
export function advanceFeatures(hero, rounds) {
  if (!Number.isInteger(rounds) || rounds <= 0) return hero;
  let next = hero;
  for (const [key, state] of Object.entries(hero.subclassEffects || {})) {
    const remaining = state.remaining - rounds;
    if (!(remaining > 0) || (key === 'darkness' && state.id !== hero.concentrationId)) {
      next = endFeature(next, key);
    } else {
      next = { ...next, subclassEffects: { ...next.subclassEffects, [key]: { ...state, remaining } } };
    }
  }
  if (hero.combatInspiration?.remaining) {
    const remaining = hero.combatInspiration.remaining - rounds;
    next = { ...next, combatInspiration: remaining > 0 ? { ...hero.combatInspiration, remaining } : null };
  }
  return next;
}

export function featureInputError(hero, action, input, enemies) {
  if (input.damageType && !action.types?.includes(input.damageType)) return 'Revisa el tipo de daño.';
  if (action.areaDamage) {
    for (const [id, outcome] of Object.entries(input.saves || {})) {
      if (!outcome) continue;
      if (!['failed','saved'].includes(outcome) || !enemies.some(e => e.id === id && e.hp > 0 && isEncounterEnemy(e)))
        return 'Revisa los objetivos y las salvaciones antes de tirar.';
    }
  } else if (input.enemy && !enemies.some(e => e.id === input.enemy && e.hp > 0 && isEncounterEnemy(e))) {
    return 'El objetivo ya no está disponible.';
  }
  if (action.mode === 'sacred' && !hero.attacks?.some(a => isMeleeWeapon(a) && a.name === input.weapon))
    return 'Elige un arma cuerpo a cuerpo de tus ataques.';
  if (action.link && !String(input.link || '').trim()) return 'Indica la criatura con la que enlazas.';
  if (action.mode === 'vow' && !enemies.some(e => e.id === input.enemy)) return 'Elige un enemigo desde la mesa del DM.';
  if (action.effect === 'condition') {
    const ids = input.failed;
    if (!Array.isArray(ids) || (!action.area && ids.length !== 1) || (!ids.length && !input.savedAll) ||
      new Set(ids).size !== ids.length || ids.some(id => !enemies.some(e => e.id === id && !e.conditions?.includes(action.condition))))
      return 'Marca los objetivos que fallaron la salvación en la mesa del DM.';
  }
  if (['range','half'].includes(action.effect) && (!Number.isFinite(input.value) || input.value < 0 ||
    input.value > 9999 || (action.effect === 'half' && !Number.isInteger(input.value)))) return 'Introduce un valor válido.';
  return '';
}

export function actionPlan(hero, action, { count = 1, critical = false, turn, round, enemy } = {}) {
  if (!action) return { error: 'La especialización ha cambiado.' };
  if (action.mode === 'darkness' && (hero.concentration || hero.conditions?.includes('Concentración')))
    return { error: 'Termina la concentración actual antes de lanzar Oscuridad.' };
  if (hero.dead || hero.deathSaves?.dead || effectiveRollMode(hero, 'attack').cannotAct)
    return { error: 'No puedes actuar en tu estado actual.' };
  if (action.bloodied && effectiveCurrentHp(hero) * 2 > effectiveMaxHp(hero))
    return { error: 'Solo disponible con la mitad de PG o menos.' };
  if (action.title === 'Asesinar' && round > 1) return { error: 'Solo disponible en la primera ronda.' };
  if (action.needsRage && !isRaging(hero))
    return { error: 'Solo disponible mientras estás en furia.' };
  if (turn && hero.featureTurn?.id === turn && once.has(action.title) && hero.featureTurn.used.includes(action.key))
    return { error: 'Ya utilizaste el rasgo este turno.' };
  if (turn && hero.featureTurn?.id === turn && onceTargets.has(action.title) &&
      (hero.featureTurn?.targets?.[action.key] || []).includes(action.oncePerTarget ? (enemy || '*') : '*'))
    return { error: 'Ya utilizaste el rasgo contra ese objetivo este turno.' };
  if (!Number.isInteger(count) || count < 1 || count > (action.variable || 1))
    return { error: 'Revisa la cantidad de dados.' };
  const cost = action.cost * count;
  if (action.pool && !(action.balance?.current >= cost))
    return { error: 'Necesitas ' + cost + ' de ' + action.pool + '. Revisa tus recursos o descansa.' };
  const canCrit = action.effect === 'damage' && !action.separate && !!action.dice.length &&
    !['Ira del mar', 'Oleada posterior', 'Resplandor del alba', 'Estallido elemental'].includes(action.title);
  const multiple = (canCrit && critical) || action.effect === 'land' ? 2 : 1;
  const dice = Array.from({ length: count * multiple }, () => action.dice).flat();
  const formula = dice.length ? dice.length + 'd' + dice[0] + (action.bonus ? signed(action.bonus) : '') : String(action.bonus);
  return { dice, cost, canCrit, formula: action.multiplier ? '(' + formula + ') × ' + action.multiplier : formula };
}

// Revalida al confirmar. El resultado contiene todos los cambios del grupo en una sola transición.
export function resolveSubclassAction(roster, actorId, input, enemies = []) {
  const hero = roster.find(c => c.id === actorId);
  if (!hero || !input.id || hero.lastFeature?.id === input.id || hero.featureHistory?.includes(input.id)) return { error: 'Esta acción ya se resolvió o la ficha cambió.' };
  const action = subclassKits(hero).flatMap(k => k.actions).find(a => a.key === input.key);
  const plan = actionPlan(hero, action, input);
  if (plan.error) return plan;
  const error = featureInputError(hero, action, input, enemies);
  if (error) return { error };
  const { rolls = [], targets = [], turn } = input;
  if (!Array.isArray(targets)) return { error: 'Revisa los objetivos.' };
  if (!Array.isArray(rolls) || rolls.length !== plan.dice.length ||
      plan.dice.some((s, i) => !Number.isInteger(rolls[i]) || rolls[i] < 1 || rolls[i] > s))
    return { error: 'La tirada no coincide con los dados de este rasgo.' };
  const { effect, title, pool, bonus } = action;
  const recipientIds = action.self ? [actorId] : targets;
  const recipients = recipientIds.map(id => roster.find(c => c.id === id));
  if (benefitTypes.includes(effect)) {
    if (!recipients.length || recipients.length > (action.targets || (effect === 'preserve' ? roster.length : 1)) ||
        new Set(recipientIds).size !== recipients.length || recipients.some(c => !c || c.dead || c.deathSaves?.dead || (action.ally && c.id === actorId)))
      return { error: 'Elige un objetivo válido.' };
    if (effect === 'inspire' && recipients[0].combatInspiration) return { error: 'El aliado ya tiene un dado de inspiración.' };
    if ((effect === 'heal' || effect === 'preserve') && recipients.some(c =>
      effectiveCurrentHp(c) >= Math.floor(effectiveMaxHp(c) / (effect === 'preserve' ? 2 : 1))))
      return { error: 'El objetivo ya alcanzó el límite de curación.' };
  }
  const allocation = effect === 'share' ? tempDistribution(action, rolls, input.shares, roster) : null;
  if (allocation?.error) return { error: allocation.error };
  const contextual = Number.isFinite(input.roll) || Number.isFinite(input.damage) ||
    (action.title === 'Restaurar el equilibrio' && ['adv', 'dis'].includes(input.mode));
  if (action.title === 'Torcer la suerte' && contextual && !['bonus', 'penalty'].includes(input.choice))
    return { error: 'Elige si sumas o restas el resultado.' };
  let next = pool ? spendResource(hero, pool, plan.cost) : { ...hero };
  if (!next) return { error: 'Recursos insuficientes.' };
  const total = (sum(rolls) + bonus) * (action.multiplier || 1);
  const amount = Math.max(0, effect === 'land' ? sum(rolls.slice(0, rolls.length / 2)) : total);
  let modifier = null;
  if (contextual) {
    const modifierValue = title === 'Campo protector' ? Math.max(1, amount) : amount;
    if (action.title === 'Restaurar el equilibrio') {
      modifier = { kind: 'mode', before: input.mode, after: 'normal', amount: 0, action: title };
    } else if (Number.isFinite(input.roll)) {
      const sign = action.title === 'Torcer la suerte' ? (input.choice === 'penalty' ? -1 : 1)
        : effect === 'subtract' ? -1 : 1;
      const delta = sign * modifierValue;
      modifier = { kind: 'roll', before: input.roll, delta, after: input.roll + delta, amount: modifierValue, sign, action: title };
    } else if (Number.isFinite(input.damage)) {
      const before = Math.max(0, input.damage);
      const reduction = title === 'Yo ilusorio' ? before : Math.min(before, Math.max(0, modifierValue));
      modifier = { kind: 'damage', before, reduction, after: before - reduction, amount: modifierValue, action: title,
        ...(title === 'Yo ilusorio' ? { negated: true } : {}) };
    }
  }
  const damage = effect === 'land' ? sum(rolls.slice(rolls.length / 2)) : effect === 'half' ? Math.floor(input.value / 2) : effect === 'damage' ? amount : 0;
  const notes = [title];
  if (pool) notes.push(pool + ' −' + plan.cost);
  if (action.mode) {
    const state = { title, id: input.id, remaining: action.minutes * 10 };
    if (action.link) state.label = input.link.trim().slice(0, 60);
    if (action.form) state.form = action.form;
    if (action.mode === 'sacred') state.label = state.weapon = input.weapon;
    if (action.mode === 'vow') {
      state.enemy = input.enemy;
      state.label = enemies.find(e => e.id === input.enemy).name;
    }
    if (action.mode === 'darkness') {
      next.concentration = title;
      next.concentrationId = input.id;
    }
    next.subclassEffects = { ...next.subclassEffects, [action.mode]: state };
    if (state.label) notes.push(state.label);
    notes.push('Hasta ' + action.minutes + ' min');
  }
  if (effect === 'condition') notes.push(action.condition + ' · ' + input.failed.length + ' objetivos');
  else if (effect === 'range') notes.push('Alcance · ' + (input.value >= 3 ? input.value + 18 : input.value) + ' m');
  else if (effect === 'portents') {
    next.portents = [...rolls];
    notes.push('Reservados ' + rolls.join(', '));
  } else if (effect === 'portent') {
    next.portents = hero.portents.filter((_, i) => i !== action.index);
    notes.push('Usa ' + bonus + ' en lugar del d20.');
  } else if (effect === 'surge') notes.push(rolls[0] === 20 ? '¡Oleada! Consulta la tabla de magia salvaje.' : 'Sin oleada · ' + rolls[0]);
  else if (effect === 'subtract') notes.push('Reduce en ' + amount);
  else if (effect === 'bonus') notes.push('Modificador ' + signed(total));
  if (modifier?.kind === 'roll') notes.push('Tirada ' + modifier.before + ' → ' + modifier.after);
  else if (modifier?.kind === 'damage') notes.push('Daño ' + modifier.before + ' → ' + modifier.after);
  else if (modifier?.kind === 'mode') notes.push('Ventaja y desventaja anuladas');
  else if (effect === 'share') notes.push('Repartidos ' + (amount - allocation.left) + ' de ' + amount + ' PG temporales');
  else if (effect === 'use') notes.push(action.hint);
  const hits = [];
  if (damage || effect === 'half') {
    const type = input.damageType || action.types?.[0];
    notes.push(damage + ' de daño base' + (type ? ' · ' + type : ''));
    for (const enemy of enemies) {
      const outcome = action.areaDamage ? input.saves?.[enemy.id] : enemy.id === input.enemy ? 'failed' : null;
      if (!outcome) continue;
      const raw = outcome === 'saved' ? Math.floor(damage / 2) : damage;
      hits.push({ target: enemy, damage: adjustedDamage(enemy, raw, type) });
    }
  }
  if (turn && (once.has(title) || onceTargets.has(title))) {
    const sameTurn = hero.featureTurn?.id === turn;
    const targets = sameTurn ? { ...(hero.featureTurn.targets || {}) } : {};
    if (onceTargets.has(title)) {
      const targetKey = action.oncePerTarget ? (input.enemy || '*') : '*';
      targets[action.key] = [...new Set([...(targets[action.key] || []), targetKey])];
    }
    next.featureTurn = { id: turn,
      used: [...new Set([...(sameTurn ? hero.featureTurn.used : []),
        ...(once.has(title) ? [action.key] : [])])],
      ...(Object.keys(targets).length ? { targets } : {}),
    };
  }
  const updates = new Map([[actorId, next]]);
  for (const [id, share] of allocation?.chosen || []) {
    const before = updates.get(id) || roster.find(c => c.id === id);
    const temp = Math.max(before.hp.temp || 0, share);
    updates.set(id, { ...before, hp: { ...before.hp, temp } });
    notes.push(before.name + ' · ' + temp + ' PG temporales');
  }
  if (benefitTypes.includes(effect)) {
    let budget = amount;
    for (const target of recipients) {
      const before = updates.get(target.id) || target;
      if (effect === 'inspire') {
        updates.set(target.id, { ...before, combatInspiration: { name: hero.name, die: bonus, remaining: 600 } });
        notes.push(target.name + ' recibe 1d' + bonus);
      } else if (effect === 'temp') {
        const temp = Math.max(before.hp.temp || 0, amount);
        updates.set(target.id, { ...before, hp: { ...before.hp, temp } });
        notes.push(target.name + ' · ' + temp + ' PG temporales');
      } else {
        const points = effect === 'preserve' ? Math.min(budget, Math.floor(effectiveMaxHp(before) / 2) - effectiveCurrentHp(before)) : amount;
        const after = healCharacter(before, points);
        const gain = effectiveCurrentHp(after) - effectiveCurrentHp(before);
        updates.set(target.id, after);
        notes.push(target.name + ' +' + gain + ' PG');
        budget -= gain;
      }
    }
  }
  const message = notes.join(' · ');
  updates.set(actorId, { ...updates.get(actorId), lastFeature: { id: input.id, message },
    featureHistory: [...(hero.featureHistory || []).slice(-31), input.id] });
  return { characters: roster.map(c => updates.get(c.id) || c), message, damage, hits, modifier,
    conditions: effect === 'condition' ? input.failed.map(id => ({ id, condition: action.condition })) : [] };
}
