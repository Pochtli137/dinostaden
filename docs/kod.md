# Koden i web/src: vad som ligger var (refaktoreringen 2026-11-22)

`web/src/main.js` var 3 720 rader och kopplade ihop allt. Den startar nu bara spelet, och spelets delar ligger i `web/src/game/`, en fil per ansvar. Äldre rapporter i `docs/` säger `main.js` om saker som nu ligger här; tabellen längst ner säger var.

## Lagren

Beroendena går åt ett håll, nerifrån och upp. En fil importerar bara från filer ovanför sig i listan (kontrollerat: inga cykler mellan modulerna i `game/`).

| Fil | Rader | Vad |
|---|---|---|
| `game/state.js` | ~200 | URL:ens växlar (`params`, `STAD_HELA`, `BLASTER`, `AD_STRAFE`), tillståndet `G`, världen `W`, området `A`, inmatningen `IN`, händelseloggen `log`, målraden och rutan mitt på skärmen, muspekarlåset. Importerar inget ur `game/` |
| `game/render.js` | ~120 | Renderaren, scenen, kameran, ljusen, himlens och efterbehandlingens växlar, `render()` (backarna, vattnets bild, efterbehandlingen) |
| `game/camera/common.js` | ~230 | Det kamerorna delar: bommens gränser längs navrutnätet, det bortskurna huset, solens skuggfrustum och hålet runt henne, vad kameran ser (`inView`, `view`) |
| `game/camera/proxy.js` | ~210 | Kamerans voxelkopia av nivåns meshar och knuffen bort från den |
| `game/camera/inside.js` | ~40 | In i eller ut ur ett hus: det bortskurna huset |
| `game/camera/re4.js` | ~900 | Resident Evil 4-kameran (`docs/re4-kamera.md`); linsen står bara där hon själv kunde stå, 0,22 m från proxyns ytor (en plats närmare trycks ut ur proxyn) och inte där hon tonas om en plats längre ut går, och följaren tar sådana steg och går bara förbi en låg vägg eller en disk, aldrig genom något solitt; står den bakom en vägg från henne går den direkt till målet (2026-12-14, 12-20 och 12-21, avsnittet Linsen i väggen där; sökningen `scripts/hornkamera.mjs`); blicken går hela varvet runt henne (2026-12-14, 5.2 där; kontrollen `scripts/kamera_varv.mjs`) |
| `game/camera/old.js` | ~50 | Kameran före 2026-10-29, bara för pilotposen (`__game.pose`) |
| `game/camera/index.js` | ~45 | `updateCamera()`: kameran, solen, hålet, dinosaurierna för nära linsen |
| `game/combat.js` | ~165 | Låsningen, blastern och pistolen, pilens träff, mynningen utanför väggarna, lasersiktet |
| `game/animals.js` | ~125 | Dinosauriernas pool, öns spawnzoner, avståndsfälten mot henne |
| `game/area.js` | ~340 | Ett område byggt och rivet: `loadFirstLevel`, `attachLevel`, `buildHide`, `buildCrowd`, `regionDrama`, `dropRegion`, `enterRegion` |
| `game/ferryflow.js` | ~90 | Djurgårdsfärjan mellan områdena: tidtabellen på eller av (Slussen stängd före Båten, uppdragsbåten), överfarten, uppdragsbåten som blir färjan, var uppdragen var när hon åkte (`W.areaMissions`) |
| `game/round.js` | ~330 | En runda: titeln, start, Fortsätt i ett annat område, Försök igen, Spela igen, skadan, stjärnan, slutet (båten, misslyckat uppdrag, i land från färjan) |
| `game/input.js` | ~210 | Tangenter, mus, styrplatta, paus, Kims växlar F, M, L; spaken från pek blir `forward`, `sprint` och `stick` i `currentInput()` |
| `game/touch.js` | ~250 | Pekstyrningen för iPad: spaken, titta, Skjut, Huka, Dörr, paus, Safaris gester, helskärm, liggande läge (`docs/pek.md`) |
| `game/update.js` | ~340 | En bildruta (`update`) och loopen (`frame`), testbotarna |
| `game/boot.js` | ~180 | Laddningen: första området, figurerna, ljuden, dramat, uppvärmningarna |
| `game/hooks.js` | ~230 | `window.__game` och, med `?debug=1`, `window.__dbg` |

## Världen och området

- **`W`** (state.js) är det som lever hela spelet: ljudmotorn, hjälten, dinosauriernas kroppar, effekterna, fyrarna, färjan, kulissen, himlen. `boot.js` fyller den.
- **`A`** (state.js) är området hon är i: nivån, gatulivet, gömställena, folket, skyltarna, dörrarna, skymningen, regissören, uppdragen och gården. **Bara `area.js` skriver i `A`.** `dropRegion()` river allt, `enterRegion(id)` bygger nästa ute på vattnet, och `boot.js` bygger det första med samma funktioner.
- **`IN`** är det som samlas mellan bildrutorna från mus och styrplatta och förbrukas av kameran.
- **`ROUND`** (state.js) är de tre anrop som går uppåt i lagren: uppdragen slutar (båten), misslyckas, och hon kliver i land från färjan. `round.js` sätter dem.

## Skyddsnätet

Samma körningar före och efter varje steg, mot testservern (`npx vite --config src/tests/vite.test.config.mjs --port 5195`), med ett kommando från `web/`. Testservern svarar 404 på filer som inte finns, som produktionen gör (`appType: 'mpa'`, 2026-12-21; förut svarade den `index.html` med 200 och dolde en fil som saknades). Den har en egen cache för förpaketerade beroenden i varje utcheckning (`cacheDir`, `web/.vite-test/`, gitignorerad, 2026-12-22). Förut delade alla utcheckningar `web/node_modules/.vite` genom länken, och en server vars cache en annan utchecknings server byggde om under den gav då sidan three.js i två kopior (807 av 1 919 nät var av sidans egen `THREE.Mesh`, 0 av 72 skinnade av dess `SkinnedMesh`; det byggda spelet har en kopia; vilken server som drabbades berodde på startordningen, se sist i Domare mot fryst kod). Samma kod var cirka 0,75 ms långsammare per bildruta (CPU p50 strypt fyra gånger, Stortorget) ur ett worktree än ur huvudkatalogen, så en tidigare jämförelse mellan en gren ur ett worktree och `main` ur huvudkatalogen kan bära det felet, åt det håll som startordningen gav; att de två kopiorna är orsaken är inte mätt (mot det talar att `skyltar` ur ett worktree inte var långsammare än `main` 2026-12-21). Jämför tid bara mellan sidor ur samma slags server:

```
node scripts/skyddsnat.mjs --url http://127.0.0.1:5195          # allt, botarna i snabbläge, parallellt
node scripts/skyddsnat.mjs --url http://127.0.0.1:5195 --realtid   # botarna i realtid
node scripts/skyddsnat.mjs --bara genomspel,kedja --pek --tag fore  # några, plus fingrarna; vyernas bilder som vy_fore_*
```

Det kör genomspelet (de fem i en följd), smoke, profil, kedjan till gården, sidouppdragen (Bashqim, kungen, Lena) och vyerna, var och en i en plats ur `scripts/slot.sh`, och skriver en rad per kontroll när den är klar (utfallet, tiden, kön) och loggarna i `blender/cache/skyddsnat/`. Botarna (genomspelet, kedjan, sidouppdragen) går i snabbläge i lätta platser (`SLOT_LIGHT=1`, `DINO_LIGHT_SLOTS`, sex som standard); smoke, profil och vyerna ritar och tar vanliga platser (`DINO_SLOTS`, tre). En mätning av bildtid (`SLOT_EXCLUSIVE=1`) väntar på alla platser, de lätta också.

Var för sig, som förut:

```
CONT=1 URL=http://127.0.0.1:5195/ scripts/slot.sh node src/tests/genomspel.mjs     # de fem i en följd (REALTID=1 i realtid)
URL=http://127.0.0.1:5195/?seed=1 scripts/slot.sh node src/tests/smoke.mjs
URL=http://127.0.0.1:5195/ scripts/slot.sh node src/tests/profil.mjs
URL=http://127.0.0.1:5195 FARJA=0 EXTRA='&uppdrag=test' scripts/slot.sh node scripts/gard_bilder.mjs scripts/gard_planer/kedja.mjs   # Båten till gårdens gryning (uppdragsboten: teleporterar, hoppar över minispelen)
URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/gard_spel.mjs           # gården som ett barn spelar den: tangenter, inga teleporter, alla minispel spelade, 7 av 7
URL=http://127.0.0.1:5195 PEK=1 scripts/slot.sh node scripts/gard_spel.mjs     # samma med fingrar (iPad 1180 x 820), när gården, minispelen, pek eller övergången ändras
URL=http://127.0.0.1:5195/ TAG=<namn> scripts/slot.sh node src/tests/vyer.mjs     # fem fasta platser
URL=http://127.0.0.1:5195 W=1180 H=820 scripts/slot.sh node scripts/pek_bilder.mjs   # med bara fingrar (iPad), när pek eller titeln ändras
URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/cykel_spel.mjs          # cykeln som ett barn spelar den: till affären, en slinga, av, in genom en dörr och ut, på igen (PEK=1 med fingrar, HJALTE=kille); när bike.js, hjältens rörelse, kameran eller pek ändras
node scripts/cykler.mjs     # importerna: cykler, lagren, filer ingen importerar (exit 1 vid cykel; i dag en, i sido, se Granskning 2026-11-22)
```

Genomspelets tider per uppdrag varierar mellan körningar (strömningen är asynkron), mest i uppdrag 4 och 5; kedjan slutar på gårdens gryning efter 224 till 225 steg (275 till 278 före 2026-11-30, när Skymningen hade raptorer).

`gard_spel.mjs` (2026-11-22) räknas: kedjan ovan bevisar uppdragens logik men har aldrig gått in i ett minispel, och därför syntes det inte att spelet frös i första bildrutan av ett minispel när gårdshunden följde efter henne (`farm.js` `_dog` läste `hero.heading` av null, `update()` kastade och loopen i `update.js` stannade). Den spelar gården från färjans landning med berättelsen på (Mormor på bryggan spelas ut), går med riktiga tangenter eller fingrar, pratar med Mormor med E eller ett tryck, spelar varje minispel till slut med spelets egen bra bot som tangenttryck eller fingrar, leder in djuren, stänger porten och hukar. Kvällen spelas blint sedan 2026-12-01: skriptet vet inte var djuren står, det går dit lapparna blåser och står still där inga finns, och Skymningen räknas bara om alla djur var inne innan tiden tog slut (`KVALL=facit` ger det gamla läget, `START=6` börjar vid Fåren). Godkänt: `7 av 7 gårdsuppdrag spelade` och `inga sidfel`; en bildruta som kastar avslutar körningen som fel. `FORTS=1` (en profil som avbröts efter Mjölkningen, sidan laddad igen, Fortsätt) och `VAG=baten` (Båten och båten över i stället för färjan) när sparandet eller övergången ändras. Bilder och logg i `blender/cache/gard_spel/`.

## Kollisioner (2026-12-05, gren `kollisioner`; resterna 2026-12-05, gren `worktree-agent-a1007c5991b502902`)

Kims order: "man ska inte kunna gå in i föremål/bilar/saker." Allt som ser fast ut anmäler sitt fotavtryck på ett enda ställe, `web/src/obstacles.js`, och alla som går frågar där.

**Varför det gick att gå igenom saker.** Väggarna kommer ur navet, som bakas med staden. Det som ställs ut efteråt (sidouppdragens stånd och bil, cyklarna vid affären, picknickbord och annat i delarnas geometri, möbler i rummen, krukor, stuprör) hade ingen kollision alls: navet visste inte om dem och ingen annan kod frågade.

**Hur det fungerar nu.**
- Ett fotavtryck är en vriden låda (eller flera, för en L-form eller en ring), läst ur sakens verkliga geometri mellan 0,25 och 1,2 m över marken (`OBST.BAND`): en trottoarkant ligger under, en skylt över.
- Källor, alla ur data och ingen handskriven lista: `things.json` per område (bakad ur delarnas geometri av `scripts/kollision_baka.mjs`), sidouppdragens set (`sido/index.js` följer dem med `track`), cyklarna (`bike.js`), krukor, stockrosor och stuprör (`dressing.js`), Kastellholmens tavla, och det ett rums dörr har stående i gatan (`interiors[].solids` i `city.json`, lådor som i `things.json`: Storkyrkans portal, skriven av `tools/slice/storkyrkan.py`).
- Lådan tar gångbitarna ur navets rutor runt sig, så alla som planerar en väg (folket, följet, Mormor, djuren, dinosaurierna) går runt den utan egen kod.
- Den som går knuffas dessutom ut ur lådan exakt (`solid()` efter `nav.collide`): hon stannar mjukt och glider längs kanten som längs en husvägg. `standOk()` låter henne stå på en ruta som bara en sak tagit, annars fastnade hon vid sneda lådor (rutan är 0,25 m, för grov).
- En sak som flyttas eller göms tar fotavtrycket med sig (`track`, tittar var 0,4 s). Det som ligger under 0,25 m eller hänger över 1,2 m anmäler inget, och en sak märkt `userData.noCollide` inte heller (fisklådan hos Mogges, som hon bär).
- En form med luckor styckas så att luckan förblir hennes. I spelet: när sakens låda rymmer en tom ruta på `OBST.ROOM` delas den i block om 0,5 m. I bakningen: en del vars vridna låda är minst 4 m² och fylld till mindre än hälften (ett räcke i vinkel, foten av ett berg) styckas i block om 0,5 m i lådans egen riktning (`GLES_M2`, `GLES_FYLL`, `GLES_BLOCK`; `GLES=0` stänger av). I Gamla stan är det 7 delar som blir 531 bitar och tar 96 m² i stället för 309; på Skeppsholmen ingen, bakningen där är oförändrad byte för byte.
- En sidoperson står kvar på sin plats även när en sak tagit rutan (`sido/index.js` `snap`): kocken står bakom sin egen disk.
- **Dörrar och stjärnans platser hålls fria med en gångfil, inte med en zon.** Varje dörr till ett rum har en fil rakt genom öppningen, 1,2 m åt vardera hållet, och varje plats för stjärnan en punkt (`lane`). En bakad låda som når in i en fil skärs: rutorna närmare filen än `OBST.LANE` (0,45 m, hennes radie plus en tiondel) tas bort och resten står kvar som fasta bitar (`_clip`). Förut lämnades hela saken utan fotavtryck om den låg inom 1,2 m från en dörr (30 saker i Gamla stan; nu 1 som ligger helt i en fil, dörrbladet vid Storkyrkoskolan, och 6 som skulle skära av ett rum).
- Aldrig instängd: en låda som skulle skära av en gata tas inte ur navet (`_cuts`), och står hon ändå mitt i en sak (den ställdes där hon stod, omstart, ut genom en dörr) flyttas hon efter `IN_THING_S` till närmaste fria plats utan vägg emellan (`escape`), i första hand mark som ingen sak tagit och som hänger ihop med minst `OBST.ROOMY` rutor (inte en ficka bakom saken), inom `OBST.OUT_M` (5 m). Klämd i en springa mellan en sak och en vägg: samma sak efter `HELD_S` (`pinched`).
- Hon kan inte krypa in i en sak en bildruta i taget: om steget slutar i en sak och det förra inte gjorde det står hon kvar (`hero.js`). Det var rycket vid Järntorget: hon gled in i en hylla längs väggen och flyttades sedan 0,75 m av `escape`.
- **Dinosaurierna är fasta mot saker.** `dinos.js` `_move` knuffar varje steg ut ur lådorna (`THING_R`: rovdjuret 0,45 m, de stora 0,6 m från sin mitt) och tar inte ett steg som slutar i en sak; trikens rusning stannar vid en sak som vid en vägg. Inbrotten är kvar (triken genom en port, T. rex huvud genom en fasad): de är regisserade och domaren räknar dem för sig.
- Hos Mogges är pallarna fasta. Disken står 1,85 m in från dörren (förut 2,1) och pallarna 0,2 m från disken (förut 0,3), så gången mellan pallarna och rummets bord rymmer henne (`R.DISK_IN`, `R.PALL_UT` i `sido/quests/mogges.js`).

**Rattar** (en rad per värde): `OBST` överst i `obstacles.js` (bandet, marginalerna, filens bredd `LANE`, `ROOMY`, hur långt `escape` letar), `IN_THING_S` och `HELD_S` i `hero.js`, `THING_R` i `dinos.js`, `PIPE_HW`, `PIPE_HD`, `PIPE_OUT` i `dressing.js`, `GLES_*` i bakningen.

**Köra** (från `web/`, mot testservern):

```
SLOT_LIGHT=1 scripts/slot.sh node scripts/kollision.mjs       # domaren: per slag går igenom, stannar, glider, fastnar, darrar; når målen; följer; inne (TAG, MOT, PLATS, GANG, O)
scripts/slot.sh node scripts/kollision_baka.mjs               # baka things.json för ett område (O=gamla|skepps); GRANSKA=1 skriver i stället allt i området som saknar fotavtryck
scripts/slot.sh node scripts/kollision_serier.mjs             # bildserier var 0,2 s (SCEN=hon_bil,hon_stand,hon_lucka,hon_cykel_bord,hon_mogges,dino_bord,dino_stand)
scripts/slot.sh node scripts/kollision_vagg.mjs                # ett landmärkes väggyta som lådor i city.json solids (LM=tunnelbanan, TORR=1 skriver inget)
scripts/slot.sh node scripts/munkbro_prov.mjs                  # provet vid stationens vägg (ANTAL=24, KARTA=1, BILD=1, SAKER=0)
```

Baka om `things.json` efter varje ombyggnad av delarna eller navet (nya bilar, räcken och gatumöbler kommer då med av sig själva), och kör domaren efteråt: den slutar med exit 1 om hon eller en dinosaurie går igenom något, hon fastnar, blir instängd eller ett mål inte nås.

**Vad domaren prövar.** Platserna är torgen och gatorna, sidouppdragens set, rummet hos Mogges och sedan 2026-12-05 Munkbron, Munkbroleden, Mälartorget, Slussplan, Slussen, Vattentorget och bergkanten. Vid varje plats trycks hon mot sakerna (klumpar av geometri som sonden ser, och bakade lådor som ingen klump täcker: räcken och bergets fot). Slutraden räknar hjälten genom saker, fast, darrar, instängd, folk genom saker, dinosaurier genom saker (inbrotten genom hus och rum för sig), gårdens djur genom saker och `tom mark i fotavtryck` (hennes mark inne i en fast låda utan geometri inom 0,5 m: en låda som tar mer än sin sak). Instängd prövas bara i fotavtryck hon kan komma till (fri mark intill, sammanhängande 25 m²); de andra räknas som oåtkomliga. Bilen (`GANG=bil`) ställs 2,4 m från saken i stället för 1,6 m (nosen når 1,76 m från mitten), bara där den står fritt, och backar därifrån i stället för att vridas runt på stället; ställen där den inte ryms skrivs ut som inte prövade, och det som händer med en dinosaurie inom 4,5 m eller någon inom 3 m skrivs ut per plats men räknas inte som sakens (2026-12-11). Backar bilen inte 0,6 m rakt backar den med ratten åt vänster och sedan åt höger innan den räknas som fast (2026-12-12: tvärs över en gata vid bilens gräns backar den inte rakt mot väggen bakom men väl i en båge, `docs/fordon.md`). Ett fast försök skrivs med varifrån det kom, `FORSOK=1` ger en rad per försök, och `scripts/bil_fast_prov.mjs` spelar ett sådant försök med bilder uppifrån. Sakerna bilen prövas mot letas runt där hon står när motorcykeln är klar, så `GANG=motorcykel,bil` och `GANG=bil` prövar olika ställen.

**Bakningen gick inte hela vägen.** Stoppen slutade en halv ruta före områdets bortre kant, så de sista 9,5 m i söder (kajen vid Vattentorget) bakades aldrig; rättat 2026-12-05 (435 lådor blev 978 med styckningen och kanten).

**Det som sticker ut ur en vägg mindre än hennes radie ser bakningen inte (2026-12-11).** Bakningen läser geometri på rutor hon får gå, och hennes rutor börjar 0,35 till 0,5 m från väggen. Storkyrkans portal står 0,47 m ut ur navets vägglinje (pilastrarnas socklar) och 0,25 m (omfattningen): ingen ruta, ingen låda, och hon stod med mitten 0,40 m från väggen, halvvägs in i stenen. Sådant anmäls med rummet i stället: `interiors[].solids` i `city.json`, som `loadBaked` lägger ut som valfria lådor (`nivå:portal`) efter dörrarnas gångfiler, så dörren förblir fri. Kollisionsdomaren ser inte felet (hennes mitt når aldrig sakens geometri på en gångbar ruta), så platsen `trangsund` prövas bara när den nämns (`PLATS=trangsund`) och trycker henne då mot lådorna. Samma lucka gäller varje fasaddetalj som sticker ut mindre än 0,35 m; de är lämnade.

