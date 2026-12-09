# Skärgården: Dinostaden som öar man åker färja mellan (plan 2026-11-21)

Kim 2026-11-21: "gör ett nytt spel som ser typ likadant ut fast man är på en bondgård med massa djur och så gör man olika uppdrag på gården som att plöja och baka kakor och varje uppdrag är ett minigame. man ska komma till det spelet om man åker djurgårdsfärjan till skeppsholmen och där ska gården finnas. så det blir inte ett nytt spel utan mer som en ny del av dinostaden lite grann som gta." Sedan: "bygg den större versionen".

## Den större versionen

Stockholm som en skärgård av områden, där färjan binder ihop dem. Gamla stan med dinosaurierna är det första området och gården på Skeppsholmen det andra. Allt som byggs för gården byggs så att nästa ö bara är data och uppdrag:

| Del | Vad | Var |
|---|---|---|
| Område | En ö med egna delar, ljuskartor, navkarta, interiörer, uppdrag och regissörsinställningar. Gamla stan flyttas inte; ett nytt område får `assets/regions/<id>/` med samma format som `assets/city/` | `web/src/region.js` (ny), `city.js` får en bas-URL i stället för fast `/assets/city/` |
| Färjan | Bryggan i ett område, en tur över vattnet medan nästa område laddas och det förra släpps, och bryggan på andra sidan. Turen är laddskärmen: hon står på däck, kameran fri, staden i silhuett | `web/src/ferry.js` (ny), båten ur uppdrag 8–9 som utgångspunkt |
| Sparande | Vilka områden som är öppna, uppdragen klarade per område, stjärnor, hjälten. I `localStorage` med try/catch, spelet går utan | `web/src/save.js` (ny) |
| Uppdragstyper | Ett minispel är ett steg av en ny typ, `minigame`, med eget läge för kontrollerna och egen poäng; resten av uppdragssystemet (fyrar, rader, försök igen) som förut | `missions.js` steg `minigame`, `web/src/minigames/<namn>.js` |

Djurgårdsfärjan går i verkligheten Slussen, Skeppsholmen, Allmänna gränd (allmän kunskap, inte kollat mot SL). Slussen ligger strax söder om Skeppsbron, där båten lägger till i uppdrag 9, så bryggan i Gamla stan hamnar vid Skeppsbrons södra ände. Allmänna gränd (Djurgården, Gröna Lund) är den naturliga tredje ön.

## Skeppsholmen och gården

Kim svarade inte på de två frågorna 2026-11-21 och sa "bygg den större versionen"; mina förslag gäller tills han säger annat:
- **Ön är den riktiga** (OSM, Lantmäteriets höjdmodell, Blender och bakat ljus som Gamla stan): af Chapman vid kajen, Skeppsholmskyrkan, de låga marinhusen. Gården ligger på den öppna marken mitt på ön: ladan, boningshuset med kök (en interiör), hagar och en åker.
- **Dinosaurierna kommer i skymningen.** Dagen är lugn och minispelen spelas utan hot. Ett uppdrag är att få in djuren i ladan innan de kommer.

Djur: ko, häst, gris, får, höns, hund. Quaternius har animerade djur under CC0 (inte kollat vilka klipp som finns, gör det först).

## Minispelen

Varje minispel får en domare utanför oss: ett automatiskt test som spelar det med en bot och mäter att det går att klara och att poängen svarar på hur väl det spelas (en dålig bot ska få sämre poäng än en bra).

| Uppdrag | Minispel | Kontroller | Poäng |
|---|---|---|---|
| Plöja | Kör traktorn längs åkern och håll fåran rak | styr vänster/höger | avvikelse från linjen, tid |
| Baka kakor | Blanda, kavla, stick ut, ta ut ur ugnen i rätt ögonblick | tryck i takt, dra, släpp | hur nära rätt ögonblick |
| Mjölka | Tryck i takt med kon | växla två tangenter i rytm | jämnhet |
| Samla ägg | Leta ägg i höet innan tiden går ut | gå och plocka | antal |
| Valla får | Styr flocken in i fållan med hunden | hunden går, fåren flyr från den (boids) | tid, får kvar ute |
| Fånga grisen | Jaga en gris som smiter | spring, kasta dig | tid |
| Få in djuren | Skymningen kommer, djuren in i ladan före dinosaurierna | som valla, med raptorer | djur inne |

