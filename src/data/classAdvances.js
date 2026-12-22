// Guía de mesa, sin automatizar acciones ni consumir recursos.
// https://www.dndbeyond.com/sources/dnd/br-2024/character-classes
import { CLASSES } from './dndData';
import { buildClassSlots, isThirdCasterSubclass } from '../utils/character';
const extraAttack = ['Ataque extra', 'Al usar la acción de Atacar en tu turno puedes atacar dos veces.'];
const expertise = ['Pericia', 'Elige dos habilidades en las que seas competente para duplicar tu bonificador en ellas.'];
const evasion = ['Evasión', 'Ante efectos que permiten salvar con Destreza para sufrir la mitad del daño, puedes evitarlo por completo.'];
const advances = {
  Bárbaro: {
    1: ['Furia', 'Entra en furia para resistir golpes y potenciar tus ataques de Fuerza.'],
    2: ['Ataque temerario y sentido del peligro', 'Puedes atacar con ventaja a cambio de exponerte. También mejoras tus salvaciones de Destreza.'],
    3: ['Saber primigenio', 'Elige otra habilidad de bárbaro. En furia puedes usar Fuerza en ciertas pruebas.'],
    5: ['Movimiento rápido', 'Tu velocidad aumenta mientras no lleves armadura pesada.'],
    7: ['Instinto feroz', 'Tienes ventaja en iniciativa y puedes moverte al entrar en furia.'],
    9: ['Golpe brutal', 'Sacrifica la ventaja de un ataque temerario para añadir daño y un efecto.'],
    11: ['Furia implacable', 'Una salvación de Constitución puede mantenerte en pie al caer a 0 PG.'],
    13: ['Golpe brutal mejorado', 'Puedes desestabilizar al rival o abrir su defensa a un aliado.'],
    15: ['Furia persistente', 'Puedes mantener la furia sin renovarla cada turno.'],
    17: ['Golpe brutal superior', 'Aumenta el daño y puedes combinar dos efectos distintos.'],
    18: ['Poderío indomable', 'Tu puntuación de Fuerza sirve de mínimo en pruebas y salvaciones de Fuerza.'],
    20: ['Campeón primigenio', 'Revisa con el DM el aumento de Fuerza y Constitución.'],
  },
  Bardo: {
    1: ['Inspiración bárdica', 'Entrega un dado de inspiración a un aliado para ayudarle en una tirada.'],
    2: ['Pericia y aprendiz de todo', 'Especialízate en dos habilidades y mejora las pruebas de habilidad sin competencia.'],
    5: ['Fuente de inspiración', 'Recuperas tus usos de inspiración bárdica también en un descanso corto.'],
    7: ['Contracanto', 'Usa tu reacción para ayudar a repetir una salvación contra miedo o encantamiento.'],
    9: expertise,
    10: ['Secretos mágicos', 'Al preparar nuevos conjuros también puedes elegir de las listas de clérigo, druida y mago.'],
    18: ['Inspiración superior', 'Al tirar iniciativa recuperas inspiración si te queda menos de dos usos.'],
    20: ['Palabras de creación', 'Añade las palabras de poder de curación y muerte a tus opciones.'],
  },
  Brujo: {
    1: ['Invocaciones sobrenaturales', 'Elige una invocación para personalizar tu magia de pacto.'],
    2: ['Astucia mágica', 'Una vez por descanso largo, un ritual de un minuto recupera hasta la mitad de tus espacios de pacto, redondeando hacia arriba.'],
    9: ['Contactar con el patrón', 'Puedes consultar a tu patrón mediante magia de contacto.'],
    20: ['Maestro sobrenatural', 'Astucia mágica recupera todos tus espacios de pacto.'],
  },
  Clérigo: {
    1: ['Orden divina', 'Elige entre formación marcial y una especialización en magia divina.'],
    2: ['Canalizar divinidad', 'Usa tu símbolo sagrado para sanar, causar daño o expulsar muertos vivientes.'],
    5: ['Abrasión de muertos vivientes', 'Al expulsar muertos vivientes también puedes infligirles daño radiante.'],
    7: ['Golpes benditos', 'Elige entre potenciar tus armas o tus trucos.'],
    10: ['Intervención divina', 'Invoca a tu deidad para lanzar un conjuro de clérigo sin gastar espacio.'],
    14: ['Golpes benditos mejorados', 'Mejora la opción de golpes benditos que elegiste.'],
    20: ['Intervención divina superior', 'Puedes emplear tu intervención para lanzar Deseo.'],
  },
  Druida: {
    1: ['Orden primigenia', 'Especialízate en magia de la naturaleza o en combate.'],
    2: ['Forma salvaje y compañero salvaje', 'Puedes adoptar una forma de bestia o invocar a un familiar.'],
    5: ['Resurgimiento salvaje', 'Si agotas tus formas salvajes, puedes gastar un espacio para recuperar un uso.'],
    7: ['Furia elemental', 'Elige entre potenciar tus trucos o tus golpes.'],
    15: ['Furia elemental mejorada', 'Mejora el alcance de tus trucos o el daño de tus golpes según tu elección.'],
    18: ['Conjuros de bestia', 'Puedes lanzar muchos de tus conjuros mientras usas Forma salvaje.'],
    20: ['Archidruida', 'Puedes convertir usos de Forma salvaje en un espacio de conjuro.'],
  },
  Explorador: {
    1: ['Enemigo predilecto', 'Puedes usar Marca del cazador sin gastar espacio un número limitado de veces.'],
    2: ['Explorador hábil y estilo de combate', 'Elige una pericia, dos idiomas y un estilo de combate.'],
    6: ['Movilidad', 'Sin armadura pesada ganas velocidad y facilidad para trepar y nadar.'],
    9: expertise,
    10: ['Incansable', 'Puedes generar PG temporales y aliviar el agotamiento al descansar.'],
    13: ['Cazador implacable', 'El daño ya no interrumpe tu concentración en Marca del cazador.'],
    14: ['Velo de la naturaleza', 'Puedes volverte invisible brevemente como acción adicional.'],
    17: ['Cazador preciso', 'Atacas con ventaja al objetivo de tu Marca del cazador.'],
    18: ['Sentidos ferales', 'Puedes percibir criaturas cercanas mediante visión ciega.'],
    20: ['Azote de enemigos', 'El dado de daño de Marca del cazador aumenta a d10.'],
  },
  Guerrero: {
    1: ['Segundo aliento', 'Recupera PG en tu turno como acción adicional.'],
    2: ['Acción súbita y mente táctica', 'Obtén otra acción en tu turno, salvo la de Magia. También puedes usar Segundo aliento para mejorar una prueba fallida.'],
    5: ['Desplazamiento táctico', 'Al usar Segundo aliento puedes moverte sin provocar ataques de oportunidad.'],
    9: ['Indomable y maestría táctica', 'Puedes repetir una salvación fallida y variar la maestría de tus armas.'],
    11: ['Tres ataques', 'Cuando usas la acción de Atacar en tu turno puedes atacar tres veces.'],
    13: ['Ataques estudiados', 'Tras fallar, tienes ventaja en tu próximo ataque contra ese rival antes de terminar tu siguiente turno.'],
    17: ['Reservas de combate', 'Ahora dispones de dos usos de Acción súbita y tres de Indomable.'],
    20: ['Cuatro ataques', 'Cuando usas la acción de Atacar en tu turno puedes atacar cuatro veces.'],
  },
  Hechicero: {
    1: ['Hechicería innata', 'Activa tu magia innata para potenciar tus conjuros de hechicero.'],
    2: ['Fuente de magia y metamagia', 'Usa puntos de hechicería para modificar conjuros o crear espacios.'],
    5: ['Restauración mágica', 'Una vez por descanso largo, al terminar un descanso corto recuperas hasta la mitad de tu nivel de hechicero en puntos, redondeando hacia abajo.'],
    7: ['Hechicería encarnada', 'Con Hechicería innata activa puedes combinar dos opciones de metamagia.'],
    10: ['Metamagia ampliada', 'Elige dos opciones más de metamagia.'],
    17: ['Metamagia superior', 'Elige otras dos opciones de metamagia.'],
    20: ['Apoteosis arcana', 'Con Hechicería innata activa puedes usar una metamagia gratis por turno.'],
  },
  Mago: {
    1: ['Recuperación arcana', 'Una vez por descanso largo, al terminar un descanso corto recupera espacios de hasta nivel 5 cuya suma no supere la mitad de tu nivel de mago, redondeando hacia arriba.'],
    2: ['Erudito', 'Elige una habilidad de conocimiento en la que seas competente para obtener pericia.'],
    5: ['Memorizar conjuro', 'Al terminar un descanso corto puedes cambiar un conjuro preparado por otro de tu grimorio.'],
    18: ['Maestría de conjuros', 'Elige conjuros de nivel 1 y 2 que podrás lanzar sin gastar espacios.'],
    20: ['Conjuros distintivos', 'Elige dos conjuros de nivel 3 que siempre tendrás preparados.'],
  },
  Monje: {
    1: ['Artes marciales', 'Puedes usar Destreza y encadenar un golpe sin armas como acción adicional.'],
    2: ['Concentración del monje', 'Gasta puntos para encadenar golpes, protegerte o desplazarte. También mejora tu movilidad sin armadura.'],
    3: ['Desviar ataques', 'Usa tu reacción para reducir el daño físico de un ataque.'],
    4: ['Caída lenta', 'Usa tu reacción para reducir el daño de una caída.'],
    5: ['Golpe aturdidor', 'Al impactar puedes gastar un punto para intentar aturdir al objetivo.'],
    6: ['Golpes potenciados', 'Tus golpes sin armas pueden infligir daño de fuerza.'],
    7: evasion,
    9: ['Movimiento acrobático', 'Durante tu turno puedes correr por paredes y líquidos.'],
    10: ['Concentración superior', 'Mejoran tus técnicas de combate y puedes liberarte de ciertos estados.'],
    13: ['Desviar energía', 'Puedes desviar ataques de cualquier tipo de daño.'],
    14: ['Superviviente disciplinado', 'Obtienes competencia en todas las tiradas de salvación.'],
    15: ['Concentración perfecta', 'Al tirar iniciativa puedes recuperar puntos si te quedan menos de cuatro.'],
    18: ['Defensa superior', 'Gasta puntos para resistir casi todos los tipos de daño.'],
    20: ['Cuerpo y mente', 'Revisa con el DM el aumento de Destreza y Sabiduría.'],
  },
  Paladín: {
    1: ['Imposición de manos', 'Gasta puntos de tu reserva para sanar mediante el tacto.'],
    2: ['Estilo de combate y castigo divino', 'Elige un estilo. Tras impactar cuerpo a cuerpo puedes usar tu acción adicional para lanzar Castigo divino.'],
    3: ['Canalizar divinidad', 'Puedes detectar presencias sobrenaturales con Sentido divino.'],
    5: ['Corcel fiel', 'Puedes invocar una montura mágica.'],
    6: ['Aura de protección', 'Tu Carisma refuerza tus salvaciones y las de aliados cercanos.'],
    9: ['Abjurar enemigos', 'Canaliza tu divinidad para asustar a varios adversarios.'],
    10: ['Aura de valor', 'Tu aura protege del miedo a tus aliados y a ti.'],
    11: ['Golpes radiantes', 'Añade daño radiante a tus impactos con armas cuerpo a cuerpo o golpes sin armas.'],
    14: ['Toque restaurador', 'Con Imposición de manos puedes eliminar ciertos estados.'],
    18: ['Aura ampliada', 'El alcance de tu aura de protección aumenta.'],
  },
  Pícaro: {
    1: ['Ataque furtivo', 'Una vez por turno puedes sumar daño si cumples las condiciones del ataque.'],
    2: ['Acción astuta', 'Como acción adicional puedes correr, destrabarte o esconderte.'],
    3: ['Apuntar con calma', 'Si no te has movido, sacrifica tu movimiento y tu acción adicional para atacar con ventaja.'],
    5: ['Golpe astuto y esquiva asombrosa', 'Intercambia daño furtivo por efectos tácticos o usa tu reacción para reducir el daño de un impacto.'],
    6: expertise,
    7: evasion,
    11: ['Golpe astuto mejorado', 'Puedes aplicar dos efectos de golpe astuto a un mismo ataque.'],
    14: ['Golpes arteros', 'Añade nuevas opciones de control a tus ataques furtivos.'],
    15: ['Mente escurridiza', 'Ganas competencia en salvaciones de Sabiduría y Carisma.'],
    18: ['Escurridizo', 'Mientras puedas actuar, los ataques contra ti no tienen ventaja.'],
    20: ['Golpe de suerte', 'Puedes convertir una tirada fallida de d20 en un 20.'],
  },
};

