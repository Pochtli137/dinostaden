# Munkbroleden, tunnelbanan och Slussen som de ser ut 2026 (2026-12-05)

Kim 2026-12-05: "uppdatera hela munkbroleden och slussen området så att det ser ut som det gör på riktigt. Gäller även området precis vid tunnelbanan." Fortsätter `docs/tunnelbanan.md` (2026-12-01), som byggde stationen och tog bort huset på leden.

Märkning: **evidens** (mätt i data eller sett i daterad bild), **uppskattat** (läst ur foto, ungefär en meter), **gissning** (allmän kunskap om hur en sådan gata ser ut, platsen är inte belagd), **påhittat** (spelets eget).

## Källor

| Källa | Typ | Datum | Var den ligger |
|---|---|---|---|
| OpenStreetMap via Overpass, 298 024 noder och 18 102 vägar i rutan 59,3185 till 59,3280 N, 18,0610 till 18,0780 O | primär, kartdata (ODbL) | data per 2026-12-05 14:28 UTC; området redigerat löpande till november 2026 | `src_assets/munkbro-slussen/osm_2026-12-05.json` |
| Mapillary, 98 gatubilder vid 25 punkter, de nyaste per punkt | primär, foto (CC BY-SA 4.0) | 2021-06 till 2026-11; Slussen 2026-04-22 | `src_assets/munkbro-slussen/mly/` med `index.json`, hämtas av `tools/slice/munkbro_ref.py` |
| Wikimedia Commons, 23 foton | primär, foto (licens per fil i `kallor.json`) | 2023-06 till 2026-10-03 | `src_assets/munkbro-slussen/commons/`, hämtas av `tools/slice/munkbro_commons.py` |
| Lantmäteriets höjdmodell 1 m via Mapterhorn | primär, mätdata (CC0) | flugen 2022 och 2023 | `tools/terrain/build_terrain.py` |
| Stockholms stad, vaxer.stockholm om Slussen | primär, officiell | sidor uppdaterade 2026-12-04 | lästa 2026-12-05 |
| Wikipedia om Slussbron, Centralbron och Karl XIV Johans staty | sekundär | läst 2026-12-05 | |

Det gamla utdraget som ön byggdes på (`src_assets/gamla-stan/osm_gamla_stan_raw.osm`) skiljer sig från det färska främst vid Slussen: bassängerna, den rörliga bron, cykelbanan på kajnivå och Slussbrons gång- och cykelbanor har ritats in under 2025 och 2026.

Vad staden säger om läget [evidens, vaxer.stockholm 2026-12-04]: Vattentorget och Munkbrokajen öppnade i juni 2024. Lilla Söderströmsbron är inte öppen, den öppnar tidigt 2027, och bygget vid Mälartorget flyttar cykelbanan. Slussen (Victoriaslussen) är stängd för båtar till 2027. Bussterminalen är överlämnad men inte öppen. Slussbron öppnade i oktober 2020 [sekundär, Wikipedia]. **Karl XIV Johans staty står inte vid Slussen**: den flyttades till Slottsbacken 2018 [sekundär, Wikipedia, en källa], så ingen staty byggs.

Där källorna säger olika eller platsen är en byggarbetsplats byggs det de senaste gatubilderna visar. Höjdmodellen över Slussen visar byggropen från 2022 och 2023 och används inte där: nivåerna är lästa ur fotona och OSM.

## Inventering

Bladen med spelets bild bredvid daterade foton: `docs/munkbroleden-slussen/blad_fore_1.jpg` till `_3.jpg` (före) och `blad_fore_efter_*.jpg` (före och efter). Kartan med färsk OSM över spelets geometri: `karta_fore_*.jpg` och `karta_efter_*.jpg`.

