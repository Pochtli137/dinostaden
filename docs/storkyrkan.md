# Storkyrkan inifrån

Kim 2026-12-06: "man kommer inte in i storkyrkan". Det var inget dörrfel: Storkyrkan var ett landmärke utan rum (`blender/landmarks/landmarks.py`, OSM-väg 8049504), och fanns inte bland `interiors` i `city.json`. Nu finns en dörr på Trångsund och ett kyrkorum bakom den.

## Vad som finns

- **Dörr** i tornets västfasad mot Trångsund: gångöppningen är 1,4 m bred och 2,4 m hög som spelets övriga dörrar, i en hög portal som syns längs gatan (mörka dörrblad och överljus i en rundbågig nisch 3 m bred och 6,1 m hög, omfattning, pilastrar, bjälklag och fronton i sten, 8,75 m till frontonens spets). Marken utanför och golvet innanför ligger på samma höjd, inget trappsteg.
- **Vapenhus** under tornet, 6,3 m brett, rakt in till mittgången.
- **Kyrkorum** 48,5 gånger 32,6 m: fem skepp, fyra pelarrader med 25 fristående tegelpelare, vita valv med tegelribbor (stjärnvalv i mittskeppet, kryssvalv i sidoskeppen), rutigt stengolv, trägolv under bänkarna.
- **Inredning:** bänkar med mittgång, predikstol på fjärde pelaren i norra raden, två kungastolar på femte pelarparet, silveraltaret vid östväggen under rosettfönstret med altarring, sjuarmad ljusstake, dopfunt, orgelläktare över västdörren, ljuskronor, Vädersolstavlan på södra väggen, och Sankt Göran och draken i inre norra sidoskeppet bredvid koret.
- **Gå runt:** mittgången, sidoskeppen, tvärgångar vid varje pelarpar, runt Sankt Göran på alla sidor, fram till altarringen.
- **Dinosaurier:** samma regel som i rummen. Rovödlor har celler i kyrkan (14 926 av rummets 25 111 celler), T. rex och triceratops har inga. En triceratops kan ramma dörren och en T. rex bryta fasaden och sträcka in huvudet, som vid varje annat rum (`breakin.js`, orört).
- Inga nya spelmoment, rutor eller skyltar. Bänkar, altare och andra möbler blir gömställen av sig själva genom `hide.js`, som i rummen ("bakom kyrkbänken").
- Agnes replik i sidouppdraget Sankt Göran ("Originalet står inne i Storkyrkan") är nu bokstavligt sann. Sidouppdragens flöde, uppdragsplatsen `storkyrkan`, prästen vid östgaveln, klockan i tornet och strålkastaren är orörda.

## Hur det är byggt

