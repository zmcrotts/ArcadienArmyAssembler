"use strict";
function renderMobileLinkedGroups(groups) {
  const seen = new Set();
  return groups.map(group => {
    const item = roster.find(r => r.instanceId === (group.bodyguard?.instanceId || group.entries[0]?.instanceId));
    const split = group.displayKind === "attached-leader" ? null : item?.entry.split;
    if (!split) return renderMobileRosterGroup(group);
    if (seen.has(split.groupId)) return "";
    seen.add(split.groupId);
    const members = groups.filter(g => g.displayKind !== "attached-leader" && roster.find(r => r.instanceId === (g.bodyguard?.instanceId || g.entries[0]?.instanceId))?.entry.split?.groupId === split.groupId);
    const parent = splitSquadMembers(item).find(r => r.entry.split.half === "A") || item;
    return '<section class="splitSquadPanel"><b class="splitSquadHeader">' + escapeHtml(item.unitPackage.name) + " · Squad " + split.label + " · " + entryPoints(parent) + " pts · Split via Immolator</b>" + members.map(renderMobileRosterGroup).join("") + "</section>";
  }).join("");
}


function splitSquadEligible(item) {
  return /adepta sororitas/i.test(item.unitPackage.faction || "")
    && /^(Battle Sisters Squad|Dominion Squad|Sisters Novitiate Squad|Novitiate Squad)$/i.test(item.unitPackage.name);
}

function splitSquadTransports(item) {
  const groupId = item.entry.split?.groupId;
  return roster.filter(r => /^Immolator$/i.test(r.unitPackage.name)
    && !roster.some(other => other.entry.split?.half === "A" && other.entry.split.groupId !== groupId && other.entry.split.transportId === r.instanceId));
}

function createSplitSquad(item, transportId) {
  if (!splitSquadEligible(item) || item.entry.split) return;
  if (!splitSquadTransports(item).some(t => t.instanceId === transportId)) throw new Error("Choose an available Immolator.");
  if (engine.validateLoadout(item.unitPackage.definition, item.entry).length) throw new Error("Finish the purchased squad's loadout before splitting it.");
  const pool = engine.getSplitModelPool(item.unitPackage.definition, item.entry);
  if (pool.length < 2) throw new Error("This squad cannot be divided.");
  const used = new Set(roster.map(r => r.entry.split?.label));
  let label = 1; while (used.has(label)) label++;
  const partner = createRosterEntry(item.unitPackage);
  const split = { groupId: item.instanceId, label, half: "A", aModels: pool.map((_, i) => i).slice(0, Math.ceil(pool.length / 2)), cherubHalf: [...engine.getConfiguredProfiles(item.unitPackage.definition, item.entry).abilities, ...engine.getConfiguredProfiles(item.unitPackage.definition, item.entry).rules].some(p => /cherub/i.test(p.name)) ? "A" : null, embarkedHalf: "B", transportId };
  item.entry.split = split;
  partner.entry = JSON.parse(JSON.stringify(item.entry));
  partner.entry.instanceId = partner.instanceId;
  partner.entry.split.half = "B";
  roster.splice(roster.indexOf(item) + 1, 0, partner);
}

function splitSquadMembers(item) {
  return roster.filter(r => r.entry.split?.groupId === item.entry.split?.groupId && r.entry.split);
}

function updateSplitSquad(item, update) {
  for (const member of splitSquadMembers(item)) member.entry.split = { ...member.entry.split, ...JSON.parse(JSON.stringify(update)) };
}

function reuniteSplitSquad(item) {
  const members = splitSquadMembers(item);
  const first = members.find(r => r.entry.split.half === "A");
  if (!first) return;
  const memberIds = new Set(members.map(r => r.instanceId));
  armyState.attachments = (armyState.attachments || []).filter(a => !memberIds.has(a.targetInstanceId));
  roster = roster.filter(r => !memberIds.has(r.instanceId) || r === first);
  delete first.entry.split;
  armyState = armyEngine.pruneArmyStateForRoster(armyState, roster);
  selectedInstanceId = first.instanceId; selectedPanel = "unit";
}

function splitSquadNotes(item) {
  const s = item.entry.split;
  if (!s) return "";
  const transport = roster.find(r => r.instanceId === s.transportId);
  return "Squad " + s.label + s.half + " · paired with " + s.label + (s.half === "A" ? "B" : "A")
    + (s.embarkedHalf === s.half ? " · Embarked in " + (transport ? rosterUnitPlainTextLabel(transport) : "missing Immolator") : " · Deployed separately")
    + (s.cherubHalf === s.half ? " · Cherub assigned here" : "");
}

function renderSplitSquadControl(item) {
  if (!splitSquadEligible(item) && !item.entry.split) return "";
  const s = item.entry.split;
  const transports = splitSquadTransports(item);
  if (!s) return '<section class="sidebarGroup splitSquadEditor"><b>Split squad</b><p>Divide this purchased squad into two linked formation units.</p>'
    + '<select id="splitTransport" aria-label="Immolator for split squad">' + transports.map(t => '<option value="' + escapeHtml(t.instanceId) + '">' + escapeHtml(rosterUnitPlainTextLabel(t)) + '</option>').join("") + '</select>'
    + '<button type="button" data-create-split="' + escapeHtml(item.instanceId) + '"' + (transports.length ? "" : " disabled") + '>Split via Immolator</button>'
    + (transports.length ? "" : '<p>Add an available Immolator to enable splitting.</p>') + '</section>';
  const pool = engine.getSplitModelPool(item.unitPackage.definition, item.entry);
  const inA = new Set(s.aModels);
  const base = { ...item.entry }; delete base.split;
  const hasCherub = [...engine.getConfiguredProfiles(item.unitPackage.definition, base).abilities, ...engine.getConfiguredProfiles(item.unitPackage.definition, base).rules].some(p => /cherub/i.test(p.name));
  return '<section class="sidebarGroup splitSquadEditor" data-split-editor="' + escapeHtml(item.instanceId) + '">'
    + '<b>' + escapeHtml(item.unitPackage.name) + ' · Squad ' + s.label + ' · ' + entryPoints(splitSquadMembers(item).find(r => r.entry.split.half === "A") || item) + ' pts purchased once</b>'
    + '<p>' + escapeHtml(splitSquadNotes(item)) + '</p><p>Allocate each equipped model to A or B. Reunite to change the purchased loadout; leaders will be detached.</p>'
    + '<p><b>' + s.label + 'A: ' + inA.size + ' models · ' + s.label + 'B: ' + (pool.length - inA.size) + ' models</b></p>'
    + pool.map((model, i) => '<label class="splitModelRow"><span>' + escapeHtml(model.name) + '<small>' + escapeHtml(model.equipment.join(", ")) + '</small></span><select data-split-model="' + i + '" aria-label="Half for ' + escapeHtml(model.name) + ' ' + (i + 1) + '"><option value="A"' + (inA.has(i) ? " selected" : "") + '>' + s.label + 'A</option><option value="B"' + (!inA.has(i) ? " selected" : "") + '>' + s.label + 'B</option></select></label>').join("")
    + '<label>Immolator <select data-split-field="transportId">' + (transports.some(t => t.instanceId === s.transportId) ? "" : '<option value="">Choose an Immolator</option>') + transports.map(t => '<option value="' + escapeHtml(t.instanceId) + '"' + (t.instanceId === s.transportId ? " selected" : "") + '>' + escapeHtml(rosterUnitPlainTextLabel(t)) + '</option>').join("") + '</select></label>'
    + '<label>Starts embarked <select data-split-field="embarkedHalf">' + ["A", "B"].map(h => '<option' + (s.embarkedHalf === h ? " selected" : "") + '>' + h + '</option>').join("") + '</select></label>'
    + (hasCherub ? '<label>Cherub <select data-split-field="cherubHalf">' + ["A", "B"].map(h => '<option' + (s.cherubHalf === h ? " selected" : "") + '>' + h + '</option>').join("") + '</select></label>' : "")
    + '<button type="button" data-reunite-split="' + escapeHtml(item.instanceId) + '">Reunite squad</button></section>';
}

function bindSplitSquadInputs() {
  for (const button of document.querySelectorAll("[data-create-split]")) button.onclick = () => {
    const item = roster.find(r => r.instanceId === button.dataset.createSplit);
    try { createSplitSquad(item, document.getElementById("splitTransport").value); render(); } catch (e) { alert(e.message); }
  };
  for (const button of document.querySelectorAll("[data-reunite-split]")) button.onclick = () => {
    reuniteSplitSquad(roster.find(r => r.instanceId === button.dataset.reuniteSplit)); render();
  };
  for (const editor of document.querySelectorAll("[data-split-editor]")) {
    const item = roster.find(r => r.instanceId === editor.dataset.splitEditor);
    for (const select of editor.querySelectorAll("[data-split-model]")) select.onchange = () => {
      const aModels = [...editor.querySelectorAll("[data-split-model]")].filter(s => s.value === "A").map(s => Number(s.dataset.splitModel));
      updateSplitSquad(item, { aModels }); render();
    };
    for (const select of editor.querySelectorAll("[data-split-field]")) select.onchange = () => {
      updateSplitSquad(item, { [select.dataset.splitField]: select.value }); render();
    };
  }
}

function splitSquadWarnings() {
  const warnings = [];
  for (const item of roster.filter(r => r.entry.split?.half === "A")) {
    const s = item.entry.split, pair = splitSquadMembers(item);
    const warn = text => warnings.push({ ok: false, code: "SPLIT_FORMATION", text: item.unitPackage.name + " · Squad " + s.label + ": " + text });
    if (pair.length !== 2) warn("A linked half is missing.");
    const transport = roster.find(r => r.instanceId === s.transportId && /^Immolator$/i.test(r.unitPackage.name));
    if (!transport) warn("Choose an Immolator for the embarked half.");
    const embarked = pair.find(r => r.entry.split.half === s.embarkedHalf);
    if (embarked) {
      const leaders = (armyState.attachments || []).filter(a => a.targetInstanceId === embarked.instanceId).map(a => roster.find(r => r.instanceId === a.leaderInstanceId)).filter(Boolean);
      const capacity = [embarked, ...leaders].reduce((n, r) => n + engine.getConfiguredModels(r.unitPackage.definition, r.entry).reduce((v, m) => v + m.count, 0), 0);
      if (capacity > 6) warn("The embarked half and its leaders total " + capacity + " models; the Immolator holds 6.");
    }
    if (roster.some(r => r !== item && r.entry.split?.half === "A" && r.entry.split.transportId === s.transportId)) warn("This Immolator is already enabling another split.");
  }
  return warnings;
}



const engineData = window.ROSTER_ENGINE_DATA;
const engine = window.RosterEngine;
const armyEngine = window.ArmyEngine;
const newRecruitImport = window.NewRecruitImport;
const rosterDocument = window.RosterDocument;
const rosterShareCode = window.RosterShareCode;
const rosterQr = window.RosterQr;
const rosterSheets = window.RosterSheets;
const catalogueSections = window.CatalogueSections;
const activeTestProfile = new URLSearchParams(window.location.search).get("aaaTestProfile") || "";

const startScreen = document.getElementById("startScreen");
const builderShell = document.getElementById("builderShell");
const newRosterModal = document.getElementById("newRosterModal");
const newRosterForm = document.getElementById("newRosterForm");
const deleteRosterModal = document.getElementById("deleteRosterModal");
const deleteRosterMessage = document.getElementById("deleteRosterMessage");
const shareCodeModal = document.getElementById("shareCodeModal");
const shareCodeInput = document.getElementById("shareCodeInput");
const chooseRosterImportFile = document.getElementById("chooseRosterImportFile");
const qrShareModal = document.getElementById("qrShareModal");
const qrShareImage = document.getElementById("qrShareImage");
const qrShareRosterName = document.getElementById("qrShareRosterName");
const qrImportModal = document.getElementById("qrImportModal");
const qrImportMessage = document.getElementById("qrImportMessage");
const discordExportModal = document.getElementById("discordExportModal");
const discordExportPreview = document.getElementById("discordExportPreview");
const discordListStyle = document.getElementById("discordListStyle");
const exportFormatButtons = document.getElementById("exportFormatButtons");
const discordMultilineHeader = document.getElementById("discordMultilineHeader");
const discordCombineIdentical = document.getElementById("discordCombineIdentical");
const discordHideSubunits = document.getElementById("discordHideSubunits");
const discordHideBullets = document.getElementById("discordHideBullets");
const discordHidePoints = document.getElementById("discordHidePoints");
const discordCustomColors = document.getElementById("discordCustomColors");
const discordUnitColor = document.getElementById("discordUnitColor");
const discordPointsColor = document.getElementById("discordPointsColor");
const exportPdfUnits = document.getElementById("exportPdfUnits");
const factionSelect = document.getElementById("factionSelect");
const subfactionSelect = document.getElementById("subfactionSelect");
const subfactionControl = document.getElementById("subfactionControl");
const factionReference = document.getElementById("factionReference");
const subfactionReference = document.getElementById("subfactionReference");
const headerFactionMark = document.getElementById("headerFactionMark");
const headerFactionIcon = document.getElementById("headerFactionIcon");
const builderLayout = document.getElementById("builderLayout");
const availableUnitsPanel = document.getElementById("availableUnitsPanel");
const unitList = document.getElementById("unitList");
const mobileUnitAddList = document.getElementById("mobileUnitAddList");
const rosterList = document.getElementById("rosterList");
const details = document.getElementById("details");
const detailsPanel = document.querySelector(".detailsPanel");
const pointsTotal = document.getElementById("pointsTotal");
const pointsLimitInput = document.getElementById("pointsLimit");
const unitSearch = document.getElementById("unitSearch");
const availableUnitsTitle = document.getElementById("availableUnitsTitle");
const toggleAvailableUnits = document.getElementById("toggleAvailableUnits");
const closeMobileDetails = document.getElementById("closeMobileDetails");
const mobileSheetBackdrop = document.getElementById("mobileSheetBackdrop");
const rosterNameInput = document.getElementById("rosterName");
const mobileShell = document.getElementById("mobileShell");
const mobileRosterName = document.getElementById("mobileRosterName");
const mobileFactionLabel = document.getElementById("mobileFactionLabel");
const mobilePointsTotal = document.getElementById("mobilePointsTotal");
const mobileRosterList = document.getElementById("mobileRosterList");
const mobileShowLists = document.getElementById("mobileShowLists");
const mobileOpenMenu = document.getElementById("mobileOpenMenu");
const mobileAddUnit = document.getElementById("mobileAddUnit");
const mobileSaveRoster = document.getElementById("mobileSaveRoster");
const mobileExportRoster = document.getElementById("mobileExportRoster");
const mobileShareModal = document.getElementById("mobileShareModal");
const mobileIncludeSheetReferences = document.getElementById("mobileIncludeSheetReferences");
const mobilePlayMode = document.getElementById("mobilePlayMode");
const desktopPlayMode = document.getElementById("desktopPlayMode");
const rosterSavesSelect = document.getElementById("rosterSaves");
const importJsonFile = document.getElementById("importJsonFile");
const exportMenuToggle = document.getElementById("exportMenuToggle");
const exportMenuPanel = document.getElementById("exportMenuPanel");
const includeSheetReferences = document.getElementById("includeSheetReferences");
const standardRosterLayout = document.getElementById("standardRosterLayout");
const customRosterLayout = document.getElementById("customRosterLayout");
const lightTheme = document.getElementById("lightTheme");
const darkTheme = document.getElementById("darkTheme");
const customTheme = document.getElementById("customTheme");
const customThemeModal = document.getElementById("customThemeModal");
const updateModal = document.getElementById("updateModal");
const updateMessage = document.getElementById("updateMessage");
const updateDetail = document.getElementById("updateDetail");
const updateProgress = document.getElementById("updateProgress");
const installUpdate = document.getElementById("installUpdate");
const customThemeInputs = Object.freeze({
  canvas: document.getElementById("customThemeCanvas"),
  surface: document.getElementById("customThemeSurface"),
  raised: document.getElementById("customThemeRaised"),
  text: document.getElementById("customThemeText"),
  accent: document.getElementById("customThemeAccent")
});

const CUSTOM_THEME_STORAGE_KEY = "engineCustomThemeV1";
const DEFAULT_CUSTOM_THEME = Object.freeze({
  canvas: "#101417",
  surface: "#171d21",
  raised: "#20282d",
  text: "#cbd5d9",
  accent: "#0f8290"
});

const DEFAULT_CATALOGUE_PREFERENCES = {
  agents: true,
  imperialKnights: false,
  chaosKnights: false,
  chaosDaemons: false,
  astraMilitarum: false,
  titans: false,
  unaligned: false,
  legends: true,
  crucible: false
};
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_IMPORT_RECORDS = 500;
const MAX_ROSTER_ENTRIES_PER_IMPORT = 2000;
const ROSTER_TOMBSTONE_KEY = "arcadienRosterSyncTombstonesV1";
const SAVED_ROSTER_FACTION_ICONS = Object.freeze({
  "Imperium - Adepta Sororitas": "adepta-sororitas.svg",
  "Imperium - Adeptus Custodes": "adeptus-custodes.svg",
  "Imperium - Adeptus Mechanicus": "adeptus-mechanicus.svg",
  "Imperium - Agents of the Imperium": "agents-of-the-imperium.svg",
  "Imperium - Astra Militarum": "astra-militarum.svg",
  "Imperium - Grey Knights": "grey-knights.svg",
  "Imperium - Imperial Knights": "imperial-knights.svg",
  "Imperium - Adeptus Astartes - Space Marines": "space-marines.svg",
  "Imperium - Adeptus Astartes - Black Templars": "black-templars.svg",
  "Imperium - Adeptus Astartes - Blood Angels": "blood-angels.svg",
  "Imperium - Adeptus Astartes - Dark Angels": "dark-angels.svg",
  "Imperium - Adeptus Astartes - Deathwatch": "deathwatch.svg",
  "Imperium - Adeptus Astartes - Imperial Fists": "imperial-fists.svg",
  "Imperium - Adeptus Astartes - Iron Hands": "iron-hands.svg",
  "Imperium - Adeptus Astartes - Raven Guard": "raven-guard.svg",
  "Imperium - Adeptus Astartes - Salamanders": "salamanders.svg",
  "Imperium - Adeptus Astartes - Space Wolves": "space-wolves.svg",
  "Imperium - Adeptus Astartes - Ultramarines": "ultramarines.svg",
  "Imperium - Adeptus Astartes - White Scars": "white-scars.svg",
  "Chaos - Chaos Daemons": "chaos-daemons.svg",
  "Chaos - Chaos Knights": "chaos-knights.svg",
  "Chaos - Chaos Space Marines": "chaos-space-marines.svg",
  "Chaos - Death Guard": "death-guard.svg",
  "Chaos - Emperor's Children": "emperors-children.svg",
  "Chaos - Thousand Sons": "thousand-sons.svg",
  "Chaos - World Eaters": "world-eaters.svg",
  "Xenos - Aeldari": "aeldari.svg",
  "Xenos - Drukhari": "drukhari.svg",
  "Xenos - Genestealer Cults": "genestealer-cults.svg",
  "Xenos - Leagues of Votann": "leagues-of-votann.svg",
  "Xenos - Necrons": "necrons.svg",
  "Xenos - Orks": "orks.svg",
  "Xenos - T'au Empire": "tau-empire.svg",
  "Xenos - Tyranids": "tyranids.svg"
});

let currentFaction = "";
let currentSubfaction = "";
let roster = [];
let rosterRecoveryWarnings = [];
let selectedInstanceId = null;
let selectedPanel = "configuration";
let searchText = "";
let armyState = null;
let cataloguePreferences = loadCataloguePreferences();
let currentRosterSaveId = null;
let lastSavedRosterSnapshot = null;
let pendingDeleteRosterId = null;
let availableUnitsCollapsed = loadAvailableUnitsCollapsed();
const sidebarDisclosureState = {};
const unitSectionDisclosureState = {};
let appMode = "library";
let libraryTab = "lists";
let crusadeEditorId = null;
let crusadeEditorSaveQueue = Promise.resolve();
let savedRosterSearchText = "";
let savedRosterFactionFilter = "";
let savedRosterSortMode = "edited-desc";
let savedRosterGroupByFaction = false;
let savedRosterFiltersOpen = false;
let newRosterDraft = null;
let compactorSkippableWargear = {};
let lastDiscordExportText = "";
const factionLoadPromises = {};
let rosterDisplay = defaultRosterDisplay();
let pendingRosterSectionFocusKey = null;
let rulePopupCounter = 0;
let transientMessageTimer = null;
let syncStatus = null;
let syncActionInFlight = false;
let rosterStorageWarning = null;
let rosterStorageReadFailed = false;
let mobileSheet = null;
let mobileDetailsReturnSheet = null;
let mobileAddSectionFilter = null;
let mobileAddKeywordFilter = "";
const mobileRosterSectionDisclosureState = {};
const mobileAddSectionDisclosureState = {};
let rosterAutosaveTimer = null;
let currentQrImportUrl = "";
let currentQrRosterName = "";
let pendingQrImport = null;
let customThemeEditorPrevious = null;
let customThemeEditorTrigger = null;
let availableAppUpdate = null;
const buttonFeedbackState = new WeakMap();

const PUBLIC_RELEASE_MANIFEST = "https://arcadienarmyassembler.pages.dev/public-release.json";
const PUBLIC_RELEASE_API = "https://api.github.com/repos/zmcrotts/ArcadienArmyAssembler/releases/latest";
const PUBLIC_DOWNLOAD_PAGE = "https://arcadienarmyassembler.pages.dev/download";

function installButtonFeedback() {
  document.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    button.classList.remove("buttonFeedbackPulse");
    requestAnimationFrame(() => button.classList.add("buttonFeedbackPulse"));
    window.setTimeout(() => button.classList.remove("buttonFeedbackPulse"), 260);
  });
}

function showButtonSuccess(button, label) {
  if (!button) return;
  const existing = buttonFeedbackState.get(button);
  if (existing) window.clearTimeout(existing.timer);
  const original = existing?.original || button.innerHTML;
  button.classList.add("buttonFeedbackSuccess");
  button.textContent = label;
  const timer = window.setTimeout(() => {
    if (button.isConnected) {
      button.innerHTML = original;
      button.classList.remove("buttonFeedbackSuccess");
    }
    buttonFeedbackState.delete(button);
  }, 1250);
  buttonFeedbackState.set(button, { original, timer });
}

function showSaveButtonSuccess() {
  showButtonSuccess(document.getElementById("saveRoster"), "Saved ✓");
  showButtonSuccess(document.getElementById("mobileSaveRoster"), "Saved ✓");
}

function compareAppVersions(left, right) {
  const a = String(left || "").split(".").map(value => Number.parseInt(value, 10) || 0);
  const b = String(right || "").split(".").map(value => Number.parseInt(value, 10) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if ((a[index] || 0) !== (b[index] || 0)) return (a[index] || 0) > (b[index] || 0) ? 1 : -1;
  }
  return 0;
}

function setUpdateProgress(received, total) {
  updateProgress.hidden = false;
  if (Number(total) > 0) {
    updateProgress.max = Number(total);
    updateProgress.value = Math.min(Number(received) || 0, Number(total));
    updateDetail.textContent = `Downloaded ${Math.round((Number(received) || 0) / 1024 / 1024)} of ${Math.round(Number(total) / 1024 / 1024)} MB`;
  } else {
    updateProgress.removeAttribute("value");
    updateDetail.textContent = `Downloaded ${Math.round((Number(received) || 0) / 1024 / 1024)} MB`;
  }
}

function closeUpdateModal() {
  updateModal.hidden = true;
}

function showUpdateResult(result) {
  availableAppUpdate = result?.state === "available" ? result : null;
  updateProgress.hidden = true;
  updateProgress.removeAttribute("value");
  installUpdate.hidden = !availableAppUpdate;
  if (availableAppUpdate) {
    updateMessage.textContent = `Version ${result.version} is available. You have ${result.currentVersion}.`;
    updateDetail.textContent = "The download will be verified, then your device's normal installer will open.";
    installUpdate.textContent = result.browserOnly ? "Open Download Page" : "Download and Install";
  } else {
    updateMessage.textContent = `You're up to date${result?.currentVersion ? ` (version ${result.currentVersion})` : ""}.`;
    updateDetail.textContent = "";
  }
}

function receiveUpdateEvent(result) {
  if (!result || typeof result !== "object") return;
  if (result.state === "downloading") {
    updateMessage.textContent = "Downloading update…";
    installUpdate.hidden = true;
    setUpdateProgress(result.received, result.total);
  } else if (result.state === "error") {
    updateMessage.textContent = "The update could not be completed.";
    updateDetail.textContent = result.message || "Please try again.";
    updateProgress.hidden = true;
    installUpdate.hidden = !availableAppUpdate;
  } else if (result.state === "installing") {
    updateMessage.textContent = "The installer is opening.";
    updateDetail.textContent = "Follow your device's normal installation prompts.";
    updateProgress.hidden = true;
  } else {
    showUpdateResult(result);
  }
}

async function checkForAppUpdate() {
  updateModal.hidden = false;
  updateMessage.textContent = "Checking for the latest release…";
  updateDetail.textContent = "";
  updateProgress.hidden = true;
  installUpdate.hidden = true;
  availableAppUpdate = null;
  try {
    if (window.desktopUpdates?.check) return receiveUpdateEvent(await window.desktopUpdates.check());
    if (window.AndroidUpdates?.checkForUpdates) return window.AndroidUpdates.checkForUpdates();
    const response = await fetch(PUBLIC_RELEASE_MANIFEST, { cache: "no-store" });
    let update = null;
    if (response.ok) {
      update = (await response.json())?.ios;
    } else {
      const releaseResponse = await fetch(PUBLIC_RELEASE_API, { cache: "no-store", headers: { Accept: "application/vnd.github+json" } });
      if (!releaseResponse.ok) throw new Error(`The update server returned ${releaseResponse.status}.`);
      const release = await releaseResponse.json();
      const versions = /^v(\d+(?:\.\d+){1,3})-mobile-(\d+(?:\.\d+){1,3})$/.exec(String(release?.tag_name || ""));
      const asset = release?.assets?.find(entry => entry?.name === "Arcadien-Army-Assembler-iOS-Web-App.zip");
      const digest = /^sha256:([a-f0-9]{64})$/i.exec(String(asset?.digest || ""));
      if (!versions || !asset || !digest) throw new Error("GitHub returned incomplete web release metadata.");
      update = { version: versions[2], asset: asset.name, sha256: digest[1] };
    }
    const currentVersion = document.querySelector('meta[name="arcadien-app-version"]')?.content || "";
    if (!update?.version || !/^\d+(?:\.\d+){1,3}$/.test(currentVersion)) throw new Error("This build does not report a valid version.");
    receiveUpdateEvent({ ...update, currentVersion, browserOnly: true, state: compareAppVersions(update.version, currentVersion) > 0 ? "available" : "current" });
  } catch (error) {
    receiveUpdateEvent({ state: "error", message: error?.message || "Could not reach the update server." });
  }
}

async function installAvailableAppUpdate() {
  if (!availableAppUpdate) return;
  if (availableAppUpdate.browserOnly) return window.open(PUBLIC_DOWNLOAD_PAGE, "_blank", "noopener,noreferrer");
  updateMessage.textContent = "Preparing download…";
  updateDetail.textContent = "The installer will only open after its checksum matches the published release.";
  installUpdate.hidden = true;
  try {
    if (window.desktopUpdates?.install) receiveUpdateEvent(await window.desktopUpdates.install());
    else if (window.AndroidUpdates?.installAvailableUpdate) window.AndroidUpdates.installAvailableUpdate();
  } catch (error) {
    receiveUpdateEvent({ state: "error", message: error?.message || "The update could not be installed." });
  }
}

async function init() {
  try {
    await window.ArcadienRosterStorage?.initialize();
  } catch (error) {
    rosterStorageReadFailed = true;
    rosterStorageWarning = `Saved rosters could not be read and were left untouched: ${error.message}`;
  }
  applyTestProfileIdentity();
  applySavedTheme();
  installButtonFeedback();
  applyAvailableUnitsLayoutState();
  loadCompactorData();

  for (const group of engineData.factionNavigation || []) {
    const optgroup = document.createElement("optgroup");
    optgroup.label = group.allegiance;
    for (const faction of group.factions) {
      const option = document.createElement("option");
      option.value = faction.id;
      option.textContent = faction.label;
      optgroup.appendChild(option);
    }
    factionSelect.appendChild(optgroup);
  }

  factionSelect.addEventListener("change", async () => {
    if (!preserveCurrentRosterBeforeLeaving()) {
      factionSelect.value = currentFaction;
      return;
    }
    currentFaction = factionSelect.value;
    currentSubfaction = currentFactionRecord()?.defaultMode || currentFaction;
    appMode = "loading";
    roster = [];
    rosterRecoveryWarnings = [];
    rosterDisplay = defaultRosterDisplay();
    currentRosterSaveId = null;
    armyState = null;
    selectedInstanceId = null;
    selectedPanel = "configuration";
    renderSubfactionControl();
    await loadSelectedFactionData();
    armyState = armyEngine.createArmyState(currentArmyDefinition());
    appMode = "builder";
    render();
  });

  subfactionSelect.addEventListener("change", async () => {
    if (!preserveCurrentRosterBeforeLeaving()) {
      subfactionSelect.value = currentSubfaction;
      return;
    }
    currentSubfaction = subfactionSelect.value;
    appMode = "loading";
    roster = [];
    rosterRecoveryWarnings = [];
    rosterDisplay = defaultRosterDisplay();
    currentRosterSaveId = null;
    armyState = null;
    selectedInstanceId = null;
    selectedPanel = "configuration";
    await loadSelectedFactionData();
    armyState = armyEngine.createArmyState(currentArmyDefinition());
    appMode = "builder";
    render();
  });

  unitSearch.addEventListener("input", event => {
    searchText = event.target.value.toLowerCase();
    renderUnits();
  });

  if (standardRosterLayout) {
    standardRosterLayout.onclick = () => {
      rosterDisplay.mode = "standard";
      render();
    };
  }

  if (customRosterLayout) {
    customRosterLayout.onclick = () => {
      rosterDisplay.mode = "custom";
      initializeCustomRosterLayout();
      render();
    };
  }

  if (lightTheme) lightTheme.onclick = () => setTheme("light");
  if (darkTheme) darkTheme.onclick = () => setTheme("dark");
  if (customTheme) customTheme.onclick = openCustomThemeEditor;
  for (const input of Object.values(customThemeInputs)) {
    if (input) input.addEventListener("input", previewCustomThemeEditor);
  }
  document.getElementById("cancelCustomTheme")?.addEventListener("click", cancelCustomThemeEditor);
  document.getElementById("resetCustomTheme")?.addEventListener("click", () => {
    writeCustomThemeForm(DEFAULT_CUSTOM_THEME);
    previewCustomThemeEditor();
  });
  document.getElementById("applyCustomTheme")?.addEventListener("click", saveCustomThemeEditor);
  customThemeModal?.addEventListener("click", event => {
    if (event.target === customThemeModal) cancelCustomThemeEditor();
  });
  document.getElementById("closeUpdate")?.addEventListener("click", closeUpdateModal);
  installUpdate?.addEventListener("click", installAvailableAppUpdate);
  updateModal?.addEventListener("click", event => {
    if (event.target === updateModal) closeUpdateModal();
  });
  window.desktopUpdates?.onProgress?.(progress => receiveUpdateEvent({ state: "downloading", ...progress }));
  if (toggleAvailableUnits) {
    toggleAvailableUnits.onclick = event => {
      event.stopPropagation();
      setAvailableUnitsCollapsed(!availableUnitsCollapsed);
    };
  }
  if (availableUnitsPanel) {
    availableUnitsPanel.addEventListener("click", () => {
      if (availableUnitsCollapsed) setAvailableUnitsCollapsed(false);
    });
    availableUnitsPanel.addEventListener("keydown", event => {
      if (!availableUnitsCollapsed || !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      setAvailableUnitsCollapsed(false);
    });
  }

  pointsLimitInput.addEventListener("input", render);
  rosterNameInput.addEventListener("input", scheduleRosterAutosave);
  if (mobileRosterName) {
    mobileRosterName.addEventListener("input", event => {
      rosterNameInput.value = event.target.value;
      render();
    });
  }
  rosterSavesSelect.addEventListener("change", event => {
    if (event.target.value) loadRosterById(event.target.value);
  });

  document.getElementById("saveRoster").onclick = saveRoster;
  document.getElementById("duplicateRoster").onclick = duplicateRoster;
  document.getElementById("mobileDuplicateRoster").onclick = duplicateRoster;
  document.getElementById("deleteRoster").onclick = deleteRoster;
  const headerImportShareCode = document.getElementById("importShareCode");
  if (headerImportShareCode) headerImportShareCode.onclick = openRosterShareCodeModal;
  const headerImportJson = document.getElementById("importJson");
  if (headerImportJson) headerImportJson.onclick = () => importJsonFile.click();
  importJsonFile.addEventListener("change", importRosterJsonFile);
  document.getElementById("copyShareCode").onclick = () => {
    setExportMenuOpen(false);
    copyCurrentRosterShareCode();
  };
  document.getElementById("openQrShare").onclick = () => {
    setExportMenuOpen(false);
    openCurrentRosterQr();
  };
  document.getElementById("openDiscordExport").onclick = () => {
    setExportMenuOpen(false);
    openRosterExport("discord-simple");
  };
  document.getElementById("printUnitSheets").onclick = () => {
    setExportMenuOpen(false);
    openSheetPreview("units");
  };
  document.getElementById("printCrusadeSheets").onclick = () => {
    setExportMenuOpen(false);
    openSheetPreview("crusade");
  };
  document.getElementById("showLibrary").onclick = showLibrary;
  document.getElementById("openNewRoster").onclick = openNewRosterModal;
  if (mobileShowLists) mobileShowLists.onclick = showLibrary;
  if (mobileAddUnit) {
    mobileAddUnit.onclick = () => {
      if (mobileSheet === "add") closeMobileSheets();
      else openMobileAddSheet(null);
    };
  }
  if (mobileSaveRoster) mobileSaveRoster.onclick = saveRoster;
  if (mobilePlayMode) mobilePlayMode.onclick = openCurrentRosterPlayMode;
  if (desktopPlayMode) desktopPlayMode.onclick = openCurrentRosterPlayMode;
  if (mobileExportRoster) mobileExportRoster.onclick = openMobileShare;
  document.getElementById("closeMobileShare").onclick = closeMobileShare;
  document.getElementById("mobileCopyShareCode").onclick = () => {
    closeMobileShare();
    copyCurrentRosterShareCode();
  };
  document.getElementById("mobileOpenQrShare").onclick = () => {
    closeMobileShare();
    openCurrentRosterQr();
  };
  document.getElementById("mobileOpenTextShare").onclick = () => {
    closeMobileShare();
    openRosterExport("discord-simple");
  };
  document.getElementById("mobilePrintUnitSheets").onclick = () => {
    closeMobileShare();
    openSheetPreview("units");
  };
  document.getElementById("mobilePrintCrusadeSheets").onclick = () => {
    closeMobileShare();
    openSheetPreview("crusade");
  };
  if (mobileIncludeSheetReferences) mobileIncludeSheetReferences.onchange = () => {
    includeSheetReferences.checked = mobileIncludeSheetReferences.checked;
  };
  if (mobileOpenMenu) mobileOpenMenu.onclick = openNewRosterModal;
  if (closeMobileDetails) closeMobileDetails.onclick = closeMobileSheets;
  if (mobileSheetBackdrop) mobileSheetBackdrop.onclick = closeMobileSheets;
  document.getElementById("cancelDeleteRoster").onclick = closeDeleteRosterModal;
  document.getElementById("backupDeleteRoster").onclick = backupPendingRosterDelete;
  document.getElementById("confirmDeleteRoster").onclick = confirmPendingRosterDelete;
  document.getElementById("cancelShareCodeImport").onclick = closeRosterShareCodeModal;
  document.getElementById("confirmShareCodeImport").onclick = submitRosterShareCode;
  if (chooseRosterImportFile) chooseRosterImportFile.onclick = () => importJsonFile.click();
  document.getElementById("sendQrShare").onclick = sendCurrentRosterQr;
  document.getElementById("closeQrShare").onclick = closeCurrentRosterQr;
  document.getElementById("rejectQrImport").onclick = rejectPendingQrImport;
  document.getElementById("confirmQrImport").onclick = confirmPendingQrImport;
  shareCodeInput.addEventListener("keydown", event => {
    if (event.key === "Escape") closeRosterShareCodeModal();
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) submitRosterShareCode();
  });
  document.getElementById("closeDiscordExport").onclick = closeDiscordExportModal;
  document.getElementById("copyDiscordExport").onclick = copyDiscordExport;
  document.getElementById("downloadDiscordExport").onclick = downloadDiscordExport;
  if (exportPdfUnits) exportPdfUnits.onclick = () => openSheetPreview("units");
  for (const control of discordExportControls()) {
    control.addEventListener("input", renderDiscordExportPreview);
    control.addEventListener("change", renderDiscordExportPreview);
  }
  renderExportFormatButtons();
  exportMenuToggle.onclick = event => {
    event.stopPropagation();
    setExportMenuOpen(exportMenuPanel.hidden);
  };
  exportMenuPanel.onclick = event => event.stopPropagation();
  document.addEventListener("click", () => setExportMenuOpen(false));
  document.addEventListener("click", event => {
    if (handleWeaponPreviewClick(event)) return;
    closeOpenWeaponPreview(event.target);
    if (mobileSheet !== "add") return;
    if (availableUnitsPanel?.contains(event.target)) return;
    if (mobileAddUnit?.contains(event.target)) return;
    closeMobileSheets();
  });
  window.addEventListener("beforeunload", event => {
    if (autosaveCurrentRoster()) return;
    if (!navigator.userAgent.includes("Electron/")) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  window.addEventListener("pagehide", () => {
    autosaveCurrentRoster();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") autosaveCurrentRoster();
  });
  document.addEventListener("arcadien-playmode-close", () => {
    if (appMode === "library") render();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeOpenWeaponPreview();
  });
  detailsPanel?.addEventListener("scroll", () => closeOpenWeaponPreview(), { passive: true });
  window.addEventListener("resize", () => closeOpenWeaponPreview());
  for (const eventName of ["mouseover", "focusin"]) {
    document.addEventListener(eventName, event => {
      if (document.documentElement.dataset.mobileUi === "true"
          || window.matchMedia("(max-width: 860px), (display-mode: standalone)").matches) return;
      const token = event.target.closest?.(".weaponPreviewToken");
      const wrap = token?.closest(".weaponPreviewWrap");
      if (wrap) positionWeaponPreview(wrap, wrap.querySelector(".weaponPreviewPopover"), token);
    });
  }
  newRosterModal.addEventListener("click", event => {
    if (event.target === newRosterModal) closeNewRosterModal();
  });
  deleteRosterModal.addEventListener("click", event => {
    if (event.target === deleteRosterModal) closeDeleteRosterModal();
  });
  qrShareModal.addEventListener("click", event => {
    if (event.target === qrShareModal) closeCurrentRosterQr();
  });
  qrImportModal.addEventListener("click", event => {
    if (event.target === qrImportModal) rejectPendingQrImport();
  });
  discordExportModal.addEventListener("click", event => {
    if (event.target === discordExportModal) closeDiscordExportModal();
  });
  mobileShareModal.addEventListener("click", event => {
    if (event.target === mobileShareModal) closeMobileShare();
  });

  connectRosterImportLinks();
  rosterMigrationReady = true;
  window.AndroidMigration?.signalReady();

  (async () => {
    try {
      if (window.OneDriveRosterSync?.available) {
        await window.OneDriveRosterSync.completeSignIn();
        syncStatus = await window.OneDriveRosterSync.getStatus();
      }
    } catch {
      syncStatus = null;
    }
    renderRosterSaveBrowser();
    render();
  })();
}

function loadAvailableUnitsCollapsed() {
  try {
    return localStorage.getItem("engineAvailableUnitsCollapsed") === "true";
  } catch {
    return false;
  }
}

function saveAvailableUnitsCollapsed() {
  try {
    localStorage.setItem("engineAvailableUnitsCollapsed", availableUnitsCollapsed ? "true" : "false");
  } catch {
    // A blocked storage write should not make the layout control unusable.
  }
}

function setAvailableUnitsCollapsed(nextCollapsed) {
  availableUnitsCollapsed = Boolean(nextCollapsed);
  saveAvailableUnitsCollapsed();
  applyAvailableUnitsLayoutState();
}

function applyAvailableUnitsLayoutState() {
  if (builderLayout) builderLayout.classList.toggle("availableUnitsCollapsed", availableUnitsCollapsed);
  if (availableUnitsPanel) {
    availableUnitsPanel.tabIndex = availableUnitsCollapsed ? 0 : -1;
    if (availableUnitsCollapsed) {
      availableUnitsPanel.setAttribute("role", "button");
      availableUnitsPanel.setAttribute("aria-label", "Expand Available Units");
    } else {
      availableUnitsPanel.removeAttribute("role");
      availableUnitsPanel.removeAttribute("aria-label");
    }
  }
  if (availableUnitsTitle) availableUnitsTitle.textContent = availableUnitsCollapsed ? "A.U." : "Available Units";
  if (!toggleAvailableUnits) return;
  toggleAvailableUnits.textContent = availableUnitsCollapsed ? ">" : "<";
  toggleAvailableUnits.setAttribute("aria-expanded", availableUnitsCollapsed ? "false" : "true");
  toggleAvailableUnits.title = availableUnitsCollapsed ? "Expand Available Units" : "Collapse Available Units";
  toggleAvailableUnits.setAttribute("aria-label", toggleAvailableUnits.title);
}

function currentFactionRecord() {
  return (engineData.factionNavigation || []).flatMap(group => group.factions).find(item => item.id === currentFaction) || null;
}

function factionRecords() {
  return (engineData.factionNavigation || []).flatMap(group => group.factions || []);
}

function factionLabelFor(id) {
  const record = factionRecords().find(item => item.id === id || (item.modes || []).some(mode => mode.id === id));
  if (!record) return id || "-";
  if (record.id === id) return record.label || record.id;
  return (record.modes || []).find(mode => mode.id === id)?.label || record.label || id || "-";
}

function subfactionLabelFor(id) {
  const record = currentFactionRecord();
  return (record?.modes || []).find(mode => mode.id === id)?.label || id || "-";
}

function shouldShowSubfactionReference(record) {
  if (!record || (record.modes || []).length < 2) return false;
  return /space marines/i.test(`${record.id || ""} ${record.label || ""}`);
}

function factionOptionGroups(selectedFaction) {
  return (engineData.factionNavigation || []).map(group => `
    <optgroup label="${escapeHtml(group.allegiance)}">
      ${(group.factions || []).map(faction => `
        <option value="${escapeHtml(faction.id)}" ${faction.id === selectedFaction ? "selected" : ""}>${escapeHtml(faction.label)}</option>
      `).join("")}
    </optgroup>
  `).join("");
}

function renderSubfactionControl() {
  const record = currentFactionRecord();
  const modes = record?.modes || [];
  if (factionReference) factionReference.textContent = factionLabelFor(currentFaction);
  if (subfactionReference) subfactionReference.textContent = subfactionLabelFor(currentSubfaction);
  const faction = savedRosterFaction({ document: { faction: currentFaction, subfaction: currentSubfaction } });
  if (headerFactionMark) {
    headerFactionMark.dataset.allegiance = faction.allegiance;
    headerFactionMark.setAttribute("aria-label", faction.label);
    headerFactionMark.title = faction.label;
  }
  if (headerFactionIcon) headerFactionIcon.src = `assets/factions/${faction.icon}`;
  subfactionControl.hidden = !shouldShowSubfactionReference(record);
  subfactionSelect.innerHTML = modes.map(mode =>
    `<option value="${escapeHtml(mode.id)}">${escapeHtml(mode.label)}</option>`
  ).join("");
  subfactionSelect.value = currentSubfaction;
}

function selectedSourceFactions() {
  return [...new Set([currentFaction, currentSubfaction, ...nativeLibraryFactions()].filter(Boolean))];
}

function factionIsLoaded(faction) {
  return Boolean(!faction || engineData.factions?.[faction]);
}

function loadFactionData(faction) {
  if (!faction || factionIsLoaded(faction)) return Promise.resolve();
  if (factionLoadPromises[faction]) return factionLoadPromises[faction];
  const file = engineData.factionFiles?.[faction];
  if (!file) {
    engineData.factions[faction] = [];
    return Promise.resolve();
  }
  factionLoadPromises[faction] = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${file}?v=${encodeURIComponent(engineData.generatedAt || "local")}`;
    script.onload = () => {
      const units = window.ROSTER_ENGINE_FACTIONS?.[faction] || [];
      engineData.factions[faction] = units;
      resolve(units);
    };
    script.onerror = () => {
      delete factionLoadPromises[faction];
      reject(new Error(`Could not load faction data for ${faction}`));
    };
    document.head.appendChild(script);
  });
  return factionLoadPromises[faction];
}

function allySourceFactionsForCurrentSelection() {
  const sources = [];
  for (const ally of currentAllies()) {
    if (cataloguePreferences[ally.type]) sources.push(ally.sourceFaction);
  }
  return sources;
}

function requiredFactionDataForCurrentSelection() {
  return [...new Set([...selectedSourceFactions(), ...allySourceFactionsForCurrentSelection()].filter(Boolean))];
}

function selectedFactionDataLoaded() {
  return requiredFactionDataForCurrentSelection().every(factionIsLoaded);
}

async function loadSelectedFactionData() {
  const required = requiredFactionDataForCurrentSelection();
  await Promise.all(required.map(loadFactionData));
}

function nativeLibraryFactionsFor(faction) {
  if (faction === "Imperium - Imperial Knights") return ["Imperium - Imperial Knights - Library"];
  if (faction === "Chaos - Chaos Knights") return ["Chaos - Chaos Knights Library"];
  return [];
}

function nativeLibraryFactions() {
  return nativeLibraryFactionsFor(currentFaction);
}

function isNativeAllyType(type) {
  return (currentFaction === "Imperium - Imperial Knights" && type === "imperialKnights")
    || (currentFaction === "Chaos - Chaos Knights" && type === "chaosKnights");
}

function loadCataloguePreferences() {
  try {
    return { ...DEFAULT_CATALOGUE_PREFERENCES, ...JSON.parse(localStorage.getItem("engineCataloguePreferences") || "{}") };
  } catch {
    return { ...DEFAULT_CATALOGUE_PREFERENCES };
  }
}

function saveCataloguePreferences() {
  localStorage.setItem("engineCataloguePreferences", JSON.stringify(cataloguePreferences));
}

function currentAllies() {
  const byType = new Map();
  for (const faction of selectedSourceFactions()) {
    for (const ally of engineData.allies?.[faction] || []) {
      if (isNativeAllyType(ally.type)) continue;
      byType.set(ally.type, ally);
    }
  }
  return [...byType.values()];
}

function allyVisibleForSelectedDetachment(ally) {
  if (ally?.type !== "chaosDaemons") return true;
  return armyEngine.daemonDetachmentAllowsSummons(currentArmyDefinition(), armyState);
}

function renderCatalogueOptions() {
  const catalogueOptions = document.getElementById("catalogueOptions");
  if (!catalogueOptions) return;
  const options = [
    ...currentAllies().filter(allyVisibleForSelectedDetachment).map(ally => ({ key: ally.type, label: `Show ${ally.label}` })),
    { key: "legends", label: "Show Legends" },
    { key: "crucible", label: "Show Crucible Characters" }
  ];
  catalogueOptions.innerHTML = options.map(option => `
    <label><input class="catalogueToggle" type="checkbox" data-key="${escapeHtml(option.key)}" ${cataloguePreferences[option.key] ? "checked" : ""}> ${escapeHtml(option.label)}</label>
  `).join("");
  for (const input of catalogueOptions.querySelectorAll(".catalogueToggle")) {
    input.onchange = async event => {
      cataloguePreferences[event.target.dataset.key] = event.target.checked;
      saveCataloguePreferences();
      await loadSelectedFactionData();
      renderUnits();
    };
  }
}

function factionUnits(state = armyState) {
  const byName = new Map();
  const unitSourceFactions = [...new Set([currentSubfaction, currentFaction, ...nativeLibraryFactions()].filter(Boolean))];
  for (const faction of unitSourceFactions) {
    for (const unit of engineData.factions[faction] || []) {
      if (!byName.has(unit.name)) byName.set(unit.name, unit);
    }
  }
  for (const ally of currentAllies()) {
    if (!cataloguePreferences[ally.type]) continue;
    const allowed = new Set(ally.selectionKeys || []);
    for (const unit of engineData.factions[ally.sourceFaction] || []) {
      if (!allowed.has(unit.selectionKey) || byName.has(unit.name)) continue;
      byName.set(unit.name, { ...unit, alliedFor: { type: ally.type, label: ally.label } });
    }
  }
  const army = currentArmyDefinition();
  return [...byName.values()].filter(unit =>
    (cataloguePreferences.legends || !/\[Legends\]/i.test(unit.name))
    && (cataloguePreferences.crucible || !/\[Crucible\]/i.test(unit.name))
    && armyEngine.canAddUnitForSelectedDetachment(army, state, unit)
  );
}

function currentArmyDefinition() {
  const base = engineData.armies?.[currentFaction] || null;
  const selected = engineData.armies?.[currentSubfaction] || base;
  if (!selected) return null;
  const allies = currentAllies();
  const allyKeys = allies.flatMap(item => item.selectionKeys || []);
  const nativeKeys = nativeLibraryFactions().flatMap(faction => (engineData.factions[faction] || []).map(unit => unit.selectionKey));
  if (!base || base === selected) return {
    ...selected,
    allies,
    allowedSelectionKeys: [...new Set([...(selected.allowedSelectionKeys || []), ...nativeKeys, ...allyKeys])]
  };

  const enhancements = new Map();
  for (const enhancement of [...(base.enhancements || []), ...(selected.enhancements || [])]) {
    const existing = enhancements.get(enhancement.id);
    enhancements.set(enhancement.id, existing ? {
      ...enhancement,
      eligibleSelectionKeys: [...new Set([...(existing.eligibleSelectionKeys || []), ...(enhancement.eligibleSelectionKeys || [])])]
    } : enhancement);
  }
  return {
    ...selected,
    allies,
    armyRules: uniqueRules([...(base.armyRules || []), ...(selected.armyRules || [])]),
    allowedSelectionKeys: [...new Set([...(base.allowedSelectionKeys || []), ...(selected.allowedSelectionKeys || []), ...nativeKeys, ...allyKeys])],
    enhancements: [...enhancements.values()]
  };
}

function sectionForCurrentArmyUnit(unit) {
  return catalogueSections.sectionForUnit(unit, armyEngine.effectiveKeywordsForEntry(unit, armyState, currentArmyDefinition()));
}

function uniqueRules(rules) {
  const seen = new Set();
  const result = [];
  for (const rule of rules || []) {
    const key = `${String(rule?.name || "").trim().toLowerCase()}:${String(rule?.description || "").trim().toLowerCase()}`;
    if (seen.has(key) || !String(rule?.name || "").trim()) continue;
    seen.add(key);
    result.push(rule);
  }
  return result;
}

function createRosterEntry(unitPackage) {
  const entry = JSON.parse(JSON.stringify(unitPackage.defaultEntry));
  entry.instanceId = `${unitPackage.id}-${Date.now()}-${Math.random()}`;

  return {
    instanceId: entry.instanceId,
    unitPackage,
    entry
  };
}

function duplicateRosterEntry(sourceEntry) {
  if (sourceEntry.entry.split) { const plain = JSON.parse(JSON.stringify(sourceEntry.entry)); delete plain.split; return duplicateRosterEntry({ ...sourceEntry, entry: plain }); }
  const entry = JSON.parse(JSON.stringify(sourceEntry.entry));
  entry.instanceId = `${sourceEntry.unitPackage.id}-${Date.now()}-${Math.random()}`;
  const duplicate = {
    instanceId: entry.instanceId,
    unitPackage: sourceEntry.unitPackage,
    entry
  };
  const sourceIndex = roster.findIndex(item => item.instanceId === sourceEntry.instanceId);
  roster.splice(sourceIndex >= 0 ? sourceIndex + 1 : roster.length, 0, duplicate);
  const army = currentArmyDefinition();
  for (const assignment of (armyState.keywordAssignments || []).filter(item => item.instanceId === sourceEntry.instanceId)) {
    armyState = armyEngine.setKeywordAssignment(armyState, duplicate.instanceId, assignment.keyword, true);
  }
  for (const assignment of (armyState.enhancements || []).filter(item => item.bearerInstanceId === sourceEntry.instanceId)) {
    const enhancement = (army?.enhancements || []).find(item => item.id === assignment.enhancementId);
    if (!enhancement) continue;
    const repeatable = enhancement.kind === "upgrade" || Number(enhancement.maxSelections || 1) > 1;
    const selectedCount = (armyState.enhancements || []).filter(item => item.enhancementId === enhancement.id).length;
    const maxSelections = enhancement.kind === "upgrade" ? 3 : Number(enhancement.maxSelections || Number.MAX_SAFE_INTEGER);
    if (repeatable && selectedCount < maxSelections) {
      armyState = armyEngine.setEnhancement(army, armyState, roster, enhancement.id, duplicate.instanceId, true);
    }
  }
  selectedInstanceId = duplicate.instanceId;
  selectedPanel = "unit";
  return duplicate;
}

function defaultRosterDisplay() {
  return {
    mode: "standard",
    customSections: [],
    sectionLabels: {},
    groupSections: {},
    groupOrder: [],
    unitNicknames: {},
    ownedUnitInstanceIds: []
  };
}

function normalizeRosterDisplay(input) {
  const source = input && typeof input === "object" ? input : {};
  return {
    mode: source.mode === "custom" ? "custom" : "standard",
    customSections: Array.isArray(source.customSections) ? source.customSections.map(String) : [],
    sectionLabels: source.sectionLabels && typeof source.sectionLabels === "object" ? { ...source.sectionLabels } : {},
    groupSections: source.groupSections && typeof source.groupSections === "object" ? { ...source.groupSections } : {},
    groupOrder: Array.isArray(source.groupOrder) ? source.groupOrder.map(String) : [],
    unitNicknames: source.unitNicknames && typeof source.unitNicknames === "object" ? normalizeUnitNicknames(source.unitNicknames) : {},
    ownedUnitInstanceIds: Array.isArray(source.ownedUnitInstanceIds)
      ? [...new Set(source.ownedUnitInstanceIds.map(String).filter(Boolean))]
      : []
  };
}

function normalizeUnitNicknames(source) {
  return Object.fromEntries(Object.entries(source)
    .map(([key, value]) => [String(key), String(value || "").trim()])
    .filter(([key, value]) => key && value));
}

function currentRosterDisplayDocument() {
  reconcileRosterDisplayMetadata();
  return normalizeRosterDisplay(rosterDisplay);
}

function reconcileRosterDisplayMetadata() {
  if (!rosterDisplay.unitNicknames) rosterDisplay.unitNicknames = {};
  if (!Array.isArray(rosterDisplay.ownedUnitInstanceIds)) rosterDisplay.ownedUnitInstanceIds = [];
  const instanceIds = new Set(roster.map(item => item.instanceId));
  for (const instanceId of Object.keys(rosterDisplay.unitNicknames)) {
    if (!instanceIds.has(instanceId)) delete rosterDisplay.unitNicknames[instanceId];
  }
  rosterDisplay.ownedUnitInstanceIds = rosterDisplay.ownedUnitInstanceIds.filter(instanceId => instanceIds.has(instanceId));
}

function setRosterLayoutModeButtons() {
  if (standardRosterLayout) standardRosterLayout.classList.toggle("active", rosterDisplay.mode !== "custom");
  if (customRosterLayout) customRosterLayout.classList.toggle("active", rosterDisplay.mode === "custom");
}

function applySavedTheme() {
  const installedWebApp = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  if (Boolean(window.AndroidFiles) || installedWebApp || window.matchMedia("(max-width: 860px)").matches) {
    applyTheme("dark");
    return;
  }
  let theme = "light";
  try {
    const storedTheme = localStorage.getItem("engineTheme");
    theme = ["light", "dark", "custom"].includes(storedTheme) ? storedTheme : "light";
  } catch {
    theme = "light";
  }
  applyTheme(theme);
}

function setTheme(theme) {
  const nextTheme = ["light", "dark", "custom"].includes(theme) ? theme : "light";
  try {
    localStorage.setItem("engineTheme", nextTheme);
  } catch {
    // Theme persistence is optional; still apply it for this session.
  }
  applyTheme(nextTheme);
}

function applyTheme(theme) {
  const nextTheme = ["light", "dark", "custom"].includes(theme) ? theme : "light";
  document.documentElement.dataset.theme = nextTheme === "custom" ? "dark" : nextTheme;
  document.documentElement.dataset.customTheme = nextTheme === "custom" ? "true" : "false";
  if (nextTheme === "custom") applyCustomThemePalette(loadCustomThemePalette());
  if (lightTheme) lightTheme.classList.toggle("active", nextTheme === "light");
  if (darkTheme) darkTheme.classList.toggle("active", nextTheme === "dark");
  if (customTheme) customTheme.classList.toggle("active", nextTheme === "custom");
  for (const button of startScreen.querySelectorAll("[data-home-theme]")) {
    const active = button.dataset.homeTheme === nextTheme;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function loadCustomThemePalette() {
  try {
    return normalizeCustomThemePalette(JSON.parse(localStorage.getItem(CUSTOM_THEME_STORAGE_KEY) || "null"));
  } catch {
    return { ...DEFAULT_CUSTOM_THEME };
  }
}

function normalizeCustomThemePalette(value) {
  const palette = {};
  for (const [channel, fallback] of Object.entries(DEFAULT_CUSTOM_THEME)) {
    const candidate = value && typeof value[channel] === "string" ? value[channel] : "";
    palette[channel] = /^#[0-9a-f]{6}$/i.test(candidate) ? candidate.toLowerCase() : fallback;
  }
  return palette;
}

function applyCustomThemePalette(palette) {
  const rootStyle = document.documentElement.style;
  for (const [channel, color] of Object.entries(normalizeCustomThemePalette(palette))) {
    rootStyle.setProperty(`--custom-${channel}`, color);
  }
  rootStyle.setProperty("--custom-accent-ink", readableTextColor(palette.accent));
}

function readableTextColor(background) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(background || "");
  if (!match) return "#ffffff";
  const channels = match.slice(1).map(value => {
    const component = parseInt(value, 16) / 255;
    return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2] > 0.179 ? "#101417" : "#ffffff";
}

function activeThemeName() {
  if (document.documentElement.dataset.customTheme === "true") return "custom";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function writeCustomThemeForm(palette) {
  const normalized = normalizeCustomThemePalette(palette);
  for (const [channel, input] of Object.entries(customThemeInputs)) {
    if (input) input.value = normalized[channel];
  }
}

function readCustomThemeForm() {
  return normalizeCustomThemePalette(Object.fromEntries(
    Object.entries(customThemeInputs).map(([channel, input]) => [channel, input?.value])
  ));
}

function openCustomThemeEditor() {
  customThemeEditorTrigger = document.activeElement;
  customThemeEditorPrevious = {
    theme: activeThemeName(),
    palette: loadCustomThemePalette()
  };
  writeCustomThemeForm(customThemeEditorPrevious.palette);
  previewCustomThemeEditor();
  customThemeModal.hidden = false;
  customThemeInputs.canvas?.focus();
}

function previewCustomThemeEditor() {
  const palette = readCustomThemeForm();
  applyTheme("custom");
  applyCustomThemePalette(palette);
}

function cancelCustomThemeEditor() {
  if (!customThemeEditorPrevious) return;
  applyCustomThemePalette(customThemeEditorPrevious.palette);
  applyTheme(customThemeEditorPrevious.theme);
  customThemeEditorPrevious = null;
  customThemeModal.hidden = true;
  (customThemeEditorTrigger || customTheme)?.focus();
}

function saveCustomThemeEditor() {
  const palette = readCustomThemeForm();
  try {
    localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(palette));
  } catch {
    // Palette persistence is optional; still apply it for this session.
  }
  applyCustomThemePalette(palette);
  setTheme("custom");
  customThemeEditorPrevious = null;
  customThemeModal.hidden = true;
  (customThemeEditorTrigger || customTheme)?.focus();
}

function setExportMenuOpen(open) {
  if (!exportMenuPanel || !exportMenuToggle) return;
  exportMenuPanel.hidden = !open;
  exportMenuToggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function currentRosterSnapshot() {
  if (!currentFaction || !armyState) return null;
  return JSON.stringify(currentRosterDocument());
}

function hasUnsavedRosterChanges() {
  if (appMode !== "builder" || !currentFaction || !armyState) return false;
  return currentRosterSnapshot() !== lastSavedRosterSnapshot;
}

function markRosterClean() {
  lastSavedRosterSnapshot = currentRosterSnapshot();
}

function autosaveCurrentRoster(options = {}) {
  if (appMode !== "builder" || !currentFaction || !armyState) return true;
  if (crusadeEditorId) {
    if (hasUnsavedRosterChanges()) void saveCrusadeEditor().catch(error => showTransientMessage(`Order of Battle save failed: ${error.message}`));
    return !hasUnsavedRosterChanges();
  }
  if (currentRosterSaveId && !hasUnsavedRosterChanges()) return true;

  window.clearTimeout(rosterAutosaveTimer);
  rosterAutosaveTimer = null;

  try {
    const document = currentRosterDocument();
    const saves = savedRosterLibrary();
    const active = saves.find(save => save.id === currentRosterSaveId);
    const id = active?.id || currentRosterSaveId || newRosterSaveId();
    const lastEditedAt = new Date().toISOString();
    const record = {
      id,
      savedAt: active?.savedAt || lastEditedAt,
      lastEditedAt,
      document
    };
    const existingIndex = saves.findIndex(save => save.id === id);
    if (existingIndex >= 0) saves[existingIndex] = record;
    else saves.push(record);
    void saveRosterLibrary(saves).catch(error => {
      rosterStorageWarning = `Automatic save failed: ${error.message}`;
      showTransientMessage(rosterStorageWarning);
    });
    currentRosterSaveId = id;
    markRosterClean();
    renderRosterSaveBrowser();
    return true;
  } catch (error) {
    rosterStorageWarning = `Automatic save failed: ${error.message}`;
    if (options.reportFailure) {
      alert(`${rosterStorageWarning}\n\nThe app will stay open so you can export the roster or fix the storage problem.`);
    } else {
      showTransientMessage(rosterStorageWarning);
    }
    return false;
  }
}

function scheduleRosterAutosave() {
  if (!hasUnsavedRosterChanges()) return;
  window.clearTimeout(rosterAutosaveTimer);
  rosterAutosaveTimer = window.setTimeout(() => {
    autosaveCurrentRoster();
  }, 300);
}

function preserveCurrentRosterBeforeLeaving() {
  return autosaveCurrentRoster({ reportFailure: true });
}

async function showLibrary() {
  if (crusadeEditorId) {
    try { await saveCrusadeEditor(); }
    catch (error) { alert(`Order of Battle was not saved: ${error.message}`); return; }
    crusadeEditorId = null;
    currentRosterSaveId = null;
    libraryTab = "crusades";
    appMode = "library";
    selectedInstanceId = null;
    render();
    return;
  }
  if (!preserveCurrentRosterBeforeLeaving()) return;
  appMode = "library";
  selectedInstanceId = null;
  render();
}

function showBuilder() {
  appMode = "builder";
  render();
}

async function openCrusadeCatalogue(forceId, unitId = null) {
  if (crusadeEditorId) await saveCrusadeEditor();
  else if (!preserveCurrentRosterBeforeLeaving()) return;
  window.clearTimeout(rosterAutosaveTimer);
  rosterAutosaveTimer = null;
  const save = window.ArcadienCrusades.editorDocument(forceId);
  // Old hand-entered prototypes cannot be hydrated as catalogue units.
  if (save.rosterEntries.some(unit => !unit.selectionKey)) {
    throw new Error("This prototype contains hand-entered units without catalogue data. Import its original list as a new Order of Battle to edit those units.");
  }
  crusadeEditorId = forceId;
  currentRosterSaveId = null;
  searchText = "";
  unitSearch.value = "";
  mobileAddSectionFilter = null;
  mobileAddKeywordFilter = "";
  try {
    const loaded = await loadRosterDocument(save);
    const loadedIds = new Set(loaded.roster.map(unit => unit.instanceId));
    if (save.rosterEntries.some(unit => !loadedIds.has(unit.instanceId))) {
      throw new Error("Some units could not be found in the catalogue. The Order of Battle has not been changed.");
    }
    const mobileLayout = Boolean(window.AndroidFiles) || window.navigator.standalone === true
      || window.matchMedia("(max-width: 860px), (display-mode: standalone)").matches;
    if (unitId && roster.some(unit => unit.instanceId === unitId)) {
      selectedInstanceId = unitId;
      selectedPanel = "unit";
      render();
      if (mobileLayout) openMobileDetailsSheet();
    } else if (mobileLayout) openMobileAddSheet(null);
  } catch (error) {
    crusadeEditorId = null;
    appMode = "library";
    libraryTab = "crusades";
    render();
    throw error;
  }
}

function saveCrusadeEditor() {
  if (!crusadeEditorId || !armyState) return Promise.resolve();
  window.clearTimeout(rosterAutosaveTimer);
  rosterAutosaveTimer = null;
  const forceId = crusadeEditorId;
  const document = currentRosterDocument();
  const snapshot = JSON.stringify(document);
  const operation = crusadeEditorSaveQueue.catch(() => {}).then(async () => {
    await window.ArcadienCrusades.saveEditorDocument(forceId, document);
    if (crusadeEditorId === forceId && currentRosterSnapshot() === snapshot) lastSavedRosterSnapshot = snapshot;
  });
  crusadeEditorSaveQueue = operation;
  return operation;
}

function renderCrusadeEditorControls() {
  const active = Boolean(crusadeEditorId);
  document.documentElement.dataset.crusadeEditor = String(active);
  for (const id of ["duplicateRoster", "mobileDuplicateRoster", "openNewRoster", "mobileOpenMenu", "deleteRoster", "rosterSaves", "desktopPlayMode", "mobilePlayMode", "exportMenuToggle", "mobileExportRoster"]) {
    const button = document.getElementById(id);
    if (button) button.hidden = active;
  }
  const back = document.getElementById("showLibrary");
  if (back) back.textContent = active ? "← Order of Battle" : "Lists";
  const title = rosterList?.previousElementSibling;
  if (title?.tagName === "H2") title.textContent = active ? "Order of Battle" : "Roster";
  if (mobileShowLists) {
    mobileShowLists.textContent = active ? "← OoB" : "Lists";
    mobileShowLists.setAttribute("aria-label", active ? "Return to Order of Battle" : "Saved rosters");
  }
  for (const input of [rosterNameInput, mobileRosterName].filter(Boolean)) {
    input.placeholder = active ? "Order of Battle name" : "List name";
    input.setAttribute("aria-label", active ? "Order of Battle name" : "List name");
  }
}

let rosterCalculationCache = null;
let configurationPanelActive = false;

// Reuse calculations only during one synchronous render or document snapshot.
// Every subsequent edit starts with fresh results, including pricing contexts.
function withRosterCalculationCache(action) {
  if (rosterCalculationCache) return action();
  rosterCalculationCache = new Map();
  try { return action(); }
  finally { rosterCalculationCache = null; }
}

function cachedRosterCalculation(key, calculate) {
  if (!rosterCalculationCache) return calculate();
  if (!rosterCalculationCache.has(key)) rosterCalculationCache.set(key, calculate());
  return rosterCalculationCache.get(key);
}

function resetConfigurationDisclosures() {
  for (const key of Object.keys(sidebarDisclosureState)) {
    if (["armyRules", "detachments", "forceDispositions", "stratagems", "enhancements", "catalogueOptions"].includes(key)
      || key === "coreStratagems" || key.startsWith("detachment-preview:") && key.endsWith(":detachmentToggle")) {
      sidebarDisclosureState[key] = false;
    }
  }
}

function render() {
  const restoreView = window.ArcadienViewState?.capture(appMode === "library" ? startScreen : builderShell);
  try { return withRosterCalculationCache(renderUncached); }
  finally { restoreView?.(); }
}

function renderUncached() {
  renderCrusadeEditorControls();
  setRosterLayoutModeButtons();
  renderRosterSaveBrowser();
  const currentPlayLabel = currentRosterSaveId && window.ArcadienPlayMode?.hasActive?.(currentRosterSaveId) ? "Resume" : "Play Mode";
  if (desktopPlayMode) desktopPlayMode.textContent = currentPlayLabel;
  if (mobilePlayMode) mobilePlayMode.textContent = currentPlayLabel;
  if (appMode === "library") {
    closeMobileSheets();
    if (mobileShell) mobileShell.hidden = true;
    if (builderShell) builderShell.hidden = true;
    if (startScreen) {
      startScreen.hidden = false;
      renderStartScreen();
    }
    return;
  }
  if (startScreen) startScreen.hidden = true;
  if (builderShell) builderShell.hidden = false;
  renderUnits();
  renderRoster();
  renderTotal();
  renderSelectedDetails();
  renderMobileShell();
  renderCrusadeEditorControls();
  applyMobileSheetState();
  bindRulePopovers();
  scheduleRosterAutosave();
}

function selectRosterPanel(panel, instanceId = null) {
  if (panel === "configuration") configurationPanelActive = false;
  selectedPanel = panel;
  selectedInstanceId = instanceId;
  refreshRosterSelectionState();
  renderSelectedDetails();
  bindRulePopovers();
}

function refreshRosterSelectionState() {
  rosterList?.querySelector(".rosterConfiguration")?.classList.toggle("selected", selectedPanel === "configuration");
  for (const card of rosterList?.querySelectorAll(".unit[data-member-instance-ids]") || []) {
    const memberInstanceIds = (card.dataset.memberInstanceIds || "").split(",").filter(Boolean);
    card.classList.toggle("selected", memberInstanceIds.includes(selectedInstanceId));
  }
  mobileRosterList?.querySelector(".mobileConfigCard")?.classList.toggle("selected", selectedPanel === "configuration");
  for (const card of mobileRosterList?.querySelectorAll(".mobileRosterUnit[data-member-instance-ids]") || []) {
    const memberInstanceIds = (card.dataset.memberInstanceIds || "").split(",").filter(Boolean);
    card.classList.toggle("selected", memberInstanceIds.includes(selectedInstanceId));
  }
}

function openMobileAddSheet(section = null) {
  mobileSheet = "add";
  mobileDetailsReturnSheet = null;
  mobileAddSectionFilter = section || null;
  mobileAddKeywordFilter = "";
  renderUnits();
  applyMobileSheetState();
}

function openMobileDetailsSheet(returnSheet = null) {
  mobileDetailsReturnSheet = returnSheet;
  mobileSheet = "details";
  applyMobileSheetState();
}

function closeMobileSheets() {
  if (mobileSheet === "details" && mobileDetailsReturnSheet === "add") {
    mobileSheet = "add";
    mobileDetailsReturnSheet = null;
    applyMobileSheetState();
    return;
  }
  const hadAddFilter = Boolean(mobileAddSectionFilter || mobileAddKeywordFilter);
  mobileSheet = null;
  mobileDetailsReturnSheet = null;
  mobileAddSectionFilter = null;
  mobileAddKeywordFilter = "";
  applyMobileSheetState();
  if (hadAddFilter && appMode === "builder") renderUnits();
}

function handleNativeBack() {
  if (window.ArcadienCrusades?.closeDialog?.()) return true;
  if (window.ArcadienPlayMode?.handleNativeBack?.()) {
    return true;
  }
  if (document.querySelector(".weaponPreviewWrap.active")) {
    closeOpenWeaponPreview();
    return true;
  }
  if (qrShareModal && !qrShareModal.hidden) {
    closeCurrentRosterQr();
    return true;
  }
  if (qrImportModal && !qrImportModal.hidden) {
    rejectPendingQrImport();
    return true;
  }
  if (discordExportModal && !discordExportModal.hidden) {
    closeDiscordExportModal();
    return true;
  }
  if (mobileShareModal && !mobileShareModal.hidden) {
    closeMobileShare();
    return true;
  }
  if (deleteRosterModal && !deleteRosterModal.hidden) {
    closeDeleteRosterModal();
    return true;
  }
  if (updateModal && !updateModal.hidden) {
    closeUpdateModal();
    return true;
  }
  if (newRosterModal && !newRosterModal.hidden) {
    closeNewRosterModal();
    return true;
  }
  if (shareCodeModal && !shareCodeModal.hidden) {
    closeRosterShareCodeModal();
    return true;
  }
  if (customThemeModal && !customThemeModal.hidden) {
    cancelCustomThemeEditor();
    return true;
  }
  const syncDataModal = document.getElementById("syncDataModal");
  if (syncDataModal && !syncDataModal.hidden) {
    syncDataModal.querySelector("[data-close-sync-data]")?.click();
    return true;
  }
  if (mobileSheet) {
    closeMobileSheets();
    return true;
  }
  if (appMode === "builder") {
    showLibrary();
    return true;
  }
  if (appMode === "library" && libraryTab !== "lists") {
    libraryTab = "lists";
    renderStartScreen();
    return true;
  }
  return true;
}

window.ArcadienApp = {
  ...(window.ArcadienApp || {}),
  handleNativeBack,
  hasUnsavedChanges: hasUnsavedRosterChanges,
  receiveRosterImportUrl,
  receiveRosterMigration,
  receiveUpdateEvent
};

function applyMobileSheetState() {
  document.body.classList.toggle("mobileAddOpen", mobileSheet === "add");
  document.body.classList.toggle("mobileDetailsOpen", mobileSheet === "details");
  document.body.classList.toggle("mobileSheetOpen", Boolean(mobileSheet));
  if (mobileSheetBackdrop) mobileSheetBackdrop.hidden = mobileSheet !== "details";
  if (mobileAddUnit) mobileAddUnit.textContent = mobileSheet === "add" ? "< Back" : "Add Unit";
  if (availableUnitsTitle) {
    availableUnitsTitle.textContent = mobileAddSectionFilter
      ? `Add ${mobileAddSectionFilter}`
      : (availableUnitsCollapsed ? "A.U." : "Available Units");
  }
  if (unitSearch && mobileSheet === "add") {
    unitSearch.placeholder = mobileAddSectionFilter
      ? `Search ${mobileAddSectionFilter} units`
      : "Search units or keywords";
  }
}

function renderMobileShell() {
  if (!mobileShell || !mobileRosterList) return;
  const mobileLayout = Boolean(window.AndroidFiles)
    || window.navigator.standalone === true
    || window.matchMedia("(max-width: 860px), (display-mode: standalone)").matches;
  mobileShell.hidden = !mobileLayout;
  if (!mobileLayout) return;
  if (mobileRosterName && document.activeElement !== mobileRosterName) {
    mobileRosterName.value = rosterNameInput.value;
  }
  if (mobileFactionLabel) mobileFactionLabel.textContent = factionLabelFor(currentSubfaction || currentFaction);
  if (mobilePointsTotal) mobilePointsTotal.textContent = `${getTotalPoints()}/${Number(pointsLimitInput.value || 0)} pts`;

  const detachments = currentArmyDefinition() ? (armyEngine.selectedDetachments?.(currentArmyDefinition(), armyState) || []) : [];
  const warningCount = validateRoster().filter(item => !item.ok).length;
  const availableSectionKeys = new Set(
    factionUnits().map(unit => sectionForCurrentArmyUnit(unit))
  );
  const sections = groupRosterPresentation(rosterPresentation()).filter(section => (
    section.groups.length || section.custom || availableSectionKeys.has(section.key)
  ));
  mobileRosterList.innerHTML = `
    <button class="mobileConfigCard ${selectedPanel === "configuration" ? "selected" : ""}" type="button">
      <span>
        <b>Configuration</b>
        <small>${escapeHtml(detachments.length ? detachments.map(item => item.name).join(" + ") : "Choose detachments")}</small>
      </span>
      <span>${warningCount ? renderListErrorBadge(warningCount) : "Open"}</span>
    </button>
    ${sections.map(renderMobileRosterSection).join("")}
  `;

  const configCard = mobileRosterList.querySelector(".mobileConfigCard");
  if (configCard) {
    configCard.onclick = () => {
      selectRosterPanel("configuration");
      openMobileDetailsSheet();
    };
  }
  for (const button of mobileRosterList.querySelectorAll(".mobileSectionAdd")) {
    button.onclick = event => {
      event.stopPropagation();
      openMobileAddSheet(button.dataset.sectionKey || null);
    };
  }
  for (const header of mobileRosterList.querySelectorAll(".mobileRosterSectionHeader")) {
    header.onclick = event => {
      if (event.target.closest("button")) return;
      const key = header.dataset.sectionKey || "";
      mobileRosterSectionDisclosureState[key] = !mobileRosterSectionDisclosureState[key];
      renderMobileShell();
    };
  }
  for (const card of mobileRosterList.querySelectorAll(".mobileRosterUnit")) {
    card.onclick = () => {
      const primaryId = card.dataset.primaryInstanceId;
      const isAttached = card.dataset.groupKind === "attached";
      selectRosterPanel(isAttached ? "group" : "unit", primaryId);
      openMobileDetailsSheet();
    };
  }
  for (const button of mobileRosterList.querySelectorAll("[data-mobile-action]")) {
    button.onclick = event => {
      event.stopPropagation();
      handleMobileRosterAction(button);
    };
  }
}

function renderMobileRosterSection(section) {
  const open = Object.prototype.hasOwnProperty.call(mobileRosterSectionDisclosureState, section.key)
    ? mobileRosterSectionDisclosureState[section.key]
    : true;
  return `
    <section class="mobileRosterSection">
      <header class="mobileRosterSectionHeader" data-section-key="${escapeHtml(section.key)}">
        <div class="mobileRosterSectionLabel">
          <b><span>${open ? "v" : ">"}</span>${escapeHtml(section.section)}</b>
          <small>— ${section.groups.length} ${section.groups.length === 1 ? "unit" : "units"}</small>
        </div>
        <button class="mobileSectionAdd" type="button" data-section-key="${escapeHtml(section.key)}">+ Add</button>
      </header>
      <div class="mobileRosterSectionContents" ${open ? "" : "hidden"}>
        ${renderMobileLinkedGroups(section.groups)}
      </div>
    </section>
  `;
}

function renderMobileRosterGroup(group) {
  const groupEntries = group.entries.map(item => roster.find(entry => entry.instanceId === item.instanceId)).filter(Boolean);
  const bodyguard = groupEntries.find(item => item.instanceId === group.bodyguard?.instanceId) || groupEntries[0];
  const attachedLeaderReference = group.displayKind === "attached-leader";
  const primary = attachedLeaderReference
    ? groupEntries.find(entry => entry.instanceId === group.displayInstanceId)
    : group.kind === "attached" ? bodyguard : groupEntries[0];
  if (!primary) return "";
  const selected = group.memberInstanceIds.includes(selectedInstanceId) ? " selected" : "";
  const title = attachedLeaderReference
    ? renderMobileEntryTitle(primary)
    : group.kind === "attached" ? renderMobileAttachedTitle(group, groupEntries) : renderMobileEntryTitle(primary);
  const points = attachedLeaderReference ? "" : group.kind === "attached" ? formatAttachedGroupPoints(group, groupEntries) : formatEntryPoints(primary);
  const loadout = attachedLeaderReference
    ? `<p class="mobileLoadout attachmentReference">Leading: ${escapeHtml(bodyguard?.unitPackage?.name || "attached unit")}</p>`
    : group.kind === "attached"
    ? renderMobileAttachedRelationship(group, groupEntries)
    : renderMobileLoadoutSummary(primary);
  const actionLabel = attachedLeaderReference
    ? primary.unitPackage.name
    : group.kind === "attached"
    ? `${bodyguard.unitPackage.name} attached unit`
    : primary.unitPackage.name;
  const secondaryAction = attachedLeaderReference ? "detach" : group.kind === "attached" ? "split" : "remove";
  const secondaryLabel = attachedLeaderReference ? "Detach Leader" : group.kind === "attached" ? "Detach attached unit" : primary.entry.split ? "Remove both halves of this squad" : `Remove ${actionLabel}`;
  const secondaryIcon = attachedLeaderReference || group.kind === "attached" ? "Detach" : "×";
  return `
    <article class="mobileRosterUnit${selected}${group.kind === "attached" ? " attached" : ""}${attachedLeaderReference ? " attachedLeaderReference" : ""}"
      data-group-kind="${escapeHtml(group.kind)}"
      data-primary-instance-id="${escapeHtml(primary.instanceId)}"
      data-member-instance-ids="${escapeHtml(group.memberInstanceIds.join(","))}">
      <div class="mobileUnitTopline">
        <span class="mobileUnitKind">${attachedLeaderReference ? "Attached Leader" : group.kind === "attached" ? "Attached unit" : mobileUnitRoleLabel(primary)}</span>
        <span>${escapeHtml(points)}</span>
      </div>
      <h3>${title}</h3>
      ${primary.entry.split ? '<small class="splitSquadBadge">' + escapeHtml(splitSquadNotes(primary)) + "</small>" : ""}
      ${group.kind === "attached" ? `<div class="mobileAttachedBreakdown">${loadout}</div>` : loadout}
      ${group.warnings?.length ? `<div class="mobileWarning">⚠ ${escapeHtml(group.warnings[0].message)}</div>` : ""}
      <div class="mobileUnitActions">
        <button class="mobileUnitPrimaryAction" type="button" data-mobile-action="configure" data-instance-id="${escapeHtml(primary.instanceId)}">Configure</button>
        <button ${primary.entry.split ? "hidden" : ""} class="mobileUnitIconAction" type="button" data-mobile-action="duplicate" data-instance-id="${escapeHtml(primary.instanceId)}" aria-label="Duplicate ${escapeHtml(actionLabel)}" title="Duplicate"><span aria-hidden="true">⧉</span></button>
        <button class="mobileUnitIconAction ${secondaryAction === "remove" ? "danger" : "split"}" type="button" data-mobile-action="${secondaryAction}" data-instance-id="${escapeHtml(primary.instanceId)}" aria-label="${escapeHtml(secondaryLabel)}" title="${secondaryAction === "remove" ? "Remove" : "Detach"}"><span aria-hidden="true">${secondaryIcon}</span></button>
      </div>
    </article>
  `;
}

function renderMobileEntryTitle(rosterEntry) {
  const unit = rosterEntry.unitPackage;
  const unitSize = engine.getUnitSizeState(unit.definition, rosterEntry.entry);
  const sizePrefix = unitSize.current > 1 ? `${unitSize.current}x ` : "";
  const nickname = rosterNicknameFor(rosterEntry.instanceId);
  if (crusadeEditorId) return `<span data-cr-unit-name="${escapeHtml(rosterEntry.instanceId)}">${escapeHtml(nickname || configuredRosterUnitName(rosterEntry))}</span><small>${sizePrefix}${escapeHtml(configuredRosterUnitName(rosterEntry))}</small>`;
  return `${sizePrefix}${escapeHtml(configuredRosterUnitName(rosterEntry))}${nickname ? ` <small>"${escapeHtml(nickname)}"</small>` : ""}`;
}

function renderMobileAttachedTitle(group, groupEntries) {
  const bodyguard = groupEntries.find(item => item.instanceId === group.bodyguard?.instanceId) || groupEntries[0];
  return renderMobileEntryTitle(bodyguard);
}

function renderMobileAttachedRelationship(group, groupEntries) {
  const leaders = group.leaders
    .map(leader => groupEntries.find(item => item.instanceId === leader.instanceId))
    .filter(Boolean);
  return `<p class="mobileLoadout attachmentReference">Led by: ${leaders.map(item => `${escapeHtml(configuredRosterUnitName(item))} (${formatAttachedMemberPoints(item)})`).join(", ")}</p>`;
}

function renderMobileMemberSummary(rosterEntry, label) {
  return `
    <div>
      <b>${escapeHtml(label)} · ${escapeHtml(formatEntryPoints(rosterEntry))}</b>
      <span>${renderMobileLoadoutText(rosterEntry).map(escapeHtml).join(", ") || "No configured wargear"}</span>
    </div>
  `;
}

function renderMobileLoadoutSummary(rosterEntry) {
  const items = renderMobileLoadoutText(rosterEntry);
  if (!items.length) return `<p class="mobileLoadout muted">No configured wargear.</p>`;
  return `<ul class="mobileLoadout">${items.slice(0, 5).map(item => `<li>${escapeHtml(item)}</li>`).join("")}${items.length > 5 ? `<li>+${items.length - 5} more</li>` : ""}</ul>`;
}

function renderMobileLoadoutText(rosterEntry) {
  const configured = engine.getConfiguredProfiles(rosterEntry.unitPackage.definition, rosterEntry.entry);
  return (configured.weapons || [])
    .map(weapon => `${weapon.count || 1}x ${weapon.name}`)
    .filter(Boolean);
}

function mobileUnitRoleLabel(rosterEntry) {
  return sectionForCurrentArmyUnit(rosterEntry.unitPackage || rosterEntry);
}

function handleMobileRosterAction(button) {
  const instanceId = button.dataset.instanceId;
  const rosterEntry = roster.find(item => item.instanceId === instanceId);
  if (!rosterEntry) return;
  if (button.dataset.mobileAction === "duplicate") {
    duplicateRosterEntry(rosterEntry);
    render();
    return;
  }
  if (button.dataset.mobileAction === "remove") {
    removeRosterEntry(instanceId);
    render();
    return;
  }
  if (button.dataset.mobileAction === "split") {
    armyState = armyEngine.detachBodyguard(armyState, instanceId);
    selectedInstanceId = instanceId;
    selectedPanel = "unit";
    render();
    return;
  }
  if (button.dataset.mobileAction === "detach") {
    armyState = armyEngine.setLeaderAttachment(armyState, instanceId, null);
    selectedInstanceId = instanceId;
    selectedPanel = "unit";
    render();
    return;
  }
  selectRosterPanel("unit", instanceId);
  openMobileDetailsSheet();
}

function renderSavedRosterCard(save) {
  const faction = savedRosterFaction(save);
  const playLabel = window.ArcadienPlayMode?.hasActive?.(save.id) ? "Resume" : "Play Mode";
  return `
    <article class="savedRosterCard" role="button" tabindex="0" data-save-id="${escapeHtml(save.id)}" data-roster-name="${escapeHtml(normalizedRosterName(save))}" data-faction-id="${escapeHtml(faction.id)}" aria-label="Load ${escapeHtml(save.document?.name || "Unnamed roster")}">
      <div class="savedRosterIdentity">
        <span class="savedRosterFactionMark" data-allegiance="${escapeHtml(faction.allegiance)}" aria-hidden="true">
          <img src="assets/factions/${escapeHtml(faction.icon)}" alt="">
        </span>
        <div class="savedRosterText">
          <b>${escapeHtml(save.document?.name || "Unnamed roster")}</b>
          <small>${escapeHtml(savedRosterMetadata(save.document || {}, faction))}</small>
          <small class="savedRosterEdited"><time datetime="${escapeHtml(savedRosterEditedIso(save))}">Edited ${escapeHtml(formatSavedRosterEditedAgo(save))}</time></small>
        </div>
      </div>
      <div class="savedRosterActions">
        <button class="startPlayRoster" data-save-id="${escapeHtml(save.id)}">${playLabel}</button>
        <button class="startDeleteRoster iconButton" data-save-id="${escapeHtml(save.id)}" aria-label="Delete ${escapeHtml(save.document?.name || "Unnamed roster")}" title="Delete roster"><span aria-hidden="true">🗑</span></button>
      </div>
    </article>
  `;
}

function renderSavedRosterCollection(saves) {
  if (!savedRosterGroupByFaction) return saves.map(renderSavedRosterCard).join("");
  const groups = new Map();
  for (const save of saves) {
    const faction = savedRosterFaction(save);
    if (!groups.has(faction.id)) groups.set(faction.id, { faction, saves: [] });
    groups.get(faction.id).saves.push(save);
  }
  return [...groups.values()]
    .sort((left, right) => Math.max(...right.saves.map(savedRosterEditedTime)) - Math.max(...left.saves.map(savedRosterEditedTime)) || left.faction.label.localeCompare(right.faction.label))
    .map(group => `
      <section class="savedRosterFactionGroup" data-faction-group="${escapeHtml(group.faction.id)}">
        <h3>${escapeHtml(group.faction.label)} <span>${group.saves.length}</span></h3>
        <div class="savedRosterFactionCards">${group.saves.map(renderSavedRosterCard).join("")}</div>
      </section>
    `).join("");
}

function renderStartScreen() {
  const restoreView = window.ArcadienViewState?.capture(startScreen);
  const saves = sortedSavedRosterLibrary(savedRosterLibrary(), savedRosterSortMode);
  const games = window.ArcadienPlayMode?.listResults?.() || [];
  const factionOptions = savedRosterFactionOptions(saves);
  const syncProvider = syncStatus?.available === false
    ? null
    : window.OneDriveRosterSync?.available ? window.OneDriveRosterSync : window.desktopRosterSync;
  const syncLabel = syncStatus?.connected === false ? "Reconnect" : "Sync";
  const homeThemeButtons = ["light", "dark", "custom"].map(theme => `<button type="button" data-home-theme="${theme}" class="${activeThemeName() === theme ? "active" : ""}" aria-pressed="${activeThemeName() === theme}">${theme[0].toUpperCase() + theme.slice(1)}</button>`).join("");
  startScreen.innerHTML = `
    <div class="startHeader">
      <div class="startHeaderLead">
        <div class="startBrandRow">
          <span class="startBrand" aria-label="Arcadien Army Assembler"><span>Arcadien</span> <span>Army</span> <span>Assembler</span></span>
          <a class="startSupportLink" href="https://ko-fi.com/thearcadienwargamer">☕ Support development</a>
        </div>
        <div class="startIntro">
          ${libraryTab === "lists" ? `<button class="startNewRoster primaryAction" id="startNewRoster">+ New Roster</button>` : libraryTab === "crusades" ? `<p class="gameHistorySummary">Local Orders of Battle · lasting unit progression</p>` : `<p class="gameHistorySummary">${games.length} completed game${games.length === 1 ? "" : "s"} saved on this device</p>`}
        </div>
      </div>
      <div class="startHeaderActions">
        ${syncProvider ? `<button id="startSyncRosters">${syncLabel}</button>` : ""}
        ${syncProvider ? `<button id="startManageSync" title="Review and remove lists and games included in OneDrive Sync">Sync Data</button>` : ""}
        <button id="startImportRoster" title="Import a share code or JSON backup">Import</button>
        <button id="startCheckUpdates" title="Check for a newer app release"><span class="updateButtonWide">Check for Updates</span><span class="updateButtonNarrow">Updates</span></button>
      </div>
    </div>
    ${rosterStorageWarning ? `<p class="warning" role="alert">${escapeHtml(rosterStorageWarning)}</p>` : ""}
    <div class="startLibraryToolbar">
    <nav class="startLibraryTabs" aria-label="Saved content">
      <button id="showListsTab" type="button" class="${libraryTab === "lists" ? "active" : ""}" aria-current="${libraryTab === "lists" ? "page" : "false"}">Lists <span>${saves.length}</span></button>
      <button id="showGamesTab" type="button" class="${libraryTab === "games" ? "active" : ""}" aria-current="${libraryTab === "games" ? "page" : "false"}">Games <span>${games.length}</span></button>
      <button id="showCrusadesTab" type="button" class="${libraryTab === "crusades" ? "active" : ""}" aria-current="${libraryTab === "crusades" ? "page" : "false"}">Crusades <span>${window.ArcadienCrusades?.count() || 0}</span></button>
    </nav>
      <div class="segmentedControl themeToggle startThemeToggle" role="group" aria-label="Color theme">
        ${homeThemeButtons}
      </div>
    </div>
    <details id="startRosterFilterPanel" class="startRosterFilterPanel ${libraryTab === "lists" ? "" : "startMobileSettingsPanel"}" ${savedRosterFiltersOpen ? "open" : ""}>
      <summary><b>Sort / Theme</b><span ${libraryTab === "lists" ? 'id="savedRosterFilterSummary"' : ''} class="muted">${libraryTab === "games" ? `${games.length} games` : libraryTab === "crusades" ? `${window.ArcadienCrusades?.count() || 0} forces` : ""}</span></summary>
      <div class="segmentedControl themeToggle startFilterThemeToggle" role="group" aria-label="Color theme">${homeThemeButtons}</div>
      ${libraryTab === "lists" ? `<div class="startRosterFilters">
        <label class="startRosterSearch">
          <span>Search lists</span>
          <input id="startRosterSearch" type="search" placeholder="Search list names" value="${escapeHtml(savedRosterSearchText)}">
        </label>
        <label class="startRosterFactionFilter">
          <span>Faction</span>
          <select id="startRosterFactionFilter">
            <option value="">All factions</option>
            ${factionOptions.map(option => `<option value="${escapeHtml(option.id)}" ${option.id === savedRosterFactionFilter ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
          </select>
        </label>
        <label class="startRosterSort">
          <span>Sort</span>
          <select id="startRosterSort">
            <option value="edited-desc" ${savedRosterSortMode === "edited-desc" ? "selected" : ""}>Recently edited</option>
            <option value="name-asc" ${savedRosterSortMode === "name-asc" ? "selected" : ""}>Name A–Z</option>
            <option value="points-desc" ${savedRosterSortMode === "points-desc" ? "selected" : ""}>Points high–low</option>
            <option value="points-asc" ${savedRosterSortMode === "points-asc" ? "selected" : ""}>Points low–high</option>
          </select>
        </label>
        <label class="startRosterGroupToggle"><input id="startRosterGroupByFaction" type="checkbox" ${savedRosterGroupByFaction ? "checked" : ""}> Group by faction</label>
      </div>` : ""}
    </details>
    ${libraryTab === "lists" ? `<div class="savedRosterCards">
      ${saves.length ? renderSavedRosterCollection(saves) : `<p class="muted">No saved rosters yet.</p>`}
      <p id="savedRosterNoMatches" class="muted" hidden>No rosters match those filters.</p>
    </div>` : libraryTab === "crusades" ? window.ArcadienCrusades.render() : renderGameHistory(games)}
  `;
  document.getElementById("startImportRoster").onclick = openRosterShareCodeModal;
  document.getElementById("startCheckUpdates").onclick = checkForAppUpdate;
  const syncButton = document.getElementById("startSyncRosters");
  if (syncButton) syncButton.onclick = syncSavedRosters;
  const manageSyncButton = document.getElementById("startManageSync");
  if (manageSyncButton) manageSyncButton.onclick = openSyncDataManager;
  for (const button of startScreen.querySelectorAll("[data-home-theme]")) {
    button.onclick = button.dataset.homeTheme === "custom"
      ? openCustomThemeEditor
      : () => setTheme(button.dataset.homeTheme);
  }
  document.getElementById("showListsTab").onclick = () => { libraryTab = "lists"; renderStartScreen(); };
  document.getElementById("showGamesTab").onclick = () => { libraryTab = "games"; renderStartScreen(); };
  document.getElementById("showCrusadesTab").onclick = () => { libraryTab = "crusades"; renderStartScreen(); };
  if (libraryTab === "crusades") window.ArcadienCrusades.bind(startScreen, {
    rosters: savedRosterLibrary, refresh: renderStartScreen, openEditor: openCrusadeCatalogue,
    listBattles: () => window.ArcadienPlayMode?.listResults?.() || [],
    hasActiveBattle: forceId => window.ArcadienPlayMode?.hasActive?.(`crusade:${forceId}`),
    openBattle: (forceId, document) => window.ArcadienPlayMode.open(`crusade:${forceId}`, document),
    factions: () => (engineData.factionNavigation || []).flatMap(group => group.factions.flatMap(faction =>
      (faction.modes?.length ? faction.modes : [{ id: faction.defaultMode || faction.id, label: faction.label }])
        .map(mode => ({ id: mode.id, faction: faction.id, label: /^(generic|default)$/i.test(mode.label || mode.name || "") ? faction.label : mode.label || mode.name || faction.label })))),
    decodeShareCode: decodeRosterShareCode,
    importDocuments: async text => {
      const records = importedRosterRecords(await normalizeImportedJsonPayload(JSON.parse(text)));
      if (!records.length) throw new Error("No army lists were found in that file.");
      for (let index = 0; index < records.length; index++) await validateImportedRosterHydration(records[index], index);
      return records.map(record => record.document);
    }
  });
  const newRosterButton = document.getElementById("startNewRoster");
  if (newRosterButton) newRosterButton.onclick = openNewRosterModal;
  const rosterSearch = document.getElementById("startRosterSearch");
  if (rosterSearch) rosterSearch.oninput = event => {
    savedRosterSearchText = event.target.value;
    applySavedRosterFilters();
  };
  const rosterFactionFilter = document.getElementById("startRosterFactionFilter");
  if (rosterFactionFilter) rosterFactionFilter.onchange = event => {
    savedRosterFactionFilter = event.target.value;
    applySavedRosterFilters();
  };
  const filterPanel = document.getElementById("startRosterFilterPanel");
  if (filterPanel) filterPanel.ontoggle = () => { savedRosterFiltersOpen = filterPanel.open; };
  const rosterSort = document.getElementById("startRosterSort");
  if (rosterSort) rosterSort.onchange = event => {
    savedRosterSortMode = event.target.value;
    renderStartScreen();
  };
  const groupByFaction = document.getElementById("startRosterGroupByFaction");
  if (groupByFaction) groupByFaction.onchange = event => {
    savedRosterGroupByFaction = event.target.checked;
    renderStartScreen();
  };
  for (const card of startScreen.querySelectorAll(".savedRosterCard")) {
    card.onclick = event => {
      if (event.target.closest("button")) return;
      loadRosterById(card.dataset.saveId);
    };
    card.onkeydown = event => {
      if (!['Enter', ' '].includes(event.key) || event.target.closest("button")) return;
      event.preventDefault();
      loadRosterById(card.dataset.saveId);
    };
  }
  for (const button of startScreen.querySelectorAll(".startPlayRoster")) {
    button.onclick = event => {
      event.stopPropagation();
      openSavedRosterPlayMode(button.dataset.saveId);
    };
  }
  for (const button of startScreen.querySelectorAll(".startDeleteRoster")) {
    button.onclick = event => {
      event.stopPropagation();
      requestDeleteRoster(button.dataset.saveId);
    };
  }
  for (const card of startScreen.querySelectorAll(".gameHistoryCard")) {
    const open = () => window.ArcadienPlayMode?.openResult?.(card.dataset.resultId);
    card.onclick = event => {
      if (event.target.closest("button")) return;
      open();
    };
    card.onkeydown = event => {
      if (!["Enter", " "].includes(event.key) || event.target.closest("button")) return;
      event.preventDefault();
      open();
    };
  }
  for (const button of startScreen.querySelectorAll("[data-delete-result]")) {
    button.onclick = async event => {
      event.stopPropagation();
      const game = games.find(item => item.resultId === button.dataset.deleteResult);
      const matchup = `${game?.setup?.yourName || "You"} vs ${game?.setup?.opponentName || "Opponent"}`;
      if (!confirm(`Delete the saved scorecard for ${matchup}? This cannot be undone.`)) return;
      if (await window.ArcadienPlayMode?.deleteResult?.(button.dataset.deleteResult)) renderStartScreen();
    };
  }
  applySavedRosterFilters();
  restoreView?.();
}

function renderGameHistory(games) {
  if (!games.length) return `<div class="gameHistoryEmpty"><b>No completed games yet.</b><p>Finish a game in Play Mode and its final scorecard will appear here.</p></div>`;
  return `<div class="gameHistoryCards">${games.map(renderGameHistoryCard).join("")}</div>`;
}

function renderGameHistoryCard(game) {
  const yourScore = gameScoreTotal(game, "you");
  const opponentScore = gameScoreTotal(game, "opponent");
  const outcome = yourScore === opponentScore ? "Draw" : yourScore > opponentScore ? "Victory" : "Defeat";
  const faction = game.setup?.yourFaction || game.roster?.subfaction || game.roster?.faction || "Unknown faction";
  const opponentFaction = game.setup?.opponentFaction || "Unknown faction";
  return `
    <article class="gameHistoryCard" role="button" tabindex="0" data-result-id="${escapeHtml(game.resultId)}" aria-label="Open scorecard for ${escapeHtml(game.setup?.yourName || "You")} versus ${escapeHtml(game.setup?.opponentName || "Opponent")}">
      <div class="gameHistoryOutcome ${outcome.toLowerCase()}"><span>${escapeHtml(outcome)}</span><strong>${yourScore}<i>–</i>${opponentScore}</strong></div>
      <div class="gameHistoryDetails">
        <b>${escapeHtml(game.setup?.yourName || "You")} <span>vs</span> ${escapeHtml(game.setup?.opponentName || "Opponent")}</b>
        <small>${escapeHtml(faction)} vs ${escapeHtml(opponentFaction)}</small>
        <small>${escapeHtml(game.roster?.name || "Match")} · ${escapeHtml(formatGameHistoryDate(game.endedAt))}</small>
      </div>
      <button class="dangerButton gameHistoryDelete" type="button" data-delete-result="${escapeHtml(game.resultId)}" aria-label="Delete scorecard for ${escapeHtml(game.setup?.yourName || "You")} versus ${escapeHtml(game.setup?.opponentName || "Opponent")}">Delete</button>
    </article>`;
}

function gameScoreTotal(game, player) {
  return (game.ledger || []).filter(item => item.player === player).reduce((total, item) => total + Number(item.amount || 0), 0);
}

function formatGameHistoryDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
}

function applySavedRosterFilters() {
  if (!startScreen) return;
  const query = savedRosterSearchText.trim().toLocaleLowerCase();
  const cards = [...startScreen.querySelectorAll(".savedRosterCard")];
  let visibleCount = 0;
  for (const card of cards) {
    const visible = (!query || card.dataset.rosterName.includes(query))
      && (!savedRosterFactionFilter || card.dataset.factionId === savedRosterFactionFilter);
    card.hidden = !visible;
    if (visible) visibleCount += 1;
  }
  const summary = document.getElementById("savedRosterFilterSummary");
  if (summary) summary.textContent = query || savedRosterFactionFilter
    ? `${visibleCount} of ${cards.length} roster${cards.length === 1 ? "" : "s"}`
    : `${cards.length} roster${cards.length === 1 ? "" : "s"} · ${{"edited-desc":"newest first","name-asc":"A–Z","points-desc":"points ↓","points-asc":"points ↑"}[savedRosterSortMode] || "newest first"}`;
  const noMatches = document.getElementById("savedRosterNoMatches");
  if (noMatches) noMatches.hidden = cards.length === 0 || visibleCount > 0;
  for (const group of startScreen.querySelectorAll(".savedRosterFactionGroup")) {
    group.hidden = ![...group.querySelectorAll(".savedRosterCard")].some(card => !card.hidden);
  }
}

function openNewRosterModal() {
  if (!preserveCurrentRosterBeforeLeaving()) return;
  const firstFaction = factionRecords()[0]?.id || "";
  const record = factionRecords().find(item => item.id === (currentFaction || firstFaction));
  newRosterDraft = {
    faction: currentFaction || firstFaction,
    subfaction: currentSubfaction || record?.defaultMode || currentFaction || firstFaction,
    pointsLimit: Number(pointsLimitInput.value || 2000) || 2000,
    detachmentIds: []
  };
  newRosterModal.hidden = false;
  renderNewRosterForm();
}

function closeNewRosterModal() {
  newRosterModal.hidden = true;
  newRosterDraft = null;
}

function draftArmyDefinition() {
  return engineData.armies?.[newRosterDraft?.subfaction] || engineData.armies?.[newRosterDraft?.faction] || null;
}

function renderNewRosterForm() {
  if (!newRosterDraft) return;
  const draftRecord = factionRecords().find(item => item.id === newRosterDraft.faction) || null;
  const draftModes = draftRecord?.modes || [];
  const showDraftSubfaction = shouldShowSubfactionReference(draftRecord);
  const army = draftArmyDefinition();
  const detachments = army?.detachments || [];
  const detachmentGroups = groupDetachmentsForNewRoster(detachments);
  const selectedIds = new Set(newRosterDraft.detachmentIds);
  const selectedDetachments = detachments.filter(detachment => selectedIds.has(detachment.id));
  const detachmentPoints = selectedDetachments.reduce((sum, detachment) => sum + Number(detachment.detachmentPoints || 0), 0);
  const pointLimit = armyEngine.detachmentPointLimitFor(newRosterDraft.pointsLimit);
  const soloIncursionAllowed = newRosterDraft.pointsLimit <= 1000 && selectedDetachments.length === 1 && detachmentPoints <= 3;
  const overLimit = detachmentPoints > pointLimit && !soloIncursionAllowed;
  newRosterForm.innerHTML = `
    <div class="newRosterLayout">
      <div class="newRosterSetup">
        <label class="formRow"><b>Faction</b>
          <select id="newRosterFaction">${factionOptionGroups(newRosterDraft.faction)}</select>
        </label>
        ${showDraftSubfaction ? `<label class="formRow"><b>Chapter / Army</b>
          <select id="newRosterSubfaction">
            ${draftModes.map(mode => `<option value="${escapeHtml(mode.id)}" ${mode.id === newRosterDraft.subfaction ? "selected" : ""}>${escapeHtml(mode.label)}</option>`).join("")}
          </select>
        </label>` : ""}
        <div class="formRow">
          <b>Battle size</b>
          <div class="battleSizeChoices">
            ${[
              { label: "1K", value: 1000 },
              { label: "2K", value: 2000 },
              { label: "3K", value: 3000 }
            ].map(size => `
              <label><input type="radio" name="newRosterPoints" value="${size.value}" ${newRosterDraft.pointsLimit === size.value ? "checked" : ""}> ${size.label}</label>
            `).join("")}
          </div>
        </div>
        <div class="formRow">
          <b>Detachments</b>
          <small>${detachmentPoints}/${pointLimit} DP selected${soloIncursionAllowed ? " - solo 3DP detachment allowed at 1K" : ""}</small>
          <div class="detachmentChoiceList">
            ${detachments.length ? detachmentGroups.map(group => `
              <div class="detachmentChoiceGroup">
                <h3>${escapeHtml(group.label)}</h3>
                ${group.detachments.map(detachment => renderDetachmentChoice(army, detachment, selectedIds, "newRosterDetachment")).join("")}
              </div>
            `).join("") : `<p class="muted">No detachment data found for this faction.</p>`}
          </div>
          ${overLimit ? `<p class="warning">This is over the Detachment Point limit for this battle size.</p>` : ""}
        </div>
      </div>
      <aside class="newRosterPreview">
        ${renderNewRosterDetachmentPreview(army, selectedDetachments)}
      </aside>
    </div>
    <div class="modalActions">
      <button id="cancelNewRoster">Cancel</button>
      <button id="createNewRoster" ${!newRosterDraft.faction || !selectedDetachments.length ? "disabled" : ""}>Create roster</button>
    </div>
  `;
  document.getElementById("newRosterFaction").onchange = event => {
    newRosterDraft.faction = event.target.value;
    const selectedRecord = factionRecords().find(item => item.id === newRosterDraft.faction) || null;
    newRosterDraft.subfaction = selectedRecord?.defaultMode || newRosterDraft.faction;
    newRosterDraft.detachmentIds = [];
    renderNewRosterForm();
  };
  const newRosterSubfaction = document.getElementById("newRosterSubfaction");
  if (newRosterSubfaction) {
    newRosterSubfaction.onchange = event => {
      newRosterDraft.subfaction = event.target.value;
      newRosterDraft.detachmentIds = [];
      renderNewRosterForm();
    };
  }
  for (const input of newRosterForm.querySelectorAll("input[name='newRosterPoints']")) {
    input.onchange = event => {
      newRosterDraft.pointsLimit = Number(event.target.value || 2000);
      renderNewRosterForm();
    };
  }
  bindDetachmentPreviews(newRosterForm);
  for (const input of newRosterForm.querySelectorAll(".newRosterDetachment")) {
    input.onchange = () => {
      newRosterDraft.detachmentIds = [...newRosterForm.querySelectorAll(".newRosterDetachment:checked")]
        .map(item => item.dataset.detachmentId);
      renderNewRosterForm();
    };
  }
  document.getElementById("cancelNewRoster").onclick = closeNewRosterModal;
  document.getElementById("createNewRoster").onclick = createRosterFromDraft;
}

function detachmentDispositionNames(army, detachment) {
  return [...new Set((detachment.forceDispositions?.length ? detachment.forceDispositions : [detachment.forceDisposition]).filter(Boolean).map(item => typeof item === "string" ? (army.forceDispositions || []).find(d => d.id === item)?.name || item : item.name).filter(Boolean))];
}

function renderDispositionIcons(army, detachment) {
  const shapes = {
    "Take and Hold": ['#23683e', '<path stroke="#d8dcd0" stroke-width="1" d="M4 2h24v22L16 31 4 24Z"/><path fill="#e2e5d6" d="M8.5 14a7.5 8 0 0 1 15 0l-1 4-3 1v4h-2v-3h-1v4h-2v-4h-1v3h-2v-4l-3-1Z"/><path fill="#23683e" d="M10 14q3-2 5 0l-1 3h-3Zm7 0q3-2 5 0l-1 3h-3Zm-1 2-2 3h4Z"/>'],
    "Purge the Foe": ['#982820', '<path stroke="#d8dcd0" stroke-width="1" stroke-linejoin="round" d="M2 3h28L16 30Z"/><path fill="#e2e5d6" d="M14.5 6h3v2h-1v4h3v2h-3v10L16 26l-.5-2V14h-3v-2h3V8h-1Z"/>'],
    "Priority Assets": ['#977d18', '<path stroke="#d8dcd0" stroke-width="1" stroke-linejoin="round" d="m16 1 15 15-15 15L1 16Z"/><circle fill="#e2e5d6" cx="16" cy="16" r="3.5"/><path fill="#e2e5d6" d="m16 11-3-5h2V4h2v2h2Zm0 10-3 5h2v2h2v-2h2ZM11 16l-5-3v2H4v2h2v2Zm10 0 5-3v2h2v2h-2v2Z"/>'],
    "Disruption": ['#135872', '<path stroke="#d8dcd0" stroke-width="1" stroke-linejoin="round" d="M8 3h16l7 13-7 13H8L1 16Z"/><path stroke="#e2e5d6" stroke-width="4" stroke-linecap="square" d="m10 10 12 12m0-12L10 22"/>'],
    "Reconnaissance": ['#08706b', '<circle stroke="#d8dcd0" stroke-width="1" cx="16" cy="16" r="15"/><path fill="none" stroke="#e2e5d6" stroke-width="2.5" stroke-linejoin="round" d="M5 16q11-13 22 0-11 13-22 0Z"/><circle fill="#e2e5d6" cx="16" cy="16" r="5"/><circle fill="#08706b" cx="16" cy="16" r="2.5"/><circle fill="#e2e5d6" cx="17" cy="14.5" r="1"/>']
  };
  return detachmentDispositionNames(army, detachment).map(name => {
    const icon = shapes[name];
    const id = "dispositionPopover" + (++rulePopupCounter);
    const image = icon ? `<svg viewBox="0 0 32 32" aria-hidden="true" fill="${icon[0]}">${icon[1]}</svg>` : `<span aria-hidden="true">${escapeHtml(forceDispositionMark(name))}</span>`;
    return `<button type="button" class="dispositionIconButton" popovertarget="${id}" aria-label="Disposition: ${escapeHtml(name)}" title="${escapeHtml(name)}">${image}</button><span id="${id}" popover="auto" class="dispositionPopover">${escapeHtml(name)}</span>`;
  }).join("");
}

function bindDispositionIcons(container) {
  for (const button of container.querySelectorAll(".dispositionIconButton")) {
    const popup = container.querySelector("#" + button.getAttribute("popovertarget"));
    const position = () => { const rect = button.getBoundingClientRect(); popup.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 190)) + "px"; popup.style.top = rect.bottom + 5 + "px"; };
    button.onclick = event => { event.stopPropagation(); position(); };
    button.onpointerenter = event => { if (event.pointerType === "mouse") { position(); popup.showPopover(); } };
    button.onpointerleave = event => { if (event.pointerType === "mouse") popup.hidePopover(); };
    button.onfocus = () => { if (button.matches(":focus-visible")) { position(); popup.showPopover(); } };
    button.onblur = () => popup.hidePopover();
  }
}

function renderDetachmentChoice(army, detachment, selectedIds, inputClass) {
  const key = "detachment-preview:" + (army.id || army.faction) + ":" + detachment.id + ":" + inputClass;
  const rules = detachment.rules || [];
  return `
    <div class="detachmentPickerRow">
      <details class="detachmentPreview" data-disclosure-key="${escapeHtml(key)}" ${disclosureOpenAttribute(key)}>
        <summary class="detachmentPreviewHeading">
          <span class="detachmentPreviewMarker" aria-hidden="true">▸</span>
          <span class="optionName">${escapeHtml(detachment.name)}</span>
          <span class="detachmentRowMeta"><span class="dispositionIcons">${renderDispositionIcons(army, detachment)}</span><span class="optionLimits">${Number(detachment.detachmentPoints || 0)}DP</span></span>
        </summary>
        <div class="detachmentPreviewRules">
          ${detachmentDispositionNames(army, detachment).length ? `<p class="detachmentDispositionNames"><b>Dispositions:</b> ${detachmentDispositionNames(army, detachment).map(escapeHtml).join(", ")}</p>` : ""}
          ${rules.length ? rules.map(rule => `<section><b>${escapeHtml(rule.name)}</b><p>${formatDescription(rule.description)}</p></section>`).join("") : `<p class="muted">No detachment rule text found.</p>`}
        </div>
      </details>
      <input class="${inputClass}" type="checkbox" aria-label="Select ${escapeHtml(detachment.name)}" data-detachment-id="${escapeHtml(detachment.id)}" ${selectedIds.has(detachment.id) ? "checked" : ""}>
    </div>
  `;
}

function bindDetachmentPreviews(container) {
  bindDispositionIcons(container);
  for (const details of container.querySelectorAll(".detachmentPreview")) {
    details.ontoggle = event => {
      if (event.target === details && details.isConnected) sidebarDisclosureState[details.dataset.disclosureKey] = details.open;
    };
  }
}

function groupDetachmentsForNewRoster(detachments) {
  const groups = new Map();
  for (const detachment of detachments || []) {
    const points = Number(detachment.detachmentPoints || 0);
    const key = Number.isFinite(points) && points > 0 ? points : 0;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(detachment);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left - right)
    .map(([points, items]) => ({
      label: points > 0 ? `${points} DP` : "No DP listed",
      detachments: [...items].sort((left, right) => String(left.name || "").localeCompare(String(right.name || "")))
    }));
}

function renderNewRosterDetachmentPreview(army, detachments) {
  if (!army) {
    return `<p class="muted">Choose a faction to preview detachment rules.</p>`;
  }
  if (!detachments.length) {
    return `
      <details class="previewMaster" open>
        <summary>Detachment Preview</summary>
        <p class="muted">Select one or more detachments to preview their rules, upgrades, and stratagems.</p>
      </details>
    `;
  }
  return `
    <details class="previewMaster" open>
      <summary>Detachment Preview <small>${detachments.length}</small></summary>
      <div class="previewContents">
        ${detachments.map(detachment => renderNewRosterDetachmentCard(army, detachment)).join("")}
      </div>
    </details>
  `;
}

function renderNewRosterDetachmentCard(army, detachment) {
  const enhancements = (army.enhancements || []).filter(item => (item.detachmentIds || []).includes(detachment.id));
  const stratagems = (detachment.stratagems || []).map(stratagem => ({
    ...stratagem,
    detachmentName: detachment.name,
    tone: 0
  }));
  return `
    <details class="previewDetachment" open>
      <summary>
        <span>${escapeHtml(detachment.name)}</span>
        <small>${Number(detachment.detachmentPoints || 0)}DP</small>
      </summary>
      <div class="previewDetachmentBody">
        ${renderDetachmentForceDispositionNote(detachment)}
        <details class="previewSection" open>
          <summary>Detachment Rule${(detachment.rules || []).length === 1 ? "" : "s"}</summary>
          ${(detachment.rules || []).length ? (detachment.rules || []).map(rule => `
            <details class="previewItem">
              <summary>${escapeHtml(rule.name)}</summary>
              <p>${formatDescription(rule.description)}</p>
            </details>
          `).join("") : `<p class="muted">No detachment rule text found.</p>`}
        </details>
        <details class="previewSection">
          <summary>Enhancements & Upgrades <small>${enhancements.length}</small></summary>
          ${enhancements.length ? enhancements.map(item => `
            <details class="previewItem">
              <summary>${escapeHtml(item.name)}${item.kind === "upgrade" ? ` <small>Upgrade</small>` : ""}${item.points ? ` <small>${item.points} pts</small>` : ""}</summary>
              ${renderEnhancementDescription(item) || `<p class="muted">No rule text found.</p>`}
            </details>
          `).join("") : `<p class="muted">No enhancements or upgrades found for this detachment.</p>`}
        </details>
        <details class="previewSection">
          <summary>Detachment Stratagems <small>${stratagems.length}</small></summary>
          ${stratagems.length ? stratagems.map(renderStratagemItem).join("") : `<p class="muted">No detachment stratagems found for this detachment.</p>`}
        </details>
      </div>
    </details>
  `;
}

async function createRosterFromDraft() {
  if (!newRosterDraft?.faction || !newRosterDraft.detachmentIds.length) return;
  appMode = "loading";
  currentRosterSaveId = null;
  armyState = null;
  roster = [];
  rosterRecoveryWarnings = [];
  currentFaction = newRosterDraft.faction;
  currentSubfaction = newRosterDraft.subfaction || currentFactionRecord()?.defaultMode || currentFaction;
  factionSelect.value = currentFaction;
  renderSubfactionControl();
  await loadSelectedFactionData();
  pointsLimitInput.value = newRosterDraft.pointsLimit;
  rosterNameInput.value = "";
  rosterDisplay = defaultRosterDisplay();
  selectedInstanceId = null;
  selectedPanel = "configuration";
  armyState = armyEngine.createArmyState(currentArmyDefinition());
  armyState = armyEngine.setSelectedDetachments(currentArmyDefinition(), armyState, newRosterDraft.detachmentIds);
  closeNewRosterModal();
  appMode = "builder";
  showBuilder();
  autosaveCurrentRoster({ reportFailure: true });
}

function renderArmyAssignments() {
  const armyAssignments = document.getElementById("armyAssignments");
  if (!armyAssignments) return;
  if (!roster.length) {
    armyAssignments.innerHTML = `<p class="muted">Add units to select a Warlord and attach Leaders.</p>`;
    return;
  }
  const leaders = roster.filter(item => item.unitPackage.definition.roles?.leader);
  armyAssignments.innerHTML = `
    <label class="optionRow"><b>Warlord</b>
      <select id="warlordSelect"><option value="">Not selected</option>${renderRosterUnitOptions(roster, {
        legalFor: item => armyEngine.canSelectWarlord(item, armyState, currentArmyDefinition())
      })}</select>
    </label>
    ${leaders.map(leader => {
      const assignment = (armyState.attachments || []).find(item => item.leaderInstanceId === leader.instanceId);
      return `<label class="optionRow"><b>${renderRosterUnitPlainLabel(leader)} leads</b>
        <select class="leaderTarget" data-leader-id="${escapeHtml(leader.instanceId)}">
          <option value="">Not attached</option>
          ${renderRosterUnitOptions(roster.filter(item => item.instanceId !== leader.instanceId), {
            selectedId: assignment?.targetInstanceId,
            groupByLegality: true,
            legalFor: target => armyEngine.leaderCanTarget(
              leader,
              { selectionKey: target.unitPackage.selectionKey, name: target.unitPackage.name }, armyState, currentArmyDefinition()
            )
          })}
        </select>
      </label>`;
    }).join("") || `<p class="muted">No Leaders in this roster.</p>`}
  `;
  const warlordSelect = document.getElementById("warlordSelect");
  warlordSelect.value = armyState.warlordInstanceId || "";
  warlordSelect.onchange = event => {
    armyState = armyEngine.setWarlord(armyState, event.target.value || null);
    render();
  };
  for (const select of armyAssignments.querySelectorAll(".leaderTarget")) {
    select.onchange = event => {
      armyState = armyEngine.setLeaderAttachment(armyState, event.target.dataset.leaderId, event.target.value || null);
      render();
    };
  }
}

function renderArmyControls() {
  const armyRulesElement = document.getElementById("armyRules");
  const detachmentSelect = document.getElementById("detachmentSelect");
  const forceDispositionsElement = document.getElementById("forceDispositions");
  const stratagemsElement = document.getElementById("stratagems");
  const enhancementsElement = document.getElementById("enhancements");
  if (!detachmentSelect || !stratagemsElement || !enhancementsElement) return;
  const army = currentArmyDefinition();
  detachmentSelect.innerHTML = "";
  if (!army) {
    if (armyRulesElement) armyRulesElement.innerHTML = `<p class="muted">No army rule data in this catalogue.</p>`;
    detachmentSelect.innerHTML = `<p class="muted">No detachments available.</p>`;
    if (forceDispositionsElement) forceDispositionsElement.innerHTML = `<p class="muted">No force disposition data in this catalogue.</p>`;
    stratagemsElement.innerHTML = `<p class="muted">No stratagem data in this catalogue.</p>`;
    enhancementsElement.innerHTML = "";
    return;
  }

  if (armyRulesElement) {
    armyRulesElement.innerHTML = (army.armyRules || []).length
      ? army.armyRules.map(rule => `
        <details class="sidebarCard ruleDisclosure">
          <summary>${escapeHtml(rule.name)}</summary>
          <p>${formatDescription(rule.description)}</p>
          ${renderArmyRuleTables(rule)}
        </details>
      `).join("")
      : `<p class="muted">No army rule text found in this catalogue.</p>`;
  }

  const selectedDetachmentIds = new Set(armyEngine.selectedDetachmentIds?.(armyState) || [armyState?.detachmentId].filter(Boolean));
  for (const group of groupDetachmentsForNewRoster(army.detachments || [])) {
    const section = document.createElement("div");
    section.className = "detachmentChoiceGroup";
    section.innerHTML = `<h3>${escapeHtml(group.label)}</h3>`;
    for (const detachment of group.detachments) {
      section.insertAdjacentHTML("beforeend", renderDetachmentChoice(army, detachment, selectedDetachmentIds, "detachmentToggle"));
    }
    detachmentSelect.appendChild(section);
  }
  bindDetachmentPreviews(detachmentSelect);
  for (const input of detachmentSelect.querySelectorAll(".detachmentToggle")) {
    input.onchange = () => {
      const ids = [...detachmentSelect.querySelectorAll(".detachmentToggle:checked")].map(item => item.dataset.detachmentId);
      armyState = armyEngine.setSelectedDetachments(army, armyState, ids);
      selectedPanel = "configuration";
      render();
    };
  }

  const detachments = armyEngine.selectedDetachments?.(army, armyState) || [armyEngine.selectedDetachment(army, armyState)].filter(Boolean);
  if (!detachments.length) {
    if (forceDispositionsElement) forceDispositionsElement.innerHTML = `<p class="muted">Select a detachment to choose its force disposition and mission.</p>`;
    stratagemsElement.innerHTML = renderStratagems(army, []);
    enhancementsElement.innerHTML = "";
    return;
  }

  if (forceDispositionsElement) {
    forceDispositionsElement.innerHTML = renderForceDispositionPicker(army, detachments, armyState);
    bindForceDispositionControls(forceDispositionsElement, army);
  }
  stratagemsElement.innerHTML = renderStratagems(army, detachments);

  const enhancementStates = armyEngine.getEnhancementStates(army, armyState, roster);
  enhancementsElement.innerHTML = enhancementStates.length
    ? enhancementStates.map(state => `
      <div class="sidebarCard enhancementCard">
        <div class="enhancementHeading"><b>${escapeHtml(state.name)}</b>${state.kind === "upgrade" ? ` <small>Upgrade</small>` : ""}${state.points ? ` — ${state.points} pts` : ""}${renderEnhancementSources(state, detachments)}</div>
        ${renderEnhancementDescription(state)}
      </div>
    `).join("")
    : `<p class="muted">No enhancements or upgrades are available for this detachment.</p>`;
}

function renderEnhancementSources(enhancement, detachments = armyEngine.selectedDetachments(currentArmyDefinition(), armyState)) {
  const names = [...new Set(detachments.filter(detachment => (enhancement.detachmentIds || []).includes(detachment.id)).map(detachment => detachment.name))];
  return names.length ? `<span class="enhancementSources">${names.map(name => `<small class="enhancementSource" title="Available through ${escapeHtml(name)}">${escapeHtml(name)}</small>`).join("")}</span>` : "";
}

function renderEnhancementDescription(enhancement) {
  const descriptions = [
    ...(enhancement.profiles || []).map(profile => profile.characteristics?.Description).filter(Boolean),
    ...(enhancement.rules || []).map(rule => rule.description).filter(Boolean)
  ];
  return descriptions.length ? `<small>${formatDescription(descriptions.join(" "))}</small>` : "";
}

function renderStratagems(army, detachments) {
  const core = army.coreStratagems || [];
  const selected = detachments.flatMap((detachment, detachmentIndex) =>
    (detachment.stratagems || []).map(stratagem => ({
      ...stratagem,
      detachmentName: detachment.name,
      tone: detachmentIndex % 4
    }))
  );

  if (!core.length && !selected.length) {
    return `<p class="muted">No stratagem records found for the selected detachments.</p>`;
  }

  return `
    ${selected.length ? renderStratagemList("Detachment Stratagems", selected, "detachment") : `<p class="muted">Select a detachment with stratagem records.</p>`}
    ${renderCoreStratagemDropdown(core, "coreStratagems")}
  `;
}

function renderCoreStratagemDropdown(core, key) {
  return `<details class="coreStratagemDisclosure" data-disclosure-key="${escapeHtml(key)}" ${disclosureOpenAttribute(key, false)}><summary>Core Stratagems <small>${core.length}</small></summary>${core.length ? renderStratagemList("Core Stratagems", core, "core") : `<p class="muted">No Core stratagem records are present in this catalogue.</p>`}</details>`;
}

function renderStratagemList(title, stratagems, kind) {
  return `
    <div class="stratagemList ${kind === "core" ? "stratagemListCore" : "stratagemListDetachment"}">
      <h4>${escapeHtml(title)} <small>${stratagems.length}</small></h4>
      ${stratagems.map(renderStratagemItem).join("")}
    </div>
  `;
}

function renderStratagemItem(stratagem) {
  const scopeClass = stratagem.scope === "core" ? "stratagemCore" : `stratagemDetachment stratagemTone${stratagem.tone || 0}`;
  const sourceLabel = stratagem.scope === "core" ? "Core" : stratagem.detachmentName || stratagem.detachment || "Detachment";
  return `
    <details class="stratagemItem ${scopeClass}">
      <summary>
        <span class="stratagemName">${escapeHtml(stratagem.name)}</span>
        <span class="stratagemMeta">
          ${stratagem.cpCost ? `<b>${escapeHtml(stratagem.cpCost)}CP</b>` : ""}
          <small>${escapeHtml(sourceLabel)}</small>
        </span>
      </summary>
      <div class="stratagemBody">
        ${stratagem.type ? `<div><b>Type:</b> ${escapeHtml(stratagem.type)}</div>` : ""}
        ${stratagem.phase ? `<div><b>Phase:</b> ${escapeHtml(stratagem.phase)}</div>` : ""}
        ${stratagem.turn ? `<div><b>Turn:</b> ${escapeHtml(stratagem.turn)}</div>` : ""}
        ${stratagem.legend ? `<p class="stratagemLegend">${escapeHtml(stratagem.legend)}</p>` : ""}
        <p>${formatRichDescription(stratagem.description || "No description provided.")}</p>
      </div>
    </details>
  `;
}

function unitStratagemEligibilityEntry(rosterEntry, groupEntries = []) {
  const members = groupEntries.length ? groupEntries : [rosterEntry];
  return {
    ...rosterEntry,
    keywords: [...new Set(members.flatMap(item =>
      armyEngine.effectiveKeywordsForEntry?.(item, armyState, currentArmyDefinition())
      || item.unitPackage?.keywords
      || item.unitPackage?.definition?.keywords
      || []
    ))],
    targetUnitNames: members.map(configuredRosterUnitName),
    knownKeywords: factionUnits().flatMap(unit =>
      unit.keywords || unit.definition?.keywords || unit.definition?.categories || []
    )
  };
}

function renderUnitStratagems(rosterEntry, groupEntries = []) {
  const army = currentArmyDefinition();
  const eligible = armyEngine.eligibleStratagemsForEntry?.(
    army,
    armyState,
    unitStratagemEligibilityEntry(rosterEntry, groupEntries)
  ) || [];
  const core = eligible.filter(stratagem => stratagem.scope === "core");
  const detachment = eligible.filter(stratagem => stratagem.scope !== "core");
  const disclosureKey = `unitStratagems:${rosterEntry.instanceId}`;
  return `
    <details class="sidebarGroup stratagemsGroup unitStratagemsGroup" data-disclosure-key="${escapeHtml(disclosureKey)}" ${disclosureOpenAttribute(disclosureKey, false)}>
      <summary>Stratagems this unit can use <small>${eligible.length}</small></summary>
      <div class="unitStratagems">
        ${detachment.length ? renderStratagemList("Detachment Stratagems", detachment, "detachment") : ""}
        ${core.length ? renderCoreStratagemDropdown(core, disclosureKey + ":core") : ""}
        ${eligible.length ? "" : `<p class="muted">No stratagem with a verified target rule matches this unit.</p>`}
      </div>
    </details>
  `;
}

function renderUnits() {
  unitList.innerHTML = "";

  if (!selectedFactionDataLoaded()) {
    unitList.innerHTML = `<p class="muted">Loading ${escapeHtml(factionLabelFor(currentSubfaction || currentFaction))} units...</p>`;
    loadSelectedFactionData()
      .then(renderUnits)
      .catch(error => {
        unitList.innerHTML = `<p class="warning">Could not load faction data: ${escapeHtml(error.message)}</p>`;
      });
    return;
  }

  const units = factionUnits()
    .filter(unitMatchesSearch);

  let renderedSections = 0;
  for (const group of catalogueSections.groupUnits(units, unit => armyEngine.effectiveKeywordsForEntry(unit, armyState, currentArmyDefinition()))) {
    if (!group.units.length) continue;
    renderedSections += 1;
    const section = document.createElement("details");
    section.className = "unitSection";
    section.dataset.unitSection = group.section;
    section.open = Boolean(searchText)
      || (Object.prototype.hasOwnProperty.call(unitSectionDisclosureState, group.section)
        ? unitSectionDisclosureState[group.section]
        : false);
    section.ontoggle = event => {
      if (event.target === section && !searchText) unitSectionDisclosureState[group.section] = section.open;
    };
    section.innerHTML = `<summary>${escapeHtml(group.section)} <span>${group.units.length}</span></summary>`;
    const contents = document.createElement("div");
    contents.className = "unitSectionContents";

    for (const unit of group.units) {
      const div = document.createElement("div");
      div.className = "unit";

      const left = document.createElement("span");
      left.innerHTML = `<b>${escapeHtml(unit.name)}</b> — ${unit.defaultSummary.points} pts`;

      const add = document.createElement("button");
      add.textContent = "Add";
      add.onclick = event => {
        event.stopPropagation();
        const rosterEntry = createRosterEntry(unit);
        roster.push(rosterEntry);
        selectedInstanceId = rosterEntry.instanceId;
        selectedPanel = "unit";
        render();
      };

      div.onclick = () => showPreview(unit);

      div.appendChild(left);
      div.appendChild(add);
      contents.appendChild(div);
    }
    section.appendChild(contents);
    unitList.appendChild(section);
  }
  if (!renderedSections) {
    unitList.innerHTML = `<p class="muted">No units match the current filter.</p>`;
  }
  renderMobileUnitAddList(units);
}

async function syncSavedRosters() {
  const oneDrive = window.OneDriveRosterSync?.available ? window.OneDriveRosterSync : null;
  const service = oneDrive || window.desktopRosterSync;
  if (!service || syncActionInFlight) return;
  syncActionInFlight = true;
  setSyncButtonsDisabled(true, "Syncing…");
  showTransientMessage(syncStatus?.connected
    ? "Syncing saved rosters…"
    : "Connecting to OneDrive… Microsoft sign-in may open in your browser.");
  try {
    if (oneDrive && !syncStatus?.connected) {
      setSyncButtonsDisabled(true, "Connecting…");
      await oneDrive.beginSignIn();
      syncStatus = await oneDrive.getStatus();
    }
    const gameState = await window.ArcadienPlayMode?.exportSyncState?.() || { games: [], tombstones: [] };
    const result = await service.sync(savedRosterLibrary(), { rosterTombstones: rosterSyncTombstones(), games: gameState });
    const syncedSaves = await validateSyncedRosterLibrary(result.saves);
    syncStatus = { ...(syncStatus || {}), ...result, available: true, connected: true };
    await saveRosterLibrary(syncedSaves);
    writeRosterSyncTombstones(result.rosterTombstones || []);
    await window.ArcadienPlayMode?.importSyncState?.({ games: result.games || [], tombstones: result.gameTombstones || [] });
    renderStartScreen();
    const { uploaded = 0, downloaded = 0, conflicts = 0, gamesUploaded = 0, gamesDownloaded = 0, deletionsUploaded = 0 } = result.summary || {};
    const rosterUploads = Math.max(0, uploaded - gamesUploaded);
    const rosterDownloads = Math.max(0, downloaded - gamesDownloaded);
    const details = [rosterUploads && `${rosterUploads} list update${rosterUploads === 1 ? "" : "s"} uploaded`, rosterDownloads && `${rosterDownloads} list${rosterDownloads === 1 ? "" : "s"} added`, gamesUploaded && `${gamesUploaded} game update${gamesUploaded === 1 ? "" : "s"} uploaded`, gamesDownloaded && `${gamesDownloaded} game update${gamesDownloaded === 1 ? "" : "s"} added`, deletionsUploaded && `${deletionsUploaded} list removal${deletionsUploaded === 1 ? "" : "s"} propagated`, conflicts && `${conflicts} kept safely`].filter(Boolean);
    const emptyCloud = !savedRosterLibrary().length && Number(result.summary?.cloudRecords || 0) === 0;
    const folderLabel = result.summary?.cloudFolder ? ` OneDrive folder ${result.summary.cloudFolder}.` : "";
    showTransientMessage(details.length
      ? `Synced — ${details.join(", ")}.${folderLabel}`
      : emptyCloud
        ? `OneDrive folder ${result.summary?.cloudFolder || "unknown"} is empty. Reconnect and select the same Microsoft account shown on the other device.`
        : `Synced — your lists already match.${folderLabel}`);
  } catch (error) {
    if (oneDrive && error?.code === "ONEDRIVE_REAUTH_REQUIRED") {
      syncStatus = { available: true, connected: false };
      if (appMode === "library") renderStartScreen();
      showTransientMessage("Your OneDrive connection expired. Opening Microsoft sign-in…");
      try {
        await oneDrive.beginSignIn();
      } catch (signInError) {
        showTransientMessage(`Microsoft sign-in could not start: ${signInError.message}`);
      }
      return;
    }
    try {
      syncStatus = await service.getStatus();
    } catch {
      syncStatus = { available: true, connected: false };
    }
    if (appMode === "library") renderStartScreen();
    showTransientMessage(`Sync could not finish: ${error.message}`);
  } finally {
    syncActionInFlight = false;
    setSyncButtonsDisabled(false);
  }
}

async function cleanSyncedDuplicates() {
  const service = window.OneDriveRosterSync?.available ? window.OneDriveRosterSync : window.desktopRosterSync;
  if (!service?.cleanDuplicates || syncActionInFlight) return;
  if (!confirm("Repair exact duplicate cloud files? Differing rosters and same-named rosters will all be kept.")) return;
  syncActionInFlight = true;
  setSyncButtonsDisabled(true, "Repairing…");
  showTransientMessage("Checking OneDrive for exact duplicate roster files…");
  try {
    const gameState = await window.ArcadienPlayMode?.exportSyncState?.() || { games: [], tombstones: [] };
    const result = await service.cleanDuplicates(savedRosterLibrary(), { rosterTombstones: rosterSyncTombstones(), games: gameState });
    const syncedSaves = await validateSyncedRosterLibrary(result.saves);
    syncStatus = { ...(syncStatus || {}), ...result, available: true, connected: true };
    await saveRosterLibrary(syncedSaves);
    writeRosterSyncTombstones(result.rosterTombstones || []);
    await window.ArcadienPlayMode?.importSyncState?.({ games: result.games || [], tombstones: result.gameTombstones || [] });
    renderStartScreen();
    const cleanup = result.cleanup || {};
    const conflicts = result.summary?.conflicts || 0;
    const conflictCopiesRemoved = cleanup.conflictCopiesRemoved || 0;
    showTransientMessage(`Repair finished — ${cleanup.remoteRemoved || 0} cloud duplicate${cleanup.remoteRemoved === 1 ? "" : "s"} removed${conflictCopiesRemoved ? `, including ${conflictCopiesRemoved} generated conflict cop${conflictCopiesRemoved === 1 ? "y" : "ies"}` : ""}${conflicts ? `; ${conflicts} differing version${conflicts === 1 ? "" : "s"} kept safely` : ""}.`);
  } catch (error) {
    try {
      syncStatus = await service.getStatus();
    } catch {
      syncStatus = { available: true, connected: false };
    }
    if (appMode === "library") renderStartScreen();
    showTransientMessage(`Repair could not finish: ${error.message}`);
  } finally {
    syncActionInFlight = false;
    setSyncButtonsDisabled(false);
  }
}

function setSyncButtonsDisabled(disabled, activeLabel = "") {
  const syncButton = document.getElementById("startSyncRosters");
  const manageButton = document.getElementById("startManageSync");
  for (const button of [syncButton, manageButton].filter(Boolean)) button.disabled = disabled;
  if (syncButton) syncButton.textContent = disabled && activeLabel
    ? activeLabel
    : syncStatus?.connected === false ? "Reconnect" : "Sync";
}

function rosterSyncTombstones() {
  try {
    const value = JSON.parse(localStorage.getItem(ROSTER_TOMBSTONE_KEY) || "[]");
    return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && Number.isFinite(Date.parse(item.deletedAt || ""))) : [];
  } catch {
    return [];
  }
}

function writeRosterSyncTombstones(value) {
  const tombstones = Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && Number.isFinite(Date.parse(item.deletedAt || ""))) : [];
  localStorage.setItem(ROSTER_TOMBSTONE_KEY, JSON.stringify(tombstones));
}

function addRosterSyncTombstone(record) {
  const tombstones = rosterSyncTombstones().filter(item => item.id !== record.id);
  tombstones.push({ id: record.id, name: record.document?.name || "Unnamed roster", deletedAt: new Date().toISOString() });
  writeRosterSyncTombstones(tombstones);
}

async function openSyncDataManager() {
  const syncProvider = window.OneDriveRosterSync?.available ? window.OneDriveRosterSync : window.desktopRosterSync;
  let backdrop = document.getElementById("syncDataModal");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "syncDataModal";
    backdrop.className = "modalBackdrop";
    document.body.appendChild(backdrop);
  }
  const gameState = await window.ArcadienPlayMode?.exportSyncState?.() || { games: [], tombstones: [] };
  const games = gameState.games;
  const rosterTombstones = rosterSyncTombstones();
  const gameTombstones = gameState.tombstones;
  const cloudIdentity = syncStatus?.summary?.cloudIdentity || "";
  backdrop.hidden = false;
  backdrop.innerHTML = `<div class="modalPanel syncDataPanel" role="dialog" aria-modal="true" aria-labelledby="syncDataTitle">
    <header><div><small>ONEDRIVE</small><h2 id="syncDataTitle">Manage Sync Data</h2></div><button type="button" data-close-sync-data>Close</button></header>
    <p>This is this device's local copy of the synchronized set. Press Sync before comparing devices. ${cloudIdentity ? `Last synchronized cloud set: <b>${escapeHtml(cloudIdentity)}</b>. The ID must match on Android and PC.` : "The cloud set ID appears here after a successful Sync."}</p>
    <p>Remove an item here, then press Sync to propagate that deletion to OneDrive and your other devices.</p>
    <section><h3>Roster lists <span>${savedRosterLibrary().length}</span></h3><div class="syncDataRows">${savedRosterLibrary().map(save => `<div><span><b>${escapeHtml(save.document?.name || "Unnamed roster")}</b><small>${escapeHtml(savedRosterMetadata(save.document || {}, savedRosterFaction(save)))}</small></span><button class="dangerButton" type="button" data-sync-delete-roster="${escapeHtml(save.id)}">Remove</button></div>`).join("") || `<p class="muted">No roster lists in the synchronized set.</p>`}</div></section>
    <section><h3>Completed games <span>${games.length}</span></h3><div class="syncDataRows">${games.map(game => `<div><span><b>${escapeHtml(game.setup?.yourName || "You")} vs ${escapeHtml(game.setup?.opponentName || "Opponent")}</b><small>${gameScoreTotal(game, "you")}–${gameScoreTotal(game, "opponent")} · ${escapeHtml(formatGameHistoryDate(game.endedAt))}</small></span><button class="dangerButton" type="button" data-sync-delete-game="${escapeHtml(game.resultId)}">Remove</button></div>`).join("") || `<p class="muted">No completed games in the synchronized set.</p>`}</div></section>
    ${rosterTombstones.length ? `<section><h3>Pending/propagated list removals <span>${rosterTombstones.length}</span></h3><div class="syncDeletionMarkers">${rosterTombstones.map(item => `<span>${escapeHtml(item.name || item.id)} · ${escapeHtml(formatGameHistoryDate(item.deletedAt))}</span>`).join("")}</div></section>` : ""}
    ${gameTombstones.length ? `<section><h3>Pending/propagated game removals <span>${gameTombstones.length}</span></h3><div class="syncDeletionMarkers">${gameTombstones.map(item => `<span>Deleted game · ${escapeHtml(formatGameHistoryDate(item.deletedAt))}</span>`).join("")}</div></section>` : ""}
    <div class="syncDataAccountActions">
      ${syncProvider?.cleanDuplicates ? `<button type="button" data-clean-sync-data>De-duplicate OneDrive files</button>` : ""}
      ${syncStatus?.connected ? `<button type="button" data-disconnect-onedrive>Disconnect OneDrive</button>` : ""}
    </div>
  </div>`;
  const close = () => { backdrop.hidden = true; backdrop.innerHTML = ""; };
  backdrop.onclick = event => { if (event.target === backdrop) close(); };
  backdrop.querySelector("[data-close-sync-data]").onclick = close;
  const cleanButton = backdrop.querySelector("[data-clean-sync-data]");
  if (cleanButton) cleanButton.onclick = async () => {
    close();
    await cleanSyncedDuplicates();
  };
  const disconnectButton = backdrop.querySelector("[data-disconnect-onedrive]");
  if (disconnectButton) disconnectButton.onclick = async () => {
    await disconnectRosterSync();
    if (!syncStatus?.connected) close();
  };
  for (const button of backdrop.querySelectorAll("[data-sync-delete-roster]")) button.onclick = async () => {
    const save = savedRosterLibrary().find(item => item.id === button.dataset.syncDeleteRoster);
    if (!save || !confirm(`Remove “${save.document?.name || "Unnamed roster"}” from this device and OneDrive Sync?`)) return;
    await deleteRosterById(save.id);
    openSyncDataManager();
  };
  for (const button of backdrop.querySelectorAll("[data-sync-delete-game]")) button.onclick = async () => {
    if (!confirm("Remove this completed game from this device and OneDrive Sync?")) return;
    await window.ArcadienPlayMode?.deleteResult?.(button.dataset.syncDeleteGame);
    renderStartScreen();
    openSyncDataManager();
  };
}

function applyTestProfileIdentity() {
  if (!activeTestProfile || document.querySelector(".testEnvironmentBanner")) return;
  const label = activeTestProfile.replace(/[-_]+/g, " ").trim();
  document.title = `AAA TEST — ${label || "Test"}`;
  const banner = document.createElement("div");
  banner.className = "testEnvironmentBanner";
  banner.textContent = `TEST ENVIRONMENT · ${label || "isolated"}`;
  document.body.prepend(banner);
  document.documentElement.dataset.testEnvironment = "true";
}

async function disconnectRosterSync() {
  if (syncActionInFlight) return;
  const service = window.OneDriveRosterSync?.available ? window.OneDriveRosterSync : window.desktopRosterSync;
  if (!service?.disconnect || !confirm("Disconnect this device from OneDrive? Synced roster files will remain in OneDrive.")) return;
  try {
    syncStatus = await service.disconnect();
    if (!syncStatus || typeof syncStatus !== "object") syncStatus = { available: true, connected: false };
    renderStartScreen();
    showTransientMessage("OneDrive disconnected from this device.");
  } catch (error) {
    showTransientMessage(`OneDrive could not disconnect: ${error.message}`);
  }
}

function renderMobileUnitAddList(units) {
  if (!mobileUnitAddList) return;
  const grouped = catalogueSections.groupUnits(units, unit => armyEngine.effectiveKeywordsForEntry(unit, armyState, currentArmyDefinition())).filter(group => group.units.length);
  mobileUnitAddList.innerHTML = grouped.length
    ? `${renderMobileAddFilterChips()}
      ${grouped.map(group => {
        const open = Boolean(searchText || mobileAddSectionFilter || mobileAddKeywordFilter || mobileAddSectionDisclosureState[group.section]);
        return `
          <section class="mobileAddSection">
            <button type="button" class="mobileAddSectionHeader" data-mobile-add-section="${escapeHtml(group.section)}">
              <span>${open ? "v" : ">"}</span>
              <b>${escapeHtml(group.section)}</b>
              <small>${group.units.length}</small>
            </button>
            <div class="mobileAddSectionContents" ${open ? "" : "hidden"}>
              ${group.units.map(unit => renderMobileAddUnitRow(unit)).join("")}
            </div>
          </section>
        `;
      }).join("")}`
    : `${renderMobileAddFilterChips()}<p class="muted">No units match the current filter.</p>`;
  for (const button of mobileUnitAddList.querySelectorAll("[data-mobile-filter]")) {
    button.onclick = event => {
      event.stopPropagation();
      const nextFilter = button.dataset.mobileFilter || "";
      mobileAddSectionFilter = "";
      mobileAddKeywordFilter = nextFilter === mobileAddKeywordFilter ? "" : nextFilter;
      renderUnits();
      applyMobileSheetState();
    };
  }
  for (const header of mobileUnitAddList.querySelectorAll("[data-mobile-add-section]")) {
    header.onclick = event => {
      event.stopPropagation();
      const section = header.dataset.mobileAddSection || "";
      mobileAddSectionDisclosureState[section] = !mobileAddSectionDisclosureState[section];
      renderUnits();
    };
  }
  for (const button of mobileUnitAddList.querySelectorAll("[data-mobile-add-unit]")) {
    button.onclick = event => {
      event.stopPropagation();
      const unit = findUnitBySelectionKey(button.dataset.mobileAddUnit);
      if (!unit) return;
      const rosterEntry = createRosterEntry(unit);
      roster.push(rosterEntry);
      selectedInstanceId = rosterEntry.instanceId;
      selectedPanel = "unit";
      render();
      showTransientMessage(`✓ Added ${unit.name} to the roster.`);
    };
  }
  for (const button of mobileUnitAddList.querySelectorAll("[data-mobile-preview-unit]")) {
    button.onclick = event => {
      event.stopPropagation();
      const unit = findUnitBySelectionKey(button.dataset.mobilePreviewUnit);
      if (!unit) return;
      showPreview(unit);
      openMobileDetailsSheet("add");
    };
  }
}

function renderMobileAddFilterChips() {
  const units = factionUnits();
  const chips = [];
  for (const section of catalogueSections.SECTION_ORDER || []) {
    const count = units.filter(unit => sectionForCurrentArmyUnit(unit) === section).length;
    if (count) chips.push({ label: section, count });
  }
  const seen = new Set(chips.map(item => item.label.toLowerCase()));
  const keywordCounts = new Map();
  for (const unit of units) {
    const keywords = [
      ...(unit.keywords || []),
      ...(unit.definition?.keywords || []),
      ...(unit.definition?.categories || []),
      ...(unit.categories || [])
    ].filter(keyword => keyword && !/^Faction:/i.test(keyword));
    for (const keyword of keywords) {
      const normalized = keyword.toLowerCase();
      if (seen.has(normalized)) continue;
      keywordCounts.set(keyword, (keywordCounts.get(keyword) || 0) + 1);
    }
  }
  const extraKeywords = Array.from(keywordCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([label, count]) => ({ label, count }));
  const allChips = chips.concat(extraKeywords);
  return `
    <div class="mobileAddFilters" aria-label="Unit filters">
      <button type="button" class="${mobileAddKeywordFilter ? "" : "selected"}" data-mobile-filter="">All</button>
      ${allChips.map(chip => `
        <button type="button" class="${chip.label === mobileAddKeywordFilter ? "selected" : ""}" data-mobile-filter="${escapeHtml(chip.label)}">
          ${escapeHtml(chip.label)} <span>${chip.count}</span>
        </button>
      `).join("")}
    </div>
  `;
}

function renderMobileAddUnitRow(unit) {
  const keywords = catalogueSections.addUnitTags(armyEngine.effectiveKeywordsForEntry?.(unit, armyState, currentArmyDefinition()) || unit.keywords || unit.definition?.keywords || unit.definition?.categories || [], sectionForCurrentArmyUnit(unit));
  const models = engine.getUnitSizeState(unit.definition, unit.defaultEntry);
  const summary = [...keywords, ...(models.current ? [`${models.current} model${models.current === 1 ? "" : "s"}`] : [])].join(" · ");
  return `
    <article class="mobileAddUnitRow">
      <button type="button" class="mobileAddPreview" data-mobile-preview-unit="${escapeHtml(unit.selectionKey)}">View</button>
      <div>
        <b>${escapeHtml(unit.name)}</b>
        <small>${escapeHtml(summary)}</small>
      </div>
      <span>${unit.defaultSummary.points} pts</span>
      <button type="button" class="mobileAddUnitButton" data-mobile-add-unit="${escapeHtml(unit.selectionKey)}">+</button>
    </article>
  `;
}

function findUnitBySelectionKey(selectionKey) {
  return factionUnits().find(unit => unit.selectionKey === selectionKey) || null;
}

function unitMatchesSearch(unit) {
  if (mobileAddSectionFilter && sectionForCurrentArmyUnit(unit) !== mobileAddSectionFilter) return false;
  const effectiveKeywords = armyEngine.effectiveKeywordsForEntry?.(unit, armyState, currentArmyDefinition()) || unit.keywords || [];
  const configuredRules = unit.defaultSummary?.configured?.rules || [];
  const haystack = [
    unit.name,
    sectionForCurrentArmyUnit(unit),
    ...effectiveKeywords,
    ...(unit.definition?.keywords || []),
    ...(unit.definition?.categories || []),
    ...(unit.categories || []),
    ...configuredRules.map(rule => rule?.name || rule)
  ].join(" ").toLowerCase();
  if (mobileAddKeywordFilter && !haystack.includes(mobileAddKeywordFilter.toLowerCase())) return false;
  if (!searchText) return true;
  return haystack.includes(searchText);
}

function renderRoster() {
  reconcileRosterDisplayMetadata();
  rosterList.innerHTML = "";

  const configuration = document.createElement("div");
  configuration.className = "rosterConfiguration";
  if (selectedPanel === "configuration") configuration.classList.add("selected");
  const detachments = currentArmyDefinition() ? (armyEngine.selectedDetachments?.(currentArmyDefinition(), armyState) || []) : [];
  const warningCount = validateRoster().filter(item => !item.ok).length;
  configuration.innerHTML = `
    <div><b>Configuration</b>${renderListErrorBadge(warningCount)}</div>
    <small>${escapeHtml(detachments.length ? `${detachments.length} detachment${detachments.length === 1 ? "" : "s"}` : "Choose detachments")} · ${Number(pointsLimitInput.value || 0).toLocaleString()} pt limit · roster options</small>
  `;
  configuration.onclick = () => {
    selectRosterPanel("configuration");
  };
  rosterList.appendChild(configuration);

  if (rosterDisplay.mode === "custom") renderCustomRosterLayoutControls();

  for (const section of groupRosterPresentation(rosterPresentation())) {
    if (!section.groups.length && !section.custom) continue;
    const details = document.createElement("details");
    details.className = `unitSection rosterSection${section.custom ? " customRosterSection" : ""}`;
    details.dataset.sectionKey = section.key;
    details.open = true;
    details.innerHTML = rosterDisplay.mode === "custom"
      ? `<summary><input class="rosterSectionName" data-section-key="${escapeHtml(section.key)}" value="${escapeHtml(section.section)}" aria-label="Section name"> <span>${section.groups.length}</span></summary>`
      : `<summary>${escapeHtml(section.section)} <span>${section.groups.length}</span></summary>`;
    const contents = document.createElement("div");
    contents.className = "unitSectionContents";
    contents.dataset.sectionKey = section.key;
    if (rosterDisplay.mode === "custom") bindRosterDropZone(contents, section.key);

    for (const group of section.groups) {
    const groupEntries = group.entries.map(item => roster.find(entry => entry.instanceId === item.instanceId)).filter(Boolean);
    const attachedLeaderReference = group.displayKind === "attached-leader";
    const primary = attachedLeaderReference
      ? groupEntries.find(entry => entry.instanceId === group.displayInstanceId)
      : groupEntries[0];
    if (!primary) continue;

    const div = document.createElement("div");
    div.className = "unit";
    div.dataset.groupId = group.id;
    div.dataset.memberInstanceIds = group.memberInstanceIds.join(",");
    if (rosterDisplay.mode === "custom" && !attachedLeaderReference) bindRosterDragHandle(div, group.id);
    if (group.memberInstanceIds.includes(selectedInstanceId)) div.classList.add("selected");
    if (group.kind === "attached") div.classList.add("attachedUnit");
    if (attachedLeaderReference) div.classList.add("attachedLeaderReference");

    const label = document.createElement("span");
    label.className = "rosterUnitLabel";
    label.innerHTML = attachedLeaderReference
      ? renderAttachedLeaderReferenceLabel(group, primary, groupEntries)
      : group.kind === "attached"
      ? renderRosterGroupLabel(group, groupEntries)
      : renderRosterUnitLabel(primary);

    const actions = document.createElement("span");
    actions.className = "unitActions";

    const duplicate = document.createElement("button");
    duplicate.textContent = "Duplicate";
    duplicate.onclick = event => {
      event.stopPropagation();
      duplicateRosterEntry(primary);
      render();
    };

    const action = document.createElement("button");
    action.textContent = attachedLeaderReference || group.kind === "attached" ? "Detach" : "Remove";
    if (primary.entry.split && !attachedLeaderReference && group.kind !== "attached") action.textContent = "Remove squad";
    action.onclick = event => {
      event.stopPropagation();
      if (attachedLeaderReference) {
        armyState = armyEngine.setLeaderAttachment(armyState, primary.instanceId, null);
        selectedInstanceId = primary.instanceId;
        selectedPanel = "unit";
      } else if (group.kind === "attached") {
        armyState = armyEngine.detachBodyguard(armyState, group.bodyguard.instanceId);
        selectedInstanceId = group.bodyguard.instanceId;
        selectedPanel = "unit";
      } else {
        removeRosterEntry(primary.instanceId);
      }
      render();
    };
    if (!primary.entry.split) actions.appendChild(duplicate);
    actions.appendChild(action);

    div.onclick = () => {
      selectRosterPanel(group.kind === "attached" ? "group" : "unit", primary.instanceId);
    };

    div.appendChild(label);
    div.appendChild(actions);
    if (primary.entry.split && !attachedLeaderReference) {
      const split = primary.entry.split;
      let panel = [...contents.querySelectorAll(".splitSquadPanel")].find(p => p.dataset.splitId === split.groupId);
      if (!panel) { panel = document.createElement("section"); panel.className = "splitSquadPanel"; panel.dataset.splitId = split.groupId; const parent = splitSquadMembers(primary).find(r => r.entry.split.half === "A") || primary; panel.innerHTML = '<b class="splitSquadHeader">' + escapeHtml(primary.unitPackage.name) + " · Squad " + split.label + " · " + entryPoints(parent) + " pts · Split via Immolator</b>"; contents.appendChild(panel); }
      const badge = document.createElement("small"); badge.className = "splitSquadBadge"; badge.textContent = splitSquadNotes(primary); label.prepend(badge); panel.appendChild(div);
    } else contents.appendChild(div);
    }

    details.appendChild(contents);
    rosterList.appendChild(details);
  }

  if (rosterDisplay.mode === "custom") bindRosterSectionNameInputs();
}

function renderCustomRosterLayoutControls() {
  const controls = document.createElement("div");
  controls.className = "customRosterControls";
  const addCategory = document.createElement("button");
  addCategory.type = "button";
  addCategory.textContent = "New Category";
  addCategory.onclick = addCustomRosterSection;
  controls.appendChild(addCategory);
  rosterList.appendChild(controls);
}

function groupRosterPresentation(presentation) {
  const sectionKeys = rosterDisplay.mode === "custom"
    ? [...catalogueSections.SECTION_ORDER, ...rosterDisplay.customSections]
    : [...catalogueSections.SECTION_ORDER];
  const customSectionKeys = new Set(rosterDisplay.customSections);
  const groupsBySection = new Map(sectionKeys.map(section => [section, []]));
  const defaultSections = {};
  for (const group of rosterDisplayGroups(presentation)) {
    const primary = group.displayInstanceId
      ? roster.find(entry => entry.instanceId === group.displayInstanceId)
      : group.entries.map(item => roster.find(entry => entry.instanceId === item.instanceId)).find(Boolean);
    const defaultSection = sectionForCurrentArmyUnit(primary?.unitPackage || primary || {});
    defaultSections[group.id] = defaultSection;
    const section = rosterDisplay.mode === "custom" ? rosterDisplay.groupSections[group.id] || defaultSection : defaultSection;
    if (!groupsBySection.has(section)) groupsBySection.set(section, []);
    groupsBySection.get(section).push(group);
  }
  if (rosterDisplay.mode === "custom") {
    reconcileCustomRosterLayout(presentation, defaultSections);
    for (const groups of groupsBySection.values()) groups.sort(compareCustomRosterPresentationGroups);
  } else {
    for (const groups of groupsBySection.values()) groups.sort(compareRosterPresentationGroups);
  }
  return [...groupsBySection.entries()].map(([key, groups]) => ({
    key,
    section: rosterDisplay.mode === "custom" ? rosterDisplay.sectionLabels[key] || key : key,
    custom: customSectionKeys.has(key),
    groups
  }));
}

function rosterDisplayGroups(presentation) {
  return presentation.flatMap(group => {
    if (group.kind !== "attached") return [group];
    return [
      { ...group, displayKind: "attached-bodyguard" },
      ...(group.leaders || []).map(leader => ({
        ...group,
        id: `${group.id}:leader:${leader.instanceId}`,
        displayKind: "attached-leader",
        displayInstanceId: leader.instanceId,
        sourceGroupId: group.id
      }))
    ];
  });
}

function rosterPresentationTitle(group) {
  if (group.displayKind === "attached-leader") {
    return group.entries?.find(entry => entry.instanceId === group.displayInstanceId)?.name || group.title || "";
  }
  if (group.kind === "attached") return group.bodyguard?.name || group.title || "";
  return group.entries?.[0]?.name || group.title || "";
}

function compareRosterPresentationGroups(left, right) {
  return rosterPresentationTitle(left).localeCompare(rosterPresentationTitle(right), undefined, { sensitivity: "base" })
    || String(left.id).localeCompare(String(right.id));
}

function compareCustomRosterPresentationGroups(left, right) {
  const order = new Map(rosterDisplay.groupOrder.map((id, index) => [id, index]));
  const leftOrder = order.has(left.id) ? order.get(left.id) : Number.MAX_SAFE_INTEGER;
  const rightOrder = order.has(right.id) ? order.get(right.id) : Number.MAX_SAFE_INTEGER;
  return leftOrder - rightOrder || compareRosterPresentationGroups(left, right);
}

function initializeCustomRosterLayout() {
  const presentation = rosterPresentation();
  const defaultSections = {};
  for (const group of presentation) {
    const primary = group.entries.map(item => roster.find(entry => entry.instanceId === item.instanceId)).find(Boolean);
    defaultSections[group.id] = sectionForCurrentArmyUnit(primary?.unitPackage || primary || {});
  }
  reconcileCustomRosterLayout(presentation, defaultSections);
}

function addCustomRosterSection() {
  const sectionKey = `custom:${Date.now()}:${Math.random().toString(16).slice(2)}`;
  rosterDisplay.customSections.push(sectionKey);
  rosterDisplay.sectionLabels[sectionKey] = "New Category";
  pendingRosterSectionFocusKey = sectionKey;
  render();
}

function reconcileCustomRosterLayout(presentation, defaultSections) {
  const groupIds = new Set(presentation.map(group => group.id));
  rosterDisplay.groupOrder = [
    ...rosterDisplay.groupOrder.filter(id => groupIds.has(id)),
    ...presentation
      .filter(group => !rosterDisplay.groupOrder.includes(group.id))
      .sort(compareRosterPresentationGroups)
      .map(group => group.id)
  ];
  for (const group of presentation) {
    if (!rosterDisplay.groupSections[group.id]) rosterDisplay.groupSections[group.id] = defaultSections[group.id] || "Infantry";
  }
  for (const groupId of Object.keys(rosterDisplay.groupSections)) {
    if (!groupIds.has(groupId)) delete rosterDisplay.groupSections[groupId];
  }
}

function bindRosterDragHandle(element, groupId) {
  element.draggable = true;
  element.addEventListener("dragstart", event => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", groupId);
    element.classList.add("dragging");
  });
  element.addEventListener("dragend", () => {
    element.classList.remove("dragging");
    rosterList.querySelectorAll(".dragOver").forEach(item => item.classList.remove("dragOver"));
  });
  element.addEventListener("dragover", event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    element.classList.add("dragOver");
  });
  element.addEventListener("dragleave", () => element.classList.remove("dragOver"));
  element.addEventListener("drop", event => {
    event.preventDefault();
    event.stopPropagation();
    const draggedGroupId = event.dataTransfer.getData("text/plain");
    moveRosterPresentationGroup(draggedGroupId, element.closest(".unitSectionContents")?.dataset.sectionKey, groupId);
  });
}

function bindRosterDropZone(element, sectionKey) {
  element.addEventListener("dragover", event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    element.classList.add("dragOver");
  });
  element.addEventListener("dragleave", event => {
    if (!element.contains(event.relatedTarget)) element.classList.remove("dragOver");
  });
  element.addEventListener("drop", event => {
    event.preventDefault();
    element.classList.remove("dragOver");
    const draggedGroupId = event.dataTransfer.getData("text/plain");
    const targetUnit = event.target.closest(".unit");
    moveRosterPresentationGroup(draggedGroupId, sectionKey, targetUnit?.dataset.groupId || null);
  });
}

function moveRosterPresentationGroup(groupId, sectionKey, beforeGroupId = null) {
  if (!groupId || !sectionKey || groupId === beforeGroupId) return;
  rosterDisplay.groupSections[groupId] = sectionKey;
  const order = rosterDisplay.groupOrder.filter(id => id !== groupId);
  const targetIndex = beforeGroupId ? order.indexOf(beforeGroupId) : -1;
  order.splice(targetIndex >= 0 ? targetIndex : order.length, 0, groupId);
  rosterDisplay.groupOrder = order;
  render();
}

function bindRosterSectionNameInputs() {
  rosterList.querySelectorAll(".rosterSectionName").forEach(input => {
    input.addEventListener("click", event => event.stopPropagation());
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      }
    });
    input.addEventListener("input", event => {
      const key = event.target.dataset.sectionKey;
      rosterDisplay.sectionLabels[key] = event.target.value;
    });
    if (input.dataset.sectionKey === pendingRosterSectionFocusKey) {
      input.focus();
      input.select();
      pendingRosterSectionFocusKey = null;
    }
  });
}

function configuredRosterUnitName(rosterEntry) {
  return engine.getConfiguredUnitName(
    rosterEntry.unitPackage.definition,
    rosterEntry.entry,
    rosterEntry.unitPackage.name
  );
}

function entryLoadoutErrors(rosterEntry) {
  return engine.validateLoadout(rosterEntry.unitPackage.definition, rosterEntry.entry) || [];
}

function renderListErrorBadge(errorCount) {
  if (!errorCount) return "";
  const label = `LIST ERROR${errorCount === 1 ? "" : "S"}`;
  return ` <span class="warningBadge" role="status" title="${errorCount} ${label.toLowerCase()}">⚠ ${errorCount} ${label}</span>`;
}

function renderRosterUnitLabel(rosterEntry) {
  const unit = rosterEntry.unitPackage;
  const unitSize = engine.getUnitSizeState(unit.definition, rosterEntry.entry);
  const sizePrefix = unitSize.current > 1 ? `${unitSize.current}x ` : "";
  const nickname = rosterNicknameFor(rosterEntry.instanceId);
  const warningCount = entryLoadoutErrors(rosterEntry).length;
  const warning = renderListErrorBadge(warningCount);
  if (crusadeEditorId) return `${renderOwnedMark(rosterEntry.instanceId)}<b data-cr-unit-name="${escapeHtml(rosterEntry.instanceId)}">${escapeHtml(nickname || configuredRosterUnitName(rosterEntry))}</b><small class="crusadeBuilderUnitType">${sizePrefix}${escapeHtml(configuredRosterUnitName(rosterEntry))}</small>${warning} — ${formatEntryPoints(rosterEntry)}`;
  return `${renderOwnedMark(rosterEntry.instanceId)}<b>${sizePrefix}${escapeHtml(configuredRosterUnitName(rosterEntry))}</b>${renderRosterNickname(nickname, rosterEntry.instanceId)}${warning} — ${formatEntryPoints(rosterEntry)}`;
}

function renderRosterGroupLabel(group, groupEntries) {
  const bodyguard = groupEntries.find(item => item.instanceId === group.bodyguard?.instanceId) || groupEntries[0];
  const leaders = group.leaders
    .map(leader => groupEntries.find(item => item.instanceId === leader.instanceId))
    .filter(Boolean);
  const unitSize = engine.getUnitSizeState(bodyguard.unitPackage.definition, bodyguard.entry);
  const sizePrefix = unitSize.current > 1 ? `${unitSize.current}x ` : "";
  const warningCount = group.warnings.length
    + groupEntries.reduce((sum, entry) => sum + entryLoadoutErrors(entry).length, 0);
  const warning = renderListErrorBadge(warningCount);
  const nickname = rosterNicknameFor(bodyguard.instanceId);
  const points = formatAttachedGroupPoints(group, groupEntries);
  return `
    ${renderOwnedMark(bodyguard.instanceId)}<b>${sizePrefix}${escapeHtml(configuredRosterUnitName(bodyguard))}</b>${renderRosterNickname(nickname, bodyguard.instanceId)}${warning} — ${escapeHtml(points)}
    <small class="attachmentReference">Led by: ${leaders.map(item => `${escapeHtml(configuredRosterUnitName(item))} (${formatAttachedMemberPoints(item)})`).join(", ")}</small>
  `;
}

function renderAttachedLeaderReferenceLabel(group, leader, groupEntries) {
  const bodyguard = groupEntries.find(item => item.instanceId === group.bodyguard?.instanceId) || groupEntries[0];
  const unitSize = engine.getUnitSizeState(leader.unitPackage.definition, leader.entry);
  const sizePrefix = unitSize.current > 1 ? `${unitSize.current}x ` : "";
  const nickname = rosterNicknameFor(leader.instanceId);
  return `
    ${renderOwnedMark(leader.instanceId)}<b>${sizePrefix}${escapeHtml(configuredRosterUnitName(leader))}</b>${renderRosterNickname(nickname, leader.instanceId)}
    <small class="attachmentReference">Leading: ${escapeHtml(bodyguard ? configuredRosterUnitName(bodyguard) : group.bodyguard?.name || "attached unit")}</small>
  `;
}

function renderDetachmentForceDispositionNote(detachment) {
  const disposition = detachment.forceDisposition;
  return `
    <div class="previewDispositionNote">
      <span>Force Disposition</span>
      <b>${escapeHtml(disposition?.name || "Not listed")}</b>
    </div>
  `;
}

function renderForceDispositionPicker(army, detachments, state) {
  const available = armyEngine.availableForceDispositions?.(army, state) || [];
  if (!available.length) return `<p class="muted">The selected detachment does not list a force disposition.</p>`;
  const selectedDisposition = armyEngine.selectedForceDisposition?.(army, state) || null;
  const opponentDisposition = armyEngine.selectedOpponentForceDisposition?.(army, state) || null;
  const mission = armyEngine.selectedPrimaryMission?.(army, state) || null;
  const dispositionSources = detachments
    .map(detachment => detachment.forceDisposition ? `${detachment.name}: ${detachment.forceDisposition.name}` : null)
    .filter(Boolean);

  return `
    <div class="missionPicker">
      <div class="missionPickerBlock">
        <b>Your detachment disposition</b>
        ${dispositionSources.length ? `<small>${escapeHtml(dispositionSources.join(" · "))}</small>` : ""}
        <div class="forceDispositionChoices">
          ${available.map(disposition => `
            <label class="forceDispositionChoice ${selectedDisposition?.id === disposition.id ? "selected" : ""}">
              <input type="checkbox" class="forceDispositionToggle" data-force-disposition-id="${escapeHtml(disposition.id)}" ${selectedDisposition?.id === disposition.id ? "checked" : ""}>
              <span class="forceDispositionMark" aria-hidden="true">${escapeHtml(forceDispositionMark(disposition.name))}</span>
              <span>${escapeHtml(disposition.name || "Disposition")}</span>
            </label>
          `).join("")}
        </div>
      </div>
      <label class="missionPickerBlock">
        <b>Opponent disposition</b>
        <select id="opponentForceDisposition">
          <option value="">Choose who you are playing into</option>
          ${(army.forceDispositions || []).map(disposition => `
            <option value="${escapeHtml(disposition.id)}" ${opponentDisposition?.id === disposition.id ? "selected" : ""}>${escapeHtml(disposition.name)}</option>
          `).join("")}
        </select>
      </label>
      ${mission ? renderPrimaryMissionCard(selectedDisposition, opponentDisposition, mission) : `
        <p class="muted">Pick your disposition and your opponent's disposition to show the primary mission.</p>
      `}
    </div>
  `;
}

function renderPrimaryMissionCard(forceDisposition, opponentDisposition, mission) {
  const images = mission.cardImages || {};
  return `
    <article class="primaryMissionCard">
      ${mission.errataText ? `<details class="card"><summary>Updated mission rules</summary><p>${escapeHtml(mission.errataText)}</p></details>` : ""}
      ${images.front ? `
        <div class="missionCardImageShell" data-mission-card>
          ${images.back ? `<button type="button" class="missionCardToggle" aria-label="Flip mission card">1/2</button>` : ""}
          <img class="missionCardSide missionCardFront" src="${escapeHtml(images.front)}" alt="${escapeHtml(mission.name || "Mission")} scoring side" loading="lazy">
          ${images.back ? `<img class="missionCardSide missionCardBack" src="${escapeHtml(images.back)}" alt="${escapeHtml(mission.name || "Mission")} action side" loading="lazy" hidden>` : ""}
        </div>
      ` : `<p class="muted">Mission card images are not available for this mission.</p>`}
    </article>
  `;
}

function bindForceDispositionControls(root, army) {
  for (const input of root.querySelectorAll(".forceDispositionToggle")) {
    input.onchange = event => {
      armyState = armyEngine.setForceDisposition(army, armyState, event.target.checked ? event.target.dataset.forceDispositionId : null);
      selectedPanel = "configuration";
      render();
    };
  }
  const opponentSelect = root.querySelector("#opponentForceDisposition");
  if (opponentSelect) {
    opponentSelect.onchange = event => {
      armyState = armyEngine.setOpponentForceDisposition(army, armyState, event.target.value || null);
      selectedPanel = "configuration";
      render();
    };
  }
  for (const button of root.querySelectorAll(".missionCardToggle")) {
    button.onclick = () => {
      const shell = button.closest("[data-mission-card]");
      const front = shell?.querySelector(".missionCardFront");
      const back = shell?.querySelector(".missionCardBack");
      if (!front || !back) return;
      const showingBack = back.hidden;
      back.hidden = !showingBack;
      front.hidden = showingBack;
      button.textContent = showingBack ? "2/2" : "1/2";
    };
  }
}

function forceDispositionMark(name) {
  const normalized = String(name || "").toLowerCase();
  if (normalized.includes("take and hold")) return "TH";
  if (normalized.includes("disruption")) return "D";
  if (normalized.includes("purge")) return "PF";
  if (normalized.includes("priority")) return "PA";
  if (normalized.includes("recon")) return "R";
  return name ? name.slice(0, 2).toUpperCase() : "?";
}

function renderRosterNickname(nickname, instanceId) {
  const value = String(nickname || "").trim();
  return ` <span class="unitNickname" data-nickname-display-for="${escapeHtml(instanceId)}"${value ? "" : " hidden"}>"${escapeHtml(value)}"</span>`;
}

function rosterNicknameFor(instanceId) {
  return String(rosterDisplay.unitNicknames?.[instanceId] || "").trim();
}

function rosterEntryIsOwned(instanceId) {
  return (rosterDisplay.ownedUnitInstanceIds || []).includes(instanceId);
}

function renderOwnedMark(instanceId) {
  return rosterEntryIsOwned(instanceId) ? `<span class="ownedMark" title="Owned" aria-label="Owned">✓</span> ` : "";
}

function renderRosterUnitPlainLabel(rosterEntry) {
  return escapeHtml(rosterUnitPlainTextLabel(rosterEntry));
}

function rosterUnitPlainTextLabel(rosterEntry) {
  const nickname = rosterNicknameFor(rosterEntry.instanceId);
  return `${configuredRosterUnitName(rosterEntry)}${nickname ? ` "${nickname}"` : ""}`;
}

function renderRosterUnitOptions(entries, options = {}) {
  const labels = rosterUnitDropdownLabels(entries);
  const selectedId = options.selectedId || null;
  const legalFor = typeof options.legalFor === "function" ? options.legalFor : () => true;
  const rendered = entries.map(entry => {
    const legal = legalFor(entry);
    return {
      legal,
      html: renderRosterUnitOption(entry, {
        label: labels.get(entry.instanceId) || rosterUnitPlainTextLabel(entry),
        legal,
        groupedByLegality: Boolean(options.groupByLegality),
        selected: selectedId === entry.instanceId
      })
    };
  });
  if (!options.groupByLegality) return rendered.map(item => item.html).join("");
  const legal = rendered.filter(item => item.legal).map(item => item.html).join("");
  const nonstandard = rendered.filter(item => !item.legal).map(item => item.html).join("");
  return [
    legal ? `<optgroup class="attachmentOptionGroup legal" label="RULES AS WRITTEN — LEGAL">${legal}</optgroup>` : "",
    nonstandard ? `<optgroup class="attachmentOptionGroup nonstandard" label="NON-STANDARD">${nonstandard}</optgroup>` : ""
  ].join("");
}

function renderRosterUnitOption(rosterEntry, options = {}) {
  const label = options.label || rosterUnitPlainTextLabel(rosterEntry);
  const grouped = Boolean(options.groupedByLegality);
  const legality = options.legal === false ? "nonstandard" : "legal";
  const suffix = options.legal === false ? (grouped ? " — non-standard" : " ⚠") : "";
  return `<option value="${escapeHtml(rosterEntry.instanceId)}" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" ${grouped ? `class="attachmentOption ${legality}" data-attachment-legality="${legality}"` : ""} ${options.selected ? "selected" : ""}>${escapeHtml(label)}${suffix}</option>`;
}

function rosterUnitDropdownLabels(entries) {
  const bases = entries.map(entry => [entry.instanceId, rosterUnitDropdownBaseLabel(entry)]);
  const counts = new Map();
  for (const [, label] of bases) counts.set(label, (counts.get(label) || 0) + 1);
  const seen = new Map();
  return new Map(bases.map(([instanceId, label]) => {
    if ((counts.get(label) || 0) <= 1) return [instanceId, label];
    const next = (seen.get(label) || 0) + 1;
    seen.set(label, next);
    return [instanceId, `${label} (${next})`];
  }));
}

function rosterUnitDropdownBaseLabel(rosterEntry) {
  const status = rosterUnitAttachmentStatus(rosterEntry);
  return `${rosterUnitPlainTextLabel(rosterEntry)}${status ? ` - ${status}` : ""}`;
}

function rosterUnitAttachmentStatus(rosterEntry) {
  const attachments = armyState?.attachments || [];
  const ledBy = attachments
    .filter(item => item.targetInstanceId === rosterEntry.instanceId)
    .map(item => roster.find(entry => entry.instanceId === item.leaderInstanceId))
    .filter(Boolean);
  if (ledBy.length) return `led by ${ledBy.map(rosterUnitPlainTextLabel).join(", ")}`;

  const leading = attachments.find(item => item.leaderInstanceId === rosterEntry.instanceId);
  if (leading) {
    const target = roster.find(entry => entry.instanceId === leading.targetInstanceId);
    if (target) return `leading ${rosterUnitPlainTextLabel(target)}`;
  }
  return "";
}

function renderSidebarNicknameControl(rosterEntry) {
  return `
    <label class="sidebarNicknameControl${crusadeEditorId ? " crusadeUnitNameControl" : ""}">
      <span>${crusadeEditorId ? "Unit Name" : "Nickname"}</span>
      <input id="unitNicknameInput" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" type="text" value="${escapeHtml(rosterNicknameFor(rosterEntry.instanceId) || (crusadeEditorId ? configuredRosterUnitName(rosterEntry) : ""))}" placeholder="${crusadeEditorId ? "Name this unit" : "Optional nickname"}">
    </label>
  `;
}

function renderSidebarOwnedControl(rosterEntry) {
  const owned = rosterEntryIsOwned(rosterEntry.instanceId);
  return `<button id="ownedUnitToggle" class="ownedUnitToggle${owned ? " active" : ""}" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" type="button" aria-pressed="${owned}">${owned ? "✓ Owned" : "Mark as Owned"}</button>`;
}

function bindSidebarOwnedControl() {
  const button = document.getElementById("ownedUnitToggle");
  if (!button) return;
  button.onclick = () => {
    const instanceId = button.dataset.instanceId;
    const owned = rosterEntryIsOwned(instanceId);
    rosterDisplay.ownedUnitInstanceIds = owned
      ? rosterDisplay.ownedUnitInstanceIds.filter(id => id !== instanceId)
      : [...rosterDisplay.ownedUnitInstanceIds, instanceId];
    renderRoster();
    renderSelectedDetails();
    bindRulePopovers();
    scheduleRosterAutosave();
  };
}

function bindSidebarNicknameInput() {
  const input = document.getElementById("unitNicknameInput");
  if (!input) return;
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
  input.addEventListener("input", event => {
    const instanceId = event.target.dataset.instanceId;
    const nickname = event.target.value.trim();
    if (!rosterDisplay.unitNicknames) rosterDisplay.unitNicknames = {};
    if (nickname) {
      rosterDisplay.unitNicknames[instanceId] = nickname;
    } else {
      delete rosterDisplay.unitNicknames[instanceId];
    }
    updateNicknameDisplays(instanceId, nickname);
    scheduleRosterAutosave();
  });
}

function updateNicknameDisplays(instanceId, nickname) {
  for (const display of document.querySelectorAll("[data-nickname-display-for]")) {
    if (display.dataset.nicknameDisplayFor !== instanceId) continue;
    display.textContent = nickname ? `"${nickname}"` : "";
    display.hidden = !nickname;
  }
  const rosterEntry = roster.find(item => item.instanceId === instanceId);
  if (!rosterEntry) return;
  for (const title of document.querySelectorAll("[data-cr-unit-name]")) {
    if (title.dataset.crUnitName === instanceId) title.textContent = nickname || configuredRosterUnitName(rosterEntry);
  }
  refreshAssignmentSelectLabels();
}

function refreshAssignmentSelectLabels() {
  for (const select of document.querySelectorAll("select")) {
    const options = [...select.querySelectorAll("option[data-instance-id]")];
    if (!options.length) continue;
    const entries = options
      .map(option => roster.find(entry => entry.instanceId === option.dataset.instanceId))
      .filter(Boolean);
    const labels = rosterUnitDropdownLabels(entries);
    for (const option of options) {
      const entry = roster.find(item => item.instanceId === option.dataset.instanceId);
      if (!entry) continue;
      const warning = option.dataset.attachmentLegality === "nonstandard"
        ? " — non-standard"
        : option.textContent.includes("⚠") ? " ⚠" : "";
      option.textContent = `${labels.get(entry.instanceId) || rosterUnitPlainTextLabel(entry)}${warning}`;
    }
  }
}

function rosterPresentation() {
  return cachedRosterCalculation("rosterPresentation", rosterPresentationUncached);
}

function rosterPresentationUncached() {
  const legalityRoster = rosterWithPoints();
  return currentArmyDefinition()
    ? armyEngine.getRosterPresentation(currentArmyDefinition(), armyState, legalityRoster, { totalPoints: getTotalPoints(), pointsLimit: Number(pointsLimitInput.value || 0) })
    : legalityRoster.map(item => ({
        id: item.instanceId,
        kind: "unit",
        title: item.unitPackage.name,
        totalPoints: item.points,
        memberInstanceIds: [item.instanceId],
        bodyguard: null,
        leaders: [],
        entries: [item],
        warnings: []
      }));
}

function removeRosterEntry(instanceId) {
  const splitItem = roster.find(r => r.instanceId === instanceId && r.entry.split);
  if (splitItem) { const ids = new Set(splitSquadMembers(splitItem).map(r => r.instanceId)); roster = roster.filter(r => !ids.has(r.instanceId)); }
  roster = roster.filter(item => item.instanceId !== instanceId);
  armyState = armyEngine.pruneArmyStateForRoster(armyState, roster);
  if (selectedInstanceId === instanceId || !roster.some(item => item.instanceId === selectedInstanceId)) {
    selectedInstanceId = null;
    selectedPanel = "configuration";
  }
}

function renderSelectedDetails() {
  return withRosterCalculationCache(renderSelectedDetailsUncached);
}

function renderSelectedDetailsUncached() {
  if (selectedPanel !== "configuration") configurationPanelActive = false;
  if (selectedPanel === "configuration") {
    showConfigurationPanel();
    return;
  }
  if (selectedPanel === "group") {
    const group = rosterPresentation().find(item => item.kind === "attached" && item.memberInstanceIds.includes(selectedInstanceId));
    if (group) {
      showAttachedRosterGroup(group);
      return;
    }
  }
  const rosterEntry = roster.find(item => item.instanceId === selectedInstanceId);
  if (!rosterEntry) {
    details.innerHTML = "Click a roster unit.";
    return;
  }

  showRosterEntry(rosterEntry);
}

function showConfigurationPanel() {
  if (!configurationPanelActive) resetConfigurationDisclosures();
  configurationPanelActive = true;
  details.innerHTML = `
    <h3>Roster Configuration</h3>
    <details class="sidebarGroup" open><summary>Army-level Warnings</summary><div id="validation"></div></details>
    <label class="sidebarGroup configurationPointsLimit"><b>Points limit</b><input id="configurationPointsLimit" type="number" min="1" max="100000" step="50" value="${Number(pointsLimitInput.value || 1000)}"></label>
    <details class="sidebarGroup" data-disclosure-key="armyRules" ${disclosureOpenAttribute("armyRules", false)}><summary>Army Rules</summary><div id="armyRules"></div></details>
    <details class="sidebarGroup" data-disclosure-key="detachments" ${disclosureOpenAttribute("detachments", false)}><summary>Detachments</summary><div id="detachmentSelect" class="detachmentList"></div></details>
    <details class="sidebarGroup" data-disclosure-key="forceDispositions" ${disclosureOpenAttribute("forceDispositions", false)}><summary>Force Dispositions</summary><div id="forceDispositions"></div></details>
    <details class="sidebarGroup stratagemsGroup" data-disclosure-key="stratagems" ${disclosureOpenAttribute("stratagems", false)}><summary>Stratagems</summary><div id="stratagems"></div></details>
    <details class="sidebarGroup" data-disclosure-key="enhancements" ${disclosureOpenAttribute("enhancements", false)}><summary>Available Enhancements & Upgrades</summary><div id="enhancements"></div></details>
    <details class="sidebarGroup" data-disclosure-key="catalogueOptions" ${disclosureOpenAttribute("catalogueOptions", false)}><summary>Show/Hide Options</summary><div id="catalogueOptions"></div></details>
  `;
  renderArmyControls();
  renderCatalogueOptions();
  renderValidation();
  bindSidebarDisclosureState();
  const configurationPointsLimit = document.getElementById("configurationPointsLimit");
  if (configurationPointsLimit) {
    configurationPointsLimit.oninput = () => {
      const value = Number(configurationPointsLimit.value);
      if (!Number.isFinite(value) || value <= 0) return;
      pointsLimitInput.value = String(Math.min(value, 100000));
      renderTotal();
      renderValidation();
      if (mobilePointsTotal) mobilePointsTotal.textContent = `${getTotalPoints()}/${Number(pointsLimitInput.value || 0)} pts`;
    };
    configurationPointsLimit.onchange = render;
  }
}

function showPreview(unitPackage) {
  const models = engine.getConfiguredModels?.(unitPackage.definition, unitPackage.defaultEntry) || [];
  const configuredEffects = configuredEffectSources(unitPackage.defaultSummary.configured);
  const ruleLookup = buildRuleLookup(unitPackage.defaultSummary.configured, configuredEffects, currentArmyDefinition());
  details.innerHTML = `
    <h3>${escapeHtml(unitPackage.name)} <span class="pts">${unitPackage.defaultSummary.points} pts</span></h3>
    <p><b>Faction:</b> ${escapeHtml(unitPackage.faction)}</p>
    ${renderKeywords(unitPackage.keywords || unitPackage.definition?.keywords || unitPackage.definition?.categories || [], ruleLookup)}
    ${renderConfigured(unitPackage.defaultSummary.configured, configuredEffects, models, { ruleLookup, definition: unitPackage.definition })}
    <p><b>Source:</b> ${escapeHtml(unitPackage.source?.sourceFile || "")}</p>
  `;
}

function showRosterEntry(rosterEntry) {
  const unit = rosterEntry.unitPackage;
  const configured = engine.getConfiguredProfiles(unit.definition, rosterEntry.entry);
  const models = engine.getConfiguredModels?.(unit.definition, rosterEntry.entry) || [];
  const loadoutErrors = engine.validateLoadout(unit.definition, rosterEntry.entry);
  const pricing = entryPricing(rosterEntry);
  const unitSize = engine.getUnitSizeState(unit.definition, rosterEntry.entry);
  const sizePrefix = unitSize.current > 1 ? `${unitSize.current}x ` : "";
  const attachedGroup = attachedGroupForInstance(rosterEntry.instanceId);
  const attachedRosterEntries = attachedGroup
    ? attachedGroup.memberInstanceIds.map(instanceId => roster.find(item => item.instanceId === instanceId)).filter(Boolean)
    : [];
  const effects = [
    ...selectedArmyAndDetachmentEffects(),
    ...configuredEffectSources(configured).map(effect => ({ ...effect, providerInstanceId: rosterEntry.instanceId })),
    ...attachedGroupEffects(attachedGroup),
    ...assignedEnhancementsForRosterEntry(rosterEntry)
  ];
  const ruleLookup = buildRuleLookup(configured, effects, currentArmyDefinition());
  const isBodyguard = Boolean(attachedGroup && (attachedGroup.bodyguard?.instanceId || attachedGroup.memberInstanceIds?.[0]) === rosterEntry.instanceId);
  const effectiveKeywords = armyEngine.effectiveKeywordsForEntry?.(rosterEntry, armyState, currentArmyDefinition()) || unit.keywords || unit.definition.keywords || [];

  details.innerHTML = `
    ${crusadeEditorId ? renderSidebarNicknameControl(rosterEntry) : ""}
    <h3>${sizePrefix}${escapeHtml(configuredRosterUnitName(rosterEntry))} <span class="pts">${formatEntryPoints(rosterEntry)}</span></h3>
    ${crusadeEditorId ? "" : renderSidebarNicknameControl(rosterEntry)}
    ${renderSidebarOwnedControl(rosterEntry)}
    ${attachedGroup ? `<button id="backToAttachedUnit" class="sidebarBack">Back to attached unit</button>` : ""}
    <p><b>Faction:</b> ${escapeHtml(unit.faction)}</p>
    ${renderKeywords(effectiveKeywords, ruleLookup)}
    ${renderSplitSquadControl(rosterEntry)}
    ${renderUnitAssignments(rosterEntry)}
    ${renderUnitStratagems(rosterEntry, attachedRosterEntries)}
    ${renderUnitSizeControl(rosterEntry, unitSize)}
    ${renderOptionControls(rosterEntry)}
    ${renderEntryValidation(loadoutErrors, pricing.validationErrors)}
    ${renderConfigured(configured, effects, models, { instanceId: rosterEntry.instanceId, definition: unit.definition, isBodyguard, isAttachedUnit: attachedGroup?.kind === "attached", ruleLookup, unitName: unit.name, keywords: effectiveKeywords })}
    <p><b>Source:</b> ${escapeHtml(unit.source?.sourceFile || "")}</p>
  `;
  bindUnitSizeInputs();
  bindLoadoutInputs();
  bindSidebarDisclosureState();
  bindSidebarNicknameInput();
  bindSidebarOwnedControl();
  bindUnitAssignmentInputs();
  const backButton = document.getElementById("backToAttachedUnit");
  if (backButton) {
    backButton.onclick = () => {
      selectRosterPanel("group", rosterEntry.instanceId);
    };
  }
}

function attachedGroupForInstance(instanceId) {
  return rosterPresentation().find(item => item.kind === "attached" && item.memberInstanceIds.includes(instanceId)) || null;
}

function showAttachedRosterGroup(group) {
  const groupEntries = group.entries
    .map(item => roster.find(entry => entry.instanceId === item.instanceId))
    .filter(Boolean);
  const bodyguard = groupEntries.find(item => item.instanceId === group.bodyguard?.instanceId) || groupEntries[0];
  const leaders = group.leaders
    .map(leader => groupEntries.find(item => item.instanceId === leader.instanceId))
    .filter(Boolean);

  details.innerHTML = `
    <h3>${escapeHtml(group.title)} <span class="pts">${formatGroupPoints(group)}</span></h3>
    <button class="detachAttachedUnit sidebarBack" data-bodyguard-id="${escapeHtml(bodyguard?.instanceId || "")}">Detach All</button>
    ${renderGroupWarnings(group)}
    <div class="attachedMembers">
      ${[bodyguard, ...leaders].filter(Boolean).map(item => renderAttachedMemberCard(item, item === bodyguard)).join("")}
    </div>
    ${bodyguard ? renderSplitSquadControl(bodyguard) : ""}
    ${bodyguard ? renderUnitAssignments(bodyguard) : ""}
    ${bodyguard ? renderUnitStratagems(bodyguard, groupEntries) : ""}
    ${renderAttachedConfigured(groupEntries)}
  `;
  bindAttachedGroupInputs();
  bindSidebarDisclosureState();
  bindUnitAssignmentInputs();
}

function renderAttachedMemberCard(rosterEntry, isBodyguard) {
  const unit = rosterEntry.unitPackage;
  const configured = engine.getConfiguredProfiles(unit.definition, rosterEntry.entry);
  const weapons = configured.weapons || [];
  const enhancements = (armyState.enhancements || [])
    .map(assignment => {
      if (assignment.bearerInstanceId !== rosterEntry.instanceId) return null;
      return currentArmyDefinition()?.enhancements.find(item => item.id === assignment.enhancementId) || null;
    })
    .filter(Boolean);
  return `
    <div class="attachedMember">
      <div>
        <b>${escapeHtml(configuredRosterUnitName(rosterEntry))}</b>
        <small>${isBodyguard ? "Bodyguard" : "Leader"} · ${formatEntryPoints(rosterEntry)}${armyState.warlordInstanceId === rosterEntry.instanceId ? " · Warlord" : ""}</small>
        ${enhancements.map(item => `<small>${escapeHtml(item.name)} · ${item.points || 0} pts</small>`).join("")}
        ${weapons.length ? `<small>${weapons.map(weapon => `${weapon.count || 1}x ${weapon.name}`).map(escapeHtml).join(", ")}</small>` : ""}
      </div>
      <span>
        <button class="configureMember" data-instance-id="${escapeHtml(rosterEntry.instanceId)}">Configure</button>
        ${isBodyguard
          ? `<button class="removeMember" data-instance-id="${escapeHtml(rosterEntry.instanceId)}">Remove</button>`
          : `<button class="detachMember" data-instance-id="${escapeHtml(rosterEntry.instanceId)}">Detach</button>`}
      </span>
    </div>
  `;
}

function renderGroupWarnings(group) {
  if (!group.warnings.length) {
    return `<p class="valid">✓ Attached unit presentation is valid.</p>`;
  }
  return `
    <div class="warningSummary">
      ${group.warnings.map(item => `<div>⚠ ${escapeHtml(item.message)}</div>`).join("")}
    </div>
  `;
}

function renderAttachedConfigured(groupEntries) {
  const merged = { units: [], weapons: [], abilities: [], rules: [] };
  const group = groupEntries.length ? attachedGroupForInstance(groupEntries[0].instanceId) : null;
  const bodyguardInstanceId = group?.bodyguard?.instanceId || groupEntries[0]?.instanceId || null;
  const effects = [
    ...selectedArmyAndDetachmentEffects(),
    ...groupEntries.flatMap(rosterEntry => {
      const configured = engine.getConfiguredProfiles(rosterEntry.unitPackage.definition, rosterEntry.entry);
      return [
        ...(configured.abilities || []),
        ...(configured.rules || []),
        ...(configured.profiles || []),
        ...assignedEnhancementsForRosterEntry(rosterEntry)
      ].map(effect => ({ ...effect, providerInstanceId: rosterEntry.instanceId }));
    })
  ];
  for (const rosterEntry of groupEntries) {
    const configured = engine.getConfiguredProfiles(rosterEntry.unitPackage.definition, rosterEntry.entry);
    const context = {
      instanceId: rosterEntry.instanceId,
      isBodyguard: rosterEntry.instanceId === bodyguardInstanceId,
      isAttachedUnit: group?.kind === "attached"
    };
    const enhancedUnits = unitProfilesWithDerivedInvulnerableSaves(
      configured.units || [],
      configured,
      [...effects, ...assignedEnhancementsForRosterEntry(rosterEntry)],
      context
    );
    const effectiveConfigured = rosterSheets.applyWeaponEffectsToConfigured
      ? rosterSheets.applyWeaponEffectsToConfigured(configured, effects, context)
      : configured;
    const displayName = configuredRosterUnitName(rosterEntry);
    const withUnit = profile => ({ ...profile, name: `${displayName}: ${profile.name}` });
    merged.units.push(...enhancedUnits.map(withUnit));
    merged.weapons.push(...(effectiveConfigured.weapons || []).map(withUnit));
    merged.abilities.push(...(configured.abilities || []).map(withUnit));
    merged.rules.push(...(configured.rules || []).map(rule => ({ ...rule, name: `${displayName}: ${rule.name || rule}` })));
  }
  return renderConfigured(merged, [], [], { effectsAlreadyApplied: true, ruleLookup: buildRuleLookup(merged, effects, currentArmyDefinition()) });
}

function selectedArmyAndDetachmentEffects() {
  const army = currentArmyDefinition();
  return [
    ...(army?.armyRules || []).map(item => ({ ...item, sourceKind: "army" })),
    ...armyEngine.selectedDetachments(army, armyState).flatMap(detachment =>
      (detachment.rules || []).map(rule => ({ ...rule, sourceKind: "detachment", sourceLabel: detachment.name }))
    )
  ];
}

function attachedGroupEffects(group) {
  if (!group) return [];
  return group.memberInstanceIds
    .map(instanceId => roster.find(item => item.instanceId === instanceId))
    .filter(Boolean)
    .flatMap(rosterEntry => {
      const configured = engine.getConfiguredProfiles(rosterEntry.unitPackage.definition, rosterEntry.entry);
      return [
        ...(configured.abilities || []),
        ...(configured.rules || []),
        ...(configured.profiles || [])
      ].map(effect => ({ ...effect, providerInstanceId: rosterEntry.instanceId }));
    });
}

function assignedEnhancementsForRosterEntry(rosterEntry) {
  const army = currentArmyDefinition();
  return (armyState?.enhancements || [])
    .filter(assignment => assignment.bearerInstanceId === rosterEntry.instanceId)
    .map(assignment => {
      const enhancement = (army?.enhancements || []).find(item => item.id === assignment.enhancementId);
      return enhancement ? { ...enhancement, bearerInstanceId: assignment.bearerInstanceId } : null;
    })
    .filter(Boolean);
}

function configuredProfilesForRosterDocument(definition, entry, rosterEntry) {
  const configured = engine.getConfiguredProfiles(definition, entry);
  if (!rosterEntry) return configured;
  const attachedGroup = attachedGroupForInstance(rosterEntry.instanceId);
  const effectiveKeywords = armyEngine.effectiveKeywordsForEntry?.(rosterEntry, armyState, currentArmyDefinition())
    || rosterEntry.unitPackage?.keywords
    || definition?.keywords
    || [];
  const effects = [
    ...selectedArmyAndDetachmentEffects(),
    ...configuredEffectSources(configured).map(effect => ({ ...effect, providerInstanceId: rosterEntry.instanceId })),
    ...attachedGroupEffects(attachedGroup),
    ...(attachedGroup?.memberInstanceIds || [rosterEntry.instanceId]).flatMap(instanceId => {
      const member = roster.find(item => item.instanceId === instanceId);
      return member ? assignedEnhancementsForRosterEntry(member) : [];
    })
  ];
  const context = {
    instanceId: rosterEntry.instanceId,
    isBodyguard: Boolean(attachedGroup && (attachedGroup.bodyguard?.instanceId || attachedGroup.memberInstanceIds?.[0]) === rosterEntry.instanceId),
    isAttachedUnit: attachedGroup?.kind === "attached",
    unitName: rosterEntry.unitPackage?.name || definition?.name || "",
    keywords: effectiveKeywords
  };
  const effectiveConfigured = rosterSheets.applyWeaponEffectsToConfigured
    ? rosterSheets.applyWeaponEffectsToConfigured(configured, effects, context)
    : configured;
  return {
    ...effectiveConfigured,
    units: unitProfilesWithDerivedInvulnerableSaves(configured.units || [], configured, effects, context)
  };
}

function bindAttachedGroupInputs() {
  for (const button of document.querySelectorAll(".detachAttachedUnit")) {
    button.onclick = event => {
      const bodyguardId = event.currentTarget.dataset.bodyguardId;
      if (!bodyguardId) return;
      armyState = armyEngine.detachBodyguard(armyState, bodyguardId);
      selectedInstanceId = bodyguardId;
      selectedPanel = "unit";
      render();
    };
  }
  for (const button of document.querySelectorAll(".configureMember")) {
    button.onclick = event => {
      selectRosterPanel("unit", event.target.dataset.instanceId);
    };
  }
  for (const button of document.querySelectorAll(".detachMember")) {
    button.onclick = event => {
      const leaderId = event.currentTarget.dataset.instanceId;
      armyState = armyEngine.setLeaderAttachment(armyState, leaderId, null);
      selectedInstanceId = leaderId;
      selectedPanel = "unit";
      render();
    };
  }
  for (const button of document.querySelectorAll(".removeMember")) {
    button.onclick = event => {
      removeRosterEntry(event.target.dataset.instanceId);
      render();
    };
  }
}

function renderUnitAssignments(rosterEntry) {
  const unit = rosterEntry.unitPackage;
  const definition = unit.definition;
  const assignment = currentArmyDefinition()
    ? armyEngine.getUnitAssignmentState(currentArmyDefinition(), armyState, roster, rosterEntry)
    : {
        showWarlord: false,
        isWarlord: false,
        leaderAssignment: null,
        leaderTargets: [],
        ledBy: [],
        eligibleLeaders: [],
        enhancements: [],
        keywordUpgrades: []
      };
  const hasLeaderControls = Boolean(definition.roles?.leader || assignment.eligibleLeaders.length || assignment.ledBy.length);
  const hasEnhancementControls = assignment.enhancements.length > 0;
  const hasKeywordUpgrades = assignment.keywordUpgrades.length > 0;
  if (!assignment.showWarlord && !hasLeaderControls && !hasEnhancementControls && !hasKeywordUpgrades) return "";
  const ledByLabel = leaderAssignmentLabel(unit, assignment);

  return `
    <details class="sidebarGroup unitAssignments" data-disclosure-key="unitAssignments" ${disclosureOpenAttribute("unitAssignments", true)}>
      <summary>Unit Assignments</summary>
      <div>
        ${assignment.showWarlord ? `<label class="assignmentRow">
          <span><b>Warlord</b><small>${armyEngine.canSelectWarlord(rosterEntry, armyState, currentArmyDefinition()) ? "Eligible" : "Selection will produce a warning"}</small></span>
          <input class="warlordToggle" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" type="checkbox" ${assignment.isWarlord ? "checked" : ""}>
        </label>` : ""}
        ${definition.roles?.leader ? `
          <label class="assignmentSelect"><span><b>${armyEngine.allowsAdditionalLeaderInRoster(definition, roster) ? "Supports" : "Leads"}</b><small>Bodyguard unit</small></span>
            <select class="leaderTarget" data-leader-id="${escapeHtml(rosterEntry.instanceId)}">
              <option value="">Not attached</option>
              ${renderRosterUnitOptions(assignment.leaderTargets
                .map(targetState => roster.find(item => item.instanceId === targetState.instanceId))
                .filter(Boolean), {
                selectedId: assignment.leaderAssignment?.targetInstanceId,
                groupByLegality: true,
                legalFor: target => armyEngine.leaderCanTarget(
                  rosterEntry,
                  { selectionKey: target.unitPackage.selectionKey, name: target.unitPackage.name }, armyState, currentArmyDefinition()
                )
              })}
            </select>
          </label>
        ` : ""}
        ${assignment.eligibleLeaders.length || assignment.ledBy.length ? `
          <label class="assignmentSelect"><span><b>Led by</b><small>${escapeHtml(ledByLabel)}</small></span>
            <select class="bodyguardLeader" data-target-id="${escapeHtml(rosterEntry.instanceId)}">
              <option value="">${assignment.ledBy.length ? "Add another leader" : "Not attached"}</option>
              ${renderRosterUnitOptions(assignment.eligibleLeaders
                .map(leaderState => roster.find(item => item.instanceId === leaderState.instanceId))
                .filter(Boolean), {
                groupByLegality: true,
                legalFor: leader => armyEngine.leaderCanTarget(
                  leader,
                  { selectionKey: unit.selectionKey, name: unit.name }, armyState, currentArmyDefinition()
                )
              })}
            </select>
          </label>
        ` : ""}
        ${assignment.keywordUpgrades.map(upgrade => `<label class="assignmentRow">
          <span><b>${escapeHtml(upgrade.keyword)}</b><small>Detachment keyword upgrade</small></span>
          <input class="keywordUpgradeToggle" data-keyword="${escapeHtml(upgrade.keyword)}" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" type="checkbox" ${upgrade.selected ? "checked" : ""}>
        </label>`).join("")}
        ${assignment.enhancements.length ? `
          <div class="enhancementAssignments">
            <b>Enhancements & Upgrades</b>
            ${assignment.enhancements.map(state => {
              const bearer = state.bearerOptions.find(item => item.instanceId === rosterEntry.instanceId);
              const selectedHere = (state.bearerInstanceIds || [state.bearerInstanceId]).includes(rosterEntry.instanceId);
              const blockedHere = !selectedHere && Boolean(bearer?.blockedByEnhancementId);
              const takenElsewhere = state.kind !== "upgrade" && Number(state.maxSelections || 1) <= 1 && state.selected && !selectedHere;
              return `<div class="assignmentRow">
                ${renderEnhancementAssignmentDetails(state, bearer)}
                <input class="enhancementToggle" data-enhancement-id="${escapeHtml(state.id)}" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" type="checkbox" ${selectedHere ? "checked" : ""} ${blockedHere ? "disabled title=\"This unit already has an Enhancement or Upgrade; remove it first\"" : takenElsewhere ? "disabled title=\"Already assigned to another unit\"" : ""}>
              </div>`;
            }).join("")}
          </div>
        ` : ""}
      </div>
    </details>
  `;
}

function leaderAssignmentLabel(unit, assignment) {
  const count = assignment.ledBy.length;
  if (count <= 1) return "Leader unit";
  const allowsMultiple = Boolean(unit?.unitPackage?.definition?.rosterRules?.allowsMultipleLeadersAsBodyguard)
    || assignment.ledBy.some(item => {
      const leader = roster.find(entry => entry.instanceId === item.leaderInstanceId);
      const roles = leader?.unitPackage?.definition?.roles || {};
      const rules = leader?.unitPackage?.definition?.rosterRules || {};
      return armyEngine.allowsAdditionalLeaderInRoster(leader, roster);
    });
  return allowsMultiple ? `${count} Leaders assigned` : `${count} Leaders assigned - warning`;
}

function renderEnhancementAssignmentDetails(state, bearer) {
  const meta = [
    state.kind === "upgrade" ? "Upgrade" : "Enhancement",
    state.points ? `${state.points} pts` : "",
    bearer?.eligible ? "" : "ineligible"
  ].filter(Boolean).join(" · ");
  const description = renderEnhancementDescription(state);
  const sources = renderEnhancementSources(state);
  if (!description) {
    return `<span><b>${escapeHtml(state.name)}</b>${meta ? ` <small>${escapeHtml(meta)}</small>` : ""}${sources}</span>`;
  }
  return `
    <details class="assignmentDisclosure">
      <summary><b>${escapeHtml(state.name)}</b>${meta ? ` <small>${escapeHtml(meta)}</small>` : ""}${sources}</summary>
      ${description}
    </details>
  `;
}

function disclosureOpenAttribute(key, defaultOpen = false) {
  const open = Object.prototype.hasOwnProperty.call(sidebarDisclosureState, key)
    ? sidebarDisclosureState[key]
    : defaultOpen;
  return open ? "open" : "";
}

function bindSidebarDisclosureState() {
  for (const element of document.querySelectorAll("[data-disclosure-key]")) {
    element.ontoggle = event => {
      if (event.target === element && element.isConnected) sidebarDisclosureState[element.dataset.disclosureKey] = element.open;
    };
  }
}

function bindUnitAssignmentInputs() {
  bindSplitSquadInputs();
  for (const input of document.querySelectorAll(".warlordToggle")) {
    input.onchange = event => {
      armyState = armyEngine.setWarlord(armyState, event.target.checked ? event.target.dataset.instanceId : null);
      render();
    };
  }
  for (const input of document.querySelectorAll(".enhancementToggle")) {
    input.onchange = event => {
      armyState = armyEngine.setEnhancement(
        currentArmyDefinition(), armyState, roster, event.target.dataset.enhancementId,
        event.target.dataset.instanceId,
        event.target.checked
      );
      render();
    };
  }
  for (const input of document.querySelectorAll(".keywordUpgradeToggle")) {
    input.onchange = event => {
      armyState = armyEngine.setKeywordAssignment(
        armyState,
        event.target.dataset.instanceId,
        event.target.dataset.keyword,
        event.target.checked
      );
      render();
    };
  }
  for (const select of document.querySelectorAll(".leaderTarget")) {
    select.onchange = event => {
      armyState = armyEngine.setLeaderAttachment(armyState, event.target.dataset.leaderId, event.target.value || null);
      if (event.target.value) {
        selectedInstanceId = event.target.value;
        selectedPanel = "group";
      } else {
        selectedInstanceId = event.target.dataset.leaderId;
        selectedPanel = "unit";
      }
      render();
    };
  }
  for (const select of document.querySelectorAll(".bodyguardLeader")) {
    select.onchange = event => {
      const targetId = event.target.dataset.targetId;
      if (!event.target.value) {
        for (const relationship of (armyState.attachments || []).filter(item => item.targetInstanceId === targetId)) {
          armyState = armyEngine.setLeaderAttachment(armyState, relationship.leaderInstanceId, null);
        }
      } else {
        armyState = armyEngine.setLeaderAttachment(armyState, event.target.value, targetId);
      }
      selectedInstanceId = targetId;
      selectedPanel = event.target.value ? "group" : "unit";
      render();
    };
  }
}

function renderUnitSizeControl(rosterEntry, state) {
  if (rosterEntry.entry.split) return "<p><b>Formation size:</b> " + state.current + " models</p>";
  const currentComposition = configuredModelCompositionLabel(rosterEntry.unitPackage.definition, rosterEntry.entry);
  const currentSummary = currentComposition
    ? `<small class="unitCompositionSummary"><b>Current:</b> ${escapeHtml(currentComposition)} (${state.current} model${state.current === 1 ? "" : "s"})</small>`
    : "";
  if (!state.editable) return `<p><b>Unit Size:</b> ${state.current}${currentComposition ? ` — ${escapeHtml(currentComposition)}` : ""}</p>`;
  if (state.presets?.length) return `
    <div class="unitSizeControl">
      <b>Unit Composition</b>
      ${currentSummary}
      <div class="unitSizePresets">${state.presets.map(preset => `
        <button class="unitSizePreset" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" data-size="${preset.size}" ${state.current === preset.size ? "disabled" : ""}>${escapeHtml(preset.label)}</button>
      `).join("")}</div>
    </div>
  `;
  const presets = unitSizePresets(state);
  return `
    <div class="unitSizeControl">
      <b>Unit Composition</b>
      ${currentSummary}
      <input class="unitSizeInput" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" type="number"
        value="${state.current}" min="${state.minimum}" max="${state.maximum}">
      ${presets.length ? `<div class="unitSizePresets">${presets.map(size => `
        <button class="unitSizePreset" data-instance-id="${escapeHtml(rosterEntry.instanceId)}" data-size="${size}" ${state.current === size ? "disabled" : ""}>${escapeHtml(compositionLabelForUnitSize(rosterEntry, size) || `${size} models`)}</button>
      `).join("")}</div>` : ""}
      <small>${state.minimum}–${state.maximum} models</small>
    </div>
  `;
}

function unitSizePresets(state) {
  return [...new Set([state.minimum, state.maximum]
    .map(value => Number(value))
    .filter(value => Number.isFinite(value) && value > 0))]
    .sort((a, b) => a - b);
}

function bindUnitSizeInputs() {
  const applyUnitSize = (instanceId, requested) => {
    const rosterEntry = roster.find(item => item.instanceId === instanceId);
    if (!rosterEntry) return;
    const state = engine.getUnitSizeState(rosterEntry.unitPackage.definition, rosterEntry.entry);
    if (!Number.isFinite(requested) || requested < state.minimum || requested > state.maximum) return;
    try {
      rosterEntry.entry = engine.setUnitSize(rosterEntry.unitPackage.definition, rosterEntry.entry, requested);
    } catch (error) {
      alert(error.message);
    }
    selectedPanel = "unit";
    selectedInstanceId = rosterEntry.instanceId;
    render();
  };
  for (const input of document.querySelectorAll(".unitSizeInput")) {
    const applySize = event => {
      applyUnitSize(event.target.dataset.instanceId, Number(event.target.value));
    };
    input.oninput = applySize;
    input.onchange = applySize;
  }
  for (const button of document.querySelectorAll(".unitSizePreset")) {
    button.onclick = event => {
      event.preventDefault();
      applyUnitSize(event.target.dataset.instanceId, Number(event.target.dataset.size));
    };
  }
}

function renderOptionControls(rosterEntry) {
  if (rosterEntry.entry.split) return "";
  const unit = rosterEntry.unitPackage;

  const optionStates = engine.getOptionStates(unit.definition, rosterEntry.entry);
  const stateById = new Map(optionStates.map(option => [option.id, option]));
  const rootRows = (unit.definition.selectionTree?.children || [])
    .filter(node => node.kind !== "group")
    .map(node => renderNestedOptionRow(node, rosterEntry, stateById, 0))
    .filter(Boolean);

  const groups = (unit.definition.selectionTree?.children || [])
    .filter(node => node.kind === "group")
    .map(group => renderNestedOptionGroup(group, rosterEntry, stateById, 0))
    .filter(Boolean);

  if (!rootRows.length && !groups.length) {
    return `<p><b>No configurable loadout options.</b></p>`;
  }

  const rootOptions = rootRows.length
    ? `<details class="optionGroup optionGroupDepth0" open>
        <summary><span>Options</span></summary>
        <div class="optionGroupRows">${rootRows.join("")}</div>
      </details>`
    : "";

  return `<h4 class="loadoutHeading">Wargear</h4>${rootOptions}${groups.join("")}`;
}

function renderNestedOptionGroup(group, rosterEntry, stateById, depth) {
  const children = group.children || [];
  const optionChildren = children.filter(child => child.kind !== "group");
  const orderedOptionChildren = orderOptionChildrenForDisplay(optionChildren);
  const optionRows = orderedOptionChildren
    .map(child => renderNestedOptionRow(child, rosterEntry, stateById, depth))
    .filter(Boolean);
  const childGroups = children
    .filter(child => child.kind === "group")
    .map(child => renderNestedOptionGroup(child, rosterEntry, stateById, depth + 1))
    .filter(Boolean);
  const squadHint = group.squadWeaponChoice && !(group.squadWeaponExceptions || []).length
    ? '<p class="optionGroupHint">Choose one launcher for the whole squad. The Sergeant can take a Vengor instead.</p>' : "";
  const body = squadHint + [...optionRows, ...childGroups].join("");
  if (!body) return "";

  const representative = children
    .filter(child => child.kind !== "group")
    .map(child => stateById.get(child.id))
    .find(shouldRenderOption)
    || findFirstRenderedState(group, stateById);
  const limits = representative ? renderOptionGroupLimits(representative) : "";
  const required = representative?.groupRequired ? ` <b class="requiredBadge">Required</b>` : "";

  return `
    <details class="optionGroup optionGroupDepth${Math.min(depth, 2)}" open>
      <summary><span>${escapeHtml(group.name || "Options")}${required}</span>${limits ? `<small>${limits}</small>` : ""}</summary>
      <div class="optionGroupRows">${body}</div>
    </details>
  `;
}

function orderOptionChildrenForDisplay(children) {
  if (children.length < 2) return children;
  const counts = children.map(child => fixedDisplayModelCount(child));
  if (!counts.every(count => count > 0)) return children;
  return [...children].sort((a, b) =>
    fixedDisplayModelCount(a) - fixedDisplayModelCount(b)
    || specialistDisplayWeight(a) - specialistDisplayWeight(b)
    || String(a.name || "").localeCompare(String(b.name || ""))
  );
}

function fixedDisplayModelCount(node) {
  if (!node) return 0;
  if (node.kind === "model") {
    return constraintNumber(node, "min", "parent")
      ?? constraintNumber(node, "min")
      ?? constraintNumber(node, "max", "parent")
      ?? constraintNumber(node, "max")
      ?? 0;
  }
  return (node.children || []).reduce((sum, child) => sum + fixedDisplayModelCount(child), 0);
}

function specialistDisplayWeight(node) {
  if (!node) return 0;
  const own = node.kind === "model" && /\bw\//i.test(node.name || "") ? fixedDisplayModelCount(node) || 1 : 0;
  return own + (node.children || []).reduce((sum, child) => sum + specialistDisplayWeight(child), 0);
}

function constraintNumber(node, type, scope = null) {
  const found = (node.constraints || []).find(constraint =>
    constraint.type === type
    && constraint.field === "selections"
    && (!scope || constraint.scope === scope)
  );
  return found ? Number(found.value || 0) : null;
}

function renderNestedOptionRow(node, rosterEntry, stateById, depth) {
  const option = stateById.get(node.id);
  const current = option?.current || 0;
  const nestedChildren = current > 0
    ? (node.children || [])
      .filter(child => child.kind === "group" || child.kind === "model")
      .map(child => child.kind === "group"
        ? renderNestedOptionGroup(child, rosterEntry, stateById, depth + 1)
        : renderNestedOptionRow(child, rosterEntry, stateById, depth + 1))
      .filter(Boolean)
      .join("")
    : "";
  if (!shouldRenderOption(option)) {
    if (option?.active && option.kind === "model" && nestedChildren) {
      return `
        <details class="optionGroup optionGroupDepth${Math.min(depth, 2)}" open>
          <summary><span>${escapeHtml(option.name)}</span><small>${current} model${current === 1 ? "" : "s"}</small></summary>
          <div class="nestedOptionGroups">${nestedChildren}</div>
        </details>
      `;
    }
    return "";
  }

  const max = displayOptionMaximum(option);
  const inputType = max === 1 || option.squadWideChoice ? "checkbox" : "number";
  const checked = current > 0 ? "checked" : "";
  const value = inputType === "number" ? `value="${current}" min="0" max="${Number.isFinite(max) ? max : 99}"` : "";
  const input = `
    <input
      class="loadoutInput"
      data-instance-id="${escapeHtml(rosterEntry.instanceId)}"
      data-option-id="${escapeHtml(option.id)}"
      type="${inputType}"
      ${inputType === "number" ? `inputmode="numeric" aria-label="${escapeHtml(option.name)} quantity" readonly` : ""}
      ${inputType === "checkbox" ? checked : value}
      ${option.editable ? "" : "disabled"}
    >
  `;
  const control = inputType === "number"
    ? `<span class="loadoutStepper">
        <button class="loadoutStep" type="button" data-delta="-1" aria-label="Decrease ${escapeHtml(option.name)}" ${option.editable && current > 0 ? "" : "disabled"}>−</button>
        ${input}
        <button class="loadoutStep" type="button" data-delta="1" aria-label="Increase ${escapeHtml(option.name)}" ${option.editable && current < max ? "" : "disabled"}>+</button>
      </span>`
    : input;
  const rowTag = inputType === "checkbox" ? "label" : "div";

  return `
    <div class="nestedOptionBlock">
      <${rowTag} class="compactOptionRow ${option.editable ? "" : "lockedOption"}">
        <span class="optionName">${renderOptionNameWithPoints(option, node)}</span>
        <span class="optionLimits">${current} · ${option.minimum}–${formatOptionMaximum(max)}</span>
        ${control}
      </${rowTag}>
      ${nestedChildren ? `<div class="nestedOptionGroups">${nestedChildren}</div>` : ""}
    </div>
  `;
}

function configuredEffectSources(configured = {}) {
  return [
    ...(configured.abilities || []),
    ...(configured.rules || []),
    ...(configured.profiles || [])
  ];
}

function renderOptionNameWithPoints(option, node = null) {
  const points = Number(option?.effectivePoints ?? option?.points ?? 0);
  const suffix = points
    ? ` <small class="optionPoints">(${points > 0 ? "+" : ""}${points} pts)</small>`
    : "";
  return `${renderOptionNamePreview(option?.name || "Option", node)}${suffix}`;
}

function renderOptionNamePreview(name, node = null) {
  const weaponProfiles = weaponProfilesForOptionNode(node);
  if (weaponProfiles.length) return renderWeaponOptionName(name, weaponProfiles);
  const abilityProfiles = collectProfilesForOptionNode(node)
    .filter(profile => profile?.name && profile.typeName === "Abilities" && profile.characteristics?.Description);
  const rules = collectRulesForOptionNode(node)
    .filter(rule => rule?.name && rule.description);

  if (!abilityProfiles.length && !rules.length) {
    return renderWeaponOptionName(name, weaponProfiles);
  }
  const id = `optionPreview${++rulePopupCounter}`;
  return `
    <span class="weaponPreviewWrap">
      <button type="button" class="weaponPreviewToken" aria-expanded="false" aria-controls="${id}">${escapeHtml(name)}</button>
      <span id="${id}" class="weaponPreviewPopover optionDetailsPopover" role="dialog" aria-label="${escapeHtml(name)} preview">
        <button type="button" class="weaponPreviewClose" aria-label="Close option preview">Close</button>
        ${weaponProfiles.map(renderWeaponPreviewProfile).join("")}
        ${abilityProfiles.map(renderOptionRulePreview).join("")}
        ${rules.map(renderOptionRulePreview).join("")}
      </span>
    </span>
  `;
}

function weaponProfilesForOptionNode(node) {
  if (!node) return [];
  return collectProfilesForOptionNode(node)
    .filter(profile => profile?.name && /Weapons$/i.test(profile.typeName || ""))
    .filter(profile => Number(profile.countMultiplier ?? 1) > 0)
    .filter((profile, index, profiles) =>
      profiles.findIndex(item =>
        String(item.name || "") === String(profile.name || "")
        && String(item.typeName || "") === String(profile.typeName || "")
      ) === index
    );
}

function collectProfilesForOptionNode(node) {
  if (!node) return [];
  return [
    ...(node.profiles || []),
    ...(node.children || []).flatMap(collectProfilesForOptionNode)
  ];
}

function collectRulesForOptionNode(node) {
  if (!node) return [];
  return [
    ...(node.rules || []),
    ...(node.children || []).flatMap(collectRulesForOptionNode)
  ].filter((rule, index, rules) =>
    rules.findIndex(item => item.id === rule.id || (
      item.name === rule.name && item.description === rule.description
    )) === index
  );
}

function renderOptionRulePreview(rule) {
  const description = rule.description || rule.characteristics?.Description || "";
  return `
    <span class="weaponPreviewProfile optionRulePreview">
      <strong>${escapeHtml(rule.name)}</strong>
      <small>${escapeHtml(rule.typeName || "Rule")}</small>
      <span>${formatRichDescription(description)}</span>
    </span>
  `;
}

function renderWeaponOptionName(name, profiles = []) {
  if (!profiles.length) return escapeHtml(name);

  const parts = splitWeaponOptionName(name, profiles);
  if (!parts) return renderWeaponOptionPreview(name, matchingWeaponPreviewProfiles(name, profiles));

  return parts.map(part =>
    part.profiles.length
      ? renderWeaponOptionPreview(part.text, part.profiles)
      : escapeHtml(part.text)
  ).join("");
}

function splitWeaponOptionName(name, profiles = []) {
  if (profiles.length < 2 || !/\s+and\s+|\s*&\s*|,\s*/i.test(name)) return null;

  const sourceParts = String(name).split(/(\s+and\s+|\s*&\s*|,\s*)/i);
  const parts = sourceParts.map(text => {
    if (/^(?:\s+and\s+|\s*&\s*|,\s*)$/i.test(text)) return { text, profiles: [] };
    return { text, profiles: matchingWeaponPreviewProfiles(text, profiles, false) };
  });

  return parts.some(part => part.profiles.length) ? parts : null;
}

function matchingWeaponPreviewProfiles(name, profiles, fallback = true) {
  const label = normalizeWeaponLabel(String(name).replace(/^.*?\bw\s*\/\s*/i, ""));
  const exact = profiles.filter(profile => normalizeWeaponLabel(profile.name) === label);
  if (exact.length) return exact;
  const qualified = profiles.filter(profile => {
    const weapon = normalizeWeaponLabel(profile.name);
    return label && weapon.endsWith(" " + label);
  });
  return qualified.length ? qualified : fallback ? profiles : [];
}

function normalizeWeaponLabel(value) {
  return String(value || "")
    .replace(/^\s*(?:\d+|one|a|an)\s+/i, "")
    .replace(/^➤\s*/, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function renderWeaponOptionPreview(name, profiles = []) {
  if (!profiles.length) return escapeHtml(name);
  const id = `weaponPreview${++rulePopupCounter}`;
  return `
    <span class="weaponPreviewWrap">
      <button type="button" class="weaponPreviewToken" aria-expanded="false" aria-controls="${id}">${escapeHtml(name)}</button>
      <span id="${id}" class="weaponPreviewPopover" role="dialog" aria-label="${escapeHtml(name)} preview">
        <button type="button" class="weaponPreviewClose" aria-label="Close weapon preview">Close</button>
        ${profiles.map(renderWeaponPreviewProfile).join("")}
      </span>
    </span>
  `;
}

function handleWeaponPreviewClick(event) {
  const closeButton = event.target.closest?.(".weaponPreviewClose");
  if (closeButton) {
    event.preventDefault();
    event.stopPropagation();
    setWeaponPreviewOpen(closeButton.closest(".weaponPreviewWrap"), false);
    return true;
  }
  const token = event.target.closest?.(".weaponPreviewToken");
  if (!token) return false;
  event.preventDefault();
  event.stopPropagation();
  const wrap = token.closest(".weaponPreviewWrap");
  const willOpen = !wrap?.classList.contains("active");
  closeOpenWeaponPreview(wrap);
  setWeaponPreviewOpen(wrap, willOpen);
  return true;
}

function closeOpenWeaponPreview(except = null) {
  for (const wrap of document.querySelectorAll(".weaponPreviewWrap.active")) {
    if (except && (wrap === except || wrap.contains(except))) continue;
    setWeaponPreviewOpen(wrap, false);
  }
}

function setWeaponPreviewOpen(wrap, open) {
  if (!wrap) return;
  wrap.classList.toggle("active", open);
  const token = wrap.querySelector(".weaponPreviewToken");
  if (token) token.setAttribute("aria-expanded", open ? "true" : "false");
  const popover = wrap.querySelector(".weaponPreviewPopover");
  if (open) positionWeaponPreview(wrap, popover, token);
  else if (popover) {
    popover.style.removeProperty("left");
    popover.style.removeProperty("right");
    popover.style.removeProperty("top");
    popover.style.removeProperty("width");
    popover.style.removeProperty("max-height");
  }
}

function positionWeaponPreview(wrap, popover, token) {
  const nativeMobile = document.documentElement.dataset.mobileUi === "true";
  if (!popover || !token) return;
  const viewport = window.visualViewport;
  const viewportLeft = viewport?.offsetLeft || 0;
  const viewportTop = viewport?.offsetTop || 0;
  const viewportWidth = viewport?.width || window.innerWidth;
  const viewportHeight = viewport?.height || window.innerHeight;
  const viewportRight = viewportLeft + viewportWidth;
  const viewportBottom = viewportTop + viewportHeight;
  const panel = wrap.closest(".detailsPanel");
  const panelRect = panel?.getBoundingClientRect();
  const transformedPanel = panel && getComputedStyle(panel).transform !== "none";
  const bounds = panelRect
    ? {
        left: Math.max(viewportLeft, panelRect.left),
        top: Math.max(viewportTop, panelRect.top),
        right: Math.min(viewportRight, panelRect.right),
        bottom: Math.min(viewportBottom, panelRect.bottom)
      }
    : { left: viewportLeft, top: viewportTop, right: viewportRight, bottom: viewportBottom };
  const originLeft = transformedPanel ? panelRect.left : 0;
  const originTop = transformedPanel ? panelRect.top : 0;
  const tokenRect = token.getBoundingClientRect();
  const margin = 12;
  const gap = 8;
  const compactLayout = nativeMobile || window.matchMedia("(max-width: 860px), (display-mode: standalone)").matches;
  const preferredWidth = compactLayout || popover.querySelector(".weaponPreviewStats") ? 560 : 280;
  const width = Math.max(0, Math.min(preferredWidth, bounds.right - bounds.left - margin * 2));
  const left = Math.min(
    Math.max(tokenRect.left, bounds.left + margin),
    Math.max(bounds.left + margin, bounds.right - width - margin)
  );

  popover.style.width = `${width}px`;
  popover.style.left = `${left - originLeft}px`;
  popover.style.right = "auto";
  popover.style.top = `${bounds.top + margin - originTop}px`;
  const maximumHeight = Math.max(0, Math.min(viewportHeight * 0.7, bounds.bottom - bounds.top - margin * 2));
  popover.style.maxHeight = `${maximumHeight}px`;

  const naturalHeight = popover.getBoundingClientRect().height;
  const availableBelow = bounds.bottom - tokenRect.bottom - gap - margin;
  const availableAbove = tokenRect.top - bounds.top - gap - margin;
  const openBelow = availableBelow >= Math.min(naturalHeight, 260) || availableBelow >= availableAbove;
  const available = Math.max(0, openBelow ? availableBelow : availableAbove);
  popover.style.maxHeight = `${Math.min(maximumHeight, available)}px`;
  const height = popover.getBoundingClientRect().height;
  const top = openBelow ? tokenRect.bottom + gap : tokenRect.top - height - gap;
  popover.style.top = `${Math.max(bounds.top + margin, Math.min(top, bounds.bottom - height - margin)) - originTop}px`;
}

function renderWeaponPreviewProfile(profile) {
  const c = profile.characteristics || {};
  const stats = [
    ["Range", c.Range],
    ["A", c.A],
    ["BS", c.BS],
    ["WS", c.WS],
    ["S", c.S],
    ["AP", c.AP],
    ["D", c.D]
  ];
  return `
    <span class="weaponPreviewProfile">
      <strong>${escapeHtml(profile.name)}</strong>
      <small>${escapeHtml(profile.typeName || "Weapon")}</small>
      <span class="weaponPreviewStats">
        ${stats.map(([label, value]) => `
          <span><b>${label}</b>${escapeHtml(displayWeaponCell(value))}</span>
        `).join("")}
      </span>
      ${displayWeaponCell(c.Keywords) !== "-" ? `<em>Keywords: ${escapeHtml(displayWeaponCell(c.Keywords))}</em>` : ""}
    </span>
  `;
}

function shouldRenderOption(option) {
  return Boolean(option?.active && (option.editable || (option.current > 0 && option.kind !== "model")));
}

function displayOptionMaximum(option) {
  if (!option) return Infinity;
  if (Number.isFinite(option.maximum)) return option.maximum;
  if (Number.isFinite(option.groupMaximum)) return Math.max(option.current || 0, option.groupMaximum);
  return Infinity;
}

function findFirstRenderedState(node, stateById) {
  for (const child of node.children || []) {
    if (child.kind !== "group") {
      const state = stateById.get(child.id);
      if (shouldRenderOption(state)) return state;
    }
    const nested = findFirstRenderedState(child, stateById);
    if (nested) return nested;
  }
  return null;
}

function renderOptionGroupLimits(group) {
  return group.mutuallyExclusive
    ? "Choose one"
    : `${group.groupCurrent} selected · min ${group.groupMinimum} / max ${formatOptionMaximum(group.groupMaximum)}`;
}

function formatOptionMaximum(value) {
  return Number.isFinite(value) ? String(value) : "any";
}

function bindLoadoutInputs() {
  const applySelection = (input, count) => {
    const instanceId = input.dataset.instanceId;
    const optionId = input.dataset.optionId;
    const rosterEntry = roster.find(item => item.instanceId === instanceId);
    if (!rosterEntry) return;

    try {
      rosterEntry.entry = engine.setSelection(rosterEntry.unitPackage.definition, rosterEntry.entry, optionId, count);
    } catch (error) {
      alert(error.message);
    }

    selectedInstanceId = instanceId;
    render();
  };

  for (const input of document.querySelectorAll(".loadoutInput")) {
    input.onchange = event => {
      const count = event.target.type === "checkbox"
        ? event.target.checked ? 1 : 0
        : Number(event.target.value || 0);
      applySelection(event.target, count);
    };
  }
  for (const button of document.querySelectorAll(".loadoutStep")) {
    button.onclick = event => {
      event.preventDefault();
      const input = event.currentTarget.closest(".loadoutStepper")?.querySelector(".loadoutInput");
      if (!input || input.disabled) return;
      const minimum = Number(input.min || 0);
      const maximum = Number(input.max || 99);
      const requested = Number(input.value || 0) + Number(event.currentTarget.dataset.delta || 0);
      applySelection(input, Math.max(minimum, Math.min(maximum, requested)));
    };
  }
}

function parentLabel(definition, parentId) {
  const found = findNode(definition.selectionTree, parentId);
  return found?.name || "Options";
}

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const child of node.children || []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function renderEntryValidation(loadoutErrors, pricingErrors) {
  const all = [
    ...(loadoutErrors || []).map(error => error.message || `${error.name}: ${error.actual}/${error.limit} ${error.type}`),
    ...(pricingErrors || [])
  ];

  if (!all.length) return `<p class="valid">✓ Unit loadout valid.</p>`;

  return `
    <div class="invalid">
      ${all.map(error => `<div>✗ ${escapeHtml(error)}</div>`).join("")}
    </div>
  `;
}

function renderConfigured(configured, effects = [], models = [], context = {}) {
  let effectiveConfigured = rosterSheets.applyWeaponEffectsToConfigured
    ? rosterSheets.applyWeaponEffectsToConfigured(configured, context.effectsAlreadyApplied ? [] : effects, context)
    : configured;
  if (crusadeEditorId && context.instanceId) {
    const unit = window.ArcadienCrusades.unitRecord(crusadeEditorId, context.instanceId);
    if (unit) effectiveConfigured = { ...effectiveConfigured, weapons: window.ArcadienCrusadeWeapons.profiles(unit, effectiveConfigured.weapons || []) };
  }
  const ruleLookup = context.ruleLookup || buildRuleLookup(configured, effects, currentArmyDefinition());
  return `
    ${renderConfiguredModels(models)}
    ${renderUnitProfiles(unitProfilesWithDerivedInvulnerableSaves(configured.units || [], configured, effects, context))}
    ${renderWeapons("Ranged Weapons", effectiveConfigured.weapons || [], "Ranged Weapons", ruleLookup)}
    ${renderWeapons("Melee Weapons", effectiveConfigured.weapons || [], "Melee Weapons", ruleLookup)}
    ${renderAbilities(configured.abilities || [], context.definition)}
    ${renderTransportProfiles(configured.abilities || [])}
    ${renderRules(configured.rules || [], context.definition)}
  `;
}

function renderConfiguredModels(models) {
  if (!models.length) return "";

  return `
    <details class="configuredSection modelSummary" open>
      <summary>Models</summary>
      <div class="modelRows">
        ${models.map(model => `
          <div class="modelRow">
            <b>${escapeHtml(model.count > 1 ? `${model.count}x ${model.name}` : `1x ${model.name}`)}</b>
            <small>${escapeHtml((model.equipment || []).join(", ") || "No selected equipment")}</small>
          </div>
        `).join("")}
      </div>
    </details>
  `;
}

function renderKeywords(keywords, ruleLookup = new Map()) {
  const visible = [...new Set(keywords || [])].filter(Boolean);
  if (!visible.length) return "";
  return `
    <h4>Keywords</h4>
    <div class="chips keywordChips">
      ${visible.map(keyword => renderRuleToken(keyword, ruleLookup)).join("")}
    </div>
  `;
}

function renderUnitProfiles(units) {
  if (!units.length) return "";

  return `
    <h4>Unit</h4>
    <table>
      <thead>
        <tr>
          <th>Name</th><th>M</th><th>T</th><th>SV</th><th>W</th><th>LD</th><th>OC</th><th>InSv</th>
        </tr>
      </thead>
      <tbody>
        ${units.map(profile => {
          const c = profile.characteristics || {};
          return `
            <tr>
              <td>${escapeHtml(profile.name)}</td>
              <td>${renderCharacteristicValue(profile, "M", c.M)}</td>
              <td>${renderCharacteristicValue(profile, "T", c.T)}</td>
              <td>${renderCharacteristicValue(profile, "SV", c.SV ?? c.Sv)}</td>
              <td>${renderCharacteristicValue(profile, "W", c.W)}</td>
              <td>${renderCharacteristicValue(profile, "LD", c.LD ?? c.Ld)}</td>
              <td>${renderCharacteristicValue(profile, "OC", c.OC)}</td>
              <td>${renderCharacteristicValue(profile, "InSv", c.InSv ?? c["Invulnerable Save"])}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function unitProfilesWithDerivedInvulnerableSaves(units, configured = {}, effects = [], context = {}) {
  const inferredInSv = inferredInvulnerableSave(configured, effects);
  const effectiveUnits = rosterSheets.applyUnitEffectsToProfiles
    ? rosterSheets.applyUnitEffectsToProfiles(units || [], effects, context)
    : (units || []);
  return effectiveUnits.map(profile => {
    const characteristics = { ...(profile.characteristics || {}) };
    const best = bestSave(invulnerableSaveValue(characteristics), inferredInSv);
    if (best) {
      characteristics.InSv = best;
      if (characteristics["Invulnerable Save"] !== undefined) characteristics["Invulnerable Save"] = best;
    }
    return { ...profile, characteristics };
  });
}

function inferredInvulnerableSave(configured = {}, effects = []) {
  const texts = [
    ...automaticInvulnerableEffectTexts(configured.abilities),
    ...automaticInvulnerableEffectTexts(configured.rules),
    ...automaticInvulnerableEffectTexts(configured.profiles),
    ...invulnerableEffectTextsFromEffects(effects)
  ];
  return bestSave("", ...texts.map(extractInvulnerableSave).filter(Boolean));
}

function automaticInvulnerableEffectTexts(items = []) {
  return (items || []).flatMap(item =>
    invulnerableEffectTextParts(item).filter(text => !effectRequiresBattleStateForInvulnerableSave(text))
  );
}

function invulnerableEffectTextsFromEffects(effects = []) {
  return (effects || []).flatMap(effect => {
    const source = effect?.sourceKind || effect?.source || "";
    return invulnerableEffectTextParts(effect).filter(text => effectAppliesAutomaticallyForInvulnerableSave(text, source));
  });
}

function effectAppliesAutomaticallyForInvulnerableSave(text, sourceKind = "") {
  if (effectRequiresBattleStateForInvulnerableSave(text)) return false;
  if (sourceKind === "detachment" || sourceKind === "army") return true;
  return /while\s+.*\b(?:is\s+)?leading\b/i.test(text)
    || /\bwhile\s+.*\bunit\s+is\s+led\b/i.test(text)
    || /\bif\s+this\s+unit\s+is\s+attached\s+to\s+a\s+unit\b/i.test(text)
    || /\bmodels?\s+in\s+(?:this|that)\s+unit\b/i.test(text);
}

function effectRequiresBattleStateForInvulnerableSave(text) {
  const stableAttachment = /\bwhile\s+.*\b(?:is\s+)?leading\b/i.test(text)
    || /\bwhile\s+.*\bunit\s+is\s+led\b/i.test(text)
    || /\bif\s+this\s+unit\s+is\s+attached\s+to\s+a\s+unit\b/i.test(text);
  return /\bAura\b/i.test(text)
    || /\bwithin\s+\d+\s*(?:"|&quot;|inches?\b)/i.test(text)
    || (!stableAttachment && /\b(?:if|unless|when|whenever|while)\b/i.test(text))
    || /\b(?:once\s+per|each\s+time|after\s+|during\s+|for\s+every|selected\s+to)\b/i.test(text)
    || /\bif\s+the\s+Waaagh!?'?s?\s+active\b/i.test(text)
    || /\bif\s+the\s+Waaagh!?\s+is\s+active\b/i.test(text)
    || /\bwhile\s+the\s+Waaagh!?\s+is\s+active\b/i.test(text)
    || /\buntil\s+the\s+end\s+of\s+(?:the\s+)?(?:phase|turn|battle round)\b/i.test(text)
    || /\bbattle\s+rounds?\s+\d/i.test(text)
    || /\bduring\s+the\s+(?:first|second|third|fourth|fifth)[^.]*battle\s+rounds?\b/i.test(text)
    || /\bselect\s+one\b/i.test(text);
}

function effectTextParts(item) {
  const description = item?.description || item?.characteristics?.Description || "";
  return [
    item?.name,
    description,
    ...(item?.profiles || []).flatMap(effectTextParts),
    ...(item?.rules || []).flatMap(effectTextParts)
  ].filter(Boolean);
}

function invulnerableEffectTextParts(item) {
  const description = item?.description || item?.characteristics?.Description || "";
  return [
    ...effectTextParts(item),
    `${item?.name || ""} ${description}`.trim(),
    ...(item?.profiles || []).flatMap(invulnerableEffectTextParts),
    ...(item?.rules || []).flatMap(invulnerableEffectTextParts)
  ].filter(Boolean);
}

function invulnerableSaveValue(characteristics = {}) {
  const value = String(characteristics.InSv || characteristics["Invulnerable Save"] || "").trim();
  return value && value !== "-" ? value : "";
}

function extractInvulnerableSave(text) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();
  const match = normalized.match(/\b([2-6]\+)\s*(?:\*\*)?\s*(?:InSv|invulnerable\s+save)\b/i)
    || normalized.match(/\b(?:InSv|invulnerable\s+save)\s*(?::|of)?\s*(?:\*\*)?\s*([2-6]\+)/i);
  return match ? match[1] : "";
}

function bestSave(...values) {
  return values
    .map(value => String(value || "").trim())
    .filter(value => /^[2-6]\+$/.test(value))
    .sort((left, right) => Number.parseInt(left, 10) - Number.parseInt(right, 10))[0] || "";
}

function displayStatValue(value) {
  const text = String(value ?? "").trim();
  return text || "-";
}

function renderCharacteristicValue(record, characteristic, value, formatter = displayStatValue) {
  const rendered = escapeHtml(formatter(value));
  return (record.modifiedCharacteristics || []).includes(characteristic)
    ? `<span class="modifiedCharacteristic" title="Modified from base profile">${rendered}</span>`
    : rendered;
}

function renderWeapons(title, weapons, typeName, ruleLookup = new Map()) {
  const rows = weapons.filter(w => w.typeName === typeName);
  if (!rows.length) return "";
  const skillKey = typeName === "Melee Weapons" ? "WS" : "BS";

  return `
    <h4>${escapeHtml(title)}</h4>
    <table class="weaponTable">
      <thead>
        <tr>
          <th class="weaponCountColumn">Count</th><th class="weaponNameColumn">Weapon</th><th>Range</th><th>A</th><th>${skillKey}</th><th>S</th><th>AP</th><th>D</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(w => {
          const c = w.characteristics || {};
          const keywordCell = renderWeaponKeywordCell(c.Keywords, ruleLookup);
          return `
            <tr class="mobileWeaponNameRow${w.crusadeModified ? " crModifiedWeapon" : ""}">
              <td colspan="8">${escapeHtml(formatWeaponNameLine(w.count ?? 1, w.name))}${w.crusadeModified ? ` <small>MODIFIED · ${escapeHtml(w.crusadeChanges.join(" + "))}</small>` : ""}</td>
            </tr>
            <tr class="weaponStatsRow${w.crusadeModified ? " crModifiedWeapon" : ""}">
              <td class="weaponCountColumn">${escapeHtml(w.count ?? 1)}</td>
              <td class="weaponNameColumn">${escapeHtml(w.name)}${w.crusadeModified ? `<small class="crWeaponChangeLabel">${escapeHtml(w.crusadeChanges.join(" + "))}</small>` : ""}</td>
              <td>${renderCharacteristicValue(w, "Range", c.Range, displayWeaponCell)}</td>
              <td>${renderCharacteristicValue(w, "A", c.A, displayWeaponCell)}</td>
              <td>${renderCharacteristicValue(w, skillKey, c[skillKey], displayWeaponCell)}</td>
              <td>${renderCharacteristicValue(w, "S", c.S, displayWeaponCell)}</td>
              <td>${renderCharacteristicValue(w, "AP", c.AP, displayWeaponCell)}</td>
              <td>${renderCharacteristicValue(w, "D", c.D, displayWeaponCell)}</td>
            </tr>
            ${keywordCell === "-" ? "" : `
              <tr class="weaponKeywordRow">
                <td colspan="8">${keywordCell}</td>
              </tr>
            `}
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function displayWeaponCell(value) {
  const text = String(value ?? "").trim();
  return text || "-";
}

function formatWeaponNameLine(count, name) {
  const numericCount = Number(count);
  const prefix = Number.isFinite(numericCount) && numericCount > 1 ? `${numericCount}x ` : "";
  return `${prefix}${name}`;
}

function renderWeaponKeywordCell(value, ruleLookup = new Map()) {
  const text = displayWeaponCell(value);
  if (text === "-") return "-";
  return `<span class="weaponKeywordChips">${splitKeywordList(text)
    .map(keyword => renderRuleToken(keyword, ruleLookup, { compact: true }))
    .join("")}</span>`;
}

function splitKeywordList(value) {
  return String(value || "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
}

function buildRuleLookup(configured = {}, effects = [], army = null) {
  const selectedDetachments = army && armyEngine.selectedDetachments
    ? armyEngine.selectedDetachments(army, armyState)
    : [];
  const lookup = new Map();
  const records = [
    ...(configured?.rules || []),
    ...(configured?.abilities || []),
    ...(configured?.profiles || []),
    ...(effects || []),
    ...(engineData.coreRules || []),
    ...(army?.armyRules || []),
    ...(army?.coreStratagems || []),
    ...selectedDetachments.flatMap(detachment => [
      ...(detachment.rules || []),
      ...(detachment.stratagems || [])
    ])
  ];

  for (const record of records) addRuleRecord(lookup, record);
  addRuleAlias(lookup, "Smoke", "Smokescreen");
  addRuleAlias(lookup, "Grenades", "Explosives");
  addRuleAlias(lookup, "Explosives", "Explosives");
  return lookup;
}

function addRuleRecord(lookup, record, sourceLabel = "") {
  if (!record || typeof record !== "object") return;
  const name = String(record.name || "").trim();
  const description = ruleDescription(record);
  if (name && description) {
    const key = normalizeRuleLookupKey(name);
    const value = {
      name,
      description,
      meta: ruleMeta(record, sourceLabel)
    };
    if (!lookup.has(key)) lookup.set(key, value);
    for (const alias of record.alias || []) {
      const aliasKey = normalizeRuleLookupKey(alias);
      if (aliasKey && !lookup.has(aliasKey)) lookup.set(aliasKey, value);
    }
  }
  for (const child of [
    ...(record.rules || []),
    ...(record.profiles || [])
  ]) addRuleRecord(lookup, child, name);
}

function addRuleAlias(lookup, alias, canonical) {
  const rule = lookup.get(normalizeRuleLookupKey(canonical));
  const key = normalizeRuleLookupKey(alias);
  if (rule && !lookup.has(key)) lookup.set(key, { ...rule, alias });
}

function ruleDescription(record) {
  return record.description
    || record.characteristics?.Description
    || record.characteristics?.Descriptions
    || record.characteristics?.Effect
    || record.effect
    || "";
}

function ruleMeta(record, sourceLabel = "") {
  return [
    record.sourceKind === "core-rule" ? "Core Rule" : "",
    record.type,
    record.cpCost ? `${record.cpCost}CP` : "",
    record.phase,
    record.page ? `p. ${record.page}` : "",
    record.sourceLabel,
    sourceLabel
  ].filter(Boolean).join(" · ");
}

function normalizeRuleLookupKey(value) {
  return String(value || "")
    .replace(/\[[^\]]+\]/g, match => match.slice(1, -1))
    .replace(/[-‐‑–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function ruleLookupCandidates(value) {
  const text = String(value || "").trim();
  const candidates = [normalizeRuleLookupKey(text)];
  const qualified = text.match(/^([^:]+):\s*(.+)$/);
  if (qualified) candidates.push(normalizeRuleLookupKey(qualified[1]));
  const parameterized = text.match(/^(Rapid Fire|Sustained Hits|Melta|Feel No Pain|Scouts|Blast|Cleave)\b/i);
  if (parameterized) candidates.push(normalizeRuleLookupKey(parameterized[1]));
  const anti = text.match(/^Anti[-\s]/i);
  if (anti) candidates.push(normalizeRuleLookupKey("Anti"));
  return [...new Set(candidates.filter(Boolean))];
}

function renderRuleToken(label, ruleLookup = new Map(), options = {}) {
  const text = String(label || "").trim();
  if (!text) return "";
  const qualified = text.match(/^([^:]+):\s*(.+)$/);
  const ruleLabel = qualified ? qualified[1].trim() : text;
  const qualifier = qualified ? qualified[2].trim() : "";
  const rule = ruleLookupCandidates(text).map(key => ruleLookup.get(key)).find(Boolean);
  if (!rule) return `<span>${escapeHtml(text)}</span>`;
  const id = `rulePopup${++rulePopupCounter}`;
  const title = rule.alias ? `${ruleLabel} -> ${rule.name}` : rule.name;
  const qualifierDescription = /^non[-\s]/i.test(qualifier)
    ? `This rule applies only while targeting a unit that is not ${qualifier.replace(/^non[-\s]*/i, "").split("/").map(item => `a ${item.trim()}`).join(" or ")}.`
    : qualifier ? `Qualifier: ${qualifier}.` : "";
  return `
    <span class="ruleTokenWrap ${qualifier ? "qualifiedRuleTokenWrap" : ""}">
      <button class="ruleToken ${options.compact ? "ruleTokenCompact" : ""} ${qualifier ? "qualifiedRuleToken" : ""}" type="button" popovertarget="${id}" title="Show ${escapeHtml(rule.name)}">${escapeHtml(ruleLabel)}</button>
      ${qualifier ? `<span class="ruleQualifier">${escapeHtml(qualifier)}</span>` : ""}
      <div id="${id}" class="rulePopover" popover>
        <strong>${escapeHtml(title)}</strong>
        ${rule.meta ? `<small>${escapeHtml(rule.meta)}</small>` : ""}
        ${qualifierDescription ? `<p class="ruleQualifierDescription">${escapeHtml(qualifierDescription)}</p>` : ""}
        <p>${formatRichDescription(rule.description)}</p>
      </div>
    </span>
  `;
}

function configuredModelCompositionLabel(definition, entry) {
  const models = engine.getConfiguredModels?.(definition, entry) || [];
  return models
    .filter(model => Number(model.count) > 0)
    .map(model => `${Number(model.count)}× ${model.name}`)
    .join(" + ");
}

function compositionLabelForUnitSize(rosterEntry, size) {
  try {
    const entry = engine.setUnitSize(rosterEntry.unitPackage.definition, rosterEntry.entry, size);
    return configuredModelCompositionLabel(rosterEntry.unitPackage.definition, entry);
  } catch {
    return "";
  }
}

function bindRulePopovers() {
  for (const button of document.querySelectorAll(".ruleToken[popovertarget]")) {
    const popover = document.getElementById(button.getAttribute("popovertarget"));
    if (!popover || popover.dataset.positionBound === "true") continue;
    popover.dataset.positionBound = "true";
    popover.addEventListener("beforetoggle", event => {
      if (event.newState !== "open") return;
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const width = Math.min(420, window.innerWidth - margin * 2);
      popover.style.width = `${width}px`;
      popover.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))}px`;
      popover.style.top = `${Math.min(window.innerHeight - margin, rect.bottom + margin)}px`;
      requestAnimationFrame(() => {
        const height = popover.getBoundingClientRect().height;
        const below = window.innerHeight - rect.bottom - margin;
        const top = below >= height ? rect.bottom + margin : Math.max(margin, rect.top - height - margin);
        popover.style.top = `${top}px`;
      });
    });
  }
}

function renderAbilities(abilities, definition = null) {
  let standardAbilities = abilities.filter(ability => ability.typeName !== "Transport");
  if (definition?.roles?.leader) {
    const attachmentName = definition.roles.support ? "Support" : "Leader";
    const isAttachmentProfile = ability => /^(?:Leader|Support)$/i.test(String(ability?.name || "").trim());
    const targets = [...new Set(definition.rosterRules?.leaderTargetNames || [])].filter(Boolean);
    const matchingProfile = standardAbilities.find(ability =>
      String(ability?.name || "").trim().toLowerCase() === attachmentName.toLowerCase()
    );
    standardAbilities = standardAbilities.filter(ability =>
      !isAttachmentProfile(ability) || (!targets.length && ability === matchingProfile)
    );
    if (targets.length) {
      standardAbilities.push({
        name: attachmentName,
        characteristics: {
          Description: `This unit can be attached as ${attachmentName} to the following units:\n${targets.map(target => `■ ${target}`).join("\n")}`
        }
      });
    }
  }
  if (!standardAbilities.length) return "";

  return `
    <details class="configuredSection" open>
      <summary>Abilities</summary>
      ${standardAbilities.map(a => `
        <details class="card ruleDisclosure">
          <summary>${escapeHtml(a.name)}</summary>
          <p>${formatDescription(a.characteristics?.Description || "")}</p>
        </details>
      `).join("")}
    </details>
  `;
}

function renderTransportProfiles(profiles) {
  const transports = profiles.filter(profile => profile.typeName === "Transport");
  if (!transports.length) return "";

  return `
    <details class="configuredSection" open>
      <summary>Transport</summary>
      ${transports.map(transport => `
        <details class="card ruleDisclosure" open>
          <summary>${escapeHtml(transport.name)}</summary>
          <p>${formatDescription(transport.characteristics?.Capacity || "")}</p>
        </details>
      `).join("")}
    </details>
  `;
}

function renderRules(rules, definition = null) {
  const attachmentName = definition?.roles?.leader
    ? definition.roles.support ? "Support" : "Leader"
    : null;
  const visibleRules = rules.filter(rule => {
    const name = String(rule?.name || rule || "").trim();
    const description = String(rule?.description || "").trim();
    return description || !attachmentName || name.toLowerCase() !== attachmentName.toLowerCase();
  });
  if (!visibleRules.length) return "";

  return `
    <details class="configuredSection" open>
      <summary>Rules</summary>
      ${visibleRules.map(rule => {
        const name = rule.name || rule;
        const description = rule.description || "";
        return description
          ? `<details class="card ruleDisclosure"><summary>${escapeHtml(name)}</summary><p>${formatDescription(description)}</p></details>`
          : `<div class="chips"><span>${escapeHtml(name)}</span></div>`;
      }).join("")}
    </details>
  `;
}

function entryPoints(rosterEntry) {
  return entryPricing(rosterEntry).points;
}

function entryEnhancementPoints(rosterEntry) {
  const army = currentArmyDefinition();
  if (!army || !rosterEntry) return 0;
  const pointsByBearer = armyEngine.enhancementPointsByBearer?.(army, armyState);
  return Number(pointsByBearer?.get(rosterEntry.instanceId) || 0);
}

function entryDisplayPoints(rosterEntry) {
  return entryPoints(rosterEntry) + entryEnhancementPoints(rosterEntry);
}

function formatPointsBreakdown(totalPoints, basePoints, enhancementPoints) {
  const total = Number(totalPoints || 0);
  const base = Number(basePoints || 0);
  const enhancement = Number(enhancementPoints || 0);
  return enhancement
    ? `${total} pts (${base}+${enhancement})`
    : `${total} pts`;
}

function formatEntryPoints(rosterEntry) {
  if (rosterEntry.entry.split) return "Included in Squad " + rosterEntry.entry.split.label;
  return formatPointsBreakdown(entryDisplayPoints(rosterEntry), entryPoints(rosterEntry), entryEnhancementPoints(rosterEntry));
}

function formatGroupPoints(group) {
  return formatPointsBreakdown(group?.totalPoints, group?.basePoints ?? group?.totalPoints, group?.enhancementPoints);
}

function formatAttachedGroupPoints(group, groupEntries) {
  const bodyguard = groupEntries.find(item => item.instanceId === group?.bodyguard?.instanceId) || groupEntries[0];
  if (bodyguard?.entry.split) {
    const leaders = groupEntries.filter(r => r !== bodyguard).reduce((sum, r) => sum + entryDisplayPoints(r), 0);
    return "Included in Squad " + bodyguard.entry.split.label + (leaders ? " + " + leaders + " pts leaders" : "");
  }
  return `${Number(group?.totalPoints || 0)} pts (${formatAttachedMemberPoints(bodyguard)})`;
}

function formatAttachedMemberPoints(rosterEntry) {
  const base = entryPoints(rosterEntry);
  const enhancement = entryEnhancementPoints(rosterEntry);
  return enhancement ? `${base}+${enhancement}` : `${base}`;
}

function formatSheetMemberPoints(member) {
  return formatPointsBreakdown(
    member?.totalPoints ?? member?.points,
    member?.points,
    member?.enhancementPoints
  );
}

function formatSheetTotalPoints(sheet) {
  return formatPointsBreakdown(sheet?.totalPoints, sheet?.basePoints ?? sheet?.totalPoints, sheet?.enhancementPoints);
}

function rosterCopyContexts() {
  return cachedRosterCalculation("rosterCopyContexts", rosterCopyContextsUncached);
}

function rosterCopyContextsUncached() {
  const seen = new Map();
  const contexts = new Map();
  const allModelsHaveImperiumKeyword = roster.length > 0 && roster.every(item =>
    (item.unitPackage?.definition?.keywords || []).some(keyword => String(keyword).toLowerCase() === "imperium")
  );
  for (const item of roster) {
    const key = item.unitPackage?.selectionKey || item.unitPackage?.definition?.selectionKey || item.unitPackage?.definition?.id;
    const previousCopies = seen.get(key) || 0;
    seen.set(key, previousCopies + 1);
    contexts.set(item.instanceId, {
      rosterCopyIndex: previousCopies + 1,
      previousCopies,
      rosterCopyCount: seen.get(key),
      mfmContext: allModelsHaveImperiumKeyword
        ? "Every model has the Imperium keyword"
        : "Imperial Agents army"
    });
  }
  return contexts;
}

function entryWithPricingContext(rosterEntry, contexts = rosterCopyContexts()) {
  const copyContext = contexts.get(rosterEntry.instanceId) || {};
  return {
    ...rosterEntry.entry,
    context: {
      ...(rosterEntry.entry.context || {}),
      ...copyContext
    }
  };
}

function entryPricing(rosterEntry, contexts = rosterCopyContexts()) {
  return engine.calculateEntryPoints(
    rosterEntry.unitPackage.definition,
    entryWithPricingContext(rosterEntry, contexts)
  );
}

function rosterWithPoints() {
  return cachedRosterCalculation("rosterWithPoints", rosterWithPointsUncached);
}

function rosterWithPointsUncached() {
  const contexts = rosterCopyContexts();
  return roster.map(item => ({ ...item, points: entryPricing(item, contexts).points }));
}

function getTotalPoints() {
  return cachedRosterCalculation("getTotalPoints", getTotalPointsUncached);
}

function getTotalPointsUncached() {
  const unitPoints = rosterWithPoints().reduce((sum, entry) => {
    const temporary = crusadeEditorId && window.ArcadienCrusades?.unitRecord(crusadeEditorId, entry.instanceId)?.fabledHunter;
    return sum + (temporary ? 0 : entry.points);
  }, 0);
  const optionPoints = currentArmyDefinition()
    ? armyEngine.calculateArmyOptionPoints(currentArmyDefinition(), armyState)
    : 0;
  return unitPoints + optionPoints;
}

function renderTotal() {
  pointsTotal.textContent = getTotalPoints();
}

function validateRoster() {
  const total = getTotalPoints();
  const limit = Number(pointsLimitInput.value || 0);
  const messages = [...splitSquadWarnings(), ...rosterRecoveryWarnings]
    .filter(item => item.code !== "SAVED_SELECTION_UNRESOLVED" || !item.affectedInstanceIds?.length || item.affectedInstanceIds.some(id => roster.some(entry => entry.instanceId === id)))
    .map(item => ({ ok: false, code: item.code, text: item.message || item.text }));

  if (crusadeEditorId && total > limit) messages.push({ ok: false, code: "CRUSADE_SUPPLY_EXCEEDED", text: `Supply limit exceeded by ${total - limit} points.` });
  if (currentArmyDefinition() && !crusadeEditorId) {
    const legalityRoster = rosterWithPoints();
    const result = armyEngine.validateRosterLegality(currentArmyDefinition(), armyState, legalityRoster, { totalPoints: total, pointsLimit: limit });
    for (const item of result.warnings) {
      messages.push({ ok: false, code: item.code, text: item.message });
    }
  }

  for (const rosterEntry of roster) {
    for (const error of entryLoadoutErrors(rosterEntry)) {
      const detail = error.message || `${error.name}: ${error.actual}/${error.limit} ${error.type}`;
      messages.push({
        ok: false,
        code: `loadout:${rosterEntry.instanceId}:${error.constraintId || error.nodeId}`,
        text: `${configuredRosterUnitName(rosterEntry)} — ${detail}`
      });
    }
  }

  if (!roster.length) messages.push({ ok: true, text: "Roster is empty." });

  return messages;
}

function currentRosterDocument() {
  return withRosterCalculationCache(currentRosterDocumentUncached);
}

function currentRosterDocumentUncached() {
  return rosterDocument.createRosterDocument({
    name: rosterNameInput.value.trim() || null,
    engineData,
    faction: currentFaction,
    subfaction: currentSubfaction,
    pointsLimit: Number(pointsLimitInput.value || 0),
    totalPoints: getTotalPoints(),
    armyDefinition: currentArmyDefinition(),
    armyState,
    rosterEntries: roster,
    groupedPresentation: rosterPresentation(),
    rosterDisplay: currentRosterDisplayDocument(),
    validationWarnings: validateRoster().filter(item => !item.ok),
    services: {
      entryPoints,
      configuredProfiles: configuredProfilesForRosterDocument,
      configuredModels: engine.getConfiguredModels,
      configuredUnitName: engine.getConfiguredUnitName,
      unitSizeState: engine.getUnitSizeState,
      effectiveKeywords: item => armyEngine.effectiveKeywordsForEntry(item, armyState, currentArmyDefinition()),
      selectedDetachment: armyEngine.selectedDetachment,
      selectedDetachments: armyEngine.selectedDetachments
    }
  });
}

function openSavedRosterPlayMode(id) {
  const save = savedRosterLibrary().find(item => item.id === id);
  if (!save) return alert("That saved list could not be found.");
  window.ArcadienPlayMode?.open?.(save.id, save.document);
}

function openCurrentRosterPlayMode() {
  if (!preserveCurrentRosterBeforeLeaving()) return;
  const save = savedRosterLibrary().find(item => item.id === currentRosterSaveId);
  if (!save) return alert("Save this list before starting Play Mode.");
  window.ArcadienPlayMode?.open?.(save.id, save.document);
}

function savedRosterLibrary() {
  if (window.ArcadienRosterStorage) {
    try {
      const saves = window.ArcadienRosterStorage.current();
      if (!Array.isArray(saves) || saves.some(record => !validRosterSaveRecord(record))) {
        throw new Error("The saved-roster library has an invalid structure.");
      }
      rosterStorageReadFailed = false;
      return saves;
    } catch (error) {
      rosterStorageReadFailed = true;
      rosterStorageWarning = `Saved rosters could not be read and were left untouched: ${error.message}`;
      return [];
    }
  }
  try {
    const raw = localStorage.getItem("engineRosterSaves");
    if (!raw) {
      rosterStorageReadFailed = false;
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some(record => !validRosterSaveRecord(record))) {
      throw new Error("The saved-roster library has an invalid structure.");
    }
    rosterStorageReadFailed = false;
    rosterStorageWarning = null;
    return parsed;
  } catch (error) {
    rosterStorageReadFailed = true;
    rosterStorageWarning = `Saved rosters could not be read and were left untouched: ${error.message}`;
    return [];
  }
}

function saveRosterLibrary(saves) {
  if (rosterStorageReadFailed) {
    throw new Error("The existing saved-roster library could not be read, so it was not overwritten. Export this roster and recover the library before saving.");
  }
  if (!Array.isArray(saves) || saves.some(record => !validRosterSaveRecord(record))) {
    throw new Error("The roster library is invalid and was not saved.");
  }
  if (window.ArcadienRosterStorage) {
    return window.ArcadienRosterStorage.save(saves).then(() => {
      rosterStorageWarning = null;
    });
  }
  const serialized = JSON.stringify(saves);
  try {
    localStorage.setItem("engineRosterSaves", serialized);
    if (localStorage.getItem("engineRosterSaves") !== serialized) throw new Error("storage did not retain the saved data");
  } catch (error) {
    throw new Error(`This device could not save the roster library (${error.message}). Export JSON before leaving this page.`);
  }
  rosterStorageWarning = null;
  try {
    localStorage.removeItem("engineRoster");
  } catch {
    rosterStorageWarning = "The roster library was saved, but an obsolete legacy copy could not be removed.";
  }
  return Promise.resolve();
}

function validRosterSaveRecord(record) {
  return Boolean(record)
    && typeof record === "object"
    && typeof record.id === "string"
    && record.id.length > 0
    && record.id.length <= 240
    && record.document
    && typeof record.document === "object"
    && !Array.isArray(record.document);
}

function newRosterSaveId() {
  if (typeof crypto?.randomUUID === "function") return `roster-${crypto.randomUUID()}`;
  return `roster-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizedRosterName(record) {
  return String(record?.document?.name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function savedRosterEditedIso(record) {
  const value = record?.lastEditedAt || record?.savedAt || "";
  return Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : "";
}

function savedRosterEditedTime(record) {
  const iso = savedRosterEditedIso(record);
  return iso ? Date.parse(iso) : 0;
}

function formatSavedRosterEditedAgo(record) {
  const iso = savedRosterEditedIso(record);
  if (!iso) return "at an unknown time";
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (elapsedSeconds < 45) return "just now";
  const intervals = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60]
  ];
  for (const [label, seconds] of intervals) {
    const count = Math.floor(elapsedSeconds / seconds);
    if (count > 0) return `${count} ${label}${count === 1 ? "" : "s"} ago`;
  }
  return "just now";
}

function sortedSavedRosterLibrary(saves = savedRosterLibrary(), mode = "edited-desc") {
  return [...saves].sort((left, right) => {
    const editedFallback = savedRosterEditedTime(right) - savedRosterEditedTime(left)
      || normalizedRosterName(left).localeCompare(normalizedRosterName(right));
    if (mode === "name-asc") return normalizedRosterName(left).localeCompare(normalizedRosterName(right)) || editedFallback;
    if (mode === "points-desc") return Number(right.document?.totalPoints || 0) - Number(left.document?.totalPoints || 0) || editedFallback;
    if (mode === "points-asc") return Number(left.document?.totalPoints || 0) - Number(right.document?.totalPoints || 0) || editedFallback;
    return editedFallback;
  });
}

function savedRosterFaction(record) {
  const sourceId = record?.document?.subfaction || record?.document?.faction || "";
  const faction = factionRecords().find(item => item.id === sourceId || (item.modes || []).some(mode => mode.id === sourceId));
  const mode = (faction?.modes || []).find(item => item.id === sourceId);
  return {
    id: sourceId || faction?.id || "unknown",
    label: sourceId === faction?.id ? faction.label : mode?.label || faction?.label || factionLabelFor(sourceId) || "Unknown faction",
    allegiance: faction?.allegiance || sourceId.split(" - ")[0] || "Unknown",
    icon: SAVED_ROSTER_FACTION_ICONS[sourceId] || SAVED_ROSTER_FACTION_ICONS[faction?.id] || "unknown.svg"
  };
}

function savedRosterMetadata(document, faction) {
  const detachment = (document.detachments || []).map(item => item.name).join(" + ") || document.detachment?.name || "No detachment";
  const points = `${document.totalPoints || 0}/${document.pointsLimit || 0} pts`;
  return `${faction.label} · ${detachment} · ${points}`;
}

function savedRosterFactionOptions(saves) {
  const factions = new Map();
  for (const save of saves) {
    const faction = savedRosterFaction(save);
    factions.set(faction.id, faction);
  }
  return [...factions.values()].sort((left, right) => left.label.localeCompare(right.label));
}

function savedEntriesFromDocument(document) {
  if (Array.isArray(document?.rosterEntries)) return document.rosterEntries;
  if (Array.isArray(document?.units)) return document.units;
  if (Array.isArray(document?.roster)) return document.roster;
  return [];
}

function validateImportedRosterDocument(document, index) {
  const label = `Roster ${index + 1}`;
  if (!document || typeof document !== "object" || Array.isArray(document)) throw new Error(`${label} is not a roster object.`);
  if (document.kind && document.kind !== "roster-engine.savedRoster") throw new Error(`${label} has an unsupported document kind.`);
  if (document.schemaVersion != null && (!Number.isInteger(Number(document.schemaVersion)) || Number(document.schemaVersion) < 1 || Number(document.schemaVersion) > 2)) {
    throw new Error(`${label} uses a newer unsupported schema version.`);
  }
  if (typeof document.faction !== "string" || !document.faction.trim()) throw new Error(`${label} has no faction.`);
  const factionRecord = factionRecords().find(item => item.id === document.faction || (item.modes || []).some(mode => mode.id === document.faction));
  if (!factionRecord) throw new Error(`${label} uses an unavailable faction (${document.faction}).`);
  if (!document.armyState || typeof document.armyState !== "object" || Array.isArray(document.armyState)) throw new Error(`${label} has no valid army configuration.`);
  if (document.name != null && (typeof document.name !== "string" || document.name.length > 240)) throw new Error(`${label} has an invalid or overly long name.`);
  if (document.pointsLimit != null) {
    const limit = Number(document.pointsLimit);
    if (!Number.isFinite(limit) || limit <= 0 || limit > 100000) throw new Error(`${label} has an invalid points limit.`);
  }
  const entries = savedEntriesFromDocument(document);
  if (entries.length > MAX_ROSTER_ENTRIES_PER_IMPORT) throw new Error(`${label} contains too many roster entries.`);
  if (entries.some(entry => !entry || typeof entry !== "object" || Array.isArray(entry))) throw new Error(`${label} contains an invalid roster entry.`);
  return factionRecord;
}


let rosterMigrationReady = false;
let receivingRosterMigration = false;
function canMoveToNewApp() {
  try { return Boolean(window.AndroidMigration?.isLegacyApp()); } catch { return false; }
}
async function moveRostersToNewApp() {
  const button = document.getElementById("startMoveToNewApp");
  if (button) button.disabled = true;
  try {
    if (autosaveCurrentRoster({reportFailure:true}) === false) throw Error("The current list could not be saved. Nothing was transferred.");
    await window.ArcadienRosterStorage?.flush();
    const rosters = savedRosterLibrary();
    if (rosterStorageReadFailed) throw Error("Saved rosters could not be read. Nothing was transferred.");
    const games = await window.ArcadienPlayMode.exportMigrationHistory();
    const payload = window.ArcadienRosterMigration.createPayload(rosters, games);
    window.AndroidMigration.moveRosters(payload);
  } catch (error) { alert("Could not move lists and history: " + error.message); }
  finally { if (button) button.disabled = false; }
}
async function receiveRosterMigration() {
  if (!rosterMigrationReady || receivingRosterMigration || !window.AndroidMigration) return;
  const length = Number(window.AndroidMigration.incomingLength());
  if (!length) return;
  receivingRosterMigration = true;
  try {
    if (!Number.isInteger(length) || length < 0 || length > window.ArcadienRosterMigration.MAX_BYTES) throw Error("Invalid transfer size.");
    const chunks = [];
    for (let offset = 0; offset < length; offset += 65536) chunks.push(window.AndroidMigration.incomingChunk(offset));
    const transfer = window.ArcadienRosterMigration.readTransfer(chunks.join(""));
    const records = importedRosterRecords(transfer.rosters);
    for (let index = 0; index < records.length; index++) await validateImportedRosterHydration(records[index], index);
    const games = transfer.games.length ? await window.ArcadienPlayMode.validateMigrationHistory(transfer.games) : [];
    if (!confirm("Move " + records.length + " saved roster(s) and " + games.length + " completed game(s) into this app? Existing lists and history will be kept, and the old app will keep its originals.")) return;
    if (autosaveCurrentRoster({reportFailure:true}) === false) throw Error("The current list could not be saved. Nothing was transferred.");
    await window.ArcadienRosterStorage?.flush();
    const existing = savedRosterLibrary();
    if (rosterStorageReadFailed) throw Error("Existing lists could not be read, so nothing was imported.");
    const result = window.ArcadienRosterMigration.merge(existing, records);
    const history = games.length ? await window.ArcadienPlayMode.prepareMigrationImport(games, result.idMap) : {games:[],added:0,skipped:0};
    const restoreHistory = games.length ? window.ArcadienPlayMode.saveMigrationHistory(history.games) : null;
    try {
      if (records.length) await saveRosterLibrary(result.rosters);
    } catch (error) {
      try { restoreHistory?.(); }
      catch { throw Error("The list save failed and game history could not be restored. Some games may already be copied; retrying will skip duplicates. " + error.message); }
      throw error;
    }
    appMode = "library"; libraryTab = records.length ? "lists" : "games"; render();
    alert("Moved " + result.added + " roster(s) and " + history.added + " completed game(s). " + result.skipped + " roster(s) and " + history.skipped + " game(s) already present or previously deleted here were skipped. Your old app's originals are unchanged.");
  } catch (error) { alert("Transfer failed: " + error.message + " Your old app still has its lists and game history; you can try again."); }
  finally { window.AndroidMigration.clearIncoming(); receivingRosterMigration = false; }
}

function normalizeImportedRosterRecord(input, index) {
  const document = input?.document || input;
  validateImportedRosterDocument(document, index);
  const id = input?.document ? input.id : null;
  if (id != null && (typeof id !== "string" || !id || id.length > 240)) throw new Error(`Roster ${index + 1} has an invalid saved-record ID.`);
  if (input?.savedAt != null && !Number.isFinite(Date.parse(input.savedAt))) throw new Error(`Roster ${index + 1} has an invalid save timestamp.`);
  if (input?.lastEditedAt != null && !Number.isFinite(Date.parse(input.lastEditedAt))) throw new Error(`Roster ${index + 1} has an invalid last-edited timestamp.`);
  const lastEditedAt = input?.lastEditedAt || input?.savedAt || new Date().toISOString();
  return {
    id: id || newRosterSaveId(),
    savedAt: input?.savedAt || lastEditedAt,
    lastEditedAt,
    document: structuredClone(document)
  };
}

function importedRosterRecords(input) {
  const source = Array.isArray(input)
    ? input
    : Array.isArray(input?.engineRosterSaves)
      ? input.engineRosterSaves
      : Array.isArray(input?.saves)
        ? input.saves
        : [input];
  if (source.length > MAX_IMPORT_RECORDS) throw new Error(`The import contains more than ${MAX_IMPORT_RECORDS} rosters.`);
  const records = source.map(normalizeImportedRosterRecord);
  const ids = new Set();
  for (const record of records) {
    if (ids.has(record.id)) throw new Error(`The import contains the saved-record ID ${record.id} more than once.`);
    ids.add(record.id);
  }
  return records;
}

async function normalizeImportedJsonPayload(input) {
  if (!newRecruitImport?.isNewRecruitRoster(input)) return input;
  const identity = newRecruitImport.identifyFaction(input, factionRecords());
  const ownSources = [...new Set([
    identity.faction,
    identity.subfaction,
    ...nativeLibraryFactionsFor(identity.faction)
  ].filter(Boolean))];
  const allies = ownSources.flatMap(source => engineData.allies?.[source] || []);
  const dataSources = [...new Set([
    ...ownSources,
    ...allies.map(ally => ally.sourceFaction)
  ].filter(Boolean))];
  await Promise.all(dataSources.map(loadFactionData));

  const unitPackages = [];
  const seenKeys = new Set();
  for (const source of dataSources) {
    for (const unit of engineData.factions?.[source] || []) {
      const unitKey = unit.selectionKey || unit.id || `${source}:${unit.name}`;
      if (seenKeys.has(unitKey)) continue;
      seenKeys.add(unitKey);
      unitPackages.push(unit);
    }
  }

  const armyDefinition = engineData.armies?.[identity.subfaction]
    || engineData.armies?.[identity.faction]
    || null;
  return newRecruitImport.convertRoster(input, {
    identity,
    unitPackages,
    armyDefinition,
    engine,
    armyEngine
  });
}

async function mergeRosterSaves(records) {
  const saves = savedRosterLibrary();
  for (const record of records) {
    const existingIndex = saves.findIndex(save => save.id === record.id);
    if (existingIndex >= 0) saves[existingIndex] = record;
    else saves.push(record);
  }
  await saveRosterLibrary(saves);
  renderRosterSaveBrowser();
}

async function validateImportedRosterHydration(record, index) {
  const factionRecord = validateImportedRosterDocument(record.document, index);
  const faction = factionRecord.id;
  const subfaction = record.document.subfaction
    || ((factionRecord.modes || []).some(mode => mode.id === record.document.faction) ? record.document.faction : factionRecord.defaultMode)
    || faction;
  const ownSources = [...new Set([faction, subfaction, ...nativeLibraryFactionsFor(faction)].filter(Boolean))];
  const allies = ownSources.flatMap(source => engineData.allies?.[source] || []);
  const dataSources = [...new Set([...ownSources, ...allies.map(ally => ally.sourceFaction)].filter(Boolean))];
  await Promise.all(dataSources.map(loadFactionData));
  const unitPackages = [];
  const seenKeys = new Set();
  for (const source of dataSources) {
    for (const unit of engineData.factions?.[source] || []) {
      const key = unit.selectionKey || unit.id || `${source}:${unit.name}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      unitPackages.push(unit);
    }
  }
  const armyDefinition = engineData.armies?.[subfaction] || engineData.armies?.[faction] || null;
  if (!armyDefinition) throw new Error(`Roster ${index + 1} has no available army definition.`);
  const loaded = rosterDocument.hydrateRosterDocument(record.document, {
    unitPackages,
    createArmyState: () => armyEngine.createArmyState(armyDefinition),
    createDefaultRosterEntry: engine.createDefaultRosterEntry,
    pruneArmyStateForRoster: armyEngine.pruneArmyStateForRoster,
    normalizeRosterEntry: engine.normalizeRosterEntry,
    setUnitSize: engine.setUnitSize,
    unitSizeState: engine.getUnitSizeState
  });
  if (savedEntriesFromDocument(record.document).length && !loaded.roster.length) {
    throw new Error(`Roster ${index + 1} contains no units recognized by the installed rules data.`);
  }
  return loaded;
}

async function validateSyncedRosterLibrary(records) {
  if (!Array.isArray(records)) throw new Error("OneDrive returned an invalid roster library.");
  if (records.length > MAX_IMPORT_RECORDS) throw new Error(`OneDrive returned more than ${MAX_IMPORT_RECORDS} rosters.`);
  const ids = new Set();
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (!validRosterSaveRecord(record)) throw new Error(`Synced roster ${index + 1} has an invalid saved-record structure.`);
    if (!Number.isFinite(Date.parse(record.savedAt || ""))) throw new Error(`Synced roster ${index + 1} has an invalid save timestamp.`);
    if (record.lastEditedAt != null && !Number.isFinite(Date.parse(record.lastEditedAt))) throw new Error(`Synced roster ${index + 1} has an invalid last-edited timestamp.`);
    if (ids.has(record.id)) throw new Error(`OneDrive returned the saved-record ID ${record.id} more than once.`);
    ids.add(record.id);
    let serialized;
    try {
      serialized = JSON.stringify(record);
    } catch {
      throw new Error(`Synced roster ${index + 1} cannot be serialized safely.`);
    }
    if (new TextEncoder().encode(serialized).byteLength > MAX_IMPORT_BYTES) throw new Error(`Synced roster ${index + 1} is larger than the 10 MB safety limit.`);
    const entries = savedEntriesFromDocument(record.document);
    if (entries.length > MAX_ROSTER_ENTRIES_PER_IMPORT) throw new Error(`Synced roster ${index + 1} contains too many roster entries.`);
    if (entries.some(entry => !entry || typeof entry !== "object" || Array.isArray(entry))) {
      throw new Error(`Synced roster ${index + 1} contains an invalid roster entry.`);
    }
  }
  return records;
}

function rosterSaveLabel(document) {
  const name = document.name || "Unnamed roster";
  const detachment = (document.detachments || []).map(item => item.name).join(" + ") || document.detachment?.name || "No detachment";
  const points = `${document.totalPoints || 0}/${document.pointsLimit || 0} pts`;
  return `${name} - ${detachment} - ${points}`;
}

function renderRosterSaveBrowser() {
  if (!rosterSavesSelect) return;
  const saves = sortedSavedRosterLibrary();
  rosterSavesSelect.innerHTML = saves.length
    ? `<option value="">Saved rosters...</option>` + saves.map(save => `<option value="${escapeHtml(save.id)}">${escapeHtml(rosterSaveLabel(save.document))}</option>`).join("")
    : `<option value="">No saved rosters</option>`;
  if (currentRosterSaveId && saves.some(save => save.id === currentRosterSaveId)) {
    rosterSavesSelect.value = currentRosterSaveId;
  } else {
    rosterSavesSelect.value = "";
  }
}

function renderValidation() {
  const validation = document.getElementById("validation");
  if (!validation) return;
  const results = validateRoster();
  const warningCount = results.filter(item => !item.ok).length;
  validation.innerHTML = warningCount
    ? `<div class="warningSummary">⚠ ${warningCount} warning${warningCount === 1 ? "" : "s"}. You can keep editing and save this roster.</div>` + results
      .map(result => `<div class="${result.ok ? "valid" : "warning"}">${result.ok ? "✓" : "⚠"} ${escapeHtml(result.text)}</div>`).join("")
    : results.map(result => `<div class="valid">✓ ${escapeHtml(result.text)}</div>`).join("") || `<div class="valid">✓ Roster is legal.</div>`;
}

let rosterDuplicationInFlight = false;

async function duplicateRoster() {
  if (rosterDuplicationInFlight || appMode !== "builder" || !armyState) return;
  rosterDuplicationInFlight = true;
  const buttons = [document.getElementById("duplicateRoster"), document.getElementById("mobileDuplicateRoster")];
  buttons.forEach(button => { if (button) button.disabled = true; });
  window.clearTimeout(rosterAutosaveTimer);
  rosterAutosaveTimer = null;
  try {
    // Snapshot current edits, and persist the original and copy together before switching.
    const original = structuredClone(currentRosterDocument());
    const saves = structuredClone(savedRosterLibrary());
    const activeIndex = saves.findIndex(save => save.id === currentRosterSaveId);
    const now = new Date().toISOString();
    const originalId = activeIndex >= 0 ? saves[activeIndex].id : newRosterSaveId();
    const source = { id: originalId, savedAt: activeIndex >= 0 ? saves[activeIndex].savedAt : now, lastEditedAt: now, document: original };
    if (activeIndex >= 0) saves[activeIndex] = source;
    else saves.push(source);
    const copy = structuredClone(original);
    const baseName = original.name || "Unnamed list";
    let number = 1;
    do {
      copy.name = baseName + (number === 1 ? " (Copy)" : " (Copy " + number + ")");
      number += 1;
    } while (saves.some(save => normalizedRosterName(save) === normalizedRosterName({ document: copy })));
    const id = newRosterSaveId();
    saves.push({ id, savedAt: now, lastEditedAt: now, document: copy });
    await saveRosterLibrary(saves);
    currentRosterSaveId = id;
    await loadRosterDocument(copy);
    showTransientMessage('✓ Created “' + copy.name + '”. You are editing the copy.');
  } catch (error) {
    alert('Could not duplicate this list: ' + error.message);
    scheduleRosterAutosave();
  } finally {
    rosterDuplicationInFlight = false;
    buttons.forEach(button => { if (button) button.disabled = false; });
  }
}

async function saveRoster() {
  if (crusadeEditorId) {
    try { await saveCrusadeEditor(); showSaveButtonSuccess(); showTransientMessage("✓ Order of Battle saved."); }
    catch (error) { alert(`Order of Battle save failed: ${error.message}`); }
    return;
  }
  const document = currentRosterDocument();
  document.name = document.name || `${currentSubfaction || currentFaction} roster`;
  const saves = savedRosterLibrary();
  const active = saves.find(save => save.id === currentRosterSaveId);
  const id = active?.id || newRosterSaveId();
  const nameCollision = saves.find(save => save.id !== id && normalizedRosterName(save) === normalizedRosterName({ document }));
  if (nameCollision && !confirm(`Another saved roster is already named “${document.name}”. Save this as a separate roster with the same name?`)) return;
  const lastEditedAt = new Date().toISOString();
  const record = { id, savedAt: lastEditedAt, lastEditedAt, document };
  const existingIndex = saves.findIndex(save => save.id === id);
  if (existingIndex >= 0) saves[existingIndex] = record;
  else saves.push(record);
  try {
    await saveRosterLibrary(saves);
  } catch (error) {
    alert(`Save failed: ${error.message}`);
    return;
  }
  currentRosterSaveId = id;
  rosterNameInput.value = document.name;
  markRosterClean();
  renderRosterSaveBrowser();
  showSaveButtonSuccess();
  showTransientMessage(`✓ Saved “${document.name}” on this device.`);
}

async function loadRoster() {
  if (!preserveCurrentRosterBeforeLeaving()) return;
  const saves = savedRosterLibrary();
  const selected = saves.find(save => save.id === (rosterSavesSelect.value || currentRosterSaveId));
  let raw = selected ? JSON.stringify(selected.document) : null;
  if (!raw) {
    try {
      raw = localStorage.getItem("engineRoster");
    } catch (error) {
      alert(`Saved roster could not be read: ${error.message}`);
      return;
    }
  }
  if (!raw) {
    alert("No saved roster.");
    return;
  }

  let save;
  try {
    save = JSON.parse(raw);
  } catch (error) {
    alert(`Saved roster is damaged and was left untouched: ${error.message}`);
    return;
  }
  if (selected) currentRosterSaveId = selected.id;
  await loadRosterDocument(save);
}

async function loadRosterById(id) {
  if (id !== currentRosterSaveId && !preserveCurrentRosterBeforeLeaving()) {
    renderRosterSaveBrowser();
    return;
  }
  const selected = savedRosterLibrary().find(save => save.id === id);
  if (!selected) {
    alert("Saved roster not found.");
    render();
    return;
  }
  currentRosterSaveId = selected.id;
  await loadRosterDocument(selected.document);
}

async function loadRosterDocument(save, options = {}) {
  configurationPanelActive = false;
  resetConfigurationDisclosures();
  appMode = "loading";
  armyState = null;
  roster = [];
  rosterRecoveryWarnings = [];
  const savedRecord = (engineData.factionNavigation || []).flatMap(group => group.factions)
    .find(item => item.id === save.faction || (item.modes || []).some(mode => mode.id === save.faction));
  currentFaction = savedRecord?.id || save.faction;
  currentSubfaction = save.subfaction || ((savedRecord?.modes || []).some(mode => mode.id === save.faction) ? save.faction : savedRecord?.defaultMode) || currentFaction;
  factionSelect.value = currentFaction;
  renderSubfactionControl();
  await loadSelectedFactionData();
  rosterNameInput.value = save.name || "";
  rosterDisplay = normalizeRosterDisplay(save.rosterDisplay);
  const hydrationArmyState = {
    ...armyEngine.createArmyState(currentArmyDefinition()),
    ...(save.armyState || {})
  };
  const loaded = rosterDocument.hydrateRosterDocument(save, {
    unitPackages: factionUnits(hydrationArmyState),
    createArmyState: () => armyEngine.createArmyState(currentArmyDefinition()),
    createDefaultRosterEntry: engine.createDefaultRosterEntry,
    normalizeArmyState: state => armyEngine.normalizeArmyStateForDefinition(currentArmyDefinition(), state),
    pruneArmyStateForRoster: armyEngine.pruneArmyStateForRoster,
    normalizeRosterEntry: engine.normalizeRosterEntry,
    setUnitSize: engine.setUnitSize,
    unitSizeState: engine.getUnitSizeState
  });
  pointsLimitInput.value = loaded.pointsLimit || 1000;
  armyState = loaded.armyState;
  roster = loaded.roster;
  rosterRecoveryWarnings = loaded.warnings;

  selectedInstanceId = roster[0]?.instanceId || null;
  selectedPanel = selectedInstanceId ? "unit" : "configuration";
  appMode = "builder";
  markRosterClean();
  render();
  if (loaded.warnings.length && options.showWarnings !== false) {
    showTransientMessage(`Loaded with ${loaded.warnings.length} warning${loaded.warnings.length === 1 ? "" : "s"} to review. See roster warnings for details.`);
  }
  restoreTypingFocus(unitSearch);
  return loaded;
}

async function shareContextForIdentity(faction, subfaction = faction) {
  const sources = rosterShareCode.requiredSourceFactions(engineData, faction, subfaction);
  await Promise.all(sources.map(loadFactionData));
  return rosterShareCode.contextForRoster(engineData, faction, subfaction);
}

async function copyCurrentRosterShareCode() {
  setExportMenuOpen(false);
  try {
    const document = currentRosterDocument();
    const context = await shareContextForIdentity(document.faction, document.subfaction);
    const code = rosterShareCode.encodeRoster(document, context);
    if (await copyTextToClipboard(code)) {
      showTransientMessage(`Copied ${code.length}-character roster share code.`);
    } else {
      window.prompt("Copy this roster share code:", code);
    }
  } catch (error) {
    alert(`Share code failed: ${error.message}`);
  }
}

async function openCurrentRosterQr() {
  setExportMenuOpen(false);
  closeDiscordExportModal();
  try {
    await openRosterQr(currentRosterDocument());
  } catch (error) {
    alert(`QR share failed: ${error.message}`);
  }
}

async function openRosterQr(document) {
  const context = await shareContextForIdentity(document.faction, document.subfaction);
  const code = rosterShareCode.encodeRoster(document, context);
  currentQrImportUrl = rosterQr.buildImportUrl(code);
  currentQrRosterName = document.name || "Unnamed roster";
  qrShareRosterName.textContent = currentQrRosterName;
  qrShareImage.innerHTML = rosterQr.createQrSvg(currentQrImportUrl, { errorCorrection: "M", cellSize: 5, margin: 4 });
  qrShareModal.hidden = false;
}

function closeCurrentRosterQr() {
  qrShareModal.hidden = true;
  qrShareImage.innerHTML = "";
  currentQrImportUrl = "";
  currentQrRosterName = "";
}

async function sendCurrentRosterQr() {
  if (!currentQrImportUrl) return;
  const rosterName = currentQrRosterName || "Unnamed roster";
  const text = `Open “${rosterName}” in Arcadien Army Assembler:\n${currentQrImportUrl}`;
  try {
    if (window.AndroidFiles?.shareText) {
      window.AndroidFiles.shareText(`Arcadien roster: ${rosterName}`, text);
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: `Arcadien roster: ${rosterName}`, text });
      return;
    }
    if (await copyTextToClipboard(currentQrImportUrl)) {
      showTransientMessage("Roster link copied. Paste it into any messaging app.");
      return;
    }
    window.prompt("Copy this roster link:", currentQrImportUrl);
  } catch (error) {
    if (error?.name !== "AbortError") showTransientMessage(`Could not send automatically: ${error.message}`);
  }
}

function openRosterShareCodeModal() {
  shareCodeInput.value = "";
  shareCodeModal.hidden = false;
  requestAnimationFrame(() => shareCodeInput.focus());
}

function closeRosterShareCodeModal() {
  shareCodeModal.hidden = true;
}

function submitRosterShareCode() {
  const code = shareCodeInput.value;
  closeRosterShareCodeModal();
  void importRosterShareCode(code);
}

async function importRosterShareCode(code) {
  if (!String(code || "").trim()) return;
  try {
    const imported = await decodeRosterShareCode(code);
    if (!await commitImportedRoster(imported)) return;
    showTransientMessage(`Imported “${imported.name}” from a share code.`);
  } catch (error) {
    alert(`Share code import failed: ${error.message}`);
  }
}

async function decodeRosterShareCode(code) {
  const identity = rosterShareCode.inspectRosterIdentity(code, { factionIds: rosterShareCode.playableFactionIds(engineData) });
  const context = await shareContextForIdentity(identity.faction, identity.subfaction);
  const imported = rosterShareCode.decodeRoster(code, context);
  await validateImportedRosterHydration({ document: imported }, 0);
  return imported;
}

async function commitImportedRoster(imported) {
  if (!preserveCurrentRosterBeforeLeaving()) return false;
  await loadRosterDocument(imported);
  const normalizedDocument = currentRosterDocument();
  const now = new Date().toISOString();
  const record = { id: newRosterSaveId(), savedAt: now, lastEditedAt: now, document: normalizedDocument };
  await mergeRosterSaves([record]);
  currentRosterSaveId = record.id;
  markRosterClean();
  render();
  return true;
}

async function receiveRosterImportUrl(importUrl) {
  try {
    const code = rosterQr.parseImportUrl(importUrl);
    const imported = await decodeRosterShareCode(code);
    pendingQrImport = imported;
    qrImportMessage.textContent = `Do you want to import “${imported.name || "Unnamed roster"}”?`;
    qrImportModal.hidden = false;
  } catch (error) {
    alert(`Roster link failed: ${error.message}`);
  }
}

function rejectPendingQrImport() {
  pendingQrImport = null;
  qrImportModal.hidden = true;
}

async function confirmPendingQrImport() {
  const imported = pendingQrImport;
  rejectPendingQrImport();
  if (!imported) return;
  try {
    if (!await commitImportedRoster(imported)) return;
    showTransientMessage(`Imported “${imported.name}” from a QR code.`);
  } catch (error) {
    alert(`QR roster import failed: ${error.message}`);
  }
}

function connectRosterImportLinks() {
  if (connectRosterImportLinks.connected) return;
  connectRosterImportLinks.connected = true;
  if (window.desktopRosterLinks?.onImportUrl) {
    window.desktopRosterLinks.onImportUrl(url => void receiveRosterImportUrl(url));
  }
  const testImport = new URLSearchParams(window.location.search).get("aaaImport");
  if (testImport) void receiveRosterImportUrl(testImport);
}

async function importRosterJsonFile(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  closeRosterShareCodeModal();

  try {
    if (Number(file.size || 0) > MAX_IMPORT_BYTES) throw new Error("The JSON file is larger than the 10 MB import limit.");
    const text = await file.text();
    if (text.length > MAX_IMPORT_BYTES) throw new Error("The JSON file is larger than the 10 MB import limit.");
    const parsed = await normalizeImportedJsonPayload(JSON.parse(text));
    const records = importedRosterRecords(parsed);
    if (!records.length) {
      alert("No roster records were found in that JSON file.");
      return;
    }
    const hydrated = [];
    for (let index = 0; index < records.length; index += 1) {
      hydrated.push(await validateImportedRosterHydration(records[index], index));
    }
    const existing = savedRosterLibrary();
    const replacements = records.filter(record => existing.some(save => save.id === record.id));
    if (replacements.length && !confirm(`This import contains ${replacements.length} roster${replacements.length === 1 ? "" : "s"} with the same internal ID as an existing save. Replace only those exact-ID saves?`)) return;
    const combined = [...existing, ...records];
    const importedIds = new Set(records.map(record => record.id));
    const nameCounts = new Map();
    for (const record of combined) {
      const name = normalizedRosterName(record);
      if (!name) continue;
      if (!nameCounts.has(name)) nameCounts.set(name, new Set());
      nameCounts.get(name).add(record.id);
    }
    const sameNameCount = [...nameCounts.values()].filter(ids => ids.size > 1 && [...ids].some(id => importedIds.has(id))).length;
    if (sameNameCount && !confirm(`This import creates ${sameNameCount} same-name roster group${sameNameCount === 1 ? "" : "s"}. Keep each as a separate saved roster?`)) return;
    if (!preserveCurrentRosterBeforeLeaving()) return;
    await mergeRosterSaves(records);
    currentRosterSaveId = records[0].id;
    const loaded = await loadRosterDocument(records[0].document, { showWarnings: false });
    const warningCount = hydrated.reduce((sum, item) => sum + item.warnings.length, 0)
      + records.reduce((sum, item) => sum + (item.document.importWarnings?.length || 0), 0);
    const warningText = warningCount
      ? ` Validated with ${warningCount} recoverable warning${warningCount === 1 ? "" : "s"}.`
      : "";
    showTransientMessage(`${records.length === 1 ? "Imported 1 roster." : `Imported ${records.length} rosters.`}${warningText}`);
    restoreTypingFocus(unitSearch);
  } catch (error) {
    alert(`Import failed: ${error.message}`);
  }
}

function restoreTypingFocus(element) {
  const target = element && typeof element.focus === "function" ? element : unitSearch;
  window.setTimeout(() => {
    if (!target || target.disabled || target.hidden) return;
    target.focus({ preventScroll: true });
  }, 0);
}

function showTransientMessage(message) {
  let element = document.getElementById("appTransientMessage");
  if (!element) {
    element = document.createElement("div");
    element.id = "appTransientMessage";
    element.className = "appTransientMessage";
    element.setAttribute("role", "status");
    document.body.appendChild(element);
  }
  element.textContent = message;
  element.hidden = false;
  window.clearTimeout(transientMessageTimer);
  transientMessageTimer = window.setTimeout(() => {
    element.hidden = true;
  }, 4500);
}

function deleteRoster() {
  const id = rosterSavesSelect.value || currentRosterSaveId;
  if (!id) return;
  requestDeleteRoster(id);
}

function requestDeleteRoster(id) {
  const savesBefore = savedRosterLibrary();
  const target = savesBefore.find(save => save.id === id);
  if (!target) return;
  pendingDeleteRosterId = id;
  deleteRosterMessage.textContent = `Delete "${target.document?.name || "Unnamed roster"}"? This cannot be undone.`;
  deleteRosterModal.hidden = false;
}

function closeDeleteRosterModal() {
  pendingDeleteRosterId = null;
  deleteRosterModal.hidden = true;
  deleteRosterMessage.textContent = "";
}

function backupPendingRosterDelete() {
  if (!pendingDeleteRosterId) return;
  const target = savedRosterLibrary().find(save => save.id === pendingDeleteRosterId);
  if (!target?.document) return;
  downloadFile(`${fileSafeRosterName(target.document)}-backup.json`, JSON.stringify(target.document, null, 2));
  showTransientMessage(`Downloaded a backup of “${target.document.name || "Unnamed roster"}”.`);
}

async function confirmPendingRosterDelete() {
  if (!pendingDeleteRosterId) return;
  const id = pendingDeleteRosterId;
  closeDeleteRosterModal();
  await deleteRosterById(id);
}

async function deleteRosterById(id) {
  const savesBefore = savedRosterLibrary();
  const target = savesBefore.find(save => save.id === id);
  if (!target) return;
  const saves = savesBefore.filter(save => save.id !== id);
  try {
    await saveRosterLibrary(saves);
  } catch (error) {
    alert(`Delete failed: ${error.message}`);
    return;
  }
  addRosterSyncTombstone(target);
  if (currentRosterSaveId === id) currentRosterSaveId = null;
  renderRosterSaveBrowser();
  if (appMode === "library") renderStartScreen();
}

function fileSafeRosterName(document) {
  const fallback = document.faction || currentFaction || "roster";
  const name = String(document.name || fallback)
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "");
  return name || "roster";
}

function openMobileShare() {
  if (mobileIncludeSheetReferences) mobileIncludeSheetReferences.checked = includeSheetReferences.checked;
  mobileShareModal.hidden = false;
}

function closeMobileShare() {
  mobileShareModal.hidden = true;
}

function openRosterExport(style = "wtc-compact", resetOptions = false) {
  if (discordListStyle) discordListStyle.value = style;
  if (resetOptions) {
    if (discordMultilineHeader) discordMultilineHeader.checked = true;
    if (discordHideSubunits) discordHideSubunits.checked = false;
    if (discordHideBullets) discordHideBullets.checked = false;
  }
  renderExportFormatButtons();
  openDiscordExportModal();
}

function renderExportFormatButtons() {
  if (!exportFormatButtons || !discordListStyle) return;
  const current = discordListStyle.value;
  exportFormatButtons.innerHTML = Array.from(discordListStyle.options).map(option => `
    <button type="button" class="${option.value === current ? "selected" : ""}" data-export-style="${escapeHtml(option.value)}">
      ${escapeHtml(option.textContent || option.value)}
    </button>
  `).join("");
  for (const button of exportFormatButtons.querySelectorAll("[data-export-style]")) {
    button.onclick = () => {
      discordListStyle.value = button.dataset.exportStyle || "wtc-compact";
      renderExportFormatButtons();
      renderDiscordExportPreview();
    };
  }
}

function discordExportControls() {
  return [
    discordListStyle,
    discordMultilineHeader,
    discordCombineIdentical,
    discordHideSubunits,
    discordHideBullets,
    discordHidePoints,
    discordUnitColor,
    discordPointsColor,
    ...document.querySelectorAll("input[name='discordColorMode']")
  ].filter(Boolean);
}

function selectedDiscordColorMode() {
  return document.querySelector("input[name='discordColorMode']:checked")?.value || "faction";
}

function discordExportOptions() {
  const style = discordListStyle?.value || "discord-extended";
  const directFormat = directExportFormatForStyle(style);
  if (directFormat) {
    return {
      format: directFormat,
      skippableWargear: compactorSkippableWargear
    };
  }
  if (style.startsWith("plain-")) {
    return {
      format: "DISCORD",
      compact: style === "plain-compact",
      ansi: false,
      multilineHeader: false,
      combineIdentical: false,
      hideSubunits: false,
      noBullets: false,
      hidePoints: false,
      colorMode: "none",
      skippableWargear: compactorSkippableWargear
    };
  }
  const colorMode = selectedDiscordColorMode();
  const customColorOptions = colorMode === "custom"
    ? {
        unitAnsiCode: Number(discordUnitColor?.value || 37),
        detailAnsiCode: 37,
        pointsAnsiCode: Number(discordPointsColor?.value || 33)
      }
    : {};
  return {
    format: "DISCORD",
    compact: style === "discord-simple" || style === "discord-compact" || style === "plain-compact",
    simple: style === "discord-simple",
    ansi: style.startsWith("discord-") && colorMode !== "none",
    multilineHeader: Boolean(discordMultilineHeader?.checked),
    combineIdentical: Boolean(discordCombineIdentical?.checked),
    hideSubunits: Boolean(discordHideSubunits?.checked),
    noBullets: Boolean(discordHideBullets?.checked),
    hidePoints: Boolean(discordHidePoints?.checked),
    colorMode,
    skippableWargear: compactorSkippableWargear,
    ...customColorOptions
  };
}

function discordExportSuffix() {
  const style = discordListStyle?.value || "discord-extended";
  const directFormat = directExportFormatForStyle(style);
  if (directFormat) return directFormat.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (style.startsWith("plain-")) return style;
  const parts = ["discord", style.replace(/^discord-/, "").replace(/^plain-/, "plain-")];
  if (discordCombineIdentical?.checked) parts.push("combined");
  if (discordHideSubunits?.checked) parts.push("flat");
  if (discordHidePoints?.checked) parts.push("no-points");
  return parts.join("-");
}

function directExportFormatForStyle(style) {
  const map = {
    wtc: "WTC",
    "wtc-compact": "WTC-Compact",
    gw: "GW",
    "gw-compact": "GW-Compact"
  };
  return map[style] || "";
}

function currentDiscordExportText() {
  const document = currentRosterDocument();
  return rosterDocument.exportRosterText(document, discordExportOptions());
}

function openDiscordExportModal() {
  if (!roster.length) {
    alert("Add at least one unit before exporting.");
    return;
  }
  discordExportModal.hidden = false;
  renderDiscordExportPreview();
}

function closeDiscordExportModal() {
  discordExportModal.hidden = true;
}

function renderDiscordExportPreview() {
  if (!discordExportModal || discordExportModal.hidden) return;
  renderExportFormatButtons();
  const style = discordListStyle?.value || "";
  const discordLike = style.startsWith("discord-");
  const downloadButton = document.getElementById("downloadDiscordExport");
  if (downloadButton) downloadButton.textContent = "Save .txt";
  for (const element of [
    discordMultilineHeader?.closest("label"),
    discordCombineIdentical?.closest("label"),
    discordHideSubunits?.closest("label"),
    discordHideBullets?.closest("label"),
    discordHidePoints?.closest("label"),
    document.querySelector(".discordColorOptions")
  ].filter(Boolean)) {
    element.hidden = !discordLike;
  }
  const colorControls = document.querySelector(".discordColorOptions");
  if (colorControls) colorControls.hidden = !discordLike;
  if (discordCustomColors) discordCustomColors.hidden = !discordLike || selectedDiscordColorMode() !== "custom";
  lastDiscordExportText = currentDiscordExportText();
  discordExportPreview.innerHTML = discordPreviewHtml(lastDiscordExportText);
}

function discordPreviewHtml(text) {
  let source = String(text || "").replace(/^```ansi\n?/, "").replace(/\n?```$/, "");
  const output = [];
  let open = false;
  const ansiPattern = /\u001b\[([0-9;]+)m/g;
  let offset = 0;
  let match;
  while ((match = ansiPattern.exec(source))) {
    output.push(escapeHtml(source.slice(offset, match.index)));
    const codes = match[1].split(";").map(Number);
    if (open) {
      output.push("</span>");
      open = false;
    }
    if (!codes.includes(0)) {
      output.push(`<span class="${discordAnsiClass(codes)}">`);
      open = true;
    }
    offset = ansiPattern.lastIndex;
  }
  output.push(escapeHtml(source.slice(offset)));
  if (open) output.push("</span>");
  return output.join("");
}

function discordAnsiClass(codes) {
  const color = [...codes].reverse().find(code => code >= 30 && code <= 37) || 37;
  const classes = [`ansi${color}`];
  if (codes.includes(1)) classes.push("ansiBold");
  return classes.join(" ");
}

async function copyDiscordExport() {
  const text = lastDiscordExportText || currentDiscordExportText();
  const copied = await copyTextToClipboard(text);
  if (copied) {
    showButtonSuccess(document.getElementById("copyDiscordExport"), "Copied ✓");
    showTransientMessage("Copied export.");
  } else {
    showTransientMessage("Could not copy automatically. Use Download instead.");
  }
}

async function copyTextToClipboard(text) {
  const value = String(text || "");
  try {
    if (window.AndroidFiles?.copyText) return Boolean(window.AndroidFiles.copyText(value));
  } catch {
    // Fall through to browser clipboard support.
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall back to a DOM-based copy path below.
  }

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-1000px";
  textarea.style.left = "-1000px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus({ preventScroll: true });
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return copied;
}

function downloadDiscordExport() {
  const document = currentRosterDocument();
  const text = lastDiscordExportText || currentDiscordExportText();
  downloadFile(`${fileSafeRosterName(document)}-${discordExportSuffix()}.txt`, text);
}

async function loadCompactorData() {
  for (const url of ["data/40k-compactor-skippable-wargear.json", "../data/manual-rules/40k-compactor-skippable-wargear.json"]) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      compactorSkippableWargear = await response.json();
      return;
    } catch {
      // Optional export helper data; keep exports working without it.
    }
  }
  compactorSkippableWargear = {};
}

function openSheetPreview(kind) {
  if (!roster.length) {
    alert("Add at least one unit before creating sheets.");
    return;
  }
  const sheets = rosterSheets.buildRosterSheets(currentRosterDocument());
  const html = buildSheetPreviewHtml(sheets, kind, {
    includeReferences: kind === "units" ? Boolean(includeSheetReferences?.checked) : true
  });
  const previewUrl = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const preview = window.open(previewUrl, "_blank");
  if (!preview) {
    URL.revokeObjectURL(previewUrl);
    alert("The sheet preview was blocked by the browser.");
    return;
  }
  preview.addEventListener?.("load", () => {
    URL.revokeObjectURL(previewUrl);
    initializeSheetPreview(preview);
  }, { once: true });
}

function initializeSheetPreview(preview) {
  const previewDocument = preview?.document;
  if (!previewDocument) return;
  const fitSheetsToA4 = () => {
    previewDocument.querySelectorAll(".sheet").forEach(sheet => {
      sheet.classList.remove("fitDense", "fitCompact", "fitTiny");
      let size = 14;
      sheet.style.setProperty("--sheet-font-size", `${size}px`);
      while (sheet.scrollHeight > sheet.clientHeight + 1 && size > 8.5) {
        size -= 0.5;
        sheet.style.setProperty("--sheet-font-size", `${size}px`);
        if (size <= 13) sheet.classList.add("fitDense");
        if (size <= 11.5) sheet.classList.add("fitCompact");
        if (size <= 10) sheet.classList.add("fitTiny");
      }
    });
  };
  previewDocument.getElementById("printSheets")?.addEventListener("click", () => preview.print());
  fitSheetsToA4();
  preview.setTimeout(fitSheetsToA4, 100);
  preview.addEventListener("beforeprint", fitSheetsToA4);
}

function buildSheetPreviewHtml(sheets, kind, options = {}) {
  const title = kind === "crusade" ? "Crusade Sheets" : "Unit Sheets";
  const includeReferences = options.includeReferences !== false;
  const body = kind === "crusade"
    ? sheets.crusadeSheets.map(renderCrusadeSheetPage).join("")
    : [
        includeReferences ? renderRulesReferencePage(sheets.referenceSheets?.rules) : "",
        includeReferences ? renderCoreStratagemReferencePage(sheets.referenceSheets?.stratagems) : "",
        ...sheets.combinedUnitSheets.map(renderUnitSheetPage)
      ].filter(Boolean).join("");
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(sheets.rosterName)} - ${title}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    body { background: #e8e8e8; color: #151515; font-family: Arial, sans-serif; margin: 0; }
    .toolbar { align-items: center; background: #1f2933; color: white; display: flex; gap: 12px; justify-content: space-between; padding: 10px 14px; position: sticky; top: 0; z-index: 2; }
    .toolbar button { margin: 0; }
    .sheet { --sheet-font-size: 14px; background: white; box-sizing: border-box; font-size: var(--sheet-font-size); height: 297mm; margin: 18px auto; overflow: hidden; padding: 10mm; width: 210mm; }
    .sheetHeader { border-bottom: 3px solid #151515; display: grid; gap: 0.55em; grid-template-columns: minmax(0, 1fr) auto; padding-bottom: 0.6em; }
    .sheetHeader h1 { font-size: 1.7em; margin: 0; }
    .sheetHeader small { color: #4b5563; display: block; margin-top: 3px; }
    .pointsBox { border: 2px solid #151515; font-size: 1.3em; font-weight: 700; padding: 0.45em 0.7em; text-align: center; }
    .members { display: grid; gap: 0.4em; margin: 0.7em 0; }
    .memberRow, .blankRow { border: 1px solid #999; display: grid; gap: 0.55em; grid-template-columns: minmax(0, 1fr) auto; padding: 0.42em; }
    .grid2 { display: grid; gap: 0.7em; grid-template-columns: 1fr 1fr; }
    h2 { background: #f1f1f1; border: 1px solid #777; color: #111; font-size: 1.05em; margin: 0.8em 0 0.4em; padding: 0.35em 0.5em; }
    table { border-collapse: collapse; font-size: 0.86em; width: 100%; }
    th, td { border: 1px solid #999; padding: 0.3em; text-align: left; vertical-align: top; }
    th { background: #efefef; }
    .rule { border: 1px solid #999; margin-bottom: 0.35em; padding: 0.35em; }
    .rule b { display: block; }
    .referenceGrid { display: grid; gap: 0.45em; }
    .referenceItem { border: 1px solid #999; padding: 0.42em; }
    .referenceItem h3 { font-size: 0.95em; margin: 0 0 0.25em; }
    .referenceItem small { color: #555; display: block; margin-bottom: 0.2em; }
    .referenceItem p { margin: 0; }
    .forceDispositionGrid { display: grid; gap: 0.45em; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); }
    .forceDispositionCard { align-items: start; display: grid; gap: 0.45em; grid-template-columns: 34px minmax(0, 1fr); }
    .forceDispositionMark { align-items: center; background: #006070; border-radius: 999px; color: white; display: flex; font-weight: 700; height: 34px; justify-content: center; width: 34px; }
    .forceMissionMap { display: grid; gap: 0.22em; list-style: none; margin: 0.25em 0 0; padding: 0; }
    .forceMissionMap li { align-items: baseline; border-top: 1px solid #ccc; display: grid; gap: 0.25em; grid-template-columns: minmax(0, 1fr) auto; padding-top: 0.2em; }
    .forceMissionMap small { white-space: nowrap; }
    .stratagemGrid { display: grid; gap: 0.42em; grid-template-columns: 1fr 1fr; }
    .stratagemCard { border: 1px solid #999; padding: 0.35em; }
    .stratagemCard h3 { align-items: baseline; display: flex; font-size: 0.88em; gap: 0.45em; justify-content: space-between; margin: 0 0 0.25em; }
    .stratagemCard small { color: #555; display: block; }
    .stratagemCard p { font-size: 0.8em; margin: 0.25em 0 0; }
    .chips span { border: 1px solid #999; display: inline-block; margin: 0.14em; padding: 0.2em 0.35em; }
    .notesBox { border: 1px solid #999; min-height: 5.1em; padding: 0.42em; }
    .warning { border-color: #a15c00; color: #7a4300; }
    .fitDense { padding: 8mm; }
    .fitDense h2 { margin-top: 0.55em; }
    .fitDense .referenceGrid, .fitDense .stratagemGrid { gap: 0.32em; }
    .fitCompact { padding: 7mm; }
    .fitCompact .stratagemGrid { grid-template-columns: 1fr 1fr; }
    .fitCompact .referenceItem, .fitCompact .stratagemCard, .fitCompact .rule { padding: 0.28em; }
    .fitTiny { padding: 6mm; }
    @media print {
      body { background: white; }
      .toolbar { display: none; }
      .sheet { box-shadow: none; margin: 0; page-break-after: always; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><b>${escapeHtml(title)}</b> <span>${escapeHtml(sheets.rosterName)} - ${sheets.totalPoints}/${sheets.pointsLimit} pts</span></div>
    <button id="printSheets" type="button">Print</button>
  </div>
  ${body || `<main class="sheet"><p>No sheets available.</p></main>`}
</body>
</html>`;
}

function renderRulesReferencePage(sheet) {
  if (!sheet) return "";
  const armyRules = sheet.armyRules || [];
  const keywordLegend = sheet.weaponKeywordLegend || [];
  const forceDispositions = sheet.forceDispositions || [];
  const detachments = (sheet.detachments || []).filter(detachment =>
    (detachment.rules || []).length || (detachment.stratagems || []).length
  );
  if (!armyRules.length && !keywordLegend.length && !detachments.length && !forceDispositions.length) return "";
  return `
    <main class="sheet referenceSheet">
      <header class="sheetHeader">
        <div>
          <h1>${escapeHtml(sheet.title || "Army & Detachment Rules")}</h1>
          <small>Reference sheet</small>
        </div>
        <div class="pointsBox">Rules</div>
      </header>
      ${armyRules.length ? `<h2>Army Rules</h2><div class="referenceGrid">${armyRules.map(rule => renderReferenceItem(rule)).join("")}</div>` : ""}
      ${keywordLegend.length ? renderWeaponKeywordLegend(keywordLegend) : ""}
      ${forceDispositions.length ? renderForceDispositionReferenceSection(forceDispositions) : ""}
      ${detachments.map(renderDetachmentReferenceBlock).join("")}
    </main>
  `;
}

function renderWeaponKeywordLegend(items) {
  return `
    <h2>Weapon Keyword Abbreviations</h2>
    <div class="chips">${items.map(item => `<span><b>${escapeHtml(item.keyword)}</b> = ${escapeHtml(item.original)}</span>`).join("")}</div>
  `;
}

function renderDetachmentReferenceBlock(detachment) {
  return `
    <section>
      <h2>${escapeHtml(detachment.name || "Detachment")}</h2>
      ${(detachment.rules || []).length ? `<div class="referenceGrid">${detachment.rules.map(rule => renderReferenceItem(rule)).join("")}</div>` : ""}
      ${(detachment.stratagems || []).length ? `<h2>${escapeHtml(detachment.name || "Detachment")} Stratagems</h2><div class="stratagemGrid">${detachment.stratagems.map(renderSheetStratagem).join("")}</div>` : ""}
    </section>
  `;
}

function renderForceDispositionReferenceSection(forceDispositions) {
  return `
    <section>
      <h2>Force Dispositions</h2>
      <div class="forceDispositionGrid referenceGrid">
        ${forceDispositions.map(disposition => `
          <article class="forceDispositionCard referenceItem">
            <div class="forceDispositionMark" aria-hidden="true">${escapeHtml(forceDispositionMark(disposition.name))}</div>
            <div>
              <h3>${escapeHtml(disposition.name || "Disposition")}</h3>
              ${(disposition.missionMap || []).length ? `
                <ol class="forceMissionMap">
                  ${(disposition.missionMap || []).map(mission => `
                    <li>
                      <span>${escapeHtml(mission.name || "Mission")}</span>
                      <small>vs ${escapeHtml(mission.opponentDisposition || "Disposition")}</small>
                    </li>
                  `).join("")}
                </ol>
              ` : `<p>No mission map found.</p>`}
            </div>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function renderCoreStratagemReferencePage(sheet) {
  if (!sheet) return "";
  const core = sheet.coreStratagems || [];
  if (!core.length) return "";
  return `
    <main class="sheet referenceSheet">
      <header class="sheetHeader">
        <div>
          <h1>${escapeHtml(sheet.title || "Core Stratagems")}</h1>
          <small>${sheet.source?.name ? `Source: ${escapeHtml(sheet.source.name)} v${escapeHtml(sheet.source.nrversion || "?")}` : "Reference sheet"}</small>
        </div>
        <div class="pointsBox">${core.length}</div>
      </header>
      <div class="stratagemGrid">${core.map(renderSheetStratagem).join("")}</div>
    </main>
  `;
}

function renderReferenceItem(item) {
  return `
    <article class="referenceItem">
      <h3>${escapeHtml(item.name || "Rule")}</h3>
      ${item.sourceLabel ? `<small>${escapeHtml(item.sourceLabel)}</small>` : ""}
      ${item.description ? `<p>${formatRichDescription(item.description)}</p>` : ""}
      ${renderArmyRuleTables(item)}
    </article>
  `;
}

function renderArmyRuleTables(rule) {
  return (rule.tables || []).map(table => `
    <section class="armyRuleTable">
      <h4>${escapeHtml(table.name || "Options")}</h4>
      <table>
        <thead>
          <tr><th>${escapeHtml(table.dice || "Roll")}</th><th>${escapeHtml(table.name || "Result")}</th></tr>
        </thead>
        <tbody>
          ${(table.rows || []).map(row => `
            <tr>
              <td>${escapeHtml(row.result || "")}</td>
              <td><b>${escapeHtml(row.name || "")}</b><br>${formatRichDescription(row.description || "")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </section>
  `).join("");
}

function renderSheetStratagem(stratagem) {
  const meta = [
    stratagem.phase || "",
    stratagem.turn || "",
    stratagem.sourceLabel || stratagem.detachment || ""
  ].filter(Boolean).join(" - ");
  return `
    <article class="stratagemCard">
      <h3><span>${escapeHtml(stratagem.name || "Stratagem")}</span>${stratagem.cpCost ? `<b>${escapeHtml(stratagem.cpCost)}CP</b>` : ""}</h3>
      ${meta ? `<small>${escapeHtml(meta)}</small>` : ""}
      ${stratagem.legend ? `<small>${escapeHtml(stratagem.legend)}</small>` : ""}
      <p>${formatRichDescription(stratagem.description || "No description provided.")}</p>
    </article>
  `;
}

function renderUnitSheetPage(sheet) {
  return `
    <main class="sheet">
      <header class="sheetHeader">
        <div>
          <h1>${escapeHtml(sheet.title)}</h1>
          <small>${sheet.kind === "combined-unit" ? "Combined unit sheet" : "Unit sheet"}</small>
        </div>
        <div class="pointsBox">${formatSheetTotalPoints(sheet)}</div>
      </header>
      <section class="members">
        ${sheet.members.map(member => `
          <div class="memberRow">
            <b>${escapeHtml(member.unitSize?.current > 1 ? `${member.unitSize.current}x ${member.name}` : member.name)}</b>
            <span>${formatSheetMemberPoints(member)}</span>
          </div>
        `).join("")}
      </section>
      ${renderSheetStatlines(sheet.statlines)}
      ${renderSheetWeaponSections(sheet)}
      ${renderSheetAbilities(sheet.abilities)}
      ${renderSheetRulesTags(sheet.rulesTags)}
      ${renderSheetEnhancements(sheet.enhancements)}
      ${renderSheetKeywords(sheet.keywords)}
    </main>
  `;
}

function renderCrusadeSheetPage(sheet) {
  const c = sheet.statline.characteristics || {};
  return `
    <main class="sheet">
      <header class="sheetHeader">
        <div>
          <h1>${escapeHtml(sheet.unitName)}</h1>
          <small>Crusade unit card</small>
        </div>
        <div class="pointsBox">${sheet.points} pts</div>
      </header>
      <h2>Unit Stats</h2>
      <table>
        <thead><tr><th>M</th><th>T</th><th>SV</th><th>W</th><th>LD</th><th>OC</th><th>InSv</th></tr></thead>
        <tbody><tr><td>${escapeHtml(c.M || "")}</td><td>${escapeHtml(c.T || "")}</td><td>${escapeHtml(c.SV ?? c.Sv ?? "")}</td><td>${escapeHtml(c.W || "")}</td><td>${escapeHtml(c.LD ?? c.Ld ?? "")}</td><td>${escapeHtml(c.OC || "")}</td><td>${escapeHtml(displayStatValue(c.InSv || c["Invulnerable Save"]))}</td></tr></tbody>
      </table>
      <div class="grid2">
        <div>
          <h2>Crusade Record</h2>
          ${["Crusade Points", "Experience Points", "Rank", "Battles Played", "Battles Survived", "Units Destroyed"].map(label => `
            <div class="blankRow"><b>${escapeHtml(label)}</b><span>&nbsp;</span></div>
          `).join("")}
        </div>
        <div>
          <h2>Equipment</h2>
          <div class="notesBox">${sheet.equipment.map(escapeHtml).join("<br>") || "&nbsp;"}</div>
        </div>
      </div>
      ${renderSheetAbilities(sheet.abilities)}
      ${renderSheetRulesTags(sheet.rulesTags)}
      ${renderSheetKeywords(sheet.keywords)}
      <div class="grid2">
        <div><h2>Battle Honours</h2><div class="notesBox">&nbsp;</div></div>
        <div><h2>Battle Scars</h2><div class="notesBox">&nbsp;</div></div>
      </div>
      <h2>Notes</h2>
      <div class="notesBox">&nbsp;</div>
    </main>
  `;
}

function renderSheetStatlines(statlines) {
  if (!statlines.length) return "";
  return `
    <h2>Unit Profiles</h2>
    <table>
      <thead><tr><th>Name</th><th>Count</th><th>M</th><th>T</th><th>SV</th><th>W</th><th>LD</th><th>OC</th><th>InSv</th></tr></thead>
      <tbody>
        ${statlines.map(profile => {
          const c = profile.characteristics || {};
          return `<tr><td>${escapeHtml(profile.name)}</td><td>${escapeHtml(profile.count || 1)}</td><td>${escapeHtml(c.M || "")}</td><td>${escapeHtml(c.T || "")}</td><td>${escapeHtml(c.SV ?? c.Sv ?? "")}</td><td>${escapeHtml(c.W || "")}</td><td>${escapeHtml(c.LD ?? c.Ld ?? "")}</td><td>${escapeHtml(c.OC || "")}</td><td>${escapeHtml(displayStatValue(c.InSv || c["Invulnerable Save"]))}</td></tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function renderSheetWeaponSections(sheet) {
  const sections = [
    renderSheetWeapons("Ranged Weapons", sheet.rangedWeapons),
    renderSheetWeapons("Melee Weapons", sheet.meleeWeapons)
  ].filter(Boolean);
  if (!sections.length) return "";
  if (sections.length === 1) return sections[0];
  return `<div class="grid2">${sections.map(section => `<div>${section}</div>`).join("")}</div>`;
}

function renderSheetWeapons(title, weapons) {
  if (!weapons.length) return "";
  const skillLabel = title === "Melee Weapons" ? "WS" : "BS";
  return `
    <h2>${escapeHtml(title)}</h2>
    <table class="weaponTable">
      <thead><tr><th class="weaponCountColumn">Count</th><th class="weaponNameColumn">Weapon</th><th>Rng</th><th>A</th><th>${skillLabel}</th><th>S</th><th>AP</th><th>D</th></tr></thead>
      <tbody>
        ${weapons.map(weapon => {
          const c = weapon.characteristics || {};
          return `
            <tr class="mobileWeaponNameRow">
              <td colspan="8">${escapeHtml(formatWeaponNameLine(weapon.count || 1, weapon.name))}</td>
            </tr>
            <tr class="weaponStatsRow">
              <td class="weaponCountColumn">${escapeHtml(weapon.count || 1)}</td>
              <td class="weaponNameColumn">${escapeHtml(weapon.name)}</td>
              <td>${escapeHtml(c.Range || "")}</td>
              <td>${escapeHtml(c.A || "")}</td>
              <td>${escapeHtml(c[skillLabel] || "")}</td>
              <td>${escapeHtml(c.S || "")}</td>
              <td>${escapeHtml(c.AP || "")}</td>
              <td>${escapeHtml(c.D || "")}</td>
            </tr>
            ${weapon.keywords ? `<tr class="weaponKeywordRow"><td colspan="8">${renderSheetWeaponKeywords(weapon.keywords)}</td></tr>` : ""}
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function renderSheetWeaponKeywords(value) {
  return `<div class="weaponKeywordChips">${splitKeywordList(value).map(keyword => `<span>${escapeHtml(keyword)}</span>`).join("")}</div>`;
}

function renderSheetAbilities(abilities) {
  const standardAbilities = abilities.filter(item => item.profileType !== "Transport");
  if (!standardAbilities.length) return renderSheetTransportProfiles(abilities);
  return `
    <h2>Abilities</h2>
    ${standardAbilities.map(item => `
      <div class="rule"><b>${escapeHtml(item.name)}${item.provider ? ` <small>(${escapeHtml(item.provider)})</small>` : ""}</b>${item.description ? `<span>${formatRichDescription(item.description)}</span>` : ""}</div>
    `).join("")}
    ${renderSheetTransportProfiles(abilities)}
  `;
}

function renderSheetTransportProfiles(abilities) {
  const transports = abilities.filter(item => item.profileType === "Transport");
  if (!transports.length) return "";
  return `
    <h2>Transport</h2>
    ${transports.map(item => `
      <div class="rule"><b>${escapeHtml(item.name)}${item.provider ? ` <small>(${escapeHtml(item.provider)})</small>` : ""}</b>${item.description ? `<span>${formatRichDescription(item.description)}</span>` : ""}</div>
    `).join("")}
  `;
}

function renderSheetEnhancements(enhancements) {
  if (!enhancements.length) return "";
  return `
    <h2>Enhancements & Upgrades</h2>
    ${enhancements.map(item => `
      <div class="rule">
        <b>${escapeHtml(item.name)}${item.points ? ` <small>${item.points} pts</small>` : ""}</b>
        ${item.bearerName ? `<small>${escapeHtml(item.bearerName)}</small>` : ""}
        ${enhancementSheetDescription(item) ? `<span>${formatRichDescription(enhancementSheetDescription(item))}</span>` : ""}
      </div>
    `).join("")}
  `;
}

function enhancementSheetDescription(enhancement) {
  if (enhancement.description) return enhancement.description;
  return [
    ...(enhancement.profiles || []).map(profile => profile.characteristics?.Description).filter(Boolean),
    ...(enhancement.rules || []).map(rule => rule.description).filter(Boolean)
  ].join(" ").trim();
}

function renderSheetRulesTags(tags) {
  return tags?.length
    ? `<h2>Rules</h2><div class="chips">${tags.map(tag => `<span>${escapeHtml(tag)}</span>`).join("")}</div>`
    : "";
}

function renderSheetKeywords(keywords) {
  return keywords.length
    ? `<h2>Keywords</h2><div class="chips">${keywords.map(keyword => `<span>${escapeHtml(keyword)}</span>`).join("")}</div>`
    : "";
}

function downloadFile(fileName, contents) {
  try {
    if (window.AndroidFiles?.saveText) {
      window.AndroidFiles.saveText(String(fileName || "roster.txt"), String(contents || ""));
      return;
    }
  } catch {
    // Fall through to browser downloads.
  }
  const blob = new Blob([contents], { type: "text/plain" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();

  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDescription(value) {
  const cleaned = String(value || "")
    .replace(/&quot;/gi, '"')
    .replace(/\*\*\^\^(.+?)\^\^\*\*/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\^\^(.+?)\^\^/g, "$1");
  return escapeHtml(cleaned).replace(/\r?\n/g, "<br>");
}

function formatRichDescription(value) {
  return formatDescription(value)
    .replace(/&lt;br\s*\/?&gt;/gi, "<br>")
    .replace(/&lt;(\/?)b&gt;/gi, "<$1b>")
    .replace(/&lt;(\/?)strong&gt;/gi, "<$1strong>")
    .replace(/&lt;(\/?)i&gt;/gi, "<$1i>")
    .replace(/&lt;(\/?)em&gt;/gi, "<$1em>")
    .replace(/&lt;span class=&quot;kwb&quot;&gt;/gi, `<span class="kwb">`)
    .replace(/&lt;\/span&gt;/gi, "</span>");
}

init().catch(error => {
  rosterStorageWarning = `The app could not finish starting: ${error.message}`;
  render();
});
