"use strict";

const fs = require("fs");
const path = require("path");
const { copySharedRuntime } = require("./shared-runtime-package");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "dist-user");

const FILES = [
  ["mobile/ui/roster-migration.js", "roster-migration.js"],
  ["mobile/ui/bootstrap-app.js", "bootstrap-app.js"],
  ["mobile/ui/styles.css", "styles.css"],
  ["mobile/ui/engine-app.js", "engine-app.js"],
  ["ui/onedrive-roster-sync.js", "onedrive-roster-sync.js"],
  ["mobile/ui/catalogue-sections.js", "catalogue-sections.js"],
  ["mobile/ui/offline-app.js", "offline-app.js"],
  ["mobile/ui/play-mode.js", "play-mode.js"],
  ["mobile/ui/roster-storage.js", "roster-storage.js"],
  ["mobile/ui/crusades.js", "crusades.js"],
  ["mobile/ui/crusade-trackers-ui.js", "crusade-trackers-ui.js"],
  ["mobile/ui/crusade-death-guard-ui.js", "crusade-death-guard-ui.js"],
  ["mobile/ui/view-state.js", "view-state.js"],
  ["mobile/ui/crusade-kroot-ui.js", "crusade-kroot-ui.js"],
  ["mobile/ui/crusade-bookkeeping-ui.js", "crusade-bookkeeping-ui.js"],
  ["mobile/ui/crusades.css", "crusades.css"],
  ["mobile/ui/app.webmanifest", "app.webmanifest"],
  ["mobile/android/app/src/main/res/drawable/crosshair.png", "app-icon-192.png"]
];

function copyFile(source, target) {
  const from = path.join(ROOT, source);
  const to = path.join(OUT_DIR, target);
  if (!fs.existsSync(from)) throw new Error(`Missing runtime file: ${source}`);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function buildIndex() {
  const source = path.join(ROOT, "mobile", "ui", "index.html");
  let html = fs.readFileSync(source, "utf8");

  html = html
    .replace('../../src/domain/crusade.js?v=1', 'domain/crusade.js?v=1')
    .replace('../../src/domain/crusade-trackers.js?v=1', 'domain/crusade-trackers.js?v=1')
    .replace('../../src/domain/crusade-death-guard.js?v=1', 'domain/crusade-death-guard.js?v=1')
    .replace('../../src/domain/crusade-kroot.js?v=1', 'domain/crusade-kroot.js?v=1')
    .replace('../../src/domain/crusade-bookkeeping.js?v=1', 'domain/crusade-bookkeeping.js?v=1')
    .replace('../../src/domain/crusade-eligibility.js?v=1', 'domain/crusade-eligibility.js?v=1')
    .replace('../../src/domain/crusade-weapons.js?v=1', 'domain/crusade-weapons.js?v=1')
    .replace('../../ui/crusade-data.js?v=1', 'crusade-data.js?v=1')
    .replace(/<script(?:\s+defer)? src="engine-data-milestone15\.js"><\/script>/, '<script defer src="engine-data-manifest.js"></script>')
    .replace(/<script(?:\s+defer)? src="engine-data-manifest\.js"><\/script>/, '<script defer src="engine-data-manifest.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/\.\.\/ui\/)?engine-runtime\.js\?v=[^"]+"><\/script>/, '<script defer src="engine-runtime.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}src\/domain\/army\.js\?v=[^"]+"><\/script>/, '<script defer src="domain/army.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}src\/domain\/new-recruit-import\.js\?v=[^"]+"><\/script>/, '<script defer src="domain/new-recruit-import.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}src\/domain\/roster-document\.js\?v=[^"]+"><\/script>/, '<script defer src="domain/roster-document.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}src\/domain\/roster-share-code\.js\?v=[^"]+"><\/script>/, '<script defer src="domain/roster-share-code.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}node_modules\/qrcode-generator\/qrcode\.js\?v=[^"]+"><\/script>/, '<script defer src="vendor/qrcode-generator.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}src\/domain\/roster-qr\.js\?v=[^"]+"><\/script>/, '<script defer src="domain/roster-qr.js"></script>')
    .replace(/<script(?:\s+defer)? src="(?:\.\.\/){1,2}src\/domain\/sheets\.js\?v=[^"]+"><\/script>/, '<script defer src="domain/sheets.js"></script>')
    .replace(/<script(?:\s+defer)? src="catalogue-sections\.js\?v=[^"]+"><\/script>/, '<script defer src="catalogue-sections.js"></script>')
    .replace(/<script(?:\s+defer)? src="onedrive-roster-sync\.js\?v=[^"]+"><\/script>/, '<script defer src="onedrive-roster-sync.js"></script>')
    .replace(/<script(?:\s+defer)? src="\.\.\/\.\.\/ui\/assets\/11th\/terrain-layouts\/manifest\.js\?v=([^"]+)"><\/script>/, '<script defer src="assets/11th/terrain-layouts/manifest.js?v=$1"></script>')
    .replace(/<script(?:\s+defer)? src="engine-app\.js\?v=([^"]+)"><\/script>/, '<script defer src="engine-app.js?v=$1"></script>');

  fs.writeFileSync(path.join(OUT_DIR, "index.html"), html, "utf8");
}

function writeReadme() {
  const readme = [
    "Roster Builder",
    "",
    "This folder is the offline runtime build of the roster builder.",
    "",
    "Use:",
    "- In the desktop app, run Roster Builder from the installed shortcut.",
    "- For a plain browser check, open index.html from this folder.",
    "",
    "Saved rosters:",
    "- In the desktop app, saves live in the app's local Windows data folder.",
    "- The rules data is bundled in engine-data-manifest.js plus engine-data/*.js and does not require internet access.",
    "",
    "Generated files in this folder should not be edited by hand. Rebuild from the project source instead."
  ].join("\r\n");

  fs.writeFileSync(path.join(OUT_DIR, "README.txt"), readme, "utf8");
}

function main() {
  require("./build-crusade-data").buildCrusadeData();
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [source, target] of FILES) copyFile(source, target);
  copySharedRuntime(ROOT, OUT_DIR);
  buildIndex();
  writeReadme();

  const bundle = fs.statSync(path.join(OUT_DIR, "engine-data-manifest.js"));
  console.log(`Built ${OUT_DIR}`);
  console.log(`Runtime manifest: ${(bundle.size / 1024 / 1024).toFixed(2)} MB`);
}

if (require.main === module) main();
