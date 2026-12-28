import { hasGrimoire } from './spellcasting';
import { turnId } from './combatSession';

export function playerPrompt(state, hero) {
  const table = state.liveTable;
  if (!hero || !table?.turns?.length) return null;
  const canRespond = table.combatants && state.combatSession && state.combatSession.mode !== 'manual';
  const pending = canRespond && Object.values(state.combatSession.requests || {}).some(request =>
    request && !request.closed && request.heroes?.includes(hero.id) && !request.answers?.[hero.id] &&
    (request.kind !== 'reaction' || request.turn === turnId(table)));
  if (pending) return 'Responder';
  if (table.activeCharacterId !== hero.id) return null;
  return hero.hp?.current === 0 && !hero.dead && !hero.deathSaves?.dead && !hero.deathSaves?.stable
    ? 'Salvación' : 'Tu turno';
}

export function adventureRoutes({ mobile, dm, dmArea, member, hero, playing, myTurn, save, remote, onTable, pending }) {
  const home = ['/', 'Inicio', 'home'];
  const group = ['/#personajes', 'Personajes', 'groups'];
  const campaigns = ['/campanas', 'Campañas', 'map'];
  const learn = ['/aprender', 'Aprender', 'school'];
  const account = mobile && ['/cuenta', 'Mi cuenta', 'person_outline'];
  if (dm) {
    const preview = ['/mesa?preview=dm', mobile ? 'Vista' : 'Vista de mesa', 'visibility'];
    return {
      links: [home, ['/dm' + (dmArea ? '?area=' + dmArea : ''), 'Director', 'shield_person'], preview, ['/combate', 'Combate', 'swords']],
      more: [campaigns, group, learn, account].filter(Boolean),
    };
  }

  const create = ['/forja', 'Crear', 'person_add'];
  const sheet = hero && ['/hoja/' + hero.id, 'Ficha', mobile ? 'badge' : 'person'];
  const spells = hasGrimoire(hero) && ['/grimorio/' + hero.id, 'Grimorio', 'auto_stories'];
  const equipment = hero && [sheet[0] + '#equipo', 'Equipo', 'backpack'];
  const localSave = myTurn && save && !remote && playing;
  const prompt = myTurn && (mobile || !onTable || save);
  const table = [
    localSave ? '/hoja/' + playing.id + '#salvacion' : myTurn || pending ? '/mesa#acciones' : '/mesa',
    pending ? 'Responder' : prompt ? (save ? 'Salvación' : 'Tu turno') : 'Mesa',
    myTurn || pending ? 'bolt' : 'casino',
  ];
  const links = [home, sheet || group, table, spells || equipment || (member ? learn : create)];
  const more = [
    localSave && ['/mesa', 'Mesa', 'casino'],
    group, campaigns, learn, account,
  ].filter(item => item && !links.some(([path]) => path === item[0]));
  return { links, more };
}