## Ordning (före 2026-11-21 kväll, ersatt av Ny ordning nedan)

1. Område och färja med Gamla stan och en tom testö (bara mark och vatten), så att överfarten, laddningen och sparandet går att mäta: laddtid, minne före och efter, inga läckor efter tio turer.
2. Skeppsholmen byggd som Gamla stan (`tools/slice/`, `blender/city_build.py` med en ny utbredning).
3. Gården och djuren.
4. Minispelen ett i taget, var och ett med sitt test.
5. Skymningen och dinosaurierna på gården.

## Narrativet och profilerna (Kim 2026-11-21, kväll)

Kim: "man gör 5 uppdrag i gamla stan. det sista är att ta dom där människorna till båten och fly till skeppsholmen och gården, då blir det ett narrativ. Sen är det upplåst för evigt i ens profil. vi behöver sån där new game / continue saved game hantering och profiler."

Det ändrar ordningen: färjan är inte en ö-hoppare man går till, den är slutet på Gamla stan. Båten i uppdrag 9 ligger redan vid Djurgårdsfärjans riktiga hållplats (OSM nod 7161105018, Slussen, i spelets ram (303, 226); uppdragets kaj är (294, 226)). I stället för slutskärmen kör båten iväg med henne och folket, och överfarten är laddningen.

**Fem uppdrag, byggda 2026-11-21** (Kim: "kör"), se avsnittet Fem uppdrag nedan. Förslaget som det stod: Nödblosset (Stortorget, första mötet), Pharmarium (samla folket), Radion (radion säger att Djurgårdsfärjan går från Slussen), Källaren (håll Den Gyldene Freden tills båten kommer), Båten (alla ombord, fly). Bort: Helikoptern, Klockan, Draken, Barnet. Koden för dem ligger kvar i `missions.js` och kan bli sidouppdrag senare.

**Färjeleden ur OSM** (`src_assets/skargarden/osm_skargarden.json`, Overpass 2026-11-21): Djurgårdsfärjan 82 (väg 33114587) är 1 319 m från Slussen (303, 226) till Skeppsholmen (1046, 3). Allmänna gränd ligger på (1348, 112). Skeppsholmens strandlinje kom inte med i frågan (ön är troligen en multipolygon utan place=island) och hämtas i nästa steg.

**Profiler och sparande.** Standardmönstret för webbspel:
- Titelskärmen: Fortsätt (senaste profilen, senaste kontrollpunkten), Nytt spel, Byt profil. En profil är namn, hjälte och framsteg: klarade uppdrag, öppna öar, stjärnor, senaste kontrollpunkt.
- Autospar vid varje uppdrags kontrollpunkt (de finns redan, `checkpoint` per uppdrag i `missions.js`) och när hon kliver av färjan.
- Sparfilen har ett schemanummer och en `migrate()` per version, så att gamla profiler överlever att spelet ändras.
- IndexedDB (via `idb-keyval`, under 1 kB) i stället för localStorage, och `navigator.storage.persist()`.

Premissen "upplåst för evigt" håller inte med bara lokal lagring: Safari raderar allt ett skript sparat (localStorage och IndexedDB) efter sju dagar utan att sajten använts, om spelet inte lagts på hemskärmen (WebKits ITP, blogginlägget "Full Third-Party Cookie Blocking and More", mars 2020; en källa, primär). På Kims iPad eller iPhone försvinner profilen alltså efter en vecka utan spel. Förslag: lokal profil som grund och en kopia i molnet (Supabase, anonym inloggning, en rad per profil) med en kort profilkod ("DINO-4821") för att hämta profilen på en annan enhet. Molndelen kräver ett Supabase-projekt, som Kim säger ja till.

