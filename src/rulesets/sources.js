"use strict";

const fs = require("fs");
const path = require("path");

const { extractUnitDefinitions } = require("../bsdata/unit-definitions");
const { extractArmyDefinitions } = require("../bsdata/army-definitions");
const { extractAllyDefinitions } = require("../bsdata/ally-definitions");
const { applyDetachmentKeywordCorrections } = require("./detachment-keywords");
const {
  attachStratagemsToArmies,
  mergeStratagemSources,
  readLocalCoreStratagems,
  readLocalDetachmentStratagems,
  readNewRecruitStratagems
} = require("./newrecruit-stratagems");
const {
  applyMfmAttachments,
  readMfmAttachments
} = require("./mfm-attachments");
const { applyMfmPoints, readMfmPoints } = require("./mfm-points");
const { applyMfmDetachments, readMfmDetachments } = require("./mfm-detachments");
const { applyFactionPackUpdates, readFactionPackUpdates } = require("./faction-pack-updates");
const { applyEnhancementEligibilityRestrictions } = require("./enhancement-eligibility");
const { applyManualDetachments, readManualDetachments } = require("./manual-detachments");
const { applyOrksCodex, readOrksCodex } = require("./orks-codex");
const { readCustodesCodex, applyCustodesCodex } = require("./custodes-codex");
const { readSpaceMarineUnits, applySpaceMarineUnits } = require("./space-marine-units");
const { readSpaceMarinesCodex } = require("./space-marines-codex");
const { readSpaceMarineChapters, applySpaceMarineChapters } = require("./space-marine-chapters");

const { correctCrisisModelProfiles } = require("./tau-model-profiles");

const { bindModelEquipmentEffects } = require('./model-equipment-scope');
const { readMarineChaptersWebsite, applyMarineChaptersWebsite } = require('./marine-chapters-website');
const { readBloodAngelsWebsite, applyBloodAngelsWebsite } = require('./blood-angels-website');

const { applyDecemberDataslate, readDecemberDataslate } = require("./december-dataslate");

const { correctMarineInfantryToughness } = require("./marine-infantry-toughness");

const ROOT = path.resolve(__dirname, "..", "..");

const RULESET_SOURCES = {
  "wh40k-10e-bsdata": {
    id: "wh40k-10e-bsdata",
    edition: "10e",
    game: "warhammer-40000",
    format: "bsdata-xml",
    sourcePath: path.join(ROOT, "data", "wh40K", "wh40k-10e-main", "wh40k-10e-main"),
    primary: false,
    description: "Original 10th-edition BSData scaffold."
  },
  "wh40k-11e-vflam": {
    id: "wh40k-11e-vflam",
    edition: "11e",
    game: "warhammer-40000",
    format: "bsdata-json",
    sourcePath: path.join(ROOT, "data", "rulesets", "wh40k-11e-vflam"),
    upstreamRepository: "https://github.com/BSData/wh40k-11e",
    upstreamCommit: "2f14fe57544c3e26c056abe97ca9bcef9cda1091",
    auxiliarySources: {
      coreStratagems: path.join(ROOT, "data", "manual-rules", "wh40k-11e-core-stratagems.json"),
      detachmentStratagems: [
        path.join(ROOT, "data", "manual-rules", "wh40k-11e-wahapedia-detachment-stratagems.json")
      ],
      armyRules: path.join(ROOT, "data", "manual-rules", "wh40k-11e-army-rules.json"),
      factionPackUpdates: path.join(ROOT, "data", "manual-rules", "wh40k-11e-faction-pack-updates.json"),
      decemberDataslate: path.join(ROOT, "data", "manual-rules", "wh40k-11e-december-dataslate.json"),
      enhancementRestrictions: path.join(ROOT, "data", "manual-rules", "wh40k-11e-enhancement-restrictions.json"),
      manualDetachments: path.join(ROOT, "data", "manual-rules", "wh40k-11e-detachments.json"),
      mfmAttachments: path.join(ROOT, "data", "manual-rules", "wh40k-11e-mfm-attachments.json"),
      mfmDetachments: path.join(ROOT, "data", "manual-rules", "wh40k-11e-mfm-detachments.json"),
      mfmPoints: path.join(ROOT, "data", "manual-rules", "wh40k-11e-mfm-points.json"),
      marineChaptersWebsite: path.join(ROOT, 'data', 'manual-rules', 'wh40k-11e-marine-chapters-website.json'),
      bloodAngelsWebsite: path.join(ROOT, 'data', 'manual-rules', 'wh40k-11e-blood-angels-website.json'),
      spaceMarineUnits: path.join(ROOT, "data", "manual-rules", "wh40k-11e-space-marine-units.json.gz"),
      spaceMarinesCodex: path.join(ROOT, "data", "manual-rules", "wh40k-11e-space-marines-codex.json"),
      spaceMarineChapters: path.join(ROOT, "data", "manual-rules", "wh40k-11e-space-marine-chapters.json"),
      orksCodex: path.join(ROOT, "data", "manual-rules", "wh40k-11e-orks-codex-v1.json"),
      custodesCodex: path.join(ROOT, "data", "manual-rules", "wh40k-11e-custodes-codex.json"),
      stratagems: path.join(ROOT, "data", "rulesets", "wh40k-11e-newrecruit", "stratagems.json")
    },
    primary: true,
    description: "Current full 11th-edition JSON catalogue snapshot from BSData/wh40k-11e."
  }
};

const DEFAULT_RULESET_SOURCE_ID = "wh40k-11e-vflam";
const normalizedRulesetCache = new Map();

function getRulesetSource(id = DEFAULT_RULESET_SOURCE_ID) {
  const source = RULESET_SOURCES[id];
  if (!source) throw new Error(`Unknown ruleset source: ${id}`);
  return copyRulesetSource(source);
}

function listRulesetSources() {
  return Object.values(RULESET_SOURCES).map(copyRulesetSource);
}

function copyRulesetSource(source) {
  return {
    ...source,
    auxiliarySources: source.auxiliarySources ? {
      ...source.auxiliarySources,
      detachmentStratagems: asArray(source.auxiliarySources.detachmentStratagems).slice()
    } : undefined,
    available: fs.existsSync(source.sourcePath)
  };
}