| Bit | Spelet före | Verkligheten | Skillnad |
|---|---|---|---|
| Riddarhustorget och Munkbron norr | Asfaltremsor på en gatstensyta, ingenting på den | Asfalt med vita markeringar, övergångsställen med signaler, låg betongbarriär med stålräcke mot kanalen, cykelbana nere vid Riddarholmskanalen, lampor hängda i linor över gatan [Mapillary 2023-05-13, 2021-06-04; Commons 2026-01-02, 2026-10-03] | Markeringar, barriär, räcke, lampor saknas. Den låga cykelbanan vid kanalen ligger utanför spelets ö |
| Munkbroleden norr om stationen | En asfaltyta kant till kant, stationens mur i betong med mörka fält | Två körbanor med mittlinje, cykelbana, stationens vägg med mörka galler mellan runda betongpelare under en utskjutande platta, cykelparkering [Mapillary 2021-06-04, 2021-09-16] | Mittlinje, övergångsställen, lampor saknas. Murens detaljer avviker |
| Centralbron och järnvägen på ön | Finns inte: banvallen är en kulle av gatsten som hon kan gå upp på, kulissens broar börjar vid öns kant | Centralbron (sex körfält) och Västra stambanan på en murad vall i höjd med tunnelbanans spår, väster om och delvis över stationen; i söder på pelare över kajen [OSM; Commons flygbild 2025-08-10; Mapillary 2026-09-13 och 2026-11-09 från bron] | Den största avvikelsen. Viadukten, dess mur mot Munkbrohamnen och gången under den i söder saknas |
| Stationen och ytan precis vid den | Tre stängda uppgångar på OSM:s platser, T-skylt, "GAMLA STAN" (byggt 2026-12-01) | Uppgångar vid Mälartorget, Munkbroleden och Munkbrohamnen; busshållplats Mälartorget med kur, cykelställ, trafiksignaler [OSM; Commons 2023-06-21, 2025-06-03] | Hållplats, cykelställ, signaler och övergångsställen saknas |
| Mälartorget | Tom gatstensyta, ett litet vitt hus där Munkbrohallens uteservering är | Gatsten, hamlade lindar i rader, gamla stolplyktor, bänkar; mot vattnet byggplatsen för Lilla Söderströmsbron med betongfundament, stängsel och blått plank [Commons 2026-10-03; Mapillary 2024-07-16, 2024-08-04] | Träd, lyktor, bänkar och byggplanket saknas |
| Kornhamnstorg mot vattnet | Asfaltremsor, tom kaj | Körbana med mittlinje, tvåvägs cykelbana, träd längs husen, bänkar, lyktor, hållplats [Mapillary 2024-07-16, 2024-08-06; Commons 2026-03-22, 2026-10-03] | Markeringar, träd, bänkar, lyktor saknas |
| Slussplan | Asfalt som slutar i gatsten, marken är byggropens | Körbanor med övergångsställen och signaler, ljus granit, breda sittrappor ner mot Vattentorget [Commons 2025-06-05; Mapillary 2026-04-22] | Nivåerna, trapporna och beläggningen saknas |
| Vattentorget och kajen | Slät gatsten till vattnet; där bassängen ligger är det mark | Kajplan en halv meter över vattnet, bassäng med räcken, trädäck och långa träbänkar, cykelbana på kajnivå under bron, höga master [OSM 2026-11; Mapillary 2024-07-16, 2026-04-22; Commons 2026-04-17] | Allt saknas |
| Slussbron (Guldbron) och det man ser av södra sidan | En ljus platta i kulissen från öns kant, 2 m över vattnet, med avspärrning | Guldfärgat stål med välvd undersida, 45 m bred, stiger mot Södermalm; restaurangen Slussporten i glas under den; Mälarterrassen och byggkranar på södra sidan [Mapillary 2026-04-22; Commons 2026-02-22; Wikipedia] | Bron saknas på ön. Södra sidan är kulissens gamla |

## Var bilderna togs

Arton kamerapunkter där hon står (`web/scripts/munkbro_bilder.mjs` med `SET=stracka`) och fem med fäst kamera. Bilderna: `blender/cache/munkbro/fore_<vy>.png` och `efter_<vy>.png`. Stationens bilder från före 2026-12-01: `blender/cache/munkbro/fore_entren.png` och de andra i `docs/tunnelbanan.md`.

## Vad som byggdes

`tools/slice/munkbro_slussen.py` läser den färska OSM-filen och skriver `blender/cache/munkbro_slussen.json`. `blender/landmarks/munkbro_slussen.py` bygger ett landmärke per del ur den (27 delar), i absoluta höjder som Junotäppan och stationen. Sakerna ligger alltså i delarnas geometri och i `city.json` (navet och väggarna) på samma sätt som stans andra saker.