**En vägg vars yta står utanför linjen som stoppar henne (2026-12-13, gren `munkbro`).** Kollisionsdomaren gav "hjälten genom hus 2" till fots vid Munkbroleden (-200, 184,7), i varje sparad körning sedan 2026-12-11. Det var spelets fel, inte domarens. Stationens vägg (`blender/landmarks/arkad.py`) byggs utåt från takets kontur, och konturen är linjen i navet som stoppar henne: gallret står 0,17 till 0,18 m utanför den och de svarta kakelfälten 0,23 m (mätt i delens geometri mellan 0,25 och 1,2 m över marken). Hon stannar med mitten 0,350 m från linjen, alltså 0,12 m från kakelfältet och 0,18 m från gallret, med två tredjedelar respektive hälften av sin radie i väggen; i bild går benet in i kakelfältet. Domaren räknade bara kakelfälten eftersom dess gräns (mitten inom 0,07 m från en geometriruta om 0,125 m) nås vid 0,12 m men inte vid 0,18 m; felet fanns längs hela väggen. Samma lucka som Storkyrkans portal: ytan står ut mindre än hennes radie, där har hon ingen ruta och bakningen ser den inte.
- `scripts/kollision_vagg.mjs` läser landmärkets geometri längs varje väggsegment i navet som det står vid och skriver en låda per sträcka med samma djup, från linjen ut till ytan, i `city.json` `solids` (översta nivån, `[x, z, halv bredd, halvt djup, vridning, namn]`). `loadBaked` lägger ut dem som valfria lådor (`nivå:tunnelbanan`). För stationen: 58 lådor längs 154,5 m vägg på 19 segment, djup 0,11 till 0,37 m. Det som står längre ut än hennes radie (pelarna) är bakningens. `build_city.py` skriver `city.json` utan `solids`: kör skriptet igen efter varje ombyggnad av stationen eller väggarna (`docs/tunnelbanan.md` Kedjan).
- Eget prov `scripts/munkbro_prov.mjs` (24 försök: 12 ställen längs 11 m vägg, rakt och 35 grader snett, 1,5 s i språng; `KARTA=1` ritar geometri, nav och lådor ruta för ruta, `BILD=1` tar bilder): före var mitten närmare väggens yta än 0,30 m i 23 av 24 försök (närmast 0,118 m, median 0,174 m; det tjugofjärde stoppades av en pelares låda), sondens genomgångar "hjälten genom hus 2". Efter 0 av 24 (närmast 0,343 m, median 0,351 m), inga genomgångar.
- **Bakningen missade en pelare.** Med lådorna på plats tryckte domaren henne mot väggen bakom en pelare vid Mälartorget (-192,6, 245,8) som aldrig haft fotavtryck ("löst 1 saker" i varje äldre körning) och räknade 14 genomgångar. Stationen är en enda dels landmärke (`t-4_2`) och står 54 m utanför delens ruta; `kollision_baka.mjs` väntade bara på delar inom 48 m från stoppet, så vid det stopp som äger pelaren var den inte visad, och stoppet som såg den ägde den inte. Bakningen väntar nu på delar inom 110 m (`WAIT_R`). Ombakningen av Gamla stan ger samma 1007 lådor och pelaren som nummer 1008. Skeppsholmen är inte ombakad.
- Lämnat: fasaddetaljer på vanliga hus som sticker ut mindre än 0,35 m, och landmärken byggda med samma arkad (viadukten i `munkbro_slussen.py`) är inte mätta; `LM=<namn> TORR=1 scripts/kollision_vagg.mjs` räknar utan att skriva.

**Kvar.** Dörrbladet i Storkyrkoskolans port står i själva gångfilen i delens geometri och är inte fast (2 genomgångar): det lagas i delen, inte här. Gårdens hund och djur går på gårdens eget rutnät (`farm.js`) och frågar inte `obstacles.js`. I Mäster Olofsgården (25,7, 44,5) har navet en diagonal springa en ruta bred mellan två delar av rummet, där hon nästan står still: den är navets och lagas när navet bakas om.

## Snabbläget (2026-11-22)

Kim 2026-11-22: "varför tar allt så lång tid? vad skulle få det att gå 10X snabbare?" Botarna spelade förut med `__game.step()` (genomspelet och kedjan) eller på väggklockan (sidouppdragen), och varje kontroll ritade varje bildruta.

**Hur.** `__game.run(s)` (`web/src/game/hooks.js`) stegar spelets klocka med samma dt som förut (1/60 s) så fort sidan hinner, i skivor om 12 ms med sidans eget arbete emellan (delarnas hämtning och avkodning, ön strömmar på sin egen rAF-slinga i `city.js`), och flyttar navfönstret med henne varje bildruta som slingan gör i realtid. Före varje skiva väntar den, mätt per orsak (`__game.fast().waited`), på det som spelets logik väntar på: ett områdesbyte på färjan eller ett direktbyte. Med `STROMNING=1` (`__game.fast(true, { stream: true })`) väntar den också tills varje del inom 60 m från henne visas och kamerans voxelkopia är byggd. Det är inte standard: delarna är bilder och kamerans väggar, navet kommer ur öns hela karta (`nav.png`), och genomspelet gav samma utfall och samma tider per uppdrag med och utan väntan (52, 59, 13, 86, 74 s mot 52, 57, 13, 86, 74 s) medan väntan kostade 10 av 72 s. Kommer något inte på 30 s går klockan vidare i 10 s speltid och det skrivs en varning. Ingenting ritas medan botarna håller klockan (`update.js` `frame` hoppar över `render()`), `__game.draw()` ritar inför en bild, och ljudet är tystat (`setMuted`; med ljudmotorns `AudioContext` pausad tog uppdrag 4 och 5 tre gånger så lång tid, varför är inte utrett). Spelets logik är orörd: samma `update(dt)` i samma ordning, bara oftare per sekund på väggklockan.

**Golvet.** I snabbläge går tre fjärdedelar av tiden till spelets egen `update()` (profil av genomspelet: följet och folket 19 %, skymningens ljus 13 %, skumpilarna och de flyende djuren 13 %, kamerans voxelkopia 12 %, animationerna 14 %), cirka 1,3 ms per bildruta på en belastad M3 Max: ungefär 12 gånger realtid för en webbläsare. Mer än så kräver att spelet gör mindre per bildruta, vilket är spelets logik och inte rörts.

**I skripten.** `web/src/tests/klocka.mjs`: `take()` (snabbläge, eller realtid med `REALTID=1`), `advance(s)` (speltid), `until(fn)` (i speltid, och minst 5 s på väggklockan för det i spelet som väntar på riktig tid: minispelens stjärnor, vykortet), `shot(fil)` (ritar först). Genomspelet, `gard_bilder.mjs` med planerna och `sido_bilder.mjs` med `sido_spel/` går genom den. Smoke, profil och vyerna är som förut (de ritar och tar bilder, och är korta).

**Domaren** att logiken är densamma: samma kontroller i realtid (`REALTID=1`) och i snabbläge på samma kod, 2026-11-22 på en M3 Max som andra agenter belastade (load 5 till 12).

| | Realtid | Snabbläge |
|---|---|---|
| Genomspelet, uppdragens speltider | 5 av 5: 52, 57, 13, 89, 74 s | 5 av 5, sju körningar: 52, 57 till 60, 13 till 14, 86 till 94, 74 till 76 s |
| Kedjan till gårdens gryning | 273 steg, inga fel | 278 steg, inga fel (koden före: 278) |
| Sidouppdragen Bashqim, kungen, Lena | 37 av 37; lådorna 74,2 s speltid, tre stjärnor; bugningen tre stjärnor | 37 av 37; lådorna 72,9 och 73,4 s, tre stjärnor; bugningen tre stjärnor |

Koden före (`step()`) gav genomspelet 52, 57, 13 till 14, 86 till 87, 74 s. Skillnaderna är av samma storlek som mellan två körningar i samma läge (strömningen och folket är asynkrona).

**Väggklockan** per kontroll, körningen själv utan kö:

| | Före | Snabbläge | Realtid |
|---|---|---|---|
| Genomspelet, de fem i en följd | 32 och 36 s (`step()`) | 24 s ensam (28 s med uppstarten), 39 s med fem andra kontroller samtidigt | 290 s |
| Kedjan till gårdens gryning | 40 s (`step()`) | 27 s | 292 s |
| Sidouppdraget Bashqim | 106 s (väggklockan) | 22 s | |
| Sidouppdragen, alla tre | | 71 s | 214 s |
| Smoke, profil, vyerna (oförändrade) | 13, 22 till 24, 37 till 39 s | samma | |
| Hela skyddsnätet | i följd cirka 250 s plus kön | parallellt, den längsta (sidouppdragen, 71 s) plus kön för smoke, profil och vyerna | |

Kön var det som kostade: samma kväll väntade genomspelet 19 minuter på en plats (mot 32 s körning) medan en mätning av bildtid höll alla, och profil och vyerna väntade 4 till 7 minuter på en vanlig plats. De lätta platserna är bara botarnas; de exklusiva mätningarna stoppar dem fortfarande.

## Farten (2026-11-22, gren `prestanda`)

Kim 2026-11-22: "jobba med speed och performance". Spelas mest av barn, troligen också på iPad. Allt nedan är mätt i headless Chrome på Kims M3 Max; ingen iPad, ingen Safari.

**Hur det mäts.** `web/scripts/fart.mjs` (bildtid och minne per plats: Stortorget, Västerlånggatan, Skeppsbron vid kajen, färjan mitt i överfarten, gårdsplanen på Skeppsholmen; 8 s i realtid med kameran svängande 15 grader per sekund, regissören tyst). CPU är `update()` plus `render()` per bildruta (`__game.perf`). `THROTTLE=4` stryper CPU:n fyra gånger som en ersättning för en iPad, `W=1180 H=820 DPR=2` ger en iPads bildbuffert. GPU-tiden ur tidsfrågor (`__game.gpu`, `EXT_disjoint_timer_query_webgl2`) är opålitlig i Chrome på Metal (Västerlånggatan 25 ms per bildruta medan bildrutorna kom var 16,7 ms); `serieMs` (bildrutor ritade för hand med `gl.finish`, CPU och GPU efter varandra) är det mått som håller. Minnet: JS-heapen efter en tvingad skräpsamling (`Runtime.getHeapUsage`, buffertarna för sig) och det sidan ger GPU:n, räknat vid WebGL-anropen. Laddtiden: `src/tests/ladda.mjs` mot produktionsbygget serverat som Vercel serverar det (`scripts/serve_dist.mjs`: samma cache-huvuden, brotli nivå 3 för GLB, JSON och .bin som Vercel skickar, ETag), kall cache, återbesök (`WARM=1`, egen profil med diskcache) och strypt nät (`MBIT=9 LATENCY=60`, Chromes Fast 4G).

**Före och efter** (Mac 1280 x 720; CPU p50/p95/p99 i ms och bildrutor över 33 ms av cirka 480):

| | Före | Efter |
|---|---|---|
| Till titeln, kall cache | 2,9 s (4G 35,9 s) | 2,2 s (4G 27,9 s) |
| Till titeln, återbesök inom en timme | 2,6 s (4G 2,7 s) | 1,9 s (4G 1,9 s) |
| Alla delar inom 150 m | 14,8 s (4G 75,7 s) | 14,9 s (4G 76,2 s) |
| Nedladdat före titeln | 43,2 MB, 443 filer | 29,5 MB, 400 filer |
| Stortorget CPU | 6,6 / 8,1 / 10,2 | 4,8 / 5,6 / 8,3 |
| Västerlånggatan CPU | 7,0 / 7,9 / 9,1 | 5,2 / 7,2 / 7,7 |
| Stortorget 4x strypt | 31,5 / 37,2 / 47,0, 65 över 33 ms | 18,8 / 22,8 / 33,2, 17 över 33 ms |
| Västerlånggatan 4x strypt | 32,4 / 38,9 / 42,9, 83 över 33 ms | 21,1 / 31,9 / 34,6, 33 över 33 ms |
| Gården 4x strypt | 17,4 / 21,2 / 22,2, 5 över 33 ms | 15,5 / 18,3 / 19,5, 0 |
| Ritanrop Stortorget, Västerlånggatan, gården | 884, 1 000, 406 | 478, 514, 357 |
| CPU och GPU efter varandra (`serieMs`), Stortorget, Västerlånggatan, gården | 10,6, 11,5, 8,0 ms | 10,4, 11,1, 8,2 ms |
| Samma i iPadens buffert (1180 x 820 vid 2x) | 14,0, 15,2, 10,5 ms | 13,9, 14,8, 10,5 ms |
| GPU-minne Gamla stan efter promenaden (iPadens buffert) | 772 MB (971 MB) | 678 MB (799 MB) |
| GPU-minne Skeppsholmen (iPadens buffert) | 897 MB (1 122 MB) | 800 MB (942 MB) |

Skeppsbron och färjan var lätta före och är det efter (CPU 3 till 4 ms). På Macen i full fart kom varje bildruta på 16,7 ms både före och efter; vinsten syns först på en långsammare maskin. GPU-tiden ändrades knappt (`serieMs`): ocklusionen sparar CPU:ns ritanrop, och de dolda delarnas pixlar föll redan bort i djuptestet. I iPadens buffert är GPU:n den större delen (cirka 9 av 14 ms vid Stortorget på M3 Max); där är det den dynamiska upplösningen som ska ta det.

**Gjort.**
- `occlusion.js`: delar bakom närmare hus ritas inte. Efter scenen ritas varje dels låda (meshernas gränser, lyfta av backarna, en meter bredare) i samma djupbuffert inuti en ocklusionsfråga; en del vars senaste svar inte släppte igenom någon pixel lämnas ute tills ett svar säger att den syns igen. Alltid ritade: delen kameran står i, delar som just kommit in i bild, allt i vattnets spegel. Mätt först med en sond: vid Stortorget gav 940 av nivåns 1 026 meshar i bild ingen pixel, 9 av 14 delar ingen alls. Domare: vyerna lika (som kornet), och en promenad med sväng 72 grader per sekund på tre gator, 360 bildrutor med ockluderingen på och av: ingen bildruta skilde mer än två körningar utan. `?ockludering=0` stänger av. Vattnet väger fortfarande spegeln mot alla delars anrop (`G.sceneCalls`); det som ritades står i `G.sceneDrawn`.
- `render.js`: scenens matriser görs en gång per bildruta (`lift()` gör dem, ritningarna sedan inte igen; två eller tre genomgångar förut). Canvasen har ingen egen kantutjämning när efterbehandlingen ritar (scenen ritas i efterbehandlingens egen multisamplade buffert; den multisamplade canvasen var 32 MB vid 1280 x 720 och 133 MB i iPadens buffert, oanvänd). Dynamisk upplösning: medianen av 90 bildrutor över 21 ms medan CPU:ns del är under 70 % av den sänker pixeltätheten ett steg om 0,25 ner till hälften (1 på en 2x-skärm); ett steg som inte hjälpte tas tillbaka och sänkningen vilar 30 s; snabba bildrutor i 9 s provar ett steg upp. `?upplosning=1.5` låser, `__game.res()` visar stegen. En maskin som hinner med lämnar aldrig full täthet; prövad med påhittade bildtider, inte på en iPad.
- `boot.js`: kulissen (7,8 MB över nätet) och uppdragens loopar (2,5 MB WAV) laddas efter titeln, ljudmanifesten bredvid varandra. Kulissen syns inte från gatorna; ute vid kajen kommer den någon sekund efter titeln på snabbt nät.
- `round.js`: hjälten som inte valdes lämnar tillbaka sina texturer till GPU:n (cirka 60 MB); titelskärmen laddar upp dem igen.
- `camera/common.js`: inga nya vektorer per bildruta i `cameraTail`.

**Inte gjort, och varför.**
- `sweep(scene)` varje bildruta: 1,2 % av tiden i profilen, lämnad.
- Allokeringarna i `update()`, `PERF` och loggen: skräpsamlingen var 0,3 till 0,4 % av tiden.
- Vattnets spegel: 0,1 ms vid 1280 x 720 och 3 ms i iPadens buffert vid Skeppsbron, bara nära vattnet; lämnad.
- Skuggorna: 0,1 till 0,5 ms.
- Skeppsholmen i förväg under sista uppdraget: på 4G (9 Mbit/s) står 17 av 18 delar inom 150 m klara när hon kliver i land efter en överfart på 40 s (spelets är 70 s) och den sista 0,3 s senare. Behövs inte på det nätet.
- Cache-huvudena: gjort samma dag, se avsnittet Laddningen nedan.
- KTX2 för ljuskartorna (provat på en, `basisu` 2.50): ETC1S är mindre än webp men 33 dB (synligt i en ljuskarta som skalas upp fyra gånger), UASTC 35 dB och 2,4 gånger större nedladdning. Ljuskartorna är 204 av 671 MB GPU-minne på Skeppsholmen. Beslut för Kim: GPU-minne mot nedladdning eller synlig skillnad.

**Minnet, och varför.** JS-heapen är 40 till 46 MB efter skräpsamling, inte 860 MB: `performance.memory` räknar med buffertarna och skräpet. Buffertarna är 320 till 460 MB: delarnas geometri på CPU:n (cirka 280 MB, kvar efter uppladdningen för kamerans voxlar och backarna), öns navetiketter (70 MB), folkets avståndsfält (50 MB), navets kopior; dessutom avkodat ljud (cirka 100 MB, AudioBuffer räknas inte i heapen). GPU:n: texturer 450 till 670 MB (ljuskartorna, figurernas 1024-texturer, detaljtexturerna, kulissens horisont 16 MB), buffertar 105 till 125 MB, efterbehandlingens och skuggans buffertar 71 MB (141 MB i iPadens buffert).

**Nedladdning över nätet** (brotli som Vercel): Gamla stan 77 MB (155 MB på disk), Skeppsholmen 35 MB (49), kulissen 8,7 MB (18; 15,6 MB efter stränderna från färjan 2026-11-22, `docs/kulissen.md`), ljudeffekterna 44 MB på disk varav spelet hämtar AAC-kopiorna och looparna, musiken 48 MB varav en kandidat i taget. Provsträckan (`level/`, 93 MB) deployas men laddas bara med `?stad=prov`.

### Farten efter dubbelt folk (2026-12-12, gren `fart2`)

Bildtiden strypt fyra gånger hade gått från 19 till 29 ms vid Stortorget sedan 2026-11-23. Mätt med domaren mot fryst kod, ensam i maskinen: `SLOT_EXCLUSIVE=1 zsh scripts/domare.sh fart_strypt env GPUTID=0 THROTTLE=4 VY=stortorget,vasterlanggatan,jarntorget,skeppsbron node scripts/fart.mjs`. Headless Chrome på M3 Max, 1280 x 720; ingen iPad är mätt.

**Var ökningen kom ifrån.** Samma kväll, omväxlande körningar: `b40be91` (2026-12-06, 18 personer) gav 23,4 och 23,2 ms p50 vid Stortorget mot 26,4 och 25,8 på main `093d70d` (Västerlånggatan 25,6 och 24,7 mot 27,3 och 26,8; Järntorget 20,8 och 22,5 mot 23,6 och 24,6; Skeppsbron 17,4 och 17,8 mot 20,3 och 19,4). CPU-profilen vid Stortorget: `crowd.update` 2,1 % av tiden på den gamla mot 11,5 % på main, varav navets `fieldStep` 0,6 mot 8,2 %. Resten låg redan i den gamla koden och hade vuxit in sedan november:

- Folkets avståndsfält kastades. En person som bad navet om ett fält till sitt mål drog ett nytt slumpat mål vid nästa försök, så fältet som räknades (150 000 celler per bildruta) aldrig användes: 83 fältjobb per 10 s vid Stortorget, 45 vid Järntorget där ingen person fanns inom 40 m. Med dubbelt folk dubbelt så många.
- Mogges kulisser ritades från Stortorget och Västerlånggatan sedan 2026-12-05: delens klot mättes över också den dolda fisklådan, som ligger i origo, och blev 110 m i stället för 4. Cirka 170 av 600 ritanrop per bildruta, med skuggor.
- Scenens matriser: three 0.172 går igenom en stadsdel fast den är märkt `matrixWorldAutoUpdate = false` (märkningen från 2026-10-30 hjälpte inte längre). Delarna var 3 800 av scenens 9 500 objekt och 162 av 527 µs per bildruta ostrypt; folk bortom ritavståndet (68 ben per person) och kulisser långt bort 220 µs till.
- Genomgångar av hela scenen varje bildruta: materialens svep för backarna (5,6 %), räkningen av de ritanrop den förberäknade synligheten lämnat ute (3 till 6 %, ett tal bara vattnet läser) och skymningens genomgång av ljuskartade material, också mitt på dagen (6 %).

