// Iconos de línea propios (24×24). El primer patrón que coincide con el nombre gana.
const ICONS = {
  daga: 'M12 2l2.5 4v8h-5V6zM7 14h10M12 14v6M10.5 21h3',
  espada: 'M19 3h2v2L10 16l-2-2zM6 12l6 6M8.5 15.5L4 20M3 19l2 2',
  hacha: 'M5 21L16 6M13 4c4-2 8 1 8 6-2-1-4-1-6 1l-4-3c1-1 2-2 2-4z',
  maza: 'M4 20l9-9M13 5l3-3 6 6-3 3zM11 7l6 6',
  lanza: 'M3 21L16 8M15 4l6-1-1 6-4 1-2-2z',
  arco: 'M5 3c10 0 16 6 16 16M5 3l16 16M3 21l11-11M10 10h4v4',
  baston: 'M5 21L15 9M17.5 3a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  latigo: 'M4 20l4-4M8 16c-4-5 1-12 7-10s6 9 2 11-7-2-4-5',
  honda: 'M12 21v-8M12 13L6 4M12 13l6-9M6 4c3 5 9 5 12 0',
  camisa: 'M8 3L3 6l2 5 2-1v11h10V10l2 1 2-5-5-3c-1 3-7 3-8 0z',
  armadura: 'M7 3l-3 3v4l2 2v9h12v-9l2-2V6l-3-3-2 3H9zM12 9v12M6 15h12',
  escudo: 'M12 2l8 3v6c0 5-3 9-8 11-5-2-8-6-8-11V5zM12 6v12',
  casco: 'M4 20v-8a8 8 0 0116 0v8h-5v-6H9v6zM12 4v6',
  botas: 'M7 3h7v10l6 3v5H7zM7 17h13',
  guantes: 'M7 21v-6L4 10l2-1 2 3V4h3v6-7h3v7-6h3v12l-2 5z',
  capa: 'M9 3h6l5 18-5-2-3 2-3-2-5 2zM9 3c0 3 6 3 6 0',
  anillo: 'M12 8a7 7 0 100 14 7 7 0 000-14zM9 8L8 5l4-3 4 3-1 3',
  amuleto: 'M5 3c0 6 3 9 7 11 4-2 7-5 7-11M12 14l3 4-3 4-3-4z',
  pocion: 'M9 3h6M10 3v6l-5 8c-1 2 0 4 2 4h10c2 0 3-2 2-4l-5-8V3M7 15h10',
  pergamino: 'M6 4h12v13a3 3 0 01-3 3H6a3 3 0 003-3V4M6 4a2 2 0 000 4h3M12 9h3M12 13h3',
  libro: 'M5 4a2 2 0 012-2h12v18H7a2 2 0 00-2 2zM5 20V4M9 7h6',
  varita: 'M4 20L15 9M18 3v4M16 5h4M19 11v2M11 4v2',
  moneda: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v10M9 10h5M10 14h5',
  comida: 'M6 3v7a3 3 0 006 0V3M9 3v18M17 3c-3 2-3 9 0 10v8',
  antorcha: 'M10 12h4l-1 9h-2zM12 2c4 3 4 8 0 8s-4-4 0-8z',
  mochila: 'M7 8a5 5 0 0110 0v13H7zM9 5V3h6v2M9 14h6v4H9z',
};

const BY_NAME = [
  ['pocion', /poci[óo]n|frasco|vial|elixir|ant[íi]doto|veneno|aceite|[áa]cido|agua bendita/],
  ['pergamino', /pergamino|mapa|carta/], ['libro', /libro|tomo|grimorio|diario/],
  ['daga', /daga|pu[ñn]al|cuchillo|estilete/], ['espada', /espada|estoque|cimitarra|mandoble|sable|katana/],
  ['hacha', /hacha|alabarda|guja/], ['maza', /maza|mazo|martillo|mangual|garrote|clava|lucero|pico de guerra/],
  ['lanza', /lanza|jabalina|tridente|pica\b|dardo|arp[óo]n|flecha|virote/], ['arco', /arco|ballesta/],
  ['honda', /honda/], ['latigo', /l[áa]tigo/], ['varita', /varita|cetro|orbe/], ['baston', /bast[óo]n|b[áa]culo|vara/],
  ['escudo', /escudo|broquel|rodela/], ['casco', /casco|yelmo|corona|diadema|sombrero|capucha/],
  ['botas', /bota|sandalia|zapato|calzado|grebas/], ['guantes', /guante|manopla|brazal/],
  ['capa', /capa\b|manto|capote/], ['anillo', /anillo|sortija/], ['amuleto', /amuleto|collar|medall[óo]n|colgante|talism[áa]n|s[íi]mbolo/],
  ['armadura', /armadura|cota|coraza|placas|peto|malla|cuero|escamas/],
  ['camisa', /camisa|ropa|t[úu]nica|toga|vestid|traje|h[áa]bito|disfraz/],
  ['moneda', /moneda|oro\b|gema|joya|diamante|rub[íi]/], ['comida', /raci[óo]n|comida|pan\b|cantimplora|odre/],
  ['antorcha', /antorcha|l[áa]mpara|linterna|vela\b|yesca/],
];

const BY_CATEGORY = {
  weapon: 'espada', armor: 'armadura', shield: 'escudo', wearable: 'camisa',
  magic: 'varita', consumable: 'pocion', gear: 'mochila', treasure: 'moneda',
};

export default function ItemIcon({ name, category, size = 24 }) {
  const lower = String(name || '').toLowerCase();
  // Se compara al inicio de cada palabra para no confundir "capa" con "escapar".
  const match = BY_NAME.find(([, pattern]) => new RegExp(`(^|[^a-záéíóúñ])(?:${pattern.source})`).test(lower));
  const key = match?.[0] || BY_CATEGORY[category] || 'mochila';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[key]} />
    </svg>
  );
}
