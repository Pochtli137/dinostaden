# Hela Gamla stan ihop: ön, RE4-kameran, gömma sig, studsen, uppdragen och regissören (2026-10-29 kväll)

Ihopkopplingen i workflowen `wf_45dbeba4-b40`, med allt från `wf_a4843faa-b72` (studs, uppdrag, regissör). Inget är committat och inget är deployat.

Märkning: **mätt** (min körning, headless Chrome på M3 Max med Metal), **tittat på** (bildrutor jag har sett), **räknat**, **inte provat**.

## Vad spelet är nu

- **Hela ön är standard.** `index.html` laddar Stadsholmen genom `city.js` (112 delar, strömmade). `?stad=prov` ger provsträckan. Valet görs i `level.js` (`isSlice`, `loadLevel`).
- **Resident Evil 4-kameran** är standard, som kameraagenten byggde den (`docs/re4-kamera.md`). `?kamera=gammal` och `?kamera=fri` finns kvar.
- **Gömma sig:** C hukar och reser henne (Shift med en riktning reser henne också). Gömställena (284 i 100 interiörer) räknas fram vid laddningen ur interiörernas möbler (`hide.js`).
- **Studsen är rättad:** `docs/studs-fix.patch` är införd i `build_clips.py` och `build_people_clips.py` och klippen är ombyggda, med timeScale-taket i `hero.js` och folkets gång först i `people.js`.
- **Uppdragen** (nio, från Stortorget till båten vid Skeppsbron) är på som standard på ön. `?uppdrag=0` ger spelet med stjärnan som mål, och `?uppdrag=test` ger boten.
- **Regissören** skickar dinosaurier hela tiden, och triceratops och T. rex bryter sig in i husen (`director.js`, `breakin.js`).
- **Folket blir inte rädda av skott.** Skottet som larmorsak är borta ur `people.js`. Dinosaurier som jagar eller syns nära skrämmer dem fortfarande.
- **Kontrollraden:** W S gå, A D vrid, Shift spring, Q vänd, E eller högerklick sikta, klick eller mellanslag skjut, mus, pilar eller två fingrar titta, **C huka**, F fasad, M musik, L eko. Uppdragets mål står som första rad i samma element (`#goal` inuti `#keys`), eftersom inget nytt element fick läggas på skärmen. Integrationsnoten ville ha en egen `<p id="goal">`, men jag lade den i kontrollraden för att följa regeln.

## Strömningen och navfönstret

- `main.js` anropar `level.setFocus(hjälten, kameran)` varje ruta.
- **Navfönstret** (320 m) flyttas nu först när hon är 60 m från mitten (förut 40). På promenaden blev det 28 flyttar på 1 420 m, mot 38. När fönstret flyttats tömmer `main.js` avståndsfälten och dinosauriernas spår, och `people.js` tömmer sina fält, sina dörrpunkter och personernas styrning (`nav.gen`).
- **Sammanhängande områden** räknas i `CityNav` med union-find i två svep i stället för floodfill (mätt: 10 mot 19 ms för hjältens bit, samma uppdelning i alla fyra bitar).
- **Avståndsfälten** kostar cirka 6 ms styck i fönstret. I staden räknas en gångarbit per ruta i stället för alla i samma ruta, och buffertarna återanvänds (6,5 MB styck).
- **Gömställena** testas mot fönstrets celler. `Hide` flyttar därför fönstret över de hus som ligger utanför, sex gånger vid laddningen, och sedan tillbaka.
- **Kamerans voxelkopia** byggs i staden över 96 × 96 m runt henne, ur de delar som når in i rutan och är visade. Den byggs om när hon är 24 m från mitten eller när en del i rutan visas eller släpps. Förut byggdes den över hela fönstret (72 MB).
- **Ljudmotorn** får gatufasaderna inom 70 m (`streetWallsNear`), och nya när hon gått 40 m (`sound.setWalls`). `facadePoint` använder fasaderna inom sitt avstånd.
- **Folket** (18 personer) placeras inom 110 m från starten. En grupp som är mer än 160 m bort, lugn och utom synhåll flyttas till en gatupunkt 60 till 110 m från henne, utom synhåll (`Crowd.recycle`, en grupp i sekunden). Fältcachen rymmer 16 fält i staden, och den äldsta försvinner först. Ett hem längre bort än 60 m byts mot närmaste gatupunkt (fältet når cirka 130 m väg).
- **Utseendet är inbytt (cirka 22.45, workflowen `wf_ef0072f1-f02`):** `city/` har nu fasader, tak, landmärken, fotoväggar i 35 delar och skyltar (`docs/integration-utseende.md`). Därifrån är rättelserna 1 och 2 i `city.js` gjorda: fotovarianten följer bara nodens egen variant, och en dels fotoatlas släpps med delen. Rättelse 4 är också gjord: `krediter.html` läser stadens manifest, typsnitten och uppdragens och regissörens ljudmanifest. Rättelse 3 (foto som standard) är Kims val, och spelet startar i puts. Testservern startades om efter bytet.
- **Gatuskyltarna:** `web/src/signs.js` är en kopia av `web/tests/skyltar/signs.js` och laddas när öns manifest har nyckeln `signs`, vilket det har sedan bytet (`?skyltar=0` stänger av dem). Ändras skyltagentens fil, kopiera om den.
- **Före titeln** strömmar ön bara startens delar (`CityLevel.hold()`, `release()` när titeln visas). Förut strömmade den vidare medan figurer och ljud laddades, och 31,8 MB delar hämtades före titeln (mätt av utseendeagenten).

