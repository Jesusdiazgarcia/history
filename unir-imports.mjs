import fs from 'node:fs';

const file = 'src/pages/RosterPage.jsx';
const text = fs.readFileSync(file, 'utf8');
const pattern = /^import \{([^}]*)\} from (['"])\.\.\/utils\/navigation\2;?[ \t]*\r?\n/gm;
const found = [...text.matchAll(pattern)];
if (found.length < 2) {
  console.log('No hay imports repetidos de navigation. No cambié nada.');
  process.exit(1);
}
const names = [...new Set(found.flatMap(m => m[1].split(',').map(n => n.trim()).filter(Boolean)))];
const line = `import { ${names.join(', ')} } from '../utils/navigation';\n`;
let first = true;
fs.writeFileSync(file, text.replace(pattern, () => {
  if (!first) return '';
  first = false;
  return line;
}));
console.log('Listo: ' + line);