**Munkbroleden och Munkbron** [evidens OSM och foton, där inget annat sägs]
- Mittlinje där de två enkelriktade körbanorna (way 1126693172 och 1126693174) går 2 till 6,5 m från varandra, cykelbanornas mittlinjer, 14 övergångsställen på OSM:s noder, 7 trafiksignaler.
- Låg betongbarriär med stålräcke längs öns kant vid Munkbron (OSM mur 160753624).
- 10 lampor hängda i linor över gatan. Att de hänger så är evidens (Mapillary 2023-05-13), platserna är uppskattade.
- Blått byggplank mot vattnet vid Mälartorget, x −162 till −114, 7 m från körbanan. Att det står där är evidens (Mapillary 2024-08-04, Commons 2026-10-03), linjen är uppskattad.
- 26 stolplyktor, 29 träd (7 ur OSM, raderna på Mälartorget och Kornhamnstorg uppskattade ur foton), 28 bänkar, 2 busskurer (Mälartorget och Kornhamnstorg, OSM), 8 cykelställ, 7 papperskorgar.
- Inget hus står där vägen går: taket som var ett hus togs bort 2026-12-01, och kartan `karta_efter_vast.jpg` visar OSM:s körbanor fria från husgeometri.

**Centralbron och järnvägen över ön** [evidens OSM för läget, höjderna ur kulissens brofästen 6,28 och 5,86 m]
- Viadukten från z 60 till z 300, 5 631 m²: körbanor med körfältslinjer, fyra spår med räls, kontaktledningsbryggor (gissade platser), mur med sockel och räcke mot Munkbroleden och Munkbrohamnen.
- Söder om z 252 står den på pelare, och hon går under den till Munkbrohamnen och uppgången mot Riddarholmen.
- Kullen av gatsten som hon kunde gå upp på är borta. Däcket går inte att gå på (som öns andra broar).

**Slussen** [nivåerna uppskattade ur foton och OSM: kajplan 0,6 m och Slussplan 3,4 m över kajernas noll]
- Slussplan i ljus granit, sittrappor ner mot Vattentorget (7 steg om 0,4 m) med tre vanliga trapplopp som hon går i; sittstegen är stängd mark.
- Vattentorget: bassängen (OSM way 1291160190) med spelets vatten i, stenkant och räcke, trädäck runt, två långa träbänkar, cykelbana på kajnivå, 5 höga master (uppskattade platser).
- Slussbron (Guldbron) från landfästet vid z 383 till z 464: guldfärgat skrov med välvd undersida, körbana, cykelbanor och gångbanor ovanpå, pelare, och Slussporten som en glaslåda under bron. Bredd 43 m (Wikipedia säger 45 m). Lutning, pelare och tjocklek är uppskattade.
- Kajen under bron är gångbar. **Bron går inte att gå upp på**: öns andra broar är också stängda vid fästet, och södra sidan finns bara som kuliss.
- Ingen staty (se ovan). Inga byggstängsel vid Slussplan: fotona från 2026-04-22 visar ytan öppen.

**Vad jag valde bort och varför:** stationens interiör, tåg och plattform (som 2026-12-01). Den låga cykelbanan vid Riddarholmskanalen (ligger utanför spelets ö). Södra sidan av Slussen (Mälarterrassen, bussterminalen, kranarna): hon når den inte, och kulissen är den gamla. Lilla Söderströmsbron: i verkligheten ett bygge, i kulissen en färdig smal bro med avspärrning; bara planket på ön är byggt.

## Spelets platser i sträckan

`web/scripts/munkbro_platser.mjs` läser platserna ur det körande spelet och `tools/slice/munkbro_platser.py` prövar var och en mot navet. 124 platser ligger i sträckan: 17 dörrar, 50 gömställen, 29 folkplatser, 10 dinozoner, Bashqim och Olle med 16 punkter (ståndet, skåpbilen, lådorna, fiskeplatsen på kajen). Alla nås efter ombyggnaden. Inget sidouppdrag flyttades. Navpasset flyttade fyra folkplatser och en dinozon som hamnade på viadukten eller i bassängen, 2,6 till 14,5 m. Alla 20 stjärnplatser och 100 rum nås (`apply_mesh_nav.py`), däribland Mogges sushi och Gamla Stans Fisk.

