"""Measure the clips the game plays: feet against the ground, ground speed, loop seams and the pistol's aim when
the layers are combined. Writes web/public/assets/anims/speeds.json (the game's contract) and
blender/cache/anims_measure.json (everything measured, for the report).

    python3 tools/anims/measure.py

Everything is evaluated the way three.js plays it: the clips GLB's tracks bound to the hero by bone name, glTF
LINEAR sampling (lerp, slerp), forward kinematics and linear blend skinning of the real meshes (gltfio.py).

Ground speed is the backward speed of the foot while it touches the ground: at each sample the lowest vertex of
the foot is the contact point, and its velocity (same vertex, central difference) is the speed the body must move
forward for that point to stand still. Contact is the part of the cycle where the foot's lowest point is within
`tol` of its lowest in the cycle and moves backward (the toe dragging forward at lift-off is swing, not contact).
The median over the contact samples is the foot's ground speed (the speed that minimises the total slide, and
robust to a touchdown that still sweeps backward slowly); the slide is how far the contact point still moves
(integrated |v - speed|) per contact when the body moves at that speed.
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gltfio import Doc, Skinned  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
CACHE = os.path.join(ROOT, 'blender', 'cache')
RATE = 240.0                                  # samples per second

# game speeds from TODO.md, "Spelregler"
GAME = {'hero': {'jog': 5.0, 'sprint': 7.5}, 'raptor': {'run': 6.5}, 'trex': {'run': 5.5}, 'trike': {'run': 9.0}}
# proposed scales: the raptor's from TODO.md, the others chosen in docs/slice-animationer.md
SCALE = {'raptor': 0.64, 'trex': 0.8, 'trike': 0.8}
DINO_FEET = {'raptor': ['BackFoot.L', 'BackFoot.R'], 'trex': ['BackFoot.L', 'BackFoot.R'],
             'trike': ['BackFoot.L', 'BackFoot.R', 'FrontFoot.L', 'FrontFoot.R']}


def descendants(doc, name):
    out, stack = set(), [doc.index[name]]
    while stack:
        i = stack.pop()
        out.add(i)
        stack += doc.nodes[i].get('children', [])
    return out


def sub_part(part, idx):
    return {**part, 'P': part['P'][idx], 'J': part['J'][idx], 'W': part['W'][idx]}


class Feet:
    """Vertex sets per foot (dominant joint in the foot bone or below) on one skinned part."""

    def __init__(self, doc, skin, part, feet):
        self.doc, self.skin = doc, skin
        p = skin.parts[part]
        dom = skin.dominant_joint(p)
        self.sets = {}
        for f in feet:
            bones = descendants(doc, f)
            idx = np.nonzero(np.isin(dom, list(bones)))[0]
            assert len(idx) > 10, (f, len(idx))
            self.sets[f] = sub_part(p, idx)

    def track(self, W):
        """Per foot: positions [F, v, 3] of its vertices."""
        return {f: self.skin.positions(W, s) for f, s in self.sets.items()}


def contact_stats(P, dt, loop, tol, scale=1.0):
    """Ground contact of one foot from its vertex positions P [F, v, 3] over one cycle (F samples, first == last
    for loops). Distances in metres at `scale`."""
    P = P * scale
    y = P[..., 1]
    ymin = y.min(1)
    arg = y.argmin(1)
    F = len(P)
    near = ymin < ymin.min() + tol * scale
    v = np.zeros(F)
    vx = np.zeros(F)
    for f in range(F):
        a = arg[f]
        if loop:
            pa, pb = P[(f - 1) % (F - 1), a], P[(f + 1) % (F - 1), a]
        else:
            pa, pb = P[max(f - 1, 0), a], P[min(f + 1, F - 1), a]
        v[f] = -(pb[2] - pa[2]) / (2 * dt)              # backward speed (forward is +Z)
        vx[f] = (pb[0] - pa[0]) / (2 * dt)
    stance = near & (v > 0)
    s = stance[:-1] if loop else stance
    vs, vxs = v[:-1][s] if loop else v[s], vx[:-1][s] if loop else vx[s]
    starts = int(np.sum(s & ~np.roll(s, 1))) if loop else int(np.sum(s[1:] & ~s[:-1]) + s[0])
    med = float(np.median(vs)) if len(vs) else float('nan')
    return {'min_y': float(ymin.min()), 'max_of_min_y': float(ymin.max()),
            'stance_fraction': float(s.mean()), 'contacts_per_cycle': starts,
            'stance_min_y_median': float(np.median(ymin[:-1][s] if loop else ymin[s])) if s.any() else None,
            'stance_min_y_max': float((ymin[:-1][s] if loop else ymin[s]).max()) if s.any() else None,
            'speed': med, 'speed_mean': float(np.mean(vs)) if len(vs) else None, 'speed_p25': float(np.percentile(vs, 25)) if len(vs) else None,
            'speed_p75': float(np.percentile(vs, 75)) if len(vs) else None,
            'sideways_median': float(np.median(np.abs(vxs))) if len(vxs) else None,
            '_v': vs, '_dt': dt, '_starts': starts}


def slide_per_contact(st, speed):
    if not st['_starts']:
        return None
    return float(np.sum(np.abs(st['_v'] - speed)) * st['_dt'] / st['_starts'])


def cycle(doc, layers, dur, target):
    n = max(int(round(dur * RATE)), 8)
    t = np.linspace(0, dur, n + 1)
    T, R, S = doc.pose(layers, t, target=target)
    return t, target.world(T, R, S)


def angle_dir(W, node):
    d = W[:, node, :3, 2]
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    yaw = np.degrees(np.arctan2(d[:, 0], d[:, 2]))
    pitch = np.degrees(np.arcsin(np.clip(d[:, 1], -1, 1)))
    return yaw, pitch


def heroes(report, speeds):
    for name in HEROES:
        hero = Doc(os.path.join(ASSETS, f'hero_{name}.glb'))
        clips = Doc(os.path.join(ASSETS, 'anims', f'hero_{name}_clips.glb'))
        skin = Skinned(hero)
        shoes = [i for i, p in enumerate(skin.parts) if p['name'] == 'Shoes'][0]
        feet = Feet(hero, skin, shoes, ['foot_l', 'foot_r'])
        out = {'clips': {}}
        hs = {}
        for clip in clips.anims:
            dur = clips.duration(clip)
            loop = clip.split('_')[0] in ('idle', 'walk', 'jog', 'sprint', 'dance') or clip.startswith('pistol_idle') \
                or clip.startswith('pistol_aim')
            t, W = cycle(clips, [(clips, clip, 0)], dur, hero)
            rec = {'duration_s': dur, 'loop': loop, 'tracks': len(clips.anims[clip]['channels'])}
            # bound tracks: every channel's node name exists on the hero
            names = {clips.names[ch['target']['node']] for ch in clips.anims[clip]['channels']}
            rec['unbound_tracks'] = sorted(n for n in names if n not in hero.index)
            if loop:
                seam = 0.0
                for i in range(len(skin.parts)):
                    a = skin.positions(W[[0, -1]], i)
                    seam = max(seam, float(np.abs(a[0] - a[1]).max()))
                rec['seam_mm'] = seam * 1000
            if not clip.endswith('_upper'):
                tr = feet.track(W)
                dt = t[1] - t[0]
                st = {f: contact_stats(P, dt, loop, 0.005) for f, P in tr.items()}
                rec['feet'] = {f: {k: v for k, v in s.items() if not k.startswith('_')} for f, s in st.items()}
                low = np.minimum(*[P[..., 1].min(1) for P in tr.values()])
                rec['lowest_point_min_m'] = float(low.min())
                rec['lowest_point_max_m'] = float(low.max())
                base = clip.replace('_lower', '')
                if base in ('walk', 'jog', 'sprint') and not clip.endswith('_lower'):
                    v = float(np.mean([s['speed'] for s in st.values()]))
                    rec['ground_speed_mps'] = v
                    rec['stride_per_loop_m'] = v * dur
                    rec['slide_per_contact_cm'] = {f: 100 * slide_per_contact(s, v) for f, s in st.items()}
                    hs[base] = {'ground_speed_mps': round(v, 3), 'cycle_s': round(dur, 4),
                                'stride_per_loop_m': round(v * dur, 3)}
                    if base in GAME['hero']:
                        g = GAME['hero'][base]
                        hs[base].update({'game_speed_mps': g, 'time_scale': round(g / v, 3)})
            out['clips'][clip] = rec
        # the pistol's aim with the layers combined: Muzzle +Z, as mixed and with the spine_01 correction
        # (docs/slice-animationer.md): spine_01 = pelvis^-1 * pelvis_ref * spine_01, pelvis_ref being the pelvis
        # rotation of the clip the upper layer comes from
        muzzle = hero.index['Muzzle']
        pel, sp = hero.index['pelvis'], hero.index['spine_01']
        ref = {}
        for up in ('pistol_aim', 'pistol_shoot'):
            for node, path, times, vals, _ in clips.channels(up):
                if clips.names[node] == 'pelvis' and path == 'rotation':
                    ref[up + '_upper'] = vals[0]
        aim = {}
        from gltfio import qinv, qmul
        for low in ('idle', 'walk', 'jog', 'sprint'):
            dur = clips.duration(low + '_lower')
            for up in ('pistol_aim', 'pistol_shoot'):
                n = max(int(round(dur * RATE)), 8)
                t = np.linspace(0, dur, n + 1)
                T, R, S = clips.pose([(clips, low + '_lower', 0), (clips, up + '_upper', 0)], t, target=hero)
                yaw, pitch = angle_dir(hero.world(T, R, S), muzzle)
                R2 = R.copy()
                R2[:, sp] = qmul(qmul(qinv(R[:, pel]), ref[up + '_upper']), R[:, sp])
                yaw2, pitch2 = angle_dir(hero.world(T, R2, S), muzzle)
                aim[f'{low}_lower+{up}_upper'] = {
                    'yaw_deg': [float(yaw.min()), float(yaw.max())], 'pitch_deg': [float(pitch.min()), float(pitch.max())],
                    'corrected_yaw_deg': [float(yaw2.min()), float(yaw2.max())],
                    'corrected_pitch_deg': [float(pitch2.min()), float(pitch2.max())]}
        out['upper_pelvis_ref'] = {k: [float(x) for x in v] for k, v in ref.items()}
        t, W = cycle(clips, [(clips, 'pistol_aim', 0)], clips.duration('pistol_aim'), hero)
        yaw, pitch = angle_dir(W, muzzle)
        aim['pistol_aim'] = {'yaw_deg': [float(yaw.min()), float(yaw.max())],
                             'pitch_deg': [float(pitch.min()), float(pitch.max())]}
        # pelvis yaw and roll swing in the locomotion clips (the upper layer rides on it)
        pel = hero.index['pelvis']
        swing = {}
        for low in ('idle', 'walk', 'jog', 'sprint'):
            t, W = cycle(clips, [(clips, low, 0)], clips.duration(low), hero)
            yaw, pitch = angle_dir(W, pel)
            swing[low] = {'pelvis_z_axis_yaw_deg': [float(yaw.min()), float(yaw.max())]}
        out['aim'] = aim
        out['pelvis_swing'] = swing
        # the shot's moment in pistol_shoot: the hand's fastest upward kick
        t, W = cycle(clips, [(clips, 'pistol_shoot', 0)], clips.duration('pistol_shoot'), hero)
        yaw, pitch = angle_dir(W, muzzle)
        rate = np.gradient(pitch, t)
        out['pistol_shoot'] = {'kick_s': float(t[int(np.argmax(rate))]), 'max_pitch_deg': float(pitch.max()),
                               'max_pitch_s': float(t[int(np.argmax(pitch))]), 'rest_pitch_deg': float(pitch[0])}
        back = np.nonzero((t > t[int(np.argmax(pitch))]) & (pitch < pitch[0] + 0.1 * (pitch.max() - pitch[0])))[0]
        out['pistol_shoot']['back_s'] = float(t[back[0]]) if len(back) else None
        report['heroes'][name] = out
        hs['pistol_shoot'] = {'fire_s': round(out['pistol_shoot']['kick_s'], 3),
                              'recoil_peak_s': round(out['pistol_shoot']['max_pitch_s'], 3),
                              'back_to_aim_s': None if back is None or not len(back) else round(float(t[back[0]]), 3),
                              'duration_s': round(clips.duration('pistol_shoot'), 4)}
        hs['layering'] = {'upper_pelvis_ref': {k: [round(float(x), 6) for x in v] for k, v in ref.items()}}
        speeds['heroes'][name] = hs


def ual_baseline(report):
    """UAL1's own mannequin with its own clips: the source the heroes copy."""
    ual = Doc(os.path.expanduser('~/Projects/_assets/quaternius/ual1/extracted/Animation Library[Standard]/Godot/'
                                 'AnimationLibrary_Godot_Standard.glb'))
    skin = Skinned(ual)
    feet = Feet(ual, skin, 0, ['DEF-foot.L', 'DEF-foot.R'])
    out = {}
    for clip in ('Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'):
        dur = ual.duration(clip)
        t, W = cycle(ual, [(ual, clip, 0)], dur, ual)
        st = {f: contact_stats(P, t[1] - t[0], True, 0.005) for f, P in feet.track(W).items()}
        rec = {'feet': {f: {k: v for k, v in x.items() if not k.startswith('_')} for f, x in st.items()}}
        if clip != 'Idle_Loop':
            rec['ground_speed_mps'] = float(np.mean([x['speed'] for x in st.values()]))
        out[clip] = rec
    report['ual1_source'] = out