**Åtgärderna, en commit var, CPU p50 / p95 i ms och bildrutor över 33 ms** (varje körning står; kolumnerna är Stortorget, Västerlånggatan, Järntorget, Skeppsbron):

| Kod | Körning | Stortorget | Västerlånggatan | Järntorget | Skeppsbron |
|---|---|---|---|---|---|
| main `093d70d` | 1 | 25,7 / 35,8, 48 av 262 | 26,5 / 34,1, 64 av 287 | 26,1 / 31,4, 58 av 291 | 20,1 / 27,8, 24 av 367 |
| | 2 | 26,4 / 38,7, 59 av 259 | 27,3 / 34,1, 67 av 278 | 24,9 / 30,4, 46 av 316 | 19,6 / 29,3, 12 av 367 |
| | 3 (sist) | 26,4 / 35,9, 46 av 267 | 27,8 / 35,2, 61 av 272 | 27,8 / 32,3, 50 av 296 | 19,8 / 27,5, 23 av 368 |
| `5098827` folket behåller målet det bad om ett fält för (`people.js`) | 1 | 24,9 / 28,4, 40 av 292 | 26,4 / 30,3, 50 av 292 | 20,0 / 23,2, 29 av 384 | 17,8 / 23,4, 8 av 428 |
| | 2 | 24,9 / 29,2, 39 av 288 | 27,4 / 34,9, 62 av 276 | 20,6 / 23,5, 30 av 372 | 17,9 / 23,5, 10 av 423 |
| `2584672` en kulissdels klot räknas på det som visas (`sido/index.js`) | 1 | 21,9 / 24,5, 31 av 326 | 24,5 / 30,3, 45 av 312 | 20,1 / 24,3, 32 av 379 | 18,1 / 24,4, 7 av 418 |
| | 2 | 22,7 / 25,5, 40 av 313 | 25,5 / 32,0, 42 av 298 | 20,0 / 27,0, 33 av 356 | 18,1 / 24,7, 19 av 420 |
| | 3 | 22,2 / 25,0, 41 av 321 | 25,5 / 31,5, 43 av 300 | 19,9 / 24,8, 27 av 382 | 18,6 / 24,1, 7 av 414 |
| `eb3fec3` backarnas svep går förbi det som inte visas (`terrain.js` `sweepShown`) | 1 | 22,2 / 27,0, 41 av 319 | 24,7 / 27,1, 54 av 316 | 19,2 / 25,2, 33 av 373 | 17,2 / 23,3, 14 av 435 |
| | 2 | 20,8 / 23,6, 25 av 342 | 23,6 / 29,3, 40 av 325 | 18,1 / 24,9, 21 av 390 | 16,1 / 22,4, 6 av 458 |
| `ce30e8a` matriserna går förbi stadens delar och det dolda som vilar (`terrain.js` `worldMatrices`, `userData.restHidden`) | 1 | 19,2 / 20,9, 32 av 368 | 22,3 / 28,5, 37 av 339 | 16,7 / 20,5, 19 av 424 | 14,7 / 20,4, 4 av 470 |
| | 2 | 18,9 / 21,2, 29 av 377 | 21,9 / 27,4, 36 av 349 | 16,2 / 18,2, 3 av 469 | 14,5 / 20,6, 2 av 470 |
| | 3 | 20,6 / 23,1, 31 av 346 | 22,7 / 27,8, 36 av 338 | 17,0 / 20,8, 14 av 444 | 15,2 / 21,2, 4 av 464 |
| `71aa2be` de utelämnade ritanropen räknas först när vattnet frågar (`pvs.js` `skipped()`) | 1 | 17,2 / 19,4, 15 av 410 | 22,1 / 27,4, 27 av 344 | 14,9 / 18,5, 1 av 476 | 14,6 / 19,8, 4 av 472 |
| `938fb45` en del helt utanför kamerans vy lämnas ute som en (`pvs.js` `viewBox`) | 1 | 16,0 / 17,8, 15 av 436 | 18,1 / 23,1, 13 av 415 | 14,2 / 17,6, 4 av 462 | 14,0 / 20,8, 4 av 471 |
| `0e0b4db` ljuskartornas genomgång vilar om dagen (`dusk.js`) | 1 | 15,0 / 17,0, 8 av 448 | 16,5 / 19,6, 7 av 460 | 13,2 / 16,2, 0 av 480 | 13,7 / 19,5, 3 av 472 |
| `332e5ed` rättning av räkningen i `71aa2be` (slutet) | 1 | 14,8 / 17,0, 9 av 447 | 17,0 / 22,0, 9 av 444 | 12,9 / 15,1, 0 av 479 | 12,8 / 18,5, 3 av 473 |
| | 2 | 15,7 / 17,4, 11 av 440 | 17,4 / 19,9, 9 av 439 | 13,1 / 15,9, 0 av 480 | 13,4 / 19,2, 3 av 470 |

Målet var under 24 ms p50 på de tre första platserna. De tre sista åtgärderna har en körning var; deras summa bärs av slutets två körningar mot `ce30e8a`:s tre. Den första körningskedjan gick med sänkt prioritet av misstag och står inte i tabellen (main 25,1, 26,8, 23,6, 20,7; `5098827` 25,2, 26,7, 21,1, 18,6); de filerna ligger kvar som `fart_strypt.2.log` under trädet `653404abf71b` och `fart_strypt.1.log` under `002a783e12b7`.

**Utseendet.** Antalet folk, farterna och ritavstånden är orörda. Sexton bilder (de fyra platserna åt fyra håll, main mot slutet, tittade på sida vid sida och som skillnadsbild): husen, marken, skyltarna, kulissen och vattnet är lika; högst 0,3 % av bildpunkterna skiljer, och de ligger på folk som hunnit olika långt, hennes kontur (animationens fas), en uppdragsmarkörs puls och vattnets krusning. Ritade och utelämnade anrop är samma tal som på main i femton av sexton vyer; i den sextonde (Västerlånggatan söderut) är de ritade 433 mot 677, Mogges kulisser som inte syns därifrån. Talet väger vattnets spegelbild (`PLAN_CALLS`), så nära en kaj där Mogges kulisser ritades i onödan kan spegelbilden tändas där den förut var släckt; ingen sådan plats är funnen eller sökt.

**Det som ändrar beteende.** En person som väntar på ett fält försöker med samma mål i upp till 30 försök i stället för att dra ett nytt varje gång; folket går alltså oftare dit det först tänkte. `worldMatrices` gör inte om matriserna i en stadsdel efter att den visats: det som läggs under en dels rot senare måste göra sina egna (som taken gör i `_loadTile`). Ett dolt objekt med `userData.restHidden` har gamla matriser tills det visas.

**Inte gjort.**
- Uppdragsmarkörerna ritas var hon än tittar (`frustumCulled = false`, 48 anrop per bildruta på alla fyra platserna). Provat: 32 till 48 färre anrop, men talet som väger vattnets spegelbild sjönk under gränsen vid Skeppsbron och spegelbilden tändes där den förut var släckt. Utseendet ändras, så det är lämnat; görs det ska `PLAN_CALLS` vägas om. **Gjort 2026-12-14**, nästa avsnitt: det var sidouppdragens trianglar, inte uppdragens fyrar.
- Skuggans genomgång ritar det som backarnas lyft släppt igenom kamerans prov, också långt utanför skuggans låda (motorcykeln på Mynttorget från Stortorget, 8 till 11 anrop), och 14 anrop från en namnlös mesh som inte är utredd.
- Avspärrningarna i kulissen: 33 till 42 anrop inne i gränderna.
- Det som är kvar i profilen vid Stortorget är threes egen ritning (`renderObjects` 26 %, `projectObject` 12 %): färre objekt i scenen (sammanslagna meshar per del) är nästa steg, en ombyggnad av delarna.

### Sidouppdragens trianglar utanför bild (2026-12-14, gren `markor`)

De 48 ritanropen per bildruta som förra avsnittet kallar uppdragsmarkörerna var inte uppdragens fyrar (`beacons.js`: 3 anrop med uppdragen på, 0 med `?uppdrag=0`, mätt med `web/scripts/markor_prov.mjs`). De var guldtrianglarna över folk med ett sidouppdrag (`web/src/sido/marker.js`, redan noterade som "tio givare med fyra meshar var" i avsnittet Laddningen): tolv markerade personer över hela ön, fyra nät var (triangeln, dess kant och de två som syns svagt genom husen), alla med `frustumCulled = false`. De ritades alltså var hon än tittade, också i vattnets spegelbild (24 anrop till varannan bildruta vid Skeppsbron), och också med uppdragen av.

**Vilka som syns.** Över ett varv på varje plats (24 riktningar) är i medel 3 av de 12 i bild: 12,7 av 48 anrop vid Stortorget, 12,2 vid Västerlånggatan, 12,3 vid Järntorget, 11,8 vid Skeppsbron. I den riktning `fart.mjs` mäter (kameran sveper 15 grader i sekunden från platsens riktning, högst 60 grader) är det 1 vid Stortorget, 2 vid Västerlånggatan, 9 vid Järntorget (hela ön ligger åt det hållet) och ingen vid Skeppsbron. En triangel växer med avståndet till 3,4 gånger och syns genom husen, så den är en prick på några bildpunkter också på 600 m; ingen avståndsgräns är därför satt.

**Åtgärden.** Threes eget prov mot kamerans vy är påslaget för trianglarnas nät. Backarna lyfter dem i vertexshadern (`terrain.js`), så det platta gränsklotet duger inte: varje triangel har ett eget klot (`QuestMarker.bound`, satt på näten som `boundingSphere`, som threes prov och `cullLifted` läser) som varje bildruta ställs så att det rymmer triangeln både där den står på den platta ön och där marken under den lyfter den, med 30 % och 0,5 m till för trottoarkanten och lutningen tvärs över den (`MARK.BOUND_K`, `MARK.BOUND_M`). Klotet är alltid för stort, aldrig för litet, och gäller för varje kamera: scenens, spegelbildens. Delarna är inte ihopslagna per triangel: de två genomskinliga ritas i en ordning över alla trianglar (alla kanter, sedan alla ytor), och ett nät per triangel hade ändrat bilden där två trianglar överlappar. `?markorgallring=0` ritar dem överallt som förut.

**Vattnets vägning.** Talet som avgör om spegelbilden ritas (`G.sceneCalls` mot `WATER.PLAN_CALLS` 250) är scenens ritade anrop plus de som den förberäknade synligheten och ocklusionen lämnat ute. Nu räknas också de anrop provet lämnat ute för trianglarna (`markerFrame()` i `sido/marker.js`, anropad efter scenens ritning i `game/render.js`: fyra per visad triangel minus dem som ritades i scenens pass, räknade i `onBeforeRender`). Talet är alltså samma heltal som när de ritades överallt, och `PLAN_CALLS` är orörd. Kontrollerat per bildruta: ritade plus utelämnade är 4 per visad triangel i 24 av 24 bildrutor på alla fyra platserna (`markor_prov.mjs`, `GRUPP=sidequests`).

**Bildtiden.** `GPUTID=0 THROTTLE=4 VY=stortorget,vasterlanggatan,jarntorget,skeppsbron fart.mjs`, ensam i maskinen, före (`EXTRA='&markorgallring=0'`, samma kod) och efter omväxlande. CPU p50 / p95 i ms och ritade anrop i medel; kolumnerna är Stortorget, Västerlånggatan, Järntorget, Skeppsbron:

| Körning | | Stortorget | Västerlånggatan | Järntorget | Skeppsbron |
|---|---|---|---|---|---|
| 1 (10:45, direkt) | före | 22,6 / 26,9, 401 | 27,9 / 33,1, 476 | 18,1 / 25,2, 404 | 19,6 / 29,8, 253 |
| | efter | 19,9 / 26,3, 357 | 23,2 / 31,1, 430 | 15,9 / 20,5, 389 | 17,0 / 25,2, 216 |
| 2 (direkt) | före | 19,8 / 25,8, 401 | 22,7 / 28,6, 469 | 17,5 / 24,3, 405 | 17,1 / 26,9, 263 |
| | efter | 19,2 / 25,1, 354 | 21,2 / 27,2, 427 | 16,8 / 23,8, 392 | 17,1 / 26,3, 216 |
| 3 (12:10, domaren, sänkt prioritet) | före | 23,2 / 28,4, 405 | 27,4 / 44,1, 499 | 21,3 / 38,9, 431 | 20,5 / 37,9, 157 |
| | efter | 22,8 / 28,1, 361 | 26,6 / 41,4, 459 | 20,7 / 38,7, 419 | 19,8 / 36,3, 110 |
| 4 (12:14, domaren) | före | 22,7 / 27,8, 400 | 27,3 / 41,8, 503 | 21,0 / 33,6, 431 | 20,9 / 36,2, 158 |
| | efter | 22,7 / 26,6, 360 | 26,8 / 40,5, 469 | 21,4 / 40,3, 419 | 19,9 / 36,7, 109 |
| 5 (12:19, domaren) | före | 23,1 / 28,3, 399 | 28,8 / 43,0, 502 | 22,5 / 40,1, 432 | 20,9 / 37,5, 157 |
| | efter | 22,7 / 26,9, 361 | 27,6 / 43,8, 470 | 20,9 / 38,0, 418 | 19,2 / 37,4, 110 |

Anropen: 32 till 49 färre vid Stortorget, Västerlånggatan och Skeppsbron, 12 till 15 färre vid Järntorget. Bildtiden: skillnaden i p50 (före minus efter) är i de fem paren 2,7, 0,6, 0,4, 0,0 och 0,4 ms vid Stortorget, 4,7, 1,5, 0,8, 0,5 och 1,2 vid Västerlånggatan, 2,2, 0,7, 0,6, -0,4 och 1,6 vid Järntorget och 2,6, 0,0, 0,7, 1,0 och 1,7 vid Skeppsbron: i median 0,4, 1,2, 0,7 och 1,0 ms. Bruset mellan körningar är omkring 1 ms, så vinsten är av brusets storlek på varje enskild plats, men den pekar åt samma håll i 17 av 20 jämförelser (två är 0,0, en är -0,4). Det första paret ger störst skillnad; varför är inte utrett. Körningarna 3 till 5 gick med datorn på batteri i lågenergiläge (13 till 16 % kvar) (cirka 230 bildrutor på 8 s mot 300 till 460 i körning 1 och 2), så talen går inte att jämföra med tabellen i förra avsnittet; körning 3 gick dessutom med sänkt prioritet (zsh sänker bakgrundsjobb). Körning 1 och 2 gick mot samma källkod innan den var committad. Ingen iPad är mätt.

**Utseendet.** Tre prov, alla i `web/scripts/markor_bilder.mjs`:

- Samma bildruta ritad två gånger med tiden stilla, först med trianglarna aldrig gallrade (som förut) och sedan gallrade, och bilden läst ur spelets canvas (`KANT=1`): på sex platser (Stortorget, Järntorget, Skeppsbron, färjans brygga, Slottskajen och 7 m från en markerad person) i 72 riktningar rakt fram och 25 grader uppåt, och med varje markerad person inom 160 m lagd strax innanför och strax utanför bildens fyra kanter i steg om 0,25 grader. Dag: 1 612 bildpar, 0 skiljer, i 861 av paren var minst en triangel utelämnad, vattnets spegelbild tänd i 293. Kväll (skymning 0,75): 1 612 bildpar, 0 skiljer, spegelbilden tänd i 292. 26 par per körning räknas inte (bilden stod inte still av sig själv). Samma prov med gränskloten krympta till 2 cm (`SABOT=1`) slår till: 77 av 340 par skiljer.
- Före (main `3044d6c`) och efter i var sin sidladdning, dag och kväll, på elva platser (`markor_jamfor.py`, bladen `blender/cache/markor/jamfor_<plats>.png`): Skeppsbron från `fart.mjs`:s plats och från kajkanten, bryggan, Slussen, Slottskajen, fyra riktningar där vägningen ligger nära 250, Järntorget och Västerlånggatan. Spegelbilden är tänd respektive släckt i samma 22 av 22 bilder. Vägningen är samma tal i 16 av 22; i de sex andra skiljer den 1 till 43, på platser där den också skiljer mellan körningar av samma kod (färjan vid bryggan går efter klockan; Järntorget om dagen gav 704, 950 och 1 046 i tre körningar av main). Bildpunkter som skiljer mer än 8 steg av 255: 0,06 till 0,93 % före mot efter, 0,00 till 0,26 % mellan två körningar av samma kod tagna direkt efter varandra. Tittat på bladen: skillnaden är hennes kontur (animationens fas), vattnets krusning, färjan vid bryggan, pappersspårets lappar och hur högt en triangel gungar just då (fasen slumpas vid start; triangeln genom huset vid Järntorgets högra bildkant finns i alla körningar, `utsnitt_jarntorget_triangel.png`); husen, kajen, spegelbilden och lyktorna är lika. Bildens korn skiljer ett eller två steg i 83 till 89 % av bildpunkterna mellan vilka två sidladdningar som helst, också av samma kod, så ett tal utan tröskel säger ingenting här.
- Där vägningen avgör: från Slottskajen i riktning 255 är vägningen 316 med 226 ritade anrop efter (270 före); utan de räknade anropen hade talet legat under 250 och spegelbilden tänts, som i det tidigare försöket. Den är släckt före och efter.

**Domare mot fryst kod (träd `f6351a151931`).** Skyddsnätet 5 av 6, 5 av 6 och 6 av 6: de två fallen är `profil` (sidan laddades inte om på 30 s), som ensam går 26 av 26 och som samma dag föll en gång av två på main. `sido_bilder.mjs` 115 av 115 med tangenter och 116 av 116 med fingrar, `farja_dack.mjs` 17 av 17, inga sidfel.

**Det som ändrar beteende.** Inget i spelet. `G.sceneDrawn` (det `fart.mjs` skriver som ritade anrop) är lägre; `G.sceneCalls` är oförändrat. `QuestMarker` används också av gårdens samtal (`farm_talk.js`) och svanödlan (`svanodla.js`), som får samma prov och samma räkning.

**Inte gjort.** Ytan och kanten i ett nät per triangel (ett anrop mindre per triangel i bild för det ogenomskinliga paret, utan synlig skillnad; det genomskinliga paret går inte utan att bilden ändras där två trianglar överlappar). Uppdragens fyrar (`beacons.js`) har kvar `frustumCulled = false` på partiklar, ljuskäglor och pappersspåret: 3 anrop per bildruta med ett uppdrag igång.

### Gränsen för pipelines i en bildruta (2026-12-21, grenarna `skyltar` och `spegel`)

Chrome och Safari ritar WebGL genom ANGLE:s Metal-lager, som håller en kontexts pipelines i en cache: den rymmer 128, och vid en miss med 96 eller fler i den kastas alla utom de 64 senast använda (`mtl_pipeline_cache.h`, `SizedMRUCache.h` `TrimCache`; läst i ANGLE:s och WebKits källkod 2026-12-21). En pipeline är ett program i ett mål (format och antal prov) med ett hörnformat, ett blandningsläge och en färgmask. Kullning, djuptest, texturer och uniformer ingår inte. En bildruta som ber om för många gör om de flesta i varje ruta, i webbläsarens grafikprocess. Det syns i `serieMs` och inte i den strypta CPU-tiden.

`web/scripts/pipelines.mjs` räknar en rutas pipelines som ANGLE nycklar dem, på åtta platser i Gamla stan i åtta riktningar var och i den tyngsta kända vyn (Slussens backe med kameran ensam vänd norrut), och simulerar cachen. En räkning, ingen tid: den går på batteri. Som domare: `zsh scripts/domare.sh pipelines node scripts/pipelines.mjs`, slutkod 1 när en ruta är över `MAX`, med eller utan vattnets spegelbild, när en vy inte hunnit strömmas in, eller när de delade nollorna för `aLiftFix` skickats till grafikkortet mer än en gång (se nedan). Växlar: `VY`, `VRID`, `RIKTNING`, `EXTRA`, `FOLK`, `MAX`, `TAG`, `SKUGGA=0`, `SPEGEL=0`, `NARA`, `FARJA`.

