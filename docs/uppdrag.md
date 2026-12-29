# Uppdrag, fyrar och regissören (design 2026-10-29)

**Not 2026-12-29 (grenen `hjalpen`, inte ihopslagen):** Kim: "låt oss ta bort alla uppdrag förutom sidouppdragen i gamla stan. spelet handlar om att lösa sidouppdragen, dom blir istället main quest." Kvällens fem uppdrag i Gamla stan är avstängda, inte rivna: de går med `?uppdrag=kvall` (och med boten `?uppdrag=test` och genvägarna `uppdrag1` till `uppdrag5`). Standardlistan är `web/src/hjalp_missions.js` (`docs/hjalpen.md`). Motorn (`missions.js`), regissören och fyrarna är desamma.

Kim 2026-10-29 kväll: "vi behöver också uppdrag med beacons osv. det är för lite drama. och mer dinosar." Tidigare samma dag: "det ska komma fler dinosar hela tiden och dom ska kunna gå in i husen" och "människorna ska inte bli rädda när man skjuter".

Det här är en design, ingen kod. Byggagenterna följer specarna i avsnitt 9 och 10. Kartan över kedjan ligger i `docs/uppdrag-karta.png` (ritad ur `city.json`, tittad på).

**Kort:** en regissör efter Left 4 Dead som läser av hur pressad hon är och växlar mellan uppbyggnad, topp och vila, och som skickar in dinosaurier utom synhåll allt tätare. Ovanpå den en kedja med nio uppdrag över en kväll i Gamla stan, från Stortorget till båten vid Skeppsbron, där målen syns i världen: räddningstjänstens strålkastare och rök, nödbloss, helikopterns sökljus, båtens lanternor och ljud. Det enda på skärmen är en rad med uppdragets mål.

**Den större versionen**, som jag rekommenderar: kvällen mörknar på riktigt under rundan (avsnitt 6.8). Fyrarna blir starkare ju mörkare det blir, lyktorna tänds och går sedan ut när strömmen går. Det ger bågen i ljuset, inte bara i antalet dinosaurier. Den kostar en ny fil (`dusk.js`) och är oprovad mot de bakade ljuskartorna.

Märkning: **evidens** (källa angiven), **mätt** (min körning), **räknat**, **gissning** (mitt val eller allmän kunskap utan källa).

## 1. Research

### 1.1 Left 4 Dead: regissören (primärkälla)

Källa: Michael Booth, "The AI Systems of Left 4 Dead", Valve, 2009, bilderna som PDF på Steams CDN (https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf). Jag har läst texten ur PDF:en med `pdftotext`. Citaten är ordagranna. En enda källa, men det är upphovsmannens egen.

- **Intensitet per spelare.** "Represent Survivor Intensity as a value." Den ökar "when injured by the Infected, proportional to damage taken", när spelaren blir liggande, när hen dras över en kant, och "when nearby Infected dies, inversely proportional to distance". Den klingar av mot noll över tid, men "Do NOT decay Survivor Intensity if there are Infected actively engaging the Survivor." Lagets värde är det största av de fyra.
- **Faserna:**
  - Build Up: "Create full threat population until Survivor Intensity crosses peak threshold."
  - Sustain Peak: "Continue full threat population for 3-5 seconds after Survivor Intensity has peaked."
  - Peak Fade: "Switch to minimal threat population ... Peak Fade won't allow the Relax period to start until a natural break in the action occurs."
  - Relax: "Maintain minimal threat population for 30-45 seconds, or until Survivors have traveled far enough toward the next safe room, then resume Build Up."
- **Vila betyder:** inga vandrare tills laget är lugnt, inga horder, inga specialfiender ("although existing Specials may attack"). "Boss Encounters NOT affected by adaptive pacing."
- **Tempo, inte svårighet:** "Amplitude (difficulty) is not changed, frequency (pacing) is."
- **Var de kommer ifrån:** Active Area Set är navigeringsytorna runt laget, och regissören skapar och tar bort fiender när den flyttar sig. Vandrarnas antal nollas "when an area becomes visible to any Survivor". Specialfiender föds i "valid area in the AAS not visible by the Survivor team". "75% of Mobs come from behind, since wanderers and Special/Boss Infected are usually engaged ahead of the team." Horderna kommer "at randomized intervals (90-180 seconds on Normal difficulty)", och hordens storlek växer från ett minimum direkt efter en hord till ett maximum.
- **Bossar** läggs ut längs flyktvägen när banan startar, Tank, Witch eller ingenting, aldrig samma två gånger i följd.

### 1.2 Alien: Isolation: hotet som lyssnar (sekundär)

Källa: "The Perfect Organism: The AI of Alien: Isolation", Game Developer (sammanfattning av Andy Brays föredrag, Creative Assembly). Läst via sidan, inte föredraget.

- Två system: en regissör som alltid vet var spelaren är, och utomjordingen som måste hitta henne själv. "While the director always knows where you are, the alien has to figure it out for itself." Regissören ger bara en ledtråd om var den ska leta.
- En "menace gauge" som stiger av närhet och siktlinje, inte av skada. När den toppar skickas utomjordingen till grannområden eller in i ventilationen ("backstage"), så att spelaren får andas.
- Den hör steg, skott och ljud i allmänhet.

**Det vi tar:** regissören skickar dinosaurierna till ett område nära henne, aldrig till hennes exakta position. Ljud (skott) drar dem till sig. Det finns redan i `dinos.js` (`hear`, 40 m).

### 1.3 Resident Evil 4: scenerna (sekundär, tunt för originalet från 2005)

Källor: guider om byn i nyversionen (svg.com, gamerevolution.com, gameskinny.com) och om stugan med Luis (gameranx.com, gameluster.com). Originalets exakta tider fann jag inte. Det mesta gäller nyversionen från 2023.

- **Byn:** striden på torget slutar när kyrkklockan ringer och bybor går till kyrkan. Enligt guiderna efter några minuter, eller efter ett antal dödade. Sedan står Leon ensam på ett tomt torg. Det är en belägring med en ljudsignal som slut.
- **Stugan:** en försvarsscen i ett hus där fienderna kommer in genom fönster och dörrar, med en tung fiende (en jätte med slägga) mot slutet och en klippscen som avslutar.
- **Hotet byggs med ljud** (byborna pratar, motorsågen hörs innan den syns). Det fann jag ingen källa för, det är min minnesbild: gissning.

**Det vi tar:** klockan som slut på en belägring (uppdrag 1 med helikoptern, uppdrag 3 med Storkyrkans klocka), huset som försvaras med en tung fiende sist (uppdrag 8), och hot som hörs innan det syns.

### 1.4 Övriga spel (sekundära)

