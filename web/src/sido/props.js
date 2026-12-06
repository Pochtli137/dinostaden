// What the side quests' people wear (docs/sidouppdrag.md): small meshes made
// here, fitted once to a person in the stand and hung on a bone so they
// follow the body. A prop is a name with options after a colon:
//
//   'apron:#3f7d3a'   the greengrocer's apron (pelvis and chest); a third part scales it: 'cap:#c8342c:1.3'
//   'cap:#2b3a4a'     a flat cap
//   'crown'           the king's crown        'cape:#8c1c24'   the king's mantle with ermine
//   'collar'          a priest's white collar tab
//   'lanyard:#c8342c' a band round the neck with a card (the head teacher)
//   'basket'          a basket in the left hand
//
// Add a prop: a function in MAKERS (person, option) -> { bone, obj } with obj
// built in the person's own frame (y up from the soles, +z ahead, +x her
// left, metres for a grown-up; the person's scale is applied after).

import * as THREE from 'three';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.8, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide, ...(o.extra || {}) });

// a part of a cylinder's side, open at the front: the cape and the apron's curve
function shell(r0, r1, h, a0, a1, segs = 18) {
  const g = new THREE.CylinderGeometry(r0, r1, h, segs, 4, true, a0, a1 - a0);
  return g;
}

const MAKERS = {
  apron(p, color = '#3f7d3a') {
    const g = new THREE.Group();
    const m = mat(color, { side: THREE.DoubleSide, r: 0.9 });
    // the skirt from the waist to the knees, curved round the front
    const skirt = new THREE.Mesh(shell(0.165, 0.2, 0.56, -1.05, 1.05), m);
    skirt.position.set(0, 0.74, 0.0);
    g.add(skirt);
    // the bib over the chest
    const bib = new THREE.Mesh(shell(0.155, 0.165, 0.3, -0.75, 0.75), m);
    bib.position.set(0, 1.16, 0.015);
    g.add(bib);
    // a pocket and the strap round the neck
    const pocket = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), mat(new THREE.Color(color).multiplyScalar(0.75), { side: THREE.DoubleSide }));
    pocket.position.set(0, 0.86, 0.2); g.add(pocket);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.01, 6, 20, Math.PI), m);
    strap.position.set(0, 1.31, 0.05); strap.rotation.x = -0.35; g.add(strap);
    return { bone: 'spine_01', obj: g };
  },
  cap(p, color = '#2b3a4a') {
    const g = new THREE.Group();
    const m = mat(color, { r: 0.95 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.112, 0.06, 20), m);
    top.scale.set(1, 1, 1.12); g.add(top);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16, 1, false, -Math.PI / 2, Math.PI), m);
    brim.position.set(0, -0.02, 0.1); brim.scale.set(1.2, 1, 0.9); g.add(brim);
    g.position.set(0, p.top - 0.03, 0.005);
    return { bone: 'Head', obj: g };
  },
  crown(p) {
    const g = new THREE.Group();
    const gold = mat('#e7b53c', { r: 0.28, m: 1 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.05, 24, 1, true), gold);
    band.material.side = THREE.DoubleSide;
    g.add(band);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 6), gold);
      tip.position.set(Math.sin(a) * 0.098, 0.05, Math.cos(a) * 0.098);
      g.add(tip);
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), mat('#fff6e0', { r: 0.3 }));
      pearl.position.set(Math.sin(a) * 0.098, 0.085, Math.cos(a) * 0.098);
      g.add(pearl);
    }
    // the red velvet cap inside and the stones on the band
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#8c1c24', { r: 0.9 }));
    cap.position.y = 0.0; cap.scale.y = 0.7; g.add(cap);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), mat(i % 2 ? '#1f4fb8' : '#c3192b', { r: 0.2, m: 0.3 }));
      st.position.set(Math.sin(a) * 0.104, 0.0, Math.cos(a) * 0.104); g.add(st);
    }
    g.position.set(0, p.top + 0.005, 0.0);
    return { bone: 'Head', obj: g };
  },
  cape(p, color = '#8c1c24') {
    const g = new THREE.Group();
    const red = mat(color, { side: THREE.DoubleSide, r: 0.85 });
    const white = mat('#f3efe6', { r: 1 });
    // the mantle from the shoulders to just above the ground, open at the front
    const H = 1.32;
    const body = new THREE.Mesh(shell(0.19, 0.38, H, 1.25, Math.PI * 2 - 1.25, 28), red);
    body.position.set(0, 1.42 - H / 2, -0.03);
    g.add(body);
    // ermine: a white collar over the shoulders and a white hem with black tails
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 24), white);
    collar.rotation.x = Math.PI / 2; collar.position.set(0, 1.45, -0.03); collar.scale.set(1.15, 1, 0.85); g.add(collar);
    const hem = new THREE.Mesh(shell(0.382, 0.39, 0.08, 1.25, Math.PI * 2 - 1.25, 28), white);
    hem.position.set(0, 1.42 - H + 0.04, -0.03); g.add(hem);
    const black = mat('#141414', { r: 1 });
    for (let i = 0; i < 14; i++) {
      const a = 1.4 + (i / 13) * (Math.PI * 2 - 2.8);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.012), black);
      t.position.set(Math.sin(a) * 0.395, 1.42 - H + 0.05, Math.cos(a) * 0.395 - 0.03);
      g.add(t);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.025, 0.012), black);
      t.position.set(Math.sin(a) * 0.235, 1.44, Math.cos(a) * 0.2 - 0.02); g.add(t);
    }
    return { bone: 'spine_03', obj: g };
  },
  collar(p) {
    // the band just above the collarbones (p.neck is 6 cm over the neck bone, at the chin on folkets p12),
    // and a black clergy shirt front over the suit's white shirt and tie
    const g = new THREE.Group();
    const black = mat('#1b1b1f', { r: 0.7 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 24), black);
    band.rotation.x = Math.PI / 2; band.position.y = p.neck - 0.08; g.add(band);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.006), mat('#fbfbf8', { r: 0.5 }));
    tab.position.set(0, p.neck - 0.08, 0.074); g.add(tab);
    const front = new THREE.Mesh(shell(0.15, 0.16, 0.22, -0.42, 0.42), mat('#1b1b1f', { r: 0.7, side: THREE.DoubleSide }));
    front.position.set(0, p.neck - 0.21, 0.0); g.add(front);
    g.position.z = 0.01;
    return { bone: 'neck_01', obj: g };
  },
  lanyard(p, color = '#c8342c') {
    const g = new THREE.Group();
    const m = mat(color, { r: 0.8 });
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.007, 6, 24, Math.PI * 1.2), m);
    loop.rotation.set(-1.15, 0, Math.PI * 0.4 - Math.PI / 2 - 0.25); loop.position.set(0, p.neck - 0.08, 0.06);
    g.add(loop);
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.004), mat('#f4f1ea', { r: 0.6 }));
    card.position.set(0, p.neck - 0.24, 0.135); card.rotation.x = -0.12; g.add(card);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.018), m);
    stripe.position.set(0, p.neck - 0.21, 0.138); stripe.rotation.x = -0.12; g.add(stripe);
    return { bone: 'spine_03', obj: g };
  },
  basket(p) {
    const g = new THREE.Group();
    const wick = mat('#a77a43', { r: 1 });
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.12, 14, 1, true), wick);
    b.material.side = THREE.DoubleSide; g.add(b);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 6, 16, Math.PI), wick);
    handle.position.y = 0.06; g.add(handle);
    const hand = p.bonePos('hand_l');
    g.position.set(hand.x + 0.02, hand.y - 0.17, hand.z);
    return { bone: 'hand_l', obj: g };
  },
};

