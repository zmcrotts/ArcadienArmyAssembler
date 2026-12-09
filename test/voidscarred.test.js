"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ruleset=require('../src/rulesets/sources').extractNormalizedRuleset();
const units=ruleset.units.filter(u=>u.name==='Corsair Voidscarred');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('ui/engine-runtime.js','utf8'),ctx);
const engines=[['server',require('../src/domain/loadout')],['browser',ctx.window.RosterEngine]];
const specialists=['Shade Runner','Soul Weaver','Way Seeker'];
for(const [label,e]of engines)for(const u of units){
 test(label+' '+u.faction+' Voidscarred composition and specialist combinations',()=>{
  for(let size=5;size<=10;size++)for(let mask=0;mask<8;mask++){
   let a=e.setUnitSize(u,e.createDefaultRosterEntry(u),size);
   let count=0;
   for(let i=0;i<3;i++)if(mask&(1<<i)){count++;const o=e.getOptionStates(u,a).find(o=>o.name===specialists[i]);a=e.setSelection(u,a,o.id,1);}
   const models=e.getConfiguredModels(u,a),total=models.reduce((s,m)=>s+m.count,0);
   assert.equal(total,Math.max(size,5+count));
   assert.equal(e.getUnitSizeState(u,a).minimum,5+count);
   assert.equal(models.find(m=>m.name==='Voidscarred Felarch').count,1);
   assert.equal(models.filter(m=>specialists.includes(m.name)).reduce((s,m)=>s+m.count,0),count);
   assert.equal(models.filter(m=>!specialists.includes(m.name)&&m.name!=='Voidscarred Felarch').reduce((s,m)=>s+m.count,0),total-count-1);
   assert.ok(total-count-1>=4&&total<=10);
   assert.equal(e.validateLoadout(u,a).length,0);
   assert.equal(e.validateLoadout(u,e.normalizeRosterEntry(u,a)).length,0);
  }
 });
 test(label+' '+u.faction+' Voidscarred specialist equipment and limits',()=>{
  let a=e.createDefaultRosterEntry(u);
  for(const name of specialists){const o=e.getOptionStates(u,a).find(o=>o.name===name);assert.equal(o.maximum,1);assert.throws(()=>e.setSelection(u,a,o.id,2));a=e.setSelection(u,a,o.id,1);}
  const index=require('../src/domain/loadout').buildTreeIndex(u);
  for(const name of specialists){const model=index.all.find(n=>n.kind==='model'&&n.name===name);assert.equal(a.selections[model.children.find(n=>n.name==='Close combat weapon').id]||0,0);}
  const weapons=e.getConfiguredProfiles(u,a).weapons.map(p=>p.name.toLowerCase());
  for(const name of ['paired hekatarii blades','power sword','executioner','witch staff','shuriken pistol'])assert.ok(weapons.includes(name),name);
  assert.equal(e.getUnitSizeState(u,a).maximum,10);
  const small=e.setUnitSize(u,a,5);assert.equal(e.validateLoadout(u,small).length,0);assert.equal(e.getUnitSizeState(u,small).current,8);
 });
}
