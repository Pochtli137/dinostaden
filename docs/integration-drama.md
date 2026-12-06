# Ihopkopplingen av studs, uppdrag och regissör (2026-10-29 kväll)

Det här är den samlade och slutliga integrationen från workflowen `wf_a4843faa-b72` (studs, uppdrag med fyrar, regissören och inbrotten), efter domarnas 17 fynd och rättningen. Den ersätter integrationsavsnitten i `docs/uppdrag-bygge.md` (avsnitt 7) och `docs/regi.md` (Ihopkopplingen), som nu pekar hit. Allt är skrivet mot `main.js` som det ser ut i `ce2b3d4`. Ihopkopplaren i workflowen `wf_45dbeba4-b40` (staden, RE4-kameran och gömma sig) flyttar raderna dit de hamnar i den nya `main.js`.

Inget här är committat. Inga filer som ägs av den andra workflowen är ändrade (`main.js`, `hero.js`, `level.js`, `dinos.js`, `people.js`, `hide.js`, `nav.js`, `sound.js`, `index.html` och `src/tests/`).

## Filerna som är klara och bara ska med

| Fil | Vad |
|---|---|
| `web/src/missions.js` | De nio uppdragen och körningen |
| `web/src/beacons.js` | Fyrarna, pappret på vinden (`trail`) och ljudladdaren `loadMissionSfx` |
| `web/src/dusk.js` | Kvällen och strömavbrottet |
| `web/src/guide.js` | **Ny.** Vägen till målet över hela ön (pappret på vinden följer den) |
| `web/src/follow.js` | **Ny.** Följet (`crowd.scripted`, `escort`, `stay`, `board`, `place`) ovanpå `people.js` utan att ändra den |
| `web/src/director.js` | Regissören (Left 4 Dead:s faser) |
| `web/src/breakin.js` | Inbrotten, `extendDino`, `BreakFx` och **nya** `resetBreaks` |
| `web/public/assets/audio/sfx/manifest_uppdrag.json`, `mission_*.wav` (17 filer) | Uppdragens ljud (12 namn) |
| `web/public/assets/audio/sfx/manifest_drama.json`, `drama_*.wav` (7 filer) | Regissörens ljud (3 namn) |
| `docs/studs-fix.patch` | Studsrättningen (byggskripten, `hero.js` och `people.js`) |
| `web/tests/uppdrag.html`, `uppdrag.mjs`, `uppdrag-rig.js`, `regi.html`, `regi.mjs` | Testsidorna och domarna |
| `tools/drama/`, `tools/audio/sfx/mission_sfx.py` | Simuleringen och ljudbygget |

Ljuddubbletten är vald: spelet spelar `drama_door_smash` och `drama_facade_crumble`. Uppdragens `door_smash` och `facade_crumble` är borttagna ur `manifest_uppdrag.json`, filerna är raderade och `mission_sfx.py` bygger dem inte längre.

## Ordningen i ett svep

1. Studsen: kör stegen under **Studsen** nedan (patch, sed, tre byggskript).
2. `people.js`: ta bort skottet som larmorsak (nedan).
3. `main.js`: allt under **main.js**, i den ordning det står.
4. `index.html` och `style.css`: målraden.
5. `ihop.mjs`: kontrollerna längst ner.
6. Kör `npm run smoke`, `npm run ihop`, `node tests/uppdrag.mjs` med `DIRECTOR=real` och `node tests/regi.mjs`.

## Studsen (byggskripten, `hero.js`, `people.js`)

Från `~/Projects/dinostaden`:

```
git apply --exclude=web/src/hero.js docs/studs-fix.patch
sed -i '' 's/      jog: dir \* clamp(s \/ this.sp.jog, 0.55, 1.2),/      jog: dir * clamp(s \/ this.sp.jog, 0.55, 1.6),   \/\/ reshaped run clips play at about 1.27 (docs\/studs.md)/; s/      sprint: dir \* clamp(s \/ this.sp.sprint, 0.6, 1.1),/      sprint: dir * clamp(s \/ this.sp.sprint, 0.6, 1.4),/' web/src/hero.js
python3 tools/anims/build_clips.py
python3 tools/anims/measure.py
python3 tools/anims/build_people_clips.py
```

