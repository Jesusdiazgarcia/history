// Resumen propio del Manual del Jugador 2024, capítulo 5 (Dotes).
// b: [beneficio, explicación]
export const FEAT_DETAILS = {
  alerta: { icon: 'bolt', tag: 'Actúa antes en combate', b: [
    ['Iniciativa', 'Sumas tu bonificador por competencia a la tirada.'],
    ['Intercambio', 'Justo tras tirar, puedes cambiar tu iniciativa con un aliado dispuesto del mismo combate, si ninguno está incapacitado.']] },
  artesano: { icon: 'backpack', tag: 'Fabrica y compra más barato', b: [
    ['Herramientas', 'Competencia con 3 herramientas de artesano de la tabla de fabricación rápida.'],
    ['Descuento', '20 % menos al comprar objetos no mágicos.'],
    ['Fabricación rápida', 'Tras un descanso largo creas un objeto de la tabla, con sus herramientas y competencia. Dura hasta que acabes otro descanso largo.']] },
  curandero: { icon: 'favorite', tag: 'Curas con útiles de sanador', b: [
    ['Médico de batalla', 'Con la acción de utilizar, gastas 1 uso de los útiles en una criatura a 1,5 m. Ella puede gastar un dado de golpe: tú lo tiras y recupera el resultado más tu competencia.'],
    ['Repetir unos', 'Al curar con un conjuro o con este beneficio, repites los 1 y usas el nuevo resultado.']] },
  afortunado: { icon: 'casino', tag: 'Altera la suerte', b: [
    ['Puntos de suerte', 'Tantos como tu competencia. Se recuperan con un descanso largo.'],
    ['Ventaja', 'Gasta 1 punto para tener ventaja en una prueba con d20 tuya.'],
    ['Desventaja', 'Gasta 1 punto para dar desventaja a un ataque contra ti.']] },
  'iniciado-magia': { icon: 'auto_stories', tag: 'Un poco de magia', b: [
    ['Dos trucos', 'De la lista de clérigo, druida o mago. Eliges Inteligencia, Sabiduría o Carisma como aptitud mágica.'],
    ['Conjuro de nivel 1', 'De la misma lista, siempre preparado. Una vez por descanso largo sin gastar espacio; también con tus espacios.'],
    ['Cambio', 'Al subir de nivel puedes reemplazar uno de los conjuros por otro del mismo nivel y lista.']] },
  musico: { icon: 'music_note', tag: 'Inspira al grupo', b: [
    ['Instrumentos', 'Competencia con 3 instrumentos musicales.'],
    ['Canción alentadora', 'Al terminar un descanso corto o largo, das inspiración heroica a tantos aliados como tu competencia, si te oyen tocar.']] },
  'atacante-salvaje': { icon: 'swords', tag: 'Golpes más dañinos', b: [
    ['Doble tirada', 'Una vez por turno, al acertar con un arma, tiras dos veces sus dados de daño y eliges el resultado.']] },
  diestro: { icon: 'school', tag: 'Más competencias', b: [
    ['Competencias', '3 habilidades o herramientas en cualquier combinación.']] },
  pendenciero: { icon: 'handshake', tag: 'Pelea sin armas', b: [
    ['Golpe mejorado', 'Tu ataque sin armas puede hacer 1d4 + FUE de daño contundente.'],
    ['Repetir unos', 'Repites los 1 del dado de daño sin armas y usas el nuevo resultado.'],
    ['Armas improvisadas', 'Tienes competencia con ellas.'],
    ['Empujar', 'Al acertar sin armas en tu acción de atacar, además de dañar empujas 1,5 m. Una vez por turno.']] },
  duro: { icon: 'shield', tag: 'Más puntos de golpe', b: [
    ['Al adquirirla', 'PG máximos + el doble de tu nivel.'],
    ['En adelante', '+2 PG máximos por cada nivel nuevo.']] },
  'conjurador-guerra': { icon: 'auto_awesome', tag: 'Magia cuerpo a cuerpo',
    req: 'Nivel 4+ y rasgo Lanzamiento de conjuros o Magia del pacto', asi: 'Inteligencia, Sabiduría o Carisma', b: [
      ['Concentración', 'Ventaja en las salvaciones de Constitución para mantenerla.'],
      ['Conjuro reactivo', 'Si un enemigo provoca tu ataque de oportunidad, puedes usar tu reacción para lanzarle un conjuro de 1 acción que solo le afecte a él.'],
      ['Gestos con manos ocupadas', 'Haces los componentes somáticos aunque lleves armas o escudo.']] },
  centinela: { icon: 'visibility', tag: 'Frena a los enemigos', req: 'Nivel 4+ y Fuerza o Destreza 13+', asi: 'Fuerza o Destreza', b: [
    ['Guardián', 'Ataque de oportunidad cuando una criatura a 1,5 m se destraba, o acierta a alguien que no seas tú.'],
    ['Detener', 'Si aciertas un ataque de oportunidad, su velocidad es 0 el resto del turno.']] },
};

export const featSummary = (id) => {
  const d = FEAT_DETAILS[id];
  return d && d.b.map(([title, text]) => `${title}: ${text}`).join(' ');
};
