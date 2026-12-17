"use strict";

(() => {
  const STORAGE_KEY = "arcadienPlayModeSessionsV1";
  const RESULT_KEY = "arcadienPlayModeResultsV1";
  const TOMBSTONE_KEY = "arcadienPlayModeResultTombstonesV1";
  const PHASES = ["Command", "Movement", "Shooting", "Charge", "Fight"];
  const PLAYERS = ["you", "opponent"];
  const ROUND_CATEGORY_CAP = 15;
  const GAME_CATEGORY_CAP = 45;
  const CARD_ROOT = "assets/11th/secondary-missions/defender/";
  const TERRAIN_LAYOUTS = window.ArcadienTerrainLayouts?.layouts || [];
  const FACTIONS = [
    ["Adepta Sororitas", "adepta-sororitas.svg"], ["Adeptus Custodes", "adeptus-custodes.svg"], ["Adeptus Mechanicus", "adeptus-mechanicus.svg"],
    ["Aeldari", "aeldari.svg"], ["Agents of the Imperium", "agents-of-the-imperium.svg"], ["Astra Militarum", "astra-militarum.svg"],
    ["Black Templars", "black-templars.svg"], ["Blood Angels", "blood-angels.svg"], ["Chaos Daemons", "chaos-daemons.svg"],
    ["Chaos Knights", "chaos-knights.svg"], ["Chaos Space Marines", "chaos-space-marines.svg"], ["Dark Angels", "dark-angels.svg"],
    ["Death Guard", "death-guard.svg"], ["Deathwatch", "deathwatch.svg"], ["Drukhari", "drukhari.svg"],
    ["Emperor's Children", "emperors-children.svg"], ["Genestealer Cults", "genestealer-cults.svg"], ["Grey Knights", "grey-knights.svg"],
    ["Imperial Fists", "imperial-fists.svg"], ["Imperial Knights", "imperial-knights.svg"], ["Iron Hands", "iron-hands.svg"],
    ["Leagues of Votann", "leagues-of-votann.svg"], ["Necrons", "necrons.svg"], ["Orks", "orks.svg"],
    ["Raven Guard", "raven-guard.svg"], ["Salamanders", "salamanders.svg"], ["Space Marines", "space-marines.svg"],
    ["Space Wolves", "space-wolves.svg"], ["T'au Empire", "tau-empire.svg"], ["Thousand Sons", "thousand-sons.svg"],
    ["Tyranids", "tyranids.svg"], ["Ultramarines", "ultramarines.svg"], ["White Scars", "white-scars.svg"], ["World Eaters", "world-eaters.svg"]
  ].map(([label, icon]) => ({ label, icon }));
  const CARDS = [
    card("a-grievous-blow", "A Grievous Blow", [5], [4]),
    card("a-tempting-target", "A Tempting Target", [5]),
    card("assassination", "Assassination", [5], [3, 4]),
    card("beacon", "Beacon", [3, 5]),
    card("behind-enemy-lines", "Behind Enemy Lines", [3, 5]),
    card("bring-it-down", "Bring it Down", [5], [4]),
    card("burden-of-trust", "Burden of Trust", [2, 4, 5]),
    card("centre-ground", "Centre Ground", [3, 5]),
    card("cleanse", "Cleanse", [2, 5]),
    card("defend-stronghold", "Defend Stronghold", [3, 5]),
    card("display-of-might", "Display of Might", [2, 5]),
    card("engage-on-all-fronts", "Engage on All Fronts", [3, 5], [2, 4]),
    card("forward-position", "Forward Position", [5]),
    card("no-prisoners", "No Prisoners", [2, 4, 5]),
    card("outflank", "Outflank", [3, 5]),
    card("overwhelming-force", "Overwhelming Force", [3, 5]),
    card("plunder", "Plunder", [5]),
    card("secure-no-man-s-land", "Secure No Man's Land", [5])
  ];
  const PRIMARY_SCORE_HOTSPOTS = {
    "death-trap": [[.238,2],[.329,3],[.495,3],[.683,4]],
    "delaying-action": [[.238,2],[.422,4],[.593,3]],
    "locate-and-deny": [[.311,4],[.400,4],[.600,4],[.748,5]],
    "outmanoeuvre": [[.238,10],[.408,4],[.580,5],[.750,6]],
    "smoke-and-mirrors": [[.238,2],[.329,2],[.505,4],[.637,10]],
    "extract-relic": [[.238,4],[.311,3],[.400,4],[.600,4],[.748,5]],
    "sabotage": [[.238,3],[.329,2],[.505,4]],
    "secure-asset": [[.238,4],[.315,2],[.503,4],[.577,4]],
    "vanguard-operation": [[.238,4],[.311,2],[.496,4],[.629,10]],
    "vital-link": [[.238,2],[.329,1],[.505,4],[.597,4],[.720,10]],
    "consecrate": [[.369,3],[.466,6],[.641,4],[.715,4],[.838,5]],
    "destroyer-s-wrath": [[.238,3],[.422,4],[.496,6],[.667,4]],
    "meatgrinder": [[.238,3],[.422,4],[.593,5],[.667,5]],
    "punishment": [[.350,5],[.534,4],[.608,5],[.741,8]],
    "unstoppable-force": [[.238,3],[.422,4],[.597,3],[.734,5]],
    "gather-intel": [[.238,6],[.422,4],[.593,7],[.726,5],[.800,5]],
    "reconnaissance-sweep": [[.241,3],[.346,6],[.520,1],[.705,3]],
    "search-and-scour": [[.238,3],[.311,2],[.496,4],[.629,5]],
    "surveil-the-foe": [[.326,4],[.527,4],[.600,4],[.771,5]],
    "triangulation": [[.251,4],[.422,3],[.519,6],[.616,10],[.748,10]],
    "battlefield-dominance": [[.238,2],[.422,3],[.514,2]],
    "determined-acquisition": [[.241,2],[.430,3],[.522,3]],
    "immovable-object": [[.238,3],[.408,5],[.580,5]],
    "inescapable-dominion": [[.238,4],[.422,5],[.496,4],[.629,5]],
    "purge-and-secure": [[.241,3],[.346,3],[.534,4],[.709,3]]
  };
  const cardById = new Map(CARDS.map(item => [item.id, item]));
  const shell = document.getElementById("playModeShell");
  const content = document.getElementById("playModeContent");
  const modal = document.getElementById("playModeModal");
  const title = document.getElementById("playModeRosterName");
  const nav = document.getElementById("playModeNav");
  const undoButton = document.getElementById("playModeUndo");
  const MAX_UNDO_ACTIONS = 5;
  const UNDO_FIELDS = ["round", "turn", "phase", "cp", "cpAwarded", "cpHistory", "ledger", "stratagemUses", "abilityUses", "battleShockedGroups", "katahState", "katahCommandPhases", "decks", "modelState", "notes", "agendaProgress", "deathGuardBattle"];
  let session = null;
  let currentView = "battle";
  let missionPlayer = "you";
  let selectedGroupId = null;
  let previousVisibility = null;
  let openedFromHistory = false;
  let armyReferenceOpen = false;
  let stratagemReviewQuery = "";

  const FIXED_CARDS = CARDS.filter(item => item.fixedScores.length);

  function card(id, title, tacticalScores, fixedScores = []) {
    return { id, title, scores: tacticalScores, tacticalScores, fixedScores, image: `${CARD_ROOT}${id}.png` };
  }

  function readStore(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value && typeof value === "object" ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStore(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function sessions() {
    return readStore(STORAGE_KEY, {});
  }

  function hasActive(rosterId) {
    return sessions()[rosterId]?.status === "active";
  }

  function hasResult(rosterId) {
    return readStore(RESULT_KEY, []).some(item => item.rosterId === rosterId);
  }

  function resultId(result, index = 0) {
    return result.resultId || [result.endedAt, result.startedAt, result.rosterId, index].filter(Boolean).join(":");
  }

  function listResults() {
    return readStore(RESULT_KEY, [])
      .filter(item => item?.status === "final")
      .map((item, index) => ({ ...structuredClone(item), resultId: resultId(item, index) }))
      .sort((left, right) => String(right.endedAt || "").localeCompare(String(left.endedAt || "")));
  }

  function openResult(id) {
    const result = listResults().find(item => item.resultId === id);
    if (!result) return;
    previousVisibility = {
      start: document.getElementById("startScreen")?.hidden,
      builder: document.getElementById("builderShell")?.hidden
    };
    openedFromHistory = true;
    session = result;
    normalizeSession();
    currentView = "ledger";
    openFinalScorecard();
  }

  async function deleteResult(id) {
    const results = readStore(RESULT_KEY, []);
    const index = results.findIndex((item, itemIndex) => resultId(item, itemIndex) === id);
    if (index < 0) return false;
    const game = await prepareGameRecord(results[index]);
    const next = results.filter((_item, itemIndex) => itemIndex !== index);
    if (next.length === results.length) return false;
    writeStore(RESULT_KEY, next);
    const tombstones = readStore(TOMBSTONE_KEY, []);
    const filtered = tombstones.filter(item => item?.resultId !== game.resultId);
    filtered.push({ resultId: game.resultId, gameHash: game.gameHash, deletedAt: new Date().toISOString() });
    writeStore(TOMBSTONE_KEY, filtered);
    return true;
  }


  function readMigrationStore(key) {
    const records = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(records)) throw new Error("Saved game history could not be read. Nothing was transferred.");
    return records;
  }

  async function normalizeMigrationHistory(records, requireIntegrity = true) {
    if (!Array.isArray(records) || records.length > 500) throw new Error("Move at most 500 completed games at a time.");
    const games = [];
    for (const value of records) {
      if (!value || value.status !== "final" || !Array.isArray(value.ledger) || !value.setup || typeof value.setup !== "object" || Array.isArray(value.setup) || !Number.isFinite(Date.parse(value.endedAt || "")) || (value.notes != null && typeof value.notes !== "string")) throw new Error("A completed game is invalid and was not imported.");
      const prepared = await prepareGameRecord(value, requireIntegrity);
      games.push({ ...structuredClone(value), resultId: prepared.resultId, gameHash: prepared.gameHash });
    }
    return games;
  }

  async function exportMigrationHistory() {
    const deleted = new Set(readMigrationStore(TOMBSTONE_KEY).filter(validTombstone).map(item => item.resultId));
    const games = await normalizeMigrationHistory(readMigrationStore(RESULT_KEY), false);
    return games.filter(item => !deleted.has(item.resultId));
  }

  async function prepareMigrationImport(records, rosterIds = new Map()) {
    const incoming = await normalizeMigrationHistory(records);
    const games = await exportMigrationHistory();
    const deleted = new Set(readMigrationStore(TOMBSTONE_KEY).filter(validTombstone).map(item => item.resultId));
    const ids = new Set(games.map(item => item.resultId));
    let added = 0, skipped = 0;
    for (const original of incoming) {
      let game = structuredClone(original);
      const mappedId = rosterIds.get(game.rosterId);
      if (mappedId && mappedId !== game.rosterId) {
        game.rosterId = mappedId;
        const identity = await prepareGameRecord(game);
        game.resultId = identity.resultId; game.gameHash = identity.gameHash;
      }
      if (ids.has(game.resultId) || deleted.has(original.resultId) || deleted.has(game.resultId)) { skipped++; continue; }
      games.push(game); ids.add(game.resultId); added++;
    }
    return { games, added, skipped };
  }

  function saveMigrationHistory(games) {
    const previous = localStorage.getItem(RESULT_KEY);
    writeStore(RESULT_KEY, games);
    return () => {
      if (previous == null) localStorage.removeItem(RESULT_KEY);
      else localStorage.setItem(RESULT_KEY, previous);
    };
  }

  async function exportSyncState() {
    const games = [];
    for (const value of readStore(RESULT_KEY, [])) games.push(await prepareGameRecord(value));
    const tombstones = readStore(TOMBSTONE_KEY, []).filter(validTombstone);
    const deletedIds = new Set(tombstones.map(item => item.resultId));
    const activeGames = games.filter(item => !deletedIds.has(item.resultId));
    writeStore(RESULT_KEY, activeGames);
    writeStore(TOMBSTONE_KEY, tombstones);
    return { games: structuredClone(activeGames), tombstones: structuredClone(tombstones) };
  }

  async function importSyncState(value = {}) {
    const games = [];
    for (const item of Array.isArray(value.games) ? value.games : []) {
      const prepared = await prepareGameRecord(item, true);
      games.push(prepared);
    }
    const tombstones = (Array.isArray(value.tombstones) ? value.tombstones : []).filter(validTombstone);
    const deletedIds = new Set(tombstones.map(item => item.resultId));
    writeStore(RESULT_KEY, games.filter(item => !deletedIds.has(item.resultId)));
    writeStore(TOMBSTONE_KEY, tombstones);
  }

  function validTombstone(value) {
    return value && typeof value.gameHash === "string" && value.resultId === `game-${value.gameHash}` && Number.isFinite(Date.parse(value.deletedAt || ""));
  }

  function openLatestResult(rosterId) {
    const result = listResults().find(item => item.rosterId === rosterId);
    if (!result) return;
    openStoredResult(result);
  }

  function openStoredResult(result) {
    previousVisibility = {
      start: document.getElementById("startScreen")?.hidden,
      builder: document.getElementById("builderShell")?.hidden
    };
    openedFromHistory = false;
    hideApp();
    session = result;
    normalizeSession();
    currentView = "ledger";
    showShell();
    openFinalScorecard();
  }

  function open(rosterId, rosterDocument) {
    const saved = sessions()[rosterId];
    previousVisibility = {
      start: document.getElementById("startScreen")?.hidden,
      builder: document.getElementById("builderShell")?.hidden
    };
    openedFromHistory = false;
    hideApp();
    if (saved?.status === "active") {
      session = saved;
      normalizeSession();
      persist();
      showShell();
      return;
    }
    openSetup(rosterId, rosterDocument);
  }

  function hideApp() {
    const start = document.getElementById("startScreen");
    const builder = document.getElementById("builderShell");
    if (start) start.hidden = true;
    if (builder) builder.hidden = true;
  }

  function showShell() {
    shell.hidden = false;
    document.body.classList.add("playModeActive");
    title.textContent = session.roster?.name || "Match";
    render();
  }

  function close() {
    closeModal();
    shell.hidden = true;
    document.body.classList.remove("playModeActive");
    const start = document.getElementById("startScreen");
    const builder = document.getElementById("builderShell");
    if (start) start.hidden = previousVisibility?.start ?? false;
    if (builder) builder.hidden = previousVisibility?.builder ?? true;
    session = null;
    openedFromHistory = false;
    document.dispatchEvent(new CustomEvent("arcadien-playmode-close"));
  }

  function openSetup(rosterId, roster) {
    const dispositions = roster.forceDispositions || [];
    const ownDefault = roster.missionSetup?.forceDisposition?.id || roster.detachment?.forceDisposition?.id || dispositions[0]?.id || "";
    const opponentDefault = roster.missionSetup?.opponentForceDisposition?.id || dispositions.find(item => item.id !== ownDefault)?.id || ownDefault;
    modal.hidden = false;
    modal.innerHTML = `
      <form class="playSetupPanel">
        <span class="playModeEyebrow">NEW GAME</span>
        <h2>Select Dispositions</h2>
        <p>Your list is copied and locked for this game.</p>
        <div class="playSetupGrid">
          <label class="playSetupYou">Your player name<input name="yourName" value="${escapeHtml(localStorage.getItem("arcadienPlayerName") || "You")}" required></label>
          <label class="playSetupOpponent">Opponent player name<input name="opponentName" value="Opponent" required></label>
          <label class="playSetupYou">Your faction<select name="yourFaction">${factionOptions(roster.subfaction || roster.faction)}</select></label>
          <label class="playSetupOpponent">Opponent faction<select name="opponentFaction">${factionOptions("")}</select></label>
          <label class="playSetupYou">Your disposition<select name="yourDisposition">${dispositionOptions(dispositions, ownDefault)}</select></label>
          <label class="playSetupOpponent">Opponent disposition<select name="opponentDisposition">${dispositionOptions(dispositions, opponentDefault)}</select></label>
          <label class="playSetupYou">Your missions<select name="yourMissionMode">${roster.crusade ? '<option value="agendas">Crusade agendas</option>' : ''}<option value="tactical">Tactical</option><option value="fixed">Fixed</option></select></label>
          <label class="playSetupOpponent">Opponent secondaries<select name="opponentMissionMode"><option value="tactical">Tactical</option><option value="fixed">Fixed</option></select></label>
          <fieldset class="playFixedSetup" data-fixed-setup="you" hidden><legend>Your Fixed missions</legend><label>Mission 1<select name="yourFixedOne">${fixedMissionOptions(0)}</select></label><label>Mission 2<select name="yourFixedTwo">${fixedMissionOptions(1)}</select></label></fieldset>
          <fieldset class="playFixedSetup" data-fixed-setup="opponent" hidden><legend>Opponent Fixed missions</legend><label>Mission 1<select name="opponentFixedOne">${fixedMissionOptions(0)}</select></label><label>Mission 2<select name="opponentFixedTwo">${fixedMissionOptions(1)}</select></label></fieldset>
        </div>
        <div id="playSetupMissions" class="playSetupMissions"></div>
        <div class="playModalActions"><button type="button" data-close>Cancel</button><button class="playPrimaryButton" type="submit">Start Game</button></div>
      </form>`;
    const form = modal.querySelector("form");
    const updatePreview = () => renderSetupMissions(form, roster);
    form.yourDisposition.onchange = updatePreview;
    form.opponentDisposition.onchange = updatePreview;
    const updateMissionMode = () => {
      modal.querySelector('[data-fixed-setup="you"]').hidden = form.yourMissionMode.value !== "fixed";
      modal.querySelector('[data-fixed-setup="opponent"]').hidden = form.opponentMissionMode.value !== "fixed";
    };
    form.yourMissionMode.onchange = updateMissionMode;
    form.opponentMissionMode.onchange = updateMissionMode;
    modal.querySelector("[data-close]").onclick = close;
    form.onsubmit = event => {
      event.preventDefault();
      const data = new FormData(form);
      if (data.get("yourMissionMode") === "fixed" && data.get("yourFixedOne") === data.get("yourFixedTwo")) return alert("Choose two different Fixed missions for yourself.");
      if (data.get("opponentMissionMode") === "fixed" && data.get("opponentFixedOne") === data.get("opponentFixedTwo")) return alert("Choose two different Fixed missions for your opponent.");
      localStorage.setItem("arcadienPlayerName", String(data.get("yourName")));
      stratagemReviewQuery = "";
      currentView = "battle";
      session = createSession(rosterId, roster, Object.fromEntries(data));
      const ownMission = missionFor(roster, session.setup.yourDispositionId, session.setup.opponentDispositionId);
      const opponentMission = missionFor(roster, session.setup.opponentDispositionId, session.setup.yourDispositionId);
      session.setup.yourPrimary = ownMission;
      session.setup.opponentPrimary = opponentMission;
      openLayoutPicker(rosterId, roster);
    };
    updatePreview();
    updateMissionMode();
  }

  function dispositionOptions(items, selected) {
    return items.map(item => `<option value="${escapeHtml(item.id)}" ${item.id === selected ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("");
  }

  function fixedMissionOptions(selectedIndex) {
    return FIXED_CARDS.map((item, index) => `<option value="${item.id}" ${index === selectedIndex ? "selected" : ""}>${escapeHtml(item.title)}</option>`).join("");
  }

  function factionOptions(selected) {
    const selectedFaction = factionRecord(selected);
    return `<option value="">Unknown faction</option>${FACTIONS.map(item => `<option value="${escapeHtml(item.label)}" ${item === selectedFaction ? "selected" : ""}>${escapeHtml(item.label)}</option>`).join("")}`;
  }

  function renderSetupMissions(form, roster) {
    const own = missionFor(roster, form.yourDisposition.value, form.opponentDisposition.value);
    const opponent = missionFor(roster, form.opponentDisposition.value, form.yourDisposition.value);
    const target = modal.querySelector("#playSetupMissions");
    target.innerHTML = `
      <div><small>Your primary</small><b>${escapeHtml(own?.name || "Unavailable")}</b></div>
      <div><small>Opponent primary</small><b>${escapeHtml(opponent?.name || "Unavailable")}</b></div>`;
  }

  function missionFor(roster, dispositionId, opponentId) {
    const dispositions = roster.forceDispositions || [];
    const disposition = dispositions.find(item => item.id === dispositionId);
    const opponent = dispositions.find(item => item.id === opponentId);
    if (!disposition || !opponent) return null;
    return (disposition.missionMap || []).find(item => normalize(item.opponentDisposition) === normalize(opponent.name)) || null;
  }

  function terrainOptionsForSession() {
    const yourDisposition = normalize(session?.setup?.yourDispositionName);
    const opponentDisposition = normalize(session?.setup?.opponentDispositionName);
    return TERRAIN_LAYOUTS.filter(item => {
      const red = normalize(item.redDisposition?.name);
      const blue = normalize(item.blueDisposition?.name);
      return (red === yourDisposition && blue === opponentDisposition)
        || (red === opponentDisposition && blue === yourDisposition);
    }).sort((left, right) => left.option.localeCompare(right.option));
  }

  function terrainImageSource(layout) {
    const current = TERRAIN_LAYOUTS.find(item => item.id === layout.id);
    const image = current?.image || layout.image;
    const digest = current?.sha256 || layout.imageSha256 || layout.sha256;
    if (!digest) return image;
    return `${String(image).split("?")[0]}?v=${digest.slice(0, 16)}`;
  }

  function terrainPlayerSides(layout) {
    const yourDisposition = normalize(session.setup.yourDispositionName);
    const redDisposition = normalize(layout.redDisposition?.name);
    const sameDisposition = redDisposition === normalize(layout.blueDisposition?.name);
    return {
      you: sameDisposition || redDisposition === yourDisposition ? "red" : "blue",
      opponent: sameDisposition || redDisposition === yourDisposition ? "blue" : "red"
    };
  }

  function bindDoubleTap(target, handler) {
    let previousTap = null;
    target.addEventListener("pointerup", event => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const currentTap = { time: Date.now(), x: event.clientX, y: event.clientY };
      const isDoubleTap = previousTap
        && currentTap.time - previousTap.time < 350
        && Math.hypot(currentTap.x - previousTap.x, currentTap.y - previousTap.y) < 36;
      previousTap = isDoubleTap ? null : currentTap;
      if (!isDoubleTap) return;
      event.preventDefault();
      handler(event);
    });
  }

  function openLayoutFullscreen(layout, picker) {
    const viewer = picker.querySelector("[data-layout-fullscreen]");
    viewer.innerHTML = `
      <div class="playLayoutFullscreenBar">
        <strong>Layout ${escapeHtml(layout.option)}</strong>
        <span>Double-tap the map to shrink</span>
        <button type="button" data-layout-fullscreen-close aria-label="Close full-screen layout">Close</button>
      </div>
      <img src="${escapeHtml(terrainImageSource(layout))}" alt="Full-screen battlefield layout ${escapeHtml(layout.option)}" data-layout-fullscreen-image>`;
    viewer.hidden = false;
    const closeFullscreen = () => {
      viewer.hidden = true;
      viewer.innerHTML = "";
    };
    viewer.querySelector("[data-layout-fullscreen-close]").onclick = closeFullscreen;
    viewer.onclick = event => { if (event.target === viewer) closeFullscreen(); };
    bindDoubleTap(viewer.querySelector("[data-layout-fullscreen-image]"), closeFullscreen);
    viewer.querySelector("[data-layout-fullscreen-close]").focus();
  }

  function openLayoutPicker(rosterId, roster) {
    const options = terrainOptionsForSession();
    const matchup = `${session.setup.yourDispositionName} × ${session.setup.opponentDispositionName}`;
    if (options.length !== 3) {
      modal.innerHTML = `<div class="playScorePanel"><span class="playModeEyebrow">BATTLEFIELD LAYOUT</span><h2>Layouts unavailable</h2><p>No complete A/B/C layout set was found for ${escapeHtml(matchup)}.</p><div class="playModalActions"><button type="button" data-layout-back>Back to setup</button><button type="button" data-layout-cancel>Cancel</button></div></div>`;
      modal.querySelector("[data-layout-back]").onclick = () => { session = null; openSetup(rosterId, roster); };
      modal.querySelector("[data-layout-cancel]").onclick = close;
      return;
    }
    const sides = terrainPlayerSides(options[0]);
    modal.innerHTML = `
      <form class="playLayoutPanel">
        <header class="playLayoutHeader">
          <div><span class="playModeEyebrow">BATTLEFIELD LAYOUT</span><h2>Choose Layout A, B, or C</h2><p>${escapeHtml(matchup)}</p></div>
          <div class="playLayoutPlayerSides"><b>${escapeHtml(session.setup.yourName)}: ${sides.you} side</b><span>${escapeHtml(session.setup.opponentName)}: ${sides.opponent} side</span></div>
        </header>
        <div class="playLayoutDispositionKey">
          <span class="red"><b>Red · ${escapeHtml(options[0].redDisposition.name)}</b><small>${escapeHtml(options[0].redDisposition.mission)}</small></span>
          <span class="blue"><b>Blue · ${escapeHtml(options[0].blueDisposition.name)}</b><small>${escapeHtml(options[0].blueDisposition.mission)}</small></span>
        </div>
        <div class="playLayoutChoices">
          ${options.map(item => `<button type="button" class="playLayoutChoice" data-layout-id="${escapeHtml(item.id)}" aria-pressed="false"><strong>Layout ${escapeHtml(item.option)}</strong><img src="${escapeHtml(terrainImageSource(item))}" alt="${escapeHtml(matchup)} layout ${escapeHtml(item.option)}"></button>`).join("")}
        </div>
        <p class="playLayoutZoomHint">Double-tap any map to view it full screen.</p>
        <div class="playModalActions"><button type="button" data-layout-back>Back to setup</button><button class="playPrimaryButton" type="submit" data-confirm-layout disabled>Enter Game</button></div>
        <div class="playLayoutFullscreen" data-layout-fullscreen hidden role="dialog" aria-modal="true" aria-label="Full-screen battlefield layout"></div>
      </form>`;
    const form = modal.querySelector("form");
    let selectedId = "";
    for (const button of modal.querySelectorAll("[data-layout-id]")) button.onclick = () => {
      selectedId = button.dataset.layoutId;
      for (const choice of modal.querySelectorAll("[data-layout-id]")) {
        const selected = choice.dataset.layoutId === selectedId;
        choice.classList.toggle("selected", selected);
        choice.setAttribute("aria-pressed", String(selected));
      }
      modal.querySelector("[data-confirm-layout]").disabled = false;
    };
    for (const image of modal.querySelectorAll("[data-layout-id] img")) {
      const layout = options.find(item => item.id === image.closest("[data-layout-id]").dataset.layoutId);
      bindDoubleTap(image, () => openLayoutFullscreen(layout, form));
    }
    modal.querySelector("[data-layout-back]").onclick = () => { session = null; openSetup(rosterId, roster); };
    form.onsubmit = event => {
      event.preventDefault();
      const selected = options.find(item => item.id === selectedId);
      if (!selected) return;
      const selectedSides = terrainPlayerSides(selected);
      session.setup.terrainLayout = {
        id: selected.id,
        option: selected.option,
        image: terrainImageSource(selected),
        sourceDocument: window.ArcadienTerrainLayouts?.sourceDocument,
        sourceVersion: window.ArcadienTerrainLayouts?.sourceVersion,
        imageSha256: selected.sha256,
        sourcePage: selected.sourcePage,
        redDisposition: structuredClone(selected.redDisposition),
        blueDisposition: structuredClone(selected.blueDisposition),
        yourSide: selectedSides.you,
        opponentSide: selectedSides.opponent
      };
      persist();
      closeModal();
      showShell();
    };
  }

  function createSession(rosterId, roster, setup) {
    const yourDisposition = (roster.forceDispositions || []).find(item => item.id === setup.yourDisposition);
    const opponentDisposition = (roster.forceDispositions || []).find(item => item.id === setup.opponentDisposition);
    const state = {
      schemaVersion: 6,
      rosterId,
      status: "active",
      startedAt: new Date().toISOString(),
      roster: structuredClone(roster),
      setup: {
        yourName: setup.yourName || "You",
        opponentName: setup.opponentName || "Opponent",
        firstTurn: null,
        yourFaction: setup.yourFaction || factionLabel(roster.subfaction || roster.faction),
        opponentFaction: setup.opponentFaction || "",
        yourDispositionId: yourDisposition?.id || "",
        yourDispositionName: yourDisposition?.name || "",
        opponentDispositionId: opponentDisposition?.id || "",
        opponentDispositionName: opponentDisposition?.name || "",
        missionMode: {
          you: roster.crusade && setup.yourMissionMode === "agendas" ? "agendas" : setup.yourMissionMode === "fixed" ? "fixed" : "tactical",
          opponent: setup.opponentMissionMode === "fixed" ? "fixed" : "tactical"
        }
      },
      round: 1,
      turn: null,
      phase: "Command",
      cp: { you: 1, opponent: 1 },
      cpAwarded: [],
      cpHistory: [],
      ledger: [],
      stratagemUses: [],
      abilityUses: [],
      battleShockedGroups: {},
      katahState: {},
      katahCommandPhases: [],
      decks: {
        you: createDeck(setup.yourMissionMode, [setup.yourFixedOne, setup.yourFixedTwo]),
        opponent: createDeck(setup.opponentMissionMode, [setup.opponentFixedOne, setup.opponentFixedTwo])
      },
      modelState: createModelState(roster),
      undoHistory: [],
      agendaProgress: {},
      notes: ""
    };
    return state;
  }

  function createDeck(mode = "tactical", fixedIds = []) {
    if (mode === "agendas") return { mode: "agendas", draw: [], hand: [], discard: [] };
    if (mode === "fixed") {
      const hand = fixedIds.filter((id, index, values) => FIXED_CARDS.some(item => item.id === id) && values.indexOf(id) === index).slice(0, 2);
      return { mode: "fixed", draw: [], hand, discard: [] };
    }
    return { mode: "tactical", draw: shuffle(CARDS.map(item => item.id)), hand: [], discard: [] };
  }

  function createModelState(roster) {
    const output = {};
    for (const entry of roster.rosterEntries || []) {
      for (const model of trackingModels(entry)) {
        const wounds = modelWounds(entry, model);
        for (let index = 0; index < Number(model.count || 0); index += 1) {
          output[`${entry.instanceId}:${model.id}:${index}`] = wounds;
        }
      }
    }
    return output;
  }

  function trackingModels(entry) {
    const explicit = (entry.models || []).filter(model => Number(model.count || 0) > 0);
    if (explicit.length) return explicit;
    const count = Math.max(1, Number(entry.unitSize?.current || 1) || 1);
    const profile = entry.configured?.units?.[0] || null;
    const equipment = (entry.configured?.weapons || []).map(weapon => String(weapon.name || "")).filter(Boolean);
    return [{ id: "implicit-model", name: entry.name || profile?.name || "Model", count, equipment }];
  }

  function modelWounds(entry, model = null) {
    if (Number(model?.wounds) > 0) return Number(model.wounds);
    const profiles = entry.configured?.units || [];
    const modelName = normalize(model?.name);
    const unitProfile = modelName ? [...profiles].sort((a, b) => profileMatchScore(b, modelName) - profileMatchScore(a, modelName))[0] : profiles[0] || null;
    const chars = unitProfile?.characteristics || {};
    return Math.max(1, Number(chars.W || chars.Wounds || chars.wounds || 1) || 1);
  }

  function profileMatchScore(profile, modelName) {
    const profileName = normalize(profile?.name);
    if (!profileName || !modelName) return 0;
    if (profileName === modelName) return 1000 + profileName.length;
    if (modelName.includes(profileName) || profileName.includes(modelName)) return 100 + Math.min(profileName.length, modelName.length);
    return profileName.split(" ").filter(word => modelName.includes(word)).join("").length;
  }

  function normalizeSession() {
    const previousSchema = Number(session.schemaVersion || 1);
    session.ledger ||= [];
    session.cp ||= { you: 0, opponent: 0 };
    session.cpAwarded ||= [];
    session.cpHistory ||= [];
    session.setup.yourFaction ||= factionLabel(session.roster.subfaction || session.roster.faction);
    session.setup.opponentFaction ||= "";
    const awaitingFirstTurn = previousSchema >= 6 && !PLAYERS.includes(session.setup.firstTurn);
    if (!awaitingFirstTurn) {
      session.setup.firstTurn = PLAYERS.includes(session.setup.firstTurn)
        ? session.setup.firstTurn
        : openingPlayerForSession();
    }
    session.decks ||= { you: createDeck(), opponent: createDeck() };
    session.stratagemUses ||= [];
    session.abilityUses ||= [];
    session.agendaProgress ||= {};
    const migratingKatah = !session.katahState;
    session.katahState ||= {};
    session.katahCommandPhases ||= [];
    if (migratingKatah && PLAYERS.includes(session.setup.firstTurn)) {
      // Existing games have no historical Ka'tah selections. Start ready after
      // the first own Command phase; the correction control handles prior uses.
      if (session.round > 1 || session.turn === "you" || session.setup.firstTurn === "you") {
        for (const group of playRosterGroups().filter(hasKatah)) session.katahState[group.id] = { ready: true };
        session.katahCommandPhases.push(String(session.turn === "you" || session.setup.firstTurn === "you" ? session.round : session.round - 1));
      }
    }
    session.battleShockedGroups ||= {};
    session.undoHistory = Array.isArray(session.undoHistory) ? session.undoHistory : [];
    session.setup.missionMode ||= { you: session.decks.you?.mode || "tactical", opponent: session.decks.opponent?.mode || "tactical" };
    for (const player of PLAYERS) {
      session.decks[player] ||= createDeck();
      session.decks[player].mode ||= session.setup.missionMode[player] || "tactical";
      session.setup.missionMode[player] = session.decks[player].mode;
    }
    session.modelState ||= createModelState(session.roster);
    const untouchedLegacyOpening = session.status === "active"
      && previousSchema < 2
      && session.round === 1
      && session.phase === "Command"
      && session.ledger.length === 0
      && session.cpHistory.length === 0
      && Number(session.cp.you || 0) === 0
      && Number(session.cp.opponent || 0) === 0;
    if (untouchedLegacyOpening) {
      session.cp = { you: 1, opponent: 1 };
      const openingTurn = session.turn === "opponent" ? "opponent" : "you";
      const openingKey = `1:${openingTurn}`;
      if (!session.cpAwarded.includes(openingKey)) session.cpAwarded.push(openingKey);
      session.cpHistory = PLAYERS.map(player => ({ id: uid(), round: 1, turn: openingTurn, player, amount: 1, reason: "Starting CP" }));
    }
    pruneUndoHistory();
    session.schemaVersion = 6;
  }

  function undoStateSnapshot() {
    return Object.fromEntries(UNDO_FIELDS.map(field => [field, structuredClone(session[field])]));
  }

  function pruneUndoHistory() {
    if (!session) return;
    const round = Number(session.round || 1);
    session.undoHistory = (Array.isArray(session.undoHistory) ? session.undoHistory : [])
      .filter(item => item && Number(item.round) === round && item.state && typeof item.state === "object")
      .slice(-MAX_UNDO_ACTIONS);
  }

  function recordUndo(label) {
    if (!session || session.status !== "active") return;
    pruneUndoHistory();
    session.undoHistory.push({ id: uid(), round: session.round, label, state: undoStateSnapshot() });
    session.undoHistory = session.undoHistory.slice(-MAX_UNDO_ACTIONS);
  }

  function undoLastAction() {
    if (!session || session.status !== "active") return;
    pruneUndoHistory();
    const entry = session.undoHistory.pop();
    if (!entry) return;
    const remaining = session.undoHistory;
    for (const field of UNDO_FIELDS) session[field] = structuredClone(entry.state[field]);
    session.undoHistory = remaining;
    session.katahState ||= {};
    session.katahCommandPhases ||= [];
    persist();
    closeModal();
    render();
  }

  function persist() {
    if (!session) return;
    pruneUndoHistory();
    const all = sessions();
    all[session.rosterId] = session;
    writeStore(STORAGE_KEY, all);
  }

  function render() {
    if (!session) return;
    const restoreView = window.ArcadienViewState?.capture(content);
    const endButton = document.getElementById("playModeEnd");
    if (endButton) endButton.textContent = session.status === "final" ? "Scorecard" : "End Game";
    pruneUndoHistory();
    if (undoButton) {
      const latest = session.undoHistory[session.undoHistory.length - 1];
      undoButton.disabled = session.status !== "active" || !latest;
      undoButton.textContent = "Undo";
      undoButton.title = latest ? `Undo: ${latest.label}` : "No actions to undo in this round";
    }
    for (const button of nav.querySelectorAll("button")) button.classList.toggle("active", button.dataset.playView === currentView);
    content.classList.toggle("playOpponentHand", currentView === "missions" && missionPlayer === "opponent");
    if (currentView === "battle") renderBattle();
    if (currentView === "missions") renderMissions();
    if (currentView === "army") renderArmy();
    if (currentView === "stratagems") renderStratagemReview();
    if (currentView === "ledger") renderLedger();
    if (session.roster?.crusade && ["battle", "army", "ledger"].includes(currentView)) {
      content.insertAdjacentHTML("afterbegin", renderDeathGuardBattle()+renderCrusadeAgendas()); bindCrusadeAgendas();
      const activate=content.querySelector("[data-pathogen-activate]");if(activate)activate.onclick=()=>{const next=window.ArcadienDeathGuard.activatePathogen(session);recordUndo("Activate Alchemical Pathogen");session.deathGuardBattle=next.deathGuardBattle;persist();render();};
    }
    restoreView?.();
  }

  function renderDeathGuardBattle() {
    const recipe=session.roster?.crusade?.deathGuard,D=window.ArcadienDeathGuard;if(!recipe||!D)return '';
    const active=D.pathogenActive(session),activation=session.deathGuardBattle?.activation,disabled=session.status!=='active'||session.turn!=='you'||session.phase!=='Command'||activation?.command===D.ownCommandIndex(session);
    return `<section class="playCrusadeAgendas"><header><small>DEATH GUARD · LOCKED BATTLE RECIPE</small><h2>Alchemical Pathogen · ${active?'ACTIVE':'Inactive'}</h2></header><p>Duration ${recipe.duration} · Potency ${recipe.potency}/7${active?' · expires at the start of your Command phase '+(activation.command+activation.duration):''}</p><button data-pathogen-activate ${disabled?'disabled':''}>Activate in your Command phase</button>${(recipe.properties||[]).map(p=>`<details class="playCrusadeAgenda"><summary>${escapeHtml(p.name)}</summary><p>${escapeHtml(p.effect)}</p>${p.drawback?`<p>Drawback${p.suppressed?' (suppressed)':''}: ${escapeHtml(p.drawback)}</p>`:''}</details>`).join('')}${(recipe.temporaryTraits||[]).map(t=>`<details class="playCrusadeAgenda"><summary>Wretched Might · ${escapeHtml(session.roster.crusade.units.find(u=>u.id===t.unitId)?.name||'Poxwalkers')} · ${escapeHtml(t.name)}</summary><p>${escapeHtml(t.description)}</p></details>`).join('')}${(recipe.blessings||[]).map(b=>`<details class="playCrusadeAgenda"><summary>${escapeHtml(b.name)}</summary><p>${escapeHtml(b.description)}</p></details>`).join('')}</section>`;
  }

  function renderCrusadeAgendas() {
    const crusade = session.roster.crusade;
    if (!crusade) return "";
    const pact=crusade.pact,K=window.ArcadienKroot;
    return `<section class="playCrusadeAgendas"><header><small>CRUSADE · ${escapeHtml(crusade.forceName)}</small><h2>Battle agendas</h2></header>${pact&&K?`<p><b>${escapeHtml(K.tables.task[pact.task-1])} · ${pact.points}/${K.target(pact)}</b> · ${escapeHtml(K.setbacks[pact.setback-1]||"No setback")}</p>`:""}<p>Track each unit's tally and notes. Confirm XP in the Order of Battle after the game.</p>${(crusade.agendas || []).map(agenda => {
      const progress = session.agendaProgress?.[agenda.id] || {}, disabled = session.status === "final" ? "disabled" : "";
      return `<details class="playCrusadeAgenda"><summary>${escapeHtml(agenda.name)}<small>${escapeHtml(agenda.source || "Custom")}</small></summary>${window.ArcadienCrusades?.formatRules ? window.ArcadienCrusades.formatRules(agenda.blocks,agenda.description) : `<p>${escapeHtml(agenda.description)}</p>`}<div class="playAgendaTallies">${(crusade.units || []).map(unit=>`<label>${escapeHtml(unit.name)}<input aria-label="${escapeHtml(agenda.name)} tally for ${escapeHtml(unit.name)}" type="number" min="0" max="1000000" step="1" value="${Number(progress.tallies?.[unit.id] || 0)}" data-agenda="${escapeHtml(agenda.id)}" data-agenda-unit="${escapeHtml(unit.id)}" ${disabled}></label>`).join("")}</div><label>Agenda notes<textarea data-agenda="${escapeHtml(agenda.id)}" data-agenda-notes ${disabled}>${escapeHtml(progress.notes || "")}</textarea></label></details>`;
    }).join("")}</section>`;
  }

  function bindCrusadeAgendas() {
    for (const input of content.querySelectorAll("[data-agenda]")) input.oninput = input.onchange = () => {
      if (session.status !== "active") return;
      const agendaId = input.dataset.agenda;
      if (!session.roster.crusade.agendas.some(item=>item.id===agendaId)) return;
      const value = Number(input.value);
      if (input.dataset.agendaUnit && (!Number.isSafeInteger(value) || value < 0 || value > 1000000)) { input.reportValidity(); return; }
      const existing = session.agendaProgress?.[agendaId];
      if (input.dataset.agendaUnit ? Number(existing?.tallies?.[input.dataset.agendaUnit] || 0) === value : (existing?.notes || "") === input.value) return;
      recordUndo("Update agenda tally or notes");
      session.agendaProgress ||= {};
      const progress = session.agendaProgress[agendaId] ||= {tallies:{},notes:""};
      if (input.dataset.agendaUnit) { progress.tallies ||= {}; progress.tallies[input.dataset.agendaUnit] = value; }
      else progress.notes = input.value;
      persist();
    };
  }

  function renderBattle() {
    if (!PLAYERS.includes(session.setup.firstTurn)) {
      renderFirstTurnSelection();
      return;
    }
    const yourVp = totalVp("you");
    const opponentVp = totalVp("opponent");
    content.innerHTML = `
      <section class="playBattleHero">
        <div class="playRoundControl"><small>BATTLE ROUND</small><select data-state="round">${[1,2,3,4,5].map(n => `<option ${n === session.round ? "selected" : ""}>${n}</option>`).join("")}</select></div>
        <div class="playPhaseTitle"><span>${session.turn === "you" ? "YOUR TURN" : `${escapeHtml(session.setup.opponentName.toUpperCase())}'S TURN`}</span><strong>${escapeHtml(session.phase)} Phase</strong></div>
        <button class="playNextButton" type="button" data-next>Next ›</button>
      </section>
      <div class="playStateSelectors">
        <label>Turn<select data-state="turn"><option value="you" ${session.turn === "you" ? "selected" : ""}>Your turn</option><option value="opponent" ${session.turn === "opponent" ? "selected" : ""}>Opponent's turn</option></select></label>
        <label>Phase<select data-state="phase">${PHASES.map(value => `<option ${value === session.phase ? "selected" : ""}>${value}</option>`).join("")}</select></label>
      </div>
      ${renderBattleShockReminder()}
      <section class="playScoreboard">
        ${playerScore("you", yourVp)}
        <div class="playScoreDivider">${yourVp === opponentVp ? "TIED" : yourVp > opponentVp ? "LEADING" : "TRAILING"}</div>
        ${playerScore("opponent", opponentVp)}
      </section>
      <section class="playRoundCaps">
        ${roundCapCard("you")}
        ${roundCapCard("opponent")}
      </section>
      <section class="playPrimaryStrip">
        ${primaryCard("you")}
        ${primaryCard("opponent")}
      </section>
      ${renderTerrainLayoutShortcut()}
      <button class="playScoreShortcut" type="button" data-open-missions>Open secondary hands</button>`;
    bindBattle();
  }

  function renderFirstTurnSelection() {
    content.innerHTML = `
      <section class="playFirstTurnSetup">
        <span class="playModeEyebrow">DEPLOYMENT COMPLETE</span>
        <h2>Roll for first turn</h2>
        <p>After both armies are deployed, roll off and select who takes the first turn.</p>
        <div class="playFirstTurnChoices">
          <button class="playPrimaryButton" type="button" data-first-turn="you">${escapeHtml(session.setup.yourName)} goes first</button>
          <button type="button" data-first-turn="opponent">${escapeHtml(session.setup.opponentName)} goes first</button>
        </div>
      </section>
      ${renderTerrainLayoutShortcut()}`;
    for (const button of content.querySelectorAll("[data-first-turn]")) {
      button.onclick = () => selectFirstTurn(button.dataset.firstTurn);
    }
    content.querySelector("[data-view-layout]")?.addEventListener("click", openSelectedTerrainLayout);
  }

  function selectFirstTurn(player) {
    if (!PLAYERS.includes(player) || PLAYERS.includes(session.setup.firstTurn)) return;
    session.setup.firstTurn = player;
    session.turn = player;
    session.phase = "Command";
    session.cpAwarded = [`1:${player}`];
    refreshKatah();
    session.cpHistory = PLAYERS.map(cpPlayer => ({ id: uid(), round: 1, turn: player, player: cpPlayer, amount: 1, reason: "Starting CP" }));
    persist();
    render();
  }

  function playerScore(player, vp) {
    const name = player === "you" ? session.setup.yourName : session.setup.opponentName;
    return `<div class="playPlayerScore ${player}"><small>${escapeHtml(name)}</small><strong>${vp}</strong><span>VP</span><div class="playCpControl"><button data-cp-player="${player}" data-cp-delta="-1">−</button><b>${session.cp[player]} CP</b><button data-cp-player="${player}" data-cp-delta="1">+</button></div></div>`;
  }

  function roundCapCard(player) {
    const primary = roundVp(player, "primary");
    const secondary = roundVp(player, "secondary");
    const primaryGame = categoryVp(player, "primary");
    const secondaryGame = categoryVp(player, "secondary");
    const name = player === "you" ? session.setup.yourName : session.setup.opponentName;
    return `<div class="playRoundCapPlayer ${player}"><header><b>${escapeHtml(name)}</b><small>ROUND ${session.round}</small></header><span><em style="--fill:${primary / ROUND_CATEGORY_CAP}"><b>Primary</b><strong>${primary}/${ROUND_CATEGORY_CAP} round · ${primaryGame}/${GAME_CATEGORY_CAP} game</strong></em><em style="--fill:${secondary / ROUND_CATEGORY_CAP}"><b>Secondary</b><strong>${secondary}/${ROUND_CATEGORY_CAP} round · ${secondaryGame}/${GAME_CATEGORY_CAP} game</strong></em></span></div>`;
  }

  function primaryCard(player) {
    const mission = player === "you" ? session.setup.yourPrimary : session.setup.opponentPrimary;
    return `<article class="playPrimaryMission"><small>${player === "you" ? "YOUR PRIMARY" : "OPPONENT PRIMARY"}</small><b>${escapeHtml(mission?.name || "Primary Mission")}</b>${mission?.errataText ? `<details><summary>Updated mission rules</summary><p>${escapeHtml(mission.errataText)}</p></details>` : ""}<button data-primary-score="${player}">Score</button>${mission?.cardImages?.front ? `<button class="playTextButton" data-view-image="${escapeHtml(mission.cardImages.front)}">View card</button>` : ""}</article>`;
  }

  function renderTerrainLayoutShortcut() {
    const layout = session.setup.terrainLayout;
    if (!layout?.image) return "";
    return `<button class="playTerrainLayoutShortcut" type="button" data-view-layout><span><small>BATTLEFIELD LAYOUT</small><b>Layout ${escapeHtml(layout.option)}</b></span><span>View map ›</span></button>`;
  }

  function bindBattle() {
    content.querySelector("[data-next]").onclick = nextPhase;
    for (const select of content.querySelectorAll("[data-state]")) select.onchange = () => setBattleState(select.dataset.state, select.value);
    for (const button of content.querySelectorAll("[data-cp-player]")) button.onclick = () => changeCp(button.dataset.cpPlayer, Number(button.dataset.cpDelta));
    for (const button of content.querySelectorAll("[data-primary-score]")) button.onclick = () => openPrimaryScoreModal(button.dataset.primaryScore);
    for (const button of content.querySelectorAll("[data-view-image]")) button.onclick = () => openImage(button.dataset.viewImage);
    content.querySelector("[data-view-layout]")?.addEventListener("click", openSelectedTerrainLayout);
    content.querySelector("[data-open-missions]").onclick = () => { currentView = "missions"; render(); };
  }

  function setBattleState(field, value) {
    const nextValue = field === "round" ? Math.max(1, Math.min(5, Number(value))) : value;
    if (session[field] === nextValue) return;
    recordUndo(`Change ${field}`);
    if (field === "round") session.round = nextValue;
    if (field === "turn") session.turn = nextValue;
    if (field === "phase") session.phase = nextValue;
    if (session.phase === "Command") { awardCommandCp(); refreshKatah(); }
    persist();
    render();
  }

  function nextPhase() {
    recordUndo("Advance phase");
    const index = PHASES.indexOf(session.phase);
    if (index < PHASES.length - 1) session.phase = PHASES[index + 1];
    else {
      session.phase = "Command";
      const next = nextBattleTurn(session.round, session.turn, session.setup.firstTurn);
      session.turn = next.turn;
      session.round = next.round;
      awardCommandCp();
      refreshKatah();
    }
    persist();
    render();
  }

  function openingPlayerForSession() {
    const openingAward = (session.cpAwarded || []).find(key => /^1:(you|opponent)$/.test(String(key)));
    if (openingAward) return openingAward.split(":")[1];
    const openingHistory = (session.cpHistory || []).find(item => Number(item?.round) === 1 && PLAYERS.includes(item?.turn));
    return openingHistory?.turn || (PLAYERS.includes(session.turn) ? session.turn : "you");
  }

  function nextBattleTurn(round, turn, firstTurn) {
    const openingTurn = firstTurn === "opponent" ? "opponent" : "you";
    const nextTurn = turn === "you" ? "opponent" : "you";
    return {
      turn: nextTurn,
      round: Math.min(5, Number(round || 1) + (nextTurn === openingTurn ? 1 : 0))
    };
  }

  function awardCommandCp() {
    const key = `${session.round}:${session.turn}`;
    if (session.cpAwarded.includes(key)) return;
    session.cpAwarded.push(key);
    for (const player of PLAYERS) {
      session.cp[player] += 1;
      session.cpHistory.push({ id: uid(), round: session.round, turn: session.turn, player, amount: 1, reason: "Command phase" });
    }
  }

  function changeCp(player, delta) {
    const nextCp = Math.max(0, Number(session.cp[player] || 0) + delta);
    if (nextCp === session.cp[player]) return;
    recordUndo(`${delta > 0 ? "Add" : "Spend"} CP`);
    session.cp[player] = nextCp;
    session.cpHistory.push({ id: uid(), round: session.round, turn: session.turn, player, amount: delta, reason: "Manual adjustment" });
    persist();
    render();
  }

  function renderMissions() {
    if (missionPlayer === "you" && session.decks.you.mode === "agendas") {
      content.innerHTML = renderCrusadeAgendas() + `<button data-opponent-missions>Opponent missions</button>`;
      bindCrusadeAgendas();
      content.querySelector("[data-opponent-missions]").onclick = () => { missionPlayer = "opponent"; render(); };
      return;
    }
    const deck = session.decks[missionPlayer];
    const fixed = deck.mode === "fixed";
    content.innerHTML = `
      <div class="playPlayerTabs"><button data-mission-player="you" class="${missionPlayer === "you" ? "active" : ""}">Your hand</button><button data-mission-player="opponent" class="${missionPlayer === "opponent" ? "active" : ""}">${escapeHtml(session.setup.opponentName)}'s hand</button></div>
      <div class="playMissionModeBadge ${fixed ? "fixed" : "tactical"}"><b>${fixed ? "FIXED" : "TACTICAL"} MISSIONS</b><span>${fixed ? "Selected missions remain active after scoring." : "Scored missions are automatically discarded."}</span></div>
      ${fixed ? "" : `<section class="playDeckControls">
        <button class="playDeck" data-draw ${deck.draw.length ? "" : "disabled"}><span>${deck.draw.length}</span><b>Tap to draw</b><small>Random card</small></button>
        <div><button data-select-card>Select a card</button><button data-reshuffle>Reshuffle discards</button><small>${deck.discard.length} discarded</small></div>
      </section>`}
      <section class="playActiveHand">
        <header><div><small>ACTIVE SECONDARIES</small><h2>${deck.hand.length} in hand</h2></div><b>${roundVp(missionPlayer, "secondary")}/${ROUND_CATEGORY_CAP} round · ${categoryVp(missionPlayer, "secondary")}/${GAME_CATEGORY_CAP} game</b></header>
        ${deck.hand.length ? deck.hand.map(id => renderSecondaryCard(missionPlayer, id)).join("") : `<div class="playEmptyHand">${fixed ? "No Fixed missions selected." : "Draw randomly or select a card from a physical hand."}</div>`}
      </section>`;
    for (const button of content.querySelectorAll("[data-mission-player]")) button.onclick = () => { missionPlayer = button.dataset.missionPlayer; render(); };
    if (!fixed) {
      content.querySelector("[data-draw]").onclick = () => drawCard(missionPlayer);
      content.querySelector("[data-select-card]").onclick = () => openCardPicker(missionPlayer);
      content.querySelector("[data-reshuffle]").onclick = () => reshuffle(missionPlayer);
    }
    for (const button of content.querySelectorAll("[data-score-card]")) button.onclick = () => {
      const cardData = cardById.get(button.dataset.scoreCard);
      addScore(missionPlayer, "secondary", cardData.title, Number(button.dataset.scoreValue), { cardId: cardData.id });
    };
    for (const button of content.querySelectorAll("[data-discard-card]")) button.onclick = () => discardCard(missionPlayer, button.dataset.discardCard);
    for (const image of content.querySelectorAll(".playMissionImage")) image.onclick = () => openImage(image.src);
  }

  function renderSecondaryCard(player, id) {
    const item = cardById.get(id);
    if (!item) return "";
    const fixed = session.decks[player].mode === "fixed";
    const scores = fixed ? item.fixedScores : item.tacticalScores;
    const capped = scoreAllowance(player, "secondary") <= 0;
    return `<article class="playMissionCard ${fixed ? "fixed" : "tactical"}"><img class="playMissionImage" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}"><div><small>${fixed ? "FIXED" : "TACTICAL"} SECONDARY</small><h3>${escapeHtml(item.title)}</h3><div class="playCardScores">${scores.map(score => `<button data-score-card="${item.id}" data-score-value="${score}" ${capped ? "disabled" : ""}>+${score} VP</button>`).join("")}</div>${fixed ? `<span class="playFixedActive">Remains active when scored</span>` : `<button class="playDiscardButton" data-discard-card="${item.id}">Discard</button>`}</div></article>`;
  }

  function drawCard(player) {
    const deck = session.decks[player];
    const id = deck.draw[0];
    if (!id) return;
    recordUndo("Draw secondary");
    deck.draw.shift();
    deck.hand.push(id);
    persist(); render();
  }

  function discardCard(player, id) {
    const deck = session.decks[player];
    if (!deck.hand.includes(id)) return;
    recordUndo("Discard secondary");
    deck.hand = deck.hand.filter(item => item !== id);
    if (!deck.discard.includes(id)) deck.discard.push(id);
    persist(); render();
  }

  function reshuffle(player) {
    const deck = session.decks[player];
    if (!deck.discard.length) return;
    recordUndo("Reshuffle secondaries");
    deck.draw.push(...shuffle(deck.discard));
    deck.discard = [];
    persist(); render();
  }

  function openCardPicker(player) {
    const deck = session.decks[player];
    const available = CARDS.filter(item => deck.draw.includes(item.id) || deck.discard.includes(item.id));
    modal.hidden = false;
    modal.innerHTML = `<div class="playPickerPanel"><h2>Select secondary</h2><label>Search<input type="search" data-card-search placeholder="Card name"></label><div class="playCardPickerList">${available.map(item => `<button data-pick-card="${item.id}"><span>${escapeHtml(item.title)}</span><small>${item.scores.join(" / ")} VP</small></button>`).join("")}</div><div class="playModalActions"><button data-close>Cancel</button></div></div>`;
    modal.querySelector("[data-close]").onclick = closeModal;
    modal.querySelector("[data-card-search]").oninput = event => {
      const query = normalize(event.target.value);
      for (const button of modal.querySelectorAll("[data-pick-card]")) button.hidden = !normalize(button.textContent).includes(query);
    };
    for (const button of modal.querySelectorAll("[data-pick-card]")) button.onclick = () => {
      const id = button.dataset.pickCard;
      if (deck.hand.includes(id)) return;
      recordUndo("Select secondary");
      deck.draw = deck.draw.filter(item => item !== id);
      deck.discard = deck.discard.filter(item => item !== id);
      if (!deck.hand.includes(id)) deck.hand.push(id);
      persist(); closeModal(); render();
    };
  }

  function openPrimaryScoreModal(player) {
    const mission = player === "you" ? session.setup.yourPrimary : session.setup.opponentPrimary;
    const source = mission?.name || "Primary Mission";
    const scored = roundVp(player, "primary");
    const gameScored = categoryVp(player, "primary");
    const remaining = scoreAllowance(player, "primary");
    const entries = session.ledger.filter(item => item.player === player && item.round === session.round && item.category === "primary");
    const cardImage = mission?.cardImages?.front || "";
    const cardBack = mission?.cardImages?.back || "";
    const hotspots = PRIMARY_SCORE_HOTSPOTS[primaryScoreKey(source)] || [];
    const hotspotButtons = hotspots.map(([top, value], index) => {
      const optionId = `${primaryScoreKey(source)}-${index}`;
      const count = entries.filter(item => item.scoreOptionId === optionId).length;
      return `<button type="button" class="playPrimaryScoreHotspot ${count ? "scored" : ""}" style="--hotspot-top:${top * 100}%" data-primary-hotspot="${optionId}" data-score-value="${value}" data-base-count="${count}" aria-label="Add ${value} VP to pending score" title="Add ${value} VP" ${remaining <= 0 ? "disabled" : ""}>${count ? `<span class="playPrimaryScoreCount">${count}×</span>` : ""}</button>`;
    }).join("");
    modal.hidden = false;
    modal.innerHTML = `<form class="playScorePanel playPrimaryScorePanel"><header><div><small>PRIMARY · ROUND ${session.round}</small><h2>${escapeHtml(source)}</h2><p>${escapeHtml(player === "you" ? session.setup.yourName : session.setup.opponentName)} · ${scored}/${ROUND_CATEGORY_CAP} this round · ${gameScored}/${GAME_CATEGORY_CAP} this game · ${remaining} available</p></div></header>${cardImage ? `<p class="playPrimaryScoreHint">Tap printed VP boxes to stage scoring, then confirm below.</p><div class="playPrimaryCardScorer"><img src="${escapeHtml(cardImage)}" alt="${escapeHtml(source)} mission card front">${hotspotButtons}${cardBack ? `<button type="button" class="playPrimaryFlip" data-flip-card>Flip to back</button>` : ""}</div>` : `<div class="playScoreChoices">${[1,2,3,4,5].map((value, index) => `<button type="button" data-primary-hotspot="fallback-${index}" data-score-value="${value}" data-base-count="0" ${remaining <= 0 ? "disabled" : ""}>+${value}<small>VP</small></button>`).join("")}</div>`}<div class="playPrimaryPending" data-primary-pending><b>No pending changes</b><span>Close cancels. Score confirms.</span></div><div class="playPrimaryScoreHistory"><b>This round</b>${entries.length ? entries.map(item => `<span>${escapeHtml(item.source)} <strong>${item.amount > 0 ? "+" : ""}${item.amount} VP</strong></span>`).join("") : `<span>No Primary scored yet.</span>`}</div><div class="playModalActions playPrimaryConfirmActions"><button type="button" data-close>Close</button><button type="submit" class="playPrimaryButton" data-confirm-primary disabled>Score</button></div></form>`;
    const form = modal.querySelector("form");
    const pending = [];
    const refreshPending = () => {
      const requested = pending.reduce((sum, item) => sum + item.value, 0);
      const applied = Math.min(requested, remaining);
      const overflow = Math.max(0, requested - applied);
      for (const button of form.querySelectorAll("[data-primary-hotspot]")) {
        const staged = pending.filter(item => item.optionId === button.dataset.primaryHotspot).length;
        const count = Number(button.dataset.baseCount || 0) + staged;
        button.classList.toggle("pending", staged > 0);
        button.classList.toggle("scored", count > 0);
        button.innerHTML = count ? `<span class="playPrimaryScoreCount">${count}×</span>` : "";
      }
      const pendingPanel = form.querySelector("[data-primary-pending]");
      pendingPanel.innerHTML = pending.length
        ? `<b>${pending.length} card tap${pending.length === 1 ? "" : "s"} pending · ${applied >= 0 ? "+" : ""}${applied} VP</b><span>${overflow ? `${overflow} overflow VP will be discarded. ` : ""}Close still cancels everything.</span>`
        : `<b>No pending changes</b><span>Close cancels. Score confirms.</span>`;
      const confirm = form.querySelector("[data-confirm-primary]");
      confirm.disabled = !pending.length;
      confirm.textContent = applied ? `Score ${applied > 0 ? "+" : ""}${applied} VP` : "Score";
    };
    modal.querySelector("[data-close]").onclick = closeModal;
    for (const button of form.querySelectorAll("[data-primary-hotspot]")) button.onclick = () => {
      pending.push({ optionId: button.dataset.primaryHotspot, value: Number(button.dataset.scoreValue) });
      refreshPending();
    };
    const flip = form.querySelector("[data-flip-card]");
    if (flip) flip.onclick = () => {
      const scorer = form.querySelector(".playPrimaryCardScorer");
      const image = scorer.querySelector("img");
      const showingBack = scorer.classList.toggle("showingBack");
      image.src = showingBack ? cardBack : cardImage;
      image.alt = `${source} mission card ${showingBack ? "back" : "front"}`;
      flip.textContent = showingBack ? "Flip to front" : "Flip to back";
    };
    form.onsubmit = event => {
      event.preventDefault();
      commitPrimaryScoreEdits(player, source, pending);
    };
  }

  function commitPrimaryScoreEdits(player, source, pending) {
    let appliedTotal = 0;
    let overflow = 0;
    const capLabel = scoreCapLabel(player, "primary");
    const applicable = pending.some(item => Math.min(item.value, scoreAllowance(player, "primary")) > 0);
    if (!applicable) return alert("No Primary score changes can be applied.");
    recordUndo("Score primary");
    for (const item of pending) {
      const amount = Math.min(item.value, scoreAllowance(player, "primary"));
      overflow += item.value - amount;
      if (!amount) continue;
      session.ledger.push({ id: uid(), player, round: session.round, category: "primary", source, amount, requestedAmount: item.value, scoreOptionId: item.optionId, createdAt: new Date().toISOString() });
      appliedTotal += amount;
    }
    if (!appliedTotal) return;
    persist(); closeModal(); render();
    showScoreFeedback(player, source, appliedTotal, { overflow, capLabel });
  }

  function addScore(player, category, source, amount, options = {}) {
    const current = roundVp(player, category);
    if (!amount) return options.reopenPrimary ? openPrimaryScoreModal(player) : closeModal();
    const requestedAmount = amount;
    const capLabel = scoreCapLabel(player, category);
    if (amount > 0) amount = Math.min(amount, scoreAllowance(player, category));
    if (current + amount < 0) return alert(`${category} scoring cannot fall below 0 VP in a battle round.`);
    if (!amount) return alert(`${category} is already capped at ${capLabel}.`);
    recordUndo(`Score ${category}`);
    const overflow = Math.max(0, requestedAmount - amount);
    session.ledger.push({ id: uid(), player, round: session.round, category, source, amount, requestedAmount, scoreOptionId: options.scoreOptionId || "", createdAt: new Date().toISOString() });
    let discarded = false;
    if (category === "secondary" && options.cardId && session.decks[player]?.mode !== "fixed") {
      const deck = session.decks[player];
      deck.hand = deck.hand.filter(id => id !== options.cardId);
      if (!deck.discard.includes(options.cardId)) deck.discard.push(options.cardId);
      discarded = true;
    }
    persist(); closeModal(); render();
    if (options.reopenPrimary) openPrimaryScoreModal(player);
    showScoreFeedback(player, source, amount, { discarded, fixed: category === "secondary" && session.decks[player]?.mode === "fixed", overflow, capLabel });
  }

  function showScoreFeedback(player, source, amount, options = {}) {
    shell.querySelector(".playScoreToast")?.remove();
    const toast = document.createElement("div");
    toast.className = "playScoreToast";
    toast.setAttribute("role", "status");
    const playerName = player === "you" ? session.setup.yourName : session.setup.opponentName;
    const detail = options.overflow ? `Capped at ${options.capLabel || `${ROUND_CATEGORY_CAP} VP this round`} · ${options.overflow} overflow VP discarded` : options.discarded ? "Scored and discarded" : options.fixed ? "Scored · Fixed mission remains active" : "Score recorded";
    toast.innerHTML = `<span>✓</span><div><strong>${amount > 0 ? "+" : ""}${amount} VP · ${escapeHtml(playerName)}</strong><b>${escapeHtml(source)}</b><small>${detail}</small></div>`;
    shell.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("visible"));
    setTimeout(() => {
      toast.classList.remove("visible");
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  function renderArmy() {
    const groups = playRosterGroups();
    const armyRules = session.roster?.armyRules || [];
    const detachments = session.roster?.detachments?.length
      ? session.roster.detachments
      : [session.roster?.detachment].filter(Boolean);
    const detachmentRules = detachments.flatMap(detachment =>
      (detachment.rules || []).map(rule => ({ rule, detachmentName: detachment.name || "Detachment" }))
    );
    const referenceRuleCount = armyRules.length + detachmentRules.length;
    content.innerHTML = `
      <div class="playRulesShelf"><button type="button" class="playRulesToggle ${armyReferenceOpen ? "active" : ""}" data-rules-toggle aria-expanded="${armyReferenceOpen}"><span>Rules</span><small>${referenceRuleCount}</small></button></div>
      <section class="playRulesReference" ${armyReferenceOpen ? "" : "hidden"}>
        <header class="playSectionHeading"><div><small>ARMY REFERENCE</small><h2>Army Rules</h2></div><span>${armyRules.length} ${armyRules.length === 1 ? "rule" : "rules"}</span></header>
        <section class="playArmyRules">${armyRules.length ? armyRules.map(renderPlayArmyRule).join("") : `<p class="playArmyRulesEmpty">No army rule text is available for this roster.</p>`}</section>
        <header class="playSectionHeading"><div><small>DETACHMENT REFERENCE</small><h2>Detachment Rules</h2></div><span>${detachmentRules.length} ${detachmentRules.length === 1 ? "rule" : "rules"}</span></header>
        <section class="playArmyRules playDetachmentRules">${detachmentRules.length ? detachmentRules.map(renderPlayDetachmentRule).join("") : `<p class="playArmyRulesEmpty">No detachment rule text is available for this roster.</p>`}</section>
      </section>
      ${[...new Set(groups.map(group => group.playCategory))].map(category => {
        const units = groups.filter(group => group.playCategory === category);
        return `<header class="playSectionHeading"><div><small>LOCKED LOADOUTS</small><h2>${escapeHtml(category === "Character" ? "Solo Characters" : category)}</h2></div><span>${units.length} ${units.length === 1 ? "unit" : "units"}</span></header>
          <section class="playArmyList">${units.map(renderArmyGroup).join("")}</section>`;
      }).join("")}`;
    content.querySelector("[data-rules-toggle]").onclick = () => {
      armyReferenceOpen = !armyReferenceOpen;
      renderArmy();
    };
    for (const button of content.querySelectorAll("[data-group]")) button.onclick = () => openUnit(button.dataset.group);
    for (const button of content.querySelectorAll("[data-summary-model-delta]")) button.onclick = event => {
      event.stopPropagation();
      changeModelWounds(button.dataset.modelId, Number(button.dataset.summaryModelDelta), { groupId: button.dataset.summaryGroup, summary: true });
    };
    for (const button of content.querySelectorAll("[data-summary-model-toggle]")) button.onclick = event => {
      event.stopPropagation();
      toggleModel(button.dataset.summaryModelToggle, Number(button.dataset.maxWounds), { groupId: button.dataset.summaryGroup, summary: true });
    };
    for (const button of content.querySelectorAll("[data-battleshock-toggle]")) button.onclick = event => {
      event.stopPropagation();
      toggleBattleShock(button.dataset.battleshockToggle);
    };
  }

  function renderPlayArmyRule(rule, index) {
    return renderPlayReferenceRule(rule, index, "ARMY RULE");
  }

  function renderPlayDetachmentRule(item, index) {
    return renderPlayReferenceRule(item.rule, index, "DETACHMENT RULE", item.detachmentName);
  }

  function renderPlayReferenceRule(rule, index, kind, source = "") {
    const tables = (rule.tables || []).map(table => `
      <section class="playArmyRuleTable">
        <h4>${escapeHtml(table.name || "Options")}</h4>
        <table>
          <thead><tr><th>${escapeHtml(table.dice || "Roll")}</th><th>${escapeHtml(table.name || "Result")}</th></tr></thead>
          <tbody>${(table.rows || []).map(row => `<tr><td>${escapeHtml(row.result || "")}</td><td><b>${escapeHtml(row.name || "")}</b>${row.description ? `<p>${formatRuleDescription(row.description)}</p>` : ""}</td></tr>`).join("")}</tbody>
        </table>
      </section>`).join("");
    const label = source ? `${kind} · ${source}` : kind;
    return `<details class="playArmyRule"><summary><span><small>${escapeHtml(label)}</small><b>${escapeHtml(rule.name || kind)}</b></span><strong>View rule</strong></summary><div class="playArmyRuleBody">${rule.description ? `<p>${formatRuleDescription(rule.description)}</p>` : ""}${tables}</div></details>`;
  }

  function renderBattleShockReminder() {
    if (session.turn !== "you" || session.phase !== "Command") return "";
    const affected = playRosterGroups().filter(group => groupStrengthState(group) === "halfStrength");
    if (!affected.length) return "";
    return `<aside class="playBattleShockReminder" role="status"><span aria-hidden="true">!</span><div><small>BATTLE-SHOCK STEP</small><b>${affected.length} ${affected.length === 1 ? "unit is" : "units are"} at or below Half-strength</b><p>${affected.map(group => escapeHtml(group.title)).join(" · ")}</p></div></aside>`;
  }

  function playRosterGroups() {
    const roster = session.roster;
    const entries = roster.rosterEntries || [];
    if (!entries.length) return orderPlayRosterGroups(roster.groupedPresentation || []);
    const byId = new Map(entries.map(entry => [entry.instanceId, entry]));
    const attachments = (roster.armyState?.attachments || []).filter(item => byId.has(item.leaderInstanceId) && byId.has(item.targetInstanceId));
    const presentation = roster.groupedPresentation || [];
    const used = new Set();
    const output = [];
    for (const bodyguard of entries) {
      const leaderIds = attachments.filter(item => item.targetInstanceId === bodyguard.instanceId).map(item => item.leaderInstanceId);
      if (!leaderIds.length) continue;
      const memberIds = [bodyguard.instanceId, ...leaderIds];
      const members = memberIds.map(id => byId.get(id)).filter(Boolean);
      const savedGroup = presentation.find(group => sameMemberSet(group.memberInstanceIds || group.members?.map(item => item.instanceId) || [], memberIds));
      output.push({
        id: savedGroup?.id || `attached:${bodyguard.instanceId}`,
        kind: "attached",
        title: savedGroup?.title || [bodyguard.name, ...members.slice(1).map(item => item.name)].filter(Boolean).join(" + "),
        totalPoints: Number(savedGroup?.totalPoints ?? members.reduce((total, item) => total + Number(item.points || 0), 0) + enhancementPointsForMembers(roster, memberIds)),
        memberInstanceIds: memberIds,
        members
      });
      memberIds.forEach(id => used.add(id));
    }
    for (const entry of entries) {
      if (used.has(entry.instanceId)) continue;
      const savedGroup = presentation.find(group => (group.memberInstanceIds || []).length === 1 && (group.memberInstanceIds || [])[0] === entry.instanceId);
      output.push({
        id: savedGroup?.id || `unit:${entry.instanceId}`,
        kind: "unit",
        title: savedGroup?.title || entry.name,
        totalPoints: Number(savedGroup?.totalPoints ?? Number(entry.points || 0) + enhancementPointsForMembers(roster, [entry.instanceId])),
        memberInstanceIds: [entry.instanceId],
        members: [entry]
      });
      used.add(entry.instanceId);
    }
    return orderPlayRosterGroups(output);
  }

  function orderPlayRosterGroups(groups) {
    const categories = window.CatalogueSections?.SECTION_ORDER || [];
    const entries = session.roster.rosterEntries?.length
      ? session.roster.rosterEntries : groups.flatMap(group => group.members || []);
    const byId = new Map(entries.map(entry => [entry.instanceId, entry]));
    const counts = new Map();
    for (const entry of byId.values()) {
      const key = normalize(entry.name);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const seen = new Map();
    const labels = new Map();
    const numbers = new Map();
    for (const entry of byId.values()) {
      const key = normalize(entry.name);
      const number = (seen.get(key) || 0) + 1;
      seen.set(key, number);
      if (counts.get(key) > 1) numbers.set(entry.instanceId, number);
      labels.set(entry.instanceId, `${entry.name}${counts.get(key) > 1 ? ` #${number}` : ""}`);
    }
    return groups.map(group => {
      const members = group.members?.length ? group.members
        : (group.memberInstanceIds || []).map(id => byId.get(id)).filter(Boolean);
      const combined = group.kind === "attached" || members.length > 1;
      const member = members[0] || {};
      const category = combined ? "Combined Units"
        : window.CatalogueSections?.sectionForUnit(member, member.keywords || member.categories || []) || "Units";
      const repeated = members.some(item => numbers.has(item.instanceId));
      const title = combined && repeated
        ? members.map(item => labels.get(item.instanceId) || item.name).join(" + ")
        : `${group.title || member.name || "Unit"}${!combined && numbers.has(member.instanceId) ? ` #${numbers.get(member.instanceId)}` : ""}`;
      return { ...group, title, baseTitle: group.baseTitle || group.title || member.name, playCategory: category };
    }).sort((left, right) => {
      const rank = group => group.playCategory === "Combined Units" ? -1
        : categories.includes(group.playCategory) ? categories.indexOf(group.playCategory) : categories.length;
      return rank(left) - rank(right) || left.title.localeCompare(right.title, undefined, { numeric: true, sensitivity: "base" });
    });
  }

  function enhancementPointsForMembers(roster, memberIds) {
    const ids = new Set(memberIds || []);
    return (roster.enhancements || []).reduce((total, enhancement) =>
      ids.has(enhancement.bearerInstanceId) ? total + Number(enhancement.points || 0) : total
    , 0);
  }

  function sameMemberSet(left, right) {
    if (left.length !== right.length) return false;
    const expected = new Set(right);
    return left.every(id => expected.has(id));
  }

  function hasKatah(group) {
    return unitRules(group).some(item => normalize(item.name) === "martial ka tah");
  }

  function katahReady(group) {
    return hasKatah(group) && session.katahState?.[group.id]?.ready === true;
  }

  function refreshKatah() {
    if (session.turn !== "you" || session.phase !== "Command") return;
    session.katahState ||= {};
    session.katahCommandPhases ||= [];
    const key = String(session.round);
    if (session.katahCommandPhases.includes(key)) return;
    session.katahCommandPhases.push(key);
    for (const group of playRosterGroups().filter(hasKatah)) session.katahState[group.id] = { ready: true };
  }

  function katahChoices(group) {
    const rule = unitRules(group).find(item => normalize(item.name) === "martial ka tah");
    if (!rule) return [];
    return [...rule.description.matchAll(/(?:^|\n\n)(DACATARAI|KAPTARIS|RENDAX|CONSERVAI|CALISTUS|SALVUS)\nWHEN: ([\s\S]*?)(?=\n\n[A-Z]+\nWHEN:|$)/g)]
      .map(match => {
        const name = match[1];
        const description = `WHEN: ${match[2]}`;
        const when = match[2].split("TARGET:")[0].trim();
        const phase = name === "CONSERVAI" ? "Command" : name === "CALISTUS" ? "Movement" : name === "SALVUS" ? "Shooting" : "Fight";
        const available = session.phase === phase && (phase === "Fight" || session.turn === "you");
        const detachments = session.roster.detachments || (session.roster.detachment ? [session.roster.detachment] : []);
        const bonuses = detachments.flatMap(detachment => (detachment.rules || [])
          .filter(item => normalize(item.name).includes("favoured ka tah") && normalize(item.name).endsWith(normalize(name)))
          .map(item => ({ source: detachment.name, description: ruleDescription(item) })));
        return { name, description, when, available, bonuses };
      });
  }

  function renderKatahBadge(group) {
    if (!hasKatah(group)) return "";
    const state = session.katahState?.[group.id];
    return `<span class="playKatahBadge ${state?.ready ? "ready" : "spent"}">${state?.ready ? "● READY" : "○ NOT READY"}${state?.used ? ` · ${escapeHtml(state.used)}` : ""}</span>`;
  }

  function renderKatah(group) {
    if (!hasKatah(group)) return "";
    const ready = katahReady(group);
    const choices = katahChoices(group);
    return `<section class="playKatah"><h3>Martial Ka’tah ${renderKatahBadge(group)}</h3><p>Readied at the start of your Command phase. Using a Ka’tah consumes READY.</p><small>Use start-of-phase abilities before proceeding with that phase; use selection abilities when the unit is selected.</small>${choices.map(item => `<details class="playKatahChoice ${item.available ? "current" : ""}" ${item.available ? "open" : ""}><summary><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.when)}</small></summary><div>${formatStratagemDescription(item.description)}${item.bonuses.map(bonus => `<p><b>${escapeHtml(bonus.source)} · Favoured Ka’tah</b><br>${formatRuleDescription(bonus.description)}</p>`).join("")}<button type="button" class="playPrimaryButton" data-use-katah="${item.name}" ${!ready || !item.available || session.status !== "active" || groupStrengthState(group) === "destroyed" ? "disabled" : ""}>${!item.available ? "Outside this timing" : !ready ? "Not ready" : `Use ${item.name} · spend READY`}</button></div></details>`).join("")}<button type="button" class="playTextButton" data-correct-katah ${session.status !== "active" ? "disabled" : ""}>Correct flag: mark ${ready ? "not ready" : "READY"}</button></section>`;
  }

  function useKatah(group, name) {
    const choice = katahChoices(group).find(item => item.name === name);
    if (session.status !== "active" || !katahReady(group) || !choice?.available || groupStrengthState(group) === "destroyed") return;
    recordUndo(`Use ${name}`);
    session.katahState[group.id] = { ready: false, used: name, round: session.round, turn: session.turn, phase: session.phase };
    persist();
    if (currentView === "army") renderArmy();
    openUnit(group.id);
  }

  function correctKatah(group) {
    if (session.status !== "active" || !hasKatah(group)) return;
    recordUndo("Correct READY flag");
    session.katahState[group.id] = { ready: !katahReady(group) };
    persist();
    if (currentView === "army") renderArmy();
    openUnit(group.id);
  }

  function isKatahRefresh(item) {
    return normalize(item?.name).startsWith("master of ka tahs") || normalize(item?.name) === "superhuman focus";
  }

  function canRefreshKatah(group, item) {
    if (!isKatahRefresh(item)) return true;
    if (!hasKatah(group) || katahReady(group)) return false;
    return normalize(item.name) !== "superhuman focus" || !session.stratagemUses.some(use =>
      use.groupId === group.id && normalize(use.stratagemName) === "superhuman focus" && use.round === session.round);
  }

  function renderArmyGroup(group) {
    const models = groupModels(group);
    const enhancements = enhancementsForGroup(group);
    const alive = models.filter(item => item.current > 0).length;
    const strengthState = groupStrengthState(group, models);
    const battleShocked = isGroupBattleShocked(group.id);
    const profiles = groupDefenseProfiles(group);
    const showProfileNames = profiles.length > 1;
    const stats = profiles.length
      ? profiles.map(profile => `<span class="playArmyStatProfile">${showProfileNames ? `<i>${escapeHtml(profile.name)}</i>` : ""}<span class="playArmyStats"><span><small>M</small><b>${escapeHtml(profile.move)}</b></span><span><small>T</small><b>${escapeHtml(profile.toughness)}</b></span><span><small>SV</small><b>${escapeHtml(profile.save)}</b></span><span><small>OC</small><b>${escapeHtml(profile.objectiveControl)}</b></span><span><small>INV</small><b>${escapeHtml(profile.invulnerable)}</b></span></span></span>`).join("")
      : `<span class="playArmyStats"><span><small>M</small><b>–</b></span><span><small>T</small><b>–</b></span><span><small>SV</small><b>–</b></span><span><small>OC</small><b>–</b></span><span><small>INV</small><b>–</b></span></span>`;
    const editableModel = models.length === 1 && models[0].max > 1 ? models[0] : null;
    const quickWounds = editableModel ? `<div class="playArmyQuickWounds" aria-label="Edit ${escapeHtml(editableModel.name)} wounds"><button type="button" data-summary-model-delta="-1" data-model-id="${escapeHtml(editableModel.id)}" data-summary-group="${escapeHtml(group.id)}" aria-label="Remove one wound">−</button><button type="button" class="playWoundValue" data-summary-model-toggle="${escapeHtml(editableModel.id)}" data-summary-group="${escapeHtml(group.id)}" data-max-wounds="${editableModel.max}" aria-label="Toggle between zero and full wounds">${editableModel.current}<small>/${editableModel.max} W</small></button><button type="button" data-summary-model-delta="1" data-model-id="${escapeHtml(editableModel.id)}" data-summary-group="${escapeHtml(group.id)}" aria-label="Restore one wound">+</button></div>` : "";
    const strengthFlag = strengthState === "halfStrength" ? `<span class="playStrengthFlag">AT OR BELOW HALF STRENGTH</span>` : "";
    const statusBar = strengthState === "destroyed" ? "" : `<div class="playArmyStatusBar"><button type="button" class="playBattleShockToggle ${battleShocked ? "active" : ""}" data-battleshock-toggle="${escapeHtml(group.id)}" aria-pressed="${battleShocked}" aria-label="${battleShocked ? "Clear Battleshocked" : "Mark Battleshocked"}"><span aria-hidden="true">ϟ</span>${battleShocked ? `<b>BATTLESHOCKED</b>` : ""}</button>${quickWounds}</div>`;
    const enhancementBadges = enhancements.length ? `<span class="playEnhancementBadges">${enhancements.map(item => `<span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.memberName)}</small></span>`).join("")}</span>` : "";
    return `<article class="playArmyUnit ${strengthState} ${battleShocked ? "battleShocked" : ""}"><button type="button" class="playArmyUnitOpen" data-group="${escapeHtml(group.id)}"><span class="playArmyIdentity"><small>${group.kind === "attached" ? "COMBINED UNIT" : "UNIT"}</small><b>${escapeHtml(group.title)}</b><em>${models.length ? `${alive}/${models.length} models` : "Profile ready"}</em>${enhancementBadges}${renderKatahBadge(group)}${strengthFlag}</span><span class="playArmyReference">${stats}<span class="playArmyWounds"><small>W</small><b>${escapeHtml(groupWoundSummary(group, models))}</b></span></span><strong class="playArmyPoints">${group.totalPoints || 0}<small>PTS</small></strong></button>${statusBar}</article>`;
  }

  function enhancementsForGroup(group) {
    const members = new Map((group.members || []).map(member => [member.instanceId, member]));
    return (session.roster?.enhancements || [])
      .filter(item => members.has(item.bearerInstanceId))
      .map(item => {
        const bearer = members.get(item.bearerInstanceId);
        const description = String(item.description || "").trim()
          || [...(item.profiles || []), ...(item.rules || [])].map(ruleDescription).filter(Boolean).join("\n\n");
        const sourceId = item.enhancementId || normalize(item.name);
        return {
          key: `enhancement:${item.bearerInstanceId}:${sourceId}`,
          name: item.name || "Enhancement",
          description,
          memberName: item.bearerName || bearer?.name || group.title,
          points: Number(item.points || 0),
          sourceKind: "enhancement",
          tracker: abilityTracker(item.name, description)
        };
      });
  }

  function effectiveWeaponsForGroup(group) {
    const roster = session.roster || {};
    const memberIds = new Set((group.members || []).map(member => member.instanceId));
    const effects = [
      ...(roster.armyRules || []).map(item => ({ ...item, sourceKind: "army" })),
      ...(roster.detachments || []).flatMap(detachment =>
        (detachment.rules || []).map(rule => ({ ...rule, sourceKind: "detachment", sourceLabel: detachment.name }))
      ),
      ...(group.members || []).flatMap(member => [
        ...(member.configured?.abilities || []),
        ...(member.configured?.rules || []),
        ...(member.configured?.profiles || [])
      ].map(effect => ({ ...effect, providerInstanceId: member.instanceId }))),
      ...(roster.enhancements || []).filter(item => memberIds.has(item.bearerInstanceId))
    ];
    const bodyguardInstanceId = group.kind === "attached"
      ? group.memberInstanceIds?.[0] || group.members?.[0]?.instanceId
      : null;
    const unitNames = (group.members || []).map(member => member.name);
    const keywords = [...new Set((group.members || []).flatMap(member => member.keywords || []))];
    return (group.members || []).flatMap(member => {
      // Older snapshots contain final modified profiles without their baseline.
      // Preserve them when resuming a game instead of applying static bonuses again.
      const savedWeapons = member.configured?.weapons || [];
      if (savedWeapons.some(weapon => weapon.modifiedCharacteristics?.length && !weapon.weaponEffectBaseCharacteristics)) {
        return savedWeapons;
      }
      const configured = window.RosterSheets?.applyWeaponEffectsToConfigured
        ? window.RosterSheets.applyWeaponEffectsToConfigured({...member.configured, weapons:savedWeapons.map(weapon=>weapon.crusadeModified ? {...weapon,name:weapon.crusadeBaseName} : weapon)}, effects, {
            instanceId: member.instanceId,
            isBodyguard: member.instanceId === bodyguardInstanceId,
            isAttachedUnit: group.kind === "attached",
            unitNames,
            keywords
          })
        : member.configured || {};
      return (configured.weapons || []).map((weapon,index) => savedWeapons[index]?.crusadeModified ? {...weapon,name:savedWeapons[index].name} : weapon);
    });
  }

  function isGroupBattleShocked(groupId) {
    return session.battleShockedGroups?.[groupId] === true;
  }

  function toggleBattleShock(groupId) {
    const group = playRosterGroups().find(item => item.id === groupId);
    if (!group || groupStrengthState(group) === "destroyed") return;
    recordUndo(`${isGroupBattleShocked(groupId) ? "Clear" : "Mark"} Battle-shock`);
    session.battleShockedGroups ||= {};
    if (isGroupBattleShocked(groupId)) delete session.battleShockedGroups[groupId];
    else session.battleShockedGroups[groupId] = true;
    persist();
    renderArmy();
  }

  function groupStrengthState(group, models = groupModels(group)) {
    return strengthStateForModels(models);
  }

  function strengthStateForModels(models) {
    if (!models.length) return "normal";
    const alive = models.filter(model => model.current > 0);
    if (!alive.length) return "destroyed";
    if (models.length === 1) return models[0].current <= Math.floor(models[0].max / 2) ? "halfStrength" : "normal";
    return alive.length <= Math.floor(models.length / 2) ? "halfStrength" : "normal";
  }

  function groupDefenseProfiles(group) {
    const output = [];
    for (const member of group.members || []) {
      for (const profile of member.configured?.units || []) {
        const chars = profile.characteristics || {};
        const record = {
          name: profile.name || member.name || group.title,
          move: unitStat(chars, ["M", "Move", "Movement"]),
          toughness: unitStat(chars, ["T", "Toughness"]),
          save: unitStat(chars, ["SV", "Save"]),
          wounds: unitStat(chars, ["W", "Wounds"]),
          leadership: unitStat(chars, ["LD", "Leadership"]),
          objectiveControl: unitStat(chars, ["OC", "Objective Control", "Objective control"]),
          invulnerable: unitStat(chars, ["InSv", "Invulnerable Save", "Invulnerable save", "Invulnerable"])
        };
        const signature = [record.move, record.toughness, record.save, record.wounds, record.leadership, record.objectiveControl, record.invulnerable].join("|");
        if (!output.some(item => item.signature === signature)) output.push({ ...record, signature });
      }
    }
    return output;
  }

  function unitStat(characteristics, keys) {
    for (const key of keys) {
      const exact = characteristics[key];
      if (exact !== undefined && exact !== null && String(exact).trim()) return String(exact).trim();
      const matchedKey = Object.keys(characteristics).find(candidate => normalize(candidate) === normalize(key));
      const matched = matchedKey ? characteristics[matchedKey] : null;
      if (matched !== undefined && matched !== null && String(matched).trim()) return String(matched).trim();
    }
    return "–";
  }

  function groupWoundSummary(group, models = groupModels(group)) {
    if (models.length === 1) return models[0].max > 1 ? `${models[0].current}/${models[0].max}` : "1";
    const types = [];
    for (const member of group.members || []) {
      for (const profile of member.configured?.units || []) {
        const name = profile.name || member.name || "Model";
        const max = unitStat(profile.characteristics || {}, ["W", "Wounds"]);
        if (max === "–") continue;
        if (!types.some(item => normalize(item.name) === normalize(name) && item.max === max)) types.push({ name, max });
      }
    }
    if (!types.length) {
      for (const member of group.members || []) {
        for (const model of trackingModels(member)) {
          const name = model.name || member.name || "Model";
          const max = String(modelWounds(member, model));
          if (!types.some(item => normalize(item.name) === normalize(name) && item.max === max)) types.push({ name, max });
        }
      }
    }
    return types.map(item => `${item.name}: ${item.max}`).join(" · ") || "–";
  }

  function openUnit(groupId) {
    const previousPanel = selectedGroupId === groupId ? modal.querySelector(".playUnitPanel") : null;
    const previousScrollTop = previousPanel?.scrollTop || 0;
    selectedGroupId = groupId;
    const group = playRosterGroups().find(item => item.id === groupId);
    if (!group) return;
    const models = groupModels(group);
    const weapons = effectiveWeaponsForGroup(group);
    const rangedWeapons = weapons.filter(weapon => !isMeleeWeapon(weapon));
    const meleeWeapons = weapons.filter(isMeleeWeapon);
    const rules = unitRules(group);
    const enhancements = enhancementsForGroup(group);
    const interactiveRules = [...enhancements, ...rules];
    const stratagems = eligibleStratagems(group);
    const battleShocked = isGroupBattleShocked(group.id);
    const modelTrackers = groupModelTrackers(models);
    modal.hidden = false;
    modal.innerHTML = `<div class="playUnitPanel ${battleShocked ? "battleShocked" : ""}"><header><div><small>${group.kind === "attached" ? "COMBINED UNIT · LOADOUT LOCKED" : "LOADOUT LOCKED"}</small><h2>${escapeHtml(group.title)}</h2>${renderKatahBadge(group)}</div><button data-close>Close</button></header>${renderKatah(group)}${battleShocked ? `<aside class="playUnitBattleShockNotice"><span aria-hidden="true">ϟ</span><div><b>BATTLESHOCKED</b><small>This unit cannot be targeted with Stratagems until the condition is cleared.</small></div></aside>` : ""}${enhancements.length ? `<section class="playUnitEnhancements"><h3>Enhancements</h3>${enhancements.map(item => renderUnitRule(item, group)).join("")}</section>` : ""}<section class="playUnitStatlines"><h3>Full statline</h3>${renderUnitStatlines(group)}</section><section class="playModelTracker"><h3>Models & wounds</h3>${modelTrackers.length ? modelTrackers.map(renderModelTracker).join("") : `<p>No individual model records are available for this unit.</p>`}</section><section class="playWeapons"><h3>Weapons</h3>${weapons.length ? `${renderWeaponGroup("Ranged Weapons", rangedWeapons, models, "ranged")}${renderWeaponGroup("Melee Weapons", meleeWeapons, models, "melee")}` : `<p>No weapon profiles.</p>`}</section><section class="playUnitRules"><h3>Rules & abilities</h3>${rules.map(item => renderUnitRule(item, group)).join("") || `<p>No rule text is available for this unit.</p>`}</section><section class="playUnitStratagems"><h3>${escapeHtml(session.phase)} phase stratagems</h3>${stratagems.map(item => renderStratagem(item, group)).join("") || `<p>No eligible stratagems for this unit in the current phase and turn.</p>`}</section></div>`;
    modal.querySelector(".playUnitPanel").scrollTop = previousScrollTop;
    modal.querySelector("[data-close]").onclick = closeModal;
    for (const button of modal.querySelectorAll("[data-use-katah]")) button.onclick = () => useKatah(group, button.dataset.useKatah);
    modal.querySelector("[data-correct-katah]")?.addEventListener("click", () => correctKatah(group));
    for (const button of modal.querySelectorAll("[data-model-delta]")) button.onclick = () => changeModelWounds(button.dataset.modelId, Number(button.dataset.modelDelta));
    for (const button of modal.querySelectorAll("[data-model-toggle]")) button.onclick = () => toggleModel(button.dataset.modelToggle, Number(button.dataset.maxWounds));
    for (const button of modal.querySelectorAll("[data-model-count-delta]")) button.onclick = () => changeModelCount(modelTrackers[Number(button.dataset.modelTracker)], Number(button.dataset.modelCountDelta));
    for (const button of modal.querySelectorAll("[data-use-ability]")) button.onclick = () => useAbility(group, interactiveRules.find(item => item.key === button.dataset.useAbility));
    for (const button of modal.querySelectorAll("[data-restore-ability]")) button.onclick = () => restoreAbility(group, interactiveRules.find(item => item.key === button.dataset.restoreAbility));
    for (const button of modal.querySelectorAll("[data-use-stratagem]")) button.onclick = () => {
      const item = stratagems.find(candidate => stratagemKey(candidate) === button.dataset.useStratagem);
      if (item) useStratagem(group, item, Number(button.dataset.paidCost));
    };
  }

  function renderUnitStatlines(group) {
    const profiles = groupDefenseProfiles(group);
    if (!profiles.length) return `<p>No model statlines are available for this unit.</p>`;
    return `<div class="playUnitStatlineTable"><div class="playUnitStatlineHeader"><span>Model</span><span>M</span><span>T</span><span>SV</span><span>W</span><span>LD</span><span>OC</span><span>INV</span></div>${profiles.map(profile => `<div class="playUnitStatlineRow"><b>${escapeHtml(profile.name)}</b><span>${escapeHtml(profile.move)}</span><span>${escapeHtml(profile.toughness)}</span><span>${escapeHtml(profile.save)}</span><span>${escapeHtml(profile.wounds)}</span><span>${escapeHtml(profile.leadership)}</span><span>${escapeHtml(profile.objectiveControl)}</span><span>${escapeHtml(profile.invulnerable)}</span></div>`).join("")}</div>`;
  }

  function groupModels(group) {
    const output = [];
    for (const member of group.members || []) {
      for (const model of trackingModels(member)) {
        const max = modelWounds(member, model);
        const count = Number(model.count || 0);
        const equipmentByModel = distributeEquipment(model.equipment || [], count);
        for (let index = 0; index < count; index += 1) {
          const id = `${member.instanceId}:${model.id}:${index}`;
          output.push({
            id,
            name: count > 1 ? `${model.name} ${index + 1}` : model.name,
            baseName: model.name,
            memberInstanceId: member.instanceId,
            equipment: equipmentByModel[index] || [],
            max,
            current: Math.max(0, Math.min(max, Number(session.modelState[id] ?? max)))
          });
        }
      }
    }
    return output;
  }

  function distributeEquipment(labels, modelCount) {
    const output = Array.from({ length: modelCount }, () => []);
    const records = labels.map(label => {
      const match = String(label).match(/^(\d+)x\s+(.+)$/i);
      return { count: Math.min(modelCount, match ? Number(match[1]) : modelCount), name: match ? match[2] : String(label) };
    }).sort((a, b) => b.count - a.count);
    for (const record of records) {
      if (record.count === modelCount) {
        for (const equipment of output) equipment.push(record.name);
        continue;
      }
      const occupied = output.map((equipment, index) => ({ equipment, index })).sort((a, b) => a.equipment.length - b.equipment.length || b.index - a.index);
      for (const target of occupied.slice(0, record.count)) target.equipment.push(record.name);
    }
    return output;
  }

  function renderModel(model) {
    const dead = model.current <= 0;
    return `<div class="playModel ${dead ? "dead" : ""}"><div><b>${escapeHtml(model.name)}</b><small>${escapeHtml(model.equipment.join(", ") || "Standard loadout")}</small></div>${model.max <= 1 ? `<button data-model-toggle="${escapeHtml(model.id)}" data-max-wounds="1">${dead ? "Restore" : "Alive ✓"}</button>` : `<div class="playWounds"><button data-model-delta="-1" data-model-id="${escapeHtml(model.id)}">−</button><button class="playWoundValue" data-model-toggle="${escapeHtml(model.id)}" data-max-wounds="${model.max}">${model.current}<small>/${model.max} W</small></button><button data-model-delta="1" data-model-id="${escapeHtml(model.id)}">+</button></div>`}</div>`;
  }

  function groupModelTrackers(models) {
    const output = [];
    const identicalOneWoundRows = new Map();
    for (const model of models) {
      if (model.max !== 1) {
        output.push({ kind: "model", model });
        continue;
      }
      const equipmentKey = [...model.equipment].map(normalize).sort().join("|");
      const key = `${model.memberInstanceId}:${normalize(model.baseName || model.name)}:${equipmentKey}`;
      let row = identicalOneWoundRows.get(key);
      if (!row) {
        row = { kind: "one-wound-count", name: model.baseName || model.name, equipment: model.equipment, models: [], trackerIndex: output.length };
        identicalOneWoundRows.set(key, row);
        output.push(row);
      }
      row.models.push(model);
    }
    return output.map((row, trackerIndex) => ({ ...row, trackerIndex }));
  }

  function renderModelTracker(tracker) {
    if (tracker.kind === "model" || tracker.models.length === 1) return renderModel(tracker.model || tracker.models[0]);
    const alive = tracker.models.filter(model => model.current > 0).length;
    const total = tracker.models.length;
    const equipment = tracker.equipment.join(", ") || "Standard loadout";
    return `<div class="playModel playModelCount ${alive ? "" : "dead"}"><div><b>${total}× ${escapeHtml(tracker.name)}</b><small>${escapeHtml(equipment)}</small></div><div class="playWounds"><button type="button" data-model-count-delta="-1" data-model-tracker="${tracker.trackerIndex}" aria-label="Remove one ${escapeHtml(tracker.name)}" ${alive ? "" : "disabled"}>−</button><span class="playWoundValue" aria-label="${alive} of ${total} ${escapeHtml(tracker.name)} models remaining"><b>${alive}</b><small>/${total} MODELS</small></span><button type="button" data-model-count-delta="1" data-model-tracker="${tracker.trackerIndex}" aria-label="Restore one ${escapeHtml(tracker.name)}" ${alive < total ? "" : "disabled"}>+</button></div></div>`;
  }

  function changeModelCount(tracker, delta) {
    if (!tracker || tracker.kind !== "one-wound-count" || !delta) return;
    const target = delta < 0
      ? [...tracker.models].reverse().find(model => model.current > 0)
      : tracker.models.find(model => model.current <= 0);
    if (!target) return;
    recordUndo(`${delta < 0 ? "Remove" : "Restore"} model`);
    session.modelState[target.id] = delta < 0 ? 0 : 1;
    persist();
    if (currentView === "army") renderArmy();
    openUnit(selectedGroupId);
  }

  function changeModelWounds(id, delta, options = {}) {
    const groupId = options.groupId || selectedGroupId;
    const group = playRosterGroups().find(item => item.id === groupId);
    if (!group) return;
    const model = groupModels(group).find(item => item.id === id);
    if (!model) return;
    const nextWounds = Math.max(0, Math.min(model.max, model.current + delta));
    if (nextWounds === model.current) return;
    recordUndo(`${delta < 0 ? "Remove" : "Restore"} wound`);
    session.modelState[id] = nextWounds;
    persist();
    if (currentView === "army") renderArmy();
    if (!options.summary) openUnit(groupId);
  }

  function toggleModel(id, max, options = {}) {
    recordUndo("Toggle model wounds");
    session.modelState[id] = Number(session.modelState[id] ?? max) > 0 ? 0 : max;
    persist();
    if (currentView === "army") renderArmy();
    if (!options.summary) openUnit(options.groupId || selectedGroupId);
  }

  function renderWeapon(weapon, models) {
    const name = String(weapon.name || "Weapon");
    const weaponKey = normalize(String(weapon.crusadeBaseName || name).split(/[–—]/)[0]);
    const originalCount = Math.max(1, Number(weapon.count || 1));
    const bearers = models.filter(model => model.equipment.some(label => equipmentMatchesWeapon(label, weaponKey)));
    const livingBearers = bearers.filter(model => model.current > 0).length;
    const displayedCount = bearers.length ? Math.round(originalCount * livingBearers / bearers.length) : originalCount;
    const dead = models.length > 0 && displayedCount <= 0;
    const stats = Object.entries(weapon.characteristics || {}).map(([key, value]) => `<span><small>${escapeHtml(key)}</small><b>${escapeHtml(value)}</b></span>`).join("");
    return `<article class="playWeapon ${dead ? "dead" : ""} ${weapon.crusadeModified ? "crModifiedWeapon" : ""}"><header><b>${displayedCount}× ${escapeHtml(name)}</b>${weapon.crusadeModified ? `<small class="crWeaponChangeLabel">MODIFIED · ${escapeHtml((weapon.crusadeChanges || []).join(" + "))}</small>` : ""}${displayedCount !== originalCount && !dead ? `<em>${originalCount - displayedCount} LOST</em>` : dead ? `<em>MODEL DESTROYED</em>` : ""}</header><div>${stats}</div></article>`;
  }

  function equipmentMatchesWeapon(label, weaponKey) {
    const equipmentKey = normalize(String(label).split(/[–—]/)[0]);
    return Boolean(equipmentKey && weaponKey && (equipmentKey.includes(weaponKey) || weaponKey.includes(equipmentKey)));
  }

  function unitRules(group) {
    const output = [];
    for (const member of group.members || []) {
      const configured = member.configured || {};
      for (const item of [...(configured.abilities || []), ...(configured.rules || [])]) {
        const name = String(item?.name || (typeof item === "string" ? item : "Rule")).trim();
        const description = ruleDescription(item);
        if (!name || !description) continue;
        const sourceId = String(item?.id || `${normalize(name)}:${normalize(description).slice(0, 48)}`);
        const key = `${member.instanceId}:${sourceId}`;
        if (output.some(existing => existing.key === key)) continue;
        output.push({ key, name, description, memberName: member.name || group.title, tracker: abilityTracker(name, description) });
      }
    }
    return output;
  }

  function ruleDescription(item) {
    if (typeof item === "string") return item.trim();
    const characteristics = item?.characteristics || {};
    return String(item?.description || characteristics.Description || characteristics.Descriptions || characteristics.Effect || characteristics.description || item?.text || "").trim();
  }

  function armyAbilityKey(name) {
    return normalize(String(name || "").replace(/\([^)]*\)/g, ""));
  }

  function abilityTracker(name, description) {
    const tracker = abilityTrackerBase(name, description);
    if (!tracker || !/per army/.test(normalize(description))) return tracker;
    return { ...tracker, perArmy: true, sharedKey: armyAbilityKey(name), label: `${tracker.label} · per army` };
  }

  function abilityTrackerBase(name, description) {
    const text = normalize(`${name} ${description}`);
    if (/once per battle for each|once per game for each/.test(text) || text.includes("ammo runt")) return { max: null, scope: "game", label: "Per token" };
    if (/once per battle round|once per round/.test(text)) return { max: 1, scope: "round", label: "Once per round" };
    if (/once per turn/.test(text)) return { max: 1, scope: "turn", label: "Once per turn" };
    if (/once per phase/.test(text)) return { max: 1, scope: "phase", label: "Once per phase" };
    const times = text.match(/(?:up to )?(one|two|three|four|once|twice|thrice|\d+) times? per (?:battle|game)/);
    if (times) return { max: usageNumber(times[1]), scope: "game", label: `${usageNumber(times[1])}× per battle` };
    if (/twice per (?:battle|game)/.test(text)) return { max: 2, scope: "game", label: "2× per battle" };
    if (/once per (?:battle|game)/.test(text)) return { max: 1, scope: "game", label: "Once per battle" };
    return null;
  }

  function usageNumber(value) {
    return ({ one: 1, once: 1, two: 2, twice: 2, three: 3, thrice: 3, four: 4 })[value] || Math.max(1, Number(value) || 1);
  }

  function abilityScopeKey(tracker) {
    if (tracker.scope === "phase") return `${session.round}:${session.turn}:${session.phase}`;
    if (tracker.scope === "turn") return `${session.round}:${session.turn}`;
    if (tracker.scope === "round") return String(session.round);
    return "game";
  }

  function abilityUseCount(group, item) {
    const scopeKey = abilityScopeKey(item.tracker);
    return session.abilityUses.filter(use => abilityUseMatches(use, group, item, scopeKey)).length;
  }

  function abilityUseMatches(use, group, item, scopeKey) {
    if (use.scopeKey !== scopeKey) return false;
    if (item.tracker.perArmy) return (use.sharedKey || armyAbilityKey(use.abilityName)) === item.tracker.sharedKey;
    return use.groupId === group.id && use.abilityKey === item.key;
  }

  function renderUnitRule(item, group) {
    const tracker = item.tracker;
    const used = tracker ? abilityUseCount(group, item) : 0;
    const exhausted = (tracker?.max != null && used >= tracker.max) || !canRefreshKatah(group, item);
    const status = tracker ? `${used}${tracker.max == null ? " used" : `/${tracker.max}`} · ${tracker.label}` : "Always available";
    const enhancement = item.sourceKind === "enhancement";
    const source = enhancement ? `ENHANCEMENT · ${item.memberName}${item.points ? ` · +${item.points} PTS` : ""}` : item.memberName;
    return `<details class="playUnitRule ${enhancement ? "playEnhancement" : ""} ${exhausted ? "exhausted" : ""}" ${enhancement ? "open" : ""}><summary><span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(source)}</small></span><strong>${escapeHtml(status)}</strong></summary><div class="playUnitRuleBody"><p>${formatRuleDescription(item.description)}</p>${tracker ? `<div class="playAbilityActions">${used ? `<button data-restore-ability="${escapeHtml(item.key)}">Restore use</button>` : ""}<button class="playPrimaryButton" data-use-ability="${escapeHtml(item.key)}" ${exhausted ? "disabled" : ""}>${!canRefreshKatah(group, item) ? "Already ready" : exhausted ? "Fully used ✓" : "Use ability"}</button></div>` : ""}</div></details>`;
  }

  function formatRuleDescription(description) {
    return escapeHtml(String(description || "")
      .replace(/&(?:#x20|#32|nbsp);/gi, " ")
      .replace(/\*\*|\^\^/g, "")
      .trim()).replace(/\n+/g, "<br><br>");
  }

  function useAbility(group, item) {
    if (!item?.tracker || !canRefreshKatah(group, item)) return;
    const used = abilityUseCount(group, item);
    if (item.tracker.max != null && used >= item.tracker.max) return;
    recordUndo(`Use ${item.name}`);
    session.abilityUses.push({ id: uid(), groupId: group.id, unitName: group.title, abilityKey: item.key, abilityName: item.name, sharedKey: item.tracker.sharedKey || null, scope: item.tracker.scope, scopeKey: abilityScopeKey(item.tracker), round: session.round, turn: session.turn, phase: session.phase, createdAt: new Date().toISOString() });
    if (isKatahRefresh(item)) session.katahState[group.id] = { ready: true };
    persist();
    if (currentView === "army") renderArmy();
    openUnit(group.id);
    showAbilityFeedback(group, item);
  }

  function restoreAbility(group, item) {
    if (!item?.tracker) return;
    const scopeKey = abilityScopeKey(item.tracker);
    const index = session.abilityUses.findLastIndex(use => abilityUseMatches(use, group, item, scopeKey));
    if (index < 0) return;
    recordUndo(`Restore ${item.name}`);
    session.abilityUses.splice(index, 1);
    persist();
    openUnit(group.id);
  }

  function showAbilityFeedback(group, item) {
    shell.querySelector(".playScoreToast")?.remove();
    const toast = document.createElement("div");
    toast.className = "playScoreToast playAbilityToast";
    toast.setAttribute("role", "status");
    toast.innerHTML = `<span>✓</span><div><strong>Ability used</strong><b>${escapeHtml(item.name)}</b><small>${escapeHtml(group.title)} · ${escapeHtml(item.tracker.label)}</small></div>`;
    shell.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("visible"));
    setTimeout(() => { toast.classList.remove("visible"); setTimeout(() => toast.remove(), 220); }, 2600);
  }

  function stratagemReferenceSections() {
    const roster = session.roster || {};
    const detachments = roster.detachments?.length ? roster.detachments : roster.detachment ? [roster.detachment] : [];
    return [
      { name: "Core stratagems", items: roster.coreStratagems || [] },
      ...detachments.map(item => ({ name: item.name || "Detachment stratagems", items: item.stratagems || [] }))
    ].map(section => ({
      ...section,
      items: [...new Map(section.items.map(item => [stratagemKey(item), item])).values()]
    })).filter(section => section.items.length);
  }

  function stratagemReferenceDescription(item) {
    return item.description || [
      item.when && `WHEN: ${item.when}`,
      (item.targetText || item.target) && `TARGET: ${item.targetText || item.target}`,
      item.effect && `EFFECT: ${item.effect}`
    ].filter(Boolean).join("\n\n");
  }

  function renderStratagemReview() {
    content.innerHTML = `<section class="playStratagemReview">
      <header><h2>All stratagems</h2><p>Review every core and selected-detachment stratagem, across all phases and units.</p></header>
      <label class="playStratagemSearch">Search stratagems<input type="search" data-stratagem-search placeholder="Name, phase, target or effect" value="${escapeHtml(stratagemReviewQuery)}"></label>
      <div class="playStratagemReviewControls"><button type="button" data-expand-stratagems>Expand all</button><button type="button" data-collapse-stratagems>Collapse all</button></div>
      <div data-stratagem-results></div>
    </section>`;
    content.querySelector("[data-stratagem-search]").oninput = event => {
      stratagemReviewQuery = event.target.value;
      renderStratagemReviewResults();
    };
    for (const [selector, open] of [["[data-expand-stratagems]", true], ["[data-collapse-stratagems]", false]]) {
      content.querySelector(selector).onclick = () => {
        for (const item of content.querySelectorAll(".playStratagemReview .playStratagem")) item.open = open;
      };
    }
    renderStratagemReviewResults();
  }

  function renderStratagemReviewResults() {
    const sections = stratagemReferenceSections();
    const query = normalize(stratagemReviewQuery);
    const total = sections.reduce((sum, section) => sum + section.items.length, 0);
    const matches = sections.map(section => ({ ...section, items: section.items.filter(item =>
      normalize([section.name, item.name, item.phase, item.turn, stratagemReferenceDescription(item)].join(" ")).includes(query)
    ) })).filter(section => section.items.length);
    const count = matches.reduce((sum, section) => sum + section.items.length, 0);
    content.querySelector("[data-stratagem-results]").innerHTML = `
      <p role="status">${count} of ${total} stratagems</p>
      ${matches.map(section => `<section class="playStratagemReferenceSection"><h3>${escapeHtml(section.name)}</h3>
        ${section.items.map(item => `<details class="playStratagem"><summary><span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.turn || "Any turn")} · ${escapeHtml(item.phase || "See timing below")}</small></span><strong>${stratagemCost(item)} CP</strong></summary>
          <div class="playStratagemText">${formatStratagemDescription(stratagemReferenceDescription(item)) || "<p>No rule text available.</p>"}</div>
        </details>`).join("")}</section>`).join("")
        || `<p>${total ? "No stratagems match your search." : "No stratagem rules are included in this saved roster."}</p>`}`;
  }

  function eligibleStratagems(group) {
    const document = session.roster;
    const army = { coreStratagems: document.coreStratagems || [], detachments: document.detachments || (document.detachment ? [document.detachment] : []) };
    const state = document.armyState || {};
    const entry = {
      keywords: [...new Set((group.members || []).flatMap(item => item.keywords || []))],
      targetUnitNames: (group.members || []).map(item => item.name),
      name: group.baseTitle || group.title
    };
    const candidates = window.ArmyEngine?.eligibleStratagemsForEntry?.(army, state, entry) || [...army.coreStratagems, ...army.detachments.flatMap(item => item.stratagems || [])];
    return candidates.filter(stratagem => stratagemMatchesWindow(stratagem) && canRefreshKatah(group, stratagem));
  }

  function stratagemMatchesWindow(stratagem) {
    const phase = normalize(stratagem.phase || stratagem.description);
    const current = normalize(session.phase);
    const phaseMatch = phase.includes("any phase") || phase.includes(current);
    const turn = normalize(stratagem.turn || stratagem.description);
    const turnMatch = !turn.includes("your turn") && !turn.includes("opponent")
      || (session.turn === "you" && turn.includes("your"))
      || (session.turn === "opponent" && turn.includes("opponent"));
    return phaseMatch && turnMatch;
  }

  function renderStratagem(item, group) {
    const cost = stratagemCost(item);
    const discountedCost = Math.max(0, cost - 1);
    const used = stratagemUsedThisPhase(group.id, item);
    const battleShocked = isGroupBattleShocked(group.id);
    const unavailable = session.cp.you < cost;
    const discountUnavailable = session.cp.you < discountedCost;
    const actions = battleShocked
      ? `<div class="playStratagemBlockedFlag"><span aria-hidden="true">ϟ</span> Unavailable while Battleshocked</div>`
      : used
      ? `<div class="playStratagemUsedFlag">Used this phase ✓</div>`
      : `<div class="playStratagemButtons"><button data-use-stratagem="${escapeHtml(stratagemKey(item))}" data-paid-cost="${cost}" ${unavailable ? "disabled" : ""}>${unavailable ? `Need ${cost} CP` : `Use for ${cost} CP`}</button>${cost ? `<button class="playDiscountStratagem" data-use-stratagem="${escapeHtml(stratagemKey(item))}" data-paid-cost="${discountedCost}" ${discountUnavailable ? "disabled" : ""}>${discountUnavailable ? `Need ${discountedCost} CP` : `Use reduced for ${discountedCost} CP`}</button>` : ""}</div>`;
    const actionNote = battleShocked
      ? `<small>Clear Battleshocked on the Army screen to restore Stratagem access.</small>`
      : used
        ? `<small>Applied to ${escapeHtml(group.title)} in this ${escapeHtml(session.phase)} phase.</small>`
        : `<small>You have ${session.cp.you} CP. Reduced use costs 1 CP less than the printed cost.</small>`;
    return `<details class="playStratagem ${used ? "used" : ""} ${battleShocked ? "blocked" : ""}" ${used ? "open" : ""}><summary><span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.turn || "Any turn")} · ${escapeHtml(item.phase || session.phase)}</small></span><strong>${cost} CP</strong></summary><div class="playStratagemText">${formatStratagemDescription(item.description)}</div><div class="playStratagemAction">${actions}${actionNote}</div></details>`;
  }

  function formatStratagemDescription(description) {
    const clean = String(description || "")
      .replace(/<br\s*\/?\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .trim()
      .replace(/\s*\b(WHEN|TARGET|EFFECT):\s*/gi, "\n$1:");
    return clean.split(/\n+/).filter(Boolean).map(part => {
      const match = part.match(/^(WHEN|TARGET|EFFECT):\s*(.*)$/i);
      return match
        ? `<section><b>${escapeHtml(match[1].toUpperCase())}</b><span>${escapeHtml(match[2])}</span></section>`
        : `<section><span>${escapeHtml(part)}</span></section>`;
    }).join("");
  }

  function stratagemKey(item) {
    return String(item.id || `${normalize(item.name)}:${normalize(item.phase)}:${normalize(item.turn)}`);
  }

  function stratagemCost(item) {
    return Math.max(0, Number.parseInt(String(item.cpCost || "0"), 10) || 0);
  }

  function stratagemUsedThisPhase(groupId, item) {
    const key = stratagemKey(item);
    return session.stratagemUses.some(use => use.groupId === groupId && use.stratagemKey === key && use.round === session.round && use.turn === session.turn && use.phase === session.phase);
  }

  function useStratagem(group, item, paidCost = stratagemCost(item)) {
    const printedCost = stratagemCost(item);
    const cost = Math.max(0, Math.min(printedCost, Number.isFinite(paidCost) ? paidCost : printedCost));
    if (isGroupBattleShocked(group.id) || stratagemUsedThisPhase(group.id, item) || session.cp.you < cost || !canRefreshKatah(group, item)) return;
    recordUndo(`Use ${item.name}`);
    session.cp.you -= cost;
    if (isKatahRefresh(item)) session.katahState[group.id] = { ready: true };
    session.stratagemUses.push({ id: uid(), groupId: group.id, unitName: group.title, stratagemKey: stratagemKey(item), stratagemName: item.name, cost, printedCost, discount: printedCost - cost, round: session.round, turn: session.turn, phase: session.phase, createdAt: new Date().toISOString() });
    if (cost) session.cpHistory.push({ id: uid(), round: session.round, turn: session.turn, player: "you", amount: -cost, reason: `${item.name} · ${group.title}${printedCost > cost ? " · discounted" : ""}` });
    persist();
    if (currentView === "army") renderArmy();
    openUnit(group.id);
    showStratagemFeedback(group, item, cost, printedCost);
  }

  function showStratagemFeedback(group, item, cost, printedCost = cost) {
    shell.querySelector(".playScoreToast")?.remove();
    const toast = document.createElement("div");
    toast.className = "playScoreToast playStratagemToast";
    toast.setAttribute("role", "status");
    toast.innerHTML = `<span>✓</span><div><strong>${cost ? `−${cost} CP` : "FREE"} · ${session.cp.you} remaining</strong><b>${escapeHtml(item.name)}</b><small>Used on ${escapeHtml(group.title)} · ${escapeHtml(session.phase)} phase${printedCost > cost ? ` · ${printedCost - cost} CP discount` : ""}</small></div>`;
    shell.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("visible"));
    setTimeout(() => { toast.classList.remove("visible"); setTimeout(() => toast.remove(), 220); }, 2600);
  }

  function renderLedger() {
    const isFinal = session.status === "final";
    content.innerHTML = `<header class="playSectionHeading"><div><small>EXACT MATCH SCORE</small><h2>${totalVp("you")} – ${totalVp("opponent")}</h2></div><span>Round ${session.round}</span></header>${[1,2,3,4,5].map(renderRoundLedger).join("")}<div class="playLedgerActions ${isFinal ? "final" : ""}">${isFinal ? "" : `<button data-manual-score>Manual score correction</button>`}<button class="playPrimaryButton" data-finish>${isFinal ? "View Final Scorecard" : "End Game & Scorecard"}</button></div>`;
    for (const button of content.querySelectorAll("[data-undo-score]")) button.onclick = () => undoScore(button.dataset.undoScore);
    const manualScore = content.querySelector("[data-manual-score]");
    if (manualScore) manualScore.onclick = openManualScore;
    content.querySelector("[data-finish]").onclick = isFinal ? openFinalScorecard : confirmEndGame;
  }

  function renderRoundLedger(round) {
    const entries = session.ledger.filter(item => item.round === round);
    const undo = item => session.status === "final" ? "" : `<button data-undo-score="${item.id}" aria-label="Undo score">Undo</button>`;
    return `<section class="playLedgerRound"><header><b>Battle Round ${round}</b><span>${sum(entries.filter(item => item.player === "you"))} – ${sum(entries.filter(item => item.player === "opponent"))}</span></header>${entries.length ? entries.map(item => `<div><span><small>${item.player === "you" ? session.setup.yourName : session.setup.opponentName} · ${item.category}</small>${escapeHtml(item.source)}</span><b>${item.amount > 0 ? "+" : ""}${item.amount}</b>${undo(item)}</div>`).join("") : `<p>No scoring recorded.</p>`}</section>`;
  }

  function undoScore(id) {
    if (!session.ledger.some(item => item.id === id)) return;
    recordUndo("Remove score entry");
    session.ledger = session.ledger.filter(item => item.id !== id);
    persist(); render();
  }

  function openManualScore() {
    modal.hidden = false;
    modal.innerHTML = `<form class="playScorePanel"><small>SCORE CORRECTION</small><h2>Add ledger entry</h2><label>Player<select name="player"><option value="you">${escapeHtml(session.setup.yourName)}</option><option value="opponent">${escapeHtml(session.setup.opponentName)}</option></select></label><label>Category<select name="category"><option value="primary">Primary</option><option value="secondary">Secondary</option></select></label><label>Reason<input name="source" value="Manual correction" required></label><label>VP<input type="number" name="amount" value="1" required></label><div class="playModalActions"><button type="button" data-close>Cancel</button><button class="playPrimaryButton" type="submit">Record</button></div></form>`;
    const form = modal.querySelector("form");
    modal.querySelector("[data-close]").onclick = closeModal;
    form.onsubmit = event => { event.preventDefault(); addScore(form.player.value, form.category.value, form.source.value, Number(form.amount.value)); };
  }

  function confirmEndGame() {
    modal.hidden = false;
    modal.innerHTML = `<div class="playScorePanel"><small>END GAME</small><h2>Final score: ${totalVp("you")}–${totalVp("opponent")}</h2><p>This locks the score ledger and replaces Resume with a saved final scorecard.</p><div class="playModalActions"><button data-close>Keep playing</button><button class="playPrimaryButton" data-confirm-end>End Game</button></div></div>`;
    modal.querySelector("[data-close]").onclick = closeModal;
    modal.querySelector("[data-confirm-end]").onclick = finalizeGame;
  }

  async function finalizeGame() {
    openedFromHistory = false;
    session.status = "final";
    session.endedAt = new Date().toISOString();
    const finalResult = await prepareGameRecord(session);
    session.resultId = finalResult.resultId;
    session.gameHash = finalResult.gameHash;
    const all = sessions();
    delete all[session.rosterId];
    writeStore(STORAGE_KEY, all);
    const results = [];
    for (const item of readStore(RESULT_KEY, [])) results.push(await prepareGameRecord(item));
    results.unshift(finalResult);
    writeStore(RESULT_KEY, results);
    openFinalScorecard();
  }

  async function prepareGameRecord(value, requireIntegrity = false) {
    const compact = compactFinalResult(value);
    const gameHash = await hashGameRecord(compact);
    if (requireIntegrity && (value.gameHash !== gameHash || value.resultId !== `game-${gameHash}`)) throw new Error("A synced game failed its integrity check and was not imported.");
    return { ...compact, resultId: `game-${gameHash}`, gameHash };
  }

  async function hashGameRecord(value) {
    const canonical = compactFinalResult(value);
    delete canonical.resultId;
    delete canonical.gameHash;
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(canonical)));
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function compactFinalResult(value) {
    return {
      schemaVersion: value.schemaVersion,
      resultId: value.resultId,
      rosterId: value.rosterId,
      status: "final",
      startedAt: value.startedAt,
      endedAt: value.endedAt,
      roster: {
        name: value.roster?.name || "Match",
        faction: value.roster?.faction || "",
        subfaction: value.roster?.subfaction || "",
        ...(value.roster?.crusade ? structuredClone(value.roster) : {}),
        rosterEntries: value.roster?.crusade ? structuredClone(value.roster.rosterEntries || []) : [],
        ...(value.roster?.crusade ? {crusade:structuredClone(value.roster.crusade)} : {})
      },
      setup: structuredClone(value.setup || {}),
      round: value.round,
      turn: value.turn,
      phase: value.phase,
      cp: structuredClone(value.cp || { you: 0, opponent: 0 }),
      cpAwarded: structuredClone(value.cpAwarded || []),
      cpHistory: structuredClone(value.cpHistory || []),
      ledger: structuredClone(value.ledger || []),
      notes: value.notes || "",
      ...(value.roster?.crusade ? {agendaProgress:structuredClone(value.agendaProgress || {}),...(value.deathGuardBattle?{deathGuardBattle:structuredClone(value.deathGuardBattle)}:{})} : {})
    };
  }

  async function openFinalScorecard() {
    modal.hidden = false;
    modal.innerHTML = `<div class="playScorePanel"><small>FINAL SCORECARD</small><h2>Preparing scorecard…</h2></div>`;
    const canvas = await buildScorecardCanvas();
    modal.innerHTML = `<div class="playFinalPanel"><header><div><small>FINAL SCORECARD</small><h2>${totalVp("you")} – ${totalVp("opponent")}</h2></div><button data-close>Review game</button></header><div class="playScorecardPreview"></div><p class="playGalleryHint" data-gallery-status>Save exports only the scorecard image. On iPhone or iPad, choose Save Image in the share sheet.</p><div class="playModalActions playFinalActions"><button type="button" data-save-gallery>Save to Gallery</button><button class="playPrimaryButton" data-return-lists>${openedFromHistory ? "Return to Games" : "Return to Lists"}</button></div></div>`;
    modal.querySelector(".playScorecardPreview").appendChild(canvas);
    modal.querySelector("[data-close]").onclick = openedFromHistory ? reviewHistoryGame : closeModal;
    modal.querySelector("[data-save-gallery]").onclick = () => saveScorecardToGallery(canvas);
    modal.querySelector("[data-return-lists]").onclick = returnToListsAfterGame;
  }

  function reviewHistoryGame() {
    closeModal();
    hideApp();
    showShell();
  }

  function closeHistoryScorecard() {
    closeModal();
    session = null;
    openedFromHistory = false;
  }

  function isMeleeWeapon(weapon) {
    const range = Object.entries(weapon?.characteristics || {})
      .find(([key]) => normalize(key) === "range")?.[1];
    return normalize(range) === "melee";
  }

  function renderWeaponGroup(title, weapons, models, type) {
    return `<div class="playWeaponGroup ${type}"><h4>${escapeHtml(title)}</h4>${weapons.length ? weapons.map(weapon => renderWeapon(weapon, models)).join("") : `<p>No ${type} weapons.</p>`}</div>`;
  }

  async function saveScorecardToGallery(canvas) {
    const button = modal.querySelector("[data-save-gallery]");
    const status = modal.querySelector("[data-gallery-status]");
    const originalLabel = button?.textContent || "Save to Gallery";
    if (button) { button.disabled = true; button.textContent = "Preparing PNG…"; }
    try {
      const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("The scorecard image could not be created.")), "image/png"));
      const fileName = scorecardFileName();
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        if (status) status.textContent = "Choose Save Image in the share sheet to add this scorecard to Photos.";
        await navigator.share({ files: [file], title: "Arcadien Army Assembler final scorecard" });
        if (status) status.textContent = "Scorecard sent to the iPadOS share sheet.";
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (status) status.textContent = "Scorecard PNG saved to your downloads.";
      }
    } catch (error) {
      if (error?.name !== "AbortError" && status) status.textContent = error?.message || "The scorecard could not be saved.";
    } finally {
      if (button) { button.disabled = false; button.textContent = originalLabel; }
    }
  }

  function scorecardFileName() {
    const date = String(session.endedAt || new Date().toISOString()).slice(0, 10);
    const matchup = `${session.setup.yourName || "Player"}-vs-${session.setup.opponentName || "Opponent"}`.replace(/[^a-z0-9-]+/gi, "-").replace(/-+/g, "-");
    return `Arcadien-Scorecard-${date}-${matchup}.png`;
  }

  async function buildScorecardCanvas() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080; canvas.height = 1600;
    const ctx = canvas.getContext("2d");
    const [yourIcon, opponentIcon] = await Promise.all([
      loadImageAsset(factionIconPath(session.setup.yourFaction || session.roster.faction)),
      loadImageAsset(factionIconPath(session.setup.opponentFaction))
    ]);
    ctx.fillStyle = "#151b21"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const accent = "#e5aa35", white = "#f5f1e8", muted = "#9ca5ad", line = "#313a43";
    ctx.fillStyle = accent; ctx.fillRect(0, 0, 20, canvas.height);
    text(ctx, formatDate(session.endedAt || new Date().toISOString()), 70, 90, 34, muted);
    text(ctx, session.setup.yourName, 70, 175, 48, white, "left", "600");
    text(ctx, session.setup.opponentName, 1010, 175, 48, white, "right", "600");
    const you = totalVp("you"), opponent = totalVp("opponent");
    text(ctx, `${you} – ${opponent}`, 540, 285, 112, white, "center", "700");
    text(ctx, you === opponent ? "DRAW" : you > opponent ? "VICTORY" : "DEFEAT", 540, 350, 36, you >= opponent ? accent : "#ef9a9a", "center", "700");
    text(ctx, session.setup.yourFaction || factionLabel(session.roster.faction), 70, 235, 28, muted);
    text(ctx, session.setup.opponentFaction || "Opponent army", 1010, 235, 28, muted, "right");
    drawFactionBadge(ctx, yourIcon, 70, 265, 110, line);
    drawFactionBadge(ctx, opponentIcon, 900, 265, 110, line);
    ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(70, 405); ctx.lineTo(1010, 405); ctx.stroke();
    drawPlayerScorecard(ctx, "you", 70, 475, white, muted, line);
    drawPlayerScorecard(ctx, "opponent", 70, 970, white, muted, line);
    text(ctx, "Arcadien Army Assembler · Chapter Approved Play Mode", 70, 1540, 25, muted);
    return canvas;
  }

  function drawFactionBadge(ctx, image, x, y, size, line) {
    ctx.save();
    ctx.fillStyle = "#202830"; ctx.strokeStyle = line; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (image) {
      const inner = size - 28;
      const tint = document.createElement("canvas"); tint.width = inner; tint.height = inner;
      const tintCtx = tint.getContext("2d");
      const scale = Math.min(inner / image.naturalWidth, inner / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      tintCtx.drawImage(image, (inner - width) / 2, (inner - height) / 2, width, height);
      tintCtx.globalCompositeOperation = "source-in"; tintCtx.fillStyle = "#f5f1e8"; tintCtx.fillRect(0, 0, inner, inner);
      ctx.drawImage(tint, x + 14, y + 14);
    }
    ctx.restore();
  }

  async function loadImageAsset(src) {
    // Blob URLs inherit our origin, including in the Android asset WebView.
    // Never draw an unverified image onto the final export canvas.
    let objectUrl;
    try {
      const response = await fetch(src);
      if (!response.ok) return null;
      objectUrl = URL.createObjectURL(await response.blob());
      return await new Promise(resolve => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => {
          try {
            const probe = document.createElement("canvas");
            probe.width = probe.height = 1;
            probe.getContext("2d").drawImage(image, 0, 0, 1, 1);
            probe.toDataURL("image/png");
            resolve(image);
          } catch { resolve(null); }
        };
        image.onerror = () => resolve(null);
        image.src = objectUrl;
      });
    } catch { return null; }
    finally { if (objectUrl) URL.revokeObjectURL(objectUrl); }
  }

  function returnToListsAfterGame() {
    closeModal();
    shell.hidden = true;
    document.body.classList.remove("playModeActive");
    const start = document.getElementById("startScreen");
    const builder = document.getElementById("builderShell");
    if (start) start.hidden = false;
    if (builder) builder.hidden = true;
    session = null;
    openedFromHistory = false;
    document.dispatchEvent(new CustomEvent("arcadien-playmode-close"));
  }

  function drawPlayerScorecard(ctx, player, x, y, white, muted, line) {
    const name = player === "you" ? session.setup.yourName : session.setup.opponentName;
    text(ctx, name, x, y, 42, white, "left", "700");
    text(ctx, "R1", 520, y, 24, muted, "center"); text(ctx, "R2", 620, y, 24, muted, "center"); text(ctx, "R3", 720, y, 24, muted, "center"); text(ctx, "R4", 820, y, 24, muted, "center"); text(ctx, "R5", 920, y, 24, muted, "center");
    const rows = [
      ["Primary", "primary"], ["Secondaries", "secondary"], ["Total", "total"], ["CP remaining", "cp"]
    ];
    rows.forEach(([label, type], index) => {
      const rowY = y + 75 + index * 82;
      text(ctx, label, x, rowY, 30, index === 2 ? white : muted, "left", index === 2 ? "700" : "400");
      for (let round = 1; round <= 5; round += 1) {
        let value = type === "total" ? roundVp(player, "primary", round) + roundVp(player, "secondary", round) : type === "cp" ? cpAtRound(player, round) : roundVp(player, type, round);
        text(ctx, String(value), 420 + round * 100, rowY, 30, white, "center", type === "total" ? "700" : "400");
      }
      ctx.strokeStyle = line; ctx.beginPath(); ctx.moveTo(x, rowY + 30); ctx.lineTo(1010, rowY + 30); ctx.stroke();
    });
    text(ctx, `${totalVp(player)} VP`, 1010, y + 405, 38, white, "right", "700");
  }

  function openSelectedTerrainLayout() {
    const layout = session.setup.terrainLayout;
    if (!layout?.image) return;
    modal.hidden = false;
    modal.innerHTML = `<div class="playTerrainLayoutViewer"><header><div><span class="playModeEyebrow">BATTLEFIELD LAYOUT</span><h2>Layout ${escapeHtml(layout.option)}</h2><p><b class="red">Red · ${escapeHtml(layout.redDisposition?.name || "")}</b> · ${escapeHtml(layout.redDisposition?.mission || "")}</p><p><b class="blue">Blue · ${escapeHtml(layout.blueDisposition?.name || "")}</b> · ${escapeHtml(layout.blueDisposition?.mission || "")}</p></div><button data-close>Close</button></header><img src="${escapeHtml(terrainImageSource(layout))}" alt="Selected battlefield layout ${escapeHtml(layout.option)}"></div>`;
    modal.querySelector("[data-close]").onclick = closeModal;
  }

  function openImage(src) {
    modal.hidden = false;
    modal.innerHTML = `<div class="playImagePanel"><button data-close>Close</button><img src="${escapeHtml(src)}" alt="Mission card"></div>`;
    modal.querySelector("[data-close]").onclick = closeModal;
  }

  function closeModal() {
    modal.hidden = true; modal.innerHTML = "";
  }

  function handleNativeBack() {
    if (!modal.hidden) {
      if (openedFromHistory && shell.hidden) closeHistoryScorecard();
      else if (shell.hidden) close();
      else closeModal();
      return true;
    }
    if (!shell.hidden) {
      close();
      return true;
    }
    return false;
  }

  function totalVp(player) { return sum(session.ledger.filter(item => item.player === player)); }
  function categoryVp(player, category) { return sum(session.ledger.filter(item => item.player === player && item.category === category)); }
  function roundVp(player, category, round = session.round) { return sum(session.ledger.filter(item => item.player === player && item.round === round && item.category === category)); }
  function scoreAllowance(player, category) { return Math.max(0, Math.min(ROUND_CATEGORY_CAP - roundVp(player, category), GAME_CATEGORY_CAP - categoryVp(player, category))); }
  function scoreCapLabel(player, category) { return GAME_CATEGORY_CAP - categoryVp(player, category) <= ROUND_CATEGORY_CAP - roundVp(player, category) ? `${GAME_CATEGORY_CAP} VP per game` : `${ROUND_CATEGORY_CAP} VP this battle round`; }
  function sum(items) { return items.reduce((total, item) => total + Number(item.amount || 0), 0); }
  function primaryName(player) { return (player === "you" ? session.setup.yourPrimary : session.setup.opponentPrimary)?.name || "Primary Mission"; }
  function cpAtRound(player, round) { const rows = session.cpHistory.filter(item => item.player === player && item.round <= round); return Math.max(0, rows.reduce((total, item) => total + Number(item.amount || 0), 0)); }
  function normalize(value) { return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function primaryScoreKey(value) { return normalize(value).replace(/\s+/g, "-"); }
  function escapeHtml(value) { return String(value ?? "").replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char])); }
  function uid() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function shuffle(items) { const copy = [...items]; for (let i = copy.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }
  function factionRecord(value) {
    const key = normalize(value);
    const compact = key.replace(/\s+/g, "");
    if (!key) return null;
    return [...FACTIONS].sort((a, b) => normalize(b.label).length - normalize(a.label).length).find(item => {
      const label = normalize(item.label);
      return key === label || compact === label.replace(/\s+/g, "") || key.endsWith(label);
    }) || null;
  }
  function factionIconPath(value) { return `assets/factions/${factionRecord(value)?.icon || "unknown.svg"}`; }
  function factionLabel(value) { return String(value || "Your army").split(" - ").slice(-1)[0]; }
  function formatDate(value) { return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" }).format(new Date(value)); }
  function text(ctx, value, x, y, size, color, align = "left", weight = "400") { ctx.font = `${weight} ${size}px system-ui, sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(String(value), x, y); }

  nav?.addEventListener("click", event => {
    const button = event.target.closest("[data-play-view]");
    if (!button) return;
    currentView = button.dataset.playView;
    render();
  });
  document.getElementById("playModeExit")?.addEventListener("click", close);
  undoButton?.addEventListener("click", undoLastAction);
  document.getElementById("playModeEnd")?.addEventListener("click", () => {
    if (session?.status === "final") openFinalScorecard();
    else confirmEndGame();
  });
  modal?.addEventListener("click", event => {
    if (event.target !== modal) return;
    if (modal.querySelector(".playSetupPanel, .playLayoutPanel")) return;
    if (openedFromHistory && shell.hidden) closeHistoryScorecard();
    else closeModal();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const fullscreenClose = modal?.querySelector("[data-layout-fullscreen-close]");
    if (fullscreenClose) fullscreenClose.click();
  });

  window.ArcadienPlayMode = { open, close, handleNativeBack, hasActive, hasResult, listResults, openResult, deleteResult, exportSyncState, importSyncState, exportMigrationHistory, validateMigrationHistory: normalizeMigrationHistory, prepareMigrationImport, saveMigrationHistory, openLatestResult };
})();
