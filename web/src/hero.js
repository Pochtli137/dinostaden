// The hero: movement with wall collision, layered animation (legs follow
// speed, upper body aims and fires), health and death.
//
// Clips come from web/public/assets/anims/hero_<girl|boy>_clips.glb with
// tracks on the hero's own bone names. Legs: <loco>_lower, upper body:
// <loco>_upper or pistol_aim_upper / pistol_shoot_upper. When legs and upper
// body come from different clips, spine_01 is corrected by the pelvis
// reference in speeds.json (docs/slice-animationer.md) so the gun stays level.

import * as THREE from 'three';
import { footContacts, crossed } from './anim.js';
import { BITS } from './nav.js';
import { solid, standOk, OBST } from './obstacles.js';
import { DEG, clamp, damp, dampAngle, headingOf, wrap, yawOfHeading } from './util.js';

const LOCO = ['idle', 'walk', 'jog', 'sprint'];
// ?vapen=pistol: the old pistol instead of the toy blaster, for comparison
export const WEAPON = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('vapen') === 'pistol' ? 'pistol' : 'blaster';
const ONCE = new Set(['hit', 'death', 'pickup', 'roll', 'pistol_shoot', 'pistol_shoot_upper', 'pistol_shoot_lower']);
const JOG = 5.0, SPRINT = 7.5, BACK = 3.4, RADIUS = 0.35;
const HELD_S = 0.5;         // s she may push at a thing and get nowhere before it is asked whether she is pinched (obstacles.js pinched)
const IN_THING_S = 0.15;   // s she may stand in the middle of a thing before she is put beside it (obstacles.js escape)
// Crouched (hide.js, C): 1.2 m/s, the crouch_walk clip's ground speed is
// 0.806 m/s for the girl and 0.747 for the boy (measured, docs/slice-gomma.md).
const CROUCH = 1.2;
// Resident Evil 4 steering: backing at 60 % of the jog, 40 % while aiming.
const TANK_BACK = 0.6 * JOG, AIM_WALK = 0.4 * JOG;
const MAX_TWIST = 75 * DEG;
// The blaster stays down until she fires (Kim 2026-11-22: "blastern ska hållas
// nere tills hon skjuter"): a shot raises it, and it goes down again this long
// after the last one. The lock-on alone no longer raises it (it still picks the
// target and turns the upper body once she fires); the aim key (R.aim) does.
export const SHOT_HOLD = 1.0;

