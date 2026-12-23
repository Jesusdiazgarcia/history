// Opciones de decisiones de clase según el Manual del Jugador 2024.
// Los nombres son los valores que se guardan en la ficha; no se preseleccionan.

export const FIGHTING_STYLES = {
  'Tiro con arco': 'Ganas +2 a las tiradas de ataque con armas a distancia.',
  'Lucha a ciegas': 'Tienes visión ciega hasta 3 m.',
  'Defensa': 'Mientras lleves una armadura ligera, media o pesada, ganas +1 a la CA.',
  'Duelo': 'Cuando empuñes un arma cuerpo a cuerpo con una mano y ninguna en la otra, ganas +2 a las tiradas de daño con esa arma.',
  'Combate con armas a dos manos': 'Cuando tires el daño de un ataque cuerpo a cuerpo con un arma a dos manos o versátil empuñada con ambas manos, trata cualquier 1 o 2 como un 3.',
  'Intercepción': 'Cuando una criatura que puedas ver acierte a otra a 1,5 m o menos de ti, como reacción reduces el daño en 1d10 + tu bonificador por competencia. Debes empuñar un arma sencilla o marcial o embrazar un escudo.',
  'Protección': 'Cuando una criatura que puedas ver ataque a otra que no seas tú a 1,5 m o menos de ti, como reacción impones desventaja a esa tirada y a las demás contra el objetivo hasta el inicio de tu siguiente turno si sigues a 1,5 m o menos. Debes embrazar un escudo.',
  'Combate con armas arrojadizas': 'Cuando aciertes con un ataque a distancia con un arma de la propiedad arrojadiza, ganas +2 a la tirada de daño.',
  'Combate con dos armas': 'Cuando realices el ataque adicional de un arma con la propiedad ligera, puedes sumar tu modificador por característica al daño si no lo sumas ya.',
  'Combate sin armas': 'Tu ataque sin armas inflige 1d6 + tu modificador por Fuerza; si no empuñas armas ni escudo, el dado es 1d8. Al inicio de cada uno de tus turnos infliges 1d4 de daño contundente a una criatura que tengas agarrada.',
  'Guerrero bendito': 'Aprendes 2 trucos de Clérigo que cuentan como conjuros de Paladín y usan Carisma.',
  'Guerrero druídico': 'Aprendes 2 trucos de Druida que cuentan como conjuros de Explorador y usan Sabiduría.',
};

// Nombres usados por versiones anteriores para conservar fichas ya guardadas.
export const LEGACY_FIGHTING_STYLE_ALIASES = {
  'Arquería': 'Tiro con arco',
  'Combate con armas grandes': 'Combate con armas a dos manos',
  'Lucha con armas arrojadizas': 'Combate con armas arrojadizas',
  'Lucha con dos armas': 'Combate con dos armas',
  'Lucha sin armas': 'Combate sin armas',
};

const GENERAL_FIGHTING_STYLES = Object.keys(FIGHTING_STYLES)
  .filter((style) => !['Guerrero bendito', 'Guerrero druídico'].includes(style));

export const FIGHTING_STYLES_BY_CLASS = {
  Guerrero: GENERAL_FIGHTING_STYLES,
  Paladín: [...GENERAL_FIGHTING_STYLES, 'Guerrero bendito'],
  Explorador: [...GENERAL_FIGHTING_STYLES, 'Guerrero druídico'],
};

