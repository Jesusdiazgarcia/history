// Limpia restos ilegibles del OCR en las secciones ya traducidas.
// Quita párrafos y secciones que son basura de OCR (símbolos, números de tabla,
// palabras cortadas) para que la búsqueda y el panel del DM no muestren ruido.

const INVISIBLE = /[\u200b-\u200d\ufeff\u00ad]/g;
const SUSPICIOUS = /[{}_=~^<>@\\€£¥§¤©®™�]/g;
const FOREIGN = /[ÇçÂâÊêÔôÃãÕõ]/;
const LETTERS = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g;
const HAS_LETTER = /[A-Za-zÁÉÍÓÚÜÑáéíóúñü]/;
const SHORT_VALID = new Set([
  'a', 'al', 'el', 'en', 'es', 'la', 'lo', 'un', 'y', 'o', 'u', 'e', 'se', 'su', 'mi', 'tu', 'te', 'me', 'le',
  'si', 'sí', 'no', 'de', 'ir', 'ha', 'he', 'ti', 'ya', 'ni', 'os', 've', 'fe', 'id', 'ah', 'da', 'va', 'vi', 'di', 'él', 'mí', 'tú', 'sé', 'dé', 'eh', 'oh', 'ja', 'je', 'oy',
  'po', 'sp', 'cp', 'ep', 'pp', 'mo', 'mp', 'té', 'yo', 'x', 'm', 'i',
  'of', 'to', 'in', 'is', 'it', 'on', 'at', 'by', 'or', 'an', 'as', 'be', 'do', 'go', 'so', 'up', 'we', 'my', 'if', 'am', 'us',
]);

// Restos de OCR que no son texto legible (se comparan sin distinguir mayúsculas).
const JUNK_TEXTS = new Set([
  "trollcl'aws , soubare\"i.f' los campos de los muertos",
  'd6',
  'dlo',
  'neronvaln',
  'el reo wiiaros. zhentarim,',
  '(ycépk.,.,',
  'rango :',
  'remi haventree,',
  'mei,',
  'hibe de',
  "' '(ogartigga lili'",
  "'-y abajo 40'",
  'ira cian',
  'solo',
  'faz',
  'caite',
]);

// Correcciones de restos de OCR dentro de párrafos que sí tienen texto válido.
const TEXT_FIXES = [
  [/^b'LANDO\s+/i, ''],
  [/^CVANwRATH\s+\.4\s+/i, ''],
  [/^qqua1sBO\.\s*,\s*el\b/i, 'El'],
  [/Torres de vigilancia SooFT' de 200 pies/gi, 'Torres de vigilancia de 200 pies'],
  [/\bAzbaraJos\b/g, 'Azbara Jos'],
  [/\bRathModar\b/g, 'Rath Modar'],
  [/\bFaer0n\b/g, 'Faerûn'],
  [/\bHumanotd\b/g, 'Humanoide'],
  [/\bDo'lJRDEN\b/g, "Do'Urden"],
  [/\bManual de PlayeFs\b/gi, 'Manual del Jugador'],
  [/\bThayan4\b/g, '4'],
  [/\bIl?d(\d+)\s*\+\s*(\d+)\b/g, '1d$1 + $2'],
  [/\bIl?d(\d+)\b/g, '1d$1'],
  [/\.:LEYEL2\.\s*C\]IGUAL A 5 PIES/g, ''],
  [/\s*laildo»k\s*/g, ' '],
  [/\s+HA\.St\)U 0.*$/g, ''],
  [/•\.\s*/g, '· '],
  [/\bCAPÍTULOS II Y 12:/g, 'CAPÍTULOS 11 Y 12:'],
  [/\bCAPÍTULOS 11 ANI\) 12\b/g, 'CAPÍTULOS 11 Y 12'],
  [/\bEL MAR DE HIELO DE MOVINC\b/g, 'EL MAR DE HIELO EN MOVIMIENTO'],
  [/^(CAP[IÍ]TULOS?\s+\d+(?:\s+Y\s+\d+)?)\s+[1!t]\s+/, '$1 | '],
  [/^CAPÍTULO I\s+(?=[A-ZÁÉÍÓÚÑ])/, 'CAPÍTULO 1 | '],
  [/\bENEEST\b/g, 'GREENEST'],
  [/\bLEVET- 2\b/g, 'NIVEL 2'],
  [/\bLANGOEOROSA\b/g, 'LANGDEDROSA CYANWRATH'],
  [/\bF RULAM LUNES\b/g, 'FRULAM MONDATH'],
  [/\bIOOFT\b/g, 'RECOMPENSAS'],
  [/\bREY MELANDRACA\b/g, 'REY MELANDRACH'],
  [/\bseñor isteval\b/g, 'Señor Isteval'],
  [/\bDRAGONES METALICOS\b/g, 'DRAGONES METÁLICOS'],
  [/\bRESUMEN DE INICIO DE CAMPPA\b/g, 'RESUMEN DE INICIO DE CAMPAÑA'],
  [/\bTOMBQFDIPERIUS\b/g, 'TUMBA DE DIDERIUS'],
  [/\bAZBARAJOS\b/g, 'AZBARA JOS'],
  [/\bNERONVANO\b/g, 'NERONVAIN'],
  [/\bILEUTRA\b/g, 'ILEUTHRA'],
  [/\blleuthra\b/g, 'Ileuthra'],
  [/\bNIMMURH\b/g, 'NYMMURH'],
];

