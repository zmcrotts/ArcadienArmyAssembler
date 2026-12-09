"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createDefaultRosterEntry, getOptionStates, setSelection, setUnitSize } = require("../src/domain/loadout");
const { calculateEntryPoints } = require("../src/domain/pricing");
const { extractNormalizedRuleset } = require("../src/rulesets/sources");
const mfmDocument = require("../data/manual-rules/wh40k-11e-mfm-points.json");

const ruleset = extractNormalizedRuleset(undefined, { fresh: true });

function unit(faction, name) {
  const result = ruleset.units.find(item => item.faction === faction && item.name.replace(/ \[Legends\]$/, "") === name);
  assert.ok(result, `Missing ${faction} / ${name}`);
  return result;
}

function points(definition, size, context = {}, options = {}) {
  let entry = createDefaultRosterEntry(definition);
  if (size !== null) entry = setUnitSize(definition, entry, size);
  entry.context = { ...(entry.context || {}), ...context };
  return calculateEntryPoints(definition, entry, options).points;
}

test("MFM v1.7 preserves separate model-count and copy-count bands", () => {
  const faction = "Imperium - Adepta Sororitas";
  const repentia = unit(faction, "Repentia Squad");
  assert.equal(points(repentia, 5), 70);
  assert.equal(points(repentia, 10), 150);

  const hospitaller = unit(faction, "Hospitaller");
  assert.equal(points(hospitaller, 1, { previousCopies: 0 }), 65);
  assert.equal(points(hospitaller, 1, { previousCopies: 1 }), 75);

  const immolator = unit(faction, "Immolator");
  assert.equal(points(immolator, 1, { previousCopies: 2 }), 110);
  assert.equal(points(immolator, 1, { previousCopies: 3 }), 125);
});

test("MFM v1.7 includes current increases", () => {
  const morvenn = unit("Imperium - Adepta Sororitas", "Morvenn Vahl");
  assert.equal(points(morvenn, 1), 245);
});

test("Gretchin and Runtherd use separate upstream datasheets and current points", () => {
  const gretchin = unit("Xenos - Orks", "Gretchin");
  assert.deepEqual([10, 20].map(size => points(gretchin, size)), [45, 90]);
  assert.equal(points(unit("Xenos - Orks", "Runtherd"), 1), 10);
});

test("Vertus Praetors use separate two- and three-model costs", () => {
  const vertusPraetors = unit("Imperium - Adeptus Custodes", "Vertus Praetors");
  assert.equal(points(vertusPraetors, 2), 220);
  assert.equal(points(vertusPraetors, 3), 330);
});

test("World Eaters use the current Berzerker costs", () => {
  const berzerkers = unit("Chaos - World Eaters", "Khorne Berzerkers");
  assert.equal(points(berzerkers, 10), 180);
  assert.equal(points(berzerkers, 20), 340);
});

test("current Marine MFM schedules apply to shared chapter units and separate ATVs", () => {
  for (const faction of ["Blood Angels", "Space Marines", "Space Wolves"]) {
    const prefix = "Imperium - Adeptus Astartes - " + faction;
    assert.equal(points(unit(prefix, "Assault Intercessors with Jump Packs"), 5, { previousCopies: 0 }), 90);
    assert.equal(points(unit(prefix, "Assault Intercessors with Jump Packs"), 10, { previousCopies: 2 }), 190);
    assert.equal(points(unit(prefix, "Bladeguard Veteran Squad"), 3, { previousCopies: 0 }), 95);
    assert.equal(points(unit(prefix, "Bladeguard Veteran Squad"), 6, { previousCopies: 2 }), 210);
    assert.equal(points(unit(prefix, "Invader ATVs"), 2, { previousCopies: 0 }), 130);
    assert.equal(points(unit(prefix, "Invader ATVs"), 2, { previousCopies: 2 }), 140);
  }
});

test("Imperial Agents conditional schedules remain distinct", () => {
  const eversor = unit("Imperium - Agents of the Imperium", "Eversor Assassin");
  assert.equal(points(eversor, 1, { mfmContext: "Imperial Agents army" }), 90);
  assert.equal(points(eversor, 1, { mfmContext: "Every model has the Imperium keyword" }), 110);

  const immolator = unit("Imperium - Agents of the Imperium", "Sisters of Battle Immolator");
  assert.equal(points(immolator, 1, { mfmContext: "Imperial Agents army", previousCopies: 0 }), 100);
  assert.equal(points(immolator, 1, { mfmContext: "Imperial Agents army", previousCopies: 3 }), 110);
  assert.equal(points(immolator, 1, { mfmContext: "Every model has the Imperium keyword", previousCopies: 0 }), 115);
  assert.equal(points(immolator, 1, { mfmContext: "Every model has the Imperium keyword", previousCopies: 3 }), 125);
});