const subclassLevels = {
  Bárbaro: [6, 10, 14], Bardo: [6, 14], Brujo: [6, 10, 14], Clérigo: [6, 17],
  Druida: [6, 10, 14], Explorador: [7, 11, 15], Guerrero: [7, 10, 15, 18],
  Hechicero: [6, 14, 18], Mago: [6, 10, 14], Monje: [6, 11, 17],
  Paladín: [7, 15, 20], Pícaro: [9, 13, 17],
};
const martial = ['Bárbaro', 'Explorador', 'Guerrero', 'Monje', 'Paladín'];

const training = {
  Bárbaro: 'Armas marciales y escudos.',
  Bardo: 'Una habilidad, un instrumento musical y armadura ligera.',
  Brujo: 'Armadura ligera.',
  Clérigo: 'Armaduras ligeras y medias y escudos.',
  Druida: 'Armadura ligera y escudos.',
  Explorador: 'Una habilidad de explorador, armas marciales, armaduras ligeras y medias y escudos.',
  Guerrero: 'Armas marciales, armaduras ligeras y medias y escudos.',
  Paladín: 'Armas marciales, armaduras ligeras y medias y escudos.',
  Pícaro: 'Una habilidad de pícaro, herramientas de ladrón y armadura ligera.',
};

export const subclassIntro = {
  Campeón: 'Tus ataques con armas o sin armas pueden hacer crítico con un 19 o un 20 natural.',
  'Maestro de Batalla': 'Elige maniobras y usa dados de superioridad para controlar el combate.',
  'Caballero Arcano': 'Vincula un arma y aprende magia de mago con Inteligencia.',
  'Guerrero Psiónico': 'Usa dados de energía psiónica para proteger a un aliado, potenciar un golpe o mover objetos.',
  'Juramento de Devoción': 'Consagra tu arma para mejorar tus ataques con Carisma.',
  'Juramento de Venganza': 'Pronuncia tu voto de enemistad para ganar ventaja al atacar al rival elegido.',
  'Juramento de los Antiguos': 'Invoca la ira de la naturaleza para inmovilizar enemigos.',
  'Juramento de Gloria': 'Potencia tus proezas físicas o reparte PG temporales después de un castigo divino.',
  'Escuela de Evocación': 'Tus trucos ofensivos pueden infligir daño incluso cuando el objetivo evita el impacto.',
  'Escuela de Abjuración': 'Crea una protección arcana que absorbe daño.',
  'Escuela de Adivinación': 'Guarda resultados de d20 al descansar para sustituir tiradas con Portento.',
  'Escuela de Ilusión': 'Crea sonidos e imágenes a la vez con Ilusión menor y lánzala como acción adicional.',
  Ladrón: 'Usa Manos rápidas para manipular objetos con tu acción adicional.',
  Asesino: 'Mejora tu iniciativa y tus ataques durante la primera ronda.',
  'Bribón Arcano': 'Aprende magia de mago con Inteligencia y usa Mano de mago con más precisión.',
  'Cuchillo del Alma': 'Manifiesta hojas psíquicas y usa energía psiónica para comunicarte o mejorar tus pruebas.',
  'Dominio de la Vida': 'Refuerza las curaciones y canaliza divinidad para restaurar PG.',
  'Dominio de la Luz': 'Usa tu reacción para deslumbrar a un atacante.',
  'Dominio de la Tempestad': 'Responde a golpes cercanos con daño de trueno o relámpago.',
  'Dominio del Engaño': 'Ayuda a un aliado a ocultarse y crea un duplicado ilusorio desde el que lanzar conjuros.',
  'Dominio de la Guerra': 'Realiza un ataque como acción adicional o canaliza divinidad para corregir un fallo.',
  'El Infernal': 'La bendición de tu patrón te permite ganar PG temporales al derrotar enemigos.',
  'El Archifey': 'Tu patrón feérico te permite desplazarte con Paso brumoso.',
  'El Filo Maldito': 'Maldice a un enemigo para mejorar tus ataques contra él.',
  'El Celestial': 'Tu patrón te da una reserva de dados de luz curativa para sanar a distancia.',
  'El Gran Antiguo': 'Establece un vínculo telepático y convierte el daño de tus conjuros de brujo en daño psíquico.',
  'Senda del Berserker': 'Frenesí añade daño a tus ataques temerarios durante la furia.',
  'Senda del Guerrero Totémico': 'Elige un espíritu animal que potencie tu furia.',
  'Senda del Corazón Salvaje': 'Al entrar en furia, elige entre la resistencia del oso, la movilidad del águila y la ayuda del lobo.',
  'Senda del Árbol del Mundo': 'La furia te da PG temporales y permite proteger a un aliado cercano en tus siguientes turnos.',
  'Senda del Fanático': 'Añade daño divino al primer impacto de tu turno en furia y usa dados para curarte.',
  'Colegio del Conocimiento': 'Aprende habilidades y usa Palabras cortantes para entorpecer a tus enemigos.',
  'Colegio del Valor': 'Tus aliados pueden usar Inspiración de combate para defenderse o causar más daño.',
  'Colegio de la Danza': 'Combate sin armadura y combina la inspiración bárdica con golpes sin armas.',
  'Colegio del Glamour': 'Usa inspiración para dar PG temporales a tus aliados y permitirles moverse sin provocar ataques.',
  'Círculo de la Tierra': 'Accede a conjuros vinculados al terreno que elijas.',
  'Círculo de la Luna': 'Tu Forma salvaje permite adoptar bestias más poderosas.',
  'Círculo del Mar': 'Gasta un uso de Forma salvaje para rodearte de oleaje que causa daño de frío y empuja.',
  'Círculo de las Estrellas': 'Adopta una constelación para atacar, reforzar curaciones o mantener la concentración.',
  Cazador: 'Elige una técnica de presa del cazador para especializar tus ataques.',
  'Señor de las Bestias': 'Un compañero primigenio combate a tu lado.',
  'Errante Feérico': 'Tus armas infligen daño psíquico adicional y tu sabiduría te ayuda en las interacciones sociales.',
  'Acechador de las Sombras': 'Mejora tu iniciativa y aprovecha la oscuridad para eludir a enemigos con visión en la oscuridad.',
  'Linaje Dracónido': 'Ganas 3 PG al nivel 3 y 1 por cada nivel posterior de hechicero. Sin armadura, tu CA base es 10 + DES + CAR.',
  'Magia Salvaje': 'Las mareas del caos te dan ventaja y pueden provocar oleadas de magia.',
  'Hechicería Aberrante': 'Comunícate por telepatía y accede a conjuros psiónicos.',
  'Hechicería Mecánica': 'Usa tu reacción para anular una ventaja o desventaja y restaurar el equilibrio.',
  'Camino de la Mano Abierta': 'Añade empujones, derribos u otros efectos a tu Ráfaga de golpes.',
  'Camino de la Sombra': 'Usa tus artes sombrías para crear oscuridad y ocultarte.',
  'Camino de la Misericordia': 'Usa puntos de concentración para sanar con un toque o infligir daño necrótico al golpear.',
  'Camino de los Elementos': 'Canaliza los elementos para alargar el alcance de tus golpes y desplazar enemigos.',
};

