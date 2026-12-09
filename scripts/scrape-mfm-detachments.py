#!/usr/bin/env python3
"""Extract the complete MFM detachment DP/disposition schedule."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

from lxml import html


ROOT = Path(__file__).resolve().parents[1]
MFM_ROOT = "https://40k-rules.warhammer-community.com/en"
DEFAULT_OUTPUT = ROOT / "data" / "manual-rules" / "wh40k-11e-mfm-detachments.json"
DP_RE = re.compile(r"(\d+)\s*DP\b", re.I)
DISPOSITION_NAMES = {
    "DISRUPTION": "Disruption",
    "PRIORITY ASSETS": "Priority Assets",
    "PURGE THE FOE": "Purge the Foe",
    "RECONNAISSANCE": "Reconnaissance",
    "TAKE AND HOLD": "Take and Hold",
}


def load_points_helpers():
    path = Path(__file__).with_name("scrape-mfm-points.py")
    spec = importlib.util.spec_from_file_location("scrape_mfm_points", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def fetch_document(url: str, version: str):
    request = Request(url, headers={"User-Agent": f"ArcadienArmyAssembler-MFM/{version}"})
    return html.fromstring(urlopen(request, timeout=30).read())


def faction_pages(version: str):
    document = fetch_document(MFM_ROOT, version)
    urls = {
        urljoin(MFM_ROOT, href)
        for href in document.xpath("//a/@href")
        if re.fullmatch(r"/en/[a-z0-9-]+", href or "")
        and href not in {"/en/core-rules", "/en/update-log"}
    }
    return sorted(urls)


def extract_document(document, url: str, helpers):
    replacements = helpers.replacement_map(document)
    faction_slug = urlparse(url).path.rstrip("/").split("/")[-1]
    rows = []
    for card in document.xpath("//div[contains(@class,'print:break-inside-avoid-page')]"):
        if len(card) < 2 or len(card[0]) < 2:
            continue
        header = card[0]
        dp_text = helpers.resolved_text(header[-1], replacements)
        dp_match = DP_RE.search(dp_text)
        if not dp_match:
            continue
        name = helpers.resolved_text(header[0], replacements)
        dispositions = [
            DISPOSITION_NAMES[text.upper()]
            for child in card[1:]
            if (text := helpers.resolved_text(child, replacements)).upper() in DISPOSITION_NAMES
        ]
        if not name or not dispositions:
            continue
        card_text = helpers.resolved_text(card, replacements)
        unique_tags = [
            text.split(":", 1)[1].strip()
            for child in card[1:]
            if (text := helpers.resolved_text(child, replacements)).upper().startswith("UNIQUE:")
        ]
        rows.append({
            "factionSlug": faction_slug,
            "sourceUrl": url,
            "detachmentName": name,
            "detachmentPoints": int(dp_match.group(1)),
            "forceDisposition": dispositions[0],
            "forceDispositions": list(dict.fromkeys(dispositions)),
            "uniqueTags": unique_tags,
            "dispositionChanged": "FORCE DISPOSITION(S) CHANGED" in card_text,
            "detachmentPointsChanged": "▲" in dp_text or "▼" in dp_text,
        })
    return rows


def extract_page(url: str, helpers, version: str):
    return extract_document(fetch_document(url, version), url, helpers)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--input-dir", type=Path)
    parser.add_argument("--version", default="1.4")
    args = parser.parse_args()
    helpers = load_points_helpers()
    rows = []
    if args.input_dir:
        for page_path in sorted(args.input_dir.glob("*.html")):
            slug = page_path.stem
            url = f"{MFM_ROOT}/{slug}"
            document = html.fromstring(page_path.read_bytes())
            rows.extend(extract_document(document, url, helpers))
    else:
        for url in faction_pages(args.version):
            rows.extend(extract_page(url, helpers, args.version))
    rows.sort(key=lambda item: (item["factionSlug"], item["detachmentName"]))
    payload = {
        "schemaVersion": 1,
        "source": MFM_ROOT,
        "version": args.version,
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "detachments": rows,
    }
    args.output.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({
        "total": len(rows),
        "factions": len({item["factionSlug"] for item in rows}),
        "dispositionChanges": sum(item["dispositionChanged"] for item in rows),
        "detachmentPointChanges": sum(item["detachmentPointsChanged"] for item in rows),
    }, indent=2))


if __name__ == "__main__":
    main()
