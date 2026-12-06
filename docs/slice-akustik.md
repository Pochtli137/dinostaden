# Provsträckan: akustik och ljudmotor

Del: akustik och ljudmotor i workflowen för provsträckan, 2026-10-28/29.

## Vad som finns

| Fil | Vad |
|---|---|
| `web/src/audio/engine.js` | `AudioEngine` enligt kontraktets API. Beror inte på three. |
| `web/src/audio/geometry.js` | Fasaderna i planet, strålar, skymning, kantböjning och bildkällor av första och andra ordningen |
| `web/src/audio/reverb.js` | Eyring per gatusektion och impulssvaren för zonerna gränd, gata och öppen plats, som räknas fram vid start |
| `web/src/audio/music.js` | Musikspelaren: `stems` tonas efter hotnivån och byter på taktslag, `sequence` lämnas till `sequencer.js` genom dynamisk import |
| `web/tests/acoustics.html` | Domaren: renderar en puls med OfflineAudioContext på fyra platser ur nivåfilen och mäter |
| `web/src/audio/run_acoustics_test.cjs` | Kör sidan headless och skriver resultatet och lyssningsfilerna. Ligger här eftersom `web/tests/` bara fick ha `acoustics.html`. |
| `web/public/assets/audio/demo/` | `acoustics_result.json` och `eko_<plats>_torr.wav` / `eko_<plats>_vat.wav` för Västerlånggatan, Kåkbrinken och korsningen Prästgatan/Kåkbrinken |

Kör om mätningen, ungefär 7 sekunder:

```
python3 -m http.server 5181 --bind 127.0.0.1 --directory web
node web/src/audio/run_acoustics_test.cjs 5181
```

Lyssningsfilerna är 7 s långa och spelas upp på samma plats, torrt och med akustik. Först kommer ett skott, sedan en salva om fyra skott och sex joggsteg. Därefter ropar en raptor 18 m längre fram längs gatan och en T-rex vrålar 35 m bakom. Ljuden är ljudeffektsdelens riktiga filer.

## Modellen

En gata i Gamla stan är en kanjon med två parallella hårda fasader, hård mark och öppen himmel. Motorn delar ljudet i fyra delar.

1. **Direktljudet.** HRTF-panorering (`PannerNode`, `HRTF`) och egen avståndsdämpning, `1,5/max(d, 1,5)`, med propagationsfördröjningen `d/c`. Luftabsorptionen är ett lågpass vars brytfrekvens är den frekvens där vägen förlorat 3 dB enligt ISO 9613-1 (20 °C, 70 % RF; 8 kHz 76,6 dB/km, 4 kHz 22,9 dB/km). Tabellvärdena är återgivna ur minnet och inte kontrollerade i sessionen. Står ett hus mellan källa och lyssnare söker motorn den kortaste vägen runt ett hörn i fasadlistan. Dämpningen räknas med Maekawas närmeformel `10·log10(3 + 20N)`, där N = 2δ/λ vid 500 Hz, och ljudet kommer från hörnets riktning. Lågpasset `2500/(1 + 2δ)` Hz är **gissat**.
2. **Tidiga reflexer (bildkällemetoden, Allen och Berkley 1979).** Varje engångsljud får bildkällor av första och andra ordningen mot fasaderna inom 50 m. Varje bildkälla prövas för giltighet (reflexpunkten ligger på segmentet och på rätt sida) och skymning (varje ben prövas mot alla andra fasader). Motorn behåller de 14 starkaste. Var och en blir en fast fördröjd kopia med avståndsdämpning och `R = √((1−α)(1−s))` per studs, där α = 0,05 och s = 0,3 är **gissade** (puts på sten med fönster och portar). Varje kopia får luftabsorption, en mörkning på 0,8 av brytfrekvensen per studs (**gissat**) och stereopanorering efter ankomstriktningen. Fasaderna är lodräta plan, så en spegling i planet är exakt för dem. Marken är inte modellerad som egen bildkälla, eftersom den reflexen nästan sammanfaller med direktljudet i tid.
3. **Fladdereko.** En återkopplad fördröjning med perioden 2w/c, där w mäts vid lyssnaren som den kortaste summan av två motsatta strålträffar av 72. Bildkällorna ger ordning 1 och 2, så slingan matas med ordning 3 och 4 ur gitterbilden för två parallella plan: avstånden 2w+2a, 2w+2b och 4w (två vägar), där a och b är avstånden till fasaderna. Därefter upprepas mönstret med perioden 2w/c. I slingan sitter två allpass (1,7 och 4,3 kHz, Q 0,5) som sprider transienten och ett lågpass vid 5,5 kHz. Fördröjningen kortas med filtrens grupplöptid (0,47 ms vid 1 kHz, räknat), så att perioden blir 2w/c. Återkopplingen är `R² · 0,8`, där 0,8 är spridningsförhållandet r/(r+2w) vid r = 8w. Fladdret slås av när fasaderna inte är parallella (|cos| < 0,6) eller w > 16 m. Det är starkast för källor nära lyssnaren, till exempel egna steg och skott. Källor längre bort når gittret `√(d² + (2w)²) − 2w` senare.
4. **Sen efterklang.** Tre impulssvar räknas fram vid start, för w = 3 m (gränd), 5,3 m (gata) och 25 m (öppen plats). Varje svar är brus i tre band med egen avklingning, förfördröjt med en medelfri väglängd 4V/S och normerat till energin 1. Efterklangstiden kommer ur Eyring per meter gata. Volymen är w·H och ytorna är fasaderna 2H, marken w och himlen w, där himlen har absorptionen 1. Nivån kommer ur diffus teori, efterklang/direkt vid 1 m = 16π/R. R är rumskonstanten för 30 m gata, och de 30 metrarna är **gissade**. Svaren tonas över efter lyssnarens bredd (log-skala), och nivån faller med 1/(1 + d/40) längs gatan (**gissat**, efter Kangs resultat att efterklangsnivån avtar längs långa rum).