export function classAdvances(name, level, previousClasses = [], chosenSubclass) {
  const benefits = [];
  const subclass = chosenSubclass || previousClasses.find(entry => entry.name === name)?.subclass;
  if (level === 5 && martial.includes(name) &&
      !previousClasses.some(entry => martial.includes(entry.name) && entry.level >= 5)) {
    benefits.push(extraAttack);
  }
  if (advances[name]?.[level]) benefits.push(advances[name][level]);
  if (level === 1) {
    if (previousClasses.some(c => c.name !== name && c.level > 0) && training[name]) {
      benefits.push(['Formación multiclase', training[name]]);
    }
    if (['Bárbaro', 'Explorador', 'Guerrero', 'Paladín', 'Pícaro'].includes(name)) {
      benefits.push(['Maestría con armas', 'Elige armas para usar sus propiedades de maestría.']);
    }
    if (name === 'Guerrero') benefits.push(['Estilo de combate', 'Elige una dote de estilo de combate.']);
    if (name === 'Pícaro') benefits.push(expertise, ['Jerga de ladrones', 'Aprendes la jerga y otro idioma.']);
    if (name === 'Druida') benefits.push(['Druídico', 'Usa el idioma secreto de los druidas.']);
    if (['Bárbaro', 'Monje'].includes(name)) benefits.push(['Defensa sin armadura', 'Puedes calcular tu CA sin armadura. Elige una sola fórmula de CA.']);
  }
  if (level === 3 && subclassLevels[name]) {
    benefits.push(['Subclase de ' + name, subclassIntro[subclass] || (subclass
      ? 'Revisa los rasgos iniciales de ' + subclass + ' con tu DM.'
      : 'Elige tu especialización y obtén sus primeros rasgos.')]);
  }
  if (name === 'Pícaro' && level > 1 && level % 2 === 1) {
    benefits.push(['Daño furtivo ' + Math.ceil(level / 2) + 'd6', 'Suma un dado más cuando se cumplan las condiciones de Ataque furtivo.']);
  }
  if (name === 'Pícaro' && level === 7) benefits.push(['Talento fiable', 'En pruebas con competencia en una habilidad o herramienta, un resultado de 9 o menos en el d20 cuenta como 10.']);
  const caster = isThirdCasterSubclass(name, subclass) ? 'third' : CLASSES.find(c => c.name === name)?.caster;
  if (caster && caster !== 'pact') {
    const tier = Object.keys(buildClassSlots(caster, level).slots).length;
    const before = level > 1 ? Object.keys(buildClassSlots(caster, level - 1).slots).length : 0;
    if (tier > before) benefits.push(['Conjuros de nivel ' + tier, 'Ya puedes elegir conjuros de ese nivel para ' + name + '. Revisa tu grimorio.']);
  }
  if (name === 'Brujo' && level === 1) benefits.push(['Magia de pacto', 'Recuperas los espacios de pacto al terminar un descanso corto o largo.']);
  if (subclassLevels[name]?.includes(level)) {
    benefits.push([subclass || 'Rasgo de subclase', 'Consulta el rasgo de tu subclase para el nivel ' + level + ' de ' + name + '.']);
  }
  if (name === 'Brujo' && [11, 13, 15, 17].includes(level)) {
    benefits.push(['Arcano místico', 'Elige un conjuro de brujo de nivel ' + (level + 1) / 2 + ' para lanzar mediante este rasgo.']);
  }
  if (name === 'Brujo') {
    const invocations = { 2: 3, 5: 5, 7: 6, 9: 7, 12: 8, 15: 9, 18: 10 }[level];
    if (invocations) benefits.push(['Invocaciones sobrenaturales', 'Ahora puedes tener ' + invocations + ' invocaciones en total.']);
  }
  if (name === 'Bardo' && [5, 10, 15].includes(level)) {
    benefits.push(['Inspiración bárdica', 'Tu dado de inspiración aumenta a d' + (6 + level / 5 * 2) + '.']);
  }
  if (level === 19) benefits.push(['Don épico', 'Consulta con el DM qué dote épica encaja con tu personaje.']);
  return benefits;
}
