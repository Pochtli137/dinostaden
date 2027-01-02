# Regissören och dinosaurierna in i husen (2026-10-29)

Kim 2026-10-29 kväll: "det är för lite drama. och mer dinosar." Tidigare samma dag: "det ska komma fler dinosar hela tiden och dom ska kunna gå in i husen" och "människorna ska inte bli rädda när man skjuter". Designen står i `docs/uppdrag.md` (avsnitt 6, 7, 9, 10.4 och 11). Det här är bygget, mätningarna och ihopkopplingen.

**Kort:** regissören (`web/src/director.js`) är byggd efter Left 4 Dead och går att köra i node. Den skickar in nya dinosaurier hela rundan, utom synhåll från både henne och kameran, och allt tätare. Den följer Booths faser med uppbyggnad, topp, avklingning och vila. Triceratopsen stångar upp butiksdörren och går in. T. rex bryter fasaden och sticker in huvudet, men kroppen står kvar på gatan (`web/src/breakin.js`). Allt är provat i en fristående testsida (`web/tests/regi.html`) och i en simulering. Inget är ihopkopplat med `main.js`: koden för det står sist i dokumentet.

Märkning: **mätt** (min körning, siffran står), **tittat på** (bildrutor jag har sett), **oprovat**.

## Filer

| Fil | Vad |
|---|---|
| `web/src/director.js` | Regissören. Ingen three.js. `DIR` (konstanterna), `Director`, `PLACES`, `summonDino` |
| `web/src/breakin.js` | Inbrotten: `planBreakin`, `standFor`, `patchNavForTrike` (navet i minnet), `BreakFx` (hål, sten, damm), `extendDino(Dino, env)` (det regissören och uppdragen anropar på en dinosaurie) och `lodFrame` (billigare djur långt bort, prövat, se Kostnaden) |
| `web/tests/regi.html` | Testsidan: nivån (provsträckan, eller hela staden med `?stad=hela`), hjälten, folket, dinosaurierna, regissören och inbrotten. Med `?debug=1` syns intensitetskurvan, regissörens läge och en knapp per händelse. Utan den syns ingenting på skärmen |
| `web/tests/regi.mjs` | Domarna headless: `breakin`, `folk`, `perf`, `game`, `arrivals`, `city`, `events`, `eventscity` |
| `tools/drama/sim_director.mjs` | Regissören i node mot en påhittad hjälte i 25 minuter, med intensitetskurvan som bild |
| `tools/drama/drama_sfx.py` | Ljuden `drama_bell`, `drama_door_smash` och `drama_facade_crumble`, gjorda med verktygen i `tools/audio/sfx/` |
| `web/public/assets/audio/sfx/drama_*.wav`, `manifest_drama.json` | Ljuden, 2,1 MB, samma format som `manifest.json` |

## Regissören

Konstanterna är designens (`docs/uppdrag.md` 9) med fyra ändringar:

| Konstant | Design | Nu | Varför |
|---|---|---|---|
| `INTERVAL[0]` | 30 s | 25 s | Med 30 s kom det exakt 6 ankomster på 180 s i provsträckan, alltså på gränsen för domaren. Med 25 s kom det 7 (mätt). Kim vill ha fler |
| `CAP_NEAR` | 12 | 18 | Mätt, se Taket |
| `CAP_TOTAL` | 18 | 24 | Mätt, se Taket |
| `RING` i provsträckan | 60 till 120 m | 25 till 80 m | Provsträckan är 56 × 82 m. I staden gäller designens 60 till 120 m (`ring` i konstruktorn, `level.data.city` avgör) |

Tillägg som inte står i designen, med skälet:
- **Ett djur som tappat henne skickas att leta.** När taket nära henne är fullt och en ankomst väntar, får det inaktiva djur som står längst bort inom 120 m ett område nära henne att leta i, högst ett var 8:e s (`NUDGE_EVERY`). Utan det stod tolv djur och vandrade 50 till 120 m bort i simuleringen. De höll taket, och efter tio minuter kom inga fler (sett i kurvan från frö 2, se Simuleringen).
- **Gallring långt bort.** Är totaltaket fullt, går den ankomst som är längst bort tillbaka till poolen. Den ska vara mer än 120 m bort, osedd, inte jaga och inte vara en boss. Går hon in bland djur så att det blir fler än taket inom 120 m, gallras det djur som är längst bort och osett på samma sätt.
- **Mindre grupp när det bara finns plats för några.** Raptorer kommer alltid minst två.
- **Sidan:** de första fem rutorna av tio följer regeln om 70 % bakifrån. De sista fem tar vilken sida som helst. I provsträckan hoppades annars en av tre ankomster över (mätt: 3 överhoppade blev 1).
- **Siktprovet** gäller punkten och fyra punkter runt den. Med bara punkten syntes en raptors svans runt ett hörn under hela sin första sekund (mätt, en gång på 13). Väggar utan hus (brunnen på Stortorget, `wall_house` 0) skymmer inte en T. rex.
- **Inga händelser de första 20 s** och inga när uppdraget säger `noArrivals`.
- `request('arrival', { type, n, ring, about, dir, summonTo, now })`: en ankomst på beställning, till exempel ledarens rop i uppdrag 5 ("2 raptorer från 60 till 90 m").

`setMission({ index })`: `index` räknas från 0 som `missions.start(i)`. Uppdrag 1 är 0, och `index` är också antalet avklarade. Utan uppdrag (provsträckan, `?uppdrag=0`) får T. rex komma när p > 0, högst en åt gången.