def dinos(report, speeds):
    for name in ('raptor', 'trex', 'trike'):
        doc = Doc(os.path.join(ASSETS, f'{name}.glb'))
        skin = Skinned(doc)
        feet = Feet(doc, skin, 0, DINO_FEET[name])
        s = SCALE[name]
        t, W = cycle(doc, [(doc, 'idle', 0)], doc.duration('idle'), doc)
        P = skin.positions(W[::24], 0)
        lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        dims1 = {'length_m': float(hi[2] - lo[2]), 'width_m': float(hi[0] - lo[0]), 'height_m': float(hi[1])}
        heads = {}
        for clip in ('walk', 'run', 'attack'):
            t, W = cycle(doc, [(doc, clip, 0)], doc.duration(clip), doc)
            heads[clip] = float(skin.positions(W[::4], 0)[..., 1].max())
        rec = {'scale': s, 'dims_at_scale_1': dims1,
               'dims_at_scale': {k: v * s for k, v in dims1.items()},
               'top_at_scale': {k: v * s for k, v in heads.items()}, 'clips': {}}
        ds = {'scale': s, 'length_m': round(dims1['length_m'] * s, 2), 'width_m': round(dims1['width_m'] * s, 2),
              'height_m': round(dims1['height_m'] * s, 2)}
        for clip in ('walk', 'run'):
            dur = doc.duration(clip)
            t, W = cycle(doc, [(doc, clip, 0)], dur, doc)
            tr = feet.track(W)
            dt = t[1] - t[0]
            hip = dims1['height_m']
            st = {f: contact_stats(P, dt, True, 0.01, scale=s) for f, P in tr.items()}
            per = {f: x['speed'] for f, x in st.items()}
            v = float(np.mean(list(per.values())))
            r = {'duration_s': dur, 'ground_speed_mps': v, 'per_foot_mps': per,
                 'stride_per_loop_m': v * dur,
                 'slide_per_contact_cm': {f: 100 * slide_per_contact(x, v) for f, x in st.items()},
                 'feet': {f: {k: val for k, val in x.items() if not k.startswith('_')} for f, x in st.items()}}
            ds[clip] = {'ground_speed_mps': round(v, 3), 'cycle_s': round(dur, 4), 'stride_per_loop_m': round(v * dur, 3)}
            if clip in GAME[name]:
                g = GAME[name][clip]
                ds[clip].update({'game_speed_mps': g, 'time_scale': round(g / v, 3)})
                r['time_scale'] = g / v
            rec['clips'][clip] = r
        report['dinos'][name] = rec
        speeds['dinos'][name] = ds