`web/scripts/munkbro_ga.mjs` låter boten gå sju sträckor: de tre trapploppen från Slussplan till Vattentorget (3,4 m ner till 0,6 m), kajen under Slussbron, under viadukten till Munkbrohamnen, Munkbroleden norrut och Slussplan till Kornhamnstorg. Hon kom fram på alla sju.

## Kedjan

```
tools/slice/munkbro_slussen_bygg.sh          # data, terräng, nav, 27 delar, trottoarer, gatuliv, skyltar, silhuett
tools/slice/munkbro_slussen_bygg.sh efter    # bara det som följer på delarna
cd web && URL=http://127.0.0.1:<port> REGION=gamla_stan scripts/slot.sh node scripts/pvs_bake.mjs
```

Körs efter `tunnelbanan_bygg.sh`. Kedjan kör sedan andra omgången också `build_asphalt.py` först. Navpasset är det femte i `city.json`; det tas ut och läggs om vid varje körning (`--undo`, kräver provet `blender/cache/munkbro_slussen_nav.json` från den körning som ligger i `city.json`); om `build_city.py` körs om måste alla navpass köras igen. `tools/slice/build_level.py` ger nu matbutiker (`shop=seafood` med flera) rummet `convenience` i stället för `souvenir`; det slår igenom först när `build_city.py` körs om, hängskylten följer redan OSM.

Före och efter från samma kod: `web/src/tests/vite.fore.config.mjs` kör testservern över en annan `public`-katalog (`PUBLIC_DIR`), till exempel `git archive` av läget före.

## Avviker fortfarande, per kamerapunkt

Lästa ur `blad_fore_efter_1.jpg` till `_3.jpg`. Listan är det som syns skilja, inte en bedömning av att resten stämmer.

| Punkt | Avviker |
|---|---|
| s01 Riddarhustorget, s02 Munkbron norr | Asfalten är fortfarande remsor på gatsten (asfaltlagret `asphalt.json` är det gamla utdragets och byggdes inte om). Den låga cykelbanan vid kanalen saknas. Viaduktens mur är slät betong; den riktiga har fält och räcken som inte är lästa i detalj |
| s03 Munkbron syd, s04 leden mitt | Lamporna hänger på uppskattade platser. Ingen trafik, inga bilar. Kantsten och refuger saknas |
| s05 stationen norr, s06 entrén syd | Stationens mur är den från 2026-12-01: mörka fält i betong, inte galler mellan runda pelare under en utskjutande platta. Uppgångarnas utseende är inte ändrat. Cykelställen står på uppskattade platser |
| s07 Mälartorget | Det lilla vita huset där Munkbrohallens inglasade uteservering är står kvar. Träden är låga klot, de riktiga är höga hamlade lindar. Postlåda, reklamskyltar och uteserveringar saknas |
| s08 Mälartorget mot kajen | Planket är en slät blå vägg; det riktiga är grått och blått med grindar, och bakom det syns brobygget. Röd cykelbana och gula byggskyltar saknas |
| s09 Munkbrohamnen | Viaduktens mur möter marken i en taggig söm där terrängen stiger. Den riktiga muren har galler och en öppen passage med betongtak; i spelet är passagen bara öppen under pelardelen i söder |
| s10 till s12 Kornhamnstorg | Körbanan är remsor av asfalt på gatsten, den riktiga är en bred asfaltyta med röd cykelbana och refuger. Kajräcket mot vattnet är inte byggt (svag evidens). Träden som ovan |
| s13, s14 Slussplan | Graniten är en jämn gråbrun yta utan plattmönster. Mörka kilar syns vid trapploppens sidor (ljuskartan). Papperskorgarna är svarta cylindrar. Inga planteringar, inga pollare |
| s15 Vattentorget | Bassängen är 1,5 m mindre runt om än den riktiga (stenkanten ligger innanför OSM:s kontur). Trädäcket är en brun yta utan brädor. Sittmöblernas form är gissad |
| s16, s17 Slussbron | Brons undersida är en slät guldyta utan de riktiga spanten. Slussporten är en glaslåda utan inredning. Söder om z 464 tar kulissens gamla låga platta vid, 2,2 m över vattnet, med avspärrningen kvar under bron |
| s18 Skeppsbron syd | Övergången mellan Skeppsbrons gatsten och Slussplans granit är en rak kant |
| t1 till t5 uppifrån | Centralbron och järnvägen slutar vid öns kant och möter kulissens broar med en synlig skarv. Lilla Söderströmsbron visas i kulissen som färdig |