**Vad det betyder i spel:** Kim kommer att höra ett rop eller vrål på håll och sedan se djur komma runt ett hörn efter några sekunder. Efter en strid blir det lugnare i 30 till 45 s, men då syns hjordar och raptorpar på håll som inte jagar. Kyrkklockorna betyder att de kommer, och efter 6 till 10 s kommer de. Står hon kvar i en butik i 25 s kommer något till dörren.

### Simuleringen (mätt)

`node tools/drama/sim_director.mjs <frö>`. Kurvan för frö 1 ligger i `scratchpad/drama/regissor/sim_director.png`, och jag har tittat på den. Den har Booths form: uppbyggnad till en topp, kort topp, avklingning och sedan vila. Domaren kräver minst 4 hela cykler och att varje vila är 30 till 45 s, avbruten av vägen (60 m närmare målet), eller är de 30 s som följer på Försök igen.

| Frö | Hela cykler | Vilor på tid (s) | Avbrutna av vägen | Ankomster på 25 min | Ankomster de första 180 s | Djur (raptor, triceratops, T. rex) | Som mest inom 120 m |
|---|---|---|---|---|---|---|---|
| 1 | 13 | 30,2 till 44,2 | 3 | 116 | 9 | 201, 66, 8 | 17 |
| 2 | 14 | 30,3 till 43,4 | 1 | 128 | 10 | 196, 78, 6 | 18 |
| 3 | 12 | 31,4 till 43,5 | 1 | 122 | 10 | 236, 60, 6 | 18 |
| 4 | 17 | 30,1 till 42,8 | 3 | 113 | 9 | 230, 45, 7 | 17 |
| 5 | 15 | 30,7 till 41,8 | 1 | 118 | 9 | 189, 70, 8 | 18 |

Alla fem går igenom. Den påhittade hjälten dödar för mycket (140 till 230 djur), så antalet djur säger mer om att flödet aldrig stannar än om ett spelat pass. I dag finns fem dinosaurier per runda, och Försök igen tar inte tillbaka de döda.

## Färre och lättare (Kim 2026-11-22)

Kim: "det får inte vara många dinosar" och "det ska inte vara svårt". Spelet spelas mest av en nioåring. Mätt med genomspelsboten (`CONT=1 node src/tests/genomspel.mjs`, nu med en räknare per uppdrag) och fri lek utan uppdrag (en slinga över ön i fem minuter, `?uppdrag=0`, skriptet låg i scratchpad). Levande = med i leken inom 120 m (en bortskrämd som springer räknas inte), i bild = på hennes skärm inom 60 m (en bortskrämd räknas), totalt = djur hon mött. Belägring = uppdragets scen (Nödblosset och Källaren), fri = regissörens egen tid.

**Hur många, boten skjuter (före och efter):**

| | Före: högst levande | i bild | totalt | Efter: högst levande | i bild | totalt |
|---|---|---|---|---|---|---|
| 1 Nödblosset, fri 21 s | 8 | 1 | 13 | 3 | 0 | 5 |
| 1 Nödblosset, belägring | 13 | 6 | 14 | 2 | 1 | 4 |
| 2 Pharmarium | 10 | 1 | 18 | 3 | 1 | 4 |
| 3 Radion | 14 | 1 | 15 | 3 | 1 | 4 |
| 4 Källaren, fri 27 s | 17 | 0 | 25 | 3 | 0 | 4 |
| 4 Källaren, belägring | 23 | 3 | 27 | 4 | 0 | 5 |
| 5 Båten | 24 | 3 | 40 | 4 | 1 | 6 |
| Fri lek, 300 s | 19 | 4 | 46 (20 ankomster) | 4 | 2 | 13 (9 ankomster) |

**Hur svårt:** boten är odödlig, och ett bett som skulle ha dödat en dödlig hjälte räknas (`G.wouldDie` i `round.js`; hälsan börjar om på 100). Boten som skjuter dog aldrig, varken före eller efter. `SKJUT=0` är ett barn som aldrig träffar:

| Utan skjutande | Före: bett, skulle ha dött | Efter |
|---|---|---|
| 1 Nödblosset | 59 bett, 7 gånger (klarat på 67 s) | 0 bett, 0 (klarat på 52 s) |
| 2 Pharmarium | 527 bett, 76 gånger (fast i 240 s) | 3 bett, 0 (klarat på 66 s) |
| 3 Radion | 125 bett, 15 gånger (fast i 240 s) | 38 bett, 0 (fast: raptorn vid radion går inte att komma förbi utan att skjuta) |
| 4 Källaren | 0, 0 | 0, 0 |
| 5 Båten | 0, 0 (klarat på 70 s) | 0, 0 (klarat på 70 s) |
| Fri lek, 300 s | 362 bett, 50 gånger | 41 bett, 0 |