## Dinosaurierna

**Taket:** 24 inom 120 m och 32 totalt (förut 18 och 24, designen 12 och 18). Mätt i det ihopkopplade spelet på Stortorget, 1280 × 720, odödlig hjälte, 8 s per steg, raptorer och en T. rex 15 till 40 m bort som jagar och biter:

| Djur | Tid mellan rutor p95 | CPU per ruta p50 / p95 | update p95 | Ritanrop | Trianglar |
|---|---|---|---|---|---|
| 0 (4 levande kvar) | 16,8 | 4,2 / 5,3 | 1,2 | 322 | 1,28 M |
| 10 (15 levande) | 16,7 | 4,9 / 6,6 | 2,4 | 338 | 1,52 M |
| 18 | 16,8 | 4,5 / 6,3 | 2,3 | 341 | 1,59 M |
| 24 | 16,7 | 5,7 / 8,2 | 3,2 | 341 | 1,72 M |
| 32 | 16,7 | 6,2 / 7,8 | 3,0 | 350 | 1,89 M |
| 40 | 16,8 | 5,8 / 8,1 | 3,4 | 357 | 2,05 M |

Bilden höll 60 bilder/s i alla steg. Designens regel (största n med CPU p95 högst 8 ms, gånger 0,75) ger 32 × 0,75 = 24. Det är dubbelt så många som designens 12 och nästan fem gånger provsträckans 5. På en svagare dator är det inte mätt. Skinningen är inte flaskhalsen (regissörsagenten mätte mixrarna till 0,2 ms för 18 djur), så det finns ingen glesare mixer och ingen instansiering.

**Fler och oftare** (Kim: "MER dinosaurier som kommer hela tiden"):
- Den första ankomsten kommer efter 15 s (designen 20).
- Mellanrummet krymper från 15 till 5 s över rundan (designen 25 till 8).
- Raptorerna kommer 2 till 4 åt gången i början och 3 till 5 senare.
- I vilan kommer hjordar och par på håll var 12 till 20 s (förut 20 till 30).

Mätt i `ihop.mjs`: frö 2 och en bot som går runt Stortorget och Köpmangatan och skjuter det som jagar inom 22 m. Det gav 12 ankomster med 34 djur på 180 s, 14 levande inom 120 m som mest och 18 totalt. Ingen ankomst syntes i bild under sin första sekund. Utan bot som skjuter blev det 11 till 12 levande samtidigt (mätt i en tidigare körning med taket 18).

**Spawnzonerna på ön** (30 i `city.json`): en zon inom 120 m från henne, mer än 30 m bort och utom synhåll får sitt djur, med högst en kontroll i sekunden och fyra platser kvar under taket för regissörens ankomster. Ett zondjur som är mer än 160 m bort och inte jagar går tillbaka till poolen. En zon vars djur hon skjutit förblir tom under rundan, och Spela igen väcker alla zoner igen.

**Poolen:** alla dinosaurier efter rundans första kommer ur en pool per typ (`spawnDino`, `removeDino`). En kropp ur poolen får ett nytt id (`freshDinoId`), så att en död dinosauries id aldrig blir levande igen.

**Döda förblir döda:** Försök igen behåller de döda, och regissören tar bort levande djur nära kontrollpunkten och börjar lugnare. Spela igen lämnar alla till poolen och lagar husen (`resetBreaks`). Regissören städar bort de äldsta kropparna när de är långt bort och utom synhåll.

**Gömningen och inbrotten:** en triceratops som rammar sig in i Sol Art hittar inte en hukad hjälte på gömstället (mätt: rammade, gick in, 0 bett, som närmast 3,6 m). Inbrottet följer reglerna i `hide.js` och stoppavstånden 3,5 och 3,2 m i `dinos.js`.