| Var | Vad |
|---|---|
| `tools/slice/storkyrkan.py` | Planen i kyrkans egen ram (u längs kyrkan mot öster, v mot norr): hallen, vapenhuset, pelarna, möblerna. Skriver `blender/cache/storkyrkan.json`. Med `--apply`: rummet in i `city.json` (`interiors`, väggarna sist bland rummens väggar, de två fasadväggarna vid dörren kortade så att alla väggindex ligger kvar), hjältens och rovödlans bitar i `nav.png`, och rummet i delens lista i `blender/cache/city_plan.json`. Portalens fotavtryck (pilastrarnas socklar och stenomfattningen, fyra lådor) skrivs i rummets `solids`, som `web/src/obstacles.js` `loadBaked` gör fasta; måtten står i `PORTAL_SOLIDS` och ska följa `tower_storkyrkan` i `landmarks.py`. `--undo` tar ut det. |
| `blender/landmarks/storkyrkan_inne.py` | Rummet som ett nät, `<del>_kyrka_int_props`: golv, väggar, fönster, pelare, valv, möbler. Ljuset bakas i hörnfärgerna (Cycles, ljuskronor som punktljus, fönstren som lysande ytor), ingen ljuskarta. |
| `blender/landmarks/landmarks.py` | Dörrhålet i tornets västvägg med smyg och omfattning, bara när `storkyrkan.json` finns. |
| `blender/city_build.py` | Rum av sorten `church` byggs av modulen ovan och inte som butiksrum; varje `*int_props` får bakat ljus. |
| `tools/slice/storkyrkan_bygg.sh` | Kedjan: planen, delen `t-1_-2` (cirka 20 s) och bytet in i staden. Därefter bakas `things.json` och synligheten om. |
| `web/src/terrain.js` `setFlatZone` | Ett plant golv: markmodellen lutar 3 m under kyrkan (13,0 till 16,1 m), så kyrkorummets nät och allt som står på marken där (hon, folk, djur, kameran) läggs på dörrens höjd, 13,57 m, med en meters ramp i dörröppningen. Kyrkans yttre rörs inte. Zonen står i `city.json` (`interiors[].flat`). |
| `web/src/city.js` | Kyrkorummets nät ritas obelyst med de bakade färgerna (`MeshBasicMaterial`), fönstren och rosetten som ljus; rum med egna valv får inget platt tak. |
| `web/src/game/camera/inside.js` | I rum med valv behåller kameran gatans avstånd och vinkel i stället för rummens korta arm. Rummets `ceiling` är 70 m, så ingenting av kyrkan skärs bort när hon är inne; hon och kameran är båda i rummet. |
| `web/scripts/storkyrkan_bilder.mjs`, `tools/slice/storkyrkan_blad.py` | Bilder inifrån från samma håll som fotona, och jämförelsebladen av dem. |

Efter en ny `build_city.py` körs `tools/slice/storkyrkan_bygg.sh` igen, som navpassen.

**Vid ihopslagning:** `blender/cache/city_plan.json` och `blender/cache/storkyrkan.json` är gitignorerade. Kör `python3 -I tools/slice/storkyrkan.py --apply` i huvudkatalogen innan delen `t-1_-2` byggs om där, annars försvinner rummet ur delen och dörrhålet ur tornet. De byggda filerna (`city.json`, `nav.png`, delen, `things.json`, `pvs/`) följer med grenen.

## Belagt och gissat

**Belagt (källa):**
- Ingången: OSM-nod 1763582126, `entrance=main`, Trångsund 1, ett hörn på tornets västfasad i väg 8049504. Svenska kyrkans besökssida (primär): "Besöksadress huvudentré: Trångsund 1". Dörren ligger 0,01 m från noden.
- Femskeppig hallkyrka: Riksantikvarieämbetets bebyggelseregister (primär), Wikipedia (sekundär).
- Planen: pelarrader, 8 travéer, travéernas längder, skeppens bredder, vapenhusets bredd, de inbyggda rummen i yttre norra skeppets västra del, predikstolen med trappa på fjärde pelaren i norra raden och kungastolarna mitt emot varandra på femte paret. Mätt i planritningen på Commons ("Storkyrkan planritning.jpg", public domain, med skalstock), fel cirka 0,3 m. Planens inre mått 48,5 gånger 31 till 32,6 m; spelets hall är 48,5 gånger 32,6 m och rak, verklighetens norrvägg går snett.
- Tegelpelare utan puts och tegelribbor mot ljus puts: Svenska kyrkans historiksida (primär: putsen togs bort 1903 till 1909) och fotona.
- Sankt Göran och draken norr om koret, gruppen 3,75 m och cirka 6 m med sockel: Wikipedia (sekundär, en källa). Platsen mellan pelarna i andra travén från öster är läst ur två foton (Halama 2019, AleWi 2025), en slutledning.
- OSM har också en nod för skulpturen inne i kyrkan (12514366764, `indoor=yes`).
- Sjuarmade ljusstaken 3,7 m: Wikipedia (sekundär). Platsen vid inre södra skeppets östände är läst ur foton från 2015 till 2022; på ett foto från 2025 syns den inte där.
- Silveraltaret i ebenholts och silver vid östväggen, rosettfönstret över det, orgelläktare på två kolonner över västdörren, rutigt golv i rött och grått, trägolv under bänkarna: foton.
- Vädersolstavlan hänger i kyrkan, 163 gånger 110 cm: Wikipedia (sekundär).