- **`hero.js`** (sed-raden ovan): i `_animate` blir taket på timeScale 1,6 för joggen och 1,4 för sprinten.
- **`people.js`** (ur patchen): i `Person.move()` väljer folket på flykt gång eller jogg så här. De går tills farten är förbi vad gångklippet kan visa vid deras storlek, `top = min(2,6, 1,9 × gångens markfart × skala)`, alltså cirka 1,4 m/s för ett barn och 2,0 till 2,6 m/s för en vuxen. När de väl springer bestämmer flykten, och de går bara igen under `min(1,2, top/2)`. Rättat efter domaren, se `docs/studs.md`.
- **Kontroll:** `build_clips.py` skriver `jog reshaped: hips bounce 25.0 -> 9.9 cm`. `speeds.json` har jogg 3,932 m/s med timeScale 1,272.
- `git apply --check --exclude=web/src/hero.js docs/studs-fix.patch` går rent mot arbetsträdet (provat 2026-10-29 kväll).

## people.js

1. **Folket blir inte rädda av skott** (Kim 2026-10-29). Ta bort blocket i `Person._sense`:
   ```js
       if (!best) for (const s of C.heard) {
         const dd = dist2(this.pos.x, this.pos.z, s.x, s.z);
         if (dd < HEAR_SHOT && dd < bd) { bd = dd; best = { x: s.x, z: s.z }; loud = true; }
       }
   ```
   Ta bort konstanten `HEAR_SHOT` och "a shot within 25 m" i filhuvudet. Mätt i `regi.mjs`: 0 rädda efter 20 skott, mot 11 med `heard.push`.
2. **Studsens hunk** kommer med patchen ovan.
3. **Följet** behöver ingen ändring här. Det ligger i `follow.js` och kopplas på i `main.js` med `extendCrowd(crowd, { hide, log })`.

## dinos.js

Ingen ändring. `extendDino` lindar in `Dino` (`update`, `hear`, `spawn`, `_toward`) och lägger till `summon`, `scare`, `roam`, `drive`, `sightCap`, `makeLeader` och `breach`. Flyttar ägaren in metoderna i `dinos.js` får de interna delarna som `breakin.js` använder inte byta namn: `_sees`, `_toward`, `_move`, `_unstick`, `_anim`, `_place`, `_seedCache`, `headPos`, `actions`, `snd`, `rules`, `kind.front`, `mats`, `mixer`, `search` (`phase`, `since`, `until`, `summon`), `trail`, `lastSeen`, `lastKnown`, `nextCall`, `cooldownUntil`, `flash` och `attackT`.

## sound.js

Ingen ändring. `loadMissionSfx` i `beacons.js` tar nu manifestets namn som tredje argument och lägger krediterna i `sound.sfxCredits`, så båda manifesten laddas från `main.js` (nedan). Provat: `drama_bell` 2, `drama_door_smash` 3 och `drama_facade_crumble` 2 buffertar, 5 krediter.

## index.html

Före `#keys`:
```html
<p id="goal" hidden></p>
```
Det är den enda raden på skärmen som tillkommer: uppdragets mål, högst 42 tecken, i kontrollradens stil utan ruta. Allt annat (vart, hur långt, fara, tid) sägs i världen.

## style.css

Efter `#keys`:
```css
#goal {
  position: fixed; left: 16px; bottom: 38px; margin: 0;
  font-size: 13px; color: rgba(251, 243, 228, 0.78); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  opacity: 0; transition: opacity .4s; pointer-events: none;
}
#goal.on { opacity: 1; }
#goal[hidden] { display: none; }
```

## main.js

### Importer och flaggor
```js
import { Missions } from './missions.js';
import { Beacons, loadMissionSfx } from './beacons.js';
import { Dusk } from './dusk.js';
import { Director } from './director.js';
import { BreakFx, extendDino, resetBreaks } from './breakin.js';
import { extendCrowd } from './follow.js';

const STAD_HELA = params.get('stad') === 'hela';
let director = null, breakFx = null, beacons = null, dusk = null, missions = null;
let MISSIONS_ON = false, MISSION_BOT = false;     // satta i boot(), när det syns om följet finns
const dinoPool = [];
const goalEl = $('goal');
```