| Spel | Vad källan säger | Källa | Vad vi tar |
|---|---|---|---|
| Dead Rising | 72 timmar i spelet (cirka sex timmar), räddningsuppdrag och eskorter med egen tid. Kritiken gäller de överlevandes dåliga följande och den hårda tidspressen | Wikipedia, recensioner, forum | Eskorter är korta (under 150 m), följet tappas inte för gott, och tiden visas i världen och inte som en klocka |
| State of Decay | Radioanrop om överlevande i nöd, nya uppdrag stryps när det redan finns många | Prima Games-guider, Steam-forum (spelarnas uppgifter) | Ett uppdrag i taget, och regissören bromsar när uppdraget självt är en topp |
| Days Gone | 40 horder på 50 till 500, horderna minns sina förluster. Spelaren lockar in dem i fällor | PlayStation Blog, pressen | Döda förblir döda (redan Kims regel), och flocken har en ledare man kan döda (uppdrag 5) |
| Dying Light | Natten är farligare, mörkare, Volatiles jagar i flock | Techlands Steam-inlägg via GamingBolt, Escapist | Kvällen mörknar och jakten blir tätare mot slutet |
| Jurassic World Evolution | Stormar leder till rymningar. "Flares can distract the dinosaurs" | Wikipedia, TrueAchievements-guide, PC Gamer | Nödblosset lockar dinosaurierna (uppdrag 1). Bloss som lockar en T. rex finns också i filmen Jurassic Park (1993): allmän kunskap, ingen källa hämtad |
| Trespasser | Inget HUD: hälsan som en tatuering på bröstet, ammunitionen sagd i repliker. Blackley: "you would feel it was your adventure ... not having a bunch of technology in your face" | vgfacts.com om AVGN avsnitt 172 (andrahand) | Kims regel stämmer med det. Hälsan är redan vinjetten |
| Journey | Ett berg med en ljuspelare som alltid syns och alltid är målet | Giant Bomb, Game Narrative Review (GDC 2024) | Strålkastarens pelare över taken |
| Mirror's Edge | Runner Vision färgar det man kan använda rött; Channon beskriver det som Faiths sätt att se | Game Developer-intervju, Wikipedia | En enda färg betyder alltid samma sak. Hos oss: kallt vitt ljus och orange rök betyder mål |
| Uncharted, The Last of Us | Ljus leder spelaren, gul färg på det man kan klättra på; "clear path" (Pangilinan, GDC 2010, citerad i andrahand) | Game Maker's Toolkit, TheGamer | Köpmangatan är en rak siktlinje från Stortorget till Köpmantorget, och uppdrag 5 använder den |
| Ghost of Tsushima | Vinden visar vägen i stället för en markör | Android Central, Press Start, Gamereactor (Nate Fox, Jason Connell) | Valfritt: papper och löv som blåser mot målet (avsnitt 4.3), inte i första bygget |
| Dead Space | "No HUD, no cut scenes" (Schofield, Engadget 2008). Golvlinjen fann jag ingen källa för | Engadget | Ingen linje på marken. Den skulle vara en panel i världen |
| Räddningstjänst | Orange rök syns på dagen, ljus och bloss på natten | gissning, allmän kunskap om nödsignaler | Fyrarna byter från rök till ljus när det mörknar |

**Inte hittat:** originalets tider i Resident Evil 4, Valves exakta intensitetsvikter (bilderna säger bara "proportional"), Brays tröskelvärden. Mina tal i avsnitt 6 är därför mina val, märkta som gissning, och ska justeras mot spelad tid.

## 2. Principer

1. **Tempot ändras, inte svårigheten** (Booth). Dinosaurierna biter lika hårt hela kvällen. Det som ändras är hur ofta de kommer, hur många och vilka.
2. **Ingen poppar in i bild.** Varje ankomst sker utom siktlinje från både hjälten och kameran, 60 till 120 m bort, och hörs innan den syns.
3. **Allt som ska kommuniceras görs i världen.** Mål med ljus, rök och ljud. Tid med något som brinner ner, närmar sig eller tutar. Fara med ljud först. På skärmen finns bara uppdragets mål på en rad (avsnitt 4.4).
4. **En färg, en betydelse.** Kallt vitt ljus och orange rök: hit ska du. Rött: nödbloss (lockar dinosaurier). Varmt gult i en dörr: ett hus du kan gå in i. Guld: stjärnan, som aldrig får någon fyr.
5. **Folket skadas aldrig** (som i dag). En eskort misslyckas inte för att någon dör, utan för att följet sprids och båten eller helikoptern inte väntar.
6. **Döda förblir döda.** Bara städning av gamla kroppar långt bort och utom synhåll.
7. **Klocka som L4D, tak som Alien.** Regissören vet var hon är men ger dinosaurierna bara ett område att leta i.

## 3. Kvällens båge

Nio uppdrag i följd. Siffrorna i första kolumnen är räknade: gångavstånd mätt med bredden först över `nav.png` (hjältens bit, fyra grannar, så de överskattar med upp till cirka 30 % mot verklig väg) och tiden är skattad (gissning) för en spelare som dör en till tre gånger.

| # | Uppdrag | Plats | Väg dit (BFS) | Tid, skattad | Skymning k | Spänning |
|---|---|---|---|---|---|---|
| 1 | Nödblosset | Stortorget | 142 m från start | 3:00 | 0,00 | 2 |
| 2 | Helikoptern | Slottsbacken, sedan Slottsboden | 136 m, sedan cirka 90 m | 2:30 | 0,10 | 3 |
| 3 | Klockan | Storkyrkans port | cirka 55 m | 2:00 | 0,15 | 2 |
| 4 | Pharmarium | Stortorget till helikoptern på Slottsbacken | 137 m, sedan 136 m med följe | 3:30 | 0,25 | 3 |
| 5 | Draken | Köpmantorget, S:t Göran och draken | cirka 140 m | 2:30 | 0,35 | 3 |
| 6 | Radion | Storkyrkoskolan | 260 m | 3:30 | 0,50 | 3 |
| 7 | Barnet | Mårten Trotzigs gränd till Den Gyldene Freden | 76 m, sedan 79 m med barnet | 2:30 | 0,65 | 4 |
| 8 | Källaren | Den Gyldene Freden, 90 s | 0 | 2:30 | 0,80 | 5 |
| 9 | Båten | Tullgränd till Slussens färjeläge vid Skeppsbron | cirka 150 m med följe | 3:00 | 0,90 | 5 |
| | **Summa** | | cirka 1 250 m verklig väg | **cirka 25 min** | | |

Bågen:
- **Akt 1, lugnt till första kontakt (0 till 8 min):** sol, folk på gatorna, första ankomsten efter 20 s. Nödblosset blir en liten belägring. T. rex visar sig för första gången på Slottsbacken.
- **Akt 2, värre (8 till 18 min):** solnedgång. Följe över Stortorget, flockledaren, skolan inifrån, lyktorna tänds.
- **Akt 3, final (18 till 28 min):** skymning och sedan mörker. T. rex vid grändens mynning, strömmen går, huset hålls i 90 s, följet till båten med T. rex på kajen.

Regissörens cykler (avsnitt 6) ligger under uppdragen. Uppdragen bestämmer var och vad. Regissören bestämmer när och hur många.

## 4. Fyrarna

### 4.1 Strålkastaren vid uppsamlingsplatsen (`lamp`)

Det vanliga målet. I världen: räddningstjänsten har ställt ut strålkastare på stativ med ett elverk vid uppsamlingsplatserna och lämnat dem. Det förklarar varför ett ljus står där och varför det står mitt på ett torg.

| Avstånd | Syns och hörs |
|---|---|
| 200 m | På dagen (k under 0,3): en pelare av orange rök ur en rökburk vid stativet, cirka 30 m hög, som driver med vinden ovanför taken. Från skymningen: en blek, kallt vit ljusstråle rakt upp, 70 m hög, synlig i himmelsremsan mellan taken. Ingen dimma på den |
| 80 m | Strålen eller röken tydligt över takfoten. Basen skymd av husen. Elverket hörs inte än |
| 20 m | Stativet, en vit lampa som bländar lätt, en ljuscirkel på gatstenen (radie 2,5 m), elverket som brummar (`lamp_hum`, hörs inom 25 m). Strålen tonas till nästan inget nära, så den inte gör bilden vit |

Mått för bygget: kon med radie 0,35 m nertill och 1,6 m upptill, additiv, `depthWrite: false`, `fog: false`, färg #DDEBFF, opacitet 0,10 under 20 m, upp mot 0,35 vid 60 m och 0,45 längre bort, gungar ±3° med 0,1 Hz. Röken: 40 partiklar som stiger 1 m/s, lever 25 s, orange #E8792A, driver med samma vind som `wind_gust`.

### 4.2 De andra fyrarna