## Ny ordning

1. Profiler och sparande (`save.js`, titelskärmens Fortsätt, Nytt spel och Byt profil), med ett test som sparar, laddar om sidan och fortsätter på rätt kontrollpunkt.
2. Fem uppdrag i stället för nio, med Båten som final.
3. Område och färja: båten i Båten blir Djurgårdsfärjan som går 1,3 km längs den riktiga leden; Gamla stan släpps och en testö laddas under överfarten. Mät laddtid, minne och läckor efter tio turer.
4. Skeppsholmen byggd som Gamla stan, sedan gården, djuren och minispelen ett i taget.

## Hjältinnan och vapnen (Kim 2026-11-21)

- En hjältinna, ingen kille ("låt oss bara ha en hjältinna, ta bort mannen"). Spelas mest av barn. Förslaget att hon blir 15 år och att spelet blir en uppväxtberättelse som börjar i Gamla stan och fortsätter till Skeppsholmen är inte beslutat.
- Senare samma kväll: två vanliga 15-åringar att välja mellan på titelskärmen, en tjej och en kille, i stället för den vuxna hjältinnan ("Dom ska inte se heroiska och tuffa ut utan är vanliga människor"). Titelskärmen visar dem utan pistol.
- Pistolen stannar i Gamla stan, eftersom spelet började så. Från Skeppsholmen och framåt: inga vapen ("framåt vill jag inte ha vapen"). Gården, djuren och minispelen byggs utan att något skjuts; dinosaurierna i skymningen på gården hanteras genom att gömma sig, leda djuren in och stänga dörrar.
- 2026-11-21 sent: pistolen är borta ur Gamla stan också ("det funkar inte med barn och vapen", sedan "gör så att man skjuter nerfguns istället och dinosarna vänder sig om och springer bort för evigt när dom blir skjutna"). Hon har en leksaksblaster med skumpilar, orange, blå och gul plast, utan något märkes namn eller form (`blender/heroes.py` `make_blaster`, noderna `Pistol` och `Muzzle` som förut). Pilen flyger i en båge, studsar av och ligger kvar några sekunder (`web/src/foam.js`). En raptor ger upp efter en pil, en triceratops efter två, T. rex efter tre: den hoppar till, vänder och springer bort, och när den är 30 m bort och utom synhåll (eller efter 14 till 28 s) lämnar den spelet för gott. Ingen dör, inget blod. Ljuden är egen syntes (`tools/audio/sfx/blaster_sfx.py`), pfft hörs 14 m (pistolen 40 m). Regissören och uppdragen räknar `scared_off` som de räknade `kill`. `?vapen=pistol` ger pistolen, blodet och döden som förut. Skeppsholmen förblir utan blaster (`minigames/kit.js` gömmer allt med `Pistol` i materialnamnet).

## Fem uppdrag och slutet vid kajen (byggt 2026-11-21)

En hjältinna, och kvällen är hennes uppväxt: i första uppdraget är hon ensam och jagad, i sista följer folket henne. Vägen går åt ett håll över ön, från Stortorget till kajen vid Slussen, och kvällen mörknar med den (`dusk` 0; 0,2; 0,4; 0,6; 0,75).

| # | Uppdrag | Plats | Vad som händer | Raderna |
|---|---|---|---|---|
| 1 | Nödblosset | Stortorget | Hon tänder blosset och håller ut. Helikoptern kommer, T. rex ryter bakom taken och helikoptern vänder. | Tänd nödblosset vid brunnen på Stortorget · Håll ut tills helikoptern kommer · Helikoptern vände. Nu får du klara dig själv |
| 2 | Pharmarium | Stortorget | Fem gömmer sig i Pharmarium (SOS i fönstret). Hon leder dem till StorkyrkoStorkyrkoskolans ingång. | Någon gömmer sig i Pharmarium. Hämta dem · Led dem till Storkyrkoskolans ingång |
| 3 | Radion | Storkyrkoskolan | Radion längst in i skolan, en raptor där och två till vid dörren. Radion säger vart de ska. | Hämta radion längst in i skolan · Radion: Djurgårdsfärjan går från Slussen · Radion: Göm er nära kajen tills båten kommer |
| 4 | Källaren | Den Gyldene Freden | Hon leder dem nerför Österlånggatan till krogen och håller den i 90 s medan färjan kommer in från Saltsjön (mistluren 30, 60 och 88 s). Två till kommer upp ur källaren. | Ta alla till Den Gyldene Freden · Håll Den Gyldene Freden tills båten kommer |
| 5 | Båten | Slussen | Alla ner till kajen. Sedan stillheten vid vattnet (`harbour.js`), SKEPPSHOLMEN, ombord och iväg. | Ut till kajen vid Slussen, båten kommer · (ingen rad i stillheten) |

