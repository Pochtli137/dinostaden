"""The animals on Kim's farm on Skeppsholmen: cow, horse, sheep, hens, rooster, chicks and the dog.

All recordings are from BigSoundBank (Joseph SARDIN's sound library, https://bigsoundbank.com),
each sound page marked "CC0 (public domain): Free and royalty-free" (licence page:
https://bigsoundbank.com/licenses.html, "Creative Commons CC0 1.0 Universal"). Most are Sardin's own
recordings; "Rooster Song" is by DenisChardonnet. Every variant is a cut out of one of those files
(windows picked by measuring: events above the file's peak - 30 dB, centroid, length), high-passed,
trimmed (the lead-in silence and handling noise go), mono, faded.

  * farm_cow: Cow moos #2 to #6, one moo each.
  * farm_horse: four neighs (Horse neighing #3, #4, #5, little neighing call #1) and
    a snort (Breath Horse #4).
  * farm_sheep: five single bleats out of Sheep #1 to #9.
  * farm_hen: short runs of clucking out of "Hens worried" (two hens muttering in the hen house).
  * farm_hen_flap: the scared hen's cackle ("Hen scared") over a wing flutter (Flight Bird #1 and #2,
    foley recorded by Sardin, and the real "Flight of a Pigeon"): a hen that flaps off when you run by.
  * farm_rooster: crows (Cock Song #1, Rooster Song, two of "Song of a Rooster", a bantam).
  * farm_chick: two or three peeps (Chick 2 (Stuffings), "Chick that chirp", a chick with its mother).
  * farm_dog: a sled dog's barks (Barking Dog #2), one to two barks each.
  * farm_pig is missing: BigSoundBank's pigs are Sardin imitating one with his mouth, and neither
    OpenGameArt nor Wikimedia Commons had a CC0 or public-domain recording of a pig grunting.

Fetch first (no login; the site's download button is two posts, the file comes ~5 s after the first):
    for id in 2382 2383 2384 2385 2386 1542 0863 1541 1212 1543 2343 2344 2346 2348 2350 1039 1040 \
              2891 2892 0840 0440 0283 0474 0431 0672 2954; do
      page=$(curl -sSL -c jar -b jar --form-string id=$id --form-string format=wav \
             https://bigsoundbank.com/download.php)
      # take antibot_n and antibot_ts from the page's form, wait 6 s, then
      curl -sSL -c jar -b jar --form-string id=$id --form-string format=wav --form-string antibot_hp= \
        --form-string antibot_ctx=download --form-string antibot_n=$N --form-string antibot_ts=$TS \
        https://bigsoundbank.com/modules/telecharger.php -o src_assets/gard_ljud/bigsoundbank/$id.wav
    done
    (ids under 1000 are written with four digits, as on the pages: 0863 is .../horse-neighing-3-s0863.html)
Run:  python3 -I tools/audio/sfx/farm_sfx.py
Out:  web/public/assets/audio/sfx/farm_<name>_<n>.wav and manifest_gard.json (its own file, same format
      as manifest_hamn.json; krediter.html lists it). Then python3 -I tools/audio/sfx/to_m4a.py for the
      AAC copies. Normalised like the quay's gulls (BS.1770 momentary max, true peak under -1.2 dBTP).
"""
import json
import pathlib
import sys
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import dsp  # noqa: E402
import loudness  # noqa: E402
from dsp import SR, t, lin  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "web" / "public" / "assets" / "audio" / "sfx"
SRC = ROOT / "src_assets" / "gard_ljud" / "bigsoundbank"
MAN = OUT / "manifest_gard.json"
CEILING_TP = -1.2