| Sort | Var | 200 m | 80 m | 20 m | Ljud |
|---|---|---|---|---|---|
| `flare` nödbloss | uppdrag 1, och som lockbete | röd rök över taken | rött sken på fasaderna runt torget | den sprakande lågan, gnistor, röd ljuspöl 20 m, stickan krymper medan den brinner | `flare_ignite`, `flare_burn` (loop) |
| `heli` helikopter | uppdrag 1, 2, 4 | rotorn hörs, röda och gröna lanternor och en vit blixt över taken | sökljusets kägla mellan husen, löv och damm | nedvinden rör dammet, dörren står öppen | `heli_rotor` (loop, dopplerfritt), `heli_flyby` |
| `window` SOS-ljus | uppdrag 4 | inget | en telefonlampa i ett fönster på andra våningen som blinkar ··· ––– ··· | dunkar mot dörren, dämpade röster | `door_bang`, folkets skrik genom lågpass |
| `statue` flockledaren | uppdrag 5 | ledarens djupa rop var 7:e s, och två eller tre rop som svarar runt omkring | rakt ner längs Köpmangatan: statyn i sitt sken och ledaren på sockeln mot himlen | sockeln, ledaren som är större och mörkare | `raptor_leader_call` (`raptor_call` sänkt 5 halvtoner) |
| `radio` | uppdrag 6 | strålkastaren vid skoldörren | det enda tända fönstret i skolan | radion på katedern som brusar, en röd lampa | `radio_static` (loop), `radio_squelch` |
| `phone` barnets lampa | uppdrag 7 | barnets skrik (en gång, manus) | inget, gränden syns inte | telefonlampan på trappstegen, barnet hukat | `people_scream_child` |
| `boat` båten | uppdrag 8 och 9 | mistluren hörs över hela ön | däckets strålkastare och lanternorna mellan husen ner mot vattnet | skrovet, landgången, varmt ljus inne | `boat_horn`, `boat_engine` (loop) |

Ljus som läggs i scenen ska finnas där från laddningen med styrka 0, som `roomLamp` i `main.js`, annars byggs figurernas shaders om när ett ljus tillkommer (`docs/slice-*` och TODO.md om stjärnans ljus). Alltså en `PointLight` (blosset) och en `SpotLight` (helikopterns och båtens sökljus) som återanvänds.

### 4.3 Valfritt, inte i första bygget

- **Vinden visar vägen** (Ghost of Tsushima): papper och löv som blåser längs kortaste vägen mot målet inom 30 m. Kostar en väg per sekund ur hjältens fält.
- **Lyktorna längs vägen** lyser 30 % starkare (Uncharted). Bara efter skymningen.

Båda är prov att göra om Kim tycker att det är svårt att hitta.

### 4.4 Det enda på skärmen

En rad med uppdragets mål, till exempel "Tänd nödblosset vid brunnen på Stortorget". Samma typsnitt, färg och skugga som kontrollraden, ingen ruta, 13 px, ovanför kontrollraden till vänster. Högst 45 tecken. Den tonas ut och in på 0,4 s när målet byts och syns bara under spel.

**Varför den behövs:** ljuset säger var men inte vad. "Ring i klockan" och "göm dig" går inte att säga med en ljusstråle. Allt annat, tid, fara och följe, syns i världen.

**Ingen klocka, ingen pil, ingen räknare.** Tid visas med blosset som brinner ner, rotorn som närmar sig, mistluren som tutar oftare och folket som kommer upp ur källaren ett i taget.

## 5. Uppdragen

Koordinater i spelets ram (x öster, z söder, meter, origo vid Stortorget, ur `city.json`). Varje uppdrag har en kontrollpunkt där Försök igen börjar.

### 1. Nödblosset (Stortorget)

- **Mål:** "Tänd nödblosset vid brunnen på Stortorget". Stå inom 3,5 m från brunnen (3,5, 4,2) i 2 s, så tänder hon blosset (klippet `pickup`). Sedan "Håll ut tills helikoptern kommer".
- **Fyr:** strålkastaren vid brunnen med orange rök (dagsljus). Efter tändningen: blosset.
- **Hot:** blosset lockar raptorerna (JWE). Två grupper kommer till torget: 2 raptorer efter 8 s från väster (Kåkbrinken), 3 efter 22 s från öster (Köpmangatan). Ingen T. rex.
- **Tid:** helikoptern kommer alltid 45 s efter tändningen. Rotorn hörs från 25 s, från nordost. Blosset brinner 50 s.
- **Lyckat:** helikoptern står över torget på 22 m. Nedvinden och rotorn skrämmer raptorerna inom 40 m (de flyr 40 m och vandrar), som klockan i Resident Evil 4. Sökljuset sveper över torget och svänger mot Slottsbacken, och helikoptern flyger dit.
- **Misslyckat:** bara om hon dör. Kontrollpunkt: starten (−80,5, 3,0).
- **Nästa:** helikoptern landar på Slottsbacken.
- **Före uppdraget:** de första 60 s är lugna. Folk strosar, och efter 20 s hörs den första ankomsten på håll (regissören).

### 2. Helikoptern (Slottsbacken)

- **Mål:** "Spring till helikoptern på Slottsbacken". Helikoptern svävar på 6 m över (80, −125).
- **Fyr:** helikoptern (sökljus mot marken, lanternor, rotor).
- **Hot:** när hon är inom 45 m från helikoptern visar sig T. rex. Den föds utom synhåll 70 till 110 m bort mot Skeppsbron, vrålar och springer uppför backen. Slottsbacken är öppen (mätt: fri sikt från (80, −125) till (195, −172), 124 m), så hon ser den komma på håll, som jätten i Resident Evil 4. Helikoptern stiger direkt till 40 m med sökljuset på T. rex och flyger bort mot nordost.
- **Mål 2:** "Göm dig i Slottsboden". Slottsboden har dörren vid (−8, −117), cirka 88 m bort. Hon springer 7,5 m/s och T. rex 5,5 m/s från 70 till 110 m bort: hon hinner, men knappt (räknat). T. rex bryter upp fasaden vid dörren och sticker in huvudet (avsnitt 7), letar enligt `hide.js` och ger upp.
- **Lyckat:** T. rex ger upp (`dino_gave_up`), eller den är över 60 m bort och har inte jagat på 10 s. Den går då till Stortorget och vaktar där (hem (0, 5), vandrar inom 20 m).
- **Misslyckat:** hon dör. Kontrollpunkt: Slottsbacken vid obelisken (40,6, −95,4). T. rex föds på nytt utom synhåll om den är död.
- **Nästa:** Storkyrkan ligger 54 m bort.

### 3. Klockan (Storkyrkan)

- **Mål:** "Ring i Storkyrkans klocka". Stå 3 s i portens nisch (−21,7, −65,2), och hon drar i repet. Sedan "Göm dig tills T. rex har gått förbi".
- **Fyr:** strålkastaren vid porten, och en varm lykta över porten.
- **Hot:** klockan ringer 8 slag på 20 s (`church_bell` från tornet (−25,9, 40, −80,4)). T. rex på Stortorget hör den och går till Storkyrkans gård (−15, −60). Om den ser henne jagar den. Gömställen nära: 1252 Souvenir (38 m), Sten Sture (38 m), Slottsboden (54 m), och Trångsunds hörn.
- **Lyckat:** T. rex står inom 12 m från (−15, −60) och har inte jagat på 5 s. Den blir kvar och lyssnar i 90 s. Skott inom 60 m drar den till sig (Alien).
- **Misslyckat:** hon dör. Kontrollpunkt: Slottsboden.
- **Nästa:** Stortorget är fritt.

### 4. Pharmarium (Stortorget till Slottsbacken)

- **Mål:** "Hämta folket i Pharmarium". Fem personer (vuxna och ett barn, inga äldre) sitter hukade inne i Pharmarium (dörren (10, 13)). Hon går in, de reser sig och följer henne. Sedan "Följ dem till helikoptern på Slottsbacken".
- **Fyr:** SOS-ljuset i fönstret och dunkandet. När hon kommer ut: helikoptern som återvänder och landar på Slottsbacken (80, −125). Rotorn hörs från nordost när uppdraget börjar.
- **Hot:** regissörens raptorer (spänning 3). T. rex lämnar kyrkan efter 90 s, eller tidigare vid skott inom 60 m, och går mot rotorljudet.
- **Tid:** helikoptern lyfter 150 s efter att hon kommit ut ur Pharmarium, eller direkt om T. rex kommer inom 25 m från den. Rotorn varvar upp de sista 15 s.
- **Lyckat:** minst 3 av 5 har gått ombord när den lyfter. Den flyger bort mot norr med dem.
- **Misslyckat:** färre än 3 ombord, eller hon dör. Kontrollpunkt: Stortorget (5, 10). Folket är tillbaka i Pharmarium.
- **Nästa:** flockledarens rop hörs från Köpmantorget.

### 5. Draken (Köpmantorget)