## Andra omgången: Munkbron och Munkbroleden (2026-12-05 kväll)

Första omgången byggde Slussen; Munkbron och Munkbroleden stod nästan orörda. Den här omgången tar det som saknades där. Samma material som förut (färsk OSM, 98 Mapillary, 23 Commons), inget nytt hämtat.

| Del | Vad som byggdes | Källa | Uppskattat eller gissat |
|---|---|---|---|
| Asfalt | `tools/slice/build_asphalt.py` lägger sträckan (30 m runt Munkbroledens två körbanor, väster om Slussplan) ur det färska utdraget: 11 bilvägar och 10 cykelbanor, körbanorna slutna till en yta från kant till kant, cykelbanan sammanfogad med körbanan där glappet är under 1,8 m (3 m norr om stationen, där den är ett målat fält). Asfalt i sträckan 7 561 → 8 455 m², hela ön 28 620 m² | OSM 2026-12-05; Commons 2025-08-10 uppifrån, Mapillary 2021-06-04, 2023-05-13, 2024-07-16 | Bredderna där OSM saknar `width` (samma regel som förut). Trottoaren längs stationen 1,2 m |
| Cykelbanor | 13 bitar: röd asfalt öster om x −172 (Mälartorget, Kornhamnstorg), mittstreck på dubbelriktade, heldragen kantlinje, 49 cykelsymboler var 28:e meter | OSM:s `highway=cycleway`; färgen ur Mapillary 2024-08-06 och 2024-07-16 | Var det röda börjar, symbolernas avstånd |
| Viaduktens sida | `blender/landmarks/arkad.py`: däckplatta som skjuter ut 0,9 m med räcke, mörkt rum under, galler av ljusa stående stänger på betongsockel, runda pelare vid varannan skarv, svart kakelfält i var fjärde. Ersätter den släta muren på viaduktens öppna kanter | Mapillary 2021-09-16 (stänger, sockel, kakel, pelare), 2021-06-04 (undersidan) | Stängernas avstånd 0,3 m (verkliga cirka 0,12), sockelns höjd, plattans tjocklek; vilket fack som har pelare och kakel |
| Stationens mur | Samma arkad längs Munkbroleden i stället för betong med mörka fält; bakom paviljongen är muren kvar | Mapillary 2021-09-16, Commons 2023-06-21 | Som ovan |
| Uppgångarna | Munkbroleden och Riddarholmen: mörk öppning stängd med svart gallergrind i stället för rulljalusi, gul kant under den blå skylten. Mälartorgets uppgång i husets butiksfront har jalusiet kvar. Fotavtrycken är desamma, navpass fyra är orört, uppgångarna är stängda som förut | Commons 2025-06-03 (grindarna), 2023-06-21 (skylten) | Grindens stänger var 12:e cm |
| Träd | 92 i stället för 29: 67 hamlade lindar som lådor på stam (dubbelrad på Mälartorget, rad längs husen, två rader på Kornhamnstorg), 9 unga träd i kajens planteringar, 16 stora oklippta (stationens sydände, Munkbron, Munkbrohamnen) | Commons 2025-08-10 uppifrån, 2026-10-03 från gatan; OSM har fyra | Radernas läge och täthet är lästa ur flygbilden, inte mätta; höjder och kronbredd |
| Hänglampor | Linan dras till första hus, tak eller däck på andra sidan när bara en mast finns (15 till 21 m i stället för 6 m stumpar) | Mapillary 2021-06-04 | Fästpunkten |

Navpasset tas ut och läggs om varje gång kedjan körs, eftersom möblerna har flyttat: `munkbro_slussen_nav.py --undo` återställer de celler provet ändrade, tar bort passets väggar och ställer tillbaka de flyttade figurerna, sedan läggs passet på nytt. Den här gången: 175 510 celler tillbaka, 800 väggar bort, 185 881 celler och 1 304 väggar efter, samma fem flyttade startplatser som i första omgången. 133 av spelets platser i sträckan nås, 0 nås inte; rensningszonerna kring Bashqim, fiskaffären, metplatsen och cykelbutiken är oförändrade.

