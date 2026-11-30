'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const sheets = require('../src/domain/sheets');
const army = require('../src/domain/army');
const melee = {name:'Close combat weapon',typeName:'Melee Weapons',characteristics:{Range:'Melee',A:'2',S:'3'}};

test('Archon bearer bonuses stay on the Archon in combined sheets and Play mode', () => {
  const effect = {name:'Soul Trap',providerInstanceId:'archon',description:"Add 1 to the Attacks and Strength characteristics of the bearer's melee weapons."};
  const profile = {weapons:[melee]};
  assert.equal(sheets.applyWeaponEffectsToConfigured(profile,[effect],{instanceId:'warriors'}).weapons[0].characteristics.A,'2');
  assert.equal(sheets.applyWeaponEffectsToConfigured(profile,[effect],{instanceId:'archon'}).weapons[0].characteristics.A,'3');
  const source=fs.readFileSync(require.resolve('../mobile/ui/play-mode.js'),'utf8');
  const start=source.indexOf('  function effectiveWeaponsForGroup('),end=source.indexOf('  function isGroupBattleShocked(',start);
  const context={session:{roster:{}},window:{RosterSheets:sheets}};
  vm.runInNewContext(source.slice(start,end)+'\nthis.weapons=effectiveWeaponsForGroup',context);
  const unownedEffect={...effect,providerInstanceId:undefined};
  const result=context.weapons({members:[{instanceId:'warriors',configured:profile},{instanceId:'archon',configured:{weapons:[melee],abilities:[unownedEffect]}}]});
  assert.deepEqual(Array.from(result,w=>w.characteristics.A),['2','3']);
  assert.deepEqual(Array.from(result,w=>w.characteristics.S),['3','4']);
  const document={rosterEntries:[{instanceId:'warriors',configured:profile},{instanceId:'archon',configured:{weapons:[melee],abilities:[unownedEffect]}}]};
  document.groupedPresentation=[{kind:'attached',memberInstanceIds:['warriors','archon']}];
  const combined=sheets.buildRosterSheets(document).combinedUnitSheets[0];
  assert.deepEqual(combined.meleeWeapons.map(w=>w.characteristics.A),['2','3']);
  assert.deepEqual(combined.meleeWeapons.map(w=>w.characteristics.S),['3','4']);
});

test('Supa-snazz Dakka grants Rapid Fire only to Snazzguns', () => {
  const configured={weapons:[melee,{name:'Snazzgun',typeName:'Ranged Weapons',characteristics:{Range:'24"',Keywords:'Assault'}},{name:'Slugga',typeName:'Ranged Weapons',characteristics:{Range:'12"'}}]};
  const effect={name:'Supa-snazz Dakka',description:"FLASH GITZ unit only. This unit's Snazzgun weapons have [RAPID FIRE 1]."};
  const result=sheets.applyWeaponEffectsToConfigured(configured,[effect]);
  assert.equal(result.weapons[0].characteristics.Keywords,undefined);
  assert.match(result.weapons[1].characteristics.Keywords,/Rapid Fire 1/);
  assert.equal(result.weapons[2].characteristics.Keywords,undefined);
});

test('Empowered bonuses remain conditional even alongside a stable Leader condition', () => {
  const effect={description:"While this model is leading a unit, while Empowered, add 1 to the Attacks and Strength characteristics of this unit's melee weapons."};
  assert.deepEqual(sheets.extractWeaponEffects([effect]),[]);
});

const definition={enhancements:[{id:'fly',name:'Flyboss',detachmentIds:['d']},{id:'hat',name:"Kaptin's Hat",detachmentIds:['d']}]};
const flyer={instanceId:'jet',name:'Dakkajet',keywords:['Aircraft','Fly'],roles:{},rosterRules:{}};
const mek={instanceId:'mek',name:'Big Mek',roles:{character:true,leader:true},rosterRules:{leaderTargetNames:['Boyz']}};
const gitz={instanceId:'gitz',name:'Flash Gitz',roles:{},rosterRules:{}};
const state={detachmentIds:['d'],enhancements:[{enhancementId:'fly',bearerInstanceId:'jet'},{enhancementId:'hat',bearerInstanceId:'mek'}]};

test('Flyboss grants Character and Warlord eligibility only while assigned', () => {
  assert.equal(army.canSelectWarlord(flyer,state,definition),true);
  assert.ok(army.effectiveKeywordsForEntry(flyer,state,definition).includes('Character'));
  assert.equal(army.getUnitAssignmentState(definition,state,[flyer],flyer).showWarlord,true);
  assert.equal(army.canSelectWarlord(flyer,{...state,enhancements:[]},definition),false);
  assert.equal(army.canSelectWarlord(flyer,{...state,detachmentIds:[]},definition),false);
  assert.equal(flyer.roles.character,undefined);
});

test("Kaptin's Hat adds Flash Gitz without removing existing bodyguards", () => {
  assert.equal(army.leaderCanTarget(mek,gitz,state,definition),true);
  assert.equal(army.leaderCanTarget(mek,{name:'Boyz'},state,definition),true);
  assert.equal(army.leaderCanTarget(mek,gitz,{...state,enhancements:[]},definition),false);
  assert.ok(army.getUnitAssignmentState(definition,state,[mek,gitz],gitz).eligibleLeaders.some(x=>x.instanceId==='mek'));
});

test('scorecard images use origin-safe blobs and discard images that would taint the export', async () => {
  const source=fs.readFileSync(require.resolve('../mobile/ui/play-mode.js'),'utf8');
  const start=source.indexOf('  async function loadImageAsset('),end=source.indexOf('  function returnToListsAfterGame(',start);
  for(const outcome of ['safe','tainted','offline']) {
    const revoked=[];
    const context={
      fetch:async()=>{if(outcome==='offline')throw new Error('offline');return {ok:true,blob:async()=>({})};},
      URL:{createObjectURL:()=> 'blob:scorecard-icon',revokeObjectURL:url=>revoked.push(url)},
      Image:class {set src(value){assert.equal(value,'blob:scorecard-icon');assert.equal(this.crossOrigin,'anonymous');this.onload();}},
      document:{createElement:()=>({getContext:()=>({drawImage(){}}),toDataURL:()=>{if(outcome==='tainted')throw new Error('SecurityError');return 'data:image/png;base64,ok';}})}
    };
    vm.runInNewContext(source.slice(start,end)+'\nthis.load=loadImageAsset',context);
    const image=await context.load('assets/factions/drukhari.svg');
    assert.equal(Boolean(image),outcome==='safe');
    assert.deepEqual(revoked,outcome==='offline'?[]:['blob:scorecard-icon']);
  }
});
