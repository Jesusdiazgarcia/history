import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { actionGroups, actionProblem, turnPrompt, proposalCosts, turnWarning } from './combatGuidance';
import { splitRewards, closeEncounter, applyReward, pendingXp } from './encounterRewards';
import { createCampaignBackup, normalizeCampaignBackup } from './campaignBackup';
import { assignLootOffer, toggleLootInterest } from './campaignInteractions';
import { Chronicle } from '../components/CombatLink';
import MechanicHelp from '../components/MechanicHelp';
import TurnBudget from '../components/TurnBudget';
import { CONTEXTUAL_TIPS } from '../data/contextualTips';

it('presenta cuatro acciones sin perder la elección, el plan ni herramientas secundarias',()=>{
  const actions=['attack','dodge','spell','move','trade','help','other'];
  const {main,other}=actionGroups(actions,'trade','help');
  expect(main).toHaveLength(4);
  expect(main).toEqual(expect.arrayContaining(['trade','help']));
  expect([...main,...other].sort()).toEqual([...actions].sort());
  expect(turnPrompt({reaction:true,own:true,active:true})).toContain('reacción');
  expect(turnPrompt({active:true,choice:'attack',target:'Ogro'})).toContain('Ogro');
  expect(actionProblem({hp:{current:0}},{})).toContain('0 PG');
  expect(actionProblem({hp:{current:8}},{conditions:['Paralizado']})).toContain('Paralizado');
  expect(turnWarning(null,null,{})).toBe('');
});
it('la crónica aclara los recursos gastados y distingue las acciones revertidas',()=>{
  const costs=proposalCosts({}, {field:'actionUsed',cost:{label:'Ranura de nivel 2',level:2}},true);
  const log=[{id:'x',round:2,text:'Luz',costs}];
  const show=()=>renderToStaticMarkup(<Chronicle session={{log}}/>);
  expect(show()).toContain('Acción · Ranura de nivel 2');
  log.unshift({id:'y',round:2,reverses:'x',text:'Deshacer'});
  expect(show()).toContain('Acción deshecha');
  expect(show()).not.toContain('Utilizado');
  expect(proposalCosts({},{cost:{level:0,label:'Truco'}},true)).toEqual([]);
});
it('el catálogo manual conserva todos los consejos aunque ya se hayan leído',()=>{
  const html=renderToStaticMarkup(<MechanicHelp/>);
  for(const tip of Object.values(CONTEXTUAL_TIPS)) expect(html).toContain(tip.title);
});
it('explica junto a los recursos por qué un personaje no puede actuar',()=>{
  const html=renderToStaticMarkup(<TurnBudget
    hero={{ hp: { current: 8 }, speed: 9, conditions: ['Paralizado'] }}
    entry={{ conditions: [] }}
  />);
  expect(html).toContain('No puedes actuar ahora: Paralizado');
  expect(html).toContain('Ver ayuda: Recursos del turno');
});
it('reparte PX, monedas y botín al cierre y conserva los resultados al restaurar',()=>{
  const roster=['ada','bea','cris'].map(id=>({id,level:1,exp:0,coins:{po:0},hp:{current:12}}));
  const entries=[...roster.map(h=>({id:'hero-'+h.id,kind:'hero',charId:h.id})),
    {id:'orc',kind:'npc',hp:0,xp:101},{id:'old',kind:'npc',hp:0,xp:70,xpClaimed:true}];
  const rows=splitRewards(roster,{xp:pendingXp(entries),po:14,pp:7,pc:1});
  const characters=roster.map((h,i)=>applyReward(h,rows[i]));
  const offers=toggleLootInterest([{id:'sword',status:'open'}],'sword','bea');
  const lootOffers=assignLootOffer(offers,'sword','bea');
  expect(assignLootOffer(lootOffers,'sword','ada')).toEqual(lootOffers);
  expect(pendingXp(closeEncounter({entries}).entries)).toBe(0);
  const save=createCampaignBackup({characters,campaignState:{lootOffers,encounterResults:[{id:'victoria',rows}]},
    privateCampaignState:{dmTopics:{secret:'Próximo encuentro'}}});
  const restored=normalizeCampaignBackup(JSON.parse(JSON.stringify(save)));
  expect(restored.characters.reduce((sum,h)=>sum+h.exp,0)).toBe(101);
  for(const [key,total] of Object.entries({po:14,pp:7,pc:1}))
    expect(restored.characters.reduce((sum,h)=>sum+(h.coins[key]||0),0)).toBe(total);
  expect(restored.campaignState.lootOffers[0].assignedTo).toBe('bea');
  expect(restored.campaignState.encounterResults[0].rows).toEqual(rows);
  expect(restored.privateCampaignState.dmTopics.secret).toBe('Próximo encuentro');
  expect(JSON.stringify(restored.campaignState)).not.toContain('Próximo encuentro');
});