Helikoptern, Klockan, Draken och Barnet är avstängda men ligger kvar i `missions.js` som `MISSIONS_NIO` (testsidan `tests/uppdrag.html` kör dem). Sparandet har schema 2: en checkpunkt i de nio flyttas till närmaste av de fem, den tidigare vid lika (`save.js` `fiveFromNine`).

**Titlarna** (`announce.js`): Wipeout Stockholms stadsdelstitlar (ENTERING, `#district`): Orbitron 900 i clamp(34 px, 5,4vw, 78 px) med Rajdhani 700 över och under, in från vänster snedställd och suddig, still, ut åt höger. I stället för neon är bokstäverna fyllda med fasadernas sandsten (`city/tex/stone_detail.webp`) med en huggen skugga. 2,6 s, sedan bort. Inte vid Försök igen.

**Stillheten vid kajen** (`harbour.js`, Kims bild: "hon står nere vid båten och väntar på att den ska komma och att hennes hår blåser i vinden och måsarna skriar och man förstår att ett nytt äventyr väntar"): när hon och minst fyra av folket är vid kajen skräms dinosaurierna bort och hålls borta, musiken tonas ut, ingenting syns på skärmen (fasen `harbour`). Ett varmt sken lågt över Saltsjön där färjan kommer ifrån, med en glittrande väg på vattnet, så att färjan kommer in i motljus mot sitt eget sökljus. Kameran glider in från hennes sida till över axeln (17 s) och drar sig bakåt och uppåt när färjan ligger vid kajen. Håret rör sig i vinden (vertexskugga på hårmeshen, viktad från hjässan). Sex måsar cirklar över kajen och skriar (Rango Mangos CC0-inspelningar från OpenGameArt), vattnet kluckar mot kajen, färjans mistlur långt ut. Vid kajen: SKEPPSHOLMEN, sedan går folket ombord och färjan lägger ut under slutskärmen. Finns färjan i spelet (`window.__game.ferry`, `ferry.js` och `region.js`) går folket ombord, scenen lämnar tillbaka spelet och uppdragets slut (`main.js` `endByBoat`) låter färjan ta henne över.

- Ändrat 2026-11-21 kväll: två huvudpersoner att välja på titelskärmen, en 15-årig flicka och en 15-årig pojke. "Dom ska inte se heroiska och tuffa ut utan är vanliga människor."
- Ändrat 2026-11-21 natt: inga vapen alls, inte heller i Gamla stan ("det funkar inte med barn och vapen"). Pistolen ersätts av handbloss: hålla upp skrämmer raptorer och triceratops, kasta lockar bort dem; ingen dinosaurie dör. T. rex göms man för. `?vapen=pistol` ger det gamla för jämförelse.
- Löpningen ska vara ett barns, som pojken i ICO: kortare steg, högre takt, lösare armar.
- Ändrat igen 2026-11-21 natt (Kim): "gör så att man skjuter nerfguns istället och dinosarna vänder sig om och springer bort för evigt när dom blir skjutna." Leksaksblaster med skumpilar (inte Nerfs namn eller logga), en träffad dinosaurie springer bort och kommer aldrig tillbaka. Ersätter handblosset.

## Färjan efter tidtabell (Kim 2026-11-22: "man ska kunna åka båt över")

