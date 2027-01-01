// The areas of the archipelago (docs/skargarden.md): each is a folder laid
// out like assets/city/ (city.json, nav.png, manifest.json, tiles/, and
// optionally terrain.json, terrain_houses.json, dressing.json, sidewalks.json,
// signs), and they
// all share one frame: metres, x east, z south, origin the centre of
// Stortorget. Gamla stan stays where it is; another area lives in
// assets/regions/<id>/. main.js enterRegion() tears one down and builds the
// next; ferry.js carries her between them.
//
// What an area does is in its data. Without spawn zones or dinosaurs in its
// city.json nothing hunts there, without spawn.people there are no people,
// and the missions run only where `missions` is set below (they are written
// for Gamla stan's streets). `weapons: false`: no pistol (Kim 2026-11-21:
// "framåt vill jag inte ha vapen").

export const REGIONS = {
  gamla_stan: {
    id: 'gamla_stan', name: 'Gamla stan', base: '/assets/city/',
    missions: true, weapons: true,
    dressing: true,   // dressing.json and sidewalks.json lie in the folder (dressing.js); an area without them is not asked
    // terrain_houses.json lies in the folder (tools/terrain/house_levels.py; terrain.js houseFix). An area without the
    // mark is not asked for the file: a file that is not there is a 404 in the console on every load of the area
    // (Skeppsholmen, deploy 14). The mark and the file are checked against each other on disk by OPTIONAL_FILES below
    // (src/tests/smoke.mjs), both ways, so neither can go missing without a judge saying so.
    houseLevels: true,
    // the quay at Djurgårdsfärjan's stop Slussen (OSM node 7161105018 lies
    // 9 m out at (303, 226)): the point on city.json's quay edge nearest
    // (294, 226), the normal out over the water, as missions.js quay() finds it
    pier: { x: 293.9, z: 225.98, nx: 0.983, nz: 0.185 },
  },
  skeppsholmen: {
    id: 'skeppsholmen', name: 'Skeppsholmen', base: '/assets/regions/skeppsholmen/',
    missions: false, weapons: false,
    // the shore at Djurgårdsfärjan's stop Skeppsholmen (OSM node 271325222,
    // (1048, 3)): the nearest point of OSM way 4230931 and its normal
    // (tools/regions/build_testo.py), 3.5 m out from the area's start
    pier: { x: 1048.19, z: 3.03, nx: 0.984, nz: 0.179 },
    // What the backdrop (backdrop.js) leaves out while this area is loaded,
    // since the area's tiles replace it: Skeppsholmen (OSM way 4230931) and
    // Kastellholmen (25025144), 4 m out from the shore, simplified to 1.5 m.
    // An "outline" in the area's city.json (one ring or a list) wins.
    outline: [[[536.4,-200.9],[528.7,-203.4],[519.4,-196.3],[517.5,-190.4],[534.5,-164.4],[545.1,-132.4],[548.2,-101.4],[545.2,-50.5],[557.4,-19.4],[569.1,25.4],[587.1,64.8],[667.8,148.9],[698.6,149.4],[721.5,146.1],[743.3,148.8],[747.6,145.6],[806.4,138.6],[809.8,135.6],[930.7,121.3],[945.6,148.5],[949.7,150.1],[969.9,140.5],[971.0,136.6],[967.4,130.4],[1031.7,73.0],[1045.1,36.1],[1053.7,-5.6],[1027.7,-67.5],[1021.1,-68.2],[1007.4,-92.2],[973.1,-134.6],[774.9,-271.5],[725.2,-314.8],[666.3,-346.4],[661.5,-345.7],[647.2,-353.9],[623.5,-352.6],[569.4,-272.1],[562.8,-248.3],[562.3,-223.6]],[[974.8,143.4],[969.4,141.8],[950.8,156.0],[965.8,185.6],[960.0,212.1],[960.0,235.1],[967.0,282.5],[1000.1,330.2],[1033.5,373.0],[1058.0,386.5],[1114.3,385.1],[1137.2,365.8],[1152.9,342.1],[1161.4,302.3],[1159.2,288.5],[1153.9,279.4],[1152.6,262.6],[1148.6,256.3],[1147.3,247.5],[1141.4,240.9],[1137.7,231.6],[1138.2,226.6],[1131.3,222.9],[1124.2,202.3],[1099.2,180.9],[1087.5,177.8],[1083.9,173.9],[1057.6,175.8],[1050.2,180.8],[997.5,185.5]]],
  },
};

// Djurgårdsfärjan 82, OSM way 33114587 (src_assets/skargarden/osm_skargarden.json,
// Overpass 2026-11-21), in the game frame: 1 319 m from Slussen to Skeppsholmen.
// The inner city's first block, built from data (tools/innerstad/build_block.py, docs/innerstad-bygge.md): Södermalm's
// north edge at Slussen. Its folder lies outside git (public/assets/world is a link into src_assets); nothing leads
// here but ?shortcut=gotgatan and ?shortcut=sodermalm (game/shortcut.js).
REGIONS.block_0_0 = { id: 'block_0_0', name: 'Södermalm', base: '/assets/world/block_0_0/', missions: false, weapons: true, dressing: true, houseLevels: true };

export const FERRY_ROUTE = {
  name: 'Djurgårdsfärjan',
  from: 'gamla_stan', to: 'skeppsholmen',
  path: [[304, 227], [1078, 420], [1166, 397], [1191, 326], [1128, 118], [1048, 3]],
};

export const DEFAULT_REGION = 'gamla_stan';

// The inner city as one world (?varld=1, docs/innerstad-motor.md): every region that has bits, through one window
// that follows her (bitar.js, city.js BitNav). Its folder is a bit set and its index says which regions are in it;
// nothing is listed here. It is not one of REGIONS: no ferry goes there, no missions run, and nothing optional is
// asked for by its folder.
// quiet: the parts of the world where nothing hunts (Kim's standing decision for Skeppsholmen: the director sends no
// hunter there, game/area.js regionDrama)
export const WORLD_REGION = { id: 'innerstaden', name: 'Innerstaden', base: '/assets/world/bitar/innerstaden/', world: true, missions: false, weapons: true, quiet: ['skeppsholmen'] };
const WORLD_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('varld') === '1';
// the area the game starts in
export const startRegion = () => (WORLD_ON ? WORLD_REGION.id : DEFAULT_REGION);

// (the world only behind its switch: a profile's saved area never opens it)
export function regionOf(id) { return (WORLD_ON && id === WORLD_REGION.id ? WORLD_REGION : null) || REGIONS[id] || REGIONS[DEFAULT_REGION]; }
// The area whose folder `base` is, or null (a folder outside the list is asked for nothing optional).
export function regionAt(base) { return base === WORLD_REGION.base ? WORLD_REGION : Object.values(REGIONS).find((r) => r.base === base) || null; }
// The files an area holds only where its mark above says so: mark -> the files in its folder. The game asks for
// them only where the mark is set; the smoke test holds the marks against the folders on disk.
export const OPTIONAL_FILES = {
  dressing: ['dressing.json', 'sidewalks.json'],
  houseLevels: ['terrain_houses.json'],
};
