#!/usr/bin/env python3
"""The people's voices in the talks (Kim 2026-11-22: "dom ska prata med en på
riktigt"). Every line of every quest file is spoken by a Swedish speech
synthesis run on this Mac (Piper, two Swedish voices), shifted per person
(pitch and pace), set to the level of the game's people sounds and saved as
AAC with a manifest the game reads (web/src/voices.js).

  tools/audio/voices/.venv/bin/python tools/audio/voices/build_voices.py           # new and changed lines
  tools/audio/voices/.venv/bin/python tools/audio/voices/build_voices.py --all     # every line again
  tools/audio/voices/.venv/bin/python tools/audio/voices/build_voices.py --check   # nothing made: what is missing

A new quest gets its voices by running this again: the lines are read out of
the quest files by running them (lines.mjs, through Vite), nothing is listed
by hand. A person not in PEOPLE gets a voice from their figure (people.json:
woman, man, child, older) and their name (a little higher or lower, quicker
or slower), or from `voice: { base, semi, length }` on their spec in the quest.

The voices (src_assets/piper/, fetched with --fetch):
  sv_SE-alma-medium  a woman, Daniel Nylander, CC BY 4.0 (trained on NST)
  sv_SE-nst-medium   a man, KBLab (Kungliga biblioteket), dataset NST, CC0; the
                     piper-voices repository is MIT
Out: web/public/assets/audio/voices/<person>/<hash>.m4a and manifest.json
(lines, speakers, credits, loudness per file).

Setup once: uv venv tools/audio/voices/.venv --python 3.12 &&
uv pip install --python tools/audio/voices/.venv/bin/python piper-tts
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WEB = ROOT / "web"
OUT = WEB / "public" / "assets" / "audio" / "voices"
MODELS = ROOT / "src_assets" / "piper"

HF = "https://huggingface.co/rhasspy/piper-voices/resolve/main/sv/sv_SE/{v}/medium/{f}"
BASES = {
    "alma": {
        "file": "sv_SE-alma-medium.onnx", "sha256": "f75455eb6afeb1db9e2905d5bd7e4115afcd3710e0d399b6a40981766d32fedc",
        "credit": {"title": "Piper-rösten sv_SE-alma-medium", "author": "Daniel Nylander (yeagersthlm), tränad på NST:s svenska taldatabas (Språkbanken, Nasjonalbiblioteket)",
                   "license": "CC BY 4.0", "url": "https://huggingface.co/yeagersthlm/piper-voice-sv-alma",
                   "note": "Kvinnorösten: Lena, Nora, Ingrid, Mormor och barnen, var och en med egen tonhöjd och takt"},
    },
    "nst": {
        "file": "sv_SE-nst-medium.onnx", "sha256": "df011f56825a59dd1efc080c38a65a1ef70407e60f63050e9246f43a3d7e471e",
        "credit": {"title": "Piper-rösten sv_SE-nst-medium", "author": "KBLab, Kungliga biblioteket, tränad på NST:s svenska taldatabas (Språkbanken, Nasjonalbiblioteket)",
                   "license": "CC0 (datamängden), MIT (piper-voices)", "url": "https://huggingface.co/rhasspy/piper-voices/tree/main/sv/sv_SE/nst/medium",
                   "note": "Mansrösten: Bashqim, kungen och kocken, var och en med egen tonhöjd och takt"},
    },
}
SOFTWARE = {"title": "Piper (talsyntesen)", "author": "Michael Hansen och Open Home Foundation", "license": "GPL-3.0-or-later (piper-tts 1.9), körd lokalt",
            "url": "https://github.com/OHF-Voice/piper1-gpl", "note": "Programmet ger inga rättigheter till ljudet; rösternas licenser ovan gäller"}

# One voice per person: base voice, semitones up or down, pace (Piper's
# length_scale: over 1 slower), expressiveness (noise_scale). The base voices
# speak at about 190 Hz (alma) and 80 to 120 Hz (nst, measured --measure).
PEOPLE = {
    "Bashqim": dict(base="nst", semi=2.5, length=0.98, noise=0.8),       # the greengrocer: warm, lively
    "Kungen":  dict(base="nst", semi=-1.5, length=1.14, noise=0.6),       # the king: lower, slow, regal
    "Kocken":  dict(base="nst", semi=0.0, length=0.86, noise=0.85),         # the cook: quick, busy
    "Lena":    dict(base="alma", semi=0.0, length=0.95, noise=0.67),      # the head teacher
    "Nora@p11": dict(base="alma", semi=1.5, length=0.88, noise=0.75),     # the courier (trotzig): young, quick; name@variant when two share a name
    "Ingrid":  dict(base="alma", semi=-1.0, length=1.02, noise=0.6),      # the Academy: clear, careful
    "Mormor":  dict(base="alma", semi=-2.5, length=1.1, noise=0.62),      # grandmother: lower, slower, warm
    "Ella":    dict(base="alma", semi=4.5, length=0.9, noise=0.8),        # the children: higher, quicker
    "Saga":    dict(base="alma", semi=5.0, length=0.92, noise=0.8),
    "Omar":    dict(base="alma", semi=2.5, length=0.94, noise=0.8),
    "Leo":     dict(base="alma", semi=3.5, length=0.88, noise=0.8),
    # side quests 4 to 7 (another branch, 2026-11-22): chosen here so they differ from the rest
    "Rut":     dict(base="alma", semi=-0.5, length=0.95, noise=0.72),     # the fishmonger
    "Agnes":   dict(base="alma", semi=0.8, length=0.97, noise=0.65),      # the guide
    "Prästen": dict(base="nst", semi=-1.0, length=1.08, noise=0.6),       # the priest: calm
    "Morfar":  dict(base="nst", semi=-2.5, length=1.12, noise=0.6),       # a grandfather
}
# ---------------------------------------------------------------- ElevenLabs (Kim 2026-12-09: "använd rätt röster för rätt karaktär")
# One voice per person. Library voices are native Swedish speakers; the six old people are voices designed
# for the game (Voice Design, saved on the account). ElevenLabs does not make children's voices, so the
# children are young women's voices raised (semi), as before. The key is read from the environment or from
# ELEVENLABS_API_KEY= in ~/.claude/.env or the project's .env, never from the repository.
EL_MODEL = "eleven_multilingual_v2"
EL = lambda voice, label, sex="f", semi=0.0, stab=0.5, style=0.15: dict(engine="eleven", voice=voice, label=label, sex=sex, semi=semi, stab=stab, style=style)
CAST = {
    # designed for the game
    "Mormor":  EL("mMTl7yUQG3NE03shZq3d", "Dinostaden Mormor (designad)", stab=0.55),
    "Ingrid":  EL("kTNLulksH1p81CFVGDTw", "Dinostaden Ingrid (designad)", stab=0.6, style=0.05),
    "Greta":   EL("gW0UIv8nJzKdAVOQ6k03", "Dinostaden Greta (designad)", stab=0.6, style=0.05),
    "Kungen":  EL("yLDS7QIu61slT4l1LMVn", "Dinostaden Kungen (designad)", "m", stab=0.55),
    "Sixten":  EL("wdn3jtTnN6CWsXEpD18M", "Dinostaden Sixten (designad)", "m", stab=0.75, style=0.0),
    "Morfar":  EL("ivYWXeZIJje9iypuxSMi", "Dinostaden Morfar (designad)", "m", stab=0.55),
    # women
    "Lena":            EL("kPdGSxhZAqy4bmPAf9iJ", "Evelina"),                         # the head teacher: calm, clear
    "Nora":            EL("tPrL2xYfkQnwJhHMMdRM", "Saga", stab=0.4, style=0.3),       # the courier: young, quick
    "Agnes":           EL("4Ct5uMEndw4cJ7q0Jx0l", "Elin"),                            # the guide
    "Rut":             EL("ZSHzpa6aUvhjzShiBmYw", "Sanna Hartfield (Sassy)", stab=0.4, style=0.3),  # the fishmonger
    "Elsa":            EL("QLfvbukvQvrPOx9HXQ3x", "Louise (Warm and Friendly)"),
    "Maja":            EL("6t6kdi8hAnBYTTvzE62o", "Malin (Commercial)", stab=0.45, style=0.25),
    "Flaggkonstapeln": EL("a2RZfOPKpyNO38vDv3DD", "Annie", stab=0.55, style=0.1),     # military: low, serious
    "Vakten":          EL("4xkUqaR9MYOJHoaC1Nak", "Sanna Hartfield (Direct)"),
    # the children: young women's voices, raised
    "Tyra":  EL("cLAH1kXlkAivJHxCW601", "Olivia", semi=3.0, stab=0.4, style=0.3),
    "Ella":  EL("ycdKCM2Fj0Us7dTwCGoM", "Lisa", semi=3.5, stab=0.4, style=0.3),
    "Saga":  EL("tPrL2xYfkQnwJhHMMdRM", "Saga", semi=4.0, stab=0.4, style=0.3),
    "Milo":  EL("ycdKCM2Fj0Us7dTwCGoM", "Lisa", "m", semi=1.5, stab=0.45, style=0.2),
    "Omar":  EL("cLAH1kXlkAivJHxCW601", "Olivia", "m", semi=1.0, stab=0.45, style=0.2),
    "Leo":   EL("6t6kdi8hAnBYTTvzE62o", "Malin (Commercial)", "m", semi=2.5, stab=0.45, style=0.2),
    # men
    "Bashqim":       EL("5HcCNGCkBaCskqPXwg0A", "Jonas Andersson", "m", stab=0.4, style=0.3),      # the greengrocer: warm, lively
    "Kocken":        EL("1uZ0SLDbZd88cfCPzFQo", "Mathias", "m", stab=0.4, style=0.3),              # the cook: quick, busy
    "Mogge":         EL("GQpJntYFtxTvvviYnfFj", "Niklas", "m"),
    "Olle":          EL("6eknYWL7D5Z4nRkDy15t", "Tommy Thunstroem", "m"),
    "Folke":         EL("ralbuCZ5vQOe3OwaYhYc", "Kalle", "m", stab=0.45, style=0.25),              # tells the story of the flag
    "Prästen":       EL("tJVXwQliT1gkYUnkFGiV", "Stefan Karlsson", "m", stab=0.6, style=0.05),
    "Fartygschefen": EL("x0u3EW21dbrORJzOq1m9", "Adam Composer", "m", stab=0.55, style=0.1),
    "Kanonjären":    EL("TIMFVcMCO4bdy7J79GWF", "Andreas", "m", stab=0.55, style=0.1),
    "Viggo":         EL("JhAQDwsLijg4qbxGNQGH", "Max F. Baumgartner", "m"),
}
# People who speak with Piper also when the rest of the cast is ElevenLabs': a person added on a branch
# without the key gets a voice run on this Mac (2026-12-27, Flygturen). Give them a CAST voice when wanted:
# a name in CAST goes before this.
LOCAL = {
    "Ebba": dict(base="alma", semi=-0.8, length=1.02, noise=0.66),     # the birdwatcher at Kastellet: calm, a little low
}
EL_CREDIT = {"title": "ElevenLabs talsyntes (" + EL_MODEL + ")", "author": "ElevenLabs; rösterna ur röstbiblioteket och sex röster designade för spelet",
             "license": "ElevenLabs villkor, betald plan med kommersiell licens", "url": "https://elevenlabs.io",
             "note": "En röst per person; barnens röster är unga vuxna röster höjda i tonläge"}


def el_key():
    k = os.environ.get("ELEVENLABS_API_KEY")
    for f in (Path.home() / ".claude" / ".env", ROOT / ".env"):
        if not k and f.exists():
            for line in f.read_text().splitlines():
                if line.startswith("ELEVENLABS_API_KEY="):
                    k = line.split("=", 1)[1].strip().strip('"')
    if not k:
        sys.exit("ELEVENLABS_API_KEY saknas (miljön, ~/.claude/.env eller projektets .env)")
    return k


def el_speech(text, v):
    body = {"text": text, "model_id": EL_MODEL, "voice_settings": {"stability": v["stab"], "similarity_boost": 0.8, "style": v["style"], "use_speaker_boost": True}}
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{v['voice']}?output_format=mp3_44100_128", data=json.dumps(body).encode(),
                                 headers={"xi-api-key": el_key(), "Content-Type": "application/json", "User-Agent": "curl/8"})
    for attempt in range(4):
        try:
            return urllib.request.urlopen(req, timeout=120).read()
        except urllib.error.HTTPError as e:
            msg = e.read()[:300].decode(errors="replace")
            if e.code in (429, 500, 502, 503) and attempt < 3:
                import time; time.sleep(4 * (attempt + 1)); continue
            sys.exit(f"ElevenLabs {e.code} för {v['label']}: {msg}")


# a person not listed: from their figure (people.json role and sex)
DEFAULT = {
    ("child", "f"): dict(base="alma", semi=4.5, length=0.9, noise=0.8),
    ("child", "m"): dict(base="alma", semi=3.0, length=0.9, noise=0.8),
    ("elderly", "f"): dict(base="alma", semi=-2.0, length=1.08, noise=0.62),
    ("elderly", "m"): dict(base="nst", semi=-1.5, length=1.1, noise=0.6),
    ("", "f"): dict(base="alma", semi=0.0, length=0.95, noise=0.67),
    ("", "m"): dict(base="nst", semi=0.0, length=0.95, noise=0.67),
}
# the people sounds' level (tools/audio/sfx: category people -18 LUFS momentary max), a little under the peaks
TARGET_M = -18.0
CEIL_TP = -1.5
SR_OUT = 44100
BITRATE = "64k"
ENGINE = "eleven"   # or "piper" (--engine piper): the old voices, run on this Mac
CHAIN = "v4"      # bump to make every file again when the processing changes

# words Piper says better spelled another way (only for the speech; the screen keeps the real spelling)
PRON = {"Bashqims": "Basjkims", "Bashqim": "Basjkim", "Gyldene": "Gyllene"}


# ---------------------------------------------------------------- numbers as words
ONES = ["noll", "ett", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv", "tretton", "fjorton", "femton",
        "sexton", "sjutton", "arton", "nitton"]
TENS = {2: "tjugo", 3: "trettio", 4: "fyrtio", 5: "femtio", 6: "sextio", 7: "sjuttio", 8: "åttio", 9: "nittio"}
ORD = ["", "första", "andra", "tredje", "fjärde", "femte", "sjätte", "sjunde", "åttonde", "nionde", "tionde", "elfte", "tolfte", "trettonde",
       "fjortonde", "femtonde", "sextonde", "sjuttonde", "artonde", "nittonde", "tjugonde"]
MONTHS = "januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december"


def words(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (ONES[n % 10] if n % 10 else "")
    if n < 1000:
        return ONES[n // 100] + "hundra" + (words(n % 100) if n % 100 else "")
    if n < 1000000:
        return (words(n // 1000) if n // 1000 > 1 else "et") + "tusen" + (words(n % 1000) if n % 1000 else "")
    return str(n)


def year(n):
    if 1100 <= n <= 1999:
        return words(n // 100) + "hundra" + (words(n % 100) if n % 100 else "")
    return words(n)


def ordinal(n):
    if n <= 20:
        return ORD[n]
    if n < 30:
        return "tjugo" + ORD[n - 20]
    return "trettio" + ORD[n - 30] if n > 30 else "trettionde"


def speakable(text):
    """The line as Piper should say it: no {namn}, numbers as words, a few names spelled as said."""
    t = re.sub(r"\s*,?\s*\{namn\}", "", text)
    t = t.replace("\u201d", "").replace("\u201c", "").replace('"', "")
    t = re.sub(r"\bden (\d{1,2}) (" + MONTHS + r")\b", lambda m: "den " + ordinal(int(m.group(1))) + " " + m.group(2), t)
    t = re.sub(r"\b(\d{4})-talet\b", lambda m: year(int(m.group(1))) + "talet", t)
    t = re.sub(r"\b(\d{4})\b", lambda m: year(int(m.group(1))), t)
    t = re.sub(r"\b(\d{1,3})\b", lambda m: words(int(m.group(1))), t)
    for a, b in PRON.items():
        t = re.sub(r"\b" + a + r"\b", b, t)
    t = re.sub(r"\s+", " ", t).strip()
    if t and t[-1] not in ".!?":
        t += "."
    return t


# ---------------------------------------------------------------- the people
def slug(name):
    s = name.lower()
    for a, b in (("å", "a"), ("ä", "a"), ("ö", "o"), ("é", "e")):
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_") or "x"


def voice_for(name, spec, variants, local=False):
    # local: the person's Piper voice whatever the engine (a line marked local by lines.mjs)
    if spec and spec.get("voice") and (ENGINE != "eleven" or local):
        v = dict(DEFAULT[("", "f")]); v.update(spec["voice"]); return v
    vid = f"{name}@{(spec or {}).get('variant') or ''}"
    if ENGINE == "eleven" and not local:
        if name not in CAST and name in LOCAL:
            return dict(LOCAL[name])
        if name not in CAST:
            sys.exit(f"{name} har ingen röst i CAST")
        return dict(CAST[name], base="alma" if CAST[name]["sex"] == "f" else "nst", length=1.0)
    if vid in PEOPLE:
        return dict(PEOPLE[vid])
    if name in PEOPLE:
        return dict(PEOPLE[name])
    V = variants.get((spec or {}).get("variant") or "", {})
    role = V.get("role") if V.get("role") in ("child", "elderly") else ""
    v = dict(DEFAULT[(role, V.get("sex", "f"))])
    # each new person a little different: up to a semitone and 6 % of pace, from the name
    h = int(hashlib.sha1(name.encode()).hexdigest()[:8], 16)
    v["semi"] = round(v["semi"] + ((h % 21) - 10) / 10, 1)
    v["length"] = round(v["length"] * (1 + (((h >> 8) % 13) - 6) / 100), 3)
    return v


def web_params(v):
    """For the browser's own voice when a file is missing (voices.js): pitch 0..2, rate."""
    base = 1.0 if v["base"] == "alma" else 0.8
    return {"web_pitch": round(max(0.3, min(2.0, base * 2 ** (v["semi"] / 12))), 2), "web_rate": round(1 / v["length"], 2)}