**Gissat:**
- Alla höjder. Ingen källa för valvhöjden hittades. Valvens anfang 9 m, hjässa 15,5 m i mittskeppet, 14,5 m i de inre sidoskeppen och 12,5 m i de yttre är avlästa mot pelarna i fotona.
- Var Vädersolstavlan hänger (här: södra väggen, femte travén från väster). Fotona visar bara en putsad vägg intill ett fönster.
- Dopfuntens plats.
- Väggarnas tjocklek (2,3 m av OSM-konturen per sida, så att planens inre mått går ihop med OSM:s yttre).
- Bänkarnas antal och längd; planritningens bänkar är från omkring 1900.
- Fönstrens mått och antal (ett per travé).
- Ljuset: styrkan hos ljuskronor och fönster är vald efter ögat mot fotona.

## Foton och licenser

Jämförelsebladen `docs/storkyrkan/jamforelse_1.jpg` och `jamforelse_2.jpg` visar spelets bild bredvid fotot från samma håll. Fotona är nedskalade och ligger i bladen med upphov och licens:

| Bild | Wikimedia Commons | Upphov | Licens |
|---|---|---|---|
| Mittgången mot koret | Catedral de Estocolmo - BugWarp (2).jpg | BugWarp, 2019 | CC BY-SA 4.0 |
| Valven | Vault, Storkyrkan Church, Stockholm, Sweden julesvernex2.jpg | Jules Verne Times Two, 2022 | CC BY-SA 4.0 |
| Sankt Göran och draken | Stockholm-Storkyrkan DSC6794.jpg | Rainer Halama, 2019 | CC BY-SA 4.0 |
| Predikstolen | Wikimania 2019 by Deryck day 0 - 09 Stockholm Cathedral.jpg | Deryck Chan, 2019 | CC BY-SA 4.0 |
| Kungastolarna och koret | Stockholm Storkyrkan Innen 2.JPG | Zairon, 2013 | CC BY-SA 3.0 |
| Silveraltaret | Stockholm Storkyrkan Innen Hochaltar 2.JPG | Zairon, 2013 | CC BY-SA 3.0 |
| Orgeln och västdörren | Nave, Storkyrkan Church, Stockholm, Sweden julesvernex2.jpg | Jules Verne Times Two, 2022 | CC BY-SA 4.0 |
| Vädersolstavlan | Vädersolstavlan i Storkyrkan av Urban målare 1535, kopia av Jacob Heinrich Elbfas 1636, 01.jpg | Bysmon, 2018 | CC BY-SA 4.0 |
| Ingången | Storkyrkan flowers1.JPG | Atlantic Chef, 2010 | CC BY-SA 3.0 |

Planerna: "Storkyrkan planritning.jpg" (public domain) och Pehr Flodings kröningsplan 1772, "Ritning storkyrkan giii kroning.jpg" (public domain). Alla 30 källbilder med upphov och licens står i `src_assets/landmarks/refs/storkyrkan-inne/refs.json` (gitignorerat). Modellen är byggd efter fotona, inga foton används som textur.

## Vad som skiljer mot fotona

Bladen är granskade av agenten som byggde, inte av någon annan. Tre rättningsvarv är gjorda. De två första: planen flyttad till planritningens mått, tegelfärgen mörkare, tunnare ribbor, knippepelare, kungastolarna om från lådor till låg bänkinhägnad, altaret bredare och högre, bänkarna mörkare. Det tredje (2026-12-09, efter samordnarens granskning av bladen): kungastolarnas draperier från stora blå skivor till två smala veckade våder under en liten krona på pelaren; Sankt Göran och draken ombyggd (mörk stegrande häst, förgylld ryttare med svärdet höjt, grön drake med vingar under, gruppen 4,4 m över sockeln, 6,8 m i allt mot källans cirka 6 m); hög portal runt dörren. Det här skiljer fortfarande:

