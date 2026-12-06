"""The judge for the sound effects: measures every file in the manifest with
ffmpeg's ebur128 filter (LUFS and true peak) and numpy (centroid, tail, loop
seam) and checks the contract.

Run:  python3 -I tools/audio/sfx/measure.py [--md out.md]
Exit code 1 if any check fails.

Checks:
- every contract name exists with at least one file, and every file exists
- true peak under -1 dBTP (ffmpeg)
- positional files are mono 48 kHz, amb_day and ui_* are stereo
- loops: the sample step across the seam lies below the 99.5th percentile of
  the loop's own sample steps, and the level step across the seam (50 ms
  blocks) is no larger than the loop's own 95th percentile (or 1 dB)
- total size under 40 MB
"""
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import dsp  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[3]
SFX = ROOT / "web" / "public" / "assets" / "audio" / "sfx"

CONTRACT = """step_hero_jog step_hero_sprint hero_hurt hero_death hero_heartbeat_low
pistol_shot shell_casing bullet_hit_dino bullet_hit_wall ricochet lockon
raptor_step raptor_call raptor_shriek raptor_attack raptor_hurt raptor_death raptor_breath
trex_step trex_roar trex_growl trex_attack trex_hurt trex_death
trike_step trike_bellow trike_snort trike_charge trike_impact trike_hurt trike_death
star_chime star_pickup amb_day gull_call pigeon_flutter church_bell sign_creak wind_gust
ui_select ui_start ui_toggle""".split()


def ebur128(path):
    """Integrated loudness, max momentary loudness and true peak from ffmpeg.
    Half a second of silence is appended so short files fill a 400 ms window."""
    cmd = ["ffmpeg", "-nostats", "-hide_banner", "-i", str(path), "-filter_complex",
           "apad=pad_dur=0.5,ebur128=peak=true:framelog=info", "-f", "null", "-"]
    err = subprocess.run(cmd, capture_output=True, text=True).stderr
    ms = [float(m) for m in re.findall(r"\bM:\s*(-?[\d.]+)", err)]
    i = re.findall(r"I:\s*(-?[\d.]+) LUFS", err)
    tp = re.findall(r"Peak:\s*(-?[\d.]+|-inf) dBFS", err)
    return (float(i[-1]) if i else float("nan"),
            max(ms) if ms else float("nan"),
            float(tp[-1]) if tp and tp[-1] != "-inf" else float("-inf"))


def seam(x):
    """Jump across the loop point relative to the signal's own movement, and
    the level step across the seam (50 ms either side) against the steps the
    loop makes everywhere else: the seam passes when it is no more abrupt than
    the 95th percentile of the loop's own steps."""
    m = x if x.ndim == 1 else x.mean(axis=1)
    d = np.abs(np.diff(m))
    jump = abs(m[0] - m[-1])
    # percentile of the seam's sample step among the loop's own sample steps
    pct = float(np.mean(d < jump) * 100.0)
    w = dsp.t(0.05)
    k = len(m) // w
    lev = 20 * np.log10(np.sqrt(np.mean(m[:k * w].reshape(k, w) ** 2, axis=1)) + 1e-9)
    steps = np.abs(np.diff(np.concatenate([lev, lev[:1]])))
    seam_step = steps[-1]
    p95 = float(np.percentile(steps[:-1], 95))
    return pct, float(seam_step), p95


def release_rate(m, win=0.01):
    """dB per second from the last frame within 6 dB of the peak down to 30 dB
    under the peak: the release after the sound's last loud moment. Dry
    sounds and short impacts fall fast; a baked-in room falls at its RT60."""
    e = dsp.db(dsp.rms_env(m, win))
    pk = e.max()
    last = np.where(e > pk - 6)[0][-1]
    after = np.where(e[last:] < pk - 30)[0]
    if not len(after):
        return float("nan")
    return float((e[last] - e[last + after[0]]) / max(after[0] * win, win))


def main():
    md_out = None
    if "--md" in sys.argv:
        md_out = pathlib.Path(sys.argv[sys.argv.index("--md") + 1])
    man = json.loads((SFX / "manifest.json").read_text())
    fails = []
    rows = []
    for name in CONTRACT:
        if name not in man or not man[name]["files"]:
            fails.append(f"{name}: saknas")
    total = 0
    for name, e in man.items():
        for f in e["files"]:
            p = SFX / f
            if not p.exists():
                fails.append(f"{f}: filen saknas")
                continue
            total += p.stat().st_size
            sr, x = dsp.read_wav(p)
            ch = 1 if x.ndim == 1 else x.shape[1]
            dur = len(x) / sr
            peak = float(dsp.db(np.max(np.abs(x))))
            I, Mmax, tp = ebur128(p)
            m = x if x.ndim == 1 else x.mean(axis=1)
            cen = dsp.centroid(m)
            cen50 = dsp.onset_centroid(m)
            tail = dsp.tail_length(m)
            rel = release_rate(m)
            sj, sl, sp = seam(x) if e["loop"] else (None, None, None)
            rows.append((name, f, ch, dur, peak, tp, I, Mmax, cen, cen50, tail, rel, sj, sl, sp))
            if tp >= -1.0:
                fails.append(f"{f}: true peak {tp:.1f} dBTP")
            if sr != 48000:
                fails.append(f"{f}: {sr} Hz")
            if e["positional"] and ch != 1:
                fails.append(f"{f}: positionell men {ch} kanaler")
            if (name == "amb_day" or name.startswith("ui_")) and ch != 2:
                fails.append(f"{f}: ska vara stereo")
            if e["loop"] and (sj >= 99.5 or sl > max(sp, 1.0)):
                fails.append(f"{f}: skarven: steget på percentil {sj:.1f}, nivåsteg {sl:.2f} dB "
                             f"(loopens p95 {sp:.2f} dB)")
    if total > 40 * 1024 * 1024:
        fails.append(f"totalt {total / 1e6:.1f} MB")

    lines = ["| namn | fil | kan. | längd s | topp dBFS | true peak dBTP | LUFS I | LUFS M max | "
             "tyngdpunkt Hz | anslag 50 ms Hz | svans s | avklingning dB/s | skarv |",
             "|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for (name, f, ch, dur, peak, tp, I, Mmax, cen, cen50, tail, rel, sj, sl, sp) in rows:
        s = f"steg p{sj:.0f}, nivå {sl:.2f} dB (p95 {sp:.2f})" if sj is not None else ""
        lines.append(f"| {name} | {f} | {ch} | {dur:.2f} | {peak:.1f} | {tp:.1f} | {I:.1f} | {Mmax:.1f} | "
                     f"{cen:.0f} | {cen50:.0f} | {tail:.2f} | {rel:.0f} | {s} |")
    md = "\n".join(lines)
    summary = (f"\n{len(rows)} filer, {len(man)} namn, totalt {total / 1e6:.2f} MB. "
               f"Högsta true peak {max(r[5] for r in rows):.1f} dBTP.")
    if md_out:
        md_out.write_text(md + "\n" + summary + "\n")
    else:
        print(md)
    print(summary)
    if fails:
        print("FEL:")
        for f in fails:
            print("  ", f)
        sys.exit(1)
    print("Alla kontroller godkända.")


if __name__ == "__main__":
    main()
