import Icon from './Icon';

const RULE_HINTS = {
  PG: 'Puntos de golpe. Si llegas a cero, revisa las salvaciones contra muerte antes de actuar.',
  Ventaja: 'Tira dos d20 y usa el mayor. Con desventaja usas el menor. Si tienes ambas, usa un solo d20.',
  Reacción: 'Respuesta a un desencadenante, incluso fuera de tu turno. La recuperas al empezar tu siguiente turno.',
  Acción: 'En tu turno puedes atacar, ayudar o esquivar, entre otras opciones. También puedes moverte.',
  Cobertura: 'La cobertura media suma 2 a la CA. Tres cuartos de cobertura suman 5.',
  'Dados de golpe': 'Durante un descanso corto puedes gastarlos para recuperar PG. El modificador de Constitución se aplica a cada tirada.',
  CON: 'Constitución. Influye en tus puntos de golpe y en las salvaciones para mantener la concentración.',
  Truco: 'Un conjuro de nivel cero que puedes lanzar sin gastar espacios.',
  CA: 'Clase de Armadura: un ataque impacta si su total iguala o supera este valor.',
  CD: 'Clase de Dificultad: número que debes igualar o superar con una prueba o salvación.',
  Concentración: 'Solo mantienes un conjuro de concentración a la vez. Al recibir daño, salva de Constitución contra CD 10 o la mitad del daño, lo que sea mayor.',
  Ranuras: 'Los conjuros de nivel gastan una ranura; los trucos no. Su recuperación depende de tu clase y del tipo de descanso.',
};

export default function RuleHint({ term, label = term, className = '' }) {
  const definition = RULE_HINTS[term];
  if (!definition) throw new Error(`No hay una explicación rápida para «${term}».`);

  return (
    <details className={`min-w-0 ${className}`}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded px-1 text-label-sm font-semibold text-accent-gold underline-offset-2 hover:underline">
        <span>{label}</span>
        <Icon name="info_outline" size={15} />
      </summary>
      <div
        role="note"
        className="mt-1 max-w-[18rem] rounded border border-outline/30 bg-surface-2 p-sm text-label-sm leading-relaxed text-text-secondary"
      >
        {definition}
      </div>
    </details>
  );
}