### Ljusen för fyrarna
I modulen bredvid `roomLamp`, så att de finns före all kompilering (ljusens antal är en del av programmet):
```js
const beaconLight = new THREE.PointLight(0xff3020, 0, 22, 2);
const beaconSpot = new THREE.SpotLight(0xe8f0ff, 0, 90, 0.35, 0.5, 1.5);
scene.add(beaconLight, beaconSpot, beaconSpot.target);
```

### boot()
Efter nivån, `kinds`, `crowd = new Crowd(...)`, `hide` och `await soundLoad`, före `warmHeroFade()` och `compileAsync`. **Ordningen är viktig:** Dusk skapas före Director (domarnas fynd: annars sa regissören att strömmen gått fast lyktorna lyste).
```js
if (crowd) extendCrowd(crowd, { hide, log });
breakFx = new BreakFx(scene, { shake: (s) => { G.shake = Math.max(G.shake, s); } });
extendDino(Dino, {
  level,
  fx: breakFx,
  onNavChanged: () => { G.fieldT = -99; G.fieldCell = -1; },        // en dörr är vidgad eller lagad: nya avståndsfält
  has: (n) => !!(sound.e && sound.e.buffers && sound.e.buffers[n] && sound.e.buffers[n].length),
  onAttack: () => director && director.note({ type: 'attack' }),
});
breakFx.warm(renderer, camera);
await loadMissionSfx(sound);                                   // uppdragens 12 ljud
await loadMissionSfx(sound, undefined, 'manifest_drama.json'); // regissörens 3 ljud
beacons = new Beacons(scene, sound, { pointLight: beaconLight, spotLight: beaconSpot });
dusk = new Dusk({ renderer, scene, sun, hemi, sky: SKY, fog: scene.fog, level });
director = new Director({
  nav: level.nav, zones: level.data.spawn.dino_zones || level.data.spawn.dinos || [], rng,
  spawn: spawnDino, remove: removeDino, sound, log, level, crowd, dusk,
  fx: (n, o) => breakFx.fx(n, o),
  ring: level.data.city ? undefined : [25, 80],                // provsträckan är 56 × 82 m
});
if (crowd) { const shout = crowd.shout.bind(crowd); crowd.shout = (p, t, s) => { shout(p, t, s); director.note({ type: 'scream', x: p.pos.x, z: p.pos.z }); }; }
// uppdragen bara i staden och bara när följet finns (domarnas fynd: utan följet misslyckades uppdrag 4 alltid och 7 och 9 hängde)
MISSIONS_ON = STAD_HELA && params.get('uppdrag') !== '0' && !!(crowd && crowd.scripted);
MISSION_BOT = MISSIONS_ON && params.get('uppdrag') === 'test';
if (STAD_HELA && params.get('uppdrag') !== '0' && !MISSIONS_ON) console.warn('uppdragen av: crowd.scripted saknas');
if (MISSIONS_ON) missions = new Missions({
  level, scene, sound, beacons, director, crowd, hide, rng, log, dusk,
  spawn: spawnDino,
  teleport: (x, z, hd) => window.__game.teleport(x, z, hd),
  setLine: setGoalLine, onEnd: endByBoat, onFail: missionFailed,
});
beacons.warm(renderer, camera);   // sex program för alla fyrar, pappret inräknat
```

### Poolen
```js
function spawnDino(type, x, z, opts = {}) {
  const k = kinds[type]; if (!k) return null;
  let d = dinoPool.find((o) => o.type === type);
  if (d) dinoPool.splice(dinoPool.indexOf(d), 1); else { d = new Dino(k, rng); scene.add(d.model); }
  d.spawnIndex = undefined;          // en återanvänd kropp är inte längre nivåns djur
  d.removed = false; d.model.visible = true;
  d.spawn(x, z, G.t); d.home = [x, z]; d.arrival = !!opts.arrival; d.spawnedAt = G.t;
  if (opts.leader) d.makeLeader(G.t);
  if (opts.boss) d.boss = true;      // efter spawn: extendDino nollställer boss i spawn()
  dinos.push(d);
  return d;
}
function removeDino(d) { d.removed = true; d.model.visible = false; const i = dinos.indexOf(d); if (i >= 0) dinos.splice(i, 1); dinoPool.push(d); }
```