**Domaren räknar vyn när allt har kommit in** (gren `spegel`). Den väntade förut bara på delarna inom 60 m (`ready(60)`), men strömningen visar delar ut till 150 m (`LOAD_R`), och från en öppen plats står husen 60 till 150 m bort i bild. Räknad för tidigt var backen mot 61 grader 73 pipelines med spegelbilden där spelet ber om 105: 17 pipelines för husens material saknades i rutan, och domaren gick igenom på det spelet inte klarar. Nu väntar den på varje del inom 145 m, och en vy som inte kommit in på en minut fäller körningen. Inte med i räkningen: dinosaurier (de tas bort före räkningen), så rutan i spel kan be om fler.

**Färjan ligger vid kajen i varje räkning** (gren `spegel`). Backen med kameran norrut gav 91 i domarens följd om åtta platser och 94 i en följd om två. Skillnaden är färjan. Hennes skrov, glas och lanternor är tre program, alltså tre pipelines i scenens mål och fem ritanrop, och hon går efter spelets klocka (tidtabellen i `ferry.js`). Hur långt klockan hunnit vid en vy beror på hur många vyer som kom före och på hur länge delarna tog att ladda, så hon var i bild i den ena körningen och inte i den andra. Visat så: de tre nycklar som skiljer de två körningarna är färjans tre program (jämfört nyckel för nyckel), och i samma vy ger grenens kod 73 med färjan gömd och 76 med färjan vid kajen. Från backen är hon i bild vid Gamla stans kaj och när hon lägger ut och till, ungefär halva varvet. Domaren lägger henne nu vid områdets kaj före varje räkning (`FARJA=kaj`, förvalt: där tidtabellen håller henne 30 sekunder av varje varv, och så nära hon kommer; `FARJA=fri` låter tidtabellen gå som förut, `FARJA=gomd` gömmer henne) och skriver i vilka riktningar hon är i bild. Kvar: en vy som bara har henne i bild medan hon är på väg räknas utan hennes tre.

**Gränsen efter räknaren är 94** (mätt på nätström, Slussens backe norrut med en pipeline till i taget): 93 och 94 ger 7,3 ms per bildruta, 95 ger 9,5, och varje till därefter 0,1 ms. Cachen håller alltså två som räknaren inte ser. Mätt i en vy; att de två är lika många överallt är antaget.

**Läget på `main` (`f562698`), hela folket runt henne, den vanliga rutan:** flest 93 (Munkbroleden mot 125 grader), 92 (Västerlånggatan mot 65), 88 (Skeppsbron, Trångsund), 86 till 87 (Stortorget, backen i varvet). Backen med kameran norrut är 91 utan färjan i bild och 94 med den (stycket ovan). Marginalen till 94 var alltså 0 till 3. (Här stod först att talet rörde sig efter vilka material som fått sina program tidigare under körningen. Det var en gissning och den var fel.)

**Vad den vanliga rutan består av** (domarens körning på grenen `spegel`, `a97f73d`):

| | Västerlånggatan mot 65 | Munkbroleden mot 125 | Backen, kameran norrut |
|---|---|---|---|
| Hela rutan | 92 | 93 | 91 |
| Skuggkartan | 4 | 5 | 5 |
| Efterbehandlingen och skärmen | 8 | 8 | 8 |
| Scenens mål | 80 | 80 | 78 |
| därav husen (stadens delar) | 50 | 44 | 49 |
| därav husens program | 26 | 23 | 22 |
| därav samma program ritat med ett annat hörnformat | 24 | 21 | 27 |
| därav mark och annat som lyfts | 10 | 11 | 9 |
| därav figurerna (skinnade) | 6 | 6 | 6 |
| därav fasta saker som rider | 1 | 4 | 2 |
| därav utan lyft (himmel, vatten, kuliss, markörer) och instansat | 13 | 15 | 12 |

Husen är hälften av rutan, och hälften av husens pipelines finns för att samma program ritas med flera hörnformat. Ett husmaterial (`frame`) är åtta pipelines i en ruta: två program (det ena läser ett attribut till om två tal; vilket är inte utrett), gånger två sätt att lagra lägen och färger (16 bitars heltal eller flyttal; varifrån näten med flyttal kommer är inte utrett), gånger med och utan attributet `aLiftFix` (husens nivåer, `terrain.js`), som bara de nät har som behöver rättas.

**Vad som skulle ge marginal** (räknat ur samma körning genom att slå ihop nycklarna, inte byggt):

| Åtgärd | Västerlånggatan | Munkbroleden | Backen norrut |
|---|---|---|---|
| I dag | 92 | 93 | 91 |
| `aLiftFix` som ett fält på varje husnät, eller på inget (i dag en konstant där det saknas, och ANGLE nycklar konstant och fält olika) | 77 | 78 | 73 |
| Samma lagring av lägen och färger i alla husnät | 82 | 86 | 79 |
| Båda | 69 | 73 | 65 |

Billigast är `aLiftFix`: en ändring i `terrain.js` där attributet sätts, 15 till 18 färre pipelines. Den är byggd (nästa stycke). Samma lagring kräver att delarna byggs om eller packas om vid laddningen och är inte byggd.

**Samma hörnformat för `aLiftFix` på alla husnät** (gren `spegel`, 2026-12-21). Ett nät utan fältet läser konstanten 0, och för ANGLE är en konstant och ett fält två hörnformat, så varje husprogram ritades i två pipelines. Nu läser varje nät som ritas med ett stadsmaterial och saknar egen rättning sina nollor ur ett fält, och alla sådana nät delar ett och samma fält (`terrain.js` `evenFix`: 262 144 hörn om 8 byte, ett nät med fler hörn får egna nollor). Det gäller stadens delar (`city.js` `_onHills`), silhuetterna, skyltarna (`signs.js`) och gatans saker och trottoarer (`dressing.js`). `?nollor=0` ger näten utan fältet, som förut.

Minnet för varje väg, räknat som byte per hörn gånger hörnen i de nät som saknar fältet när varje del inom 150 m är inne (räknat i sidan före ändringen, alla nät med stadsmaterial):

| Väg | Byte per hörn | Hörn | Grafikminne |
|---|---|---|---|
| Egna nollor på varje nät som saknar fältet | 8 | Munkbroleden 455 778, Järntorget 542 605, Stortorget 712 377, Västerlånggatan 905 378, Trångsund 1 266 562 | 3,6 till 10,1 MB, och lika mycket i sidans minne |
| Ett delat fält med nollor (vald) | 8 | 262 144, en gång | 2,1 MB, och lika mycket i sidans minne, oavsett plats |
| Halva bredden på alla nät (två heltal om 16 bitar) | 4 | | 1,0 MB för de delade nollorna, och de rättningar som finns i dag skulle halveras. Värdena avrundas, så bilden blir inte bit för bit lik. Inte byggt. |
| Fältet på inget nät | 0 | | Rättningen är ett tal per hörn och hus och måste bäras av något per hörn. Lägenas två lediga byte i de packade näten (tre tal om 16 bitar i 8 byte) skulle räcka där. Hör till lagringen av lägen, inte byggt. |

Det största nätet utan egen rättning som setts är 178 731 hörn (Trångsund, materialet `trim`). Att räkna gav också detta: de rättningar som redan finns är 6,7 till 10,7 miljoner hörn om 8 byte, 54 till 86 MB grafikminne på samma platser, och lika mycket i sidans minne. Det är mer än allt annat i det här avsnittet och är inte ändrat här.

Nollorna är inte nätets egna. three.js frigör ett näts buffertar när nätet kastas, och skulle då frigöra nollorna under de andra näten. Därför tas de av nätet när det kastas, i en lyssnare på `dispose` som läggs innan nätet ritats första gången och därför går före three.js egen. `fixStats.uploads` (`window.__dbg.fixStats`) räknar hur många gånger nollorna skickats till grafikkortet, och `pipelines.mjs` fäller en körning där det är fler än en.

Bilden är oförändrad. Samma stillbild ritad med nollorna, med nollorna avtagna (konstanten, som förut) och med dem tillbaka, inom en sidladdning med sidans klocka stilla, i fem vyer (Västerlånggatan mot 65 grader, Munkbroleden mot 125, Slussens backe med kameran norrut, Stortorget mot 252, Trångsund mot 75) i enkel och dubbel täthet: 0 av 921 600 och 0 av 3 686 400 bildpunkter skiljer, största skillnad 0, i alla tio. I scenen finns då 446 till 890 nät med nollorna och 679 till 2 637 med egen rättning. Två kontroller i samma körning visar att jämförelsen ser en skillnad och att båda sorters nät är i bild: med husens egna rättningar avtagna skiljer 0,1 till 34 % av bildpunkterna, och med näten som läser nollorna gömda 23 till 53 %. Verktygen ligger i grenens worktree, `blender/cache/skyltar_verktyg/nollor_bild.mjs` och `nollor_bild.py`, bilderna i `blender/cache/artefakter/nollor/`.

Domaren på grenen, med nollorna och med `?nollor=0` (samma träd, samma domare, färjan vid kajen i båda):

| Vy | `?nollor=0` | Grenen |
|---|---|---|
| Västerlånggatan mot 65 | 92 | 77 |
| Munkbroleden mot 125 | 93 | 78 |
| Backen, kameran norrut | 94 | 76 |

Raderna på grenen (träd `5b597b94a01c`, genom `domare.sh`, "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94"): Västerlånggatan `71 65 64 64 69 73 77 76`, Munkbroleden `70 58 60 62 67 70 70 78`, backen `68 69 74 61 40 39 44 55 76`, där det sista talet är kameran norrut med färjan i bild. Räkningen i tabellen ovan sa 77, 78 och 73, och backens 76 är de 73 och färjans tre. Flest per plats med `?nollor=0` och med nollorna: Stortorget 86 och 75, Västerlånggatan 92 och 77, Järntorget 80 och 71, Skeppsbron 88 och 71, Munkbroleden 93 och 78, Slussen 81 och 72, Trångsund 88 och 76, backen 94 och 76. Rutan med spegelbilden ber om 56 och 62. Nollorna skickades till grafikkortet en gång under de åtta platserna. Den tyngsta rutan är alltså 78 mot gränsen 94, där den förut var 94. Tiden är inte mätt.

**Vattnets spegelbild delar pipelines med scenen** (gren `spegel`, 2026-12-21). Spegelbilden ritas varannan ruta i ett eget mål. Målet hade inga prov, och antalet prov ingår i en pipelines nyckel, så scenens program blev pipelines en gång till: i stadigt läge 96 vid Skeppsbron mot 125 grader och 105 i Slussens backe mot 61 grader, över gränsen. Mätt på `main`: 2,3 till 2,8 ms i varje sådan ruta, 1,45 till 1,66 ms per bildruta i medel. Nu får målet samma antal prov som scenens mål (`look.js`: 4, eller 2 när pixeltätheten är 1,5 eller mer; `water.js` `REFL_SAMPLES`, `game/render.js` `water.samples`), och rutan med spegelbilden ber om 58 och 62. `?vattenprov=0` ger målet som förut, `?vattenprov=<n>` ett fast antal. Med växeln ber rutan om samma 96 och 105 pipelines som `main`, nyckel för nyckel.

Bilden i vattnet blir mjukare i konturerna och är annars lik. Mätt i tre vyer, samma stillbild ritad av spelets kod med målet som förut och som nu: i enkel täthet (4 prov) skiljer 14 till 74 % av vattnets bildpunkter, medel 1,3 till 7,4 steg av 255; i dubbel täthet (2 prov) 8 till 50 %, medel 0,8 till 5,1 steg. Utanför vattnet skiljer 1 till 19 bildpunkter per bild, alla i vattnets kant. Bladet: `blender/cache/artefakter/spegel/blad_spegel_fore_efter.png` i grenens worktree.

Minnet, räknat ur målets mått (0,35 av ritbufferten; färg 16 bitars flyttal 8 byte, djup 4 byte per bildpunkt och prov, och en upplöst textur på 8 byte): vid 1280 × 720 är målet 448 × 252 och går från 1,4 till 6,3 MB (4 prov); vid 2560 × 1440 är det 896 × 504 och går från 5,4 till 14,5 MB (2 prov). Scenens eget mål är 52 och 118 MB i samma lägen. Tiden på grenen är inte mätt än, och inget är mätt på en iPad.

**Tiden med och utan grenens två ändringar (2026-12-22, nätström, träd `c136be0f3c09`).** Samma kod ur en och samma testserver (repots konfiguration, en kopia av three.js i varje sida, räknat per körning), växlarna `?vattenprov=0&nollor=0` (som `main`) mot inga växlar (grenen), fyra körningar per sida om vartannat, Chrome på utvecklingsdatorn. `serieMs` är en ruta ritad för hand och stängd med `gl.finish`, ostrypt; CPU p50 är `update` och `render` i sidans tråd, strypt fyra gånger. Medianer i ms:

| Vy, folk | `serieMs` med spegelbild, som `main` | grenen | `serieMs` rutan emellan, som `main` | grenen | CPU p50 strypt, som `main` | grenen |
|---|---|---|---|---|---|---|
| Skeppsbron mot 125, spelets folk | 5,35 | 5,35 | 4,45 | 4,25 | 10,7 | 10,6 |
| Backen mot 61, spelets folk | 8,0 | 5,5 | 4,55 | 4,55 | 11,15 | 10,85 |
| Backen, kameran norrut, spelets folk | ingen | ingen | 6,35 | 6,7 | 15,3 | 16,05 |
| Skeppsbron mot 125, hela folket | 9,15 | 6,9 | 6,1 | 5,55 | 17,65 | 18,25 |
| Backen mot 61, hela folket | 9,4 | 6,8 | 5,7 | 5,5 | 17,0 | 17,05 |
| Backen, kameran norrut, hela folket | ingen | ingen | 7,65 | 7,7 | 20,55 | 20,7 |

- Där rutan med spegelbilden gick över gränsen på `main` (backen mot 61 grader, och Skeppsbron mot 125 med hela folket) är den 2,3 till 2,6 ms kortare på grenen, cirka 1,3 ms i snitt över alla rutor. Spridningen inom en sida är 0,2 till 1,2 ms.
- Där `main` låg under gränsen (Skeppsbron med spelets folk) är det 5,35 mot 5,35: målet med fyra prov kostar inget mätbart.
- På grenen kostar spegelbilden 0,95 till 1,35 ms mer än rutan emellan. Det är priset för att rita den, varannan ruta.
- Strypt CPU p50 ser inte vinsten (skillnaderna är −0,3 till +0,75 ms, inom spridningen mellan körningar), troligen för att pipelines byggs i webbläsarens grafikprocess och inte i sidans tråd.
- Backen med kameran norrut, +0,35 ms med spelets folk, prövades i en egen serie med växlarna var för sig (fyra sidor, fyra körningar var): `serieMs` 6,3, 6,3, 6,3 och 6,35, och 7,7, 7,7, 7,7 och 7,75 med hela folket, alltså ingen skillnad. I den första serien ritade grenens sidor fler anrop i vyn (752 till 762 mot 751 till 758). Strypt CPU p50 låg högre på grenen i alla fyra jämförelserna i den vyn (+0,15 till +0,75), inom spridningen; uppdelat 0,3 till 0,4 på de delade nollorna och 0,15 på spegelbildens prov. Det går inte att skilja från noll med fyra körningar.
- Inte mätt: ingen iPad och ingen Safari. Talen per körning ligger i grenens worktree, `blender/cache/fart/steg2_*.json`; verktygen `blender/cache/skyltar_verktyg/steg2_tid.sh`, `steg2_norr.sh` och `steg2_tid.mjs`.

Historien, räkningarna och tiderna från `skyltar` står i `docs/skyltar-figurer.md`.

## Förberäknad synlighet (2026-11-22, gren `worktree-agent-a68ad41e798997726`, ihopslagen 2026-11-30)

Ocklusion per mesh med GPU-frågor (gren `ocklusion-per-mesh`, inte ihopslagen; jämförd igen 2026-11-30, se nedan) gav bättre median men sämre svans med strypt CPU: 14 till 34 % av Chromes svar kom en bildruta för sent, och då ritades allt. Staden är statisk och kamerans möjliga platser kända, så synligheten bakas i förväg i stället, som Umbra och de flesta spel med en fast värld gör.

**Bakningen.** `web/scripts/pvs_bake.mjs` (`REGION=gamla_stan|skeppsholmen`) kör `web/tests/pvs.html` (`tests/pvs_bake.js`) i Chrome mot testservern. Sidan laddar alla delar genom `city.js` som spelet gör (samma meshar, delade för backarna) och kulissen genom `backdrop.js`, och ritar dem med en färg per mesh, lyfta på backarna med spelets egen shaderkod (`terrain.js`). Kamerans möjliga mark: inom 4,8 m från där hon kan gå (navets hjältebit, rummen borträknade, inte genom husväggarna; kameran står högst cirka 4 m från henne, `camera/re4.js`), i rutor om 4 m. Varje ruta provas i ett gitter om 2 m med kanterna (3 x 3 punkter, delade med grannarna) på 0,5, 2, 3,5 och 5 m över marken, och från varje punkt ritas kubens sex sidor (256 x 256). Vilka id som syns samlas på GPU:n (en punkt per bildpunkt kastad på id:ts texel i ett litet mål) och läses en gång per omgång om cirka 90 platser. Tre pass per sida, vart och ett samlat innan nästa ritas i samma djup: det som skymmer (alla stadens material är ogenomskinliga och dubbelsidiga), resten av delarna (taken i rummen, ensidiga) och kulissen, som aldrig skymmer ön (dess block där området står skärs bort i spelet; inne i områdets kontur lämnas kulissens trianglar ute). Inom kulissens pass skymmer dess meshar varandra, utom en mesh som bakas ur ställföreträdare (`userData.pvsGeometry`: lådorna runt Gröna Lunds fackverk och räls, som man ser igenom): den ritas sist i passet, syns där inget står framför den och skymmer inget bakom sig (2026-12-20; förut gömde lådorna husen bakom parken, `docs/kulissen.md`). En ruta får allt som syns från någon av dess punkter och från punkterna en ruta runt om (`MARGIN=1`, för det som syns mellan punkterna). Hellre en mesh för mycket. Fotofasadens meshar bakas inte.

**Filerna**, i områdets mapp (`assets/city/pvs/`, `assets/regions/skeppsholmen/pvs/`): `index.json` (rutnätet, vilka rutor som är bakade som bitar, höjderna, och per del dess antal meshar och GLB-storlek) och en `<del>.bin` per del plus `backdrop.bin`: delens masker som förekommer, och för varje bakad ruta som ser något av den vilken mask (format i `pvs.js` `parseTile`). En del hämtas när den börjar laddas, alltså med delarna. Testservern måste startas om efter en bakning (Vite läser listan över `public/` vid start och svarade med `index.html`).

**I spelet** (`web/src/pvs.js`, anropat från `game/render.js` efter `lift()`): kamerans ruta avgör samma bildruta, utan GPU-frågor. En del som ingen mesh syns av från rutan lämnas ute med sitt gatuliv; av resten de meshar som inte står i rutans mask; kulissens meshar likadant utom de som kastar skugga (spärrarna). Ocklusionsfrågorna (`occlusion.js`) vilar då (`pause()`: inga lådor, svaren på väg glömda, varje del ritas tills ett nytt svar kommit). Där bakningen inte gäller tar frågorna över som förut: utanför de bakade rutorna (på vattnet, under färjan), under 0,1 eller över 5,5 m över marken, med fotofasaden, med ett hus bortskuret (inne i ett rum), innan filerna kommit, och för en del vars antal meshar eller GLB-storlek inte är bakningens (ritas hel tills den bakats om). `?pvs=0` bara frågorna, `?ockludering=0` inget av dem, `?pvskuliss=0` kulissen ritad hel. `__game.occlusion()` säger vilken som bestämde (`pvs`, `pvsWhy`).

**Bakningen i siffror.** Gamla stan: 19 293 rutor (262 000 m² där kameran kan vara), 324 304 platser, 5 566 meshar i 112 delar och 377 i kulissen; i snitt 23,8 delar och 416 av 5 943 meshar per ruta. Skeppsholmen: 13 058 rutor, 214 156 platser, i snitt 27,0 delar och 383 av 1 933 meshar. 2,3 till 3,2 ms per plats på en lugn M3 Max (Gamla stan cirka 17 min, Skeppsholmen 11 min), upp till 8 ms när andra agenter ritade samtidigt (Gamla stan tog då 32 min).

**Storleken.** Gamla stan 3,4 MB rått, 1,04 MB med brotli nivå 3 (som `serve_dist.mjs`), Skeppsholmen 1,7 MB och 0,54 MB. Före titeln högst `index.json` och startens fyra delar: 0,34 MB rått, 0,11 MB brotli (mot 29,5 MB som laddas före titeln); `backdrop.bin` (0,82 MB, 0,15 MB brotli) kommer med kulissen efter titeln. Filerna hämtas först när `render()` körs med nivån, alltså med titelskärmen; om de hinner före titeln är inte mätt med `ladda.mjs`.