def clean(o):
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, float):
        return None if math.isnan(o) else round(o, 5)
    if isinstance(o, (np.floating, np.integer)):
        return clean(o.item())
    return o


HEROES = ['girl', 'boy']


def only_heroes(names):
    """Measure just these heroes and merge them into the existing speeds.json (the other figures there are
    packed by tools/figures/pack_figures.py, which this reader cannot decode)."""
    HEROES[:] = names
    report = {'heroes': {}}
    path = os.path.join(ASSETS, 'anims', 'speeds.json')
    speeds = json.load(open(path))
    heroes(report, speeds)
    json.dump(clean(speeds), open(path, 'w'), indent=1, ensure_ascii=False)
    os.makedirs(CACHE, exist_ok=True)       # everything measured (slide per contact, lowest sole point)
    json.dump(clean(report), open(os.path.join(CACHE, f'anims_measure_{"_".join(names)}.json'), 'w'), indent=1,
              ensure_ascii=False)
    print(json.dumps(clean({n: speeds['heroes'][n] for n in names}), indent=1, ensure_ascii=False))


def main():
    if len(sys.argv) > 1:
        return only_heroes(sys.argv[1:])
    report = {'heroes': {}, 'dinos': {}}
    speeds = {'_doc': 'Ground speed (m/s) of each clip at the scale the game uses: the speed the body must move for the '
                      'feet not to slide. time_scale = game_speed_mps / ground_speed_mps (TODO.md, Spelregler). '
                      'Dinosaur values are at "scale" (the node scale the game sets). See docs/slice-animationer.md.',
              'heroes': {}, 'dinos': {}}
    heroes(report, speeds)
    ual_baseline(report)
    dinos(report, speeds)
    os.makedirs(CACHE, exist_ok=True)
    json.dump(clean(report), open(os.path.join(CACHE, 'anims_measure.json'), 'w'), indent=1, ensure_ascii=False)
    json.dump(clean(speeds), open(os.path.join(ASSETS, 'anims', 'speeds.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(clean(speeds), indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