- **Mål:** "Döda flockledaren vid S:t Göran och draken".
- **Fyr:** ledarens rop och statyns sken (se 4.2). Köpmangatan är rak mellan Stortorget och Köpmantorget (x 28 till 148, z cirka −10, ur `city.json`), så statyn syns hela vägen.
- **Hot:** ledaren (en raptor med skala 1,3, mörkare, 4 träffar) står på sockeln vid (166,8, −12,3) och håller 12 till 18 m avstånd när hon kommer. Varje rop kallar 2 raptorer från 60 till 90 m bort, högst tre rop.
- **Lyckat:** ledaren dör. Tystnad: inga raptorrop på hela ön i 20 s. Raptorerna inom 60 m flyr 40 m. Regissören vilar i 60 s, och raptorernas ankomster kommer 1,5 gånger glesare i 3 minuter. Det är spelarens egen hand på regissören.
- **Misslyckat:** hon dör. Kontrollpunkt: Köpmangatan (130, −10). Ledaren lever kvar med sin skada.
- **Nästa:** strålkastaren vid Storkyrkoskolan syns i söder. Solen har gått ner.

### 6. Radion (Storkyrkoskolan)

- **Mål:** "Hämta radion i Storkyrkoskolan". Radion står på katedern i klassrummet längst in (86,9, 158,9).
- **Fyr:** strålkastaren vid skoldörren (104,5, 166,9), nu som ljusstråle. Inne: det enda tända fönstret och bruset.
- **Hot:** två raptorer går redan i skolan när hon är 60 m bort. De lyssnar, och ett skott inne avslöjar henne (redan i `dinos.js`). Gömställena i skolan gäller.
- **Lyckat:** hon tar radion (inom 1,2 m). Den brusar till, och 4 s senare svarar en mistlur långt bort från öster: båten kommer. 3 s senare skriker ett barn i Mårten Trotzigs gränd.
- **Misslyckat:** hon dör. Kontrollpunkt: Tyska brunnsplan (114,9, 130,2). Radion står kvar.
- **Nästa:** skriket.

### 7. Barnet (Mårten Trotzigs gränd)

- **Mål:** "Hämta barnet i Mårten Trotzigs gränd". Barnet sitter hukat på trappstegen (108,7, 230,9) med telefonlampan tänd. Sedan "Spring med barnet till Den Gyldene Freden".
- **Fyr:** skriket, sedan telefonlampan. T. rex syns vid grändens nedre mynning.
- **Hot:** T. rex går fram och tillbaka på Västerlånggatan vid grändens mynning. Den får inte plats i gränden (mätt: närmaste T. rex-ruta 5,8 m från mynningen) men sticker in huvudet så långt den når, cirka 4 m. Hon måste ta sig in från Prästgatans ände. När hon kommer ut på Järntorget bryter T. rex fram vid hörnet mot Västerlånggatan, med damm, raser och vrål (avsnitt 6.6). Freden ligger 40 m bort.
- **Lyckat:** barnet är inne i Den Gyldene Freden (dörren (167,6, 211,9)).
- **Misslyckat:** hon dör. Kontrollpunkt: Prästgatan vid grändens övre ände. Barnet tillbaka på trappan.
- **Nästa:** T. rex bryter upp fasaden vid Fredens dörr. Uppdrag 8 börjar direkt.

### 8. Källaren (Den Gyldene Freden)

- **Mål:** "Håll Den Gyldene Freden tills båten är här".
- **Händelse vid start:** strömmen går. Lyktorna inom 250 m slocknar i en våg från Järntorget och utåt på 4 s (`power_down`). Musiken faller till hotlagret.
- **Tid i världen:** sex personer kommer upp ur källaren, en var 12:e s, och ställer sig i det bakre rummet. Mistluren tutar vid 30 s (långt bort), 60 s (närmare) och 90 s (nära, båten har lagt till).
- **Hot (belägring, spänning 5):** 2 raptorer genom dörren efter 10 s, 3 efter 35 s, triceratopsen stångar upp dörren efter 45 s (avsnitt 7), 3 raptorer efter 60 s, T. rex sticker in huvudet genom fasaden efter 75 s (bett upp till 4 m in, så det gäller att stå längst in). Som stugan i Resident Evil 4 med den tunga fienden sist.
- **Lyckat:** hon lever efter 90 s.
- **Misslyckat:** hon dör. Kontrollpunkt: inne i Freden. Döda dinosaurier ligger kvar.
- **Nästa:** följet ut till båten.

### 9. Båten (Skeppsbron)

- **Mål:** "Följ med alla till båten vid Skeppsbron". Sju personer (sex plus barnet) följer henne genom Tullgränd (x 164 till 231, z 216 till 240) ut på Skeppsbron och till båten vid Slussens färjeläge, landgången vid (294, 226). Kajkanten går där vid x cirka 294 (räknat ur kajlinjen (324,3, 64,9) till (290,4, 244,7)).
- **Fyr:** båtens ljus och mistluren. Tullgränd är en gränd, så T. rex kommer inte in.
- **Hot:** T. rex kommer längs Skeppsbron från norr (född utom synhåll runt (265, 90), cirka 140 m) och är på kajen cirka 25 s efter att hon kommit ut ur gränden. Raptorer från söder (Slussen). Det är finalen med T. rex vid kajen.
- **Tid:** båten väntar. T. rex är klockan.
- **Lyckat:** hon går upp på landgången när minst 4 är ombord. Båten lägger ut, mistluren, T. rex vrålar på kajen. 4 s senare kommer slutskärmen.
- **Misslyckat:** hon dör. Kontrollpunkt: Tullgränds västra ände med de som inte gått ombord. De ombord är kvar.
- **Slut:** slutskärmen säger "Ni kom undan" och, om hon har hittat stjärnan, var den låg.

### Stjärnan

Mitt förslag: stjärnan får aldrig en fyr och ligger kvar på sitt gömställe hela kvällen. Hittar hon den under kedjan avslutar den inte rundan: stinger och `star_pickup` som i dag, sedan glimmar den på hennes jacka. Vid båten står den i slutet. Utan uppdrag (`?uppdrag=0`) är stjärnan målet som i dag. **Kims val:** stjärnan som tionde uppdrag, som epilog efter båten eller som här.

## 6. Regissören

### 6.1 Intensiteten

Ett tal I mellan 0 och 1 för hjälten (Booths "Survivor Intensity"). Vikterna är mina (gissning) och ska justeras mot spelad tid.

| Händelse | Ökning |
|---|---|
| Skada | + skada / 50 (raptor 12 ger 0,24, triceratops 25 ger 0,50, T. rex 35 ger 0,70) |
| En dinosaurie dör nära | + 0,15 · klämt(1 − (d − 5) / 20) (full inom 5 m, inget bortom 25 m) |
| En jagande dinosaurie inom 10 m | + 0,10 per sekund och djur, högst 0,30 per sekund |
| Ett anfall börjar mot henne | + 0,08 |
| Ett skott | + 0,01 |
| Ett skrik inom 20 m | + 0,02 |
| Avklingning | − 0,07 per sekund, **inte** när hon är "upptagen" |

Upptagen: någon dinosaurie jagar, laddar eller rusar och ser henne inom 25 m, eller anfaller henne just nu (Booths "Do NOT decay").

Räknat: två raptorer som jagar inom 10 m i 3 s ger 0,6, plus ett bett 0,24, alltså topp. Två raptorer skjutna på 8 m utan bett ger 0,26 plus närheten, cirka 0,85. En vanlig strid ger alltså en topp, ett lugnt promenerande ingen.

### 6.2 Faserna

| Fas | Regel | Ankomster |
|---|---|---|
| `build` | tills I ≥ 0,75 | fulla, enligt 6.3 |
| `sustain` | 3 till 5 s efter toppen | fulla |
| `fade` | tills I < 0,35 och hon inte varit upptagen på 2 s (det naturliga avbrottet) | inga nya jägare |
| `relax` | 30 till 45 s, eller tills hon kommit 60 m närmare uppdragets mål | bara på håll, enligt 6.4 |

Uppdragens scener (blosset, belägringen, T. rex som visar sig) går utanför faserna, som bossarna hos Valve. Regissören räknar intensiteten under dem men skickar inga egna ankomster när ett uppdrag har tagit över (`director.override`).