- **Ingången.** Verklighetens portal har fem sex trappsteg, kolonner och skulpterad sten; hela dörren öppnas. Spelets portal står i gatunivå utan trappa, är släta stenblock, och bara en 1,4 m bred öppning i de mörka dörrbladen går att gå igenom. Måtten är avlästa ur ett foto, en gissning. Tornets nedre del är mörkröd i spelet, fotonas är ljusare.
- **Koret** ligger tre steg upp i verkligheten och har järngaller mot norr och söder. I spelet är golvet ett plan och gallren saknas.
- **Valven.** Verklighetens stjärnvalv har fler ribbor och runda slutstenar; sidoskeppens valv är bemålade. Spelets har färre ribbor, ingen bemålning.
- **Pelarna** är grövre och jämnare i färgen än fotonas, utan synliga ljusa fogar på håll och med vit sockel i stället för tegelsockel.
- **Sankt Göran och draken** är fortfarande grova volymer av klot och rör: silhuetten (stegrande häst, ryttare med höjt svärd, drake under) går att läsa från söder och sydväst, rakt västerifrån ser man hästen framifrån och formen blir otydlig. Gruppen är mindre i bilden än på Halamas foto, som är taget nära. Fotots rikedom (hjorthorn, sköldar, relieferna, prinsessan på egen sockel, gallret runt) finns inte.
- **Silveraltaret** är svarta lådor med silverfält i tre våningar. Fotots figurer och det målade draperiet bakom saknas, altarringen är en enkel balustrad.
- **Predikstolen** är en åttkantig korg med ljudtak och trappa i brunt och guld, utan skulpturerna.
- **Kungastolarna:** draperierna är smala blå våder med raka veck, kronorna små och enkla; fotonas är rikt draperade med förgyllda figurer.
- **Orgeln** är fem vita torn med grå pipor; verklighetens är förgylld och bredare, med läktare in i sidoskeppen.
- **Vädersolstavlan** är en blå himmel med tre ljusa ringar över ett brunt fält i svart ram, inte målningen. Ramen saknar snideri.
- **Fönstren** har enkla spröjsar, inget masverk; rosetten är tolv blåvioletta fält.
- **Bänkarna** saknar de svängda vita gavlarna.
- **Saknas helt:** sidoläktarna i de yttre skeppen, gravmonumenten, Ehrenstrahls två stora målningar, baldakingraven i nordost, kororgeln, entrékassan, ingångarna i norr och söder.
- **Ljuset** är jämnare och ljusare än i fotona.

## Domarna

Agenten som byggde dömer inte själv; det här är domarnas egna rader. Före är `origin/main` (`9fad95d`) i en egen worktree, efter är grenen `storkyrkan-main`, båda 2026-12-09 mot var sin testserver.

| Domare | Före (main) | Efter (grenen) |
|---|---|---|
| `dorrar.mjs` | 100 av 100 dörrar går att gå in genom | 101 av 101 dörrar går att gå in genom |
| Skyddsnätet | 6 av 6 kontroller gick igenom på 1383 s (kö bakom andra agenter) | 6 av 6 kontroller gick igenom på 188 s: kedja 234 steg, genomspel 5 av 5, sido 115 av 115, smoke 16 av 16, vyer 5 av 5, profil 26 av 26 |
| `kollision.mjs`, ensam | hjälten genom saker 8, fast 0, darrar 5, instängd 1, fotavtryck som inte följde 0, folk genom saker 1, dinosaurier genom saker 2 (genom hus och rum, inbrotten: 2), gårdens djur genom saker 0, tom mark i fotavtryck 0.8 m², mål som inte nås 2, sidfel 0 | körning 1: hjälten genom saker 12, fast 0, darrar 1, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 2 (genom hus och rum, inbrotten: 15), gårdens djur genom saker 0, tom mark i fotavtryck 2.7 m², mål som inte nås 2, sidfel 0. Körning 2: hjälten genom saker 5, fast 1, darrar 2, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 2), gårdens djur genom saker 0, tom mark i fotavtryck 3.2 m², mål som inte nås 2, sidfel 0 |