Takfotshöjden H = 14 m är **räknad**: medianen av de 84 husen i nivåfilen ur OSM (`height` minus taket för 23 hus, `building:levels` för 41), med samma regel som `blender/pilot_gamla_stan.py`. Absorptionstalen per band är **gissade**: fasad 0,03/0,05/0,08, granithällar 0,01/0,02/0,03.

Varför Eyring med himlen som absorbent, och inte ett "rum": Kang (2000) jämförde gatukanjoner med diffust och geometriskt reflekterande ytor och fann att diffusa ytor ger kortare efterklang än geometriska (sekundärkälla, sammanfattning, inte läst i fulltext). Diffus teori med öppen topp hör till samma familj av modeller. Picaut m.fl. (2005) mätte impulssvar i de första 50 m av rue Kervégan i Nantes. Jag har inte deras siffror och kan därför inte kalibrera mot dem.

Ambiensen går bara genom zonens efterklang, och musiken är torr. `setAcoustics(false)` stänger av reflexerna, fladdret och efterklangen och lämnar direktljudet med HRTF, avstånd, luft och skymning.

**Spelmotorerna gör likadant i stort.** Wwise Reflect räknar tidiga reflexer ur geometrin och lägger en sen efterklang per rum, och Steam Audio gör samma uppdelning. Det är allmän kunskap, inte kontrollerat i sessionen. Fladderslingan är mitt tillägg, eftersom gränderna i Gamla stan har parallella fasader och bildkällor av andra ordningen inte når fladdret.

## Mätningarna

Domaren är `web/tests/acoustics.html`, körd headless i Chrome (Playwright, `channel: 'chrome'`). Pulsen är ett 1,5 ms Hann-fönstrat bredbandsklick 0,4 m framför och 0,3 m under lyssnaren, alltså hjältens pistol. Allt nedan är **mätt** i renderat ljud, 48 kHz, om inget annat står.

