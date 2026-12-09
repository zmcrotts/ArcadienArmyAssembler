"use strict";
const fs = require("node:fs");
const { explicitLimiter, limiterMatchesUnit } = require("./enhancement-eligibility");
const { normalizeMfmName: norm, canonicalEnhancementName } = require("./mfm-normalization");
function walk(node, visit) { if (!node) return; visit(node); for (const child of node.children || []) walk(child, visit); }
function cleanName(value) { return norm(String(value).replace(/\s*\(Once[^)]*\)/gi, "")).replace(/ (?:aura|psychic)$/, ""); }
function text(value, action) {
  let result = String(value || "");
  if (action.mode === "append") result = `${result}\n\n${action.text}`;
  else if (action.mode === "replace-section") {
    const expression = new RegExp(action.pattern, "gi");
    if (action.optionalSection && !expression.test(result)) return result;
    expression.lastIndex = 0;
    if (!expression.test(result) && !norm(result).includes(norm(action.text))) throw new Error(`Missing section for ${action.names}: ${action.pattern}`);
    expression.lastIndex = 0;
    result = result.replace(expression, () => action.text);
  } else if (action.mode === "replace-text") {
    for (const [from, to] of action.replacements) result = result.split(from).join(to);
  } else result = action.text;
  return result;
}
function patchStratagem(item, action) {
  const result = { ...item };
  const raw = String(item.description || "").replace(/<[^>]*>/g, "").replace(/\*\*/g, "");
  const sections = {};
  const re = /\b(WHEN|TARGET|EFFECT|RESTRICTIONS?):\s*/g;
  const matches = [...raw.matchAll(re)];
  matches.forEach((m, i) => { sections[m[1].replace(/RESTRICTIONS?/, "RESTRICTIONS")] = raw.slice(m.index + m[0].length, matches[i + 1]?.index ?? raw.length).trim(); });
  if (action.sections) {
    for (const [key, value] of Object.entries(action.sections)) sections[key] = value;
    result.description = ["WHEN", "TARGET", "EFFECT", "RESTRICTIONS"].filter(key => sections[key]).map(key => `${key}: ${sections[key]}`).join("\n\n");
    if (sections.WHEN) { result.when = sections.WHEN; result.turn = /opponent/i.test(sections.WHEN) && !/Your opponent.*or the Fight/i.test(sections.WHEN) ? "Opponent's turn" : /Your (?:Shooting|Charge|Movement|Command)/i.test(sections.WHEN) ? "Your turn" : "Either player's turn"; const phases = ["Command", "Movement", "Shooting", "Charge", "Fight"].filter(p => new RegExp(p, "i").test(sections.WHEN)); if (phases.length) result.phase = phases.map(p => p + " phase").join(" or "); }
    if (sections.TARGET) { result.targetText = sections.TARGET; result.target = null; }
    if (/Fight phase/i.test(sections.WHEN || "") && /Shooting phase/i.test(sections.WHEN || "")) result.turn = "Either player's turn";
    if (sections.EFFECT) result.effect = sections.EFFECT;
  } else if (action.mode) { result.description = text(item.description, action); if (item.effect) result.effect = text(item.effect, action); }
  if (action.newName) { result.previousNames = [...new Set([...(item.previousNames || []), item.name])]; result.name = action.newName; }
  if (action.cpCost !== undefined) result.cpCost = String(action.cpCost);
  if (action.legend !== undefined) result.legend = action.legend;
  if (action.target !== undefined) result.target = action.target;
  result.sourceUrl = action.source;
  return result;
}
function applyDecemberDataslate(units, armies, document) {
  if (!document) return { units, armies, summary: { entries: 0, actions: 0, applied: 0 }, issues: [], coverage: [] };
  const nextUnits = structuredClone(units), nextArmies = structuredClone(armies);
  const byUnit = new Map(nextUnits.map(u => [`${u.faction}|${u.selectionKey}`, u]));
  const byArmy = new Map(nextArmies.map(a => [a.faction, a]));
  const issues = [], coverage = [];
  const summary = { entries: document.entries.length, actions: 0, applied: 0, references: 0, unmatched: 0 };
  for (const entry of document.entries) {
    let entryMatches = 0;
    for (const raw of entry.actions || []) {
      const action = { ...raw, source: document.source };
      summary.actions++;
      let matches = 0;
      for (const key of action.unitKeys || []) {
        const unit = byUnit.get(key); if (!unit) continue;
        if (action.kind === "unit-patch") { Object.assign(unit, structuredClone(action.patch)); matches++; continue; }
        if (action.kind === "keywords") {
          unit.keywords = [...new Set([...(unit.keywords || []).filter(k => !(action.remove || []).map(norm).includes(norm(k))), ...(action.add || [])])];
          unit.categories = [...new Set([...(unit.categories || []).filter(k => !(action.remove || []).map(norm).includes(norm(k))), ...(action.add || [])])];
          if ((action.add || []).some(k => norm(k) === "character")) unit.roles.character = true;
          matches++; continue;
        }
        let unitMatches = 0;
        walk(unit.selectionTree, node => {
          if (action.nodeNames && !action.nodeNames.map(cleanName).includes(cleanName(node.name))) return;
          if (action.kind === "model-keywords") {
            node.categories = [...new Set([...(node.categories || []).filter(c => !(action.remove || []).map(norm).includes(norm(typeof c === "string" ? c : c.name))), ...(action.add || [])])];
            node.keywords = [...new Set([...(node.keywords || []).filter(c => !(action.remove || []).map(norm).includes(norm(c))), ...(action.add || [])])];
            node.modelKeywords = [...new Set([...(node.modelKeywords || []).filter(c => !(action.remove || []).map(norm).includes(norm(c))), ...(action.add || [])])];
            for (const p of node.profiles || []) if (p.typeName === "Unit" && p.keywords) p.keywords = p.keywords.filter(k => !(action.remove || []).map(norm).includes(norm(k)));
            unitMatches++; return;
          }
          if (action.kind === "node-patch") { Object.assign(node, structuredClone(action.patch)); unitMatches++; return; }
          if (action.kind === "profile") {
            node.profiles = (node.profiles || []).flatMap(profile => {
              if (action.typeName && profile.typeName !== action.typeName) return [profile];
              if (action.names && !action.names.map(cleanName).includes(cleanName(profile.name))) return [profile];
              unitMatches++;
              if (action.remove) return [];
              const chars = { ...profile.characteristics, ...(action.characteristics || {}) };
              if (action.keywordAdd || action.keywordRemove) {
                const removed = (action.keywordRemove || []).map(norm);
                const keywords = String(chars.Keywords || "").split(/,\s*/).filter(k => k && k !== "-" && !removed.includes(norm(k)));
                chars.Keywords = [...new Map([...keywords, ...(action.keywordAdd || [])].map(k => [norm(k), k])).values()].join(", ");
              }
              return [{ ...profile, ...(action.newName ? { name: action.newName } : {}), characteristics: chars, source: document.source }];
            });
          }
          if (action.kind === "profile" && action.newName) {
            const seen = new Set(); node.profiles = (node.profiles || []).filter(p => { const key = `${p.typeName}|${norm(p.name)}`; if (norm(p.name) !== norm(action.newName)) return true; if (seen.has(key)) return false; seen.add(key); return true; });
          }
          if (action.kind === "ability") {
            const wanted = action.names.map(cleanName);
            node.rules = (node.rules || []).flatMap(rule => {
              if (!wanted.includes(cleanName(rule.name))) return [rule]; unitMatches++;
              return action.remove ? [] : [{ ...rule, name: action.newName || rule.name, description: text(rule.description, action), source: document.source }];
            });
            node.profiles = (node.profiles || []).flatMap(p => {
              if (p.typeName !== "Abilities" && !(action.includeTransport && p.typeName === "Transport")) return [p];
              if (!wanted.includes(cleanName(p.name)) && !(action.includeTransport && p.typeName === "Transport")) return [p]; unitMatches++;
              if (action.remove) return [];
              const field = p.typeName === "Transport" ? "Capacity" : "Description";
              return [{ ...p, name: action.newName || p.name, characteristics: { ...p.characteristics, [field]: text(p.characteristics?.[field], action) }, source: document.source }];
            });
          }
        });
        if (action.kind === "ability" && action.add && !unitMatches) {
          unit.selectionTree.profiles ||= [];
          unit.selectionTree.profiles.push({ id: `${entry.id}-${norm(action.newName || action.names[0]).replace(/ /g, "-")}`, name: action.newName || action.names[0], typeName: "Abilities", characteristics: { Description: action.text }, source: document.source }); unitMatches++;
        }
        if (action.kind === "ability" && action.newName) {
          // Renames keep IDs and remove no-longer-valid duplicate abilities.
          const seen = new Set(); walk(unit.selectionTree, n => { n.profiles = (n.profiles || []).filter(p => { if (p.typeName !== "Abilities" || cleanName(p.name) !== cleanName(action.newName)) return true; if (seen.has(cleanName(p.name))) return false; seen.add(cleanName(p.name)); return true; }); });
        }
        matches += unitMatches;
      }
      for (const faction of action.armies || []) {
        const army = byArmy.get(faction); if (!army) continue;
        if (action.kind === "mission") {
          for (const disposition of army.forceDispositions || []) for (const mission of disposition.missionMap || []) if (norm(mission.name) === norm(action.name)) { mission.errataText = action.text; mission.errataSource = document.source; matches++; }
        }
        if (action.kind === "army-rule") {
          let found = false;
          army.armyRules = (army.armyRules || []).map(rule => { if (!action.names.map(cleanName).includes(cleanName(rule.name))) return rule; found = true; matches++; return { ...rule, description: text(rule.description, action), source: document.source }; });
          if (!found && action.add) { army.armyRules.push({ id: entry.id, name: action.names[0], description: action.text, source: document.source }); matches++; }
        }
        if (action.kind === "reference") { army.armyRules.push({ id: entry.id, name: `${entry.kind === "FAQs" ? "FAQ" : "Errata"}: ${entry.title}`, referenceOnly: true, description: entry.text, source: document.source }); matches++; summary.references++; }
        for (const d of army.detachments || []) {
          if (action.kind === "chapter-restriction" && action.detachmentNames.map(norm).includes(norm(d.name))) { d.chapterRestriction = action.chapter; matches++; }
          if (action.detachment && norm(d.name) !== norm(action.detachment)) continue;
          if (action.kind === "detachment-rule") d.rules = (d.rules || []).map(rule => { if (!action.names.map(cleanName).includes(cleanName(rule.name))) return rule; matches++; return { ...rule, description: text(rule.description, action), ...(action.unitEffects ? { unitEffects: action.unitEffects } : {}), source: document.source }; });
          if (action.kind === "stratagem") d.stratagems = (d.stratagems || []).map(item => { if (!action.names.map(norm).includes(norm(item.name))) return item; matches++; return patchStratagem(item, action); });
        }
        if (action.kind === "enhancement") army.enhancements = (army.enhancements || []).map(e => {
          if (!action.names.map(canonicalEnhancementName).includes(canonicalEnhancementName(e.name))) return e;
          if (action.detachment && !(e.detachmentIds || []).some(id => army.detachments.some(d => d.id === id && norm(d.name) === norm(action.detachment)))) return e;
          matches++;
          const name = action.newName || e.name;
          let profiles = (e.profiles || []).map(p => p.typeName === "Abilities" ? { ...p, name, characteristics: { ...p.characteristics, Description: text(p.characteristics?.Description, action) }, source: document.source } : p);
          if (!profiles.some(p => p.typeName === "Abilities")) profiles.push({ id: `${e.id}-dataslate`, name, typeName: "Abilities", characteristics: { Description: action.text }, source: document.source });
          const result = { ...e, name, profiles, source: document.source, ...(action.unitEffects ? { unitEffects: action.unitEffects } : {}), ...(action.weaponEffects ? { weaponEffects: action.weaponEffects } : {}), ...(action.enhancementKind ? { kind: action.enhancementKind, maxSelections: action.enhancementKind === "upgrade" ? 3 : 1 } : {}), ...(action.newName ? { previousNames: [...new Set([...(e.previousNames || []), e.name])] } : {}) };
          for (const unit of nextUnits.filter(u => u.faction === faction)) walk(unit.selectionTree, node => {
            if (action.names.map(canonicalEnhancementName).includes(canonicalEnhancementName(node.name))) {
              if (action.newName) node.name = action.newName;
              node.profiles = (node.profiles || []).map(p => p.typeName === "Abilities" ? { ...p, name, characteristics: { ...p.characteristics, Description: text(p.characteristics?.Description, action) }, source: document.source } : p);
              node.rules = (node.rules || []).map(r => ({ ...r, description: text(r.description, action), source: document.source }));
            }
          });
          const limiter = explicitLimiter(result);
          if (limiter && !action.rebuildEligibility) result.eligibleSelectionKeys = nextUnits.filter(u => u.faction === faction && !u.roles?.epicHero && !u.rosterRules?.cannotHaveEnhancements && (result.detachmentIds || []).some(id => limiterMatchesUnit(limiter, u, id, army))).map(u => u.selectionKey);
          if (action.rebuildEligibility) result.eligibleSelectionKeys = nextUnits.filter(u => u.faction === faction && (u.keywords || []).some(k => (action.unitKeywords || []).map(norm).includes(norm(k)))).map(u => u.selectionKey);
          return result;
        });
      }
      if (matches) { summary.applied++; entryMatches += matches; }
      else { summary.unmatched++; issues.push({ code: "december-dataslate-unmatched", severity: "error", message: `Could not apply ${entry.id}: ${entry.title}`, entryId: entry.id, action }); }
    }
    coverage.push({ id: entry.id, status: entry.status, actions: (entry.actions || []).length, matches: entryMatches, note: entry.note });
  }
  const core = document.entries.filter(e => e.faction === "Core Rules" && e.status !== "superseded");
  for (const army of nextArmies) army.armyRules.push({ id: "dec2026-core-reference", name: "Core Rules: December 2026 errata and FAQs", referenceOnly: true, description: core.map(e => `${e.title}\n${e.text}`).join("\n\n"), source: document.source });
  return { units: nextUnits, armies: nextArmies, summary, issues, coverage };
}
function readDecemberDataslate(filePath) { return filePath ? JSON.parse(fs.readFileSync(filePath, "utf8")) : null; }
module.exports = { applyDecemberDataslate, readDecemberDataslate, patchStratagem };
