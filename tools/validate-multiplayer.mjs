// Ejecutar con Node 22+. Solo utiliza un PostgreSQL efímero. No lee .env.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { mergeSyncValues } from '../src/utils/syncStatus.js';
import { spellRequests } from '../src/utils/combatRequests.js';
import { validateCampRoll, spendCampDie } from '../src/utils/camp.js';
import { openMailbox, readLetter, seal } from '../src/utils/whispers.js';

const db = new PGlite({ extensions: { pgcrypto } });
const [dm, first, second, outsider] = Array.from({ length: 4 }, () => crypto.randomUUID());
const invite = crypto.randomUUID().replaceAll('-', '');
const session = { id:'session', mode:'assisted', claims:{}, proposals:{}, plans:{}, requests:{}, signals:{}, log:[] };
const heroes = ['ada','bea'].map(id => ({ id, coins:{po:10}, hp:{current:10} }));
const board = { turnId:'turn', round:1, activeCharacterId:'ada', turns:[{id:'hero-ada'}],
  combatants:heroes.map(h => ({kind:'hero',characterId:h.id,id:'hero-'+h.id})) };
const state = { combatSession:session, liveTable:board, combatTargets:{} };
let passed = 0;
let failed = 0;

async function as(actor, sql, params = []) {
  return db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [actor]);
    return (await tx.query(sql, params)).rows;
  });
}

async function read(actor) {
  const [row] = await as(actor, "select state, characters, updated_at::text as version from campaigns where id = 'test'");
  assert.ok(row, 'La campaña debe ser visible');
  return row;
}

async function update(actor, row) {
  const rows = await as(actor, "update campaigns set state=$1::jsonb, characters=$2::jsonb, updated_at=greatest(clock_timestamp(),updated_at+interval '1 millisecond') where id='test' and updated_at=$3::timestamptz returning id",
    [JSON.stringify(row.state), JSON.stringify(row.characters), row.version]);
  return rows.length;
}

async function edit(actor, change) {
  const row = await read(actor);
  change(row.state.combatSession, row);
  assert.equal(await update(actor,row), 1);
}

const deniedPrivateInsert = (actor, campaignId) => as(actor,
  "insert into campaign_private_state (campaign_id,state) values ($1,'{}'::jsonb)", [campaignId])
  .then(() => false, error => error.code === '42501');

async function test(label, fn) {
  try {
    await fn();
    console.log('OK', label);
    passed++;
  } catch (error) {
    console.error('FALLO', label, error.message.slice(0,180));
    failed++;
  }
}