# ---------------------------------------------------------------- audio
def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def ebur(path):
    """ffmpeg's ebur128 (the judge): integrated, momentary max, true peak."""
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-v", "verbose", "-i", str(path), "-af", "ebur128=peak=true:framelog=verbose", "-f", "null", "-"],
                       capture_output=True, text=True)
    err = p.stderr
    ms = [float(m) for m in re.findall(r"\bM:\s*(-?[\d.]+)", err)]
    I = re.search(r"I:\s*(-?[\d.]+) LUFS\s*\n\s*Threshold", err)
    tp = re.findall(r"Peak:\s*(-?[\d.inf]+) dBFS", err)
    return {"I": float(I.group(1)) if I else None, "M": max(ms) if ms else None, "TP": float(tp[-1]) if tp and tp[-1] not in ("-inf",) else None}


def duration(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]).stdout.strip())


_loaded = {}


def piper_voice(base):
    if base not in _loaded:
        from piper import PiperVoice
        _loaded[base] = PiperVoice.load(str(MODELS / BASES[base]["file"]))
    return _loaded[base]


def synth(text, v, out_m4a, tmp):
    raw = Path(tmp) / "raw.wav"
    if v.get("engine") == "eleven":
        mp3 = Path(tmp) / "raw.mp3"
        mp3.write_bytes(el_speech(text, v))
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(mp3), "-ac", "1", str(raw)])
    else:
        from piper import SynthesisConfig
        with wave.open(str(raw), "wb") as w:
            piper_voice(v["base"]).synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=v["length"], noise_scale=v.get("noise", 0.667), noise_w_scale=0.8))
    sr = wave.open(str(raw)).getframerate()
    r = 2 ** (v["semi"] / 12)
    # pitch (and with it the voice's size) by resampling, the pace kept; silence trimmed at both ends with
    # 80 ms left; the rumble under 80 Hz away
    trim = "silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.08,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.12,areverse"
    shaped = Path(tmp) / "shaped.wav"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-af",
         f"asetrate={sr * r:.0f},aresample={SR_OUT},atempo={1 / r:.5f},highpass=f=80,{trim}", "-ac", "1", "-ar", str(SR_OUT), str(shaped)])
    # level: the momentary max at TARGET_M, peaks under CEIL_TP
    m = ebur(shaped)
    gain = TARGET_M - (m["M"] if m["M"] is not None else TARGET_M)
    lev = Path(tmp) / "lev.wav"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(shaped), "-af",
         f"volume={gain:.2f}dB,alimiter=limit={10 ** (CEIL_TP / 20):.4f}:attack=2:release=60:level=disabled", "-ar", str(SR_OUT), str(lev)])
    out_m4a.parent.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(lev), "-c:a", "aac", "-b:a", BITRATE, "-ac", "1", "-ar", str(SR_OUT),
         "-movflags", "+faststart", str(out_m4a)])