export class Hero {
  constructor(kind, gltf, clipsGltf, speeds, key) {
    this.kind = kind; // 'tjej' | 'kille'
    this.model = gltf.scene;
    this.model.name = 'hero_' + kind;
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    this.pelvis = this.model.getObjectByName('pelvis');
    this.spine = this.model.getObjectByName('spine_01');
    this.muzzle = this.model.getObjectByName('Muzzle');
    // key: the asset's name in speeds.json (girl15, boy15)
    const sk = (speeds && speeds.heroes && speeds.heroes[key || (kind === 'tjej' ? 'girl' : 'boy')]) || {};
    // The toy blaster is Pistol with Muzzle (blender/heroes.py, Kim 2026-11-21 "nerfguns istället"); the
    // old pistol rides along as OldPistol with OldMuzzle, shown with ?vapen=pistol. A file without the
    // old one (built before) has the pistol as Pistol.
    this.pistol = this.model.getObjectByName('Pistol');
    const old = this.model.getObjectByName('OldPistol');
    if (old) {
      if (WEAPON === 'pistol') {
        this.pistol.visible = false;
        this.pistol = old;
        this.muzzle = this.model.getObjectByName('OldMuzzle') || this.muzzle;
      } else old.visible = false;
    }
    this.sp = {
      walk: (sk.walk && sk.walk.ground_speed_mps) || 1.14,
      jog: (sk.jog && sk.jog.ground_speed_mps) || 6.12,
      sprint: (sk.sprint && sk.sprint.ground_speed_mps) || 9.26,
    };
    this.sp.crouch = kind === 'tjej' ? 0.806 : 0.747;
    const ref = sk.layering && sk.layering.upper_pelvis_ref && sk.layering.upper_pelvis_ref.pistol_aim_upper;
    this.ref = ref ? new THREE.Quaternion().fromArray(ref) : null;

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.clips = {};
    for (const clip of (clipsGltf && clipsGltf.animations) || []) {
      this.clips[clip.name] = clip;
      const a = this.mixer.clipAction(clip);
      if (ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.enabled = true;
      a.setEffectiveWeight(0);
      a.play();
      this.actions[clip.name] = a;
    }
    this.hasClips = Object.keys(this.actions).length > 0;
    const feet = ['foot_l', 'foot_r'].map((n) => this.model.getObjectByName(n)).filter(Boolean);
    this.contacts = {};
    this.contactsRev = {};
    for (const n of ['walk', 'jog', 'sprint']) {
      this.contacts[n] = footContacts(this.model, this.clips[n], feet);
      this.contactsRev[n] = footContacts(this.model, this.clips[n], feet, true);
    }
    this.mixer.setTime(0);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector2();
    this.reset(new THREE.Vector3(), 0);
  }

  reset(pos, heading) {
    this.pos.copy(pos);
    this.vel.set(0, 0);
    this.heading = heading;
    this.speed = 0;
    this.health = 100;
    this.dead = false;
    this.lastDamage = -99;
    this.lastShot = -99;
    this.aimW = 0;
    this.shootW = 0;
    this.hitT = 0;
    this.deathW = 0;
    this.pickupW = 0;
    this.twist = 0;
    this.loco = { idle: 1, walk: 0, jog: 0, sprint: 0 };
    this.backpedal = false;
    this.legDir = 1;
    this.turnRate = 0;
    this.lockFree = false;
    this.prevPhase = 0;
    this.dominant = 'idle';
    this.crouch = false;
    this.crouchW = 0;
    if (this.actions.death) this.actions.death.stop().play().setEffectiveWeight(0);
    if (this.actions.pickup) this.actions.pickup.stop().play().setEffectiveWeight(0);
    this._place();
  }

  _place() {
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, yawOfHeading(this.heading), 0);
  }

  get radius() { return RADIUS; }