**Ändrat:**
- Regissören (`director.js` `DIR`): taket 4 inom 120 m och 5 på ön (var 24 och 32), första jakten efter 25 s och sedan var 45:e till 25:e sekund (var 15 och 15 till 5), raptorer en, senare en eller två (var 2 till 5), omgivningens djur var 35:e till 55:e sekund och en eller två (var 12 till 20 och två till fyra). Gallringen tar nu vilket djur som helst som strövar, inte syns och inte hör till ett uppdrag (`_cullable`): med taket fyra höll rundans fem startdjur runt Stortorget taket, och inget kom. En jakt får byta ut ett djur som bara strövar (`_swapIdle`). Belägringens grupper håller sig under taket och väntar upp till 8 s på plats (`SIEGE_WAIT`); ett inbrott (triceratopsen, T. rex) kommer ändå.
- Spawnzonerna (`game/animals.js`): fyller upp till två nära henne (var 20), inga under en belägring.
- Uppdragen (`gamla_missions.js`): Nödblosset 30 s (var 45) med raptorer 1 och 2 (var 2 och 3), helikoptern från 12 s. Radion en raptor till dörren (var två). Källaren en minut (var 1,5) med raptorer 1 och 1 (var 2, 3 och 3), triceratopsen bryter dörren vid 30 s och T. rex fasaden vid 44 s; när hållandet är slut skräms de bort, så T. rex stund är 16 s. Båten en raptor (var tre) bredvid T. rex på kajen.
- Djuren (`dinos.js` `RULES`): alla springer långsammare än hennes jogg (raptor 5,0 m/s, var 6,5; T. rex 4,4, var 5,5; triceratopsen 3,6 och rusningen 7, var 4,2 och 9), betten hälften eller mindre (raptor 6, var 12; triceratops 10, var 25; T. rex 15, var 35), raptorn och triceratopsen väntar 3 s mellan betten, de ser henne på 25 till 28 m (var 35), en jakt utomhus ger upp efter 5 s utan sikt och 30 m (var 10 s och 45 m), och efter tre bett tröttnar djuret och ser henne inte på 12 s (`TIRE`).
- Blastern (`foam.js`): en pil för raptorn och triceratopsen, två för T. rex (var en, två och tre).
- Hälsan (`hero.js`): kommer tillbaka 2,5 s efter sista bettet, 15 per sekund (var 5 s och 8).
- Vägen (`beacon_parts.js`): fler, större papperslappar längre fram, ända till målet (`TRAIL_NEAR` 6 m, var 18).
- Försök igen (`missions.js` `resume`): hon börjar på det steg och den plats där hon föll, med följet runt sig; i Källarens hållande inne på krogen, i Nödblossets väntan vid brunnen. Provat för de fem fallen i ett engångsskript.

## Hälften fler (Kim 2026-12-06)

Kim: "50% fler dinosar". Gäller Gamla stan, den enda ön med spawnzoner. Farter, bett, syn, blastern, hälsan och uppdragens egna djur och scener är orörda.

| | 2026-11-22 | 2026-12-06 |
|---|---|---|
| `DIR.CAP_NEAR` (levande inom 120 m) | 4 | 6 |
| `DIR.CAP_TOTAL` (levande på ön) | 5 | 8 (7,5 avrundat uppåt) |
| `DIR.FIRST` (första jakten) | 25 s | 17 s |
| `DIR.INTERVAL` (mellan jakterna) | 45 till 25 s | 30 till 17 s |
| `DIR.AMBIENT_EVERY` (omgivningens djur) | 35 till 55 s | 23 till 37 s |
| `ZONE.KEEP` i `game/animals.js` (platser som hålls åt regissören) | 2: zonerna fyller till 2 nära henne | 3: zonerna fyller till 3 |

**Mätt på main 2026-12-09, före (`9fad95d`) och efter, genomspelsboten som skjuter, sex frön (`CONT=1 SEED=1..6 node src/tests/genomspel.mjs`):**

| | Före | Efter |
|---|---|---|
| Genomspel klarade | 6 av 6 (5 av 5 uppdrag i en följd) | 6 av 6 |
| Bett på sex genomspel | 0 | 2 (10 hälsa var, i två av sex) |
| Dinosaurier mötta per genomspel, medel (summan av uppdragens "totalt") | 31,5 (28 till 35) | 45,3 (43 till 49), +44 % |
| Högst levande i fri fas, typiskt | 3 | 5 |
| Högst levande i Källarens belägring | 4 till 5 | 5 till 7 |
| Högst levande i Båten | 4 till 5 | 6 till 7 |

Uppdragens scener ställer egna djur ovanpå regissörens, därför kan toppen ligga över taket 6.

**Ett barn som aldrig träffar (`SKJUT=0 MAX=240`, tre frön):** före 2 av 3, 2 av 3 och 1 av 2 uppdrag innan boten fastnar (42, 42 och 116 bett, 1 200 hälsa); efter 2 av 3, 1 av 2 och 2 av 3 (48, 100 och 51 bett, 1 266 hälsa). Summan bett 200 mot 199. Boten fastnar på samma ställe som förut (Radion kräver ett skott), så måttet säger hur mycket hon blir biten medan hon står fast, inte om uppdragen går att klara.

**Stillastående i 180 s utan uppdrag (`scripts/gatuliv.mjs`, tre frön, medel):** levande inom 120 m vid Stortorget 2,63 mot 2,82 (högst 3 mot 5), Västerlånggatan 1,41 mot 1,58 (högst 3 mot 4), Järntorget 0,52 mot 0,56 (högst 1 mot 1); ankomster 1,0 mot 1,33, 1,67 och 1,0. Står hon still är det alltså zonerna inom räckhåll som sätter antalet, inte taket: vid Järntorget finns en enda zon som kan vakna. Hälften fler märks när hon rör sig och när regissören hinner skicka jakter.

## Som i första versionen (Kim 2027-01-02)

Kim: "vi behöver fler dinosar. ha så många som vi hade i ursprungsversionen av spelet. samma spelmekanik som nu dock."