Djurgårdsfärjan går av sig själv fram och tillbaka mellan Slussen och Skeppsholmen (`ferry.js`, tidtabellen; `game/ferryflow.js` slår på och av). Hon ligger 30 s vid bryggan där hjältinnan är (10 s vid den andra, där ingen ser), tutar kort 10 s före avgång, tutar igen och lägger ut, går leden och lägger till på andra sidan. Utom synhåll (mer än 300 m från hjältinnan) går den tomma färjan fortare, upp till fyra gånger vid 700 m, så att en missad färja är tillbaka på ungefär en minut; motorn hörs inom 160 m som uppdragsbåtens.

- **Ombord:** hon går fram till landgången medan färjan ligger vid kaj (samma `atGangway` som förut), går över landgången och pontonen till akterdäcket, och färjan går inom 3 s (eller när liggtiden är ute, om det är tidigare). Överfarten är som förut: områdena byts ute på vattnet, och hon kliver av på andra sidan. Står hon kvar vid landgången när färjan går, kliver hon på nästa gång den ligger där.
- **Var och när, utan rutor på skärmen:** där färjan går, en grind på kajen tvärs över landgången, öppen bara medan färjan ligger där (den svänger in över kajen), och en skylt bredvid med en äggklocka (rött är tiden kvar, hela urtavlan 2 min): GÅ OMBORD, "går om 25 sek" medan hon ligger vid kaj; NÄSTA FÄRJA, "kommer om 1 min" annars. En stängd grind håller henne borta från landgångens topp.
- **Går hela tiden, från första uppdraget** (Kim 2026-12-06: "båten till skeppsholmen ska gå hela tiden. man behöver inte låsa upp något"): färjan, grinden och skylten finns vid Slussen från start, och bara `?farja=0` stänger den (`game/ferryflow.js` `skeppsholmenOpen`). Förut fanns den först efter Båten. Medan en uppdragsbåt ligger vid bryggan (Källaren, Båten) står tidtabellen still som förut. Lämnar hon Gamla stan mitt i ett uppdrag börjar det uppdraget om när hon kommer tillbaka.
- **Uppdragen fortsätter där hon var:** när hon åker sparas var områdets uppdrag var (`W.areaMissions`, och utan den sessionen profilens kontrollpunkt per område), och när hon kliver i land startar uppdraget där igen (som Fortsätt, från uppdragets kontrollpunkt). Är alla områdets uppdrag klara (Gamla stan efter Båten, gården efter gryningen) går hon fritt där utan uppdrag. Förut började Gamla stan om från Nödblosset när hon kom tillbaka.
- **Mätt:** `web/scripts/farja_tur.mjs` (inte ett test, skriver ut): hon väntar vid grinden, går ombord, åker över, kliver av, går undan och tillbaka och åker hem, `TURER` gånger, med JS-heapen efter skräpsamling och GPU:ns räkningar efter varje tur; `LAST=1` med `EXTRA='&farja=0'` prövar den stängda bryggan (ingen färja, grind eller skylt), `SNABB=1` hoppar över den tomma färjans varv. Bilder i `blender/cache/farja/`.

## Gången på däck (Kim 2026-12-01: "man ska kunna gå runt på båten när man åker över")

Under överfarten går hon själv på färjans däck. Förut stod hon still på akterdäck med fri kamera.