  // Movement, collision and animation for one step. Returns step sounds.
  update(dt, t, input, ctx) {
    const nav = ctx.nav;
    const out = [];
    let ix = 0, iz = 0;
    if (!this.dead && !ctx.frozen) {
      ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      iz = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    }
    // Resident Evil 4 steering (ctx.tank, docs/re4-kamera.md): A and D turn
    // her (main.js turns ctx.body), W runs along her heading and S backs
    // away at 60 % with the jog clip in reverse. While aiming (ctx.aimMode)
    // A and D step sideways and every direction goes at 40 %.
    const tank = !!ctx.tank && !ctx.aimMode;
    if (tank && !ctx.strafe) ix = 0;
    const h = ctx.camHeading;
    const fx = Math.sin(h), fz = -Math.cos(h);
    const rx = Math.cos(h), rz = Math.sin(h);
    let dx = fx * iz + rx * ix, dz = fz * iz + rz * ix;
    const dl = Math.hypot(dx, dz);
    const moving = dl > 0.01;
    if (moving) { dx /= dl; dz /= dl; }
    // Backing away while aiming is slower: the jog clip runs in reverse.
    let target = moving ? (this.backpedal ? BACK : input.sprint ? SPRINT : JOG) : 0;
    if (ctx.tank && moving) target = ctx.aimMode ? AIM_WALK : iz < 0 ? TANK_BACK : input.sprint ? SPRINT : JOG;
    this.crouch = !!ctx.crouch && !this.dead;
    if (this.crouch && moving) target = Math.min(target, CROUCH);
    // Stops are quicker than starts, so the feet do not slide through a
    // long walk-clip glide when she lets go of the keys.
    const acc = moving ? 12 : 22;
    this.vel.x = damp(this.vel.x, dx * target, acc, dt);
    this.vel.y = damp(this.vel.y, dz * target, acc, dt);

    const ox = this.pos.x, oz = this.pos.z;
    const p = { x: ox + this.vel.x * dt, z: oz + this.vel.y * dt };
    // Dinosaur bodies are solid (judged before the walls, so walls win). A
    // push is not her own running, so it is left out of the leg speed.
    let px = 0, pz = 0;
    for (const d of this.dead ? [] : ctx.bodies || []) {
      if (d.dead) continue;
      const q = d.bodyPush(d.pos.x, d.pos.z, p.x, p.z, RADIUS);
      if (q) { p.x += q.x; p.z += q.z; px += q.x; pz += q.z; }
    }
    if (nav) {
      nav.collide(p, RADIUS);
      // what stands in the street (obstacles.js): solid, and the walls once more if it pushed her into one
      solid(nav, p, RADIUS, ox, oz);
      if (!standOk(nav, p.x, p.z)) {
        if (standOk(nav, p.x, oz)) p.z = oz;
        else if (standOk(nav, ox, p.z)) p.x = ox;
        else if (standOk(nav, ox, oz)) { p.x = ox; p.z = oz; }
        // (the step above was chosen for the ground alone: one that ends in a thing she was not in
        // is not taken. Without this she came into a shelf a frame at a time and out on its far
        // side, into a crevice between it and the wall)
        if (nav.things && nav.things.blocked(p.x, p.z, RADIUS - OBST.PINCH) && !nav.things.blocked(ox, oz, RADIUS - OBST.PINCH)) { p.x = ox; p.z = oz; }
      }
      // never shut in: still in the middle of a thing after IN_THING_S (it was put down where she
      // stood and a wall is on the side it pushes her to), she is put on the nearest free ground
      // (held: she wants to go, a thing is at her side and she gets nowhere. After HELD_S that is
      // looked at once: free some other way, she is only running into the thing; pinched in a
      // crevice between it and a wall, she is put out as well)
      const T = nav.things;
      if (T) {
        const inThing = T.blocked(p.x, p.z, RADIUS * 0.5);
        const held = !inThing && moving && Math.hypot(p.x - ox, p.z - oz) < target * dt * 0.2 && T.blocked(p.x, p.z, RADIUS + 0.05);
        if (inThing || held) {
          this._inThing = (this._inThing || 0) + dt;
          if (this._inThing > (inThing ? IN_THING_S : HELD_S)) {
            const ok = (x, z) => standOk(nav, x, z);
            if (inThing) T.escape(p, RADIUS, ok); else if (T.pinched(p, RADIUS, ok)) T.escape(p, RADIUS, ok, true);
            this._inThing = 0;
          }
        } else this._inThing = 0;
      }
    }
    this.pos.x = p.x; this.pos.z = p.z;
    const real = Math.hypot(p.x - ox - px, p.z - oz - pz) / Math.max(dt, 1e-4);
    this.speed = damp(this.speed, real, 14, dt);

    // The legs face where she runs and the upper body twists up to 75
    // degrees towards the aim. There are no strafe clips, so the body may
    // turn at most 45 degrees off the run before the legs would slide; past
    // 120 degrees (back to 100) she backs away facing the aim instead, so a
    // plain sideways step (90) or a diagonal back step (135) never sits on
    // the edge. The blaster is up only after a shot (SHOT_HOLD) or with
    // the aim key: a lock-on alone leaves it down. Running away from the
    // lock lets go of the aim, a shot does not.
    const firing = !this.dead && t - this.lastShot < SHOT_HOLD;
    let aiming = firing || (!this.dead && !!ctx.aimMode);
    const aimH = ctx.aimHeading;
    const running = moving && this.speed > 0.3;
    const travel = headingOf(this.vel.x, this.vel.y);
    const h0 = this.heading;
    if (tank) {
      // Her heading is the steering's: the gun only twists the upper body
      // (up to 75 deg, the camera's look limit is the same).
      if (!this.dead) this.heading = ctx.body;
      this.backpedal = false;
      this.lockFree = false;
    } else if (aiming && !firing && running && !ctx.aimMode) {
      this.lockFree = Math.abs(wrap(aimH - travel)) > (this.lockFree ? MAX_TWIST - 15 * DEG : MAX_TWIST);
      if (this.lockFree) aiming = false;
    } else this.lockFree = false;
    let desired = running ? travel : this.heading;
    if (tank) desired = this.heading;
    else if (aiming && !running) { desired = aimH; this.backpedal = false; }
    else if (aiming) {
      this.backpedal = Math.abs(wrap(aimH - travel)) > (this.backpedal ? 100 : 120) * DEG;
      const face = this.backpedal ? wrap(travel + Math.PI) : travel;
      const d = wrap(aimH - face);
      desired = Math.abs(d) > MAX_TWIST ? aimH - Math.sign(d) * MAX_TWIST : face;
    } else this.backpedal = false;
    if (!this.dead && !tank) {
      // Turning on the spot is capped at 540 deg/s (1080 while running), so
      // a lock-on behind her is a quick turn rather than a one-frame snap.
      const nh = dampAngle(this.heading, desired, 12, dt);
      const maxStep = (this.speed < 0.5 ? 540 : 1080) * DEG * dt;
      this.heading += clamp(wrap(nh - this.heading), -maxStep, maxStep);
    }
    // How fast she turns, for the step-in-place below (rad/s, eased).
    this.turnRate = damp(this.turnRate || 0, Math.abs(wrap(this.heading - h0)) / Math.max(dt, 1e-4), 12, dt);
    this.aimW = damp(this.aimW, aiming ? 1 : 0, 14, dt);
    this.shootW = t - this.lastShot < 0.38 ? 1 : damp(this.shootW, 0, 10, dt);
    this.twist = clamp(wrap(aimH - this.heading), -MAX_TWIST - 10 * DEG, MAX_TWIST + 10 * DEG);

    // health comes back by itself 2.5 s after the last bite, full in under 7 s (5 s and 8 per s until Kim 2026-11-22)
    if (!this.dead && t - this.lastDamage > 2.5 && this.health < 100) this.health = Math.min(100, this.health + 15 * dt);
    this.hitT = Math.max(0, this.hitT - dt);
    this.deathW = damp(this.deathW, this.dead ? 1 : 0, 18, dt);
    this.pickupW = damp(this.pickupW, ctx.pickup ? 1 : 0, 10, dt);

    this._animate(dt, out);
    this._place();
    return out;
  }