**Hur "ursprungsversionen" är läst** (samordnarens läsning, inte bekräftad av Kim): den första hela Gamla stan, från 2026-10-30 till 2026-11-22, alltså talen i kolumnen "Före" under Färre och lättare. Provsträckan före den hade fem dinosaurier per runda, vilket är färre än i går och inte kan vara det Kim menar med fler.

**Ändrat: bara antalen.** Allt annat är dagens: farterna, betten, att djuren tröttnar, blastern (en pil, två för T. rex), hälsan, att en träffad springer bort för gott, att de hålls borta medan ett sidouppdrag pågår, gallringen och utbytet av djur som bara strövar.

| Ratt | 2026-12-06 till 2027-01-02 | Nu, som 2026-10-30 |
|---|---|---|
| `DIR.CAP_NEAR` (levande inom 120 m) | 6 | 24 |
| `DIR.CAP_TOTAL` (levande på ön) | 8 | 32 |
| `DIR.FIRST` (första jakten) | 17 s | 15 s |
| `DIR.INTERVAL` (mellan jakterna) | 30 till 17 s | 15 till 5 s |
| `DIR.AMBIENT_EVERY` (omgivningens djur) | 23 till 37 s | 12 till 20 s |
| `DIR.HUNT_N` (en jakts raptorer) | 1, senare 1 till 2 | 2 till 4, senare 3 till 5; en andra triceratops sent, 30 % |
| `DIR.AMBIENT_N` (omgivningens grupper) | hjord 2, annars 1 till 2 och 1 | hjord 3 till 4 (triceratops) eller 2 till 3, annars 2 till 3 och 2 |
| `DIR.ZONE_KEEP` (platser zonerna lämnar åt regissören) | 3: zonerna fyller till 3 nära henne | 4: zonerna fyller till 20 |

Gruppstorlekarna och zonernas plats är nu rattar i `DIR` (förut tal i koden). De förra talen står kvar som `DIR_FEW` i `director.js`, och `?dinos=fa` sätter dem, för jämförelse och mätning. Kvällens fem uppdrag (bakom `?uppdrag=kvall`) har sina egna djur i scenerna som 2026-11-22; de är inte ändrade.

**Mätt 2027-01-02** (egna körningar, medan ett tungt bygge gick i maskinen; talen om antal och bett beror inte på lasten i snabbläge, men är få körningar).

Hjälpens domare, boten som skjuter allt som jagar inom 22 m, ett frö, vägarna mellan de fem första (`hjalpen_spel.mjs`, snabbläge):

| | Förut (trädet `4e2f6c825407`) | Nu (trädet `f175b4d39ca3`) |
|---|---|---|
| Kontroller | 120 av 120 | 120 av 120 |
| Ankomster och djur på 112 till 114 s och 558 m | 4 ankomster, 4 djur | 8 ankomster, 26 djur |
| Sedda djur, jagade av | 35, 3 | 58, 3 |
| Bett | 0 | 0 |
| Mest nära henne, mest på ön | 6, 9 | 17, 26 |
| Väntan vid givaren innan sidouppdraget öppnade | 2, 0, 0, 7 och 0 s | 17, 0, 0, 0 och 0 s (och hos prästen stängde en jakt det en gång till framför henne) |

Ett barn som aldrig skjuter (egna sonder i realtid, utanför repot; `?dinos=fa` är de förra talen):

| Prov | Förra talen | Nya talen |
|---|---|---|
| Står på Stortorget, huvudlinjen på, frö 1, 90 s | dog efter 87 s, 43 bett, mest 6 nära | dog efter 68 s, 29 bett, mest 15 nära, 5 jagande på en gång |
| Står vid Stortorget utan uppdrag, frö 1 och 2, 240 s | levde 240 s båda gångerna, 71 och 73 bett | dog efter 69 och 67 s, 21 och 23 bett |
| Går första vägen till prästen (95 m, 20 s), frö 1 till 3 | 0, 3 och 0 bett; uppdraget öppnade direkt två gånger och efter 22 s en gång | 0 bett alla tre, uppdraget öppnade direkt; upp till 7 jagande på ön |

**Rättat samma natt:** raden om första vägen sade först att uppdraget "öppnade direkt" i alla körningar. Sonden läste då en funktion som alltid är sann (`sido().open` i stället för `side().open`), så det var aldrig mätt. Raden ovan är omkörd med rätt fält.

Ett barn som aldrig skjuter och går vägarna två till fem efter pappret (egen sond utanför repot: linjen ställd med genvägen `hjalp<n>`, hon ställd hos den förra givaren, realtid, två frön per väg och läge, en körning per frö; framme väntar hon högst 60 s på att uppdraget öppnar):

| Väg | Längd, tid | Förra talen: bett, lägsta hälsa, väntan hos givaren | Nya talen: bett, lägsta hälsa, väntan hos givaren |
|---|---|---|---|
| 2 Prästen till Tyra | 60 m, 13 s | 0 och 0; 100; 0 s | 0 och 0; 100; 0 s |
| 3 Tyra till Ingrid | 120 m, 25 s | 19 och 3; 65 och 90; öppnade aldrig på 60 s, och 19 s | 3 och 20; 90 och 11; 17 s, och öppnade aldrig på 60 s |
| 4 Ingrid till Nora | 270 m, 55 s | 3 och 3; 94; öppnade aldrig på 60 s, och 1 s | 6 och 6; 88; 1 och 2 s |
| 5 Nora till Kocken | 47 m, 10 s | 0 och 0; 100; 0 s | 0 och 0; 100; 0 s |

Ingen dog på någon väg, i något läge (22 körningar med den första vägen). Mest jagande på en gång: 12 med de nya talen, 6 med de förra.

