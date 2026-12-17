"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const M=require("../src/domain/crusade"),K=require("../src/domain/crusade-kroot"),X=require("../src/domain/crusade-bookkeeping");
function record(name,id,keywords=["Kroot","Character"],points=45){
  return {instanceId:id,name,selectionKey:id,keywords,points,configured:{units:[{name,characteristics:{T:"3"}}],weapons:[]}};
}
function force(){
  const f=M.createForce({name:"Kinband",faction:"Xenos - T'au Empire",pointsLimit:1000,rosterEntries:[record("Kroot Flesh Shaper","shaper"),record("Ethereal","tau",["Character"],500)]});
  K.configure(f,true);return f;
}
const pick=v=>({pair:[{first:v},{first:v}],choice:0});
const shape=(f,e,t,d)=>K.action(f,"Shape Pact",{employer:pick(e),task:pick(t),difficulty:pick(d)});
const wrap=(f,wd={},extra={})=>X.wrapUp(f,{units:f.units.map(u=>({unitId:u.id,agendaXP:wd.agendaXP||0})),result:"Victory",date:"2026-12-17",wd,...extra});
function recruit(f,name="Kroot Carnivores"){
  const doc=M.toRosterDocument(f);
  doc.rosterEntries.push(record(name,"new",["Kroot","Infantry"],75));
  return M.applyRosterDocument(f,doc);
}
test("WD 504 switches keep the T’au tracker and lock a legal battle army",()=>{
  const f=shape(force(),4,5,3),ids=f.units.map(u=>u.id);
  assert.equal(K.target(f.kroot.active),12);
  assert.equal(K.risk(f.kroot.active),3);
  assert.throws(()=>M.battleDocument(f,ids,[],{warlord:ids[1]}),/Warlord/);
  const doc=M.battleDocument(f,ids,[],{warlord:ids[0],check:3,setback:6});
  assert.equal(doc.crusade.pact.setback,6);
  assert.equal(doc.armyState.warlordInstanceId,ids[0]);
  f.units[1].points++;
  assert.throws(()=>M.battleDocument(f,ids,[],{warlord:ids[0]}),/limit/);
  K.configure(f,false);
  assert.equal(M.battleDocument(f,ids,[],{check:6}).crusade.pact.setback,undefined);
  K.configure(f,true);
  assert.equal(M.validateForce(JSON.parse(JSON.stringify(f))).kroot.active.task,5);
});
test("Pact shaping requires a Character and applies the next Pact rerolls once",()=>{
  let f=force();f.units.shift();assert.throws(()=>shape(f,1,1,1),/Character/);
  f=shape(force(),1,1,1);assert.throws(()=>shape(f,1,2,3),/active/);
  f=K.action(f,"Abandon Pact");
  assert.throws(()=>shape(f,6,5,1));
  assert.equal(K.choose([{first:6,again:5},{first:4}],0,"high"),5);
  assert.equal(K.choose([{first:1,again:4},{first:2}],0,"low"),4);
  assert.equal(shape(f,2,2,2).kroot.reroll,undefined);
});
test("Terror Raid rounds down, Pact awards use target, undo restores the whole battle",()=>{
  let f=shape(force(),3,6,2);
  f=wrap(f,{hits:5,prize:true});assert.equal(f.kroot.active.points,4);
  const final=wrap(f,{hits:11,agendaPoints:2,rewardUnit:f.units[0].id});
  assert.equal(final.kroot.claim.slots,1);assert.equal(final.units[0].xp,5);
  assert.deepEqual(X.undo(final).kroot,f.kroot);
  const added=recruit(K.action(final,"Recruit",{strain:3}));
  assert.equal(added.units.at(-1).awards[0].name,"Corded Muscles");
  assert.equal(M.summary(added).crusadePoints,1);
  assert.equal(X.undo(added).kroot.queue.length,1);
});
test("Escort has no kill bonus, Prize and post-battle RP affect the correct ledger",()=>{
  let f=shape(force(),4,3,6);
  f=wrap(f,{hits:19,prize:true,agendaXP:6,aid:true});
  assert.equal(f.kroot.active.points,4);assert.equal(f.requisitionPoints,5);
  f=wrap(f,{prize:true,reshape:"difficulty",...pick(2)});
  assert.equal(K.target(f.kroot.active),9);
  f=wrap(f,{prize:true,agendaPoints:1});
  assert.equal(f.kroot.freeRearm,true);
  f=X.requisition(f,{key:"rearm",unitId:f.units[0].id});
  assert.equal(f.requisitions.at(-1).cost,0);
  assert.equal(recruit(K.action(f,"Prize",{strain:1})).kroot.prize,0);
});
test("Fabled Hunter is exempt from supply only, leaves after battle and cannot return",()=>{
  let f=force();const used=M.summary(f).points;
  f=recruit(K.action(f,"Fabled Hunter",{strain:6}),"Kroot Lone-spear");
  assert.equal(M.summary(f).points,used);
  assert.equal(f.units.at(-1).fabledHunter,true);
  f=wrap(f);assert.equal(f.units.length,2);assert.throws(()=>X.restore(f,"new"));
  assert.equal(X.undo(f).units.length,3);
});
test("Betrayed affects a raw 2, every target has the correct tier and invalid imports fail",()=>{
  const f=shape(force(),6,6,6);assert.equal(K.risk(f.kroot.active),5);
  assert.equal(K.reward(f.kroot.active).slots,2);
  assert.equal(K.reward({employer:2,task:2,difficulty:2}).xp,2);
  const b=wrap(f,{setback:2},{units:[{unitId:f.units[0].id,destroyed:true,outOfActionRoll:2,injuryOutcome:"defer"}]});
  assert.equal(b.battles[0].wrapUp[0].injury.result,"Failed");
  f.kroot.active.points=-1;assert.throws(()=>M.validateForce(f));
});
test("Sequester spends three Pact points, checks Artificer eligibility and preserves advancements",()=>{
  const f=shape(force(),4,2,6),u=f.units[0];
  u.xp=6;
  const relic={id:"relic",name:"Stone of Pech",kind:"relic",pack:"White Dwarf",rarity:"Artificer",description:"Kroot",crusadePoints:1};
  const input={date:"2026-12-17",result:"Victory",units:[{unitId:u.id}],wd:{hits:2,sequester:true,recipient:u.id,relic:relic.id}};
  const catalog={records:[relic]};
  const n=X.wrapUp(f,input,catalog);
  assert.equal(n.kroot.active.points,1);assert.equal(n.requisitionPoints,4);
  assert.equal(n.units[0].awards[0].id,relic.id);assert.deepEqual(X.pending(n.units[0]),[1]);
  assert.throws(()=>X.wrapUp(f,input,{records:[{...relic,rarity:"Legendary"}]}),/Artificer/);
});
test("Locked games restrict agenda scoring and preserve actual setback",()=>{
  const f=shape(force(),4,5,3),id=f.units[0].id;
  const doc=M.battleDocument(f,[id],[K.agendas[0]],{warlord:id,check:4});
  const game={sourceRoster:doc,sourceGameId:"test",units:[{unitId:id}]};
  assert.throws(()=>wrap(f,{prize:true},game),/selected at muster/);
  const n=wrap(f,{escort:2,agendaPoints:2,setback:2},game);
  assert.equal(n.battles[0].pact.setback,0);assert.equal(n.kroot.active.points,4);
  assert.throws(()=>wrap(n,{},game),/already/);
  assert.throws(()=>M.battleDocument({...f,kroot:{...f.kroot,army:false}},[f.units[1].id],[K.agendas[0]]),/participating/);
});
test("Switching the army preserves an existing T’au campaign and 2000/3000 point caps",()=>{
  const T=require("../src/domain/crusade-trackers");
  let f=force();K.configure(f,false);
  f=T.createSystem(f,"Pech",T.generateSystem(4,"Trade Contacts",()=>0));
  const original=JSON.stringify(f.factionProgression);
  K.configure(f,true);
  const ids=f.units.map(u=>u.id);
  for(const pointsLimit of [2000,3000]){
    f.units[1].points=pointsLimit/2;
    assert.equal(M.battleDocument(f,ids,[],{warlord:ids[0],pointsLimit}).crusade.factionProgression,undefined);
    f.units[1].points++;
    assert.throws(()=>M.battleDocument(f,ids,[],{warlord:ids[0],pointsLimit}),/limit/);
  }
  K.configure(f,false);assert.equal(JSON.stringify(f.factionProgression),original);
});