export const MANEUVERS = {
  'Arremetida': 'Como acción adicional gastas un dado de supremacía para Correr. Si te mueves 1,5 m o más en línea recta justo antes de acertar con un ataque cuerpo a cuerpo este turno, sumas el dado al daño.',
  'Ataque amenazador': 'Al acertar, sumas el dado al daño y fuerzas una salvación de Sabiduría; si falla, el objetivo queda asustado hasta el final de tu siguiente turno.',
  'Ataque de barrido': 'Al acertar con un ataque cuerpo a cuerpo usando un arma o ataque sin armas, eliges otra criatura a 1,5 m o menos del objetivo y a tu alcance; sufre el dado de daño del mismo tipo si el ataque original le habría acertado.',
  'Ataque preciso': 'Cuando falles una tirada de ataque, gastas el dado y lo sumas a la tirada; puede convertir el fallo en acierto.',
  'Ataque provocador': 'Al acertar, sumas el dado al daño y fuerzas una salvación de Sabiduría; si falla, el objetivo tiene desventaja en sus ataques contra criaturas que no seas tú hasta el final de tu siguiente turno.',
  'Ataque y derribo': 'Al acertar con un arma o ataque sin armas, sumas el dado al daño; si el objetivo es Grande o más pequeño y falla una salvación de Fuerza, queda derribado.',
  'Ataque y desarme': 'Al acertar, sumas el dado al daño y fuerzas una salvación de Fuerza; si falla, suelta un objeto de tu elección.',
  'Ataque y distracción': 'Al acertar, sumas el dado al daño; la siguiente tirada de ataque de otro atacante contra el objetivo antes del inicio de tu siguiente turno tiene ventaja.',
  'Ataque y empujón': 'Al acertar con un arma o ataque sin armas, sumas el dado al daño; si el objetivo es Grande o más pequeño y falla una salvación de Fuerza, retrocede hasta 4,5 m respecto a ti.',
  'Ataque y maniobra': 'Al acertar, sumas el dado al daño y un aliado que pueda verte u oírte puede usar su reacción para moverse la mitad de su velocidad sin provocar ataques de oportunidad del objetivo.',
  'Cambio de posición ventajoso': 'En tu turno, a 1,5 m o menos de una criatura voluntaria y no incapacitada, gastas el dado y 1,5 m de movimiento para intercambiar posiciones sin provocar ataques de oportunidad. Hasta el inicio de tu siguiente turno, tú o ella ganáis un bonificador a la CA igual al dado.',
  'Contraataque': 'Cuando una criatura falle una tirada de ataque cuerpo a cuerpo contra ti, como reacción gastas el dado para atacarla cuerpo a cuerpo; si aciertas, sumas el dado al daño.',
  'Emboscada': 'Gastas el dado para sumarlo a una prueba de Destreza (Sigilo) o a una tirada de iniciativa, salvo que estés incapacitado.',
  'Evaluación táctica': 'Gastas el dado para sumarlo a una prueba de Inteligencia (Historia o Investigación) o de Sabiduría (Perspicacia).',
  'Finta': 'Como acción adicional gastas el dado y eliges una criatura a 1,5 m o menos de ti; tienes ventaja en tu siguiente tirada de ataque contra ella este turno y, si acierta, sumas el dado al daño.',
  'Juego de pies evasivo': 'Como acción adicional gastas el dado para Destrabarte; además sumas el resultado a tu CA hasta el inicio de tu siguiente turno.',
  'Orden de ataque': 'En tu turno renuncias a uno de tus ataques para ordenar a un aliado que pueda verte u oírte que ataque con su reacción; si acierta, suma el dado al daño.',
  'Parada': 'Cuando otra criatura te dañe con una tirada de ataque cuerpo a cuerpo, como reacción gastas el dado y reduces el daño en el resultado + tu modificador por Fuerza o Destreza (a tu elección).',
  'Presencia imponente': 'Gastas el dado para sumarlo a una prueba de Carisma (Interpretación, Intimidación o Persuasión).',
  'Reagrupar': 'Como acción adicional gastas el dado y un aliado a 9 m o menos que pueda verte u oírte gana PG temporales iguales al resultado + la mitad de tu nivel de guerrero (redondeado hacia abajo).',
};

// Nombres usados por versiones anteriores para conservar fichas ya guardadas.
export const LEGACY_MANEUVER_ALIASES = {
  'Cambio de posición': 'Cambio de posición ventajoso',
  'Golpe del comandante': 'Orden de ataque',
  'Presencia dominante': 'Presencia imponente',
  'Ataque desarmante': 'Ataque y desarme',
  'Ataque distractivo': 'Ataque y distracción',
  'Paso evasivo': 'Juego de pies evasivo',
  'Ataque de finta': 'Finta',
  'Ataque con estocada': 'Arremetida',
  'Ataque de precisión': 'Ataque preciso',
  'Ataque de derribo': 'Ataque y derribo',
  'Ataque empujador': 'Ataque y empujón',
  'Ataque de maniobra': 'Ataque y maniobra',
  'Réplica': 'Contraataque',
  'Arenga': 'Reagrupar',
};

