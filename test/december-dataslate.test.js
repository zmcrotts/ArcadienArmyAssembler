"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const { extractNormalizedRuleset } = require("../src/rulesets/sources");
const { normalizeMfmName: norm } = require("../src/rulesets/mfm-normalization");
const { patchStratagem } = require("../src/rulesets/december-dataslate");
const doc = require("../data/manual-rules/wh40k-11e-december-dataslate.json");
const ruleset = extractNormalizedRuleset();
function nodes(u) { const out=[]; (function walk(n){if(!n)return;out.push(n);for(const c of n.children||[])walk(c);})(u.selectionTree);return out; }
function profiles(u) { return nodes(u).flatMap(n=>n.profiles||[]); }
function unit(faction,name) { const u=ruleset.units.find(u=>u.faction===faction&&u.name===name);assert.ok(u,`${faction} / ${name}`);return u; }
function army(faction) { return ruleset.armies.find(a=>a.faction===faction); }
function ability(u,name) { return profiles(u).find(p=>p.typeName==='Abilities'&&norm(p.name).startsWith(norm(name)))?.characteristics.Description; }
function enhancement(faction,name) { return army(faction).enhancements.find(e=>norm(e.name)===norm(name)); }
test('the complete December changelog has an explicit coverage disposition',()=>{
 assert.equal(doc.entries.length,398);assert.equal(new Set(doc.entries.map(e=>e.id)).size,398);
 assert.ok(doc.entries.every(e=>e.status!=='pending-review'));
 assert.equal(ruleset.decemberDataslateSource.unmatched,0);
 assert.equal(ruleset.decemberDataslateSource.applied,ruleset.decemberDataslateSource.actions);
 assert.deepEqual(doc.entries.filter(e=>e.status==='source-ambiguous').map(e=>e.id),['dec2026-137']);
 assert.ok(ruleset.armies.every(a=>a.armyRules.some(r=>r.id==='dec2026-core-reference')));
});
test('every amended weapon and unit stat reaches its final profile copies',()=>{
 const byKey=new Map(ruleset.units.map(u=>[u.faction+'|'+u.selectionKey,u]));
 for(const entry of doc.entries)for(const action of entry.actions||[]) {
  if(action.kind!=='profile'||!action.characteristics)continue;
  for(const key of action.unitKeys){
   const u=byKey.get(key);assert.ok(u,key);
   const names=(action.newName?[action.newName]:action.names).map(norm);
   const found=profiles(u).filter(p=>(!action.typeName||p.typeName===action.typeName)&&names.includes(norm(p.name)));
   assert.ok(found.length,`${entry.id} / ${u.name}`);
   for(const p of found)for(const [field,value]of Object.entries(action.characteristics))assert.equal(p.characteristics[field],value,`${entry.id} / ${u.faction} / ${u.name} / ${p.name} / ${field}`);
  }
 }
});
test('Strategic Commander and Tactical Leader replace the prior CP rules',()=>{
 for(const [faction,name]of [['Imperium - Adepta Sororitas','Canoness'],['Imperium - Astra Militarum','Ursula Creed'],['Xenos - Tyranids','Hive Tyrant'],['Chaos - Chaos Space Marines','Abaddon the Despoiler']]){
  const u=unit(faction,name);assert.match(ability(u,'Strategic Commander'),/WARLORD, gain 1CP/);assert.match(ability(u,'Tactical Leader'),/Once per battle round, per army/);assert.match(ability(u,'Tactical Leader'),/core stratagem/);
 }
});
test('partial amendments retain the other army and detachment rule sections',()=>{
 const focus=army('Xenos - Aeldari').armyRules.find(r=>r.name==='Battle Focus').description;
 assert.match(focus,/Star Engines[\s\S]*Normal move[\s\S]*D6\+1/);assert.match(focus,/Sudden Strike/);assert.match(focus,/Fade Back/);assert.doesNotMatch(focus,/Star Engines[\s\S]*make an Advance move/);
 const ynnari=army('Xenos - Aeldari').detachments.find(d=>d.name==='Devoted of Ynnead').rules.find(r=>r.name==='Strength From Death').description;
 assert.match(ynnari,/up to 7/);assert.match(ynnari,/Lethal Surge/);assert.match(ynnari,/Lethal Reprisal/);
 const orders=army('Imperium - Astra Militarum').armyRules.find(r=>r.name==='Voice Of Command').description;
 assert.doesNotMatch(orders,/Order ceases/);assert.match(orders,/MOVE! MOVE! MOVE!/);assert.match(orders,/Orders cannot be issued to Battle/);
 const cult=army('Xenos - Genestealer Cults').armyRules.find(r=>r.name==='Cult Ambush').description;
 assert.match(cult,/10 models 6 Resurgence points/);assert.match(cult,/including in your first turn/);assert.match(cult,/CULT AMBUSH MARKERS/);
});
test('the Lion has the new printed save and a conditional once-per-battle improvement',()=>{
 const u=unit('Imperium - Adeptus Astartes - Dark Angels',"Lion El'Jonson");
 assert.ok(profiles(u).filter(p=>p.typeName==='Unit').every(p=>p.characteristics.InSv==='4+'));
 assert.equal(ability(u,'The Watchers'),undefined);assert.match(ability(u,"The Emperor's Shield"),/Once per battle, per army/);assert.match(ability(u,"The Emperor's Shield"),/3\+ InSv/);
 assert.match(ability(u,'Dark Angels Bodyguard'),/ADEPTUS ASTARTES/);
});
test('renamed enhancements and stratagems preserve their saved identities',()=>{
 const performer=enhancement('Xenos - Drukhari','Prelude Performer');assert.equal(performer.id,'c8af-ef33-9ff2-d116');assert.equal(performer.points,20);assert.ok(performer.previousNames.includes('Periapt of Torments'));
 const senses=enhancement('Xenos - Tyranids','Enhanced Senses');assert.equal(senses.id,'a871-eedb-51f1-d830');assert.equal(senses.kind,'upgrade');assert.equal(senses.points,10);assert.equal(senses.maxSelections,3);assert.ok(senses.eligibleSelectionKeys.includes(unit('Xenos - Tyranids','Carnifexes').selectionKey));
 for(const [faction,det,newName,oldName,cp]of [['Xenos - Drukhari','Exhibition of Slaughter','Archdisruptor Darts','Acrobatic Display',1],['Xenos - Drukhari','Tools of Torment','Sacrificial Sloughskin','Salting the Wound',1],['Xenos - Tyranids','Crusher Stampede','Subdermal Cysts','Massive Impact',2]]){
  const d=army(faction).detachments.find(d=>d.name===det),s=d.stratagems.find(s=>s.name===newName);assert.ok(s,newName);assert.ok(s.previousNames.map(norm).includes(norm(oldName)));assert.equal(s.cpCost,String(cp));assert.ok(!d.stratagems.some(s=>s.name===oldName));
 }
});
test('the retired Ghostglaive split leaves a single attack profile and keeps selection IDs',()=>{
 const u=unit('Xenos - Aeldari','Wraithknight with Ghostglaive');const found=profiles(u).filter(p=>p.typeName==='Melee Weapons'&&/ghostglaive/i.test(p.name));assert.equal(found.length,1);assert.equal(found[0].characteristics.A,'8');assert.equal(found[0].characteristics.D,'5');
});
test('Acastus restrictions are enforced and Deathwatch Terminators do not gain Deathwing',()=>{
 for(const faction of ['Imperium - Imperial Knights','Chaos - Chaos Knights'])for(const suffix of ['Asterius','Porphyrion']){
  const u=ruleset.units.find(u=>u.faction===faction&&u.name.endsWith('Knight '+suffix));assert.ok(u);assert.ok(u.roles.character);assert.ok(u.rosterRules.cannotHaveEnhancements);assert.ok(army(faction).enhancements.every(e=>!e.eligibleSelectionKeys.includes(u.selectionKey)));
 }
 const u=ruleset.units.find(u=>u.faction.endsWith('Dark Angels')&&u.name==='Deathwatch Terminator Squad');if(u)assert.ok(!u.keywords.some(k=>norm(k)==='deathwing'));
});
test('effect-only stratagem edits preserve timing, targeting and restrictions',()=>{
 const old={id:'same',name:'Example',cpCost:'1',description:'WHEN: Your Shooting phase.\nTARGET: One friendly unit.\nEFFECT: Old effect.\nRESTRICTIONS: Once per battle.'};
 const next=patchStratagem(old,{sections:{EFFECT:'New effect.'},source:'official'});
 assert.equal(next.id,'same');assert.match(next.description,/WHEN: Your Shooting phase/);assert.match(next.description,/TARGET: One friendly unit/);assert.match(next.description,/RESTRICTIONS: Once per battle/);assert.match(next.description,/EFFECT: New effect/);
});
test('Determined Acquisition carries the amended objective exclusions',()=>{
 const missions=ruleset.armies.flatMap(a=>a.forceDispositions.flatMap(d=>d.missionMap||[])).filter(m=>m.name==='Determined Acquisition');assert.ok(missions.length);assert.ok(missions.every(m=>(m.errataText.match(/excluding your home objective/g)||[]).length===2));
});
test('server and browser reject Epic Hero upgrades and enforce three Houndpack Characters',()=>{
 const ctx={window:{},structuredClone};vm.runInNewContext(fs.readFileSync(require.resolve('../ui/army-runtime.js'),'utf8'),ctx);
 for(const e of [require('../src/domain/army'),ctx.window.ArmyEngine]){
  assert.ok(e,'browser army engine');
  const a={id:'army',faction:'Chaos - Chaos Knights',allowedSelectionKeys:['dog','hero'],forceDispositions:[],detachments:[{id:'hound',name:'Houndpack Lance',detachmentPoints:2,rules:[],stratagems:[]}],enhancements:[{id:'upgrade',name:'Upgrade',kind:'upgrade',points:10,maxSelections:3,detachmentIds:['hound'],eligibleSelectionKeys:['hero','dog']}]};
  let state=e.setSelectedDetachments(a,e.createArmyState(a),['hound']);
  const hero={instanceId:'hero',selectionKey:'hero',name:'Hero',roles:{character:true,epicHero:true},keywords:['Character'],rosterRules:{}};
  assert.equal(e.getEnhancementStates(a,state,[hero])[0].bearerOptions[0].eligible,false);
  const dogs=Array.from({length:4},(_,i)=>({instanceId:'dog'+i,selectionKey:'dog',name:'War Dog',keywords:['War Dog'],roles:{},rosterRules:{maxCopies:6}}));
  for(const dog of dogs.slice(0,3))state=e.setKeywordAssignment(state,dog.instanceId,'Character',true);
  assert.ok(!e.validateRosterLegality(a,state,dogs).warnings.some(w=>w.code==='HOUNDPACK_CHARACTERS_REQUIRED'));
  state=e.setKeywordAssignment(state,'dog3','Character',true);assert.ok(e.validateRosterLegality(a,state,dogs).warnings.some(w=>w.code==='HOUNDPACK_CHARACTERS_REQUIRED'));
 }
});


