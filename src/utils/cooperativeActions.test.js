import { it, expect, vi } from 'vitest';
import { createCooperativeAction, toggleCooperativeReady, reviewTeam, advanceTeam, teamStep, setCooperativeStatus, normalizeCooperativeActions } from './cooperativeActions';
import { mergeSyncValues } from './syncStatus';
import { newSession, evaluateProposal, turnId, undoCombatRequests } from './combatSession';
import { effectiveRollMode } from './character';
import { teamOutcome, finishTeam, missingParticipant, disconnectGrace } from './cooperativeActions';
import { modeWarning, turnWarning } from './combatGuidance';

const heroes = Object.fromEntries(['a','b'].map(id => [id, {
  id, name:id, hp:{current:10}, attacks:[{name:'Golpe',bonus:3,dmg:'1d6+2'}],
}]));
const entries = [{id:'hero-a',charId:'a'},{id:'hero-b',charId:'b'},{id:'orc',kind:'npc',hp:20,ac:12}];
const session = { ...newSession(), claims:{a:'A', b:'B'} };
const planFor = kind => {
  const draft = createCooperativeAction({kind,id:'test',sessionId:session.id,leaderId:'a',allyId:'b',allyName:'B',targetId:'orc',targetName:'Orco'});
  return toggleCooperativeReady(toggleCooperativeReady([draft],'test','a'),'test','b')[0];
};
const approve = (plan, actors = entries) => reviewTeam(session,plan,true,actors,heroes);
it('una desconexión breve conserva el plan, a los 30 segundos se cancela sin perder la ficha', () => {
  vi.useFakeTimers();
  try {
    let state = {combatSession:approve(planFor('combined')),liveTable:{round:2}};
    const start = () => disconnectGrace(session.id,'test','a','A',patch => {state={...state,...patch(state)};});
    const reconnect=start();
    vi.advanceTimersByTime(29000);
    reconnect();
    vi.advanceTimersByTime(3000);
    expect(state.combatSession.teamPlan.status).toBe('aprobada');
    start();
    vi.advanceTimersByTime(30000);
    expect(state.combatSession.teamPlan.status).toBe('cancelada');
    expect(state.combatSession.claims.a).toBe('A');
  } finally { vi.useRealTimers(); }
});
it('cierra el plan si un tercero elimina al objetivo y vuelve a abrirlo al deshacer', () => {
  const s = approve(planFor('combined'));
  const outcome = teamOutcome(s, entries.map(e=>e.id==='orc'?{...e,hp:0}:e));
  const finished = finishTeam(s,outcome,'tercero',1);
  expect(finished.teamPlan.status).toBe('resuelta');
  expect(undoCombatRequests(finished,'tercero').teamPlan).toEqual(s.teamPlan);
  expect(teamOutcome(s,entries.slice(0,2)).status).toBe('cancelada');
});
it('la ayuda dura hasta terminar el turno del aliado y se puede recuperar al deshacer', () => {
  const s = advanceTeam(approve(planFor('assist')),proposal('a','help').p);
  const a={turnId:'1',activeCharacterId:'a'}, b={turnId:'2',activeCharacterId:'b'};
  expect(teamOutcome(s,entries,a,b)).toBeNull();
  expect(teamOutcome(s,entries,b,b)).toBeNull();
  expect(turnWarning(s,b)).toContain('ventaja');
  const expired=finishTeam(s,teamOutcome(s,entries,b,a),'fin',2);
  expect(teamStep(expired,'b')).toBeNull();
  expect(undoCombatRequests(expired,'fin').teamPlan).toEqual(s.teamPlan);
});
it('recupera un plan anterior y devuelve a revisión la aprobación posterior sin acciones', () => {
  const s=approve(planFor('combined'));
  const first=advanceTeam(s,proposal('a').p);
  const finished=advanceTeam(first,proposal('b').p);
  const next=reviewTeam(finished,{...planFor('assist'),id:'segundo'},true,entries,heroes);
  const restored=undoCombatRequests(next,'roll-b');
  expect(restored.teamPlan).toEqual(first.teamPlan);
  expect(restored.teamReviewed.test).toBeUndefined();
  expect(restored.teamReviewed.segundo).toBeUndefined();
});
it('no bloquea por quien ya actuó, distingue presencia desconocida y advierte del cambio manual', () => {
  const s=approve(planFor('combined'));
  expect(missingParticipant(s,null)).toBeNull();
  expect(missingParticipant(s,['B'])).toBe('a');
  expect(missingParticipant(advanceTeam(s,proposal('a').p),['B'])).toBeNull();
  expect(teamOutcome({...s,claims:{a:'A'}},entries).status).toBe('cancelada');
  expect(modeWarning('manual',{team:s.teamPlan})).toContain('plan cooperativo');
  expect(modeWarning('manual',{})).toBe('');
});
it('combina las confirmaciones simultáneas de dos dispositivos sin perder ninguna', () => {
  const plan = planFor('combined');
  const snapshot = readyBy => ({state:{cooperativeActions:[{...plan,status:'preparada',readyBy}]}});
  const result = mergeSyncValues(snapshot([]), snapshot(['a']), snapshot(['b']));
  expect(result.conflicts).toEqual([]);
  expect(result.value.state.cooperativeActions[0].status).toBe('lista');
  expect(normalizeCooperativeActions(result.value.state.cooperativeActions)[0].status).toBe('lista');
});
const proposal = (id, kind = 'attack') => {
  const table = {turnId:id, round:1, activeCharacterId:id, turns:[{id:'hero-'+id}]};
  const p = {id:'roll-'+id,kind,turn:turnId(table),hero:id,device:id.toUpperCase(),index:0,name:'Golpe',natural:15,rolls:[5],target:'orc',ally:'b'};
  return {p, check:(s, actors = entries)=>evaluateProposal(s,table,p,actors,heroes,[],'cerca')};
};
it('solo permite al DM activar planes completos y vigentes con dos jugadores y un objetivo válido', () => {
  const plan = planFor('combined');
  expect(toggleCooperativeReady([plan],plan.id,'otra')[0]).toBe(plan);
  expect(setCooperativeStatus([plan],plan.id,'cancelada','otra')[0]).toBe(plan);
  expect(setCooperativeStatus([plan],plan.id,'resuelta','a')[0]).toBe(plan);
  expect(approve({...plan,readyBy:['a']})).toBe(session);
  expect(approve({...plan,sessionId:'old'})).toBe(session);
  expect(approve(plan,entries.slice(0,2))).toBe(session);
  expect(approve(plan,[...entries.slice(0,2),{...entries[2],side:'ally'}])).toBe(session);
  expect(approve(plan,[{...entries[0],conditions:['Aturdido']},...entries.slice(1)])).toBe(session);
});
it('resuelve un ataque por turno contra el objetivo aprobado y revierte solo la operación indicada', () => {
  const s = approve(planFor('combined'));
  const a=proposal('a'), b=proposal('b');
  expect(a.check(s)).toMatchObject({damage:7,hit:true,field:'actionUsed'});
  expect(a.check(s,[{...entries[0],actionUsed:true},...entries.slice(1)]).error).toBeTruthy();
  expect(advanceTeam(s,{...a.p,target:'otro'})).toBe(s);
  const first=advanceTeam(s,a.p);
  expect(advanceTeam(first,a.p)).toBe(first);
  expect(teamStep(first,'b').targetId).toBe('orc');
  expect(b.check(first).damage).toBe(7);
  const final=advanceTeam(first,b.p);
  expect(final.teamPlan.status).toBe('resuelta');
  expect(undoCombatRequests(final,b.p.id).teamPlan).toEqual(first.teamPlan);
  expect(advanceTeam(s,a.p,true).teamPlan.status).toBe('resuelta');
});
it('Ayudar consume la acción y la ventaja caduca al aprobar el ataque, incluso si falla', () => {
  const plan=planFor('assist');
  const s=approve(plan), help=proposal('a','help'), b=proposal('b');
  expect(help.check(s).field).toBe('actionUsed');
  expect(teamStep(s,'b')).toBeNull();
  const helped=advanceTeam(s,help.p);
  expect(b.check(helped).error).toBeTruthy();
  const step=teamStep(helped,'b');
  expect(step.advantage).toBe(plan.id);
  expect(effectiveRollMode(heroes.b,'attack',step.advantage?'adv':'normal').mode).toBe('adv');
  b.p.target={id:'orc',assist:step.advantage};
  b.p.natural=2;
  expect(b.check(helped).hit).toBe(false);
  const final=advanceTeam(helped,b.p);
  expect(teamStep(final,'b')).toBeNull();
  expect(b.check(final).error).toBeTruthy();
  expect(undoCombatRequests(final,b.p.id).teamPlan).toEqual(helped.teamPlan);
});
