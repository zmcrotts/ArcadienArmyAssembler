"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ability={name:'Piratical Hero',characteristics:{Description:'While this model is leading a unit, each time a model in that unit makes an attack, that attack has the ^^**[Sustained Hits 1]**^^ ability and add 1 to the Hit roll.'}};
const weapon=(name,type,keywords='-')=>({name,typeName:type+' Weapons',count:1,characteristics:{A:'2',BS:'3+',WS:'3+',Keywords:keywords}});
const records=[{instanceId:'corsairs',name:'Corsair Voidscarred',configured:{weapons:[weapon('Shuriken pistol','Ranged'),weapon('Executioner','Ranged'),weapon('Power sword','Melee'),weapon('Witch staff','Melee'),weapon('Stronger sustained weapon','Ranged','Sustained Hits 2')]}},{instanceId:'yriel',name:'Prince Yriel',configured:{abilities:[ability],weapons:[weapon('The Eye of Wrath','Ranged'),weapon('The Spear of Twilight','Melee')]}}];
const browser={window:{}};vm.runInNewContext(fs.readFileSync('src/domain/sheets.js','utf8'),browser);
for(const [name,sheets]of [['server',require('../src/domain/sheets')],['browser',browser.window.RosterSheets]]){
 test(name+' Yriel grants Sustained Hits to every attached weapon and preserves stronger values',()=>{
  const result=sheets.buildRosterSheets({rosterEntries:records,groupedPresentation:[{id:'attached:corsairs',kind:'attached',memberInstanceIds:['corsairs','yriel'],bodyguard:{instanceId:'corsairs'}}]});
  const sheet=result.combinedUnitSheets[0],weapons=[...sheet.rangedWeapons,...sheet.meleeWeapons];assert.equal(weapons.length,7);
  for(const w of weapons)assert.match(w.keywords,w.name==='Stronger sustained weapon'?/SH2/:/SH1/);
  const configured=sheets.applyWeaponEffectsToConfigured(records[0].configured,[ability],{isAttachedUnit:true});
  const again=sheets.applyWeaponEffectsToConfigured(configured,[ability],{isAttachedUnit:true});
  assert.equal(JSON.stringify(configured),JSON.stringify(again));assert.equal(configured.weapons[0].characteristics.BS,'3+');
  assert.equal(records[0].configured.weapons[0].characteristics.Keywords,'-');
 });
 test(name+' Yriel has no leader bonus when unattached and conditional attack triggers stay manual',()=>{
  const sheet=sheets.buildRosterSheets({rosterEntries:[records[1]]}).combinedUnitSheets[0];
  for(const w of [...sheet.rangedWeapons,...sheet.meleeWeapons])assert.doesNotMatch(w.keywords,/SH1/);
  for(const description of ['During your Shooting phase, each time a model in that unit makes an attack, that attack has the [Sustained Hits 1] ability.','Each time a model in this unit destroys an enemy model, weapons equipped by models in this unit have the [Sustained Hits 1] ability.'])assert.equal(sheets.extractWeaponEffects([{description}]).length,0);
 });
}
test('Play mode applies Yriel to every attached weapon and removes the bonus after detachment',()=>{
 const source=fs.readFileSync('mobile/ui/play-mode.js','utf8');const ctx={window:{RosterSheets:require('../src/domain/sheets')},document:{addEventListener(){},getElementById(){return null;}},structuredClone};
 const injection='window.yrielTest={set:value=>session=value,weapons:effectiveWeaponsForGroup};';
 vm.runInNewContext(source.replace('  window.ArcadienPlayMode =',injection+'\n  window.ArcadienPlayMode ='),ctx);
 ctx.window.yrielTest.set({roster:{rosterEntries:records}});
 const group={kind:'attached',memberInstanceIds:['corsairs','yriel'],members:records};
 const weapons=ctx.window.yrielTest.weapons(group);assert.equal(weapons.length,7);for(const w of weapons)assert.match(w.characteristics.Keywords,/Sustained Hits [12]/);
 const detached=ctx.window.yrielTest.weapons({kind:'unit',members:[records[1]]});for(const w of detached)assert.equal(w.characteristics.Keywords,'-');
});