Platserna:
- **Västerlånggatan:** mitthörnet på kartans mittlinje (hörn 47), 1,0 m mot ena fasaden, eftersom hjälten sällan går mitt i gatan.
- **Västerlånggatan, mitten:** samma hörn men exakt mitt i gatan.
- **Kåkbrinken:** mitthörnet, 0,5 m från mitten.
- **Korsningen Prästgatan/Kåkbrinken vid runstenen:** Prästgatans hörn närmast Kåkbrinkens övre ände.
- **Den öppnaste punkten:** sökt över hela gångytan, med minst 10 m till de osynliga väggarna eftersom fasadlistan tar slut där. Den hamnade på Västerlånggatan i (−73,85, 17,23), och 86 % av strålarna träffar en fasad inom 15 m. **Provsträckan har ingen öppen plats.** Zonen öppen plats används därför aldrig här.

### 1. Fladderperioden mot 2w/c

w kommer ur kartdelens egna bredder (`streets[].widths`), som är mätta oberoende av motorns strålar. Perioden mäts ur autokorrelationen av energienveloppen (1 ms fönster) från 4 till 400 ms efter direktljudet, i en rendering utan sen efterklang. Med efterklangen kvar står topparna också i `acfPeaksWithLateReverb`.

| Plats | w (karta) | 2w/c | Topp vid 2w/c, fel | Toppens styrka mot starkaste | Starkaste toppen | Gitterbildens tre toppar → uppmätt |
|---|---|---|---|---|---|---|
| Västerlånggatan, 1 m från mitten | 5,32 m | 31,02 ms | 30,94 ms, −0,3 % | 0,46 | 21,27 ms (2a/c) | 11,65 / 21,33 / 31,02 → 11,63 / 21,27 / 30,94 |
| Västerlånggatan, mitten | 5,32 m | 31,02 ms | 30,96 ms, −0,2 % | 0,87 | 15,46 ms (w/c) | 15,52 / 31,02 / 46,54 → 15,46 / 30,96 / 46,46 |
| Kåkbrinken, 0,5 m från mitten | 3,16 m | 18,43 ms | 18,29 ms, −0,7 % | 0,46 | 12,02 ms | 5,85 / 12,13 / 18,44 → 5,90 / 12,02 / 18,29 |
| Öppnaste punkten (Västerlånggatan) | 5,14 m | 29,97 ms | 29,98 ms, 0,0 % | 0,58 | 16,33 ms | 15,00 / 29,98 / 44,96 → 16,33 / 29,98 / 46,35 |
| Korsningen vid runstenen | 3,82 m* | 22,27 ms | ingen topp | – | 7,75 ms | ingen av tre |

\* Kartan mäter inte bredden i mynningar, så värdet är från närmaste mätta hörn på Prästgatan, 1,0 m bort. Motorn mäter 5,35 m och ser att fasaderna inte är parallella, så fladdret är avslaget (`flutterAmount` 0). Korsningen är ingen kanjon, och där finns bara bildkällor och efterklang.

**Utfall mot domaren:** Kriteriet i uppdraget var att den starkaste toppen ska ligga inom 10 % av 2w/c, och det klarar ingen av de fem platserna. Ljudet är inte fel, utan kriteriet förutsätter ett enda pulståg. Står lyssnaren och källan tillsammans a och b från fasaderna (w = a + b), kommer bildkällorna på 2a, 2b, 2w, 2w+2a, 2w+2b, 4w och så vidare. Det är tre sammanflätade tåg med perioden 2w/c, och autokorrelationen får toppar också vid 2a/c, 2b/c och deras skillnad. Mitt i gatan blir avståndet mellan ankomsterna w/c. Gitterkolumnen är samma mätning gjord på den ideala gitterbilden med kartans bredd, utan motorn. Där är den starkaste toppen inte heller 2w/c på någon plats. På de fyra platserna i en gata finns gitterbildens tre starkaste toppar i det renderade ljudet, alla inom 10 % (största avvikelsen 8,9 %, 15,00 mot 16,33 ms). Toppen vid 2w/c finns på alla fyra, med 0,0 till 0,7 % fel.

Kriterierna "topp vid 2w/c" och "gitterbildens toppar" lade jag till efter första körningen. Det ursprungliga kriteriet står kvar i JSON-filen som `pass` (false på alla fem).