  _animate(dt, out) {
    if (!this.hasClips) return;
    const s = this.speed;
    // Turning on the spot (A or D standing still, 180 deg/s) steps with the
    // walk clip slowed down, instead of gliding round in the idle pose.
    const pivot = s < 0.6 && (this.turnRate || 0) > 1.2 && !this.dead;
    const want = pivot ? 'walk' : s < 0.25 ? 'idle' : s < 2.2 ? 'walk' : s < 6.25 ? 'jog' : 'sprint';
    let sum = 0;
    for (const n of LOCO) { this.loco[n] = damp(this.loco[n], n === want ? 1 : 0, 10, dt); sum += this.loco[n]; }
    for (const n of LOCO) this.loco[n] /= sum || 1;
    // The legs play backwards when she actually moves backwards relative to
    // where she faces (with a dead band), not when the input says so, so
    // they do not flip mid-stride while she slows down out of a backpedal.
    const fd = this.vel.x * Math.sin(this.heading) - this.vel.y * Math.cos(this.heading);
    if (s > 0.25) this.legDir = fd < -0.3 ? -1 : fd > 0.3 ? 1 : this.legDir;
    else this.legDir = 1;
    const dir = this.legDir;
    const ts = {
      idle: 1,
      walk: pivot ? clamp(this.turnRate / Math.PI, 0.5, 1) : dir * clamp(s / this.sp.walk, 0.25, 1.8),
      jog: dir * clamp(s / this.sp.jog, 0.55, 1.6),   // the 15-year-olds' run clips play at about 1.2 (docs/barnspring.md)
      sprint: dir * clamp(s / this.sp.sprint, 0.6, 1.4),
    };
    const hitW = this.hitT > 0 ? Math.min(1, this.hitT / 0.15) * 0.85 : 0;
    const ov = Math.max(hitW, this.deathW, this.pickupW);
    const k = 1 - ov;
    const A = this.actions;
    const used = new Set();
    const set = (n, w, sc) => { const a = A[n]; if (!a) return; used.add(n); a.setEffectiveWeight(w); if (sc !== undefined) a.timeScale = sc; };
    // Crouch (hide.js): crouch_idle standing, crouch_walk moving, over the
    // locomotion; the aim still takes the upper body.
    this.crouchW = damp(this.crouchW, this.crouch && A.crouch_idle_lower ? 1 : 0, 10, dt);
    const cw = this.crouchW;
    const cwk = clamp(s / 0.4, 0, 1), cts = dir * clamp(s / this.sp.crouch, 0.3, 2.0);
    for (const n of LOCO) {
      const lw = k * (1 - cw) * this.loco[n];
      set(n + '_lower', lw, ts[n]);
      set(n + '_upper', lw * (1 - this.aimW), ts[n]);
      if (A[n + '_upper'] && A[n + '_lower']) A[n + '_upper'].time = A[n + '_lower'].time;
    }
    set('crouch_idle_lower', k * cw * (1 - cwk)); set('crouch_walk_lower', k * cw * cwk, cts);
    set('crouch_idle_upper', k * cw * (1 - cwk) * (1 - this.aimW)); set('crouch_walk_upper', k * cw * cwk * (1 - this.aimW), cts);
    if (A.crouch_walk_upper && A.crouch_walk_lower) A.crouch_walk_upper.time = A.crouch_walk_lower.time;
    set('pistol_aim_upper', k * this.aimW * (1 - this.shootW));
    set('pistol_shoot_upper', k * this.aimW * this.shootW);
    set('hit', hitW * (1 - this.deathW));
    set('death', this.deathW);
    set('pickup', this.pickupW * (1 - this.deathW));
    // Every other clip is off. The title screen's 'stand' and 'talk' (title()) were left on before
    // (2026-11-22): after the title she ran with the talk clip at full weight under the run, a stiffer
    // run than the same clips without the title (web/tests/spring.html, Kim: "den ser annorlunda").
    for (const n in A) if (!used.has(n)) A[n].setEffectiveWeight(0);

    // Footsteps from the dominant leg clip.
    let dom = 'idle', best = 0;
    for (const n of LOCO) if (this.loco[n] > best) { best = this.loco[n]; dom = n; }
    const lower = A[dom + '_lower'];
    const prevPhase = this.prevPhase;
    this._mix(dt);
    if (lower && dom !== 'idle' && !this.dead) {
      const ph = (lower.time % lower.getClip().duration) / lower.getClip().duration;
      const hit = dir > 0 ? crossed(this.contacts[dom] || [], prevPhase, ph) : crossed(this.contactsRev[dom] || [], ph, prevPhase);
      if (dom === this.dominant && hit && cw < 0.5) {   // crouch-walking is silent
        out.push(dom === 'sprint' ? { name: 'step_hero_sprint', gain: 1 } : { name: 'step_hero_jog', gain: dom === 'walk' ? 0.45 : 1 });
      }
      this.prevPhase = ph;
    }
    this.dominant = dom;

    // Layer correction and aim twist on spine_01 (after the mixer).
    if (this.spine && this.pelvis && k > 0.01) {
      if (this.ref && this.aimW > 0.01) {
        const corr = this.pelvis.quaternion.clone().invert().multiply(this.ref);
        corr.slerp(new THREE.Quaternion(), 1 - this.aimW * k);
        this.spine.quaternion.premultiply(corr);
      }
      const tw = this.twist * this.aimW * k;
      if (Math.abs(tw) > 1e-3) {
        this.model.position.copy(this.pos);
        this.model.rotation.set(0, yawOfHeading(this.heading), 0);
        this.model.updateMatrixWorld(true);
        const pq = this.pelvis.getWorldQuaternion(new THREE.Quaternion());
        // Twist is a heading change (clockwise) = negative rotation about +Y.
        const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -tw);
        const local = pq.clone().invert().multiply(qy).multiply(pq);
        this.spine.quaternion.premultiply(local);
      }
    }
  }

  // A child played on another device (game/avatar.js, docs/multiplayer.md): put where she was said
  // to be and posed from what was sent. Nothing is simulated: no input, no walls, no health.
  // s: { x, z, heading, speed, vx, vz, aim, twist, crouch, dead, pickup }. Returns step sounds.
  puppet(dt, t, s) {
    const h0 = this.heading;
    this.pos.x = s.x; this.pos.z = s.z;
    this.heading = s.heading;
    this.vel.set(s.vx || 0, s.vz || 0);
    this.speed = s.speed || 0;
    this.crouch = !!s.crouch;
    if (!!s.dead !== this.dead) {
      this.dead = !!s.dead;
      if (this.actions.death) { if (this.dead) this.actions.death.reset().play(); else this.actions.death.stop().play().setEffectiveWeight(0); }
    }
    this.turnRate = damp(this.turnRate || 0, Math.abs(wrap(this.heading - h0)) / Math.max(dt, 1e-4), 12, dt);
    const firing = !this.dead && t - this.lastShot < SHOT_HOLD;
    this.aimW = damp(this.aimW, firing || (s.aim && !this.dead) ? 1 : 0, 14, dt);
    this.shootW = t - this.lastShot < 0.38 ? 1 : damp(this.shootW, 0, 10, dt);
    this.twist = clamp(s.twist || 0, -MAX_TWIST - 10 * DEG, MAX_TWIST + 10 * DEG);
    this.hitT = Math.max(0, this.hitT - dt);
    this.deathW = damp(this.deathW, this.dead ? 1 : 0, 18, dt);
    this.pickupW = damp(this.pickupW, s.pickup ? 1 : 0, 10, dt);
    const out = [];
    this._animate(dt, out);
    this._place();
    return out;
  }

  // Title screen: both just stand, relaxed, and look at the one playing (Kim 2026-12-06: "gör dom
  // lite skönare och mer avslappnade och att dom tittar framåt"; before that the picked one played
  // 'talk' with its hands out, and both looked down past the camera). 'stand' is calm() in
  // tools/anims/build_clips.py; older clip files fall back to idle. `eye`: the camera's place.
  title(dt, highlighted, eye = null) {
    this.armed(false);
    if (!this.hasClips) return;
    for (const a of Object.values(this.actions)) a.setEffectiveWeight(0);
    const still = this.actions.stand || this.actions.idle;
    if (still) still.setEffectiveWeight(1);
    this._mix(dt);
    if (eye) this._lookAt(eye, 0.85);
  }
  // The head turned towards a point, after the mixer: `k` of the way from the clip's pose, at most
  // 40 degrees. Which of the head bone's axes is its face is read off the pose (the one nearest
  // the body's forward), so it holds for both rigs.
  _lookAt(p, k) {
    if (this._head === undefined) { this._head = null; this.model.traverse((o) => { if (!this._head && o.isBone && /^head$|head$/i.test(o.name) && !/end|top/i.test(o.name)) this._head = o; }); }
    const hd = this._head;
    if (!hd) return;
    this.model.updateMatrixWorld(true);
    const wq = hd.getWorldQuaternion(new THREE.Quaternion()), wp = hd.getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, -Math.cos(this.heading));
    let face = null, best = -2;
    for (const ax of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const v = new THREE.Vector3(...ax).applyQuaternion(wq), d = v.dot(fwd);
      if (d > best) { best = d; face = v; }
    }
    const to = new THREE.Vector3(p.x - wp.x, p.y - wp.y, p.z - wp.z).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(face, to);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
    const t = ang > 1e-4 ? Math.min(k, (40 * DEG) / ang) : 0;
    turn.slerpQuaternions(new THREE.Quaternion(), turn.clone(), t);
    const pq = hd.parent.getWorldQuaternion(new THREE.Quaternion());
    hd.quaternion.copy(pq.invert().multiply(turn.multiply(wq)));
  }

  // The side quests' clips (assets/anims/side_<girl15|boy15>.glb: bow, curtsy, carry; docs/sidouppdrag.md)
  // into her mixer, once.
  addClips(clips) {
    for (const clip of clips || []) {
      if (this.actions[clip.name]) continue;
      this.clips[clip.name] = clip;
      const a = this.mixer.clipAction(clip);
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.actions[clip.name] = a;
    }
  }

  // A scene that is not play (the side quests' talk, sido/talk.js): every clip off but the given
  // weights { name: w }, and times { name: s } held where a clip is driven by hand (the bow's depth).
  // Damped toward the weights so a change of pose blends.
  scripted(dt, weights, times = null) {
    this.armed(false);
    if (!this.hasClips) return;
    const W = (this._sw = this._sw || {});
    for (const [n, a] of Object.entries(this.actions)) {
      const w = (W[n] = damp(W[n] || 0, weights[n] || 0, 6, dt));
      a.setEffectiveWeight(w < 0.002 ? 0 : w);
      if (times && times[n] != null) { a.time = times[n]; a.timeScale = 0; } else if (a.timeScale === 0) a.timeScale = 1;
    }
    this._place();
    this._mix(dt);
  }
  // back to play from scripted(): the hand-held clips run again and the damped weights start over
  unscript() { this._sw = null; for (const a of Object.values(this.actions)) if (a.timeScale === 0) a.timeScale = 1; this.armed(true); }

  // (unarmed: an area without weapons, game/area.js heroWeapons. Before 2026-12-01 a minigame's or
  // the story's end put the blaster back in her hand on Skeppsholmen: unscript() armed her again.)
  armed(on) {
    on = !!on && !this.unarmed;
    if (this.pistol && this.pistol.visible !== on) this.pistol.visible = on;
  }

  // The mixer writes a bone only when its blended value changed since the
  // last frame. The layer correction and the aim twist are put on spine_01
  // after the mixer, so with a held pose (pistol_aim_upper at full weight)
  // they piled up frame after frame and folded her sideways. Put back the
  // mixer's own value first, so each correction starts from it.
  _mix(dt) {
    if (this.spine && this._spineMix) this.spine.quaternion.copy(this._spineMix);
    this.mixer.update(dt);
    if (this.spine) (this._spineMix || (this._spineMix = new THREE.Quaternion())).copy(this.spine.quaternion);
  }

  fire(t) {
    this.lastShot = t;
    const a = this.actions.pistol_shoot_upper;
    if (a) { a.reset(); a.timeScale = 1.65; a.play(); }
  }

  damage(n, t) {
    if (this.dead) return false;
    this.health -= n;
    this.lastDamage = t;
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      if (this.actions.death) this.actions.death.reset().play();
      return true;
    }
    this.hitT = 0.5;
    if (this.actions.hit) this.actions.hit.reset().play();
    return false;
  }

  pickup() {
    if (this.actions.pickup) this.actions.pickup.reset().play();
  }

  muzzleWorld(v) {
    if (this.muzzle) return this.muzzle.getWorldPosition(v);
    return v.set(this.pos.x, 1.35, this.pos.z);
  }
}