## Uppdragen över ön

- Uppdragens platser ligger över hela ön, och fyrarna är egna meshar som syns oavsett vilka delar som är laddade.
- Pappret på vinden (`guide.js`) räknar vägen på öns hela rutnät (`nav.full`).
- `__game.teleport` flyttar navfönstret och strömningen med henne, och regissörens djur kommer inom fönstret.
- Boten (`?uppdrag=test`) klarar alla nio till "Ni kom undan" på ön (mätt, 10 s väggtid, inga konsolfel).
- Stjärnan ligger aldrig på ett uppdrags plats och avslutar inte rundan. Slutskärmen säger var den låg.

## Testerna

| Svit | Resultat | Vad som är nytt |
|---|---|---|
| `npm run smoke` (frö 1) | 16 av 16 | Körs på ön med `uppdrag=0` (testet vill att stjärnan avslutar rundan). Döda förblir döda räknas per id |
| `npm run ihop` | 51 av 51 (på den nya ön) | 18 nya kontroller på ön, och provsträckans kontroller körda på ön med `uppdrag=0` |
| `npm run kamera` | 109 av 112 (de tre som faller står under Öppet) | Fyra körningar på ön och dörrar och rum i 19 av provsträckans butiker, Storkyrkoskolan, Den Gyldene Freden och var åttonde av de andra (`KAMERA_ALLA=1` tar alla 100). Väntar efter varje teleport tills delarna och voxelkopian finns |

**ihop.mjs, öns delar** (mätt på den nya ön efter bytet, ISLAND_ONLY=1 kör bara dem):
- Studsen: höften guppar 9,8 cm i 5 m/s, mot 25 cm före rättningen.
- Varje gata nåbar: 38 184 av 38 224 punkter (99,9 %) på 183 gator i `city.json` har en hjältecell inom 1 m som nås från starten över öns rutnät. På den gamla ön var det 100 %. Det som saknas är 4 av 21 punkter på två bitar av Järntorget, där den nya ön har uteserveringar som hinder.
- Promenaden: 1 418 m i realtid längs stadsagentens rutt, från Västerlånggatan över Stortorget och Skeppsbron till Järntorget och tillbaka. Strömningen laddade 115 delar och släppte 77 utan konsolfel. Bildtiden: 11 713 rutor (skärmbilderna undantagna), 12 över 33 ms och 0 över 50 ms. CPU p95 var högst 15,1 ms i något avsnitt på 120 m. Kontaktarket ligger i `scratchpad/stan/ihop/ihop/kontakt_promenad.png` och visar gator med skyltar, husnummer och butiksbrädor, utan hål.
- Gömma sig i Sol Art: raptorn såg henne, hon hukade med C på gömstället, och den tappade henne, gav upp och bet inte.
- Gömstället håller vid inbrottet (se ovan).
- Regissören: 13 ankomster med 36 djur på 180 s. Ingen syntes i bild under sin första sekund, som mest var 15 levande inom 120 m, taket hölls, och döda förblev döda efter Försök igen.
- 20 skott mitt bland folket: 0 rädda.
- Triceratopsen var inne i Sol Art efter 3,5 s. T. rex nådde in 1,70 m med huvudet, och kroppen kom aldrig in i ett rum. Spela igen lagar husen.
- Målraden syns i spel och är dold på titeln. Kontrollraden stämmer med tangenterna, och C hukar.
- Stjärnan avslutar inte rundan med uppdragen på.
- Fyrarna: programmen går 83, 85, 83 och sedan 83 resten. Helikopterns rotor bygger två program när den visas första gången (se Öppet).
- Försök igen i uppdrag 3 ställer henne på kontrollpunkten.
- Boten når båten.

**ihop.mjs, provsträckans kontroller på ön:** alla 20 butiker och de andra 80 interiörerna in och ut (100 av 100). Kyrkklockan i ljudkontraktet är nu regissörens `drama_bell`, eftersom `church_bell` på egen klocka togs bort enligt integrationsnoten.

## Laddningen

Mätt med `web/src/tests/ladda.mjs` mot produktionsbygget (`vite preview`), med 50 Mbit/s, 20 ms latens och cachen av, på den nya ön:

| | Tid | Nedladdat |
|---|---|---|
| Till titeln | 14,3 s | 83,8 MB: ljud 35,7, figurer och folk 20,8, ön 26,9 (delar 16,3, ljuskartor 3,9, övrigt 6,7), kod och övrigt 0,4 |
| Alla delar inom 150 m från starten visade | 26,1 s | 139,6 MB |

