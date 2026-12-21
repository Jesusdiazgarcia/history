// Coordenadas de lectura con origen arriba a la izquierda, tanto en PDF como en OCR.
function rowsFromItems(items) {
  const rows = [];
  for (const part of items.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(part.y - row.y) <= Math.max(1, part.height * .24)) row.parts.push(part);
    else rows.push({ y: part.y, parts: [part] });
  }
  return rows.map(row => {
    const runs = [];
    for (const part of row.parts.sort((a, b) => a.x - b.x)) {
      const last = runs.at(-1);
      const gap = part.x - last?.right;
      if (last && gap < part.height * 1.25) {
        last.text += (gap > part.height * .17 || last.spaceAfter || part.spaceBefore ? ' ' : '') + part.text;
        last.spaceAfter = part.spaceAfter;
        last.right = Math.max(last.right, part.right);
        last.height = Math.max(last.height, part.height);
      } else runs.push({ ...part });
    }
    return runs;
  });
}

// Una separación persistente entre bloques de texto indica dos columnas.
// Un título de ancho completo corta ambas columnas y abre una nueva franja.
export function arrangePage(items, height) {
  items = items.filter(({ text, y }) => !(height && y > height * .93 &&
    /^(?:\d+\s+)?(?:parte|cap[ií]tulo|part|chapter)\s+\d+\b/i.test(text)));
  if (!items.length) return { text: '' };
  const rows = rowsFromItems(items);
  const lines = rows.flat();
  const left = Math.min(...lines.map(l => l.x));
  const width = Math.max(...lines.map(l => l.right)) - left;
  const size = lines.map(l => l.height).sort((a, b) => a - b)[Math.floor(lines.length / 2)];
  let best = 0;
  let divider;
  for (let i = 36; i <= 64; i++) {
    const x = left + width * i / 100;
    let before = 0, after = 0, spanning = 0;
    for (const line of lines) {
      if (line.right - line.x < width * .15) continue;
      if (line.right <= x - size * .2) before++;
      else if (line.x >= x + size * .2) after++;
      else spanning++;
    }
    const score = Math.min(before, after) - spanning * .8;
    if (Math.min(before, after) >= 2 && score > best) {
      best = score;
      divider = x;
    }
  }
  const output = [];
  const columns = [[], []];
  const write = group => {
    let previous;
    for (const line of group) {
      if (previous && (line.y - previous.y > size * 1.65 || line.height > size * 1.3 ||
          previous.height > size * 1.3)) output.push('');
      output.push(line.text);
      previous = line;
    }
    if (group.length) output.push('');
  };
  const flush = () => columns.forEach(column => write(column.splice(0)));
  const merge = runs => ({ ...runs[0], text: runs.map(l => l.text).join(' ') });
  for (const row of rows) {
    if (divider && row.some(l => l.x < divider && l.right > divider)) {
      flush();
      write([merge(row)]);
    } else {
      for (const [side, column] of columns.entries()) {
        const runs = row.filter(l => Number(Boolean(divider && l.x >= divider)) === side);
        if (runs.length) column.push(merge(runs));
      }
    }
  }
  flush();
  return { text: output.join('\n').trim(), uncertain: Boolean(divider && best < 2) };
}

export function layoutPdfItems(items, viewport) {
  const parts = items.filter(i => i.str?.trim());
  if (parts.some(i => !i.transform)) return { text: parts.map(i => i.str).join('\n'), uncertain: true };
  return arrangePage(parts.map(item => {
    const [, , , , px, py] = item.transform;
    const [x, y] = viewport ? viewport.convertToViewportPoint(px, py) : [px, -py];
    const height = item.height || Math.abs(item.transform[3]) || 10;
    return { x, y, right: x + (item.width || 0), height, text: item.str.trim(),
      spaceBefore: /^\s/.test(item.str), spaceAfter: /\s$/.test(item.str) };
  }), viewport?.height);
}