Vad talen säger: ett barn som skjuter klarar vägarna som förut, fast med sex gånger så många djur omkring sig. Ett barn som går utan att skjuta kommer fram på alla vägar i båda lägena; vägarna är korta (47 till 270 m) och två av dem är över innan den första jakten kommer. Det som kostar är att stå still: hos givaren öppnar uppdraget inte medan något jagar inom 40 m, och den som inte skjuter blir då stående och biten. Det hände i båda lägena (en av fyra körningar på de två långa vägarna i vardera), men med de nya talen gick hälsan ner till 11 på en minut mot 65 med de förra. Stående på Stortorget dör hon efter drygt en minut, där hon förut oftast klarade fyra. Spridningen mellan två körningar av samma väg är stor (3 och 20 bett), så raderna visar vad som kan hända, inte hur ofta.

**Bilder** (samordnaren har sett dem): Stortorget efter 60 s utan skott, fyra raptorer runt henne och skärmen röd av bett. Före det, vid 30 s, folk som springer över torget och inga djur i bild.

**Bildrutans kostnad, mätt 2027-01-02 02:31 till 02:41** (egen sond utanför repot, ensam i maskinen under `SLOT_EXCLUSIVE=1`; M3 Max, Chrome, 1280 x 720, processorn strypt fyra gånger som ställföreträdare för en iPad; hon står still, kan inte dö och skjuter inte, regissören och zonerna går som i spelet; 38 s uppvärmning och sedan 30 s, en körning per rad):

| Plats och läge | Djur nära (jagande) | Bilar | Bilder per sekund | Processortid per bild, median och p95 | Därav `update`, median | Bilder över 33 ms |
|---|---|---|---|---|---|---|
| Stortorget, nya talen | 16 (13) | 0 | 47 | 19,5 och 25,6 ms | 4,9 ms | 8 % |
| Stortorget, nya talen, `?trafik=0` | 13 (7) | av | 49 | 18,5 och 25,6 ms | 4,2 ms | 7 % |
| Stortorget, `?dinos=fa` | 3 (3) | 0 | 58 | 15,4 och 19,2 ms | 2,9 ms | 1 % |
| Stortorget, `?dinos=fa&trafik=0` | 5 (3) | av | 58 | 15,9 och 20,4 ms | 2,9 ms | 1 % |
| Skeppsbron, nya talen | 7 (4) | 6 | 60 | 13,3 och 18,7 ms | 3,2 ms | 0 % |
| Skeppsbron, nya talen, `?trafik=0` | 9 (7) | av | 60 | 12,8 och 18,1 ms | 3,0 ms | 0 % |
| Skeppsbron, `?dinos=fa` | 2 (2) | 6 | 60 | 11,6 och 16,7 ms | 2,4 ms | 0 % |
| Skeppsbron, `?dinos=fa&trafik=0` | 4 (2) | av | 60 | 11,0 och 16,0 ms | 2,0 ms | 0 % |

Vad talen säger: på Stortorget, där bilden redan är tyngst, kostar de nya antalen omkring 3,5 ms processortid per bild på den strypta processorn, och bildtakten går från 58 till 47 per sekund. På Skeppsbron ryms allt inom 60 per sekund. Sex bilar kostar omkring en halv millisekund. Taket 24 nåddes inte på 70 s (16 nära som mest); räknat rakt av ur raderna (samordnarens uträkning, en extrapolation: 0,34 ms per djur på den strypta processorn) ger 24 djur nära omkring 22 ms per bild på Stortorget, alltså runt 45 bilder per sekund. Kostnaden är processortid; den dynamiska upplösningen (`render.js` RES) sänker grafikkortets arbete och väntas därför inte hjälpa (en slutsats ur hur den är byggd, inte mätt).

**Inte mätt:** en riktig iPad och Safari (strypningen är en ställföreträdare), en lång session där taket 24 nås, och hur det känns i handen.

## In i husen

`extendDino(Dino, env)` lägger till `summon`, `scare`, `roam`, `drive`, `sightCap`, `makeLeader` och `breach` på `Dino`, och tillstånden `scare`, `roam`, `drive` och `breach`. Det görs genom att `update`, `hear` och `spawn` lindas in. `dinos.js` ändras inte. En triceratops eller T. rex som jagar och har sett henne de senaste 8 s bryter sig in av sig själv, om hon är inne i ett hus och djuret är inom 14 m från dörren. Regissörens `house_breakin` och uppdragens belägring anropar `d.breach(it)` direkt.

**Triceratopsen i Sol Art (mätt, tittat på):** den står med nosen 2,4 m från dörren, laddar i 0,75 s och rusar. Den rammade efter 3,5 s och var inne i rummet efter 4,0 s. Navet fick 798 nya rutor med bit 8. Av dem ligger 694 i rummen där en kropp med radien 1,1 m får plats, och resten är passagen genom väggen. 364 av rutorna går att nå från gatan. Bildrutor: `scratchpad/drama/regissor/kontakt_trike_dorr.png` (laddning, rusning, sten, damm och den brutna kanten runt dörren) och `kontakt_trike_inne.png` (inifrån butiken, triceratopsen kommer in).

