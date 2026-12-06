# Provfasad: Västerlånggatan med Mapillary-foton som textur (2026-10-28)

Bladet: `blender/cache/phototex_vasterlanggatan_compare.png`. Tre kolumner från spelkameran (7 m bakom, 4,5 m upp, 50° fov): Blender-puts, fototextur och ett riktigt Mapillary-foto som facit. Fotot är taget 2,3 m upp och inte från spelkamerans plats.

## Vad som byggdes

Kedjan ligger i `tools/phototex/` och tar under två minuter efter nedladdningen.

1. **`fetch.py`** hämtar 96 panoramabilder i 360° längs gatan, i en korridor från 15 m bakom till 70 m framför spelkameran (215 MB). Bilderna kommer från tre sekvenser: bruno360 2026 (7680 px bred), graharg 2023 och ainali 2016.
2. **`align.py`** passar in Mapillarys egna 3D-rekonstruktioner (`sfm_cluster`, OpenSfM-format med punktmoln) mot OSM:s husväggar med ICP, en förflyttning, vridning och skala per rekonstruktion.
   - GPS:en låg 0,7 till 2,7 m fel i gatan. Efter inpassningen ligger väggpunkterna med 0,17 till 0,20 m medianavvikelse från OSM:s väggar.
   - En liten rekonstruktion från 2016 kastades, eftersom skalan blev 0,79.
   - Planbilden före och efter ligger i `blender/cache/phototex_vasterlanggatan_align.png`.
   - Bildernas kamerapositioner kopplas till rekonstruktionen via rotationen, som är identisk i API:t och i rekonstruktionen.
   - Gatans lutning följs: kamerahöjden är 1,87 m för 2023 och 2,3 m för 2026.
3. **`bake.py`** projicerar varje gatuvägg som spelkameran ser, från gatan upp till 4,8 m och med 80 px/m, in i alla panoramabilder som ser väggen.
   - Bilder där ett annat hus står i vägen tas bort.
   - Varje texel slås ihop av upp till nio vyer med median och viktat medel. Därför faller de flesta fotgängare bort.
   - En sekvens leder per vägg, den nyaste med täckning, så att butiker från olika år inte blandas. 2026 ledde på alla väggar.
   - Ut: en PNG per vägg och `manifest.json` i `src_assets/gamla-stan/phototex/vasterlanggatan/`, plus översiktsbladet `blender/cache/phototex_vasterlanggatan_sheet.jpg`.
4. **`blender/pilot_gamla_stan.py --phototex`** lägger fotot på bottenvåningen och tar bort det som fotot redan har: den procedurella bottenvåningen, sockeln, lyktorna, skyltarna och markiserna. Resten av huset är som förut.
   - Fotot visas till 55 % som självlysande och resten belyst av Blenders sol, eftersom fotot redan har sitt eget mulna ljus.
   - Det gör sig bäst i skuggan. Det är ett val och går att ändra, se `PHOTO_EMIT` i skriptet.
5. **`compare.py`** gör bladet.

Resultat: 31 väggar, 116 m fasad och 7,9 MB PNG. Renderingen tar 15 s, lika lång tid som utan foto.

## Fel som syns i bilden

- **Saker som sticker ut från väggen smetas ut:** klädställ, upphängda tröjor, vykortsställ, skyltar på arm och markiser. Fotot läggs på väggens plan, och spelkameran tittar från en annan höjd och vinkel än fotot. Det syns tydligast på den närmaste väggen till vänster.
- **OSM drar husväggar tvärs över grändmynningar.** Detektorn flaggar delar av tio väggar, men bara tre har jag kontrollerat.
  - **Kontrollerat:** på väggarna 20, 22 och 26 visar fotona en öppen gränd där OSM har en vägg. Bilden är `blender/cache/phototex_vasterlanggatan_walls_20_22_26.jpg`, från `tools/phototex/check_walls.py 20 22 26`, och visar väggen inritad i originalfotot.
  - **Detektorn:** rekonstruktionen har under 15 punkter per halvmeter på en sådan väggs plan, mot 30 till 400 på en riktig vägg. Där släpps fotot och Blender-putsen ligger kvar.
  - **De korta väggarna in mot gränderna** (5, 25, 28, 30) flaggas också. Där vet jag inte om väggen saknas, eller om kamerorna i huvudgatan bara ser den för snett.
- **Marken** är fortfarande Blenders granithällar. Bredvid fotofasaderna är den nu den svagaste delen av bilden. På facitfotot är beläggningen ljusare och oregelbunden.
- Enstaka människor finns kvar där få vyer täcker väggen.

## Om hela Gamla stan

Detta är räknat och inte provat.

- **Fasadlängd:** Stadsholmen har 17,6 km väggar som inte delas med en granne, enligt OSM. Det är en övre gräns, eftersom gårdsväggar ingår.
- **Texturstorlek:** med 80 px/m och 4,8 m höjd blir det 541 Mpx. Med 40 px/m blir det 135 Mpx. Spelet behöver komprimerade texturer (KTX2) som laddas per kvarter, inte allt på en gång.
- **Täckningen är ojämn:** Västerlånggatan har 77 panoramabilder från 2026, Storkyrkoskolan bara en (se TODO). Där täckningen saknas behövs Blender-puts eller egen fångst.
- **Licens:** texturerna är härledda ur CC BY-SA 4.0. De ska därför krediteras i spelet och delas under samma licens. Det gäller texturerna, inte koden. Krediterna står i `manifest.json`.

## Domaren

Kim väljer från bladet med facitfotot bredvid. Ett skarpare test är att visa de två renderingarna utan etiketter och fråga vilken som ser ut som fotot.

## Kör om

```
python3 -I tools/phototex/fetch.py vasterlanggatan        # 96 bilder, 215 MB, en gång
python3 -I tools/phototex/align.py vasterlanggatan        # ~1 min
python3 -I tools/phototex/bake.py vasterlanggatan         # ~25 s
/opt/homebrew/bin/blender -b -P blender/pilot_gamla_stan.py -- --view vasterlanggatan --phototex
/opt/homebrew/bin/blender -b -P blender/pilot_gamla_stan.py -- --view vasterlanggatan
python3 -I tools/phototex/compare.py vasterlanggatan
```

`fetch.py` hämtar även rekonstruktionerna till `src_assets/gamla-stan/phototex/sfm/`. `check_walls.py <nr>` ritar in väggar i originalfotona.