Skyddsnätets första körning på grenen gav 5 av 6: sido föll hos Mogges med "Cannot read properties of null (reading 'M')" efter 2079 s i kö vid last 34. Omkörningen på lugnare maskin gav 6 av 6. Orsaken är inte utredd.

**Kollisionsdomaren brusar mellan körningar.** Tre körningar samma dag, samma kod inom grenen: hjälten genom saker 12 och 5 på grenen, 8 på main; fast 0 och 1 på grenen, 0 på main; darrar 1 och 2 mot 5. Fallet fast 1 flyttar: Köpmangatan (86.4, -5.5) den 6 december, "sido_mogges gå möbel inne 25.7, 44.5" den 9 december, inget i den andra körningen. Inget av fallen ligger i eller vid kyrkan. Det är en main-körning mot två på grenen, så det går inte att säga mer än att skillnaderna ligger inom det körningarna skiljer sig sinsemellan.

Kyrkans rad, körning 1: "storkyrkan: löst 1 saker (0.1 m²), tom mark i fotavtryck 0 m²; spring 186 försök mot 41 saker: inga; fast 0, darrar 0; gå 176 försök mot 40 saker: inga; fast 0, darrar 0; cykel 0 försök mot 40 saker: inga; fast 0, darrar 0; gata 40 s: dinosaurie genom hus 1" (ett inbrott genom kyrkdörren). Körning 2: samma utom "gata 40 s: inga".

**Bildtid** är inte ommätt efter rättningsvarvet. Mätningen den 6 december på den gamla grenen (`fart.mjs`, `SLOT_EXCLUSIVE=1`, `THROTTLE=4`, störd maskin): inne i kyrkan cpu p50 23,0 ms och p95 27,3 ms, 413 ritanrop; Trångsund utanför dörren 29,4 / 32,8 ms mot dåvarande masters 31,4 / 58,2 ms; Stortorget 24,6 / 29,2 mot 24,8 / 32,6 ms.

Delen `t-1_-2` gick från 52 795 till 99 913 trianglar. Synligheten (`pvs/`, 18 955 celler) och `things.json` (1 007 lådor, main 1 002) är ombakade på grenen efter sista bygget.

## Overifierat

- Ingen iPad, Safari eller barn. Allt är sett i headless Chrome på en Mac.
- Dinosaurier inne i kyrkan är inte spelade: navet ger rovödlor celler, och domaren såg en triceratops ramma dörren, men ingen jakt inne i kyrkan är prövad.
- Gömställena bakom bänkar och altare är inte prövade i spel.
- Kameran är sedd i stillbilder från tretton lägen, inte i rörelse genom hela rummet; nära pelare och kungastolarnas draperi kan den skymmas (före rättningsvarvet blev en bildvinkel vid predikstolen helt blå av draperiet; den är inte omprövad i rörelse).
- Bildtiden är inte ommätt efter rättningsvarvet och portalen; den äldre mätningen gjordes på störd maskin.
- Portalen har fotavtryck sedan 2026-12-11 (rummets `solids`); den som går tätt längs väggen stannar mot pilastern och får gå runt den.
- Fyndet vid sidan om: i `city.js` `_prepareMesh` träffar villkoret för `int_props` aldrig för de vanliga rummens möbler (det läser primitivens eget namn), så de ritas belysta. Inte ändrat här.
- Inte deployat.
