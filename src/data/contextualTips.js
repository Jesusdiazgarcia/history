export const CONTEXTUAL_TIPS = {
  'attack-roll': {
    title: 'Tirada de ataque',
    icon: 'swords',
    text: 'Tira 1d20 y suma tu bonificador de ataque. Si igualas o superas la CA del objetivo, impactas. Un 20 natural es crítico y un 1 natural falla siempre.',
  },
  'damage-roll': {
    title: 'Tirada de daño',
    icon: 'casino',
    text: 'El daño de la tirada es potencial. En mesa compartida se aplica cuando el DM confirma el impacto. Un crítico duplica los dados de daño, no los modificadores fijos.',
  },
  'ability-check': {
    title: 'Prueba de habilidad',
    icon: 'psychology',
    text: 'Tira 1d20 y suma el modificador de la habilidad. El DM fija la CD: igualarla o superarla es éxito.',
  },
  'saving-throw': {
    title: 'Tirada de salvación',
    icon: 'shield',
    text: 'Tira 1d20 y suma el bonificador de salvación indicado. Si alcanzas la dificultad (CD), el efecto se evita o se reduce según lo que diga el conjuro o la trampa.',
  },
  conditions: {
    title: 'Estados del personaje',
    icon: 'warning',
    text: 'Las condiciones cambian lo que puedes hacer. Por ejemplo, Envenenado da desventaja en ataques y pruebas, y Paralizado impide actuar y moverte.',
  },
  concentration: {
    title: 'Concentración',
    icon: 'auto_awesome',
    text: 'Solo mantienes un conjuro de concentración a la vez. Si recibes daño, tira Constitución contra CD 10 o la mitad del daño. Quedar incapacitado también la rompe.',
  },
  'death-save': {
    title: 'Salvación contra muerte',
    icon: 'favorite',
    text: 'A 0 PG tiras 1d20 al inicio de tu turno. Con 10 o más ganas un éxito; con 9 o menos, un fallo. Tres éxitos te estabilizan y tres fallos te matan.',
  },
  'short-rest': {
    title: 'Descanso corto',
    icon: 'hourglass_bottom',
    text: 'Un descanso corto dura una hora. Puedes gastar dados de golpe para recuperar PG y recuperas recursos que se recargan en descanso corto.',
  },
  'long-rest': {
    title: 'Descanso largo',
    icon: 'bedtime',
    text: 'Un descanso largo dura ocho horas. Recuperas todos los PG, los dados de golpe y los espacios de conjuro, y reduces el agotamiento.',
  },
  'item-use': {
    title: 'Uso de objetos',
    icon: 'inventory_2',
    text: 'Los objetos consumibles gastan una unidad o una carga al usarse. Puedes deshacer el uso desde el aviso que aparece.',
  },
  'item-rarity': {
    title: 'Rareza',
    icon: 'diamond',
    text: 'El color identifica qué tan excepcional es el objeto. La rareza por sí sola no añade bonificadores; revisa el efecto descrito en la ficha.',
  },
  'item-consumable': {
    title: 'Objeto consumible',
    icon: 'inventory_2',
    text: 'Marca esta opción para indicar que el objeto se gasta al usarlo. «Usar ahora» descuenta una unidad y ofrece deshacer el cambio.',
  },
  'item-charges': {
    title: 'Cargas',
    icon: 'bolt',
    text: 'Añade cargas si el objeto tiene usos limitados. Los botones ajustan el contador; no activan el efecto del objeto.',
  },
  'item-attunement': {
    title: 'Sintonía',
    icon: 'auto_awesome',
    text: 'Marca los objetos que requieren vínculo. La ficha cuenta hasta tres sintonizados; el efecto mecánico se describe en el objeto.',
  },
  'level-up': {
    title: 'Subir de nivel',
    icon: 'trending_up',
    text: 'Al subir de nivel aumentan tus PG máximos y desbloqueas los rasgos de tu clase en ese nivel. Revisa el árbol de progresión de tu ficha.',
  },
  cooperation: {
    title: 'Planes cooperativos',
    icon: 'handshake',
    text: 'Elige un compañero y, para el ataque combinado, un enemigo. Ambos debéis marcar «Listo». El DM aprueba el plan y cada uno actúa en su turno. En modo manual lo resolvéis en la mesa.',
  },
  help: {
    title: 'Ayudar a un aliado',
    icon: 'volunteer_activism',
    text: 'Cuando el DM confirma tu ayuda, gastas tu acción. Tu aliado obtiene ventaja en su próximo ataque hasta que termine su siguiente turno. Se consume aunque falle.',
  },
  reaction: {
    title: 'Reacción',
    icon: 'bolt',
    text: 'Tienes una reacción por ronda, fuera de tu turno. Se recarga al empezar tu siguiente turno y sirve para ataques de oportunidad o conjuros de reacción.',
  },
};
