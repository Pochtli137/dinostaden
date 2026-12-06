# Provsträckan: nivån ur Blender till Three.js (2026-10-29)

Jämförelsebladet: `blender/cache/slice_level_compare.png`. Det visar Cycles-bilderna från pilotposen bredvid Three.js-bilderna från samma pose.

Skärmdumparna från Three.js (1280x720) ligger i `blender/cache/`:
- `slice_level_puts.png`
- `slice_level_foto.png` (mulet ljus)
- `slice_level_foto_sol.png`
- `slice_level_lightmap.png` (grå material, bara ljuskartan)
- `slice_level_lightmap_foto.png`

## Vad som byggdes

`blender/level_slice.py` importerar piloten och låter den bygga husen två gånger. Pilotens fil är oförändrad, eftersom krokarna sätts från mitt skript.

1. **Två byggen:** först med pilotens procedurella bottenvåningar ("puts"), sedan med fotofasaderna ("foto"). Husen i nivåfilens `buildings` byggs, 84 stycken. 14 av dem bär en fotovägg och finns i båda varianterna. Allt annat är gemensamt.
2. **Material:** pilotens procedurella noder blir textur gånger vertexfärg.
   - Husets färg, list, dörr, ram, skylt, markis och tak ligger som vertexfärg (COLOR_0).
   - Putsens, stenens och dörrens detalj ligger i gråskaletexturer i `level/tex/`, gjorda med pilotens egen formel (`maprange(lum)`), lagrade delat med sitt maxvärde. Manifestets `albedo_scale` (1,38, 1,4 och 1,3) lägger tillbaka faktorn via ljuskartans intensitet.
   - Fotofasaderna har fotot som `map` och som `emissiveMap` med faktorn 0,55 (pilotens `PHOTO_EMIT`). Alfa används som `MASK`, så putsen syns där ingen kamera såg väggen.
3. **Marken:** ny beläggning från Poly Haven (CC0). Västerlånggatan har `rock_tile_floor`, ljusa och oregelbundna stenhällar (1,96 m per ruta). Gränderna och Prästgatan har gatsten, `cobblestone_floor_08`. Marken går 0,4 m in under väggarna, så att portar och skyltfönster har golv.
4. **Ljuskartor:** Cycles DIFFUSE (direkt plus indirekt, utan färg), OIDN, sparade som EXR i halv precision (DWAA) och lagda på TEXCOORD_1. Jag bakar tre ljussättningar:
   - **sol + puts:** pilotens sol (azimut 238°, höjd 29°, styrka 4,2) och himmel.
   - **sol + foto:** samma sol.
   - **mulet + foto:** ingen sol och en jämn himmel (0,80, 0,82, 0,86), styrka 1.

   Varje fasad visas i sitt eget ljus: putsen i sol och fotot i mulet ljus, som är standard för fotovarianten. Marken bakas per variant, eftersom markiserna bara finns i puts.
5. **Nivåer för ljuskartan, efter vad spelkameran kan se:**

| Nivå | Vad | Ljuskarta |
|---|---|---|
| lo | Ytor under 5 m som vetter mot gatan och ligger inom 10 m från spelytan | 20 till 23 px/m (mätt i UV) |
| mid | Samma inom 40 m, delar över 0,3 m² | 6 px/m |
| hi | Allt över 5 m, ytor bakom husen och småsaker längre bort | Ingen ljuskarta, realtidsljus |

   Kamerans överkant ligger vågrätt på 4,5 m, så hi-nivån kommer aldrig i bild. Där tog jag också bort fönsterspröjsarna under 0,03 m², som var 60 % av alla trianglar.
6. **Kvarter:** husen slås ihop per kvarter (fotavtryck som rör varandra) och variant. En nod kan ha flera material. Noder med extras `{"variant": "puts"|"foto"}` visas bara i sin variant.

## Mätt

| | puts | foto |
|---|---|---|
| Trianglar (Blender, alla noder i varianten) | 818 514 | 784 340 |
| Primitiver = drawcalls om allt syns (räknat) | 236 | 259 |
| Drawcalls från pilotposen, `renderer.info` (mätt) | 201 | 224 |
| Trianglar från pilotposen, `renderer.info` (mätt) | 805 827 | 771 653 |
| Texturer, RGBA8 med mipmaps (räknat) | 18,2 MB | 37,2 MB |
| Ljuskartor, RGBA16F (räknat, per ljussättning) | 104,9 MB (sol) | 83,0 MB (sol eller mulet) |
| Texturminne totalt (räknat) | 123 MB | 120 MB |

Budgeten var 1,5 miljoner trianglar, 400 drawcalls och 400 MB, och båda varianterna ligger under alla tre.

Filerna (mätt):
- `vasterlanggatan.glb`: 54 MB, utan normaler (GLTFLoader sätter `flatShading`, alla ytor är plana)
- 51 EXR-filer: 32 MB
- `tex/`: 0,9 MB
- `phototex/`: 0,8 MB

Hela bygget tar 126 s på M3 Max, varav 109 s är bakning med 384 sampel (mätt).

Ljuskartorna läses rätt: vyn med bara ljuskarta har inget lapptäcke, och skuggbandet tvärs gatan ligger på samma ställe som i Cycles-bilden. Raderna vänds efter inläsning (`flipRows`, som i impossible-mission-fps), och intensiteten är π gånger `albedo_scale`. Domaren är bilden `slice_level_lightmap.png` mot `pilot_vasterlanggatan_blender.png`.