Bladen: `munkbroleden-slussen/blad_fore2_efter2_1.jpg` till `_3.jpg` (före = läget efter första omgången).

### Avviker fortfarande efter andra omgången, per kamerapunkt

| Punkt | Avviker |
|---|---|
| s01 Riddarhustorget | Nästan oförändrad. Den låga cykelbanan längs kanalen saknas fortfarande |
| s02 Munkbron norr | En kil av gatsten ligger kvar mitt i körbanan (refugen z 35 till 70 är större än den riktiga). Arkaden syns men på håll |
| s03 Munkbron syd | De stora träden är kantiga klumpar, tre stycken; fotot visar målad cykelbana med symboler på torgets kant som inte syns härifrån |
| s04 leden mitt | Gallret finns men är glesare än det riktiga och sockeln högre. Inga avspärrningar, ingen trafik |
| s05 stationen norr | Den röda cykelbanan börjar tvärt som en fyrkant; fotona från 2021 visar grå asfalt här. Cykelställ och sparkcyklar framför gallret saknas |
| s06 entrén syd | Kakelfältet läser som en stor mörkblå skiva, det riktiga är svart och mindre. Skylten stämmer i färg; den riktiga öppningen är öppen med gallerväggar, spelets är stängd (Kims beslut) |
| s07 Mälartorget | Oförändrad: det lilla vita huset står kvar, inga träd syns i vyn, postlåda och uteservering saknas |
| s08 Mälartorget mot kajen | Röd cykelbana och träd finns nu. Planket är fortfarande en slät blå vägg |
| s09 Munkbrohamnen | Arkaden med pelare finns, men den taggiga sömmen där terrängen stiger mot sockeln är kvar. Det mörka rummet är helsvart, det riktiga har betongtak och ljus från andra sidan |
| s10 Kornhamnstorg väst | Körbanan är en yta. Lindens krona hänger lågt över trottoaren vid huset (lådan börjar 3 m upp, den riktiga högre) |
| s11 Kornhamnstorg mitt | Lindraden läser som en sammanhängande häck på stammar; de riktiga kronorna är täta men åtskilda. En gatstenskil ligger kvar mellan körfälten |
| s12 Kornhamnstorg öst | Gatstensremsor ligger kvar mellan körfälten där fotot visar en bred asfaltyta med granitrefug. Röd cykelbana på båda sidor; fotot visar den bara på vattensidan |
| s13 till s17 Slussen | Oförändrade, som i första omgångens lista |
| s18 Skeppsbron syd | Cykelbanan är röd; fotot från 2025-10-29 visar grå asfalt med symboler. Fel färg här |
| t1 till t5 | Inte granskade på nytt i den här omgången |

## Tredje varvet: sex rättningar mot fotona (2026-12-06)