### Målraden och slutet
```js
let goalTimer = 0;
function setGoalLine(s) {
  clearTimeout(goalTimer);
  goalEl.classList.remove('on');
  if (!s) return;
  goalTimer = setTimeout(() => { goalEl.textContent = s; goalEl.classList.add('on'); }, goalEl.textContent ? 400 : 0);
}
function endByBoat(r) { G.phase = 'won'; G.wonAt = G.t; G.wonByBoat = r; if (document.exitPointerLock) document.exitPointerLock(); }
function missionFailed(r) { G.phase = 'dead'; G.deadAt = G.t; setGoalLine(r.reason); if (document.exitPointerLock) document.exitPointerLock(); }
```

### Stjärnan
I `placeStar()`: stjärnan får aldrig en fyr, så med uppdragen på läggs den inte på ett uppdrags plats:
```js
const MISSION_SPOTS = new Set(['stortorgsbrunnen', 'obelisken', 'storkyrkan', 'sankt-goran', 'tyska-brunnen',
  'storkyrkoskolan-inne', 'marten-trotzigs-grand', 'den-gyldene-freden-inne']);
const spots = (level.data.star_spots || []).filter((s) => !missions || !MISSION_SPOTS.has(s.id));
```
I `update()`, där stjärnan hittas, byt `G.phase = 'won'` mot:
```js
if (missions) { missions.note({ type: 'star', id: G.star.id }); G.pickupUntil = G.t + 1; }
else { G.phase = 'won'; G.wonAt = G.t; if (document.exitPointerLock) document.exitPointerLock(); }
```
och nollställ `G.pickup` när `G.t > G.pickupUntil` om `missions` finns.

Slutskärmen (blocket som visar `#won`):
```js
if (G.wonByBoat) {
  $('won').querySelector('h2').textContent = 'Ni kom undan';
  $('won-where').textContent = G.starFound ? 'Och stjärnan hittade du, vid ' + G.star.name + '.' : 'Stjärnan ligger kvar någonstans i Gamla stan.';
  $('won-hint').textContent = G.starFound && G.star.hint ? G.star.hint + '. Platsen finns på riktigt i Gamla stan.' : '';
} else { /* som i dag */ }
```

### Rundan
```js
// resetRound(keepDead): hjältens start
const s = missions ? missions.checkpoint() : spawn();
// resetRound(keepDead): ersätt raden  for (const d of old) { scene.remove(d.model); d.dispose(); }  med
for (const d of old) {
  if (keepDead) { dinos.push(d); continue; }                     // Försök igen: döda ligger kvar, levande går vidare
  d.removed = true; d.model.visible = false; dinoPool.push(d);   // Spela igen: allt tillbaka till poolen
}

// start(kind), efter resetRound():
director.reset('new'); if (missions) missions.reset();

// retry(), efter resetRound(true) (resetRound bygger om dinos-listan, uppdragets djur läggs till efteråt):
director.reset('retry'); if (missions) missions.retry();

// again(), FÖRE resetRound(): husen hela igen (domarnas fynd: brutna dörrar och fasader låg kvar i nästa runda)
resetBreaks(level, { nav: level.nav, fx: breakFx, dinos, onNavChanged: () => { G.fieldT = -99; G.fieldCell = -1; } });
// again(), efter resetRound():
director.reset('new'); if (missions) missions.reset();
G.wonByBoat = null; $('won').querySelector('h2').textContent = 'Stjärnan!';
```
`missions.reset()` ställer nu själv henne på uppdrag 1:s kontrollpunkt (via `teleport`), så ordningen mot `resetRound()` spelar ingen roll längre. Förut började Spela igen vid Tullgränd. `resetBreaks` anropas inte i `retry()`: inom en runda förblir husen brutna, som de döda förblir döda.