- **Däcket:** salongen midskepps är smalare än förut (3,8 m i stället för 5,4), så att det finns ett sidodäck på var sida (cirka 1,2 m brett), och de fyra bänkarna längs relingarna är två bänkar mot salongens gavlar: de stängde annars sidodäcken. Akterdäck och fördäck är öppna. Samma modell är uppdragsbåten i Båten (`buildFerry`).
- **Kollisionen:** `ferry.js` `deckClamp` håller henne innanför brädgången (relingen), utanför salongen och bänkarna, i färjans egen ram. Hennes plats sparas i den ramen (`ferry.deck`), så hon följer med när färjan går och svänger; hennes egna steg räknas i världen med däckets kanter som väggar (`_onDeck`).
- **Styrningen:** W A S D som kameran ser det, eller spaken på iPad (spaken syns nu också på färjan); pilarna, musen eller ett drag vrider vyn. Kameran kommer runt bakom henne när hon går (`FERRY.CAM_FOLLOW`), och när salongen står i vägen går den in mot henne i stället för att lyftas över taket.
- **I land:** när färjan lagt till går hon själv i land därifrån hon står: runt salongen längs sidodäcket på kajsidan, över pontonen och landgången.
- **Områdesbytet** sker ute på vattnet som förut (40 % av vägen). `?farjetid=` och `?farja=` fungerar som förut.
- Rattarna står i `FERRY` överst i `ferry.js`: `SALOON`, `BENCH`, `RAIL`, `CAM`, `CAM_FOLLOW`, `LOOK_KEYS`.

## Svanödlan (Kim 2026-12-01: "det ska komma en enorm svanödla som man ska mata med tårta (som ett minigame) när man åker båt")

En enorm, snäll svanödla (plesiosaurie) kommer upp bredvid färjan ute på vattnet. Ingen fara, inga vapen.

- **När hon kommer** står i `SVANODLA` överst i `web/src/svanodla.js`, att ändra: `FORSTA: true` (första överfarten alltid), `CHANS: 0.35` (sedan ungefär var tredje överfart), `VAR: 0.16` (hur långt ut, som andel av vägen; områdena byts vid 0,40), `VANTA: 12` (sekunder hon väntar innan matningen börjar av sig själv), `TARTBITAR: 8`, `LANGD: 1.6` (hennes storlek; 1 är 16,5 m), målradens text. Hur många gånger profilen sett henne sparas (`profil.svanodla = { seen, fed, best }`, schema 6 med migrering). `?svanodla=1` varje överfart, `?svanodla=0` aldrig; under automatisering (testerna) kommer hon bara med `?svanodla=1`, som berättelsen, så att testernas överfarter är som förut.
- **Vad som händer:** färjan saktar in till nästan stilla (`ferry.hold`, aldrig förbi platsen där områdena byts), vyn vänder sig mot aktern, hon stiger ur vattnet vid akterns sida med en guldtriangel över huvudet, och målraden säger "En svanödla! Gå till relingen i aktern och ge henne tårta". När hjältinnan kommer till relingen där (eller efter 12 s) börjar minispelet `minigames/svanodla.js`. Efteråt dyker hon ("Svanödlan dyker. Hej då!"), färjan går vidare och områdena byts som vanligt.
- **Minispelet** (på ramverket i `kit.js`): hon står vid relingen med en tårta på ett litet bord. Svanödlans huvud vaggar från sida till sida. ← → flyttar ringen dit biten ska, mellanslag kastar; eller ett tryck där biten ska; eller pilknapparna och tårtknappen. Huvudet går mot en bit i luften, så det behöver inte vara exakt. Fångad bit: "Mums!", smulor och hjärtan. Miss: "Plask!", inget mer. Åtta bitar. Poäng 0,15 + 0,85 gånger andelen fångade; stjärnor vid 0,25, 0,55 och 0,85. Rattarna i `MATA` överst i filen (`FLY_S`, `CATCH_R`, `HEAD_V`, `SWAY`, `SWAY_S` med flera). Bra bot (ringen till huvudet, sedan kast) 8 av 8, 3 stjärnor; dålig bot (kastar genast var ringen än är) 2 till 4 av 8, 1 till 2 stjärnor (tre frön). Testsidan: `tests/minispel.html?spel=svanodla`.
- **Modellen:** ingen CC0-plesiosaurie fanns hos Quaternius, Poly Pizza eller Kenney (sökt 2026-12-01; Poly Pizza har en "Plesiomonster" av Hoai Nguyen som inte är CC0 och är en kantig monsterfigur). Hon är därför byggd i Blender från grunden (`blender/svanodla.py`, 2 370 hörn, 4 644 trianglar, 19 ben, 183 kB): en mjuk kropp, lång hals, huvud med egen underkäke så att munnen öppnas, fyra fenor och svans, färgerna som hörnfärger (blågrön rygg, gräddvit buk, prickar), inga texturer. Skelettet är rakt; hållningen görs i koden varje bildruta (`SvanFigure.pose`: halsens svankurva som når mot en punkt, käken, fenorna, svansen). Tårtan är gjord i koden.
- **Domare:** `web/scripts/farja_dack.mjs` (se nedan).