**Före och efter** (`scripts/fart.mjs` med `GPUTID=0`, Mac 1280 x 720, 2026-11-23 natt med andra agenter igång; före är samma kod med `?pvs=0`, alltså frågorna per del som i `main`). CPU p50 / p95 / p99 i ms, bildrutor över 33 ms av bildrutorna på 8 s, ritanrop per bildruta medel (p95):

| | Före (`?pvs=0`) | Efter |
|---|---|---|
| Stortorget | 5,4 / 6,1 / 8,9; 580 (730) | 4,7 / 5,2 / 7,3; 378 (420) |
| Västerlånggatan | 6,2 / 7,2 / 7,8; 907 (1 255) | 5,8 / 6,9 / 7,8; 737 (810) |
| Skeppsbron | 4,5 / 7,1 / 7,6; 308 (384) | 4,0 / 6,4 / 7,9; 269 (329) |
| Under färjan | 3,9 / 5,2 / 5,7; 112 (141) | 3,3 / 4,4 / 5,1; 112 (142) (bakningen gäller inte där) |
| Gården | 4,3 / 4,9 / 5,1; 439 (684) | 3,7 / 4,3 / 4,5; 273 (492) |
| Stortorget 4x strypt | 23,2 / 28,5 / 37,7, 32 av 305 över 33 ms; 610 (800) | 20,0 / 24,3 / 31,4, 27 av 354; 383 (420) |
| Västerlånggatan 4x strypt | 28,0 / 33,7 / 35,9, 63 av 273; 946 (1 259) | 25,5 / 29,2 / 33,9, 39 av 305; 747 (810) |
| Skeppsbron 4x strypt | 16,6 / 24,6 / 26,7, 13 av 435; 302 (386) | 15,5 / 23,6 / 32,9, 13 av 437; 263 (328) |
| Under färjan 4x strypt | 9,1 / 12,5 / 14,6, 0; 112 (143) | 9,3 / 12,7 / 14,3, 0; 112 (143) |
| Gården 4x strypt | 15,4 / 18,5 / 19,4, 3 av 466; 443 (685) | 12,2 / 15,1 / 16,0, 0 av 480; 274 (497) |

Svansen i ritanropen är borta (p95 nära medel: inget väntar på ett svar), och medianen är bättre överallt där bakningen gäller. Under färjan är skillnaden brus (bakningen gäller inte där). En körning per rad på en delad Mac; Skeppsbrons p99 4x (26,7 mot 32,9) är enstaka bildrutor.

**Domaren.** `scripts/ocklusion.mjs` (strypt 4x, 690 bildrutor i Gamla stan med snabbvändningar, en körning med bakningen och två utan något döljande): 0 bildrutor över bruset. Med hjälten synlig skiljer hennes kontur ibland en bildruta mellan körningar, också mellan de två utan döljande (upp till 1 500 bildpunkter); med `HJALTE=0` (ny växel, hjälten dold) var den största skillnaden på mot av 29 bildpunkter över 24 i en bildruta (av mot av2: 16), och bilden visar glasets spegling, ingen saknad mesh. Gården (ny serie, `VY=gard`, 150 bildrutor på Skeppsholmen, `HJALTE=0`): 0 över bruset, men djuren rör sig och bruset är 600 bildpunkter, så det är ett grövre prov. Butiken går hela vägen på frågorna (kameran står i det bortskurna huset mittemot eller hon är inne). De fem fasta vyerna mot `?pvs=0`: 0,04 till 0,12 % bildpunkter över 24, två körningar med `?pvs=0` mot varandra 0,04 till 0,10 %; skillnaden är hjältens kontur och en båt vid gränden mot vattnet från Prästgatan, som också skilde mellan de två körningarna utan.

**Skyddsnätet** (testservern på 5209, bakningen i bruk): smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd utan sidfel, kedjan till gårdens gryning 282 steg utan fel (samma kod med `?pvs=0` samma kväll: 280).

**Det som är kvar av ritanropen** (`scripts/anrop_delar.mjs`, en bildruta per plats, uppdelat på scenens grupper): vid Stortorget 1 003 anrop, varav sidouppdragen 690, delarna 174, kulissen 49; vid Västerlånggatan 607, varav delarna 318 och sidouppdragen 114. Sidouppdragen (`sido/`, annan workflow): Bashqims fruktstånd vid Munkbron är 265 meshar och skåpbilen 20, var och en ett eget anrop och skuggkastare, och de ritas från Stortorget 250 m bort (inom kamerans frustum, bakom husen); personerna (57 meshar) har `frustumCulled = false` och kastar skugga, så de ritas två gånger var de än är på ön (114 anrop i varje bildruta). Att slå ihop ståndets meshar per material och låta personerna cullas är den största återstående vinsten, större än den här bakningen; inte gjort här, eftersom sidouppdragen byggs av en annan agent.

**Ombakad och jämförd med ocklusion per mesh 2026-11-30.** Efter kulissen bakades båda områdena om (`pvs_bake.mjs`, Gamla stan 23 min och Skeppsholmen 10 min med 4,2 och 2,8 ms per plats): Gamla stan 113 delar med kulissen, 5 809 meshar, i snitt 377 per ruta, 0,98 MB brotli; Skeppsholmen 73 delar, 1 799 meshar, 350 per ruta, 0,50 MB. Sedan mättes tre varianter av samma master (kulissen ihopslagen) med samma `fart.mjs` (`GPUTID=0`), två varv om vartannat, var och en ensam på maskinen (`SLOT_EXCLUSIVE=1`): förberäknad synlighet, grenen `ocklusion-per-mesh` ihopslagen i stället, och frågorna per del (`?pvs=0`, det som låg i master). CPU p50 / p95 i ms, bildrutor över 33 ms, ritanrop per bildruta medel (p95), `serieMs` (CPU och GPU efter varandra), båda varven:

| | Förberäknad | Ocklusion per mesh | Frågor per del |
|---|---|---|---|
| Stortorget | 5,4 / 6,1; 463 (506); 9,1 och 8,6 ms | 5,6 till 5,9 / 8,0 till 8,9; 477 till 508 (687 till 1 168); 12,1 och 11,7 | 5,8 till 6,1 / 6,9 till 7,2; 616 (772); 11,8 |
| Västerlånggatan | 6,3 / 7,2 till 8,0; 813 till 828 (901); 10,1 till 10,2 | 6,5 till 7,0 / 8,3 till 9,7; 791 till 805 (935 till 1 281); 13,6 till 14,9 | 6,6 till 6,8 / 7,9 till 8,3; 940 till 952 (1 288); 13,6 till 14,9 |
| Skeppsbron | 5,5 / 7,8; 331 (390); 6,9 till 7,1 | 5,3 till 5,5 / 7,5 till 7,8; 345 (410); 7,2 till 8,2 | 5,3 till 5,7 / 7,8 till 8,0; 371 (442); 7,3 till 7,5 |
| Gården | 4,3 till 4,5 / 5,2 till 5,3; 270 till 275 (482); 5,3 till 5,7 | 3,7 till 3,8 / 4,4 till 4,6; 275 (420); 8,1 till 8,3 | 4,1 till 4,2 / 4,7 till 4,9; 395 (585); 8,3 till 8,5 |
| Stortorget 4x strypt | 22,9 till 23,9 / 28,9 till 31,5; 33 till 38 av cirka 300 | 23,8 till 24,1 / 36,6 till 37,1; 45 till 48 av cirka 280; 540 till 561 (1 051 till 1 087) | 27,7 / 33,8 till 35,1; 49 till 60 av 255 |
| Västerlånggatan 4x strypt | 28,5 till 30,2 / 32,9 till 36,5; 56 till 64 av cirka 260 | 29,1 till 30,1 / 38,7 till 43,1; 63 till 66 av cirka 250; p95 967 till 1 569 anrop | 32,6 till 33,5 / 40,4; 84 till 90 av cirka 230 |
| Skeppsbron 4x strypt | 19,9 till 22,7 / 28,0 till 28,6, p99 37,9 till 40,3; 30 till 43 av cirka 355 | 19,2 till 21,2 / 27,2 till 28,7, p99 29,3 till 30,7; 35 till 38 av cirka 370 | 22,2 till 22,3 / 29,3 till 30,0; 36 till 45 av cirka 346 |
| Gården 4x strypt | 13,2 till 13,6 / 17,5 till 17,7; 0 till 2 av 480 | 16,9 till 17,0 / 20,7 till 20,9; 6 till 11 av 445 | 15,0 till 16,2 / 18,1 till 21,3; 2 till 7 av 460 |

Under färjan och på Skeppsholmens brygga (fästa kameror mot kulissen) är de tre lika inom bruset (186 och 101 anrop, `serieMs` 5,1 till 5,9 och 4,6 till 5,0 ms). Minnet: GPU efter promenaden i Gamla stan 652 till 691 MB med förberäknad synlighet mot 688 till 719 med ocklusion per mesh och 718 till 723 med frågor per del, Skeppsholmen 825 till 829 mot 830 till 842 och 833 till 841 MB; JS-heapen i Gamla stan är 16 MB större med bakningen (70 mot 54 MB, rutornas masker). Utfallet: förberäknad synlighet har den lägsta svansen strypt där bakningen gäller (Stortorget p95 cirka 30 mot 37 ms, gården 0 till 2 bildrutor över 33 ms mot 6 till 11), den lägsta `serieMs` (9 mot 12 ms vid Stortorget, 5,5 mot 8,2 på gården) och färre ritanrop med en jämn p95; ocklusion per mesh har lägst median ostrypt på gården och lägre p99 strypt vid Skeppsbron, men svansen i ritanropen (p95 upp till 1 569) finns kvar. Förberäknad synlighet slogs ihop; `ocklusion-per-mesh` slås inte ihop. Råvärdena i `blender/cache/fart/m3_*.json` (inte i git).

**Overifierat.** Ingen iPad och ingen Safari: bakningens upplösning (256 bildpunkter per 90 grader, 0,35 grader per bildpunkt) är grövre än spelets (0,07 grader på Macen, cirka 0,035 i iPadens buffert), så en mesh som syns bara som en tunn remsa mellan två hus långt bort kan saknas en bildruta; grannrutornas punkter (`MARGIN=1`) tar det mesta, men det är inte bevisat, och domaren ser bara 320 x 180. Skeppsholmen är provad på gården och i kedjan, inte gata för gata. Kameror utanför spelets vanliga (kajscenen, berättelsens telefon) går på bakningen om de står i en bakad ruta och höjd, annars på frågorna; inte provat bild för bild. När delarna eller kulissen byggs om ritas de ändrade delarna hela (antal meshar eller GLB-storlek skiljer) tills `pvs_bake.mjs` körts igen; en ändring som behåller båda märks inte.

## Ryckigheter (2026-12-14, gren `ryck`)

Kim 2026-12-14: "allmänna ryckigheter uppstår. finns det något sätt du kan leta igenom spelet sånt?" Medelbildtiden stillastående på fyra platser (`fart.mjs`, avsnittet Farten) säger inget om ryck: ett ryck är en enstaka bildruta som kommer för sent, eller en rörelse som hoppar fast bildrutorna kommer i tid. Det här avsnittet är sökningen efter båda, vad den fann och vad som rättades.

### Sökningen: `web/scripts/ryck.mjs`

```
cd web && zsh scripts/slot.sh node scripts/ryck.mjs                    # alla rutter, ostrypt
RUTT=fot,farja THROTTLE=4 TAG=efter SLOT_EXCLUSIVE=1 zsh scripts/slot.sh node scripts/ryck.mjs
```

Växlar: `URL` (testservern, 5195), `RUTT` (kommalista, annars alla), `THROTTLE` (CPU-strypning, 1 eller 4), `TAG` (mappen under `blender/cache/artefakter/ryck/`), `SEK` (längd per rutt), `DUMP=1` (de tyngsta anropsstackarna per lång bildruta), `TRACE=0` (utan Chromes spår, då bara sidans egna räknare), `W`, `H`, `DPR`. Ut: en JSON per rutt (`<rutt>_x<strypning>.json` med varje bildrutas tid, händelserna, spåret av lägen, de långa bildrutorna och hoppen) och två tabeller: långa bildrutor per orsak och per rutt.

Skriptet spelar i realtid, inte i snabbläge: spelets egen loop går på `requestAnimationFrame` och en bot styr henne (`window.__game.auto`). Nio rutter:

| Rutt | Vad |
|---|---|
| `start` | titeln, tryckningen som startar spelet, första minuten på Västerlånggatan |
| `fot` | springande genom Gamla stan med uppdragen på: Västerlånggatan, Stortorget, Köpmangatan, Österlånggatan, Järntorget, med kameran som vrider |
| `hus` | in i och ut ur hus längs gatan |
| `cykel`, `moto`, `bil` | cykeln, motorcykeln och bilen längs sina gator |
| `strid` | dinosaurier nära, hon skjuter |
| `farja` | ombord, över, i land på Skeppsholmen och till gården |
| `kastell` | Skeppsholmen och Kastellholmen |

**Tiden per bildruta** mäts av ett skript som läggs in före spelets kod och lindar `requestAnimationFrame`: mellanrummet mellan två bildrutors början. Allt över 33,4 ms (en tappad bildruta vid 60 Hz) och över 50 ms märks.

**Orsaken gissas inte ur tiden.** Varje lång bildruta får sin orsak ur tre källor som läggs mot varandra:

1. Chromes spår (CDP Tracing med V8:s provtagare): anropsstackarna i fönstret mellan de två bildrutorna, matchade mot en lista av regler (`CAUSES` i skriptet: funktionsnamn och filer per orsak), skräpsamlingens händelser, och hur länge sidans huvudtråd, GPU-processens tråd (`CrGpuMain`) och kompositorn var upptagna.
2. Sidans egna räknare, lindade i samma inlagda skript: WebGL-anropen som laddar upp (`texImage2D`, `texSubImage2D`, `bufferData`, i MB), `renderer.info` (texturer, geometrier, program), strömningens steg (del tolkad, del visad, ljuskarta upp, navfönstret flyttat), fas- och områdesbyten, upplösningsbyten, vattnets spegelbild av och på.
3. För ett nytt shaderprogram: programnyckeln jämförd med närmaste program med samma namn, så att det syns vilket fält som skiljer (till exempel antalet punktljus).

En lång bildruta där huvudtråden var ledig skrivs som det: "GPU-processen upptagen (huvudtråden ledig)" eller "huvudtråden ledig, GPU-processen ledig". Den senare har ingen orsak i spelet som spåret visar.

**Rörelse som hoppar** mäts ur lägena per bildruta: hennes steg mot hennes fart, kamerans avstånd till henne, kamerans riktning mot hennes (så att en sväng inte räknas), kamerans lutning och höjd, och varje persons och djurs steg och vridning. Gränserna står i `JUMP` (0,25 m i bommen, 5 grader runt henne, 3 grader i lutning, 0,12 m i höjd per bildruta, 100 grader i vridning för en figur). Tillfällen inom en halv sekund räknas som ett. Fas- och områdesbyten räknas inte.

### Fynden (första svepet, ostrypt, 850 s, 50 696 bildrutor, nätström, ensam i platserna)

Medianen var 16,7 ms på alla rutter. 62 bildrutor kom över 33 ms, 25 av dem över 50 ms.

| Orsak | Över 33 ms | Över 50 ms | Längst | Var | Hur den fastställdes |
|---|---|---|---|---|---|
| Kulissens avspärrningar | 1 | 1 | 933 ms | titeln, en gång per laddning | stackarna: `deckY` i `backdrop.js`, three's strålprov mot varje triangel i kulissen per stråle (cirka 700 ms), plus kulissens texturer (52 MB, 135 ms) och 8 program i samma bildruta |
| Bildrutan spelet startar | 1 | 1 | 267 till 283 ms | varje start | 12 nya program, nycklarna skilde bara i antalet punktljus (3 mot 4: stjärnans ljus tändes), `getProgramInfoLog` cirka 100 ms; 31 texturer och 106 MB till GPU:n; folket 24 till 28 ms |
| Navets områden vid områdesbytet | 1 | 1 | 217 ms | mitt i överfarten | stackarna: `labelIsland` i `city.js` (fyra bitar över hela ön) cirka 190 ms |
| Landstigningen på Skeppsholmen | 3 | 2 | 233 ms | färjan, vid (1036, 2) | stackarna: nya shaderprogram 194 ms i bildrutan fasen byts, sedan voxelkopian 32 ms |
| Kamerans voxelkopia | 12 | 0 | 34 ms | var 24:e meter till fots | stackarna: `buildProxy` i `camera/proxy.js`; 12 ms-skivor rygg mot rygg genom `setTimeout(0)` höll huvudtråden över nästa bildrutas början |
| Backarnas delning | 3 | 0 | 50 ms | när en del visas | stackarna: `subdivideLong` i `terrain.js`, upp till 41 ms för ett nät |
| Nät och texturer vid första anblick | 2 | 1 | 67 ms | till fots, runt hörn | `bufferData`: 544 geometrier och 36 MB i en bildruta vid (-74, 14); three laddar upp en geometri första gången den ritas, så delar som visats utom synhåll går upp hela när hon vänder sig |
| Ocklusionens lådor | 1 | 1 | 67 ms | till fots | stackarna; samma bildruta som backarnas delning |
| Uppdragen och fyrarna | 1 | 0 | 50 ms | färjan | stackarna |
| Huvudtråden ledig | 37 | 12 | 83 ms | hus, cykel, moto, bil, strid | skurar på ungefär en sekund utan händelse i spelet, stillastående. Orsaken är inte funnen: spåret visade ingen i spelets kod. Troligen maskinen (andra agenters webbläsare delar GPU:n); sedan dess mäter skriptet GPU-processens tråd för att kunna skilja |

I det svepet stod fordonen och husrutten still (botens fel, rättat i skriptet sedan), så raderna för hus, cykel, moto och bil är stillastående.

### Rörelsen

Hennes steg följer hennes fart. Ingen person eller dinosaurie hoppar: andelen som går men står stilla en bildruta är 0 %, och ingen figur flyttades utan att gå. Det som hoppar är **kameran**:

| Hopp | Värst | När |
|---|---|---|
| Lutningen | 5 till 8 grader per bildruta, en gång från -6 till -36 grader och tillbaka på en halv sekund vid (78, 217) på Västerlånggatan | bommen dras kort mot en vägg och kameran kranar upp |
| Vridningen runt henne | 9 till 16 grader per bildruta | samma tillfällen, och i hörn |
| Höjden | 0,12 till 0,13 m per bildruta | trappsteg och backar |

Boten går tätt längs väggar och svänger i steg, så en spelare mitt i gatan ser mindre av det. Kameran är inte ändrad här: den hör till grenen som rättar kameran genom väggar. Talen och bildrutorna ligger i `blender/cache/artefakter/ryck/kamera/`.

### Rättat

Inget av det ska ändra bilden; det flyttar arbete ur bildrutan eller före den.

| Vad | Var | Hur |
|---|---|---|
| Kamerans voxelkopia | `game/camera/proxy.js` `PROXY_SLICE`, `hurry` | byggs 3 ms åt gången, efter en ritad bildruta (`afterFrame` i `util.js`: `requestAnimationFrame` och sedan `setTimeout(0)`), i stället för 12 ms rygg mot rygg. I stegat läge (testerna) som förut. Sedan 2026-12-22 går ett bygge rygg mot rygg som förut när den takten inte hinner: ingen kopia där hon står, eller det som är kvar av bygget (det förra byggets arbete eller andelen nät som är gjorda, det större, gånger 1,5) tar längre tid i bildrutornas takt än hon har kvar till kanten av kopians ruta i sin fart. Bygget börjar efter den bildruta som bad om det, så navmaskens kopia inte ligger i den bildrutans `update()` |
| Backarnas delning | `terrain.js` `subdivideSteps`, `city.js` `_hillsAhead` | delas i steg om 2,5 ms per bildruta innan delen visas, inte i bildrutan den visas |
| Husens nivåer | `terrain.js` `houseFixSteps`, `city.js` `_hillsAhead` | `aLiftFix` räknas i steg i samma budget som delningen för strömmade delar (2026-12-22). `houseFix` kör samma generator till slutet för delarna före titeln. Utdata byte för byte som `main` (jämförelsen `blender/cache/artefakter/ryck/verktyg/cmp_hills.sh`) |
| Delens lådor | `city.js` `_boxesAhead` | geometriernas lådor i en strömmad del görs i steg när delen laddas, så att kamerans `tileBox` hittar dem färdiga. `?lador=0` som förut |
| Navets områden | `city.js` `labelIslandLive` | räknas i steg om 3 ms per bildruta när en ö laddas under spel (områdesbytet). Vid start som förut |
| Kulissens avspärrningar | `backdrop.js` `barricadeGround`, `warmUp` | marken under varje avspärrning slås upp i ett svep över kulissens trianglar i steg om 4 ms, mot kopior av bara de trianglar som ligger nära; kulissens program kompileras och dess texturer laddas upp en per bildruta innan den visas |
| Nät och texturer i förväg | `city.js` `_aheadAdd`, `_aheadStep`, `AHEAD_R`, `AHEAD_BYTES` | buffertarna för näten i delar inom 110 m laddas upp 1,5 MB per bildruta genom ställföreträdare med osynligt material (three laddar upp ett näts buffertar innan det prövar om materialet syns), och deras texturer går i samma kö som ljuskartorna. `?forladda=0` stänger av |
| Figurernas texturer | `city.js` `warmTextures`, `game/boot.js` | folkets och dinosauriernas texturer laddas upp en per bildruta medan titeln står |
| Stjärnans ljus | `game/render.js` `starGlow`, `game/round.js` | ljuset ligger alltid i scenen med styrkan 0 när stjärnan inte syns, och följer stjärnan när den syns. Antalet ljus är en del av varje programs nyckel, så att tända ett ljus byggde om varje program i bild |