## Skillnader mot Cycles-bilderna

Domaren är jämförelsebladet. Jag har tittat på det.

- **Husfärgerna:** de är andra än i piloten. Piloten slumpar kulörer i den ordning husen byggs, och nivån bygger ett annat urval (84 hus ur nivåfilen mot pilotens cirkel på 75 m). Av samma skäl är "Money Change" en skylttavla och inte en hängskylt.
- **Skyltfönstren:** i Cycles lyser de varmt och fläckigt, i Three.js platt persikofärgat. Fläckarna (brus gånger höjd) är inte översatta, bara medelvärdet som emissive.
- **Fönsterglaset:** i Cycles speglar det motstående fasad. I Three.js är det mörkt, med en svag himmelsreflex (envMap bara på glas, intensitet 0,05 på testsidan). Spelet behöver en envMap eller en reflektionsprob för att komma närmare.
- **Putsen:** den är jämnare. Pilotens smuts nedtill (`hag`), storskaliga brus och strimmor ingår inte i texturen.
- **Gatans slut:** Cycles ser längre, eftersom piloten bygger 75 m runt hjälten. Three.js tonar ut i dimman från 30 till 75 m. Det är dimman som döljer nivåns kant. Vid nordänden av Västerlånggatan syns kanten som ljust dis. Det har jag sett i skärmdumpar från tre av spelytans ändar, tagna med `pose=` på testsidan och inte sparade.
- **Marken:** den är ny i båda varianterna, med stenhällar i stället för pilotens jämna granithällar. I mulet ljus blir den brunare och mörkare än facit, som är ljust grå.
- **Hjälten:** saknas på testsidan.
- **Prästgatan norr om spelytan:** blir mycket mörk i sol. Gatan är 2,5 m bred och solen står lågt. Det har jag inte kontrollerat mot något foto.

## Manifestet (`web/public/assets/level/manifest.json`)

- **Varianter:** trianglar, drawcalls och texturminne per variant, samt vilka ljussättningar varje variant har. Standard är `sol` för puts och `mulet` för foto.
- **Ljuskartor:** en post per mesh, ljussättning och variant (eller `null` = båda). Posten anger fil och storlek, och reglerna för inläsning står i klartext: kanal 1, linjär färgrymd, radvändning och intensitet `Math.PI * albedo_scale[material.name]`. Mätvärden per karta ligger under `stats` och planen per mesh (px/m, fyllnad) under `plan`.
- **Sol i Three.js-ramen:** `direction_to_sun` [-0,742, 0,485, 0,464], färg (1, 0,86, 0,70) och intensitet 4,2. Blenders solstyrka i W/m² motsvarar Three.js intensitet med fysiska ljus. Det är räknat och inte provat på figurerna.
- **Himlen:**
  - Zenit- och horisontfärg samt himlens bidrag till markens irradians, mätt ur en 64x32-panorama av Blenders himmel: 4,53 i sol och 2,60 i mulet. Det mulna värdet stämmer med π · 0,828, vilket kontrollerar mätningen.
  - `figures.hemisphere_ground` för mulet ljus är gissat.
- **Exponering:** 0,9 steg i sol, samma som piloten. Mulet ljus har 1,5 steg, räknat så att markens median blir lika ljus som i sol.
- **Dimman:** linjär, 30 till 75 m. Färgen i sol är himlens horisont i HDR-värden.
- **Krediter:**
  - Mapillary, CC BY-SA 4.0: bruno360 2026 och graharg 2023.
  - OpenStreetMap, ODbL.
  - Poly Haven, CC0, med upphovspersonerna.

## Öppet

- **Mid-nivån:** har bara 6 px/m, och småsaker 10 till 40 m bort saknar ljuskarta. De får realtidsljus i spelet, alltså utan skuggor. Jag har inte provat hur det ser ut i spelet.
- **GLB-storleken (54 MB):** meshopt-komprimering (gltfpack) skulle minska den, men då behöver spelkoden `MeshoptDecoder`. Inte gjort.
- **Ljuskartorna** är i halv precision med 8 byte/px. RGBM i PNG skulle halvera minnet. Inte gjort.
- **Grändmynningarna 20, 22 och 26** är byggda stängda, som kartdelen sa. Fotot ligger cirka 6 m fel, så där målas gränder på väggarna (från kartdelens rapport, syns också i fotovarianten).
- **Höjder:** saknas, och Kåkbrinken är plan.
- **Hi-nivån** har realtidsljus. Testsidan visar den med en enkel färgfaktor, och spelet bör lysa den med solen och himlen i manifestet.

## Kör om

Servern körs från projektroten och har `web/` som rot:

```
python3 -I blender/level_slice.py fetch                            # texturerna, en gång
/opt/homebrew/bin/blender -b -P blender/level_slice.py --          # bygg, baka, exportera (~2 min)
/opt/homebrew/bin/blender -b -P blender/level_slice.py -- --export-only   # bara exporten ur blender/cache/level_slice.blend
python3 -m http.server 5191 --bind 127.0.0.1 --directory web
python3 -I blender/level_slice.py shots puts,foto,lm,fotosol,lmfoto
```

Flaggor: `--samples` (384), `--density` (20 px/m), `--no-bake` och `--no-mulet`.

Testsidan är `http://127.0.0.1:5191/tests/level.html?variant=puts|foto&lighting=sol|mulet&view=lm&pose=x,z,kurs`.