Utseendeagenten mätte 111 MB och 18,9 s till titeln före `hold()`. Öns del före titeln ligger under målet på 30 MB. Det största före titeln är nu ljudet.

**Produktionsbygget var trasigt för ön och är rättat:** three:s meshopt-avkodare bygger sina web workers ur `Function.toString()` (`"self.onmessage = workerProcess"`). Med Vites minifierade namn avkodades ingen del, och spelet stannade på "Laddar Gamla stan" med `workerProcess is not defined` (mätt i `vite preview`). I `web/vite.config.js` står nu `esbuild: { minifyIdentifiers: false }`, och koden blev 1,40 MB i stället för 1,06 MB (342 kB gzip i stället för 310). Stadsagentens laddmätningar gjordes mot utvecklingsservern, där felet inte syns. Den deployade versionen påverkades inte, eftersom ön lämnades hemma vid förra deployen.

## Deploy

`web/scripts/deploy.sh`, provkört med `DRY=1` (bygger och räknar, deployar inte):
- På den nya ön: 1 228 filer och 332 MB, med en fil över 50 MB (provsträckans `vasterlanggatan.glb`, 60 MB).
- Hemma stannar `assets/city_next/` (158 MB, nästa bygge), `audio/demo`, musikens `demo.wav` och den gamla rutnätsstaden.
- Cache: alla `assets/` får `max-age=3600, stale-while-revalidate=86400`. Ödelarna byter inte namn mellan byggen, så de ska inte cachas längre än så.
- Uppladdningen går som en tgz (`--archive=tgz`), eftersom ön ger cirka 730 filer fler.
- Vercels storleksgräns för Hobby har jag inte hittat i dokumentationen. Förra deployen var 153 MB och gick igenom. 332 MB är inte provat.

## Öppet

- **Ingen människa har spelat.** Allt är mätt headless på M3 Max. En svagare dator, Safari, Firefox och iPhone är inte provade.
- **Kamerans domare faller i tre körningar på öns geometri** (provsträckan hade 75 av 75):
  - `snurr` vid runstenshörnet: 0,14 m från en voxel och ett steg på 0,23 m relativt henne, i sista vänstervarvet.
  - `ö Stortorget`: när hon springer in mot husknuten vid västra raden tar kameran ett steg på 0,33 m. Regulatorn hittar inget kortare steg som håller 0,2 m från voxlarna, och då tar den hela steget.
  - `dörr runsten`: när huset skärs bort försvinner knuffen från husets voxlar (0,68 m), och kameran faller 0,44 m på en ruta.
  Inget av det är rättat. Det sitter i regulatorn i `updateCameraRE4`, och domarna går inte ihop vid ett husknut: avståndet 0,2 m till voxlarna och steget 0,15 m relativt henne kan inte båda hållas där.
- **Vatten i bortskurna hus:** inifrån Sol Arts lager syns en blank blågrå yta bortom de bortskurna väggarna. Vad ytan är har jag inte utrett. Det kan vara vattenplanet under en del utan golv eller en mark utan textur (tittat på i `gom_solart.png`, både före och efter bytet). Det är inte rättat.
- **Helikopterns rotor** bygger två program första gången den visas (uppdrag 2). Försöket att värma upp varje sorts fyr vid laddningen (`Beacons.warmKinds`) räckte inte för rotorn, som är genomskinlig och dubbelsidig.
- **Germania** finns inte i `city.json`. Ön har 19 av provsträckans 20 butiker, inte 20 som stadsagenten skrev.
- **Bildtiden** har enstaka spikar på 30 till 50 ms i update under promenaden, mest efter fönsterflyttar och när delar laddas. Det blev 10 rutor över 33 ms på 1 423 m.
- **Grafikminnet** är inte mätt. Stadsagenten räknade fram cirka 440 MB ljuskartor för de laddade delarna.
- **Folket** möter man mest vid starten. De 18 följer med i grupper 60 till 110 m bort, men i sprint hinner man förbi dem.
- **Hukning med siktet** är inte provat. Ryggens rättning i `hero.js` är gjord för stående klipp.
- **GL-varningar:** vid laddningen på ön skriver Chrome 24 varningar `GL_INVALID_VALUE: glGetProgramiv: Program object expected` samtidigt, före titeln. På provsträckan kommer inga. Det är varningar och inga fel, och ingen JS-anropad programfunktion fick ett ogiltigt program när jag spårade det. Orsaken är inte hittad.
- **`level.js` (valfritt i båda integrationsnoterna):** dörrbladen utanför det bortskurna och den brutna dörrkarmen efter triceratopsen är inte rättade.
