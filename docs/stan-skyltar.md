# Gatuskyltar i Gamla stan: research och spec (2026-10-29)

Kim 2026-10-29: "vi vill ha HELA gamla stan. Som gamla stan ser ut! Ge oss gatuskyltar." Det här är researchen om hur gatunamnsskyltarna och husnumren i Gamla stan ser ut och sitter, datan för hela ön (`src_assets/skyltar/streets.json`) och specen för skyltbyggaren.

Märkning: **mätt** (min mätning i bild eller data), **källa** (står i en text, med typ), **sett** (jag har tittat på bilden men inte mätt), **räknat**, **extrapolation**, **gissning**.

## Slutsatsen först

- **Skylten** är Stockholms modell från 1940-talet: en vit platta med svart text i Futura Condensed (fet), ett svart vågrätt streck strax under mitten, gatunamnet överst, husnumren på den här kvarterssidan och "kv. <kvarter>" under strecket. Den är 0,22 m hög och cirka 0,60 m bred för "Västerlånggatan".
- **Placeringen:** skylten sitter på fasaden längs gatan den namnger, i husknuten vid varje korsning, 0,1 till 0,6 m från hörnet och med mitten cirka 3,2 m över gatan. Ett hörnhus har en skylt på varje sida av hörnet, och varje kvarterssida har sin egen skylt.
- **Datan för ön:** 104 namngivna gator, gränder, torg, trappor och kajer ur OSM. Det ger 1 025 skyltlägen: 1 006 i husknutar, 14 vid husgenomgångar, 3 på stolpe och 2 äldre blå emaljskyltar. Dessutom finns 635 adressnummer, ett per entré.
- **Läsbarheten** kräver spelskala: i verklig storlek är versalhöjden 4,3 px på 10 m i en 720 px hög bild, och det går inte att läsa. Med plattan 1,6 gånger förstorad blir det 6,9 px (CSS) och 14 px på en Retina-skärm. Placeringen gör resten: tvärgatans skylt sitter på en fasad som vetter mot den som går längs huvudgatan, så den syns rakt framifrån när man närmar sig en korsning.
- **Den större vinsten:** butiksskyltarnas text i tilarna är i dag riktig geometri, 669 000 trianglar (8,6 % av öns 7,7 miljoner, mätt). Om samma glyfatlas som gatuskyltarna används för butiksnamnen blir det cirka 2 trianglar per bokstav.

## 1. Hur skylten ser ut

### Källorna