### 6.3 Ankomster (Kims "fler dinosar hela tiden")

- **Första** 20 s efter rundans början (TODO.md).
- **Mellanrum** = lerp(30 s, 8 s, p^0,8) · faktor för uppdragets spänning (1: 1,4, 2: 1,15, 3: 1,0, 4: 0,85, 5: 0,7).
- **p**, kvällens framsteg = klämt(max(rundans tid / 1 500 s, avklarade uppdrag / 9) − 0,1 · försök i nuvarande uppdrag, 0, 1).
- **Blandningen** (vikter): raptorer 1,0 − 0,45p, triceratops 0,15 + 0,25p, T. rex 0,10p. T. rex först efter att den visat sig i uppdrag 2, och högst en levande T. rex före uppdrag 5, två efter.
- **Grupper:** raptorer 2 till 3 (p < 0,4), sedan 3 till 4. Triceratops 1, och efter p 0,6 två i 30 % av fallen. T. rex 1.
- **Var:** 40 kandidater per försök, ur `spawn.dino_zones` inom 150 m och slumpade rutor med djurets bit. Godkänd om:
  - avståndet till henne är 60 till 120 m,
  - väggarna skymmer både från henne och från kameran (`nav.los` falskt för båda),
  - den inte är i ett rum och inte inom 25 m från uppdragets mål,
  - och, i 70 % av fallen, ligger bakom henne räknat mot uppdragets mål (Booth: 75 % bakifrån). Annars framför.
  - Ingen godkänd: försök igen nästa ruta, högst 10 rutor, sedan hoppa över.
- **Hörs först:** ett rop från platsen när den föds (`raptor_call`, `trike_bellow`, `trex_roar`).
- **Letar, vet inte:** 0,5 till 1,5 s efter födseln går gruppen till en punkt inom 8 m från hennes läge (`summon`), letar där som efter ett skott och vandrar sedan, om de inte ser henne (Alien).

### 6.4 Vila: mer dinosaurier utan strid

Kim vill ha fler dinosaurier hela tiden, och Valve stänger av allt under vilan. Kompromissen: under `relax` kommer var 20:e till 30:e s en ankomst på 90 till 150 m som inte jagar:
- 60 %: en hjord med 2 till 3 triceratops som går längs en bred gata (Skeppsbron, Slottsbacken), med synavståndet sänkt till 15 m i 30 s.
- 40 %: ett raptorpar som vandrar.
- Ett vrål långt bort.

Man ser och hör fler djur, men vilan förblir en vila. Bara om taket har plats för två till.

### 6.5 Taket och kropparna

- **Taket för levande inom 120 m:** 12 till att börja med (TODO.md), sedan satt efter mätning. Totalt högst 18 levande på ön. Över taket väntar ankomsterna.
- **Så mäts taket** (byggagentens uppgift): `?stad=hela&uppdrag=0&seed=1`, `__game.director.debugFill('raptor', n, [15, 40])` på Stortorget med en T. rex till, n = 6, 9, 12, 15, 18, 600 rutor var. Mät tid mellan rutor (p95) och CPU för update och render (p95). Taket = största n med p95 ≤ 18 ms mellan rutor och CPU p95 ≤ 8 ms på M3 Max i headless, gånger 0,75 för svagare datorer, aldrig under 8. Skriv talen i rapporten.
- **Kroppar:** döda förblir döda och återupplivas aldrig. Högst 10 kroppar i scenen. Fler: ta bort den äldsta som är minst 30 s död, över 60 m bort och utom synhåll (skymd från henne och kameran, eller utanför bildens frustum). Finns ingen sådan, behåll upp till 16. Aldrig en kropp i bild.
- **Återanvändning:** en borttagen dinosaurie läggs i en pool och kan födas igen som en ny ankomst, alltid utom synhåll.

### 6.6 Händelserna (dramat)

Högst en händelse per 60 s under `build`. Uppdragen kan begära vilken som helst direkt.

| Händelse | Vad som händer | Villkor |
|---|---|---|
| `bells` kyrkklockor | Storkyrkan eller Tyska kyrkan, den som är närmast, slår 3 till 5 slag. En ankomst följer 6 till 10 s senare. Klockorna betyder "de kommer", en regel spelaren lär sig | början av `build`, minst 90 s sedan sist. **Den nuvarande klockan på timer i `worldSounds()` tas bort**, annars betyder den ingenting |
| `trex_breach_street` T. rex genom en fasad | T. rex föds bakom ett hörn eller en grändmynning 20 till 35 m framför henne, utom synhåll. Damm, sten som rasar, skakning 0,3, vrål, och den kliver ut. Ett mörkt hål och stenbitar på fasaden vid hörnet | p > 0,4 och en T. rex får finnas. Uppdrag 7 begär den |
| `pack_run` flocken jagar folk förbi | 3 till 5 personer springer förbi henne längs gatan med 3 raptorer 6 m efter. Raptorerna driver folket i 6 s (ingen skada) och går sedan på henne om de ser henne | folk finns inom 80 m, `build` |
| `power_out` strömmen går | lyktorna inom 250 m slocknar i en våg, elbruset tystnar | en gång av regissören efter k 0,6, och i uppdrag 8 |
| `house_breakin` inbrott i butiken | hon har varit inne i samma hus i 25 s under `build`. Till dörren skickas en triceratops (som stångar upp den) om gatan utanför har triceratopsens bit inom 3 m, annars en T. rex (huvudet in) om den når, annars två raptorer. Gömställena gäller som förut | hon "campar". Booths vila är inte till för att stå inne |
| `alley_scream` skrik ur en gränd | ett skrik 30 till 60 m bort i en gränd. Hälften av gångerna sitter en person där som kan följas till närmaste dörr, och då vilar regissören direkt. Annars väntar två raptorer i gränden | `build`, folk finns |
| `herd` hjord på håll | som 6.4, men under `build` med fler djur | p > 0,5 |

### 6.7 Musiken

Musiken har lagren lugn, hot och jakt efter ett hottal (`sound.setThreat`, `docs/slice-musik.md`). Regissören lägger ett golv under det tal `main.js` redan räknar:

- `relax`: 0
- `build`: från 0 upp mot 0,30 över 20 s (hotlagret tonas in mellan 0,15 och 0,5)
- `sustain`: 0,55
- `fade`: från nuvarande ner mot 0 med 0,05 per sekund
- Uppdragens golv: blosset 0,45, belägringen i Freden 0,60, båten 0,70.

`G.threat` blir max(dagens värde, `director.musicFloor()`). Inga nya stingers.

### 6.8 Kvällen mörknar (`dusk.js`)

