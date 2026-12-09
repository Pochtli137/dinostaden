# Skeppsholmen och Kastellholmen: området, gården och djuren (2026-11-21)

Backlogpunkt 13, och förberedelsen till 14. Planen står i `docs/skargarden.md`, och Gamla stans bygge i
`docs/stan-bygget.md` och `docs/stan-stromning.md`.

Märkning: **mätt** (min körning), **räknat**, **sett** (jag har tittat på bilden), **påhittat** (Kims gård och det OSM
inte säger), **inte provat**.

## Vad som är byggt

`web/public/assets/regions/skeppsholmen/` i samma format som `web/public/assets/city/`: `city.json`, `nav.png`,
`manifest.json`, `tiles/` (meshopt), `lm/` (ljuskartor i WebP), `silhouette.glb`, `terrain.json` och `terrain.bin`,
plus `tex/` (Gamla stans delade texturer och öns mark). Samma koordinatram som Gamla stan (origo Stortorget, x öster,
z söder). Ön ligger mellan x 521 och 1157, z −350 och 383.

- **Ön är den riktiga.** Strandlinjen är OSM:s kustlinjer (väg 4230931 Skeppsholmen, 25025144 Kastellholmen), med
  Kastellholmsbrons däck (1234982011), bryggorna, Östra och Norra brobänken och landgången till af Chapman. Skeppsholmsbron
  till Blasieholmen är inte gångbar: området slutar vid kajen.
- **Husen** är OSM:s 67 hus och 90 husdelar, byggda med pilotens byggare som Gamla stan (puts, fönster, valmade tak ur
  `city_roofs.py`, takfärg ur `roof:colour`). Moderna museets pyramidtak och lanternorna blir valmade tak.
- **Landmärken** med landmärkenas kit (`blender/landmarks/kit.py`), i `blender/region_skeppsholmen.py`, byggda hela
  med ljuskarta (inte genom provsträckans nivåer, där allt över 5 m blir utan ljuskarta: kupolen och tornen syns):
  Skeppsholmskyrkan (Eric Ericsonhallen: trumman, kupolen i grön koppar, lanternin och fyra armar, mått ur OSM:s
  husdelar), Kastellet (granitsockel, rött tegel, vita krenelerade krön, höjder ur OSM) och af Chapman (skrovet ur OSM:s
  kontur, 74 m, däcket 3 m över kajen, tre master med rår, bogspröt och stag; riggens mått påhittade efter typen).
- **Marken** per yta, ur OSM: gräs (parker, gräsmattor), grus (gångvägar, stenmjöl, och vid husen och kajerna), asfalt
  med två rader smågatsten i kanterna (vägarna, som på Mapillary-bilderna av Långa raden och vid Tyghuset), sten
  (trappor, torg), plank (bryggor och brobänkar), skogsbotten (skogsdungarna) och jord (åkern). Texturer från Poly Haven
  (CC0). Det som OSM inte säger något om blir gräs, utom inom 3 m från husen, 1,5 m från vägarna och 5 m från kajen,
  där det blir grus.
- **Träd:** 855 stycken. 41 är OSM:s egna; resten är utsatta (påhittade platser): i skogsdungarna var sjätte meter,
  i parkerna var trettonde, och 500 i rader 3,2 m utanför gångvägarna och vägarna, var tionde meter, eftersom
  Mapillary-bilderna av Långa raden, Kastellholmen, kajerna och Holmamiralens torg visar alléer längs nästan varje väg.
  Aldrig på vägar, i hagarna eller på åkern, minst 5 m isär. Lågpolygonkronor med ljuskarta i mellannivån. Stammarna
  är hinder i navet men inga väggar, så att kamerans bom inte fastnar i dem.
- **Väggarna efter OSM:s material:** tegel där `building:material=brick` (Byggnadsdepartementet,
  Skridskopaviljongen), brädor för trä och de bruna envåningslängorna (Uthuslängorna, Kolskjulet) och gården, puts
  annars.
- **Höjdmodellen** ur Lantmäteriet via Mapterhorn (z16, CC0), som i Gamla stan: kyrkkullen och Vattentornet når 17 m
  över de låga kajerna, Kastellholmens krön 17 m.
- **Interiörer:** köket i boningshuset (bakugn, spis, bänkar, det långa bordet med bänkar, hylla med porslin), ladan
  (hö och spiltor längs väggarna, golvet fritt för djuren, dörren 3,2 m bred) och Skeppsholmens Café i Bagarstugan.
  Kaféerna inne i museihallarna (Moderna museet, Östasiatiska museet) är utelämnade: rummet bakom deras dörr blev
  1 100 till 3 300 m².