| Påstående | Källa | Typ |
|---|---|---|
| Vit platta, svart text, gatunamnet överst, ett centrerat vågrätt streck, kvartersbeteckning och husnummer under | [sv.wikipedia.org/wiki/Gatunamn_i_Stockholm](https://sv.wikipedia.org/wiki/Gatunamn_i_Stockholm) och Commons-kategorin [Street signs in Stockholm (standardized model)](https://commons.wikimedia.org/wiki/Category:Street_signs_in_Stockholm_(standardized_model)) | sekundär. Wikipedia har ingen fotnot för detta, och kategoritexten är skriven av Commons-användare |
| Typsnittet är Futura Condensed (Paul Renner 1927), något spärrat | samma Wikipediaartikel, med fotnot till Identifont "Futura PT Condensed Bold" | sekundär, en enda källa |
| Före mitten av 1940-talet: blå emaljerad stålplåt med vit text och vit ram, kvartersnamnet ovanför gatunamnet | samma Wikipediaartikel, utan fotnot | sekundär, en enda källa |
| De första nya skyltarna var emaljerad stålplåt. Senare målad eller folierad aluminium | samma Wikipediaartikel | sekundär, en enda källa |
| Skyltar på stolpe har underkanten minst 2,20 m över gångbana och 2,50 m över cykelbana | Stockholms stad, *Teknisk handbok*, samlingsdokumentet reviderat 2026-10-23, DEF.12, tabell TAB_M029 (`src_assets/skyltar/th/samling.pdf`) | primär. Gäller vägmärken och gatunamnsskyltar på stolpe, inte på fasad |

**Ingen primärkälla hittad** för gatuskyltens mått, typsnitt eller placering på fasad. Jag sökte på Stockholms stads webbplatser (Teknisk handbok del 2, 4, 5 och 7, varumärkesmanualen, start.stockholm). Stadens nyare skyltprogram (Stockholm Type för parker, torg och skolor, Swis 721 Cn för gångvägvisning) gäller inte gatunamnsskyltarna. Måtten nedan är därför mina egna mätningar.

### Uppmätt i bild

**Metriskt i fototexturen:** fototexturen från Västerlånggatan (`src_assets/gamla-stan/phototex/vasterlanggatan/tex/`, 80 px/m, inpassad mot OSM med 0,17 till 0,20 m medianfel, `docs/provfasad-vasterlanggatan.md`) är en rätvinklig bild av fasaden. Där kan skyltarna mätas i meter. Bladet med 10 cm-streck ligger i `scratchpad/utseende/skyltforskaren/sign_crops.png`.

| Vägg | Text (läst) | Bredd × höjd | Underkant | Mitt | Var |
|---|---|---|---|---|---|
| 7 | Västerlånggatan 30- | 0,62 × 0,22 m | 3,09 m | 3,20 m | över en valvport (husgenomgång) |
| 10 | Västerlånggatan | 0,58 × 0,23 m | 3,07 m | 3,19 m | över valvet till gränden |
| 20 | Västerlånggatan 19-41 | 0,63 × 0,23 m | 2,87 m | 2,98 m | i husknuten mot Kåkbrinken |
| 21 | Västerlånggatan | 0,70 × 0,25 m | 3,58 m | 3,70 m | ovanför en butiksskylt, i hörnet |
| 26 | Västerlånggatan 38 | 0,67 × 0,26 m | 2,39 m | 2,52 m | 0,1 till 0,2 m från hörnet mot en gränd |
| 29 | Västerlånggatan 38 | 0,61 × 0,23 m | 3,38 m | 3,49 m | i hörnet |

- **Mått:** median 0,62 × 0,23 m. Utsmetningen i fotot gör de enskilda måtten upp till cirka 0,05 m för stora.
- **Höjd:** mitten ligger på 2,5 till 3,7 m, median 3,2 m. Skylten sitter strax ovanför bottenvåningens dörr- eller fönsteröverstycke, och flyttas upp när en butiksskylt eller markis tar platsen.

**Proportioner i Commons-fotona** (rakt framifrån, `scratchpad/utseende/skyltforskaren/commons_*.jpg`), mätt i radprofiler i Riddargatan (c24) och Skeppargränd (c22) och sett i Köpmantorget, Munkbrogatan, Stora Nygatan, Västerlånggatan och Österlånggatan:

| Del | Andel av plattans höjd H (mätt) |
|---|---|
| Strecket, mitt | 0,50 till 0,53 nerifrån toppen, tjocklek cirka 0,04 H, över hela bredden |
| Gatunamnet, versalhöjd | 0,27 till 0,30 H, vänsterställt, marginal cirka 0,07 H |
| Husnumren | samma höjd som gatunamnets versaler eller något högre, oftast högerställda, ibland vänster |
| "kv. Namn" | versalhöjd cirka 0,13 till 0,15 H, på motsatt sida om numren |
| Bredden | följer gatunamnet. Höjden är fast. Bredd/höjd är 2,2 för Köpmantorget, 2,7 för Västerlånggatan och 3,5 för Lilla Allmänna Gränd |

- **Bokstäverna (sett i närbild, c04):** enkelt a med rund skål, rakt avskuret t och geometriska o. Det stämmer med Futura Condensed Bold.
- **Versaler:** varje ord i flerordsnamn har versal ("Lilla Nygatan", "Stora Hoparegränd"), som i OSM.
- **Plattan:** vit med något grå ton, ofta med svagt vikta kanter och synliga skruvar i strecket. Den har ingen ram.

**Husnumren på skylten** är den här kvarterssidans nummer: "30-26", "4-2", "19-41", "43-45" och "8-2" (sett). Ordningen varierar: i 9 av 16 lästa skyltar står det högre numret först. Stadsdelens namn står inte på skylten.

### Äldre skyltar i Gamla stan

- **Blå emalj:** vit text och vit ram, med kvarteret överst i mindre stil och gatunamnet under.
  - Sett på Svartmangatan, "Kv. Cassiopea / SVARTMANGATAN" (Commons, Holger.Ellgaard 2010, CC BY-SA 3.0).
  - Sett på Packhusgränd och Österlånggatan med den äldre stavningen "Qv: Argus" (Commons 2016, CC0). Där vet jag inte om de sitter kvar på väggen.
  - Fotot från 1950 i hörnet Kåkbrinken och Stora Nygatan (Commons, L. Nenkler, fri från upphovsrätt) visar blå skyltar cirka 1 m ovanför de nya vita på samma hörn.
- **Namn huggna i fasaden:** "KV. PHOEBUS ÖSTERLÅNGGATAN" är huggen i stenen ovanför den vita skylten på Österlånggatan 43-45 (Commons, 2010).
- **Gränder med två namn:** OSM har bara ett fall på ön, Mårten Trotzigs Gränd med `old_name` "Trånga Trappgränden". Jag har inget foto som visar det gamla namnet skyltat. Gissning: det skyltas inte, och därför står `alt_signed: false`.

### Husnumren på husen

Det finns ingen enhetlig husnummerskylt i Gamla stan. Numret står på gatuskylten, och vid porten väljer ägaren själv:

- **Målat på överljuset:** vita eller förgyllda siffror på glaset ovanför dörren.
  - Mätt i fototexturen: Västerlånggatan 36, vita siffror 0,11 m höga med mitten 2,6 m upp (vägg 21).
  - Sett i fototexturen: ett förgyllt nummer på överljuset, cirka 2,55 m upp (vägg 3).
- **Andra former (sett i Commons, Köpmangatan och Slottsbacken 2019):**
  - en hängande skiffergrå skylt med vit antikva på järnarm (Köpmangatan 14)
  - en siffra på lyktglaset (Köpmangatan 5)
  - en smidd järnsiffra på dörren (Köpmangatan 7)
  - en huggen kartusch "No 2" (Slottsbacken 2)
  - ett nummer i slutstenen (Kornhamnstorg 53)

## 2. Placering: räknat i bild på tio platser

Underlag: Mapillarys 360°-bilder, beskurna mot varje husknut ur panoramat närmast korsningen (`tools/skyltar/survey_cross.py`, `survey_corners.py`, `survey_signs.py`). Bladen ligger i `scratchpad/utseende/skyltforskaren/check/`. Till det kommer fototexturen och Commons-foton med känd plats. "Sida" betyder ena sidan av ett hörnhus.

| # | Plats | Underlag | Sidor sedda | Med skylt | Not |
|---|---|---|---|---|---|
| 1 | Västerlånggatan / Kåkbrinken | ainali 2016, graharg 2023, fototexturen | 5 | 5 | Båda sidorna på två hörn. Hörnet vid Kåkbrinken 5 har "Västerlånggatan 36A" och "Kåkbrinken 5" på varsin sida av hörnpilastern |
| 2 | Stora Nygatan / Kåkbrinken | ainali 2016, Commons 2009 och 1950 | 5 | 5 | "Stora Nygatan 24-22" och "Kåkbrinken 16-14" på samma hörn. Skylten sitter i överkant av bottenvåningens puts |
| 3 | Stora Nygatan / Yxsmedsgränd | ainali 2016 | 4 | 4 | "Stora Nygatan 21" strax över dörren, "Yxsmedsgränd 12-8" i husknuten |
| 4 | Västerlånggatan / Järntorget / Mårten Trotzigs Gränd | bruno360 2026 | 3 | 3 | Västerlånggatans skyltar på två hörn mot torget och en vid grändens mynning. Torgets sidor syns inte i bilden |
| 5 | Västerlånggatan, sträckan Gåsgränd till Tyska Brinken | fototexturen (metrisk) | 8 | 8 | De sex i tabellen ovan, plus väggarna 1 och 24. Alla vid ett hörn eller en valvport, ingen mitt på en lång vägg |
| 6 | Österlånggatan / Stora Hoparegränd | Commons 2010 | 3 | 3 | Valvporten har två skyltar för gränden med pil (↘ och ↙, "10-2" och "1-7") och en för Österlånggatan, alla strax ovanför valvets krön |
| 7 | Österlånggatan 43-45 | Commons 2010 | 1 | 1 | Vit skylt under det huggna namnet |
| 8 | Köpmangatan vid nr 26-18 | Commons 2009 | 1 | 1 | Skylten sitter mellan bottenvåningens fönster och lyktan |
| 9 | Prästgatan / Tyska Brinken | bruno360 2026 | 1 | 1 | Skylten sitter i husknuten, cirka 3,3 m (sett) |
| 10 | Gåsgränd / Västerlånggatan | graharg 2023 | 0 | 0 | Trängsel och markiser skymmer, så det går inte att avgöra |

**Summa:** 31 sidor av hörnhus eller valvportar sedda, och alla 31 har en skylt (sett, platserna 1 till 9). Jag har inte hittat någon skylt mitt på en lång fasad. Urvalet är snedvridet: en sida som syns tydligt i bild är oftare en sida med skylt, och jag har inte letat efter tomma hörn. Regeln "båda sidorna av varje hörnhus" är därför en extrapolation från 9 platser.

**Reglerna som byggaren använder:**

| Fall | Regel | Underlag |
|---|---|---|
| Korsning | En skylt på varje kvarterssida, i husknuten vid korsningen, på fasaden längs gatan den namnger. Plattans kant sitter 0,3 m från hörnet och mitten 3,2 m upp | mätt (5 och 6), sett (1 till 4, 9) |
| T-korsning | Samma regel. Huvudgatans skylt sitter på gaveln mot tvärgatan, båda sidor om mynningen | sett (Prästgatan vid Kåkbrinken, stens51 2016) |
| Husgenomgång (valv) | Gränden skyltas på huvudgatans fasad intill öppningen, med en pil mot valvet, mitten 3,2 m. I spelet är genomgången öppen hela vägen upp (`docs/stan-karta.md`), så skylten sitter bredvid öppningen | sett (6), mätt (7 och 10) |
| Torg | Samma vita platta på fasaderna mot torget, i hörnen där gator mynnar | sett (Köpmantorget 1 kv. Perseus) |
| Trappor och trappgränder | Skylten sitter vid mynningen på den första väggen, som vid Mårten Trotzigs Gränd i piloten | sett (pilotens foto, ainali 2016) |
| Kaj eller trappa utan fasad | En skylt på stolpe, underkant 2,20 m (TH DEF.12) | källa (primär) för höjden. Var stolpen står är gissning |
| Lång gata mellan korsningar | Ingen extra skylt | sett: ingen hittad |

## 3. Datan: `src_assets/skyltar/streets.json`

Byggs av `python3 -I tools/skyltar/build_streets.py` på 5 s ur OSM-utdraget (ODbL) och `web/public/assets/city/city.json`. Planbilden ligger i `blender/cache/skyltar_plan.png`: svart är gatuskylt, lila genomgång, grön stolpe och blå emalj. Ramen är stadens: x österut, y uppåt, z söderut, i meter.

| Nyckel | Innehåll |
|---|---|
| `streets` (104) | `name` som i OSM (å ä ö rätt, versal på varje ord), `kind` (gata, gränd, torg, brink, plan, backe, kaj, trappa, gård, terrass, övrigt), `highway`, `osm_ways`, `alt_names`, `alt_signed`, `length_m`, `passage`, `signs`, `house_numbers` |
| `signs` (1 025) | `id`, `type` (`gatunamn`, `passage`, `stolpe` eller `emalj`), `street`, `pos` (plattans mitt på väggytan, y = 3,2), `normal` (ut mot gatan), `tangent` (från hörnet in längs kvarterssidan), `size` [bredd, 0,22] i verklig skala, `wall` (index i `city.json` walls), `house`, `tile`, `numbers` ("24-22", 537 st), `kvarter` (758 st), `arrow` (passage), `crossing` (OSM-nod, namnen, avstånd), `face_len`, `enamel_text` |
| `house_numbers` (635) | `node`, `number`, `street` (addr:street), `wall`, `along` (m från väggens start), `pos` (väggens fot, y = 0), `normal`, `tile`, `snap_m` (median 0,15 m till väggen), `wall_street` (42 sitter på en vägg som hör till en annan gata, oftast hörnhus) |
| `blocks` | kvartersnamnet per kvarter (hål i gångytan), ur OSM `place=city_block` |

**Räknat ur filen:**
- 77 delar har skyltar, flest i `t-2_-1` (71) och `t-1_0` (64).
- 602 unika plattor (gata, nummer och kvarter).
- Skyltbredden i verklig skala är 0,40 till 0,87 m, i snitt 0,59 m.
- 65 tecken behövs: `-.0-9A-PRSTUVY a-pr-z ÆÖ äåö`. Atlasen bör ändå ha hela svenska alfabetet, æ ø é ü, ":", "→" och "←".

**Kontroll mot verkligheten** (beräknad skylt mot läst skylt):

| Plats | Beräknat | Läst | Resultat |
|---|---|---|---|
| s0300 | Kåkbrinken 5, kv. Parcas | Kåkbrinken 5 | stämmer |
| s0268 | Stora Nygatan 24-22 | Stora Nygatan 24-22 | stämmer |
| s0267 | Kåkbrinken 14-16 | Kåkbrinken 16-14 | samma nummer, omvänd ordning |
| s0816 | Yxsmedsgränd 12 | Yxsmedsgränd 12-8 | OSM saknar entrén nr 8 |
| s0379 | Västerlånggatan 43 | Västerlånggatan 19-41 | fel: kvarterssidan delas annorlunda i OSM |

Numren är alltså OSM:s och ungefärliga. I spelet syns felet bara för den som jämför med stan.

**Kända brister i datan (mätt eller sett i planbilden):**
- Väggar som OSM drar tvärs över grändmynningar (`docs/provfasad-vasterlanggatan.md`) kan bära en skylt för huvudgatan där det i verkligheten är en öppning.
- Väggar utan gata (gårdsväggar, brandmurar) får ingen skylt. De syns röda i planen.
- 48 % av skyltarna saknar nummer, eftersom OSM inte har entréer på den kvarterssidan. Plattan ska då ritas utan nummerfält men med samma höjd, eller med bara "kv. Namn".
- Två blå emaljskyltar på Svartmangatan (kv. Cassiopeia i OSM, "Cassiopea" på skylten) står 0,42 m ovanför den vita, som på fotot från 1950. Kv. Argus finns inte i OSM:s kvartersnamn och är därför inte med.

## 4. Butiksskyltar

**Läget (mätt):**
- OSM har 327 namngivna butiker, kaféer, restauranger med mera på ön: 65 restauranger, 39 kaféer, 36 presentbutiker, 29 klädbutiker och 12 snabbmatsställen. Namnen är i median 11 tecken, längst 40.
- Pilotens kod sätter redan en skylt per butik med fasad intill (`blender/pilot_gamla_stan.py` `add_props`): hälften hängande på järnarm och hälften som bräda över skyltfönstret, med guldtext.
- 49 av 112 delar har skyltbrädor (cirka 3 400 trianglar).
- Guldtexten är 669 000 trianglar, alltså text som geometri.

**Förslag:**
1. **Byt texten mot glyfquads ur samma atlas som gatuskyltarna.** Behåll brädorna och armarna i Blender, men exportera texten som data (`shops` i skyltfilen: namn, typ, läge, normal, stil) i stället för som mesh. Det sparar cirka 660 000 trianglar (räknat) och gör namnen skarpa på nära håll.
2. **Stil efter typ, högst fyra stilar** (sett i fototexturen och Mapillary, extrapolerat till typerna):
   - **Restaurang, krog och pub:** hängande skylt på smidd arm, mörk bräda (grön, oxblod eller svart) med guld- eller gräddvit antikva.
   - **Kafé, glass och bageri:** bräda över fönstret eller text på markisens kappa, i ljus färg.
   - **Present, kläder och smycken:** bred bräda över skyltfönstret, vit eller svart, med stora versaler eller grotesk.
   - **Antik, bokhandel och galleri:** smal svart bräda med guldtext, eller text direkt på fasaden.
3. **Budget:** högst en skylt per butik och bara de 327 i OSM, utan påhittade butiker. På gatan syns 2 till 6 samtidigt (gissning, inte räknat). Varje butiksskylt kostar 2 trianglar per tecken plus brädan.

## 5. Läsbarhet i spelet

**Kameran (`main.js`, RE4-läget, läst ur koden):**
- Pivoten 1,40 m och 0,30 m upp ger kameran cirka 1,70 m över marken.
- Bommen är 2,6 m, synfältet 55° vertikalt och kameran lutar 6° nedåt.
- `setPixelRatio` begränsas till 2.

**Pixlar per meter:** på avståndet d är det (H/2) / tan(27,5°) / d, alltså 691/d för en 720 px hög bild och 1 383/d för 1 440 enhetspixlar.

| Platta | Avstånd | 720 px (CSS) | 1 440 px (Retina) |
|---|---|---|---|
| verklig, 0,22 m | 4,1 m (närmast i bild) | platta 101 × 37 px, versal 10,4 px, kv 5,2 px | versal 20,8 px |
| verklig | 10 m | 41 × 15 px, versal **4,3 px**, kv 2,1 px | versal 8,5 px |
| spelskala 1,6, 0,35 m | 6 m | versal 11,4 px | 22,7 px |
| spelskala 1,6 | 10 m | versal **6,9 px**, nummer 6,9 px, kv 3,4 px | versal 13,7 px |
| spelskala 1,6 | 15 m | versal 4,6 px | 9,1 px |

- **Räknat:** en skylt med mitten 3,2 m kommer in i bild först när kameran står 4,1 m från den (4,2 m i spelskala). Står hjälten intill väggen är skylten ovanför bildkanten.
- **Gissning ur allmän kunskap, ingen källa:** ett känt ord går att läsa ner mot 6 till 7 px versalhöjd, och bekvämt från cirka 10 px.
- **Snett från sidan (räknat):** går man mitt i en 6 m bred gata ser man en skylt på sidoväggen 10 m fram med 73° vinkel. Den trycks då ihop till 0,29 av sin bredd och kan inte läsas. Men tvärgatans skylt sitter på en vägg vars normal pekar längs huvudgatan, så den läses rakt framifrån när man närmar sig korsningen. Den egenskapen hos den verkliga regeln ska behållas.

**Förslag:**
- **Spelskala 1,6:** plattan blir 0,35 m hög och cirka 0,96 m bred för Västerlånggatan, med en konstant `SIGN_SCALE` att justera. Mitten flyttas upp till 3,3 m så att plattan inte går ner över dörröverstycken.
- **Texturen:** en SDF-glyfatlas (avståndsfält i 8 bitar, en kanal) med cirka 100 tecken. Cellen är 64 × 96 px och versalhöjden cirka 60 px, i en atlas på 1024 × 1024 (R8, 1 MB, 1,3 MB med mipmaps).
  - Kanten ritas med `smoothstep` på avståndet, och bredden räknas med `fwidth`. Då blir den skarp på nära håll och utan flimmer på långt håll.
  - `generateMipmaps = true`, `LinearMipmapLinearFilter` och `anisotropy = min(16, renderer.capabilities.getMaxAnisotropy())`. Stadens texturer har 8 i dag.
  - Räknat: på 4,2 m med Retina är versalen 31 enhetspixlar mot cirka 60 i atlasen, alltså mipnivå 1. På 10 m är den 13,7 px, alltså mipnivå 2.
- **Plattan och strecket** ritas som quads som samplar en helvit och en helsvart cell i samma atlas. Hela skyltlagret blir då ett mesh, ett material och ett ritanrop per del.
  - Räknat: cirka 1 025 × 27 quads = 55 000 trianglar för ön, och högst cirka 4 000 i en del.

## 6. Spec för skyltbyggaren

**Mål:** gatuskyltar (och helst butiksnamn) på hela ön, läsbara från 10 m vid korsningar, utan ändring i `web/src/` och med `city.json` och `manifest.json` bakåtkompatibla.

**In:**
- `src_assets/skyltar/streets.json` (kör om med `python3 -I tools/skyltar/build_streets.py` om `city.json` byggs om)
- `tools/skyltar/proto_plate.py` (layouten i Python)
- typsnittet `src_assets/skyltar/fonts/Jost.ttf` (OFL)

**Typsnitt:**
- Futura Condensed är kommersiellt (Paratype och andra). Den fria ersättningen är **Jost** (Indestructible Type, OFL 1.1, en Futura-tolkning med enkelt a), i vikt 650 till 700, hoptryckt till 80 % bredd och spärrad +3 %.
- Barlow Condensed och League Gothic är provade och är för groteska.
- Jämförelsen ligger i `scratchpad/utseende/skyltforskaren/proto_plates.png`. Domaren är Commons-fotona bredvid, och ingen av oss.

**Plattan (andelar av H, spelskala 1,6 och H = 0,352 m):**
- Vit (0,93, 0,93, 0,91 linjärt, något grå) med 0,08 H rundade hörn, 0,015 m tjock och 0,02 m ut från väggen.
- Strecket ligger 0,50 till 0,535 H från toppen, svart (0,02), över hela bredden.
- Namnet är vänsterställt med versalhöjd 0,28 H och baslinje 0,42 H från toppen.
- Under strecket står numren högerställda (versalhöjd 0,28 H) och "kv. Namn" vänsterställt (0,15 H).
- Marginalen är 0,16 H, och bredden räknas ur texten (`proto_plate.py`).
- Utan nummer och kvarter: samma platta med bara strecket och tom nederdel, som Lilla Allmänna Gränd i fotot.

**Varianter:**
- `passage`: samma platta med en pil (→ eller ← efter `arrow`) till höger om namnet och utan kvarter.
- `stolpe`: dubbelsidig platta på ett galvaniserat rör (diameter 60 mm, TH DEF.12), underkant 2,2 m och rörets topp 0,1 m över plattan. Vänd den mot gångytans mitt.
- `emalj`: koboltblå (sRGB cirka 30, 55, 140) med vit text, vit ram 0,03 H och fyra skruvhål. Raderna i `enamel_text` står överst (mindre) och under (stort), och plattan sitter ovanför den vita.

**Husnumren:**
- Ett nummer per post i `house_numbers` målas på överljuset ovanför dörren.
- Lägg en mörk rektangel (0,55 × 0,22 m, glasfärg) med vita siffror (versalhöjd 0,12 m i spelskala, Jost Medium utan hoptryckning) centrerad på `pos` längs väggen, med mitten 2,65 m upp och 0,03 m ut.
- Där en dörr i `city.json` interiors ligger inom 1 m används dörrens mitt. Ingen nummerskylt på en vägg som har en gatuskylt inom 0,8 m.

**Ljuset:** skyltarna har ingen ljuskarta. Räkna i Python fram en ljusfaktor per skylt (0,35 i skugga och 1,0 i sol) mot solen i stadens bygge (azimut 238°, 29° höjd, `docs/stan-bygget.md`) med husens fotavtryck och höjder ur `blender/cache/city_plan.json`. Lägg in den som vertexfärg, så att en skylt i en mörk gränd inte lyser vit.

**Ut** (i `web/public/assets/city_next/signs/`, aldrig direkt i `city/`):
- `glyphs.png`: SDF-atlasen, R8 eller gråskala-PNG
- `glyphs.json`: metriken per tecken (advance, bbox, uv) och cellerna för vitt, svart och blått
- `signs.json`: per del en lista med quads, eller hellre skyltarna som data (typ, läge, normal, tangent, storlek, rader, ljus) som byggs till ett mesh per del vid laddningen
- en nyckel i `manifest.json`: `"signs": {"json": "signs/signs.json", "atlas": "signs/glyphs.png", "metrics": "signs/glyphs.json", "scale": 1.6}`. `city.js` läser inte okända nycklar, så formatet är bakåtkompatibelt.

**Spelkoden (integration_notes, rör inte `web/src/` själv):**
- En ny modul `web/src/signs.js` som laddar de tre filerna.
- Den bygger ett `THREE.Mesh` per del med en `ShaderMaterial` (SDF med `smoothstep`, `fwidth`, vertexfärg och dimma som stadens material).
- Den hänger på stadens strömning: när en del laddas läggs dess skyltar in, och när den släpps tas de bort.
- Exakt kod för `main.js` eller `city.js` (en rad i delens laddning) skrivs i integration_notes.

**Domare (utanför oss):**
1. **Mekaniskt test:**
   - varje platta 0,01 till 0,05 m från sin vägg och på gångytans sida (normalen mot `walkable`)
   - inga plattor som överlappar varandra eller en dörr i `interiors`
   - alla tecken finns i atlasen (å ä ö æ)
   - varje gata i `streets` har minst en skylt
   - trianglarna per del under 5 000
2. **Bild mot foto:** spelkameran vid hörnet Västerlånggatan och Kåkbrinken (s0300, s0378 och s0379) och vid Stora Nygatan och Kåkbrinken (s0267 och s0268), bredvid Commons-fotona c11 och c12 och Mapillary-beskärningarna i `check/`. Kim eller en blind betraktare avgör om skylten ser ut som Stockholms.
3. **Läsbarhet mätt i bildruta:** i en headless-bildruta 1280 × 720 vid 10 m rakt framifrån ska versalhöjden vara minst 6 px. Mät stapeln i bilden och räkna inte fram den.

## Licenser

- **OSM-data:** ODbL, redan krediterad.
- **Jost:** SIL Open Font License 1.1 (`src_assets/skyltar/fonts/OFL_Jost.txt`). Används den i spelet ska den in i `web/krediter.html`: "Jost av Owen Earl (indestructible type*), SIL Open Font License 1.1".
- **Mapillary-bilderna och Commons-fotona** är bara jämförelsematerial i `src_assets/` och scratchpad. De följer inte med i spelet.
  - Commons: CC BY-SA 3.0 och 4.0, CC0 och fri från upphovsrätt. Upphovsperson och licens per bild står i `src_assets/skyltar/commons/meta.json`.
  - Mapillary: CC BY-SA 4.0. Användarna är ainali, graharg, bruno360, stens51, quickness805, andreas_p, traveller, haxpett och agatefilm.
- **Stockholms stads Teknisk handbok:** citerad som källa, inte kopierad in i spelet.

## Kör om

```
python3 -I tools/skyltar/build_streets.py          # streets.json och planbilden (5 s)
python3 -I tools/skyltar/survey.py                  # Mapillary-bilder vid tolv korsningar (laddar ner)
python3 -I tools/skyltar/survey_signs.py --max-dl 90  # beskärning mot varje beräknad skylt
python3 -I tools/skyltar/survey_corners.py --fetch  # en vy per husknut
python3 -I tools/skyltar/survey_cross.py            # panoramat i korsningen mot varje hörn
python3 -I tools/skyltar/proto_plate.py <ut.png>    # prototypplattor bredvid foto
```

Allt som laddas ner hamnar i `src_assets/skyltar/` (gitignorerat), med en katalog per källa.

## Öppet

- Ingen primärkälla för skyltens mått eller placering på fasad. Trafikkontoret eller stadsbyggnadskontoret är de som kan svara.
- Platserna 9 och 10 är svagt underlag. Torgens egna sidor och korsningar med kaj och Skeppsbron har jag inte sett. Ingen bild fanns inom 8 m av Österlånggatan vid Stora Hoparegränd, Svartmangatan vid Tyska Brinken eller Trångsund vid Storkyrkobrinken.
- Numrens ordning på skylten följer inte någon regel jag har kunnat se.
- Mapillarys GPS ligger 1 till 3 m fel för de flesta bilder utanför Västerlånggatan, så en del beskärningar pekar fel. Platsen räknades bara där skylten kunde läsas.
