"""AAC copies of the one-shot sound effects for the game (domarna 2026-10-30:
34.5 MB of WAV before the title was the largest part of the load).

    python3 -I tools/audio/sfx/to_m4a.py            # converts what is missing or older than its WAV
    python3 -I tools/audio/sfx/to_m4a.py --check    # exit 1 if any one-shot lacks an up-to-date .m4a

Every file of every entry with loop false in web/public/assets/audio/sfx/manifest*.json
gets a .m4a beside the .wav (AAC LC, 96 kbit/s stereo or 64 kbit/s mono, 48 kHz as the
source). The engine (web/src/audio/engine.js fetchSfx) loads the .m4a where the browser
plays AAC and falls back to the WAV. Loops stay WAV only: AAC's encoder delay leaves a
gap at the loop point. Uses macOS afconvert, else ffmpeg.
"""
import glob
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
SFX = os.path.join(ROOT, 'web', 'public', 'assets', 'audio', 'sfx')


def channels(wav):
    with open(wav, 'rb') as f:
        head = f.read(64)
    i = head.find(b'fmt ')
    return int.from_bytes(head[i + 10:i + 12], 'little') if i >= 0 else 2


def convert(wav, out):
    ch = channels(wav)
    rate = 64000 if ch == 1 else 96000
    if shutil.which('afconvert'):
        cmd = ['afconvert', '-f', 'm4af', '-d', 'aac', '-b', str(rate), '-q', '127', wav, out]
    else:
        cmd = ['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'aac', '-b:a', str(rate), out]
    subprocess.run(cmd, check=True)


def main():
    check = '--check' in sys.argv
    todo, wav_b, m4a_b, n = [], 0, 0, 0
    for man in sorted(glob.glob(os.path.join(SFX, 'manifest*.json'))):
        for name, m in json.load(open(man)).items():
            if m.get('loop'):
                continue
            for f in m.get('files', []):
                if not f.endswith('.wav'):
                    continue
                wav = os.path.join(SFX, f)
                out = wav[:-4] + '.m4a'
                if not os.path.exists(wav):
                    continue
                n += 1
                if not os.path.exists(out) or os.path.getmtime(out) < os.path.getmtime(wav):
                    todo.append((wav, out))
    if check:
        print(f'{n} one-shots, {len(todo)} without an up-to-date .m4a')
        sys.exit(1 if todo else 0)
    for wav, out in todo:
        convert(wav, out)
    for man in sorted(glob.glob(os.path.join(SFX, 'manifest*.json'))):
        for name, m in json.load(open(man)).items():
            if m.get('loop'):
                continue
            for f in m.get('files', []):
                wav = os.path.join(SFX, f)
                if os.path.exists(wav) and os.path.exists(wav[:-4] + '.m4a'):
                    wav_b += os.path.getsize(wav)
                    m4a_b += os.path.getsize(wav[:-4] + '.m4a')
    print(f'{len(todo)} converted; {n} one-shots: {wav_b / 1e6:.1f} MB WAV -> {m4a_b / 1e6:.1f} MB AAC')


if __name__ == '__main__':
    main()
