"use strict";

(function exposeCatalogueSections(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CatalogueSections = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createCatalogueSections() {
  const SECTION_ORDER = [
    "Epic Hero",
    "Character",
    "Battleline",
    "Infantry",
    "Mounted",
    "Beast",
    "Monster",
    "Vehicle",
    "Dedicated Transport",
    "Fortification",
    "Allied Units"
  ];

  function hasCategory(unit, category, effectiveKeywords = []) {
    return [...(unit.definition?.categories || unit.categories || []), ...effectiveKeywords]
      .some(item => item.toLowerCase() === category.toLowerCase());
  }

  function sectionForUnit(unit, effectiveKeywords = []) {
    const roles = unit.definition?.roles || unit.roles || {};
    if (unit.alliedFor) return "Allied Units";
    if (roles.epicHero || hasCategory(unit, "Epic Hero", effectiveKeywords)) return "Epic Hero";
    if (roles.character || hasCategory(unit, "Character", effectiveKeywords)) return "Character";
    if (roles.battleline || hasCategory(unit, "Battleline", effectiveKeywords)) return "Battleline";
    if (roles.dedicatedTransport || hasCategory(unit, "Dedicated Transport", effectiveKeywords)) return "Dedicated Transport";
    if (hasCategory(unit, "Fortification", effectiveKeywords)) return "Fortification";
    return ["Infantry", "Mounted", "Beast", "Monster", "Vehicle"]
      .find(category => hasCategory(unit, category, effectiveKeywords)) || "Infantry";
  }

  function groupUnits(units, keywordsForUnit = () => []) {
    const groups = new Map(SECTION_ORDER.map(section => [section, []]));
    for (const unit of units) groups.get(sectionForUnit(unit, keywordsForUnit(unit))).push(unit);
    for (const group of groups.values()) group.sort((a, b) => a.name.localeCompare(b.name));
    return SECTION_ORDER.map(section => ({ section, units: groups.get(section) }));
  }

  const ADD_UNIT_TAG_ORDER = [
    "Epic Hero", "Character", "Battleline", "Dedicated Transport",
    "Infantry", "Mounted", "Beast", "Swarm", "Vehicle", "Monster",
    "Titanic", "Aircraft", "Walker", "Fly", "Transport", "Psyker", "Synapse"
  ];

  const ADD_UNIT_GROUP_TAGS = [
    "Black Templars", "Blood Angels", "Blood Ravens", "Dark Angels", "Deathwatch",
    "Imperial Fists", "Iron Hands", "Raven Guard", "Salamanders", "Space Wolves",
    "Ultramarines", "White Scars", "Death Company", "Deathwing", "Ravenwing",
    "Black Legion", "Alpha Legion", "Iron Warriors", "Night Lords", "Word Bearers",
    "Death Guard", "Emperor's Children", "Thousand Sons", "World Eaters",
    "Khorne", "Nurgle", "Slaanesh", "Tzeentch", "Chaos Undivided",
    "Daemon", "Damned", "Cults of the Dark Gods", "Shadow Legion",
    "Blood Legions", "Plague Legions", "Legions of Excess", "Scintillating Legions",
    "Kabal", "Wych Cult", "Haemonculus Covens", "Blades for Hire",
    "Asuryani", "Harlequins", "Ynnari", "Anhrathe", "Aspect Warrior", "Wraith Construct", "Exodite",
    "Canoptek", "Destroyer Cult", "Triarch", "Cryptek",
    "Kroot", "Vespid", "Battlesuit",
    "Skitarii", "Cult Mechanicus", "Legio Cybernetica", "Tech-Priest",
    "Beast Snagga", "Speed Freeks", "Grots",
    "Vanguard Invader", "Endless Multitude", "Harvester",
    "Cadian", "Catachan", "Krieg", "Militarum Tempestus", "Regiment", "Squadron", "Platoon",
    "Penitent", "Celestian", "Anathema Psykana", "Officio Assassinorum", "Adeptus Arbites",
    "Ordo Hereticus", "Ordo Malleus", "Ordo Xenos", "Retinue", "Voidfarers",
    "Hernkyn", "Cthonian", "Brôkhyr",
    "Armiger", "War Dog", "Questoris", "Dominus", "Cerastus", "Acastus", "Abhorrent",
    "Phobos", "Gravis", "Tacticus", "Terminator"
  ];

  function addUnitTags(keywords = [], section = "") {
    const aliases = { "epic heroes": "epic hero", "characters": "character",
      "dedicated transports": "dedicated transport", "beasts": "beast",
      "swarms": "swarm", "vehicles": "vehicle", "monsters": "monster",
      "walkers": "walker", "transports": "transport", "psykers": "psyker" };
    const present = new Set(keywords.map(keyword => {
      const key = String(keyword).trim().replace(/\s+/g, " ").toLowerCase().replace(/^faction:\s*/, "");
      return key === "undivided" ? "chaos undivided" : aliases[key] || key;
    }));
    const character = present.has("character") || ["Character", "Epic Hero"].includes(section);
    const unitTypes = ["Infantry", "Mounted", "Beast", "Swarm", "Vehicle", "Monster", "Aircraft", "Walker"];
    return [...ADD_UNIT_TAG_ORDER, ...ADD_UNIT_GROUP_TAGS].filter(tag => present.has(tag.toLowerCase())
      && tag !== "Character" && tag !== section
      && (character || !unitTypes.includes(tag)));
  }

  return { SECTION_ORDER, sectionForUnit, groupUnits, addUnitTags };
});