**T. rex vid Sol Art (mätt, tittat på):** hon står 2,6 m in. Den bryter fasaden (sten, damm och ett hål på 3 × 3,5 m), huvudet når 1,7 m in och den biter 3 gånger. Kroppens mittpunkt är som mest 1,24 m utanför dörrlinjen, och den är aldrig i rummet. Huvudet går bara så långt in som hon står, minus 0,9 m och högst 4 m, så bettet når cirka 5,6 m in. Hukad på butikens gömställe (16 m från dörren) blev det 0 bett på 5 s. Bildrutor: `kontakt_trex_fasad.png` och `kontakt_trex_inne.png`.

**Det som syns:** hålet är en dekal 3 cm framför fasaden, med mörkt inre, ljusare bruten puts i kanten och sprickor. Vid dörren är mitten öppen, eftersom dörren redan är en öppning i nivån. Ovanför dörren är väggen hel i nivån, så hålet där är bara målat. Dekalen döljs när huset är bortskuret, eftersom fasaden då är borta. Stenarna är en instansierad mesh med högst 400 stenar, och dammet är 64 sprites. Materialen byggs vid laddningen med `warm()`. Dörrbladen ligger ihopslagna i nivåns mesh och går inte att ta bort ett och ett. De står kvar.

**Oprovat:** att triceratopsens långa kropp klipper genom fasaden bredvid dörren syns i bildrutorna och är inte åtgärdat. Möblerna står inte i navet för triceratopsen, så den kan gå genom en disk. En T. rex i en butik med två dörrar har jag inte provat.

## Händelserna

Varje händelse går att utlösa i `regi.html?debug=1` med knapparna eller med tangenterna 1 till 9, och i `__regi.trigger(namn)`.

| Händelse | Provad | Bildrutor (`scratchpad/drama/regissor/`) |
|---|---|---|
| `bells` | utlöst, klockan och ankomsten 6 till 10 s senare loggade | `kontakt_bells.png` (ljudet hörs inte i bild) |
| `trex_breach_street` | i staden: 6 av 19 till 26 slumpade lägen på T. rex gator inom 150 m från Stortorget gav en plats. I provsträckan finns ingen, för där är gatan rak och syns hela vägen | `kontakt_trex_breach_street.png`, tittat på: hålet i hörnet närmast djuret, damm och sten, och T. rex som kliver ut bredvid hålet |
| `pack_run` | utlöst i provsträckan, folk springer och raptorerna driver dem i 6 s | `kontakt_pack_run.png`, tittat på: folk springer mot kameran, raptorerna syns dåligt |
| `house_breakin` | kommer efter 25 s i Krans under build (mätt), triceratopsen går 50 m till dörren och laddar | `kontakt_house_breakin.png` visar inte djuret (kameran), själva inbrottet syns i `kontakt_trike_dorr.png` |
| `alley_scream` | i staden. Provsträckans gränder är stängda vid gatan | `kontakt_alley_scream.png` (raptorerna står i gränden utom synhåll, som de ska) |
| `herd` | utlöst | `kontakt_herd.png` |
| `scare` | utlöst, fyra raptorer springer från 6 till 14 m ut till cirka 40 m på 6 s (mätt) | `kontakt_scare.png` |
| `trex_reveal`, `summon`, `arrival` | anropade i koden, inte filmade | |
| `power_out` | anropar `dusk.powerOut`, som en annan agent bygger | |

## Taket och kostnaden

`node tests/regi.mjs perf` med `UNCAPPED=1` (Chrome utan vsync, så att tiden mellan rutorna visar kostnaden och inte 16,7 ms). Mätt på M3 Max headless med 1 T. rex och n raptorer 15 till 40 m från henne. Hon är odödlig, så de jagar och biter hela tiden, vilket är det dyraste läget. Folket (18 personer) är med.

**Staden, Stortorget, 1280 × 720** (`regi_perf_city_uncapped.json`):

| n | CPU p95 (ms) | AI p95 | Mixrar p95 | Render-anropet p95 | Ritanrop | Trianglar | Tid mellan rutor p95 |
|---|---|---|---|---|---|---|---|
| 0 | 3,3 | 0,1 | 0,1 | 3,1 | 406 | 1,16 M | 3,8 |
| 12 | 4,9 | 1,2 | 0,2 | 3,4 | 420 | 1,43 M | 4,7 |
| 18 | 5,2 | 1,4 | 0,2 | 3,6 | 426 | 1,56 M | 5,0 |
| 24 | 5,1 | 1,5 | 0,2 | 3,3 | 432 | 1,69 M | 5,1 |
| 40 | 5,9 | 2,0 | 0,3 | 3,6 | 447 | 2,03 M | 5,6 |

**Staden i 2560 × 1440:** tid mellan rutor p95 4,0 (n 0), 6,0 (n 18 till 30) och 6,9 ms (n 40). CPU p95 3,4, 5,7 och 6,7 ms.
**Provsträckan i 1280 × 720:** 2,6 (n 0), 3,1 (n 18) och 4,0 ms (n 40).
**Spelet självt** (`index.html`, `main.js` som det är, provsträckan, `__game.spawnDino`): med 5 djur är tiden mellan rutorna p95 5,4 ms och med 23 djur 5,9 ms. CPU per steg är p95 3,8 ms med 23 djur. Samma lutning som testsidan.

**Per dinosaurie (räknat ur tabellerna):** cirka 0,045 ms av tiden mellan rutorna, 0,05 ms AI (mest avståndsfälten i `_toward` när de letar), 0,005 ms mixer, ett ritanrop och 22 000 trianglar. Flaskhalsen är AI:n, inte skinningen.