# ---------------------------------------------------------------- main
def fetch_models():
    MODELS.mkdir(parents=True, exist_ok=True)
    for v, B in BASES.items():
        for f in (B["file"], B["file"] + ".json"):
            dst = MODELS / f
            if not dst.exists():
                print("hämtar", f)
                urllib.request.urlretrieve(HF.format(v=v, f=f), dst)
        h = hashlib.sha256((MODELS / B["file"]).read_bytes()).hexdigest()
        if h != B["sha256"]:
            sys.exit(f"{B['file']}: sha256 {h} är inte {B['sha256']}")


def read_lines():
    p = subprocess.run(["node", str(HERE / "lines.mjs")], cwd=WEB, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("lines.mjs: " + p.stderr[-2000:])
    if p.stderr.strip():
        print(p.stderr.strip(), file=sys.stderr)
    return json.loads(p.stdout)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true", help="make every file again")
    ap.add_argument("--check", action="store_true", help="make nothing, list what is missing")
    ap.add_argument("--fetch", action="store_true", help="fetch the two voices into src_assets/piper")
    ap.add_argument("--engine", choices=("eleven", "piper"), default="eleven")
    ap.add_argument("--only", help="comma separated names: make only these people's lines (the others keep their files)")
    a = ap.parse_args()
    global ENGINE
    ENGINE = a.engine
    only = set(a.only.split(",")) if a.only else None
    if a.fetch or (ENGINE == "piper" and not all((MODELS / B["file"]).exists() for B in BASES.values())):
        fetch_models()
    variants = json.loads((WEB / "public/assets/people/people.json").read_text())["variants"]
    data = read_lines()
    lines, specs = data["lines"], data["speakers"]
    man_path = OUT / "manifest.json"
    old = json.loads(man_path.read_text()) if man_path.exists() else {"lines": {}}
    # one voice per person: a name with one figure is the person; the same name with two figures
    # (two quests' people called Nora) is two people, name@variant
    figs = {}
    for l in lines:
        figs.setdefault(l["who"], set()).add(l.get("variant") or "")
    voices, speakers, entries, missing = {}, {}, {}, []
    local_voices = {}
    for name in sorted(figs):
        for fig in sorted(figs[name]):
            vid = f"{name}@{fig}"
            v = voice_for(name, specs.get(vid) or {"variant": fig or None}, variants)
            voices[vid] = {**v, **web_params(v), "dir": slug(name) + ("_" + fig if len(figs[name]) > 1 and fig else "")}
            # the same person's Piper voice, for the lines marked local (the help line's handovers, 2026-12-29:
            # made on a branch without the key; take the mark away in lines.mjs to have them in the person's own voice)
            if v.get("engine") == "eleven" and any(l.get("local") and l["who"] == name and (l.get("variant") or "") == fig for l in lines):
                lv = voice_for(name, specs.get(vid) or {"variant": fig or None}, variants, local=True)
                local_voices[vid] = {**lv, **web_params(lv), "dir": voices[vid]["dir"]}
        # the browser's own voice and the manifest's list: the first figure under the plain name
        speakers[name] = voices[f"{name}@{sorted(figs[name])[0]}"]
    made = 0
    with tempfile.TemporaryDirectory() as tmp:
        for i, l in enumerate(lines):
            who, text = l["who"], l["text"]
            v = voices[f"{who}@{l.get('variant') or ''}"]
            if l.get("local") and f"{who}@{l.get('variant') or ''}" in local_voices:
                v = local_voices[f"{who}@{l.get('variant') or ''}"]
            say = speakable(text)
            ident = [CHAIN, "el1", EL_MODEL, v["voice"], v["semi"], v["stab"], v["style"], say] if v.get("engine") == "eleven" else [CHAIN, v["base"], v["semi"], v["length"], v.get("noise"), say]
            key = hashlib.sha1(json.dumps(ident, ensure_ascii=False).encode()).hexdigest()[:12]
            rel = f"{v['dir']}/{key}.m4a"
            f = OUT / rel
            prev = old["lines"].get(who + "|" + text)
            if f.exists() and not a.all:
                if prev and prev.get("file") == rel:
                    entries[who + "|" + text] = prev
                else:     # made by a run that stopped before the manifest was written: measure, do not make again
                    m = ebur(f)
                    entries[who + "|" + text] = {"file": rel, "dur": round(duration(f), 3), "said": say if say != text else None, "quest": l.get("quest"),
                                                 "lufs_m": m["M"], "lufs_i": m["I"], "tp": m["TP"]}
                continue
            if a.check:
                missing.append(who + "|" + text)
                continue
            if only and who not in only:
                if prev:
                    entries[who + "|" + text] = prev
                continue
            synth(say, v, f, tmp)
            m = ebur(f)
            entries[who + "|" + text] = {"file": rel, "dur": round(duration(f), 3), "said": say if say != text else None, "quest": l.get("quest"),
                                         "lufs_m": m["M"], "lufs_i": m["I"], "tp": m["TP"]}
            made += 1
            print(f"{i + 1:3d}/{len(lines)} {who:8s} {entries[who + '|' + text]['dur']:5.2f} s  M {m['M']}  TP {m['TP']}  {text[:60]}")
    if a.check:
        print(f"{len(missing)} repliker saknar röst")
        for k in missing:
            print("  ", k)
        sys.exit(1 if missing else 0)
    # files no line uses any more
    used = {e["file"] for e in entries.values()}
    gone = 0
    for p in OUT.glob("*/*.m4a"):
        if str(p.relative_to(OUT)) not in used:
            p.unlink(); gone += 1
    for d in OUT.glob("*"):
        if d.is_dir() and not any(d.iterdir()):
            d.rmdir()
    # the credits: ElevenLabs', and Piper's voices for those who speak with them (LOCAL)
    local = {}
    for vid, v in voices.items():
        if v.get("engine") != "eleven":
            local.setdefault(v["base"], []).append(vid.split("@")[0])
    credits = [EL_CREDIT] if ENGINE == "eleven" else [BASES["alma"]["credit"], BASES["nst"]["credit"], SOFTWARE]
    # (and for the lines marked local of people who else speak with ElevenLabs' voices)
    for vid, v in local_voices.items():
        local.setdefault(v["base"], []).append(vid.split("@")[0] + " (raden om vem som behöver hjälp härnäst)")
    if ENGINE == "eleven" and local:
        credits += [dict(BASES[b]["credit"], note="Rösten åt " + ", ".join(sorted(set(names)))) for b, names in sorted(local.items())] + [SOFTWARE]
    durs = [e["dur"] for e in entries.values()]
    ms = [e["lufs_m"] for e in entries.values() if e.get("lufs_m") is not None]
    man = {
        "_doc": "Talks read aloud (web/src/voices.js). Made by tools/audio/voices/build_voices.py from the quest files; key: speaker|line as written.",
        "gain_db": 0,
        "loudness": {"measure": "LUFS momentan max (400 ms), ffmpeg ebur128", "target": TARGET_M, "ceiling_tp": CEIL_TP,
                     "min": min(ms) if ms else None, "max": max(ms) if ms else None},
        "format": {"codec": "AAC", "bitrate": BITRATE, "channels": 1, "sample_rate": SR_OUT},
        "credits": credits,
        "engine": ENGINE,
        "speakers": speakers,
        "voices": voices,
        "lines": dict(sorted(entries.items())),
        "totals": {"lines": len(entries), "seconds": round(sum(durs), 1), "bytes": sum((OUT / e["file"]).stat().st_size for e in entries.values())},
    }
    man_path.write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n")
    print(f"{made} nya, {gone} borttagna, {len(entries)} repliker, {man['totals']['seconds']} s, {man['totals']['bytes'] / 1e6:.2f} MB, M {man['loudness']['min']} till {man['loudness']['max']}")


if __name__ == "__main__":
    main()