**Domare för däcket och svanödlan:** `web/scripts/farja_dack.mjs` spelar en överfart headless med tangenter eller fingrar (`PEK=1`): ombord, längs sidodäcket till fördäck, svanödlan stiger, runt salongen till relingen i aktern, matningen med spelets egna bra drag, hon dyker, till fördäck igen, områdesbytet ute på vattnet, i land från fördäck. Den kontrollerar att varje läge under gången ligger på däck (aldrig i salongen, aldrig över relingen), att vägen i land går runt salongen, att färjan saktat in och att områdena bytts, och tar en bild var 0,6 s av gången och av matningen till `blender/cache/farja/dack_*` så att rörelsen kan granskas ruta för ruta. `SVAN=0` utan svanödla (ett helt varv runt däcket).

## Flygödlan (Kim 2026-12-06: "En flygande pterodactyl när man åker båt")

Under varje överfart kommer en flygödla ner bakifrån, glider längs med färjan lågt över vattnet på den sida hon står, långsamt förbi, gör en vid sväng ut över vattnet för om och kommer in igen vid sidan, och stiger bort framåt. Fredlig, bara att titta på: inget att göra, ingen textrad, inget stopp. Den ropar två gånger på håll.

- **När:** efter att områdena bytts (0,42 av sträckan, bytet sker vid 0,40). Svanödlan kommer före bytet och håller färjan kvar där, så de två möts aldrig; flygödlan väntar dessutom tills svanödlan är borta.
- **Vägen** står i `FLYGODLA.VAG` överst i `web/src/flygodla.js`, i färjans egen ram räknat från där hon står: sekunder, meter ut åt hennes sida, meter över vattnet, meter för om henne. Nära färjan håller den sig tvärs om henne (för om skymmer salongen) och 12 till 15 m ut, 3 till 4,5 m över vattnet. Vyn vänder sig mot den mellan sekund 5,5 och 30 om spelaren inte själv vrider vyn.
- **Modellen:** ingen CC0-flygödla hittades, den är byggd i Blender (`blender/flygodla.py`, egen, CC0): 1 304 trianglar i ett nät, 11 ben, ett ritanrop, inga skuggor. Vingspann 12,5 m (`STORLEK` 1,9). Vingslaget, glidet, lutningen i svängarna och huvudet som vänder sig mot färjan ställs i kod.
- **Ljud:** `flygodla_call_1..2` (syntetiska, egna, CC0, `tools/audio/sfx/bronto_sfx.py`).
- **Rattar:** `FLYGODLA`. `?flygodla=0` stänger av den.
- **Bilder** (tittade på): `docs/bronto/flygodla_fran_dack.jpg`, 23 bilder med 1,5 s mellan från spelarens kamera på däck i verklig färjefart: i bild från sekund 6 till 32, 17 till 24 m bort under de två passagerna, 50 m i svängen. Rättat efter bilderna: den var för liten och för hög och skymdes av salongen (vägen räknas nu från där hon står och ligger tvärs om henne, storleken 1,45 till 1,9).
- **Domare:** `farja_tur.mjs` en tur och retur: errors []. Bildtid under överfarten (`bronto_fart.mjs`, från 0,42 till 0,93 av sträckan, ms på processorn p50 / p95 / max): till Skeppsholmen 3,4 / 4,5 / 19,6 före och 3,3 / 4,5 / 21,0 efter; till Gamla stan 3,0 / 4,0 / 14,7 före och 3,2 / 4,2 / 12,9 efter. En bildruta på 33,3 ms efter (till Skeppsholmen), ingen före.