export const INVOCATIONS = [
  { value: 'Armadura de sombras', label: 'Armadura de sombras', desc: 'Puedes lanzar Armadura de mago sobre ti sin gastar un espacio de conjuro.', minLevel: 1 },
  { value: 'Castigo arcano', label: 'Castigo arcano', desc: 'Una vez por turno, al acertar con tu arma de pacto, gastas un espacio de magia de pacto para causar 1d8 de daño de fuerza adicional más 1d8 por nivel del espacio; puedes derribar al objetivo si es Enorme o más pequeño.', minLevel: 5, requires: ['Pacto del filo'] },
  { value: 'Descarga agónica', label: 'Descarga agónica', desc: 'Elige un truco de brujo que cause daño: sumas tu modificador por Carisma a sus tiradas de daño.', minLevel: 2, repeatable: true },
  { value: 'Descarga ahuyentadora', label: 'Descarga ahuyentadora', desc: 'Elige un truco de brujo con tirada de ataque: al acertar a una criatura Grande o más pequeña, puedes empujarla hasta 3 m en línea recta respecto a ti.', minLevel: 2, repeatable: true },
  { value: 'Devorador de vida', label: 'Devorador de vida', desc: 'Una vez por turno, al acertar con tu arma de pacto, puedes causar 1d6 de daño necrítico, psíquico o radiante adicional y gastar un dado de golpe para recuperar PG igual al resultado + tu modificador por Constitución (mínimo 1).', minLevel: 9, requires: ['Pacto del filo'] },
  { value: 'Don de las profundidades', label: 'Don de las profundidades', desc: 'Puedes respirar bajo el agua y tienes velocidad nadando igual a tu velocidad. Además, puedes lanzar Respirar bajo el agua una vez sin gastar espacio; recuperas el uso tras un descanso largo.', minLevel: 5 },
  { value: 'Don de los protectores', label: 'Don de los protectores', desc: 'Una página del Libro de las sombras guarda nombres (hasta tu modificador por Carisma). Una criatura con su nombre allí que caiga a 0 PG pero no muera pasa a 1 PG; este efecto se recupera tras un descanso largo.', minLevel: 9, requires: ['Pacto del grimorio'] },
  { value: 'Filo sediento', label: 'Filo sediento', desc: 'Obtienes Ataque adicional, pero solo con tu arma de pacto: haces dos ataques con ella en lugar de uno al usar la acción de Atacar.', minLevel: 5, requires: ['Pacto del filo'] },
  { value: 'Hoja devoradora', label: 'Hoja devoradora', desc: 'El Ataque adicional de Filo sediento te permite hacer dos ataques adicionales en lugar de uno.', minLevel: 12, requires: ['Filo sediento'] },
  { value: 'Inversión del amo de las cadenas', label: 'Inversión del amo de las cadenas', desc: 'Tu familiar invocado obtiene velocidad nadando o volando (12 m), puede atacar con tu acción adicional, su daño puede ser necrítico o radiante, usa tu CD de conjuros y puedes darle resistencia con una reacción.', minLevel: 5, requires: ['Pacto de la cadena'] },
  { value: 'Lanza sobrenatural', label: 'Lanza sobrenatural', desc: 'Elige un truco de brujo con tirada de ataque y alcance de 3 m o más: su alcance aumenta 3 m por cada nivel de brujo.', minLevel: 2, repeatable: true },
  { value: 'Lecciones de los primeros', label: 'Lecciones de los primeros', desc: 'Obtienes una dote de Origen de tu elección.', minLevel: 2, repeatable: true },
  { value: 'Maestro de las formas innumerables', label: 'Maestro de las formas innumerables', desc: 'Puedes lanzar Alterar el propio aspecto sin gastar un espacio de conjuro.', minLevel: 5 },
  { value: 'Máscara de los mil rostros', label: 'Máscara de los mil rostros', desc: 'Puedes lanzar Disfrazarse sin gastar un espacio de conjuro.', minLevel: 2 },
  { value: 'Mente sobrenatural', label: 'Mente sobrenatural', desc: 'Tienes ventaja en las tiradas de salvación de Constitución para mantener la concentración.', minLevel: 1 },
  { value: 'Mirada de las dos mentes', label: 'Mirada de las dos mentes', desc: 'Como acción adicional tocas a una criatura voluntaria y percibes por sus sentidos hasta el final de tu siguiente turno; puedes mantener la conexión con acciones adicionales y lanzar conjuros como si estuvieras en su espacio o en el tuyo si estáis a 18 m o menos.', minLevel: 5 },
  { value: 'Pacto de la cadena', label: 'Pacto de la cadena', desc: 'Aprendes Encontrar familiar y puedes lanzarlo como acción de magia sin gastar espacio; puedes elegir formas especiales de familiar y, al usar la acción de Atacar, renunciar a un ataque para que el familiar ataque con su reacción.', minLevel: 1 },
  { value: 'Pacto del filo', label: 'Pacto del filo', desc: 'Como acción adicional vinculas un arma de pacto; tienes competencia con ella, puedes usar Carisma en ataque y daño y hacer que cause daño necrítico, psíquico o radiante.', minLevel: 1 },
  { value: 'Pacto del grimorio', label: 'Pacto del grimorio', desc: 'Conjuras un Libro de las sombras con 3 trucos y 2 conjuros rituales de nivel 1 de cualquier clase; cuentan como conjuros de brujo preparados. Puedes usar el libro como canalizador mágico.', minLevel: 1 },
  { value: 'Paso ascendente', label: 'Paso ascendente', desc: 'Puedes lanzar Levitar sobre ti sin gastar un espacio de conjuro.', minLevel: 5 },
  { value: 'Salto sobrenatural', label: 'Salto sobrenatural', desc: 'Puedes lanzar Salto sobre ti sin gastar un espacio de conjuro.', minLevel: 2 },
  { value: 'Susurros del sepulcro', label: 'Susurros del sepulcro', desc: 'Puedes lanzar Hablar con los muertos sin gastar un espacio de conjuro.', minLevel: 7 },
  { value: 'Uno con las sombras', label: 'Uno con las sombras', desc: 'En luz tenue u oscuridad, puedes lanzar Invisibilidad sobre ti sin gastar un espacio de conjuro.', minLevel: 5 },
  { value: 'Vigor infernal', label: 'Vigor infernal', desc: 'Puedes lanzar Falsa vida sobre ti sin gastar un espacio de conjuro; en lugar de tirar el dado, obtienes automáticamente su valor máximo.', minLevel: 2 },
  { value: 'Visión bruja', label: 'Visión bruja', desc: 'Tienes visión verdadera hasta 9 m.', minLevel: 15 },
  { value: 'Visiones brumosas', label: 'Visiones brumosas', desc: 'Puedes lanzar Imagen silenciosa sin gastar un espacio de conjuro.', minLevel: 2 },
  { value: 'Visiones de reinos remotos', label: 'Visiones de reinos remotos', desc: 'Puedes lanzar Ojo arcano sin gastar un espacio de conjuro.', minLevel: 9 },
  { value: 'Vista del diablo', label: 'Vista del diablo', desc: 'Puedes ver con normalidad en luz tenue y en la oscuridad, mágica o no, a 36 m o menos de ti.', minLevel: 2 },
];