### Händelser
```js
// shoot(): ta bort raden  heard.push({ x: hero.pos.x, z: hero.pos.z, t: G.t });  och lägg till
director.note({ type: 'shot' });
if (missions) missions.note({ type: 'shot', x: hero.pos.x, z: hero.pos.z });
// i shoot() där killed är sant:
if (killed) {
  director.note({ type: 'kill', dino: tgt, d: dist2(tgt.pos.x, tgt.pos.z, hero.pos.x, hero.pos.z) });
  if (missions) missions.note({ type: 'kill', dino: tgt });
}

// damageHero(n, dino), först:
if (MISSION_BOT) return;
director.note({ type: 'hurt', amount: n });
// och när hon dör (if (died) { ... }):
if (missions) missions.note({ type: 'hero_died' });

// där hide.inside eller level.inside byter värde:
director.note(inside ? { type: 'inside', id: inside.id } : { type: 'outside' });

// log(e): uppdrag 2 vill veta när T. rex ger upp
if (e.name === 'dino_gave_up' && missions) missions.note({ type: 'dino_gave_up', id: e.id });

// hjältens update-ctx:
pickup: G.pickup || (missions && missions.heroPose === 'pickup'),

// worldSounds(): ta bort blocket med G.nextBell (Storkyrkans klocka på timer). Klockorna är regissörens signal nu.
```
Ett `summon` som tar slut loggas nu som `dino_summon_end`, inte `dino_gave_up`, så uppdrag 2:s göm-steg räknar bara en jakt som gett upp.

Dinosauriernas ctx i `update()` ska ha med `hide` (göm-ägarens) så att `breakin.js` ser gömningen: `const ctx = { nav: level.nav, hero, sound, t: G.t, fields: G.fields, dinos, hide, ... }`.

### Synen (regissören släpper inga djur i bild)
```js
const _vf = new THREE.Frustum(), _vm = new THREE.Matrix4(), _vs = new THREE.Sphere();
function updateView() { camera.updateMatrixWorld(); _vf.setFromProjectionMatrix(_vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
function inView(x, z, r = 1.5) { _vs.center.set(x, 1.5, z); _vs.radius = r; return _vf.intersectsSphere(_vs) && level.nav.los(camera.position.x, camera.position.z, x, z); }
const view = { get x() { return camera.position.x; }, get z() { return camera.position.z; }, sees: inView };
```

### update(dt)
Flytta `sound.setThreat(G.threat);` från där hotet räknas till efter regissören. Efter `updateCamera(dt)` (`indoorLight` har då körts) och `crowd.update(...)`:
```js
updateView();
director.update(dt, { t: G.t, hero, dinos, view, playing });
if (missions) {
  const mctx = { t: G.t, hero, dinos, input };
  if (MISSION_BOT) missions.bot(dt, mctx, botHooks); else missions.update(dt, mctx);
}
breakFx.update(dt, level);
beacons.update(dt, { t: G.t, camera, hero });
dusk.update(dt);
G.threat = Math.max(G.threat, director.musicFloor());
sound.setThreat(G.threat);
goalEl.hidden = !(G.phase === 'play' || (G.phase === 'dead' && missions && missions.failed && missions.failReason !== 'hero_died'));
```

### Boten (`?stad=hela&uppdrag=test`)
```js
const botHooks = {
  teleport: (x, z, hd) => window.__game.teleport(x, z, hd),
  kill: (d) => { while (!d.dead) d.hit(G.t, sound); missions.note({ type: 'kill', dino: d }); },
  calm: (d) => { d.state = 'wander'; d.search = null; d.lastSeen = -99; if (d.summon && d.home) d.summon(G.t, d.home[0], d.home[1]); },
  placePerson: (p, x, z) => { if (Math.hypot(p.pos.x - x, p.pos.z - z) > 1.5 && p.place) p.place(x, z, 0); },
};
```
`window.__game.teleport` ska i staden också flytta navfönstret: `level.setFocus(x, z); level.nav.recentre(x, z, true);`.

### window.__game
```js
director: () => director.state(),
debugFill: (type, n, ring) => director.debugFill(type, n, ring).map((d) => d.id),
breach: (id, itId) => { const d = dinos.find((o) => o.id === id), it = level.interiors.find((q) => q.id === itId); return !!(d && it && d.breach(it, G.t)); },
onScreen: (id) => { /* samma prov som dinoOnScreen i web/tests/regi.html */ },
missions: () => (missions ? missions.state() : null),
mission: (i) => { missions.start(i, 'jump'); return missions.state(); },
beacons: () => beacons.state(),
dusk: () => dusk.state(),
setDusk: (k, s = 0) => dusk.set(k, s),
followers: () => (crowd && crowd.followers ? crowd.followers.map((p) => ({ name: p.name, state: p.state, x: p.pos.x, z: p.pos.z })) : []),
```

