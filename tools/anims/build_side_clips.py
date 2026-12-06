"""The side quests' clips (docs/sidouppdrag.md): the heroes' French bow and curtsy and the carrying walk, and the
quest people's wave, nod, bow, curtsy and folded arms. Separate small files beside the game's clips, so nothing in
build_clips.py's output changes.

    python3 tools/anims/build_side_clips.py            # all four files
    python3 tools/anims/build_side_clips.py --sheet    # also a stick-figure sheet per clip in blender/cache/sido/

Writes web/public/assets/anims/
    side_girl15.glb   curtsy, bow, carry, carry_idle           (hero_girl15.glb's skeleton)
    side_boy15.glb    bow, curtsy, carry, carry_idle           (hero_boy15.glb's)
    side_people_f.glb wave, nod, no, fold, curtsy, bow, carry  (hero_girl.glb's: the people share it, see
    side_people_m.glb the same                                   build_people_clips.py)

Sources:
  * carry, nod ('Yes'), no ('Idle_No_Loop'), fold ('Idle_FoldArms_Loop'): Quaternius Universal Animation Library 2
    (CC0), retargeted the way build_clips.py does UAL1's (its UE bone names are renamed to UAL1's Rigify ones first);
  * curtsy, bow and wave are posed here on top of the calm stand (build_clips.calm on UAL1's Idle_Loop): world
    rotations per bone, the feet kept flat where they stood and the hips lowered so the soles stay on the ground.
    The bow and the curtsy run from standing (t = 0) to the deepest point (t = 1 s) and back is played by the game
    in reverse (minigames/bugning.js holds the clip's time), so the depth follows the key she holds.

glTF frame: y up, the hero faces +z, her left is +x. A rotation about +x by a positive angle leans a bone that
points up forward and swings one that points down backward.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_clips as bc  # noqa: E402
from gltfio import Doc, Skinned, qcontinuous, qinv, qmul, qnorm, world_rotations  # noqa: E402

ASSETS = bc.ASSETS
UAL2 = os.path.expanduser('~/Projects/_assets/quaternius/ual2/extracted/Universal Animation Library 2 [Standard]/'
                          'Unreal-Godot/UAL2_Standard.glb')
SHEETS = os.path.join(bc.ROOT, 'blender', 'cache', 'sido')
FPS = 30


def ual2_doc():
    """UAL2 with UAL1's Rigify names, so build_clips.retarget reads it as it reads UAL1."""
    ual1 = Doc(bc.UAL1)
    to_rig = {bc.rigify_to_ue(n): n for n in ual1.names if n.startswith('DEF-')}
    d = Doc(UAL2)
    d.names = [to_rig.get(n, n) for n in d.names]
    d.index = {n: i for i, n in enumerate(d.names)}
    return d


def grounded(hero, ual, src, loop, k, shoes):
    """A UAL clip on the hero with the soles on the ground as in build_people_clips.py."""
    raw = bc.retarget(hero, ual, src, loop, k, 0.0, grip_hand=False)
    tp = raw['pelvis']['translation'][0]
    c = k * np.maximum(bc.ual_min_y(ual, src, tp), 0) - bc.sole_min_y(hero, raw, tp, shoes)
    if loop:
        c[-1] = c[0]
    dy = (lambda tp, c: (lambda times: np.interp(times, tp, c)))(tp, c)
    return bc.retarget(hero, ual, src, loop, k, dy, grip_hand=False)


def stand_pose(hero, ual1, k, shoes):
    """The calm stand (the title's 'stand') at its first key: local T, R, S [1, nodes, ...]."""
    chans = grounded(hero, ual1, 'Idle_Loop', True, k, shoes)
    bc.calm(hero, chans, shoes, True, arms=0.12)
    times = np.array([0.0])
    return bc.local_pose(hero, chans, times)


def rot(hero, R, name, axis, ang):
    """Turn bone `name` in the world by ang (array per frame) about axis; its children follow."""
    i = hero.index[name]
    Rw = world_rotations(hero, R)
    q = np.stack([bc.qaxis(axis, a) for a in np.broadcast_to(ang, (R.shape[0],))])
    R[:, i] = qmul(qinv(Rw[:, hero.parent[i]]), qmul(q, Rw[:, i]))