test('Talonstrike defaults contain exactly one Sergeant, four Tacticus and five Gravis models',()=>{
 const l=require('../src/domain/loadout');const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../ui/engine-runtime.js'),'utf8'),ctx);
 const u=unit('Imperium - Adeptus Astartes - Deathwatch','Talonstrike Kill Team');
 for(const e of [l,ctx.window.RosterEngine]){
  const entry=e.createDefaultRosterEntry(u);assert.equal(e.validateLoadout(u,entry).length,0);
  const index=e.buildTreeIndex?e.buildTreeIndex(u):null;
  const counts=nodes(u).filter(n=>n.kind==='model').map(n=>[n.name,Number(entry.selections[n.id]||0)]);
  assert.equal(counts.filter(([n])=>n.includes('Sergeant')).reduce((s,[,c])=>s+c,0),1);
  assert.equal(counts.filter(([n])=>n.startsWith('Intercessor')).reduce((s,[,c])=>s+c,0),4);
  assert.equal(counts.filter(([n])=>n.startsWith('Heavy Intercessor')).reduce((s,[,c])=>s+c,0),5);
 }
});


test('Deathwatch Allies updates every Chapter without replacing Mission Tactics',()=>{
 for(const a of ruleset.armies.filter(a=>a.faction.startsWith('Imperium - Adeptus Astartes'))){
  const d=a.detachments.find(d=>d.name==='Deathwatch Support');assert.ok(d);
  assert.match(d.rules.find(r=>r.name==='Mission Tactics').description,/Furor Tactics/);
  const allies=d.rules.find(r=>r.name==='DEATHWATCH ALLIES').description;assert.match(allies,/up to one DEATHWATCH KILL TEAM/);assert.doesNotMatch(allies,/500 points/);
 }
});


