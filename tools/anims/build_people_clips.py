"""Build the pedestrians' clips from Quaternius's Universal Animation Library 1 (CC0) through the heroes'
pipeline (build_clips.py: rigify_to_ue, the rest-pose fix, legs absolute, feet turned in the world, pelvis
grounded per key, two-bone IK at 120 keys/s where a sole dips under the ground, loops closed exactly).

    python3 tools/anims/build_people_clips.py

The people (blender/people.py) keep the source skeleton untouched, exactly as the heroes do (checked: every bone's
rest translation and rotation equal hero_girl.glb / hero_boy.glb to 0.0), so the clips are retargeted on the
heroes' skeletons and shoes and play on every female or male variant. Unlike the heroes' clips the right hand
is NOT closed round a pistol grip: the fingers play the clip's own.

Writes web/public/assets/anims/people_female_clips.glb and people_male_clips.glb (skeleton nodes and clips),
then measures the ground speed of the moving clips the way measure.py does (median backward speed of the
standing foot's lowest vertex, 240 samples/s) and the foot slide per contact at that speed, and writes them to
web/public/assets/people/clips.json, which people.js reads for timeScale = speed / (ground speed * scale).
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_clips as bc  # noqa: E402
from gltfio import Doc, Skinned  # noqa: E402
import measure as ms  # noqa: E402

ASSETS = bc.ASSETS
PEOPLE = os.path.join(ASSETS, 'people')

# game name, UAL1 clip, loops
CLIPS = [('idle', 'Idle_Loop', True), ('talk', 'Idle_Talking_Loop', True), ('walk', 'Walk_Loop', True),
         ('walk_formal', 'Walk_Formal_Loop', True), ('jog', 'Jog_Fwd_Loop', True), ('sprint', 'Sprint_Loop', True),
         ('crouch', 'Crouch_Idle_Loop', True), ('startle', 'Hit_Chest', False)]
MOVING = ['walk', 'walk_formal', 'jog', 'sprint']
SKELETON = {'female': 'girl', 'male': 'boy'}


def configure():
    """Point build_clips at the people's clip list (module state, this process only)."""
    names = {src for _, src, _ in CLIPS}
    bc.CLIPS = CLIPS
    bc.PISTOL_CLIPS = set(names)        # no clip gets the pistol grip on the right hand
    for src in names:
        bc.GROUNDED.setdefault(src, 'feet')
    bc.IK_CLIPS = set(bc.IK_CLIPS) | {'Walk_Formal_Loop'}


def build(sex):
    hero_name = SKELETON[sex]
    hero = Doc(os.path.join(ASSETS, f'hero_{hero_name}.glb'))
    ual = Doc(bc.UAL1)
    k = bc.leg_length(hero, 'thigh_l', 'calf_l', 'foot_l') / bc.leg_length(ual, 'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L')
    shoes = Skinned(hero, meshes={'Shoes'})
    corr = {}
    for game, src, loop in CLIPS:
        raw = bc.retarget(hero, ual, src, loop, k, 0.0)
        tp = raw['pelvis']['translation'][0]
        c = k * np.maximum(bc.ual_min_y(ual, src, tp), 0) - bc.sole_min_y(hero, raw, tp, shoes)
        if loop:
            c[-1] = c[0]
        corr[src] = (tp, c)
    clips = []
    for game, src, loop in CLIPS:
        tp, c = corr[src]
        dy = (lambda tp, c: (lambda times: np.interp(times, tp, c)))(tp, c)
        chans = bc.retarget(hero, ual, src, loop, k, dy)
        rs = bc.reshape_run(hero, chans, src, loop)          # the run without the bound (docs/studs.md)
        if rs:
            print(f'  {sex} {game:12s} reshaped: hips bounce {rs[0] * 100:.1f} -> {rs[1] * 100:.1f} cm, '
                  f'longest reach {rs[2] * 100:.1f} % of the leg')
        if src in bc.IK_CLIPS:
            lifts = bc.ik_lift(hero, chans, shoes, loop)
            print(f'  {sex} {game:12s} IK lift: left {lifts["l"] * 100:.2f} cm, right {lifts["r"] * 100:.2f} cm')
        clips.append((game, chans))
    path = os.path.join(ASSETS, 'anims', f'people_{sex}_clips.glb')
    size = bc.assemble(hero, clips, path)
    print(f'{path}: {size / 1e6:.2f} MB, {len(clips)} clips, leg ratio k = {k:.4f}')
    return path


def measure(sex, path):
    hero = Doc(os.path.join(ASSETS, f'hero_{SKELETON[sex]}.glb'))
    clips = Doc(path)
    skin = Skinned(hero)
    part = [i for i, p in enumerate(skin.parts) if p['name'] == 'Shoes'][0]
    feet = ms.Feet(hero, skin, part, ['foot_l', 'foot_r'])
    out = {}
    for game, _, loop in CLIPS:
        dur = clips.duration(game)
        t, W = ms.cycle(clips, [(clips, game, 0)], dur, hero)
        tr = feet.track(W)
        dt = t[1] - t[0]
        st = {f: ms.contact_stats(P, dt, loop, 0.005) for f, P in tr.items()}
        low = np.minimum(*[P[..., 1].min(1) for P in tr.values()])
        rec = {'duration_s': round(dur, 4), 'lowest_sole_m': [round(float(low.min()), 4), round(float(low.max()), 4)]}
        if game in MOVING:
            v = float(np.mean([s['speed'] for s in st.values()]))
            rec['ground_speed_mps'] = round(v, 3)
            rec['slide_per_contact_cm'] = {f: round(100 * ms.slide_per_contact(s, v), 2) for f, s in st.items()}
            rec['stance_fraction'] = {f: round(s['stance_fraction'], 3) for f, s in st.items()}
        out[game] = rec
        print(f'  {sex} {game:12s} {rec}')
    return out


def main():
    configure()
    res = {'_doc': 'Pedestrian clips (tools/anims/build_people_clips.py). ground_speed_mps at scale 1: '
                   'timeScale = speed / (ground_speed_mps * instance scale). Quaternius UAL1, CC0 1.0.',
           'clips': [c[0] for c in CLIPS]}
    for sex in ('female', 'male'):
        path = build(sex)
        res[sex] = measure(sex, path)
    os.makedirs(PEOPLE, exist_ok=True)
    with open(os.path.join(PEOPLE, 'clips.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