# id: (title on the page, slug, author)
WORKS = {
    "2382": ("Cow moos #2", "cow-moos-2-s2382", "Joseph SARDIN"),
    "2383": ("Cow moos #3", "cow-moos-3-s2383", "Joseph SARDIN"),
    "2384": ("Cow moos #4", "cow-moos-4-s2384", "Joseph SARDIN"),
    "2385": ("Cow moos #5", "cow-moos-5-s2385", "Joseph SARDIN"),
    "2386": ("Cow Moos #6", "cow-moos-6-s2386", "Joseph SARDIN"),
    "1542": ("Horse neighing #5", "horse-neighing-5-s1542", "Joseph SARDIN"),
    "0863": ("Horse Neighing #3", "horse-neighing-3-s0863", "Joseph SARDIN"),
    "1541": ("Horse neighing #4", "horse-neighing-4-s1541", "Joseph SARDIN"),
    "1212": ("Little neighing call #1", "little-neighing-call-1-s1212", "Joseph SARDIN"),
    "1543": ("Breath Horse #4", "breath-horse-4-s1543", "Joseph SARDIN"),
    "2343": ("Sheep #1", "sheep-1-s2343", "Joseph SARDIN"),
    "2344": ("Sheep #2", "sheep-2-s2344", "Joseph SARDIN"),
    "2346": ("Sheep #4", "sheep-4-s2346", "Joseph SARDIN"),
    "2348": ("Sheep #6", "sheep-6-s2348", "Joseph SARDIN"),
    "2350": ("Sheep #8", "sheep-8-s2350", "Joseph SARDIN"),
    "1039": ("Hens worried", "hens-worried-s1039", "Joseph SARDIN"),
    "1040": ("Hen scared", "hen-scared-s1040", "Joseph SARDIN"),
    "2891": ("Flight Bird #1", "flight-bird-1-s2891", "Joseph SARDIN"),
    "2892": ("Flight bird #2", "flight-bird-2-s2892", "Joseph SARDIN"),
    "0840": ("Flight of a Pigeon", "flight-of-a-pigeon-s0840", "Joseph SARDIN"),
    "0440": ("Cock Song #1", "cock-song-1-s0440", "Joseph SARDIN"),
    "0283": ("Rooster Song", "song-of-rooster-s0283", "DenisChardonnet"),
    "0474": ("Song of a Rooster", "song-of-a-rooster-s0474", "Joseph SARDIN"),
    "0431": ("Chick 2 (Stuffings)", "chick-2-stuffings-s0431", "Joseph SARDIN"),
    "0672": ("Chick that chirp", "chick-that-chirp-s0672", "Joseph SARDIN"),
    "2954": ("Barking Dog #2", "barking-dog-2-s2954", "Joseph SARDIN"),
}


def credit(i):
    title, slug, author = WORKS[i]
    return {"title": title, "author": f"{author} (BigSoundBank)",
            "url": f"https://bigsoundbank.com/{slug}.html", "license": "CC0"}


# A cut is (id, start_s, end_s); None = the whole file. Windows from the measured events
# (file peak - 30 dB, gaps under 0.15 s merged), each with ~50 ms of air before the onset.
CUTS = {
    "farm_cow": [("2382", 0.60, 2.40), ("2383", 0.42, 2.65), ("2384", 0.33, 2.45), ("2385", 0.74, 3.15),
                 ("2386", 0.41, 2.20)],
    "farm_horse": [("0863", 0.10, 1.60), ("1542", 0.05, 1.32), ("1541", 0.18, 1.10), ("1212", 0.05, 1.40),
                   ("1543", 0.05, 0.62)],
    "farm_sheep": [("2343", None, None), ("2344", None, None), ("2346", None, None), ("2348", None, None),
                   ("2350", None, None)],
    "farm_hen": [("1039", 1.00, 2.10), ("1039", 3.50, 5.05), ("1039", 6.40, 8.35), ("1039", 17.28, 18.65)],
    "farm_rooster": [("0440", 0.15, 2.10), ("0283", 0.02, 2.20), ("0474", 0.38, 2.35), ("0474", 11.12, 13.10)],
    "farm_chick": [("0431", 10.95, 11.68), ("0431", 12.19, 12.95), ("0672", 20.80, 21.62),
                   ("0672", 28.46, 29.12), ("0672", 17.06, 17.80)],
    "farm_dog": [("2954", 0.02, 0.66), ("2954", 2.40, 3.06), ("2954", 7.98, 8.62), ("2954", 11.72, 12.40)],
}
# the scared hen: (cackle cut, flap id, flap start in the file, cackle delay after the flap starts)
FLAPS = [(("1040", 2.47, 3.05), "2891", 0.22, 0.12), (("1040", 4.09, 4.62), "2892", 0.14, 0.10),
         (("1040", 5.15, 5.90), "0840", 0.04, 0.15)]

# per name: high-pass Hz, low-pass Hz, trim threshold dB below the peak
FILT = {"farm_cow": (60, 9000, -30), "farm_horse": (90, 12000, -40), "farm_sheep": (120, 12000, -42),
        "farm_hen": (150, 10000, -36), "farm_hen_flap": (150, 14000, -40), "farm_rooster": (150, 12000, -40),
        "farm_chick": (600, 14000, -36), "farm_dog": (70, 10000, -40)}
LEAD = {"farm_cow": -24.0}


def cut(i, a, b, name):
    x = dsp.load(SRC / f"{i}.wav")
    if a is not None:
        x = x[t(a): t(b)]
    hp, lp, thr = FILT[name]
    x = dsp.lp(dsp.hp(x, hp, 2), lp, 2)
    x = dsp.trim(x, thr, pre=0.004, post_fade=0.04)
    if name in LEAD:
        # a moo swells out of a long, soft hum: start where the 10 ms level is within LEAD dB of the top
        e = dsp.db(dsp.rms_env(x, 0.01))
        i = int(np.argmax(e > e.max() + LEAD[name]))
        x = x[max(t(i * 0.01) - t(0.03), 0):]
    return dsp.fade(x, 0.03 if name in LEAD else 0.004, 0.06)