// Nombres usados por versiones anteriores para conservar fichas ya guardadas.
export const LEGACY_INVOCATION_ALIASES = {
  'Descarga agonizante': 'Descarga agónica',
  'Paso ascético': 'Paso ascendente',
  'Visión del diablo': 'Vista del diablo',
  'Castigo sobrenatural': 'Castigo arcano',
  'Mirada de dos mentes': 'Mirada de las dos mentes',
  'Inversión del maestro de la cadena': 'Inversión del amo de las cadenas',
  'Bebedor de vida': 'Devorador de vida',
  'Máscara de muchas caras': 'Máscara de los mil rostros',
  'Maestro de mil formas': 'Maestro de las formas innumerables',
  'Pacto de la hoja': 'Pacto del filo',
  'Pacto del tomo': 'Pacto del grimorio',
  'Descarga repulsora': 'Descarga ahuyentadora',
  'Hoja sedienta': 'Filo sediento',
  'Visiones de reinos lejanos': 'Visiones de reinos remotos',
  'Susurros de la tumba': 'Susurros del sepulcro',
  'Vista de bruja': 'Visión bruja',
};

export const METAMAGIC = [
  { value: 'Cuidadoso', label: 'Conjuro cuidadoso', desc: 'Cuando lanzas un conjuro que fuerza tiradas de salvación, gastas 1 punto y proteges hasta tu modificador por Carisma (mínimo 1) criaturas: superan automáticamente y no reciben daño si normalmente recibirían la mitad.', cost: 1 },
  { value: 'Distante', label: 'Conjuro distante', desc: 'Gastas 1 punto para duplicar el alcance de un conjuro (mínimo 1,5 m) o cambiar el alcance de toque a 9 m.', cost: 1 },
  { value: 'Potenciado', label: 'Conjuro potenciado', desc: 'Cuando tiras el daño de un conjuro, gastas 1 punto para repetir hasta tu modificador por Carisma dados de daño (mínimo 1) y usas los nuevos resultados.', cost: 1 },
  { value: 'Extendido', label: 'Conjuro extendido', desc: 'Gastas 1 punto para duplicar la duración de un conjuro (mínimo 1 minuto, máximo 24 horas); si requiere concentración, tienes ventaja en mantenerla.', cost: 1 },
  { value: 'Intensificado', label: 'Conjuro intensificado', desc: 'Gastas 2 puntos para que un objetivo de tu conjuro tenga desventaja en las tiradas de salvación contra él.', cost: 2 },
  { value: 'Acelerado', label: 'Conjuro acelerado', desc: 'Gastas 2 puntos para cambiar el tiempo de lanzamiento de 1 acción a 1 acción adicional; no puedes lanzar otro conjuro de nivel 1 o superior en ese turno.', cost: 2 },
  { value: 'Buscador', label: 'Conjuro buscador', desc: 'Cuando fallas una tirada de ataque de un conjuro, gastas 1 punto para volver a tirar el d20 y debes usar el nuevo resultado; puedes combinarlo con otra metamagia.', cost: 1 },
  { value: 'Sutil', label: 'Conjuro sutil', desc: 'Gastas 1 punto para lanzar el conjuro sin componentes verbales, somáticos ni materiales, salvo componentes con coste o que se consuman.', cost: 1 },
  { value: 'Transmutado', label: 'Conjuro transmutado', desc: 'Gastas 1 punto para cambiar el tipo de daño de tu conjuro entre ácido, frío, fuego, relámpago, trueno y veneno.', cost: 1 },
  { value: 'Gemelo', label: 'Conjuro gemelo', desc: 'Gastas 1 punto para aumentar en 1 el nivel efectivo de un conjuro que pueda lanzarse con niveles superiores para afectar a más criaturas.', cost: 1 },
];