def posed(hero, base, shoes, moves, n, loop=False, dur=1.0):
    """A clip of n keys over dur s from the stand: moves(t in 0..1 per key) -> [(bone, axis, angle array)], in
    order (parents first). The feet keep their world rotation, the hips go down so the lowest sole stays where it
    stood. Returns channels for build_clips.assemble."""
    T0, R0, S0 = base
    T = np.repeat(T0, n, 0)
    R = np.repeat(R0, n, 0)
    S = np.repeat(S0, n, 0)
    u = np.linspace(0, 1, n)
    Rw0 = world_rotations(hero, R)
    feet = [hero.index['foot_l'], hero.index['foot_r']]
    for name, axis, ang in moves(u):
        rot(hero, R, name, axis, ang)
    Rw = world_rotations(hero, R)
    for f in feet:
        R[:, f] = qmul(qinv(Rw[:, hero.parent[f]]), Rw0[:, f])
    times = u * dur
    chans = {}
    driven = set()
    for name, _, _ in moves(u):
        driven.add(name)
    driven |= {'foot_l', 'foot_r'}
    # every bone the stand drives keeps a track (crossfades stay clean)
    for i, nm in enumerate(hero.names):
        if not (bc._under(hero, i, 'root')) or 'mesh' in hero.nodes[i]:
            continue
        vals = qcontinuous(qnorm(R[:, i]))
        if loop:
            vals[-1] = vals[0]
        chans[nm] = {'rotation': (times.copy(), vals)}
    # the hips down so the lowest sole stays at the stand's height
    def low(Tc):
        c2 = {b: dict(v) for b, v in chans.items()}
        c2['pelvis']['translation'] = (times, Tc[:, hero.index['pelvis']])
        return bc.sole_min_y(hero, c2, times, shoes)
    Tp = T.copy()
    base_low = low(np.repeat(T0, n, 0))[0]
    for _ in range(3):
        d = low(Tp) - base_low
        Tp[:, hero.index['pelvis'], 2] -= d             # the root's frame is z up
    chans['pelvis']['translation'] = (times.copy(), Tp[:, hero.index['pelvis']])
    return chans


ease = lambda u: u * u * (3 - 2 * u)
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def bow_moves(u):
    """A French court bow: the right foot back, the body bent at the hips, the right hand to the belly, the
    left arm out behind, the head down."""
    e = ease(u)
    return [
        ('thigh_r', X, 0.06 * e), ('calf_r', X, 0.18 * e),
        ('thigh_l', X, -0.08 * e), ('calf_l', X, 0.16 * e),
        ('spine_01', X, 0.26 * e), ('spine_02', X, 0.16 * e), ('spine_03', X, 0.08 * e),
        ('neck_01', X, 0.08 * e), ('Head', X, 0.16 * e),
        ('upperarm_r', X, -0.55 * e), ('upperarm_r', Z, 0.30 * e), ('lowerarm_r', X, -1.25 * e), ('lowerarm_r', Y, -0.55 * e),
        ('upperarm_l', Z, 0.55 * e), ('upperarm_l', X, 0.35 * e), ('lowerarm_l', X, 0.15 * e),
    ]


def curtsy_moves(u):
    """A curtsy: the right foot brought in behind the left (the stand has it 30 cm back), both knees bent deep, the
    back straight and the head down, the hands out at the sides as if they held a skirt."""
    e = ease(u)
    return [
        ('thigh_r', X, -0.2 * e), ('thigh_r', Z, 0.12 * e), ('calf_r', X, 0.78 * e),
        ('thigh_l', X, -0.36 * e), ('calf_l', X, 0.72 * e),
        ('spine_01', X, 0.02 * e), ('spine_02', X, 0.03 * e), ('neck_01', X, 0.1 * e), ('Head', X, 0.28 * e),
        ('upperarm_r', Z, -0.5 * e), ('upperarm_r', X, -0.15 * e), ('lowerarm_r', X, -0.3 * e),
        ('upperarm_l', Z, 0.5 * e), ('upperarm_l', X, -0.15 * e), ('lowerarm_l', X, -0.3 * e),
    ]


def wave_moves(u):
    """A wave over the head with the right hand, twice a loop: the arm up beside the head, the forearm swinging."""
    sw = np.sin(u * 2 * np.pi * 2)
    return [
        ('upperarm_r', Z, np.full_like(u, -2.05)), ('upperarm_r', X, np.full_like(u, -0.35)),
        ('lowerarm_r', Z, -0.55 + 0.42 * sw),
        ('Head', Y, np.full_like(u, -0.08)), ('Head', X, np.full_like(u, -0.05)),
    ]


def hold_first(chans, times_out):
    """A clip held at its first key (carry_idle: the carrying arms standing still)."""
    out = {}
    for b, paths in chans.items():
        out[b] = {}
        for p, (kt, kv) in paths.items():
            out[b][p] = (times_out.copy(), np.repeat(kv[:1], len(times_out), 0))
    return out


