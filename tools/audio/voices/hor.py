#!/usr/bin/env python3
"""The judge of the spoken lines (nobody here can listen): every file is written back by speech
recognition (ElevenLabs Scribe, 330 credits a minute) and compared with the line as it should be said.
Catches a voice that says other words, adds words or babbles. Results are kept per file in
blender/cache/voices_hor.json, so a second run only hears new files.

  python3 tools/audio/voices/hor.py            # all files not heard yet
  python3 tools/audio/voices/hor.py Sixten     # only these people
"""
import difflib, json, re, sys, urllib.request, uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_voices as B

OUT = B.OUT
CACHE = B.ROOT / "blender" / "cache" / "voices_hor.json"
NUM = {w: str(i) for i, w in enumerate(B.ONES)}


def norm(t):
    t = t.lower().replace("i dag", "idag").replace("s:t", "sankt")
    return [NUM.get(w, w) for w in re.sub(r"[^a-zåäöéü0-9 ]", " ", t).split()]


def hear(path):
    b = uuid.uuid4().hex
    head = "".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k, v in (("model_id", "scribe_v1"), ("language_code", "sv"), ("tag_audio_events", "false")))
    body = (head + f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.m4a"\r\nContent-Type: audio/mp4\r\n\r\n').encode() + path.read_bytes() + f"\r\n--{b}--\r\n".encode()
    req = urllib.request.Request("https://api.elevenlabs.io/v1/speech-to-text", data=body,
                                 headers={"xi-api-key": B.el_key(), "User-Agent": "curl/8", "Content-Type": "multipart/form-data; boundary=" + b})
    return json.load(urllib.request.urlopen(req, timeout=180)).get("text", "")


def main():
    who = set(sys.argv[1:])
    man = json.loads((OUT / "manifest.json").read_text())
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    todo = [(k, e) for k, e in man["lines"].items() if e["file"] not in cache and (not who or k.split("|")[0] in who)]
    with ThreadPoolExecutor(3) as ex:
        for (k, e), got in zip(todo, ex.map(lambda ke: hear(OUT / ke[1]["file"]), todo)):
            cache[e["file"]] = got
    CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=0))
    bad = []
    for k, e in man["lines"].items():
        if e["file"] not in cache or (who and k.split("|")[0] not in who):
            continue
        said = B.speakable(k.split("|", 1)[1])
        a, b = norm(said), norm(cache[e["file"]])
        r = difflib.SequenceMatcher(None, a, b).ratio()
        extra = len(b) - len(a)
        if r < 0.8 or extra >= 3:
            bad.append((r, extra, k, cache[e["file"]]))
    heard = sum(1 for k, e in man["lines"].items() if e["file"] in cache)
    print(f"{heard} av {len(man['lines'])} repliker hörda, {len(bad)} avviker (likhet under 0,8 eller minst tre ord för mycket)")
    for r, extra, k, got in sorted(bad):
        print(f"  {r:.2f} {extra:+d} ord  {k}\n        hört: {got}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
