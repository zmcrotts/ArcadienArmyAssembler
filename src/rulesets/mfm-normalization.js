"use strict";

const ENHANCEMENT_ALIASES = new Map(Object.entries({
  "autoclavic denounciation": "autoclavic denunciation",
  "assassin s eye": "assassins eye",
  "biomorph adaption": "biomorph adaptation",
  "delvwerke navigator": "delvewerke navigator",
  "diabolic servant": "diabolic savant",
  "farstryder node": "farstrydr node",
  "herald of the sacred slaughter": "herald of sacred slaughter",
  "incandeum": "incandaeum",
  "instinctive defence": "instinctive defense",
  "intra neural biotech": "introneural biotech",
  "master of the machine war": "master of machine war",
  "micromelta round": "micromelta rounds",
  "naturalised camoflage": "naturalised camouflage",
  "sharp eyes light fingers": "sharp eyes",
  "slaugterthirst": "slaughterthirst",
  "spy skull datalink": "spy skull data link",
  "stormseers wisdom": "stormseer",
  "stormseer s wisdom": "stormseer",
  "the thief of secrets": "thief of secrets",
  "the tome of ectoclades": "tome of ectoclades",
  "sublime presence": "sublime prescience",
  "synaptic synergy": "synaptic strategy",
  "tl 4o9": "tl 409"
}));

const DETACHMENT_ALIASES = new Map(Object.entries({
  "alien hunters ordo xenos": "ordo xenos alien hunters",
  "brood brothers auxilia": "brood brother auxilia",
  "daemon hunters ordo malleus": "ordo malleus daemon hunters",
  "haloscreed battle clade": "haloscreed battleclade",
  "luminen auto choir": "luminen autochoir",
  "purgation force ordo hereticus": "ordo hereticus purgation force"
}));

function normalizeMfmName(value) {
  return String(value || "")
    .replace(/[øØ]/g, "o")
    .replace(/[æÆ]/g, "ae")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\barmour\b/g, "armor")
    .trim();
}

function canonicalUnitName(value) {
  const normalized = normalizeMfmName(value).replace(/ legends$/, "");
  const aliases = {
    "eradicator squad with melta rifles": "eradicator squad",
    "sicaran": "sicaran battle tank",
    "tarantula air defence battery": "tarantula air defense battery",
    "invader atvs": "invader atv",
    "marneus calgar in armor of antilochus": "marneus calgar",
    "chaos reaver titan": "reaver titan",
    "chaos warbringer nemesis titan": "warbringer nemesis titan",
    "chaos warhound titan": "warhound titan",
    "chaos warlord titan": "warlord titan",
    "myphitic blight haulers": "myphitic blight hauler",
    "vyper": "vypers"
  };
  return aliases[normalized] || normalized;
}

function canonicalEnhancementName(value) {
  const normalized = normalizeMfmName(value)
    .replace(/\bone per army\b/g, "")
    .replace(/(?:\s+(?:upgrade|aura|psychic))+$/, "")
    .trim();
  return ENHANCEMENT_ALIASES.get(normalized) || normalized;
}

function canonicalDetachmentName(value) {
  const normalized = normalizeMfmName(value);
  return DETACHMENT_ALIASES.get(normalized) || normalized;
}

module.exports = { canonicalUnitName, canonicalDetachmentName, canonicalEnhancementName, normalizeMfmName };
