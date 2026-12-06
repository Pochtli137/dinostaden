# Dinosaurierna och guldstjärnan (agentrapport 2026-10-28)

## Filer

| Fil | Vad |
|---|---|
| `web/public/assets/raptor.glb` | Raptor, 21 680 trianglar, 2,34 MB |
| `web/public/assets/trex.glb` | T-rex, 24 376 trianglar, 2,88 MB |
| `web/public/assets/trike.glb` | Triceratops, 23 408 trianglar, 2,95 MB |
| `web/public/assets/star.glb` | Guldstjärnan, 2 700 trianglar, 50 kB |
| `blender/dinos.py` | Bygger allt: `blender -b -P blender/dinos.py -- [raptor trex trike star]` (ca 1,5 min per dinosaurie). `--stage geo` ger lerbilder, `--stage analyze` räknar om klippstatistiken på sparad build |
| `blender/preview.py` | Importerar GLB:erna i en tom scen, kontrollerar dem och renderar förhandsbilder: `blender -b -P blender/preview.py -- [namn] [--quick]` |
| `blender/cache/dino_<namn>_stats.json` | Mått, klipp, steglängd (från bygget) |
| `blender/cache/verify_<namn>.json` | Kontroll efter återimport (klippnamn, skinning, trianglar, filstorlek, texturer) |
| `blender/cache/dino_<namn>.blend`, `tex_*.png` | Mellanfiler: färdig scen före export och de bakade texturerna i full upplösning |

Källor: Quaternius via Poly Pizza (CC0), `src_assets/polypizza/*_src.glb`.

## Bästa förhandsbilderna

- `blender/cache/dino_trex_run_side.png`: T-rex i språng bredvid en 1,75 m hög hjältekapsel
- `blender/cache/dino_trex_head.png`: tänder, öga och fjällstruktur på nära håll
- `blender/cache/dino_raptor_idle_side.png`: raptorn bredvid hjältekapseln
- `blender/cache/dino_trike_head.png` och `dino_trike_run_side.png`
- `blender/cache/dino_star_front.png`

Alla vyer per dinosaurie: `dino_<namn>_idle_side`, `_run_side`, `_idle_game` (spelkamera 45° framifrån), `_run_gameback` (spelkamera 45° bakifrån), `_attack`, `_head`, `_walk_walkside`.

## Konventioner för spelet

- glTF med Y upp, meter, ansiktet mot +Z. Origo på marken mitt mellan fötterna i idle. Riggens skala är 1 (skalan är inbakad i benen och i klippens positionsnycklar, kontrollerad: maxfel 0,01 mm mot originalet).
- En mesh, ett material per dinosaurie: baseColor 2048 px (svag AO inbakad), normal map 2048 px (tangentrum, tangenter exporteras), metallicRoughness 1024 px. Allt WebP via `EXT_texture_webp`, som Three.js GLTFLoader klarar utan extra kod. Metallic 0.
- Sex klipp med namnen `idle walk run attack death jump`. Alla 29 ben har nycklar i alla klipp (87 kanaler), så övertoning mellan klipp blir ren.
- Klippen står på stället. Ingen rotrörelse i idle, walk, run, attack och jump (kroppens tyngdpunkt flyttar sig 0,000 m mellan första och sista bilden). Death är inte en loop: kroppen faller över och flyttar sig 0,1 till 0,9 m. Spela den med `LoopOnce` och `clampWhenFinished`.
- idle, walk och run är slutna loopar (sista bilden lika med första).

## Mått (idle, meter)

| | Längd nos till svans | Bredd | Huvudets topp | Ryggen över höften | Mål i uppdraget |
|---|---|---|---|---|---|
| Raptor | 3,75 | 0,78 | 1,50 | 1,14 | 2,4 lång, huvud 1,5 |
| T-rex | 8,96 | 2,36 | 4,44 | 3,63 | 9 lång, höft 3,4, huvud upp till 4,5 |
| Triceratops | 6,49 | 1,78 | 2,53 (kragen 2,63) | 2,37 | 6,5 lång, 2,4 vid höften |
| Stjärnan | 0,45 bred, 0,43 hög, 0,14 tjock | | | | 0,45 och 0,14 |

## Klipp (24 fps)

| | idle | walk | run | attack | death | jump |
|---|---|---|---|---|---|---|
| Raptor | 2,500 s | 1,167 s | 0,542 s | 0,833 s | 1,292 s | 1,125 s |
| T-rex | 2,500 s | 1,375 s | 0,917 s | 1,167 s | 1,583 s | 1,458 s |
| Triceratops | 2,542 s | 2,917 s | 0,792 s | 0,750 s | 1,792 s | 1,667 s |

Steglängd mätt som hur fort den stående foten glider bakåt i det stillastående klippet (det är den hastighet dinosaurien ska flyttas framåt med för att foten ska stå still mot marken):

| | Walk: fart, sträcka per loop | Run: fart, sträcka per loop | Spridning mellan fötterna |
|---|---|---|---|
| Raptor | 1,31 m/s, 1,53 m | 3,62 m/s, 1,96 m | liten (walk 1,30 till 1,32, run 3,55 till 3,70) |
| T-rex | 3,25 m/s, 4,47 m | 7,92 m/s, 7,26 m | liten (walk 3,11 till 3,39, run 7,88 till 7,95) |
| Triceratops | 1,07 m/s, 3,13 m | se nedan | stor |