test('FAQ and errata reference cards never create permanent stat effects',()=>{
 const sheet=require('../src/domain/sheets');
 const reference={referenceOnly:true,sourceKind:'army',name:'FAQ',description:'Friendly units have +2 T. This unit’s ranged attacks have +1 S.'};
 assert.deepEqual(sheet.extractUnitEffects([reference]),[]);assert.deepEqual(sheet.extractWeaponEffects([reference]),[]);
 for(const a of ruleset.armies){const refs=a.armyRules.filter(r=>r.referenceOnly);assert.deepEqual(sheet.extractUnitEffects(refs),[]);assert.deepEqual(sheet.extractWeaponEffects(refs),[]);}
});


test('the changed core and Iron Hands texts contain no retired effects',()=>{
 const iron=army('Imperium - Adeptus Astartes - Iron Hands').detachments.find(d=>norm(d.name)===norm("Medusa's Wrath"));
 const method=iron.stratagems.find(s=>s.name==='Methodical Brutality');assert.doesNotMatch(method.description,/\+1 to wound rolls/);
 const core=require('../data/manual-rules/wh40k-11e-core-stratagems.json').coreRules.find(r=>r.name==='Ignores Cover');assert.match(core.description,/Stealth/);
 for(const u of ruleset.units)for(const n of nodes(u))for(const r of n.rules||[])if(r.name==='Ignores Cover')assert.match(r.description,/Stealth/);
});