// The person's measures in their own frame (fitted in the stand).
function measures(npc) {
  const M = new THREE.Matrix4().copy(npc.model.matrixWorld).invert();
  const at = (name) => { const b = npc.model.getObjectByName(name); return b ? b.getWorldPosition(new THREE.Vector3()).applyMatrix4(M) : new THREE.Vector3(); };
  const head = at('Head'), neck = at('neck_01');
  return { top: head.y + 0.2, neck: neck.y + 0.06, bonePos: at, M };
}

export function addProps(npc, list) {
  const out = [];
  if (!list || !list.length) return out;
  npc.model.updateMatrixWorld(true);
  const P = measures(npc);
  for (const spec of list) {
    const [name, opt, sc] = String(spec).split(':');
    const make = MAKERS[name];
    if (!make) { console.warn('prop missing: ' + name); continue; }
    const { bone, obj } = make(P, opt || undefined);
    // a third part scales the thing round its own place (a child's bigger head: 'cap:#c8342c:1.3')
    if (sc && +sc > 0) { obj.scale.multiplyScalar(+sc); if (name === 'cap' || name === 'crown') obj.position.y += (+sc - 1) * 0.05; }
    const b = npc.model.getObjectByName(bone);
    if (!b) continue;
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    // obj is in the person's frame (unscaled): put it under the bone, keeping where it is now
    obj.updateMatrix();
    const inModel = obj.matrix.clone();
    const boneInModel = new THREE.Matrix4().copy(P.M).multiply(b.matrixWorld);
    // the person's frame is scaled with the model; the props' measures are a grown-up's
    const s = new THREE.Matrix4().makeScale(1, 1, 1);
    const local = boneInModel.clone().invert().multiply(s).multiply(inModel);
    local.decompose(obj.position, obj.quaternion, obj.scale);
    b.add(obj);
    out.push({ name, obj, dispose() { obj.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); } });
  }
  return out;
}

// a quest's own prop, from its file (sido/quests/*.js): defineProp('chefhat', (p, opt) => ({ bone, obj }))
export function defineProp(name, make) { MAKERS[name] = make; }

export const PROP_NAMES = Object.keys(MAKERS);
