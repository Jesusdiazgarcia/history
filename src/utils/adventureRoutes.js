import { hasGrimoire } from './spellcasting';

export function adventureRoutes({ mobile, dm, hero, playing, myTurn, save, remote, onTable }) {
  const home = ['/', 'Inicio', 'home'];
  const group = ['/#personajes', mobile ? 'Grupo' : 'Personajes', 'groups'];
  const create = ['/forja', 'Crear', 'person_add'];
  const sheet = hero && ['/hoja/' + hero.id, 'Ficha', mobile ? 'badge' : 'person'];
  const spells = hasGrimoire(hero) && ['/grimorio/' + hero.id, 'Grimorio', 'auto_stories'];
  const prompt = myTurn && (mobile || !onTable);
  const localSave = myTurn && save && !remote && playing;
  const table = [
    localSave ? '/hoja/' + playing.id + '#salvacion' : myTurn ? '/mesa#acciones' : '/mesa',
    prompt || localSave ? (save ? 'Salvación' : 'Tu turno') : 'Mesa',
    myTurn ? 'bolt' : 'casino',
  ];
  const links = dm
    ? [home, ['/dm', 'Campaña', 'shield_person'], table, ['/combate', 'Combate', 'swords']]
    : mobile && hero
      ? [home, sheet, table, spells || group]
      : [home, group, table, spells || sheet || create];

  const more = [
    localSave && ['/mesa', 'Mesa', 'casino'],
    sheet && [sheet[0], 'Ficha de ' + hero.name, 'person'],
    ['/#personajes', 'Personajes', 'groups'],
    spells,
    mobile && hero && [sheet[0] + '#equipo', 'Equipo', 'backpack'],
    ['/forja', 'Crear personaje', 'person_add'],
    ['/#gestion', 'Gestión de campaña', 'inventory_2'],
    ['/aprender', 'Aprender a jugar', 'school'],
    mobile && ['/cuenta', 'Mi cuenta', 'person_outline'],
  ].filter(item => item && !links.some(([path]) => path === item[0]));
  return { links, more };
}