export function normalizeOcrText(text) {
  return String(text || '')
    .replace(INVISIBLE, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\bld(\d{1,2})\b/g, '1d$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Corrige mayúsculas raras del OCR: PERrera -> Perrera, DRAGONCLAw -> Dragonclaw.
const repairCase = (text) =>
  text.replace(/\b([A-ZÁÉÍÓÚÑ]{2,})([a-záéíóúñ]+)(?=\b|[.,;:!?])/g, (_, upper, lower) => upper[0] + upper.slice(1).toLowerCase() + lower);

const applyTextFixes = (raw) => {
  let out = repairCase(normalizeOcrText(raw));
  for (const [pattern, replacement] of TEXT_FIXES) out = out.replace(pattern, replacement);
  return normalizeOcrText(out);
};

const sanitizeFixed = (text) => normalizeOcrText(text.replace(SUSPICIOUS, ' '));
const stripEdges = (token) => token.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');

const isLegibleFixedText = (x) => {
  if (JUNK_TEXTS.has(x.toLowerCase())) return false;
  if (x.length < 2) return false;
  if (/^[';]/.test(x)) return false;
  const letters = (x.match(LETTERS) || []).length;
  if (!letters || letters / x.length < 0.45) return false;
  if ((x.match(SUSPICIOUS) || []).length > Math.max(1, x.length * 0.02)) return false;
  if (/^(\p{L})\1+$/u.test(x)) return false;
  if (x.length <= 30 && (x.match(/[.,;:!?'"()\-–—]/g) || []).length / x.length >= 0.3) return false;

  const tokens = x.split(/\s+/).filter(Boolean);
  const wordTokens = tokens.filter((token) => HAS_LETTER.test(token));
  if (!wordTokens.length) return false;
  if (tokens.length === 1 && /^(?:d\d+|\d+d\d+)$/i.test(tokens[0])) return false;

  const romanTokens = tokens.filter((token) => /^[IVXLC]+[.,;:]?$/.test(token));
  if (romanTokens.length >= 4) return false;

  const invalidShort = tokens.filter((token) => {
    const core = stripEdges(token);
    return core.length > 0 && core.length <= 2 && /^[a-záéíóúüñ]+$/.test(core) && !SHORT_VALID.has(core);
  });
  if (invalidShort.length >= 2) return false;
  if (tokens.length >= 2 && new Set(tokens.map((token) => token.toLowerCase())).size === 1) return false;

  const badTokens = wordTokens.filter((token) => {
    const core = stripEdges(token);
    if (!core) return false;
    if (FOREIGN.test(core)) return true;
    if (/[^\p{L}\d'’–—-]/u.test(core)) return true;
    if (/\d/.test(core) && /\p{L}/u.test(core)) {
      return !/^(?:\d+[A-Za-z]{1,2}|[A-Za-z]\d+|d\d+|\d+d\d+)$/.test(core);
    }
    const word = core.replace(/[^\p{L}]/gu, '');
    if (word.length < 3) return false;
    if (word.length >= 5 && /II/.test(word)) return true;
    const hasLower = /[a-záéíóúüñ]/.test(word);
    const hasUpper = /[A-ZÁÉÍÓÚÜÑ]/.test(word);
    if (!hasLower || !hasUpper) return false;
    return !/^\p{Lu}\p{Ll}+$/u.test(word);
  });

  return badTokens.length / wordTokens.length < 0.2;
};

export function isLegibleOcrText(raw) {
  return isLegibleFixedText(applyTextFixes(raw));
}

export function cleanOcrSections(sections) {
  const cleaned = [];
  for (const section of sections) {
    const heading = applyTextFixes(section.heading);
    if (!isLegibleFixedText(heading)) continue;
    const paragraphs = (section.paragraphs || [])
      .map(applyTextFixes)
      .filter(isLegibleFixedText)
      .map(sanitizeFixed)
      .filter(Boolean);
    if (!paragraphs.length) continue;
    cleaned.push({ ...section, heading: sanitizeFixed(heading), paragraphs });
  }
  return cleaned;
}