def upper_from(chans_upper, chans_lower, hero):
    """The upper body of one clip on the legs of another (both held as given)."""
    out = {}
    for b, v in chans_lower.items():
        if bc.lower_or_upper(hero, b) == 'lower':
            out[b] = v
    for b, v in chans_upper.items():
        if bc.lower_or_upper(hero, b) == 'upper':
            out[b] = v
    return out


def build(skel, out, which):
    hero = Doc(os.path.join(ASSETS, skel))
    ual1, ual2 = Doc(bc.UAL1), ual2_doc()
    k = bc.leg_length(hero, 'thigh_l', 'calf_l', 'foot_l') / bc.leg_length(ual1, 'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L')
    k2 = bc.leg_length(hero, 'thigh_l', 'calf_l', 'foot_l') / bc.leg_length(ual2, 'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L')
    shoes = Skinned(hero, meshes={'Shoes'})
    if not shoes.parts:
        shoes = Skinned(hero)
    base = stand_pose(hero, ual1, k, shoes)
    clips = []
    n = FPS + 1
    if 'bow' in which:
        clips.append(('bow', posed(hero, base, shoes, bow_moves, n)))
    if 'curtsy' in which:
        clips.append(('curtsy', posed(hero, base, shoes, curtsy_moves, n)))
    if 'wave' in which:
        clips.append(('wave', posed(hero, base, shoes, wave_moves, n, loop=True, dur=1.2)))
    for game, src, loop in [('carry', 'Walk_Carry_Loop', True), ('nod', 'Yes', False), ('no', 'Idle_No_Loop', True),
                            ('fold', 'Idle_FoldArms_Loop', True)]:
        if game not in which:
            continue
        chans = grounded(hero, ual2, src, loop, k2, shoes)
        clips.append((game, chans))
        if game == 'carry' and 'carry_idle' in which:
            stand = posed(hero, base, shoes, lambda u: [], 2)
            t = np.array([0.0, 1.0])
            clips.append(('carry_idle', upper_from(hold_first(chans, t), stand, hero)))
    _, remap = bc.skeleton_nodes(hero)
    clips = [(nm, {b: v for b, v in ch.items() if hero.index[b] in remap}) for nm, ch in clips]
    path = os.path.join(ASSETS, 'anims', out)
    size = bc.assemble(hero, clips, path)
    print(f'{path}: {size / 1e3:.0f} kB, clips {[c[0] for c in clips]}')
    if '--sheet' in sys.argv:
        sheet(hero, clips, out.replace('.glb', ''))
    return path


def sheet(hero, clips, tag):
    """Stick figures from the side and the front at five times per clip (a quick look, not a render)."""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    os.makedirs(SHEETS, exist_ok=True)
    bones = [i for i, nm in enumerate(hero.names) if bc._under(hero, i, 'pelvis') and 'leaf' not in nm
             and not any(nm.startswith(f) for f in ('thumb', 'index', 'middle', 'ring', 'pinky'))]
    fig, axs = plt.subplots(len(clips), 10, figsize=(20, 2.6 * len(clips)))
    for r, (name, chans) in enumerate(clips):
        dur = max(float(v[0][-1]) for b in chans.values() for v in b.values()) or 1
        for c, f in enumerate(np.linspace(0, 1, 5)):
            t = np.array([f * dur])
            W = hero.world(*bc.local_pose(hero, chans, t))[0]
            for view in (0, 1):
                ax = axs[r, c * 2 + view] if len(clips) > 1 else axs[c * 2 + view]
                h = 2 if view == 0 else 0     # side: z across, front: x across
                for i in bones:
                    p = hero.parent[i]
                    if p in bones:
                        a, b = W[p, :3, 3], W[i, :3, 3]
                        ax.plot([a[h], b[h]], [a[1], b[1]], 'k-', lw=1.5)
                ax.axhline(0, color='#c96', lw=0.8)
                ax.set_xlim(-0.8, 0.8); ax.set_ylim(-0.05, 1.9); ax.set_aspect('equal'); ax.axis('off')
                ax.set_title(f'{name} {f:.2f} {"sida" if view == 0 else "fram"}', fontsize=7)
    fig.tight_layout()
    p = os.path.join(SHEETS, f'klipp_{tag}.png')
    fig.savefig(p, dpi=70)
    print('sheet', p)


if __name__ == '__main__':
    build('hero_girl15.glb', 'side_girl15.glb', {'curtsy', 'bow', 'carry', 'carry_idle'})
    build('hero_boy15.glb', 'side_boy15.glb', {'bow', 'curtsy', 'carry', 'carry_idle'})
    people = {'wave', 'nod', 'no', 'fold', 'curtsy', 'bow', 'carry'}
    build('hero_girl.glb', 'side_people_f.glb', people)
    build('hero_boy.glb', 'side_people_m.glb', people)