Skymningen k går mot uppdragets värde (tabellen i avsnitt 3) under 60 s.
- Solen: styrka · (1 − k)^1,5, färgen varmare mot 0,4 och sedan borta.
- Himlen (`hemi`): från (#DFE8F2, 1,25) till (#2A3550, 0,35).
- Exponeringen gånger lerp(1, 0,55, k). Ljuskartornas styrka gånger lerp(1, 0,35, k), också på delar som strömmas in senare.
- Himmel och dimma mot #1B2333.
- Lyktorna (materialet `lampglass` i delarnas `lanterns`-noder): tänds en och en under 20 s när k passerar 0,45, emissiv (1,0, 0,75, 0,45) · 2.
- `powerOut(x, z, r)` släcker dem i avståndsordning.

**Oprovat:** ljuskartorna är bakade med sol, så skuggorna från solen ligger kvar i mörkret. Det kan se ut som månsken eller som fel. Domaren är bildrutor vid k 0, 0,5 och 0,9 på Stortorget, Köpmangatan och Skeppsbron.

## 7. In i husen (TODO.md punkt 2)

Mekaniken bor i `dinos.js` och navet i minnet. Regissören och uppdragen begär den bara. Det här är beteendet som ska byggas av den som äger `dinos.js`:

- **Triceratopsen:** jagar den henne in i en butik och står inom 3 m från dörren, laddar den 0,75 s (som rusningen), rusar mot dörren och träffar: `trike_impact` och `door_smash`, skakning 0,25, damm och stenbitar. Sedan öppnas en dörr på 2,6 m i navet i minnet: rummets rutor där en skiva på 1,1 m får plats får bit 8, och en ruta på 2,6 × 1,0 m genom väggen vid dörren. Visuellt ett mörkt, ojämnt hål på fasaden (en dekal) och stenbitar på gatan. Att skära bort karmen i husets mesh kräver ändringar i delarna och är inte gjort.
- **T. rex:** får inte plats under taket på 3 m (alla 100 rum har taket 3,0, mätt). Den går till dörren, bryter upp fasaden (`facade_crumble`, damm, hål 3 m brett och 3,5 m högt), och sticker in huvud och hals. Kroppen står kvar på gatan. Bettet räknas från huvudet och når upp till 4 m in.
- **Gömningen gäller:** hukad på ett gömställe hittas hon bara enligt `hide.js`, och stoppavstånden 3,5 och 3,2 m gäller alla tre. T. rex biter aldrig någon den inte ser.
- **Kontroller i `ihop.mjs`** (TODO.md): en triceratops jagar in i Sol Art och kommer in; en T. rex vid en dörr når in med huvudet men går inte in.

## 8. Folket

- **Inte rädda av skott** (Kim): `shoot()` lägger inte längre något i `heard`, och `people.js` tar bort skottet som larmorsak. Då sprids ingen panik från ett skott via grannar heller, eftersom ingen blir rädd från början. Dinosaurier som jagar eller syns nära skrämmer som förut. Kontroll: 20 skott mitt bland folket utan dinosaurie nära ger 0 rädda.
- **Följe (uppdrag 4, 7, 9):** en person som följer henne går 2 m bakom och ±0,8 m åt sidan per plats i kön, i högst sin flyktfart. Hukar hon, hukar de. Är hon mer än 18 m bort i 4 s hukar de där de står, tills hon är inom 4 m.
- **Följet sprids:** en jagande dinosaurie inom 4 m, eller ett anfall inom 6 m, får personen att fly in genom närmaste dörr (dagens flykt). Den kommer ut igen när hon är inom 3 m och ingen jagande dinosaurie är inom 15 m. Ingen skadas.
- **Ombordstigning:** personen går till punkten och tonas bort på 0,5 s (helikopterns dörr, båtens landgång).

## 9. Spec för `director.js`

Ny fil, ingen three.js, så att den går att köra i node för simuleringen (avsnitt 11).

```js
export const DIR = {
  PEAK: 0.75, SUSTAIN: [3, 5], FADE_EXIT: 0.35, FADE_CALM: 2, RELAX: [30, 45], RELAX_TRAVEL: 60,
  HURT_PER_HP: 1 / 50, KILL: 0.15, KILL_R: [5, 25], NEAR_R: 10, NEAR_PER_S: 0.10, NEAR_MAX: 0.30,
  ATTACK: 0.08, SHOT: 0.01, SCREAM: 0.02, SCREAM_R: 20, DECAY: 0.07, ENGAGED_R: 25,
  FIRST: 20, INTERVAL: [30, 8], ROUND: 1500, MISSIONS: 9, RETRY_P: 0.1,
  TENSION: { 1: 1.4, 2: 1.15, 3: 1.0, 4: 0.85, 5: 0.7 },
  RING: [60, 120], AMBIENT_RING: [90, 150], AMBIENT_EVERY: [20, 30], BEHIND: 0.7, GOAL_CLEAR: 25,
  TRIES: 40, TRY_FRAMES: 10, SUMMON_JITTER: 8, SUMMON_DELAY: [0.5, 1.5],
  CAP_NEAR: 12, CAP_R: 120, CAP_TOTAL: 18,           // CAP_NEAR sätts efter mätningen (avsnitt 6.5)
  BODIES: 10, BODIES_HARD: 16, BODY_AGE: 30, BODY_FAR: 60,
  EVENT_GAP: 60, BELLS_GAP: 90, CAMP: 25,
  FLOOR: { relax: 0, build: 0.30, buildRamp: 20, sustain: 0.55, fadeRate: 0.05 },
};

export class Director {
  // nav: CityNav (los, okIdx, index, nearestOk); zones: level.data.spawn.dino_zones
  // spawn(type, x, z, opts) -> Dino, remove(d), sound: Sound, log: fn, rng: fn
  constructor({ nav, zones, rng, spawn, remove, sound, log }) {}

  reset(kind)                 // 'new': allt om, I = 0, fas build, p från 0
                              // 'retry': I = 0, fas relax 30 s, försök += 1 (p sänks 0,1 per försök)
  setMission(m)               // { index, tension, goal: {x, z}, floor, trexAllowed, noArrivals }
  override(o)                 // uppdragets scen tar över: { arrivals: false } eller { siege: { at, groups: [{ t, type, n, from }] } }
  release()                   // tillbaka till faserna
  request(name, opts)         // 'bells' | 'trex_breach_street' | 'pack_run' | 'power_out' | 'house_breakin'
                              // | 'alley_scream' | 'herd' | 'trex_reveal' | 'scare' | 'summon'
  ensureBoss(type, near)      // levande boss av typen, annars en ny utom synhåll nära `near`; returnerar Dino
  note(e)                     // { type: 'hurt', amount } | { type: 'kill', dino, d } | { type: 'shot' }
                              // | { type: 'scream', x, z } | { type: 'attack' } | { type: 'leader_dead' }
                              // | { type: 'inside', id } | { type: 'outside' }
  update(dt, ctx)             // ctx: { t, hero, dinos, view, playing }
                              // view: { x, z, sees(x, z) }, sees = skymd från kameran eller utanför frustum ger false
  musicFloor()                // golvet för G.threat
  get phase()                 // 'build' | 'sustain' | 'fade' | 'relax'
  get intensity()             // I
  state()                     // { phase, I, p, nextArrival, alive, near, bodies, arrivals, trace: [[t, I, phase]] }
  debugFill(type, n, ring)    // för mätningen av taket
}
```

**`update(dt, ctx)` gör i ordning:**
1. Upptagen eller inte (6.1). Närhetsökning och avklingning.
2. Fasbyte (6.2). `relax` slutar också när avståndet till `goal` minskat med 60 m sedan vilan började.
3. Ankomster (6.3, 6.4) om inte `override` säger annat och taket (6.5) har plats. Ett lyckat val anropar `spawn(type, x, z, { arrival: true })` per djur (1,5 m isär), spelar ropet och schemalägger `summon` efter 0,5 till 1,5 s.
4. Händelser (6.6) och `camp`-räknaren (inne i samma hus i 25 s under `build`).
5. Kropparna (6.5): räkna döda, städa med `remove(d)`.
6. Spara `trace` var 0,5 s (högst 4 000 punkter).

**Försök igen:** `reset('retry')`. Levande dinosaurier inom 50 m från kontrollpunkten tas bort (de står utom synhåll när hon föds), de andra vandrar. Döda ligger kvar. **Spela igen:** `reset('new')`, alla tas bort, nivåfilens `spawn.dinos` föds som i dag.

**`dinos.js` behöver** (den som äger filen bygger, regissören anropar):
- `d.summon(t, x, z)`: som `hear` men utan gränsen på 40 m och utan att avslöja henne: gå till punkten, leta (`search`) och vandra.
- `d.scare(t, x, z, s)`: spring bort från punkten 40 m under s sekunder, sedan vandra. Skott räknas inte under tiden.
- `d.leader = true`: skala 1,3, 4 träffar, mörkare färg, rop var 7:e s via `raptor_leader_call`, håller 12 till 18 m. Regissören kallar 2 raptorer per rop.
- `d.arrival`, `d.spawnedAt`, `d.removed`: fält för regissören.
- `d.breach(it)`: beteendet i avsnitt 7.

## 10. Spec för `missions.js` och `beacons.js`

### 10.1 `missions.js`

```js
export const MISSIONS = [ /* nio poster, tabellen nedan */ ];

export class Missions {
  // beacons: Beacons, director: Director, crowd: Crowd, level: CityLevel, hide: Hide
  // setLine(text): skriver raden #goal, onEnd(result): slutskärmen
  constructor({ level, scene, sound, beacons, director, crowd, hide, rng, log, setLine, onEnd }) {}
  start(index = 0)            // kör uppdragets setup(), flyttar hjälten till kontrollpunkten om index > 0
  update(dt, ctx)             // ctx: { t, hero, dinos, input }, stegets villkor, fyrarna, tider
  note(e)                     // { type: 'kill', dino } | { type: 'dino_gave_up', dino } | { type: 'inside', id }
                              // | { type: 'outside' } | { type: 'hero_died' } | { type: 'star' }
  retry()                     // tillbaka till nuvarande uppdrags kontrollpunkt, setup() igen
  reset()                     // Spela igen: uppdrag 1
  checkpoint()                // { x, z, heading } för resetRound
  get index(), get step(), get line(), get done()
  state()                     // { index, id, step, stepT, people: [{ id, state }], flags }
}
```

**Ett uppdrag i data:**

```js
{
  id: 'nodblosset', name: 'Nödblosset', place: 'Stortorget', tension: 2, dusk: 0.0, floor: 0.45,
  checkpoint: { x: -80.5, z: 3.0, heading: 154.3 },
  setup(M) {},                                      // fyrar, folk, boss, director.setMission(...)
  steps: [
    { line: 'Tänd nödblosset vid brunnen på Stortorget', type: 'reach', at: { x: 3.5, z: 4.2 }, r: 3.5, hold: 2,
      beacon: { kind: 'lamp', x: 7.0, z: 4.2 }, done(M) {} },
    { line: 'Håll ut tills helikoptern kommer', type: 'survive', time: 45, done(M) {} },
  ],
}
```

**Stegtyper:** `reach` (inom r i hold s), `survive` (tid), `pickup` (inom 1,2 m), `escort` (folk till en punkt, minst n), `kill` (en viss dinosaurie), `hide` (tills bossen ger upp eller är 60 m bort och lugn i 10 s), `wait` (ett villkor), `board` (hjälten på landgången med minst n ombord).

**De nio, för bygget:**

| # | id | Kontrollpunkt | Steg | Fyrar | Regissören |
|---|---|---|---|---|---|
| 1 | `nodblosset` | (−80,5, 3,0) | reach brunnen (3,5, 4,2) r 3,5 hold 2; survive 45 | lamp vid brunnen, sedan flare. heli: rotor hörs från 25 s, över torget på 22 m vid 45 s | override siege: raptor 2 från väster vid 8 s, raptor 3 från öster vid 22 s, ring 50 till 80 m, summon till blosset. Vid 45 s: request('scare', { x: 3.5, z: 4.2, r: 40, s: 6 }) |
| 2 | `helikoptern` | (40,6, −95,4) | reach (80, −125) r 45; hide i `slottsboden` | heli svävar på 6 m över (80, −125), lyfter till 40 m vid steg 2 och lämnar | request('trex_reveal', { near: (80, −125), from: 'skeppsbron', ring: [70, 110] }). Vid lyckat: bossens hem (0, 5), radie 20 |
| 3 | `klockan` | (−8, −117) | reach porten (−21,7, −65,2) r 1,5 hold 3; wait T. rex inom 12 m från (−15, −60) och inte jagat på 5 s | lamp vid porten, lykta över porten. Klockan 8 slag på 20 s | ensureBoss('trex', (0, 5)), summon den till (−15, −60). Den stannar 90 s, skott inom 60 m drar den |
| 4 | `pharmarium` | (5, 10) | reach dörren (10, 13) inne; escort 5 till heli (80, −125), minst 3 | window SOS på Pharmarium, heli landar på (80, −125) | tension 3. T. rex lämnar kyrkan efter 90 s eller vid skott inom 60 m och går mot rotorn. Heli lyfter 150 s efter att hon kom ut, eller när T. rex är inom 25 m |
| 5 | `draken` | (130, −10) | kill ledaren | statue vid (166,8, −12,3) | spawn ledaren på sockeln. Varje rop: 2 raptorer från 60 till 90 m, högst 3. Vid död: note('leader_dead'): relax 60 s, raptorer 1,5 gånger glesare i 180 s, scare inom 60 m |
| 6 | `radion` | (114,9, 130,2) | pickup (86,9, 158,9) | lamp vid skoldörren (104,5, 166,9), radio på katedern | 2 raptorer i skolans rum när hon är inom 60 m. Vid lyckat: mistlur långt bort från öster efter 4 s, barnskrik från (108,7, 230,9) efter 7 s |
| 7 | `barnet` | Prästgatan vid grändens övre ände | reach barnet (108,7, 230,9) r 2; escort 1 till Fredens dörr (167,6, 211,9) | phone på trappan | ensureBoss('trex'), patrull på Västerlånggatan vid grändens mynning (huvudet in 4 m). När hon når Järntorget: request('trex_breach_street', { at: 'jarntorget_vasterlanggatan' }). Vid lyckat: boss.breach(den-gyldene-freden) |
| 8 | `kallaren` | inne i Freden | survive 90 | boat: mistlur vid 30, 60 och 90 s | request('power_out', { x: 130, z: 252, r: 250 }). override siege: raptor 2 vid 10 s, 3 vid 35 s, trike breach vid 45 s, raptor 3 vid 60 s, T. rex breach vid 75 s. Sex personer upp ur källaren, en var 12:e s |
| 9 | `baten` | Tullgränds västra ände | escort 7 till landgången (294, 226), board minst 4 | boat vid kajen | tension 5. ensureBoss('trex', (265, 90)) utom synhåll, summon till kajen. Raptorer från söder. Vid lyckat: båten lägger ut, onEnd({ won: 'baten', star }) |

**Försök igen** anropar `missions.retry()`, sedan `resetRound(true)` med `missions.checkpoint()` i stället för nivåfilens start.

**`people.js` behöver** (den som äger filen bygger):
- `crowd.scripted(variants, at, { inside, pose })` ger `Person[]` hukade på platsen.
- `person.escort(hero)`, `person.stay()`, `person.board(x, z, done)`.
- `person.state === 'lost'` när följet spridits, och tillbaka till `escort` enligt avsnitt 8.

### 10.2 `beacons.js`

```js
export class Beacons {
  constructor(scene, sound, { pointLight, spotLight })   // ljusen skapas i main.js vid laddningen, styrka 0
  add(spec)          // { kind: 'lamp' | 'flare' | 'heli' | 'boat' | 'window' | 'radio' | 'statue' | 'phone', x, z, y, ... } -> id
  remove(id, fade = 1)
  get(id)            // handtaget: heli.fly(to, s), heli.hover(x, z, h), heli.leave(dir), heli.aim(x, z),
                     // boat.dock(x, z, heading), boat.depart(), boat.horn(gain), flare.left() -> s kvar
  setDusk(k)         // lamp byter från rök till ljus vid k 0,3, strålen starkare med k
  update(dt, { t, camera, hero })
  dispose()
}
```

Måtten står i 4.1 och 4.2. Allt utan dimma, additivt där det lyser, och utan nya ljus i scenen utöver de två som skapas vid laddningen.

### 10.3 `dusk.js`

```js
export class Dusk {
  constructor({ renderer, scene, sun, hemi, sky, fog })
  set(k, s = 60)            // mot k på s sekunder
  powerOut(x, z, r)         // lyktorna inom r släcks i avståndsordning på 4 s
  update(dt)                // också nya delars material (ljuskartor och lampglass) när de strömmats in
  get k()
}
```

### 10.4 `main.js`, per ruta och vid händelser

Ägaren av `main.js` lägger in det här vid ihopkopplingen. Uppdragen gäller bara med hela staden, eftersom målen ligger över hela ön.

```js
// importer
import { Director } from './director.js';
import { Missions } from './missions.js';
import { Beacons } from './beacons.js';
import { Dusk } from './dusk.js';

// URL: uppdragen på med ?stad=hela, av med ?uppdrag=0
const MISSIONS_ON = STAD_HELA && params.get('uppdrag') !== '0';

// i boot(), efter nivån, dinosaurierna, folket och Hide
const beaconLight = new THREE.PointLight(0xff3020, 0, 22, 2); scene.add(beaconLight);
const beaconSpot = new THREE.SpotLight(0xe8f0ff, 0, 90, 0.35, 0.5, 1.5); scene.add(beaconSpot, beaconSpot.target);
// (före compileAsync, så att programmen byggs med ljusen)
beacons = new Beacons(scene, sound, { pointLight: beaconLight, spotLight: beaconSpot });
dusk = new Dusk({ renderer, scene, sun, hemi, sky: SKY, fog: scene.fog });
director = new Director({ nav: level.nav, zones: level.data.spawn.dino_zones, rng, spawn: spawnDino, remove: removeDino, sound, log });
if (MISSIONS_ON) missions = new Missions({ level, scene, sound, beacons, director, crowd, hide, rng, log,
  setLine: (s) => setGoalLine(s), onEnd: (r) => endByBoat(r) });

// spawnDino och removeDino: poolen
function spawnDino(type, x, z, opts = {}) {
  const k = kinds[type]; if (!k) return null;
  let d = dinoPool.find((o) => o.type === type);
  if (d) dinoPool.splice(dinoPool.indexOf(d), 1); else { d = new Dino(k, rng); scene.add(d.model); }
  d.removed = false; d.model.visible = true;
  d.spawn(x, z, G.t); d.home = [x, z]; d.arrival = !!opts.arrival; d.spawnedAt = G.t;
  if (opts.leader) d.makeLeader();
  dinos.push(d); return d;
}
function removeDino(d) { d.removed = true; d.model.visible = false; dinos.splice(dinos.indexOf(d), 1); dinoPool.push(d); }

// i start(kind): efter resetRound()
director.reset('new'); if (missions) missions.start(0);

// i resetRound(keepDead): hjältens start
const s = missions ? missions.checkpoint() : spawn();

// i retry(): före resetRound(true)
director.reset('retry'); if (missions) missions.retry();
// i again(): före resetRound()
director.reset('new'); if (missions) missions.reset();

// i shoot(): ta bort heard.push(...) (folket blir inte rädda av skott)
director.note({ type: 'shot' });
// när ett skott dödar: director.note({ type: 'kill', dino: tgt, d: dist2(tgt.pos.x, tgt.pos.z, hero.pos.x, hero.pos.z) }); missions?.note({ type: 'kill', dino: tgt })
// i damageHero(n, dino): director.note({ type: 'hurt', amount: n })
// när ett anfall börjar mot henne (ctx.log 'dino_attack' eller i dinos.js): director.note({ type: 'attack' })
// i crowd.shout: director.note({ type: 'scream', x, z })
// i ctx.log för 'dino_gave_up': missions?.note({ type: 'dino_gave_up', dino })
// när hide.inside ändras: director.note({ type: hide.inside ? 'inside' : 'outside', id: hide.inside?.id }) och missions?.note(samma)
// i damageHero när hon dör: missions?.note({ type: 'hero_died' })
// när stjärnan tas: om missions, avsluta inte rundan, missions.note({ type: 'star' })

// i update(dt), efter updateCamera(dt) och crowd.update, före musiken
const view = { x: camera.position.x, z: camera.position.z, sees: (x, z) => inView(x, z) };
director.update(dt, { t: G.t, hero, dinos, view, playing });
if (missions) missions.update(dt, { t: G.t, hero, dinos, input });
beacons.update(dt, { t: G.t, camera, hero });
dusk.update(dt);
// hotet för musiken: dagens raw, sedan golvet
G.threat = Math.max(G.threat, director.musicFloor());

// i worldSounds(): ta bort Storkyrkans klocka på timer (klockorna är regissörens signal nu)

// inView(x, z): punkten (x, 1.5, z) i kamerans frustum och level.nav.los(kamera, punkt) sant
// window.__game: director: () => director.state(), missions: () => missions?.state(), och debugFill för mätningen
```

**`index.html`:** `<p id="goal" hidden></p>` före `#keys`. CSS som `#keys` (färg, skugga, ingen ruta), `font-size: 13px`, `bottom: 38px`, `transition: opacity .4s`. `setGoalLine(s)` sätter texten och tonar. Slutskärmen `#won` får rubriken "Ni kom undan" när båten avslutar, och stjärnans rad om hon hittat den.

## 11. Domare

Jag bedömer inte min egen design. Domarna:

1. **Simuleringen** (ny, `tools/drama/sim_director.mjs`, node utan three): regissören mot en påhittad hjälte som går mot uppdragens mål i 25 minuter, med påhittade strider (skada och dödade efter en enkel modell). Kontroll: minst fyra cykler build, sustain, fade, relax, varje vila 30 till 45 s eller avbruten av vägen, och intensitetskurvan som bild. Domaren är kurvan mot Booths form, inte min känsla.
2. **`ihop.mjs`** (ägaren lägger till):
   - efter 180 s speltid har minst 6 nya dinosaurier kommit (TODO.md),
   - ingen ankomst syns i bild under sin första sekund (projicerad och med siktlinje),
   - aldrig fler levande inom 120 m än taket,
   - inga döda återupplivas (id och `dead` före och efter Försök igen),
   - 20 skott bland folket utan dinosaurie nära ger 0 rädda,
   - triceratopsen kommer in i Sol Art, T. rex når in med huvudet men går inte in.
3. **Uppdragsröktest** (`?uppdrag=test`): en bot med `__game.teleport` och odödlighet klarar uppdrag 1 till 9 i ordning, och varje uppdrag rapporterar lyckat.
4. **Bildrutor** (kontaktark): varje fyr från 200, 80 och 20 m, skymningen vid k 0, 0,5 och 0,9, T. rex genom fasaden, triceratopsen genom dörren. Tittade på av byggagenten och sedan av Kim.
5. **Bildtiden** med belägringen i uppdrag 8 igång (taket fullt plus folk plus två ljus), p95.
6. **Kim och barnen spelar.** Det är den riktiga domaren för dramat. `director.state().trace` och tiden per uppdrag loggas, så att en spelad kväll går att jämföra med simuleringen.

## 12. Nya tillgångar

**Ljud** (inget hämtat, sök i Kenney, OpenGameArt CC0, Wikimedia Commons, annars syntes i `tools/audio/sfx/`): `lamp_hum` (elverk), `flare_ignite`, `flare_burn`, `heli_rotor`, `heli_flyby`, `boat_horn`, `boat_engine`, `power_down`, `door_bang`, `door_smash`, `facade_crumble`, `radio_static`, `radio_squelch`, `raptor_leader_call` (ur `raptor_call`, sänkt 5 halvtoner, inget nytt verk).

**Modeller** (Blender, enkla): stativ med strålkastare och elverk, nödbloss, radio, en helikopter och en båt (sök CC0 på Poly Pizza först, inte kontrollerat om det finns), sockel med en förenklad S:t Göran-skulptur (statyn finns troligen inte i delarna, inte kontrollerat).

## 13. Öppet och Kims val

- **Stjärnan:** som här (aldrig fyr, slutet nämner den), som tionde uppdrag eller som epilog.
- **Skymningen:** bakad sol i mörker kan se fel ut. Ser den fel ut finns två vägar: baka en kvällsvariant av ljuskartorna (dubbel storlek, cirka 31 MB till) eller låta kvällen stanna vid solnedgång (k högst 0,5) och låta strålkastarna bära finalen.
- **Ledaren och T. rex kan dö.** Med 4 och 6 träffar är de lätta att döda (Kim ville färre skott). Uppdragen klarar det med `ensureBoss`: en ny T. rex kommer utom synhåll. Det stämmer med "mer dinosar".
- **Helikoptern och båten** finns inte som modeller. Utan dem faller uppdrag 1, 2, 4, 8 och 9.
- **Intensitetens vikter, tiderna och taket** är mina val och oprövade. Bara Booths faslängder (3 till 5 s, 30 till 45 s) har en källa.
- **Tyska kyrkans och Storkyrkans torn** finns troligen inte som höga torn i delarna (höjder saknas enligt `docs/stan-karta.md`). Klockorna hörs ändå från rätt plats.
- **Mätt:** gångavstånden (BFS över `nav.png`), siktlinjen över Slottsbacken, att T. rex inte når in i Mårten Trotzigs gränd, var kajkanten går, vilka hus som ligger nära målen. **Tittat på:** kartan `docs/uppdrag-karta.png`. **Inte provat:** allt i spelet. Ingen kod är skriven, inga bildrutor ur spelet finns.