- **Inga vapen** (`city.json` `weapons: false`) och **inga jagande dinosaurier**: `spawn.dinos` och `spawn.dino_zones` är
  tomma. Brontosaurierna som betar ur träden (2026-12-06, avsnittet nedan) är inte regissörens djur. Navet har ändå bitarna för raptor, triceratops och T. rex, till skymningen.
- **Starten:** `spawn.hero` står 3,5 m in från kajen där Djurgårdsfärjan lägger till (OSM-noden 271325222), vänd mot
  väster in mot gården: (1044,8; 2,0), riktning 280°.

## Mätt

| | Värde |
|---|---|
| Delar | 72 (64 m), alla byggda |
| Blendertid, alla delar efter varandra | 484 s, längst 19 s (`t14_-2`, Tyghuset och Moderna museet) |
| Misslyckade | 4 av cirka 220 körningar kraschade tyst i Blender vid bakningens start (`t9_-4`, `t14_-2`, `t8_-1`, `t9_-1`, olika körningar), alla gick igenom på nästa försök, som `t4_0` i Gamla stan |
| Trianglar | 1,54 miljoner på hela ön |
| GLB efter gltfpack | 28,1 MB |
| Ljuskartor, WebP | 14,2 MB |
| **Ön på disk** | **48 MB, 339 filer** (Gamla stan: 139 MB) |
| `city.json`, `nav.png` | 210 kB, 140 kB (2 556 × 2 943 rutor) |
| Kartbygget | 20 s |

Byggets egna kontroller (`blender/cache/regions/skeppsholmen/checks.json`): starten gångbar, 8 av 8 stjärnplatser
och 3 av 3 rum nås från starten, 40 av 40 människor på hjältens område, 22 av 22 djur på sin bit, varje hage och ladan
nås från gårdsplanen av sitt djurs bit, 10 409 av 10 419 punkter längs OSM:s gångvägar nås (en gångväg missar 10 m).

**Sett:** 15 par foto och spel från samma plats och riktning (`blender/cache/regions/skeppsholmen/bilder/
jamforelse_mapillary.jpg`) och 13 vyer (`bilder/vyer_oversikt.jpg`). Det som stämmer: vägarnas asfalt med smågatsten
i kanterna, alléerna, de gula kasernlängorna, Kastellet rött på kullen, kyrkans gröna kupol. Det som inte stämmer:
husen har Gamla stans pilotfasader (butiksfönster i bottenvåningen, för många fönsteraxlar), Östra kanslihuset är vitt
i OSM men gult på fotot, kyrkans portiker med kolonner saknas, träden är lågpolygon och mindre än fotots, och
Mapillarys GPS och riktning gör att några par inte visar samma sak.

## Gården (påhittad, Kims idé)

På Svensksundsparken (OSM 129148516, 13 300 m²), den öppna gräsmattan mitt på ön mellan Svensksundsvägen och Långa
raden. Parkens gångvägar inne på gården är borttagna; vägarna runt om är kvar. Från färjan går man rakt in på gårdsplanen.

| Del | Var (från öster) | Storlek |
|---|---|---|
| Gårdsplanen, grus | östra änden, närmast färjan | hela parkens bredd, 56 m |
| Boningshuset, falurött med vita knutar, tegeltak, köket som interiör | gårdsplanens norra sida | 14 × 8,5 m, 8,6 m högt |
| Ladan, faluröd, svart plåttak, port 3,2 m mot gårdsplanen, interiör | väster om gårdsplanen | 23 × 12 m, 9,5 m högt |
| Hönshuset och hönsgården | gårdsplanens södra sida | 6 × 4,5 m, gården 18 × 14 m |
| Grisstian | söder om ladan | 25 × 10 m, lera |
| Kohagen (kor och hästar) | väster om ladan | 82 × 35 m, gräs, två grindar |
| Fårhagen | väster om kohagen | 42 × 28 m, gräs |
| Fägatan, grus | längs hagarnas norra sida | 4 till 8 m bred |
| Åkern, plöjd i fåror 0,75 m isär | västra änden | 2 300 m² |
| Vårdträdet | på gårdsplanen | 14 m |

Staketen är gärdesgårdsliknande trästaket med tre slanor, 1,3 m höga. I `city.json` ligger de i `boundary` med namnet
`staket`: kollision men ingen sikt- och kameravägg (`nav.los` och `nav.ray` läser bara `walls`). `main.js` `boomLimit`
kortar ändå bommen vid `boundary`; den som kopplar ihop gården bör hoppa över `staket` där.

**`city.json` `farm`** har det som djuren och minispelen behöver: husen, rummen (`koket`, `ladan`), hagarna med
polygon, mark, djurslag och antal, grindarna (två punkter och bredd var), åkern med fårornas riktning, fägatan,
gårdsplanen, vårdträdet och 22 startplatser för djuren (2 kor, 2 hästar, 6 får, 3 grisar, 8 höns och en hund).