**Billigare djur långt bort (prövat, mätt):** `lodFrame` uppdaterar mixern var 4:e ruta utanför bild och var 2:a bortom 40 m, och med `cull` döljs djur utanför bild och skuggans ruta. Det gav ingen mätbar skillnad: 5,7 mot 5,6 ms vid n 40 i staden. Det är avstängt och behöver inte kopplas in. Instansiering och färre ben behövs inte vid de här antalen.

**Taket:**
- Designens regel (största n med p95 ≤ 18 ms och CPU p95 ≤ 8 ms, gånger 0,75) ger 30, eftersom alla prövade n upp till 40 går igenom.
- Uppskattning för MacBook Air (antaget 2,5 gånger långsammare CPU, en uppskattning och ingen mätning): CPU p95 gånger 2,5 blir 14,3 ms vid n 18, 15,3 ms vid n 24 och 16,8 ms vid n 40, i 1440p i staden.
- GPU-delen gick inte att skilja ut: `gl.finish()` lade inget till efter render-anropet, så jag vet inte om ANGLE väntar på GPU:n där. Räknas hela rutan gånger 3 blir det 12 ms redan med 0 djur i 1440p. Det är upplösningen och staden, inte dinosaurierna.
- **Valt: 18 inom 120 m och 24 totalt.** Det ger cirka 2,4 ms marginal i Air-uppskattningen. Uppdragen lägger till fyrar, två ljus, skymning och följe, och de är inte med i mätningen. I dag finns 5 djur per runda.

## Domarna (`web/tests/regi.mjs`, mätt)

| Kontroll | Resultat |
|---|---|
| Minst 6 ankomster på 180 s, provsträckan | 7 ankomster, 18 djur, 1 överhoppad |
| Minst 6 ankomster på 180 s, staden | 8 ankomster, 19 djur, 0 överhoppade |
| Ingen ankomst i bild under sin första sekund | 0 av 18 (provsträckan) och 0 av 19 (staden). Kroppens sfär ska vara i bildens frustum, och det ska vara fri sikt från kameran till mitten, huvudet eller svansen |
| Taket hålls | som mest 6 (provsträckan) och 12 (staden) mot taket 18. Simuleringen når 18 men aldrig mer |
| Inga döda återupplivas efter Försök igen | 16 döda (provsträckan) och 8 (staden) före, 0 levande efter |
| 20 skott bland folket utan dinosaurie nära | 0 rädda med 11 personer inom 25 m. Kontroll med dagens `heard.push`: 11 rädda |
| Triceratopsen in i Sol Art, T. rex huvud in men inte kroppen | se In i husen |

Slutkörningen (`node tests/regi.mjs breakin folk arrivals events` och `city`) gav 16 av 16 och 4 av 4. Loggen ligger i `scratchpad/drama/regissor/final_run.log`. Scratchpad är `/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/` och rensas mellan dagar: flytta bladen till `blender/cache/drama/` om de ska sparas.

## Ljuden (byggda, inte lyssnade på)

`python3 -I tools/drama/drama_sfx.py`. Källorna är Kenney Impact Sounds (CC0) och egen syntes, med samma loudness som resten: dinosauriernas ljud på −14 LUFS momentan max och världsljuden på −20.
- `drama_bell`: ett slag, 5 s, i två varianter, den lägre för Storkyrkan och den högre för Tyska kyrkan. `church_bell` har 8 s spärr mellan uppspelningarna och kan därför inte slå 3 till 5 slag i rad.
- `drama_door_smash`: tre varianter, 1,6 s.
- `drama_facade_crumble`: två varianter, 4,2 s.

Jag har inte lyssnat. Kim avgör. `raptor_leader_call` och `power_down` kommer från uppdragsagentens `manifest_uppdrag.json`, och namnen stämmer med det `breakin.js` och `director.js` spelar. Saknas `raptor_leader_call` spelar `breakin.js` `raptor_call` långsammare. **Dubbletter:** uppdragsagenten har också gjort `door_smash` och `facade_crumble` (filerna `mission_*.wav`). Ihopkopplaren väljer ett par. Väljs uppdragsagentens, byts strängarna `drama_door_smash` och `drama_facade_crumble` i `breakin.js` (två ställen) och `director.js` (ett ställe), och mina två ljud tas bort. `drama_bell` har ingen dubblett.

## Kims regel om skärmen

Regissören och inbrotten lägger ingenting på skärmen. Allt kommuniceras i världen: rop och vrål på håll innan djuren syns, kyrkklockor, damm, sten, skakning och hålet i fasaden. Musiken får också ett golv. Intensitetskurvan och knapparna finns bara i testsidan med `?debug=1`.

## Oprovat

- Ingen människa har spelat med regissören.
- Allt är provat i headless Chrome på en M3 Max. MacBook Air är en uppskattning.
- Ljuden är inte lyssnade på. Vikterna för intensiteten, tiderna och händelsernas takt är designens gissningar och har inte provats mot spelad tid.
- Ihopkopplingen med `main.js`, RE4-kameran, `hide.js` i spelet, uppdragen och skymningen är inte gjord.
- `pack_run` använder folkets egna fält (`threat`, `alarmT`, `state`) tills `people.js` får ett eget anrop. Folket springer från raptorerna men inte alltid förbi henne.
- `alley_scream` med en person att följa använder `crowd.scripted` och följet, som en annan agent bygger. Utan dem flyttas en person och hukar sig.
- `trex_reveal`, `ensureBoss` och belägringen (`override({ siege })`) är skrivna efter specen men bara körda i koden, inte filmade i ett uppdrag.

## Ihopkopplingen

