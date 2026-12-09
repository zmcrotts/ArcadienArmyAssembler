"use strict";

(function () {

function getSplitModelPool(unitDefinition, entry) {
  const base = { ...entry }; delete base.split;
  const index = buildTreeIndex(unitDefinition);
  const pool = [];
  for (const model of index.all.filter(n => n.kind === "model" && nodeIsActive(n, base, index, unitDefinition, true))) {
    const count = Number(base.selections[model.id] || 0);
    const slots = Array.from({ length: count }, (_, i) => ({ id: model.id + ":" + i, name: model.name, selections: { [model.id]: 1 } }));
    function distribute(node, targets) {
      const children = (node.children || []).filter(n => n.kind !== "model" && nodeIsActive(n, base, index, unitDefinition, true));
      const exclusive = node.kind === "group" && children.every(n => n.kind !== "group")
        && children.reduce((s, n) => s + Number(base.selections[n.id] || 0), 0) === targets.length;
      let cursor = 0;
      for (const child of children) {
        if (child.kind === "group") { distribute(child, targets); continue; }
        const amount = Number(base.selections[child.id] || 0);
        for (let i = 0; i < amount; i++) {
          if (!targets.length) break;
          const slot = targets[(exclusive ? cursor + i : i) % targets.length];
          slot.selections[child.id] = (slot.selections[child.id] || 0) + 1;
        }
        const chosen = targets.filter(s => s.selections[child.id]);
        if (exclusive) cursor += amount;
        distribute(child, chosen);
      }
    }
    distribute(model, slots);
    for (const slot of slots) {
      const projected = { ...base, selections: { ...base.selections } };
      for (const n of index.all) if (n.kind !== "unit" && n.kind !== "group") projected.selections[n.id] = 0;
      Object.assign(projected.selections, slot.selections);
      const equipment = selectedEquipmentLabels(model, projected, index, unitDefinition);
      slot.equipment = equipment;
      pool.push(slot);
    }
  }
  return pool;
}

function splitFormationEntry(unitDefinition, entry) {
  if (!entry?.split) return entry;
  const pool = getSplitModelPool(unitDefinition, entry);
  const selected = new Set(entry.split.aModels || []);
  const index = buildTreeIndex(unitDefinition);
  const selections = { ...entry.selections };
  for (const n of index.all) {
    if (n.kind === "model" || closestModelAncestor(n, index)) selections[n.id] = 0;
  }
  pool.forEach((slot, i) => {
    if (selected.has(i) !== (entry.split.half === "A")) return;
    for (const [id, count] of Object.entries(slot.selections)) selections[id] = Number(selections[id] || 0) + count;
  });
  const next = { ...entry, selections }; delete next.split;
  return next;
}

function splitFormationErrors(unitDefinition, entry) {
  if (!entry?.split) return [];
  const pool = getSplitModelPool(unitDefinition, entry);
  const ids = entry.split.aModels || [];
  if (new Set(ids).size !== ids.length || ids.some(i => !Number.isInteger(i) || i < 0 || i >= pool.length)
      || Math.abs(ids.length - (pool.length - ids.length)) > 1) {
    return [{ code: "SPLIT_SIZE_INVALID", message: "Split squad halves must contain as equal a number of models as possible." }];
  }
  return [];
}

  function asArray(value) {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  }

  function isLocalConstraint(constraint) {
    return !["force", "roster"].includes(constraint?.scope);
  }

  function normalizedConstraintValue(value, type) {
    const number = Number(value);
    if (!Number.isFinite(number)) return type === "max" ? Infinity : 0;
    if (number >= 0) return number;
    return type === "max" ? Infinity : 0;
  }

  function localSelectionConstraints(node, type = null) {
    return (node?.constraints || []).filter(constraint =>
      constraint.field === "selections"
      && (!type || constraint.type === type)
      && isLocalConstraint(constraint)
    );
  }

  function buildTreeIndex(unitDefinition) {
    const byId = new Map();
    const byDefinitionId = new Map();
    const parentById = new Map();
    const all = [];

    function visit(node, parent = null) {
      if (!node) return;
      all.push(node);
      if (node.id) byId.set(node.id, node);
      if (node.definitionId) {
        if (!byDefinitionId.has(node.definitionId)) byDefinitionId.set(node.definitionId, []);
        byDefinitionId.get(node.definitionId).push(node);
      }
      if (parent && node.id) parentById.set(node.id, parent);
      for (const child of node.children || []) visit(child, node);
    }

    visit(unitDefinition.selectionTree);
    return { all, byId, byDefinitionId, parentById };
  }

  function getConfiguredUnitName(unitDefinition, rosterEntry, baseName = unitDefinition?.name || "Unknown unit") {
  if (rosterEntry?.split) return String(baseName) + " · Squad " + rosterEntry.split.label + rosterEntry.split.half;
    const name = String(baseName || unitDefinition?.name || "Unknown unit");
    if (!/^Heretic Astartes Daemon Prince(?: with wings)?$/i.test(name)) return name;

    const blessingGroup = buildTreeIndex(unitDefinition).all.find(node =>
      node?.kind === "group" && node.name === "God Blessing"
    );
    const blessing = (blessingGroup?.children || []).find(node =>
      ["Khorne", "Nurgle", "Slaanesh", "Tzeentch"].includes(node.name)
      && Number(rosterEntry?.selections?.[node.id] || 0) > 0
    );
    return blessing ? `${name} of ${blessing.name}` : name;
  }

  function groupCount(group, entry) {
    return (group.children || []).reduce((sum, child) => {
      if (child.kind === "group") return sum + groupCount(child, entry);
      return sum + Number(entry.selections[child.id] || 0);
    }, 0);
  }

  function selectionCount(entry, index, reference) {
    if (!reference) return 0;
    if (reference === "model") {
      return index.all
        .filter(node => node.kind === "model" && node.id !== index.all[0]?.id)
        .reduce((sum, node) => sum + Number(entry.selections[node.id] || 0), 0);
    }
    const direct = index.byId.get(reference);
    if (direct?.kind === "group") return groupCount(direct, entry);
    if (direct) return Number(entry.selections[direct.id] || 0);
    return (index.byDefinitionId.get(reference) || [])
      .reduce((sum, node) => sum + (node.kind === "group"
        ? groupCount(node, entry)
        : Number(entry.selections[node.id] || 0)), 0);
  }

  function scopedSelectionCount(entry, index, condition) {
    const scope = condition?.scope;
    const childId = condition?.childId || null;
    if (!childId || !scope || ["self", "parent", "unit", "force", "roster"].includes(scope)) {
      return selectionCount(entry, index, childId || scope);
    }

    return index.all
      .filter(node => nodeMatchesReference(node, scope))
      .reduce((sum, scopeNode) => sum + selectionCountUnder(scopeNode, entry, childId), 0);
  }

  function nodeMatchesReference(node, reference) {
    if (reference === "model") return node.kind === "model";
    return [node.id, node.sourceId, node.definitionId, node.targetId].includes(reference);
  }

  function selectionCountUnder(scopeNode, entry, reference) {
    let total = 0;
    function visit(node) {
      if (node !== scopeNode && nodeMatchesReference(node, reference)) {
        total += node.kind === "group" ? groupCount(node, entry) : Number(entry.selections[node.id] || 0);
      }
      for (const child of node.children || []) visit(child);
    }
    visit(scopeNode);
    return total;
  }

  function selectedNodeCount(node, entry) {
    if (!node) return 0;
    if (node.kind === "unit") return 1;
    if (node.kind === "group") return groupCount(node, entry);
    return Number(entry.selections?.[node.id] || 0);
  }

  function ancestorHasSelectedInstance(node, reference, entry, index) {
    let ancestor = index.parentById.get(node?.id);
    while (ancestor) {
      if (nodeMatchesReference(ancestor, reference) && selectedNodeCount(ancestor, entry) > 0) return true;
      ancestor = index.parentById.get(ancestor.id);
    }
    return false;
  }

  function evaluateRawCondition(condition, entry, index, unitDefinition, node = null) {
    const expected = Number(condition?.value || 0);
    if (condition?.type === "instanceOf" || condition?.type === "notInstanceOf") {
      if (condition.scope === "ancestor" && node) {
        const present = ancestorHasSelectedInstance(node, condition.childId, entry, index)
          || (unitDefinition?.categoryIds || []).includes(condition.childId)
          || (entry.context?.instanceOf || []).includes(condition.childId);
        return condition.type === "instanceOf" ? present : !present;
      }
      const instances = new Set([
        unitDefinition?.source?.catalogueId,
        unitDefinition?.source?.selectionCatalogueId,
        String(unitDefinition?.selectionKey || "").split(":")[0] || null,
        ...(unitDefinition?.categoryIds || []),
        ...(entry.context?.instanceOf || [])
      ].filter(Boolean));
      const present = instances.has(condition.childId);
      return condition.type === "instanceOf" ? present : !present;
    }

    const actual = scopedSelectionCount(entry, index, condition);
    switch (condition?.type) {
      case "atLeast": return actual >= expected;
      case "atMost": return actual <= expected;
      case "greaterThan": return actual > expected;
      case "lessThan": return actual < expected;
      case "equalTo": return actual === expected;
      case "notEqualTo": return actual !== expected;
      default: return false;
    }
  }

  function evaluateRawGroup(group, entry, index, unitDefinition, node = null) {
    const children = [
      ...asArray(group?.conditions?.condition).map(condition =>
        evaluateRawCondition(condition, entry, index, unitDefinition, node)),
      ...asArray(group?.conditionGroups?.conditionGroup).map(child =>
        evaluateRawGroup(child, entry, index, unitDefinition, node))
    ];
    return String(group?.type || "and").toLowerCase() === "or"
      ? children.some(Boolean)
      : children.every(Boolean);
  }

  function modifierApplies(modifier, entry, index, unitDefinition, node = null) {
    const direct = asArray(modifier.conditions);
    const groups = asArray(modifier.conditionGroups);
    return direct.every(condition => evaluateRawCondition(condition, entry, index, unitDefinition, node))
      && groups.every(group => evaluateRawGroup(group, entry, index, unitDefinition, node));
  }

  function modifierConditions(modifier) {
    const conditions = [...asArray(modifier?.conditions)];
    function visit(group) {
      conditions.push(...asArray(group?.conditions?.condition));
      for (const child of asArray(group?.conditionGroups?.conditionGroup)) visit(child);
    }
    for (const group of asArray(modifier?.conditionGroups)) visit(group);
    return conditions;
  }

  function conditionalError(node, modifier, entry, index) {
    if (String(modifier?.field || "").toLowerCase() !== "error") return null;

    const condition = modifierConditions(modifier).find(candidate =>
      candidate?.field === "selections"
      && nodeReferencesId(node, candidate?.childId)
      && ["greaterThan", "atLeast", "lessThan", "atMost"].includes(candidate?.type)
    );
    if (!condition) return null;

    const actual = scopedSelectionCount(entry, index, condition);
    const expected = Number(condition?.value || 0);
    let type = "error";
    let limit = null;
    if (condition?.type === "greaterThan") {
      type = "max";
      limit = expected;
    } else if (condition?.type === "atLeast") {
      type = "max";
      limit = expected - 1;
    } else if (condition?.type === "lessThan") {
      type = "min";
      limit = expected;
    } else if (condition?.type === "atMost") {
      type = "min";
      limit = expected + 1;
    }

    return {
      nodeId: node.id,
      name: node.name,
      type,
      actual,
      limit,
      constraintId: `modifier-error:${node.id}:${modifier.value || "invalid"}`,
      message: String(modifier.value || `${node.name} is not a valid selection`)
        .replace(/\{this\}/gi, node.name)
    };
  }

  function effectiveHidden(node, entry, index, unitDefinition) {
    if (node.forceVisible) return false;
    let hidden = Boolean(node.hidden);
    for (const modifier of node.modifiers || []) {
      if (modifier.field !== "hidden" || modifier.type !== "set") continue;
      if (!modifierApplies(modifier, entry, index, unitDefinition, node)) continue;
      hidden = modifier.value === true || String(modifier.value).toLowerCase() === "true";
    }
    return hidden;
  }

  function nodeIsActive(node, entry, index, unitDefinition, requireSelectedGroups = false) {
    let current = node;
    while (current) {
      if (effectiveHidden(current, entry, index, unitDefinition)) return false;
      if (requireSelectedGroups && current !== node && current.kind === "group") {
        const baseMinimum = constraintValue(current, "min", "parent") ?? constraintValue(current, "min") ?? 0;
        if (baseMinimum === 0 && groupCount(current, entry) === 0) return false;
      }
      if (requireSelectedGroups && current !== node && !["group", "unit"].includes(current.kind) && actualCount(current, entry) <= 0) return false;
      current = index.parentById.get(current.id);
    }
    return true;
  }

  function repeatCount(repeat, entry, index) {
    const every = Number(repeat?.value || 0);
    if (!every) return 0;
    const actual = selectionCount(entry, index, repeat.childId || repeat.scope);
    const quotient = actual / every;
    const roundUp = repeat.roundUp === true || String(repeat.roundUp).trim().toLowerCase() === "true";
    const occurrences = roundUp ? Math.ceil(quotient) : Math.floor(quotient);
    const amountPerOccurrence = repeat.repeats === undefined ? 1 : Number(repeat.repeats);
    return Math.max(0, occurrences * amountPerOccurrence);
  }

  function effectiveConstraintValue(constraint, unitDefinition, entry, index, constraintNode = null) {
    let value = Number(constraint.value || 0);
    for (const node of index.all) {
      if (!nodeIsActive(node, entry, index, unitDefinition)) continue;
      for (const modifier of node.modifiers || []) {
        if (modifier.field !== constraint.id || !modifierApplies(modifier, entry, index, unitDefinition, node)) continue;
        if (constraintNode && node !== constraintNode && (node.constraints || []).some(item => item.id === constraint.id)) continue;
        const repeats = asArray(modifier.repeats);
        const multiplier = repeats.length
          ? repeats.reduce((sum, repeat) => sum + repeatCount(repeat, entry, index), 0)
          : 1;
        const amount = Number(modifier.value || 0) * multiplier;
        if (modifier.type === "set") value = amount;
        else if (modifier.type === "increment") value += amount;
        else if (modifier.type === "decrement") value -= amount;
      }
    }
    return normalizedConstraintValue(value, constraint.type);
  }

  function nearestSelectedParentCount(node, entry, index) {
    let parent = index.parentById.get(node.id);
    while (parent) {
      if (parent.kind === "unit") return 1;
      if (parent.kind !== "group") return Number(entry.selections[parent.id] || 0);
      parent = index.parentById.get(parent.id);
    }
    return 1;
  }

  function actualCount(node, entry) {
    return node.kind === "group" ? groupCount(node, entry) : Number(entry.selections[node.id] || 0);
  }

  function logicalSelectionKey(node) {
    return node?.targetId || node?.definitionId || node?.sourceId || node?.id || "unknown";
  }

  function constraintActualCount(node, constraint, entry, index, unitDefinition) {
    const actual = actualCount(node, entry);
    if (constraint?.scope && !["self", "parent", "force", "roster"].includes(constraint.scope)) {
      const selectionKey = logicalSelectionKey(node);
      return index.all
        .filter(candidate => (candidate.constraints || []).some(item =>
          item.id === constraint.id && item.scope === constraint.scope
        ) && logicalSelectionKey(candidate) === selectionKey)
        .reduce((sum, candidate) => sum + actualCount(candidate, entry), 0);
    }
    if (node.kind !== "group") return actual;
    const parent = index.parentById.get(node.id);
    if (parent?.kind !== "group" || !nodeContainsReference(node, parent.defaultSelectionId)) return actual;
    const compositionIds = new Set((unitDefinition.composition || []).map(item => item.id));
    return actual + (parent.children || []).reduce((sum, sibling) => {
      if (sibling.id === node.id || sibling.kind !== "model" || !compositionIds.has(sibling.definitionId)) return sum;
      return sum + actualCount(sibling, entry);
    }, 0);
  }


function validateChaosTerminatorWeapons(unitDefinition, entry, index) {
  const perFive = Math.floor(selectionCount(entry, index, "model") / 5);
  const rules = [
    { id: "power-fists", name: "Power fist", names: ["power fist"], perFive: 3 },
    { id: "chainfists", name: "Chainfist", names: ["chainfist"], perFive: 1 },
    { id: "paired-accursed-weapons", name: "Paired accursed weapons", names: ["paired accursed weapons"], perFive: 1 },
    { id: "heavy-weapons", name: "Heavy flamer / reaper autocannon", names: ["heavy flamer", "reaper autocannon"], perFive: 1 }
  ];
  return rules.flatMap(rule => {
    const equipped = index.all.filter(node => nodeIsActive(node, entry, index, unitDefinition, true))
      .map(node => ({
        node,
        count: Number(entry.selections[node.id] || 0) * (node.profiles || [])
          .filter(profile => /Weapons$/i.test(profile.typeName || "") && rule.names.includes(String(profile.name || "").trim().toLowerCase()))
          .reduce((sum, profile) => sum + Number(profile.countMultiplier ?? 1), 0)
      })).filter(record => record.count > 0);
    const actual = equipped.reduce((sum, record) => sum + record.count, 0);
    const limit = rule.perFive * perFive;
    if (actual <= limit) return [];
    // Each equipped branch reports the violation so every model/weapon
    // control sees the shared limit, including Champion and heavy-weapon options.
    return equipped.map(({ node }) => ({
      nodeId: node.id, name: rule.name, type: "max", actual, limit,
      constraintId: "arcadien-chaos-terminators-" + rule.id,
      message: rule.name + ": " + actual + " selected; this squad allows " + limit + " (" + rule.perFive + " per 5 models)."
    }));
  });
}

function validateKnownUnitRules(unitDefinition, entry, index) {
  if (/^Chaos Terminators?(?: Squad)?$/i.test(unitDefinition?.name || "")) return validateChaosTerminatorWeapons(unitDefinition, entry, index);
    if (unitDefinition?.name !== "Khorne Berzerkers") return [];

    const modelCount = selectionCount(entry, index, "model");
    const limit = Math.floor(modelCount / 5);
    const rules = [
      { label: "Plasma pistols", pattern: /Khorne Berzerker w\/.*plasma pistol/i },
      { label: "Khornate eviscerators", pattern: /Khorne Berzerker w\/ eviscerator/i }
    ];

    return rules.flatMap(rule => {
      const models = index.all.filter(node => node.kind === "model" && rule.pattern.test(String(node.name || "")));
      const actual = models.reduce((sum, node) => sum + actualCount(node, entry), 0);
      if (actual <= limit) return [];
      return [{
        nodeId: models.find(node => actualCount(node, entry) > 0)?.id || models[0]?.id,
        name: rule.label,
        type: "max",
        actual,
        limit,
        constraintId: `arcadien-khorne-berzerkers-${rule.label.toLowerCase().replace(/[^a-z]+/g, "-")}`
      }];
    });
  }

  function validateSquadWeaponChoices(unitDefinition, entry, index) {
    const errors = [];
    const choices = new Map();
    for (const group of index.all.filter(node => node.squadWeaponChoice && nodeIsActive(node, entry, index, unitDefinition, true))) {
      const selected = group.children.filter(child => Number(entry.selections[child.id] || 0) > 0);
      const exceptions = group.squadWeaponExceptions || [];
      const weapon = selected.find(child => !exceptions.includes(child.name));
      const previous = choices.get(group.squadWeaponChoice);
      if (selected.length > 1 || (weapon && previous && previous !== weapon.name)) {
        errors.push({ nodeId: group.id, name: "All models must use the same squad launcher (except the Sergeant's Vengor)", type: "squad-weapon", actual: selected.length, limit: 1 });
      }
      if (weapon) choices.set(group.squadWeaponChoice, weapon.name);
    }
    return errors;
  }

  function synchronizeSquadWeaponChoice(node, entry, unitDefinition, index) {
    const parent = index.parentById.get(node.id);
    if (!parent?.squadWeaponChoice) return;
    const groups = index.all.filter(group => group.squadWeaponChoice === parent.squadWeaponChoice);
    const exceptions = parent.squadWeaponExceptions || [];
    const selected = Number(entry.selections[node.id] || 0) > 0;
    if (selected && exceptions.includes(node.name)) return;
    const primary = groups.find(group => !(group.squadWeaponExceptions || []).length) || parent;
    const reference = selected ? node : (parent === primary ? parent : primary).children.find(child => Number(entry.selections[child.id] || 0) > 0);
    if (!reference) return;
    for (const group of groups) {
      if (group !== parent && group.children.some(child => (group.squadWeaponExceptions || []).includes(child.name) && Number(entry.selections[child.id] || 0) > 0)) continue;
      const match = group.children.find(child => child.name === reference.name);
      if (!match) continue;
      for (const child of group.children) {
        const count = child === match ? evaluatedLimits(group, entry, index, unitDefinition).minimum : 0;
        entry.selections[child.id] = count;
        refreshDescendants(child, count, entry.selections, unitDefinition, index);
      }
    }
  }

  function validateLoadout(unitDefinition, entry) {
  if (entry?.split) { const base = { ...entry }; delete base.split; return [...validateLoadout(unitDefinition, base), ...splitFormationErrors(unitDefinition, entry)]; }
    const index = buildTreeIndex(unitDefinition);
    const errors = [];
    const checkedScopedConstraints = new Set();

    for (const node of index.all) {
      if (!nodeIsActive(node, entry, index, unitDefinition, true)) continue;
      for (const constraint of node.constraints || []) {
        if (constraint.field !== "selections" || !["min", "max"].includes(constraint.type)) continue;
        if (!isLocalConstraint(constraint)) continue;
        if (constraint.scope && !["self", "parent", "unit"].includes(constraint.scope)
          && !index.all.some(candidate => nodeMatchesReference(candidate, constraint.scope))) {
          const hasResolvableAlternative = (node.constraints || []).some(other =>
            other !== constraint
            && other.field === constraint.field
            && other.type === constraint.type
            && (other.scope === "unit" || index.all.some(candidate => nodeMatchesReference(candidate, other.scope)))
          );
          if (hasResolvableAlternative) continue;
        }
        const scopedKey = constraint.scope && !["self", "parent"].includes(constraint.scope)
          ? `${constraint.id}:${constraint.scope}:${constraint.type}:${logicalSelectionKey(node)}`
          : null;
        if (scopedKey && checkedScopedConstraints.has(scopedKey)) continue;
        if (scopedKey) checkedScopedConstraints.add(scopedKey);
        const multiplier = constraint.scope === "parent"
          ? nearestSelectedParentCount(node, entry, index)
          : 1;
        const limit = effectiveConstraintValue(constraint, unitDefinition, entry, index, node) * multiplier;
        const actual = constraintActualCount(node, constraint, entry, index, unitDefinition);
        if (constraint.type === "min" && actual < limit) {
          errors.push({ nodeId: node.id, name: node.name, type: "min", actual, limit, constraintId: constraint.id });
        }
        if (constraint.type === "max" && actual > limit) {
          errors.push({ nodeId: node.id, name: node.name, type: "max", actual, limit, constraintId: constraint.id });
        }
      }
      for (const modifier of node.modifiers || []) {
        if (!modifierApplies(modifier, entry, index, unitDefinition, node)) continue;
        const error = conditionalError(node, modifier, entry, index);
        if (error) errors.push(error);
      }
    }

    return [...errors, ...validateKnownUnitRules(unitDefinition, entry, index), ...validateSquadWeaponChoices(unitDefinition, entry, index)];
  }

  function constraintValue(node, type, scope = null) {
    const matches = (node.constraints || []).filter(item =>
      item.field === "selections"
      && item.type === type
      && (scope ? item.scope === scope : isLocalConstraint(item))
    );
    if (!matches.length) return null;
    return normalizedConstraintValue(matches[0].value, type);
  }

  function nodeReferencesId(node, id) {
    return Boolean(id) && [
      node?.id,
      node?.sourceId,
      node?.definitionId,
      node?.targetId
    ].includes(id);
  }

  function nodeContainsReference(node, id) {
    return nodeReferencesId(node, id)
      || (node?.children || []).some(child => nodeContainsReference(child, id));
  }

  function defaultChild(group) {
    return (group.children || []).find(child => nodeReferencesId(child, group.defaultSelectionId))
      || (group.children || []).find(child => !child.hidden && child.kind !== "group")
      || null;
  }

  function defaultOrderedChildGroups(group, childGroups, preferredFirst = true) {
    const preferred = (childGroups || []).find(child => nodeContainsReference(child, group.defaultSelectionId));
    if (!preferred) return childGroups || [];
    const others = childGroups.filter(child => child.id !== preferred.id);
    return preferredFirst ? [preferred, ...others] : [...others, preferred];
  }

  function clearSubtree(node, selections) {
    if (node.id) selections[node.id] = 0;
    for (const child of node.children || []) clearSubtree(child, selections);
  }

  function refreshDescendants(node, count, selections, unitDefinition, index) {
    for (const child of node.children || []) clearSubtree(child, selections);
    if (count > 0) applyDefaults(node, count, selections, unitDefinition, index);
  }

  function dynamicMaximum(node, parentCount, selections, unitDefinition, index) {
    const constraints = localSelectionConstraints(node, "max");
    if (!constraints.length) return Infinity;
    return Math.min(...constraints.map(constraint => {
      const value = effectiveConstraintValue(constraint, unitDefinition, { selections, context: {} }, index, node);
      return constraint.scope === "parent" ? value * Math.max(1, parentCount) : value;
    }));
  }

  function dynamicMinimum(node, parentCount, selections, unitDefinition, index) {
    const constraints = localSelectionConstraints(node, "min");
    if (!constraints.length) return 0;
    return Math.max(...constraints.map(constraint => {
      const value = effectiveConstraintValue(constraint, unitDefinition, { selections, context: {} }, index, node);
      return constraint.scope === "parent" ? value * Math.max(1, parentCount) : value;
    }));
  }

  function allocateAdditional(group, amount, parentCount, selections, unitDefinition, index) {
    let remaining = amount;
    const entry = { selections, context: {} };
    const entries = (group.children || []).filter(child =>
      child.kind !== "group" && nodeIsActive(child, entry, index, unitDefinition)
    );
    const preferred = defaultChild(group);
    const ordered = preferred
      ? [preferred, ...entries.filter(child => child.id !== preferred.id)]
      : entries;

    for (const candidate of ordered) {
      if (remaining <= 0) break;
      const current = Number(selections[candidate.id] || 0);
      const available = dynamicMaximum(candidate, parentCount, selections, unitDefinition, index) - current;
      const add = Math.min(remaining, available);
      if (add <= 0) continue;
      selections[candidate.id] = current + add;
      refreshDescendants(candidate, selections[candidate.id], selections, unitDefinition, index);
      remaining -= add;
    }

    const childGroups = (group.children || []).filter(child => child.kind === "group");
    for (const childGroup of defaultOrderedChildGroups(group, childGroups)) {
      if (remaining <= 0) break;
      const current = groupCount(childGroup, { selections });
      const capacity = dynamicMaximum(childGroup, parentCount, selections, unitDefinition, index) - current;
      const requested = Math.min(remaining, capacity);
      if (requested <= 0) continue;
      remaining -= allocateAdditional(childGroup, requested, parentCount, selections, unitDefinition, index);
    }

    return amount - remaining;
  }

  function reduceGroup(group, amount, selections, unitDefinition, index) {
    const minimum = evaluatedLimits(group, { selections, context: {} }, index, unitDefinition).minimum;
    amount = Math.min(amount, Math.max(0, groupCount(group, { selections }) - minimum));
    let remaining = amount;
    const preferred = defaultChild(group);
    const entries = (group.children || []).filter(child => child.kind !== "group");
    const ordered = preferred
      ? [...entries.filter(child => child.id !== preferred.id), preferred]
      : [...entries].reverse();

    const childGroups = (group.children || []).filter(child => child.kind === "group");
    for (const childGroup of defaultOrderedChildGroups(group, childGroups, false)) {
      if (remaining <= 0) break;
      remaining -= reduceGroup(childGroup, remaining, selections, unitDefinition, index);
    }

    for (const candidate of ordered) {
      if (remaining <= 0) break;
      const current = Number(selections[candidate.id] || 0);
      const minimum = evaluatedLimits(candidate, { selections, context: {} }, index, unitDefinition).minimum;
      const removable = Math.max(0, current - minimum);
      const remove = Math.min(remaining, removable);
      if (remove <= 0) continue;
      selections[candidate.id] = current - remove;
      refreshDescendants(candidate, selections[candidate.id], selections, unitDefinition, index);
      remaining -= remove;
    }
    return amount - remaining;
  }

  function nodeContains(ancestor, descendantId) {
    if (!ancestor || !descendantId) return false;
    if (ancestor.id === descendantId) return true;
    return (ancestor.children || []).some(child => nodeContains(child, descendantId));
  }

  function reduceGroupExcluding(group, amount, excludedNodeId, selections, unitDefinition, index) {
    let remaining = amount;
    const preferred = defaultChild(group);
    const entries = (group.children || [])
      .filter(child => child.kind !== "group" && !nodeContains(child, excludedNodeId));
    const ordered = preferred && !nodeContains(preferred, excludedNodeId)
      ? [preferred, ...entries.filter(child => child.id !== preferred.id)]
      : [...entries].reverse();

    for (const candidate of ordered) {
      if (remaining <= 0) break;
      const current = Number(selections[candidate.id] || 0);
      const minimum = evaluatedLimits(candidate, { selections, context: {} }, index, unitDefinition).minimum;
      const remove = Math.min(remaining, Math.max(0, current - minimum));
      if (remove <= 0) continue;
      selections[candidate.id] = current - remove;
      refreshDescendants(candidate, selections[candidate.id], selections, unitDefinition, index);
      remaining -= remove;
    }

    const childGroups = (group.children || []).filter(child => child.kind === "group" && !nodeContains(child, excludedNodeId));
    for (const childGroup of defaultOrderedChildGroups(group, childGroups)) {
      if (remaining <= 0) break;
      remaining -= reduceGroup(childGroup, remaining, selections, unitDefinition, index);
    }
    return amount - remaining;
  }

  function rebalanceAncestorGroups(node, entry, unitDefinition, index) {
    let current = index.parentById.get(node.id);
    while (current) {
      if (current.kind === "group") {
        const parentCount = nearestSelectedParentCount(current, entry, index);
        const limits = evaluatedLimits(current, entry, index, unitDefinition);
        const actual = groupCount(current, entry);
        if (Number.isFinite(limits.maximum) && actual > limits.maximum) {
          reduceGroupExcluding(current, actual - limits.maximum, node.id, entry.selections, unitDefinition, index);
        }
        const refreshedActual = groupCount(current, entry);
        if (refreshedActual < limits.minimum) {
          allocateAdditional(current, limits.minimum - refreshedActual, parentCount, entry.selections, unitDefinition, index);
        }
      }
      current = index.parentById.get(current.id);
    }
  }

  function repairDefaultLoadout(unitDefinition, entry) {
    const index = buildTreeIndex(unitDefinition);
    const seen = new Set();

    for (let pass = 0; pass < 30; pass++) {
      const errors = validateLoadout(unitDefinition, entry);
      if (!errors.length) return entry;
      const signature = JSON.stringify(errors.map(error => [error.nodeId, error.type, error.actual, error.limit]));
      if (seen.has(signature)) return entry;
      seen.add(signature);

      let changed = false;
      const ordered = [...errors].sort((a, b) => (a.type === "max" ? -1 : 1) - (b.type === "max" ? -1 : 1));
      for (const error of ordered) {
        const node = index.byId.get(error.nodeId);
        if (!node || !["min", "max"].includes(error.type) || !Number.isFinite(error.limit)) continue;
        if (error.type === "max") {
          const excess = error.actual - error.limit;
          if (node.kind === "group") changed = reduceGroup(node, excess, entry.selections, unitDefinition, index) > 0 || changed;
          else {
            entry.selections[node.id] = error.limit;
            refreshDescendants(node, error.limit, entry.selections, unitDefinition, index);
            changed = true;
          }
        } else {
          const deficit = error.limit - error.actual;
          if (node.kind === "group") {
            const parentCount = nearestSelectedParentCount(node, entry, index);
            changed = allocateAdditional(node, deficit, parentCount, entry.selections, unitDefinition, index) > 0 || changed;
          } else {
            entry.selections[node.id] = error.limit;
            refreshDescendants(node, error.limit, entry.selections, unitDefinition, index);
            changed = true;
          }
        }
      }
      if (!changed) return entry;
    }
    return entry;
  }

  function applyDefaults(node, parentCount, selections, unitDefinition, index) {
    if (!node || node.cycle) return;
    const diagnosticEntry = { selections, context: {} };
    if (index && !nodeIsActive(node, diagnosticEntry, index, unitDefinition)) return;

    if (node.kind === "group") {
      const visible = (node.children || []).filter(child =>
        !index || nodeIsActive(child, diagnosticEntry, index, unitDefinition)
      );
      const entryChildren = visible.filter(child => child.kind !== "group");
      const childGroups = visible.filter(child => child.kind === "group");
      const desired = dynamicMinimum(node, parentCount, selections, unitDefinition, index);

      for (const group of defaultOrderedChildGroups(node, childGroups)) {
        applyDefaults(group, parentCount, selections, unitDefinition, index);
      }

      for (const child of entryChildren) {
        const childMinimum = constraintValue(child, "min", "parent") ?? constraintValue(child, "min") ?? 0;
        if (childMinimum > 0) selections[child.id] = Math.max(
          Number(selections[child.id] || 0),
          childMinimum * Math.max(1, parentCount)
        );
      }

      const current = groupCount(node, { selections });
      if (current < desired) {
        allocateAdditional(node, desired - current, parentCount, selections, unitDefinition, index);
      }

      for (const child of entryChildren) {
        const count = Number(selections[child.id] || 0);
        if (count > 0) applyDefaults(child, count, selections, unitDefinition, index);
      }
      return;
    }

    for (const child of (node.children || []).filter(child =>
      !index || nodeIsActive(child, diagnosticEntry, index, unitDefinition)
    )) {
      if (child.kind === "group") {
        applyDefaults(child, parentCount, selections, unitDefinition, index);
        continue;
      }
      const minimum = constraintValue(child, "min", "parent") ?? constraintValue(child, "min") ?? 0;
      if (minimum > 0) {
        selections[child.id] = minimum * Math.max(1, parentCount);
        applyDefaults(child, selections[child.id], selections, unitDefinition, index);
      }
    }
  }

  function createDefaultRosterEntry(unitDefinition, instanceId = `${unitDefinition.id}-1`) {
    const entry = {
      schemaVersion: 1,
      instanceId,
      unitId: unitDefinition.id,
      selectionKey: unitDefinition.selectionKey,
      selections: {},
      wargear: {}
    };
    const index = buildTreeIndex(unitDefinition);
    applyDefaults(unitDefinition.selectionTree, 1, entry.selections, unitDefinition, index);
    if (unitDefinition?.name === "Deathshroud Terminators") {
      const championGauntlet = index.all.find(node => {
        if (node.name !== "Plaguespurt gauntlet") return false;
        let parent = index.parentById.get(node.id);
        while (parent) {
          if (/Deathshroud Terminator Champion/i.test(parent.name || "")) return true;
          parent = index.parentById.get(parent.id);
        }
        return false;
      });
      if (championGauntlet) {
        const maximum = evaluatedLimits(championGauntlet, entry, index, unitDefinition).maximum;
        if (maximum >= 2) return setSelection(unitDefinition, entry, championGauntlet.id, 2, false);
      }
    }
    return entry;
  }

  function evaluatedLimits(node, entry, index, unitDefinition) {
    const parentCount = nearestSelectedParentCount(node, entry, index);
    const constraints = localSelectionConstraints(node)
      .filter(item => ["min", "max"].includes(item.type));
    const values = type => constraints
      .filter(constraint => constraint.type === type)
      .map(constraint => {
        const value = effectiveConstraintValue(constraint, unitDefinition, entry, index, node);
        return constraint.scope === "parent" ? value * Math.max(1, parentCount) : value;
      });
    const minimums = values("min");
    const maximums = values("max");
    return {
      minimum: minimums.length ? Math.max(...minimums) : 0,
      maximum: maximums.length ? Math.min(...maximums) : Infinity
    };
  }

  function normalizeRosterEntry(unitDefinition, rosterEntry) {
    const next = JSON.parse(JSON.stringify(rosterEntry || {}));
    next.selections = next.selections || {};
    const index = buildTreeIndex(unitDefinition);
    for (const node of index.all.filter(node => node.activateWhenDescendantSelected)) {
      if (index.all.some(child => child.id !== node.id && nodeContains(node, child.id) && Number(next.selections[child.id] || 0) > 0)) next.selections[node.id] = 1;
    }
    // Migrate retired option IDs before pruning unknown saved selections.
    for (const node of index.all) {
      for (const oldId of node.previousSelectionIds || []) {
        const count = Number(next.selections[oldId] || 0);
        if (oldId !== node.id && count > 0) next.selections[node.id] = Number(next.selections[node.id] || 0) + count;
      }
    }
    for (const selectionId of Object.keys(next.selections)) {
      if (!index.byId.has(selectionId)) delete next.selections[selectionId];
    }
    for (const node of index.all) {
      if (["unit", "group"].includes(node.kind) || Number(next.selections[node.id] || 0) <= 0) continue;
      if (!nodeIsActive(node, next, index, unitDefinition)) clearSubtree(node, next.selections);
    }
    // Preserve complete saved loadouts instead of reapplying model defaults.
    if (!validateLoadout(unitDefinition, next).length) return next;
    // Reconcile saved specialist bearers against their fixed model pool before
    // default repair, which would otherwise discard the specialist as overflow.
    for (const group of index.all.filter(node => Number.isFinite(node.fixedModelPoolSize))) {
      const ordinary = defaultChild(group);
      if (!ordinary) continue;
      const specialists = groupCount(group, next) - Number(next.selections[ordinary.id] || 0);
      const count = Math.max(0, group.fixedModelPoolSize - specialists);
      next.selections[ordinary.id] = count;
      refreshDescendants(ordinary, count, next.selections, unitDefinition, index);
    }
    applyDefaults(unitDefinition.selectionTree, 1, next.selections, unitDefinition, index);
    return repairDefaultLoadout(unitDefinition, next);
  }

  function replaceNestedCompositionModel(node, amount, entry, unitDefinition, index) {
    if (amount <= 0 || node.kind !== "model") return;
    if (node.replacesModelPoolId) {
      const pool = index.byId.get(node.replacesModelPoolId);
      if (pool) reduceGroup(pool, amount, entry.selections, unitDefinition, index);
      return;
    }
    const compositionIds = new Set((unitDefinition.composition || []).map(item => item.id));
    if (!compositionIds.has(node.definitionId)) return;

    const immediateParent = index.parentById.get(node.id);
    let ancestor = immediateParent;
    while (ancestor) {
      if (ancestor.kind === "group") {
        const nestedDefault = ancestor === immediateParent
          && ancestor.defaultSelectionId
          && !(ancestor.children || []).some(child =>
            child.kind !== "group" && nodeReferencesId(child, ancestor.defaultSelectionId)
          );
        const hasCompositionAlternative = (ancestor.children || []).some(child =>
          !nodeContains(child, node.id)
          && index.all.some(candidate =>
            candidate.kind === "model"
            && compositionIds.has(candidate.definitionId)
            && nodeContains(child, candidate.id)
          )
        );
        if (hasCompositionAlternative && (ancestor !== immediateParent || nestedDefault)) {
          reduceGroupExcluding(ancestor, amount, node.id, entry.selections, unitDefinition, index);
          return;
        }
      }
      ancestor = index.parentById.get(ancestor.id);
    }
  }

  function bundledOptionPoints(node) {
    if (!node) return 0;
    let points = Number(node.points || 0);
    for (const child of node.children || []) {
      if (child.kind === "group") continue;
      const minimum = constraintValue(child, "min", "parent") ?? constraintValue(child, "min") ?? 0;
      if (minimum > 0) points += minimum * bundledOptionPoints(child);
    }
    return points;
  }

  function getOptionStates(unitDefinition, entry) {
    const index = buildTreeIndex(unitDefinition);
    const states = index.all
      .filter(node => !["unit", "group"].includes(node.kind))
      .map(node => {
        const active = nodeIsActive(node, entry, index, unitDefinition);
        const current = Number(entry.selections[node.id] || 0);
        const { minimum, maximum: localMaximum } = evaluatedLimits(node, entry, index, unitDefinition);
        const parent = index.parentById.get(node.id);
        const activeSiblings = parent?.kind === "group"
          ? (parent.children || []).filter(sibling =>
            sibling.kind !== "group" && nodeIsActive(sibling, entry, index, unitDefinition)
          )
          : [];
        const parentLimits = parent?.kind === "group"
          ? evaluatedLimits(parent, entry, index, unitDefinition)
          : { minimum: 0, maximum: Infinity };
        // Alternative loadouts may replace optional siblings, but must leave
        // space for mandatory models or options in the same group.
        const reserved = parent?.kind === "group"
          ? (parent.children || []).filter(sibling => sibling.id !== node.id && nodeIsActive(sibling, entry, index, unitDefinition))
            .reduce((sum, sibling) => sum + evaluatedLimits(sibling, entry, index, unitDefinition).minimum, 0)
          : 0;
        const maximum = Math.min(localMaximum, Math.max(0, parentLimits.maximum - reserved));
        const groupCurrent = parent?.kind === "group" ? groupCount(parent, entry) : current;
        const groupRequired = parent?.kind === "group" && parentLimits.minimum > 0;
        const mutuallyExclusive = parent?.kind === "group"
          && parentLimits.maximum === 1
          && activeSiblings.length > 1;
        const parentIsFixed = Number.isFinite(parentLimits.maximum)
          && parentLimits.minimum === parentLimits.maximum;
        const fixed = Number.isFinite(maximum) && minimum === maximum
          || (activeSiblings.length === 1 && parentIsFixed);
        const mandatory = minimum > 0;
        const editable = active && maximum > 0 && !mandatory && !fixed;

        return {
          id: node.id,
          definitionId: node.definitionId,
          name: node.name,
          kind: node.kind,
          points: Number(node.points || 0),
          effectivePoints: bundledOptionPoints(node),
          parentId: parent?.id || null,
          current,
          minimum,
          maximum,
          groupCurrent,
          groupMinimum: parentLimits.minimum,
          groupMaximum: parentLimits.maximum,
          groupRequired,
          mutuallyExclusive,
          squadWideChoice: Boolean(parent?.squadWeaponChoice),
          active,
          mandatory,
          fixed,
          editable,
          reason: !active ? "inactive" : mandatory ? "mandatory" : fixed ? "fixed" : editable ? null : "unavailable"
        };
      });

    if (validateLoadout(unitDefinition, entry).length) return states;
    return states.map(state => {
      if (!state.editable || !Number.isFinite(state.maximum) || state.maximum > 100) return state;
      const stateNode = index.byId.get(state.id);
      for (let candidate = Math.floor(state.maximum); candidate >= state.current; candidate--) {
        const changed = setSelection(unitDefinition, entry, state.id, candidate, false);
        const blockingErrors = validateLoadout(unitDefinition, changed).filter(error => {
          const errorNode = index.byId.get(error.nodeId);
          // Increasing a repeated model can temporarily duplicate its default
          // descendant weapon. That descendant can be redistributed after the
          // model is added, so it must not hide an otherwise legal model count.
          // Constraints on the option itself or one of its ancestors still cap
          // the control immediately.
          if (error.nodeId === state.id || (errorNode && nodeContains(errorNode, state.id))) return true;
          if (!errorNode || !stateNode || !nodeContains(stateNode, errorNode.id)) return false;

          let current = errorNode;
          while (current && current.id !== state.id) {
            const parent = index.parentById.get(current.id);
            if (parent?.kind === "group") {
              const alternatives = (parent.children || []).filter(child =>
                child.kind !== "group" && nodeIsActive(child, changed, index, unitDefinition)
              );
              if (alternatives.length > 1) return false;
            }
            current = parent;
          }
          return true;
        });
        if (!blockingErrors.length) return { ...state, maximum: candidate };
      }
      return { ...state, maximum: state.current };
    });
  }

  function setSelection(unitDefinition, entry, nodeId, count, enforceOptionState = true) {
    const index = buildTreeIndex(unitDefinition);
    const node = index.byId.get(nodeId);
    if (!node || node.kind === "group" || node.kind === "unit") {
      throw new Error(`Unknown or non-selectable option: ${nodeId}`);
    }

    if (!Number.isFinite(Number(count)) || !Number.isInteger(Number(count)) || Number(count) < 0) {
      throw new Error(`Option count must be a non-negative whole number: ${node.name}`);
    }

    if (enforceOptionState) {
      const state = getOptionStates(unitDefinition, entry).find(option => option.id === nodeId);
      if (state && !state.editable && Number(count) !== state.current) {
        throw new Error(`Option is not editable (${state.reason}): ${node.name}`);
      }
      if (state && (Number(count) < state.minimum || Number(count) > state.maximum)) {
        throw new Error(`Option count must be between ${state.minimum} and ${state.maximum}: ${node.name}`);
      }
    }

    const next = JSON.parse(JSON.stringify(entry));
    const oldCount = Number(next.selections[nodeId] || 0);
    const newCount = Math.max(0, Number(count));
    next.selections[nodeId] = newCount;
    if (newCount === 0) clearSubtree(node, next.selections);

    const parent = index.parentById.get(nodeId);
    if (parent?.kind === "group") {
      const siblings = parent.children.filter(child => child.kind !== "group" && child.id !== nodeId);
      const min = constraintValue(parent, "min", "parent") ?? constraintValue(parent, "min");
      const max = constraintValue(parent, "max", "parent") ?? constraintValue(parent, "max");
      const fixed = min !== null && max !== null && min === max;
      const delta = newCount - oldCount;
      const preferred = defaultChild(parent);
      // A group may have no declared default. In that case defaultChild() falls
      // back to the first visible option for repair purposes, but choosing a
      // different option must not make the whole group mutually exclusive.
      const replacingDefault = !node.replacesModelPoolId && parent.defaultSelectionId && preferred && preferred.id !== nodeId;

      if ((fixed || replacingDefault) && delta !== 0) {
        let remaining = Math.abs(delta);
        const ordered = preferred && preferred.id !== nodeId
          ? [preferred, ...siblings.filter(item => item.id !== preferred.id)]
          : siblings;
        for (const sibling of ordered) {
          if (remaining <= 0) break;
          const current = Number(next.selections[sibling.id] || 0);
          if (delta > 0) {
            const minimum = evaluatedLimits(sibling, next, index, unitDefinition).minimum;
            const change = Math.min(Math.max(0, current - minimum), remaining);
            if (change <= 0) continue;
            next.selections[sibling.id] = current - change;
            refreshDescendants(sibling, next.selections[sibling.id], next.selections, unitDefinition, index);
            remaining -= change;
          } else {
            next.selections[sibling.id] = current + remaining;
            refreshDescendants(sibling, next.selections[sibling.id], next.selections, unitDefinition, index);
            remaining = 0;
          }
        }
      }

      const effectiveParentMaximum = evaluatedLimits(parent, next, index, unitDefinition).maximum;
      if (effectiveParentMaximum === 1 && newCount > 0) {
        for (const sibling of siblings) clearSubtree(sibling, next.selections);
      }
    }

    if (newCount > 0) refreshDescendants(node, newCount, next.selections, unitDefinition, index);
    replaceNestedCompositionModel(node, newCount - oldCount, next, unitDefinition, index);
    rebalanceAncestorGroups(node, next, unitDefinition, index);
    synchronizeSquadWeaponChoice(node, next, unitDefinition, index);
    if (node.activateWhenDescendantSelected) return repairDefaultLoadout(unitDefinition, next);
    return next;
  }

  function compositionModelRecords(unitDefinition, entry) {
    const index = buildTreeIndex(unitDefinition);
    return (unitDefinition.composition || []).flatMap(selection => {
      const nodes = index.byDefinitionId.get(selection.id) || [];
      return nodes.filter(node => node.kind === "model").map(node => {
        const active = nodeIsActive(node, entry, index, unitDefinition, true);
        const limits = active ? evaluatedLimits(node, entry, index, unitDefinition) : { minimum: 0 };
        return {
          node,
          selection,
          active,
          current: active ? Number(entry.selections[node.id] || 0) : 0,
          minimum: active ? Number(selection.min ?? 0) : 0,
          maximum: active
            ? (selection.max === null || selection.max === undefined ? Infinity : Number(selection.max))
            : 0
        };
      });
    });
  }

  function potentialMaximum(node, fallbackMaximum) {
    if (!Number.isFinite(fallbackMaximum)) return fallbackMaximum;
    let maximum = fallbackMaximum;
    const maxConstraints = localSelectionConstraints(node, "max");
    for (const constraint of maxConstraints) {
      const base = Number(constraint.value || 0);
      for (const modifier of node.modifiers || []) {
        if (modifier.field !== constraint.id) continue;
        const amount = Number(modifier.value || 0);
        if (modifier.type === "set") maximum = Math.max(maximum, amount);
        else if (modifier.type === "increment") maximum = Math.max(maximum, base + amount);
      }
    }
    return maximum;
  }

  function unitSizeCompositionModelRecords(unitDefinition, entry) {
    const constrainedSelectionIds = new Set((unitDefinition.compositionConstraints || [])
      .flatMap(constraint => constraint.selectionIds || []));
    return compositionModelRecords(unitDefinition, entry).filter(record =>
      record.minimum > 0
      || Number.isFinite(record.maximum)
      || constrainedSelectionIds.has(record.selection.id)
    );
  }

  function getUnitSizeState(unitDefinition, entry) {
  if (entry?.split) { const projected = splitFormationEntry(unitDefinition, entry); return { ...getUnitSizeState(unitDefinition, projected), current: getConfiguredModels(unitDefinition, projected).reduce((s, m) => s + m.count, 0), editable: false }; }
    const index = buildTreeIndex(unitDefinition);
    // Optional add-on models without a local selection limit (for example an
    // Invader ATV in an Outrider Squad) are not part of the unit's size band.
    const records = unitSizeCompositionModelRecords(unitDefinition, entry);
    if (!records.length) return { current: 1, minimum: 1, maximum: 1, editable: false };
    const covered = new Set();
    let minimum = 0;
    let maximum = 0;
    for (const constraint of unitDefinition.compositionConstraints || []) {
      const memberIds = new Set(constraint.selectionIds || []);
      if (!records.some(record => memberIds.has(record.selection.id))) continue;
      if ([...memberIds].every(id => covered.has(id))) continue;
      for (const id of memberIds) covered.add(id);
      const group = (index.byDefinitionId.get(constraint.id) || []).find(node => node.kind === "group");
      const limits = group
        ? evaluatedLimits(group, entry, index, unitDefinition)
        : {
            minimum: Number(constraint.min ?? 0),
            maximum: constraint.max === null || constraint.max === undefined ? Infinity : Number(constraint.max)
          };
      minimum += group ? Number(constraint.min ?? limits.minimum ?? 0) : limits.minimum;
      maximum += group ? potentialMaximum(group, limits.maximum) : limits.maximum;
    }
    const bundleRanges = modelBundleRanges(index, records);
    for (const bundle of bundleRanges) {
      const memberIds = new Set(bundle.selectionIds);
      if ([...memberIds].every(id => covered.has(id))) continue;
      for (const id of memberIds) covered.add(id);
      minimum += bundle.minimum;
      maximum += bundle.maximum;
    }
    for (const record of records) {
      if (covered.has(record.selection.id)) continue;
      minimum += record.minimum;
      maximum += record.maximum;
    }
    // Selected add-on specialists cannot consume the mandatory members of their pool.
    minimum += records.filter(record => record.node.replacesModelPoolId).reduce((sum, record) => sum + record.current, 0);
    const compositionBounds = enclosingCompositionBounds(index, records, entry, unitDefinition);
    minimum = Math.max(minimum, compositionBounds.minimum);
    maximum = Math.min(maximum, compositionBounds.maximum);
    const current = records.reduce((sum, record) => sum + record.current, 0);
    const state = { current, minimum, maximum, editable: records.length > 0 && Number.isFinite(maximum) && maximum > minimum };
    if (Array.isArray(unitDefinition.unitSizePresets) && unitDefinition.unitSizePresets.length) {
      state.presets = unitDefinition.unitSizePresets.map(item => ({ ...item }));
    } else if (bundleRanges.length === 1) {
      const recordSelectionIds = new Set(records.map(record => record.selection.id));
      const bundleSelectionIds = new Set(bundleRanges[0].selectionIds);
      if ([...recordSelectionIds].every(id => bundleSelectionIds.has(id))) {
        state.presets = bundleRanges[0].presets.map(item => ({ ...item }));
      }
    }
    return state;
  }

  function enclosingCompositionBounds(index, records, entry, unitDefinition) {
    const activeNodes = records.filter(record => record.active).map(record => record.node);
    if (!activeNodes.length) return { minimum: 0, maximum: Infinity };
    const bundleGroupIds = new Set(modelBundleGroups(index).map(group => group.id));
    const bounds = index.all
      .filter(node =>
        node.kind === "group"
        && !bundleGroupIds.has(node.id)
        && activeNodes.every(recordNode => nodeContains(node, recordNode.id))
      )
      .map(group => evaluatedLimits(group, entry, index, unitDefinition));
    return {
      minimum: bounds.length ? Math.max(...bounds.map(item => item.minimum).filter(Number.isFinite), 0) : 0,
      maximum: bounds.length ? Math.min(...bounds.map(item => item.maximum).filter(Number.isFinite), Infinity) : Infinity
    };
  }

  function modelBundleRanges(index, records) {
    return modelBundleGroups(index).map(group => {
      const presets = (group.children || [])
        .filter(child => child.kind !== "group" && child.kind !== "model")
        .map(choice => ({ size: fixedModelCount(choice), label: choice.name }))
        .filter(preset => preset.size > 0);
      const counts = presets.map(preset => preset.size);
      const selectionIds = new Set();
      for (const record of records) {
        if (nodeContains(group, record.node.id)) selectionIds.add(record.selection.id);
      }
      return {
        selectionIds: [...selectionIds],
        minimum: counts.length ? Math.min(...counts) : 0,
        maximum: counts.length ? Math.max(...counts) : 0,
        presets
      };
    }).filter(range => range.selectionIds.length);
  }

  function containsModel(node) {
    return node?.kind === "model" || (node?.children || []).some(containsModel);
  }

  function fixedModelCount(node) {
    if (!node) return 0;
    if (node.kind === "model") {
      return constraintValue(node, "min", "parent")
        ?? constraintValue(node, "min")
        ?? constraintValue(node, "max", "parent")
        ?? constraintValue(node, "max")
        ?? 0;
    }
    if (node.kind === "group" && containsModel(node)) {
      const minimum = constraintValue(node, "min", "parent") ?? constraintValue(node, "min");
      const maximum = constraintValue(node, "max", "parent") ?? constraintValue(node, "max");
      if (minimum !== null && maximum !== null && minimum === maximum) return minimum;
    }
    return (node.children || []).reduce((sum, child) => sum + fixedModelCount(child), 0);
  }

  function modelBundleGroups(index) {
    return index.all.filter(node => {
      if (node.kind !== "group") return false;
      const min = constraintValue(node, "min", "parent") ?? constraintValue(node, "min");
      const max = constraintValue(node, "max", "parent") ?? constraintValue(node, "max");
      if (min !== 1 || max !== 1) return false;
      const choices = (node.children || []).filter(child => child.kind !== "group" && child.kind !== "model");
      return choices.length > 1 && choices.every(child => fixedModelCount(child) > 0);
    });
  }

  function trySetBundleUnitSize(unitDefinition, entry, target, index) {
    const groups = modelBundleGroups(index);
    for (const group of groups) {
      const choices = (group.children || [])
        .filter(child => child.kind !== "group" && child.kind !== "model")
        .sort((a, b) =>
          (Math.abs(target - fixedModelCount(a)) - Math.abs(target - fixedModelCount(b)))
          || (/\bmauler\b/i.test(a.name) ? 1 : 0) - (/\bmauler\b/i.test(b.name) ? 1 : 0)
          || String(a.name).localeCompare(String(b.name))
        );
      for (const choice of choices) {
        let candidate = setSelection(unitDefinition, entry, choice.id, 1, false);
        candidate = repairDefaultLoadout(unitDefinition, candidate);
        if (getUnitSizeState(unitDefinition, candidate).current === target && validateLoadout(unitDefinition, candidate).length === 0) {
          return candidate;
        }
      }
    }
    return null;
  }

  function setSwordBrethrenCountPreservingWeapons(unitDefinition, entry, node, count, index) {
    const next = JSON.parse(JSON.stringify(entry));
    next.selections[node.id] = count;
    for (const group of (node.children || []).filter(child => child.kind === "group")) {
      const limits = evaluatedLimits(group, next, index, unitDefinition);
      let actual = groupCount(group, next);
      if (Number.isFinite(limits.maximum) && actual > limits.maximum) {
        let remaining = actual - limits.maximum;
        const preferred = defaultChild(group);
        const choices = (group.children || []).filter(child => child.kind !== "group");
        const ordered = preferred
          ? [preferred, ...choices.filter(child => child.id !== preferred.id)]
          : choices;
        for (const choice of ordered) {
          if (remaining <= 0) break;
          const current = Number(next.selections[choice.id] || 0);
          const removed = Math.min(current, remaining);
          if (removed <= 0) continue;
          next.selections[choice.id] = current - removed;
          if (next.selections[choice.id] === 0) clearSubtree(choice, next.selections);
          remaining -= removed;
        }
      }
      actual = groupCount(group, next);
      if (actual < limits.minimum) {
        allocateAdditional(group, limits.minimum - actual, count, next.selections, unitDefinition, index);
      }
    }
    rebalanceAncestorGroups(node, next, unitDefinition, index);
    return next;
  }

  function setWebsiteCrusaderSize(unitDefinition, entry, target, index) {
    const next = JSON.parse(JSON.stringify(entry));
    for (const [name, desired] of [['Initiates', target - 1 - Math.floor(target * 0.4)], ['Neophytes', Math.floor(target * 0.4)]]) {
      const group = index.all.find(node => node.kind === 'group' && node.name === name);
      if (!group) throw new Error('Missing Crusader composition group: ' + name);
      const models = index.all.filter(node => node.kind === 'model' && nodeContains(group, node.id));
      const preferred = models.find(node => nodeReferencesId(node, group.defaultSelectionId)) || models[0];
      let current = models.reduce((total, node) => total + Number(next.selections[node.id] || 0), 0);
      if (current < desired) next.selections[preferred.id] = Number(next.selections[preferred.id] || 0) + desired - current;
      else for (const model of [preferred, ...models.filter(node => node !== preferred)]) {
        const removed = Math.min(current - desired, Number(next.selections[model.id] || 0));
        next.selections[model.id] = Number(next.selections[model.id] || 0) - removed;
        current -= removed;
      }
    }
    return repairDefaultLoadout(unitDefinition, next);
  }


  function setUnitSize(unitDefinition, entry, requestedSize) {
    const state = getUnitSizeState(unitDefinition, entry);
    if (!state.editable) return JSON.parse(JSON.stringify(entry));
    if (state.presets?.length && !state.presets.some(item => Number(item.size) === Number(requestedSize))) {
      throw new Error(`Choose one of the listed ${unitDefinition.name} compositions.`);
    }
    const target = Math.max(state.minimum, Math.min(state.maximum, Math.round(Number(requestedSize))));
    if (!Number.isFinite(target)) throw new Error("Unit size must be a number.");
    const index = buildTreeIndex(unitDefinition);
    if (unitDefinition.marineChaptersWebsiteSource && unitDefinition.name === 'Crusader Squad') return setWebsiteCrusaderSize(unitDefinition, entry, target, index);
    const bundleSized = trySetBundleUnitSize(unitDefinition, entry, target, index);
    if (bundleSized) return bundleSized;
    const records = unitSizeCompositionModelRecords(unitDefinition, entry);
    let next = JSON.parse(JSON.stringify(entry));
    let remaining = target - state.current;
    const preferred = record => {
      const parent = index.parentById.get(record.node.id);
      if (parent?.kind === "group" && nodeReferencesId(record.node, parent.defaultSelectionId)) return 0;
      if (record.selection.defaultCount !== null && record.selection.defaultCount !== undefined) return 1;
      if (record.current > 0) return 2;
      return 3;
    };
    const candidates = [...records].sort((a, b) => preferred(a) - preferred(b));
    if (remaining > 0) {
      for (const record of candidates) {
        const change = Math.min(remaining, record.maximum - record.current);
        if (change <= 0) continue;
        next = unitDefinition.name === "Sword Brethren Squad"
          ? setSwordBrethrenCountPreservingWeapons(unitDefinition, next, record.node, record.current + change, index)
          : setSelection(unitDefinition, next, record.node.id, record.current + change, false);
        record.current += change;
        remaining -= change;
        if (remaining <= 0) break;
      }
    } else if (remaining < 0) {
      for (const record of candidates) {
        const change = Math.min(-remaining, record.current - record.minimum);
        if (change <= 0) continue;
        next = unitDefinition.name === "Sword Brethren Squad"
          ? setSwordBrethrenCountPreservingWeapons(unitDefinition, next, record.node, record.current - change, index)
          : setSelection(unitDefinition, next, record.node.id, record.current - change, false);
        record.current -= change;
        remaining += change;
        if (remaining >= 0) break;
      }
    }
    if (remaining !== 0) throw new Error(`Unable to set unit size to ${target}.`);
    return next;
  }

  function isFallbackMeleeProfile(profile) {
    return /melee weapons$/i.test(profile?.typeName || "")
      && normalizeProfileText(profile?.name) === "close combat weapon";
  }

  function modelHasSelectedReplacementMelee(model, entry, index, unitDefinition) {
    let found = false;
    function visit(node) {
      if (found) return;
      if (
        node !== model
        && nodeIsActive(node, entry, index, unitDefinition, true)
        && actualCount(node, entry) > 0
        && (node.profiles || []).some(profile =>
          /melee weapons$/i.test(profile?.typeName || "") && !isFallbackMeleeProfile(profile)
        )
      ) {
        found = true;
        return;
      }
      for (const child of node.children || []) visit(child);
    }
    visit(model);
    return found;
  }

  function closestModelAncestor(node, index) {
    let current = node;
    while (current) {
      if (current.kind === "model") return current;
      current = index.parentById.get(current.id);
    }
    return null;
  }

  function applyKnownConfiguredProfileCorrections(unitDefinition, entry, index, profiles) {
    if (unitDefinition?.name !== "Helbrute") return profiles;

    const selectedMeleeWeapons = index.all.reduce((total, node) => {
      if (!nodeIsActive(node, entry, index, unitDefinition, true)) return total;
      if (!(node.profiles || []).some(profile =>
        /melee weapons$/i.test(profile?.typeName || "")
        && /^(?:Helbrute fist|Helbrute hammer|Power scourge)$/i.test(profile?.name || "")
      )) return total;
      return total + actualCount(node, entry);
    }, 0);
    if (selectedMeleeWeapons < 2) return profiles;

    return profiles.map(profile => {
      if (!/melee weapons$/i.test(profile?.typeName || "")) return profile;
      if (!/^(?:Helbrute fist|Helbrute hammer|Power scourge)$/i.test(profile?.name || "")) return profile;
      const attacks = Number(profile.characteristics?.A);
      if (!Number.isFinite(attacks)) return profile;
      return {
        ...profile,
        characteristics: { ...profile.characteristics, A: String(attacks + 2) },
        modifiedCharacteristics: [...new Set([...(profile.modifiedCharacteristics || []), "A"])]
      };
    });
  }

  function getConfiguredProfiles(unitDefinition, entry) {
  if (entry?.split) {
    const configured = getConfiguredProfiles(unitDefinition, splitFormationEntry(unitDefinition, entry));
    if (entry.split.cherubHalf !== entry.split.half) {
      for (const key of ["profiles", "abilities", "rules"]) configured[key] = configured[key].filter(p => !/cherub/i.test(p.name || ""));
    }
    const split = entry.split;
    configured.rules.push({ id: "split-formation", name: "Split formation", description: "Squad " + split.label + split.half + " is paired with " + split.label + (split.half === "A" ? "B" : "A") + ". Purchased as one squad; points are recorded on half A." + (split.embarkedHalf === split.half ? " Starts embarked in the assigned Immolator." : " Deploys separately.") + (split.cherubHalf === split.half ? " Cherub is assigned to this half." : "") });
    return configured;
  }
    const index = buildTreeIndex(unitDefinition);
    const profiles = new Map();
    const rules = new Map();
    const modelsWithReplacementMelee = new Set(index.all
      .filter(node => node.kind === "model" && nodeIsActive(node, entry, index, unitDefinition, true))
      .filter(node => modelHasSelectedReplacementMelee(node, entry, index, unitDefinition))
      .map(node => node.id));

    for (const node of index.all) {
      if (!nodeIsActive(node, entry, index, unitDefinition, true)) continue;
      const count = node.kind === "unit"
        ? 1
        : node.kind === "group"
          ? groupCount(node, entry)
          : Number(entry.selections[node.id] || 0);
      if (count <= 0) continue;
      for (const profile of node.profiles || []) {
        const model = closestModelAncestor(node, index);
        if (isFallbackMeleeProfile(profile) && model && modelsWithReplacementMelee.has(model.id)) continue;
        const bearerProfileIds = model
          ? (model.profiles || []).filter(item => item.typeName === "Unit").map(item => item.id).filter(Boolean)
          : [];
        const configuredProfile = bearerProfileIds.length && profile.typeName !== "Unit"
          ? { ...profile, bearerProfileIds }
          : profile;
        const key = profile.typeName === "Unit"
          ? `${profile.typeName}:${profile.name}:${JSON.stringify(profile.characteristics || {})}`
          : profile.id || `${profile.typeName}:${profile.name}`;
        const contribution = count * Number(profile.countMultiplier ?? 1);
        const existing = profiles.get(key);
        if (existing) {
          existing.count += contribution;
          existing.bearerProfileIds = [...new Set([
            ...(existing.bearerProfileIds || []),
            ...(configuredProfile.bearerProfileIds || [])
          ])];
        } else profiles.set(key, { ...configuredProfile, count: contribution });
      }
      for (const rule of node.rules || []) {
        const visibility = { ...node, forceVisible: false, hidden: rule.hidden, modifiers: rule.modifiers || [] };
        if (!effectiveHidden(visibility, entry, index, unitDefinition)) rules.set(rule.id || rule.name, rule);
      }
    }

    const corrected = applyKnownConfiguredProfileCorrections(
      unitDefinition,
      entry,
      index,
      [...profiles.values()].filter(profile => Number(profile.count || 0) > 0)
    );
    const values = mergeDuplicateAbilityProfiles(splitEquippedWoundsProfiles(corrected, index, entry, unitDefinition));
    return {
      profiles: [...values],
      weapons: values.filter(profile => /Weapons$/i.test(profile.typeName || "")),
      units: values.filter(profile => profile.typeName === "Unit"),
      // Datasheets also use non-weapon profile types such as Transport for
      // capacity rules. Keep every non-unit, non-weapon profile so the sheet
      // renderer presents those rules alongside ordinary abilities.
      abilities: values.filter(profile => profile.typeName !== "Unit" && !/Weapons$/i.test(profile.typeName || "")),
      rules: Array.from(rules.values())
    };
  }

  function equippedWoundsCount(model, index, entry, unitDefinition) {
  return index.all.filter(node => node.modelWoundsBonus && closestModelAncestor(node, index)?.id === model.id && nodeIsActive(node, entry, index, unitDefinition, true))
    .reduce((total, node) => total + Number(entry.selections[node.id] || 0), 0);
}

function splitEquippedWoundsProfiles(profiles, index, entry, unitDefinition) {
  return profiles.flatMap(profile => {
    if (profile.typeName !== "Unit") return [profile];
    const models = index.all.filter(node => node.kind === "model" && (node.profiles || []).some(p => p.id === profile.id));
    const count = Math.min(Number(profile.count || 0), models.reduce((total, model) => total + equippedWoundsCount(model, index, entry, unitDefinition), 0));
    if (!count) return [profile];
    return [
      ...(profile.count > count ? [{ ...profile, count: profile.count - count }] : []),
      { ...profile, id: profile.id + "-storm-shield", name: profile.name + " (Storm Shield)", count,
        characteristics: { ...profile.characteristics, W: String(Number(profile.characteristics.W) + 1) } }
    ];
  });
}

function getConfiguredModels(unitDefinition, entry) {
  if (entry?.split) return getConfiguredModels(unitDefinition, splitFormationEntry(unitDefinition, entry));
  const index = buildTreeIndex(unitDefinition);
  return index.all.filter(node => node.kind === "model" && nodeIsActive(node, entry, index, unitDefinition, true)).flatMap(node => {
    const count = Number(entry?.selections?.[node.id] || 0);
    const shields = Math.min(count, equippedWoundsCount(node, index, entry, unitDefinition));
    const equipment = selectedEquipmentLabels(node, entry, index, unitDefinition);
    const baseWounds = Number((node.profiles || []).find(p => p.typeName === "Unit")?.characteristics?.W || 0);
    if (!shields) return [{ id: node.id, name: node.name, count, equipment }];
    return [
      ...(count > shields ? [{ id: node.id, name: node.name, count: count - shields, equipment: equipment.filter(label => !/storm shield/i.test(label)), wounds: baseWounds }] : []),
      { id: node.id + "-storm-shield", name: node.name + " (Storm Shield)", count: shields, equipment: equipment.filter(label => /storm shield/i.test(label)), wounds: baseWounds + 1 }
    ];
  }).filter(model => model.count > 0);
}

function selectedEquipmentLabels(node, entry, index, unitDefinition) {
    const records = collectEquipmentLabelRecords(node, entry, index, unitDefinition);
    const suppressFallbackMelee = modelHasSelectedReplacementMelee(node, entry, index, unitDefinition);
    const counts = new Map();
    for (const record of records) {
      if (!record.name) continue;
      if (suppressFallbackMelee && normalizeProfileText(record.name) === "close combat weapon") continue;
      counts.set(record.name, Number(counts.get(record.name) || 0) + Number(record.count || 0));
    }
    return [...counts.entries()]
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${count > 1 ? `${count}x ` : ""}${name}`);
  }

  function collectEquipmentLabelRecords(node, entry, index, unitDefinition) {
    const labels = (node.defaultEquipment || []).map(name => ({
      name,
      count: Number(entry?.selections?.[node.id] || 0)
    }));
    for (const child of node.children || []) {
      if (!nodeIsActive(child, entry, index, unitDefinition, true)) continue;
      if (child.kind === "group") {
        labels.push(...collectEquipmentLabelRecords(child, entry, index, unitDefinition));
        continue;
      }
      const count = Number(entry?.selections?.[child.id] || 0);
      if (count <= 0) continue;
      const nested = selectedEquipmentLabels(child, entry, index, unitDefinition);
      const suffix = nested.length ? ` (${nested.join(", ")})` : "";
      labels.push({ name: `${child.name}${suffix}`, count });
      for (const replaced of child.replacesEquipment || []) {
        labels.push({ name: replaced, count: -count });
      }
    }
    return labels;
  }

  function normalizeProfileText(value) {
    return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function mergeDuplicateAbilityProfiles(profiles) {
    const output = [];
    const abilityByName = new Map();
    for (const profile of profiles) {
      if (profile.typeName !== "Abilities") {
        output.push(profile);
        continue;
      }
      const key = normalizeProfileText(profile.name);
      const existingIndex = abilityByName.get(key);
      if (existingIndex === undefined) {
        abilityByName.set(key, output.length);
        output.push(profile);
        continue;
      }
      const existing = output[existingIndex];
      const existingDescription = normalizeProfileText(existing.characteristics?.Description);
      const nextDescription = normalizeProfileText(profile.characteristics?.Description);
      const preferNext = nextDescription.length > existingDescription.length
        || /has (?:a |an |the )?\w* characteristic of/i.test(profile.characteristics?.Description || "");
      output[existingIndex] = {
        ...(preferNext ? profile : existing),
        id: existing.id || profile.id,
        count: Math.max(Number(existing.count || 0), Number(profile.count || 0)),
        bearerProfileIds: [...new Set([
          ...(existing.bearerProfileIds || []),
          ...(profile.bearerProfileIds || [])
        ])]
      };
    }
    return output;
  }

  function selectedCount(rosterEntry, selectionId) {
    if (selectionId === "model") {
      const modelIds = rosterEntry?.context?.modelSelectionIds;
      const values = Array.isArray(modelIds)
        ? modelIds.map(id => rosterEntry?.selections?.[id])
        : Object.values(rosterEntry?.selections || {});
      return values.reduce((sum, value) => sum + (Number.isFinite(Number(value)) ? Number(value) : 0), 0);
    }
    const value = rosterEntry?.selections?.[selectionId];
    return Number.isFinite(Number(value)) ? Number(value) : 0;
  }

  function compositionCount(unitDefinition, rosterEntry, selection) {
    const occurrenceIds = [];
    function visit(node) {
      if (!node) return;
      if (node.kind === "model" && node.definitionId === selection.id && node.id) occurrenceIds.push(node.id);
      for (const child of node.children || []) visit(child);
    }
    visit(unitDefinition?.selectionTree);
    if (occurrenceIds.some(id => Object.prototype.hasOwnProperty.call(rosterEntry?.selections || {}, id))) {
      return occurrenceIds.reduce((sum, id) => sum + selectedCount(rosterEntry, id), 0);
    }
    if (Object.prototype.hasOwnProperty.call(rosterEntry?.selections || {}, selection.id)) return selectedCount(rosterEntry, selection.id);
    if (selection.source === "self-model") return Number(selection.defaultCount ?? selection.min ?? 1);
    return 0;
  }

  function validateRosterEntry(unitDefinition, rosterEntry) {
    const errors = [];
    if (!unitDefinition || rosterEntry?.unitId !== unitDefinition.id) {
      errors.push("Roster entry unitId does not match the unit definition.");
      return errors;
    }
    if (hasTreeSelections(unitDefinition, rosterEntry)) {
      return validateLoadout(unitDefinition, rosterEntry).map(error =>
        `${error.name}: ${error.actual} selected; ${error.type}imum is ${error.limit}.`
      );
    }
    for (const selection of unitDefinition.composition || []) {
      const count = compositionCount(unitDefinition, rosterEntry, selection);
      if (selection.min !== null && count < selection.min) errors.push(`${selection.name}: ${count} selected; minimum is ${selection.min}.`);
      if (selection.max !== null && count > selection.max) errors.push(`${selection.name}: ${count} selected; maximum is ${selection.max}.`);
    }
    for (const group of unitDefinition.compositionConstraints || []) {
      const count = (group.selectionIds || []).reduce((sum, id) => sum + selectedCount(rosterEntry, id), 0);
      if (group.min !== null && count < group.min) errors.push(`${group.name}: ${count} models selected; minimum is ${group.min}.`);
      if (group.max !== null && count > group.max) errors.push(`${group.name}: ${count} models selected; maximum is ${group.max}.`);
    }
    return errors;
  }

  function hasTreeSelections(unitDefinition, rosterEntry) {
    const selections = rosterEntry?.selections || {};
    let found = false;
    function visit(node) {
      if (!node || found) return;
      if (Object.prototype.hasOwnProperty.call(selections, node.id)) {
        found = true;
        return;
      }
      for (const child of node.children || []) visit(child);
    }
    visit(unitDefinition?.selectionTree);
    return found;
  }

  function evaluatePricingCondition(condition, rosterEntry) {
    if (condition?.kind === "context-instance") {
      const present = new Set(rosterEntry?.context?.instanceOf || []).has(condition.targetId);
      return condition.operator === "instanceOf" ? present : !present;
    }
    if (condition?.kind === "roster-copy-count") {
      return compareNumbers(Number(rosterEntry?.context?.previousCopies || 0), condition.operator, Number(condition.value));
    }
    if (!condition || condition.kind !== "selection-count") return false;
    const actual = selectedCount(rosterEntry, condition.selectionId);
    return compareNumbers(actual, condition.operator, Number(condition.value));
  }

  function compareNumbers(actual, operator, expected) {
    if (operator === "atLeast") return actual >= expected;
    if (operator === "atMost") return actual <= expected;
    if (operator === "equalTo") return actual === expected;
    if (operator === "notEqualTo") return actual !== expected;
    if (operator === "greaterThan") return actual > expected;
    if (operator === "lessThan") return actual < expected;
    return false;
  }

  function evaluatePricingTree(tree, rosterEntry) {
    if (!tree) return true;
    if (["selection-count", "context-instance", "roster-copy-count"].includes(tree.kind)) return evaluatePricingCondition(tree, rosterEntry);
    const children = Array.isArray(tree.conditions) ? tree.conditions : [];
    if (tree.kind === "all") return children.every(item => evaluatePricingTree(item, rosterEntry));
    if (tree.kind === "any") return children.some(item => evaluatePricingTree(item, rosterEntry));
    return false;
  }

  function selectedTreePointAdjustments(unitDefinition, rosterEntry) {
    const adjustments = [];
    function visit(node) {
      if (!node) return;
      if (!["unit", "group", "model"].includes(node.kind)) {
        const count = selectedCount(rosterEntry, node.id);
        const points = Number(node.points || 0);
        if (count > 0 && points) {
          adjustments.push({
            selectionId: node.id,
            name: node.name,
            count,
            points,
            value: count * points
          });
        }
      }
      for (const child of node.children || []) visit(child);
    }
    visit(unitDefinition?.selectionTree);
    return adjustments;
  }

  function normalizedMfmName(value) {
    return String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function matchesMfmComposition(row, unitDefinition, rosterEntry) {
    const selections = unitDefinition?.composition || [];
    if (row.modelCount !== null && row.modelCount !== undefined) {
      return selections.reduce((sum, selection) => sum + selectedCount(rosterEntry, selection.id), 0) === Number(row.modelCount);
    }
    if (!Array.isArray(row.composition) || !row.composition.length) return true;
    const wanted = new Map(row.composition.map(item => [normalizedMfmName(item.name).replace(/s$/, ""), Number(item.count)]));
    return selections.every(selection => selectedCount(rosterEntry, selection.id) === Number(wanted.get(normalizedMfmName(selection.name).replace(/s$/, "")) || 0));
  }

  function matchingMfmRow(unitDefinition, rosterEntry) {
    const previousCopies = Number(rosterEntry?.context?.previousCopies || 0);
    const context = rosterEntry?.context?.mfmContext || null;
    const eligibleRows = (unitDefinition?.pricing?.mfmRows || []).filter(row => {
      if (row.context && row.context !== context) return false;
      if (previousCopies < Number(row.copies?.min || 0)) return false;
      if (row.copies?.max !== null && row.copies?.max !== undefined && previousCopies > Number(row.copies.max)) return false;
      return true;
    });
    const exact = eligibleRows.find(row => matchesMfmComposition(row, unitDefinition, rosterEntry));
    if (exact) return exact;
    const modelCount = (unitDefinition?.composition || [])
      .reduce((sum, selection) => sum + selectedCount(rosterEntry, selection.id), 0);
    return eligibleRows
      .filter(row => row.modelCount !== null && row.modelCount !== undefined && Number(row.modelCount) >= modelCount)
      .sort((left, right) => Number(left.modelCount) - Number(right.modelCount))[0] || null;
  }

  function calculateEntryPoints(unitDefinition, rosterEntry) {
  if (rosterEntry?.split) {
    const base = { ...rosterEntry }; delete base.split;
    const result = calculateEntryPoints(unitDefinition, base);
    return { ...result, points: rosterEntry.split.half === "B" ? 0 : result.points };
  }
    const effectiveEntry = {
      ...rosterEntry,
      context: {
        ...rosterEntry?.context,
        instanceOf: [
          unitDefinition?.source?.catalogueId,
          unitDefinition?.source?.selectionCatalogueId,
          String(unitDefinition?.selectionKey || "").split(":")[0] || null,
          ...(unitDefinition?.categoryIds || []),
          ...(rosterEntry?.context?.instanceOf || [])
        ].filter(Boolean),
        modelSelectionIds: (unitDefinition.composition || []).map(item => item.id)
      }
    };
    for (const selection of unitDefinition.composition || []) {
      effectiveEntry.selections[selection.id] = compositionCount(unitDefinition, rosterEntry, selection);
    }
    for (const group of unitDefinition.compositionConstraints || []) {
      effectiveEntry.selections[group.id] = (group.selectionIds || []).reduce((sum, id) => sum + selectedCount(effectiveEntry, id), 0);
    }

    const mfmRow = matchingMfmRow(unitDefinition, effectiveEntry);
    let points = mfmRow ? Number(mfmRow.points) : Number(unitDefinition?.pricing?.base || 0);
    const applied = [{ source: mfmRow?.source || unitDefinition?.pricing?.baseSource || "bsdata", operation: mfmRow ? "set" : "base", value: points }];

    for (const selection of mfmRow ? [] : (unitDefinition.composition || [])) {
      const value = selectedCount(effectiveEntry, selection.id) * Number(selection.points || 0);
      if (!value) continue;
      points += value;
      applied.push({ source: "bsdata-selection", operation: "increment", value, selectionId: selection.id });
    }
    for (const modifier of mfmRow ? [] : (unitDefinition?.pricing?.modifiers || [])) {
      if (modifier.supported === false || !evaluatePricingTree(modifier.when, effectiveEntry)) continue;
      const value = Number(modifier.value);
      if (modifier.operation === "set") points = value;
      else if (modifier.operation === "increment") points += value;
      else if (modifier.operation === "decrement") points -= value;
      else if (modifier.operation === "multiply") points *= value;
      else continue;
      applied.push({ source: modifier.source, operation: modifier.operation, value, raw: modifier.raw });
    }
    for (const adjustment of selectedTreePointAdjustments(unitDefinition, effectiveEntry)) {
      points += adjustment.value;
      applied.push({
        source: "bsdata-selection-tree",
        operation: "increment",
        value: adjustment.value,
        selectionId: adjustment.selectionId,
        name: adjustment.name,
        count: adjustment.count,
        points: adjustment.points
      });
    }

    return {
      points,
      applied,
      validationErrors: validateRosterEntry(unitDefinition, rosterEntry)
    };
  }

  window.RosterEngine = {
    getSplitModelPool,
    splitFormationEntry,
    splitFormationErrors,
    createDefaultRosterEntry,
    normalizeRosterEntry,
    getConfiguredUnitName,
    getOptionStates,
    getUnitSizeState,
    setSelection,
    setUnitSize,
    getConfiguredModels,
    getConfiguredProfiles,
    validateLoadout,
    calculateEntryPoints
  };
})();
