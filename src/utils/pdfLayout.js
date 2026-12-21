// Coordenadas de lectura con origen arriba a la izquierda, tanto en PDF como en OCR.

// Agrupa fragmentos en filas visuales sin unirlos todavía en horizontal.
function groupRows(items) {
  const rows = [];
  for (const part of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    const tolerance = row ? Math.max(1, Math.min(row.height, part.height) * .35) : 0;
    if (row && Math.abs(part.y - row.y) <= tolerance) {
      row.parts.push(part);
      row.height = Math.min(row.height, part.height);
    } else {
      rows.push({ y: part.y, height: part.height, parts: [part] });
    }
  }
  return rows;
}

// Une fragmentos de una misma fila dentro de una zona (columna o ancho completo).
function joinRow(parts) {
  const runs = [];
  for (const part of [...parts].sort((a, b) => a.x - b.x)) {
    const last = runs.at(-1);
    if (!last) {
      runs.push({ ...part });
      continue;
    }
    const gap = part.x - last.right;
    const base = Math.max(1, Math.min(last.height, part.height));
    if (gap < base * 1.25) {
      last.text += (gap > base * .17 || last.spaceAfter || part.spaceBefore ? ' ' : '') + part.text;
      last.spaceAfter = part.spaceAfter;
      last.right = Math.max(last.right, part.right);
      last.height = Math.max(last.height, part.height);
    } else {
      runs.push({ ...part });
    }
  }
  return runs;
}

// Busca una separación vertical persistente entre dos zonas de texto.
// Se calcula antes de unir fragmentos para que un hueco pequeño de columna
// no desaparezca al fusionar dos bloques de la misma fila.
function findDivider(rows, left, width, size) {
  let best = 0;
  let low;
  let high;
  const margin = Math.max(2, size * .5);
  for (let i = 36; i <= 64; i++) {
    const x = left + width * i / 100;
    let leftRows = 0;
    let rightRows = 0;
    let spanningRows = 0;
    for (const row of rows) {
      const crossing = row.parts.some(part => part.x < x - margin && part.right > x + margin);
      if (crossing) {
        spanningRows++;
        continue;
      }
      const hasLeft = row.parts.some(part => part.right <= x + margin && part.right - part.x >= width * .08);
      const hasRight = row.parts.some(part => part.x >= x - margin && part.right - part.x >= width * .08);
      if (hasLeft) leftRows++;
      if (hasRight) rightRows++;
    }
    const score = Math.min(leftRows, rightRows) - spanningRows * .8;
    if (Math.min(leftRows, rightRows) < 2) continue;
    if (score > best) {
      best = score;
      low = high = x;
    } else if (score === best && best > 0) {
      high = x;
    }
  }
  if (low === undefined) return null;
  return { divider: (low + high) / 2, best };
}

// Una separación persistente entre bloques de texto indica dos columnas.
// Un título de ancho completo corta ambas columnas y abre una nueva franja.
export function arrangePage(items, height) {
  items = items.filter(({ text, y }) => !(height && y > height * .93 &&
    /^(?:\d+\s+)?(?:parte|cap[ií]tulo|part|chapter)\s+\d+\b/i.test(text)));
  if (!items.length) return { text: '' };
  const rows = groupRows(items);
  const lines = rows.flatMap(row => joinRow(row.parts));
  const left = Math.min(...lines.map(l => l.x));
  const width = Math.max(...lines.map(l => l.right)) - left;
  const size = lines.map(l => l.height).sort((a, b) => a - b)[Math.floor(lines.length / 2)];
  const dividerInfo = findDivider(rows, left, width, size);
  const divider = dividerInfo?.divider;
  const output = [];
  const columns = [[], []];
  const write = group => {
    let previous;
    let lastLineIndex = -1;
    for (const line of group) {
      const largeTitle = line.height > size * 1.3;
      const previousTitle = previous && previous.height > size * 1.3;
      if (largeTitle && previousTitle && lastLineIndex >= 0 &&
          line.y - previous.y <= Math.max(line.height, previous.height) * 1.6 &&
          Math.max(line.height, previous.height) / Math.max(1, Math.min(line.height, previous.height)) <= 1.7) {
        output[lastLineIndex] += ' ' + line.text;
        previous = line;
        continue;
      }
      const changedHeight = previous &&
        Math.abs(line.height - previous.height) > Math.max(1, Math.min(line.height, previous.height)) * .25;
      if (previous && (line.y - previous.y > size * 1.65 || largeTitle || previousTitle || changedHeight)) {
        output.push('');
      }
      output.push(line.text);
      lastLineIndex = output.length - 1;
      previous = line;
    }
    if (group.length) output.push('');
  };
  const flush = () => columns.forEach(column => write(column.splice(0)));
  const merge = runs => joinRow(runs).map(run => run.text).join(' ');
  for (const row of rows) {
    const crosses = divider && row.parts.some(part => part.x < divider && part.right > divider);
    if (crosses) {
      flush();
      write([{ ...joinRow(row.parts)[0], text: merge(row.parts), height: Math.max(...row.parts.map(p => p.height)), y: row.y }]);
    } else {
      for (const [side, column] of columns.entries()) {
        const parts = row.parts.filter(part =>
          Number(Boolean(divider && part.x >= divider)) === side);
        if (!parts.length) continue;
        const runs = joinRow(parts);
        column.push({
          x: Math.min(...runs.map(run => run.x)),
          right: Math.max(...runs.map(run => run.right)),
          y: row.y,
          height: Math.max(...runs.map(run => run.height)),
          text: runs.map(run => run.text).join(' '),
        });
      }
    }
  }
  flush();
  return { text: output.join('\n').trim(), uncertain: Boolean(divider && dividerInfo.best < 2) };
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