**Navet för djuren:** två nya bitar i `nav.png`, `small` (16, radie 0,4 m: får, gris, hund, höns) och `large`
(32, radie 0,9 m: ko, häst). Spelet läser dem inte än (`web/src/nav.js` `BITS` har de fyra gamla). Mätt i bygget:
alla 22 djur står på sin bit, och varje hage, liksom ladans golv, nås från gårdsplanen genom sin grind av sitt djurs
bit.

## Djuren (punkt 14, Quaternius, CC0)

Alla tre paketen är CC0 enligt quaternius.com. Filerna är Poly Pizzas GLB och ligger i `src_assets/animals/<paket>/`
(gitignorerat). Klippnamnen har jag läst ur filerna själv.

| Djur | Bäst | Klipp |
|---|---|---|
| Ko | Ultimate Animated Animal Pack, `Cow.glb` (1,0 MB, 2 450 tri) | Idle, Idle_2, Idle_Headlow, Walk, Gallop, Gallop_Jump, Eating, Attack_Headbutt, Attack_Kick, Idle_HitReact_Left/Right, Jump_toIdle, Death |
| Häst | Ultimate, `Horse.glb` och `WhiteHorse.glb` | som kon |
| Gris | Cube World Kit, `Pig.glb` (blockig stil) | Idle, Idle_Eating, Walk, Run, Headbutt, Jump_Start, Jump_Loop, Death |
| Får | Cube World Kit, `Sheep.glb` | som grisen |
| Höna | Cube World Kit, `Chicken.glb` och `Chick.glb` | Idle, Idle_Peck, Run, Attack, Death (ingen Walk) |
| Hund | Ultimate `ShibaInu.glb` eller `Husky.glb`, eller Cube `Dog.glb` | Ultimate: Idle, Idle_2, Idle_2_HeadLow, Walk, Gallop, Eating, Attack, HitReact, Death |

Också: tjur, åsna, alpacka, hjort, räv och varg (Ultimate), katt och tvättbjörn (Cube). Farm Animal Pack (2019) har ko
och häst med Idle, Walk, WalkSlow, Run och Death, men dess gris, får, mops och lama har bara Idle och Jump och inga
texturer. **Saknas hos Quaternius:** get, anka, tupp och kalv. **Stilfrågan:** ko och häst finns bara i Ultimate
(lågpolygon, mjuk), gris, får och höns bara i Cube World Kit (blockig); att blanda dem är ett val för den som bygger
djuren. Ultimate-filerna har varje klipp två gånger (med och utan prefixet `AnimalArmature|`); utan prefix är de
fullständiga, och att skala bort dubbletterna halverar troligen filen (inte provat).

## Kedjan

```
python3 -I tools/slice/build_region.py                                   # kartan, gården, marken, träden (20 s)
DINO_REGION=skeppsholmen python3 -I tools/terrain/build_terrain.py       # höjdmodellen
DINO_REGION=skeppsholmen DINO_BLENDER=$PWD/tools/slice/blender_locked.sh python3 -I tools/slice/build_city_tiles.py all
DINO_REGION=skeppsholmen python3 -I tools/slice/build_silhouette.py
python3 -I tools/slice/region_mapillary.py                               # referensbilderna (nyckeln i .env)
```

`DINO_REGION` styr sökvägarna i Gamla stans byggare (`tools/slice/regions.py`): `blender/city_build.py`,
`blender/pilot_gamla_stan.py`, `blender/landmarks/landmarks.py`, `tools/slice/build_city_tiles.py`,
`tools/slice/build_silhouette.py` och `tools/terrain/build_terrain.py`. Utan variabeln bygger de Gamla stan exakt som
förut. `blender/city_build.py` laddar då `blender/region_skeppsholmen.py`, som lägger till marken, träden, staketen,
åkern, landmärkena, brädfodringen och gårdens möbler. `tools/slice/blender_locked.sh` tar Blenderlåset per del.

## Titta

```
cd web && npx vite --config src/tests/vite.test.config.mjs --port 5182 --strictPort
# http://127.0.0.1:5182/tests/region.html?region=skeppsholmen&pose=x,z,riktning&kamera=re4|spel|oga|topp&inside=koket
node tools/slice/region_shots.mjs <shots.json> <katalog>                 # via web/scripts/slot.sh
python3 -I tools/slice/region_compare.py shots <shots.json>              # en bild per Mapillary-plats
python3 -I tools/slice/region_compare.py sheet <katalog> <ut.jpg>        # foto och spel sida vid sida
```

`tests/region.html` skickar city.js förfrågningar om `/assets/city/` till områdets katalog, tills `CityLevel` tar en
bas-URL (den andra agentens `region.js`). Testservern bevakar inte `public/`: starta om den efter ett nytt bygge.
