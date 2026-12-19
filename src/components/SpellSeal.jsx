// Sellos en un lienzo de 48 unidades. Las escuelas también cubren conjuros personalizados.
const glyphs = {
  eye: 'M8 24Q24 4 40 24Q24 44 8 24ZM24 15Q15 24 24 33Q33 24 24 15ZM24 9V12M24 36V39',
  shield: 'M24 9Q32 15 37 14Q37 31 24 39Q11 31 11 14Q17 15 24 9ZM24 15V33M16 20Q24 19 24 15Q26 19 32 20',
  flame: 'M23 8Q36 16 31 24L36 19C43 33 29 42 24 37C36 30 23 27 24 19C21 26 14 32 24 37C14 40 6 27 16 17L17 24Q25 17 23 8Z',
  bolt: 'M28 8L12 26H22L18 40L36 19H26ZM13 19L18 12M35 27L30 35',
  star: 'M24 7L27 20L38 24L27 28L24 41L21 28L10 24L21 20ZM12 12L17 17M31 31L36 36M36 12L31 17M12 36L17 31',
  wing: 'M12 35Q11 18 23 15Q34 14 39 8Q38 19 24 22Q32 21 36 19Q34 28 22 28L30 29Q26 34 18 33L11 39',
  portal: 'M11 36H37M14 36V21A10 10 0 0 1 34 21V36M19 35V22Q19 16 25 16Q30 16 30 21L26 18L26 33L19 35M9 23H11M37 23H39',
  web: 'M24 8V40M8 24H40M13 13L35 35M13 35L35 13M24 10Q25 17 34 14Q31 22 38 24Q31 26 34 34Q26 31 24 38Q22 31 14 34Q17 26 10 24Q17 22 14 14Q22 17 24 10ZM24 17L31 24L24 31L17 24Z',
  life: 'M24 37Q3 22 13 15Q19 11 24 18Q29 11 35 15Q45 22 24 37ZM24 21V30M20 25H28',
  soul: 'M15 29C4 6 44 6 33 29L30 30V35H18V30ZM17 22L21 24L17 26ZM31 22L27 24L31 26ZM22 35V31M26 35V31',
  moon: 'M27 10A14 14 0 1 0 38 28A12 12 0 0 1 27 10ZM31 15L32 19L37 20L32 21L31 25L30 21L25 20L30 19Z',
  frost: 'M24 9V39M11 16L37 32M11 32L37 16M19 12L24 17L29 12M19 36L24 31L29 36M11 22L17 20L16 14M11 26L17 28L16 34M37 22L31 20L32 14M37 26L31 28L32 34',
};
const schools = {
  Paladín: 'shield', Mago: 'eye', Druida: 'portal', Bardo: 'star',
  Hechicero: 'bolt', Pícaro: 'moon', Brujo: 'soul', Clérigo: 'wing',
};
function glyphFor(spell, school) {
  const name = spell.name || '';
  if (/curar|curación|restauración|revivificar/i.test(name)) return ['life', '#71f3ce'];
  if (/bola de fuego|abrasador/i.test(name)) return ['flame', '#ffab6a'];
  if (/agathys|hielo|escarcha/i.test(name)) return ['frost', '#86dbff'];
  if (/telaraña/i.test(name)) return ['web'];
  if (/bendición/i.test(name)) return ['star', '#ffe699'];
  if (/paso brumoso/i.test(name)) return ['moon'];
  if (/muro de fuerza/i.test(name)) return ['shield'];
  return [schools[school] || 'star'];
}

export default function SpellSeal({ spell, school, metal }) {
  const [glyph, color = metal] = glyphFor(spell, school);
  return <span aria-hidden="true" className="card-art spell-seal" style={{ '--metal': color }}>
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
      <circle cx="24" cy="24" r="21" strokeDasharray="1 3 4 3" opacity=".8" />
      <circle cx="24" cy="24" r="18.5" strokeWidth=".6" opacity=".65" />
      <path d="M3 11V3H11M37 3H45V11M3 37V45H11M37 45H45V37" strokeWidth=".7" />
      <path d={glyphs[glyph]} strokeWidth="1.65" fill="currentColor" fillOpacity=".12" />
    </svg>
  </span>;
}