### En budget för arbetet efter bildrutan (2026-12-22)

De stegade arbetena i tabellen ovan tog var sin skiva efter varje ritad bildruta, och summan hade inget tak: voxelkopian 3 ms, backarna och lådorna 2,5 ms per del för högst två delar, navets områden 3 ms, kulissen 4 ms. `web/src/budget.js` ställer dem i en kö:

- Ett arbete är `workJob(namn, egenSkiva, need)`. Mellan stegen frågar det `job.due()`, väntar med `await job.rest()` och säger `job.end()` när det är klart eller ger upp (i `finally`).
- Efter varje ritad bildruta (`afterFrame`) sorteras de väntande efter `need()`, sekunder tills arbetet behövs, minus tiden arbetet har väntat. Det första får turen och arbetar tills dess egen skiva eller budgeten `WORK.ms` (4 ms) är slut, sedan nästa, så länge budgeten räcker. Den första i kön får alltid minst `WORK.min` (1 ms).
- Det bildrutan själv gör i steg (`city.js` `_tick`: visningen av nät, ljuskartorna och uppladdningen i förväg) anmäls med `inFrame(ms)` och dras av budgeten efter den bildrutan. Voxelkopian i brådska arbetar som förut 12 ms rygg mot rygg utanför kön och anmäler det med `outOfLine(ms)`, så att de andra ger vika.
- `?ryck=1` skriver `budgeten spräckt: <arbetet>` när en bildrutas arbete gått över en och en halv budget. Ett arbete läser klockan mellan sina steg, och ett steg kan vara långt (ett näts delning, en stor textur).
- `?budget=0` ger var sin skiva som förut, `?budget=6` en annan budget. När spelet stegas för hand (testernas snabbläge, `G.manual`) finns inga bildrutor att hålla och allt går som förut (`WORK.stepped`, satt i `game/update.js`).
- Talen (`frames`, `spent`, `worst`, `over`, `turns` och `by` per arbete) står i `WORK`, i spelet `window.__dbg.work`.

| Arbete | Egen skiva | `need()` |
|---|---|---|
| kamerans voxelkopia (`game/camera/proxy.js`) | 3 ms | tiden till rutans kant i hennes fart, minus en och en halv gång tiden för arbetet som är kvar; 0 utan kopia |
| backar och husnivåer, delens lådor (`city.js`) | 2,5 ms | delens avstånd genom 20 m/s |
| navets områden (`city.js` `labelIslandLive`) | 3 ms | 5 s |
| kulissens avspärrningar och texturer (`backdrop.js`) | 4 ms, en textur per tur | 20 s |

Provet `node web/scripts/budget_prov.mjs` kör kön i Node med påhittade bildrutor var 16 ms: fyra arbeten med var sin skiva ger 11,6 ms arbete per bildruta, med kön 4,0 (längsta 4,2 till 4,4); ett arbete ensamt arbetar lika med och utan kön. Att 4 ms är rätt tal är inte mätt i spelet: med kön tar samma arbete fler bildrutor när arbetena sammanfaller.

Ett nytt stegat arbete ska gå genom kön, inte genom en egen `afterFrame`.

### Uppladdningen i förväg efter den bakade synligheten (2026-12-22)

Uppladdningen i förväg (`city.js` `_aheadStep`) tog varje visat nät i delarna inom 110 m: 133 till 135 MB buffertar mer hos grafikkortet efter rutten i Gamla stan (`scripts/fart.mjs`, minnet), mest nät bakom husen som aldrig ritas därifrån hon gick. Nu tar den näten som den bakade synligheten (`pvs.js` `aheadCells`, `aheadMask`) visar från kamerans cell och hennes (allt bakningen visar därifrån, också bakom kameran: en vändning möter inget nytt), från cellerna hon når på `AHEAD.LEAD` (1 s) i sin fart, från cellerna `AHEAD.VIEW` (8 m) framför henne åt det håll kameran ser och från cellerna inom `AHEAD.RING` runt kameran och henne (0: inga); ett rums nät när rummen är på och bakningen ser dem, och alla när kameran är inom `AHEAD.ROOMS` (12 m) från delen. Där bakningen inte avgör ritas allt i vyn, så där går varje visat nät upp som förut: utanför bakad mark (hon och kameran båda: färjan, vattnet) i delarna inom 110 m, och med ett hus uppskuret (vid dess dörr, i dess rum) i delarna inom `AHEAD.OPEN` (40 m). Där bakningen inte används alls (fotofasaden, en del som byggts om sedan bakningen, inget index) går allt som förut. `?forladda=alla` är den gamla regeln, `?forkant=ring,sekunder,rum,vy` prövar andra, `?forladda=0` stänger av.

Räknat i Node över minnesmätningens rutt (geometrins byte, mot de 274 MB som ritas ändå; räkningen ger den gamla regeln 114,6 MB där webbläsaren mätte 133 till 135):

| Regel | Tillskott |
|---|---|
| alla visade nät inom 110 m (förut) | 114,6 MB |
| ring 2, 20 m framför, rum inom 12 m | 41,8 MB |
| ring 1, rum inom 12 m (`?forkant=1,1,12`) | 35,3 MB |
| ingen ring, 8 m framför, rum inom 12 m (byggd) | 29,1 MB |
| bara cellen hon står i | 28,5 MB |
| bara cellen hon står i, inga rum | 19,6 MB |

Utan ringen är det som blir ritbart när hon kliver åt sidan eller bakåt in i en ny cell inte uppladdat, och laddas upp i den bildrutan; ringen täcker varje granncell för 6,2 MB mer. Mätt i webbläsaren den 22 december (`fart.mjs`, det sidan gett grafikkortet efter rutten i Gamla stan, två körningar var): utan uppladdning i förväg 1 090,5 och 1 095,0 MB, standarden 1 129,3 och 1 130,1, med ringen 1 134,9 och 1 130,2, den gamla regeln 1 225,9 och 1 231,1. Tillägget är alltså 37 MB för standarden, 40 med ringen och 136 för den gamla regeln; webbläsaren ger 27 procent mer än Nodemodellen för standarden. Ringens 3 MB går inte att skilja från spridningen mellan två körningar (upp till 4,7 MB). Hacken vid hörn och vändning är inte mätta för sig (växlarna var för sig blev inte körda, se nästa avsnitt).

### Mätt mot `main` på nätström (2026-12-22)

Grenen `ryck` (träd `88d2ce2b0a51`: stegade backar och husnivåer, voxelkopian per del, uppladdningen i förväg efter den bakade synligheten, budgeten) mot `main` `8d49d39`, processorn strypt fyra gånger, ensam i platserna, två servrar (en per utcheckning, en kopia av three.js i alla körningar), ordningen ABBA ABBA, fyra körningar per sida och rutt. Medianer; CPU är spelets `frame` per bildruta, mellanrummen rymmer också arbetet efter bildrutan.

| Rutt | Sida | Bildrutor | CPU p50 | p95 | p99 | Över 33 ms | Över 50 ms | Längsta mellanrum ms |
|---|---|---|---|---|---|---|---|---|
| Sparkcykeln i full fart, Skeppsholmen (`fart.mjs` `VY=sparkraka`, 24 s) | `main` (tre giltiga) | 1 002 | 18,3 | 29,0 | 44,0 | 108 | 50 | 150 |
| | grenen | 1 142 | 16,8 | 25,2 | 36,3 | 66 | 20 | 83 |
| Till fots genom Gamla stan (`ryck.mjs` `RUTT=fot`, 150 s) | `main` | 4 220 | 23,6 | 43,2 | 65,4 | 1 533,5 | 445 | 258 |
| | grenen | 4 733 | 23,1 | 41,1 | 53,1 | 1 232,5 | 241,5 | 125 |
| Motorcykeln genom Gamla stan (`ryck.mjs` `RUTT=moto`, 80 s) | `main` | 1 968 | 24,5 | 48,4 | 75,8 | 942 | 371,5 | 225 |
| | grenen | 2 495 | 20,9 | 41,5 | 58,0 | 722,5 | 142,5 | 133 |

Grenens fyra körningar ligger under alla `main`s giltiga i bildrutor över 33 och över 50 ms på alla tre rutterna. Det som försvinner är de långa bildrutorna när en del visas (backarnas delning och husens nivåer, 250 till 317 ms på `main` vid Skeppsbron) och en del av dem där kamerans voxelkopia byggs (532 mot 210 bildrutor över 33 ms till fots). Körningarna var för sig och orsakerna per rutt står i `TODO.md`.

Fällor i mätningen, funna samma dag:
- En körning där hon står still mäter en stående vy och räknas inte; `fart.mjs` och `ryck.mjs` skriver metrarna. På sparkcykelns raka körde boten in i hagens staket efter vändningen i östra änden i 9 av 22 sondkörningar på 36 till 40 s (2 av 4 på `main`), och klev av vid dörren bortom änden i en. På motorcykelns rutt stannade den vid (−240,5, −56,3) i tre av åtta körningar på eftermiddagen och i ingen av åtta dessförinnan: nosen mot en husvägg 25 m bortom ruttens vändpunkt, en raptor intill, och boten backar inte.
- `ryck.mjs` räknar bytet till realtid (700 till 870 ms) i sitt längsta mellanrum men inte i listan över långa bildrutor; det längsta mellanrummet ovan är listans.
- Växlarna var för sig (`budget=0`, `voxeldelar=0`, `forladda=alla`, `budget=6`, `forkant=1,1,12`) är inte mätta: datorn gick över på batteri. Vinsten är mätt som en helhet.

### På en riktig enhet: `?ryck=1`

Headless Chrome på en M3 Max är inte en iPad, och strypningen av CPU:n fyra gånger stryper inte GPU:n. Det som troligen är värre på en iPad: kompileringen av shaderprogram (`compileAsync` lutar på tillägget `KHR_parallel_shader_compile`; saknar Safari det kompileras programmen i bildrutan, vilket inte är kontrollerat), uppladdningen av texturer och nät (delat minne, långsammare buss), och GPU-minnet (Safari laddar om sidan när det tar slut; uppladdningen i förväg håller mer i minnet än förut). Det är extrapolation, inte mätt.

För att mäta där (`web/src/ryck.js`, inget visas i spelet):

| Adress | Vad |
|---|---|
| `?ryck=1` | spela som vanligt. Varje bildruta som kom mer än 33 ms efter den förra sparas på enheten (localStorage, de 600 senaste per körning, fem körningar) med vad spelet gjorde just före: del tolkad, del visad, ljuskarta upp, uppladdning i förväg, backarnas delning, navfönstret flyttat, voxelkopian, områdesbyte, nya program, texturer och geometrier |
| `?ryck=visa` | i stället för spelet: loggen som text med en knapp Kopiera, att klistra in i ett mejl |
| `?ryck=rensa` | tömmer loggen och spelar med loggningen på |

Utan växeln sparas ingenting och inget räknas.

## Laddningen (2026-11-22, gren `laddning`)

Kim 2026-11-22: återbesök efter mer än ett dygn ska inte ta 7 s på 4G, "och fixa en loading screen i början".

**Cachen.** Förut hade filerna fasta namn och `max-age=3600, stale-while-revalidate=86400`; efter 25 timmar frågade webbläsaren om varje fil igen (cirka 400 villkorade anrop som svarade 304 före titeln). Nu:
- Bygget skriver en innehållshash (sha1, 10 tecken) för varje fil under `public/assets` i `index.html` som `window.__V` (`web/scripts/asset_versions.mjs`, ett Vite-tillägg som körs efter att sidan skrivits, 1 925 filer på 0,3 s). Tabellen är 99 kB i sidan, cirka 25 kB komprimerad, och står sist i `<body>` så att laddskärmen ritas innan den har kommit.
- `web/src/versions.js`, importerad först i `main.js`, lägger `?v=<hash>` på varje `/assets/`-adress: `fetch` (ljuden, JSON, three:s FileLoader och ImageBitmapLoader) och three:s `DefaultLoadingManager.setURLModifier` (TextureLoader, GLTFLoaderns texturer). `announce.js` (typsnitten och stenen i CSS) och `terrain.js` (en `Image`) anropar `versioned()` själva. Utan tabellen (dev och testservern) ändras inget.
- `deploy.sh`: `/assets/` med `?v` ett år `immutable`, `/assets/` utan `?v` som förut (en timme, sedan inaktuellt medan den frågas om; `has` och `missing` håller isär reglerna), och Vites egna filer i `dist/app/` (`assetsDir`, hash i namnet) ett år. `index.html` får Vercels standard och frågas om vid varje besök: det är uppdateringsvägen.
- En deploy blandar aldrig gamla filer med ny kod: tabellen och koden kommer ur samma bygge, en ändrad fil får en ny adress, en oförändrad behåller sin cache. En fil som tabellen saknar (`krediter.html` hämtar sina manifest utan `?v`) faller tillbaka på timregeln, aldrig på ett års cache.

Varför inte en service worker: den kan fastna på en gammal version (uppdateringen kräver en andra laddning eller `skipWaiting` mitt i ett spel), och Safari rensar skriptlagring (Cache Storage, service workerns registrering) efter sju dagars Safari-användning utan besök (ITP; allmän kunskap om WebKit, inte prövat här). HTTP-cachen omfattas inte av den regeln. Varför inte hash i filnamnen: delarnas adresser står i manifest, GLB-filer pekar på texturer och ljuden i flera manifest; att skriva om alla vid bygget är fler ställen att hålla i takt än en tabell och en URL-funktion.

**Laddskärmen.** `#loading` i `index.html` med egen stil i `<head>`, ritad innan skripten: spelets namn där titelskärmen har det (samma typsnitt, storlek och rostskugga som `#title h1`, så att namnet står still när titeln kommer under det), en bild ur spelet av Stortorget i kvällsljus (`assets/load/stortorget_kvall.webp`, 67 kB, förladdad med hög prioritet; en kopia på 130 byte ligger i sidan tills den kommit), en ockrafärgad linje som fylls (hjälteetiketternas understrykning) och en rad om vad som laddas. `web/src/loadscreen.js` fyller linjen: stegen i `boot.js`, vägda efter sin andel av en kall laddning på Fast 4G, och inom steget det som faktiskt kommit (de första delarnas byte medan de strömmar in, `city.js`; figurerna en fil i taget). Ingen timer: linjen står still när inget kommer. När titeln är uppe tonar skärmen bort på 0,9 s, två bildrutor efter titelns första; klick går igenom till titelns meny direkt, och i en flik i bakgrunden (inga bildrutor) försvinner den ändå efter 0,4 s (profiltestet klickade Fortsätt medan skärmen ännu låg över). Vid Fortsätt i ett annat område visar den bilden och raden utan linje. Bilden gjordes med kameran 10 m bakom Stortorget 251,8° på 2,6 m höjd, `setDusk(0.62)`, hjälten dold.

**Mätt** med `src/tests/ladda.mjs` mot deploy-katalogen serverad av `scripts/serve_dist.mjs` (Vercels huvuden ur `vercel.json`, nu med `has`/`missing`), Fast 4G (`MBIT=9 LATENCY=60`), Mac 1280 x 720. Ett återbesök efter 28 timmar: `AGE=100000` på servern skickar `no-cache` för varje fil vars `max-age` plus `stale-while-revalidate` har runnit ut, och `WARM=1` laddar två gånger.

| | Före | Efter |
|---|---|---|
| Återbesök efter 28 h, till titeln | 5,4, 5,4, 5,2 s (6,2 s med sidans klocka) | 1,9 s (1,86 s med sidans klocka) |
| Anrop till servern före titeln vid återbesöket | 331 till 405, alla svar 304 | ett: `index.html` (304); resten ur cachen |
| Kall cache, till titeln (sidans klocka) | 28,6 s, 29,1 MB | 29,9 s, 29,2 MB (bilden och tabellen) |

Mätt på en Mac som andra agenter belastade (load average 15 till 65): mätskriptets egen klocka halkade upp till 150 s efter sidans, så `ladda.mjs` skriver nu också `title_page_s` (när `#title` visades, sidans `performance.now()`), `asked_at_title` (vad som gick till servern) och `load_steps` (laddskärmens steg), `TITEL=1` slutar vid titeln, och `WARM=1` fyller cachen ostrypt (strypt tog det över 600 s på den belastade Macen). Efter-värdet 1,9 s är detsamma som ett återbesök inom timmen före ändringen: det som är kvar är spelets egen uppstart (avkodning, kompilering), inte nätet. Kall cache är oförändrad inom bruset. `serve_dist` talar HTTP/1.1 (sex anslutningar); Vercel talar HTTP/2, så de 400 frågorna kostar troligen mindre där än här, men de går bort helt nu.

Domare: skyddsnätet med testservern (5200) och produktionsbygget (`vite preview`, 5204, där `?v` faktiskt används): smoke 16 av 16 på båda utan 404, genomspelet 5 av 5 i en följd på produktionsbygget, kedjan till gårdens gryning 275 steg utan fel, profil 21 av 21 på båda (efter att laddskärmen släpper igenom klick direkt; före det föll den på att Fortsätt inte gick att klicka, och två gånger på att testserverns sida inte laddat inom 30 s när Macen var som mest belastad).

Bilder av laddskärmen (början, mitten, två bildrutor i övergången, titeln; Mac 1440 x 900 och iPad 1180 x 820 vid 2x, kall cache på Fast 4G): `blender/cache/laddskarm/`.

### Ett ljud får aldrig hålla laddningen (2026-12-01)

Sidan fastnade ibland vid "Stämmer ljuden" (`boot.js` `await soundLoad`). Återskapat med 32 laddningar, fyra sidor åt gången: 1 av 32 stod kvar, med noll avkodade ljud. Det som inte blev klart var `OfflineAudioContext.startRendering()` i `audio/engine.js` `_measurePannerLatency` (HRTF-pannerns fördröjning mäts innan något ljud hämtas), inte `decodeAudioData`. Nu: mätningen väntas på högst 1,5 s och det vanliga värdet 6,4 ms gäller tills den svarar; `fetchSfx` ger varje ljud 30 s för hämtningen och 10 s för avkodningen; `boot.js` ger hela steget 45 s. Det som inte svarar loggas som en varning (`audio: ... gave no answer in ... ms`) och listas i `window.__audioTimeouts`, ljudet räknas som saknat och ett senare `loadRest()` prövar igen. `audio/timeout.js` `withTimeout`. Efter lagningen: 0 av 48 laddningar fastnade.

### Skeppsholmen, Kastellholmen och överfarten före och efter Kastellholmens äventyr (2026-12-01)

`web/scripts/fart.mjs` med nya platser: `kastellet` (terrassen), `vraket` (västra kajen) och `dack` (överfarten med spelets egen kamera på däck). `GPUTID=0`, en körning per läge, headless Chrome på M3 Max, från en ren worktree. Före är `bf5d157` (steg 0), efter är `4df9101` (steg 5). CPU-tid per bildruta p50/p95 i ms, `serieMs` (CPU och GPU efter varandra), ritanrop p50.

| Plats | Före ostrypt | Efter ostrypt | Före 4x strypt | Efter 4x strypt | serieMs före, efter | Ritanrop före, efter |
|---|---|---|---|---|---|---|
| Gården | 3,8/5,0 | 4,5/5,3 | 12,5/16,4 | 15,2/19,3 | 5,3 till 5,5; 5,6 till 5,8 | 206; 210 |
| Kastellet | 3,8/6,0 | 4,3/6,6 | 9,9/19,1 | 11,2/18,4 | 4,8 till 5,0; 5,1 till 5,2 | 153; 164 |
| Vraket | 3,6/4,7 | 4,3/5,9 | 12,2/17,0 | 14,1/15,7 | 6,7 till 6,8; 7,1 | 289; 306 |
| Däck (överfarten) | 3,1/4,4 | 3,9/5,4 | 8,4/12,8 | 11,8/17,9 | 7,4 till 7,5; 8,2 till 8,4 | 173; 192 |
| Färjan (fäst kamera) | 3,7/4,3 | 4,4/5,1 | 10,9/12,2 | 13,8/15,7 | 6,3 till 6,4; 7,1 | 330; 367 |
| Bryggan | 3,4/4,2 | 4,4/5,6 | 10,4/11,8 | 11,4/12,9 | 4,7 till 5,1; 5,2 till 5,3 | 105; 110 |