Två fel i motorn hittade mätningen, och båda är rättade:
- **HRTF-panoreraren fördröjer direktljudet.** I testsidan var fördröjningen 13,17 ms. Reflexerna kom därför före direktljudet. Nu mäter motorn panorerarens fördröjning en gång vid start, med ett impulssvar i en OfflineAudioContext, och fördröjer reflexerna, fladdret och efterklangen lika mycket.
- **Fladdret matades efter propagationsfördröjningen.** Därför blev perioden 1,4 ms för lång, 32,4 mot 31,0 ms.

### 2. De första reflexernas ankomsttider

Facit är en egen sökning i testsidan och inte motorns speglingar. Den följer varje fasad i steg om 1 cm och letar efter punkter där vägen källa–vägg–lyssnare har lokalt minimum (Fermats princip). Varje ben prövas mot alla väggar. Det uppmätta är lokala maxima i energienveloppen i den våta renderingen.

| Plats | Reflexer i facit | Hittade inom ±0,5 ms | Fel |
|---|---|---|---|
| Västerlånggatan, 1 m från mitten | 2 (9,75 och 21,37 ms efter direktljudet) | 2 | −0,07 och −0,08 ms |
| Västerlånggatan, mitten | 2 | 2 | −0,07 och −0,08 ms |
| Kåkbrinken | 3 (den tredje är 22,6 m bort, 66 ms) | 3 | −0,04 till −0,09 ms |
| Korsningen | 1 | 1 | −0,08 ms |
| Öppnaste punkten | 2 | 2 | −0,08 ms |

Felet −0,07 ms är detsamma överallt och kommer troligen av att envelopptoppen hamnar en bit före pulsens mitt (**gissat**). Motorns andra ordningens reflexer har ingen oberoende facit här.

### 3. Efterklangstiden per zon

Schroeders bakåtintegrering av hela den våta renderingen (bredband), från direktljudet:

| Plats | Zon | EDT | T20 | T30 | Eyring, låg/mellan/hög |
|---|---|---|---|---|---|
| Västerlånggatan | gata | 1,69 s | 1,71 s | 1,73 s | 1,75 / 1,53 / 1,18 s |
| Kåkbrinken | gränd | 1,56 s | 1,53 s | 1,57 s | 1,64 / 1,38 / 1,03 s |
| Korsningen | gata | 1,75 s | 1,72 s | 1,73 s | 1,75 / 1,53 / 1,18 s |

T20 ligger 11 till 12 % över Eyrings mellanband och nära lågbandet. Det stämmer med att bredbandsenergin i bruset domineras av basen. Domaren visar bara att impulssvaren klingar av som modellen säger. Om 1,4 till 1,7 s är rätt för en gata i Gamla stan avgör den inte. Det är en modell (diffus teori, **extrapolation**) som ingen mätning i en riktig gata bekräftar här.

### Nivåer och prestanda

- **Lyssningsfilerna (mätt):** toppen är −2,5 till −2,7 dBFS torrt och −0,4 till −1,4 dBFS vått. RMS är 1,2 till 4,2 dB högre vått än torrt, alltså lägger efterklangen och ekot till märkbar energi. Motorn har −3 dB marginal (`MASTER` 0,7) före en mjuk limiter.
- **Realtid, mätt i headless Chrome:** laddningen av alla ljudeffekter tar 331 ms. 60 anrop till `update()` tar 0,1 till 1 ms, 20 skott med bildkällesökning 9,8 ms (0,5 ms per skott) och ett vrål 40 m bort 0,4 ms.
- **Kontrakt, mätt i samma körning:**
  - `play()` före `unlock()` ger null.
  - Rösterna stannar på 32 efter 60 steg i rad.
  - `raptor_call` två gånger direkt efter varandra blockeras av `min_interval_ms`.
  - `missing` är tom.
  - Musiken startar på `start` med standardvalet (dovregubben, sequence), och `nextMusic()` byter till hybrid (stems). Vid hot 0,6 är lagren lugn 1, hot 1 och jakt 0,13.
  - `hero_died` stoppar musiken med stingern, och `retry` startar den igen från hotnivå 0.
  - Kåkbrinken ger zonen gränd, 3,15 m och 18,4 ms.

## Avvikelser och sådant spelkoden behöver veta