test('Wolf-touched is restricted to Infantry and its movement change applies to the bearer',()=>{
 const e=enhancement('Imperium - Adeptus Astartes - Space Wolves','Wolf-touched');assert.ok(e);
 assert.match(e.profiles[0].characteristics.Description,/Infantry model only/);
 assert.ok(e.eligibleSelectionKeys.every(key=>ruleset.units.some(u=>u.selectionKey===key&&u.keywords.some(k=>norm(k)==='infantry'))));
 const effects=require('../src/domain/sheets').extractUnitEffects([e]);assert.ok(effects.some(x=>x.characteristic==='M'&&x.delta===2&&x.scope==='bearer'));
});


test('new permanent stat effects apply only to their stated targets',()=>{
 const sheet=require('../src/domain/sheets');const dark=army('Xenos - Drukhari').detachments.find(d=>d.name==='Tools of Torment').rules.find(r=>r.name==='Darkest Artifice');
 for(const keyword of ['Cronos','Talos','Kabal']){const p=sheet.applyUnitEffectsToProfiles([{name:keyword,characteristics:{T:'7'}}],[dark],{keywords:[keyword]})[0];assert.equal(p.characteristics.T,keyword==='Kabal'?'7':'9');}
 const senses=enhancement('Xenos - Tyranids','Enhanced Senses');
 const effect=sheet.extractWeaponEffects([senses]);assert.ok(effect.some(e=>e.characteristic==='BS'&&e.delta===-1&&e.weaponType==='Ranged Weapons'));
});


test('the published Disk spelling resolves the existing Exalted Sorcerer on Disc identity',()=>{
 const u=unit('Chaos - Thousand Sons','Exalted Sorcerer on Disc of Tzeentch');assert.match(ability(u,'Strategic Commander'),/WARLORD, gain 1CP/);
});