Bildrutor över 33 ms, 4x strypt, av cirka 480: före 0 till 1 per plats, efter 0 till 3. Kostnaden är alltså 0,3 till 1,0 ms `serieMs` och 1 till 3,5 ms strypt CPU p50: Kastellholmens saker (sju anrop), äventyrens tolv personer på ön, och på däck hjältinnans egna steg och kameran som följer.

Färjans 37 extra anrop var äventyrens personer, som ingen sorterade bort medan färjan hade bildrutan; efter mätningen döljs sidouppdragens grupp under överfarten (`ferryflow.js`), och färjans anrop är 337 (p95 357), ostrypt CPU p50 4,2 ms, 4x strypt 12,3/13,9 ms, `serieMs` 6,8. **Resten av ommätningen efter den ändringen gäller inte:** Kims egen Chrome tog då över 100 % av en kärna och grafikkortet, och samma platser gav dubbla tider två körningar i rad. De rena efter-siffrorna ovan är därför från steg 5 före den ändringen.

## Granskning 2026-11-22 (gren `worktree-agent-a811575777f5e6124`)

Kim 2026-11-22: "refaktorera och kolla på performance". Sedan Farten har vattnet med planspegel, ingen dimma (kamerans bortre plan 4 km, tonade delar), sidouppdragen, berättelsen, färjan i trafik, gården, laddskärmen och färre dinosaurier kommit in. Tre andra agenter bygger samtidigt sidouppdrag 4 till 10 och förberäknad synlighet (PVS), så det här steget mäter och granskar och ändrar ingen spelkod. Allt i headless Chrome på Kims M3 Max; ingen iPad, ingen Safari.

**Hur det mättes.** Tabellen i Farten mättes på en annan maskinbelastning och med GPU:ns tidsfråga på; samma kod (`aa160f9`, prestanda ihopslagen) ger i dag andra tal (Stortorget 4x strypt 18,8 ms p50 i tabellen, 22,5 i dag). Därför kördes koden vid förra mätningen och master (`22852e5`) samma kväll om vartannat, var och en ensam på maskinen (`SLOT_EXCLUSIVE=1`, load 3 till 6), med samma skript och samma tillgångar (de tre filer som ändrats sedan, `city/manifest.json`, `regions/skeppsholmen/manifest.json` och `backdrop/backdrop.json`, i sin gamla form för den gamla koden). Domaren är skillnaden före mot nu i samma körning, inte tabellen. `fart.mjs` med `GPUTID=0` (från grenen `ocklusion-per-mesh`) och två nya platser: `samtal` (samtalet med Bashqim vid Munkbron) och `kaj` (kajscenen i Båten med telefonen, `berattelse=1`); båda på en andra sida med uppdragen på. Nya mätskript: `scripts/anrop.mjs` (vems ritanropen är, per pass), `scripts/lacka.mjs` (Gamla stan och Skeppsholmen fram och tillbaka, heap och en jämförelse av två heap-ögonblicksbilder), `scripts/cykler.mjs` (importerna). `fart.mjs` räknar nu också avkodat ljud (`audioMB`, de största buffertarna i `audioTop`).

**Bildtid, Mac 1280 x 720.** CPU per bildruta p50 / p95 / p99 i ms, ritanrop i scenen per bildruta i medel, CPU och GPU efter varandra (`serieMs`) i Macens och iPadens buffert (1180 x 820 vid 2x):

| | Före (`aa160f9`) | Nu (`22852e5`) | `serieMs` Mac, före mot nu | `serieMs` iPad, före mot nu |
|---|---|---|---|---|
| Stortorget | 5,0 / 6,0 / 7,9; 522 | 5,6 / 6,7 / 9,3; 582 | 10,8 mot 11,6 | 14,2 mot 14,7 |
| Västerlånggatan | 5,4 / 7,0 / 7,5; 559 | 6,5 / 8,3 / 9,5; 909 | 12,3 mot 13,2 | 14,9 mot 16,3 |
| Skeppsbron | 4,6 / 6,8 / 7,5; 247 | 4,3 / 6,3 / 7,4; 308 | 6,2 mot 6,7 | 10,6 mot 7,8 (spegeln av, se nedan) |
| Under färjan, 3 s efter områdesbytet | 3,2 / 4,7 / 13,7; 168 | 3,2 / 4,5 / 13,1; 171 | | |
| Gården | 4,2 / 4,9 / 5,2; 439 | 4,1 / 4,7 / 5,0; 439 | 8,4 mot 8,2 | 11,6 mot 10,6 |
| Samtalet vid Munkbron | (finns inte) | 4,6 / 5,9 / 7,0; 463 | 6,8 | 9,2 |
| Kajscenen i Båten | 4,3 / 5,9 / 6,9; 162 | 4,8 / 7,0 / 16,2; 207 | 5,3 mot 5,9 | 8,2 mot 7,6 |

**Med CPU:n strypt fyra gånger** (ersättningen för en iPad), p50 / p95 och bildrutor över 33 ms av dem som kom på 8 s:

| | Mac före | Mac nu | iPadens buffert före | iPadens buffert nu |
|---|---|---|---|---|
| Stortorget | 22,5 / 27,6; 33 av 315 | 26,0 / 33,2; 44 av 272 | 28,8 / 38,6; 54 av 247 | 27,7 / 33,3; 49 av 256 |
| Västerlånggatan | 27,7 / 35,2; 50 av 273 | 31,3 / 39,0; 70 av 243 | 32,6 / 40,8; 82 av 240 | 30,9 / 37,8; 74 av 249 |
| Skeppsbron | 17,0 / 26,3; 18 av 418 | 18,6 / 27,8; 29 av 383 | 21,3 / 35,2; 49 av 354 | 20,8 / 28,2; 31 av 376 |
| Under färjan, efter bytet | 8,7 / 13,5; 0 | 9,1 / 15,5; 0 | | |
| Gården | 17,3 / 21,0; 6 av 437 | 17,0 / 20,6; 6 av 443 | 18,2 / 25,9; 13 av 395 | 20,2 / 24,7; 14 av 380 |
| Samtalet | | 18,9 / 22,7; 16 av 398 | | 30,2 / 42,1; 66 av 249 |
| Kajscenen | 14,4 / 20,4; 2 av 464 | 18,9 / 29,5; 35 av 347 (längsta 160 ms) | 15,2 / 20,6; 1 av 463 | 20,6 / 28,9; 26 av 348 (längsta 97 ms) |

En körning per rad och läge; mellan två körningar av samma kod skiljer p50 strypt 1 till 3 ms (Farten), så skillnader under det är brus. I iPadens buffert strypt är skillnaden före mot nu inom bruset utom i kajscenen; samtalet har inget före.

**Minnet** (Mac; iPadens buffert inom parentes där den skiljer). JS-heapen efter tvingad skräpsamling, buffertarna, avkodat ljud, det sidan gett GPU:n, three:s geometrier:

| | Före | Nu |
|---|---|---|
| Gamla stan efter promenaden | heap 54,0 MB, buffertar 517, ljud 98,6, GPU 715 (845), 766 geometrier | heap 51,3, buffertar 461, ljud 98,6, GPU 690 (810), 1 101 geometrier |
| Skeppsholmen | heap 49,9, ljud 195,7, GPU 848 (998), 1 109 geometrier | heap 45,1, ljud 195,7, GPU 812 (949), 1 302 geometrier |
| Kajscenen, uppdragen på | heap 54,0, GPU 697 (836), 983 geometrier, 4 458 objekt | heap 55,4, GPU 757 (902), 1 511 geometrier, 5 874 objekt |

**Laddningen** (`ladda.mjs` mot produktionsbygget via `serve_dist.mjs`, `?hjalte=tjej` så att spelbart är när spelet går):

| | Förra mätningen (Laddningen) | Nu |
|---|---|---|
| Spelbart, kall cache, lokalt | 2,2 s till titeln | 2,3 s (2,2 i en andra körning) |
| Spelbart, kall cache, Fast 4G | 27,9 till 29,9 s | 28,3 s |
| Återbesök | 1,9 s | 2,0 s lokalt och på 4G; 0 MB över nätet |
| Nedladdat före spelbart, 4G | 29,2 MB | 29,4 MB, 406 filer (lokalt 34,4 MB: mer ljud hinner komma) |
| Alla delar inom 150 m | 14,9 s (4G 76,2 s) | 15,0 s (4G 76,8 s) |
| Deploy | | 421 MB, 1 950 filer; `main` 1,81 MB (484 kB gzip) |

Laddningen har inte blivit sämre: det nya före titeln är telefonen (120 kB) och laddskärmens bild (67 kB).

**Vad som kostar** (ritanropen per ägare ur `scripts/anrop.mjs`, en bildruta i taget under ett varv runt, före mot nu i samma kväll):

1. **Sidouppdragens personer ritas överallt.** `sido/npc.js:67` sätter `frustumCulled = false` och `castShadow = true` på varje mesh, och inget döljer dem på avstånd (mixern stannar bortom 60 m, kroppen ritas ändå). Det är 57 anrop i scenen, 57 i solens skugga och 28 i vattnets spegel varje bildruta var hon än är i Gamla stan: Stortorget 800 till 915 anrop med skuggorna, Skeppsbron 382 till 519, kajscenen 311 till 454. Det är Stortorgets hela försämring (CPU p50 +0,6 ms, strypt +3,5 ms). Prövat med `?sido=0`: Stortorget 816 anrop (före 800), Skeppsbron 389 (382), kajscenen 311 (311), Västerlånggatan 1 011 (907; delarnas anrop skiljer 50 till 90 mellan körningar av ocklusionens svar, se Ocklusion per mesh på grenen `ocklusion-per-mesh`).
2. **Bashqims stånd, bil och lådor är 294 meshar.** `sido/sets.js:40` gör en mesh per frukt och grönsak, `box()` en ny geometri per bräda, och `shadows()` låter alla kasta skugga. Från Västerlånggatan syns ståndet vid Munkbron: 294 anrop i scenen och 294 i skuggan, Västerlånggatan 907 till 1 663 anrop med skuggorna. Det är Västerlånggatans försämring (CPU p50 +1,1 ms, strypt +3,6 ms, bildrutor över 33 ms 50 till 70).
3. **Skeppsbron tappade vattnets spegel.** Planspegeln ritas bara när scenen har under 250 anrop (`water.js` `PLAN_CALLS`). Personerna lyfte Skeppsbron från 247 till 308, och spegeln slogs av: med den av blir bildtiden i iPadens buffert densamma (7,8 ms), före kostade den 3,2 ms. Den lägre bildtiden där är alltså en sämre bild, inte en vinst. Rättas av punkt 1.
4. **Under färjan** ingen skillnad på samma ställe i överfarten. Den första körningen mätte 8 s efter avgång och fick 42 till 112 anrop och CPU p50 2,5 till 3,9 ms (strypt 5,9 till 10,5), men sedan tidtabellen väntar färjan vid kajen innan den lägger ut (överfarten 46,5 till 49,5 s), så fönstret hamnade före områdesbytet med Gamla stan kvar (delarna 124 anrop, personerna 114 med skuggan; `anrop.mjs VY=farja`), medan den gamla koden redan bytt. 3 s efter bytet: 168 mot 171 anrop, 3,2 mot 3,2 ms. `fart.mjs` väntar nu på bytet (`ferry.state().swapped`).
5. **Kajscenen** 162 till 207 anrop (personerna, punkt 1), men strypt 14,4 till 18,9 ms p50 och bildrutor över 33 ms 2 till 35: svansen är ny. Programmen 123 till 131, och den längsta bildrutan 83 till 166 ms strypt (33 ms ostrypt, där före höll 16,7). Troligen telefonen (`story.js`, `assets/story/props.glb`) och dess skärm, som kompileras och laddas upp när den tas fram efter 4,5 s mitt i scenen i stället för bland uppvärmningarna i `boot.js`; inte isärtaget med en profil. `update()` p50 2,5 till 3,4 ms strypt: telefonens IK och skärm. Den första mätningen av kajen (1 278 anrop) gjordes på samma sida efter samtalet och var en följd av att samtalet stod öppet när Båten hoppades till, inte ett sätt spelet spelas; `fart.mjs` mäter nu samtalet och kajen på var sin sida.
6. **Samtalet** kostar som gatan runt det på Macen (4,6 ms, 463 anrop i scenen). Vid Munkbron står ståndet för 107 av scenens anrop och 286 i skuggan, personerna för 114 (`anrop.mjs`, ett varv 6 m framför Bashqim). Strypt i iPadens buffert 30,2 ms p50 mot 18,9 på Macen, en körning var; troligen ståndet och skuggan (punkt 2), inte samtalet självt, men det är inte isärtaget.
7. **Minnet.** 335 fler geometrier i Gamla stan och 528 fler i kajscenen: sidouppdragens rekvisita (`sido/props.js`) och stånd (punkt 2), objekten 4 271 till 5 157. Med uppdragen på 60 MB mer GPU-minne (697 till 757, iPadens buffert 836 till 902), varav telefonen och sidouppdragen; inte uppdelat. Utan uppdragen är GPU-minnet lägre än före (buffertarna 161 till 125 MB i Gamla stan; inte utrett varför). Ljudet är oförändrat men det största enskilda: 98,6 MB avkodat i Gamla stan (319 buffertar, `amb_day_1` störst med 14,6 MB) och 195,7 MB på Skeppsholmen, där Skeppsholmens stråkar (`strakar/sarabande.m4a`, 244 s stereo) ensamma är 89,5 MB som `AudioBuffer`. Skymningens `holberg_air` (5,0 MB AAC) blir av samma skäl ungefär 110 MB (uppskattat ur filstorleken), och båda finns medan de tonar över.
8. **Laddningen**: oförändrad, se tabellen.

**Läckan vid områdesbyte.** `scripts/lacka.mjs` med fem varv Gamla stan, Skeppsholmen, Gamla stan (direkta byten med `__game.enterRegion`, ingen överfart): efter andra varvet står geometrierna still på 854, texturerna på 317, programmen på 134, objekten på cirka 5 880, GPU-buffertarna på 97,8 MB. JS-heapen 71,0, 71,1, 71,4, 72,1, 71,9 MB: 0,2 MB per varv, och jämförelsen av ögonblicksbilderna efter varv 1 och 5 säger att det mesta är V8:s kompilerade kod (`code`, 700 kB) och arrayer (400 kB), inga three-objekt, inga områden (`Crowd`, `Director`, `Doors`, `Dusk` lika många). Det som byts med områdena släpps alltså. Färjeagentens 0,7 MB per tur kommer med överfarten, inte med bytet; kvar att pröva (`farja_tur.mjs` med ögonblicksbilder): händelseloggen (`state.js:36`, tak 4 000 poster, fylls över de första turerna och planar sedan ut), `G.boarded` (`ferryflow.js:71`, håller förra områdets folk tills nästa överfart) och `W.harbour.o` (kajscenens sällskap och båt). Under själva överfarten håller `occlusion.js` (`per`) de gamla delarnas rötter med geometri, eftersom `hide()` slutar tidigt när `A.level` saknas (rad 117): toppminnet är gamla och nya området samtidigt, en engångskostnad som betyder något på en iPad.

**Felet `isReady` ur `compileAsync`.** `city.js:792` kompilerar en ny del med `renderer.compileAsync(root, ...)`. Rivs området medan det pågår (överfarten), kör `CityLevel.dispose()` (`city.js:967`) `_dispose(t)` också på delar som laddas och tar bort deras material. three 0.172 (`WebGLRenderer.js:1047`) kollar sedan varje material med `properties.get(material).currentProgram.isReady()` i en `setTimeout`; för ett borttaget material ger `properties.get` ett nytt tomt objekt, `currentProgram` är `undefined` och anropet kastar. Det kastas i en timer, så `.catch(() => {})` på promisen fångar det inte: ett sidfel, och promisen blir aldrig klar (ingen läcka, ingen håller den). Minsta rättning: `t.compiling = true` runt `await compileAsync` och i `dispose()` hoppa över `_dispose(t)` för en del som kompileras; raden efter `await` (`if (t.state !== 'loading') { this._dispose(t); return; }`) river den när kompileringen är klar.

**Koden** (granskad fil för fil, `scripts/cykler.mjs` som domare för importerna):
- Lagren håller: inget i `game/` importerar uppåt, inget utanför `game/` importerar från `game/`, ingen fil är oimporterad. En cykel: `sido/index.js` läser uppdragen med `import.meta.glob(..., { eager: true })` (rad 37) och varje uppdrag importerar `talkTo` och `playGame` tillbaka ur `../index.js` (till exempel `quests/bashqim.js:7`). Det fungerar för att de är lyfta funktionsdeklarationer; en `const` eller en klass där gör det till ett fel vid start.
- Filer över 800 rader och vad som naturligt bryts ut: `director.js` 1 195 (händelserna, rad 699 till 1 059), `people.js` 1 169 (`class Person`, 663 till 1 169), `city.js` 1 068 (`CityNav`, 125 till 477), `breakin.js` 1 014 (`BreakFx`, 345 till 553), `ferry.js` 947 (modellen, bryggan, grinden och skylten, 80 till 396), `level.js` 859 (materialen och taken, 39 till 433, som `city.js` också använder), `story.js` 845 (telefonens skärm och ljud, 116 till 220; posen och IK, 565 till 707). `audio/engine.js` 884 är en klass och kan stå.
- Dubbletter: vattnet är en yta (`ferry.js` och `harbour.js` använder `getWater()`; kajens band är ljus, inte vatten). Kameran styrs från sex ställen utan gemensam blandning eller återställning: `camera/re4.js`, `minigames/base.js:71`, `sido/talk.js:224`, `harbour.js:356`, `story.js:804` (ändrar också `near`) och `ferry.js:905`; ordningen avgörs av anropsordningen i `update.js`. Minispelen bygger egen mark men ingen egen loop, vilket är rimligt. Hjälpfunktionerna saknas i `util.js` och finns i kopior: `lerp` sex gånger, `smoothstep` fyra, `smootherstep` två, `clamp` två, `damp` och vinkelns `wrap` en gång till i `minigames/kit.js`, `DEG` elva.
- Död kod: `util.js` `fwdX`, `fwdZ`; `breakin.js` `wideFieldStats`; `sido/props.js` `PROP_NAMES`; `terrain.js` `terrainData`; omexporterna `sido/index.js:509` och `sido/talk.js:260`. `hero_girl.glb` och `hero_boy.glb` (de vuxna, 2,3 MB) laddas inte men deployas. Kommentarer som säger `main.js` om det som nu ligger i `game/`: `harbour.js:15`, `farm.js:13`, `city.js:957`. `?stad=prov` lever och drar `assets/level/` (89 MB) i varje deploy; det är Kims val.
- Varje bildruta: `story.js` ritar telefonens canvas bara när skärmen ändras, bra. `render.js` `sweep(scene)` (1,2 % i Fartens profil) och DOM-skrivningarna i `update.js` (vinjetten, hälsan, tangenterna; rad 147, 285 till 290) görs varje bildruta oavsett om något ändrats. Små allokeringar i heta vägar: `W.dinos.concat(A.crowd.bodies())` två gånger per bildruta (`update.js:186`, `195`), ett nytt `ctx` med closure för dinosaurierna, `people.js` `filter` och `sort`, `director.js` två `queue.filter`, `harbour.js:381` en `clone()`, `hero.js:317` tre nya `Quaternion` när hon siktar. Skräpsamlingen var 0,3 till 0,4 % av tiden i Farten, så de är inte värda en egen åtgärd.
- `occlusion.js` `hide()` gör en `new Set()` och en lista av alla delar varje bildruta och går igenom de dolda delarnas meshar bara för att räkna `skipped` åt vattnet (rad 113 till 156). Det tillhör PVS-arbetet.

**Planen: de tio åtgärder som ger mest per timme.** Vinsten är mätt där det står mätt (skillnaden före mot nu, eller anropen per ägare), annars uppskattad. Krock betyder att åtgärden rör filer som agenterna för sidouppdrag 4 till 10 (`web/src/sido/`, `web/src/minigames/`) eller PVS (`occlusion.js`, `game/render.js`, synligheten i `city.js`) arbetar i, och att den väntar tills de är ihopslagna eller görs av dem.