- `load(level, opts)` tar ett andra, frivilligt argument: `{ sfx: true | false | [namn], music: false }`. Testerna använder det.
- `new AudioEngine({ base, context })`: `context` sprutar in en (Offline)AudioContext.
- Extra metoder utöver kontraktet:
  - `registerBuffer(name, buffer)`, som registrerar ett ljud utan fil (för tester)
  - `events()`, som ger ljudmotorns händelser sedan förra anropet och som `window.__game.events()` kan slå ihop med spelets
- `audio.event('start')` startar `amb_day` som loop och musiken. Anropar spelkoden också `loop('amb_day')`, får den tillbaka samma handtag och ingen dubblett.
- Lyssnaren: ett `y` under 0,5 m tolkas som marknivå, och örat läggs 1,5 m upp.
- Positionella loopar, till exempel `star_chime`, får direktljud, skymning och efterklang men inga bildkällor. Det kräver kontinuerligt modulerade fördröjningar.
- `AudioContext` skapas i `load()` för att kunna avkoda och står pausad tills `unlock()`. Inget spelas före `unlock()`.
- Gatans efterklang ligger alltid över allt positionellt ljud, och den är tydlig. Är den för stark för Kim vid lyssning (E), är `L_EFF` i `reverb.js` reglaget: 30 m ger nivån, och dubbelt så långt ger −3 dB.

## Overifierat

- **Panorerarens fördröjning skiljer mellan sidor.** I testsidan var den 13,17 ms, och samma värde mättes oberoende på direktljudet. I en ny sida var den 6,35 ms vid 48 kHz och 6,83 ms vid 44,1 kHz. Motorn mäter den där den kör och kompenserar för just det. Om en offline-mätning ger samma fördröjning som realtidsgrafen har jag inte mätt. Det kräver en inspelning av realtidsutgången. Safari och Firefox är inte provade.
- **iOS** är inte provat på en riktig iPhone, och inte heller hur FLAC-lagren avkodas där.
- Hur ekot låter avgör Kim med E i spelet och i `eko_*_vat.wav` mot `eko_*_torr.wav`. Siffrorna ovan säger att tiderna stämmer med geometrin, inte att det låter som sten.
- Nära de osynliga väggarna tar fasadlistan slut, så ljud där läcker ut åt sidan mer än i verkligheten.
- Kåkbrinken stiger, men kartan är plan.

## Källor

- J. B. Allen och D. A. Berkley, "Image method for efficiently simulating small-room acoustics", JASA 65 (1979). Primär. Citeras ur allmän kunskap och är inte uppslagen i sessionen.
- J. Kang, "Sound propagation in street canyons: comparison between diffusely and geometrically reflecting boundaries" (2000). Primär, men bara sammanfattningen är läst, via [sonicfield-biblioteket](https://labs.sonicfield.org/library/sound-propagation-in-street-canyons-comparison-between-diffusely-and-geometrical) och IOA-versionen [Sound fields in urban streets with diffusely reflecting boundaries](https://www.ioa.org.uk/system/files/proceedings/j_kang_sound_fields_in_urban_streets_with_diffusely_reflecting_boundaries.pdf). Tidskriften är inte bekräftad i sökresultatet.
- J. Picaut, T. Le Pollès, P. L'Hermite och V. Gary, "Experimental study of sound propagation in a street", Applied Acoustics 66 (2005) 149–173. Bara sammanfattningen är läst ([bibsonomy](https://bibsonomy.org/bibtex/2a2cfd3ffacbe702ad58637a65562dd86/muhe), [ASA](https://acoustics.org/pressroom/httpdocs/149th/picaut.htm)).
- ISO 9613-1, luftabsorption. Tabellvärdena är återgivna ur minnet.
- Z. Maekawa, "Noise reduction by screens", Applied Acoustics 1 (1968). Närmeformeln är återgiven ur minnet.
- Wwise Reflect och Steam Audio: allmän kunskap om deras uppdelning, inte kontrollerad i sessionen.
- Husens höjder: OSM (ODbL) via `src_assets/gamla-stan/osm_stadsholmen_buildings.geojson`.
