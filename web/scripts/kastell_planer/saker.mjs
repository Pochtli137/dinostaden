// Kastellholmen's things in code (src/kastellholmen.js) from fixed views, for an agent to look at:
//   URL=http://127.0.0.1:5195 EXTRA='&uppdrag=0' scripts/slot.sh node scripts/gard_bilder.mjs scripts/kastell_planer/saker.mjs
// Pictures: blender/cache/gard/kh_<vy>.png. TAG=fore names them kh_fore_<vy>.png.
const VYER = [
  // name, where she stands [x, z, heading], camera [x, y, z], target [x, y, z]; y is metres over the ground under the point
  ['flagga_nara', [1094, 246, 140], [1086, 12, 240], [1100.2, 27, 255.3]],
  ['flagga_terrass', [1088, 290, 20], [1084, 3, 296], [1101, 18, 258]],
  ['kanoner', [1090, 292, 30], [1094, 4.6, 291], [1104, 3.6, 276]],
  ['vrak_kaj', [966, 226, 270], [966.5, 2.2, 233], [944, -1.2, 226]],
  ['vrak_ovan', [966, 226, 270], [950, 16, 240], [942, -1.3, 226]],
  ['tavla', [1057, 277, 120], [1058.2, 1.6, 278.2], [1061.1, 1.2, 280.1]],
  ['bron', [962, 150, 150], [958, 4, 140], [1000, 6, 230]],
];
export default async ({ g, step, shot, settle, log }) => {
  const tag = process.env.TAG ? process.env.TAG + '_' : '';
  log('kastell', JSON.stringify(await g(() => window.__game.kastell())));
  for (const [name, at, cam, tgt] of VYER) {
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); }, at);
    await step(0.2);
    await settle();
    await g(([c, t]) => { const G = window.__game.ground; window.__game.pinCam([c[0], c[1] + G(c[0], c[2]), c[2]], [t[0], t[1] + G(t[0], t[2]), t[2]]); }, [cam, tgt]);
    await step(1.5);
    await shot(`kh_${tag}${name}`);
    await g(() => window.__game.pinCam(null));
    log(name, 'ok');
  }
};