function extractNormalizedRuleset(id = DEFAULT_RULESET_SOURCE_ID, options = {}) {
  if (!options.fresh && normalizedRulesetCache.has(id)) return normalizedRulesetCache.get(id);
  const source = getRulesetSource(id);
  if (!source.available) throw new Error(`Ruleset source is not available: ${id} (${source.sourcePath})`);
  if (!["bsdata-xml", "bsdata-json"].includes(source.format)) {
    throw new Error(`No extractor registered for ruleset source format: ${source.format}`);
  }

  const unitsResult = extractUnitDefinitions(source.sourcePath);
  const stratagemSource = mergeStratagemSources(
    readLocalCoreStratagems(source.auxiliarySources?.coreStratagems),
    readNewRecruitStratagems(source.auxiliarySources?.stratagems),
    ...asArray(source.auxiliarySources?.detachmentStratagems).map(readLocalDetachmentStratagems)
  );
  const armyDefinitions = attachStratagemsToArmies(extractArmyDefinitions(source.sourcePath).definitions, stratagemSource).map(army => ({
    ...army,
    rulesetId: source.id
  }));
  const armyRules = readManualArmyRules(source.auxiliarySources?.armyRules);
  const armiesWithRules = applyManualArmyRules(armyDefinitions, armyRules);
  const mfmAttachments = readMfmAttachments(source.auxiliarySources?.mfmAttachments);
  const mfmAttachmentResult = applyMfmAttachments(unitsResult.definitions, mfmAttachments);
  const correctedUnitDefinitions = applyDetachmentKeywordCorrections(applyManualLoadoutCorrections(mfmAttachmentResult.definitions.map(unit => ({
    ...unit,
    rulesetId: source.id
  }))), armiesWithRules);
  const custodesCodex = readCustodesCodex(source.auxiliarySources?.custodesCodex);
  const initialCustodesResult = applyCustodesCodex(correctedUnitDefinitions, armiesWithRules, custodesCodex, source.id);
  const orksCodex = readOrksCodex(source.auxiliarySources?.orksCodex);
  const orksCodexResult = applyOrksCodex(initialCustodesResult.units, initialCustodesResult.armies, orksCodex);
  const manualDetachments = readManualDetachments(source.auxiliarySources?.manualDetachments);
  const manualDetachmentResult = applyManualDetachments(orksCodexResult.units, orksCodexResult.armies, manualDetachments);
  const mfmDetachments = readMfmDetachments(source.auxiliarySources?.mfmDetachments);
  const factionPackUpdates = readFactionPackUpdates(source.auxiliarySources?.factionPackUpdates);
  const factionPackUpdateResult = applyFactionPackUpdates(initialCustodesResult.units, manualDetachmentResult.definitions, factionPackUpdates);
  const enhancementRestrictions = readFactionPackUpdates(source.auxiliarySources?.enhancementRestrictions);
  const enhancementRestrictionResult = applyFactionPackUpdates(
    factionPackUpdateResult.units,
    factionPackUpdateResult.armies,
    enhancementRestrictions
  );
  const marineUnits = readSpaceMarineUnits(source.auxiliarySources?.spaceMarineUnits);
  const marineUnitResult = applySpaceMarineUnits(enhancementRestrictionResult.units, enhancementRestrictionResult.armies, marineUnits, source.id);
  const mfmPoints = readMfmPoints(source.auxiliarySources?.mfmPoints);
  // Current Codex trees supersede the old Blood Angels paired-option override.
  const marineAttachments = applyMfmAttachments(marineUnitResult.units, mfmAttachments);
  const refreshedUnits = marineAttachments.definitions.map(unit =>
    unit.faction === "Imperium - Adeptus Astartes - Blood Angels" && unit.name === "Death Company Marines with Jump Packs" && !unit.spaceMarineUnitSource
      ? applyManualLoadoutCorrections([unit])[0] : unit);
  const spaceMarinesCodex = readSpaceMarinesCodex(source.auxiliarySources?.spaceMarinesCodex);
  const chapters = readSpaceMarineChapters(source.auxiliarySources?.spaceMarineChapters);
  const spaceMarinesResult = applySpaceMarineChapters(refreshedUnits, marineUnitResult.armies, spaceMarinesCodex, chapters);
  const custodesResult = applyCustodesCodex(spaceMarinesResult.units, spaceMarinesResult.armies, custodesCodex, source.id);
  const bloodAngelsResult = source.auxiliarySources?.bloodAngelsWebsite
    ? applyBloodAngelsWebsite(custodesResult.units.map(correctMarineInfantryToughness), custodesResult.armies, readBloodAngelsWebsite(source.auxiliarySources.bloodAngelsWebsite))
    : { units: custodesResult.units.map(correctMarineInfantryToughness), armies: custodesResult.armies, summary: null };
  const marineWebsiteResult = source.auxiliarySources?.marineChaptersWebsite
    ? applyMarineChaptersWebsite(bloodAngelsResult.units, bloodAngelsResult.armies, readMarineChaptersWebsite(source.auxiliarySources.marineChaptersWebsite), source.id)
    : bloodAngelsResult;
  // Codex/website layers can replace detachments. Apply the current MFM schedule
  // after those layers too, so every final detachment keeps all live choices.
  const decemberResult = applyDecemberDataslate(marineWebsiteResult.units, marineWebsiteResult.armies, readDecemberDataslate(source.auxiliarySources?.decemberDataslate));
  const mfmDetachmentResult = applyMfmDetachments(decemberResult.armies, mfmDetachments);
  // Snapshot layers also replace pricing, enhancements, and attachment trees.
  // Apply the live MFM last so older snapshots cannot overwrite current costs.
  const finalAttachments = applyMfmAttachments(decemberResult.units, mfmAttachments);
  const mfmPointResult = applyMfmPoints(finalAttachments.definitions, mfmDetachmentResult.definitions, mfmPoints);
  const normalized = reconcileSelectableUnits(mfmPointResult.units.map(bindModelEquipmentEffects), mfmPointResult.armies);
  const unitDefinitions = normalized.units;
  const enhancementEligibilityResult = applyEnhancementEligibilityRestrictions(unitDefinitions, normalized.armies);
  const reconciledArmies = enhancementEligibilityResult.armies;

  const result = {
    source,
    units: unitDefinitions,
    excludedUnits: normalized.excludedUnits,
    armies: reconciledArmies,
    allies: extractAllyDefinitions(source.sourcePath, unitDefinitions),
    stratagemSource: stratagemSource.source,
    mfmAttachmentSource: {
      source: mfmAttachments.source,
      generatedAt: mfmAttachments.generatedAt,
      ...finalAttachments.summary
    },
    decemberDataslateSource: decemberResult.summary,
    decemberDataslateCoverage: decemberResult.coverage,
    mfmPointSource: {
      source: mfmPoints.source,
      version: mfmPoints.version,
      generatedAt: mfmPoints.generatedAt,
      ...mfmPointResult.summary
    },
    spaceMarinesCodexSource: spaceMarinesResult.summary,
    custodesCodexSource: custodesResult.summary,
    bloodAngelsWebsiteSource: bloodAngelsResult.summary,
    marineChaptersWebsiteSource: marineWebsiteResult.summary,
    spaceMarineUnitSource: marineUnitResult.summary,
    orksCodexSource: {
      source: orksCodex.source,
      version: orksCodex.version,
      lastUpdated: orksCodex.lastUpdated,
      ...orksCodexResult.summary
    },
    mfmDetachmentSource: {
      source: mfmDetachments.source,
      version: mfmDetachments.version,
      generatedAt: mfmDetachments.generatedAt,
      ...mfmDetachmentResult.summary
    },
    factionPackUpdateSource: {
      source: factionPackUpdates.source,
      version: factionPackUpdates.version,
      lastUpdated: factionPackUpdates.lastUpdated,
      ...factionPackUpdateResult.summary
    },
    enhancementRestrictionSource: {
      source: enhancementRestrictions.source,
      version: enhancementRestrictions.version,
      lastUpdated: enhancementRestrictions.lastUpdated,
      ...enhancementRestrictionResult.summary
    },
    enhancementEligibilitySource: enhancementEligibilityResult.summary,
    manualDetachmentSource: {
      source: manualDetachments.source,
      ...manualDetachmentResult.summary
    },
    sourceIssues: [...(decemberResult.issues || []), ...(armyRules.issues || []), ...(manualDetachmentResult.issues || []), ...(mfmDetachmentResult.issues || []), ...(factionPackUpdateResult.issues || []), ...(enhancementRestrictionResult.issues || []), ...(mfmPointResult.issues || []), ...(orksCodexResult.issues || []), ...(spaceMarinesResult.issues || [])],
    armyRuleSourceIssues: [...(armyRules.issues || [])],
    unresolved: unitsResult.unresolved
  };
  const immutableResult = deepFreeze(result);
  normalizedRulesetCache.set(id, immutableResult);
  return immutableResult;
}

