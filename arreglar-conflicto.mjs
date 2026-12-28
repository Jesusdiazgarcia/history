import fs from 'node:fs';

const file = 'src/pages/RosterPage.jsx';
const text = fs.readFileSync(file, 'utf8');
const marks = /^<<<<<<< ours\r?\n([\s\S]*?)^=======\r?\n([\s\S]*?)^>>>>>>> theirs\r?\n/gm;
if ((text.match(marks) || []).length !== 1) {
  console.log('No encontré exactamente un conflicto. No cambié nada.');
  process.exit(1);
}
const stillUsed = text.includes('<BeginnerModeToggle');
let result = '';
const fixed = text.replace(marks, (_, a, b) => {
  const lines = part => part.split(/(?<=\n)/).filter(Boolean);
  const ours = lines(a);
  const extra = lines(b).filter(line => !ours.some(o => o.trim() === line.trim()));
  result = [...ours, ...extra]
    .filter(line => stillUsed || !line.startsWith('import BeginnerModeToggle '))
    .join('');
  return result;
});
fs.writeFileSync(file, fixed);
console.log('Conflicto resuelto. Estas líneas quedaron:\n' + result);