Prestanda:

| # | Åtgärd | Vinst | Tid | Risk | Filer | Krock |
|---|---|---|---|---|---|---|
| 1 | Sidouppdragens personer: dölj bortom 75 m (som folkets `VISIBLE_FAR`) och utanför bild med en egen sfär runt personen i stället för `frustumCulled = false`; skugga bara inom 30 m | 114 till 142 anrop per bildruta överallt i Gamla stan (mätt); CPU p50 cirka 0,6 ms på Macen och 3,5 ms strypt vid Stortorget (mätt som hela skillnaden före mot nu där); Skeppsbron får tillbaka spegeln | 1 h | låg | `sido/npc.js` | sido: väntar |
| 2 | Bashqims stånd: frukterna som en `InstancedMesh` per sort och låda, bräderna ihopslagna per material, skugga bara från bord, tak och bil | 294 till cirka 15 meshar: cirka 570 anrop vid Västerlånggatan och Munkbron (mätt), CPU p50 cirka 1 ms på Macen och 3,5 ms strypt på Västerlånggatan (mätt skillnad) | 1 h | låg (lådspelet bär en låda: varje låda förblir en grupp) | `sido/sets.js`, `minigames/lador.js` | sido: väntar |
| 3 | Telefonen och sidouppdragens material i uppvärmningen före titeln (`boot.js`, som fyrarna och skumpilarna: `compileAsync` på `assets/story/props.glb` med skärmens textur och på en person med rekvisita) | kajscenens längsta bildruta 166 ms strypt och 33 ms ostrypt ner mot före (83 och 16,7 ms), programmen som i dag troligen kompileras mitt i scenen; bildrutor över 33 ms strypt 35 av 347 mot 2 före (uppskattat: det mesta av svansen) | 30 min | låg | `game/boot.js`, `story.js` | ingen (läser bara sidouppdragens material) |
| 4 | Skeppsholmens stråkar strömmade: `<audio>` och `MediaElementAudioSourceNode` för de långa styckena i stället för en avkodad `AudioBuffer` | 89,5 MB (mätt, Sarabande), cirka 110 MB i skymningen och upp till cirka 200 MB under övertoningen (uppskattat) | 2 h | medel: slingans skarv blir inte sampelexakt (`strings.py` gör `_skarv`-filer för det); prövas med öra | `audio/music.js`, `regionmusic.js` | ingen |
| 5 | Kulissen syns inte från gatorna men ritas: 110 anrop vid Stortorget och 127 på Västerlånggatan (före och nu lika, `anrop.mjs`); dölj kulissens meshar bakom husen (ocklusion per mesh på grenen `ocklusion-per-mesh` frågar redan kulissen) eller i PVS | cirka 110 anrop på gatorna (mätt), CPU uppskattat 0,2 ms på Macen och 0,5 ms strypt (Västerlånggatans 756 nya anrop kostade 1,1 och 3,6 ms) | 1 h | låg | `occlusion.js`, `backdrop.js` | PVS: görs där |
| 6 | `compileAsync` när området rivs (ovan) | sidfelet bort, en gång av fyra turer (färjeagenten) | 15 min | låg | `city.js` | samordnas med PVS (samma fil, inte samma del) |
| 7 | Förra området helt släppt vid bytet: `occlusion.js` släpper `per` i `dropRegion` (i dag håller `hide()` de gamla delarnas rötter med geometri tills nya området ritas), `G.boarded = null` efter landstigningen; mät först med en ögonblicksbild mitt i överfarten | toppminnet under överfarten: upp till de gamla delarnas geometri på CPU:n (Farten: cirka 280 MB buffertar i Gamla stan), uppskattat, inte mätt | 1 h | låg | `occlusion.js`, `game/area.js`, `game/ferryflow.js` | PVS: `occlusion.js` görs där; resten direkt |

Refaktorering:

| # | Åtgärd | Vinst | Tid | Risk | Filer | Krock |
|---|---|---|---|---|---|---|
| 8 | Cykeln i sido: `talkTo` och `playGame` till en egen `sido/steps.js`; `cykler.mjs` i skyddsnätet (gjort i den här grenen, exit 1 tills cykeln är borta) | en startordning som inte beror på lyfta funktioner; cykelskriptet grönt | 30 min | låg | `sido/index.js`, `sido/quests/*.js` | sido: väntar (varje nytt uppdrag importerar samma två) |
| 9 | `lerp`, `clamp`, `smoothstep`, `smootherstep` och `DEG` i `util.js` och kopiorna bort; död kod bort (exporterna ovan, de vuxna hjältarna ur `deploy.sh`, kommentarerna om `main.js`) | cirka 60 rader, 2,3 MB mindre deploy | 1 h | låg | `util.js`, `director.js`, `beacon_parts.js`, `harbour.js`, `dusk.js`, `story.js`, `camera/re4.js`, `camera/common.js`, `beacon_kinds.js`, `breakin.js`, `terrain.js`, `deploy.sh` | direkt utom `minigames/kit.js` och `sido/` |
| 10 | Bryt ut det som naturligt hör ihop i de stora filerna: `Person` till `person.js`, regissörens händelser till `director_events.js`, färjans modell till `ferry_model.js`, nivåns material till `level_materials.js`, telefonen till `story_phone.js` | cirka 1 700 rader i egna filer, inga ms; `cykler.mjs` och skyddsnätet som domare | 1 h per fil | låg | filerna ovan | direkt; inte `city.js` `CityNav` (PVS) |

**Inte bland de tio.** En gemensam kamerabild för samtal, telefon, kaj, minispel och färja (cirka 80 rader mindre och inga egna `fov`- och `near`-knep; medel risk; väntar på sido och minispelen). `sweep` och DOM-skrivningarna bara vid ändring (cirka 1 % av bildrutan). `occlusion.js` `hide()` utan allokeringar (PVS). Utbrytningen av `CityNav` (PVS).

**Kan göras direkt** (inga filer som sidouppdragen eller PVS rör): 3 (telefonen i uppvärmningen), 4 (stråkarna strömmade), 9 utom `minigames/kit.js` och `sido/`, 10 utom `CityNav`, och `G.boarded` i 7. **Väntar på sidouppdragen**, eller ges till agenterna som bygger 4 till 10 eftersom de redan är i filerna: 1 och 2 (tillsammans cirka 700 anrop vid Västerlånggatan och spegeln tillbaka vid Skeppsbron, den största vinsten av alla), 8. **Väntar på PVS:** 5, `occlusion.js` i 7, och 6 samordnas (samma fil, `city.js`, en annan del av den).

**Åtgärd 1, 2 och 6 gjorda (grenen `fart-ratt`, ihopslagen 2026-11-30), och ståndet på avstånd.** 1: sidouppdragens personer ritas med skugga inom 30 m från kameran, utan skugga ut till 75 m när en sfär runt dem är i bild, längre bort inte alls (`sido/npc.js` `cull`; under ett samtal eller minispel alla). 2: ståndet, bilen och lådorna en mesh per material (`sido/sets.js` `merged`; varje låda är kvar som egen grupp för lådspelet). 6: en del som kompileras när området rivs tas bort först när kompileringen är klar (`city.js`). Och 2026-11-30: uppdragens saker i gatan (ståndet och bilen, stolarna, fisket, Järnpojkens) ritas bara inom 120 m från kameran (`sido/index.js` `_cullSets`, i ett eget omslag så att uppdragens och minispelens egen `visible` får vara), eftersom bakningen bara gäller delarna och ståndet annars ritades med sina skuggor från Västerlånggatan 200 m bort. Mätt före (master med granskningen, utan `fart-ratt`) och efter, samma kväll om vartannat, ensam på maskinen. Ritanropen per bildruta (`scripts/anrop.mjs`, scen, skugga och spegel tillsammans):

| | Före | Efter `fart-ratt` | Efter också ståndet på avstånd |
|---|---|---|---|
| Stortorget | 585, varav personerna 204 | 392, personerna 12 | 392 |
| Västerlånggatan | 1 232, varav ståndet 615 och personerna 204 | 526, ståndet 111 | 455, ståndet 0 |
| Skeppsbron | 636, varav personerna 255 (spegeln med) | 381, personerna 0 | 381 |
| Framför Bashqim (Munkbron) | 768, varav ståndet 424 och personerna 204 | 244, ståndet 91, personerna 14 | 244 |
| Kajscenen | 479, varav personerna 255 | 245 | 245 |

Bildtiden (`fart.mjs`, `GPUTID=0`, två varv; CPU p50 / p95 i ms, bildrutor över 33 ms, `serieMs`), före mot efter `fart-ratt`:

| | Ostrypt före | Ostrypt efter | 4x strypt före | 4x strypt efter |
|---|---|---|---|---|
| Stortorget | 5,5 till 5,7 / 6,4 till 6,5; 9,0 till 9,8 ms | 4,8 till 4,9 / 5,4 till 5,7; 8,0 till 8,2 | 22,4 till 24,6 / 26,1 till 30,2; 29 till 40 över 33 ms | 19,4 till 19,8 / 22,0 till 24,7; 22 till 25 |
| Västerlånggatan | 6,6 till 6,8 / 7,8 till 8,6; 10,0 till 10,4 | 5,4 till 5,7 / 6,6 till 7,1; 8,5 till 8,8 | 26,7 till 31,5 / 36,0 till 38,5; 53 till 69 | 24,4 till 24,9 / 29,1 till 33,8; 44 till 50 |
| Skeppsbron | 5,3 till 5,7 / 7,9 till 8,2; 6,9 till 7,2 | 4,8 / 7,4 till 7,6; 6,0 till 6,2 | 17,3 till 20,7 / 26,3 till 30,5; 21 till 35 | 15,5 till 17,1 / 24,7 till 27,7; 12 till 25 |
| Samtalet med Bashqim | 5,4 till 5,9 / 6,6 till 6,7; 7,1 till 7,6 | 5,0 till 5,2 / 6,4 till 6,5; 6,5 till 6,7 | 20,6 till 21,7 / 26,8 till 27,2; 28 | 17,0 till 17,7 / 19,9 till 22,5; 6 till 12 |
| Kajscenen | 5,5 till 5,7 / 7,2 till 7,6; 5,8 till 6,3 | 4,9 till 5,0 / 6,9 till 7,2; 5,0 till 5,2 | 19,5 till 20,2 / 26,6 till 28,0; 28 till 30 | 15,3 till 16,6 / 21,6 till 25,3; 19 till 21 |

Geometrierna efter promenaden i Gamla stan 1 013 till 826, GPU-minnet före titeln 428 till 395 MB. Kvar: kajscenens längsta bildruta (p99 strypt 44 till 47 ms, telefonen, åtgärd 3) och guldtrianglarna, tio givare med fyra meshar var som ritas utan frustumtest var hon än är (40 anrop, `sido/marker.js`; gjort 2026-12-14, "Sidouppdragens trianglar utanför bild"); ingen av dem rör personerna eller ståndet.

## Borttaget 2026-11-22

- `?kamera=fri` (fria omloppskameran) och `?kamera=gammal` som spelläge. Den gamla kameran finns kvar för pilotposen.
- De nio gamla uppdragen (`MISSIONS_NIO`) och det som bara de använde: stegtyperna `kill`, `hide` och `board`, helikopterns rotor, flockledarens patrull, de nios platser, fyrarna staty och telefon, `tests/uppdrag.mjs`. `tests/uppdrag.html` kör de fem. De finns i git före 2026-11-22.
- Fem kopior av punkt-i-polygon (`util.js` `pointInRing`, `pointInRings`, `pointInFlat`). `breakin.js` har kvar sin egen, som lägger 1e-12 i nämnaren.

## Var det som stod i main.js ligger nu

| Funktion | Fil |
|---|---|
| `boot`, `bootDrama`, `buildStar` (round.js), `warmHeroFade` | `game/boot.js` |
| `enterRegion`, `dropRegion`, `regionDrama`, `attachLevel`, `applyVariantLight`, `applyBackdrop`, `loadSigns`, `writeCredits`, `heroWeapons` | `game/area.js` |
| `crossTo`, `boardFromBoat`, `placeFerry`, `updateFerry`, `skeppsholmenOpen` | `game/ferryflow.js` |
| `start`, `startAway`, `resetRound`, `retry`, `again`, `showTitle`, `placeStar`, `damageHero`, `arriveAshore`, `endByBoat`, `missionFailed` | `game/round.js` |
| `spawnDino`, `removeDino`, `activateZones`, `updateFields` | `game/animals.js` |
| `shoot`, `shootFoam`, `foamHit`, `findTarget`, `safeMuzzle`, `updateLaser` | `game/combat.js` |
| `update`, `frame`, `botSteer`, `worldSounds`, `facadePoint` | `game/update.js` |
| `render`, `waterFrame`, `resize` | `game/render.js` |
| `updateCamera`, `dinosNearLens` | `game/camera/index.js` |
| `updateCameraRE4`, `re4Controls`, `re4Reset`, `startQuickTurn` | `game/camera/re4.js` |
| `boomLimit`, `cutSkip`, `cameraTail`, `indoorLight`, `heroFade`, `houseCell`, `inView` | `game/camera/common.js` |
| `buildCamProxy`, `checkCamProxy`, `camPush`, `camClearance` | `game/camera/proxy.js` |
| `setPaused`, `currentInput`, `toggleFacade`, `nextMusic`, `setAcoustics` | `game/input.js` |
| `log`, `setGoalLine`, `toast`, `lockPointer` | `game/state.js` |
| `window.__game`, `window.__dbg` | `game/hooks.js` |

Uppdragen: `missions.js` är motorn (`Missions`), `gamla_missions.js` Gamla stans fem och deras platser, `farm_missions.js` gårdens sju. Sidouppdragen: `sido/index.js` (hanteraren `A.side`, byggd i `area.js` `regionDrama`; när den äger bildrutan, ett samtal eller ett minispel, tar `update.js` en egen väg, och medan ett sidouppdrag pågår hålls dinosaurierna borta och kvällens uppdrag står still), se `docs/sidouppdrag.md`. Fyrarna: `beacons.js` (klassen och uppdragens ljud), `beacon_kinds.js` (sorterna), `beacon_parts.js` (material, geometri, partiklar).

## Domare mot fryst kod (2026-12-10)

Tre fel under 2026-12-09 kom ur hur domarna kördes, inte ur spelet: en agent sparade källfiler medan dess egen domare gick (testservern laddar om sidan, körningen kraschar eller dömer halv kod), varje agent körde sin egen baslinje av `main`, och en domare antog att färjan låg vid kajen.

```
cd web
scripts/domare.sh cykel_pek env PEK=1 node scripts/cykel_spel.mjs
EGEN=1 scripts/domare.sh skyddsnat node scripts/skyddsnat.mjs --url {URL}
OM=1 SLOT_EXCLUSIVE=1 scripts/domare.sh kollision node scripts/kollision.mjs   # en körning till, sparas bredvid
```

- Skriptet startar en egen testserver på ledig port och ger adressen som `URL` och `{URL}`.
- Det vägrar köra om något spårat under `web/` är ändrat, och kastar resultatet om koden ändrats när domaren är klar.
- Resultatet sparas i huvudkatalogens `blender/cache/domare/<träd>/<namn>.<n>.log`, där trädet är hashen av `web/` i HEAD. En commit som bara rör dokument behåller resultaten, och en baslinje på `main` delas av alla worktrees: samma anrop skriver ut den sparade körningen i stället för att köra om.
- En brusig domare körs flera gånger med `OM=1`; alla körningar ligger kvar bredvid varandra.
- Arbetsordning: en agent kör de domare som rör ändringen, hela kedjan körs på det ihopslagna.

### En testserver kunde ge sidan två kopior av three.js medan cachen delades (2026-12-22, gren `spegel`)

Hörnkamerans utredning mätte att samma kod är cirka 0,75 ms långsammare i CPU p50 ur ett worktrees testserver än ur huvudkatalogens. Det här är vad sidan faktiskt hämtar (listor och räkningar, ingen tid; `blender/cache/skyltar_verktyg/server_moduler.mjs` och `server_kopior.mjs` i grenens worktree).

- **Gissningen att three.js inte paketeras i förväg ur ett worktree stämmer inte.** Båda servrarna gav 114 moduler ur `src/` och 17 filer ur `node_modules/.vite/deps`, 1,6 MB, och den stora biten med three.js (`chunk-4NAQ2R6Y.js`, 1 233 857 byte) var byte för byte lika.
- **Sidan med felet hämtar den biten under två adresser**, en med `?v=` (från `three.js` och tre tillägg) och en utan (från de mellanliggande bitarna, bland dem GLTF-laddarens): 19 adresser för 17 filer. Webbläsaren laddar en modul en gång per adress, så sidan håller två kopior av varje klass i three.js.
- **Mätt i sidan:** 807 av scenens 1 919 nät är av sidans egen `THREE.Mesh` och 0 av 72 skinnade av dess `SkinnedMesh`. Resten är skapade av den andra kopian (allt som GLTF-laddaren läser: stadens delar och figurerna). Utan felet 1 919 av 1 919 och 72 av 72.
- **Orsaken är att cachen delades, inte länken i sig** (rättat samma dag; först stod länken som orsak). En server läser listan över förpaketerade bitar ur cachen när den startar. Startar sedan en server ur en annan utcheckning på samma cache, kastar vite cachen (serverns rot ingår i cachens nyckel: "Re-optimizing dependencies because vite config has changed") och bygger den på nytt, med andra namn på bitarna. En server som redan gick men ännu inte läst filerna ger sedan de nya filerna med sin gamla lista. Ingångsfilerna (`three.js`, tilläggen) behåller sin versionsfråga, men importerna mellan bitarna förlorar den: uppslaget i listan missar, och modulen får då ett id utan `?v=` som dess egna importer inte kan ärva (läst i vite 6.4.5: resolve-stegets gren för relativa importer slår upp filen med `optimizedDepInfoFromFile`, och `normalizeUrl` i importanalysen ger modulen det upplösta id:t).
- **Prövat ur grenens worktree, en sidladdning per rad:**

| Cache | Läge | Kopior |
|---|---|---|
| repots konfiguration (`web/.vite-test/`) | första start | 1 (1 919 av 1 919, 72 av 72) |
| repots konfiguration | andra start, cachen läst från disk | 1 |
| egen cache bakom en länk utanför serverns rot | första och andra start | 1 |
| egen cache bakom länken `web/node_modules`, med eget namn | första och andra start | 1 |
| samma cache, och en server ur huvudkatalogen bygger om den efter att den väntande servern fått en fråga om `/` | första sidan därefter | 1 (vite omvandlar hela sidan i förväg vid första frågan och läser sedan inte filerna igen) |
| samma cache, och en server ur huvudkatalogen bygger om den innan den väntande servern fått någon fråga | första sidan därefter | 2 (807 av 1 919, 0 av 72, 19 adresser för 17 filer) |

- **Vilken server som drabbades berodde på ordningen**, inte på worktree eller huvudkatalog: den som gick när en annan utchecknings server startade. Huvudkatalogens server drabbas på samma sätt. I den första räkningen startades worktreets server sekunder före huvudkatalogens, därför var det worktreets sida som hade två kopior.
- **Följden för tiden, mätt 2026-12-22 på nätström** (Stortorget mot 252 grader, samma kod, fyra körningar per sida om vartannat, kopiorna räknade i varje körnings sida: 807 av 1 919 nät vid start mot 1 919 av 1 919): med hela folket är två kopior 0,6 ms långsammare i CPU p50 strypt fyra gånger (19,3 mot 18,7; körningarna 19,3, 19,7, 19,3, 18,8 mot 18,7, 18,4, 18,7, 19,3), med spelets eget folk 0,0 (14,9 mot 14,9). `serieMs` skiljer inte (6,9 mot 6,85 och 7,7 mot 7,7). Det går ihop med de 0,75 ms om den mätningen hade hela folket, men fyra körningar per sida säkrar det inte.
- **Vad det betyder för jämförelser:** en tidigare jämförelse mellan två servrar som delade cachen kan bära felet åt endera hållet. Två sidor ur samma server bär det inte.
- **Rättningen i `main` `64905e6`** (en cache per utcheckning, `web/.vite-test/`) tar bort delningen: ingen annan utchecknings server rör cachen. De två ändringar som prövades först (en egen cachekatalog, `resolve: { preserveSymlinks: true }`) gav en kopia av samma skäl, servern byggde en cache som ingen annan sedan rörde, inte för att länken löstes upp.
- **Gissning:** samma ombyggnad tar bort filerna under en server som går, och en modul som servern inte hunnit läsa saknas då. Det kan vara sidnavigeringarna och sidfelen som ibland fällt en domare mitt i körningen. Inte visat.