| Sak | Rättat | Kvar |
|---|---|---|
| Cykelbanornas färg | Röd bara mellan x −150 och −30 på vattensidan (Mälartorgets kaj till Kornhamnstorg väst, Mapillary 2024-07-16 och 2024-08-06). Grå asfalt med vita linjer och symboler norr om stationen, vid Kornhamnstorg öst och på Skeppsbron | Var det röda slutar mellan fotona är gissat; slutet är ett rakt snitt |
| Lindraderna | 6 m mellan träden, kronan 3,2 m lång och börjar 3,7 m upp, minst 3,4 m till en fasad. 59 lindar | I s10 står kameran under en lind, och kronan täcker ett fasadhörn i bild utan att nå huset |
| De stora träden | Stadens egen trädmodell (Junotäppans `_tree`): stam med grenar, huvudmassa och tre mindre | Kronorna är fortfarande fasetterade på nära håll |
| Kakelfält och galler | Kakelfältet svart, 2,2 × 2,2 m, mitt i facket. Stängerna 12 cm isär, 5,6 cm breda, en yta per stång, sockeln 0,3 m | Ljuskartan har 10 bildpunkter per meter, så en stång är smalare än en bildpunkt: enstaka stänger blir mörka band. Tre ytor per stång bakades svarta mellan grannarna och prövades bort |
| Rummet under viadukten | Den mörka ytan står nu 6 cm utanför konturen i stället för 55 cm innanför, i mörk betong (0,20). Innanför konturen bakades både ytan och stängerna helsvarta på Munkbrohamnens sida. Sömmen mot terrängen är borta: banken börjar stiga först 2 m innanför kanten på den sänkta sidan (`VIA_FLAT` i `build_terrain.py`) | Djupet bakom gallret finns inte; det är en yta, inte ett rum. På Munkbrons sida (s02) ligger bankens taggiga kant kvar där rampen möter gatan |
| Gatstenskilarna | Öarna mellan körfälten läggs som asfalt (6 stycken, 799 m², mest Munkbron norr) och glappen under 3,2 m mellan körfälten från Kornhamnstorg öst till Slussplan sluts. Asfalt i sträckan 9 024 m², hela ön 29 665 m² | Den kantstensremsa som skiljer cykelbanan från gatan längs Kornhamnstorg är kvar som sten, som i fotot från 2024-08-06 |

Bladen: `munkbroleden-slussen/blad_fore2_efter3_1.jpg` till `_3.jpg` och `blad_fore2_efter3_uppifran.jpg` (t1 till t5).

### Avviker efter tredje varvet, per kamerapunkt

| Punkt | Avviker |
|---|---|
| s01 Riddarhustorget | Oförändrad. Den låga cykelbanan längs kanalen saknas |
| s02 Munkbron norr | Körbanan är en yta. Vid viaduktens ramp ligger en ljus bank med taggig överkant framför gallret |
| s03 Munkbron syd | Träden är rundare men fasetterade; fotots målade cykelfält syns inte från torget |
| s04 leden mitt | Gallret stämmer i rytm på håll. Avspärrningar och trafik saknas |
| s05 stationen norr | Grå cykelbana med linjer. Cykelställ och sparkcyklar framför gallret saknas |
| s06 entrén syd | Galler, svarta kakelfält och pelare finns. Stängerna är ojämnt ljusa (ljuskartans upplösning). Öppningen är stängd med grind (Kims beslut), den riktiga är öppen |
| s07 Mälartorget | Oförändrad: det lilla vita huset står kvar, inga träd i vyn |
| s08 Mälartorget mot kajen | Röd cykelbana och träd. Planket är en slät blå vägg |
| s09 Munkbrohamnen | Galler, kakelfält och pelare utan söm. Passagen med betongtak i fotot finns inte här |
| s10 Kornhamnstorg väst | Den röda banan ligger på vattensidan och syns knappt från kamerapunkten; i fotot ligger den i förgrunden. Kronan överst till vänster täcker ett fasadhörn i bild |
| s11 Kornhamnstorg mitt | Lindarna har egna kronor och synliga stammar men är kantiga lådor. Stenremsan mellan gata och cykelbana är bredare än fotots |
| s12 Kornhamnstorg öst | En asfaltyta med grå cykelbana. Fotots ljusa granitrefug saknas |
| s13 till s17 Slussen | Oförändrade |
| s18 Skeppsbron syd | Grå cykelbana med linje; trappan och räckena i fotot saknas |
| t1, t2, t5 uppifrån | Trädraderna och den röda banan syns. Viaduktens däck är nästan svart uppifrån, före som efter. Centralbron och järnvägen möter kulissens broar med synlig skarv |
| t3, t4 Slussen uppifrån | Oförändrade |

### Kollisionsdomarens brus

Hjälten genom saker gick 25 → 33 i andra omgången. Utrett: samma läge före gav 25 och 34 i två körningar, läget efter andra omgången 33 och 30, tredje varvet 32. Lådorna i `things.json` är identiska före och efter vid alla platser med genomgångar (389 lådor lika; de 46 och 21 som skiljer ligger i de fyra ombyggda delarna vid viadukten). Skillnaden är brus mellan körningar, inte ombakningen och inte bygget. Alla genomgångar är möbler inne eller husgeometri.

## Kontroller

Tal och utfall står i `TODO.md` under lägena 2026-12-05.