Triceratopsens run glider i källan: fötterna står still med olika fart (3,0, 4,1, 4,3 och 6,4 m/s). Medel för bakbenen är 5,4 m/s (4,25 m per loop), medel för alla fyra 4,5 m/s (3,5 m per loop). Jag rekommenderar 4,5 m/s. Framfötterna i dess walk landar aldrig riktigt (svävar 2,5 cm och glider), därför bygger walk-värdet på bakfötterna.

Vill spelet springa fortare än klippet: sätt `timeScale = önskad fart / farten ovan` på klippet.

## Vad som gjordes

1. Importen görs med `guess_original_bind_pose=False`, så att vilopositionen blir glTF-filens standardpose. Med standardinställningen hamnar ben som ett klipp inte har nycklar på i fel läge (triceratopsen ligger på sidan).
2. Rotation och skala bakas in i armaturen, positionsnycklarna skalas med, origo flyttas till marken mellan fötterna.
3. Klippfixar i källan: raptorns walk stod still i 30 av 58 bilder (trimmad till 28 bilder). Run-looparna hade ett hopp vid loopskarven (fot 10 cm, löst genom att medelvärdesbilda första och sista nyckeln). Fötter som gick genom marken lyftes: triceratopsens walk upp till 14,8 cm, raptorns walk 4 cm, T-rex attack 3,4 cm.
4. Geometri: svetsning, trianglar till fyrhörningar, Catmull-Clark nivå 2 före armaturmodifieraren så att vikterna interpoleras. Spetsiga hörn (tänder, klor, horn, svansspets) och skarpa kanter fick crease, så de förblir spetsiga. T-rex decimerades från 33 568 till 24 376 trianglar för att hålla taket 25 000.
5. Texturer bakade i Cycles från procedurella shaders på en kopia i idle-posen: fjäll (Voronoi), bukplattor, ljus buk och strupe (från normalens riktning plus konstnärens ljusa ytor i källan), mönster (raptorns tigerränder och röda pannkam, T-rex mörka fläckar, triceratopsens solfjädersmönster på kragen och benfärgad näbb), elfenbensfärgade klor och tänder, mörk mun. Ögonen är målade (gul iris, vertikal springpupill, tung övre ögonlock, mörk ögonbrynskant) med upphöjd kupol i normal map och roughness 0,06 så att de glänser.

## Kontroll (domare utanför bygget)

Varje GLB återimporterades i en tom Blender-scen: sex klipp med rätt namn, en skinnad mesh, 29 ben, riggskala 1, triangelantal och storlek enligt tabellen, tre WebP-texturer, inget svart material (medelvärde i baseColor 0,19 till 0,23). Alla förhandsbilder ovan är renderade från de återimporterade filerna och granskade bild för bild: inga hopfallna leder i run eller attack, tänderna sitter i käken, inga synliga UV-sömmar på huvudena.

Inte gjort: test i Three.js och i webbläsare (uppdraget förbjöd headless-webbläsare). Det är den kontroll som återstår och den enda som visar hur materialen ser ut med spelets ljus, tonemappning och envMap.

## Öppna frågor och kända brister

1. **Raptorns mått går inte ihop.** 2,4 m lång och huvudet på 1,5 m går inte med den här modellen, som har lång svans och lågt huvud. Jag valde huvudhöjden (det är den som syns bredvid hjälten), så raptorn blev 3,75 m lång. För 2,4 m: skala noden 0,64 i spelet, då hamnar huvudet på 0,96 m. Raptorn är 0,78 m bred och ryms i alla gränder.
2. **Ingen mun öppnas.** Ingen av riggarna har käkben. T-rex har munnen modellerad öppen hela tiden, raptorn och triceratopsen har stängd mun utan synliga tänder. Raptorns attack är ett utfall med kroppen.
3. **Triceratopsens run glider** (se ovan). Det går inte att få perfekt stillastående fötter med en enda fart.
4. **Triceratopsens krage** är en liten tunn platta i modellen. Mönstret syns tydligt framifrån och uppifrån men från sidan blir det en smal röd fena, och kragens nedre ände mot kinden har en orange fläck.
5. **Filstorleken** för triceratopsen (2,95 MB) ligger nära taket 3 MB. Normal map är största delen (0,7 till 1,1 MB). Behövs det mer marginal: sänk `export_image_quality` i `export_glb()` eller baka normal map i 1536 px.
6. **Stjärnan** är metall utan textur. Den behöver en envMap i spelet för att se ut som guld. Origo ligger i stjärnans mittpunkt, vilket är 2 cm under boundingboxens mitt (en femuddig stjärna är inte symmetrisk upp och ner).
7. **Gamla stan:** T-rex är 2,36 m bred och 4,44 m hög. I gränder på 2 till 6 m ryms den knappt eller inte alls, så kajerna och torgen är rätt för den. Triceratopsen är 1,78 m bred.