## level.js (valfritt, inte gjort)

Triceratopsen klipper genom fasaden bredvid dörren, och dörrkarmen och dörrbladen står kvar när den rammat (domarnas fynd, mindre). Det går inte att rätta utan `level.js`: dörrbladen tas bara bort av klippshadern (`uDoor`, `uDoorN`) för huset hon står i. Rättningen vore att `level.js` håller en lista över brutna dörrar (`it._broken`) och alltid klipper deras dörrkolumn, 2,6 m bred. `breakin.js` sätter `it._broken` och `resetBreaks` nollställer den.

## ihop.mjs

Med `?stad=hela` om inget annat sägs.

**Uppdragen**
1. `?stad=hela&uppdrag=test` når slutskärmen "Ni kom undan" utan konsolfel, och `__game.missions().times` har alla nio id.
2. `#goal` visar raden under spel och är dold på titeln. Inget annat element har tillkommit i HUD:en.
3. Försök igen i ett uppdrag ställer henne på `missions.checkpoint()`, och de döda ligger kvar.
4. Försök igen i uppdrag 5: `missions.persist.leader` finns kvar i `dinos`, lever och har `leader` satt. Samma med bossen i uppdrag 7 (`missions.boss`).
5. Efter vinsten och Spela igen står hjälten inom 1 m från uppdrag 1:s kontrollpunkt.
6. Stjärnan avslutar inte rundan med uppdragen på, och slutskärmen nämner den.
7. `renderer.info.programs.length` ökar inte när fyrarna läggs ut via `__game.mission(i)`, i = 0 till 8.
8. `?uppdrag=0` ger spelet som i dag, med stjärnan som mål. Utan `crowd.scripted` är uppdragen av, och spelet är som i dag.
9. `dusk().k` följer uppdragets värde, och `dusk().out` sätts i uppdrag 8 med riktiga `main.js`.
10. Följet utan teleport: hoppa till uppdrag 4, 7 och 9, låt hjälten gå till målet (styrd längs kortaste vägen, 4 m/s) och skjuta det som jagar inom 20 m. Inget `placePerson`. Uppdragen ska klaras. Uppställningen finns i `follow_walk.mjs` (se Verifierat).

**Regissören**
11. Med `?seed=2` och odödlig hjälte i 180 s: minst 6 ankomster i `__game.director().arrivals` med `t <= 180`.
12. Ingen ankomst syns i bild medan `G.t - spawnedAt < 1` (`__game.onScreen(id)`).
13. `maxNear <= cap.near` (18) hela körningen.
14. Döda id förblir döda efter Försök igen.
15. 20 skott mitt bland folket utan dinosaurie inom 40 m ger ingen ökning av `flee`, `startle`, `cower` eller `hide`.
16. Sol Art: en triceratops 9 m ut som jagar hjälten är inne inom 15 s. En T. rex med hjälten 2,6 m in har `br.headIn > 1,5` och `br.bodyIn <= 0,65` och står aldrig i ett rum. Uppställningen finns i `web/tests/regi.mjs` (`partBreakin`).
17. Spela igen efter ett inbrott: `level.interiors` har ingen `_broken` eller `_navPatched`, och bit 8 finns inte kvar på de celler inbrottet lade till (varken i fönstret eller i `nav.full`).

**Studsen**
18. Hjälten springer rakt 3 s i 5 m/s: höftens gupp under 12 cm (förut 25).

## Vad som är provat och vad som inte är det

Se avsnittet om rättaren i `docs/uppdrag-bygge.md`, `docs/regi.md` och `docs/studs.md`. Kort:
- **Provat i testsidorna** (headless Chrome, M3 Max): `uppdrag.mjs` 20 av 20 både med ersättarna och med den riktiga regissören, `breakin.js` och `follow.js`. `regi.mjs` 16 av 16 på provsträckan och 4 av 4 i staden. Domarnas egna prober är körda om, se respektive dokument.
- **Inte provat:** ingenting här är kopplat till `main.js`. Ingen människa har spelat. Toppen i staden kom i 3 av 5 frön med en skjutbot som träffar på 22 m. Svävfasen i springklippet är kvar (se `docs/studs.md`).