function clearNormalizedRulesetCache(id = null) {
  if (id) normalizedRulesetCache.delete(id);
  else normalizedRulesetCache.clear();
}

function collectRulesetSourceIssues(ruleset) {
  const seen = new Set();
  return [
    ...(ruleset?.stratagemSource?.issues || []),
    ...(ruleset?.sourceIssues || []),
    ...(ruleset?.armyRuleSourceIssues || [])
  ].filter(issue => {
    const key = JSON.stringify([
      issue?.code || "",
      issue?.severity || "",
      issue?.message || "",
      issue?.filePath || issue?.sourcePath || "",
      issue?.cause || ""
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) deepFreeze(child, seen);
  return Object.freeze(value);
}

module.exports = {
  DEFAULT_RULESET_SOURCE_ID,
  RULESET_SOURCES,
  clearNormalizedRulesetCache,
  collectRulesetSourceIssues,
  extractNormalizedRuleset,
  getRulesetSource,
  listRulesetSources
};

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function reconcileSelectableUnits(units, armies) {
  const excludedUnits = units
    .filter(unit => unit.rosterSelectable === false)
    .map(unit => ({
      selectionKey: unit.selectionKey,
      faction: unit.faction,
      name: unit.name,
      sourceDisposition: unit.sourceDisposition || "unavailable"
    }));
  const selectableUnits = units.filter(unit => unit.rosterSelectable !== false);
  const selectableKeys = new Set(selectableUnits.map(unit => unit.selectionKey));
  const selectableNamesByFaction = new Map();
  for (const unit of selectableUnits) {
    if (!selectableNamesByFaction.has(unit.faction)) selectableNamesByFaction.set(unit.faction, new Set());
    selectableNamesByFaction.get(unit.faction).add(normalizeUnitName(unit.name));
  }

  for (const unit of selectableUnits) {
    const rules = unit.rosterRules || {};
    rules.leaderTargetSelectionKeys = (rules.leaderTargetSelectionKeys || []).filter(key => selectableKeys.has(key));
    const factionNames = selectableNamesByFaction.get(unit.faction) || new Set();
    rules.leaderTargetNames = (rules.leaderTargetNames || []).filter(name => factionNames.has(normalizeUnitName(name)));
    unit.rosterRules = rules;
    unit.roles.leader = rules.leaderTargetSelectionKeys.length > 0
      || (rules.leaderTargetPredicates || []).length > 0;
  }

  const reconciledArmies = armies.map(army => ({
    ...army,
    allowedSelectionKeys: (army.allowedSelectionKeys || []).filter(key => selectableKeys.has(key)),
    enhancements: (army.enhancements || []).map(enhancement => ({
      ...enhancement,
      eligibleSelectionKeys: (enhancement.eligibleSelectionKeys || []).filter(key => selectableKeys.has(key))
    })).filter(enhancement => enhancement.eligibleSelectionKeys.length > 0)
  }));

  return { units: selectableUnits, armies: reconciledArmies, excludedUnits };
}

function normalizeUnitName(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function readManualArmyRules(filePath) {
  if (!filePath) return { rules: [], source: null, issues: [] };
  if (!fs.existsSync(filePath)) {
    return {
      rules: [],
      source: null,
      issues: [{
        code: "manual-army-rules-missing",
        severity: "error",
        message: `Configured manual Army Rules source is missing: ${filePath}`,
        filePath
      }]
    };
  }
  try {
    const document = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return {
      rules: Array.isArray(document?.rules) ? document.rules : [],
      source: {
        kind: document?.kind || "manual-army-rules",
        name: document?.name || "Manual Army Rules",
        nrversion: document?.nrversion || null,
        lastUpdated: document?.lastUpdated || null,
        filePath
      },
      issues: []
    };
  } catch (error) {
    return {
      rules: [],
      source: null,
      issues: [{
        code: "manual-army-rules-invalid",
        severity: "error",
        message: `Configured manual Army Rules source could not be parsed: ${filePath}`,
        filePath,
        cause: error.message
      }]
    };
  }
}

function applyManualArmyRules(armies, manualRules) {
  if (!manualRules?.rules?.length) return armies;
  const byFaction = new Map();
  for (const rule of manualRules.rules) {
    if (!rule?.faction || !rule?.name) continue;
    if (!byFaction.has(rule.faction)) byFaction.set(rule.faction, []);
    byFaction.get(rule.faction).push(rule);
  }

  return armies.map(army => {
    const replacements = byFaction.get(army.faction) || [];
    if (!replacements.length) return army;
    const armyRules = [...(army.armyRules || [])];
    for (const replacement of replacements) {
      const index = armyRules.findIndex(rule => sameRuleName(rule.name, replacement.name));
      const rule = {
        id: index >= 0 ? armyRules[index].id : null,
        name: replacement.name,
        description: replacement.description || "",
        source: manualRules.source
      };
      if (index >= 0) armyRules[index] = { ...armyRules[index], ...rule };
      else armyRules.push(rule);
    }
    return {
      ...army,
      armyRules,
      armyRuleSource: manualRules.source
    };
  });
}

function sameRuleName(left, right) {
  return String(left || "").trim().toLowerCase() === String(right || "").trim().toLowerCase();
}

function applyManualLoadoutCorrections(definitions) {
  return definitions.map(original => {
    const definition = correctCrisisModelProfiles(original);
    if (definition.rulesetId === "wh40k-11e-vflam" && definition.name === "Corsair Voidscarred") {
      return fixCorsairVoidscarredLoadout(definition);
    }
    if (definition.rulesetId === "wh40k-11e-vflam" && ["Skitarii Rangers", "Skitarii Vanguard"].includes(definition.name)) {
      return fixSkitariiInfantryLoadout(definition);
    }

    if (definition.rulesetId === "wh40k-11e-vflam" && definition.faction.startsWith("Imperium - Adeptus Astartes") && definition.name === "Chaplain with Jump Pack") {
      return fixChaplainJumpPackRulesUpdate(definition);
    }

    if (definition.rulesetId === "wh40k-11e-vflam" && definition.faction.startsWith("Imperium - Adeptus Astartes") && definition.name === "Vanguard Veteran Squad with Jump Packs") {
      return fixVanguardVeteransRulesUpdate(definition);
    }

    if (
      definition.rulesetId === "wh40k-11e-vflam"
      && definition.faction === "Xenos - Leagues of Votann"
      && definition.name === "Einhyr Hearthguard"
    ) {
      return fixEinhyrHearthguardLoadout(definition);
    }

    if (
      definition.rulesetId === "wh40k-11e-vflam"
      && definition.faction === "Chaos - World Eaters"
      && definition.name === "Khorne Berzerkers"
    ) {
      return fixKhorneBerzerkersLoadout(definition);
    }

    if (
      definition.rulesetId === "wh40k-11e-vflam"
      && definition.faction.startsWith("Chaos - ")
      && /^Chaos Terminators?(?: Squad)?$/i.test(definition.name)
    ) {
      return fixChaosTerminatorPowerFistLoadout(definition);
    }

    if (
      definition.rulesetId === "wh40k-11e-vflam"
      && definition.faction === "Xenos - Orks"
      && definition.name === "Boyz"
    ) {
      return fixOrkBoyzRulesUpdate(definition);
    }

    if (
      definition.rulesetId === "wh40k-11e-vflam"
      && definition.faction === "Imperium - Adeptus Astartes - Black Templars"
      && definition.name === "Sword Brethren Squad"
    ) {
      return fixSwordBrethrenLoadout(definition);
    }

    if (
      definition.rulesetId !== "wh40k-11e-vflam"
      || definition.faction !== "Imperium - Adeptus Astartes - Blood Angels"
      || definition.name !== "Death Company Marines with Jump Packs"
    ) {
      return definition;
    }

    const unit = clone(definition);
    const profiles = profilesByOptionName(unit.selectionTree);
    const alternate = findNodeByName(unit.selectionTree, "Death Company Marine w/ alternate weapons");
    if (!alternate) return unit;

    alternate.defaultEquipment = ["Astartes Chainsword", "Heavy Bolt Pistol"];
    alternate.profiles = [
      ...profilesFor(profiles, "astartes chainsword"),
      ...profilesFor(profiles, "heavy bolt pistol")
    ];
    alternate.children = [
      manualGroup("dcjp-plasma-pistol", "Plasma pistol", [
        manualOption("dcjp-plasma-pistol-option", "Plasma pistol", {
          profiles: profilesFor(profiles, "plasma pistol"),
          replaceProfiles: profilesFor(profiles, "heavy bolt pistol"),
          replacesEquipment: ["Heavy Bolt Pistol"]
        })
      ]),
      manualGroup("dcjp-eviscerator", "Eviscerator", [
        manualOption("dcjp-eviscerator-option", "Eviscerator", {
          profiles: profilesFor(profiles, "eviscerator"),
          replaceProfiles: profilesFor(profiles, "astartes chainsword"),
          replacesEquipment: ["Astartes Chainsword"]
        })
      ]),
      manualGroup("dcjp-power-fist-power-weapon", "Power fist or power weapon", [
        manualOption("dcjp-power-fist", "Power fist", {
          profiles: profilesFor(profiles, "power fist"),
          replaceProfiles: profilesFor(profiles, "astartes chainsword"),
          replacesEquipment: ["Astartes Chainsword"]
        }),
        manualOption("dcjp-power-weapon", "Power weapon", {
          profiles: profilesFor(profiles, "power weapon"),
          replaceProfiles: profilesFor(profiles, "astartes chainsword"),
          replacesEquipment: ["Astartes Chainsword"]
        })
      ], { maximum: 1, dynamicEvery: 0 }),
      manualGroup("dcjp-paired-alternate-weapons", "Paired pistol and melee weapon", [
        pairedManualOption("dcjp-hand-flamer-chainsword", "1 hand flamer and 1 Astartes chainsword", profiles, "hand flamer", "astartes chainsword"),
        pairedManualOption("dcjp-hand-flamer-power-fist", "1 hand flamer and 1 power fist", profiles, "hand flamer", "power fist"),
        pairedManualOption("dcjp-hand-flamer-power-weapon", "1 hand flamer and 1 power weapon", profiles, "hand flamer", "power weapon"),
        pairedManualOption("dcjp-heavy-bolt-pistol-power-fist", "1 heavy bolt pistol and 1 power fist", profiles, "heavy bolt pistol", "power fist"),
        pairedManualOption("dcjp-heavy-bolt-pistol-power-weapon", "1 heavy bolt pistol and 1 power weapon", profiles, "heavy bolt pistol", "power weapon"),
        pairedManualOption("dcjp-inferno-pistol-chainsword", "1 inferno pistol and 1 Astartes chainsword", profiles, "inferno pistol", "astartes chainsword"),
        pairedManualOption("dcjp-inferno-pistol-power-fist", "1 inferno pistol and 1 power fist", profiles, "inferno pistol", "power fist"),
        pairedManualOption("dcjp-inferno-pistol-power-weapon", "1 inferno pistol and 1 power weapon", profiles, "inferno pistol", "power weapon"),
        pairedManualOption("dcjp-plasma-pistol-chainsword", "1 plasma pistol and 1 Astartes chainsword", profiles, "plasma pistol", "astartes chainsword"),
        pairedManualOption("dcjp-plasma-pistol-power-fist", "1 plasma pistol and 1 power fist", profiles, "plasma pistol", "power fist"),
        pairedManualOption("dcjp-plasma-pistol-power-weapon", "1 plasma pistol and 1 power weapon", profiles, "plasma pistol", "power weapon")
      ])
    ];

    return unit;
  });
}

function fixCorsairVoidscarredLoadout(definition) {
  const unit = clone(definition);
  const pool = unit.selectionTree.children.find(node => node.name === "4 -9 Voidscarred");
  if (!pool) return definition;
  // Four regular Corsairs are mandatory, independently of the three specialists.
  pool.name = "Corsair Voidscarred and specialists (maximum 9)";
  pool.constraints.push({ id: "local-voidscarred-pool-min", type: "min", field: "selections", scope: "parent", value: 4 });
  unit.compositionConstraints = unit.compositionConstraints.map(group => group.id === pool.definitionId
    ? { ...group, name: pool.name, min: 4, max: 9 } : group);
  for (const model of pool.children.filter(node => ["Shade Runner", "Soul Weaver", "Way Seeker"].includes(node.name))) {
    model.replacesModelPoolId = pool.children.find(node => node.name === "Voidscarred").id;
    // Retain node identities for saved lists, but remove the obsolete fallback weapon.
    const fallback = model.children.find(node => normalizeName(node.name) === "close combat weapon");
    if (fallback) {
      fallback.constraints = ["min", "max"].map(type => ({ id: "local-" + fallback.definitionId + "-" + type, type, field: "selections", scope: "parent", value: 0 }));
      fallback.modifiers = [];
      fallback.hidden = true;
    }
  }
  return unit;
}

function fixChaosTerminatorPowerFistLoadout(definition) {
  const unit = clone(definition);
  // Every model may replace its bolter with a combi-weapon. Retain each
  // model's mandatory one-weapon constraints, but remove the retired squad cap.
  function visit(node) {
    if (!node) return;
    if (node.name === "Combi-weapon") {
      node.constraints = (node.constraints || []).filter(c => c.id !== "d995-46ca-b85a-764");
      node.modifiers = (node.modifiers || []).filter(m => m.field !== "d995-46ca-b85a-764");
    }
    for (const child of node.children || []) visit(child);
  }
  visit(unit.selectionTree);
  return unit;
}

function fixSkitariiInfantryLoadout(definition) {
  const unit = clone(definition);
  const isVanguard = unit.name === "Skitarii Vanguard";
  const bearerName = isVanguard ? "Skitarii Vanguard" : "Skitarii Ranger";
  const options = findNodeByName(unit.selectionTree, unit.name + " Options");
  const rifle = findNodeByName(unit.selectionTree, bearerName + " w/ " + (isVanguard ? "radium carbine" : "galvanic rifle"));
  if (!options || !rifle) return definition;

  // Specialist bearers replace ordinary troopers in the same nine-model pool.
  // Preserve node IDs so saved rosters retain their weapon selections.
  unit.selectionTree.children = unit.selectionTree.children.filter(node => node.id !== rifle.id);
  options.children.unshift(rifle);
  options.defaultSelectionId = rifle.definitionId;
  options.fixedModelPoolSize = 9;
  options.constraints = ["min", "max"].map(type => ({
    id: "local-skitarii-" + (isVanguard ? "vanguard-" : "rangers-") + type,
    type, field: "selections", scope: "parent", value: 9
  }));
  rifle.constraints = rifle.constraints.map(constraint =>
    constraint.field === "selections" && constraint.type === "min"
      ? { ...constraint, value: 0 } : constraint);
  rifle.modifiers = [];
  unit.composition = unit.composition.map(item => item.id === rifle.definitionId
    ? { ...item, min: 0, max: 9, defaultCount: 9 } : item);
  unit.compositionConstraints = [{
    id: options.definitionId,
    name: options.name,
    min: 9, max: 9,
    selectionIds: unit.composition.filter(item => item.name !== bearerName + " Alpha").map(item => item.id)
  }];
  return unit;
}

function fixOrkBoyzRulesUpdate(definition) {
  const unit = clone(definition);
  const boy = (unit.composition || []).find(item => normalizeName(item.name) === "boy");
  const nob = (unit.composition || []).find(item => normalizeName(item.name) === "nob");
  if (boy && nob) {
    unit.composition = (unit.composition || []).map(item => {
      if (item.id === boy.id) return { ...item, min: 9, max: 18, defaultCount: 9 };
      if (item.id === nob.id) return { ...item, min: 1, max: 2, defaultCount: 1 };
      return item;
    });
    const nobNode = findNodesByName(unit.selectionTree, "Nob").find(item => item.kind === "model");
    const nobMaximum = (nobNode?.constraints || []).find(item =>
      item.field === "selections" && item.type === "max"
    );
    if (nobNode && nobMaximum) {
      nobMaximum.value = 1;
      nobMaximum.raw = { ...(nobMaximum.raw || {}), value: 1 };
      nobNode.modifiers = [
        ...(nobNode.modifiers || []).filter(item => item.field !== nobMaximum.id),
        {
          type: "set",
          field: nobMaximum.id,
          value: 2,
          conditions: [{
            childId: "model",
            field: "selections",
            includeChildSelections: true,
            scope: "unit",
            type: "atLeast",
            value: 20
          }],
          conditionGroups: [],
          repeats: [],
          raw: { source: "Faction Pack - Orks v1.1, Boyz unit composition" }
        }
      ];
    }
  }
  const profiles = profilesByOptionName(unit.selectionTree);
  const bossWargear = findNodeByName(unit.selectionTree, "Big Choppa and Slugga");
  if (bossWargear) {
    bossWargear.name = "Boss Nob wargear";
    const bigChoppa = profilesFor(profiles, "big choppa")[0];
    const rangedTypeId = profilesFor(profiles, "slugga")[0]?.typeId || "f77d-b953-8fa4-b762";
    const addedOptions = [
      manualOption("mfm-boyz-big-choppa-kustom-shoota", "Big choppa and kustom shoota", [
        bigChoppa,
        manualWeaponProfile("mfm-boyz-kustom-shoota", "Kustom shoota", rangedTypeId, {
          Range: '18"', A: "4", BS: "5+", S: "4", AP: "0", D: "1", Keywords: "Rapid Fire 2"
        })
      ]),
      manualOption("mfm-boyz-big-choppa-kombi-weapons", "Big choppa, kombi-rokkit and kombi-shoota", [
        bigChoppa,
        manualWeaponProfile("mfm-boyz-kombi-rokkit", "Kombi-rokkit", rangedTypeId, {
          Range: '24"', A: "1", BS: "5+", S: "10", AP: "-2", D: "3", Keywords: "-"
        }),
        manualWeaponProfile("mfm-boyz-kombi-shoota", "Kombi-shoota", rangedTypeId, {
          Range: '24"', A: "2", BS: "5+", S: "4", AP: "0", D: "1", Keywords: "-"
        })
      ])
    ];
    for (const option of addedOptions) {
      if (!(bossWargear.children || []).some(item => item.id === option.id)) bossWargear.children.push(option);
    }
  }
  unit.rosterRules = {
    ...(unit.rosterRules || {}),
    allowsMultipleLeadersAsBodyguard: false
  };
  return unit;
}

function fixOrkGretchinRulesUpdate(definition) {
  const unit = clone(definition);
  const gretchin = (unit.composition || []).find(item => normalizeName(item.name) === "gretchin");
  const runtherd = (unit.composition || []).find(item => normalizeName(item.name) === "runtherd");
  if (gretchin && runtherd) {
    const compositionGroup = findNodeByName(unit.selectionTree, "Unit Composition");
    const tenWithRuntherd = (compositionGroup?.children || []).find(item => normalizeName(item.name) === "1 runtherd and 10 gretchin");
    const twentyWithRuntherds = (compositionGroup?.children || []).find(item => normalizeName(item.name) === "2 runtherds and 20 gretchin");
    if (tenWithRuntherd && twentyWithRuntherds) {
      const twentyGretchin = (twentyWithRuntherds.children || []).find(item => normalizeName(item.name) === "gretchin");
      if (twentyGretchin) twentyGretchin.definitionId = gretchin.id;
      compositionGroup.children = [
        cloneCompositionChoice(tenWithRuntherd, "mfm-gretchin-10", "10 Gretchin", "runtherd"),
        tenWithRuntherd,
        cloneCompositionChoice(twentyWithRuntherds, "mfm-gretchin-20", "20 Gretchin", "runtherd"),
        cloneCompositionChoiceWithModelCount(twentyWithRuntherds, "mfm-gretchin-21", "1 Runtherd and 20 Gretchin", "runtherd", 1),
        twentyWithRuntherds
      ];
    }
    unit.composition = [
      { ...gretchin, min: 10, max: 20, defaultCount: 10 },
      { ...runtherd, min: 0, max: 2, defaultCount: 0 }
    ];
    unit.allowedCompositions = [
      [{ id: gretchin.id, count: 10 }, { id: runtherd.id, count: 0 }],
      [{ id: gretchin.id, count: 10 }, { id: runtherd.id, count: 1 }],
      [{ id: gretchin.id, count: 20 }, { id: runtherd.id, count: 0 }],
      [{ id: gretchin.id, count: 20 }, { id: runtherd.id, count: 1 }],
      [{ id: gretchin.id, count: 20 }, { id: runtherd.id, count: 2 }]
    ];
    unit.unitSizePresets = [
      { size: 10, label: "10 Gretchin" },
      { size: 11, label: "1 Runtherd + 10 Gretchin" },
      { size: 20, label: "20 Gretchin" },
      { size: 21, label: "1 Runtherd + 20 Gretchin" },
      { size: 22, label: "2 Runtherds + 20 Gretchin" }
    ];
  }
  return unit;
}

function cloneCompositionChoice(choice, id, name, omittedModelName) {
  const copy = clone(choice);
  const oldRootId = copy.id;
  copy.id = id;
  copy.sourceId = id;
  copy.definitionId = id;
  copy.name = name;
  copy.children = (copy.children || []).filter(item => normalizeName(item.name) !== normalizeName(omittedModelName));
  rewriteNodeIds(copy, oldRootId, id);
  return copy;
}

function cloneCompositionChoiceWithModelCount(choice, id, name, modelName, count) {
  const copy = cloneCompositionChoice(choice, id, name, "");
  const model = (copy.children || []).find(item => normalizeName(item.name) === normalizeName(modelName));
  for (const constraint of model?.constraints || []) {
    if (["min", "max"].includes(constraint.type)) constraint.value = count;
  }
  return copy;
}

function rewriteNodeIds(node, oldPrefix, newPrefix) {
  if (!node) return;
  if (typeof node.id === "string") node.id = node.id.replace(oldPrefix, newPrefix);
  for (const child of node.children || []) rewriteNodeIds(child, oldPrefix, newPrefix);
}

function fixOrkWarbossRulesUpdate(definition) {
  const unit = clone(definition);
  const profiles = profilesByOptionName(unit.selectionTree);
  const wargear = findNodeByName(unit.selectionTree, "Wargear");
  if (!wargear || (wargear.children || []).some(item => item.id === "rules-update-warboss-kustom-kit")) return unit;
  const rangedTypeId = profilesFor(profiles, "kombi-weapon")[0]?.typeId || "f77d-b953-8fa4-b762";
  const meleeTypeId = profilesFor(profiles, "big choppa")[0]?.typeId || "cc42-6422-7180-e5f2";
  wargear.children.push(manualOption("rules-update-warboss-kustom-kit", "Kustom choppa and kustom shoota", {
    profiles: [
      manualWeaponProfile("rules-update-warboss-kustom-shoota-profile", "Kustom shoota", rangedTypeId, { Range: '18"', A: "4", BS: "5+", S: "4", AP: "0", D: "1", Keywords: "Rapid Fire 2" }),
      manualWeaponProfile("rules-update-warboss-kustom-choppa-profile", "Kustom choppa", meleeTypeId, { Range: "Melee", A: "6", WS: "2+", S: "8", AP: "-2", D: "2", Keywords: "Cleave 1" })
    ],
    replaceProfiles: [
      ...profilesFor(profiles, "kombi-weapon"), ...profilesFor(profiles, "twin slugga"), ...profilesFor(profiles, "big choppa")
    ],
    replacesEquipment: ["Kombi-weapon", "Twin slugga", "Big choppa"]
  }));
  return unit;
}

function fixChaplainJumpPackRulesUpdate(definition) {
  const unit = clone(definition);
  const weapon = findNodeByName(unit.selectionTree, "Weapon");
  if (!weapon || (weapon.children || []).some(item => item.id === "rules-update-absolvor-bolt-pistol")) return unit;
  const profiles = profilesByOptionName(unit.selectionTree);
  const rangedTypeId = profilesFor(profiles, "bolt pistol")[0]?.typeId || "f77d-b953-8fa4-b762";
  weapon.children.push(manualOption("rules-update-absolvor-bolt-pistol", "Absolvor bolt pistol", {
    profiles: [manualWeaponProfile("rules-update-absolvor-profile", "Absolvor bolt pistol", rangedTypeId, { Range: '18"', A: "1", BS: "3+", S: "5", AP: "-1", D: "2", Keywords: "Close-quarters" })]
  }));
  return unit;
}

function fixVanguardVeteransRulesUpdate(definition) {
  const unit = clone(definition);
  const profiles = profilesByOptionName(unit.selectionTree);
  const rangedTypeId = profilesFor(profiles, "bolt pistol")[0]?.typeId || "f77d-b953-8fa4-b762";
  const meleeTypeId = profilesFor(profiles, "vanguard veteran weapon")[0]?.typeId || "cc42-6422-7180-e5f2";
  const veteranGroup = findNodesByName(unit.selectionTree, "Vanguard Veterans with Jump Packs")
    .find(node => node.kind === "group");
  const veteran = findNodesByName(unit.selectionTree, "Vanguard Veterans with Jump Packs")
    .find(node => node.kind === "model");
  const sergeant = findNodesByName(unit.selectionTree, "Vanguard Veteran Sergeant with Jump Pack")
    .find(node => node.kind === "model");
  if (!veteranGroup || !veteran || !sergeant) return unit;

  const alternateId = "rules-update-vanguard-power-weapon-veteran";
  const alternateName = "Veteran: heavy bolt pistol + master-crafted power weapon";
  veteranGroup.defaultSelectionId = veteran.id;
  unit.composition = (unit.composition || []).map(item => item.id === veteran.definitionId
    ? { ...item, min: 0, defaultCount: 4 }
    : item);
  veteran.constraints = (veteran.constraints || []).map(constraint =>
    constraint.field === "selections" && constraint.type === "min" && constraint.scope === "parent"
      ? { ...constraint, value: 0, raw: { ...constraint.raw, value: 0 } }
      : constraint
  );
  if (!(veteranGroup.children || []).some(item => item.id === alternateId)) {
    const alternateVeteran = {
      id: alternateId,
      sourceId: alternateId,
      definitionId: alternateId,
      targetId: null,
      name: alternateName,
      kind: "model",
      collective: false,
      hidden: false,
      forceVisible: false,
      defaultSelectionId: null,
      constraints: [manualSelectionConstraint(`${alternateId}-max`, "max", "parent", 9)],
      modifiers: [],
      profiles: [
        ...(veteran.profiles || []).filter(profile => profile.typeName === "Unit").map(clone),
        manualWeaponProfile(`${alternateId}-pistol`, "Heavy bolt pistol", rangedTypeId, { Range: '18"', A: "1", BS: "3+", S: "4", AP: "-1", D: "1", Keywords: "Close-quarters" }),
        manualWeaponProfile(`${alternateId}-weapon`, "Master-crafted power weapon", meleeTypeId, { Range: "Melee", A: "3", WS: "3+", S: "5", AP: "-2", D: "2", Keywords: "-" })
      ],
      rules: [],
      children: [],
      defaultEquipment: ["Heavy bolt pistol", "Master-crafted power weapon"]
    };
    const veteranIndex = veteranGroup.children.indexOf(veteran);
    veteranGroup.children.splice(veteranIndex + 1, 0, alternateVeteran);
    unit.composition.push({
      id: alternateId,
      name: alternateName,
      min: 0,
      max: 9,
      defaultCount: 0,
      points: 0,
      source: "manual-alternate-model"
    });
    unit.compositionConstraints = (unit.compositionConstraints || []).map(constraint =>
      constraint.id === veteranGroup.definitionId
        ? { ...constraint, selectionIds: [...new Set([...(constraint.selectionIds || []), alternateId])] }
        : constraint
    );
  }

  const sergeantOptionId = "rules-update-vanguard-kit-vanguard-veteran-sergeant-with-jump-pack";
  const sergeantPistolGroup = (sergeant.children || []).find(item =>
    item.kind === "group" && normalizeName(item.name) === "pistol option"
  );
  if (sergeantPistolGroup && !(sergeantPistolGroup.children || []).some(item => item.id === sergeantOptionId)) {
    const option = manualOption(sergeantOptionId, "Heavy bolt pistol + master-crafted power weapon", {
      profiles: [
        manualWeaponProfile(`${alternateId}-pistol`, "Heavy bolt pistol", rangedTypeId, { Range: '18"', A: "1", BS: "3+", S: "4", AP: "-1", D: "1", Keywords: "Close-quarters" }),
        manualWeaponProfile(`${alternateId}-weapon`, "Master-crafted power weapon", meleeTypeId, { Range: "Melee", A: "3", WS: "3+", S: "5", AP: "-2", D: "2", Keywords: "-" })
      ],
      replaceProfiles: [...profilesFor(profiles, "bolt pistol"), ...profilesFor(profiles, "vanguard veteran weapon")],
      replacesEquipment: ["Bolt pistol", "Vanguard Veteran Weapon"]
    });
    option.constraints = [manualSelectionConstraint(`${sergeantOptionId}-max`, "max", "parent", 1)];
    sergeantPistolGroup.children.push(option);
  }
  return unit;
}

function fixEinhyrHearthguardLoadout(definition) {
  const unit = clone(definition);
  for (const group of findNodesByName(unit.selectionTree, "Ranged weapon")) {
    const etaCarn = (group.children || []).find(child => normalizeName(child.name) === "etacarn plasma gun");
    const volkanite = (group.children || []).find(child => normalizeName(child.name) === "volkanite disintegrator");
    if (!etaCarn || !volkanite) continue;

    group.defaultSelectionId = etaCarn.id;
    group.constraints = [
      manualSelectionConstraint("einhyr-hesyr-ranged-min", "min", "parent", 1),
      manualSelectionConstraint("einhyr-hesyr-ranged-max", "max", "parent", 1)
    ];
    for (const option of [etaCarn, volkanite]) {
      option.hidden = false;
      option.modifiers = [];
      option.constraints = [manualSelectionConstraint(`${option.sourceId || option.id}-max`, "max", "parent", 1)];
    }
  }
  return unit;
}

function fixKhorneBerzerkersLoadout(definition) {
  const unit = clone(definition);
  unit.unitSizePresets = [
    { size: 10, label: "10 models" },
    { size: 20, label: "20 models" }
  ];
  return unit;
}

function fixSwordBrethrenLoadout(definition) {
  const unit = clone(definition);
  unit.composition = (unit.composition || []).map(item => normalizeName(item.name) === "sword brother"
    ? { ...item, min: 5, defaultCount: 5 }
    : item);
  unit.compositionConstraints = (unit.compositionConstraints || []).map(item => normalizeName(item.name) === "sword brethren"
    ? { ...item, min: 5 }
    : item);

  for (const node of [
    ...findNodesByName(unit.selectionTree, "Sword Brethren"),
    ...findNodesByName(unit.selectionTree, "Sword Brother")
  ]) {
    node.constraints = (node.constraints || []).map(constraint =>
      constraint.field === "selections" && constraint.type === "min" && constraint.scope === "parent"
        ? { ...constraint, value: 5, raw: { ...constraint.raw, value: 5 } }
        : constraint
    );
  }

  const swordBrother = findNodeByName(unit.selectionTree, "Sword Brother");
  if (swordBrother) {
    swordBrother.modifiers = (swordBrother.modifiers || []).map(modifier =>
      modifier.type === "set"
      && (swordBrother.constraints || []).some(constraint => constraint.id === modifier.field && constraint.type === "min")
        ? { ...modifier, value: 4, raw: { ...modifier.raw, value: 4 } }
        : modifier
    );
  }
  return unit;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeName(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function findNodeByName(node, name) {
  if (!node) return null;
  if (normalizeName(node.name) === normalizeName(name)) return node;
  for (const child of node.children || []) {
    const found = findNodeByName(child, name);
    if (found) return found;
  }
  return null;
}

function findNodesByName(node, name, matches = []) {
  if (!node) return matches;
  if (normalizeName(node.name) === normalizeName(name)) matches.push(node);
  for (const child of node.children || []) findNodesByName(child, name, matches);
  return matches;
}

function profilesByOptionName(node, map = new Map()) {
  if (!node) return map;
  if (!["unit", "group", "model"].includes(node.kind) && node.profiles?.length) {
    const key = normalizeName(node.name);
    if (!map.has(key)) map.set(key, node.profiles.map(clone));
  }
  for (const child of node.children || []) profilesByOptionName(child, map);
  return map;
}

function profilesFor(map, name) {
  const key = normalizeName(name);
  const aliases = { "astartes chainsword": "chainsword" };
  return (map.get(key) || map.get(aliases[key]) || []).map(clone);
}

function pairedManualOption(id, name, profileMap, pistol, melee) {
  const replacesEquipment = [];
  const replaceProfiles = [];
  const profiles = [];
  if (normalizeName(pistol) !== "heavy bolt pistol") {
    profiles.push(...profilesFor(profileMap, pistol));
    replaceProfiles.push(...profilesFor(profileMap, "heavy bolt pistol"));
    replacesEquipment.push("Heavy Bolt Pistol");
  }
  if (normalizeName(melee) !== "astartes chainsword") {
    profiles.push(...profilesFor(profileMap, melee));
    replaceProfiles.push(...profilesFor(profileMap, "astartes chainsword"));
    replacesEquipment.push("Astartes Chainsword");
  }
  return manualOption(id, name, { profiles, replaceProfiles, replacesEquipment });
}

function manualGroup(id, name, children, options = {}) {
  const constraintId = `${id}-max`;
  const dynamicEvery = options.dynamicEvery ?? 5;
  const maximum = options.maximum ?? 0;
  return {
    id,
    sourceId: id,
    definitionId: id,
    targetId: null,
    name,
    kind: "group",
    collective: false,
    hidden: false,
    forceVisible: false,
    defaultSelectionId: null,
    constraints: [{
      ...manualSelectionConstraint(constraintId, "max", "unit", maximum)
    }],
    modifiers: dynamicEvery ? [{
      type: "increment",
      field: constraintId,
      value: 1,
      conditions: [],
      conditionGroups: [],
      repeats: [{
        value: 5,
        repeats: 1,
        field: "selections",
        scope: "self",
        childId: "model",
        roundUp: false,
        includeChildSelections: true
      }],
      raw: { source: "manual-11e-wargear-options" }
    }] : [],
    profiles: [],
    rules: [],
    children
  };
}

function manualSelectionConstraint(id, type, scope, value) {
  return {
    id,
    type,
    field: "selections",
    scope,
    value,
    childId: null,
    includeChildSelections: false,
    includeChildForces: false,
    raw: { source: "manual-11e-wargear-options" }
  };
}

function manualOption(id, name, options = {}) {
  const profiles = Array.isArray(options)
    ? options.map(clone)
    : [
      ...(options.profiles || []).map(clone),
      ...(options.replaceProfiles || []).map(profile => ({ ...clone(profile), countMultiplier: -1 }))
    ];
  return {
    id,
    sourceId: id,
    definitionId: id,
    targetId: null,
    name,
    kind: "upgrade",
    collective: false,
    hidden: false,
    forceVisible: false,
    defaultSelectionId: null,
    constraints: [],
    modifiers: [],
    profiles,
    rules: [],
    children: [],
    replacesEquipment: Array.isArray(options) ? [] : [...(options.replacesEquipment || [])]
  };
}

function manualWeaponProfile(id, name, typeId, characteristics) {
  return {
    id,
    name,
    typeId,
    typeName: characteristics?.Range === "Melee" ? "Melee Weapons" : "Ranged Weapons",
    characteristics: { ...characteristics },
    linked: false,
    source: "Faction Pack - Orks v1.1, page 25"
  };
}