async function validate() {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
    grant usage on schema auth to authenticated, anon;
    create publication supabase_realtime;
  `);
  await db.query('insert into auth.users values($1),($2),($3),($4)', [dm,first,second,outsider]);
  for (const file of ['supabase_schema.sql','supabase_improvements.sql','supabase_combat.sql','supabase_accounts.sql']) {
    await db.exec(await readFile(new URL('../' + file,import.meta.url), 'utf8'));
  }
  await as(dm, "select * from create_campaign_with_invite('test','Mesa de prueba',$1::jsonb,$2::jsonb,$3::jsonb,$4)",
    [JSON.stringify(heroes), JSON.stringify(state), JSON.stringify({dmTopics:{secret:'pista'}}),invite]);
  for (const actor of [first,second]) {
    assert.equal((await as(actor,'select * from campaigns')).length,0);
    await as(actor, 'select * from join_campaign_by_invite($1)',[invite]);
  }
  await test('La invitación base no devuelve el roster completo a un miembro', async () => {
    const [joined] = await as(first, 'select * from join_campaign_by_invite($1)', [invite]);
    assert.deepEqual(joined.campaign_characters, []);
  });
  await test('Reaplicar schema, improvements y combate conserva campaña, miembros y estado privado', async () => {
    const before = await read(dm);
    const beforePrivate = await as(dm, "select state from campaign_private_state where campaign_id='test'");
    for (const file of ['supabase_schema.sql','supabase_improvements.sql','supabase_combat.sql','supabase_accounts.sql']) {
      await db.exec(await readFile(new URL('../' + file, import.meta.url), 'utf8'));
    }
    for (const actor of [dm,first,second]) assert.deepEqual(await read(actor),before);
    assert.deepEqual(await as(dm, "select state from campaign_private_state where campaign_id='test'"), beforePrivate);
    const [inserted] = (await db.query("insert into public.campaigns (id, state) values ('trigger-test', $1::jsonb) returning state",
      [JSON.stringify({ ok: true, pdfLibrary: [{ id: 'x' }] })])).rows;
    assert.equal(inserted.state.ok, true);
    assert.equal(inserted.state.pdfLibrary, undefined);
    await db.query("delete from public.campaigns where id='trigger-test'");
  });
  await test('Notas privadas del DM', async () => {
    assert.equal((await as(dm,'select * from campaign_private_state')).length,1);
    assert.equal((await as(first,'select * from campaign_private_state')).length,0);
  });
  await test('El listado de campaña devuelve solo membresías propias y rol de campaña', async () => {
    const ownerRows = await as(dm, 'select * from list_my_campaigns()');
    assert.deepEqual(ownerRows, [{ campaign_id:'test', campaign_name:'Mesa de prueba', campaign_role:'owner' }]);
    const memberRows = await as(first, 'select * from list_my_campaigns()');
    assert.deepEqual(memberRows, [{ campaign_id:'test', campaign_name:'Mesa de prueba', campaign_role:'member' }]);
    assert.deepEqual(await as(second, 'select campaign_id, campaign_name, campaign_role from list_my_campaigns()'),
      [{ campaign_id:'test', campaign_name:'Mesa de prueba', campaign_role:'member' }]);
    assert.deepEqual(await as(outsider, 'select * from list_my_campaigns()'), []);
  });
  await test('La biblioteca de PDF heredada se migra al estado privado', async () => {
    await db.exec('set session_replication_role = replica');
    await db.query("update campaigns set state = state || $1::jsonb where id='test'",
      [JSON.stringify({
        pdfLibrary: [{ id: 'imp', name: 'El alcalde es el traidor.pdf' }],
        playerInfo: { keep: 'si' },
        dmTopics: { attendance: ['ada'], playerRecap: 'resumen', playerBoard: { sceneTitle: 'Sala' }, secret: 'no-publicar' },
        dmTools: { quickNote: 'nota privada' },
      })]);
    await db.exec('set session_replication_role = origin');
    assert.equal((await read(dm)).state.pdfLibrary[0].name, 'El alcalde es el traidor.pdf');
    await db.exec(await readFile(new URL('../supabase_schema.sql', import.meta.url), 'utf8'));
    const dmRow = await read(dm);
    const playerRow = await read(first);
    assert.equal(dmRow.state.pdfLibrary, undefined);
    assert.equal(playerRow.state.pdfLibrary, undefined);
    assert.equal(dmRow.state.playerInfo.keep, 'si');
    assert.deepEqual(dmRow.state.playerInfo.attendance, ['ada']);
    assert.equal(dmRow.state.playerInfo.playerRecap, 'resumen');
    assert.equal(dmRow.state.playerInfo.playerBoard.sceneTitle, 'Sala');
    assert.equal(dmRow.state.dmTopics, undefined);
    assert.equal(dmRow.state.dmTools, undefined);
    assert.ok(!JSON.stringify(dmRow.state).includes('no-publicar'));
    assert.ok(!JSON.stringify(dmRow.state).includes('nota privada'));
    assert.ok(!JSON.stringify(playerRow.state).includes('alcalde'));
    const [priv] = await as(dm, "select state from campaign_private_state where campaign_id='test'");
    assert.equal(priv.state.pdfLibrary[0].name, 'El alcalde es el traidor.pdf');
    assert.equal(priv.state.dmTopics.secret, 'pista');
    assert.equal(priv.state.dmTools.quickNote, 'nota privada');
    assert.equal((await as(first,'select * from campaign_private_state')).length,0);
    assert.equal(await deniedPrivateInsert(first, 'test'), true);
    const row = await read(first);
    row.state.keepAfterTrigger = 'ok';
    row.state.pdfLibrary = [{ id: 'nuevo', name: 'Secreto.pdf' }];
    assert.equal(await update(first, row), 1);
    const after = await read(first);
    assert.equal(after.state.pdfLibrary, undefined);
    assert.equal(after.state.keepAfterTrigger, 'ok');
    assert.ok(!JSON.stringify(after.state).includes('Secreto.pdf'));
    const migratedDm = await read(dm);
    const migratedPrivate = await as(dm, "select state from campaign_private_state where campaign_id='test'");
    await db.exec(await readFile(new URL('../supabase_schema.sql', import.meta.url), 'utf8'));
    assert.deepEqual(await read(dm), migratedDm);
    assert.deepEqual(await as(dm, "select state from campaign_private_state where campaign_id='test'"), migratedPrivate);
  });
  await test('La migración conserva la biblioteca privada existente y los snapshots históricos', async () => {
    await db.exec('set session_replication_role = replica');
    await db.query("insert into public.campaigns (id,name,state) values ('legacy-existing','Prueba',$1::jsonb)", [JSON.stringify({
      foo: 'bar',
      pdfLibrary: [{ id: 'viejo', name: 'Viejo.pdf' }],
      dmTopics: { playerRecap: 'resumen-legacy', playerBoard: { sceneTitle: 'Sala' } },
    })]);
    await db.query("insert into public.campaign_private_state (campaign_id,state) values ('legacy-existing',$1::jsonb)", [JSON.stringify({
      dmTopics: { secret: 'actual' }, pdfLibrary: [{ id: 'actual', name: 'Actual.pdf' }],
    })]);
    const [createdSnapshot] = (await db.query("insert into public.campaign_snapshots (campaign_id,state,private_state) values ('legacy-existing',$1::jsonb,$2::jsonb) returning id",
      [JSON.stringify({ keep: 1, pdfLibrary: [{ id: 'snap-viejo', name: 'Snap viejo.pdf' }], dmTools: { quickNote: 'snap-tool' } }),
        JSON.stringify({ dmTopics: { secret: 'snap' } })])).rows;
    const [existingSnapshot] = (await db.query("insert into public.campaign_snapshots (campaign_id,state,private_state) values ('legacy-existing',$1::jsonb,$2::jsonb) returning id",
      [JSON.stringify({ keep: 2, pdfLibrary: [{ id: 'snap-nuevo', name: 'Snap nuevo.pdf' }] }),
        JSON.stringify({ pdfLibrary: [{ id: 'snap-actual', name: 'Snap actual.pdf' }] })])).rows;
    await db.query("insert into public.campaigns (id,name,state) values ('legacy-null','Null',$1::jsonb)",
      [JSON.stringify({ keep: 3, pdfLibrary: null })]);
    const [testSnapshot] = (await db.query("insert into public.campaign_snapshots (campaign_id,state,private_state) values ('test',$1::jsonb,$2::jsonb) returning id",
      [JSON.stringify({ keep: 9, pdfLibrary: [{ id: 'test-snap', name: 'Test.pdf' }] }),
        JSON.stringify({ dmTopics: { secret: 'snap-test' } })])).rows;
    await db.exec('set session_replication_role = origin');
    await db.exec(await readFile(new URL('../supabase_schema.sql', import.meta.url), 'utf8'));
    const [row] = (await db.query("select state from public.campaigns where id='legacy-existing'")).rows;
    const [privRow] = (await db.query("select state from public.campaign_private_state where campaign_id='legacy-existing'")).rows;
    const [snapshotRow] = (await db.query('select state, private_state from public.campaign_snapshots where id=$1', [createdSnapshot.id])).rows;
    const [existingSnapshotRow] = (await db.query('select state, private_state from public.campaign_snapshots where id=$1', [existingSnapshot.id])).rows;
    const [nullRow] = (await db.query("select state from public.campaigns where id='legacy-null'")).rows;
    const nullPrivate = (await db.query("select state from public.campaign_private_state where campaign_id='legacy-null'")).rows;
    assert.equal(row.state.pdfLibrary, undefined);
    assert.equal(row.state.foo, 'bar');
    assert.equal(row.state.playerInfo.playerRecap, 'resumen-legacy');
    assert.equal(row.state.playerInfo.playerBoard.sceneTitle, 'Sala');
    assert.equal(privRow.state.pdfLibrary[0].id, 'actual');
    assert.equal(privRow.state.dmTopics.secret, 'actual');
    assert.equal(snapshotRow.state.pdfLibrary, undefined);
    assert.equal(snapshotRow.state.dmTools, undefined);
    assert.equal(snapshotRow.state.keep, 1);
    assert.equal(snapshotRow.private_state.pdfLibrary[0].id, 'snap-viejo');
    assert.equal(snapshotRow.private_state.dmTopics.secret, 'snap');
    assert.equal(snapshotRow.private_state.dmTools.quickNote, 'snap-tool');
    assert.equal(existingSnapshotRow.state.pdfLibrary, undefined);
    assert.equal(existingSnapshotRow.private_state.pdfLibrary[0].id, 'snap-actual');
    assert.equal(nullRow.state.pdfLibrary, undefined);
    assert.equal(nullRow.state.keep, 3);
    assert.equal(nullPrivate.length, 0);
    const [testSnapshotRow] = (await db.query('select state, private_state from public.campaign_snapshots where id=$1', [testSnapshot.id])).rows;
    assert.equal(testSnapshotRow.state.pdfLibrary, undefined);
    assert.equal(testSnapshotRow.private_state.pdfLibrary[0].id, 'test-snap');
    assert.equal((await as(dm, 'select id from public.campaign_snapshots where id=$1', [testSnapshot.id])).length, 1);
    assert.equal((await as(first, 'select id from public.campaign_snapshots where id=$1', [testSnapshot.id])).length, 0);
    await db.query('delete from public.campaign_snapshots where id=$1', [testSnapshot.id]);
    await db.query("delete from public.campaigns where id in ('legacy-existing','legacy-null')");
  });
  await test('Crear campaña mueve la biblioteca heredada y respeta la biblioteca privada', async () => {
    const inv1 = crypto.randomUUID().replaceAll('-', '');
    const inv2 = crypto.randomUUID().replaceAll('-', '');
    const [created] = await as(dm, "select * from create_campaign_with_invite('rpc-legacy','RPC legacy',$1::jsonb,$2::jsonb,$3::jsonb,$4)",
      [JSON.stringify([]), JSON.stringify({ keep: 'publico', pdfLibrary: [{ id: 'legado', name: 'Secreto RPC.pdf' }] }),
        JSON.stringify({ dmTopics: { secret: 'rpc' } }), inv1]);
    assert.equal(created.campaign_state.pdfLibrary, undefined);
    assert.equal(created.campaign_state.keep, 'publico');
    assert.ok(!JSON.stringify(created.campaign_state).includes('Secreto RPC'));
    const [privLegacy] = await as(dm, "select state from campaign_private_state where campaign_id='rpc-legacy'");
    assert.equal(privLegacy.state.pdfLibrary?.[0]?.id, 'legado');
    assert.equal(privLegacy.state.dmTopics.secret, 'rpc');
    await as(first, 'select * from join_campaign_by_invite($1)', [inv1]);
    const [memberRow] = await as(first, "select state from campaigns where id='rpc-legacy'");
    const [memberPriv] = await as(first, "select state from campaign_private_state where campaign_id='rpc-legacy'");
    assert.equal(memberRow.state.pdfLibrary, undefined);
    assert.ok(!JSON.stringify(memberRow.state).includes('Secreto RPC'));
    assert.equal(memberPriv, undefined);
    assert.equal(await deniedPrivateInsert(first, 'rpc-legacy'), true);
    await as(dm, "select * from create_campaign_with_invite('rpc-existing','RPC existing',$1::jsonb,$2::jsonb,$3::jsonb,$4)",
      [JSON.stringify([]), JSON.stringify({ pdfLibrary: [{ id: 'legado2', name: 'Viejo RPC.pdf' }] }),
        JSON.stringify({ dmTopics: { secret: 'rpc2' }, pdfLibrary: [{ id: 'actual', name: 'Actual RPC.pdf' }] }), inv2]);
    const [privExisting] = await as(dm, "select state from campaign_private_state where campaign_id='rpc-existing'");
    assert.equal(privExisting.state.pdfLibrary[0].id, 'actual');
    assert.equal(privExisting.state.dmTopics.secret, 'rpc2');
    const inv3 = crypto.randomUUID().replaceAll('-', '');
    await as(dm, "select * from create_campaign_with_invite('rpc-null-private','RPC null',$1::jsonb,$2::jsonb,$3::jsonb,$4)",
      [JSON.stringify([]), JSON.stringify({ pdfLibrary: [{ id: 'sin-privado', name: 'Sin privado.pdf' }] }), 'null', inv3]);
    const [privNull] = await as(dm, "select state from campaign_private_state where campaign_id='rpc-null-private'");
    assert.equal(privNull.state.pdfLibrary[0].id, 'sin-privado');
    const inv4 = crypto.randomUUID().replaceAll('-', '');
    const [createdNullState] = await as(dm, "select * from create_campaign_with_invite('rpc-null-state','RPC null state',$1::jsonb,'null'::jsonb,'null'::jsonb,$2)",
      [JSON.stringify([]), inv4]);
    assert.deepEqual(createdNullState.campaign_state, {});
    await db.query("delete from public.campaigns where id in ('rpc-legacy','rpc-existing','rpc-null-private','rpc-null-state')");
  });
  await test('Dos jugadores eligen ficha desde la misma versión y reintentan', async () => {
    const a = await read(first);
    const base = await read(second);
    const b = structuredClone(base);
    a.state.combatSession.claims.ada = first;
    b.state.combatSession.claims.bea = second;
    assert.equal(await update(first,a),1);
    assert.equal(await update(second,b),0);
    const latest = await read(second);
    const merged = mergeSyncValues(base,b,latest);
    assert.deepEqual(merged.conflicts,[]);
    assert.equal(await update(second,merged.value),1);
    assert.deepEqual((await read(dm)).state.combatSession.claims,{ada:first,bea:second});
  });
  const denied = (actor,change) => assert.rejects(edit(actor,change), {code:'42501'});
  await test('Campamento compartido y confirmaciones por ficha', async () => {
    await edit(dm,(_,r)=>{r.state.camp={members:['ada','bea'],type:'short',confirmations:{}};});
    await edit(first,(_,r)=>{r.state.camp.confirmations.ada={by:first,ready:true};});
    await denied(first,(_,r)=>{r.state.camp.confirmations.bea={by:first,ready:true};});
    await denied(second,(_,r)=>{r.state.camp.confirmations.ada={by:second,ready:false};});
    await denied(first,(_,r)=>{r.state.camp=null;});
    await denied(first,(_,r)=>{r.state.campReport={};});
    await edit(dm,(_,r)=>{r.state.camp=null;});
  });
  await test('Un dado pendiente no se gasta si el DM cancela antes de recibir la tirada', async () => {
    const original=(await read(dm)).characters[0];
    await edit(dm,(_,row)=>{
      row.state.camp={id:'rest',members:['ada'],type:'short',confirmations:{}};
      row.characters[0]={...original,hp:{current:5,max:12},stats:{con:12},hitDice:'1d8',hitDiceSpent:0};
    });
    const stale=await read(first);
    const localCamp=()=>stale.state.camp;
    const remoteCamp=async()=>(await as(first,"select state->'camp' as camp from campaigns where id='test'"))[0].camp;
    assert.equal(await validateCampRoll('rest','ada',localCamp,remoteCamp),true);
    assert.equal(spendCampDie(stale.characters[0],8,4).hp.current,10);
    await edit(dm,(_,row)=>{row.state.camp=null;});
    if (await validateCampRoll('rest','ada',localCamp,remoteCamp)) {
      await edit(first,(_,row)=>{row.characters[0]=spendCampDie(row.characters[0],8,4);});
    }
    assert.deepEqual((await read(dm)).characters[0],stale.characters[0]);
    await edit(dm,(_,row)=>{row.characters[0]=original;});
  });
  await test('Una ficha vinculada no se puede reclamar desde otra sesión', () =>
    denied(second,s => {s.claims.ada = second;}));
  await test('Un jugador no edita la ficha de otro', () =>
    denied(first,(_,r) => {r.characters[1].hp.current = 1;}));
  await test('Plan y objetivo compartidos', async () => {
    await edit(first,(s,r) => {s.plans.ada = 'Esperar'; r.state.combatTargets.ada = 'ogro';});
    assert.equal((await read(second)).state.combatTargets.ada,'ogro');
  });
  const proposal = {hero:'ada',device:first,turn:'turn/1/hero-ada'};
  await test('Plan cooperativo con confirmaciones individuales y aprobación reservada al DM', async () => {
    const plan = {id:'plan1',sessionId:'session',leaderId:'ada',allyId:'bea',kind:'assist',readyBy:[],status:'preparada'};
    await edit(first, (_,row) => {row.state.cooperativeActions=[plan];});
    await denied(first, (_,row) => {row.state.cooperativeActions[0].readyBy=['ada','bea'];});
    const base = await read(second);
    const local = structuredClone(base);
    local.state.cooperativeActions[0].readyBy = ['bea'];
    await edit(first, (_,row) => {row.state.cooperativeActions[0].readyBy=['ada'];});
    const merged = mergeSyncValues(base, local, await read(second));
    assert.deepEqual(merged.conflicts, []);
    await edit(second, (_,row) => {row.state.cooperativeActions = merged.value.state.cooperativeActions;});
    assert.equal((await read(dm)).state.cooperativeActions[0].status, 'lista');
    await denied(second, s => {s.teamPlan=plan;});
    await edit(dm,(s,row)=>{s.teamPlan={...row.state.cooperativeActions[0],status:'aprobada',done:{}};});
    assert.equal((await read(first)).state.combatSession.teamPlan.status,'aprobada');
    await edit(dm,(s,row)=>{delete s.teamPlan;delete row.state.cooperativeActions;});
  });
  await test('La ficha que vuelve a estar en línea conserva el turno actualizado por el DM', async () => {
    const before = await read(second);
    const local = structuredClone(before);
    local.state.combatSession.signals.bea = 'Necesito curación';
    await edit(dm,(_,row) => {row.state.liveTable.combatants[0].actionUsed = true;});
    const merged = mergeSyncValues(before, local, await read(second));
    assert.deepEqual(merged.conflicts,[]);
    assert.equal(await update(second,merged.value),1);
    const {state:result} = await read(first);
    assert.equal(result.liveTable.combatants[0].actionUsed,true);
    assert.equal(result.combatSession.signals.bea,'Necesito curación');
    await edit(dm,(_,row) => {row.state.liveTable.combatants[0].actionUsed = false;});
  });
  await test('La edición simultánea de los mismos PG pide resolución', async () => {
    const before = await read(first);
    const local = structuredClone(before);
    local.characters[0].hp.current = 7;
    await edit(dm,(_,row) => {row.characters[0].hp.current = 8;});
    const merged = mergeSyncValues(before,local,await read(first));
    assert.deepEqual(merged.conflicts,['characters[ada].hp.current']);
    assert.equal((await read(dm)).characters[0].hp.current,8);
  });
  await test('Dos respuestas a la misma tirada grupal y rechazo de un segundo envío', async () => {
    await edit(dm,s => {s.requests.check = {id:'check',kind:'skill',sides:20,heroes:['ada','bea'],answers:{}};});
    const base = await read(first);
    const local = structuredClone(base);
    local.state.combatSession.requests.check.answers.ada = {natural:15,total:17,autoFail:false};
    await edit(second,s => {s.requests.check.answers.bea = {natural:9,total:10,autoFail:false};});
    const merged = mergeSyncValues(base,local,await read(first));
    assert.deepEqual(merged.conflicts,[]);
    assert.equal(await update(first,merged.value),1);
    const answers = (await read(dm)).state.combatSession.requests.check.answers;
    assert.equal(answers.ada.total + answers.bea.total,27);
    await denied(first,s => {s.requests.check.answers.ada.total = 99;});
  });
  await test('El nivel, el oro y el turno se validan antes de guardar', async () => {
    for (const item of [
      {kind:'spell',spell:1,level:10},
      {kind:'trade',gold:-1,name:'-1 PO',ally:'bea'},
      {kind:'trade',gold:3,name:'1 PO',ally:'bea'},
      {kind:'move',gold:3,name:'3 PO',ally:'bea'},
      {kind:'move',turn:'anterior/1/hero-ada'},
    ]) {
      await denied(first,s => {s.proposals.invalid = {...proposal,id:'invalid',...item};});
    }
  });
  await test('Proponer conjuro con nivel de ranura', async () => {
    await edit(first,s => {s.proposals.magic = {...proposal,id:'magic',kind:'spell',spell:1,level:2};});
    await edit(dm,s => {s.proposals.magic.status = 'aprobada';});
  });
  await test('Conservar objetivos y pacto y responder a una salvación de conjuro', async () => {
    const target = {ids:['hero-ada','hero-bea'],pact:true};
    await edit(first,s => {s.proposals.area = {...proposal,id:'area',kind:'spell',spell:10,level:4,target};});
    await edit(dm,s => {
      assert.deepEqual(s.proposals.area.target,target);
      s.proposals.area.status='aprobada';
      const {request}=spellRequests({spell:{name:'Bola de Fuego'},save:{ability:'des',dc:14},
        targets:['ada','bea'].map(charId=>({kind:'hero',charId}))},s.proposals.area);
      s.requests[request.id]=request;
    });
    await edit(second,s=>{s.requests['save-area'].answers.bea={natural:13,total:15,autoFail:false};});
    assert.equal((await read(dm)).state.combatSession.requests['save-area'].answers.bea.total,15);
    await edit(dm,s=>{s.requests['save-area'].closed=true;});
  });
  await test('Enviar ataque furtivo con su objetivo y los dados adicionales', async () => {
    await edit(first,s=>{s.proposals.sneak={...proposal,id:'sneak',kind:'attack',name:'Daga',index:0,
      target:{id:'npc',sneak:true},natural:17,rolls:[3,4,6]};});
    await edit(dm,s=>{
      assert.deepEqual(s.proposals.sneak.target,{id:'npc',sneak:true});
      assert.deepEqual(s.proposals.sneak.rolls,[3,4,6]);
      s.proposals.sneak.status='aprobada';
    });
  });
  await test('Proponer oro, aceptar y resolver por el DM', async () => {
    await edit(first,s => {s.proposals.trade = {...proposal,id:'trade',kind:'trade',gold:3,name:'3 PO',ally:'bea',index:0};});
    await edit(second,s => {Object.assign(s.proposals.trade,{accepted:true,status:''});});
    await edit(dm,(s,r) => {
      assert.equal(s.proposals.trade.accepted,true);
      s.proposals.trade.status = 'aprobada';
      r.characters[0].coins.po -= 3;
      r.characters[1].coins.po += 3;
    });
    assert.deepEqual((await read(first)).characters.map(c=>c.coins.po),[7,13]);
  });
  await test('Activar susurros y devolver el d20 al director', async () => {
    const player = await openMailbox();
    const director = await openMailbox();
    const context = 'session/ada/' + first;
    await edit(first,s => {s.whispers = {ada:{owner:first,address:player.address,letter:null,request:null,answer:null}};});
    const box = (await read(dm)).state.combatSession.whispers.ada;
    const letter = await seal(box.address, 'Pista', context);
    await edit(dm,s => {Object.assign(s.whispers.ada,{letter,request:director.address});});
    const received = (await read(first)).state.combatSession.whispers.ada;
    assert.equal(await readLetter(player.privateKey,received.letter,context),'Pista');
    const answer = await seal(received.request,'d20 · 14',context);
    await edit(first,s => {s.whispers.ada.answer = answer;});
    assert.equal(await readLetter(director.privateKey,(await read(dm)).state.combatSession.whispers.ada.answer,context),'d20 · 14');
    await denied(second,s => {s.whispers.ada.answer = letter;});
    await denied(first,s => {s.whispers.ada.letter = answer;});
    await denied(first,s => {s.whispers.ada.answer = letter;});
  });
  await test('Una reacción de otro jugador requiere una solicitud del DM', async () => {
    const reaction = {id:'react',hero:'bea',device:second,turn:proposal.turn,kind:'reaction',request:'r',spell:1,level:1};
    await denied(second,s => {s.proposals.react = reaction;});
    await edit(dm,s => {s.requests.r = {id:'r',kind:'reaction',turn:proposal.turn,heroes:['bea'],answers:{}};});
    await edit(second,s => {s.proposals.react = reaction;});
    assert.equal((await read(dm)).state.combatSession.proposals.react.level,1);
  });
  await test('El cierre sincroniza recompensas y rechaza operaciones de la sesión caducada', async () => {
    const stale = await read(first);
    await edit(dm,(_,row) => {
      row.state = {combatSession:null,liveTable:null,combatTargets:{},
        encounterResults:[{id:'end',rows:row.characters.map(h=>({id:h.id,xp:50}))}]};
      for (const hero of row.characters) hero.exp = 50;
    });
    assert.equal(await update(first,stale),0);
    for (const actor of [first,second]) {
      const row = await read(actor);
      assert.equal(row.state.liveTable,null);
      assert.equal(row.state.encounterResults.length,1);
      assert.deepEqual(row.characters.map(h=>h.exp),[50,50]);
    }
    await denied(first,(_,row) => {row.state.combatSession = stale.state.combatSession;});
  });
  await test('Un DM y tres jugadores completan once rondas con reconexión y 33 turnos', async () => {
    const third = crypto.randomUUID();
    await db.query('insert into auth.users values($1)', [third]);
    await as(third, 'select * from join_campaign_by_invite($1)',[invite]);
    const actors = {ada:first,bea:second,cris:third};
    const combatants = Object.keys(actors).map(id=>({kind:'hero',id:'hero-'+id,characterId:id}));
    await edit(dm,(_,row)=>{
      row.characters.push({id:'cris',hp:{current:10},coins:{po:0}});
      row.state.liveTable={...board,combatants};
      row.state.combatSession={...session,id:'long',claims:{},proposals:{}};
    });
    for (const [hero,actor] of Object.entries(actors)) await edit(actor,s=>{s.claims[hero]=actor;});
    let stale;
    for (let round=1;round<=11;round++) {
      for (const [hero,actor] of Object.entries(actors)) {
        const id=hero+'-'+round;
        await edit(dm,(_,row)=>{
          Object.assign(row.state.liveTable,{round,activeCharacterId:hero,turnId:id,
            turns:[combatants.find(e=>e.characterId===hero)]});
        });
        if (round===4 && hero==='cris') stale=await read(third);
        if (round===5 && hero==='cris') {
          assert.equal(await update(third,stale),0);
          assert.equal((await read(third)).state.liveTable.round,5);
        }
        await edit(actor,s=>{s.proposals[id]={id,device:actor,hero,kind:'dodge',turn:[id,round,'hero-'+hero].join('/')};});
        await edit(dm,s=>{s.proposals[id].status='aprobada';});
      }
    }
    for (const actor of Object.values(actors)) {
      const actions=Object.values((await read(actor)).state.combatSession.proposals);
      assert.equal(actions.length,33);
      assert.ok(actions.every(p=>p.status==='aprobada'));
    }
    await edit(dm,(_,row)=>{row.state.liveTable=null;row.state.combatSession=null;});
    assert.equal((await read(third)).state.combatSession,null);
  });
  await db.exec("alter table auth.users add column raw_user_meta_data jsonb default '{}', add column email text");
  const migrations = ['supabase_user_profiles.sql', 'supabase_character_assignments.sql','supabase_user_activity.sql','supabase_campaign_removal.sql'];
  for (const file of migrations) await db.exec(await readFile(new URL('../'+file, import.meta.url),'utf8'));
  const snapshot = async actor => (await as(actor, "select characters,state,updated_at::text as version from get_campaign_snapshot('test')"))[0];
  const sync = (actor,row) => as(actor, "select * from sync_campaign_snapshot('test',$1,$2,$3)",
    [JSON.stringify(row.characters), JSON.stringify(row.state), row.version]);
  await test('Un RPC con permisos elevados mantiene las reglas de combate del jugador', async () => {
    await as(dm,"select * from assign_campaign_character('test','ada',$1)",[first]);
    const row = await snapshot(first);
    assert.deepEqual(row.characters.map(c => c.id), ['ada']);
    row.state.liveTable = board;
    await assert.rejects(sync(first,row), {code:'42501'});
  });
  await test('Solicitudes concurrentes, autorización y alta sin leer fichas ajenas', async () => {
    const ask = actor => as(actor,"select request_character('test','bea')");
    const approve = (actor,user) => as(actor,"select review_character_request('test','bea',$1,true)",[user]);
    await ask(first);
    await ask(first);
    await ask(second);
    assert.equal((await as(dm,'select * from character_requests')).length,2);
    assert.equal((await as(first,'select * from character_requests')).length,1);
    await assert.rejects(approve(first,first),{code:'42501'});
    await approve(dm,second);
    await assert.rejects(approve(dm,first),{code:'42501'});
    assert.equal((await as(second,"select kind from user_activity where kind='approved'")).length,1);
    const [secondJoin] = await as(second,'select * from join_campaign_by_invite($1)',[invite]);
    assert.deepEqual(secondJoin.campaign_characters.map(character => character.id),['bea']);
    const create = id => as(first,"select create_my_character('test',$1)",[JSON.stringify({id,name:'Ari'})]);
    await assert.rejects(create('bea'),{code:'42501'});
    await create('ari');
    await create('ari');
    assert.deepEqual((await snapshot(first)).characters.map(c=>c.id),['ada','ari']);
    await assert.rejects(as(first,'select characters from campaigns'),{code:'42501'});
  });
  await test('Preparación propia, progresión confirmada, lectura privada y reintento sin duplicados',async () => {
    const row=await snapshot(first);
    row.state.sessionReadiness={bea:{sheetReady:true}};
    await assert.rejects(sync(first,row),{code:'42501'});
    row.state.sessionReadiness={ada:{sheetReady:true}};
    await sync(first,row);
    const award=await snapshot(dm);
    Object.assign(award.characters.find(c=>c.id==='ada'),{exp:350, inventory:[{name:'Anillo',quantity:1}]});
    await sync(dm,award);
    await assert.rejects(sync(dm,award),{code:'40001'});
    await sync(dm,await snapshot(dm));
    const events=actor=>as(actor,"select * from user_activity where kind in ('xp','inventory') and read_at is null");
    assert.equal((await events(first)).length,2);
    assert.equal((await events(second)).length,0);
    await as(second,"select read_user_activity('test')");
    assert.equal((await events(first)).length,2);
    await as(first,"select read_user_activity('test')");
    assert.equal((await events(first)).length,0);
  });
  await test('Las migraciones se pueden reaplicar y una misión solo admite progreso propio',async () => {
    const before=await snapshot(dm);
    for (const file of migrations) await db.exec(await readFile(new URL('../'+file, import.meta.url),'utf8'));
    assert.deepEqual(await snapshot(dm),before);
    before.state.playerInfo={playerQuests:[{id:'pista',status:'Activa'}],playerRecap:{summary:'Una pista'}};
    await sync(dm,before);
    const row=await snapshot(first);
    row.state.playerInfo.playerQuests[0].progressByCharacter={ada:true};
    await sync(first,row);
    const other=await snapshot(first);
    other.state.playerInfo.playerQuests[0].progressByCharacter.bea=true;
    await assert.rejects(sync(first,other),{code:'42501'});
    const secret=await snapshot(second);
    secret.state.dmTopics={note:'ajena'};
    await assert.rejects(sync(second,secret),{code:'42501'});
  });
  await test('El diario de otra ficha no se lee, no se sobrescribe y el descanso sigue disponible',async () => {
    const seed=await snapshot(dm);
    seed.state.personalJournals={ada:[{text:'A'}],bea:[{text:'B'}]};
    seed.state.camp={id:'short',confirmations:{},members:['ada','bea']};
    await sync(dm,seed);
    await assert.rejects(as(first,'select state from campaigns'),{code:'42501'});
    assert.equal((await as(first,"select get_campaign_camp('test') as camp"))[0].camp.id,'short');
    const row=await snapshot(first);
    assert.deepEqual(row.state.personalJournals,{ada:[{text:'A'}]});
    const [joined]=await as(second,'select * from join_campaign_by_invite($1)',[invite]);
    assert.deepEqual(joined.campaign_state.personalJournals,{bea:[{text:'B'}]});
    row.state.personalJournals.bea=[];
    await assert.rejects(sync(first,row),{code:'42501'});
    delete row.state.personalJournals.bea;
    row.state.personalJournals.ada.push({text:'C'});
    await sync(first,row);
    assert.deepEqual((await snapshot(dm)).state.personalJournals,{ada:[{text:'A'},{text:'C'}],bea:[{text:'B'}]});
  });
  await test('Al transferir en combate se libera el control anterior y solo reclama la nueva cuenta',async () => {
    const current=await snapshot(dm);
    Object.assign(current.state,{combatSession:session,liveTable:board});
    await sync(dm,current);
    const claim=async actor=>{
      const row=await snapshot(actor);
      row.state.combatSession.claims.ada=actor;
      return sync(actor,row);
    };
    await claim(first);
    await as(dm,"select * from assign_campaign_character('test','ada',$1)",[second]);
    assert.equal((await snapshot(dm)).state.combatSession.claims.ada,undefined);
    await assert.rejects(claim(first),{code:'42501'});
    await claim(second);
    const finish=await snapshot(dm);
    Object.assign(finish.state,{combatSession:null,liveTable:null});
    await sync(dm,finish);
    await as(dm,"select * from assign_campaign_character('test','ada',$1)",[first]);
  });
  await test('Revocar conserva ficha y progreso, caduca el enlace y protege al propietario',async () => {
    const remove=(actor,user)=>as(actor,"select remove_campaign_participant('test',$1)",[user]);
    await assert.rejects(remove(first,second),{code:'42501'});
    await assert.rejects(remove(dm,dm),/member_required/);
    assert.ok((await as(first,'select preview_campaign_invite($1) as name',[invite]))[0].name);
    await remove(dm,first);
    await assert.rejects(snapshot(first),/membership_required/);
    await assert.rejects(as(first,'select * from join_campaign_by_invite($1)',[invite]),/expir/);
    assert.equal((await snapshot(dm)).characters.find(c=>c.id==='ada').exp,350);
    assert.equal((await as(first,'select * from user_activity')).length,0);
  });
  await test('Salir libera el turno propio sin borrar fichas ni dar acceso a otras cuentas',async () => {
    const leave = actor => as(actor, "select leave_campaign('test')");
    await assert.rejects(leave(dm),{code:'42501'});
    await assert.rejects(leave(first),{code:'42501'});
    await assert.rejects(as(second,"select delete_my_campaign('test')"),{code:'42501'});
    await as(dm,"select * from assign_campaign_character('test','ada',$1)",[second]);
    const row = await snapshot(dm);
    Object.assign(row.state,{liveTable:board,combatSession:{...session,claims:{ada:second}},tableCalls:{ada:'help'}});
    await sync(dm,row);
    await leave(second);
    await assert.rejects(leave(second),{code:'42501'});
    await assert.rejects(snapshot(second),/membership_required/);
    const remaining = await snapshot(dm);
    assert.deepEqual(remaining.characters,row.characters);
    assert.equal(remaining.state.combatSession.claims.ada,'');
    assert.equal(remaining.state.tableCalls.ada,undefined);
    assert.equal((await db.query("select * from campaign_character_assignments where campaign_id='test' and user_id=$1",[second])).rows.length,0);
  });
  await test('Solo el propietario puede eliminar la campaña y sus dependencias',async () => {
    const remove = actor => as(actor,"select delete_my_campaign('test')");
    await assert.rejects(remove(outsider),{code:'42501'});
    await as(dm,"select * from assign_campaign_character('test','ada',$1)",[dm]);
    const before = (await db.query("select id from campaigns where id<>'test' order by id")).rows;
    await remove(dm);
    await assert.rejects(remove(dm),{code:'42501'});
    assert.deepEqual((await db.query("select id from campaigns order by id")).rows,before);
    for (const table of ['campaign_members','campaign_invites','campaign_private_state','campaign_character_assignments','user_activity']) {
      assert.equal((await db.query("select * from "+table+" where campaign_id='test'")).rows.length,0);
    }
  });
  console.log(passed, 'correctas,',failed,'fallidas');
  if (failed) process.exitCode = 1;
}

try { await validate(); }
catch (error) { console.error(error.message, error.detail || '', error.where || '', error.stack?.split('\n')[1]); process.exitCode = 1; }
finally { await db.close(); }
