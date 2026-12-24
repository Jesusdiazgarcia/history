import { featChoicesFor, hasFeat } from '../../utils/featRules';
import { profBonus } from '../../utils/character';

// [id, nombre, fuera de combate, texto(datos)]
const ACTIONS = [
  ['cargador', 'Cargador', 0, () => 'Correr: +3 m. Tras 3 m en línea recta y acertar cuerpo a cuerpo (1/turno): +1d8 (se suma solo en la mesa táctica) o empujas 3 m.'],
  ['luchador', 'Apresador', 0, () => '1/turno, sin armas: daño y agarre a la vez. Ventaja contra quien agarras; arrastrarlo no cuesta más si no es mayor que tú.'],
  ['experto-ballestas', 'Experto en ballestas', 0, () => 'Sin recarga ni desventaja a 1,5 m. Suma tu modificador al ataque extra con ballesta ligera.'],
  ['aplastador', 'Triturador', 0, () => '1/turno, daño contundente: mueve 1,5 m al objetivo (máx. un tamaño mayor). Con crítico, hay ventaja contra él hasta tu próximo turno.'],
  ['duelista-defensivo', 'Duelista defensivo', 0, d => `Reacción al recibir un golpe cuerpo a cuerpo, con arma sutil: +${d.pb} CA contra cuerpo a cuerpo hasta tu turno.`],
  ['luchador-dos-armas', 'Combatiente con dos armas', 0, () => 'Con arma ligera: ataque extra como acción adicional con otra arma sin “a dos manos”. Sin modificador positivo al daño.'],
  ['gran-maestro-armas', 'Maestro en armas pesadas', 0, d => `Arma pesada: +${d.pb} daño (se suma solo). Tras crítico o dejar a 0 PG cuerpo a cuerpo: ataque como acción adicional.`],
  ['azote-magos', 'Azote de magos', 0, () => 'Al dañar a quien se concentra, salva con desventaja. 1/descanso: convierte en éxito un fallo de INT, SAB o CAR.'],
  ['maestro-astil', 'Armas de asta', 0, () => 'Tras atacar: acción adicional, 1d4 contundente con el otro extremo. Reacción: ataca a quien entra en tu alcance.'],
  ['perforador', 'Perforador', 0, () => '1/turno: repite un dado de daño perforante. Crítico perforante: tira un dado de daño más.'],
  ['envenenador', 'Envenenador', 0, d => `Tu daño de veneno ignora resistencia. Dosis: ${d.pb} (1 h y 50 po); salvación CON CD ${d.dc} o 2d8 y envenenado.`],
  ['tirador-certero', 'Tirador de primera', 0, () => 'A distancia: sin cobertura media ni 3/4, sin desventaja a 1,5 m ni a largo alcance.'],
  ['maestro-escudos', 'Maestro en escudos', 0, d => `1/turno tras acertar a 1,5 m: salvación FUE CD ${8 + d.mod('fue') + d.pb} o empujas 1,5 m o derribas. Reacción: ningún daño al superar una salvación de DES.`],
  ['telequinetico', 'Telequinético', 0, d => `Acción adicional, 9 m: salvación FUE CD ${d.dc} o lo mueves 1,5 m. Mano de mago sin componentes V/S.`],
  ['centinela', 'Centinela', 0, () => 'Ataque de oportunidad si alguien a 1,5 m se destraba o golpea a otro. Si aciertas, su velocidad es 0 este turno.'],
  ['conjurador-guerra', 'Lanzador en combate', 0, () => 'Reacción: conjuro de 1 acción en vez de ataque de oportunidad. Haces gestos somáticos con armas o escudo.'],
  ['actor', 'Actor', 1, d => `Disfrazado: ventaja en Engaño e Interpretación. Imitar voces: Perspicacia CD ${8 + d.mod('car') + d.pb}.`],
  ['chef', 'Chef', 1, d => `Descanso corto: hasta ${4 + d.pb} criaturas curan +1d8 al gastar dados de golpe. ${d.pb} tentempiés de ${d.pb} PG temporales.`],
  ['lider-inspirador', 'Líder inspirador', 1, d => `Tras un descanso: hasta 6 aliados ganan ${d.level + d.mod(d.ability || 'car')} PG temporales.`],
  ['mente-aguda', 'Mente aguda', 1, () => 'Estudiar es una acción adicional.'],
  ['telepatico', 'Telepático', 1, () => 'Hablas en la mente a 18 m. Detectar pensamientos 1 vez por descanso largo sin espacio.'],
  ['lanzador-rituales', 'Lanzador ritual', 1, () => '1 vez por descanso largo: lanza un ritual preparado en su tiempo normal, sin espacio.'],
  ['tocado-hadas', 'Influencia feérica', 1, () => 'Paso brumoso y tu conjuro elegido: 1 vez gratis cada uno por descanso largo.'],
  ['tocado-sombras', 'Influencia sombría', 1, () => 'Invisibilidad y tu conjuro elegido: 1 vez gratis cada uno por descanso largo.'],
];

export default function FeatActions({ char }) {
  const owned = ACTIONS.filter(([id]) => hasFeat(char, id));
  if (!owned.length) return null;
  const mod = key => Math.floor(((Number(char.stats?.[key]) || 10) - 10) / 2);
  return (
    <details className="panel flex flex-col gap-sm rounded-lg border border-accent-gold/30 p-sm">
      <summary className="epic-heading min-h-11 cursor-pointer text-title-md text-accent-gold">Tus dotes en juego ({owned.length})</summary>
      {['En combate', 'Fuera de combate'].map((title, out) => {
        const list = owned.filter(action => action[2] === out);
        return list.length > 0 && (
          <div key={title}>
            <h4 className="text-label-sm text-text-muted">{title}</h4>
            {list.map(([id, name, , text]) => {
              const ability = featChoicesFor(char, id).ability;
              const pb = profBonus(char.level);
              const data = { pb, mod, ability, level: Number(char.level) || 1,
                dc: 8 + pb + (ability ? mod(ability) : Math.max(mod('int'), mod('sab'), mod('car'), mod('des'))) };
              return (
                <p key={id} className="mt-xs border-l-2 border-accent-gold/60 pl-sm text-body-sm">
                  <strong className="text-accent-gold">{name}. </strong>{text(data)}
                </p>
              );
            })}
          </div>
        );
      })}
    </details>
  );
}