test("Imperial Knights use the complete allied-Imperium schedule for Imperial Agents", () => {
  const context = { mfmContext: "Every model has the Imperium keyword" };
  const expected = [
    ["Aquila Kill Team", 5, 110], ["Aquila Kill Team", 10, 210],
    ["Callidus Assassin", 1, 100], ["Corvus Blackstar", 1, 180],
    ["Culexus Assassin", 1, 85],
    ["Deathwatch Kill Team", 5, 115], ["Deathwatch Kill Team", 10, 220],
    ["Eversor Assassin", 1, 110],
    ["Grey Knights Terminator Squad", 5, 190],
    ["Imperial Navy Breachers", 10, 90], ["Imperial Rhino", 1, 65],
    ["Inquisitor", 1, 65], ["Inquisitor Coteaz", 1, 95],
    ["Inquisitor Draxus", 1, 110], ["Inquisitor Greyfax", 1, 65],
    ["Inquisitorial Agents", 6, 60], ["Inquisitorial Agents", 12, 120],
    ["Inquisitorial Chimera", 1, 60], ["Inquisitor Kroyle", 1, 100],
    ["Ministorum Priest", 1, 40], ["Navigator", 1, 75],
    ["Rogue Trader Entourage", 4, 105], ["Sanctifiers", 9, 100],
    ["Sisters of Battle Immolator", 1, 115],
    ["Sisters of Battle Squad", 10, 110], ["Subductor Squad", 11, 100],
    ["Vigilant Squad", 11, 85], ["Vindicare Assassin", 1, 125],
    ["Voidsmen-at-Arms", 6, 70], ["Watch Captain Artemis", 1, 75],
    ["Watch Master", 1, 105]
  ];

  for (const [name, size, expectedPoints] of expected) {
    const definition = unit("Imperium - Agents of the Imperium", name);
    assert.equal(points(definition, size, context), expectedPoints, `${name} (${size})`);
  }

  for (const [name, optionName, expectedPoints] of [
    ["Grey Knights Terminator Squad", "Psycannon", 195],
    ["Sisters of Battle Immolator", "Twin multi-melta", 130]
  ]) {
    const definition = unit("Imperium - Agents of the Imperium", name);
    let entry = createDefaultRosterEntry(definition);
    entry.context = context;
    const option = getOptionStates(definition, entry).find(item => item.name === optionName);
    assert.ok(option, `${name}: ${optionName}`);
    entry = setSelection(definition, entry, option.id, 1, false);
    assert.equal(calculateEntryPoints(definition, entry).points, expectedPoints, `${name}: ${optionName}`);
  }
});

test("MFM v1.7 applies enhancement and wargear totals", () => {
  const sisters = ruleset.armies.find(item => item.faction === "Imperium - Adepta Sororitas");
  const expected = new Map([
    ["Catechism of Divine Penitence", 15],
    ["Psalm of Righteous Judgement", 20],
    ["Refrain of Enduring Faith", 15]
  ]);
  for (const [name, value] of expected) {
    assert.equal(sisters.enhancements.find(item => item.name === name)?.points, value);
  }

  const venatari = unit("Imperium - Adeptus Custodes", "Venatari with Verutum Lances");
  const nodes = [];
  (function visit(node) {
    if (!node) return;
    nodes.push(node);
    for (const child of node.children || []) visit(child);
  })(venatari.selectionTree);
  assert.equal(points(venatari, 3), 270);
  assert.ok(nodes.every(node => !Number(node.points || 0)));
});

test("MFM v1.7 updates embedded enhancement copies and current paid wargear", () => {
  const expectedEmbedded = [
    ["Imperium - Agents of the Imperium", "Callidus Assassin", "Decoy Targets", 15],
    ["Imperium - Agents of the Imperium", "Culexus Assassin", "Esoteric Explosives", 10],
    ["Imperium - Agents of the Imperium", "Eversor Assassin", "Intra-neural Biotech", 15],
    ["Imperium - Agents of the Imperium", "Vindicare Assassin", "Micromelta Rounds", 20],
    ["Xenos - Necrons", "C'tan Shard of the Deceiver", "Singularity Matrix", 45]
  ];
  for (const [faction, unitName, optionName, expectedPoints] of expectedEmbedded) {
    const definition = unit(faction, unitName);
    const nodes = [];
    (function visit(node) {
      if (!node) return;
      nodes.push(node);
      for (const child of node.children || []) visit(child);
    })(definition.selectionTree);
    assert.equal(nodes.find(node => node.name === optionName)?.points, expectedPoints, `${faction} / ${unitName} / ${optionName}`);
  }

  const ridgerunner = unit("Xenos - Genestealer Cults", "Achilles Ridgerunners");
  const nodes = [];
  (function visit(node) {
    if (!node) return;
    nodes.push(node);
    for (const child of node.children || []) visit(child);
  })(ridgerunner.selectionTree);
  assert.equal(nodes.find(node => node.name === "Heavy mining laser")?.points, 10);
});

