"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const context={window:{},structuredClone};vm.runInNewContext(fs.readFileSync(require.resolve('../ui/army-runtime.js'),'utf8'),context);
for(const [label,engine]of [['server',require('../src/domain/army')],['browser',context.window.ArmyEngine]])test(`${label}: supplement restrictions use actual Chapter keywords and preserve Deathwatch Support`,()=>{
 const a={id:'army',faction:'Imperium - Adeptus Astartes - Space Marines',forceDispositions:[],allowedSelectionKeys:['unit'],enhancements:[],detachments:[{id:'iron',name:'Medusa’s Wrath',chapterRestriction:'Iron Hands',detachmentPoints:1,rules:[],stratagems:[]},{id:'support',name:'Deathwatch Support',detachmentPoints:1,rules:[],stratagems:[]}]};
 const make=keywords=>({instanceId:'u',selectionKey:'unit',name:'Unit',faction:'Imperium - Adeptus Astartes - Ultramarines',keywords,roles:{},rosterRules:{}});
 let state=engine.setSelectedDetachments(a,engine.createArmyState(a),['iron']);
 const conflict=(keywords)=>engine.validateRosterLegality(a,state,[make(keywords)]).warnings.some(w=>w.code==='CHAPTER_RESTRICTION_CONFLICT');
 assert.equal(conflict(['Adeptus Astartes']),false,'roster labels do not manufacture Chapter keywords');assert.equal(conflict(['Adeptus Astartes','Iron Hands']),false);assert.equal(conflict(['Adeptus Astartes','Ultramarines']),true);assert.equal(conflict(['Adeptus Astartes','Deathwatch','Kill Team']),true);
 state=engine.setSelectedDetachments(a,state,['iron','support']);assert.equal(conflict(['Adeptus Astartes','Deathwatch','Kill Team']),false);
});


test('superseded source text stays in audit history and out of current references',()=>{
 const d=require('../data/manual-rules/wh40k-11e-december-dataslate.json');
 for(const id of ['dec2026-009','dec2026-344'])assert.equal(d.entries.find(e=>e.id===id).status,'superseded');
 assert.deepEqual(d.entries.find(e=>e.id==='dec2026-344').actions,[]);
 assert.ok(!require('../data/manual-rules/wh40k-11e-core-stratagems.json').coreRules.some(r=>r.id==='dec2026-009'));
});


test('Flush the Quarry updates Target and Effect as separate sections',()=>{
 const row=require('../data/manual-rules/wh40k-11e-december-dataslate.json').entries.find(e=>e.id==='dec2026-189');
 const action=row.actions.find(a=>a.kind==='stratagem');assert.match(action.sections.TARGET,/up to three/);assert.match(action.sections.EFFECT,/MOBILE/);assert.doesNotMatch(action.sections.EFFECT,/TARGET:/);
});
