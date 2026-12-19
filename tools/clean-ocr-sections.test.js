import { describe, expect, it } from 'vitest';
import { cleanOcrSections, isLegibleOcrText } from './clean-ocr-sections.mjs';

describe('limpieza de restos de OCR en Tiranía de Dragones', () => {
  it('descarta textos ilegibles sueltos', () => {
    for (const junk of [
      'NERONVALN',
      'EL REO WIIAROS. ZHENTARIM,',
      '(Ycépk.,.,',
      "' '(Ogartigga lili'",
      "TROLLCL'AWS , Soubare\"i.F' Los campos de los muertos",
      'REMI HAVENTREE,',
      'MEI,',
      'Hibe de',
      'ira cian',
      'RANGO :',
      "';ESCALERAS",
      'arb III I I I I li I II I I Í 111 sug. Venta al por menor: US $09,95 CAN $65,OO',
    ]) {
      expect(isLegibleOcrText(junk), junk).toBe(false);
    }
  });

  it('conserva texto válido aunque tenga letras o números entre paréntesis', () => {
    for (const valid of [
      'La fuerza fuera del templo se divide en tres grupos. Uno (A) golpea las puertas de entrada, otro (B) rodea el templo y el tercero (C) ataca el frente.',
      'Los personajes que buscan ven el brillo de las gemas debajo del agua. Al pescar obtienen un puñado de piedras preciosas.',
      'Esta habitación contiene muchas notas y pergaminos sobre dracoliches, pero nada de valor.',
      'Otorga XP estándar a los enemigos derrotados.',
    ]) {
      expect(isLegibleOcrText(valid), valid).toBe(true);
    }
  });

  it('corrige restos de OCR dentro de párrafos válidos sin quitarlos', () => {
    const cleaned = cleanOcrSections([
      {
        id: '1',
        heading: 'ENEEST',
        type: 'otro',
        paragraphs: [
          "b'LANDO Los prisioneros llevados a la fortaleza son interrogados por el gobernador Nighthill y sus guardias.",
          'Dos NPC importantes son AzbaraJos y RathModar, que vienen desde Faer0n.',
          'La trampa hace 5 (Id10) de daño por veneno y el ataque suma 6 (Ild8+ 22).',
          'NERONVALN',
        ],
      },
    ]);

    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].heading).toBe('GREENEST');
    expect(cleaned[0].paragraphs).toEqual([
      'Los prisioneros llevados a la fortaleza son interrogados por el gobernador Nighthill y sus guardias.',
      'Dos NPC importantes son Azbara Jos y Rath Modar, que vienen desde Faerûn.',
      'La trampa hace 5 (1d10) de daño por veneno y el ataque suma 6 (1d8 + 22).',
    ]);
  });

  it('quita números sueltos de tabla y conserva los párrafos válidos de la sección', () => {
    const valid = 'Los personajes que buscan ven el brillo de las gemas debajo del agua.';
    const cleaned = cleanOcrSections([
      {
        id: '3',
        heading: 'TESORO',
        type: 'recompensa',
        paragraphs: [
          '16 (+3)',
          '11 (+0)',
          'd20 1—14',
          '1.800 1.800 5.000 11.500',
          '• 200',
          '44,',
          '7—8',
          valid,
        ],
      },
    ]);

    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].heading).toBe('TESORO');
    expect(cleaned[0].paragraphs).toEqual([valid]);
  });

  it('corrige encabezados con nombres deformados por el OCR', () => {
    const paragraph = 'Este texto válido se conserva en la sección.';
    const cleaned = cleanOcrSections([
      { id: '4', heading: 'TOMBQFDIPERIUS', type: 'otro', paragraphs: [paragraph] },
      { id: '5', heading: 'AZBARAJOS', type: 'pnj', paragraphs: [paragraph] },
      { id: '6', heading: 'NERONVANO', type: 'pnj', paragraphs: [paragraph] },
      { id: '7', heading: 'ILEUTRA', type: 'pnj', paragraphs: [paragraph] },
      { id: '8', heading: 'NIMMURH', type: 'pnj', paragraphs: [paragraph] },
    ]);

    expect(cleaned.map((section) => section.heading)).toEqual([
      'TUMBA DE DIDERIUS',
      'AZBARA JOS',
      'NERONVAIN',
      'ILEUTHRA',
      'NYMMURH',
    ]);
    expect(cleaned.every((section) => section.paragraphs[0] === paragraph)).toBe(true);
  });

  it('quita una sección si todos sus párrafos son restos de OCR', () => {
    expect(
      cleanOcrSections([
        {
          id: '2',
          heading: 'C VOS',
          type: 'otro',
          paragraphs: ['arb III I I I I li I II I I Í 111 sug. Venta al por menor: US $09,95'],
        },
      ]),
    ).toEqual([]);
  });
});