export const CLASS_FEATURE_CHOICES = {
  Clérigo: {
    divineOrder: {
      title: 'Orden divina',
      help: 'Elige cómo ejerces tu fe.',
      options: [
        { value: 'Protector', label: 'Protector', desc: 'Ganas competencia con armas marciales y entrenamiento con armaduras pesadas.' },
        { value: 'Taumaturgo', label: 'Taumaturgo', desc: 'Conoces un truco adicional de Clérigo y sumas tu modificador por Sabiduría (mínimo +1) a las pruebas de Inteligencia (Conocimiento arcano y Religión).' },
      ],
    },
    blessedStrikes: {
      title: 'Golpes benditos',
      help: 'Elige cómo canalizas tu magia en combate.',
      options: [
        { value: 'Golpe divino', label: 'Golpe divino', desc: 'Una vez por turno, cuando aciertes con una tirada de ataque con arma, añades 1d8 de daño necrítico o radiante (a tu elección).' },
        { value: 'Lanzamiento potente', label: 'Lanzamiento potente', desc: 'Sumas tu modificador por Sabiduría al daño que causas con cualquier truco de Clérigo.' },
      ],
    },
  },
  Druida: {
    primalOrder: {
      title: 'Orden primigenia',
      help: 'Elige entre la magia y la forma salvaje.',
      options: [
        { value: 'Guardián', label: 'Guardián', desc: 'Ganas competencia con armas marciales y entrenamiento con armaduras medias.' },
        { value: 'Naturalista', label: 'Naturalista', desc: 'Conoces un truco adicional de Druida y sumas tu modificador por Sabiduría (mínimo +1) a las pruebas de Inteligencia (Conocimiento arcano y Naturaleza).' },
      ],
    },
    elementalFury: {
      title: 'Furia elemental',
      help: 'Elige cómo canalizas la energía primigenia.',
      options: [
        { value: 'Golpe primordial', label: 'Golpe primordial', desc: 'Una vez por turno, cuando aciertes con un arma o con un ataque de bestia en Forma salvaje, añades 1d8 de daño de frío, fuego, relámpago o trueno (a tu elección).' },
        { value: 'Lanzamiento potente', label: 'Lanzamiento potente', desc: 'Sumas tu modificador por Sabiduría al daño que causas con cualquier truco de Druida.' },
      ],
    },
  },
};