test("MFM v1.7 applies current unit schedules, wargear, and enhancements", () => {
  const allarus = unit("Imperium - Adeptus Custodes", "Allarus Custodians");
  assert.equal(points(allarus, 2, { previousCopies: 0 }), 180);
  assert.equal(points(allarus, 2, { previousCopies: 2 }), 210);

  const blightHauler = unit("Chaos - Death Guard", "Myphitic Blight-hauler");
  assert.equal(points(blightHauler, 1), 105);
  assert.equal(points(blightHauler, 2), 190);

  const tyrannofex = unit("Xenos - Tyranids", "Tyrannofex");
  const nodes = [];
  (function visit(node) {
    if (!node) return;
    nodes.push(node);
    for (const child of node.children || []) visit(child);
  })(tyrannofex.selectionTree);
  assert.equal(nodes.find(node => node.name === "Acid spray")?.points, 10);
  assert.equal(nodes.find(node => node.name === "Rupture cannon")?.points, 20);

  const expectedEnhancements = [
    ["Imperium - Adeptus Astartes - Dark Angels", "Deathwing Assault", 15],
    ["Chaos - Emperor's Children", "Possessed Blade", 35],
    ["Chaos - Emperor's Children", "Warp Walker", 35],
    ["Xenos - T'au Empire", "Strike Swiftly", 45],
    ["Chaos - Thousand Sons", "Umbralefic Crystal", 30],
    ["Xenos - Tyranids", "Synaptoprescience", 30]
  ];
  for (const [faction, name, expectedPoints] of expectedEnhancements) {
    const army = ruleset.armies.find(item => item.faction === faction);
    assert.equal(army?.enhancements.find(item => item.name.replace(/\s+\(Upgrade\)$/i, "") === name)?.points, expectedPoints, `${faction} / ${name}`);
  }
});

test("Space Marine codex supersedes retired faction-pack detachments", () => {
  const marines = ruleset.armies.find(item => item.faction === "Imperium - Adeptus Astartes - Space Marines");
  assert.equal(marines.detachments.some(item => item.name === "Vengeful Hosts"), false);
  assert.equal(marines.enhancements.some(item => ["Avenging Angel", "Orksbane"].includes(item.name)), false);
  const current = marines.detachments.find(item => item.name === "Terminator Storm Force");
  assert.equal(current.detachmentPoints, 1);
  assert.equal(current.stratagems.length, 3);
});

test("all available MFM v1.7 rows attach and unavailable catalogue entries are recorded", () => {
  assert.equal(ruleset.mfmPointSource.version, "1.7");
  assert.equal(ruleset.mfmPointSource.total, mfmDocument.changes.length);
  assert.equal(ruleset.mfmPointSource.unitRows, mfmDocument.changes.filter(r=>r.kind==="unit").length);
  assert.equal(ruleset.mfmPointSource.wargearRows, mfmDocument.changes.filter(r=>r.kind==="wargear").length);
  assert.equal(ruleset.mfmPointSource.enhancementRows, mfmDocument.changes.filter(r=>r.kind==="enhancement").length - ruleset.sourceIssues.filter(issue=>issue.change?.kind==="enhancement").length);
  assert.equal(ruleset.mfmPointSource.unmatched, 0);
  assert.deepEqual(ruleset.sourceIssues.filter(issue => ["unit", "wargear"].includes(issue.change?.kind)).map(issue => issue.change.unitName), []);
  assert.deepEqual(mfmDocument.reconciliation, {
    mode: "full-table",
    pages: 30,
    extractedRows: 4237,
    activeRows: 4245,
    pendingRows: 19,
    derivedZeroCostRows: 27
  });
});


test("current MFM prices supersede older Codex and website snapshots", () => {
  const aquilon = unit("Imperium - Adeptus Custodes", "Aquilon Terminators with Solarite Power Gauntlets");
  assert.equal(points(aquilon, 3, { previousCopies: 0 }), 270);
  assert.equal(points(aquilon, 3, { previousCopies: 2 }), 300);
  const captain = unit("Imperium - Adeptus Custodes", "Shield-Captain");
  const shields = [];
  (function visit(node) {
    if (!node) return;
    if (node.name === "Praesidium Shield") shields.push(node);
    for (const child of node.children || []) visit(child);
  })(captain.selectionTree);
  assert.ok(shields.length);
  assert.ok(shields.every(node => node.points === 35));
  for (const [faction, name, expected] of [
    ["Imperium - Adeptus Custodes", "Superior Creation", 35],
    ["Imperium - Adeptus Custodes", "Augury Uplink", 40],
    ["Imperium - Adeptus Astartes - Space Marines", "Furious Assault", 15],
    ["Imperium - Adeptus Astartes - Space Marines", "Imperium’s Sword", 30]
  ]) {
    const army = ruleset.armies.find(item => item.faction === faction);
    const enhancement = army.enhancements.find(item => item.name === name);
    assert.equal(enhancement?.points, expected, `${faction} / ${name}`);
    assert.equal(enhancement?.pointsSource, "mfm-1.7");
  }
});

test("official MFM enhancement qualifiers retain their existing identities", () => {
  const { canonicalEnhancementName: name } = require("../src/rulesets/mfm-normalization");
  for (const [official, existing] of [
    ["Augury Uplink (one per army) (Upgrade)", "Augury Uplink"],
    ["The Thief of Secrets", "Thief of Secrets"],
    ["The Tome of Ectoclades", "Tome of Ectoclades"],
    ["Stormseers' Wisdom", "Stormseer"]
  ]) assert.equal(name(official), name(existing));
});