def recipe(name):
    def r():
        out, src = [], []
        for i, a, b in CUTS[name]:
            if not (SRC / f"{i}.wav").exists():
                print("saknas:", SRC / f"{i}.wav")
                continue
            out.append(cut(i, a, b, name))
            src.append([i])
        return out, src
    return r


def r_flap():
    out, src = [], []
    for (ci, ca, cb), fi, fa, delay in FLAPS:
        if not ((SRC / f"{ci}.wav").exists() and (SRC / f"{fi}.wav").exists()):
            print("saknas:", ci, fi)
            continue
        cackle = cut(ci, ca, cb, "farm_hen_flap")
        flap = dsp.load(SRC / f"{fi}.wav")[t(fa):]
        flap = dsp.trim(dsp.hp(flap, 200, 2), -40, pre=0.002, post_fade=0.05)[: t(1.3)]
        flap = dsp.fade(flap, 0.002, 0.15)
        # the wings sit a little under the voice
        flap *= lin(-6.0) * np.max(np.abs(cackle)) / max(np.max(np.abs(flap)), 1e-9)
        d = t(delay)
        n = max(len(flap), d + len(cackle))
        y = np.zeros(n)
        y[: len(flap)] += flap
        y[d: d + len(cackle)] += cackle
        out.append(dsp.fade(y, 0.002, 0.05))
        src.append([ci, fi])
    return out, src


TABLE = {
    # name: (recipe, pitch_var, min_interval_ms, radius_m, ref_m, target LUFS (momentary max), notes)
    "farm_cow": (recipe("farm_cow"), 0.05, 1500, 60, 3.0, -18.0,
                 "Kon på gården på Skeppsholmen råmar, ett råmande per variant."),
    "farm_horse": (recipe("farm_horse"), 0.06, 1200, 55, 3.0, -19.0,
                   "Hästen gnäggar (fyra) eller frustar (en)."),
    "farm_sheep": (recipe("farm_sheep"), 0.08, 800, 45, 2.5, -20.0, "Fåren bräker, ett bräk per variant."),
    "farm_hen": (recipe("farm_hen"), 0.08, 700, 40, 2.0, -22.0,
                 "Hönor som kacklar lågt för sig själva i hönshuset."),
    "farm_hen_flap": (r_flap, 0.08, 600, 45, 2.0, -20.0,
                      "En höna som blir uppskrämd, flaxar och kacklar (vingarna: Sardins foley och en riktig duva)."),
    "farm_rooster": (recipe("farm_rooster"), 0.05, 1500, 60, 3.0, -17.0, "Tuppen gal, ett galande per variant."),
    "farm_chick": (recipe("farm_chick"), 0.1, 400, 40, 2.0, -24.0,
                   "Kycklingar som piper, två eller tre pip per variant."),
    "farm_dog": (recipe("farm_dog"), 0.06, 900, 60, 3.0, -18.0,
                 "Gårdshunden skäller glatt, ett eller två skall (en draghund)."),
}


def finish(x, target):
    y = x * lin(target - loudness.momentary_max(x))
    tp = loudness.true_peak(y)
    if tp > CEILING_TP:
        y = loudness.limit(y, CEILING_TP - 0.4)
        tp = loudness.true_peak(y)
        if tp > CEILING_TP:
            y = y * lin(CEILING_TP - tp)
    return y


def main():
    manifest = {}
    for name, (fn, pv, mi, rad, ref, target, notes) in TABLE.items():
        variants, sources = fn()
        for old in OUT.glob(f"{name}_*.wav"):
            old.unlink()
        files, per, lufs, tps, durs, used = [], {}, [], [], [], []
        for k, (x, s) in enumerate(zip(variants, sources)):
            y = finish(x, target)
            fname = f"{name}_{k + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per[fname] = [f"{WORKS[i][0]} (BigSoundBank {i})" for i in s]
            for i in s:
                if i not in used:
                    used.append(i)
            lufs.append(round(loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
        manifest[name] = {
            "files": files, "gain_db": 0, "positional": True, "loop": False, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "ref_m": ref, "category": "world", "notes": notes,
            "credits": [credit(i) for i in used], "sources": per,
            "loudness": {"measure": "LUFS momentan max (400 ms)", "target": target,
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        print(f"{name:14s} {len(files)} filer  {lufs}  tp {max(tps) if tps else 0:5.1f}  {durs}")
    MAN.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