Integrationen står samlad i `docs/integration-drama.md`, tillsammans med uppdragens och studsens, och ersätter det som stod här. Det som ändrats sedan första versionen:
- **Dusk före Director** i `boot()`, och `dusk` i konstruktorn. `request('power_out')` svarar nu falskt utan dusk.
- **Spela igen** anropar `resetBreaks(level, { nav, fx, dinos, onNavChanged })` före `resetRound()`.
- **Ljuden** laddas med `loadMissionSfx(sound, undefined, 'manifest_drama.json')` ur `beacons.js`, så `sound.js` behöver ingen ändring. Krediterna hamnar i `sound.sfxCredits`.
- **Poolen** sätter `d.boss = true` efter `spawn` när `opts.boss` är satt.
- `people.js`: bara blocket med `C.heard` och `HEAR_SHOT` tas bort, som förut.

## Rättaren 2026-10-29 kväll (domarnas fynd)

| Fynd | Rättning | Mätt eller provat |
|---|---|---|
| `summon` hittade inte runt ett kvarter: hälften av ankomsterna i staden nådde aldrig henne, uppdrag 3 hängde (blockerande) | `extendDino` lindar in `_toward`: ett djur som är skickat (summon, inbrott, roam, skrämd) och inte hittar väg får ett större avståndsfält, 40 m runt mål och djur, sedan 90 m, högst 300 m i sida. Ett nytt fält per ruta för alla djur; den som får vänta går rakt mot målet den rutan. Ett summon som tar slut loggas som `dino_summon_end`, inte `dino_gave_up`. | Staden, frö 2, 180 s med `fight`: 13 större fält, 21,8 ms sammanlagt, högst 4,9 ms för ett fält. Domarens `p6_boss.mjs`: T. rex runt kvarteret till kyrkogården på 25 s. |
| Ingen topp i staden (större) | Fyra ändringar, se nedan | Domarens `p5b.mjs`, 300 s med `fight`, frö 1 till 5 |
| Försök igen tog bort uppdragens djur (blockerande, delat med uppdragen) | `retryClear` hoppar över `boss`, `leader` och `mission`. | Domarens `probe_retry.mjs`: ledaren kvar. |
| Strömavbrottet uteblev tyst (större) | `power_out` svarar falskt utan dusk. | Enhetsprov i node. |
| Husen återställdes aldrig (större) | `resetBreaks`. `planBreakin` ger triceratopsen `walk` bara där navet är öppnat; en fasad som bara T. rex brutit rammas. | Domarens `probe_siege.mjs`: 1 165 tillagda celler, 0 kvar efter `resetBreaks`. |
| Skjuten nivådinosaurie kunde återuppstå (mindre) | `_bodies` tar aldrig djur med `spawnIndex`. | Bevisat i koden. |
| Triceratopsen klipper genom fasaden och karmen står kvar (mindre) | **Inte rättat.** Kräver `level.js`, se `docs/integration-drama.md`. | |

### Toppen i staden

Domarens körningar hade som högst I = 0,21 till 0,47 i staden och aldrig en topp. Orsaken var mest att ankomsterna inte nådde henne. Ändringarna:
1. **Vägen runt kvarteret** (ovan).
2. **Knuffen:** under uppbyggnad och topp skickas en ankomst som tappat henne efter henne var 8:e sekund, inte bara när taket är fullt (`_nudgeIdle`). Inte omgivningens djur, hjorden, gränden eller bossar. Djuren märks med `arrivalKind`.
3. **Vikterna:** ett dödat djur ger `KILL` 0,2 (förut 0,15), fullt inom 5 m och noll vid 35 m (förut 25 m). I staden kommer en jagare runt ett hörn och skjuts på 20 till 30 m.
4. **Toppgränsen:** `PEAK` 0,65 (förut 0,75). Domaren gav det som alternativ om toppen uteblev efter rättningen av vägen.

Mätt med domarens `p5b.mjs` (staden, odödlig hjälte som går en slinga och skjuter allt som jagar inom 22 m, 300 s):

| Frö | Högsta I | Topp och avklingning till vila | Ankomster som kom inom 30 m eller jagade (av dem som kom före 240 s) |
|---|---|---|---|
| 1 | 0,95 | 2 gånger (146 s och 254 s) | 81 % |
| 2 | 0,72 | 2 gånger (69 s och 166 s) | 85 % |
| 3 | 0,62 | ingen | 79 % |
| 4 | 0,65 | 1 gång (97 s) | 83 % |
| 5 | 0,48 | ingen | 88 % |

Före rättningen gav domarens två körningar (frö 2 och 3) ingen topp, och 13 av 21 och 16 av 31 ankomster kom aldrig inom 40 till 47 m. Med bara vägen runt kvarteret rättad (steg 1) gav samma prob topp i 2 av 5 frön och 61 till 80 % av ankomsterna fram; med knuffen men gamla vikter 0 av 5 frön och 76 till 93 %; med de nya vikterna och toppgränsen 0,75 1 av 3 frön. Av de ankomster som inte kom fram är de flesta omgivningens triceratops och grändens raptorer, som inte ska jaga. Skjutboten träffar på 22 m och tar sällan skada, så toppen kommer senare för den än för en människa (extrapolation, inte mätt). Kims spelning är sista domaren.

Simuleringen (`node tools/drama/sim_director.mjs`) efter ändringarna: 11 hela cykler på 25 min (krav minst 4), vilan stämmer. `node tests/regi.mjs breakin folk arrivals events`: 16 av 16. `node tests/regi.mjs city`: 4 av 4.
