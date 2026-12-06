"""Build the heroes' game clips from Quaternius's Universal Animation Library 1 (CC0), retargeted offline onto
each hero's own skeleton, so that three.js's AnimationMixer plays them directly on the hero.

    python3 tools/anims/build_clips.py [girl boy]

Reads web/public/assets/hero_<hero>.glb (UE bone names, no clips) and the UAL1 library
(~/Projects/_assets/quaternius/ual1/..., Rigify names). Writes web/public/assets/anims/hero_<hero>_clips.glb:
the hero's bare skeleton (nodes only, no mesh or skin) and the clips, with tracks on the hero's own bone names.

Retargeting (docs/agent-heroes.md, "Öppna problem" 1): the heroes' rest pose differs from UAL1's by up to 23
degrees per bone, so
  * the upper body (spine_01 and up) plays the clip's change from UAL1's rest on top of the hero's own rest,
        q = q_hero_rest * q_ual_rest^-1 * q_clip,
    which keeps the hero's own posture, the aim and the pistol grip (tested in heroes_preview.py);
  * pelvis, thighs and shins take the clip's rotations as they are, so the legs bend exactly as UAL1's do (the
    bone directions agree to 0.0 degrees). Played the first way, the heroes' knees, bent 4 degrees more at rest,
    stay 4 degrees more bent and the foot floats 2 cm in the jog's contact;
  * feet and toes turn in the world as UAL1's do, so the sole lies flat when UAL1's does,
        q = O_parent^-1 * q_clip * O,   O = W_ual_rest^-1 * W_hero_rest (rest world rotations);
  * the pelvis translation plays as an offset from the rest, scaled by the hero's leg length (thigh + shin)
    over UAL1's, t = t_hero_rest + k * (t_clip - t_ual_rest) + (0, 0, c), where c (the root's frame is z up)
    puts the hero's lowest sole point at k times UAL1's at every key of the clips where the feet carry the body,
    so the soles touch y = 0 whenever UAL1's do, and a constant from idle for the others.

Also:
  * The right hand always holds the pistol (it is parented to hand_r), so the clips without a pistol get the
    finger pose of Pistol_Aim_Neutral, the grip the pistol was fitted to.
  * Loops close exactly: the last key equals the first, with the source's small loop error (up to 0.5 degrees)
    spread linearly over the clip instead of jumping at the seam.
  * Constant translation and scale tracks are dropped (they hold the rest value); every driven bone keeps its
    rotation track, so crossfades between clips stay clean.
  * Layered variants <name>_lower (root, pelvis, legs) and <name>_upper (spine_01 and everything above it) of the
    locomotion and pistol clips, split at the first spine bone so the hips follow the legs.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gltfio import (Blob, Doc, Skinned, qbetween, qcontinuous, qinv, qmul, qnorm, qpow, qrotate, sample,  # noqa: E402
                    world_rotations, write_glb)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
OUT = os.path.join(ASSETS, 'anims')
UAL1 = os.path.expanduser('~/Projects/_assets/quaternius/ual1/extracted/Animation Library[Standard]/Godot/'
                          'AnimationLibrary_Godot_Standard.glb')

# game name, UAL1 clip, loops
CLIPS = [('idle', 'Idle_Loop', True), ('walk', 'Walk_Loop', True), ('jog', 'Jog_Fwd_Loop', True),
         ('sprint', 'Sprint_Loop', True), ('pistol_idle', 'Pistol_Idle_Loop', True),
         ('pistol_aim', 'Pistol_Aim_Neutral', True), ('pistol_shoot', 'Pistol_Shoot', False),
         ('hit', 'Hit_Chest', False), ('death', 'Death01', False), ('dance', 'Dance_Loop', True),
         ('pickup', 'PickUp_Table', False), ('roll', 'Roll', False),
         # hiding in the houses (docs/slice-gomma.md): crouched still and crouched walk
         ('crouch_idle', 'Crouch_Idle_Loop', True), ('crouch_walk', 'Crouch_Fwd_Loop', True),
         # the title (Kim 2026-11-21, "vanliga människor"): standing calmly, and talking when picked; see calm()
         ('stand', 'Idle_Loop', True), ('talk', 'Idle_Talking_Loop', True)]
CALM = {'stand', 'talk'}
LAYERED = ['idle', 'walk', 'jog', 'sprint', 'pistol_aim', 'pistol_shoot', 'crouch_idle', 'crouch_walk']
PISTOL_CLIPS = {'Pistol_Idle_Loop', 'Pistol_Aim_Neutral', 'Pistol_Shoot'}
GRIP = 'Pistol_Aim_Neutral'
LOWER = {'root', 'pelvis', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'ball_leaf_l',
         'thigh_r', 'calf_r', 'foot_r', 'ball_r', 'ball_leaf_r'}


ABSOLUTE = {'root', 'pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'}
WORLD = {'foot_l', 'foot_r', 'ball_l', 'ball_r'}
# grounding at every key: 'feet' where the feet carry the body (the hero's lowest sole point at k times UAL1's,
# never below 0), 'body' where the body lies or rolls on the ground (the hero's lowest point at UAL1's, never
# below 0; the body's thickness does not grow with the legs)
GROUNDED = {'Idle_Loop': 'feet', 'Walk_Loop': 'feet', 'Jog_Fwd_Loop': 'feet', 'Sprint_Loop': 'feet',
            'Pistol_Idle_Loop': 'feet', 'Pistol_Aim_Neutral': 'feet', 'Pistol_Shoot': 'feet', 'Dance_Loop': 'feet',
            'PickUp_Table': 'feet', 'Hit_Chest': 'feet', 'Death01': 'body', 'Roll': 'body',
            'Crouch_Idle_Loop': 'feet', 'Crouch_Fwd_Loop': 'feet', 'Idle_Talking_Loop': 'feet'}


def rest_world_rot(doc):
    """Rest world rotation of every node (rotations only)."""
    W = [None] * len(doc.nodes)
    for i in doc.order:
        p = doc.parent[i]
        W[i] = doc.rest_r[i] if p < 0 else qmul(W[p], doc.rest_r[i])
    return W


def rigify_to_ue(name):
    """UAL1's Rigify deform bone names to the UE names of the base characters (as in impossible-mission-fps)."""
    fixed = {'root': 'root', 'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02',
             'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'Head'}
    if name in fixed:
        return fixed[name]
    base, side = name.rsplit('.', 1)
    s = side.lower()
    base = base.replace('DEF-', '')
    parts = {'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'hand': 'hand',
             'thigh': 'thigh', 'shin': 'calf', 'foot': 'foot', 'toe': 'ball'}
    if base in parts:
        return f'{parts[base]}_{s}'
    finger, k = base.split('.')            # f_index.01 / thumb.01
    return f"{finger.replace('f_', '')}_{k}_{s}"


def is_right_finger(ue):
    return ue.endswith('_r') and ue.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky')


def leg_length(doc, thigh, calf, foot):
    """Thigh plus shin length from the rest translations of the knee and the ankle."""
    return float(np.linalg.norm(doc.rest_t[doc.index[calf]]) + np.linalg.norm(doc.rest_t[doc.index[foot]]))


def close_loop(times, vals, path):
    """Make the last key equal the first, spreading the loop error linearly over the clip."""
    u = (times - times[0]) / max(times[-1] - times[0], 1e-9)
    if path == 'rotation':
        vals = qcontinuous(vals)
        err = qmul(vals[0], qinv(vals[-1]))          # rotation that takes the last key onto the first
        out = qnorm(qmul(qpow(err, u), vals))
        out[-1] = out[0]
        return qcontinuous(out)
    err = vals[0] - vals[-1]
    out = vals + u[:, None] * err
    out[-1] = out[0]
    return out


def retarget(hero, ual, ual_name, loop, k, dy, grip_hand=True):
    """The clip's channels on the hero's bones: {ue bone: {path: (times, values)}}. dy is a constant or a
    function of the key times giving the pelvis's vertical correction."""
    Wh, Wu = rest_world_rot(hero), rest_world_rot(ual)

    def offset(ue):
        if ue not in WORLD:
            return np.array([0, 0, 0, 1.0])
        u = ual.index[[n for n in ual.names if n.startswith('DEF-') and rigify_to_ue(n) == ue][0]]
        return qmul(qinv(Wu[u]), Wh[hero.index[ue]])
    grip = {}
    if ual_name not in PISTOL_CLIPS and grip_hand:
        for node, path, times, vals, _ in ual.channels(GRIP):
            ue = rigify_to_ue(ual.names[node]) if ual.names[node].startswith('DEF-') else None
            if ue and path == 'rotation' and is_right_finger(ue):
                grip[ue] = vals[0]
    out = {}
    for node, path, times, vals, interp in ual.channels(ual_name):
        name = ual.names[node]
        if name != 'root' and not name.startswith('DEF-'):
            continue
        ue = rigify_to_ue(name)
        if ue not in hero.index:
            continue
        assert interp == 'LINEAR', (ual_name, name, interp)
        h = hero.index[ue]
        if path == 'rotation':
            if ue in grip:
                vals = np.broadcast_to(grip[ue], vals.shape)
            if ue in ABSOLUTE:
                q = vals
            elif ue in WORLD:
                parent = hero.names[hero.parent[h]]
                q = qmul(qmul(qinv(offset(parent)), vals), offset(ue))
            else:
                q = qmul(qmul(hero.rest_r[h], qinv(ual.rest_r[node])), vals)
            vals = qcontinuous(qnorm(q))
        elif path == 'translation':
            rest = ual.rest_t[node]
            if np.abs(vals - rest).max() < 1e-5:
                continue                      # constant: holds the rest
            vals = hero.rest_t[h] + k * (vals - rest)
            if ue == 'pelvis':
                c = dy(times) if callable(dy) else np.full(len(times), dy)
                vals = vals + np.stack([0 * c, 0 * c, c], 1)
        else:
            if np.abs(vals - ual.rest_s[node]).max() < 1e-4:
                continue
            vals = hero.rest_s[h] * vals / ual.rest_s[node]
        if loop:
            vals = close_loop(times, vals, path)
        out.setdefault(ue, {})[path] = (times.copy(), np.asarray(vals, np.float64))
    return out


def qaxis(axis, ang):
    axis = np.asarray(axis, np.float64) / np.linalg.norm(axis)
    return np.concatenate([axis * np.sin(ang / 2), [np.cos(ang / 2)]])


def calm(hero, chans, shoes, loop, stance=0.085, knee=0.45, lean=0.04, nod=0.03, arms=0.0):
    """An ordinary person standing, from UAL1's game idle (feet wide, knees bent, chest out): the feet brought in
    to `stance` m from the middle, the knees straightened to `knee` of their bend, the upper body leaning forward
    by `lean` rad and the head a little down (`nod`), the feet kept flat as they were, and the hips lowered so the
    soles stay where they stood. glTF frame: y up, the hero faces +z, her left is +x."""
    times = next(iter(chans['pelvis'].values()))[0]
    for b in chans.values():
        for kt, _ in b.values():
            if len(kt) > len(times):
                times = kt
    T, R, S = local_pose(hero, chans, times)
    W0 = hero.world(T, R, S)
    Rw0 = world_rotations(hero, R)
    low0 = sole_min_y(hero, chans, times, shoes)
    for side, sgn in (('l', 1), ('r', -1)):
        th, ca, fo = (hero.index[f'{b}_{side}'] for b in ('thigh', 'calf', 'foot'))
        # knees straighter: towards the rest (straight) local rotation
        R[:, ca] = np.array([slerp_q(hero.rest_r[ca], R[i, ca], knee) for i in range(len(times))])
        Rw = world_rotations(hero, R)
        W = hero.world(T, R, S)
        hip, ank = W[:, th, :3, 3], W[:, fo, :3, 3]
        mid = W[:, hero.index['pelvis'], 0, 3]
        # swing the leg about the forward axis through the hip so the ankle comes to `stance` from the middle
        dx = (ank[:, 0] - mid) - sgn * stance
        L = np.linalg.norm(ank - hip, axis=1)
        ang = -np.arcsin(np.clip(dx / L, -0.5, 0.5))
        q = np.stack([qaxis((0, 0, 1), a) for a in ang])
        thigh_w = qmul(q, Rw[:, th])
        R[:, th] = qmul(qinv(Rw[:, hero.parent[th]]), thigh_w)
        Rw = world_rotations(hero, R)
        R[:, fo] = qmul(qinv(Rw[:, ca]), Rw0[:, fo])          # the foot keeps its world rotation
    # relaxed hands (UAL1's idle has fists), elbows a little straighter, arms closer to the body
    fingers = [n for n in hero.names if n.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky')]
    for name in fingers + ['lowerarm_l', 'lowerarm_r']:
        i = hero.index[name]
        t = 0.6 if name.startswith('lowerarm') else 0.35
        R[:, i] = np.array([slerp_q(hero.rest_r[i], R[f, i], t) for f in range(len(times))])
    for side, sgn in (('l', 1), ('r', -1)):
        if not arms:
            break
        i = hero.index[f'upperarm_{side}']
        Rw = world_rotations(hero, R)
        qw = qmul(qaxis((0, 0, 1), -sgn * arms), Rw[:, i])
        R[:, i] = qmul(qinv(Rw[:, hero.parent[i]]), qw)
    for name, ang in (('spine_02', lean * 0.6), ('spine_03', lean * 0.4), ('neck_01', nod * 0.4), ('Head', nod * 0.6)):
        i = hero.index[name]
        Rw = world_rotations(hero, R)
        qw = qmul(qaxis((1, 0, 0), ang), Rw[:, i])
        R[:, i] = qmul(qinv(Rw[:, hero.parent[i]]), qw)
    for name in ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'spine_02', 'spine_03', 'neck_01', 'Head',
                 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'] + fingers:
        i = hero.index[name]
        vals = qcontinuous(qnorm(R[:, i]))
        if loop:
            vals[-1] = vals[0]
        chans.setdefault(name, {})['rotation'] = (times.copy(), vals)
    low1 = sole_min_y(hero, chans, times, shoes)
    if 'translation' not in chans['pelvis']:
        chans['pelvis']['translation'] = (times.copy(), np.tile(hero.rest_t[hero.index['pelvis']], (len(times), 1)))
    tp, tv = chans['pelvis']['translation']
    shift = np.interp(tp, times, low1 - low0)
    tv = tv.copy()
    tv[:, 2] -= shift
    chans['pelvis']['translation'] = (tp, tv)
    W = hero.world(*local_pose(hero, chans, times))
    gap = [abs(W[0, hero.index[f'foot_{s}'], 0, 3] - W[0, hero.index['pelvis'], 0, 3]) for s in 'lr']
    return float(np.mean(gap)), float(np.abs(sole_min_y(hero, chans, times, shoes) - low0).max())


def slerp_q(a, b, t):
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    if np.dot(a, b) < 0:
        b = -b
    d = np.clip(np.dot(a, b), -1, 1)
    if d > 0.9995:
        q = a + t * (b - a)
        return q / np.linalg.norm(q)
    th = np.arccos(d)
    return (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.sin(th)


IK_CLIPS = {'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Roll', 'Crouch_Fwd_Loop'}
IK_RATE = 120.0


def local_pose(hero, chans, times):
    n = len(hero.nodes)
    T = np.broadcast_to(hero.rest_t, (len(times), n, 3)).copy()
    R = np.broadcast_to(hero.rest_r, (len(times), n, 4)).copy()
    S = np.broadcast_to(hero.rest_s, (len(times), n, 3)).copy()
    for ue, paths in chans.items():
        for p, (kt, kv) in paths.items():
            {'translation': T, 'rotation': R, 'scale': S}[p][:, hero.index[ue]] = sample(kt, kv, times, p)
    return T, R, S


def ik_lift(hero, chans, shoes, loop):
    """Resample the legs at IK_RATE and bend them (two-bone IK, knee in its own plane, foot rotation kept) where a
    sole goes below y = 0. Returns the largest lift per side in metres."""
    dur = max(float(v[0][-1]) for b in chans.values() for v in b.values())
    td = np.linspace(0, dur, int(round(dur * IK_RATE)) + 1)
    T, R, S = local_pose(hero, chans, td)
    W = hero.world(T, R, S)
    Rw = world_rotations(hero, R)
    part = shoes.parts[0]
    dom = shoes.dominant_joint(part)
    lifts = {}
    for side in ('l', 'r'):
        th, ca, fo = (hero.index[f'{b}_{side}'] for b in ('thigh', 'calf', 'foot'))
        mine = [hero.index[f'foot_{side}'], hero.index[f'ball_{side}'], hero.index[f'ball_leaf_{side}']]
        idx = np.nonzero(np.isin(dom, mine))[0]
        sub = {**part, 'P': part['P'][idx], 'J': part['J'][idx], 'W': part['W'][idx]}
        low = shoes.positions(W, sub)[..., 1].min(1)
        lift = np.maximum(0.0, -low)
        lifts[side] = float(lift.max())
        if lift.max() < 1e-4:
            continue
        H, K, A = W[:, th, :3, 3], W[:, ca, :3, 3], W[:, fo, :3, 3]
        A2 = A + lift[:, None] * np.array([0, 1.0, 0])
        L1 = np.linalg.norm(K - H, axis=1)
        L2 = np.linalg.norm(A - K, axis=1)
        a = A2 - H
        d = np.clip(np.linalg.norm(a, axis=1), np.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4)
        ah = a / np.linalg.norm(a, axis=1, keepdims=True)
        pole = (K - H) - np.sum((K - H) * ah, 1, keepdims=True) * ah
        ph = pole / np.linalg.norm(pole, axis=1, keepdims=True)
        cos_a = np.clip((L1 ** 2 + d ** 2 - L2 ** 2) / (2 * L1 * d), -1, 1)
        K2 = H + L1[:, None] * (cos_a[:, None] * ah + np.sqrt(1 - cos_a ** 2)[:, None] * ph)
        A2 = H + d[:, None] * ah
        q1 = qbetween(K - H, K2 - H)
        thigh_w = qmul(q1, Rw[:, th])
        calf_tmp = qmul(q1, Rw[:, ca])
        q2 = qbetween(qrotate(q1, A - K), A2 - K2)
        calf_w = qmul(q2, calf_tmp)
        pelvis_w = Rw[:, hero.parent[th]]
        R[:, th] = qmul(qinv(pelvis_w), thigh_w)
        R[:, ca] = qmul(qinv(thigh_w), calf_w)
        R[:, fo] = qmul(qinv(calf_w), Rw[:, fo])
        for b in (th, ca, fo):
            vals = qcontinuous(qnorm(R[:, b]))
            if loop:
                vals[-1] = vals[0]
            chans[hero.names[b]]['rotation'] = (td.copy(), vals)
    return lifts


# Running reshaped (docs/studs.md). UAL1's Jog_Fwd_Loop is a bound: the hips travel 24.5 cm up and down, both
# feet are off the ground most of the cycle and each step is 2.85 m long (ground speed 6.1 m/s at 129 steps/min).
# The game runs her at 5 m/s, so it played the clip at 0.82: 105 steps/min with a 25 cm bounce, which reads as
# hopping, not running. Sprint_Loop is the same in kind (14.6 cm, 3.1 m steps, played at 0.81). Each is reshaped
# here into a run that fits the game's speeds: the feet keep their heights, their path relative to the hips is
# shortened along the run by `stride` (the leg bent to it with two-bone IK, the foot's rotation kept), and the
# hips' vertical travel is scaled by `bob` around a height `anchor` of the way from its mean to its top (held low
# enough that each leg still reaches its foot). measure.py then finds the new ground speeds and the game plays the
# clips faster: jog at about 1.27 (164 steps/min, 1.8 m steps, 10 cm bounce), sprint at about 1.04
# (187 steps/min, 2.4 m steps, 8.5 cm), both measured.
RESHAPE = {'Jog_Fwd_Loop': {'stride': 0.6, 'bob': 0.36, 'anchor': 0.5},
           'Sprint_Loop': {'stride': 0.765, 'bob': 0.55, 'anchor': 0.5}}


def reshape_run(hero, chans, src, loop, cfg=None):
    """Shorten the stride and flatten the hips' bounce of a running clip (RESHAPE, or `cfg`), in place. Resamples
    pelvis and legs at IK_RATE. Returns (bounce before, bounce after, longest leg reach used / leg length)."""
    cfg = cfg or RESHAPE.get(src)
    if not cfg:
        return None
    dur = max(float(v[0][-1]) for b in chans.values() for v in b.values())
    td = np.linspace(0, dur, int(round(dur * IK_RATE)) + 1)
    T, R, S = local_pose(hero, chans, td)
    W = hero.world(T, R, S)
    Rw = world_rotations(hero, R)
    pel = hero.index['pelvis']
    P = W[:, pel, :3, 3]
    legs = {}
    for side in ('l', 'r'):
        th, ca, fo = (hero.index[f'{b}_{side}'] for b in ('thigh', 'calf', 'foot'))
        legs[side] = (th, ca, fo, W[:, th, :3, 3].copy(), W[:, ca, :3, 3].copy(), W[:, fo, :3, 3].copy())
    # the run's axis: the ankles' main horizontal sweep relative to the hips
    rel = np.concatenate([legs[s][5] - P for s in legs])[:, [0, 2]]
    rel = rel - rel.mean(0)
    ax2 = np.linalg.svd(rel, full_matrices=False)[2][0]
    fwd = np.array([ax2[0], 0.0, ax2[1]])
    # ankle targets: same height, the along-run offset from the hips scaled by `stride`
    tgt = {}
    for s, (th, ca, fo, H, K, A) in legs.items():
        along = np.sum((A - P) * fwd, 1, keepdims=True)
        tgt[s] = A - (1 - cfg['stride']) * along * fwd
        if cfg.get('lift', 1.0) != 1.0:
            # the swinging foot lower: less heel kick and knee lift. Only the height past the first 8 cm above the
            # ankle's lowest is scaled (eased in over the next 12 cm), so the roll from heel to toe on the ground is
            # untouched and the planted foot does not slide
            h = A[:, 1] - A[:, 1].min()
            u = np.clip((h - 0.08) / 0.12, 0, 1)
            w = u * u * (3 - 2 * u)
            tgt[s][:, 1] = A[:, 1] - w * (1 - cfg['lift']) * h
    # the hips' height: the bounce scaled around its mean, but never so high that a leg cannot reach its target
    y = P[:, 1]
    c = y.mean() + cfg.get('anchor', 0.0) * (y.max() - y.mean())
    want = c + cfg['bob'] * (y - c) + cfg.get('rise', 0.0)
    cap = np.full(len(td), np.inf)
    for s, (th, ca, fo, H, K, A) in legs.items():
        L = np.linalg.norm(K - H, axis=1) + np.linalg.norm(A - K, axis=1)
        d = tgt[s] - H                      # hip to target at the original hip height
        horiz2 = d[:, 0] ** 2 + d[:, 2] ** 2
        reach = 0.985 * L
        # largest hip rise dy with |d - (0, dy, 0)| <= reach:  dy <= d_y + sqrt(reach^2 - horiz^2)
        cap = np.minimum(cap, y + d[:, 1] + np.sqrt(np.maximum(reach ** 2 - horiz2, 0)) - y)
    lift = np.minimum(want - y, cap)
    if loop:
        lift[-1] = lift[0]
    # smooth the lift (cyclic, ~25 ms) so a capped key does not jerk
    k = max(1, int(0.025 * IK_RATE))
    ker = np.ones(2 * k + 1) / (2 * k + 1)
    if loop:
        ext = np.concatenate([lift[-k - 1:-1], lift, lift[1:k + 1]])
        lift = np.convolve(ext, ker, 'valid')
        lift[-1] = lift[0]
    lift = np.minimum(lift, cap)            # smoothing must not lift a hip past its standing leg's reach
    dW = np.stack([np.zeros_like(lift), lift, np.zeros_like(lift)], 1)
    # into the pelvis translation track (the parent's frame)
    par = hero.parent[pel]
    Minv = np.linalg.inv(W[:, par, :3, :3])
    T[:, pel] = T[:, pel] + np.einsum('fij,fj->fi', Minv, dW)
    chans['pelvis']['translation'] = (td.copy(), T[:, pel].copy())
    if 'rotation' in chans['pelvis']:
        chans['pelvis']['rotation'] = (td.copy(), qcontinuous(qnorm(R[:, pel])))
    # legs: two-bone IK from the moved hip to the target, knee kept in its plane, foot's world rotation kept
    worst = 0.0
    for s, (th, ca, fo, H, K, A) in legs.items():
        H2 = H + dW
        A2 = tgt[s]
        L1 = np.linalg.norm(K - H, axis=1)
        L2 = np.linalg.norm(A - K, axis=1)
        a = A2 - H2
        dist = np.linalg.norm(a, axis=1)
        worst = max(worst, float((dist / (L1 + L2)).max()))
        d = np.clip(dist, np.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4)
        ah = a / dist[:, None]
        # the knee's side: its own bend where the leg is bent, the run's forward where it is nearly straight
        # (there the bend is a few mm and its direction flips from key to key)
        ao = (A - H) / np.linalg.norm(A - H, axis=1, keepdims=True)
        bend = (K - H) - np.sum((K - H) * ao, 1, keepdims=True) * ao
        bl = np.linalg.norm(bend, axis=1, keepdims=True)
        wgt = np.clip(bl / 0.06, 0, 1)
        kf = fwd if np.sum(bend @ fwd) >= 0 else -fwd          # knees bend forward
        pole = wgt * bend / np.maximum(bl, 1e-9) + (1 - wgt) * kf
        pole = pole - np.sum(pole * ah, 1, keepdims=True) * ah
        ph = pole / np.linalg.norm(pole, axis=1, keepdims=True)
        cos_a = np.clip((L1 ** 2 + d ** 2 - L2 ** 2) / (2 * L1 * d), -1, 1)
        K2 = H2 + L1[:, None] * (cos_a[:, None] * ah + np.sqrt(1 - cos_a ** 2)[:, None] * ph)
        A3 = H2 + d[:, None] * ah
        q1 = qbetween(K - H, K2 - H2)
        thigh_w = qmul(q1, Rw[:, th])
        q2 = qbetween(qrotate(q1, A - K), A3 - K2)
        calf_w = qmul(q2, qmul(q1, Rw[:, ca]))
        R[:, th] = qmul(qinv(Rw[:, hero.parent[th]]), thigh_w)
        R[:, ca] = qmul(qinv(thigh_w), calf_w)
        R[:, fo] = qmul(qinv(calf_w), Rw[:, fo])
        for b in (th, ca, fo):
            vals = qcontinuous(qnorm(R[:, b]))
            if loop:
                vals[-1] = vals[0]
            chans[hero.names[b]]['rotation'] = (td.copy(), vals)
    y2 = y + lift
    return float(y.max() - y.min()), float(y2.max() - y2.min()), worst


# The 15-year-olds run like children (Kim 2026-11-21: "barnen springer jättekonstigt ... tänk hur pojken i ICO
# springer. som ett barn."). UAL1's locomotion is an adult's: long reaching steps, a tall chest and tight arms. For
# girl15 and boy15 the walk, jog and sprint are reshaped further (reshape_run with CHILD's stride, bob and anchor),
# then child_body() leans the upper body forward, lets the arms swing wider and hang looser and further out from the
# body, and `tempo` plays the whole clip faster, so the short steps come quickly and the game's time scale stays
# near 1 (measure.py finds the new ground speeds; the game's speeds in m/s are unchanged).
#   stride     the feet's along-run path relative to the hips (UAL1 = 1)
#   bob, anchor  the hips' vertical travel, as in RESHAPE
#   lift       the swinging ankle's height above its lowest, scaled (less heel kick behind and knee lift in front)
#   rise       m the hips are carried higher (as far as the legs reach), a lighter, less crouched run
#   tempo      the clip's rate (its keys' times divided by it)
#   lean       rad forward over spine_01..03, the head turned back up by `nod` of it
#   arm_swing  the upper arms' swing about their mean, scaled
#   arm_out    rad the upper arms are carried out from the body
#   elbow      fraction of the elbows' bend let go towards straight
#   hand       fraction of the left hand's fist let go (the right holds the gun and keeps its grip)
CHILD = {'Walk_Loop': {'stride': 0.86, 'bob': 1.0, 'anchor': 0.0, 'tempo': 1.22, 'lean': 0.05, 'nod': 0.6,
                       'arm_swing': 1.15, 'arm_out': 0.10, 'elbow': 0.0, 'hand': 0.3},
         'Jog_Fwd_Loop': {'stride': 0.42, 'lift': 0.6, 'bob': 0.40, 'anchor': 0.5, 'rise': 0.06, 'tempo': 1.45,
                          'lean': 0.22, 'nod': 0.6, 'arm_swing': 1.1, 'arm_out': 0.22, 'elbow': 0.2, 'hand': 0.3},
         'Sprint_Loop': {'stride': 0.58, 'lift': 0.65, 'bob': 0.55, 'anchor': 0.5, 'rise': 0.06, 'tempo': 1.25,
                         'lean': 0.26, 'nod': 0.6, 'arm_swing': 1.0, 'arm_out': 0.22, 'elbow': 0.15, 'hand': 0.3}}


def qpow_v(q, t):
    """q^t per row of unit quaternions [n, 4] (shortest arc)."""
    q = qnorm(q) * np.where(q[:, 3:4] < 0, -1.0, 1.0)
    ang = 2 * np.arccos(np.clip(q[:, 3], -1, 1))
    s = np.sin(ang / 2)
    axis = np.where(s[:, None] > 1e-9, q[:, :3] / np.maximum(s, 1e-12)[:, None], np.array([1.0, 0, 0]))
    return np.concatenate([axis * np.sin(ang * t / 2)[:, None], np.cos(ang * t / 2)[:, None]], 1)


def qmean(q):
    q = qcontinuous(qnorm(q))
    m = q.mean(0)
    return m / np.linalg.norm(m)


def child_body(hero, chans, cfg, loop):
    """Lean, arms and hands of CHILD, in place, resampled at IK_RATE. Returns the hands' mean distance out from
    the hips before and after (m)."""
    dur = max(float(v[0][-1]) for b in chans.values() for v in b.values())
    td = np.linspace(0, dur, int(round(dur * IK_RATE)) + 1)
    T, R, S = local_pose(hero, chans, td)
    W0 = hero.world(T, R, S)
    changed = []

    def to_world(i, q):           # premultiply bone i's world rotation by q (per frame)
        Rw = world_rotations(hero, R)
        R[:, i] = qmul(qinv(Rw[:, hero.parent[i]]), qmul(q, Rw[:, i]))
        changed.append(i)

    # arms swing wider about their mean
    for side in 'lr':
        i = hero.index[f'upperarm_{side}']
        m = np.broadcast_to(qmean(R[:, i]), R[:, i].shape)
        dev = qmul(qinv(m), R[:, i])
        R[:, i] = qmul(m, qpow_v(dev, cfg['arm_swing']))
        changed.append(i)
    # the upper body forward, the head back up
    for name, w in (('spine_01', 0.4), ('spine_02', 0.35), ('spine_03', 0.25)):
        to_world(hero.index[name], np.tile(qaxis((1, 0, 0), cfg['lean'] * w), (len(td), 1)))
    for name, w in (('neck_01', 0.4), ('Head', 0.6)):
        to_world(hero.index[name], np.tile(qaxis((1, 0, 0), -cfg['lean'] * cfg['nod'] * w), (len(td), 1)))
    # looser elbows and left hand
    for side in 'lr':
        i = hero.index[f'lowerarm_{side}']
        R[:, i] = np.array([slerp_q(R[f, i], hero.rest_r[i], cfg['elbow']) for f in range(len(td))])
        changed.append(i)
    if cfg['hand']:
        for n in hero.names:
            if n.endswith('_l') and n.split('_')[0] in ('thumb', 'index', 'middle', 'ring', 'pinky'):
                i = hero.index[n]
                R[:, i] = np.array([slerp_q(R[f, i], hero.rest_r[i], cfg['hand']) for f in range(len(td))])
                changed.append(i)
    # the arms out from the body (about the run's forward axis through each shoulder)
    for side, sgn in (('l', 1), ('r', -1)):
        to_world(hero.index[f'upperarm_{side}'], np.tile(qaxis((0, 0, 1), sgn * cfg['arm_out']), (len(td), 1)))
    for i in sorted(set(changed)):
        vals = qcontinuous(qnorm(R[:, i]))
        if loop:
            vals[-1] = vals[0]
        chans.setdefault(hero.names[i], {})['rotation'] = (td.copy(), vals)
    W1 = hero.world(*local_pose(hero, chans, td))
    pel = hero.index['pelvis']

    def out(W):
        return float(np.mean([np.abs(W[:, hero.index[f'hand_{s}'], 0, 3] - W[:, pel, 0, 3]).mean() for s in 'lr']))
    return out(W0), out(W1)


def speed_up(chans, tempo):
    """Play a clip `tempo` times faster: every key's time divided by it."""
    for b in chans.values():
        for p, (kt, kv) in list(b.items()):
            b[p] = (kt / tempo, kv)


def lower_or_upper(hero, ue):
    """'lower' for root, pelvis and legs, 'upper' for spine_01 and its descendants."""
    i = hero.index[ue]
    while i >= 0:
        if hero.names[i] == 'spine_01':
            return 'upper'
        i = hero.parent[i]
    return 'lower' if ue in LOWER else 'upper'


def skeleton_nodes(hero):
    """The hero's Armature node and bones only (no meshes, skins or the pistol), reindexed."""
    keep = [i for i, n in enumerate(hero.nodes) if 'mesh' not in n and n.get('name') not in ('Muzzle',)]
    keep = [i for i in keep if hero.names[i] == 'Armature' or _under(hero, i, 'root')]
    remap = {old: new for new, old in enumerate(keep)}
    nodes = []
    for old in keep:
        n = {k: v for k, v in hero.nodes[old].items() if k in ('name', 'translation', 'rotation', 'scale')}
        kids = [remap[c] for c in hero.nodes[old].get('children', []) if c in remap]
        if kids:
            n['children'] = kids
        nodes.append(n)
    return nodes, remap


def _under(doc, i, name):
    while i >= 0:
        if doc.names[i] == name:
            return True
        i = doc.parent[i]
    return False


def assemble(hero, clips, path):
    """Write the clips GLB: skeleton nodes plus one animation per clip."""
    nodes, remap = skeleton_nodes(hero)
    B = Blob()
    anims = []
    for name, chans in clips:
        samplers, channels, times_acc = [], [], {}
        for ue in sorted(chans, key=lambda b: hero.index[b]):
            for p in ('rotation', 'translation', 'scale'):
                if p not in chans[ue]:
                    continue
                times, vals = chans[ue][p]
                key = times.astype(np.float32).tobytes()
                if key not in times_acc:
                    times_acc[key] = B.add(times, 'SCALAR', minmax=True)
                out = B.add(vals, 'VEC4' if p == 'rotation' else 'VEC3')
                samplers.append({'input': times_acc[key], 'output': out, 'interpolation': 'LINEAR'})
                channels.append({'sampler': len(samplers) - 1, 'target': {'node': remap[hero.index[ue]], 'path': p}})
        anims.append({'name': name, 'samplers': samplers, 'channels': channels})
    arm = [i for i, n in enumerate(nodes) if n['name'] == 'Armature']
    J = {'asset': {'version': '2.0', 'generator': 'tools/anims/build_clips.py',
                   'extras': {'source': 'Quaternius Universal Animation Library 1 (CC0 1.0), '
                                        'https://quaternius.com, retargeted onto ' + os.path.basename(hero.path),
                              'clips': [c[0] for c in clips]}},
         'scene': 0, 'scenes': [{'name': 'Scene', 'nodes': arm}], 'nodes': nodes, 'animations': anims,
         'accessors': B.acc, 'bufferViews': B.views}
    return write_glb(J, B.data, path)


def sole_min_y(hero, clip_chans, times, skin):
    """Lowest point of the skin's parts (the shoes, or all meshes) per sample time for a retargeted clip held in
    memory."""
    n = len(hero.nodes)
    T = np.broadcast_to(hero.rest_t, (len(times), n, 3)).copy()
    R = np.broadcast_to(hero.rest_r, (len(times), n, 4)).copy()
    S = np.broadcast_to(hero.rest_s, (len(times), n, 3)).copy()
    from gltfio import sample
    for ue, paths in clip_chans.items():
        for p, (kt, kv) in paths.items():
            {'translation': T, 'rotation': R, 'scale': S}[p][:, hero.index[ue]] = sample(kt, kv, times, p)
    W = hero.world(T, R, S)
    return np.min([skin.positions(W, i)[..., 1].min(1) for i in range(len(skin.parts))], 0)


def ual_min_y(ual, clip, times, feet_only=True):
    """Lowest point of UAL1's own mannequin (its feet, or all of it) per time, the contact the hero copies."""
    skin = Skinned(ual)
    part = skin.parts[0]
    if not feet_only:
        T, R, S = ual.pose([(ual, clip, 0)], times)
        return skin.positions(ual.world(T, R, S), part)[..., 1].min(1)
    dom = skin.dominant_joint(part)
    feet = set()
    for f in ('DEF-foot.L', 'DEF-foot.R'):
        stack = [ual.index[f]]
        while stack:
            i = stack.pop()
            feet.add(i)
            stack += ual.nodes[i].get('children', [])
    idx = np.nonzero(np.isin(dom, list(feet)))[0]
    sub = {**part, 'P': part['P'][idx], 'J': part['J'][idx], 'W': part['W'][idx]}
    T, R, S = ual.pose([(ual, clip, 0)], times)
    return skin.positions(ual.world(T, R, S), sub)[..., 1].min(1)


def build(name):
    child = name.endswith('15')            # the 15-year-olds run like children (CHILD)
    hero = Doc(os.path.join(ASSETS, f'hero_{name}.glb'))
    ual = Doc(UAL1)
    k = leg_length(hero, 'thigh_l', 'calf_l', 'foot_l') / leg_length(ual, 'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L')
    shoes, body = Skinned(hero, meshes={'Shoes'}), Skinned(hero)
    corr = {}
    for game, src, loop in CLIPS:
        raw = retarget(hero, ual, src, loop, k, 0.0)
        tp = raw['pelvis']['translation'][0]
        if GROUNDED.get(src) == 'body':
            c = np.maximum(ual_min_y(ual, src, tp, feet_only=False), 0) - sole_min_y(hero, raw, tp, body)
        else:
            c = k * np.maximum(ual_min_y(ual, src, tp), 0) - sole_min_y(hero, raw, tp, shoes)
        if loop:
            c[-1] = c[0]
        corr[src] = (tp, c)
    c_idle = float(np.mean(corr['Idle_Loop'][1]))
    clips, info = [], {}
    for game, src, loop in CLIPS:
        if src in GROUNDED:
            tp, c = corr[src]
            dy = (lambda tp, c: (lambda times: np.interp(times, tp, c)))(tp, c)
            info[game] = (float(c.min() - c_idle), float(c.max() - c_idle))
        else:
            dy = c_idle
        chans = retarget(hero, ual, src, loop, k, dy, grip_hand=game not in CALM)
        if game in CALM:
            gap, err = calm(hero, chans, shoes, loop, arms=0.12 if game == 'stand' else 0.0)
            print(f'  {game:13s} calm: ankles {gap * 100:.1f} cm from the middle, soles kept to {err * 1000:.1f} mm')
        ch = CHILD.get(src) if child and game not in CALM else None
        rs = reshape_run(hero, chans, src, loop, ch)
        if rs:
            print(f'  {game:13s} reshaped: hips bounce {rs[0] * 100:.1f} -> {rs[1] * 100:.1f} cm, '
                  f'longest reach {rs[2] * 100:.1f} % of the leg')
        if ch:
            a, b = child_body(hero, chans, ch, loop)
            print(f'  {game:13s} child: lean {ch["lean"]:.2f} rad, hands {a * 100:.1f} -> {b * 100:.1f} cm out from '
                  f'the hips, tempo {ch["tempo"]:.2f}')
        if src in IK_CLIPS:
            lifts = ik_lift(hero, chans, shoes, loop)
            print(f'  {game:13s} IK lift at 120/s: left {lifts["l"] * 100:.2f} cm, right {lifts["r"] * 100:.2f} cm')
        if ch:
            speed_up(chans, ch['tempo'])
        clips.append((game, chans))
    full = dict(clips)
    for game in LAYERED:
        lo = {b: v for b, v in full[game].items() if lower_or_upper(hero, b) == 'lower'}
        up = {b: v for b, v in full[game].items() if lower_or_upper(hero, b) == 'upper'}
        clips.append((game + '_lower', lo))
        clips.append((game + '_upper', up))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'hero_{name}_clips.glb')
    size = assemble(hero, clips, path)
    print(f'{path}: {size / 1e6:.2f} MB, {len(clips)} clips, leg ratio k = {k:.4f}, '
          f'idle offset {c_idle * 100:+.2f} cm')
    for game, (a, b) in info.items():
        print(f'  {game:13s} grounding correction around the idle offset: {a * 100:+.2f} .. {b * 100:+.2f} cm')
    return {'k': k, 'c_idle': c_idle, 'grounding_cm': {g: [a * 100, b * 100] for g, (a, b) in info.items()},
            'path': path}


if __name__ == '__main__':
    for n in (sys.argv[1:] or ['girl', 'boy']):
        build(n)
