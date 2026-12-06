"""Download the recorded sources for the sound effects from Wikimedia Commons.

Every file is checked against the licence whitelist (CC0, public domain, CC BY,
CC BY-SA) before it is saved. Metadata (title, author, licence, page URL) goes
to sources.json next to the files and is copied into the sfx manifest credits.

Run:  python3 -I tools/audio/sfx/fetch.py
Out:  src_assets/sfx_20261028/commons/*  and  .../commons/sources.json
"""
import html
import json
import pathlib
import re
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "src_assets" / "sfx_20261028" / "commons"
UA = "DinostadenSFX/0.1 (local game prototype; sound effects)"
API = "https://commons.wikimedia.org/w/api.php"

# Commons file titles, grouped by what they become in the game.
TITLES = [
    # T-rex: big cats, crocodilians, elephant, bear
    "File:Lionroar.wav",
    "File:439280 schots angry-tiger.wav",
    "File:Alligatorbellow1.ogg",
    "File:27alligator2bellow.ogg",
    "File:Elephant voice - trumpeting.ogg",
    "File:Yellowstone sound library - Grizzly Bears Roar - 001.mp3",
    "File:Cri du chameau.wav",
    # Raptor: hawks, crane, raven, geese
    "File:Buteo jamaicensis - Red-tailed Hawk - XC71575.ogg",
    "File:Yellowstone sound library - Common Raven - 001.mp3",
    "File:Gull 1.ogg",
    # (the rest in priority order: upload.wikimedia.org answers 429 with a
    # ten-minute Retry-After, so only a few arrive per hour)
    "File:Mudchute cow 1.ogg",
    "File:Two.european.bison.grunting.ogg",
    "File:Yellowstone sound library - Sandhill Crane - 001.mp3",
    "File:Screaming Hawk.wav",
    "File:Geese Honking (loud).ogg",
    "File:Gull 2.ogg",
    "File:Möwengeschrei.ogg",
]

ALLOWED = re.compile(r"^(CC0|Public domain|PD.*|CC BY(-SA)? \d(\.\d)?.*)$", re.I)


def get_json(params):
    params = dict(params, format="json")
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(4 * (attempt + 1))
                continue
            raise
    raise RuntimeError("rate limited: " + url)


def strip_html(s):
    s = re.sub(r"<[^>]+>", "", s or "")
    return html.unescape(re.sub(r"\s+", " ", s).strip())


def safe_name(title):
    name = title.split(":", 1)[1]
    name = re.sub(r"[^A-Za-z0-9._-]+", "_", name)
    return name


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    meta_path = OUT / "sources.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    for title in TITLES:
        fname = safe_name(title)
        dest = OUT / fname
        if dest.exists() and fname in meta:
            continue
        d = get_json({
            "action": "query", "titles": title, "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiextmetadatafilter": "LicenseShortName|LicenseUrl|Artist|Credit",
        })
        page = next(iter(d["query"]["pages"].values()))
        if "imageinfo" not in page:
            print("missing:", title)
            continue
        ii = page["imageinfo"][0]
        md = ii.get("extmetadata", {})
        lic = md.get("LicenseShortName", {}).get("value", "")
        if not ALLOWED.match(lic) or "NC" in lic or "ND" in lic:
            print("licence rejected:", title, lic)
            continue
        req = urllib.request.Request(ii["url"], headers={"User-Agent": UA})
        for attempt in range(3):
            try:
                dest.write_bytes(urllib.request.urlopen(req, timeout=300).read())
                break
            except urllib.error.HTTPError as e:
                if e.code != 429:
                    raise
                # upload.wikimedia.org answers 429 with Retry-After (600 s):
                # honour it instead of hammering
                wait = min(int(e.headers.get("Retry-After", "60") or 60), 660)
                print(f"429, waiting {wait} s: {title}", flush=True)
                time.sleep(wait + 5)
        else:
            print("download rate limited, skipped:", title, flush=True)
            continue
        meta[fname] = {
            "title": title.split(":", 1)[1],
            "author": strip_html(md.get("Artist", {}).get("value", "")) or "okänd",
            "license": lic,
            "license_url": md.get("LicenseUrl", {}).get("value", ""),
            "url": ii.get("descriptionurl", ""),
            "file_url": ii["url"],
            "bytes": ii.get("size"),
        }
        print(f"ok  {lic:14s} {dest.stat().st_size:>9} {fname}", flush=True)
        meta_path.write_text(json.dumps(meta, indent=1, ensure_ascii=False))
        time.sleep(20)
    meta_path.write_text(json.dumps(meta, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
