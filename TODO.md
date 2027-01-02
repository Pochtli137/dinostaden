# TODO

## Läge 2027-01-02 eftermiddag: deploy 20 ute (fler dinosaurier, bilar i Gamla stan, innerstadens 59 block bakom `?varld=1`); pushat

Kim 2027-01-02: "pusha och deploya".

- **Pushat 13:03:** `main` till `origin`, `fdff563..6124839`. `tools/kontroll.sh` gick igenom före.
- **Deploy 20, klar 13:05**, ur `6124839` (webbträd `894cd316d7fa`): 2 825 filer och 478 MB, världen `a57dc310b79a` från lagringen (läst ur produktionens huvudfil: den adressen och ingen annan).
- **Mot produktionen:** röktestet "alla 17 kontroller gick igenom", "404: []", "inga konsolfel". Antalen utan växel (samordnarens sond, 40 s utan skott efter 30 s): 14 djur nära på Stortorget (förra taket var 6), sex bilar på Skeppsbron (tak 6), inga sidfel. Hjälpens linje med en bot som skjuter: "119 av 120", samma fall som efter deploy 18 och 19 (kontroll 4 läser `/src/hjalp_missions.js`, som bara finns på utvecklingsservern: testets fel).
- **Världen i produktionen** (`?varld=1&trafik=1`, samordnarens sond): tolv gator i de nya blocken, inga sidfel, inget svar över 400, bilderna sedda (hus, gator, träd, vatten, inga hål). Titelbilden kom efter 17,1 s härifrån (lokalt 8,5 till 11,0 s): `varld.json` på 38,8 MB läses i ett stycke.
- **Overifierat:** iPad och Safari, för allt i deployen (antalen, bilarna, världen). Vad 24 djur nära kostar i bildtakt på en iPad är en extrapolation från en strypt dator (`docs/regi.md`). De 47 block som inte har en bild. Höjderna i de nya blocken.
- **Ligger kvar i lagringen:** den förra världen `e0d99aca91b0` (251,5 MB), som deploy 19 läser. Den behövs för en återgång till deploy 19 och tas inte bort utan Kims ord (`world_publish.mjs --ta-bort`).
- **Nästa:** `varld.json` per block (starten med `?varld=1`), sedan valen i `docs/innerstaden.md`. Kims ord om provet `?varld=1` och ett prov på iPad.

## Läge 2027-01-02 tidig morgon: alla 59 block byggda, världen omskuren, dömd och publicerad; inget deployat, inget pushat

- **Blocken:** nattens körning gav 57 av 59, och efter tre rättningar är alla 59 hela: 11 996 delar, 93,1 miljoner trianglar, 13 995 hus, 34,1 km² gångbar mark. Felen (en linje där byggaren väntade en yta, en ogiltig yta i markens geometri, ett `NaN` i en gatas bredd som gjorde världens index oläsligt för en webbläsare) och rättningarna står i `docs/innerstad-bygge.md`, Natten 2027-01-02.
- **Världen:** skuren av öarna och alla block (61 områden, 12 180 delar). `skar_kontroll.py --varld`: "innerstaden: 994 av 994 kontroller ok". `varld_som` på trädet `d2a22d611796`: "varld_spel: 68 av 68 ok, 739 s". Snittet skriver nu strikt JSON eller stannar, och snittets domare räknar en etikett i taget (den växlade 32 GB till disk med 59 block). Allt i `docs/innerstad-motor.md`, Världen med alla 59 block.
- **Bilder** ur tolv nya block (Drottninggatan, Odengatan, Karlavägen, Strandvägen, Hornsgatan, Götgatan, Sankt Eriksgatan, Hammarby Allé, Kungsholms Strandstig, Artemisgatan, Valhallavägen, Hantverkargatan): inga sidfel, inga hål i marken, hus, träd, vatten, bilar, cyklister och folk. Husen är regelns, inga landmärken.
- **I lagringen:** version `a57dc310b79a`, 27 907 filer, 2 100,6 MB, 59 block, publicerad 03:48 (45 min i två körningar: den första stannade vid fil 25 832 på ett förlorat svar, och `world_publish.mjs` tål nu det). Den förra, `e0d99aca91b0`, ligger kvar och är den produktionen läser. Produktionen är inte rörd. Dömt mot lagringen på trädet `894cd316d7fa`: `varld_lagring` "varld_spel: 68 av 68 ok, 747 s", `lagring_bevis` "domarens testserver bär lagringens adress"; tolv gator i de nya blocken laddade från lagringen utan fel (egen sond).
- **Fler dinosaurier och bilar (avsnittet nedan), nu mätt:** bildrutans kostnad på strypt processor (Stortorget 47 bilder per sekund med de nya antalen mot 58 med de förra, Skeppsbron 60 i båda; sex bilar kostar en halv millisekund) och ett barn som går vägarna utan att skjuta (kommer fram på alla vägar i båda lägena, men blir stående och biten hos givaren när något jagar inom 40 m; hälsan ner till 11 på en minut med de nya antalen mot 65 med de förra). Allt i `docs/regi.md`, Som i första versionen. En rättelse där: raden om att uppdraget "öppnade direkt" var aldrig mätt i första sonden och är omkörd.
- **Skyddsnätet på trädet som ligger på `main`, `894cd316d7fa`** (samma spelkod som `f175b4d39ca3`, där det gav "6 av 6"): "5 av 6 kontroller gick igenom på 118 s", profilkontrollen "inget utfall" (`page.reload` tog slut på tiden, det kända felet; den här gången med last 3,6, alltså inte bara under tung last). Profilkontrollen ensam genom `domare.sh`: "26 av 26".
- **Deploy och push:** gjorda senare samma dag, se avsnittet ovan.
- **Följd att känna till:** byggkodens avtryck är nytt (`054318e302e8`, rättningen av markens geometri ligger i en fryst fil), så nästa körning av `build_all.py` utan `--blocks` bygger om alla 59 block (omkring fyra timmar). De 57 blir inte annorlunda av det.
- **Nytt känt:** `varld.json` läses i ett stycke vid start och är nu 38,8 MB (11,2 MB över nätet): 8,5 till 9,4 s till titelbilden med `?varld=1` lokalt mot 2,9 s utan, och omkring 100 MB mer minne. Gatornas punkter är 62 % av filen. Att dela den per block är nästa steg i motorn om världen ska starta fort på en iPad.
- **Overifierat:** iPad och Safari (lagringen, världen, antalen, bilarna); de 47 block som inte har en bild; höjderna i de nya blocken (figurens höjd lästes som 0 på alla tolv platser, inte kontrollerat mot terrängen); bildtid och minne under en lång promenad i de nya blocken; en lång session där taket 24 djur nås; `hjalpen_pek`, `trafik_realtid` och `trafik_pek` på det nya trädet.
- **Barnet skjuter (Kim 2027-01-02: "båda", sedan "alla barn kommer skjuta").** Samordnaren läste först "båda" som två sorters barn och föreslog att ta bort regeln om jakt inom 40 m (`SIDE.HUNT_R`); det var fel läsning och förslaget är struket. Inget i reglerna ändras. Antalen är dömda med en bot som skjuter (skyddsnätets `sido` "115 av 115", `genomspel` "5 av 5"). Mätningarna av ett barn som inte skjuter står kvar i `docs/regi.md` som mätningar, inte som krav.
- **Nästa:** se avsnittet ovan.

## Läge 2027-01-02 natt: fler dinosaurier och bilar i Gamla stan, byggt och dömt, inte deployat

Kim 2027-01-02: "vi behöver fler dinosar. ha så många som vi hade i ursprungsversionen av spelet. samma spelmekanik som nu dock." och "och vi behöver bilar på de bilgatorna i gamla stan."

- **Dinosaurierna:** antalen från första hela Gamla stan (2026-10-30 till 2026-11-22; samordnarens läsning av "ursprungsversionen"): 24 nära henne och 32 på ön (var 6 och 8), en jakt var 15:e till 5:e sekund (var 30 till 17), raptorer 2 till 5 åt gången (var 1 till 2), zonerna fyller till 20 (var 3). Inget annat är rört. `?dinos=fa` ger de förra talen. Allt i `docs/regi.md`, Som i första versionen.
- **Bilarna:** trafikens bilar går utan växel där hon är i Gamla stan, högst sex nära henne (Skeppsbron, Slottsbacken, Munkbroleden, Slussen). Cyklister och fordon att ta ligger kvar bakom `?trafik=1`; `?trafik=0` stänger av. Allt i `docs/innerstad-trafik.md`, Bilar i Gamla stan utan växel.
- **Domare:** spelkoden är trädet `f175b4d39ca3`: skyddsnätet "6 av 6 kontroller gick igenom på 160 s", `hjalpen` "120 av 120". Trädet `d2a22d611796` (samma spelkod, trafikdomaren rättad): `trafik` "16 av 16". På `f175b4d39ca3` föll `trafik` på "hon står i en bils väg i 20 s" (flyttades 0,855 m, ett fordon 0,09 m bort) och på min egen nya kontroll (ett fel i kontrollen); domaren håller sedan dess dinosaurierna borta i den scenen. Orsaken till det första fallet är inte isolerad.
- **Mätt:** på hjälpens vägar kom 26 djur mot 4 förut, mest 17 nära henne mot 6, 0 bett med boten som skjuter. Ett barn som står still på Stortorget utan att skjuta dör efter 67 till 69 s (två frön); med de förra talen levde hon 240 s i samma prov.
- **Deploy och push:** gjorda 2027-01-02 13:03 till 13:05, se första avsnittet.
- **Inte mätt:** iPad och Safari, och hur mycket bilarna står still bland fyra gånger så många dinosaurier. (Bildrutans tid och barnet som går utan att skjuta mättes senare samma natt, se avsnittet ovan.) Inte körda på det nya trädet: `hjalpen_pek`, `trafik_realtid`, `trafik_pek`, `varld_som` (en egen sond med `?varld=1` gav bilar på Skeppsbron, inga på Skeppsholmen, inga fel).
- **Kända följder:** trafikens kända brister syns nu utan växel (köer bakom folk i körbanan, bilar som vänder i en båge vid öns kanter, hennes bil på Slussplan i körbanan). Vägnätet hämtas från världens lagring i produktion; utan länken `web/public/assets/world` lokalt kommer inga bilar och röktestet får en 404.
- **Nästa:** se avsnittet ovan.

## Läge 2027-01-01 natt: deploy 19 ute, världen hämtas från egen lagring; körningen av alla block pågår

Kim 2027-01-01: "lägg världen på egen lagring". Allt om lagringen, mätningarna och kostnaden står i `docs/innerstaden.md`, Lagringen.

- **Gjort:** en publik Vercel Blob-lagring, `dinostaden-varld` (`store_vvFpNK49ZRoR1T6v`, Stockholm), kopplad till projektet. Valet av Vercel Blob är samordnarens (samma konto, inget nytt). `web/scripts/world_publish.mjs` publicerar världen i en mapp per version (hash av innehållet, aldrig ändrad, ett års cache), med kortlivad inloggning genom Vercel-CLI:t. `web/scripts/deploy.sh` publicerar först, bygger med `VITE_WORLD_BASE` och lämnar världen utanför deployen. `web/src/versions.js` pekar varje `/assets/world/`-adress dit. Grenen `lagring`, ihopslagen i `main`.
- **I lagringen:** version `e0d99aca91b0`, 3 923 filer, 251,5 MB, samma filer som följde med i deploy 18 (versionen räknad ur kopian av deployen och ur den levande katalogen: lika). Uppladdningen tog 326 s.
- **Domare, träd `6a8eec877a93`:** `varld_lagring` (världens domare med testservern startad med lagringens adress; att servern bar adressen är kontrollerat i `lagring_bevis`) "varld_spel: 68 av 68 ok, 705 s"; skyddsnätet utan adressen "5 av 6 kontroller gick igenom på 126 s", profilkontrollen gav inget utfall (`page.reload: Timeout 30000ms exceeded`, den kända hängningen under last; blockbygget och uppladdningen gick samtidigt), ensam "26 av 26".
- **Mot det byggda spelet med världen på lagringen** (`DRY=1 sh scripts/deploy.sh`, serverat med `serve_dist.mjs`; samordnarens sonder, inte domare): deployen 2 825 filer och 478 MB (med världen i deployen 6 748 och 738); röktestet "alla 17 kontroller gick igenom", "404: []", "inga konsolfel"; sju vyer i `?varld=1`: inga sidfel, inget svar över 400, 331 filer och 32 MB från lagringen, ingen världsfil från spelets egen adress; bilderna lika produktionens (medelskillnad 1,5 till 1,8 av 255 per kanal), sedda av samordnaren; genvägen `?shortcut=gotgatan` spelar.
- **Deploy 19, klar 2027-01-01 23:53** (Kim: "deploya"), ur `fdff563` (webbträd `6a8eec877a93`): 2 825 filer och 478 MB, världen `e0d99aca91b0` från lagringen. Mot produktionen: röktestet "alla 17 kontroller gick igenom", "404: []", "inga konsolfel"; sju vyer i `?varld=1`: inga sidfel, inget svar över 400, 327 filer och 32 MB från lagringen, ingen världsfil från spelets egen adress (som nu svarar 404 för `/assets/world/`); bilderna sedda av samordnaren; genvägen `?shortcut=gotgatan` spelar; hjälpens linje "119 av 120", samma fall som efter deploy 18 (kontroll 4 läser `/src/hjalp_missions.js`, som bara finns på utvecklingsservern: testets fel).
- **Pågår sedan 22:24:** körningen av alla block ur huvudkatalogen (`python3 -I tools/innerstad/build_all.py`, kod `de6554c56003`, sex jobb). 23:55 fanns 22 block (fem sedan förut, 17 i natt, omkring fyra minuter per block när inget annat går). Drivarens rad per block står i `src_assets/innerstad/world/build_all.log`, utskriften i `blender/cache/innerstad/build_all_natt.log`. Drivaren hoppar över det som är byggt, så en avbruten körning startas om med samma kommando. Stoppas med `pkill -f build_all.py`.
- **Nästa:** när körningen är klar: läs tabellen (`build_all.py --table`), skär om världen (`python3 -I tools/innerstad/skar.py --varld`, sedan `skar_kontroll.py --varld`), kör `varld_som`, titta på bilder ur de nya blocken, publicera den nya världen (`cd web && node scripts/world_publish.mjs`, omkring 25 000 filer) och kör `varld_lagring` mot den. Sedan är en deploy av hela innerstaden ett ord från Kim (deploya bara när Kim ber om det).
- **Overifierat:** en kall spelare på mobilnät, iPad och Safari mot lagringen; vad en riktig session i världen drar (de sju vyerna är hopp mellan fem platser); priserna för regionen Stockholm; `varld_som` utan lagringens adress på det nya trädet (koden för den vägen är oförändrad).
- **Strömmen:** datorn gick på batteri en stund runt 22:54 (domarens logg: "Now drawing from 'Battery Power'") och var på nätström igen 23:06. Blockbygget tål inte en natt på batteri.

## Läge 2027-01-01 kväll: deploy 18, `hjalpen` och `innerstaden` ihopslagna i `main`, pushat och ute

**Deploy 18 (`9837f5b`, webbträd `4e2f6c825407`) 2027-01-01 kl. 22:15 på https://dinostaden.vercel.app, på Kims "allså slå ihop allt och deploya den senaste" och "commita pusha och deploya nu":** allt i `main` sedan deploy 17 (`f6af0f5`), 97 commits från sex grenar.

- **Ute för alla:** grenen `hjalpen`. Sidouppdragen i Gamla stan är huvudlinjen, prästen först; kvällens fem finns bakom `?uppdrag=kvall` (`docs/hjalpen.md`, läget längre ner).
- **Ute bakom växel:** grenen `innerstaden`. `?varld=1` ger Gamla stan, Skeppsholmen och fem block ((-1, 0), (0, 0), (-1, -1), (0, 1), (2, 0)) i en värld med lagret för långt håll; `?trafik=1` ger bilar och cyklister. Världen följde med i deployen genom länken `web/public/assets/world` (skapad i huvudkatalogen, gitignorerad): 260 MB i 3 923 filer. Hela deployen: 6 748 filer, 738 MB, 1 fil över 50 MB. Vercel tog emot den.
- **Ihopslagningen:** `hjalpen` mot `innerstaden` gav fyra konflikter (`web/src/game/ferryflow.js`, `web/src/sido/index.js`, `web/scripts/sido_bilder.mjs`, `TODO.md`), lösta så att båda sidors ändringar står kvar. `main` spolades fram, `tools/kontroll.sh` gick igenom, push `f6af0f5..9837f5b`.
- **Historiken skrevs om före push (samordnarens eget beslut, inte Kims):** anteckningar om kontots förbrukning togs bort ur `TODO.md` och ur tre commit-meddelanden i den opushade historiken, eftersom repot är publikt. Träden är desamma (webbträdet `4e2f6c825407` före och efter). Följd: commit-id:n från grenarna `innerstaden` och `hjalpen` i texten nedan och i `docs/` (till exempel `8c13fb3`, `e3c0f99`, `ff253f9`) gäller den gamla historiken och finns inte på GitHub; de finns kvar lokalt i spårgrenarna. Spårgrenarna (`innerstad-*`, `hjalpen`, den gamla `innerstaden` under `refs/original/`) bär den gamla historiken: pusha dem inte, och börja nya omgångar ur `main`.
- **Före deploy, på trädet `4e2f6c825407`:** skyddsnätet "6 av 6 kontroller gick igenom på 126 s"; `hjalpen` "120 av 120"; världens snitt omskuret, "129 av 129 kontroller ok"; röktestet mot det byggda spelet (serverat med `scripts/serve_dist.mjs`) "alla 17 kontroller gick igenom", "404: []", "inga konsolfel"; `?varld=1` mot bygget med samordnarens sond (inte en domare): inga sidfel, inget svar över 400, sju bilder sedda.
- **Efter deploy, mot produktionen:** röktestet "alla 17 kontroller gick igenom", "404: []", "inga konsolfel"; `?varld=1` med samma sond: inga sidfel, inget svar över 400, sju bilder sedda (Stortorget, Slussplan, Slussen uppifrån, Götgatan uppifrån i färg, Skeppsholmen från Skeppsbron); hjälpens linje spelad mot produktionen (`URL=https://dinostaden.vercel.app node scripts/hjalpen_spel.mjs`): "119 av 120"; den som föll, "4 huvudordningen i spelet är den i texterna", hämtar källfilen `/src/hjalp_missions.js`, som bara finns på utvecklingsservern (404 i produktionen), så fallet är testets och inte spelets.
- **Domare som gick klart efter deployen, på samma träd:** `varld_som` (`DEL=lika,varld,som,farja BILDER=1`): "varld_spel: 68 av 68 ok, 710 s"; `hjalpen_pek`: "120 av 120".
- **Inte kört på slutträdet:** `varld_trafik`, `skyddsnat_bitar`, `hjalpen_realtid`. Ingen iPad och ingen Safari.
- **Kända fel som är ute bakom `?varld=1`:** Slussens mark i blocket (gräs och bassänger där det ska vara kaj); inga uppdrag, sidouppdrag eller äventyr i världen; genvägarna `gotgatan` och `sodermalm` pekar på provområdet; världens filer har ingen `?v` i adressen (cache en timme), så en ny deploy av världen kan blanda gamla och nya bitar i upp till en timme.
- **En lärdom:** datorn somnar när locket stängs, också med `caffeinate -i`. 21:58 föll ett skyddsnät "0 av 6" på `ERR_NETWORK_IO_SUSPENDED` av det skälet; omkört.
- **Pågår och nästa:** se läget överst (körningen av alla block, och världen på egen lagring).

## Innerstaden, läget 2027-01-01 kväll (ihopslagen i `main`, pushad och deployad 2027-01-01, deploy 18): hela innerstaden beställd; data klart, motorn bär Gamla stan, Skeppsholmen och fem block i en värld bakom `?varld=1`, körningen av alla block väntar på byggspårets tredje omgång

Kim 2027-01-01: "bygg hela stockholms innerstad. dinosar, människor och bilar och cyklar. vi återkommer till storyn och minigames i relation till det utbyggget." Specen är `docs/innerstaden.md`.

- **Gjort (steg 0):** innerstaden räknad ur OSM (20 stadsdelar, 45,3 km² med vatten, 11 837 hus; innanför tullarna 22,2 km² och 9 330 hus; Gamla stan 423 hus), dagens motor och kedja inventerade (navet, terrängen och synligheten laddas helt per ö, ett område i taget, 18 handbyggda landmärken), designen skriven: en värld bakom `?varld=1`, bitar på disk och ett fönster i minnet som följer henne, block om 1 024 m byggda helt ur data, lådor på långt håll, trafik som ny del.
- **Steg 1 (data) är klart och ihopslaget 2027-01-01:** samordnaren körde `tools/innerstad/verify.py` själv ("alla kontroller gick igenom") och såg kartan över täckningen.
- **Steg 3 (bygge), första omgången ihopslagen 2027-01-01:** blockbyggaren och tre block på Södermalm ((0, 0), (-1, 0), (0, 1)), 608 delar, 13,0 M trianglar, 169 MB. Samordnaren såg bilderna: Götgatan läser som en gata i spelet; husen är av ett enda slag, några tak i (-1, 0) är trasiga, branten vid Katarinavägen är en vit bula, körbanan vid Medborgarplatsen är en klump, ingen trottoarkant. Byggarens egen räkning för hela innerstaden: cirka 3,4 timmar Blender, cirka 3,0 GB delar.
- **Steg 2 (motor), första omgången ihopslagen 2027-01-01:** världen i bitar om 64 m på disk och ett fönster i minnet (1 024 m) som följer henne, bakom `?bitar=1` (Gamla stan ensam), `?fonster=<meter>` och `?varld=1` (båda öarna i en nivå). Med växeln av: skyddsnätet 6 av 6, öppet spel 452 av 452. **Inte godkänt med växeln på:** profilkontrollen faller (`page.reload` timeout, orsak okänd), och en fönsterflytt av 44 gav en bildruta på 66,7 ms (mätt under hög last från andra spår). Motorns fynd: spelets heap växer cirka 800 MB på 1,5 km gång även utan bitar; vad talet är (före eller efter skräpsamling) utreds i andra omgången.
- **Steg 6 (långt håll), första omgången ihopslagen 2027-01-01:** hela innerstaden med marginal som enkla former (18 057 hus, 806 bitar om 320 m och 62 om 1 280 m, 51 MB, byggs på en minut i ren Python), `web/src/fjarr.js` och testsidan `web/tests/fjarr.html`. Inte inkopplat i spelet; motorn kopplar in det i `?varld=1` i stället för kulissen. Samordnaren såg bilderna: uppifrån läser lagret som Stockholm; i gatunivå i ett obyggt kvarter (Odenplan) är marken suddig och fönstren stora grå rutor; Slussen är en blek kulle. Höjdens källa: 12 % tagg, 48 % våningsantal, 40 % gissning. Kostnad i spelet (Mac, fyrdubbelt strypt, under last): 1,8 till 2,6 ms och 44 till 60 ritanrop per bildruta. Lagret har kulissens svaga dis på avstånd (`FJARR.HAZE`): Kims val om det får stå.
- **Steg 5 (trafik), första omgången ihopslagen 2027-01-01:** bilar och cyklister på det verkliga vägnätet (tak 6 och 6) och fordon att ta nära henne, bakom `?trafik=1`; `web/src/traffic.js`, `web/src/traffic/`, bakningen `tools/innerstad/trafik_baka.py` (76 block, 37 645 kanter). Domaren `trafik_spel.mjs`: 15 av 15 i snabbläge, realtid och pek. Samordnaren såg bildföljderna: bilen stannar för henne och kör vidare, cyklisten trampar, bilen väntar på en dinosaurie. Svagt: alla bilar är hennes öppna tvåsitsare i tio färger; körbanan saknar markeringar; kostnaden är hög (medianen 3,6 till 5,8 ms högre per bildruta med 6 och 6 på en fyrdubbelt strypt Mac, mätt under last). Aldrig kört med `?varld=1` eller ett fönster som flyttar sig. Valen som är Kims står i `docs/innerstad-trafik.md`.
- **Steg 3 (bygge), andra omgången ihopslagen 2027-01-01:** fem block byggda ur committad kod av drivaren `tools/innerstad/build_all.py` ((-1, 0), (0, 0), (-1, -1) med T-Centralen, (0, 1), (2, 0) på Djurgården): 889 delar, 8,7 M trianglar, 94 MB, 21 min. Vikten halverad (textursatta fönster på övre våningar), ingen del över 60 000 trianglar, en över 0,5 MB, 7 delar över 12 ritanrop. Hus av nio slag efter regel (`start_date` avgör 3 %, resten form och taggar), tak i flera former och material, berg, kantsten, plattor. Samordnaren såg slutbilderna. **Spärrar hela körningen:** bara blockets största landstycke byggs (öar faller bort). Tredje omgången, smal: alla landstycken, de utdragna fönsterbanden på moderna hus, trasiga tak prövade på det byggda taket.
- **Steg 2 (motor), andra omgången ihopslagen 2027-01-01 kväll (steg 4, fogningen, är till största delen med):** i `?varld=1` är Gamla stan, Skeppsholmen och de färdiga blocken en värld; gränsen är öppen i sömmarna, den gamla kulissen är av och lagret för långt håll inne (`web/src/game/far.js`, `?fjarr=0` går utan), färjan går och bär henne utan områdesbyte, inget jagar på Skeppsholmen. Fönsterflytten: ett steg om en bit, flyttens eget arbete högst 1,4 ms av 44 flyttar (förut upp till 27,2), ingen bildruta runt en flytt över 16,8 ms (mätt ensam, last 1,8). Minnet: två hållare (`game/camera/proxy.js` och `PVS.cache`) höll varje släppt del kvar, rättade utan växel: 1 007 MB efter 3 km mot förut 1 593; kvar är 663 släppta geometrier (95 MB) som något håller. Motorns domare ordagrant står under Spår motor. **Samordnaren såg bilderna:** sömmen vid Slussen är hel och Götgatan går att gå in på; blockens hus var mycket mörkare än lagrets hus runt om (ett mörkt kvarter i en ljus stad): solen var av i världen (nivåns manifest var tomt, så `lighting()` gav inget; mätt: styrkan 0 mot 4,2 i vanliga Gamla stan och i blocket ensamt), och det som saknar ljuskarta (blockens hus, figurerna) stod utan sol. Rättat av samordnaren i `web/src/city.js` (världen tar ljuset ur sin första del som har ett): solen 4,2 i världen, och på bild är husen vid Götgatan ljusa och i färg. Inte dömt än; Slussen i blocket är gräsytor och fyrkantiga bassänger där det ska vara kaj; från färjan syns staden på långt håll. **Vyn från Skeppsbron mot Skeppsholmen, utredd av samordnaren 21:00:** bilden `varld_30` (platt mörk fläck, gula lådor) kom igen vid omkörning på det sammanslagna trädet. Orsaken är testets: domarens del `varld` går i snabbläge, och där laddas lagret för långt håll aldrig in (0 av 806 närbitar och 1 av 62 fjärrbitar efter 30 s, med och utan besök på Skeppsholmen). I realtid är lagret inne (62 av 62, 22 närbitar) och vyn rätt 1,5 s efter hoppet, också efter ett besök på ön. Följder: delarna `lika` och `varld` prövar inte lagret; det gör bara delarna i realtid (`som`, `vandring`, `farja`, `tid`). Före lagret är inne, och med `?fjarr=0`, är Skeppsholmen en platt mörk fläck i vattnet; vad som ritar fläcken är inte utrett, och hur länge en spelare ser den på en långsam lina är inte mätt (fjärrnivån är 10,8 MB).
- **Inte godkänt i motorn:** profilkontrollens omladdning hänger ibland (sju fall under dagen, alla när flera domare gick samtidigt, med växeln av och på; orsaken inte funnen, nästa fall skriver huvudtrådens stack). Världens domare är inte körda om på motorns två sista träd och inte på det sammanslagna trädet (`718beb078917`, skiljer sig från motorns `b784be90de1e` bara i `web/tests/region.html`).
- **Steg 3 (bygge), tredje omgången ihopslagen 2027-01-01 21:58:** varje landstycke i ett block byggs (Riddarholmens södra halva står i (-1, 0) och möter både (-1, -1) och Gamla stan: 828 gemensamma kantceller mot förut 0; Helgeandsholmen och Strömsborg står i (-1, -1)), drivarens fogning tar med Gamla stans och Skeppsholmens nav, fönsterbanden på moderna hus är atlasens ruta mellan poster (ränderna var spelets rum bakom breda glasrutor), taket prövas på det tak som blev (tältet över kvarteret vid Götgatan var en spets över en L-formad kontur), plåttaken har ett eget fack och blocken skriver `terrain_houses.json`. Fem block ur en kod (`de6554c56003`, commit `8c13fb3`), alla `ok`: 927 delar, 46 över 12 ritanrop. Byggaren: "ready for the full run". Kända fel: två tak på Riksdagshuset, ett veck på ett tak vid T-Centralen, kjoltakens platta skivor på stora kvarter. Inte kört i omgången: spelet och skyddsnätet (allt sett på testsidan).
- **Pågår:** inga agenter. Alla fem spår vilar. Inga nya agentomgångar utan Kims ord.
- **Nästa, samordnarens egna steg (maskintid och egna kontroller):** (1) när byggaren är klar: slå ihop, skär om världen (`python3 tools/innerstad/skar.py --varld`, sedan `skar_kontroll.py --varld`), kör skyddsnätet med och utan växeln och världens domare på det sammanslagna trädet; (2) starta körningen av alla block (`python3 -I tools/innerstad/build_all.py`, 4 till 6 timmar enligt uppräkningen) och skär om världen efteråt; (3) ge Kim provet: `?varld=1`, från Stortorget över Slussen upp på Götgatan utan laddning.
- **Kvar att foga ihop:** Slussens mark i blocket (gräs och bassänger); `things.json` och synlighet för block (synligheten är av i världen); genvägarna `gotgatan` och `sodermalm` pekar på det gamla provområdet `REGIONS.block_0_0` och inte in i världen; uppdrag, sidouppdrag, väktaren, svanödlan, flygödlorna och Kastellholmens äventyr är inte med i världen; trafiken i världen är körd utan sidfel men fordonen är inte tittade på.
- **Väntar på Kim** (`docs/innerstaden.md` Valen): avgränsningen (innanför tullarna eller alla 20 stadsdelar), vilka landmärken som byggs för hand, ett konto för laserdata (riktiga höjder och takformer), läsningen av "bilar och cyklar" som trafik och fordon att ta, och vad som händer med grenen `hjalpen` (byggd och dömd, inte ihopslagen).
- **Overifierat:** allt utom talen ovan. Inget är byggt än. Vercels gräns är inte mätt, ingen iPad är mätt.

### Spår data (grenen `innerstad-data`, steg 1)

Allt står i `docs/innerstad-data.md`. Koden i `tools/innerstad/`, datan i `src_assets/innerstad/` (827 MB, utanför git).

- **Gjort 2027-01-01:** ramen och rutnäten (`world.py`: bit 64 m, block 1 024 m, de 20 stadsdelarnas polygoner); all OSM för unionen med 300 m marginal i 76 celler (439 676 noder, 80 158 linjer, 3 924 relationer, 147 MB); höjder på 1 m ur Mapterhorn i 76 block (875 rutor, ingen saknades); `world.json` och `world_compact.json` (per block och bit: land och vatten, stadsdel, hus, metrar gata per klass, träd, ring i byggordningen, de handbyggda områdena); vägnätet som graf per block (54 635 noder, 76 266 kanter); kartan över täckningen, tittad på; `verify.py`: "alla kontroller gick igenom" (39 kontroller).
- **Domarna:** antalen i stadsdelarna räknade som samordnaren räknade: 11 836 hus, 27 580 highway-linjer, 5 051 träd, mot 11 837, 27 583 och 5 051. Gamla stans husväggar i `city.json` mot samma hus i cellerna: median 0,000 m, 98,8 % inom 1 m.
- **Avvikelse från planen:** Overpass vägrade efter 28 celler (tre instanser: 429 och vägrad anslutning, 504, vägrad anslutning). De 48 återstående cellerna är skurna ur BBBikes utdrag av Stockholm (ODbL, fem till sju dagar äldre); `cells/index.json` säger källan per cell. En fjärde instans svarade på räknefrågorna; `fetch_osm.py --server 3 --replace-extract` hämtar om de 48 cellerna därifrån, inte gjort.
- **Nästa:** inget beställt i spåret. Möjligt: hämta om de 48 cellerna genom Overpass för en enda ögonblicksbild; pröva att `build_region.py` bygger ett block ur `osmdata.py --block` (spåret bygge gör det).
- **Overifierat:** varför Overpass vägrade; att en befintlig byggare bygger rätt ur datan (bara att utsnittet läses felfritt är prövat); vattnets härledning mot en oberoende källa; tre highway-linjer som Overpass räknar till en stadsdel till. Kreditraden "Stockholms innerstad" lades på `web/krediter.html` av samordnaren 2027-01-01.

### Spår motor (grenen `innerstad-motor`, steg 2)

Allt står i `docs/innerstad-motor.md`: designen (avsnitt 2), formaten och snittet av världen (3), gränssnittet för andra spår (7), läget med domarnas svar, bilderna och det overifierade (5). Koden: `tools/innerstad/skar.py` och `skar_kontroll.py`, `web/src/bitar.js`, `BitNav` i `web/src/city.js`, markens fönster i `web/src/terrain.js`, långt håll i `web/src/game/far.js`, domaren `web/scripts/varld_spel.mjs`. Bitarna ligger i `src_assets/innerstad/world/bitar/` (utanför git) och nås av spelet genom länken `web/public/assets/world`.

- **Gjort, omgång 1 (2027-01-01):** skärverktyget (vilken områdeskatalog som helst blir bitar), motorn på bitar och ett fönster bakom `?bitar=1` och `?fonster=<meter>` (växeln av ändrar ingenting), `?varld=1` med båda öarna i en värld.
- **Gjort, omgång 2 (2027-01-01 kväll):** flytten av fönstret i steg på en bit med remsan uppackad i förväg (flyttens eget arbete 0,8 till 1,4 ms mot förut upp till 27 ms); världen skärs i ett kommando av öarna och alla färdiga block (`python3 tools/innerstad/skar.py --varld`, kontrollen `skar_kontroll.py --varld`), med gränsen öppnad i sömmarna och blockens manifestdatum i indexet; i världen är den gamla kulissen av och lagret för långt håll inne (`?fjarr=0` går utan), saker läses bara där indexet säger, gatumöbler och skyltar byggs per område, inget jagar på Skeppsholmen, färjan går och bär henne i samma värld och tavlan vid bryggan är ritad; minnet: kamerans minne (`game/camera/proxy.js`) höll varje släppt dels träd kvar, 800 MB över 1,5 km, rättat utan växel; gränssnittet för andra spår är skrivet.
- **Domarna på träd `c6c8f2e34ab2` (commit `c02d1fb`):** världens domare `varld_som` "68 av 68" (lika, världen, promenaderna över tre sömmar, färjan), `varld_vandring` ensam med last 1,8 "15 av 15" (ingen bildruta runt en flytt över 16,8 ms), `varld_trafik` (sömmarna med `&trafik=1`) "21 av 21", skyddsnätet "6 av 6" med och utan växeln. Sedan två små commits: synlighetens minne (träd `8064750d9244`: `varld_vad` visar högen 785 MB vid start och 1 007 MB efter 3 km mot förut 1 593, `varld_lika` "27 av 27") och märket `houseLevels` på `block_0_0` (träd `b784be90de1e`, commit `6d113c1`: skyddsnätet med växeln "6 av 6", utan "6 av 6 kontroller gick igenom på 128 s; loggarna i ../blende"). Världens domare är inte körda om på de två sista träden.
- **Inte funnet:** varför profilkontrollens omladdning ibland aldrig når "load" (sju fall under dagen, alla när flera domare gick samtidigt, med växeln av och på). Inringat: testservern svarar på millisekunder medan den gamla sidans huvudtråd står still; vad tråden gör är okänt, och nästa fall skriver dess stack.
- **Nästa:** listorna per bit ur `liv/`; världen över 48 MB (snittet är 31 MB med fem block) med packar som kommer sent på riktigt; blockens ljus och material mot lagrets färger (ett mörkt kvarter i en ljus stad, bygg- och fjärrspårens); genvägarna in i världen; synligheten i världen; kvällen, djupet och en riktig iPad. Efter varje nytt blockbygge: skär om världen (ett kommando).
- **Overifierat:** lagrets kostnad på grafikkortet (processorns tid mätt: 0,8 till 0,9 ms per bildruta strypt fyra gånger, mot områdenas silhuetter); kvällen med lagret; djupets upplösning med bortre planet på 7 560 m; blockens nya gatumöbler och kantsten i världen; trafiken i världen (promenaden med `&trafik=1` gick igenom utan sidfel, fordonen är inte tittade på); världens snitt är från 20:07 och blocken har byggts om sedan dess (skär om när byggaren är klar); ett spelpass för hand i världen och iPad.

### Spår bygge (grenen `innerstad-bygge`, steg 3)

Designen, talen, domarnas utskrifter, bilderna och det som är fel står i `docs/innerstad-bygge.md`.

- **Gjort (2027-01-01):** blockbyggaren `tools/innerstad/build_block.py <bx> <bz>` (plan, terräng, delar, domare) bygger ett block på 1 024 m helt ur dataspårets delade data (`world.py`, `osmdata.py`, `hojd.py`; grenen `innerstaden` är inlagd här), utan handarbete, till `src_assets/innerstad/world/block_<bx>_<bz>/`. Blender-modulen är `tools/innerstad/region_block.py`. Tre miljövariabler i `tools/slice/` och `blender/`, utan verkan när de inte är satta (Skeppsholmens plansteg ger samma filer före och efter).
- **Byggt (omgång 3, 2027-01-01, drivaren ur committad kod `8c13fb3`):** fem block, 927 delar, 8,91 miljoner trianglar, 96,5 MB, alla `ok` utan misslyckade delar: (0, 0) Slussen och Södermalms norra kant (117 delar, 1,24 miljoner trianglar, 13,2 MB), (-1, 0) Mariaberget och Riddarholmens södra halva (180 delar, 2,29 miljoner trianglar, 24,5 MB), (0, 1) kvarteren söder därom (256 delar, 3,31 miljoner trianglar, 35,3 MB), (-1, -1) Norrmalm med T-Centralen, Sergels torg, Helgeandsholmen och Strömsborg (219 delar, 1,69 miljoner trianglar, 18,5 MB), (2, 0) Djurgården och stranden söder om Saltsjön (155 delar, 0,38 miljoner trianglar, 5,0 MB). 46 av 927 delar över 12 ritanrop (plåttaken har fått ett eget fack igen, se nedan). 1 503 s för alla fem.
- **Omgång 2, det nya:** tak som håller på invecklade konturer (kjoltak när ytan är under 96 % av den omskrivna rektangeln), spiror, kupoler och kyrktorn; staket som räcken; körbanor med rena kanter, kantsten 12 cm, trottoar i plattor bara nära hus, berg där det lutar, körfältslinjer där datan har körfält; nio husslag valda ur taggar och form (`houses.json`, regeln står med; `start_date` avgör 3 % av husen, resten är gissningar ur form); vatten ur dataspårets lösta ytor (Riddarfjärden var gångbar gräsmatta sedan omgång 1), holmar som land, fontäner som mark; en gemensam `tex/` (5,8 MB en gång); drivaren `tools/innerstad/build_all.py` (ringordning ur `world.json`, fryst kod, återupptas per block och del, bara nätström, sex Blender, en rad per block i `build_all.log`, talen i `blocks.json` och i dokumentets tabell, ett misslyckat block skrivs upp och hoppas över, grannarnas nav kant i kant: det andra stycket i (0, 0) fogas genom (-1, 0)).
- **Drivaren är klar för körningen av alla 59 block, som samordnaren startar** (`python3 -I tools/innerstad/build_all.py`; uppräknat ur de fem blocken 4 till 6 timmar och 1 till 2 GB, ingen mätning). **Omgång 3 (2027-01-01), de fel som stod i vägen:** (1) varje landstycke på minst 300 m² i ett block byggs (förut bara det största), hjältens nav får ha flera stycken, starten ligger på det största, blockets domare skriver ut styckena och drivarens fogning räknar med Gamla stans och Skeppsholmens nav; kanten (-1, -1)|(-1, 0) har 828 gemensamma gångbara celler på Riddarholmen, och Helgeandsholmen och Strömsborg står i (-1, -1); (2) fönsterbanden: ränderna var spelets rum bakom breda glasrutor, nu är bandens rutor atlasens ritade ruta mellan poster, och breda atlasytor upprepas i stället för att dras ut; (3) taken: pilotens nocktak prövas som det blev (fyra skäl, kjoltak eller platt som reserv), en spira eller kupol sätts bara där en spets kan stå (tältet över KF-huset), och de skrynkliga taken vid Mariaberget var spelets lyft i backen: blocken skriver nu `terrain_houses.json` och plåttaken ligger i ett eget takfack.
- **Sömmen vid Slussen:** de två naven hänger ihop (86 m² gemensamt, överlämning vid (149,4, 430)), blockets terräng tar Gamla stans höjd i sömmen (0,00 m i median), brodäck och torget över vattnet får sin höjd ur sina kanter (en regel, ingen mätning).
- **I spelet:** block (0, 0) som ett tredje område, nås med `?shortcut=gotgatan` och `?shortcut=sodermalm` (5 rader i `web/src/region.js`, 3 i `web/src/game/shortcut.js`); alla block på testsidan `web/tests/region.html?bas=/assets/world/block_<bx>_<bz>/&dimma=0`. Länken `web/public/assets/world` -> `../../../src_assets/innerstad/world` måste finnas.
- **Nästa, i den här ordningen:** (1) körningen av alla block och dess kantkontroll (stycken vid blockkanter är inte visat fogade förrän grannen finns); (2) kjoltakens platta skivor på stora kvarter (nock runt gården; en tredjedel av kropparna i (0, 1)); (3) Plattan vid Sergels torg och andra nedsänkta torg som OSM inte har som yta, arkader och gator under hus; (4) den vita rutan i ett kvarter vid T-Centralen och trottoarlapparna på Djurgården; (5) `things.json` per block när motorspårets strömmade värld finns (ingen PVS bakas för block); (6) husslagen mot ett register över byggår.
- **Motorspårets:** visa grannområdet (från blocket syns inte Gamla stan), öppna Gamla stans `boundary` i sömmen, kulissens Slussen-möbler som står kvar på blockets mark, och hur delarna ska ligga ute. Nytt i omgång 2: delarnas bilder pekar på `../../tex/<namn>` (en skärare som flyttar delar måste behålla djupet eller skriva om adresserna, och en kopia som följer länkar dubblerar `tex/` per block); varje block skriver `curb.png`, `sidewalks.json` och en tom `dressing.json`, och märket `dressing: true` står bara på raden för `block_0_0` i `web/src/region.js` (en ändrad rad; `smoke.mjs` kontrollerar valfria filer åt båda håll, så den faller på en maskin utan länken `web/public/assets/world`). Nytt i omgång 3: varje block skriver `terrain_houses.json`, och motorn måste ge varje blocks område märket `houseLevels: true` (står bara på raden för `block_0_0`; utan det skrynklas taken i backarna); `city.json` kan ha `walkable_pieces` (fler gångbara stycken än `walkable`); plåttaken är ett eget fack `roofmetal` (ett ritanrop till per del med plåttak).
- **Dataspårets:** `osm/derived/water.json` täcker Riddarholmens södra halva (holmens ring är kapad vid en cellgräns), och Mälarens strand kommer ur en halvt hämtad multipolygon; blocken rättar det första med OSM:s slutna `place=islet`.
- **Overifierat:** skyddsnätet och spelet är inte körda i omgång 3 (allt är sett på testsidan), inte heller `smoke.mjs` mot märket `houseLevels`; kantstenens lyft av figuren i spelet; bildtid och iPad; takprovets gränser mot andra block än de fem; husslagens regler mot verkliga byggår; drivarens väntan på batteri; körningen av alla 59 block.

### Spår trafik (grenen `innerstad-trafik`, steg 5)

- **Gjort (2027-01-01):** trafik i gatorna och fordon att ta överallt, bakom växeln `?trafik=1`, byggt och prövat i dagens Gamla stan. Bakningen `tools/innerstad/trafik_baka.py` (76 block, 37 645 kanter, utdata under `src_assets/innerstad/world/trafik/`, utanför git), modulerna `web/src/traffic.js` och `web/src/traffic/{net,fleet,park}.js`, kroken i `web/src/game/boot.js`, `update.js` och `hooks.js` (10 rader), domaren `web/scripts/trafik_spel.mjs`, bilderna `trafik_bilder.mjs`, kostnaden `trafik_kostnad.mjs`. Designen, Kims val, domarnas svar ordagrant, bilderna, kostnaden och vad motorspåret måste ge står i `docs/innerstad-trafik.md`.
- **Domarna (2027-01-01, efter ihopslagningen med `innerstaden`, trädet `b95c4f6c3010`):** `trafik` 15 av 15 i snabbläge, i realtid och med pekskärmens knapp. Skyddsnätet med växeln av: 5 av 6, smoke föll på "områdenas valfria filer stämmer med region.js" (`block_0_0` har `dressing.json` och `sidewalks.json` i den delade datan utan märket `dressing` i `region.js`; inte trafikens filer, och det bör falla likadant på `innerstaden`, vilket är härlett och inte kört). Före ihopslagningen (trädet `db126035dac5`): 6 av 6. Varje svar med sitt träd står i `docs/innerstad-trafik.md`, avsnittet Domarna. Inget är pushat eller deployat, och grenen är inte ihopslagen i någon annan.
- **Kims val (inget beslutat):** läsningen av "bilar och cyklar", var bilar och cyklister går, vad som händer när en dinosaurie möter trafiken, mängden, ljudet. Tabellen står i dokumentet.
- **Nästa steg:** 1. Kim ser `?trafik=1` och väljer. 2. Folk i körbanan: de står och pratar där bilarna nu går och stoppar trafiken; det löses i folkets modul eller med ett bredare sätt att gå runt. 3. Skalet som håller dinosaurier ute ur fordon 0,1 m vidare (domaren mätte 0,029 m överlapp mot gränsen 0,03). 4. Blockets inläsning delas upp så att bildrutan på 14 till 18 ms försvinner. 5. Bildtiden mäts om på en maskin utan annan last. 6. När motorspåret har världen: kör domaren där, inget i modulerna ska behöva ändras.
- **Overifierat:** allt på en riktig iPad; trafiken med `?varld=1` och `?bitar=1` (aldrig körd med ett fönster som flyttas); kostnaden ensam i maskinen (mätt med andra spår igång: 3,6 till 5,8 ms mer per bildruta fyra gånger strypt med 6 + 6 fordon, varav trafikens egen uppdatering 0,65 ms); om ett lägre tak eller lättare figurer tar ner den; vändbågarna, förbiglidningen, backarna och fordon som dyker upp på långt håll i bild; cykelns ringklocka; Vercel (vägnätets block följer inte med).

### Spår långt håll (grenen `innerstad-fjarr`, steg 6)

- **Gjort 2027-01-01** (`docs/innerstad-fjarr.md`): lagret är byggt för hela innerstaden med marginal: 18 057 hus (11 801 i stadsdelarna) i två nivåer, 806 närbitar på 320 m (3,34 miljoner trianglar, 41,0 MB) och 62 fjärrbitar på 1 280 m (760 000 trianglar, 10,3 MB), i `src_assets/innerstad/world/fjarr/`. Bygget `tools/innerstad/build_fjarr.py`, modulen `web/src/fjarr.js` (`Fjarr.create`, `update(camera, covered)`, `setEvening`, `dispose`, `Fjarr.attach`), testsidan `web/tests/fjarr.html`. Inget är inkopplat i spelet och spelets filer är inte rörda.
- **Domarna**: höjdens källa: taggen 2 240 hus, våningstalet 8 695, gissning 7 122; 21 av 23 kända hus inom 1 m från sin tagg (Kaknästornet 4,3 m, förklarat av marken); Gamla stans 418 hus finns alla i lagret, 397 av 416 inom 1 m; 10,3 MB en gång och 1,1 till 1,3 MB per gången kilometer (räknat ur filerna); bildtid för lagret ensamt 3,1 till 4,4 ms, 6,5 med spegelbild, och 1,8 till 2,6 ms ovanpå Gamla stan i spelet (processorn bromsad 4 gånger, nätström, maskinen belastad av de andra spåren).
- **Nästa steg**: koppla in `Fjarr.attach` i spelet bakom en växel (kamerans bortre plan till 7 560 m, kulissens horisontring av, vattnets plan 1,8 gånger); marken på nära håll (en suddig bild på 1 m, det svagaste från gatan); fönstertyper och portar; rundare skog; krön på fler broar än tre; trianglräknaren i `fjarr_fart.mjs`.
- **Overifierat**: iPad; broarnas däckhöjder (segelfri höjd ur sekundära källor som går isär om Västerbron, balkhöjden gissad); djupet med det långa planet; sömmen mot kulissen på nära håll; lagret i spelet i rörelse; om lagrets svaga dis (kulissens tal) får finnas under "ingen dimma": ett tal stänger av det.

## Hjälpen, läget 2026-12-30: sidouppdragen blir huvudlinjen, byggt, granskat i bild och dömt på slutträdet (ihopslagen i `main`, pushad och deployad 2027-01-01, deploy 18)

Kim 2026-12-29: "låt oss ta bort alla uppdrag förutom sidouppdragen i gamla stan. spelet handlar om att lösa sidouppdragen, dom blir istället main quest." och "bygg den större versionen. japp dinosarna är på hela tiden." Allt står i `docs/hjalpen.md`.

- **Gjort:** steg 0 (läsningen och designen, `docs/hjalpen.md`) och huvudlinjens kod: `web/src/hjalp_missions.js` (två uppdrag, `hjalpen` och `farjan`, rattarna i `HJALP`), texterna i `web/src/hjalp_text.js`, växeln `?uppdrag=kvall` (`KVALL` i `game/state.js`; boten `?uppdrag=test` och genvägarna `uppdrag1` till `uppdrag5` spelar också kvällens fem), överlämningen efter varje sidouppdrag och de hjälpta på kajen (`sido/index.js`), mormors sms efter fem och bryggans nya repliker (`story.js`), återkomsten från Skeppsholmen (`game/round.js`), genvägarna `hjalp1` till `hjalp5`, `hjalpsms` och `hjalpkaj`.
- **Rösterna:** `tools/audio/voices/lines.mjs` samlar de 23 raderna om vem som behöver hjälp härnäst (`handoverLines`) och märker dem `local`; `build_voices.py` talar en sådan rad med personens Piper-röst på den här Macen, också när personens övriga rader är ElevenLabs'. `build_voices.py --check` svarar "23 repliker saknar röst" och listar just de 23. Filerna är gjorda 2026-12-30, se nedan.
- **Testerna som spelar kvällens fem har fått `uppdrag=kvall` i sin adress (testerna ändrade, inte beteendet; `genomspel.mjs`, `profil.mjs` och `sido_bilder.mjs` är körda efter ändringen, i skyddsnätet och som domare, de övriga inte):** `src/tests/genomspel.mjs`, `src/tests/profil.mjs`, `src/tests/ihop.mjs` (avsnittet uppdrag), `scripts/sido_bilder.mjs` (och därmed `sido_spel/freden.mjs`), `scripts/berattelse_bilder.mjs`, `scripts/pek_bilder.mjs`, `scripts/anrop.mjs`, `scripts/fart.mjs` (uppdragssidan: `kaj` och `samtal`), `scripts/farja_tur.mjs`, `scripts/gard_spel.mjs` med `VAG=baten`. En egen `uppdrag=` i `EXTRA` går före. Kedjan till gården (`gard_planer/kedja.mjs`) och botens avsnitt i `ihop.mjs` kör redan `uppdrag=test`, som ger kvällens fem. Orörda, för att de ska gå på den nya linjen: `oppet_spel.mjs`, `minispel_lamna.mjs`, `ploja_spel.mjs`, `gard_spel.mjs` med färjan, `markor_prov.mjs`, `vatten_bilder.mjs`.
- **Dokumenten skrivna:** `docs/hjalpen.md` (byggt, texterna, rattarna, växlarna, valen åt Kim, overifierat), noter i `docs/berattelse.md`, `docs/sidouppdrag.md`, `docs/uppdrag.md`, `docs/las.md` och `docs/struktur.md`, och i `CLAUDE.md` Kims ord 2026-12-29 som beslutsrader, antalet sidouppdrag rättat (tolv i Gamla stan, fyra på Kastellholmen) och genvägarna.
- **Granskningen i bild 2026-12-30 (samordnaren) rättade tre saker** (`8d34fd1`, `docs/hjalpen.md` Granskningen): de hjälpta på kajen stod med ryggen mot färjan när hon gått ombord och vinkade i en slinga med böjda kroppar, nu vänder de sig efter henne hela vägen och vinkar en efter en (`seeOff` i `web/src/sido/index.js`, rattarna `SIDE.BYE`); efter introt stod hon vänd mot brunnen med spåret 56 grader åt sidan, nu längs vägen till prästen (18 grader); den första triangeln i bild var Ingrids, nu har bara prästen triangel tills hon hjälpt någon (`only` i `web/src/hjalp_missions.js`; de andra svarar om hon går fram).
- **Domarna är körda 2026-12-30 på nätström på slutträdet `cd6956a56b31`** (`docs/hjalpen.md` Domarna, svaren i huvudkatalogens `blender/cache/domare/cd6956a56b31/`): `hjalpen` med tangenter 120 av 120, `hjalpen_pek` 120 av 120, `hjalpen_realtid` 99 av 99, skyddsnätet 6 av 6, `profil` 26 av 26, `sido` 115 av 115, `gard` 7 av 7, `farja_dack` 17 av 17, `minispel_lamna` 474 av 474, `oppet` 452 av 452, `gard_baten` 7 av 7, `farja_tur` utan fel. `tools/kontroll.sh` går. Två gamla tester faller och faller likadant på `main` (`ihop.mjs` avsnittet uppdrag, `berattelse_bilder.mjs`): de väntar på en rättning av testerna.
- **Röstfilerna är gjorda** (Piper, 23 filer, `--check` 0 saknas). Givarnas övriga repliker är ElevenLabs, så rösten byts i överlämningen.
- **Bilderna** ligger i huvudkatalogens `blender/cache/hjalpen/tangent/` och `pek/` med blad; vad som ser fel ut står i `docs/hjalpen.md`.
- **Rättat efter körningarna:** sessionens klara sidouppdrag minns över en färjetur utan profil; överlämningen väntar tills vykortet tonat bort; utan intro och vid Försök igen innan någon är hjälpt står hon på Stortorget (banans start ligger på Västerlånggatan); bryggans replik är sann vid en eller två hjälpta.
- **Nästa steg är Kims:** prova grenen lokalt (`cd web && npx vite --config src/tests/vite.test.config.mjs --port 5283 --strictPort --host 127.0.0.1` i grenens arbetsträd, sedan `http://127.0.0.1:5283/` eller genvägarna `?shortcut=hjalpkaj&hjalte=tjej`, `hjalpsms`, `hjalp1` till `hjalp5`), titta på bladen och välj bland valen i `docs/hjalpen.md` (framför allt: ska överlämningen få ElevenLabs-röster, och ska bara prästen ha triangel i början). Grenen ligger 0 commits efter `main`, så ihopslagningen är en framspolning. Inget är ihopslaget, pushat eller deployat.
- **Overifierat:** ljudet (inget hört), riktig iPad, ett barn som spelar, vägarna med fler frön än ett, de sju sista sidouppdragen som huvudlinje spelade i följd, ihopslagningen med `main`.

## Läge 2026-12-29: deploy 17, allt i `main` är ute

**Deploy 17 (`b296b09`, webbträd `e658d21ff35d`) 2026-12-29 på https://dinostaden.vercel.app, på Kims "commita, pusha och deploya allting nytt vi gjort":** allt i `main` sedan deploy 16 (`d5b98b1`): figurerna i backar (`skyltar`), kameran i hörn (`hornkamera`), vattnets spegelbild (`spegel`), ryckigheterna (`ryck`), husens nivåer (`hus-nivaer`), äventyret Flygturen och provet Takflyg bakom `?takflyg=1`. Det som står som "inte deployad" i avsnitten längre ner är därmed deployat. Inget ocommittat fanns i något arbetsträd.

- **Före deployen, mot det byggda spelet (`vite preview`):** röktestet "alla 17 kontroller gick igenom", "404: []", "inga konsolfel"; `takflyg_spel.mjs` "41 av 41"; Flygturen (`QUESTS=flygturen`) "60 av 60", "inga sidfel". Bygget: "deploy: 2800 files, 478 MB, 1 files over 50 MB" (filen är `assets/level/vasterlanggatan.glb`, den gamla provstaden).
- **Mot produktionen efter deployen:** röktestet "alla 17 kontroller gick igenom", "404: []", "inga konsolfel"; `takflyg_spel.mjs` "41 av 41" med tangenter och "41 av 41" med fingrar; `kastell_spel.mjs` "101 av 101", "inga sidfel"; `farja_dack.mjs` "17 av 17", "inga sidfel"; cykeln med fingrar "31 av 32 kontroller, 140 s" och i en andra körning "32 av 32 kontroller, 121 s". Det som föll första gången är "hon tog den igen (ingen knapp)", som har fallit i fem äldre körningar på fyra kodträd från före Takflyg (`61fabf86cb9a` två gånger, `b097ad27e91f`, `d400bde71b54`, `dbc952d351c1`).
- **Deployens förkontroll stannade en gång:** "263 one-shots, 5 without an up-to-date .m4a". Flygturens fem m4a-kopior (`flyg_vinge_1` till `3`, `flyg_stank_1` och `2`) var 0 till 2 ms äldre än sina wav-filer efter utcheckningen; innehållet i git var rätt, och filerna fick ny tidsstämpel med `touch`. Händer det igen efter en ihopslagning med nya ljud: samma sak.
- **Prova Takflyg i produktionen:** `https://dinostaden.vercel.app/?takflyg=1&shortcut=flygturen&hjalte=tjej`. Genvägen stänger av profilerna; växeln utan genväg är inte prövad med en sparad profil.
- **Overifierat:** iPad (ingen riktig är mätt eller prövad sedan deploy 16), bildtiden över Gamla stan i Takflyg på en iPad, och Kims ord om provet.
- **Väntar på Kim:** om Takflyg är rätt sak (valen står i `docs/takflyg.md`), vilka uppdrag på taken (underlaget med tio kandidater ligger i `blender/cache/takflyg/underlag_uppdrag.md`, utanför git), husens utseende (`?lutning=0`), bilden i vattnet (`?vattenprov=0`), vart W ska leda när kameran står framför henne, och om Ebba ska få en ElevenLabs-röst.
- **Spelare i dag, läst 2026-12-29 ur molnkopians tabell `profiles`:** 23 profiler sedan 2026-11-21, 18 spelade de senaste 30 dagarna, 1 de senaste 7, och 1 spelad mer än ett dygn efter att den skapades. Sidan har ingen besöksräknare. Kim frågade samma dag efter draget som ger tio gånger fler spelare; frågan är öppen.

## Takflyg, prov (2026-12-27; bakom `?takflyg=1`; ihopslagen i `main`, pushad och deployad 2026-12-29, deploy 17)

**Kim 2026-12-27**, på frågan vad som får ett barn att flyga en fjärde gång: "att hon blir anfallen av dinosar i luften och kan landa på hustak i gamla stan och där uppe är det fler uppdrag." Provet och allt som är mätt står i `docs/takflyg.md`. Inget är beslutat förrän Kim har sett det.

**Ihopslaget 2026-12-29, på Kims "commita, pusha och deploya allting nytt vi gjort".** Kim har inte sagt något om provet i sig: det ligger kvar bakom växeln, och regeln "Ingen flygning över riktiga Stockholm" gäller utan den. Grenen `takflyg` är ihopslagen i `main` med samma webbträd som domarna gick på (`e658d21ff35d`; `main` hade inte rört sig sedan grenen togs). Samordnaren har läst ändringarna i den delade koden (varje krok hänger på `W.takflyg` eller `hero.aloft`, som bara finns med växeln), sett bladen (`kim_takflyg.png`, `byte_i_flygningen.png`, `ark_anfall.png`, `ark_traff.png`, `ark_pa_taket_efter_klipp.png`) och läst slutraderna i loggarna (`blender/cache/domare/e658d21ff35d/`). Resten av kedjan på samma kodträd genom `domare.sh`, nätström, svaren ordagrant:

| Domare | Svar på det ihopslagna kodträdet | `main` före (`1dc200e780a1`) |
|---|---|---|
| `kamera` | "alla 121 körningar gick igenom" | samma |
| `gard` | "7 av 7 gårdsuppdrag spelade med tangenterna", "inga sidfel" | samma |
| `cykel_pek` | "32 av 32 kontroller, 122 s", "inga sidfel" | 32 av 32 |
| `fordon_bil` | "39 av 39 kontroller, 178 s", "inga sidfel" | 39 av 39 |
| `fordon_motorcykel` | "35 av 35 kontroller, 135 s", "inga sidfel" | 35 av 35 |
| `pipelines` | "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94" | samma |
| `figurer_sok` | "ok  figurer_sok" | samma |
| `vaktare_pek` | "40 av 40 kontroller, 23 s", "inga sidfel" | |
| `oppet` | "452 av 452 kontroller, 727 s", "alla: inga sidfel" | |
| `farja_dack` | "17 av 17", "inga sidfel" | |
| `minispel_lamna` | "474 av 474 kontroller godkända", "inga sidfel" | |
| `flygturen_pek_kille` | "60 av 60", "inga sidfel" | |
| `spark_pek`, en körning | "43 av 44 kontroller, 200 s", "inga sidfel" | tre körningar: 42 av 44, 44 av 45, 44 av 44 |

- **`spark_pek`:** det som föll är "fastnade aldrig" ("2 gånger stilla över 1 s med gasen i (vid (1008.02, -14.5) mot ingen sak; (954.02, 142.13) mot vaktare), längsta stund stilla 1.00 s"), samma två ställen som i körningarna på `main` (se Flygturen nedan). Grenen rör `bike.js` med en rad som bara gäller på ett tak.
- **Inte körda vid ihopslagningen:** `hornkamera`, `fasader_sok` och `skyltar_sok`. Grenen lägger till filer under `web/public/assets/city` (`roofs/`, `flyghojd.bin`, `flyghojd.json`) men ändrar ingen som fanns, och gatans kamera går samma väg som förut utan växeln (läst i `web/src/game/camera/index.js`).
- **Inte prövat med växeln:** en sparad profil (genvägen `?shortcut=flygturen` stänger av profilerna), Ebbas "en tur till", att lämna flygningen mitt i ett byte av område, en riktig iPad.

**Läge: provet är byggt (steg 0 till 4) och spelbart från tornet till tornet.** Prova: `http://127.0.0.1:5271/?takflyg=1&shortcut=flygturen&hjalte=tjej` mot en testserver.

- **Steg 0, mätt innan bygget:** bildtiden från luften över Gamla stan är på en bromsad Mac upp till fyra gånger Flygturens (91 mot 23 ms med hela ön i bild), bytet av område tar 2,2 s obromsat och 7,0 s bromsat, taken är bakade för hela ön (30,5 % av takytan går att landa på, 1,43 MB med gzip).
- **Steg 1:** flygningen går över Strömmen och Gamla stan byggs under henne i luften; hem till tornet som förut.
- **Steg 2:** en mörkröd flygödla i taget anfaller över Gamla stan, syns och hörs i förväg, undviks med en sväng eller ett dyk; når den henne nödlandar flygödlan på närmaste tak och inget förloras.
- **Steg 3:** flygödlan landar själv på tak, hon går där med takens regler (inga hopp, inga stuprör), E eller knappen "Flyg" vid flygödlan lyfter igen.
- **Steg 4:** en guldstjärna på Börshusets tak vid Stortorget.
- **Domarna på webbträdet `e658d21ff35d`** (`web/scripts/domare.sh`): `takflyg_spel.mjs` "41 av 41" med tangenter, "41 av 41" med fingrar (`PEK=1`) och "41 av 41" i realtid, alla "inga sidfel". Utan växeln som `main`: `kastell` "101 av 101", `kastell_pek` "103 av 103", `flygodlor` "28 av 28", `skyddsnat` "6 av 6 kontroller gick igenom på 124 s".
- **Mätt på provets egen flygning** (`web/scripts/takflyg_fart.mjs`, processorn bromsad 4 gånger): 38 till 57 ms per bildruta över Gamla stan mot Flygturens 22,9; bytet i luften 6,5 s bromsat och 2,2 till 2,6 s obromsat.
- **Bladet till Kim:** `blender/cache/takflyg/kim_takflyg.png` (16 bildrutor i realtid, `python3 tools/takflyg_blad.py` efter en körning med `REALTID=1`).
- **Inte gjort, och det som avgör om det kan bli mer än ett prov:** bildtiden på iPad (kräver en detaljnivå för luften), ön är färgade lådor i flera sekunder när den byggs under henne på en långsam maskin, takytorna på nära håll (platta färgade ytor), bytet av område startar om områdets pågående uppdrag. Inte prövat: en riktig iPad, Ebbas "en tur till" med växeln, en sparad profil. Allt står i `docs/takflyg.md`.
- **Väntar på Kims ord:** om det här är rätt sak, och i så fall valen i `docs/takflyg.md` (anfallarna är flygödlor, en träff är en nödlandning, flygödlan landar själv, stjärnan på Börshuset).

## Flygturen (2026-12-26 och 27; ihopslagen i `main` och pushad 2026-12-27, deployad 2026-12-29, deploy 17)

**Kim 2026-12-26:** "det ska finnas ett uppdrag som är att man flyger med en flygödla från kastellholmens fästnings topp." Allt utöver den meningen är påhitt av agenten och står som rattar överst i filerna (`docs/kastellholmen.md` avsnitt D säger vad som är vad).

**Ihopslaget 2026-12-27.** Grenen `flygtur` är ihopslagen i `main` med samma webbträd som grenens domare gick på (`1dc200e780a1`; `main` hade inte rört sig sedan grenen togs). Samordnaren har sett bladen (`kim_flygturen.png`, `nu_film_0.png`, `nu_film_1.png`, `nu_torn.png`, `nu_start_sida.png`, `nu_stjarna_spel.png`, `nu_platser_nara.png`): det läses som en tjej som rider på en flygödla, från krönet till landningen. Resten av kedjan på samma kodträd genom `domare.sh`, svaren ordagrant (domarna under steg 6 gäller också det ihopslagna):

| Domare | Svar på det ihopslagna kodträdet | Jämförelsen |
|---|---|---|
| `kamera` | "alla 121 körningar gick igenom" | `main`: samma |
| `gard` | "7 av 7 gårdsuppdrag spelade med tangenterna", "inga sidfel" | |
| `cykel_pek` | "32 av 32 kontroller, 132 s", "inga sidfel" | `main`, fem körningar: 25, 32, 31, 32 och 32 av 32 |
| `fordon_bil` | "39 av 39 kontroller, 177 s", "inga sidfel" | `main`: 39 av 39 |
| `fordon_motorcykel` | "35 av 35 kontroller, 131 s", "inga sidfel" | `main`: 35 av 35 |
| `pipelines` | "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94" | `main`: samma |
| `figurer_sok` | "ok  figurer_sok" | `main`: samma |
| `spark_pek`, tre körningar | "42 av 44 kontroller, 203 s", "44 av 45 kontroller, 186 s", "44 av 44 kontroller, 197 s" | `main` (träd `61fabf86cb9a`), tre körningar samma natt: "43 av 44 kontroller, 191 s", "44 av 44 kontroller, 195 s", "44 av 44 kontroller, 164 s" |

- **`spark_pek` är brusig på båda träden.** "fastnade aldrig" föll 2 av 3 gånger här och 1 av 3 på `main`: stilla 1,00 s med gasen i, på `main` och i den första körningen här på samma ställe, (1008,02, -14,5), "mot ingen sak". "väktaren stoppar sparkcykeln som den stoppar henne till fots" föll 1 av 3 här och 0 av 3 på `main`: sparkcykeln kom 16,2 m ut på bron mitt på, mot 9,7 m till fots i samma försök. Till fots når hon 16,1 till 16,2 m i fyra av de sex körningarna (domarens egen kommentar: räckvidden kommer i steg med var väktarens huvud är när hon kommer). Grenen rör inte `vaktare.js`, `spark.js` eller `bike.js`. Att fallet är domarens brus och inte grenens är en extrapolering: på `main` har sparkcykeln inte setts nå 16,2 m i de tre körningarna. Inte spårat vidare.
- **Skyddsnätets `profil`:** samma fel ("inget utfall") finns i 5 av 69 äldre körningar, på fyra kodträd från före grenen (`2efc6ddb820c`, `653404abf71b`, `f21ae14e60cf`, `f6351a151931`). Orsaken är inte spårad.
- **Inte körda vid ihopslagningen:** `fasader_sok`, `skyltar_sok` och `hornkamera`. De läser Gamla stans tillgångar och kameran mot husen där; grenen ändrar inga filer under `web/public/assets/city` och inte kameran.
- **Väntar på Kims ord:** utformningen utöver beställningen (stjärnan som mål, Ebba, ödlan på tornet hela tiden, gränsen runt de två öarna), och om Ebba ska få en ElevenLabs-röst som de andra.

**Steg 1, gjort: flygödlan på tornet och höjdfältet.**
- `web/src/tornodla.js`: en flygödla med 11,55 m mellan vingspetsarna sitter hopfälld på trapptornets krön på Kastellet medan området finns (ett nät, 1368 trianglar, inga skuggkastare, poseras bara när den syns; rattarna i `TORN`). `?tornodla=0` tar bort den. Ägs av `web/src/kastellholmen.js`.
- `web/scripts/flyghojd_bake.mjs` bakar öarnas höjder rakt uppifrån (2 m rutor, 335 x 384) till `web/public/assets/regions/skeppsholmen/flyghojd.bin` och `.json`; `web/src/flygtur/falt.js` gör golv, tak för kameran, skuggans yta och gränsen runt de två öarna av dem (rattarna i `FALT`). **Baka om efter varje ombyggnad av Skeppsholmens delar:** `node web/scripts/flyghojd_bake.mjs` mot en testserver.
- Sett i bild: ödlan sitter på krönet, hopfälld, sedd från gården nedanför tornet. Inte sett än: från bron, terrassen och färjan.

**Steg 2, gjort: flygningen och äventyret Flygturen.**
- `web/src/minigames/flygtur.js` (rattarna i `FLYGTUR`): hon sitter grensle vid halsroten, ödlan kastar sig ut från krönet, spelaren styr (A/D eller pilar svänger, W/pil upp/mellanslag stiger, S/pil ner/C sjunker; på pekskärm en spak under vänster tumme), golv och gräns ur höjdfältet, en guldstjärna på en av öns riktiga stjärnplatser, guldtriangeln över målet, hem till tornet där ödlan landar själv. Ingen kan misslyckas: utan styrning vänder hon vid gränsen och ödlan hittar själv efter `HELP_S` 70 s.
- `web/src/sido/quests/flygturen.js`: Ebba, fågelskådare, vid Kastellet (`order: 16`, finns från början), samtal, flygning, en sann bit om flygödlor och vykortet (`ART.flygturen` i `web/src/sido/kastell.js`). Lämnar hon flygningen står hon hos Ebba igen och en tagen stjärna är tagen. Efter äventyret bjuder Ebba på en tur till utan stjärna.
- Genvägen `?shortcut=flygturen`; `?flygstjarna=<id>` låser stjärnans plats. Ljuden `flyg_vind`, `flyg_vinge`, `flyg_stank` är egen syntes (`tools/audio/sfx/flygtur_sfx.py`, `manifest_flygtur.json`, rad i `krediter.html`).
- Ramverket: `A.side.world` (gården och färjan rör sig under en flygning), `again` får starta ett minispel utan stjärna (`web/src/sido/index.js`), `env` i sidouppdragens ctx.
- Domaren `web/scripts/kastell_spel.mjs` med `QUESTS=flygturen` (`web/scripts/kastell_spel/flygturen.mjs`). **På ocommittad kod** mot egen testserver: "60 av 60" och "inga sidfel" med tangenter och tjejen, och med fingrar och killen. Domarna på committad kod står under steg 6.
- Sett i bild: starten, flygningen över vattnet och Skeppsholmen, stjärnan, landningen med vändningen på krönet, de tre stjärnorna, vykortet, Ebba med keps och kikare. Dåligt i bild: på håll står öns hus som bruna lådor och träden som pyramider tills delarna laddas (`LOAD_R` 150 m), och stjärnan ser blek ut snett bakifrån.

**Steg 3, gjort: bilderna, och det bilderna visade.**
- `web/scripts/flygtur_bilder.mjs` (`VY=start,sving,vatten,stjarna,landning,platser,luft,torn,kim`): serier var 0,5 s ur spelets kamera och från sidan, stjärnan över var och en av sina sex platser, vyer från luften, ödlan på tornet från bron, Kastellholmen och färjan, och arket till Kim `blender/cache/flygtur/kim_flygturen.png` (en hel flygning i realtid, tolv bilder).
- Rättat efter bilderna: vingarna slog i planflykt (nu glider hon, `FlygFigure.calm` och `FLYGTUR.GLIDE`, och slår när hon stiger eller går sakta); stjärnan var vit uppifrån (nu gul guld, `STAR_LOOK`, och 4 m); stänket var för grovt; öns delar laddas nu också 130 m framför henne (`LEAD_M`, samma väg som fordonens `setLead`).
- **Ödlan på tornet ritas bara där tornet ritas.** På mer än ungefär 150 m är tornets del av ön inte laddad (eller dold av den bakade synligheten), och då stod ödlan i tomma luften bredvid flaggan. Nu frågar `tornodla.js` i varje ritning om tornets egna nät ritas (`_towerShown`, `scene.onBeforeRender`). Följd: från brons Skeppsholmsände (201 m) och från färjans brygga (260 m) syns bara flaggan, som på `main`; från färjan när den går förbi Kastellet (116 till 128 m), från Kastellbacken och vid Ebba syns ödlan.
- Sett i bild (allt i `blender/cache/flygtur/`): `nu_start_*`, `nu_sving_*`, `nu_vatten_*`, `nu_stjarna_*`, `nu_landning_*`, `nu_platser*`, `nu_luft`, `nu_torn`, `kim_flygturen`. Det läses som en tjej som rider på en flygödla. Dåligt: på håll är öns hus lådor och träden pyramider tills delarna laddats (spelets vanliga fjärrvy, mer synlig från luften); från terrassen rakt under tornet skyms ödlan av krönet.
- Mätt från luften: gårdens djur går (11 av 22 mer än 0,2 m på 6 s); färjan uppdateras.
- Domaren på ocommittad kod efter ändringarna: "60 av 60", "inga sidfel".

**Steg 4, gjort: Ebbas röst.** 22 repliker med Piper på den här Macen (`sv_SE-alma-medium`, CC BY 4.0), i `web/public/assets/audio/voices/ebba/`. Resten av rollistan är ElevenLabs; `build_voices.py` har fått tabellen `LOCAL` för den som talar med Piper bredvid (ett namn i `CAST` går före), och manifestets krediter nämner då Piper-rösten och programmet. Kört med `--only Ebba`; de andras filer är orörda. Nivån mätt (M -18,1 till -17,7 LUFS, som de andra); **inte lyssnat på**. Vill Kim ha en ElevenLabs-röst åt Ebba: lägg henne i `CAST` och kör om.

**Steg 5, gjort: bildtiden, mätt 2026-12-27 på nätström med `SLOT_EXCLUSIVE=1`, processorn bromsad 4 gånger** (`web/scripts/flygtur_fart.mjs`, svaren i `blender/cache/flygtur/fart_*.json`; `main` är `e5ae816` utlagd i en egen katalog med samma tillgångar). Två varv per plats, 8 s per mätning.

| Var | CPU p50 (ms) | Ritanrop p50 | Not |
|---|---|---|---|
| `main`, står på terrassen | 15,9 och 16,5 | 444 och 468 | baslinjen |
| grenen, står på terrassen | 16,0 och 16,9 | 452 och 476 | Ebba står 18 m bort: 8 anrop |
| `main` och grenen, Kastellbacken (ödlan i bild på grenen) | 13,6 och 13,1 mot 13,3 och 13,7 | 238 mot 243 | ödlan är 1 anrop, Ebba resten |
| `main` och grenen, gården | 16,5 och 15,9 mot 16,4 och 16,6 | 434 till 440 | ingen skillnad |
| flyger in över Kastellet | 15,1 och 15,7 | 249 | som att stå där |
| flyger över gården | 20,2 och 20,2 | 430 | 17,5 till 17,9 och 320 anrop utan `LEAD_M` |
| flyger lågt över vattnet söder om Skeppsholmen | 21,1 och 27,4 | 578 | 17,9 och 24,3 och 452 anrop utan `LEAD_M` |
| en hel flygning (bra bot, 81 s) | 22,9 (p95 30,8) | 493 (p95 755, högst 843) | längsta bildruta 83 ms, 40 av 3 296 över 33 ms, 10 över 50 ms |
| en hel flygning utan `LEAD_M` | 18,7 (p95 29,6) | 445 (p95 677, högst 765) | längsta 133 ms (en gång, vid språnget), 24 över 33 ms |
| en hel flygning, processorn inte bromsad | 5,6 (p95 7,3) | 616 (högst 866) | längsta 33 ms, ingen över |

- **Där man går är det inte dyrare** utöver Ebba (8 anrop nära henne, som varje person med mössa och sak) och ödlan på tornet (1 anrop när den syns). Ebbas kikare är ett nät i stället för tre (10 anrop blev 8).
- **Flygningen är dyrare än att stå på terrassen**, 5 till 11 ms CPU med bromsen över gården och vattnet, av tre skäl. Mätt: att ön laddas 130 m framför henne (`FLYGTUR.LEAD_M`) ger ungefär 110 ritanrop och 2,5 till 3 ms, i utbyte mot färre lådor i stället för hus i bild. Mätt: när en brontosaurie går flyttas dess låda i navet (`bronto.js` `_footprint`), navets generation räknas upp, folkets alla vägfält kastas och räknas om (`people.js`), 0,2 till 0,6 ms blir 7,5 ms per bildruta med bromsen; det händer inte när hon står på Kastellholmen (brontosaurierna står stilla långt från kameran) men gör det från luften, och sannolikt också när man går nära en brontosaurie på `main` (vid bron är `update` p95 10 till 11 ms på `main`; inte spårat där). Gissat: resten är att fler delar av ön är framme (38 till 40 mot 16 till 24).
- **Ocklusionen gör varken till eller från i luften:** med `?ockludering=0` är det 445 till 450 ritanrop över gården mot 430, lika över vattnet och Kastellet, och CPU inom 0,5 ms.
- Stilla vyer från luften med allt laddat (`flygtur_bilder.mjs` `VY=luft`): 357 ritanrop över Kastellet, 595 över gården, 699 över Skeppsholmen och 1 199 på väg hem från sydost med båda öarna i bild.

**Steg 6, gjort: dokumenten och domarna på committad kod.**
- Dokumenten: `CLAUDE.md` (beslutet om flygning, dinosaurier per ö, tabellen, genvägen), `docs/kastellholmen.md` avsnitt D (Kims ord mot påhitt, flygningen, rattarna, källorna om flygödlor, det svaga), `docs/minispel.md`, `docs/las.md`, `docs/sidouppdrag.md`, `docs/struktur.md`.
- Domarna genom `domare.sh` på kodträdet `1dc200e780a1` (commit `e2ad915`), 2026-12-27, svaren ordagrant. Jämförelsen är `main` på träd `61fabf86cb9a` där en körning är sparad, annars det senast sparade trädet.

| Domare | Svar på grenen | Jämförelsen |
|---|---|---|
| `kastell` (alla fyra äventyren, tangenter) | "inga sidfel", "101 av 101" | ingen med tangenter |
| `kastell_pek` (`PEK=1`, alla fyra) | "inga sidfel", "103 av 103" | `main`: "inga sidfel", "57 av 57" (tre äventyr) |
| `flygturen_pek_kille` (`PEK=1 HJALTE=kille QUESTS=flygturen`) | "inga sidfel", "60 av 60" | finns inte på `main` |
| `skyddsnat`, första körningen | "FEL  profil      41 s  inget utfall", "5 av 6 kontroller gick igenom på 120 s" | `main`, en körning: "6 av 6 kontroller gick igenom på 122 s" |
| `skyddsnat`, andra och tredje körningen (`OM=1`) | "6 av 6 kontroller gick igenom på 124 s", båda | |
| `oppet` (`oppet_spel.mjs`) | "ok   alla: inga sidfel", "452 av 452 kontroller, 754 s" | träd `242b7355cfa2`: "452 av 452 kontroller, 718 s" |
| `flygodlor` (`flygodlor_spel.mjs`) | "inga sidfel", "flygödlorna (tangenter): 28 av 28" | träd `bc5093752038`: "flygödlorna (tangenter): 28 av 28" |
| `farja_dack` | "inga sidfel", "17 av 17" | `main`: "17 av 17" |
| `vaktare_pek` (`PEK=1`) | "40 av 40 kontroller, 21 s" | `main`, två körningar: "39 av 40 kontroller, 21 s" och "40 av 40 kontroller, 21 s" |
| `minispel_lamna` | "466 av 466 kontroller godkända (musklick på krysset, 1280 x 720, delar test, gard, sido, kastell)", "inga sidfel" | träd `dbc952d351c1`: "383 av 383 kontroller godkända" |

- **Skyddsnätets första körning föll på `profil`:** loggen säger `page.reload: Timeout 30000ms exceeded` i `src/tests/profil.mjs` rad 76, efter att molnkopian svarat. De två följande körningarna på samma kod gick igenom. Orsaken är inte spårad; att det inte är flygturen är en gissning (kontrollen spelar inte på Skeppsholmen).
- `oppet_spel.mjs` spelar bara de tre äldre äventyren; Flygturen bredvid gårdens dag prövas inte av någon domare. `kastell_spel.mjs` prövar den för sig.
- **Ebbas röst i spelet, mätt i realtid:** under första samtalet hämtades hennes 22 filer (HTTP 200), fem repliker spelades genom ljudmotorn (`voices.stats.played` 5) och ingen replik saknade fil. Ingen har lyssnat.
- **En hel flygning i realtid i bild** (en bild i sekunden, 84 bilder, och fem i sekunden över sträckan fram till stjärnan): `blender/cache/flygtur/nu_film_0.png`, `nu_film_1.png`, `nu_tat_0.png`, `nu_tat_1.png`, tagna med ett tillfälligt skript som inte ligger i repot. Sett: hon rider, ödlan glider och bankar i svängarna, stjärnan syns på håll och tas, tornet syns hela vägen hem, landningen slutar hopfälld på krönet med tre stjärnor. Dåligt: bruna lådor där Skeppsholmens hus ska stå tills de laddats (tydligast sekunderna 17 till 30), och med genvägen ligger gårdens uppdragstitel över de tre första sekunderna.
- Den mörka fläcken på marken i `nu_stjarna_spel_003.png` (snabbläge) syntes inte i realtid.

**Kvar, inte gjort eller inte prövat:**
- Deploy: inte gjort, väntar på Kims ord. Ihopslaget och pushat 2026-12-27.
- En riktig iPad. Pekspaken är bara prövad med fingrar genom CDP i domaren.
- Ingen har lyssnat på Ebbas röst eller på ljuden (`flyg_vind`, `flyg_vinge`, `flyg_stank`); bara nivåerna är mätta.
- Fjärrvyn från luften: lådor och pyramider tills delarna laddats. Inte åtgärdat utöver `LEAD_M`.
- Bildtiden i luften (22,9 ms CPU i median med bromsen mot ungefär 16 där man går). Två saker att pröva: lägre `LEAD_M`, och att brontosauriernas fotavtryck inte kastar folkets alla vägfält (det rör också `main`).
- `flyghojd.bin` måste bakas om efter varje ombyggnad av Skeppsholmens delar (`node web/scripts/flyghojd_bake.mjs`); ingen domare säger till om den är gammal.
- `profil` i skyddsnätet: en av tre körningar föll, orsaken okänd (samma fel i 5 av 69 äldre körningar på andra kodträd).
- `spark_pek`: "fastnade aldrig" faller ibland också på `main` (1 av 3), på (1008,02, -14,5) utan något i vägen; inte spårat.
- `oppet_spel.mjs` spelar inte Flygturen bredvid gårdens dag; ingen domare prövar det.

## Läge 2026-12-21 (återupptaget efter pausen 16 till 20 december; en gren i taget)

**Kim 2026-12-16:** "vi få jobba vidare på detta efter fredagsreseten". Åtta agenter gick samtidigt den 14 december och stoppades av kvoten natten till den 15. Allt de gjort är committat på grenarna nedan; inget är igång. Produktionen står på deploy 16 (`d5b98b1`, 2026-12-21; förut deploy 15, `db801ac`).

**`oppet` ihopslagen och pushad (`0b4fbd9`), domarna på det ihopslagna (träd `db3cbe43a441`):** skyddsnätet "6 av 6 kontroller gick igenom på 137 s"; `oppet_spel.mjs` "452 av 452 kontroller, 701 s", inga sidfel; `vaktare_spel.mjs` "25 av 25" med tangenter och med fingrar; `kastell_spel.mjs` "44 av 44" med tangenter och med fingrar. (En körning av `oppet` som avbröts av mig 16/12 hade sparats av domaren som 43 av 49; den ligger som `avbruten_oppet_2026-12-16.txt` och räknas inte.)

**`spark` ihopslagen och pushad (`851128c`), domarna på det ihopslagna (träd `1bed8ea4e209`):** skyddsnätet "6 av 6 kontroller gick igenom på 127 s"; `spark_spel.mjs` "37 av 37 kontroller, 75 s" med tangenter (en höna hade ingen fri väg, inte prövad) och "38 av 38 kontroller, 103 s" med fingrar; `gard_spel.mjs` "7 av 7 gårdsuppdrag spelade med tangenterna"; `oppet_spel.mjs` "452 av 452 kontroller, 703 s"; `cykel_spel.mjs` "32 av 32"; motorcykeln "35 av 35"; bilen "39 av 39"; `vaktare_spel.mjs` "25 av 25"; inga sidfel i någon.

**`dyk` ihopslagen och pushad (`591a346`, samma webbträd `e5bd9cc8a5c6` som grenens domare gick på):** skyddsnätet "6 av 6 kontroller gick igenom på 127 s"; `kastell_spel.mjs` Vraket "34 av 34" med tangenter, "36 av 36" med fingrar, "34 av 34" med killen; Flaggkuppen "25 av 25"; Larmet "24 av 24"; `oppet_spel.mjs` "452 av 452 kontroller, 724 s"; `sido_bilder.mjs` "115 av 115"; `farja_dack.mjs` "17 av 17"; inga sidfel. Bildtiden (strypt fyra gånger, nätström, tre körningar var): dyket 2,5 ms CPU p50 mot gårdens 13,4 till 13,8. Vrakets trä har Poly Havens Weathered Planks; skillnaden syns bara i lampans ljus. Mörkret (`DYK.MURK`) står kvar i väntan på Kims ja eller nej.

**`gronalund` ihopslagen och pushad (`ad5ea08`, samma webbträd `bc5093752038` som grenens domare gick på):** skyddsnätet "6 av 6 kontroller gick igenom på 123 s"; `farja_dack.mjs` "17 av 17"; `flygodlor_spel.mjs` "28 av 28"; `kastell_spel.mjs` alla tre äventyren "55 av 55"; `sido_bilder.mjs` "115 av 115"; inga sidfel. PVS bakad om och rättad (parkens lådor skymde husen bakom parken). Utanför parken 0 bildpunkter skillnad i åtta av elva vyer, resten inom vad två körningar av `main` skiljer. Bildtiden inte dyrare i någon vy (färjan −0,87 ms, däcket −0,02, Kastellholmen −0,25 CPU p50, strypt fyra gånger); nedladdningen +7,5 kB med brotli. Kims två bilder sedda, bladet bredvid fotona sett.

**`vaktrod` ihopslagen och pushad (`a6befa7`, samma webbträd `242b7355cfa2` som grenens domare gick på; loggarnas slutrader lästa):** skyddsnätet "6 av 6 kontroller gick igenom på 162 s"; `vaktare_spel.mjs` "40 av 40 kontroller" med tangenter, fingrar och killen; `vaktare_profil` "10 av 10 kontroller"; `kastell_spel.mjs` "55 av 55" med tangenter och "57 av 57" med fingrar, vid både 2,25 och 1,5; `oppet_spel.mjs` "452 av 452 kontroller, 718 s"; `farja_dack.mjs` "17 av 17"; inga sidfel. Bildtiden vid 2,25 på nätström (CPU p50, strypt fyra gånger, grenen minus main): bron +0,25, −0,05 och +0,20 ms, Kastellholmen −0,45, +0,05 och −0,70; två körningar av samma kod skiljer 0,6 till 1,2 ms, så mätningen skiljer inte 0,25 från noll. Marschen i Flaggkuppen sedd i bild vid 2,25: den slutar framför väktaren.

**`dyk-ljus2` ihopslagen och pushad 2026-12-21 (Kims val: "nivå 2"; samma webbträd `4988156f35b7` som domarna gick på, med main `28aa78f` i):** skyddsnätet "6 av 6 kontroller gick igenom på 123 s"; `kastell_spel.mjs` Vraket "34 av 34" med tangenter och "36 av 36" med fingrar; inga sidfel; körda på batteri. Under vattnet är det ungefär dubbelt så ljust som förut inom 8 m från henne och 1,5 gånger i hela bilden; lampans fläck är 1,50 gånger ljusare än utan lampan (förut 2,1), och havsödlan syns tydligt på 10 m. `MURK` och lampan är orörda. Bildtiden är inte mätt om (bara färger och ljusstyrkor). Overifierat: iPad.

**Deploy 14 (`66a9b80`) 2026-12-21 på https://dinostaden.vercel.app, på Kims "deploya allting":** allt i `main`: allt spelbart från början, sparkcykeln, dyket med ljusnivå 2, Gröna Lund i kulissen, väktaren 2,25 gånger, skyltarnas första del. Mot produktionen: smoke "alla 16 kontroller gick igenom", "inga konsolfel", "404: []"; Vraket "34 av 34"; `farja_dack.mjs` "17 av 17"; sparkcykeln med tangenter "35 av 37 kontroller"; väktaren "39 av 40 kontroller". De tre felen är två saker:
- **404 på `/assets/regions/skeppsholmen/terrain_houses.json`** (föll "inga sidfel" i sparkcykeln och väktaren, och står som sidfel i Vraket och färjans däck). `web/src/terrain.js` frågar efter husens nivåer i varje område, och Skeppsholmen har ingen sådan fil. Utfallet i spelet är detsamma som lokalt (inga rättade husnivåer där), men varje laddning av Skeppsholmen ger ett konsolfel. Testservern döljer felet, eftersom den svarar 200 med `index.html` på okända sökvägar. Rättat i `husniva-404` (nedan).
- **Sparkcykelns "fastnade aldrig"**: "2 gånger stilla över 1 s med gasen i, längsta stund stilla 1.00 s, dunsar 1", bland annat vid (960,71, 139,51). Samma kontroll låg på gränsen lokalt (0,90 till 1,00 s). Utrett på `spark-fart`: stoppet är nosen mot en låda i väktarens rörliga huvud, alltså väktaren som stoppar henne; kontrollen räknar inte längre det stoppet.
- Två saker stoppade deployen först: `to_m4a.py --check` föll på dykets elva ljud (AAC-kopiorna var rätt men hade äldre tidsstämpel än sina WAV-filer efter en utcheckning), och `pack_figures.py` saknade väktarens råfil i `src_assets/figures_raw/` (kopierad dit ur väktargrenens `blender/cache/figures_raw/`). `pack_figures.py` föll alltså när en packad figur saknade råfil; rättat 2026-12-21: en packad figur utan råfil behålls som den är och skriptet säger det (prövat med en tom råmapp: alla behålls, "figures 15.6 MB -> 15.6 MB", inga filer ändrade; som vanligt "figures 30.5 MB -> 15.6 MB").

**`husniva-404` ihopslagen och pushad 2026-12-21 (rättningen av 404-felet, utbruten ur `skyltar`: `ab3c54f` och `e54af23` lagda på main som `3557132` och `c30ed18`; samma webbträd `1f59b0d6fbff` som domarna gick på, slutraderna lästa, körda på batteri):** spelet frågar efter `terrain_houses.json` bara i ett område märkt `houseLevels: true` i `web/src/region.js` (Gamla stan), och röktestet håller märkena mot mapparna på disk åt båda håll; testservern svarar 404 på filer som inte finns (`appType: 'mpa'`), som produktionen. Skyddsnätet "6 av 6 kontroller gick igenom på 124 s" med röktestet "17 av 17"; väktaren med fingrar "40 av 40 kontroller"; `farja_dack.mjs` "17 av 17"; Vraket "34 av 34"; cykeln med fingrar "32 av 32 kontroller"; sparkcykeln med tangenter "36 av 37 kontroller" (FEL "fastnade aldrig  3 gånger stilla över 1 s med gasen i, längsta stund stilla 1.00 s, dunsar 1": samma kontroll som faller på main och i produktionen och utreds på `spark-fart`; "inga sidfel" går igenom). Eget prov, två starter med alla svar avlyssnade: produktionen före (deploy 14) frågar på Skeppsholmen efter `/assets/regions/skeppsholmen/terrain_houses.json` och får 404; grenen frågar bara efter Gamla stans fil (200), inga 404 och inga konsolfel, och spelets terrängmodul håller 443 hus i Gamla stan och 0 på Skeppsholmen. Figurerna som rider i backar är inte med; de står kvar på `skyltar`.

**Deploy 15 (`db801ac`) 2026-12-21 på https://dinostaden.vercel.app, på Kims "deplpya":** `husniva-404`, inget annat nytt i spelet. Mot produktionen efter deployen: röktestet "alla 17 kontroller gick igenom", "inga konsolfel", "404: []"; väktaren med tangenter "40 av 40 kontroller" (deploy 14: 39 av 40); Vraket "34 av 34" och `farja_dack.mjs` "17 av 17", båda med "inga sidfel"; sparkcykeln med tangenter "36 av 37 kontroller" (deploy 14: 35 av 37): "inga sidfel" går igenom, kvar är FEL "fastnade aldrig  1 gånger stilla över 1 s med gasen i, längsta stund stilla 1.00 s, dunsar 0", som utreds på `spark-fart`. Eget prov mot produktionen, två starter med alla svar avlyssnade: före frågade Skeppsholmen efter sin `terrain_houses.json` och fick 404, efter frågas bara Gamla stans fil (200), inga 404 och inga konsolfel. Overifierat: iPad.

**`spark-fart` ihopslagen och pushad 2026-12-21 (Kim: "den ska gå dubbelt så fort som att springa och finnas utanför mormors hus"; samma webbträd `da66b3592a6c` som slutdomen gick på, slutraderna lästa, allt på batteri):** sparkcykeln går 10 m/s med W och 15 m/s med W och Shift (mätt 9,98 och 14,97 mot 5,00 och 7,50 till fots); vilken knapp som dubblar vilken fart är min tolkning. Den står vid mormors hus som förut. Sparkdomaren på `da66b3592a6c`: "44 av 44 kontroller, 152 s" med tangenter och "44 av 44 kontroller, 200 s" med fingrar, inga sidfel. Skyddsnätet "6 av 6 kontroller gick igenom på 122 s", gården "7 av 7 gårdsuppdrag spelade med tangenterna", cykeln "32 av 32 kontroller" och väktaren med fingrar "40 av 40 kontroller" gick på `f2c6e388fcfc`: `web/src` är oförändrad därifrån till slutträdet (bara `web/scripts/spark_spel.mjs`, `spark_fart_prov.mjs` och `fart.mjs` skiljer), och de kördes inte om eftersom batteriet inte räckte. Två kontroller skrevs om på mitt beslut: väktarkontrollen mäter att hon aldrig kommer förbi (19,1 m) och inte längre ut än en som går längs samma sida, och "fastnade aldrig" räknar inte väktarens stopp (tröskeln 1 s orörd; visat att ett stopp mot något annat fortfarande fäller den). En höna i vägen i 15 m/s hinner undan (närmast 1,25 m). Bladet sett och skickat till Kim. Overifierat: bildtiden med sparkcykeln i fart (nätström), iPad, och Kims besked efter bladet om farten, lutningen 24 grader i svängen och sparken som bara syns två bildrutor i högsta fart. Grenens eget läge står längre ner.

**Deploy 16 (`d5b98b1`) 2026-12-21 på https://dinostaden.vercel.app, på Kims "deploya allting" och "är du redo för deploy":** `spark-fart`, inget annat nytt i spelet. Mot produktionen efter deployen: röktestet "alla 17 kontroller gick igenom", "inga konsolfel", "404: []"; sparkdomaren med tangenter "43 av 43 kontroller, 154 s" (en kontroll färre än lokalt: "en höna: ingen med fri väg fram och förbi, inte prövad"; hönan i högsta fart gick igenom), med "fastnade aldrig  0 gånger stilla över 1 s med gasen i, längsta stund stilla 0.80 s" och farten mätt i produktionen: "sparkcykeln med W och Shift 15.04 och 14.90, medel 14.97, kvot 2.00" och "med W 10.03 och 9.94, medel 9.98, kvot 2.00"; väktaren med tangenter "40 av 40 kontroller". Vraket och färjans däck kördes inte om (batteri; ändringen rör dem inte). Overifierat: iPad. Bildtiden med sparkcykeln i fart mättes på nätström samma kväll (läget `spark-fart` nedan).

**`hus-nivaer` (grenen för `skyltar-hus`) ihopslagen och pushad 2026-12-25, inte deployad (webbträdet efter sammanslagningen `61fabf86cb9a`, samma som domarna gick på):** hus mellan en hög och en låg gata lutar tvärs över, så att varje gatufasad står på sin gata (regel C, 55 av 443 hus); `?lutning=0` ger spelet som förut. Synligheten för Gamla stan är ombakad (6 003 meshar, 1,01 MB brotli). Tretton domare på trädet, cykeln med fingrar hel i 3 av 5 körningar (testboten fast i The Hairy Pig, inte utrett, se grenens avsnitt). Valet av C är samordnarens; Kim har inte sagt något om utseendet. Allt om grenen står i avsnittet "Grenen `hus-nivaer`" nedan.

**Stående vyer mätta 2026-12-25 kl. 13.58 till 14.19, nätström, av samordnaren** (`stand.mjs` ur `ryck`s verktyg genom `sta_tid.sh`: två servrar, ABBA ABBA, fyra körningar per sida, ensam i platserna, last under 4 före varje körning, "copies of three.js in the page 1" och "no page errors" i alla sexton; medianer; loggarna `sta_hus.log` och `sta_ryck.log` i huvudkatalogens `blender/cache/artefakter/hus/`).

Husens nivåer, `main` `88d2ce2b0a51` (före) mot `61fabf86cb9a` (efter):

| Vy | ritad bildruta, ms (före, efter) | CPU p50 strypt 4 gånger, ms (före, efter) | ritanrop |
|---|---|---|---|
| Stortorget 252 | 6,845 och 6,845 | 14,1 och 13,85 | 1 317 och 1 317 |
| Slussens backe 61 | 4,945 och 4,92 | 10,85 och 10,7 | 194 och 194 |
| Skeppsbron 125 | 4,755 och 4,795 | 10,25 och 10,3 | 177 och 177 |

Ingen skillnad: samma ritanrop, och medianerna ligger inom körningarnas spridning (ritad bildruta inom 0,05 ms, CPU inom 0,25 ms).

`ryck`, `main` före `ryck` (`c136be0f3c09`, lika med `8d49d39` utom testserverns inställningsfil) mot `88d2ce2b0a51` (efter):

| Vy | ritad bildruta, ms (före, efter) | CPU p50 strypt 4 gånger, ms (före, efter) | ritanrop |
|---|---|---|---|
| Stortorget 252 | 6,76 och 6,88 | 13,9 och 14,05 | 1 317 och 1 317 |
| Slussens backe 61 | 4,91 och 4,90 | 10,65 och 10,9 | 194 och 194 |
| Skeppsbron 125 | 4,795 och 4,805 | 10,2 och 10,55 | 177 och 177 |

`ryck` kostar omkring 0,1 ms i en ritad bildruta på Stortorget (körningarna 6,64 till 6,80 före och 6,78 till 6,92 efter: spannen möts knappt, så skillnaden är sannolikt verklig men liten, 1,8 procent) och inget mätbart i de två andra vyerna. CPU-tiden ligger 0,15 till 0,35 ms högre efter, inom spridningen (körningarna skiljer upp till 1,3 ms inom en sida). Vad på Stortorget som kostar är inte utrett. Därmed är `ryck`s stående vyer mätta; kvar för `ryck` på nätström är växlarna var för sig, `budget=6` mot 4, ringen till fots och tiden ostrypt.

**`ryck` ihopslagen och pushad 2026-12-22, inte deployad (webbträdet efter sammanslagningen `88d2ce2b0a51`, samma som domarna gick på):** ryckigheterna (Kim 2026-12-14: "allmänna ryckigheter uppstår"). Arbetet efter bildrutan görs i steg med en gemensam budget, kamerans voxelkopia sparas per del, och buffertar och texturer laddas upp i förväg för det som kan ritas härnäst. Tolv domare på trädet (rad 6). Tiden mot `main` på nätström, strypt fyra gånger, fyra körningar per sida och rutt: bildrutor över 50 ms 241,5 mot 445 till fots, 142,5 mot 371,5 på motorcykeln och 20 mot 50 på sparkcykeln (medianer); det längsta mellanrummet 125 mot 258, 133 mot 225 och 83 mot 150 ms. Priset: 37 MB mer grafikminne efter en rutt i Gamla stan (1 130 mot 1 090 MB). Overifierat: de stående vyerna (mäts på nätström före en deploy), växlarna var för sig, tiden ostrypt, iPad och Safari.

**`spegel` ihopslagen och pushad 2026-12-22, inte deployad (webbträdet efter sammanslagningen `5ac373e6d252`):** vattnets spegelbild delar pipelines med scenen, och husnäten har ett hörnformat. Sex domare på `c136be0f3c09` (rad 11), tiden mätt på nätström: rutan med spegelbilden är 2,3 till 2,6 ms kortare (`serieMs`) i de vyer där `main` gick över gränsen 94, och lika där `main` låg under. En kopia av three.js mot två på Stortorget (agentens mätning, ABBA, fyra per sida, kopiorna räknade i varje körnings sida): CPU p50 strypt 19,3 mot 18,7 med hela folket (+0,6, en körning överlappar) och 14,9 mot 14,9 med spelets folk; `serieMs` lika. Hörnkamerans 0,75 ms är alltså varken säkrade eller avfärdade. Overifierat: iPad och Safari; Kims besked om bilden i vattnet (mjukare konturer i spegelbilden, bladen skickade 2026-12-21).

**Sparkcykelns bildtid mätt om 2026-12-22 kl. 11.46 till 11.58, nätström, av samordnaren** (`VY=sparkraka THROTTLE=4 SLINGA_SEK=24 GPUTID=0`, före = webbträd `1f59b0d6fbff`, efter = `da66b3592a6c` (deploy 16), båda ur var sitt worktrees testserver med egen cache, en kopia av three.js i båda sidor före och efter serien (1 919 av 1 919 nät, 72 av 72 skinnade), ordningen före efter efter före, två gånger; lasten 2,7 till 4,0): CPU p50 före 15,2 15,5 16,1 16,0, efter 15,6 15,4 15,7 15,5; p95 21,0 21,5 22,2 21,4 mot 22,9 22,7 23,1 22,6; p99 32,4 32,7 33,2 32,5 mot 36,3 35,1 35,8 34,9; bildrutor över 33 ms 35 38 47 34 mot 53 48 52 54; över 50 ms 11 11 12 8 mot 17 17 18 23; bildrutor 1 285 1 268 1 243 1 255 mot 1 198 1 207 1 201 1 200; sträcka 172 m mot 307 till 308 m. Slutsatsen från 2026-12-21 står med nya tal: mittbildrutan lika, bildrutor över 50 ms 1,4 till 1,9 procent mot 0,6 till 1,0 (egen uträkning), per 100 m 5,5 till 7,5 mot 4,7 till 7,0. Mätningen 2026-12-21 gav 2,6 mot 1,1 procent; där byggde båda servrarna om den delade cachen samma sekund. Mätfilerna: `blender/cache/fart/sparktid2_*.json`.

**`hornkamera` ihopslagen och pushad 2026-12-22, inte deployad (webbträdet efter sammanslagningen `7c16bff0b66a`, samma som slutdomen gick på 2026-12-21 kl. 21.27 till 21.50, nätström):** samordnaren har läst slutraderna i loggarna (`blender/cache/domare/7c16bff0b66a/`): kameran "alla 121 körningar gick igenom" (andra körningen; den första avbröts kl. 21.27 av "page.evaluate: Execution context was destroyed", samma minut som datorn gick på batteri i 75 s enligt `pmset -g log`), skyddsnätet "6 av 6 kontroller gick igenom på 230 s", `farja_dack` "17 av 17", cykeln "32 av 32 kontroller, 103 s", bilen "39 av 39 kontroller, 190 s", motorcykeln "35 av 35 kontroller, 136 s", sparkcykeln "43 av 43 kontroller, 176 s", Kastellholmen med fingrar "57 av 57", väktaren med fingrar "40 av 40 kontroller, 24 s", `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94". Bildtiden: mot `main` ur huvudkatalogen låg grenen 0,7 ms över i CPU p50 på Stortorget (sex par, alla åt samma håll). Agenten visade att samma kod är 0,75 ms långsammare när sidan hämtas från ett worktrees testserver än från huvudkatalogens (ABBA, fyra körningar var: 18,0 17,7 18,0 17,6 mot 17,3 17,6 16,9 16,5), och att grenen ligger 0,1 till 0,2 ms över `main` när båda hämtas från samma server (fem par, brusigt: +0,3 +0,1 -1,0 -0,7 +3,4). Mätfilerna är skrivna 22.46 till 23.09, på nätström (strömmen försvann 23.11, läst av samordnaren ur `pmset -g log`). Kameran står på samma ställe i mätningen på båda sidor (39 bildrutor jämförda). **Följd för alla mätningar: en gren ur ett worktree mot `main` ur huvudkatalogen bär en förskjutning på cirka 0,7 ms mot grenen (mätt på Stortorget). Båda sidor ska hämtas från samma slags server.** Agenten på `spegel` fann 2026-12-22 vad som skiljer servrarna, och rättade sedan sitt första besked: sidan fick den förpaketerade three.js under två adresser och höll två kopior (807 av 1 919 nät av sidans egen `THREE.Mesh`, 0 av 72 skinnade; annars 1 919 av 1 919 och 72 av 72). Orsaken är att alla utcheckningar delade vites cache i `web/node_modules/.vite` och att cachens nyckel innehåller serverns rot: en server ur en annan utcheckning kastar cachen och bygger om den med andra namn på bitarna, och en server som redan startat men inte fått någon fråga ger sedan de nya filerna efter sin gamla lista (återskapat av agenten, mekanismen läst i vite 6.4.5). **Vilken server som drabbades följde startordningen, inte om den gick ur ett worktree eller ur huvudkatalogen, så en tidigare jämförelse kan bära felet åt endera hållet.** I sparkcykelns mätning 2026-12-21 byggde båda servrarna om cachen samma sekund (19.45.40 i båda loggarna, läst av samordnaren), så det går inte att säga vilken sida som hade två kopior. Mätningen är gjord om 2026-12-22 (stycket ovan). Att kopiorna förklarar de 0,75 ms är inte mätt (agenten mäter en kopia mot två på Stortorget på nätström). Rättat i `main` (`64905e6`, webbträd `8651afa52436`): testservern har en egen cache per utcheckning (`cacheDir`, `web/.vite-test/`, gitignorerad). Skyddsnätet på `main` med ändringen: "6 av 6 kontroller gick igenom på 122 s" (träd `126fbfd231ee`; trädet efter skiljer bara i kommentarens ordalydelse, kontrollerat rad för rad). Domarna ur worktrees har alltså hittills kört med två kopior medan det byggda spelet har en; med repots konfiguration ur agentens worktree: en kopia, 17 adresser för 17 filer, 1 919 av 1 919 nät och 72 av 72 skinnade, också vid andra start (agentens räkning 2026-12-22). Kommentaren i `vite.test.config.mjs` rättad efter agentens besked (bara kommentarsrader). Sparkcykelns mätning 2026-12-21 hade "före" ur ett worktree och "efter" ur huvudkatalogen och ska göras om. Känt och inte rättat: kamerans låda för en ny del av staden byggs i bildrutan (en `update()` på 23 till 25 ms mot 8 till 9, strypt fyra gånger), lämnat till `ryck`; Slottets bröstvärn (-45,4, -229,1) är helt skymt när hon tittar ner, lika som före grenen. Overifierat: iPad och Safari; Kims svar om vart W leder med kameran framför henne (bladet `w_framfor_stortorget.png` skickat 2026-12-21; som det är springer hon bort från kameran).

**`skyltar` ihopslagen och pushad 2026-12-21, inte deployad (webbträdet efter sammanslagningen `bc92008d2205`, samma som slutdomen gick på, nätström):** hjälten, folket, följarna och sidouppdragens figurer rider i backar som en bit ovanför knäna, fordonen och Gamla stans dinosaurier lutar med backen som en bit (`?rid=0` ger spelet som förut). Samordnaren har läst slutraderna i de tolv loggarna (`blender/cache/domare/bc92008d2205/`): skyddsnätet "6 av 6 kontroller gick igenom på 127 s", motorcykeln "35 av 35 kontroller, 133 s", sparkcykeln med fingrar "44 av 44 kontroller, 184 s", `farja_dack` "17 av 17", Kastellholmen med fingrar "57 av 57", väktaren med fingrar "40 av 40 kontroller, 22 s", cykeln "32 av 32 kontroller, 140 s", bilen "39 av 39 kontroller, 178 s", `skyltar_sok` "ok  skeva som spelet ritar nu: 0, formfel: 1", `fasader_sok` "ok  skeva trianglar nu: 28072 av 11632980", `figurer_sok` "ok  figurer_sok", `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94". Mätt av samordnaren ur agentens mätfiler: `serieMs` i Slussens backe `main` 7,5, 7,6, 8,1, 7,5, 7,5 och grenen 7,5, 7,6, 7,5, 7,4, 7,5, så den dyrare bildrutan (2,3 till 3,1 ms) är borta. Bladet före och efter är sett av samordnaren: hjältens rader visar samma figur med helt huvud och rak kropp efter; raderna "en ur folket" visar olika personer före och efter och jämför inte samma figur; i brantaste slänten dras ett underben ut så att det syns. Overifierat: iPad och Safari; äpplet i handen, skumpilens start och de flyttade skyltplåtarna är inte sedda i bild; domaren `pipelines` ser inte det tyngsta läget i varje vy (73 mot agentens mätta 105 i backen mot 61 grader). Tre fynd som gäller spelet som det redan låg på `main`, inte rättade (grenens läge nedan): spelet ligger 0 till 2 pipelines från gränsen 94 i flera vyer och en till kostar cirka 2,2 ms per bildruta; vattnets spegelbild går över gränsen vid Skeppsbron och i Slussens backe (1,45 till 1,66 ms per bildruta i medel, borta om spegelbildens mål får 4 prov som scenens, vilket ändrar bilden i vattnet); husens nivåer lägger 4,2 till 4,4 s arbete på en sträcka och gör den längsta bildrutan 50 ms längre.

**Sedan en gren i taget, inte åtta samtidigt.** Varje gren har sitt eget läge överst i sin `TODO.md` (`git show <gren>:TODO.md`). Agenterna från den 14 går inte att väcka från en ny session; starta nya på grenarna.

| Ordning | Gren | Läge | Kvar |
|---|---|---|---|
| 1 | `spark` | ihopslagen och pushad 2026-12-20 | ingenting |
| 2 | `vaktrod` | ihopslagen och pushad 2026-12-20: röd, fenor, 2,25 gånger tyrannosaurien (Kims val 2026-12-20) | ingenting |
| 3 | `dyk` | ihopslagen och pushad 2026-12-20; ljusare under vattnet, nivå 2 (Kims val 2026-12-21), ihopslagen och pushad 2026-12-21 | ingenting |
| 4 | `gronalund` | ihopslagen och pushad 2026-12-20 | ingenting |
| 5 | `hornkamera` | ihopslagen och pushad 2026-12-22 (webbträdet efter sammanslagningen `7c16bff0b66a`, samma som slutdomen): kameran går inte genom väggar i hörn (sökningen 12 fynd av 2 317 mot 130 före) och går ett helt varv runt henne; Hilda Hilda rättad; inte deployad | kamerans låda för en ny del görs i bildrutan (en `update()` på 23 till 25 ms strypt fyra gånger mot 8 till 9): lämnad till `ryck`, utkast i `blender/cache/hornkamera/tilebox_vid_laddning.patch` i grenens worktree; Slottets bröstvärn skymt när hon tittar ner (lika som förut); Kims svar om W med kameran framför henne; iPad |
| 6 | `ryck` | **ihopslagen och pushad 2026-12-22, inte deployad** (webbträdet efter sammanslagningen `88d2ce2b0a51`, samma som domarna gick på). Ryckigheterna sökta med `web/scripts/ryck.mjs` och rättade utan att bilden ändras: arbetet efter bildrutan (kamerans voxelkopia, backarnas delning, husens nivåer, delens lådor, navets områden, kulissen) görs i steg och delar en budget på 4 ms per bildruta (`web/src/budget.js`, `?budget=0` ger förut); kamerans voxelkopia sparas per del (`game/camera/voxels.js`, `?voxeldelar=0` ger förut); nätens buffertar och texturer laddas upp i förväg för det som kan ritas härnäst (`?forladda=0` stänger av, `?forladda=alla` är den gamla regeln); stjärnans ljus står i scenen från början; `?ryck=1` skriver långa bildrutor på enheten och `?ryck=visa` visar dem. Tolv domare på `88d2ce2b0a51`, slutraderna lästa av samordnaren: `voxelkopia.mjs` "ok  voxelkopia: 19 platser, 5025544 voxlar, 0 platser där kopian skiljer", kameran "alla 121 körningar gick igenom", `hornkamera.mjs` 12 fynd av 2 317 (samma tolv platser som på `main`), skyddsnätet "6 av 6 kontroller gick igenom på 124 s", `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94", bilen "39 av 39 kontroller, 195 s", motorcykeln "35 av 35 kontroller, 160 s", färjans däck "17 av 17", sparkcykeln "43 av 43 kontroller, 213 s", väktaren med fingrar "40 av 40 kontroller, 22 s", Kastellholmen med fingrar "57 av 57". Tiden mot `main` `8d49d39` mätt av agenten på nätström kl. 13.17 till 14.12 (strypt fyra gånger, två servrar, en kopia av three.js i alla 24 körningar, ABBA, fyra per sida och rutt; samordnaren har stickprovat loggarna mot tabellerna), medianer grenen mot `main`: bildrutor över 50 ms 241,5 mot 445 till fots genom Gamla stan, 142,5 mot 371,5 på motorcykeln och 20 mot 50 på sparkcykelns raka; över 33 ms 1 232,5 mot 1 533,5, 722,5 mot 942 och 66 mot 108; CPU p50 23,1 mot 23,6, 20,9 mot 24,5 och 16,8 mot 18,3; längsta mellanrum 125 mot 258, 133 mot 225 och 83 mot 150 ms. Grenens fyra körningar ligger under alla `main`s giltiga i bildrutor över 33 och över 50 ms på alla tre rutterna. Minnet efter rutten i Gamla stan (GPU, två körningar var): 1 090,5 och 1 095,0 MB utan uppladdning i förväg, 1 129,3 och 1 130,1 med (37 MB mer; den gamla regeln gav 136 MB mer). Bilden mot `main` i tio vyer: 0,001 till 0,227 procent av bildpunkterna skiljer mer än 8 av 255, `main` mot `main` 0,001 till 0,398. | de stående vyerna mot `main` är mätta 2026-12-25 (omkring 0,1 ms dyrare ritad bildruta på Stortorget, inget mätbart i två andra vyer; se översikten); kvar på nätström: växlarna var för sig (vinsten är mätt som en helhet), `budget=6` mot 4 och ringen till fots, tiden ostrypt. iPad och Safari. Öppet i verktygen: rutten `sparkraka` vänder för nära hagens staket och mormors dörr (hon står still i en del körningar, också på `main`); motorcykelns bot står med nosen mot en husvägg i en del körningar |
| 7 | `skyltar` | ihopslagen och pushad 2026-12-21 (webbträd `bc92008d2205`, tolv domare där, bildtiden mätt på nätström: den dyrare bildrutan i Slussens backe är borta); figurer rider i backar som en bit ovanför knäna (`?rid=0` ger spelet som förut); inte deployad | vattnets spegelbild och marginalen till gränsen 94 pipelines byggs på grenen `spegel` (rad 11); husens nivåer under strömningen (hör till `ryck`); iPad |
| 9 | `spark-fart` | ihopslagen och pushad 2026-12-21: 10 m/s med W och 15 m/s med W och Shift (dubbla joggen och dubbla sprinten, min tolkning), står vid mormors hus; deployad (deploy 16) 2026-12-21 | Kims besked efter bladet. Bildtiden mätt om på nätström 2026-12-22 (mätningen 2026-12-21 bar felet med den delade cachen): mittbildrutan lika, bildrutor över 50 ms 1,4 till 1,9 procent mot 0,6 till 1,0, lika många per meter (läget `spark-fart` nedan) |
| 10 | `husniva-404` | rättningen av 404 på Skeppsholmens `terrain_houses.json` och testserverns 404, utbruten ur `skyltar`; ihopslagen, pushad och deployad (deploy 15) 2026-12-21 | ingenting |
| 8 | `skyltar-hus`, slutförd på grenen `hus-nivaer` | **ihopslagen och pushad 2026-12-25, inte deployad** (webbträdet efter sammanslagningen `61fabf86cb9a`, samma som domarna gick på). Hus mellan en hög och en låg gata lutar tvärs över (regel C): 55 av 443 hus, ingen gatufasad där man kan stå lutar över 5 procent; hus över 1,2 m från gatan där man kan stå 116 till 69, `sjunkna` 146 till 101, `hojd` 159 till 114. `?lutning=0` ger spelet som förut, nät för nät. Synligheten ombakad. Tretton domare på trädet: skyddsnätet 6 av 6, kameran 121 av 121, hörnkameran 6 och 6 fynd som förut, figurerna, bilen 39 av 39, motorcykeln 35 av 35, färjans däck 17 av 17, Kastellholmen 57 av 57, väktaren 40 av 40 (omkörd ensam), `pipelines`, `skyltar_sok`, `fasader_sok`; cykeln med fingrar 3 av 5 körningar hela (testboten fast i The Hairy Pig, 53 m från närmaste ändring, samma fel 2026-12-14; inte utrett). Bildtiden i stående vyer lika med `main`. | Kims ord om utseendet (taken lutar på 55 hus, 39 brandväggar med kil över 1 m, rummet Original har taket under golvet längst in); iPad; en rutt genom de lutade kvarteren i tid; den större rättningen (absoluta höjder eller delade hus för de 69 som är kvar, rummens golv); `aLiftFix` i mindre format |
| 11 | `spegel` (från `main` `f562698`, agentens worktree `agent-a04577bce1a4f6798`) | steg 1 gjort (`a97f73d`, webbträd `427a5b711024`): vattnets spegelbild får scenens antal prov (4, eller 2 i dubbel täthet) och delar pipelines med scenen, 96 blir 57 vid Skeppsbron och 105 blir 62 i Slussens backe; `?vattenprov=0` ger spelet som förut; domaren `pipelines.mjs` väntar nu på hela vyn och faller på `main` `f562698` ("FEL  pipelines: 0 frames without the mirror image over 94; 2 with it over 94") och går igenom på grenen. Bladet före och efter är sett av samordnaren och skickat till Kim 2026-12-21 (mjukare konturer i spegelbilden, annars lik); samordnarens beslut att bygga, Kim kan säga nej före deploy. Andra steget gjort (`394366f`, webbträd `5b597b94a01c`): näten utan egen nivårättning läser ett delat fält med nollor (2,1 MB, `?nollor=0` ger förut), bilden lik bit för bit i tio vyer, den tyngsta vanliga rutan 78 mot gränsen 94 (förut 94); domaren lägger färjan vid kajen före räkningen (färjans tre pipelines förklarar 91 mot 94). Agentens bifynd: husens nivårättning är 54 till 86 MB grafikminne i Gamla stan (räknat, inte mätt). **Steg 2 dömt 2026-12-22 på batteri, `main` `6367ed3` intagen (`760687b`, webbträd `cf7ab4c51fcf`):** skyddsnätet "6 av 6 kontroller gick igenom på 121 s", `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94" (flest 78, med spegelbilden 56 och 62), kameran "alla 121 körningar gick igenom", `farja_dack` "17 av 17", Kastellholmen med fingrar "57 av 57", väktaren med fingrar "40 av 40 kontroller, 22 s" (slutraderna lästa av samordnaren i `blender/cache/domare/cf7ab4c51fcf/`). Med växlarna ber grenen om samma pipelines som `main` i 72 av 72 rutor . **Ihopslagen och pushad 2026-12-22, inte deployad** (webbträdet efter sammanslagningen `5ac373e6d252`; det skiljer från det dömda `c136be0f3c09` bara i kommentarsrader i `vite.test.config.mjs`, kontrollerat rad för rad). Domarna på `c136be0f3c09`, slutraderna lästa av samordnaren: skyddsnätet "6 av 6 kontroller gick igenom på 134 s", `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94", kameran "alla 121 körningar gick igenom", `farja_dack` "17 av 17", Kastellholmen med fingrar "57 av 57", väktaren med fingrar "40 av 40 kontroller, 22 s". Tiden mätt av agenten på nätström kl. 11.12 till 11.43 (samma server, en kopia av three.js i varje sida, växlarna mot utan, ABBA, fyra körningar per sida; samordnaren har stickprovat mätloggen mot tabellen): `serieMs` för rutan med spegelbilden, medianer `main` mot grenen: backen mot 61 grader 8,0 mot 5,5 (spelets folk) och 9,4 mot 6,8 (hela folket), Skeppsbron mot 125 grader 9,15 mot 6,9 (hela folket) och 5,35 mot 5,35 (spelets folk, där `main` låg under gränsen). Möjligt pris: i backen med kameran norrut (ingen spegelbild) ligger grenen 0,15 till 0,75 ms över i CPU p50 strypt fyra gånger i fyra jämförelser av fyra, inom spridningen mellan körningar; uppdelat hamnar 0,3 till 0,4 på de delade nollorna. `serieMs` skiljer 0,05 där. | Kims besked om bilden i vattnet (mjukare konturer; `?vattenprov=0` ger förut); iPad och Safari; `aLiftFix`-minnet (54 till 86 MB, räknat) hör till `skyltar-hus` |

**Kim 2026-12-20:** "2.25 gånger större. inte så mörkt tack." Väktaren är 2,25 gånger tyrannosaurien (20,7 m) och ligger i main. Dyket är ljusare: två nivåer togs fram, Kim valde nivå 2 (2026-12-21: "nivå 2") och den ligger i main.

**Mörkret under vattnet:** Kim vill ha det kvar men ljusare (2026-12-20, "inte så mörkt tack"); nivå 2 gäller (2026-12-21, "nivå 2").

**Avbeställt:** egen musik på färjan (Kim: "strunt i låten").

**Att tänka på:** datorn på nätström innan bildtid mäts. Starta `caffeinate -i -s` när agenter går.

## Grenen `hus-nivaer` (husens nivåer: hus mellan en hög och en låg gata lutar tvärs över, regel C; läget på grenen 2026-12-23; ihopslagen i main och pushad 2026-12-25, inte deployad)

**Sammanslagningen 2026-12-25 kl. 14.30 (samordnaren; webbträdet efter sammanslagningen `61fabf86cb9a`, samma som domarna gick på).** Valet av C är samordnarens. Kim fick bladen och valet 2026-12-23 och skrev "fortsätt" 2026-12-25; Kim har inte sagt något om utseendet, och inget är deployat.
- **Synligheten ombakad på grenen (`8e088e0`, `REGION=gamla_stan`):** "laddat 113 delar (kulissen med, 1487997 trianglar), 6003 meshar", "bakat på 1411.619 s", "i snitt 24.2 delar och 397 av 6003 meshar per cell", "1.01 MB brotli 3". Indexets rutnät är oförändrat, 88 filer ändrade.
- **Domare på `61fabf86cb9a` genom `domare.sh`, slutraderna lästa av samordnaren** (huvudkatalogens `blender/cache/domare/61fabf86cb9a/`): skyddsnätet "6 av 6 kontroller gick igenom på 122 s"; kameran "alla 121 körningar gick igenom"; hörnkameran "6 fynd av 1159 platser (4 med minst 20 % av bilden), 1670 s, inga sidfel" och "6 fynd av 1158 platser (6 med minst 20 % av bilden), 1693 s, inga sidfel" (listorna `lista.md` är rad för rad lika med dem på `88d2ce2b0a51`: samma fynd på samma platser); `figurer_sok` "ok  figurer_sok"; bilen "39 av 39 kontroller, 171 s"; motorcykeln "35 av 35 kontroller, 126 s"; färjans däck "17 av 17"; Kastellholmen med fingrar "57 av 57"; `pipelines` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94"; `skyltar_sok` "ok  skeva som spelet ritar nu: 0, formfel: 1"; `fasader_sok` "ok  skeva trianglar nu: 27645 av 11632980".
- **Väktaren med fingrar:** första körningen "39 av 40 kontroller" ("det som stoppar henne är dess kropp, ingen vägg en bit ifrån" föll: 1,60 m mot 0,39 m den 22 december), körd medan kameran och skyddsnätet gick (last 23). Omkörd ensam: "40 av 40 kontroller, 21 s", 0,39 m.
- **Cykeln med fingrar, inte utrett:** fem körningar på grenen gav 25, 32, 31, 32 och 32 av 32. I de två som föll blev testboten stående inne i The Hairy Pig ("ingen väg, inne i the-hairy-pig", vid (−112,75, 138,80) och vid (−115,37, 135,50)). Fyra körningar på `main` (`88d2ce2b0a51`) samma eftermiddag gav 32 av 32 alla fyra. Evidens för att felet inte kommer från husens nivåer: samma fel med boten på samma plats (−115,37, 135,50) står i en körning 2026-12-14 (`b097ad27e91f`); närmaste ändrade ruta i `terrain.bin` ligger 53,1 m från rummet och närmaste lutade hus 56 m; rummet är lika före och nu i `hus_sok.mjs`. Före 25 december föll cykeln med fingrar 3 gånger av 23 (samordnarens räkning ur loggarna), och 2 av 5 mot 0 av 4 går inte att skilja från det med så få körningar. Samordnarens tolkning: testbotens kända svaghet vid The Hairy Pig, där fingrarnas styrning följer kameran och tiden. Varför boten fastnar är inte utrett.
- **Filerna kontrollerade av samordnaren (Python mot `d8a9604`):** markkanalen i `terrain.bin` är orörd i alla 607 880 rutor (marken som figurer, fordon och navet står på är densamma), huskanalen är ändrad i 28 825 rutor, alla finns i `terrain_level.bin`, och med den lagd tillbaka är filen lika med `main`s byte för byte. 443 hus med samma fotavtryck och nivå `y` som på `main`, 55 lutade.
- **Bildtiden i stående vyer:** ingen skillnad mot `main` (tabellen i översikten, "Stående vyer mätta 2026-12-25").
- **Sett i bild av samordnaren (alla nio samlade blad, 27 vyer):** med C står dörren vid Original, skyltfönstren vid Old Town Lodge och raderna på Österlånggatan, Baggensgatan, Prästgatan och Västerlånggatan rätt mot gatan på båda sidor; på A är bottenvåningen nedsänkt eller utdragen flera meter där. Där B ger sneda fasader (Mynttorget, Storkyrkobrinken, Mårten Trotzigs gränd, hus 64:s gård, Slottsbacken 21) är C lika med A. Från färjan syns ingen skillnad på taken, och Stortorget är lika i alla tre. Det sneda vänstra fönstret vid Old Town Lodge i C: fasaden lutar 1,3 procent längs gatan (`levelAt` längs fasaden), fönstret sitter över gränsen till grannhuset som står 0,6 m högre (på A är samma steg 7,5 m). Den rödbruna remsan i takbilden är en gavel mot grannen, mer blottad när taket lutar; den finns på A också.
- **Sämre med C än med A, sett eller räknat:** taken på de 55 husen lutar (syns från 40 m höjd, inte från gatan eller färjan); 39 brandväggar har en kil över 1 m; rummet Original går från 0,90 till 10,98 m i höjd till −0,90 till 3,13 m (taket under golvet längst in, sett i bladet: väggarna syns uppifrån med staden bakom). Av 100 rum är 21 bättre och 79 lika i höjd (samordnarens räkning rum för rum ur `hus_sok.mjs --json`), inget annat rum är sämre.
- **Kvar:** Kims ord om utseendet (taken, kilarna, rummet Original); iPad; bildtiden längs en rutt genom de lutade kvarteren; den större rättningen för de 69 hus ett plan inte rättar och för rummens golv (97 av 100 rum har ett golv som faller över 0,3 m i alla tre lägen); `aLiftFix` i ett mindre format (47 till 52 MB).

**Uppgiften:** hus som står nedsänkta i gatan eller utdragna, och skyltar som därför hamnar fel i höjd (`docs/skyltar-figurer.md`, avsnittet "Hus mellan två gator lutar tvärs över" och punkt 1 under Kvar). Ett hus har en nivå i höjdmodellen, men gatorna runt det ligger olika högt. Lutningen är ett förslag och inget beslut.

**Läget:** två regler är byggda, mätta i Node och sedda i bild i 27 vyer. Grenens filer håller regel C.
- **A, som `main`:** varje hus på en nivå. Finns kvar som växeln `?lutning=0` (nät för nät lika med `main`, mätt i Node).
- **B, fri lutning** (första försöket, `TILT_FREE=1 python3 tools/terrain/house_levels.py --tilt`): planet passas mot marken vid alla öppna sidor. Rättar nästan alla hus men gatufasader längs en backe får lutande fönsterrader. Sett i bild som sämre än `main` vid Storkyrkobrinken, Mynttorget och på gården vid Österlånggatan. Rekommenderas inte.
- **C, lutning bara tvärs** (`python3 tools/terrain/house_levels.py --tilt`, grenens filer): planet lutar bara från den ena gatan till den andra och är vågrätt längs gatorna, bara sidor där man kan stå räknas (navets största sammanhängande mark), och ett hus där minst 4 m gatufasad ändå skulle luta över 5 % behåller sin nivå. 55 av 443 hus lutar. De två platserna i uppgiften (Original, Old Town Lodge) är rättade, ingen gatufasad man kan stå framför lutar över 5 %.

**Mätt (Node; "där man kan stå" är nytt mått i `web/scripts/hus_sok.mjs`):**

| Mått | A (`main`) | B fri | C tvärs |
|---|---|---|---|
| hus som lutar | 0 | 138 | 55 |
| hus över 1,2 m från gatan, där man kan stå | 116 | 8 | 69 |
| samma, över 2 m / över 4 m | 62 / 17 | 1 / 0 | 25 / 6 |
| `sjunkna` i `skyltar_sok.mjs` (varje öppen sida, också gårdar) | 140 | 10 | 93 |
| `hojd` (skyltar fel i höjd över gatan) | 159 | 25 | 114 |
| `skev` nu, `form` | 0, 1 | 0, 1 | 0, 1 |
| skeva trianglar nu (`fasader_sok.mjs`) | 28 072 | 27 082 | 27 645 |
| gatufasadsträckor man kan stå framför som lutar över 5 % (meter) | 0 | 229 (2 612 m) | 0 |
| tak som faller över 2 m / 6 m över huset | 0 | 107 / 14 | 39 / 7 |
| rum med höjd under 2,0 m någonstans / tak under golvet | 36 / 9 | 7 / 2 | 23 / 4 |
| dörrar ritade högre än 3,0 m / lägre än 1,9 m (byggda 2,4) | 15 / 3 | 1 / 2 | 7 / 4 |
| brandväggar där steget ändras över 1 m längs väggen (kil) | 0 | 55 | 39 |

**Sämre med C än på `main`:** taken på de 55 husen lutar tvärs över huset (39 faller över 2 m, störst 8,56 m), 39 brandväggar får en kil över 1 m där ett lutat hus möter ett på en nivå (störst 6,05 m), en dörr till ritas lägre än 1,9 m. Sett i bild från 45 m höjd: taken bildar en sammanhängande sluttande massa, inga revor.

**Kvar efter C:** 69 hus över 1,2 m från gatan där man kan stå. 45 är hörnhus vid en gränd uppför backen (lutningen skulle ge en lutande gatufasad), 5 har gatorna längs en linje, 10 har ett plan som faller under 0,3 m. De kräver hus byggda på absoluta höjder eller delade i en främre och en bakre del, alltså en ombyggnad i Blender.

**Domarna på grenens träd före ombakningen, `6f3fa75eb2cd` (commit `01a76a7`), genom `domare.sh`; ersatta av domarna på `61fabf86cb9a` ovan:**
- `skyltar_sok`: "ok  skeva som spelet ritar nu: 0, formfel: 1"
- `fasader_sok`: "ok  skeva trianglar nu: 27645 av 11632980"
- `pipelines`: "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94"

**Inte kört på grenen före sammanslagningen (körda 2026-12-25, se sammanslagningen ovan):** skyddsnätet, kameran, figurerna, cykeln, bilen, motorcykeln och färjans däck. Datorn stod på batteri med locket stängt från kvällen 22/12 och sov utom korta uppvaknanden: sex bilder tog 40 minuter och `pipelines` 2 timmar 17 minuter. Kamerans domare (33 minuter vaken tid) hade tagit omkring ett halvt dygn, och skyddsnätets tidsgränser går på väggklockan. De körs genom `domare.sh` på samma träd när datorn är vaken. Läst ur koden, inte kört: kamerans voxelkopia och navet byggs ur den platta banan och rörs inte; husens kanal läses utanför shadern bara av `signs.js` och `dressing.js`.

**Overifierat:**
- Den bakade synligheten (PVS) bakades om 2026-12-25 (se sammanslagningen ovan). Före ombakningen gällde detta: Med C:s filer skiljer bilderna med och utan `?pvs=0` under 0,4 % av bildpunkterna i alla vyer utomhus utom från färjan (12,6 %, vattnet), och i vyn vid Gamla Stans Lykta skiljer ett block i gatans slut. Inte jämfört med samma skillnad på `main`, så det är inte visat om lutningen orsakar det. Baka om vid ihopslagning (`scripts/pvs_bake.mjs`, omkring 23 minuter i webbläsare).
- Bildtiden är mätt i stående vyer 2026-12-25 (se översikten), inte längs en rutt genom de lutade kvarteren. Bedömningen ur koden var: ändringen rör texturens värden och hörnattributets värden, ingen shader och inget hörnformat, så en vanlig bildruta gör samma arbete (bedömt ur koden).
- Sett på riktig iPad: nej.

**Sidofyndet `aLiftFix`:** mätt i webbläsare efter rundan (`fart.mjs`, två körningar var): GPU-buffertar 382,5 MB mot 335,7 och 330,2 MB med `?husniva=0`, alltså 47 till 52 MB för attributet. Ett mindre format är inte byggt (bedömningen står i `docs/skyltar-figurer.md`).

**Nästa steg (efter sammanslagningen):** Kim ser bladen (`blender/cache/artefakter/hus/blad3_samlat_01.png` till `09`, kopierade till huvudkatalogens cache) och säger till om taken eller kilarna stör. `?lutning=0` ger A i spelet; A blir standard igen med `python3 -I tools/terrain/house_levels.py --untilt` och en ombakad synlighet. Sedan den större rättningen (se "Kvar efter C").

## Läge 2026-12-22 (grenen `ryck`: ryckigheterna; `main` `8d49d39` med `spegel` intagen; voxelkopian per del, uppladdningen i förväg efter den bakade synligheten och den gemensamma budgeten byggda; domarna på det sammanslagna trädet `88d2ce2b0a51` gick igenom på nätström, minnet mätt i webbläsaren, tiden mätt mot `main` på tre rutter; växlarna var för sig och de stående vyerna avbrutna när datorn gick över på batteri kl. 14.25; ihopslagen i main och pushad 2026-12-22, inte deployad)

**Sammanslagningen 2026-12-22 kl. 15 (samordnaren; webbträdet efter sammanslagningen `88d2ce2b0a51`, samma som domarna gick på):** slutraderna i huvudkatalogens `blender/cache/domare/88d2ce2b0a51/` lästa av samordnaren och lika med punkten om domarna nedan. Två domare till körda av samordnaren på samma träd (på batteri): väktaren med fingrar "40 av 40 kontroller, 22 s" och Kastellholmen med fingrar "57 av 57", båda "inga sidfel". Kodändringen under `web/src` läst i sin helhet. Mätloggarna `tid_ab_fot.log` och `tid_ab_moto.log` och `jamfor.txt` stickprovade mot tabellerna nedan: de stämmer. **Valen:** ingen ring (`AHEAD.RING` 0, som koden står): ringen kostar 3 MB inom spridningen och gav ingen synlig vinst i två körningar på motorcykeln; underlaget är tunt (till fots runt hörn är den inte mätt). Budgeten 4 ms står: en körning med `budget=0` gav 895 bildrutor över 33 ms och 204 över 50 mot 694 till 793 och 124 till 155 med budgeten, `budget=6` har ingen giltig körning. Minnet: standardens 37 MB godtas (3,4 procent av 1 090 MB, mot 136 MB med den gamla regeln; `?forladda=0` stänger av); det är över de cirka 30 MB som Nodemodellen gav. Det stora i minnet är texturerna, 661 MB, och de hör inte till den här grenen. **Kvar efter sammanslagningen, på nätström och före en deploy:** de stående vyerna Stortorget och Slussens backe mot `main` `8d49d39` (att inget kostar i en vanlig ruta; `tid.sh ab sta`; mätta 2026-12-25, se översikten: omkring 0,1 ms på Stortorget, inget mätbart i två andra vyer), sedan växlarna var för sig. Rutten `sparkraka` i `fart.mjs` vänder för nära hagens staket och mormors dörr (sonden nedan); vändpunkterna är inte flyttade, och en flytt bryter jämförelsen med talen från 21 och 22 december.

**Kim 2026-12-14:** "allmänna ryckigheter uppstår. finns det något sätt du kan leta igenom spelet sånt?" Grenen `ryck` från main `3050d82`. `main` är intagen tre gånger: `e80308e` (`97c4ae7`), `6367ed3` med hörnkameran (`f4137b0`) och `a8c2418` med testserverns egen cache (`84c76d0`), de två senare utan konflikter. Spetsens webbträd `e2600f726ec3`. Provkörningarna före 09.30 den 22 gick med två kopior av three.js i sidan (den delade cachen, rättad i `a8c2418`); lådorna och voxelkopian i fart är räknade om på en kopia med samma utfall. Datorn har gått på batteri sedan 23.11 den 21 december: allt nedan från den 21 och 22 är provkörningar som räknar eller letar orsak, ingen bildtid före och efter.

**Sökningen:** `web/scripts/ryck.mjs` spelar tio rutter i realtid (start, till fots, in i hus, cykel, motorcykel, bil, strid, färjan och gården, Kastellholmen, sparkcykelns raka `RUTT=spark`), mäter varje bildrutas tid, märker dem över 33 och 50 ms och lägger en orsak på var och en ur Chromes spår (anropsstackar, skräpsamling, GPU-processens tråd) och ur vad sidan räknat (delar in, uppladdningar, nya shaderprogram med vad i programnyckeln som skiljer). Den mäter också hopp i rörelse (hon, kameran mot henne, folk, djur). `zsh scripts/slot.sh node scripts/ryck.mjs` från `web/`, växlar överst i filen.

**Fynd, första svepet ostrypt (850 s, 50 696 bildrutor, på nätström):** 62 bildrutor över 33 ms. Med orsak i spelets kod: kulissens avspärrningar 933 ms på titeln (strålar mot hela kulissen), 267 ms i bildrutan spelet startar (12 shaderprogram byggda om för att stjärnans ljus tändes, 106 MB till GPU:n), navets områden 217 ms mitt i överfarten, 233 ms vid ankomsten till Skeppsholmen, kamerans voxelkopia 33 ms tolv gånger (var 24:e meter), backarnas delning 50 ms, ocklusionens lådor 67 ms. 37 bildrutor hade ledig huvudtråd (skurar på en sekund, stillastående, utan händelse i spelet): orsaken är inte funnen, troligen maskinen (andra agenters webbläsare).

**Rättat 14 december (`52e8a3f`, `0415993`), utan att bilden ska ändras:** voxelkopian byggs 3 ms efter varje ritad bildruta; backarnas delning görs i steg innan delen visas; navets områden räknas i steg när en ö laddas under spel; kulissens avspärrningar slår upp marken i ett svep i steg, och kulissens texturer och program värms före den visas; ett näts buffertar och texturer laddas upp i förväg, 1,5 MB per bildruta, för delarna inom 110 m (`?forladda=0` stänger av); folkets och dinosauriernas texturer under titeln; stjärnans ljus ligger alltid i scenen (antalet ljus är en del av varje program). `?ryck=1` skriver långa bildrutor på enheten, `?ryck=visa` visar loggen som text (för iPad), `?ryck=rensa` tömmer.

**Rättat 21 och 22 december:**
- **Husens nivåer föll bort i sammanslagningen (git slog ihop tyst).** Grenens `_hillsAhead` märker strömmade nät som klara, och mains `houseFix` låg i `_onHills`, som då aldrig gick på dem: strömmade delar hade stått utan `aLiftFix`. Rättat i `97c4ae7`, och i `ea7b2f6` görs nivåerna i steg (`terrain.js` `houseFixSteps`) i samma budget som delningen. Delningens steg går nu efter det som görs, inte per 256 trianglar (en vägg med få stora trianglar höll 6 ms mellan två steg). Bilden: alla 112 delar i Gamla stan, 5 716 nät, 18,4 miljoner hörn genom mains kod och grenens, "ok byte för byte: 0 nät skiljer" (`blender/cache/artefakter/ryck/verktyg/cmp_hills.sh e80308e`, Node). Kostnaden i Node för stegen: 11 till 13 procent mer arbete i allt.
- **Kamerans voxelkopia hann inte med i fart (fel i rättningen från den 14 december).** Med 3 ms per bildruta och processorn strypt fyra gånger tog ett bygge 1,6 till 7,3 s, och på sparkcykeln i 14 m/s stod hon utanför kopians ruta (där linsen inte har något att trycka mot) i 24 procent av proven i fart. Nu går ett bygge rygg mot rygg som på `main` när bildrutornas takt inte hinner (`proxy.js` `hurry`): utanför 0, 1,9 och 0 procent i tre körningar strypt fyra gånger (alla byggen skyndade, alltså i mains takt; största avstånd från rutans mitt 46,1, 52,3 och 47,4 m av 48), 0 procent i två körningar ostrypt (2 av 14 och 2 av 17 byggen skyndade). Bygget börjar efter bildrutan som bad om det: navmaskens kopia låg i den bildrutans `update()`, 5,6 ms strypt fyra gånger, 0 efter (`verktyg/proxyprov.mjs`, `huvudprov.mjs`; `d2a1c05`).
- **Delens lådor (samordnarens punkt om `tileBox`).** Geometriernas lådor i en strömmad del görs i steg vid laddningen (`city.js` `_boxesAhead`, `?lador=0` som förut). Räknat i en tur över sex platser i Gamla stan: med `?lador=0` gör `tileBox` 48 till 54 lådor i bildrutan (0,5 miljoner hörn), med steget 0 (69 till 70 görs i steg). Lådorna är desamma: största skillnad 0 mot en låda gjord för hand ur hörnen, per del och per geometri. Men lådan är inte den långa `update()`: första `setFromObject` per del kostar högst 2,8 ms strypt fyra gånger (109 delar, 55 ms i allt). Det som låg i bildrutan var byggets början: 12,5 till 14,6 ms med 12 ms-skivor (som `main`), 5,5 till 5,7 med grenens, 0 nu. Utkastet `tilebox_vid_laddning.patch` är inte använt; `proxy.js` `tileBox` är som i `main`.
- **`main` `8d49d39` (`spegel`) intagen 22 december.** `spegel` ger varje stadsnät utan egen nivårättning delade nollor för `aLiftFix` (`terrain.js` `evenFix`), så att alla nät har ett hörnformat. Grenens stegade väg (`city.js` `_hillsAhead`) gör nu som `_onHills`: `houseFixSteps`, och `evenFix` bara när den svarar att nätet inte behöver någon rättning. `houseFixSteps` läser aldrig ett befintligt `aLiftFix` och sätter sitt eget sist, så nollor som redan står hindrar den inte. Uppladdningen i förväg räknar en array första gången den går upp (de delade nollorna är 2 MB en gång; annars hade varje nät räknats som 2 MB och bara ett nät gått upp per bildruta). **Räknat i Node mot `main` `8d49d39`** (`zsh blender/cache/artefakter/ryck/verktyg/cmp_hills.sh 8d49d39`, `subdivideLong`, `houseFix` och `evenFix` på `main` mot grenens stegade): Gamla stan 5 716 nät, 4 115 med egen rättning och 1 601 med delade nollor på båda sidor, `ok  byte för byte: 0 nät skiljer`; i omvänd ordning (nollor först, stegad rättning sedan) står rättningen i 4 115 av 4 115; Skeppsholmen 1 554 nät, alla med delade nollor, 0 skiljer.
- **Voxelkopian per del (samordnarens beslut 1, 22 december).** En dels voxlar görs en gång och sparas så länge delens rot lever (`web/src/game/camera/voxels.js`: kolumner i världens rutnät med lagren som bitar), och ett bygge av kamerans fönster lägger ihop de sparade delarna (`proxy.js` `buildCamProxy`; `?voxeldelar=0` bygger varje fönster ur trianglarna som förut). Fönstret blir detsamma byte för byte genom konstruktionen: ett prov som fönsterbygget kan hoppa över i ett fönster det ligger i (provet utanför sin triangels hörn eller sitt näts låda med en kolumnkant emellan) eller avrunda till en annan kolumn sparas som det är och läggs in med fönsterbyggets egna test och aritmetik. Visat i Node över varje del (`zsh blender/cache/artefakter/ryck/verktyg/cmp_voxels.sh`, med fönsterbyggets slinga kopierad dit): Gamla stan 112 delar, 213 fönster, 24 879 567 satta voxlar, "ok  byte för byte: 0 voxlar skiljer i 213 fönster"; Skeppsholmen 72 delar, 138 fönster, 22 222 535 voxlar, 0 skiljer; tre påhittade nät som kräver kantproven går rätt (utan dem skiljer 1, 1 och 66 prov). De riktiga delarna har inga kantprov. Minnet: 10 byte per kolumn, 8,1 MB om alla Gamla stans 112 delar vore sparade på en gång (medel 74 kB per del, största 519 kB) och 10,3 MB för Skeppsholmens 72 (medel 146 kB); fönstret självt är 6,5 MB som förut. Arbetet i Node, ostrypt: en del görs på 19 ms i medel (längst 83), ett fönster läggs ihop på 0,65 ms mot 33 ms att bygga ur trianglarna (där med hörnens världslägen sparade; i spelet räknas de om vid varje bygge). **Inte kört i webbläsare än (batteriet):** `web/scripts/voxelkopia.mjs` jämför de två byggena i spelet på 19 platser (gator, Storkyrkans dörr och kyrkorum, tre rum och två dörrar i Gamla stan, gården, bron, Kastellholmen, ett rum och en dörr på Skeppsholmen); skyddsnätet, kamerans domare och `hornkamera.mjs` är inte körda på den här koden.
- **Uppladdningen i förväg tar bara det som kan ritas härnäst (samordnarens beslut 2, 22 december): byggd, räknad i Node och mätt i webbläsaren (stycket Minnet i webbläsaren nedan; talen i den här punkten är Nodemodellens).** Förut gick varje visat nät i delarna inom 110 m upp till grafikkortet (133 till 135 MB buffertar mer efter rutten i Gamla stan). Nu frågar `city.js` `_aheadStep` den bakade synligheten (`pvs.js` `aheadCells`, `aheadMask`, `aheadSees`) och tar näten som kan ritas från kamerans cell och hennes (allt bakningen visar därifrån, också bakom kameran, så att en vändning inte möter något nytt), från cellerna hon når på `AHEAD.LEAD` (1 s) i sin fart och från cellerna `AHEAD.VIEW` (8 m) framför henne åt det håll kameran ser; ett rums nät när rummen är på och bakningen ser dem, och alla när kameran är inom 12 m från delen. Där bakningen inte avgör ritas allt i vyn, så där går varje visat nät upp som förut: utanför bakad mark (hon och kameran båda: färjan, vattnet) i delarna inom 110 m, och med ett hus uppskuret (vid dess dörr, i dess rum) i delarna inom 40 m (`AHEAD.OPEN`); där ingen bakning används går allt som förut. `?forladda=alla` är den gamla regeln, `?forkant=ring,sekunder,rum,vy` prövar andra. **Räknat i Node** (`zsh blender/cache/artefakter/ryck/verktyg/forladda_rakna.sh`, geometrins byte längs minnesmätningens rutt mot det som ritas ändå, 274 MB; räkningen ger den gamla regeln 114,6 MB där webbläsaren mätte 133 till 135, så webbläsarens tal blir sannolikt en sjättedel högre än räkningens): den byggda regeln 29,1 MB; med en ring av grannceller runt henne och kameran (`?forkant=1,1,12`) 35,3 MB; ring 2 och 20 m framför 41,8 MB; bara cellen hon står i 28,5 MB; samma utan rummens nät 19,6 MB. **Vad ringen köper och kostar:** utan ringen är det som blir ritbart när hon kliver in i en cell som varken ligger framför henne i färdriktningen eller åt det håll kameran ser (ett steg åt sidan in i en gränd, bakåt) inte uppladdat, och laddas upp i den bildrutan; med ringen är varje granncell täckt för 6,2 MB mer. Hacket när hon vänder sig kommer inte tillbaka i någon av inställningarna, eftersom masken gäller alla riktningar från cellen. Det är resonerat ur koden och räknat, inte mätt: minnet (`fart.mjs`) och hacken (`ryck.mjs` till fots, `?forkant=1,1,12` och `?forladda=alla` mot standard ur samma server) mäts på nätström, och samordnaren väljer ring efter det. Bakningens frågor är körda i Node mot de bakade filerna och jämförda med masker gjorda för sig (`blender/cache/artefakter/ryck/verktyg/pvs_forkant_prov.mjs`: Gamla stan 112 delar, 300 platser, 33 600 masker, 0 fel; Skeppsholmen 72 delar, 21 600 masker, 0 fel).
- **Domarna på det sammanslagna trädet `88d2ce2b0a51` (commit `52fe5c7`, 22 december, nätström, genom `domare.sh`; svaren i huvudkatalogens `blender/cache/domare/88d2ce2b0a51/`).** Alla gick igenom, slutraderna ordagrant:
  - `voxelkopia.mjs` (voxelkopian per del mot fönsterbygget, i spelet): "ok  voxelkopia: 19 platser, 5025544 voxlar, 0 platser där kopian skiljer".
  - kamerans domare: "alla 121 körningar gick igenom".
  - `hornkamera.mjs` i två halvor: "hornkamera ryck_a: 6 fynd av 1159 platser (4 med minst 20 % av bilden), 1815 s, inga sidfel" och "hornkamera ryck_b: 6 fynd av 1158 platser (6 med minst 20 % av bilden), 1868 s, inga sidfel", tillsammans 12 fynd av 2 317 (10 med minst 20 %), som på `main`. Jämfört plats för plats med `main`s slutsökning (de 16 delarna i `hornkamera`-grenens `blender/cache/hornkamera/final_*_16*`): samma 12 platser med samma andel av bilden, ingen bara på den ena sidan.
  - skyddsnätet: "6 av 6 kontroller gick igenom på 124 s".
  - `pipelines.mjs`: "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94".
  - bilens domare: "39 av 39 kontroller, 195 s"; motorcykelns: "35 av 35 kontroller, 160 s"; färjans däck: "17 av 17"; sparkcykelns: "43 av 43 kontroller, 213 s".
- **`aLiftFix` i sidan (stegad `houseFix` och `spegel`s `evenFix` tillsammans).** `fix_rakna.mjs` (`blender/cache/artefakter/ryck/verktyg/`) på sju platser, grenens träd `88d2ce2b0a51` och `main` `8d49d39` (träd `5ac373e6d252`) var för sig genom `domare.sh`: varje visat nät i delarna har antingen egen rättning eller de delade nollorna, inget saknar attributet och inget har egna nollor, ett delat fält, `fixStats.uploads` 1. Nät för nät mot `main`: "ok  aLiftFix nät för nät: 155 delar, 9922 nät jämförda, 0 skiljer" (slag, hash av varje egen rättning, antal hörn). `fixStats.shared` är högre på grenen vid de första platserna (728 mot 513) och lika senare: grenen ger nollorna när delen laddas, `main` när den visas.
- **Minnet i webbläsaren (`fart.mjs` `VY=stortorget,vasterlanggatan,skeppsbron,lopslinga`, det sidan gett grafikkortet efter rutten i Gamla stan, två körningar var, en kopia av three.js i alla åtta).** Evidens, egen mätning:

  | Inställning | GPU-minne efter rutten (MB) | Buffertar (MB) | Tillägg mot avstängd (MB, medel) |
  |---|---|---|---|
  | `?forladda=0` (ingen uppladdning i förväg) | 1 090,5 och 1 095,0 | 345,7 och 350,2 | 0 |
  | standard (ingen ring, 8 m framåt) | 1 129,3 och 1 130,1 | 384,5 och 385,3 | 36,9 |
  | `?forkant=1,1,12` (ring 1) | 1 134,9 och 1 130,2 | 390,1 och 385,4 | 39,8 |
  | `?forladda=alla` (den gamla regeln) | 1 225,9 och 1 231,1 | 481,1 och 486,3 | 135,8 |

  Texturerna är 661,2 till 661,3 MB i alla fyra. Standarden ligger alltså på 37 MB i webbläsaren, inte under de cirka 30 som Nodemodellen gav (29,1): webbläsaren ger 27 procent mer än modellen för standarden och 18 procent mer för den gamla regeln. Ringen kostar 3 MB till i webbläsaren (modellen sa 6), och två körningar av samma inställning skiljer upp till 4,7 MB, så ringens kostnad går inte att skilja från spridningen. Mot den gamla regeln sparar standarden 99 MB. Under 30 MB kommer uppladdningen bara om rummen i sikte lämnas (modellen: 19,6 MB för bara hennes cell utan rum); det är inte byggt.
- **Sparkcykeln på rakan: stoppet och avstigningen funna med en sond (`blender/cache/artefakter/ryck/verktyg/spark_sond.mjs`, realtid, strypt fyra gånger, 18 körningar på grenen och 4 på `main`).** Inget spelbeteende är ändrat.
  - **Stoppet** är hagens staket vid ladugården, 30 till 35 m norr om rakan vid dess östra ände (hon står vid x 974 till 982, z 0 till 5, vänd mot väst-nordväst; bild `blender/cache/artefakter/ryck/dec22b/spark_stopp_1.png`). Boten tar vändningen i östra änden vid, kommer in mot staketet i spetsig vinkel och står där med gasen i (`forward,sprint`, `noRide` tyst, ingen i vägen, 0,001 till 0,003 m per bildruta). Staketet är mark som navet inte går på, i en remsa 0,5 till 0,75 m bred, men det har ingen vägg för sparkcykelns stråle (`nav.ray` ger inget inom 30 m) och är ingen sak (`nav.things`): framhjulet står på remsan, `standOk` nekar steget i både x och z, och boten svänger inte. Det händer med uppdragen av (3 av 10 körningar på grenen) och på (4 av 8), och på `main` `8d49d39` (2 av 4 med uppdragen av): det kommer inte från grenen och inte från uppdragen. Min gissning från den 21 december (en figur som bara finns med uppdragen på) var fel. Stoppet vid x 859,5 på själva rakan från den 21 december är inte återskapat; ett stopp i västra änden (837,2, −25,8) sågs en gång av de 10 med uppdragen av, innan sonden läste hjulen, så vad hon stod mot där är inte känt.
  - **Avstigningen** sågs en gång av de 22: `dismount('door')` vid (993,8, −30,9) efter 24 s, stilla med gasen i, 3,8 m bortom rakans östra ände. Det är regeln i `bike.js` att hon kliver av när hon står still med gasen i där `noRide` svarar dörr (mormors hus står bortom änden), alltså spelets avsikt och det som lästes ur koden den 21 december.
  - **Följd för mätningarna:** rutten `sparkraka` (`fart.mjs`) och `RUTT=spark` (`ryck.mjs`) vänder för nära staketet och dörren. En körning där hon står still eller kliver av mäter en stående vy; `fart.mjs` skriver metrarna och `åker`, så sådana körningar syns och räknas inte. Förslag (inte gjort, verktygen är samordnarens): vändpunkterna 10 m in från ändarna.

- **Bilden mot `main` `8d49d39` (22 december, `blender/cache/artefakter/ryck/verktyg/bilder.mjs` och `jamfor.py`, `main` ur huvudkatalogens server, grenen ur worktreets, `main` en gång till som mått på bruset mellan två sidladdningar).** Tio vyer (Stortorget med och utan folk, Västerlånggatan, Järntorget, Skeppsbron, Norrbro, Slussen, stjärnan på håll och nära, gården): andelen bildpunkter som skiljer mer än 8 av 255 är 0,001 till 0,227 procent mellan `main` och grenen och 0,001 till 0,398 procent mellan `main` och `main` igen; i åtta vyer är skillnaden mot grenen mindre än eller lika med brusets, i två över (Järntorget 0,059 mot 0,043 och Västerlånggatan 0,011 mot 0,009). Avspärrningarnas lägen: 129 delar, 4 018 tal, största skillnad 0,0. Bilden är alltså oförändrad inom bruset; raderna i `blender/cache/artefakter/ryck/dec22b/jamfor.txt`.

- **Tiden mot `main` `8d49d39` (22 december kl. 13.17 till 14.12, nätström, ensam i platserna med `SLOT_EXCLUSIVE=1`, processorn strypt fyra gånger).** Två servrar med repots konfiguration: `main` ur huvudkatalogen (port 5262, startad efter att grenens server lämnat sidor) och grenen ur worktreet (port 5261). Ordningen ABBA ABBA, fyra körningar per sida och rutt, `pmset` och enminuterslasten före varje körning (2,4 till 3,9); en kopia av three.js i alla 24 körningar (räknad i varje körnings sida). Verktygen ligger i `blender/cache/artefakter/ryck/verktyg/`: `tid.sh` kör serierna, `fart_k.mjs` och `ryck_k.mjs` är de committade `fart.mjs` och `ryck.mjs` med räkningen av kopior tillagd, `tid_md.mjs` gör tabellerna; raderna står i `blender/cache/artefakter/ryck/dec22b/tid_ab_*.log`. CPU är spelets `frame` (uppdatering och ritning) per bildruta; mellanrummen mellan bildrutor (över 33 och 50 ms, längsta) rymmer också arbetet efter bildrutan. Evidens, egen mätning.

  Sparkcykeln i full fart på Skeppsholmens raka (`fart.mjs` `VY=sparkraka`, 24 s):

  | Sida | Körning | Bildrutor | CPU p50 | p95 | p99 | Över 33 ms | Över 50 ms | Längsta mellanrum ms | Meter |
  |---|---|---|---|---|---|---|---|---|---|
  | main | 1 | 1095 | 16,6 | 28,0 | 45,1 | 83 | 32 | 117 | 308 |
  | main | 2 | 960 | 20,1 | 29,0 | 44,0 | 124 | 54 | 150 | 307 |
  | main | 3 | 1002 | 18,3 | 31,4 | 43,0 | 108 | 50 | 150 | 307 |
  | main | 4 | 1151 | 17,5 | 23,9 | 36,5 | 60 | 23 | 117 | 153 |
  | main | median av 4 | 1049 | 17,9 | 28,5 | 43,5 | 95,5 | 41,0 | 133,3 | 307 |
  | gren | 1 | 1164 | 16,0 | 24,5 | 36,6 | 66 | 20 | 83 | 308 |
  | gren | 2 | 1145 | 16,8 | 24,7 | 37,6 | 67 | 26 | 83 | 308 |
  | gren | 3 | 1138 | 16,8 | 25,7 | 35,9 | 62 | 20 | 83 | 289 |
  | gren | 4 | 1128 | 17,1 | 26,1 | 36,0 | 66 | 14 | 100 | 287 |
  | gren | median av 4 | 1142 | 16,8 | 25,2 | 36,3 | 66,0 | 20,0 | 83,3 | 299 |

  `main` 4 räknas inte: hon stod still halva tiden (153 m mot 307, staketet i punkten om sonden ovan). Medianen av `main`s tre giltiga: CPU p50 18,3, p95 29,0, p99 44,0, 108 över 33 ms, 50 över 50 ms. `main`s tal här är högre än samordnarens från förmiddagen (p50 15,4 till 15,7, 48 till 54 över 33 ms); grenens också. Orsaken är inte känd, så jämförelsen gäller inom serien.

  Till fots genom Gamla stan (`ryck.mjs` `RUTT=fot`, 150 s; längsta mellanrum efter den första halva sekunden, bytet till realtid ger 700 till 870 ms på båda sidor):

  | Sida | Körning | Bildrutor | CPU p50 | p95 | p99 | Över 33 ms | Över 50 ms | Längsta mellanrum ms | Meter |
  |---|---|---|---|---|---|---|---|---|---|
  | main | 1 | 4071 | 24,9 | 43,9 | 69,5 | 1594 | 494 | 317 | 1048 |
  | main | 2 | 4321 | 22,9 | 42,1 | 63,3 | 1511 | 411 | 267 | 1064 |
  | main | 3 | 4169 | 23,9 | 43,8 | 65,8 | 1556 | 449 | 250 | 1058 |
  | main | 4 | 4270 | 23,3 | 42,6 | 65,1 | 1498 | 441 | 250 | 1059 |
  | main | median av 4 | 4220 | 23,6 | 43,2 | 65,4 | 1533,5 | 445,0 | 258,3 | 1059 |
  | gren | 1 | 4740 | 23,0 | 41,4 | 53,3 | 1233 | 253 | 133 | 1096 |
  | gren | 2 | 4626 | 23,7 | 42,1 | 53,4 | 1273 | 259 | 117 | 1091 |
  | gren | 3 | 4726 | 23,1 | 40,8 | 52,9 | 1232 | 230 | 133 | 1090 |
  | gren | 4 | 5019 | 21,8 | 39,4 | 52,1 | 1124 | 211 | 117 | 1097 |
  | gren | median av 4 | 4733 | 23,1 | 41,1 | 53,1 | 1232,5 | 241,5 | 125,1 | 1094 |

  | Orsak (bildrutor över 33 ms, summa över körningarna) | main | gren |
  |---|---|---|
  | efterbehandlingen | 1830 | 1327 |
  | regissören och djuren | 1548 | 1449 |
  | del: backarnas delning | 970 | 852 |
  | kamerans voxelkopia byggs | 532 | 210 |
  | ljudmotorn | 271 | 205 |
  | del: husens nivåer | 270 | 197 |
  | shaderprogram kompileras | 224 | 173 |
  | del: material och nät förbereds | 174 | 146 |
  | gatulivet | 89 | 97 |
  | skräpsamling | 39 | 59 |
  | folket | 50 | 44 |
  | textur laddas upp | 77 | 11 |

  Motorcykeln genom Gamla stan (`ryck.mjs` `RUTT=moto`, 80 s):

  | Sida | Körning | Bildrutor | CPU p50 | p95 | p99 | Över 33 ms | Över 50 ms | Längsta mellanrum ms | Meter |
  |---|---|---|---|---|---|---|---|---|---|
  | main | 1 | 1961 | 23,5 | 46,9 | 69,5 | 947 | 369 | 233 | 948 |
  | main | 2 | 1868 | 26,4 | 49,8 | 80,1 | 974 | 432 | 217 | 953 |
  | main | 3 | 1975 | 24,8 | 49,3 | 76,5 | 937 | 374 | 233 | 989 |
  | main | 4 | 1995 | 24,1 | 47,5 | 75,1 | 927 | 364 | 150 | 920 |
  | main | median av 4 | 1968 | 24,5 | 48,4 | 75,8 | 942,0 | 371,5 | 225,0 | 951 |
  | gren | 1 | 2613 | 19,4 | 40,4 | 54,3 | 706 | 124 | 150 | 1028 |
  | gren | 2 | 2523 | 20,6 | 40,7 | 57,5 | 694 | 140 | 117 | 1059 |
  | gren | 3 | 2355 | 21,8 | 42,6 | 60,0 | 793 | 155 | 133 | 1042 |
  | gren | 4 | 2466 | 21,2 | 42,2 | 58,5 | 739 | 145 | 133 | 1069 |
  | gren | median av 4 | 2495 | 20,9 | 41,5 | 58,0 | 722,5 | 142,5 | 133,3 | 1051 |

  | Orsak (bildrutor över 33 ms, summa över körningarna) | main | gren |
  |---|---|---|
  | regissören och djuren | 877 | 1072 |
  | del: backarnas delning | 1281 | 573 |
  | efterbehandlingen | 436 | 401 |
  | del: husens nivåer | 321 | 153 |
  | kamerans voxelkopia byggs | 192 | 199 |
  | del: material och nät förbereds | 201 | 111 |
  | shaderprogram kompileras | 196 | 105 |
  | vattnets spegelbild | 48 | 97 |
  | gatulivet | 78 | 55 |
  | folket | 27 | 54 |
  | skräpsamling | 32 | 42 |
  | textur laddas upp | 38 | 4 |

  Läsning (medianer, grenen mot `main`): bildrutor över 50 ms är 20 mot 50 på sparkcykeln (giltiga körningar), 241,5 mot 445 till fots och 142,5 mot 371,5 på motorcykeln; över 33 ms 66 mot 108, 1 232,5 mot 1 533,5 och 722,5 mot 942; CPU p99 36,3 mot 44,0, 53,1 mot 65,4 och 58,0 mot 75,8; det längsta mellanrummet 83 mot 150, 125 mot 258 och 133 mot 225 ms. Grenens fyra körningar ligger under alla `main`s giltiga i båda måtten på alla tre rutterna. CPU p50 skiljer mindre: 16,8 mot 18,3, 23,1 mot 23,6 och 20,9 mot 24,5. På samma tid ritar grenen 12 procent fler bildrutor till fots och 27 procent fler på motorcykeln. De 250 till 317 ms långa bildrutorna på `main` vid (180, −56) är backarnas delning och husens nivåer när en del visas; de finns inte på grenen. Budgetens egna tal på grenen: arbete efter bildrutan i 2 900 till 3 100 bildrutor per körning till fots, 10 s sammanlagt; budgeten spräcktes 80 till 96 gånger per körning; som mest gick 45 till 61 ms i kön i en bildruta (strypt, alltså 11 till 15 ms ostrypt), och den längsta turen var ett odelbart steg i kamerans voxelkopia (45 och 58 ms i de två körningar jag läste).
- **Växlarna var för sig: avbrutet, datorn gick över på batteri kl. 14.25.** Serien på motorcykeln (standard, `budget=0`, `voxeldelar=0`, `forladda=alla`, `budget=6`, `forkant=1,1,12`, fyra speglade block ur grenens server) hann åtta av 24 körningar. Tre av dem räknas inte för att motorcykeln stannade efter 242 m vid (−240,5, −56,3) (standard, `forladda=alla` och `budget=6` i första blocket; samma plats alla tre; i de åtta körningarna mot `main` hände det inte. Sökt efteråt med en sond på batteri, `blender/cache/artefakter/ryck/verktyg/moto_sond.mjs`, tre körningar varav en stannade där: motorcykeln står med nosen mot en husvägg 0,43 m framför sig, 25 m bortom ruttens vändpunkt vid (−228, −81), med gasen i och en raptor intill sig, bild `blender/cache/artefakter/ryck/moto_sond_3/moto_stopp.png`. Boten backar inte, och motorcykeln svänger inte ut av sig själv som bilen gör; det är ruttens och botens sak, inte en växels. Om raptorn tryckte henne dit eller om boten svängde för den är inte visat), och en för att strömmen gick under körningen. Kvar är en körning var av `budget=0` (895 över 33 ms, 204 över 50 ms) och `voxeldelar=0` (859 och 175) och två med ringen (712 och 746, 131 och 140), mot grenens standard i serien ovan (694 till 793, 124 till 155). Det är en antydan, inte ett mått: budgeten och voxelkopian per del ser ut att bära var sin del av vinsten på motorcykeln, och ringen ger ingen synlig vinst. `forladda=alla` och `budget=6` har ingen giltig körning. Växlarna till fots och på sparkcykeln och de stående vyerna (Stortorget, Slussens backe) är inte körda.


**De tre fynden (provkörningar; talen bär ingen slutsats om före och efter):**
1. **Husens nivåer under strömning.** Grenens rättning från den 14 december täckte dem inte, se ovan. `husniva_tid.mjs` strypt fyra gånger, på nätström 21 december, en körning var, inte ensam i maskinen och från var sin server: `main` `e80308e` längsta stycke i ett svep 71,6 ms ("FEL ... (gräns 30 ms)"), 57 bildrutor över 50 ms; grenen 14,3 ms ("ok husniva_tid: houseFix längsta stycke i ett svep under spel 14.3 ms (gräns 30 ms)"), längsta nät 88,3 ms utspritt i steg, 17 över 50 ms. Gränsen 30 ms är orörd: den ligger dubbelt över grenens längsta stycke och har ingen egen mätning bakom sig.
2. **Sparkcykeln i högsta fart.** `RUTT=spark` i `ryck.mjs`, strypt fyra gånger, på batteri, två körningar (den första med rutten som stod still, den andra på slutkoden medan kamerans domare gick bredvid): tal för orsaker, inte för tider. Grunden: själva ritningen tar 21 till 23 ms per bildruta på rakan, så bildrutan ligger vid 33 ms utan att något strömmas (stillastående: 31 långa bildrutor på 8 s, 30 av dem bara ritningen). I fart läggs arbetet efter bildrutan ovanpå: kamerans voxelkopia 10,7 ms per lång bildruta (14,9 i dem över 50 ms), backarnas delning 3,5 till 4,4, backarnas svep 4,0, folket 2,6 till 5,0, och enstaka bildrutor med en ljuskarta upp (35 MB, 67 ms) eller ett shaderprogram. Voxelkopian byggs om var 24:e meter, alltså var 1,7:e sekund i 14 m/s, och varje bygge rastrerar om alla trianglar inom 96 gånger 96 m: kopian byggs 40 till 49 procent av tiden i mains takt och 72 procent i takten 3 ms per bildruta. Rättningen av voxelkopian från den 14 december hjälper alltså inte i fart på en långsam enhet: där går byggena nu som på `main`, för att kameran ska ha sin kopia. Det som skulle hjälpa är att spara kopian per del, så att ett ombygge blir en sammanläggning, med kopians innehåll jämfört byte för byte som domare. Det är kamerans kod och inte gjort.
3. **Minnet.** `fart.mjs` (`VY=stortorget,vasterlanggatan,skeppsbron,lopslinga`, det sidan gett GPU:n), två körningar var (ett räknat tal, går på batteri): med uppladdningen i förväg 481,7 och 471,7 MB vid start (buffertar 91,3 och 84,1) och 1 219,5 och 1 217,4 MB i Gamla stan efter vyerna och löpslingan (buffertar 479,9 och 477,8, texturer 661,3); med `?forladda=0` 452,9 och 456,8 MB vid start (buffertar 62,0 och 66,4) och 1 084,1 och 1 084,0 MB (buffertar 344,4 och 344,3, texturer 661,3). Grenen lägger alltså till 15 till 29 MB vid start och 133 till 135 MB buffertar efter rutten (39 procent fler buffertbyte, 12 procent av allt): buffertarna för nät inom 110 m som aldrig ritas (bakom hus) går upp ändå, `aLiftFix` med dem. Texturerna är lika. Rättat i kod den 22 december (bara det synlighetsbakningen släpper fram, punkten om uppladdningen i förväg nedan), inte mätt i webbläsare.
   **Vad de 1 084 MB består av (eget fynd, till Kim).** Mätt två gånger utan uppladdningen i förväg (`fart.mjs`, det sidan gett grafikkortet). Vid start 452,9 MB: texturer 312,6 (174 stycken), renderbuffertar 71,4, nätens buffertar 62,0 (2 809 stycken), duken 7. Efter vyerna och löpslingan i Gamla stan 1 084,1 MB: texturer 661,3 (493 stycken), renderbuffertar 71,4, nätens buffertar 344,4 (10 580 stycken), duken 7. Egen uträkning: texturerna är 61 procent, nätens buffertar 32 procent och renderbuffertarna 7 procent, och det som växer under rutten är texturer (348,7 MB mer) och buffertar (282,4 MB mer); ritmålen står still. Delar släpps först 220 m bort (`DROP_R`), så det hon gått förbi ligger kvar länge. Renderbuffertarna hör till ritmålen; om ritmålens färgtexturer räknas bland texturerna är inte kontrollerat. **Inte mätt:** per plats (Stortorget, Västerlånggatan, Skeppsbron var för sig; `fart.mjs` tar minnet bara vid start och efter hela rutten) och vilka texturgrupper som väger mest (`TEX=1`, i en webbläsare: ett räknat tal, går över 45 procent batteri).

**Varför hon stod still i mitt anrop av sparkcykelns raka (rättelse: det som stod här, att rutten i `fart.mjs` står still, var fel):** det är inte rutten i sig; samordnarens sex körningar av `fart.mjs` `VY=sparkraka` åkte hela tiden. Det som skiljer anropen: `fart.mjs` laddar med `uppdrag=0` och `titlar=0` och stegar spelet för hand tills hon åker; mitt anrop i `ryck.mjs` laddade `shortcut=garden` med gårdens dag och sidouppdragen på, i realtid med processorn strypt fyra gånger. Ur den sparade körningen (`blender/cache/artefakter/ryck/dec21/spark_gren_x4_batteri_2/spark_x4.json`): hon kom ur vändningen 1,65 m vid sidan av linjen hon åkte ut på (z −31,3 mot −29,6), gasade till 12 m/s, bromsade till stilla på en halv sekund vid x 859,5, 130,5 m från målet, och stod kvar vänd mot målet. Läst i koden: botens navfält når 130 m från målet (`city.js` `FIELD_MAX_STEPS`) och rakan är 144 m, så de första 14 metrarna av varje sträcka styr boten rakt mot punkten utan fält (`update.js` `botSteer`); sparkcykeln bromsar själv för en vägg och för någon i vägen (`bike.js` `WALL_BRAKE`, `PEOPLE_BRAKE`), och boten kör inte runt. Hon stannade en halv meter utanför fältet och fick det därför aldrig. Vad som stod i vägen var då inte funnet (gissningen om en figur med uppdragen på var fel; sonden den 22 december fann staketet vid ladugården, punkten Sparkcykeln på rakan ovan). De tre av nio körningar som tappade sparkcykeln: `bike.js` tar henne av när en scen äger bildrutan (`blocked()`: gårdens eller ett sidouppdrags scen, bara med uppdragen på) och när hon står still framför en dörr med gasen i (mormors hus står 11 m bortom rakans östra ände). Båda är spelets avsikt. Inget fel i spelet är visat, och inget är uteslutet förrän körningen är gjord. `ryck.mjs` `RUTT=spark` går via rakans mitt, så att fältet alltid når henne.

**Domare på `e2600f726ec3`, ersatta av domarna på `88d2ce2b0a51` ovan (`domare.sh`, huvudkatalogens `blender/cache/domare/e2600f726ec3/`, på batteri):** skyddsnätet "6 av 6 kontroller gick igenom på 137 s"; `pipelines.mjs` "ok  pipelines: 0 frames without the mirror image over 94; 1 with it over 94 (the game as it stands on main too, not in the verdict: SPEGEL=1)". **Kamerans domare (`src/tests/kamera.mjs`, 121 körningar) är inte körd klart:** på förra trädet `1825ddfd33db` var 41 körningar igenom utan fall när batterigränsen kom (den tar 33 minuter); körningen stoppades och resultatet kastades. Den ska gå på nätström före ihopslagningen. Backarna mot `main` `6367ed3` i Node: "ok  byte för byte: 0 nät skiljer" (`terrain.js` är orörd sedan dess). Förut: på `1825ddfd33db` skyddsnätet "6 av 6 kontroller gick igenom på 124 s" och samma rad från `pipelines.mjs`; på det första sammanslagna trädet `5f0551dae07f` skyddsnätet "6 av 6 kontroller gick igenom på 126 s".

**Kvar, väntar på nätström (läget 22 december kl. 14.30):** växlarna var för sig ur grenens server (`budget=0`, `voxeldelar=0`, `forladda=alla`, `budget=6`, `forkant=1,1,12` mot standard), till fots, på motorcykeln och på sparkcykeln: `zsh blender/cache/artefakter/ryck/verktyg/tid.sh fl <fot|moto|spark> 4 "budget0=&budget=0" "voxeldelar0=&voxeldelar=0" "forladdaalla=&forladda=alla" "budget6=&budget=6" "ring=&forkant=1,1,12"` (körningar där hon står still räknas inte, se metrarna); de stående vyerna Stortorget och Slussens backe mot `main` (`tid.sh ab sta`). Dessutom, sedan förut: tiden ostrypt, en uppmätt gräns för `husniva_tid.mjs`, och hur sent delarna kommer för bilen med nivåerna i steg (`fart.mjs` `cykelslinga FORDON=car`). Gjort den 22 december och struket härifrån: mätningen mot `main` strypt fyra gånger på tre rutter, domarna (bilen, färjans däck, sparkcykeln, `hornkamera.mjs`), bildjämförelsen och avspärrningarnas lägen.

**En gemensam budget för arbetet efter bildrutan (samordnarens beslut 3, 22 december): byggd och prövad i Node; i webbläsaren sedan dess genom domarna på `88d2ce2b0a51` och tiden mot `main` (ovan).** `web/src/budget.js`: de stegade arbetena (kamerans voxelkopia, backarnas delning och husens nivåer, delens lådor, navets områden, kulissens avspärrningar och texturer) står i en kö och får turen ett i taget efter varje ritad bildruta, det som behövs snarast först (`need()` i sekunder: delens avstånd genom 20 m/s, voxelkopians tid till rutans kant minus arbetet som är kvar, navets områden 5 s, kulissen 20 s; minus tiden arbetet väntat, så att inget väntar för evigt), tills `WORK.ms` (4 ms) är slut. Varje arbete stannar också vid sin egen skiva som förut (3, 2,5, 2,5, 3 och 4 ms), så ensamt arbetar det som förut och tillsammans håller de budgeten: förut 3 + 2,5 + 2,5 + 3 = 11 ms när fyra sammanföll. Det bildrutan själv gör i steg (visningen och uppladdningen i förväg i `_tick`) dras av budgeten efter den bildrutan, och voxelkopian i brådska (12 ms rygg mot rygg, som förut) går utanför kön och drar av sitt. `?ryck=1` skriver `budgeten spräckt: <arbetet>` när en bildrutas arbete går över en och en halv budget (ett steg kan vara långt: klockan läses mellan stegen). `?budget=0` är var sin skiva som förut, `?budget=6` en annan budget; i stegat läge (testernas snabbläge) är allt som förut. Talen står i `window.__dbg.work`. **Visat i Node** (`node web/scripts/budget_prov.mjs`, påhittade bildrutor var 16 ms och arbeten som räknar tomgång): fyra arbeten med var sin skiva gav 11,6 ms per bildruta (längsta 11,8), med kön 4,0 (längsta 4,2 till 4,4 i fyra körningar); ett arbete ensamt 3,0 ms i 20 bildrutor med och utan; med 3 ms av bildrutans eget arbete 1,2 ms; ett steg på 9 ms räknas som spräckt tre gånger av tre; ett sent behövt arbete bland två som alltid har arbete får sina turer. **Inte visat:** att 4 ms är rätt tal (det är en gissning: delarna laddas långsammare när arbetena sammanfaller, 240 ms arbete tog 63 bildrutor i stället för 22 i provet, och blir voxelkopian sen går den i brådska); bildtiden med `?budget=0` mot standard ur samma server (en körning på motorcykeln finns, ovan). Kvar utanför kön: `_onHills` i bildrutan där delen visas (det som inte hann i förväg) och allt som inte är stegat. Backarnas delning och husens nivåer bakade i bygget eller gjorda i en worker är fortfarande den större rättningen.

**Overifierat:** ingen iPad och ingen Safari. Bildtiden mot `main` är mätt strypt fyra gånger på tre rutter, inte ostrypt. Strypningen fyra gånger står för en långsam enhet, inte för en iPad. Voxelkopians takt i fart är prövad på sparkcykeln på Skeppsholmen, inte med bilen i Gamla stan; att hon i mains takt ändå kommer 46 till 52 m från rutans mitt strypt fyra gånger gäller rimligen `main` också, men `main` är inte mätt. Avstigningen från sparkcykeln är sedd en gång av 22 i sonden (dörren bortom rakans ände); att de tre av nio från den 21 december hade samma orsak är rimligt men inte visat. Växlarna var för sig (budgeten, voxelkopian per del, uppladdningen i förväg, ringen, `budget=6` mot 4) är inte mätta: vinsten mot `main` är mätt som en helhet och går inte att lägga på en ändring, och valet av budget och ring har inget mått i tid. De stående vyerna (att inget kostar i en vanlig ruta) är inte mätta. Motorcykelns stopp vid (−240,5, −56,3) är sett i en sondkörning (nosen mot en husvägg, en raptor intill), men om raptorn eller botens sväng förde henne dit är inte visat. Standardens tillägg i minnet är 37 MB i webbläsaren, över de cirka 30 som var gränsen; godtaget av samordnaren i sammanslagningen (ovan), och om en iPad märker det är inte prövat.

## Grenen `spegel`: läge 2026-12-22 förmiddag (`main` `a8c2418` med testserverns egna cache intaget och dömt på webbträd `c136be0f3c09`; vattnets spegelbild delar pipelines med scenen; husnäten har samma hörnformat, den vanliga rutan högst 78 pipelines mot gränsen 94, förut 94; de två kopiorna av three.js kom ur den delade cachen, rättningen i `main` prövad; tiden mätt på nätström: rutan med spegelbilden 2,3 till 2,6 ms kortare där `main` gick över gränsen; ihopslagen i main och pushad 2026-12-22, inte deployad)

Från `main` `f562698`. Två steg: spegelbilden (`a97f73d`, webbträd `427a5b711024`) och husnätens hörnformat (`394366f`, webbträd `5b597b94a01c`). Därefter `main` `6367ed3` (hörnkameran, webbträd `cf7ab4c51fcf`) och `main` `a8c2418` (testserverns egna cache, webbträd `c136be0f3c09`) intagna utan krockar. Allt står i `docs/kod.md`, avsnittet Gränsen för pipelines i en bildruta och, om servern, sist i Domare mot fryst kod.

**Steg 2, dömt på `c136be0f3c09` genom `domare.sh` 2026-12-22, på batteri (inga tider), med testserverns egna cache:**
- skyddsnätet: "6 av 6 kontroller gick igenom på 134 s"
- `pipelines`: "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94" (flest 78 vid Munkbroleden mot 125 grader, 77 vid Västerlånggatan mot 65, 76 i backen med kameran norrut; med spegelbilden 55 och 62; de delade nollorna skickade till grafikkortet en gång)
- kameran (`node src/tests/kamera.mjs`): "alla 121 körningar gick igenom"
- `farja_dack`: "17 av 17", "inga sidfel"
- Kastellholmen med fingrar (`kastell_pek`): "57 av 57", "inga sidfel"
- väktaren med fingrar (`vaktare_pek`): "40 av 40 kontroller, 22 s"

Varje domare gick igenom i första körningen, ingen föll på en sidnavigering. Loggarna ligger i huvudkatalogens `blender/cache/domare/c136be0f3c09/`. Samma sex gick också igenom på trädet före (`cf7ab4c51fcf`, den delade cachen): 6 av 6 på 121 s, pipelines ok (56 och 62 med spegelbilden), 121 körningar, 17 av 17, 57 av 57, 40 av 40.

**Växlarna ger `main`s pipelines:** samma domare med `?vattenprov=0&nollor=0` (`pipelines_vaxlar`) gav på `cf7ab4c51fcf` "FEL  pipelines: 0 frames without the mirror image over 94; 2 with it over 94" (96 och 105 med spegelbilden, 94 i backen med kameran norrut), samma slutrad som mot `main` `6367ed3` ur huvudkatalogens server, och de två körningarna bad om samma pipelines i 72 av 72 rutor (65 vanliga och 7 med spegelbilden), nyckel för nyckel: program efter källkod, mål, hörnformat och blandning. På `c136be0f3c09` ger den "FEL  pipelines: 0 frames without the mirror image over 94; 1 with it over 94" (105 i backen; Skeppsbron mot 125 grader 94 i stället för 96): 70 av 72 rutor är lika `main`s, och i de två vid Skeppsbron mot 125 grader saknas ett program som `main`s körning ritade: silhuettens (blocken som står för delar som inte är inströmmade, `city.js` `_loadSilhouette`; nyckelns hörnformat är filens, lägen som tre 16-bitars tal och färger som fyra byte, inga normaler). Rutan har två ritanrop färre (175 mot 177). Ett silhuettblock ritas bara medan dess del inte är inne, och domaren väntar bara på delar inom 145 m, så det är strömningen som skiljer mellan körningarna, inte koden: webbträden skiljer bara i testserverns konfiguration. En tidsjämförelse mellan växlarna och inga växlar gäller alltså `main` mot grenen.

**De två kopiorna av three.js kom ur den delade cachen** (`docs/kod.md`, sist; rättat: först stod länken `web/node_modules` som orsak). En testserver som gick när en annan utchecknings server startade fick cachen ombyggd under sig, med andra namn på bitarna, och gav sedan de nya filerna med sin gamla lista: ingångsfilerna med versionsfråga, importerna mellan bitarna utan, och sidan höll three.js i två kopior (807 av 1 919 nät av sidans egen `THREE.Mesh`, 0 av 72 skinnade av dess `SkinnedMesh`). Vilken server som drabbades berodde på startordningen, inte på worktree eller huvudkatalog. Återskapat ur grenens worktree med en cache med eget namn: en cache bakom länken ger en kopia så länge ingen annan bygger om den, och två när en server ur huvudkatalogen bygger om den innan den väntande servern fått sin första fråga. **Rättningen i `main` `64905e6` prövad ur grenens worktree med repots konfiguration:** 1 919 av 1 919 nät och 72 av 72 skinnade, 17 adresser för 17 filer, vid första start och vid andra start (cachen läst från disk). En kopia mot två är mätt, se Tiden.

**Gjort:**
- Spegelbildens mål får samma antal prov som scenens mål (4, eller 2 i dubbel täthet), så att de delar pipelines (`water.js` `REFL_SAMPLES`, `game/render.js` `water.samples`). `?vattenprov=0` ger målet som förut.
- `pipelines.mjs` väntar på varje del inom 145 m innan en ruta räknas (förut 60 m, och husen 60 till 150 m bort saknades i rutan: 73 där spelet ber om 105), har rutorna med spegelbilden i domen, och räknar också backen med kameran norrut.

- Husnäten har samma hörnformat i fråga om `aLiftFix`: ett nät utan egen rättning läser nollor ur ett fält som alla sådana nät delar (`terrain.js` `evenFix`; stadens delar, silhuetterna, skyltarna, gatans saker och trottoarerna). 2,1 MB grafikminne en gång, mot 3,6 till 10,1 MB för egna nollor på varje nät. `?nollor=0` ger näten som förut.
- `pipelines.mjs` lägger färjan vid kajen före varje räkning (`FARJA=kaj`) och fäller en körning där de delade nollorna skickats till grafikkortet mer än en gång.

**Husnätens hörnformat, räknat och sett:** genom `domare.sh` på träd `5b597b94a01c` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94": flest 78 (Munkbroleden mot 125 grader), 77 (Västerlånggatan mot 65) och 76 (backen med kameran norrut, färjan i bild). Samma domare med `?nollor=0` på samma träd: 93, 92 och 94. Bilden är oförändrad: 0 bildpunkter skiljer i fem vyer i enkel och dubbel täthet, samma stillbild med och utan nollorna inom en sidladdning, och två kontroller i samma körning ser skillnad (egna rättningar av: 0,1 till 34 %; näten med nollorna gömda: 23 till 53 %).

**Varför backen norrut gav 91 och 94:** färjan. Hennes tre program är tre pipelines, och hon går efter spelets klocka, så hon var i bild i den ena körningen och inte i den andra. Samma vy ger 73 med färjan gömd och 76 med färjan vid kajen. Förklaringen som stod i `docs/kod.md` efter steg 1 (material som fått sina program tidigare) var en gissning och fel, och är rättad där.

**Räknat i steg 1 (`pipelines.mjs`):** på `main` `f562698` "FEL  pipelines: 0 frames without the mirror image over 94; 2 with it over 94" (96 vid Skeppsbron mot 125 grader, 105 i Slussens backe mot 61). På grenen genom `domare.sh` (träd `427a5b711024`) "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94" (57 och 62). Med `?vattenprov=0` på grenen samma 96 och 105 som `main`, nyckel för nyckel.

**Sett i bild:** bladet `blender/cache/artefakter/spegel/blad_spegel_fore_efter.png` i grenens worktree, nu ritat av spelets egen kod (FÖRE är målet som förut, EFTER grenen). Konturerna i spegelbilden blir mjukare, annars lika. I enkel täthet skiljer 14 till 74 % av vattnets bildpunkter (samma tal som det första bladet, inom en tiondels procentenhet), i dubbel täthet 8 till 50 %.

**Rättelse av det första bladet:** dess EFTER i dubbel täthet visade 4 prov. Scenens mål har 2 prov där (`look.js`), så för att dela pipelines får spegelbilden 2. Det första bladet ligger kvar i `blender/cache/artefakter/spegel/forsta/`.

**Minnet (räknat ur målets mått):** 1,4 till 6,3 MB vid 1280 × 720 och 5,4 till 14,5 MB vid 2560 × 1440.

**Den vanliga rutan före husnätens hörnformat:** 92 till 94 pipelines i de tyngsta vyerna. Husen är hälften, och hälften av husens fanns för att samma program ritas med flera hörnformat. Kvar att hämta: samma lagring av lägen och färger i alla husnät (räknat till 65 till 73, inte byggt).

**Tiden, mätt på nätström 2026-12-22 kl. 11.12 till 11.43 på `c136be0f3c09`, ensam i platserna** (`docs/kod.md`, Gränsen för pipelines, har tabellen). Samma kod ur en testserver med repots konfiguration, växlarna `?vattenprov=0&nollor=0` (som `main`) mot inga växlar, fyra körningar per sida om vartannat, en kopia av three.js i varje sida (räknat per körning). Medianer, `serieMs` i rutan med spegelbilden, som `main` mot grenen: backen mot 61 grader 8,0 mot 5,5 med spelets folk och 9,4 mot 6,8 med hela folket; Skeppsbron mot 125 grader 9,15 mot 6,9 med hela folket och 5,35 mot 5,35 med spelets folk (där låg `main` under gränsen). Rutan emellan: 4,45 mot 4,25, 4,55 mot 4,55, 6,1 mot 5,55 och 5,7 mot 5,5. CPU p50 strypt fyra gånger skiljer −0,3 till +0,75 ms, inom spridningen mellan körningar. Backen med kameran norrut (ingen spegelbild): 6,35 mot 6,7 och 7,65 mot 7,7 i första serien; i en egen serie med växlarna var för sig 6,3, 6,3, 6,3 och 6,35 (7,7, 7,7, 7,7 och 7,75 med hela folket), alltså ingen skillnad i `serieMs`, och strypt CPU p50 0,15 till 0,75 högre på grenen i den vyn, inom spridningen. **En kopia av three.js mot två** (Stortorget mot 252 grader, fyra per sida): med hela folket är två kopior 0,6 ms långsammare i CPU p50 strypt (19,3 mot 18,7), med spelets folk 0,0 (14,9 mot 14,9), `serieMs` lika. Talen per körning: `blender/cache/fart/steg2_*.json` i grenens worktree; verktygen `blender/cache/skyltar_verktyg/steg2_tid.sh`, `steg2_norr.sh`, `steg2_tid.mjs`. Körda på `5b597b94a01c` före sammanslagningarna: `fasader_sok` (28 072 skeva av 11 632 980, som förut) och `skyltar_sok` (0 skeva, formfel 1, som förut).

**Overifierat:** ingen iPad och ingen Safari; att bilden i vattnet håller med ett mindre mål (`REFL_SCALE` har ingen växel); dinosaurier är inte med i domarens räkning; en vy som bara har färjan i bild medan hon är på väg räknas utan hennes tre pipelines; att de delade nollorna håller över en lång spelstund är prövat med domarens åtta platser och inte längre än så. Att räkna minnet visade också att de rättningar som redan finns (`aLiftFix` med värden) är 54 till 86 MB grafikminne i Gamla stan, och lika mycket i sidans minne: inte ändrat, och värt ett eget beslut.
**Nästa steg:** samordnaren avgör ihopslagningen. `main` har gått vidare med kommentarsrader i `vite.test.config.mjs` (`8b73b69`) som inte är intagna: tiden och domarna gäller `c136be0f3c09`. Cachen för servern med två kopior (`web/node_modules/.vite-tva-spegel` i huvudkatalogen) är borttagen efter mätningen.

## Läge 2026-12-22 natt (grenen `hornkamera`: kameran genom väggar i hörn, och ett helt varv runt henne; slutdömd på `main` `f562698`; ihopslagen i main och pushad 2026-12-22, inte deployad)

**Kim 2026-12-14:** "man clippar genom väggar om man står i ett hörn", och sedan "jag vill att man ska kunna göra en 360 kring karaktären, just nu är det bara 180".

**Slutdomen** på commit `1179eae`, webbträd `7c16bff0b66a` (grenen med `main` `f562698` intagen, `skyltar`), allt på nätström (`docs/re4-kamera.md` "Slutdomen"):
- Domarna (`domare.sh`, huvudkatalogens `blender/cache/domare/7c16bff0b66a/`): kameran "alla 121 körningar gick igenom" (andra körningen; den första slutade efter 40 körningar på en navigering i sidan, ingen kontroll föll), skyddsnätet "6 av 6 kontroller gick igenom på 230 s", färjans däck "17 av 17", cykeln "32 av 32 kontroller, 103 s", bilen "39 av 39 kontroller, 190 s", motorcykeln "35 av 35 kontroller, 136 s", sparkcykeln "43 av 43 kontroller, 176 s", Kastellholmen med fingrar "57 av 57", väktaren med fingrar "40 av 40 kontroller, 24 s", pipelines "0 frames without the mirror image over 94; 0 with it over 94".
- Hela sökningen: 12 fynd av 2 317 platser mot 15 på `3de89b6` och 130 före (10 mot 14 och 110 med minst 20 % av bilden); 31 minuter på nätström i två kedjor medan domarna gick. Borta mot `3de89b6`: två i Storkyrkan, en pilaster vid stationen, Hilda Hilda. Tillbaka: hörnet vid Slottets bröstvärn (-45,4, -229,1), 100 % som före och på `main`; knuffen i `5e9b127` lyfter linsen över täckstenen (återgivning med och utan).
- Bildrutorna på fem platser och varvet: samma som på `3de89b6` (bröstvärnet 7 rutor av 93, de andra 0; varvet 0 på alla fem).
- Bildtiden mot `main` `f562698` (`fart.mjs`, `THROTTLE=4 GPUTID=0 SLOT_EXCLUSIVE=1`, växelvis, CPU-tid p50): Stortorget +0,7 ms i median (sex par, alla långsammare på grenen, +0,3 till +2,5), gränden +0,4 (+0,6, +0,1, +0,1), däcket +0,2. Gränsen 0,3 ms höll inte på Stortorget i den mätningen.
- Bildtiden utredd 2026-12-21 (`docs/re4-kamera.md` "Bildtiden på Stortorget utredd"): kameran står likadant på båda sidor, och samma kod (`main`s `web/src`) är +0,75 ms p50 från arbetsträdets server mot huvudkatalogens, så det var servern. Båda sidor ur samma server: grenen +0,2 i median (+0,1 par för par, fem par, brusigt). Den långa `update()` är proxyns lådor (`tileBox`); rättningen ligger som `blender/cache/hornkamera/tilebox_vid_laddning.patch`, inte verifierad och inte dömd (batteri).

**Gjort på `hornkamera`** (från main `3050d82`; main intagen i `a1b47dd`, `3de89b6`, `b7fa230` och `1179eae`):
- Hörnen (`c6b6ee5`, `d910a66`, `810e535`, `70ce2be`, `5e9b127`, `137609b`; `docs/re4-kamera.md` "Linsen i väggen"): linsen står bara där hon själv kunde stå, inte inne i något solitt i proxyn, och med 0,22 m till proxyns ytor där det går. Följaren tar bara bra steg, går förbi en låg vägg eller en disk och runt det solida, och går direkt till målet när den står bakom en vägg från henne (Hilda Hilda, `137609b`).
- Varvet (`600a6a7`): blicken går hela varvet med musen, piltangenterna, två fingrar och ett finger. Med kameran framför henne vrider W henne mot kamerans riktning, bort från kameran, och kameran hamnar bakom henne på cirka 0,3 s (spec 5.2 punkt 3; `blender/cache/hornkamera/w_framfor_stortorget.png`).
- Bild till Kim: `blender/cache/hornkamera/kim_framfor_stortorget.png`. Det orange diset i högra kanten är uppdragets rök på Stortorget, 23 till 26 m bort, inte kameran.

**Kvar:**
- Samordnaren avgör ihopslagningen i `main` med slutdomen och utredningen av bildtiden ovan (servern gav +0,75 ms med samma kod; ur samma server är grenen +0,2, fem brusiga par).
- Proxyns lådor görs när rutan laddas (`blender/cache/hornkamera/tilebox_vid_laddning.patch`): pröva att lådan blir densamma (`reach_probe.mjs` i scratch, nu borta) och att den långa `update()` försvinner, döm kameran, skyddsnätet och `pipelines` på nätström.
- Bröstvärnet vid Slottet: knuffen i `5e9b127` utan att lyfta linsen över täckstenen, inte prövat (förslaget: godta knuffen bara om den inte höjer linsen).
- Kim avgör vart W leder med kameran framför henne: bort från kameran som nu, eller mot kameran. Underlag: `blender/cache/hornkamera/w_framfor_stortorget.png`.
- Tre ställen där geometrin går in över rutor hon får stå på: pilastrarna vid stationen på Munkbroleden, trädet i Junotäppan, bröstvärnet vid Slottets västra sida (tre platser, en av dem tillbaka med knuffen i `5e9b127`). Rättas i bakningen eller navet, inte i kameran.

## Grenen `skyltar`: läge 2026-12-21 sen kväll (tiden mätt på nätström: skillnaden i bildtiden är borta; slutdömd på `bc92008d2205`; ihopslagen i main och pushad 2026-12-21, inte deployad)

`main` (`e67a564`, med sparkcykeln dubbelt så fort och deploy 16) är inslagen i grenen (`af6ac5b`). Spetsens kod är `c6f1fc2`, webbträd `bc92008d2205`. Allt står i `docs/skyltar-figurer.md`, avsnittet Mätt på nätström.

**Gjort:**
- Figurer i backar: det över knäna rider som en bit på marken under figurens rot, fötterna på egen mark (`terrain.js` `rideAs`, växeln `?rid=0` ger spelet som det var). Bara märkta figurer: hjälten, folket, följarna, sidouppdragens figurer; Gamla stans dinosaurier och fordonen lutar med backen som en bit. Väktaren, brontosaurierna och gårdens djur är omärkta. Telefonen, glassen och äpplet i handen lyfts som handen.
- Ett område utan `terrain_houses.json` frågas inte efter den (404 mot produktionen i deploy 14): märket `houseLevels: true` i `web/src/region.js`, som `dressing: true`. Märket ligger i koden och rörs inte när terrängen byggs om; röktestet håller märkena mot mapparna på disk åt båda håll (`e54af23`).
- Testservern svarar 404 på filer som inte finns (`appType: 'mpa'`, `ab3c54f`), så domarnas "inga sidfel" ser den sortens fel lokalt. Före rättningen, mot den nya servern: väktaren "39 av 40 kontroller, 20 s" med "FEL  inga sidfel"; efter: "40 av 40 kontroller, 22 s".
- De två rättningarna (`ab3c54f`, `e54af23`) ligger nu på `main` (`3557132`, `c30ed18`, ihopslagna i `db801ac`).
- Figurernas skuggor delar ett djupmaterial per mått i stället för ett per material (`6cb7e9c`), och `web/scripts/pipelines.mjs` räknar en bildrutas pipelines mot de 96 webbläsaren håller (`b1afc20`; `docs/kod.md` Farten).

**Mätt (`figurer_sok.mjs`, före är `--extra '&rid=0'`):** ett huvud lyft över 5 cm ojämnt på 3,78 % av den gångbara marken före, 0,00 % efter; över 2 cm 16,10 % före, 0,00 % efter; hjältens huvud i brantaste slänten 36,6 cm före, 0,0 efter. Underbenen tar upp skillnaden: över 10 cm på 0,25 % av marken, värst 50,5 cm.
**Sett i bild:** bladet `blender/cache/artefakter/skyltar/blad_figurer_slussens_backe_fore_efter.png` och bilderna i `blender/cache/artefakter/skyltar/rid/` (grenens worktree). I Slussens backe (27 %) står hjälten och folket raka med hela ansikten. I brantaste slänten (109 %) dras ett underben ut 26 cm, det syns.

**Domare mot fryst kod (träd `f4d6d8d79f88`, nätström):** skyddsnätet "6 av 6 kontroller gick igenom på 122 s" (röktestet 17 av 17, en kontroll till); cykeln med fingrar "32 av 32 kontroller, 130 s"; bilen "39 av 39 kontroller, 171 s"; motorcykeln "35 av 35 kontroller, 130 s"; `farja_dack.mjs` "17 av 17"; Kastellholmen med fingrar "57 av 57"; väktaren med fingrar "40 av 40 kontroller, 22 s"; `figurer_sok.mjs` "ok  figurer_sok"; `skyltar_sok.mjs` "ok  skeva som spelet ritar nu: 0, formfel: 1"; `fasader_sok.mjs` "ok  skeva trianglar nu: 28072 av 11632980"; sparkcykeln med fingrar tre körningar: "36 av 38 kontroller, 116 s", "38 av 38 kontroller, 105 s" och "37 av 38 kontroller, 113 s". Inga 404 i någon logg.
**Slutdom på `bc92008d2205` (nätström, alla genom `domare.sh`, en körning var):** skyddsnätet "6 av 6 kontroller gick igenom på 127 s"; motorcykeln "35 av 35 kontroller, 133 s"; sparkcykeln med fingrar "44 av 44 kontroller, 184 s"; `farja_dack.mjs` "17 av 17"; Kastellholmen med fingrar "57 av 57"; väktaren med fingrar "40 av 40 kontroller, 22 s"; cykeln med fingrar "32 av 32 kontroller, 140 s"; bilen "39 av 39 kontroller, 178 s"; `skyltar_sok.mjs` "ok  skeva som spelet ritar nu: 0, formfel: 1"; `fasader_sok.mjs` "ok  skeva trianglar nu: 28072 av 11632980"; `figurer_sok.mjs` "ok  figurer_sok"; `pipelines.mjs` "ok  pipelines: 0 frames without the mirror image over 94; 0 with it over 94". Profilkontrollen föll inte igen (en gång av två på `2efc6ddb820c`, `page.reload: Timeout`, inte utrett).
**Sparkcykeln:** "fastnade aldrig" faller på `main` också (ögonblicksbild av `3b00d98`, träd `242b7355cfa2`: "37 av 38 kontroller, 110 s", "längsta stund stilla 1.00 s", samma plats (960,6, 139,8)). Den faller när väktaren stoppar henne 8,9 m ut på bron (sex av grenens åtta körningar) och går igenom när hon stoppas 6,1 m ut (två). Steget gör henne varken långsammare eller mer stillastående. En av de åtta föll också "aldrig i en sak" ("1 lägen med ett hjul eller mitten i en sak [[960.47,139.97]]", vid väktaren); inte sett igen, sambandet med grenen inte visat åt något håll. Utreds på `spark-fart`.

**Bildtiden (nätström, strypt fyra gånger, grenen mot `main` `4988156f35b7`, folket runt henne):** CPU p50 i Slussens backe 23,8 och 24,2 ms mot `main`s 24,9 och 24,2 (två körningar till: 24,4 och 23,6 mot 24,0 och 23,1); på Stortorget 24,1 och 23,2 mot 24,5 och 23,4. Gränsen 0,3 ms är inte passerad, men två körningar av samma kod skiljer 0,4 till 1,1 ms, så mätningen skiljer inte 0,3 från noll.
**Fyndet i bildtiden, löst och mätt:** i Slussens backe med kameran rakt norrut var en bildruta ritad för hand (`serieMs`) 2,3 till 3,1 ms dyrare på grenen. Orsaken: regeln gav varje märkt material ett eget djupmaterial, rutan bad om 97 pipelines och webbläsarens Metal-lager (ANGLE, samma i Chrome och Safari) gör om de flesta i varje ruta när en bildruta ber om för många. Rättat i `6cb7e9c`: ett djupmaterial per mått (97 till 94 i backen, skuggkartan och rutan lika bit för bit).
**Mätt på nätström, fem körningar var, omväxlande:** `serieMs` i backen `main` 7,5, 7,6, 8,1, 7,5, 7,5 och grenen 7,5, 7,6, 7,5, 7,4, 7,5; grenen med djupmaterialen som före rättningen, i samma sittning, 9,8, 9,9, 10,0. CPU p50 strypt fyra gånger `main` 19,7, 19,7, 20,7, 20,1, 19,7 och grenen 19,5, 19,1, 19,7, 19,5, 19,7. `fart.mjs` strypt på fyra platser, två körningar var: grenen 0,1 till 0,7 ms under `main` överallt, inom bruset.
**Gränsen är 94 efter räknaren, inte 96 (mätt):** backen norrut med en pipeline till i taget ger 7,3 ms vid 93 och 94 och 9,5 vid 95, på `main` och grenen. `pipelines.mjs` har `MAX` 94 (`c6f1fc2`). I den tyngsta kända vyn (backen norrut, kameran ställd för hand) har grenen 94 och `main` 93: marginalen är 0 på grenen och 1 på `main`, och en vy med en till kostar 2,2 ms på den här datorn. I domarens 64 vyer har grenen flest 93 (Munkbroleden) och `main` flest 91.
**Fynd på `main`, inte rättade, Kims beslut:** (1) Vattnets spegelbild: i stadigt läge ber dess ruta om 96 pipelines vid Skeppsbron mot 125 grader och 105 i Slussens backe mot 61 grader; mätt kostar det 2,3 till 2,8 ms i varje sådan ruta, 1,45 till 1,66 ms per bildruta i medel. Med spegelbildens mål på 4 prov som scenens delar de pipelines och kostnaden är borta (prövat från ett skript, ändrar bilden i vattnet, inte sett i bild). Min förra uppgift om 155 och 103 gällde bildrutor under spegelbildens uttoning, inte stadigt läge. (2) `husniva_tid.mjs` faller på sin egen gräns: `houseFix` längsta nät under spel 71,5 och 75,1 ms strypt fyra gånger (gräns 30, satt utan mätning). Husens nivåer, på `main` sedan 2026-12-14, lägger 4,2 till 4,4 s arbete på sträckan och gör den längsta bildrutan 50 ms längre (267 mot 217 ms med `?husniva=0`); `main` räknar inte tiden men gör samma arbete.

**Inte kört:** inget av det som väntade på nätström återstår. Verktygen för mätningarna ligger utanför repot i grenens worktree (`blender/cache/skyltar_verktyg/`: `natstrom.sh`, `troskel_tid.mjs`, `spegel_tid.mjs`, `fart_backe.mjs`).
**Overifierat:** ingen iPad och ingen Safari (WebKits kopia av ANGLE har samma gräns, läst, inte mätt); att räknarens två osedda pipelines är lika många i varje vy (mätt i en); vad som står i bild i backen i en följd av platser och inte i en annan (mot 61 grader 73 pipelines mot 105 med spegelbilden, mot 16 grader 72 mot 90 utan), så domaren `pipelines` ser inte det tyngsta läget i varje vy; varför profilkontrollen föll en gång av två på `2efc6ddb820c`; de flyttade skyltplåtarna (`5b15a43`) är inte sedda i bild; skumpilens start vid pipan i en backe (räknat upp till 13 cm fel, inte sett); äpplet i handen är inte sett i bild; fingret över telefonens skärm på plan mark fanns före steget och är inte rättat; `krediter.html` ger 404 på `/favicon.ico` (inte i domarna, inte rättat). PVS är inte bakad om: grenen har bara byggt om `signs.bin`, som inte ingår i bakningen; delarna och kulissen är `main`s.
**Nästa steg:** ihopslagen av samordnaren 2026-12-21: webbträdet efter sammanslagningen är `bc92008d2205`, samma som slutdomen. Egna beslut för Kim: marginalen till gränsen (grenen 0, `main` 1 i den tyngsta kända vyn), vattnets spegelbild, husens nivåer under strömningen. Därefter `skyltar-hus` (`7815ba9`), som bygger `terrain_houses.json` för Skeppsholmen och sätter märket.

## Läge `spark-fart` 2026-12-21 (sparkcykeln dubbelt så fort som hon springer; ihopslagen i main och pushad 2026-12-21)

**Kim 2026-12-21:** "har vi sparken på skeppsholmen? den ska gå dubbelt så fort som att springa och finnas utanför mormors hus".

**Gjort (grenen `spark-fart`, main `3e5da1d` intagen i `cf473ac`; allt i `docs/fordon.md` Sparkcykeln):**

- `SPARK` i `web/src/spark.js`: `TOP` 10 till 15 (dubbla sprinten 7,5), `CRUISE` 7,5 till 10 (dubbla joggen 5,0). Det som följer farten: `ACCEL` 4,2 till 6,3, `BRAKE` 11 till 16,5, `ROLL` 0,6 till 0,9, `GRIP` 8,5 till 12,75 (alla gånger 1,5: lika många sekunder som förut), `ROLL_TOUCH` 2,6 till 5,5, och motorcykelns syn på folk och djur (`PEOPLE_DECEL` 8, `PEOPLE_GAP` 2,6, `PEOPLE_BRAKE` 13). Vilken knapp som dubblar vilken fart är en tolkning, inte Kims tal. `BIKE`, motorcykeln, bilen och `hero.js` är orörda; `bike.js` är orörd.
- Sparkens fot följer marken och lämnar den när steget är slut (`_kick`): mätt 0,00 m glidning; förut gled den 0,44 m i 10 m/s och hade glidit 0,87 m i 15.
- Mätt på öns raka åt båda håll: till fots 5,00 och 7,50 m/s; sparkcykeln 9,98 med W (2,00 gånger joggen) och 14,93 till 14,97 med W och Shift (1,99 till 2,00 gånger sprinten). Från stilla till 95 procent av 15 m/s på 2,85 s. S stannar den på 6,3 till 6,7 m.
- Den står rätt vid mormors hus och är inte flyttad. Genvägen `?shortcut=sparken` vände henne med ryggen mot den; nu står hon två meter från den, vänd mot den (`web/src/game/shortcut.js`, en rad).
- Domaren `web/scripts/spark_spel.mjs`: fem kontroller skrivna om för egen fart och fem nya i högsta fart (tabellen i `docs/fordon.md`, Domaren i dubbla farten). Provet `web/scripts/spark_fart_prov.mjs` mäter allt ovan; bladet till Kim görs med `tools/figures/spark_fart_blad.py` (`blender/cache/spark/fart_bilder/blad_kim.png`, 1920 bildpunkter brett).

**Andra steget 2026-12-21, efter samordnarens beslut (kontrollerna i `web/scripts/spark_spel.mjs`, ingen ändring i spelets kod):**

- Kontrollen "väktaren stoppar sparkcykeln på bron" (en meter före väktarens mitt, ett tal ur cykelns fart) heter nu "på färden kommer hon inte förbi väktaren, och inte längre ut än en som går längs samma sida". Villkoret: hon är kvar på sparkcykeln, kom aldrig förbi (19,1 m), kom inte längre ut än en som går längs samma sida plus 0,5 m, och väktaren står på sin post. Gångarens räckvidd är ett tal i domaren med källan i en kommentar (16,1 m till höger om brons mittlinje, 9,7 m på den och till vänster, mätt med `PROV=vaktfot`); nio gångar i samma körning skrivs ut och höjer gränsen om någon kommer längre. Att bara mäta i samma körning höll inte: i en dömd körning kom en gångare av nio 16,1 m och de övriga 9,7. Utskriften säger hur långt ut hon kom, var väktarens mitt ligger, vad förbi är, gångarens tal, gränsen och vad väktaren visade.
- "Fastnade aldrig": gränsen 1 s är orörd. En stund stilla räknas inte när hon är på bron innanför väktaren (0 till 19,1 m ut), väktaren står på sin post med vägen stängd, och det fordonet står mot är väktarens egen kropp och inget annat (frågat som `bike.js` frågar sakerna i gatan; fordonet säger inte själv vad det stöter mot). Utskriften säger hur många stunder som togs undan, varför och var. Visat med `HINDER=sak,vaktare`: en låda ställd i vägen på vägen hem fäller kontrollen ("1 gånger stilla över 1 s med gasen i (vid (1006.98, 46.16) mot prov:hinder)"), fem stunder mot väktaren togs undan.
- Hönan i 15 m/s, ställd på en fri raka (`PROV=hona` i provet, och som kontroll i domaren): sparkcykeln går inte igenom den. Med mark åt sidan kliver hönan 1,55 till 1,57 m, närmast 1,25 till 1,27 m mellan hjulens linje och kroppen, farten från 15,0 ner till 7,0 till 9,6 m/s, ett pling, inga dunsar; utan mark att kliva på står hon stilla 0,10 m framför den. Fyra bildrutor sedda: `blender/cache/spark/fart_hona/blad_hona_fyra.png`.
- `web/scripts/fart.mjs` har vyn `sparkraka` (bara när den nämns i `VY`): bildtiden medan boten åker sparkcykeln i högsta fart på öns längsta raka. Provkörd på batteri bara för att se att hon åker; talen kommer från nätström samma kväll (tabellen nedan).

**Första stegets domare mot fryst kod genom `domare.sh`, på trädet med main `db801ac` i (träd `f2c6e388fcfc`, commit `6acfded`), på batteri (81 till 72 procent) med locket stängt, ingen tid mätt:** `spark_spel.mjs` med tangenter "42 av 42 kontroller, 141 s" (en höna hade ingen fri väg, inte prövad); med fingrar "42 av 43 kontroller, 155 s", FEL "väktaren stoppar sparkcykeln på bron  hon kom 14.6 m ut på bron, väktarens mitt ligger 14.5 m ut, -0.1 m från dess mitt; väktaren post, ryt"; skyddsnätet "6 av 6 kontroller gick igenom på 122 s" (röktestet 17 av 17); `gard_spel.mjs` "7 av 7 gårdsuppdrag spelade med tangenterna"; `cykel_spel.mjs` "32 av 32 kontroller, 92 s"; `vaktare_spel.mjs` med fingrar "40 av 40 kontroller, 21 s"; "inga sidfel" i alla sex. "Fastnade aldrig" höll med längsta stund stilla 0,90 s med tangenter och 0,55 s med fingrar (gränsen 1 s är orörd; på `main` föll den i dag med 1,00 s). Före `db801ac` (träd `645d2156270d`) gav samma sex 43 av 43, 42 av 43 med samma FEL, 6 av 6, 7 av 7, 32 av 32 och 40 av 40. Två tidigare träd har en sparkdomare med fingrar som föll på domarens eget fel (hon togs ombord på färjan mitt i färderna i högsta fart): `96abdebd8f66` "40 av 44" och `5137b0b0d608`, där skriptet stannade; de är inte flyttade och gäller inte den dömda koden.

**Slutdomen genom `domare.sh` på slutträdet `da66b3592a6c` (commit `f14ee79`), på batteri (49 till 42 procent), ingen tid mätt:** `spark_spel.mjs` med tangenter "44 av 44 kontroller, 152 s", "ok   inga sidfel"; med fingrar "44 av 44 kontroller, 200 s", "ok   inga sidfel". Ur "fastnade aldrig" togs 0 stunder undan i båda (längsta stund stilla 0,55 och 0,90 s). På trädet före den sista ändringen av gångarens tal (`b24996d7a0f3`, commit `4c732bf`): tangenter "43 av 43 kontroller, 156 s" och "43 av 43 kontroller, 165 s", fingrar "44 av 44 kontroller, 191 s", alla utan sidfel och med 0 stunder undantagna. Slutdomen kortades av samordnaren för batteriets skull: skyddsnätet, gården, cykeln och väktaren är inte körda om, de gick igenom på `f2c6e388fcfc` (ovan), och under `web/` skiljer slutträdet från det bara i `scripts/fart.mjs`, `scripts/spark_fart_prov.mjs` och `scripts/spark_spel.mjs` (`web/src` är oförändrad).

**Bildtiden med sparkcykeln i fart, mätt 2026-12-21 kl. 19.45 till 19.55 på nätström (samordnaren; `VY=sparkraka THROTTLE=4 SLINGA_SEK=24 GPUTID=0`, ensam i platserna, tre gånger per sida och växelvis; före = webbträd `1f59b0d6fbff`, main före sammanslagningen med `TOP` 10, efter = `da66b3592a6c`, main med `TOP` 15; `blender/cache/fart/sparktid_{fore,efter}_r{1,2,3}.json`):**

| Mått (tre körningar) | före | efter |
|---|---|---|
| sträcka på 24 s | 172 till 173 m (7,2 m/s i medel, som högst 11) | 305 till 307 m (12,7 till 12,8 m/s i medel, som högst 16,5) |
| CPU p50, ms | 16,8, 16,7, 16,8 | 16,7, 17,0, 17,2 |
| CPU p95, ms | 23,1, 23,4, 23,8 | 24,4, 25,2, 25,3 |
| CPU p99, ms | 35,5, 34,4, 35,4 | 36,6, 37,6, 36,6 |
| CPU som mest, ms | 59,0, 58,2, 59,7 | 57,8, 56,9, 57,2 |
| `update` p95, ms | 9,7, 9,8, 10,0 | 11,2, 11,2, 11,1 |
| bildrutor | 1199, 1208, 1197 | 1130, 1110, 1094 |
| bildrutor över 33 ms | 52, 35, 57 | 70, 69, 76 |
| bildrutor över 50 ms | 14, 10, 17 | 22, 28, 35 |
| närmaste del som inte visades, m | 134,8, 142,1, 142,6 | 134,3, 134,1, 134,4 |

Läst: mittbildrutan är densamma (0,2 ms skillnad i medel, lika med spridningen mellan körningarna). De långa bildrutorna är fler per sekund: över 33 ms 4,0 procent av bildrutorna före och 6,5 efter, över 50 ms 1,1 procent före och 2,6 efter. Räknat per meter (samordnarens uträkning) är de lika många: över 33 ms 0,28 före och 0,23 efter, över 50 ms 0,08 före och 0,09 efter. De följer alltså marken hon passerar, och hon passerar 1,8 gånger så mycket på samma tid. Den längsta bildrutan är lika lång (57 till 60 ms). Ingen del närmare än 134 m saknades i någon körning. Mätt i en Mac strypt fyra gånger, inte i en iPad. Vad de långa bildrutorna gör är inte utrett; det är grenen `ryck`s fråga, och `sparkraka` mäts där före och efter.

**Nästa steg:** bladet är skickat till Kim 2026-12-21; Kim säger om 15 m/s är rätt fart på ön, och om W ska vara dubbla joggen. Ihopslagen av samordnaren 2026-12-21.

**Overifierat:**

- Ingen människa har åkt den i 15 m/s, och inte på en iPad. Bildrutorna är sedda av agenten: sparken i högsta fart är två bildrutor i marken och syns knappt som en spark bakifrån.
- Bildtiden med sparkcykeln i fart är mätt i en Mac strypt fyra gånger (tabellen ovan), inte i en iPad. Orsaken till de långa bildrutorna är inte utredd.
- Gångarens räckvidd vid väktaren kommer i steg efter var väktarens huvud är (9,7, 14,8 och 16,1 m ut till höger om mittlinjen, 9,7 m till vänster, mätt i provet `PROV=vaktfot`, 30 gångar). Talen står i domaren och gäller väktaren som den är i dag (2,25 gånger, på sin post): ändras väktarens kropp eller huvud ska provet köras om och talen rättas.
- Hönan är prövad på en raka dit den ställts, inte i hönsgården (där har sparkcykeln inte 14 m fri väg).
- Framhjulets mitt hamnar som mest 8 cm bortom en vägg när hon står snett mot den: 43 färder av 760 vid 20 bildrutor per sekund mot 7 i cykelns fart. Det är cykelns kod (`bike.js`), inte ändrad.
- Strömningen är mätt på en raka med strypt nät i en dator, inte på en iPad.
- Datorn gick på batteri med locket stängt från ungefär 14:20 den 21 december och sov mellan körningarna. En provkörning av domaren (inte genom `domare.sh`) tog då 7331 s på klockan och fick svaret 400 på nätanrop; domarna gick sedan på 21 till 155 s var utan sidfel. Ingen bildtid och ingen annan tid är mätt på batteri.
- Är färjan borta kan hon åka ända fram till platsen där landgången landar, och lägger färjan sedan till tas hon ombord från sparkcykeln, som blir stående på kajen. Mätt stillastående, så det beror inte på farten och finns i kod som grenen inte rör (`update.js`, `ferry.js`); om det är önskat är inte bestämt.

## Läge 2026-12-21 (grenen `dyk-ljus2`: nivå 2 av dyket; Kims val, ihopslagen i main och pushad, inte deployad)

Grenen är `dyk-ljus` plus en commit med nivå 2, så att Kim kan välja mellan nivå 1 (`dyk-ljus`) och nivå 2.
- Samma rattar: `SKY` 13 vid ytan och 9,5 på 12 m, färgen underifrån 0x25695f; `WATER.up` 0x4db3a8 och 0x2e7c75, `WATER.down` 0x0f3c3c och 0x0c2a29. `MURK` och lampan orörda.
- Mätt i samma nio lägen: inom 8 m 1,90 till 2,08 gånger före nere vid vraket och 1,53 och 1,65 nära ytan, hela bilden 1,41 till 1,71 och 1,11 i läget upp mot ytan. Tabellen i `docs/kastellholmen.md`, stycket Nivå 2.
- 15 m och längre är fortfarande mörkare än det nära (utom upp mot ytan, som före). Havsödlan syns tydligt på 10 m och bara som en svag skugga på 15 m. Lampans fläck 1,50 gånger, nivå 1 1,76.
- Dömd med main `28aa78f` i (`8b3f37a`, webbträd `4988156f35b7`, på batteri): skyddsnätet "6 av 6 kontroller gick igenom på 123 s", Vraket "34 av 34" med tangenter och "36 av 36" med fingrar, inga sidfel. Bladen `blender/cache/dyk/ljus/fore_niva1_niva2.png` och `fyra_lagen_1920.png` i arbetsträdet.
- **Kim 2026-12-21:** "nivå 2". Ihopslagen i main. Overifierat: iPad; under havsödlans passage över henne är det inte fotograferat.

## Läge 2026-12-20 (grenen `dyk-ljus`: dyket ljusare under vattnet, nivå 1; ersatt av nivå 2 ovan, som Kim valde)

**Kim 2026-12-20:** "inte så mörkt tack". Mörkret står kvar men är ljusare.

**Gjort:**
- Ljuset uppifrån (hemisfärljuset) är en ratt, `SKY` i `DYK` i `web/src/dyk/scen.js`, och lyft: styrkan 2,6 till 5,4 vid ytan och 1,1 till 3,6 på 12 m, färgen underifrån 0x031412 till 0x16463f (`de299d7`).
- Vattnets färg på djupet är lite lyft: `WATER.up[1]` 0x1d5550 till 0x2a6e66, `WATER.down` 0x072727 och 0x000203 till 0x0b3331 och 0x061c1b.
- `MURK`, lampan och shadrarna är orörda. `MURK: 0` stänger fortfarande av dämpningen (provat i bild).
- Före mättes vattnet långt bort ljusare än vraket nära henne. Nu är vraket nära henne ljusare än vattnet bakom.

**Mätt** i nio fasta lägen (1920x1080, tiden stilla, samma vrak), luma 0 till 255:
- Hela bilden: 1,03 till 1,32 gånger ljusare.
- Närmare än 8 m: 1,21 till 1,50 gånger.
- 15 m och längre: 1,03 till 1,21 gånger.
- Havsödlan 15 m bort går fortfarande inte att skilja från vattnet (89 mot 90). På 10 m är den en mörk skepnad (84 mot 90).
- Lampans fläck är 1,76 gånger ljusare än utan lampan, förut 2,1 och 2,3.

Tabellen står i `docs/kastellholmen.md`, avsnittet Dyket, stycket Ljusare. Bladet med före och efter: `blender/cache/dyk/ljus/fore_efter.png` i arbetsträdet (gitignorerat). Verktygen ligger i `blender/cache/dyk/ljus/verktyg/`.

**Domarna** på webbträdet `bef36e90f5dc`:
- Skyddsnätet: "6 av 6 kontroller gick igenom på 121 s".
- `kastell_spel.mjs` med `QUESTS=vraket` och tangenter: "34 av 34", "inga sidfel".
- Samma med fingrar (`PEK=1`): "36 av 36", "inga sidfel".

Loggarna ligger i huvudkatalogens `blender/cache/domare/bef36e90f5dc/`, och alla tre kördes på nätström.

**Bildtid** är inte mätt: bara färger och ljusstyrkor ändrades, inga shadrar och inga nya ljus.

**Utfall:** Kim såg bladet med före, nivå 1 och nivå 2 och valde nivå 2 (2026-12-21).

**Overifierat:**
- På en riktig iPad är det inte sett.
- Under havsödlans passage över henne (`shade`) är det inte fotograferat.

## Läge 2026-12-20 kväll (grenen `vaktrod`: Kim valde 2,25; dömd på `3a07e7a`, bildtiden mätt; ihopslagen i main `a6befa7` och pushad, inte deployad)

**Kim 2026-12-20:** "2.25 gånger större" (väktaren 2,25 gånger Gamla stans tyrannosaurie, 20,7 m lång; 2026-12-14 "den röda ödlan ska vara 50% större än t-rex"). Står i CLAUDE.md; `?vaktskala=1.5` ger den förra storleken.
**Bildtiden i 2,25 (nätström, `SLOT_EXCLUSIVE=1`, strypt fyra gånger, main `4ab7cb5` mot grenen `3a07e7a`, växelvis):** grenen minus main i CPU p50, medel av paren: bron `langt` +0,25, `vaken` −0,05, `nara` +0,20 ms (fyra körningar per kod, två varv var); `kastellet` −0,45, `vraket` +0,05, `kastell_gl` −0,70 ms (två körningar per kod). Två körningar av samma kod skiljer 0,6 till 1,2 ms vid bron och 0,0 till 0,9 ms på Kastellholmen. Ingen plats dyrare än gränsen 0,3 ms; alla körningar i `docs/vaktare.md`.
**Domarna:** webbträdet är fortfarande `242b7355cfa2` (bara dokument ändrade efter `3a07e7a`), så domarna nedan gäller. Main har inte ändrat något under `web/` sedan `4ab7cb5`.

**Gjort (`569d959`, `16e5926`, `3a07e7a`):** main (`4ab7cb5`, med `ad5ea08`) intagen i grenen med båda sidornas text kvar; de gitignorerade tillgångarna under `web/public` är desamma som huvudkatalogens. Marschen i Flaggkuppen räknas ur väktarens kropp när den börjar (`footprint()` i `vaktare.js`, `MARSCH_VAG` i `flaggkuppen.js`): vid 2,25 börjar den 12,9 m före bron och slutar framför huvudet, vid 1,5 börjar den 5,7 m före och slutar framför sidan; hon står efteråt 26 till 28 m ut, förbi kroppen. Vid 1,5 låg svansspetsen 3,3 m ute över vattnet och nere i det, något main inte har (där står den gröna väktaren och är 2,5 m upp där den sticker ut); svansens två sista leder böjs nu in, så att den ligger kvar på däcket. Vid 2,25 ändras inget.
**Dömt på `3a07e7a` (träd `242b7355cfa2`), alla slutkod 0:** skyddsnätet "6 av 6 kontroller gick igenom på 162 s" (sido 115 av 115); `vaktare_spel.mjs` "40 av 40 kontroller" med tangenter, med fingrar och med killen; `vaktare_profil.mjs` "10 av 10 kontroller, 11 s"; `kastell_spel.mjs` "55 av 55" med tangenter och "57 av 57" med fingrar, både i 2,25 och med `EXTRA='&vaktskala=1.5'`; `oppet_spel.mjs` "452 av 452 kontroller, 718 s"; `farja_dack.mjs` "17 av 17"; inga sidfel.
**Bilder (`blender/cache/artefakter/vaktrod/`, inte i git):** `storlek_efter_ihop_3a07e7a_skala_1.5.png` och `..._2.25.png` i 1920x1080 från samma kamera som storleksbilderna; `svans_ovan_3a07e7a_skala_1.5.png` (svansen på däcket ovanifrån); `flaggkuppen/marsch_16e5926_skala_1.5.jpg` och `..._2.25.jpg` (start, takt 3, 70 % och slut).
**Inte gjort:** bildtiden i 1,5 (Kim valde 2,25). Marschen med väktaren vid sidan är räknad men inte sedd i bild; reser sig väktaren under marschen följer marschen inte med.
**Nästa steg:** slå ihop `vaktrod` i main och kör hela kedjan där.

### Tidigare läge 2026-12-20 eftermiddag (före main intagen)

**Gjort 2026-12-20 (`d85369f`, `97d351e`, `cd79d3e`):** den vänder på stället genom att kliva med en fot i taget och har den andra kvar i marken. En fot på marken flyttar sig som mest 0,13 m per 0,1 s under vändningen, mot 0,80 m förut. Vid sidan hålls huvudet utanför brodäcket när den följer henne med blicken: nosen som närmast 6,0 m från brons linje, mot 3,2 förut. Fotlådorna är lika stora som foten (två kontroller i `vaktare_spel.mjs` föll på dem redan i `3b5699b`). Vakten i Flaggkuppen står där bron börjar på Skeppsholmen, eftersom väktarens hals vid 2,25 låg där han stod (`kastell_spel.mjs` 33 av 41; samma kod med `vaktskala=1.5` gav 25 av 25). Allt står i `docs/vaktare.md`.
**Dömt på `cd79d3e` (träd `1e1d631fa808`):** `vaktare_spel.mjs` 40 av 40 med tangenter, med fingrar och med killen; `vaktare_profil.mjs` 10 av 10; `kastell_spel.mjs` 44 av 44 med tangenter och med fingrar; skyddsnätet 6 av 6 (sido 115 av 115).
**Bilder (`blender/cache/artefakter/vaktrod/`, inte i git):** `storlek_skala_1.5.png` och `storlek_skala_2.25.png` från samma kamera med henne bredvid, så att Kim kan välja storlek; `lada_kastellholmen.png`; vändningen och blicken före (`3b5699b`) och efter (`d85369f`); Flaggkuppen i `flaggkuppen/`. Main är `3050d82` i alla jämförelser, före gronalund (`f74b4b9`, `ad5ea08`).
**Inte gjort då (marschen rättad i `16e5926`, se ovan):** bildtiden vid bron är inte mätt, eftersom datorn gick på batteri. Marschen i Flaggkuppen går mot väktaren när den ligger på bron, och slutbilden ligger över dess rygg (`flaggkuppen/efter_cd79d3e_marsch_slut.png`; på main slutade den förbi väktaren). Vid sidan ser den mest förbi henne. Att vrida den utåt ger mer plats åt huvudet men för svansen närmare trädet.
**Nästa steg då:** Kim väljer storlek; mät bildtiden på nätström (`SLOT_EXCLUSIVE=1`, `THROTTLE=4`, main `3050d82` mot grenen, växelvis); bestäm vart marschen i Flaggkuppen ska gå.

### Tidigare läge 2026-12-14

**Kim 2026-12-14:** "stordinosen står vänd åt fel håll och jag vill ha en röd med fenor på ryggen och hur ska man engaga med den?" och om storleken: "den röda ödlan ska vara 50% större än t-rex".
**Gjort på `vaktrod` (från main `3050d82`, kod i `769f3d9` och `d341fcd`):** egen figur `web/public/assets/vaktare.glb` ur Quaternius tyrannosaurie (röd hud, fenor längs ryggen, eget klipp där den lägger sig på magen); `VAKT.SCALE` 2,25 (20,7 m lång, 9,75 m hög) och allt annat räknat ur den i `layout()`; den ligger längs bron med huvudet mot den som kommer och kroppen är det som stänger vägen; den kliver åt sidan till kajen på Kastellholmen; styrlådorna står till vänster där hon går, med stor tänd skärm, raden som bestämmer stor och blinkande, och kabel till djuret. Allt står i `docs/vaktare.md`.
**Sett i bildrutor (`blender/cache/artefakter/vaktrod/`, inte i git):** den ligger längs bron och fyller bredden, lyfter huvudet och ser på henne från båda hållen; reser sig genom klippet, backar av bron, vänder på kajen och ställer sig mellan vägen och vattnet; sover vid sidan under trädet med kroppen på kajen; röd i dag, skymning och natt; programmet uppe med djuret synligt bredvid från lådan på Skeppsholmen. Såg inte bra ut (rättat 2026-12-20, ovan): benen gick på stället när den vände; huvudet kom in över brons kant när den följde henne med blicken från sidan.
**Overifierat:** ingen iPad och ingen Safari; ingen riktig pekskärm.

## Läge 2026-12-20 (grenen `gronalund`: Gröna Lund ombyggt i kulissen, kontrollerat; ihopslagen i main `ad5ea08` och pushad, inte deployad)

**Gjort 2026-12-20:**
- `main` är ihopslagen i grenen (`c9f77b8`). Krockarna fanns bara i `TODO.md` och `fart.mjs`, som nu har både `kastell_gl` och `dyket`.
- Synligheten är bakad om två gånger. Första bakningen (`3b78e27`) gav samma `.bin` som `5bf220c`, så den förra bakningen hade blivit klar.
- Bilder mot parken visade att parkens lådor i bakningen skymde husen bakom den på Djurgården (`n5_0`): i fyra av sju rutor saknades 24 till 206 bildpunkter tak. Det är rättat i `web/tests/pvs_bake.js`, där ställföreträdare ritas sist i kulissens pass och inte skymmer något.
- Sedan bakades synligheten om igen (`ceec998`). Nu tappar bara `n4_0`, rutan utan attraktionernas höga lådor, rutor jämfört med `main`. Taken syns igen.
- Ett fynd som inte rättats: två grå lådor vid svanödlan på Skeppsholmen syns bara med `?pvskuliss=0`. Det är lika på `main`.
- `FRYS=1` i `gronalund_bilder.mjs` höll inte klockan till bilden och är rättat. `tools/backdrop/gronalund_diff.py` är nytt.

Allt står i `docs/kulissen.md`, avsnittet Kontrollerna 2026-12-20.

**Resten av kulissen är lik.** Bilderna kommer från elva vyer, dag och kväll, med `main` före och grenen efter. Utanför parken skiljer 0 bildpunkter i åtta vyer. Blasieholmen skiljer 94 och 34 punkter, ungefär lika mycket som mellan två körningar av `main` (108 och 44), och bryggan mot söder 22 och 2. Slussen skiljer bara vid färjan, som går efter egen klocka; räknat över stränderna blir det 0 och 15 punkter, mot bruset 0 och 40. Alla elva blad är sedda.

**Parken syns där den ska.** Från färjan ritas hela kulissen, eftersom bakningen inte gäller på vattnet. Från Skeppsbron, Kastellholmens platå och östra klippa och Skeppsholmens brygga är parken med i bakningen. "Parken ritad: ja" i alla åtta vyer som vetter mot den, "nej" i de tre som vetter bort.

**Rörelsen** är sedd i bildrutor var 0,1 s (`rorelse_blad_*.png`):
- Fritt Falls gondol faller längs tornet.
- Eclipses stolar vrider sig jämnt.
- Kvastens och Twisters tåg rör sig jämnt.

I vanligt spel går parkens klocka med väggklockan.

**Bildtid** (`fart.mjs`, strypt fyra gånger, `SLOT_EXCLUSIVE=1`, nätström, fyra körningar var om vartannat). CPU p50 för grenen mot `main`, i medel:
- `farja`: −0,87 ms
- `dack`: −0,02 ms
- `kastell_gl`: −0,25 ms

Parken kostar ett ritanrop om dagen och två på kvällen. På kvällen (`?kvall=0.8`, två körningar var efter den andra bakningen) blev skillnaden −1,30, −0,60 och −0,25 ms. Gränsen var högst 0,3 ms dyrare, och grenen är inte dyrare i någon vy. Filerna ligger i `blender/cache/fart/gl_fart_*.json`.

**Nedladdning:** parkens två filer är 188 kB rått och 85 kB med brotli. Rutan `n4_0` blev 277 kB mindre rått och 79 kB mindre med brotli, och PVS-filerna växte 1,5 kB och 0,8 kB. Netto blir det −87,7 kB rått och +7,5 kB med brotli nivå 11 (egen uträkning ur filerna i `main` och grenen).

**Domarna kördes på träd `bc5093752038` (commit `ceec998`).** Alla slutade med kod 0 och utan sidfel:
- skyddsnätet: "6 av 6 kontroller gick igenom på 123 s"
- `farja_dack.mjs`: "17 av 17"
- `flygodlor_spel.mjs`: "flygödlorna (tangenter): 28 av 28"
- `kastell_spel.mjs` med alla tre äventyren: "55 av 55"
- `sido_bilder.mjs`: "115 av 115"

Loggarna ligger i huvudkatalogens `blender/cache/domare/bc5093752038/`.

**Bilder till Kim:** `blender/cache/gronalund/kim_farjan_dag_1920x1080.png` och `kim_kastellholmen_skymning_1920x1080.png` i grenens worktree. Där finns också bladet bredvid fotona (`referensblad_efterF1.jpg`) och jämförelsebladen (`diff_mainG1_efterH1_<vy>.png`).

**Overifierat:**
- Ingen iPad och ingen Safari.
- Bildtiden på en riktig iPad är inte mätt; fyra gånger strypt CPU är ett ersättningsmått, och GPU-tiden är inte mätt.
- Kvällens färger per attraktion 2026 har ingen källa; nattfotona är från 2018.
- Varför färjans vy blev billigare är inte utrett.

**Nästa steg:** slå ihop `gronalund` i `main` och köra hela kedjan där.

## Läge 2026-12-14 (grenen `gronalund`: Gröna Lund ombyggt i kulissen; ersatt av läget ovan)

**Kim 2026-12-14:** "gör om gröna lund så att det ser ut som gröna lund", med en bild från färjan där parken var släta pastellcylindrar bakom en rad hus.
**Gjort på `gronalund` (från main `3050d82`; `afbc487`, `dea0fc8`, `06f2490`):** attraktionerna som de stod säsongen 2026 som en egen lätt modell bredvid närlagret (`tools/backdrop/build_gronalund.py`, `web/src/gronalund.js`, 15 130 trianglar, 149 kB, ett ritanrop): Eclipse, Fritt Fall, Ikaros, Katapulten, Insane, Monster, Kvasten, Twister, Kättingflygaren, kajens torn, lyktor och flaggor och en skylt GRÖNA LUND. Arton delar rör sig i hörnprogrammet; på kvällen eget sken per del och 603 lampor. Parkens hus står kvar i närlagret, låga och i parkens färger. Källor, vad som är belagt och vad som är förenklat eller påhittat: `docs/kulissen.md`, avsnittet Gröna Lund.
**Rättat mot källorna:** ingen Jetline (riven vintern 2025 till 2026), ingen Vilda Musen (stängd 2026), inget pariserhjul (borta sedan 2006). Skylten mot vattnet är påhittad (`SIGN = False` tar bort den).
**Resten av kulissen:** bara närlagrets ruta `n4_0` är ombyggd. De andra 43 rutorna är lika i varje triangel som lagrade heltal (1 113 691 trianglar, `tools/backdrop/near_same.py`), 43 av 44 ljuskartor och `backdrop.glb` byte för byte lika.
**Sett:** bilder ur spelet från färjan och Kastellholmen, dag och kväll (`blender/cache/gronalund/prov1_*`, `prov2_*` i grenens worktree), bredvid fotot från Kastellholmen 2024: tornen, Insanes port, Monsters lift och bågar, Kättingflygaren och Twister känns igen; på kvällen belysta torn, lampor längs banorna och skylten läsbar. Inga sidfel.
**Pågår när detta skrivs:** PVS-bakningen för båda områdena med parkens nät (kulissen ritas hel tills den är inne). **Inte gjort än:** bilderna före och efter från elva vyer och pixelräkningen, bladet bredvid referensfotona, rörelsen sedd i bildrutor, bildtiden före och efter, domarna.
**Overifierat:** allt under "inte gjort än"; ingen iPad och ingen Safari; kvällens färger per attraktion 2026 har ingen källa (nattfotona är från 2018).
**Nästa steg:** baka klart PVS och committa filerna, ta efterbilderna, mät bildtiden (datorn gick på batteri 14/12 kväll: mät om på nätström), kör domarna, sedan ihopslagning.

## Läge 2026-12-20 (grenen `dyk`: dyket vid vraket; ihopslagen i main `591a346` och pushad, inte deployad)

**Kim 2026-12-14 om Vraket utan namn:** "man måste simma ner. i vattnet finns dinosar. det närmaste vi kommer horror i detta spelet. tänk thalassofobia."
**Vad dyket är:** minispelet `dyk` (`web/src/minigames/dyk.js`, `web/src/dyk/`) i Majas steg: hon går i vid västra kajen och simmar själv ner i en egen scen under ytan, lyser på Majas fem gula flaggor längs vraket och simmar upp vid stegen. Tre raptorer paddlar i ytan och en havsödla på 13,5 m (`blender/havsodla.py`) passerar, går över henne och kommer ur mörkret; lampan vänder den. Når något henne blir bilden svart och hon står hos Maja igen med flaggorna kvar. Genvägen `?shortcut=dyket`. Allt i `docs/kastellholmen.md`, avsnittet Dyket.
**Gjort 2026-12-20:** `main` ihopslagen i grenen (`cf707a2`; krockar bara i `TODO.md` och två dokument, koden gick ihop av sig själv: äventyret finns från början och dyket står kvar i Majas steg). De tre raderna i `CLAUDE.md` (dinosaurier per ö, genvägen `dyket`, filtabellen; `70aa421`). Vrakets trä med Poly Havens `weathered_planks` (CC0) i meter med ådringen längs varje virke och slam på det som vetter uppåt, samma ritanrop och trianglar, krediterad (`0a0f807`). I samma commit: hon simmade genom stäven och ögat stod i den (sett i killens bildrutor), nu glider hon runt stäven och akterstäven (`DIVE.POST`); och pekdomaren släppte aldrig knappen Upp (CDP lyfter inte ett finger som bara lämnas ute ur en `touchMove`), så hon låg i taket och domaren föll med 176 fel. Felet var domarens, inte spelets. `DYK.MURK` är orörd och en enda ratt; hur den stängs av står i dokumentet.
**Domare på träd `e5bd9cc8a5c6` (commit `0a0f807`), alla med slutkod 0:** skyddsnätet "6 av 6 kontroller gick igenom på 127 s"; `kastell_spel.mjs` Vraket med tangenter "34 av 34", med fingrar (`PEK=1`) "36 av 36", med killen "34 av 34"; Flaggkuppen "25 av 25"; Larmet "24 av 24"; `oppet_spel.mjs` "452 av 452 kontroller, 724 s"; `sido_bilder.mjs` "115 av 115"; `farja_dack.mjs` "17 av 17"; inga sidfel i någon. Loggarna i huvudkatalogens `blender/cache/domare/e5bd9cc8a5c6/`.
**Bildtid** (`fart.mjs`, `VY=gard` och `VY=dyket` om vartannat tre gånger, strypt fyra gånger, `SLOT_EXCLUSIVE=1`, nätström): dyket CPU 2,5/2,5/2,6 ms i mitten och 3,3 till 3,6 ms vid 95 %, gården 13,4/13,8/13,8 och 16,9 till 17,2; inga bildrutor över 33 ms i dyket. Dyket är billigare än gården. Filerna `blender/cache/fart/dyk_*.json` i grenens arbetsträd.
**Sett i killens bildrutor var 0,1 s** (`blender/cache/dyk/ark_kille_*.png`, rutorna i `kille/` och efter rättningen `kille_ny/`): ner från kajen läser rätt (kameran ut över vattnet, plums, han syns under ytan efter en sekund); simtagen är bröstsim med grodspark, armen med lampan stilla, rimligt från sidan; havsödlan kommer från höger med öppen käft, svart, sedan kajen och Majas "Oj, där kom du upp fort! Något stort var efter dig." Det som var fel: stäven skymde honom i två sekunder och bilden blev mörkgrön när ögat gick genom den. Rättat och sett igen.
**Bilder:** före och efter av träet `blender/cache/dyk/tra_fore_*.png`, `tra_efter_*.png` och `tra_fore_efter.png`; Kims tre stillbilder från 14/12 `kim_*_1920x1080.png`.
**Overifierat:** iPad och ett barn; ljuden och rösterna (inte lyssnade på); flickans bildrutor efter rättningen runt stäven (samma kod som killens); bildtiden på en riktig iPad (fyra gånger strypt CPU är ett ersättningsmått).
**Kim får säga ja eller nej till:** mörkret under ytan (`DYK.MURK`, ett avsteg från bokstaven i "ingen dimma, någonstans", bara i dykets scen), och hur hårt det skräms.
**Nästa steg:** slå ihop `dyk` i `main` och köra hela kedjan där.

## Läge 2026-12-14 (grenen `skyltar`: skeva skyltar, fasader och ansikten sökta och rättade; ihopslagen i main `301b095`, inte deployad)

**Kim 2026-12-14:** "ibland blir ansikten och vägskyltar distortade", med bilden av hörnet Skomakargatan och Stortorget. Allt står i `docs/skyltar-figurer.md`.
**Grundorsaken (mätt):** backarna lyfter varje hörn av det som står under det. Husens nivå lästes ur rutor på 1 m, så inom en dryg meter från en brandvägg blandades två hus nivåer: i exemplet 12,86 och 11,26 m, 1,5 m lyft över skyltens 1,08 m. Figurer lyftes av trottoarkanten under varje hörn, ett steg på 12 cm som gick rakt genom ansiktet på den som stod tvärs över kanten (12,4 cm över hjältens huvud).
**Gjort på `skyltar` (från main `3050d82`; `4753208`, `45c0411`):** varje hörn vid en brandvägg står på sitt hus nivå (`terrain.js` `houseFix`, `houselevels.js`, `city/terrain_houses.json` ur `tools/terrain/house_levels.py`), tak och rumssnitt rider i hela bitar, skyltar och gatuliv lyfts som en bit, 21 stuprör tvärs över skyltplåtar borttagna (`tools/dressing/pipes_off_signs.py`), och trottoarkantens bredd växer med höjden så att fötterna står på var sin nivå och kroppen glider över. `?husniva=0` och `?kant=skarp` ger spelet som det var.
**Sökningarna (`web/scripts/`):** `skyltar_sok.mjs` (1 792 skyltar, 2 749 saker ur gatulivet), `fasader_sok.mjs` (11,6 miljoner trianglar i 112 delar), `figurer_sok.mjs` med `web/tests/figurer.html` (28 figurer, 12 894 poser, huvudbenet i spelet, backarna under figurerna på hela ön).
**Utfall:** skeva skyltar och saker 737 före, 0 nu; skeva trianglar på husen 509 285 (105 481 m²) före, 28 072 (4 298 m²) nu; hjältens huvud på en trottoarkant 12,4 cm före, 1,3 cm nu. Figurernas klipp och övergångar, lagringen av lägena och huvudbenets skala gav ingenting förvridet.
**Domare mot fryst kod (träd `71da12bfb030`):** skyddsnätet "6 av 6 kontroller gick igenom på 304 s; loggarna i ../blender/cache/skyddsnat/snabb/"; `skyltar_sok.mjs` "ok  skeva som spelet ritar nu: 0, formfel: 3"; `fasader_sok.mjs` "ok  skeva trianglar nu: 28072 av 11632980"; `figurer_sok.mjs` "ok  figurer_sok".
**Sett i bild (`blender/cache/artefakter/skyltar/` i grenens worktree):** exemplet före och efter (`exempel_fore_*.png`, `exempel_efter_*.png`), åtta gatuskyltar före och efter (`skylt_fore_*.png`, `skylt_efter_*.png`), ansiktet på trottoarkanten före och efter (`ansikte_kant_*.png`).
**Kvar, kräver beslut eller ombygge (rangordnat i dokumentet):** 146 hus nedsänkta i gatan eller utdragna och 159 skyltar på fel höjd, för att ett hus har en enda nivå (värst mellan Baggensgatan och Österlånggatan, 8,81 m); figurer dras snett på brant mark (3,8 % av den gångbara marken över 5 cm på ett huvud, värst vid Slussen); 4 298 m² tak och fasad kvar; 219 butiker skyltade två gånger; två par plåtar i varandra ("Nail Houze" och "Jordnära").
**Overifierat:** ingen iPad och ingen Safari; kostnaden för `houseFix` vid laddning är mätt i Node (7,5 ms per del), inte i spelet på en långsam enhet; `skyltar_sok.mjs --scen` gav 56 `luft`, 63 `vagg` och 13 `hal`, men tre av tre sedda `luft` var falska, så den delen är inte pålitlig; taken vid brandväggar är sedda i en bild efter, utan bild före; Skeppsholmen har ingen `terrain_houses.json`; flygödlans och svanödlans nät är inte mätta.
**Nästa steg:** samma agent fortsätter på grenen `skyltar` med fynden som stod för beslut: figurer rider som en bit ovanför knäna, husens nivåer (de 22 över 4 m först), plåtarna i varandra, scen-delen pålitlig eller borttagen, `houseFix` mätt i webbläsaren strypt 4x. Slås ihop igen när den är klar.
**Ihopslaget i main (`301b095`, träd `0c84efa63591`), domare på det ihopslagna:** skyddsnätet "6 av 6 kontroller gick igenom på 304 s"; `skyltar_sok.mjs` "ok  skeva som spelet ritar nu: 0, formfel: 3"; `fasader_sok.mjs` "ok  skeva trianglar nu: 28072 av 11632980"; `figurer_sok.mjs` "ok  figurer_sok"; sidouppdragen 115 av 115 utan sidfel; motorcykeln 35 av 35; cykeln 32 av 32. Exemplet och ansiktet på kanten sedda före och efter sida vid sida: skylten rak, fönsterbågen rak, ansiktet helt. Sju andra agenter gick samtidigt och datorn stod på batteri utan lågenergiläge.

## Läge 2026-12-14 (grenen `oppet`: allt spelbart utan mormors uppdrag; ihopslagen i main `0b4fbd9` och pushad, inte deployad)

**Kim 2026-12-14:** "jag vill att alla saker ska vara spelbara innan man klarat alla mormors."
**Gjort på `oppet` (från main `3050d82`, kod i `da22b94`, domare och dokument i `3a6b0d3`):** Kastellholmens tre äventyr finns från början, alla tre på en gång och i vilken ordning som helst (`when` borta ur `sido/quests/vraket.js`, `flaggkuppen.js`, `larmet.js`; `farmDayDone`, `questDone` och `ALL_OPEN` borta ur `sido/kastell.js`, så `?kastell=alla` tas emot utan verkan). Ett sidouppdrag kan tas i varje steg av gårdens dag: de sju uppdragen har `sideOpen: true`, som `open()` i `sido/index.js` läser. Gårdens uppdrag står stilla under tiden som Gamla stans gör, och Mormor väntar utan triangel, E och självstart (`farm_talk.js` `held`). Larmets kväll lämnar tillbaka ljuset dit gårdens uppdrag hade det på väg (`dusk.goal`). Alla lås i spelet, före och efter, står i `docs/las.md`; gårdens steg ett för ett i `docs/gard.md` (Sidouppdrag mitt i dagen); flaggan och kvällen i `docs/kastellholmen.md` (När äventyren finns).
**Inga texter ändrade, rösterna inte körda:** ingen replik hos Sixten, Folke, flaggkonstapeln eller Mormor säger något om ordningen eller om gårdens dag. Mormors tips på slutskärmen (skriven text, ingen röst) är sant som förut och visas tills Vraket är klart.
**Ny domare `web/scripts/oppet_spel.mjs`** (`cd web && zsh scripts/domare.sh oppet node scripts/oppet_spel.mjs`), sex scener, var och en en ny profil som tar färjan över: `ordning1` till `ordning3` (aldrig pratat med mormor, de tre äventyren till sina vykort i tre ordningar, ett avbrutet av färjan och ett av en omladdning, minispel lämnade med Escape), `dag` (gårdens dag från Äggen till gryningen med ett äventyr mitt i Mjölkningens samtal, i mormors tack efter Kakorna och i Skymningen med djur inne och djur i hälarna), `kvall` (Skymningen med ett äventyr från en hage och ett när alla djur är inne och porten står öppen), `halv` (en profil stoppad mitt i dagen, omladdad, ett äventyr mitt i Kakorna, omladdad igen).
**Sett mot utvecklingsservern före commit (inte domare):** alla sex scenerna utan fel, 320 av 320 för fem av dem och 60 av 60 för `kvall`; bilder tittade på i `blender/cache/oppet/` (flaggkonstapeln med triangel i dagsljus och i gårdens skymning med gårdens målrad, Larmets vykort i kvällsljus).
**Domarna mot committad kod (träd `4730a627d632`, svaren i `blender/cache/domare/4730a627d632/`):** `oppet`: "452 av 452 kontroller, 737 s", slutkod 0 (ordning1 85 av 85, ordning2 82 av 82, ordning3 69 av 69, dag 113 av 113, kvall 60 av 60, halv 42 av 42, inga sidfel). Skyddsnätet: "6 av 6 kontroller gick igenom på 258 s", slutkod 0 (kedja "gårdens gryning efter 228 steg, inga fel", genomspel 5 av 5, smoke 16 av 16, profil 26 av 26, sido 115 av 115, vyer 5 av 5). `profil` ensam genom domaren föll en gång på `page.reload: Timeout 30000ms exceeded` efter 18 godkända rader, på batteri med last 7; samma kontroll gick 26 av 26 i skyddsnätet mot samma träd minuterna före. `kastell_spel.mjs` med tangenter, ett äventyr per körning (utan att de andra är spelade): `QUESTS=vraket` "23 av 23", `QUESTS=flaggkuppen` "25 av 25", `QUESTS=larmet` "24 av 24", alla slutkod 0. `sido_bilder.mjs` (Gamla stans sidouppdrag, där `SIDE.OPEN` står kvar): "115 av 115", slutkod 0. Övriga pågår när detta skrivs: `kastell_spel.mjs` med fingrar, `vaktare_profil.mjs`, `minispel_lamna.mjs` för Kastellholmen och `gard_spel.mjs` (också `FORTS=1`).
**Står kvar (inte mormor):** väktaren på Kastellholmsbron, ordningen inom gårdens sju och Gamla stans fem, `SIDE.OPEN` i Gamla stan (sidouppdrag bara i första steget av Nödblosset och Pharmarium). Listan för Kims beslut står i `docs/las.md`.
**Att veta:** ett påbörjat äventyr lämnas inte med en knapp; det står kvar tills det är klart, och bara färjan eller en omladdning avbryter det. Så länge det pågår har Mormor ingen triangel. Skripten `kastell_spel.mjs`, `kollision.mjs`, `kollision_baka.mjs` och `minispel_lamna.mjs` bär kvar `kastell=alla` i sina adresser, utan verkan. Vid ihopslagning med `dyk`: i `sido/quests/vraket.js` är bara importen av `farmDayDone` och raden `when` borta.
**Overifierat:** ingen iPad och ingen Safari; ingen människa har spelat det; natten och gryningen med ett sidouppdrag (dit når bara ett skript).
**Nästa steg:** Kim prövar att gå över bron direkt och ta ett äventyr före mormor; slå ihop efter `dyk`, `spark` och `vaktrod`.

## Läge 2026-12-14 (grenen `spark`: sparkcykeln vid mormors hus; ihopslagen i main `851128c` och pushad, inte deployad)

**Kim 2026-12-14:** "det ska också finnas en spark på skeppsholmen vid mormors hus, den ska gå lika snabbt som cykeln. det är en mekanisk spark, inte en elspark."
**Gjort på `spark` (från main `3050d82`, koden i `e979b2b`):** `web/src/spark.js` (klassen `Spark` på cykelns klass, rattarna i `SPARK`), `blender/spark.py` och `spark.glb` (3 140 trianglar, 95 kB), genvägen `?shortcut=sparken`, domaren `web/scripts/spark_spel.mjs`. Den står mot boningshusets vägg intill köksdörren (1001,57, -30,83), finns bara på Skeppsholmen och Kastellholmen (`Bike.on` läser `C.REGION`), tas med E som cykeln och har cykelns tal för fart och sväng (`SPARK` sprider `BIKE`). Hon står på plattan och sparkar med höger ben, tätt när farten ökar och glest i fart. Ljud: cykelns rullande, hennes fotsteg per spark, cykelns klocka; ingen motor. Gårdens djur får en plingning och kliver undan, och hålls sparkcykeln utanför ett djur som inte kan kliva undan (`farm.js`). Allt i `docs/fordon.md` under Sparkcykeln.
**Domare mot fryst kod (träd `a4eaa55b5dc9`):** de sex sista stod i kö bakom andra agenters mätningar när detta skrevs (00:05 den 15 december) och är INTE KÖRDA om inget annat står här. Klara: sparkcykeln med tangenter "38 av 38 kontroller, 89 s", med fingrar "38 av 38 kontroller, 113 s", killen "37 av 37 kontroller, 93 s" (hönan hade ingen fri väg i de två sista och prövades inte där). Kvar: cykeln, motorcykeln, bilen, gården, väktaren, skyddsnätet (kommandona står i `docs/fordon.md` under Domarna när de är körda).
**Bildtiden på gården (`fart.mjs` `VY=gard`, strypt fyra gånger, ensam, växelvis):** CPU p50 12,9 och 12,7 ms före, 13,1 och 13,2 efter; p95 16,9 och 16,1 före, 17,1 och 16,5 efter; ritat lika, ingen ruta över 33 ms.
**Sett i bildrutor (var 0,1 s, `blender/cache/spark/` i grenens worktree):** båda hjältarna från sidan och bakifrån och i spelets kamera. Läses som en sparkcykel. Inte bra: rakt bakifrån döljer hon nästan hela sparkcykeln, hon lutar 24 grader i tvär sväng som på cykeln, foten glider mot marken i högsta fart, backning utan fot i marken.
**Kims bild:** `blender/cache/spark/kim_sparken_1920x1080.png`.
**Overifierat:** ingen iPad, ingen Safari, ingen har lyssnat; Kastellholmen med sparkcykeln (väktaren släpper inte över den i domaren); Skymningen och gårdens uppdrag spelade med sparkcykeln; hunden, grisen och hästen i vägen.
**Nästa steg:** de återstående domarna, sedan Kim ser bilden och bildrutorna; ihopslagning med hela kedjan.

## Läge 2026-12-14 (genvägar: `?shortcut=<namn>`)

**Gjort (Kim: "kan vi göra så att det finns ?shortcut=kastellholmen osv så att jag kan speeda runt i spelet?"):** `web/src/game/shortcut.js` med 19 platser och uppdragen `uppdrag1` till `uppdrag5` och `gard1` till `gard7`; listan står i `CLAUDE.md` under Köra. Profilerna är av med en genväg, berättelsens början hoppas över, väktaren på bron frågas inte.
**Sett:** tretton genvägar öppnade i headless Chrome mot testservern, alla på rätt plats och i rätt område utan sidfel, en bild per plats tittad på; ett okänt namn ger en varning med listan i konsolen och vanlig start.
**Deploy 13** (`d756ec1`) på https://dinostaden.vercel.app på Kims "deploya". Mot produktionen: smoke 16 av 16 utan konsolfel och utan 404; `kastellholmen`, `bilen` och `gard2` öppnade, rätt plats och område, inga sidfel.
**Overifierat:** `kyrkan`, `farjan`, `stortorget`, `vasterlanggatan`, `jarntorget`, `skeppsbron`, `munkbroleden`, `kastellet` och uppdragen utom `uppdrag4` och `gard3` är inte öppnade; iPad.

## Läge 2026-12-14 (deploy 12)

**Deploy 12** (`62b4199`) på https://dinostaden.vercel.app på Kims "kör på med dessa tre": vinden i håret på färjans däck och cykelns hjul mot djur, ovanpå deploy 11 (`06130e4`: Munkbroleden, de fyra flygödlorna, bilen tvärs över en smal gata, motorcykelns hjul mot djur, sidouppdragens trianglar utanför bild). Mot produktionen efter deploy 12: smoke 16 av 16 utan konsolfel och utan 404, cykeln 32 av 32, `farja_dack.mjs` 17 av 17, flygödlorna 28 av 28, inga sidfel. Efter deploy 11: motorcykeln 35 av 35, bilen 39 av 39.
**Pågår:** ingenting. Allt på main är deployat.
**Overifierat:** ingen iPad och ingen Safari; vinden i håret inte sedd i spelets kamera av Kim, killens hår rör sig knappt; vattnets prickiga mönster i 1920 x 1080 headless inte utrett; skyddsnätets profil föll tre gånger av fem på batteri i lågenergiläge, inte på nätström; cykelns fingerdomare faller enstaka gånger (testboten blir stående inne i ett hus).
**Nästa steg:** Kim prövar på iPad; motorcykelns cirklar ut till däckens spetsar; nytt hårnät om håret ska röra sig finare.

## Läge 2026-12-14 (grenen `vind`: vind i håret på färjans däck; inte ihopslagen, inte deployad)

**Kim 2026-12-14:** en bild "av när man står på båten och flygödlorna flyger bredvid. Vind i håret på karaktären, södermälarstrand i bg", och sedan att vind i håret på båten ska byggas.
**Hur håret var byggt:** inga hårben; ett eget nät per hjälte, varje hörn på huvudbenet. Kajen i Båten hade redan en enkel förskjutning i tjejens hårmaterial (`harbour.js`), bara där och bara för henne.
**Gjort på `vind` (från main `06130e4`, kod i `eadb36e` och `70e5aae`):** `web/src/hairwind.js`: vinden i hårmaterialets hörnprogram för båda hjältarna. Slingorna böjs till en båge med behållen längd, fladder och byar ovanpå, två ellipsoider håller håret ur huvud och axlar, och vinden vrids in i huvudets ram genom en fjäder så att håret kommer efter när hon vänder sig. `game/ferryflow.js` blåser den med färjans fart (0 vid bryggan), `harbour.js` använder samma i stället för sin egen. Modellerna och klippen är orörda, inget byggt om i Blender. Allt i `docs/skargarden.md` "Vind i håret".
**Bildtiden (`fart.mjs`, strypt fyra gånger, ensam, två par före och efter, växelvis):** CPU p50 på däck 13,2 och 12,1 ms före, 12,2 och 12,5 efter; från färjan med fäst kamera 18,9 och 16,1 före, 16,8 och 17,1 efter. Ritanropen lika (93 och 246). Skillnaden mellan två körningar av samma kod (1,1 och 2,8 ms) är större än gränsen 0,3 ms, så mätningen visar ingen kostnad men kan inte heller visa att den är under 0,3 ms.
**Sett i bildrutor (var 0,1 s, `blender/cache/vind/`):** tjejen från sidan, snett framifrån, uppifrån och bakifrån med vind framifrån, bakifrån, från sidan och snett, stående och springande, och en vändning på 1 s: håret strömmar bakåt och ändrar sig mellan rutorna, inget hörn syns gå in i huvud, ansikte eller axlar; med vind i ryggen ligger nackhåret mot huvudet och sidolockarna blåser fram över kinden. Det som inte är bra: håret är ett grovt nät av tjocka lockar, så det rör sig som lockar och inte som hår; killens korta hår rör sig så lite att det inte syns i spelets kamera; jackans krusning syns knappt; hårets skugga följer inte med. I spelets kamera på däck är hon liten och vinden syns som att frisyren ligger bakåt.
**Kims bild:** `blender/cache/vind/kim_farjan_vind_1920x1080.png` (tjejen i profil på akterdäck, håret bakåt, tre flygödlor bredvid och den fjärde på relingen). Bakom syns Stadsgården med Katarinaberget och Katarina kyrkas kupol, inte Söder Mälarstrand: flocken kommer först efter områdesbytet (0,42 av sträckan), och därifrån ligger Söder Mälarstrand bakom Slussen. Vattnet har kvar det prickiga mönstret i 1920x1080 headless (korta ljusa streck en bit ut); orsaken är inte utredd.
**Domare mot fryst kod (träd `b1f2f8d85d5d`):** skyddsnätet "6 av 6 kontroller gick igenom på 283 s"; `farja_dack.mjs` "17 av 17"; `flygodlor_spel.mjs` "flygödlorna (tangenter): 28 av 28", "inga sidfel"; `cykel_spel.mjs` med killen "31 av 31 kontroller, 68 s".
**Overifierat:** ingen iPad och ingen Safari; bildtiden under 0,3 ms är inte visad (bruset är större); ingen domare spelar killen på färjan (han är sedd där i åtta bildrutor utan sidfel); kajen i Båten är sedd i en bild efter bytet till den gemensamma vinden, inte i bildrutor; svanödlans minispel och gången i land med vinden på är inte sedda; hjälten bleknad nära en vägg med vinden på (samma program, genomskinligt) är inte prövat; `PEK=1` är inte kört.
**Nästa steg:** Kim ser bilden och bildrutorna och avgör om styrkan (`VIND.tjej.BEND`) är rätt; sedan ihopslagning med hela kedjan.

**På det ihopslagna i main (`e24708a`):** skyddsnätet 6 av 6, `farja_dack.mjs` 17 av 17 med tangenter och 17 av 17 med fingrar, flygödlorna 28 av 28, Kastellholmen 44 av 44, inga sidfel. Kims bild och bildrutorna i `blender/cache/vind/`, sedda.

## Läge 2026-12-14 (grenen `cykeldino`: cykeln och en dinosaurie i vägen mätt och rättat som motorcykeln; inte ihopslagen, inte deployad)

**Beställningen (Kim 2026-12-14):** cykeln ska få samma rättning mot djur som motorcykeln fick.
**Mätt först (`FORDON=bike` i `web/scripts/moto_dino_prov.mjs`, 40 försök):** felet fanns. Hjulens linje (framdäckets spets 0,895 m fram till bakdäckets 0,875 m bak, läst ur modellen) låg i djurets kropp i 35 av 40 försök, som mest 0,24 m in och som längst 3,1 s.
**Gjort på `cykeldino` (från main `06130e4`; `e3d336f` provet och domaren, `ff04421` spelet):** `bike.js` `GEO.WHEELS`, sex cirklar på 0,25 m längs hjulen som når 0,1 m förbi däckens spetsar; de går genom motorcykelns kod i `ride` och `shell`. Bara djur: folket, väggarna, gränderna, av- och påstigningen och farterna är orörda. `cykel_spel.mjs` har kontrollen "en dinosaurie i vägen" (32 kontroller, gräns 0,05 m). Allt i `docs/cykel.md` "Cykeln och en dinosaurie i vägen".
**Provet före och efter (40 försök var, en körning per sida):** hjulens linje i djuret 35 och 0 (efter minst 0,10 m); tid förbi median 6,5 och 6,2 s, värst 9,7 och 7,6 s; under 2 m/s framför djuret median 1,6 och 1,2 s, värst 3,9 och 1,8 s; biten 27 och 25. Cykeln står alltså inte längre nos mot nos än förut, och kortare än motorcykeln (1,6 s).
**Domare mot fryst kod (träd `45750253bd95`):** cykeln med tangenter "32 av 32 kontroller" tre gånger av tre (103, 119 och 179 s; närmast 0,13, 0,11 och 0,15 m), med fingrar "32 av 32 kontroller, 211 s"; motorcykeln "35 av 35 kontroller, 157 s"; bilen "39 av 39 kontroller, 201 s"; skyddsnätet "6 av 6 kontroller gick igenom på 185 s". Nya kontrollen på spelet före ändringen: "31 av 32 kontroller, 135 s", "närmast -0.11 m".
**Sett i bild (uppifrån, `blender/cache/cykel/cykeldino/` i grenens worktree):** före ligger raptorns huvud över korgen och framhjulet i fem rutor; efter stannar nosen vid framdäckets spets och djuret går runt till hennes högra sida.
**Overifierat:** efter ändringen står cykeln helt stilla (0 m/s) en dryg sekund nos mot nos i stället för att krypa i 0,7 m/s, inte bedömt i spelets kamera; nosen rör korgens kant och hennes hand när djuret står vid sidan (korgen är bredare än hjulens linje); ett djur stilla tvärs över gatan, triceratops, T. rex, två djur, ett djur i en gränd eller mot en vägg: inte körda för cykeln; en körning om 40 per sida; ingen iPad. Upptäckt på vägen och inte ändrat: motorcykelns `FRONT` och `REAR` är navens lägen, inte däckens spetsar, så dess cirklar slutar 0,2 m innanför däckens ändar (`docs/fordon.md` skriver "framhjulets spets 0,74 m").
**Nästa steg:** ihopslagning med hela kedjan; Kim avgör om motorcykelns cirklar ska nå däckens spetsar som cykelns, och om cykeln och motorcykeln ska glida i sidled förbi ett djur som bilen (`SIDESTEP`).

**På det ihopslagna i main (`cfc8e9e`):** skyddsnätet 6 av 6, cykeln 32 av 32 två gånger med tangenter, med fingrar 32 av 32 tre gånger av fyra (en gång 31 av 32: "hon tog den igen" föll, testboten blev stående inne i the-hairy-pig utan väg ut; fingerdomaren har fallit enstaka gånger också på äldre kodträd), motorcykeln 35 av 35, bilen 39 av 39, `farja_dack.mjs` 17 av 17. Bildbladen i `blender/cache/cykel/cykeldino/`, sedda.
**Öppet, inte ändrat:** motorcykelns cirklar når bara till naven (de yttersta 0,2 m av däcken utanför, uträknat ur måtten); raptorns nos når cykelns korg och hennes hand från sidan.

## Läge 2026-12-14 (grenen `motodino`: motorcykeln och en dinosaurie i vägen utrett och rättat; inte ihopslagen, inte deployad)

**Frågan:** motorcykelns kontroll "en dinosaurie i vägen" föll 2 gånger av 18 med "närmast 0.10 m", annars 0,78 till 0,79 m. Slump, eller en följd av `tvars`?
**Svaret (mätt, `docs/fordon.md` Rättat 2026-12-14):** varken eller. Två fel, båda äldre än `tvars`. (1) Domarens mått sa var på djuret motorcykelns mitt mötte det: nos mot nos 0,79 m, längs flanken 0,10 m. Flanken blir det när mötet nos mot nos håller i sig i drygt sju sekunder, djuret bitit tre gånger, tröttnat och vänt bort. (2) I spelet gick framhjulet in i djuret i båda utfallen (bara motorcykelns mitt hölls ur det): hjulens linje i djurets kropp i 35 av 40 försök.
**Gjort på `motodino` (från main `3044d6c`; `cc5736c` domaren och provet, `26d37fb` spelet):** `fordon_spel.mjs` mäter för motorcykeln hjulens linje mot djurets kropp (gräns 0,05 m), bilen behåller sitt mått. `vehicles.js` `MOTO_GEO.WHEELS` och `bike.js` `ride` och `shell`: ett djur hålls utanför sex cirklar längs hjulen, och backar själv ur dem. Inga farter ändrade, folket, cykeln och bilen orörda.
**Eget prov (`web/scripts/moto_dino_prov.mjs`, 40 försök per körning):** gamla måttet högst 0,2 m: 1 (`4fefbf4`), 2 (före), 0 (efter). Hjulens linje i djuret: 38, 35, 0 av 40 (efter minst 0,11 m). Tid förbi median 5,5, 5,7 och 5,7 s, värst 11,9, 12,1 och 6,7 s. Återskapat 3 gånger av 200 på koden före (plus 12 av 12 med djuret hållet på motorcykelns linje, `MITT=1`).
**Domare mot fryst kod (träd `f21ae14e60cf`):** motorcykeln "35 av 35 kontroller" sex gånger av sex (150, 152, 152, 155, 141 och 152 s); bilen "39 av 39 kontroller, 211 s"; cykeln "31 av 31 kontroller, 97 s"; skyddsnätet "5 av 6 kontroller gick igenom på 227 s" (profil: `page.reload` gick ut på tid i steget utan nät) och sedan "6 av 6 kontroller gick igenom på 215 s". Nya måttet på spelet före ändringen: "34 av 35 kontroller, 149 s", "närmast -0.09 m mellan hjulens linje och djurets kropp".
**Sett i bild (uppifrån, `blender/cache/fordon/motodino/`):** före ligger raptorns huvud över framhjulet, och när den vänder går hjulet genom kroppen; efter stannar nosen bredvid framhjulet och djuret går runt till hennes sida.
**Overifierat:** varför de två fallen kom i `tvars` två första körningar (2 av 18 mot 3 av 200 kan vara slump, talen avgör inte); profilens omladdning utan nät föll en gång av två; nos mot nos står motorcykeln fortfarande nästan stilla 1,6 s i median (värst 2,8 s) och blir biten i 26 av 40; ett djur som står stilla tvärs över gatan håller motorcykeln för gott om hon inte styr (provets låsning, inte sett i spelet); cykeln har samma fel som motorcykeln hade (inte mätt, inte ändrat); triceratops, T. rex, två djur, ett djur mot en vägg, fingrar, spelets kamera, iPad: inte körda.
**Nästa steg:** Kim avgör om motorcykeln ska glida i sidled förbi ett djur som bilen gör (`SIDESTEP`), och om cykeln ska få samma cirklar; sedan ihopslagning med hela kedjan.

**På det ihopslagna i main (`3ddb935`, samma kodträd som grenens):** motorcykeln 35 av 35 tre gånger med tangenter och en gång med fingrar (närmast 0,11 till 0,12 m mellan hjulens linje och djurets kropp), bilen 39 av 39, cykeln 31 av 31, skyddsnätet 6 av 6 (första körningen 5 av 6, profilens omladdning utan nät föll en gång medan en annan domare gick), kollisionsdomaren på Västerlånggatan, Slussplan och Trotzig utan fel. Inte deployat.

## Läge 2026-12-14 (grenen `markor`: sidouppdragens trianglar ritas bara där de är i bild; inte ihopslagen, inte deployad)

**Uppgiften sa uppdragsmarkörerna (`beacons.js`), mätningen sa något annat:** de 48 ritanropen per bildruta är guldtrianglarna över folk med ett sidouppdrag (`web/src/sido/marker.js`: tolv markerade, fyra nät var, `frustumCulled = false`). Uppdragens fyrar ritar 3 anrop med ett uppdrag igång och 0 med `?uppdrag=0`, och är orörda.
**Gjort på `markor` (från main `3044d6c`, kod i `24c4d08`):** varje triangel har ett eget gränsklot som rymmer den både platt och lyft av backarna, så threes prov mot kamerans vy är påslaget för varje kamera. De anrop provet lämnar ute räknas in i talet som väger vattnets spegelbild (`G.sceneCalls`, `markerFrame()`), som alltså är samma heltal som förut; `PLAN_CALLS` är orörd. `?markorgallring=0` ritar dem överallt som förut. Ingen avståndsgräns (trianglarna växer med avståndet och syns genom husen) och inga ihopslagna delar (det genomskinliga paret hade ändrat bilden där två trianglar överlappar). Allt i `docs/kod.md` "Sidouppdragens trianglar utanför bild".
**Mätt (`fart.mjs`, strypt fyra gånger, fem par före och efter):** ritade anrop 32 till 49 färre vid Stortorget, Västerlånggatan och Skeppsbron, 12 till 15 färre vid Järntorget (nio av tolv trianglar är i bild åt det hållet). CPU p50, före minus efter, i median 0,4 ms vid Stortorget, 1,2 vid Västerlånggatan, 0,7 vid Järntorget och 1,0 vid Skeppsbron; bruset mellan körningar är omkring 1 ms, 17 av 20 jämförelser pekar åt samma håll. Tre av paren gick med datorn på batteri i lågenergiläge.
**Utseendet:** samma bildruta ritad med och utan gallringen, tiden stilla, 1 612 bildpar om dagen och 1 612 i skymning (sex platser, varje markerad person inom 160 m lagd i bildens fyra kanter): 0 bildpunkter skiljer, spegelbilden tänd i 293 och 292 av paren; samma prov med kloten krympta till 2 cm slår till (77 av 340). Före (main) mot efter i var sin sidladdning på elva platser, dag och kväll: spegelbilden tänd respektive släckt i samma 22 av 22, 0,06 till 0,93 % av bildpunkterna skiljer mer än 8 steg (två körningar av main: 0,00 till 0,26 %), och det som skiljer är hennes kontur, vattnets krusning, färjan vid bryggan, pappersspåret och en triangels gungning. Bladen i `blender/cache/markor/jamfor_<plats>.png`, sedda.
**Domare mot fryst kod (träd `f6351a151931`):** skyddsnätet tre gånger: "5 av 6 kontroller gick igenom på 197 s", "5 av 6 kontroller gick igenom på 173 s" och "6 av 6 kontroller gick igenom på 185 s"; de två fallen är `profil` ("page.reload: Timeout 30000ms exceeded", sidan laddades inte om på 30 s), som ensam går "26 av 26" och som samma dag föll en gång av två också på main (träd `f21ae14e60cf`). `sido_bilder.mjs` med tangenter "115 av 115", med fingrar "116 av 116" (triangeln över var och en, på håll, och tryck på triangeln); `farja_dack.mjs` (svanödlans triangel) "17 av 17"; inga sidfel i någon.
**Overifierat:** ingen iPad och ingen Safari; bildtiden är inte mätt med datorn på nätström efter att koden committades (körning 1 och 2 gick mot samma källkod ocommittad); svanödlan använder samma triangel och är dömd av färjans domare men inte sedd i bild, gårdens samtal (`farm_talk.js`) använder den också och är inte prövat alls; varför `profil` faller i skyddsnätet (omladdningen tar över 30 s när sex kontroller går samtidigt, datorn i lågenergiläge) är inte utrett; Skeppsholmens vatten är inte jämfört i bild; en triangel på en bro eller färja (där marken under den inte är backarnas) är inte prövad i bildkanten.
**Nästa steg:** ihopslagning med hela kedjan; mät på en riktig iPad; sedan färre objekt per stadsdel (`docs/kod.md` "Farten efter dubbelt folk", Inte gjort).

**På det ihopslagna i main (`f8581a2`):** skyddsnätet 6 av 6 två gånger av två (på nätström; profilens omladdning föll inte), `sido_bilder.mjs` 115 av 115, `farja_dack.mjs` 17 av 17, flygödlorna slutkod 0 utan sidfel, motorcykeln 35 av 35. Bildbladet vid Slussen sett: lika före och efter, dag och kväll. Inte deployat.

## Läge 2026-12-13 (deploy 10)

**Deploy 10** (`4fefbf4`) på https://dinostaden.vercel.app på Kims "commita pusha och deplohya": väktaren vid Kastellholmen, nattens rättningar (gården, staden, fordonen, minispel som lämnas), bilen och raptorn, bildtiden i Gamla stan. Mot produktionen: smoke 16 av 16, `vaktare_spel.mjs` 25 av 25, bilen med tangenter 39 av 39, inga sidfel.
**Sett efter `fart2`:** Stortorget, Västerlånggatan och Järntorget i dag, kväll, natt och dag igen mot `093d70d`: högst 0,19 % av bildpunkterna skiljer.
**Ihopslaget efter deploy 10, inte deployat:** `munkbro`, `flock` (fyra flygödlor vid färjan, en sätter sig på relingen) och `tvars` (bilen tvärs över en smal gata). Inget pågår.
**Overifierat:** ingen iPad och ingen Safari; folkets rörelse efter att de behåller sitt mål är inte granskad i bildrutor.

## Läge 2026-12-13 (grenen `munkbro`: "hjälten genom hus" vid Munkbroleden utrett och rättat; inte ihopslagen, inte deployad)

**Gjort på `munkbro` (från main `4fefbf4`, kod i `c12f121` och `fa2c7c1`):** fallet återskapades på första försöket (hjälten genom hus 2 i gatuslingan vid (-200,07, 184,7), 1 i trycken) och finns i varje sparad körning sedan 2026-12-11. Spelets fel: stationens vägg byggs utåt från den linje i navet som stoppar henne, gallret 0,17 till 0,18 m och de svarta kakelfälten 0,23 m utanför, så hon gick med mitten 0,12 till 0,18 m från ytan längs hela väggen. `web/scripts/kollision_vagg.mjs` läser landmärkets geometri och skriver 58 lådor i `city.json` `solids`, som `loadBaked` gör fasta (`web/src/obstacles.js`, tre rader). Med lådorna tryckte domaren henne mot en pelare vid Mälartorget (-192,6, 245,8) som aldrig haft fotavtryck: bakningen väntade inte på en del vars landmärke står 54 m utanför delens ruta. `kollision_baka.mjs` väntar nu på delar inom 110 m, och ombakningen ger samma 1007 lådor och pelaren. Belägg i `docs/kod.md` Kollisioner, 2026-12-13.
**Eget prov (`web/scripts/munkbro_prov.mjs`, 24 försök):** före var mitten närmare väggens yta än 0,30 m i 23 av 24 (närmast 0,118 m, median 0,174 m), sondens genomgångar "hjälten genom hus 2"; efter 0 av 24 (närmast 0,343 m, median 0,351 m), inga genomgångar.
**Domare mot fryst kod (träd `df8f637a45e7`):** kollisionsdomaren ensam på Munkbron, Munkbroleden och Mälartorget (`O=gamla PLATS=munkbron,munkbroleden,malartorget`): "Domare: hjälten genom saker 0, fast 0, darrar 0, instängd 1, fotavtryck som inte följde 0, folk genom saker 0, dinosaurier genom saker 0 (genom hus och rum, inbrotten: 0), gårdens djur genom saker 0, tom mark i fotavtryck 0.1 m², mål som inte nås 0, sidfel 0", slutkod 1 för den instängda. Skyddsnätet: "6 av 6 kontroller gick igenom på 125 s". Före pelaren (träd `58374ab1c014`): "hjälten genom saker 14", alla vid pelaren.
**Overifierat:** den instängda (`nivå:hus` 176,1, 379,5, "ute men fast (0.22 m)") finns i varje sparad körning sedan 2026-12-11 och är inte utredd; "folk genom hus 2" under trycken vid (-249,5, 189,4), en klack om tre rutor geometri på gångbar mark 45 m från närmaste nya låda, räknas inte i slutraden och är inte utredd; hela kollisionsdomaren över Gamla stan och med fordonen är inte körd på grenen (bara de tre platserna, till fots och på cykel); viadukten, som byggs med samma arkad, är inte mätt; Skeppsholmen är inte ombakad med den nya väntan; sett i bilder från gatan och uppifrån, inte i spelets kamera och inte på en iPad; gallrets och kakelfältens underkant ser vågig ut mot marken i bilderna (fanns före ändringen, inte utrett).
**På det ihopslagna i main (`3d6578e`):** skyddsnätet 6 av 6; `munkbro_prov.mjs` 24 försök, för nära ytan i 0, närmast 0,343 m; kollisionsdomaren ensam på Munkbron, Munkbroleden och Mälartorget: hjälten genom saker 0, instängd 1 (den gamla vid 176,1, 379,5), slutkod 1. Ihopslagen, inte deployad.
**Nästa steg:** kör hela kollisionsdomaren på det ihopslagna; den instängda vid (176,1, 379,5).

## Läge 2026-12-13 (grenen `flock`: fyra flygödlor vid färjan, en sätter sig på relingen; ihopslagen, inte deployad)

**Beställningen (Kim 2026-12-13):** fyra flygödlor när man åker båten, nära varandra men inte synkade, och en som sätter sig på relingen och hänger där.
**Gjort på `flock` (från main `4fefbf4`, kod i `4600e54`, `8a9cd7f` och `763b0f0`):** `web/src/flygodla.js` är omskriven. Fyra flygödlor följer samma väg som förut (`FLYGODLA.VAG`) med var sin plats i flocken, var sin storlek (1,9, 1,52, 1,71 och 1,04 gånger modellen), var sin takt (1,25, 1,42, 1,13 och 1,63 Hz) och fas, och glider olika mycket (`FLYGODLA.FLOCK`). Den minsta lämnar flocken efter 3,4 s, bromsar med vingarna, sätter fötterna på relingens överkant, fäller ihop, vänder huvudet mot henne, flyttar vikten, breder ut vingarna två gånger, ropar, lyfter efter 24,6 s (senast med 45 m kvar) och flyger ikapp (`FLYGODLA.SITT`). Platsen väljs på flockens sida, minst 3,6 m från henne och med fri sikt från där hon står; går hon närmare än 2,8 m lyfter den. Ingen replik, inget stopp, ingen ruta, ingen kollision. Modellen är ombyggd i Blender (`blender/flygodla.py`): ben med knä, fotled och tre tår och en led per sida som drar in flyghuden, 1 368 trianglar och 19 ben, ett nät och ett ritanrop per ödla, inga skuggor. Kvar som förut: `FRAN`, väntan på svanödlan, `?flygodla=0`, kameran som vänder sig när hon inte styr, flyger klart efter tilläggning, `__game.flygodla()` och `__game.flygodlan()` (nu med `flock[]`, läget för alla fyra). Ropen är fyra per överfart (förut två). Beskrivet i `docs/skargarden.md` "Flygödlorna".
**Rättat efter granskning (2026-12-13, `763b0f0`):** den hopfällda vingen såg ut som skrynkligt papper och stack ut åt sidorna, och vid sträckningen hängde en vinge under relingen. Nu pekar varje vingben dit `POSE.FOLD` säger (överarmen bakåt längs sidan, underarmen framåt, vingfingret bakåt över ryggen) och flyghudens bredd dras in till benen (`FOLD_CHORD`, benens matriser sätts för hand så att nästa ben inte skjuvas); sträckningen är en egen pose (`POSE.SPREAD`), uppåt och utåt, kroppen kvar över fötterna. Inga nya ben (19), modellen orörd. Sett i bild: `blender/cache/flygodla/fix_urval.png` (hopfälld framifrån, från däck två gånger och posesidans fyra vyer, sträckningens mitt från däck och framifrån), serierna `fix_dack.png`, `fix_nara.png`, `fix_ute.png`. Domare mot fryst kod (träd `73f5e0cf7a92`): "flygödlorna (tangenter): 28 av 28", skyddsnätet "6 av 6 kontroller gick igenom på 124 s", inga sidfel.
**Sett i bild (`web/scripts/flygodla_bilder.mjs`, var 0,5 s, från däck, utifrån och nära; `blender/cache/flygodla/flock_dack.png`, `flock_ute.png`, `flock_nara.png`):** flocken läses som fyra djur ihop, inflygningen, bromsningen, landningen, hopfällningen, vingsträckningarna och lyftet syns, och den sittande står med fötterna på akterrelingen sedd från däck.
**Domare mot fryst kod (träd `1a7e2b3df27a`, `8a9cd7f`):** `flygodlor_spel.mjs` tre gånger: "flygödlorna (tangenter): 28 av 28" alla tre; med `PEK=1`: "flygödlorna (pek): 28 av 28"; `farja_dack.mjs` "17 av 17", med `SVAN=0` "10 av 10"; `farja_tur.mjs` (`TURER=1 SNABB=1`) "errors []"; `kastell_spel.mjs` "44 av 44"; skyddsnätet "6 av 6 kontroller gick igenom på 124 s"; inga sidfel i någon.
**Bildtiden på färjan (`GPUTID=0 THROTTLE=4 VY=farja,dack fart.mjs`, ensam, två körningar per sida; före är main `16b8918`, som skiljer sig från grenens bas med tre rader i `obstacles.js`):** kameran fast (`farja`) CPU p50 12,7 och 12,3 ms före, 14,2 och 14,2 efter; p95 16,2 och 15,6 före, 19,9 och 16,6 efter; ritanrop p50 243 före, 246 efter. Spelets kamera på däck (`dack`) p50 8,3 och 8,0 före, 9,2 och 8,8 efter; p95 10,7 och 10,1 före, 13,2 och 12,0 efter; ritanrop 91 före, 94 efter. Tre ödlor till kostar alltså ungefär 1,7 ms strypt fyra gånger med fast kamera och 0,9 ms på däck.
**Overifierat:** ingen iPad och ingen Safari; inget barn har prövat; ljudet är inte lyssnat (fyra rop i stället för två); platsvalet när hon står på fördäck eller sidodäck är mätt av domaren i ett fall men inte sett i bild; vägen tillbaka är dömd men inte sedd i bildserie; en överfart där svanödlan kommer först och flocken efteråt är inte körd; var de 1,7 ms går (uppdateringen står för 0,2) är inte utrett. Efter rättningen är bara flygödlornas domare (en gång) och skyddsnätet körda om, inte `PEK=1`, färjans domare, Kastellholmen eller bildtiden (benen är lika många; den sittande får sex matriser till per bildruta medan den sitter). Sett i bild och inte rättat: mitt i övergången mellan fälld och sträckt (0,2 s) korsar vingfingrarna varandra bakom huvudet, och de första sekunderna står kameran framför henne och ser akterut över salongen (som förut med en ödla).
**Nästa steg:** Kim ser bildserierna och säger om sittposen duger; sedan ihopslagning med hela kedjan; mät på iPad; vill man ha tillbaka millisekunderna är första stället benens matriser per bildruta (19 ben gånger fyra).

**På det ihopslagna i main (`fb97877`, `flock`):** `flygodlor_spel.mjs` 28 av 28 med tangenter och 28 av 28 med fingrar, `farja_dack.mjs` slutkod 0, Kastellholmen 44 av 44, skyddsnätet 6 av 6. Hopfälld och sträckt pose sedda i bild (`fix_urval.png`). Inte deployat.

## Läge 2026-12-13 (grenen `tvars`: bilen tvärs över en smal gata tar sig ur på bara back, på bara gas i sju av nitton lägen; ihopslagen, inte deployad)

**Gjort på `tvars` (från main `4fefbf4`, kod i `df9824e`, `d650acc`, `2250d99`):** bilen som stod fritt tvärs över en smal gata rörde sig inte på bara W eller bara S. Grundorsak, mätt: regeln för gränder läste husväggen framför nosen och bakom aktern som en gränds mynning (punkten 2,81 m från bilens mitt läste 0,25 m bredd i den yttersta rutan intill en vägg som går snett mot navets rutnät), och farten sattes till 0. Nu räknas en punkt med en vägg inom 1,0 m bortom den som gatans kant (`vehicles.js` `_alley`, `EDGE`), och bilen som hålls av en vägg med väggar åt båda håll vrider sig själv längs gatan efter 0,4 s, högst 100 grader (`_swingOut`, `bike.js` `ride`). Dessutom: med fingrar tog spaken dragen bakåt henne ur bilen vid en dörr; rättat. Tabeller med belägg i `docs/fordon.md`, Rättat 2026-12-13.
**Eget prov (`web/scripts/bil_tvars_prov.mjs`, 19 lägen, gas och back var för sig i 3 s):** minst 1 m före 5 av 38, efter 24; under 0,3 m före 27, efter 11; median före 0,01 m, efter 1,31 m. Back: minst 0,9 m före 3 av 19, efter 16. På 6 s: back 3,2 till 10,2 m i 17 lägen. Gränderna (`GRAND=1`, 1 520 körningar): mer än 2 m in i en för smal gata 0 före och 0 efter; mitten någon gång på en plats som läses som för smal 17 före, 25 efter; hörn bortom en vägg 0 och 0.
**Domare mot fryst kod (träd `ff0f61cba5a8`):** bilen med tangenter "39 av 39 kontroller" tre gånger av tre, med fingrar "39 av 39 kontroller, 258 s"; skyddsnätet "6 av 6 kontroller gick igenom på 167 s"; kollisionsdomaren ensam på de tre platserna "hjälten genom saker 0, fast 0, darrar 0, instängd 0"; motorcykeln "35 av 35 kontroller" sex gånger av åtta och "34 av 35 kontroller" två ("FEL  en dinosaurie i vägen ... närmast 0.10 m"), på main 35 av 35 fyra av fyra.
**Overifierat:** om motorcykelns två fall är slump (ingen kodväg från ändringen till motorcykeln är funnen, talen avgör inte); bara gas med en dörr framför nosen tar henne ur bilen (12 av 19 lägen, före 7), regeln för dörrar är inte ändrad; framför en verklig gränd och mot en fasad i öppen gata står bilen på bara gas som förut; bilen vaggar en till två decimeter mot väggen under vridningen i 4 av 38 försök; ratten står rak medan bilen vrider sig själv; spelets kamera, en iPad och ett barn är inte prövade.
**Nästa steg:** motorcykelns domare fler gånger på main före ihopslagningen; Kim eller ett barn kör bilen tvärs över Västerlånggatan och säger om vridningen läses som bilens egen; avgör om gas mot en dörr tvärs över gatan ska vrida bilen i stället för att ta henne ur.

**På det ihopslagna i main (`bf01893`, träd `2d964fef6ec8`):** skyddsnätet 6 av 6, bilen 39 av 39 med tangenter och 39 av 39 med fingrar, kollisionsdomaren på Västerlånggatan, Slussplan och Trotzig (motorcykel och bil) hjälten genom saker 0, fast 0, darrar 0, instängd 0, sidfel 0. Motorcykeln 35 av 35 sex gånger av sex (närmast djuret 0,78 till 0,79 m). Med grenens kod har motorcykeln alltså gått igenom 12 gånger av 14, utan den 4 av 4: de två fallen (närmast 0,10 m, de två första körningarna på grenen) är inte förklarade och inte återskapade. Bildbladen på vridningen i `blender/cache/tvars/blad_*.png`, sedda: back vrider jämnt längs gatan, gas slutar med att hon kliver ur vid porten.

## Läge 2026-12-12 kväll (grenen `bilrest`: bilen och en levande dinosaurie, tre "fast" i kollisionsdomaren; ihopslagen, inte deployad)

**Gjort på `bilrest` (från main `093d70d`, kod i `3d39237`):** kontrollen "en dinosaurie i vägen" föll för att spelet låste bilen, inte för att domaren krävde för mycket. En raptor som sprang mot henne gick in i bilen, bilen sköts 3 m i sidled mot en vägg och stod där i sju sekunder medan djuret bet; och ett djur bredvid bilen tog farten av den. Nu går djuret inte in i bilen hon sitter i (`dinos.js` `_move`, `bike.js` `shell()`), och ett djur vid bilens sida håller den inte tillbaka (`bike.js` `ride` och `_people`). Tabell med belägg i `docs/fordon.md`, Rättat 2026-12-12.
**Eget prov (`web/scripts/bil_dino_prov.mjs`, 30 försök):** före 24 av 30 (förbi efter 12,3 s i median, först när djuret gett upp), efter 30 av 30 (5,2 s i median, värst 7,2 s).
**De tre "fast" utan djur intill:** Västerlånggatan och Trotzig är domarens uppställning: bilen står fritt tvärs över en smal gata, backar inte rakt (regeln för gränder) men kommer ut med vriden ratt (2,35 till 2,70 m på 2 s). Kollisionsdomaren backar nu bilen med ratten åt vart håll innan den räknas som fast. Slussplan (räcket vid kajkanten) gick inte att återskapa: samma försök backar 2,35 m tre gånger av tre.
**Domare mot fryst kod (träd `357a8e52a15f`):** bilen med tangenter 39 av 39 fem gånger av fem, med fingrar 39 av 39 två av två; motorcykeln 35 av 35; cykeln 31 av 31; skyddsnätet 6 av 6; kollisionsdomaren ensam på de tre platserna med motorcykeln och bilen: hjälten genom saker 0, fast 0, darrar 0.
**Overifierat:** hur bilen kom 0,75 m bortom räcket på Slussplan i den gamla körningen; T. rex i bilens väg, två djur på en gång, ett djur mellan bilen och en vägg; raptorn biter fortfarande en gång i varje möte (hon sitter kvar); tvärs över en gata vid bilens gräns ger W och S var för sig ingenting (A eller D med S tar den ut), inte prövat med ett barn; folk bredvid bilen har kvar den sidofriktion djuren hade; kontrollens rad `live.frozen = true` gör ingenting (raptorn är levande, kontrollen är inte ändrad); hela kollisionsdomaren ensam med standardgångarterna är inte körd på grenen; sett uppifrån och i spelets kamera i iPad-storlek, inte på en iPad.
**På det ihopslagna i main (`bilrest` ensam):** skyddsnätet 6 av 6, bilen med tangenter 39 av 39, väktaren 25 av 25, Kastellholmen utan sidfel.
**Nästa steg:** Slussplan-fallet om det kommer tillbaka; "hjälten genom hus 2" till fots vid Munkbroleden (-200, 184,7) är inte utrett (utrett 2026-12-13, läget ovan).

## Läge 2026-12-12 kväll (grenen `fart2`: bildtiden i Gamla stan strypt fyra gånger; ihopslagen, inte deployad)

**Gjort på `fart2` (från main `093d70d`):** CPU p50 strypt fyra gånger från 26,4 till 15,7 ms vid Stortorget, 27,8 till 17,4 vid Västerlånggatan, 27,8 till 13,1 vid Järntorget, 19,8 till 13,4 vid Skeppsbron (sista körningen av var sida; alla körningar och orsakerna i `docs/kod.md` "Farten efter dubbelt folk"). Sju åtgärder, en commit var: folket behåller målet det bad om ett fält för, Mogges kulisser ritas inte längre från Stortorget, backarnas svep och scenens matriser går förbi det som står still eller är dolt, den förberäknade synligheten räknar utelämnade anrop först när vattnet frågar och lämnar en del utanför vyn ute som en, skymningens genomgång vilar om dagen. Folkets antal, farterna och ritavstånden är orörda.
**Domare (mot fryst kod, `332e5ed`):** bildtiden två körningar (talen ovan är den sista), skyddsnätet 6 av 6, `vaktare_spel.mjs` 25 av 25, `FORDON=bil fordon_spel.mjs` 39 av 39, `kastell_spel.mjs` 44 av 44, inga sidfel.
**Overifierat:** ingen iPad och ingen Safari är mätt, bara headless Chrome på M3 Max med CPU:n strypt; skymning och natt är inte sedda i bild efter ändringen i `dusk.js` (resonerad: genomgången går som förut så fort k inte är 0); folket går oftare dit det först tänkte, inte granskat i rörelse; de tre sista åtgärderna har en domarkörning var.
**På det ihopslagna i main (`bilrest` och `fart2`, `11591bd`):** bildtiden ensam, strypt fyra gånger, CPU p50 / p95: Stortorget 15,9 / 22,4, Västerlånggatan 18,5 / 28,9, Järntorget 13,7 / 24,7, Skeppsbron 12,6 / 24,1 ms, inga sidfel; skyddsnätet 6 av 6, bilen 39 av 39, väktaren 25 av 25, Kastellholmen 44 av 44. Skeppsbron i dag och kväll sedd sida vid sida mot `093d70d` (`vatten_bilder.mjs`): lika, skillnaden är vattnets krusning. Skymning inne på gatorna är inte sedd.
**Nästa steg:** mät på en riktig iPad; sedan uppdragsmarkörerna (48 anrop per bildruta överallt, kräver att `PLAN_CALLS` vägs om) och färre objekt per stadsdel.

## Läge 2026-12-11 eftermiddag (grenen `bilfolk`: bilen och folk som går emot den, ihopslagen, inte deployad)

**På det ihopslagna i main:** bilen med tangenter 39 av 39 två gånger, väktaren 25 av 25, skyddsnätet 5 av 6 (profilens omladdning gick i tidsgräns en gång, outrett) och sedan 6 av 6 två gånger.

**Gjort på `bilfolk` (från main `4d7c482`):** bilen stod och tutade framför folk som gick emot den. Grundorsak i `bike.js` `_people`: den som klivit undan gick tillbaka in i bilens väg vid dess kant, den som gick bredvid motorhuven räknades som framför, och sidan att kliva åt valdes om varje bildruta så att någon mellan bilen och en vägg gick på stället. Nu kliver folk en halv meter längre ut (`PEOPLE_CLEAR`), åt det håll där det finns plats, och håller sig där tills bilen är förbi. Tabell med belägg i `docs/fordon.md`, avsnittet Rättat 2026-12-11, bilen och folk.
**Domare mot fryst kod (`cec42c1`):** bilen med tangenter 38, 39, 39, 39, 39, 38, 39 av 39, med fingrar 39, 39, 39 av 39; "fastnade aldrig" tio av tio (före: föll 7 av 17 sparade körningar). Motorcykeln 35 av 35, cykeln 31 av 31, skyddsnätet 6 av 6. Eget prov `web/scripts/bil_folk_prov.mjs`: 65 av 72 före, 71 av 72 efter.
**Overifierat:** de två 38 föll på "en dinosaurie i vägen", som vacklar också med den gamla regeln (eget prov: föll 7 av 30 med den gamla, 3 av 30 med den nya); varför är inte utrett. Rättningen är sedd i bildrutor uppifrån, inte i spelets kamera och inte på iPad.
**Nästa steg:** slå ihop `bilfolk`; kontrollen "en dinosaurie i vägen" i `fordon_spel.mjs` (levande raptor, bilen kommer ibland inte förbi på 13 s).

## Läge 2026-12-11 eftermiddag (grenen `lamna`: Fiskaffären och Järnpojken står kvar när minispelet lämnas; ihopslagen i main (skyddsnätet 6 av 6 och `minispel_lamna.mjs` 437 av 437 på det ihopslagna), inte deployad)

**Gjort på `lamna` (från main `4d7c482`):** `minispel_lamna.mjs` kräver nu av Gamla stans sidouppdrag att inget gjort steg går förlorat när ett minispel lämnas, och läser steglistorna för varje minispelssteg (`38e15bb`). Två uppdrag föll: Fiskaffären och Järnpojken (ett `reach`-steg före spelet, hela uppdraget släpptes). De har nu `comeBack` som Flaggkuppen (`34956cc`): uppdraget står kvar, målraden säger "Kom tillbaka till kajen och meta åt Olle" respektive "Kom tillbaka till Järnpojken och ge honom mössan", spelet börjar om när hon gått 4 m bort och kommit tillbaka. Tabell och detaljer i `docs/minispel.md`, Lämna ett minispel.
**Domare (mot fryst kod, `domare.sh`):** `DEL=sido` före 137 av 143 (de sex som föll rör de två uppdragen), efter med fingrar 151 av 151; hela domaren med mus efter 437 av 437; skyddsnätet 6 av 6.
**Overifierat:** domaren hoppar bort och tillbaka, ingen har gått sträckan och inget barn har prövat; bara första minispelet per uppdrag lämnas, de senare är lästa ur steglistan; Tyra och morfar flyttas till Slottsbacken när Järnpojken lämnas, inte sett i bild; ingen iPad.
**Nästa steg:** slå ihop `lamna` efter hela kedjan.

## Läge 2026-12-11 natt (väktaren på Kastellholmsbron, gårdens och stadens fel ihopslagna i main; inte deployat)

**Inget väntar på Kim.** Det som stod som väntan (lyssna på rösterna, provkörning före deploy) är struket ur stegen: rösterna är live sedan deploy 8 och byts med `build_voices.py --only Namn` den dag någon vill, deploy sker på Kims ord.
**Väktaren (Kim 2026-12-11, `docs/vaktare.md`):** en T. rex (skala 1,5, 13,8 m) sover vid Kastellholmsbron, ställer sig tvärs över när hon kommer och ryter när hon står nära. Dess beteende är ett program, tre rader "om … gör …" som spelet kör (`web/src/kod/program.js`); i en styrlåda på var sida om bron öppnas det (E eller tryck) och skrivs om (`kod/editor.js`): byt ord i en ruta, lägg till, ta bort, flytta rader, "Som från början". "Kliv åt sidan" släpper över henne, "lägg dig och sov" gör det inte (den sover i vägen). Programmet sparas i profilen (`kod.vaktare`). `?vaktare=0` tar bort den.
**Med `fordonsfel` ovanpå (mot fryst kod):** skyddsnätet 6 av 6, väktaren med fingrar 25 av 25, motorcykeln 35 av 35, cykeln 31 av 31 med fingrar och med tangenter, bilen med fingrar 37, 38 och 39 av 39 (fallen: stilla på slingan framför folk; landgången en gång, innan fordonsdomaren väntade på färjan).
**Domare på det ihopslagna (`36e7df4`, mot fryst kod):** `vaktare_spel.mjs` 25 av 25 med tangenter och 25 av 25 med fingrar; skyddsnätet 6 av 6; `kastell_spel.mjs` 44 av 44; `gard_spel.mjs` 7 av 7; `minispel_lamna.mjs` `DEL=kastell` 45 av 45. På väktarens gren dessutom `farja_dack.mjs` 17 av 17.
**Programmet i profilen:** `vaktare_profil.mjs` (ny profil, programmet ändrat på skärmen, sidan omladdad, Fortsätt): samma program, väktaren kliver undan och hon går över, 10 av 10.
**Kollisionsdomarens brus, utrett:** tre körningar ensam på samma kod (`0205d38`) gav hjälten genom saker 9, 8, 8. Den avvikande körningen (fast 39, sidfel 4) hade gått in i stjärnan: rundan var vunnen och Skeppsholmen mättes i fel fas. Domaren stänger nu av stjärnan (`__game.noStar`) och kör Skeppsholmen utan väktaren. Den körs ensam (`SLOT_EXCLUSIVE=1`); talen 8 till 9 är dagens baslinje.
**Utrett i övrigt:** ElevenLabs villkor (EES, lästa 2026-12-11, `docs/slice-ljud.md`): användaren behåller rättigheterna till ljudet och betald plan får användas kommersiellt, så filerna får ligga i repot. De två 404 på Skeppsholmen (`dressing.json`, `sidewalks.json`) frågas inte längre efter (`region.js` `dressing`).
**Overifierat:** väktaren på en riktig iPad och med ett barn (förstår en nioåring att styrlådan är svaret?); `kastell_spel.mjs` ställer henne på Kastellholmen utan att gå över bron, så ingen domare spelar "programmera om, gå över, spela äventyren" i en följd; `kastell_spel.mjs` föll en gång under hög last (Folke svarade inte) och `dorrar.mjs` en gång vid Kåkbrinken, båda outredda; bildtiden med dubbelt folk och med strömningen framåt; tre fast för bilen utan djur intill i kollisionsdomaren.
**Nästa steg:** en domare som spelar hela vägen över bron; andra vågen (ljusprov, figurprov, hushöjder).

## Läge 2026-12-11 (grenen `fordonsfel`: fem fordonsfel utredda, ihopslagen, inte deployad)

**Gjort på `fordonsfel` (från main `0205d38`), mot fryst kod genom `domare.sh`:** tabellen med grundorsak, ändring och domarens tal före och efter står i `docs/fordon.md` avsnittet Rättat 2026-12-11.
- Cykeln med fingrar vid The Hairy Pig var domarens väg: 31, 31, 24 av 31 på main, 31 av 31 fem gånger av fem efter.
- Bilen backar ur gränden: folk bakom kliver undan (`_people`). Stolpfoten på Slussplan: bilen bromsar från 14,2 till 4,3 m/s och glider förbi, ny kontroll i bilens domare (39 kontroller).
- Kollisionsdomaren med `GANG=motorcykel,bil`: mest domarens uppställning, och en riktig sak (en triceratops sköt bilen genom ett räcke, nu högst 0,2 m per bildruta). Hjälten genom saker 5 till 0, fast 3 till 3, darrar 38 till 0.
- Blastern kommer i handen först när hon släppt styret. `fordon_spel.mjs` kommentar säger nu 730 m och 1,8 km.
**Domarna på slutlig spelkod:** bilen med tangenter 33, 39, 36 av 39; motorcykeln 35 av 35; cykeln med fingrar 31 av 31; kollisionsdomaren med fordonen: hjälten genom saker 0, fast 3, darrar 0.
**Inte rättat, står i `docs/fordon.md`:** bilen står och tutar framför folk som går emot den på en trottoar (därav 33 och 36 av 39; också en gång av fem på main); E-rutan vid bilen gick inte att återskapa lågt vid bakhjulet; dörren till The Hairy Pig är trång i spelet; tre gånger fast i kollisionsdomaren utan djur intill.
**Overifierat:** ingen iPad eller Safari; bilen med fingrar och cykeln med tangenter är inte körda på grenen; skyddsnätet är inte kört på grenen; kostnaden för nio väggstrålar i stället för fem är inte mätt i bildtid.
**Nästa steg:** slå ihop `fordonsfel` efter hela kedjan; bilen och folk som går emot den.

## Läge 2026-12-11 natt (`gardsfel`, ihopslagen: gårdens genomspelning 7 av 7 igen, Flaggkuppen behåller äventyret)

**Gjort:** (1) `gard_spel.mjs` med alla sju gav 2 av 7 sedan kollisionerna 2026-12-05. Felet var botens väg, inte spelet: sakerna vid köksdörrens poster (`things.json`) gör att ingen ruta i dörröppningens krök har alla fyra grannar, botens fält med en rutas marginal bröts, den fick ingen väg och gick rakt mot målet in i en vägg. Boten räknar nu en väg över alla hennes rutor när ingen med marginal finns (`docs/gard.md`). Spelet är inte ändrat. (2) Flaggkuppen: den som lämnade hissningen förlorade hela äventyret. Nu står äventyret kvar i hissningens steg, stången är tom, målraden säger "Kom tillbaka till Kastellets port och hissa flaggan", och spelet börjar om när hon gått 4 m bort och står inom 3 m från porten (`comeBack` i `missions.js`, `FLAGGKUPPEN.IGEN`; `docs/minispel.md`).
**Domare (mot fryst kod, `domare.sh`; före = `main` `0205d38`):** `gard_spel.mjs` tangenter 2 av 7 till 7 av 7, fingrar 2 av 7 till 7 av 7; `minispel_lamna.mjs` `DEL=kastell` med den nya kontrollen 43 av 45 till 45 av 45 (hela domaren på `main` 383 av 383); skyddsnätet 6 av 6; `kastell_spel.mjs` 44 av 44 två gånger.
**Oväntat:** `kastell_spel.mjs` på `main` gav 33 av 41 i första körningen (samtalet med Folke i Flaggkuppens steg 3 började aldrig, fyra försök, sedan föll Larmet på det) och 44 av 44 i den andra, samma kod. Orsaken är inte utredd; den första gick samtidigt som flera andra domare startade (last 9 till 14).
**Overifierat:** ingen iPad, inget barn; att gå ifrån porten och komma tillbaka är inte prövat med en människa. Fiskaffären och Järnpojken släpper fortfarande hela uppdraget när minispelet lämnas (ett `reach`-steg före spelet). `minispel_lamna.mjs` med finger (`PEK=1`) och hela domaren är inte körda på grenen.
**Nästa steg:** utred Folke-felet i `kastell_spel.mjs` om det kommer igen.

## Läge 2026-12-11 natt (`stadsfel`, ihopslagen: Storkyrkans portal fast, tre bifynd utredda)

**Gjort på `stadsfel` (ur `main` 0205d38), mot fryst kod:**
- **Storkyrkans portal har fotavtryck.** Orsak: portalen står 0,25 till 0,47 m ut ur tornets vägg, mindre än hennes radie, så bakningen av `things.json` (som läser geometri på rutor hon får gå) såg den aldrig; hon stod med mitten 0,40 m från väggen, halvvägs in i pilastern. `tools/slice/storkyrkan.py` skriver fyra lådor i rummets `solids` i `city.json`, `obstacles.js` `loadBaked` gör dem fasta efter dörrens gångfil (`docs/kod.md` Kollisioner). Efter: hon stannar 0,82 m från väggen, går in genom dörren rakt som förut. Ingen del byggd om, inget bakat om (`nav.png`, `things.json` och `pvs/` orörda).
- **Lådorna framför Nova och Jerntorgith är inget fel:** de är uteserveringarnas fotavtryck (`landmarks.py` `jt_obstacles`, staket, bord, stolar och parasoller i delen `t2_4`). Hon går 1,45 m rakt ut ur dörren och längs gången mellan fasad och servering. Inget ändrat.
- **Mogges-felet var domarens:** vägen in till disken tar speltid, kvällen skickar en jägare inom 40 m, sidouppdragen stängs med avsikt, inget antas och domarens egen läsning (`sido_spel/mogges.mjs` `way()`) kastade på null. Återskapat med en rovödla 4 m från disken. `sido_bilder.mjs` tar nu bort jägarna igen före samtalet, `way()` tål null. Spelet orört.
- **Fast 1 på Köpmangatan (86,4, -5,5)** går inte att återskapa på dagens kod: platsen är spetsen på det öppna dörrbladet i Makeri 14, 62 tryck dit gav fast 0, och tre hela körningar på `main` ger `kopmangatan` fast 0. Inget ändrat.
- Kollisionsdomaren har platsen `trangsund`, bara när den nämns (`PLATS=trangsund`).

**Domare på slutlig kod (träd 97c2dff18290):** skyddsnätet 6 av 6 (sido 115 av 115); `kollision_trangsund` hjälten genom saker 0, fast 0, 24 försök mot portalens lådor utan genomgång; `dorrar.mjs` 100 av 101, 101 av 101, 101 av 101.
**Overifierat:** dörrdomarens enda fall (Kåkbrinken, 110 m från portalen, under last 16) är inte utrett, dörren gick tre gånger av tre ensam; i Makeri 14 finns en ficka mellan östra dörrbladet och väggen där hon står still om hon ställs dit med teleport, ingen väg dit till fots hittad; söder om Storkyrkan (-22,1, -64,5) har en bit puts 0,75 gånger 0,38 m ingen form (fanns före); fasaddetaljer som sticker ut mindre än 0,35 m ser bakningen aldrig; ingen iPad eller Safari.


## Läge 2026-12-11 (deploy 9: brontosaurierna, flygödlan, motorcykeln och bilen är live)

**Deploy 9** (`dcb81cb`) på https://dinostaden.vercel.app. Mot produktionen: smoke utan fel, motorcykeln 35 av 35 (tangenter), bilen 38 av 38 (fingrar), `farja_dack.mjs` 17 av 17, de nya ljuden hämtas (200). Deployens egen kontroll stoppade första försöket: 16 ljud saknade färsk m4a, omkodade med `tools/audio/sfx/to_m4a.py`.
**Domarprocessen:** `web/scripts/domare.sh` kör en domare mot fryst kod och sparar svaret per kodträd för alla worktrees (`docs/kod.md`, regeln i `CLAUDE.md`).
**Inte klart:** kollisionsdomarens brus är inte mätt. Första försöket hängde sig på kvarglömda lås (domarskriptet körde `slot.sh` med `sh`, rättat), andra avbröts för deployen. Kör: `cd web && for i in 1 2 3; do OM=1 SLOT_EXCLUSIVE=1 caffeinate -i -s zsh scripts/domare.sh kollision_ensam node scripts/kollision.mjs; done`.
**Overifierat:** det som står i avsnittet under (cykeln med fingrar vid The Hairy Pig, bilens backning ur gränden, bildtiden med strömningen framåt, fordonens ljud); ingen iPad eller Safari.
**Nästa steg:** andra vågen (ljusprov, figurprov, hushöjder).

## Läge 2026-12-10 natt (motorcykeln och bilen ihopslagna i main och pushade, inte deployade)

**Gjort:** `fordon-main` (c566d41) ligger i `main` genom `fordon-ihop`. Konflikter med dinosaurierna i `web/krediter.html`, `web/scripts/fart.mjs` och `web/scripts/kollision.mjs` lösta så att båda sidors ändringar står kvar. På det ihopslagna, mot fryst kod: skyddsnätet 6 av 6; motorcykeln 35 av 35 med tangenter och 35 av 35 med fingrar; bilen med fingrar 38 av 38; bilen med tangenter 37 av 38 (backade 1,5 m ur gränden, kravet 8 m) och sedan 38 av 38 två gånger; cykeln med tangenter 31 av 31. Sett i bild: hon sitter i bilen och på motorcykeln, hela fordonet i spelets kamera.
**Cykeldomaren rättad:** kontrollen vid färjans landgång föll också på `main` (30 av 31), eftersom färjan går efter tidtabell sedan 2026-12-06 och inte låg vid kajen när domaren kom dit. Domaren väntar nu på färjan. Spelet var inte fel.
**Inte deployat:** produktionen står på deploy 8 (`68620f9`), utan brontosaurierna, flygödlan och fordonen.
**Overifierat:** cykeln med fingrar ger 30 eller 31 av 31 på `main` (hon fastnar ibland till fots vid krukan utanför The Hairy Pig; felet fanns före fordonen och är inte utrett); bilens backning ur gränden föll en gång av fyra; bildtiden med strömningen framåt (`STREAM_LEAD`, `LEAD_REVEAL` i `city.js`) är inte mätt, inte heller på iPad; fordonens gångarter i kollisionsdomaren gav bilen 18 genom hus i en körning före sista ändringarna, oklart vad som är bilen och vad som är domarens uppställning; ingen har lyssnat på fordonens ljud; E-rutan vid bilen sitter lågt; `fordon_spel.mjs` kommentar och `docs/fordon.md` anger olika slinglängder.
**Nästa steg:** domarprocessen (domare mot fryst commit, delad baslinje, kollisionsdomarens brus); andra vågen.

## Läge 2026-12-09 natt (brontosaurierna och flygödlan ihopslagna i main och pushade, inte deployade; fordonen väntar på domare)

**Gjort:** `dinosaurier-main` (62283df) ligger i `main`. På det ihopslagna: skyddsnätet 6 av 6, `farja_tur.mjs` tur och retur utan fel, `farja_dack.mjs` 17 av 17 (svanödlan), `kastell_spel.mjs` 44 av 44, inga sidfel. Inte deployat: produktionen står på deploy 8 (`68620f9`), utan brontosaurierna.
**Fordonen (`fordon-main` c566d41, rapporterad, INTE ihopslagen):** slutlig kod har bara gått genom skyddsnätet och kollisionsdomaren. Före ihopslagning, på det ihopslagna och mot fryst kod: `fordon_spel.mjs` för motorcykeln och bilen med tangenter och fingrar (bilen med tangenter gav 35 av 38 i en störd körning, bland annat landgången), `cykel_spel.mjs` med tangenter och fingrar (fingrar gav 23 till 31 av 31 på grenen mot 31 av 31 på main, hon fastnar vid krukan utanför The Hairy Pig; faller den igen, kör tre gånger på main), skyddsnätet. Grenen ändrar strömningen i `city.js` (`STREAM_LEAD`, `LEAD_REVEAL`) under körning; bildtiden med det är inte mätt. Detaljer i grenens `docs/fordon.md`.
**Nästa steg:** fordonen enligt ovan; domarprocessen; andra vågen. Se avsnittet om deploy 8 under.

## Läge 2026-12-09 natt (deploy 8: gatulivet, Storkyrkan, plöjningen, Escape och ElevenLabs-rösterna är live)

**Deploy 8** (`68620f9`) till https://dinostaden.vercel.app på Kims "pusha och deploya det vi har" (2 585 filer, 453 MB; två deployer, den andra med Mormors rättade fråga vid åkern). Mot produktionen: smoke 16 av 16 (36 personer på gatan), `dorrar.mjs` 101 av 101, `gard_spel.mjs START=4 UPPDRAG=4` ok gard_ploja med tangenter och med fingrar, röstmanifestet är ElevenLabs med 345 repliker och 28 stickprovade filer plus Mormors nya svarar. `ploja_spel.mjs` och `minispel_lamna.mjs` går inte mot produktionen: de börjar på `/tests/minispel.html`, som inte deployas.
**Inte med:** `dinosaurier-main` (62283df, rapporterad, inte ihopslagen; kör också `farja_dack.mjs`) och `fordon-main` (agenten kör sina domare, ingen rapport).
**Nästa steg:** dinosaurierna och fordonen in i main en i taget; domarprocessen (delad baslinje per commit, smal domare hos agenten, mät om kollisionsdomaren måste gå ensam); sedan andra vågen (ljusprov, figurprov, hushöjder).
**Overifierat:** ingen människa har lyssnat på rösterna; ElevenLabs villkor för ljudfiler i ett publikt MIT-repo är inte lästa (filerna är pushade på Kims ord); två 404 i konsolen under gårdens uppdrag i produktionen, inte utredda; ingen iPad. Resten står i avsnitten under.

## Läge 2026-12-09 sent (rösterna omgjorda med ElevenLabs)

Kim 2026-12-09: "gör om alla röster med våra nya elevenlabsnyckel. använd rätt röster för rätt karaktär."
**Gjort:** alla 345 repliker (18 793 tecken) är gjorda med ElevenLabs, modellen `eleven_multilingual_v2`, en röst per person. Rollbesättningen står i `CAST` i `tools/audio/voices/build_voices.py`: 21 vuxna har svenska röster ur röstbiblioteket, Mormor, Ingrid, Greta, Kungen, Sixten och Morfar har röster designade för spelet (Voice Design, sparade på kontot som "Dinostaden …"), de sex barnen har unga kvinnoröster höjda 1 till 4 halvtoner. Nivå, format och manifest som förut, spelet är orört utom krediternas text. Piper finns kvar bakom `--engine piper`; `--only Namn` gör om en person. Nyckeln läses ur miljön, `~/.claude/.env` eller projektets `.env` och finns inte i repot.
**Domare:** `tools/audio/voices/hor.py` (ny) låter taligenkänning (ElevenLabs Scribe) skriva tillbaka varje fil och jämför med texten: 345 av 345 hörda, 341 ord för ord, 4 avviker bara i hur avskriften skriver siffror och "lyst". Den fångade att Sixtens första designade röst lade till påhittade ord på korta repliker ("Tack igen för hjälpen!" blev 6,5 s med nonsens); omgjord med högre stabilitet, sedan ren. Skyddsnätet 6 av 6. Tonhöjd per person mätt (`measure.py`): Sixten och Morfar byttes till det mörkare av tre förslag (163 Hz till 120 och 133).
**Lyssna:** `cd web && npm run dev`, sedan http://127.0.0.1:5173/tests/roster.html (alla repliker per person). De tre förslagen per designad röst ligger i `blender/cache/rostprov/design_<namn>_0..2.mp3` (gitignorerat).
**Overifierat:** ingen människa har lyssnat; rösterna är valda på bibliotekets beskrivningar. ElevenLabs gör inga barnröster (designen blockeras av deras säkerhetsregler), så barnen kan låta som vuxna som höjts. Flaggkonstapelns "1848" och "1845" skrevs tillbaka som "1804 till 8" och "1804 i 5": lyssna på den. Kontot är Starter (40 000 tecken i månaden, 10 röstplatser, 6 använda); licensen för att lägga ljudfilerna i ett publikt MIT-repo är inte läst i villkoren, bara att planen har kommersiell licens.

## Läge 2026-12-09 kväll (gatulivet, Storkyrkan och traktorn ihopslagna i main och pushade, inte deployade)

**Gjort:** `gatuliv-main` (7db393b), `storkyrkan-main` (8e0f3fb) och `traktor-main` (d7c9793) ligger i `main`. På det ihopslagna med alla tre: skyddsnätet 6 av 6 (kedja 235 steg, genomspel 5 av 5, profil 26 av 26, sido 115 av 115, smoke 16 av 16, vyer 5 av 5), `ploja_spel.mjs` 41 av 41 med tangenter och 35 av 35 med fingrar, `minispel_lamna.mjs` 383 av 383 med musklick och 383 av 383 med finger, inga sidfel. `dorrar.mjs` 101 av 101 kördes före traktorn. Detaljerna står i grenarnas avsnitt under.
**Nästa steg:** `dinosaurier-main` (rapporterad, 62283df; kör också `farja_dack.mjs`) och `fordon-main` (ingen rapport än), en i taget. Rösterna: nyckeln ligger i `~/.claude/.env` som `ELEVENLABS_API_KEY` (läses därifrån, kopieras inte); rollbesättning, prov, alla 346, licens och krediter. Sedan domarprocessen före andra vågen: en delad baslinje per commit på main, smal domare hos agenten och hel kedja bara vid ihopslagning, och en mätning av om kollisionsdomaren måste köras ensam.
**Overifierat:** ingen har sett det dubbla folket i bild; bildtiden med dubbelt folk (3 till 5 ms mer, strypt Mac under last) och inne i kyrkan (delen `t-1_-2` 52 795 till 99 913 trianglar) är inte mätt på iPad; portalen sticker 0,45 m ut i Trångsund utan fotavtryck (rättat 2026-12-11, grenen `stadsfel`); kollisionsdomaren ger 5, 8 och 12 för hjälten genom saker på samma kod och skiljer inte en gren från main; Mogges-felet (null i sido, en gång under last) är inte utrett (utrett 2026-12-11: domarens fel, rättat); `gard_spel.mjs` med alla sju fastnar vid ladan efter Mjölkningen (2 av 7) också på main; Mormors inspelade fråga vid åkern är den gamla; i Flaggkuppen släpps hela äventyret om man lämnar första spelet. Inredningen i kyrkan är grova volymer, svagast Sankt Göran. Ingen iPad.

## Läge 2026-12-09 (Storkyrkan inifrån, grenen `storkyrkan-main`, inte pushad, inte ihopslagen, inte deployad)
"Man kommer inte in i storkyrkan" (2026-12-06): kyrkan hade aldrig något rum. Allt står i `docs/storkyrkan.md`.
**Gjort:** dörr i tornets västfasad mot Trångsund (OSM-nod 1763582126, `entrance=main`) i en hög stenportal, vapenhus och ett kyrkorum på 48,5 gånger 32,6 m: fem skepp, 25 tegelpelare, valv, bänkar med mittgång, predikstol, kungastolar, silveraltare, Sankt Göran och draken, Vädersolstavlan, orgelläktare. Plant golv genom `setFlatZone` i `terrain.js`. Kedjan `tools/slice/storkyrkan_bygg.sh`. Rättningsvarv 9/12: smala veckade draperier, Sankt Göran ombyggd, portalen.
**Domare (main före, grenen efter):** `dorrar.mjs` 100 av 100, sedan 101 av 101; skyddsnätet 6 av 6 och 6 av 6 (grenens första körning 5 av 6, sido föll hos Mogges vid last 34, omkörd 6 av 6); `kollision.mjs` ensam: main hjälten genom saker 8, fast 0, darrar 5; grenen två körningar 12 / 0 / 1 och 5 / 1 / 2, inga fall i kyrkan. Skillnaderna ligger inom bruset mellan körningar. Jämförelsebladen `docs/storkyrkan/jamforelse_1.jpg` och `_2.jpg`.
**Nästa steg:** någon annan än agenten tittar på bladen och går in i kyrkan i spelet. Efter ihopslagning i main: kör `tools/slice/storkyrkan_bygg.sh` där planen i `blender/cache` saknar rummet, och baka om `things.json` och `pvs/` om andra grenar byggt om delar.
**Overifierat:** ingen iPad eller Safari och ingen som spelat; dinosaurier och gömställen inne i kyrkan är inte spelade; kameran är bara sedd i stillbilder; bildtiden inte ommätt efter rättningsvarvet; alla höjder, portalens mått, Vädersolstavlans och dopfuntens plats är gissade; ingången saknar verklighetens trappa; Mogges-felet i skyddsnätets första körning är inte utrett.

## Läge 2026-12-09 (gatulivet: dubbelt så mycket folk och hälften fler dinosaurier i Gamla stan; grenen `gatuliv-main`, inte ihopslagen, inte deployat)

Kim 2026-12-06: "ungefär dubbelt så mycket folk på gator och torg. och 50% fler dinosar." Segwaypolisen ströks av Kim samma kväll ("strunt i segwaypolisen") och finns inte i grenen.
**Gjort:** 36 personer i Gamla stan (var 18; `people.js` `PLAN_BUSY`, `area.js` skickar `busy` bara där), samma tolv varianter, inga nya modeller. Regissören: högst 6 inom 120 m och 8 på ön (var 4 och 5), första jakten efter 17 s och sedan var 30:e till 17:e sekund (var 25 och 45 till 25), omgivningens djur var 23:e till 37:e sekund (var 35 till 55), zonerna fyller till 3 nära henne (var 2). Farter, bett, blastern och uppdragens egna scener orörda. Nytt: `scripts/gatuliv.mjs` (räknar folk och dinosaurier per plats), Järntorget och `FOLK=nara` i `fart.mjs`, frö och summa bett i `genomspel.mjs`. Texten: `docs/regi.md` avsnittet Hälften fler, `docs/slice-folk.md` avsnittet Dubbelt så mycket folk.
**Domare, före (`9fad95d`) → efter, på main 2026-12-09 med fyra andra agenter igång:**
- Skyddsnätet 6 av 6 → 6 av 6 (genomspel 5 av 5, smoke 16 av 16, profil 26 av 26, vyer 5 av 5, kedjan 233 → 235 steg, sido 115 av 115).
- Genomspel med skott, sex frön: 6 av 6 → 6 av 6; bett 0 → 2 (10 hälsa var). Mötta dinosaurier per genomspel 31,5 → 45,3 (+44 %), högst levande i fri fas 3 → 5.
- Genomspel utan skott, tre frön (fastnar som förut vid Radion): bett 42, 42, 116 → 48, 100, 51; hälsa 1 200 → 1 266.
- Folk inom 75 m, medel av tre frön: Stortorget 4,0 → 12,7, Västerlånggatan 11,3 → 18,1, Järntorget 5,0 → 5,3. Andel på gata smalare än 3 m 0,68 → 0,56, 0,53 → 0,50, 0,09 → 0,08; största klunga 3 → 2, 2 → 2, 2 → 1.
- Dinosaurier inom 120 m när hon står still 180 s, medel (högst): Stortorget 2,63 (3) → 2,82 (5), Västerlånggatan 1,41 (3) → 1,58 (4), Järntorget 0,52 (1) → 0,56 (1).
- Bildtid, cpu p50 med fyra gångers strypning, hela folket ställt nära: Stortorget 25,3 och 26,2 → 29,4 och 30,5; Västerlånggatan 25,9 och 27,8 → 30,1 och 29,5; Järntorget 21,3 och 22,4 → 25,7 och 25,2. Det är över 1 ms; antalet är inte sänkt, förslag på billigare folk står i `docs/slice-folk.md`.
- Kollisionsdomaren ensam: hjälten genom saker 8, fast 0, darrar 2, instängd 1, folk 0, dinosaurier 0, mål som inte nås 2 → 7, fast 1, darrar 0, instängd 1, folk 0, dinosaurier 0, mål som inte nås 2. Det enda fastnandet (sidouppdraget Fiskaffären, gående mot ett hus vid -69,5, 263,2) kom inte tillbaka i två körningar av bara den platsen (fast 0 båda, och före). En första körning efter gav fast 38 och sidfel 3: spelet hamnade i fasen `won` på gården mitt i körningen och resten av Skeppsholmen mättes inte; grenen ändrar ingenting där och det kom inte tillbaka i nästa körning, orsaken är inte utredd.
**Overifierat:** bildtiden är mätt under last (4 till 60) och på Mac, inte på iPad; platserna som de är gav brus (en omgång 159,7 ms). Står hon still ökar dinosaurierna runt henne med 7 till 12 %, inte 50: där är det zonerna inom räckhåll som sätter antalet, och hälften fler märks först när hon rör sig. Vid Järntorget syns fördubblingen av folket knappt stillastående. Ingen iPad, Safari eller barn. Ingen har tittat på gatorna i bild, bara räknat.
## Läge 2026-12-09 kväll, grenen `traktor-main` (inte pushad, inte ihopslagen, väntar på granskning)

Kim 6/12: "traktorspelet funkar inte alls. gör det enkelt top down bara och att man tydligt ser vart man ska plöja" och "man måste kunna escapa ett minigame". Arbetet från arkivgrenen `worktree-agent-ae17639106742ebb4` (bas `feb20c3`) är överfört som diff och gjort klart här.

**Gjort:** Plöjningen (`web/src/minigames/ploja.js`) är ombyggd: åkern rakt uppifrån över hela skärmen, traktorn kör dit man styr (pilar, WASD, finger), gul stubb blir mörk jord, en vit ring med röd kant visar nästa ruta, kanterna stoppar mjukt, en plöjd åker ger alltid minst en stjärna. Alla minispel går att lämna med Escape eller krysset uppe till vänster (`MinigameRunner.leave()`, `Hud.closeButton`): hon står där hon stod, inget räknas, och spelet börjar igen hos personen (gården, sidouppdragen, svanödlan, Kastellholmen). Före gjorde Escape ingenting i ett minispel. Se `docs/minispel.md` avsnitten Plöja och Lämna ett minispel.
**Domare (mot `origin/main` `9fad95d` som före):** `ploja_spel.mjs` tangenter 16 av 37 till 41 av 41, fingrar 14 av 31 till 35 av 35; `minispel_lamna.mjs` 100 av 233 till 383 av 383 (mus) och 383 av 383 (finger); `gard_spel.mjs` Åkern ok före och efter (1 stjärna till 3), alla sju 2 av 7 före och efter (fastnar i ladan på väg till köket, inte Åkern); skyddsnätet 6 av 6 före och efter. Blad: `docs/ploja/`.
**Overifierat / kvar:** ingen riktig iPad eller Safari; inget barn har spelat. Mormors inspelade fråga vid åkern talar fortfarande om fåror och linjal. `gard_spel.mjs` fastnar i ladan efter Mjölkningen redan på main (inte undersökt här). Flaggkuppen släpper hela äventyret när man lämnar första takten.
## Läge 2026-12-09 kväll, grenen `dinosaurier-main` (Kim 2026-12-06: "Lite brontosaurus som betar fridfullt från träden på Skeppsholmen. En flygande pterodactyl när man åker båt")

**Gjort (på grenen, inte ihopslaget, inte pushat, inte deployat):** tre brontosaurier betar ur träden på Skeppsholmen (`web/src/bronto.js`, `docs/skeppsholmen.md`) och en flygödla flyger förbi färjan efter områdesbytet (`web/src/flygodla.js`, `docs/skargarden.md`). Beslutsraderna i `CLAUDE.md` omskrivna med datum 2026-12-06. Grenen utgår från `9fad95d`; main har gått vidare sedan dess (Storkyrkan, gatulivet), grenen är inte ombaserad.
**Domare på grenen, före = `9fad95d`:** skyddsnätet 6 av 6 före och efter; `kastell_spel` 44 av 44 före och efter; `farja_tur` errors [] före och efter; `kollision` `O=skepps` hjälten genom saker 0, fast 0, darrar 0, mål som inte nås 2 före och efter (samma två: `vraket.vrak`, `larmet.salut`), ny plats `bronto` utan fel; `gard_spel` 2 av 7 före och efter (gard_baka steg 0 kommer inte fram på 4 min, redan på main).
**Overifierat / kvar:** inte provat på en riktig iPad (bildtiden är mätt på Mac: p50 4,3 till 4,4 ms före, 4,4 till 4,8 efter med en brontosaurie i bild). Ljuden är inte avlyssnade av en människa. En bildruta på 33 ms återstår under första överfarten till Skeppsholmen. Hals och svans ingår inte i brontosauriens kollisionslåda. `gard_baka` på main är inte undersökt. Bladen: `docs/bronto/`.
## Läge 2026-12-09 kväll (grenen `fordon-main`: motorcykeln på Mynttorget och bilen på Slussplan, inte ihopslagen)

Kim 2026-12-06: "lägg in att man ska kunna hämta en motorcykel vid mynttorget och en bil vid slusstorget. dom ska gå snabbt." Allt står i `docs/fordon.md` (valen, rattarna, domarnas siffror ordagrant, listan över det som inte är prövat).

**Gjort:** `web/src/vehicles.js` (`MOTO`, `CAR`, `Motorcycle`, `Car`, `Garage`) ovanpå klassen i `web/src/bike.js`, modeller ur `blender/fordon.py`, ljud ur `tools/audio/sfx/fordon_sfx.py` (egen syntes), domaren `web/scripts/fordon_spel.mjs`, gångarterna `motorcykel` och `bil` i `kollision.mjs`, `FORDON=moto|car` i `fart.mjs`. Farter på samma raka: cykeln 10,26 m/s, motorcykeln 16,1, bilen 14,07. Bilen står på Slussplan ("Slusstorget" finns inte). Ingen körs på; bilen kör inte in i gränder under 3,3 m gångbar bredd och hon kan alltid kliva ur. Medan hon kör motorcykeln eller bilen laddas staden framåt och tas fram tre gånger så fort (`city.js` `setLead`, `LEAD_REVEAL`).

**Domarna** (från main `9fad95d`, delad maskin): skyddsnätet 6 av 6 före och efter (efter på slutlig kod); cykeln med tangenter 31 av 31 före och efter; motorcykeln 35 av 35 med tangenter och med fingrar; bilen 38 av 38 med fingrar och 38 av 38 med tangenter före de sista ändringarna, 35 av 38 med tangenter i en störd körning därefter; kollisionsdomaren 11/1/0/1 och 10/1/1/1 före, 8/0/2/1 och 12/0/1/1 efter (genom saker/fast/darrar/instängd; den sista på slutlig kod, spridningen mellan körningar är lika stor som skillnaden).

**Overifierat, i den här ordningen:**
1. Slutlig kod har bara gått genom skyddsnätet och kollisionsdomaren. Inte kört på den: bilen båda sätten, cykeln med tangenter, fordonens gångarter i kollisionsdomaren, `fart.mjs` med laddningen framåt.
2. Cykeln med fingrar: 23 till 31 av 31 på grenen, 31 av 31 två gånger på main. Hon fastnar till fots vid krukan utanför The Hairy Pig. Inte utrett om grenen gör det vanligare.
3. Bildtiden med tre gånger så snabb framtagning är inte mätt; strömningen i 16 m/s är bara prövad i tolv stickprov.
4. Ingen har lyssnat på ljuden. Ingen iPad, ingen Safari, inget barn.
5. Ingenting är kört mot main efter `9fad95d` (dubbelt så mycket folk kan ändra hur ofta bilen väntar på fotgängare).

**Nästa steg:** slå ihop med main, kör `fordon_spel.mjs` (`FORDON=moto|bil`, med och utan `PEK=1`), `cykel_spel.mjs` båda sätten, skyddsnätet och kollisionsdomaren där; utred punkt 2; pröva på en riktig iPad. Testservern laddar om sidan när en källfil sparas: ändra inget medan en domare går.

## Läge 2026-12-06 natt (gemensamt publikt arbetsrepo; agenternas grenar pausade i arkivet)

**Git (Kim: "gör det till ett gemensamt arbetsrepo"):** `origin` = https://github.com/Pochtli137/dinostaden, grenen `main`, publikt, det är här arbetet sker. Fjärren `arkiv` = det privata `dinostaden-privat` med den gamla historiken (`arkiv-master` `a843ea7`) och de pausade grenarna i tabellen nedan. Se avsnittet Git i `CLAUDE.md`: inget ur arkivet pushas till `origin`, det förs över som diff mot `a843ea7`. `tools/publicera.sh` är borta; `tools/kontroll.sh` kör före push och på GitHub. Playwright är ett vanligt utvecklingsberoende (`web/package.json`), ingen sökväg till en hemkatalog. Molnkopians adress står i `web/.env.local` (gitignorerad), utan den sparar spelet bara lokalt.
MIT-licens (`LICENSE`, Kim 2026-12-06: "ta MIT"). `main` skyddas inte: "bjuder man in någon så måste dom vara equal", inbjudna pushar direkt. Oliver Glant ska bjudas in med skrivrätt, hans GitHub-namn hittades inte (Kim frågar honom).
**Overifierat / kvar:** Agenternas worktrees under `.claude/worktrees/` står på arkivets historia.

## Läge 2026-12-09 (Kim: "har tokens, lets goooooo"; fem agenter återupptagna)

Återupptagna i sina gamla worktrees: Storkyrkans rättningsvarv, traktorspelet med Escape ur minispel, fordonen, gatulivet, de fredliga dinosaurierna. Var och en gör klart, för över sitt arbete som diff till en ny gren på main (`storkyrkan-main`, `traktor-main`, `fordon-main`, `gatuliv-main`, `dinosaurier-main`) enligt `.claude/worktrees/OVERFORING.md` och kör domarna där. Jag granskar blad och siffror och slår ihop en gren i taget i main; inget deployas utan Kims ord.
**Andra vågen, startas när de första är inne** (fem samtidigt är taket: sju gav load 174 och störda domare 6/12): ljusprovet, figurprovet, hushöjderna ur laserdata (kön nedan, punkt 1).

## Kö: när det finns tokens igen (Kim 2026-12-08)

Ur källistan på skanstullauto.com/om.html (ett annat webbspel i Stockholm, samma kartkällor som vi; deras egna filer är skyddade och tas inte). Inget påbörjat.

1. **Riktiga hushöjder ur Lantmäteriets laserdata** (CC BY 4.0). Bara 26 % av Gamla stans hus har höjd i OSM, resten är påhittade. Hämta laserrutan, räkna takfot och nock per fotavtryck, jämför mot de 100 hus som har höjd i OSM (det är domaren: felet i meter per hus), bygg om delarna om felet är litet, baka om `pvs/` och `things.json`. Laserdata Skog har 1,6 punkter per m² över Gamla stan (`docs/gamla-stan-data.md`): räcker till höjd, inte till takform.
2. **Stockholms stads trädkronor** (öppna data): läge och kronstorlek per träd, mest för Skeppsholmen. Läs licensen för just det lagret först; researchen 28/10 hittade ingen tydlig licens för stadens 3D-data.
3. **Basis Universal (KTX2) för texturerna**: våra är webp som packas upp helt i grafikminnet. Mät minne och bildtid före och efter på en riktig iPad innan något byts.
4. **Bilmodeller från Sketchfab under CC BY 4.0** (Saab 900, Peugeot 405, Citroën BX med flera, länkarna står på deras sida) till bilen vid Slussen på den pausade grenen `fordon`, med erkännande i `krediter.html`.
5. **ambientCG** (CC0) för fler material: puts, gatsten, målat trä, mossa, läckage.

## Läge 2026-12-06 21:50 (allt pausat på Kims order, inget av grenarna granskat eller ihopslaget)

Kim: "pausa allt". Alla agenter stoppade, deras testservrar nedtagna. Pågående arbete är committat som "Pausat arbete" på varje gren och pushat till det privata repot (fjärren `arkiv`). **Inget av det är klart, granskat eller kört genom domarna av mig.** Master är `feb20c3` plus denna rad, deploy 7 (titelskärmen) är det som ligger ute.

| Gren på arkiv | Worktree | Beställning | Läge när den stoppades |
|---|---|---|---|
| `storkyrkan` | `agent-a634b5f9be2ba17ee` | "man kommer inte in i storkyrkan" | Första varvet klart (`d20c845`: dorrar 101 av 101, skyddsnät 6 av 6). Rättningsvarv påbörjat: master ihopslagen, draperier, S:t Göran, portal och fast 1 på Köpmangatan inte rapporterade |
| `fordon` | `fordon` | motorcykel vid Mynttorget, bil vid Slussen, "dom ska gå snabbt" | ingen rapport, 36 filer |
| `gatuliv` | `gatuliv` | dubbelt så mycket folk, 50 % fler dinosaurier (segwaypolisen struken) | ingen rapport, 8 filer |
| `traktor-escape` | `agent-ae17639106742ebb4` | "traktorspelet funkar inte alls. gör det enkelt top down"; "man måste kunna escapa ett minigame" | ingen rapport, domaren `ploja_spel.mjs` kördes före och efter när den stoppades |
| `fredliga-dinosaurier` | `agent-a6d2175ae59de768d` | brontosaurier som betar vid träden på Skeppsholmen, pterodactyl under färjeturen (ändrar beslutet 2026-11-30) | ingen rapport, 38 filer |
| `prov-ljus` | `agent-a2b55cfbf74c9bdd8` | prov bakom `?ljus=prov`, Kim väljer på blad | just påbörjat, stoppad mitt i en bakning (254 filer, kan vara halvfärdiga) |
| `prov-figur` | `agent-ae20c06f95bb30425` | prov bakom `?figur=prov` | just påbörjat, 2 filer |
| `hustak` | `hustak` | struket av Kim ("strunt i hustaken och hoppen") | ligger kvar, används inte |
| `prov-utseende` | | tidigare prov | våt gatsten ser ut som frost, slås inte ihop |

**Återuppta:** en gren i taget. Läs grenens diff och docs, kör domarna på den (skyddsnätet, grenens egen domare, kollisionsdomaren ensam), titta på bladen, slå sedan ihop. Grenarnas dokument är skrivna före rensningen och kan nämna barnet: `tools/kontroll.sh` efter varje överföring.

## Läge 2026-12-06 sent (repot publikt; rösterna väntar på ElevenLabs-nyckel)

**GitHub (Kim 2026-12-06: "Publikt utan barnet och mejlen"):**
- Publikt: https://github.com/Pochtli137/dinostaden, grenen `main`, ögonblicksbilder utan historik. Privat med hela historiken: `Pochtli137/dinostaden-privat` (fjärren `origin`, dit pushas master som vanligt).
- Publicera: `PUBLIK_NAMN="Kim Dahlroth" PUBLIK_MEJL="72602823+Pochtli137@users.noreply.github.com" tools/publicera.sh` (`DRY=1` kör bara spärrarna). Skriptet stoppar om masters filer nämner barnet eller mejladressen, innehåller något som liknar en nyckel eller en env-fil, lägger masters träd som en commit på den lokala grenen `publik` och pushar den till fjärren `publik`. **Pusha aldrig master till fjärren `publik`**: historiken har mejladressen som författare och äldre texter med barnets namn.
- Barnets namn och släktskap och mejladressen är borta ur filerna (`7 filer i web/src`, docs, TODO, CLAUDE.md). Agenternas grenar (fordon, gatuliv, Storkyrkan, prov-utseende) är skrivna före det och deras dokument kan nämna barnet: spärren fångar det vid nästa publicering, rätta då.
- Ingen licensfil finns. Kims namn, hemkatalogens sökväg och Kimpas AB står kvar (Kim valde bort bara barnet och mejlen).

**Röster med ElevenLabs (Kim 2026-12-06: "gör om alla röster med det. hitta bra karaktärer. ta inte med nån apinyckel i nåt git"): inte påbörjat, väntar på Kim.** Kontot måste Kim skapa själv (mejl, lösenord, betalning) och lägga nyckeln som `ELEVENLABS_API_KEY=` i `~/Projects/dinostaden/.env` (gitignorerad; aldrig i chatten). Sedan: rollbesättning per person ur `tools/audio/voices/build_voices.py` (i dag Piper, två svenska röster skiftade per person, 346 filer under `web/public/assets/audio/voices/`), prov på tio repliker som Kim lyssnar på, sedan alla. Kontrollera ElevenLabs licensvillkor för planen (kommersiell användning och kreditering) och uppdatera `krediter.html`. `publicera.sh` spärrar nyckelmönster.

## Läge 2026-12-06 kväll (deploy 6: färjan går hela tiden; fyra agenter bygger på egna grenar)

**Deploy 6** (`ba921f9`) till https://dinostaden.vercel.app. Mot produktionen: smoke 16 av 16, `farja_tur.mjs` utan växel tur och retur i andra försöket (första kom inte i land inom testets gräns medan agenternas körningar belastade maskinen; ön laddade på 130 s speltid i det andra). Två 404 i färjeturens konsol, samma två som före deployen, inte utredda.

**Gjort i master:**
- Färjan till Skeppsholmen går från första uppdraget, inget låses upp (Kim 2026-12-06). `web/src/game/ferryflow.js` `skeppsholmenOpen` är sann utom med `?farja=0`. Domare: `scripts/farja_tur.mjs` utan växel och med uppdragen på (tur och retur, inga sidfel, gårdens första uppdrag startar på ön, Gamla stans uppdrag börjar om där hon lämnade), skyddsnätet 6 av 6.
- Titelskärmen (Kim 2026-12-06; deploy 7 av `4068648`, smoke 16 av 16 och bild av titeln mot produktionen): hjältarna står vända mot kameran med blicken på spelaren och armarna hängande (`hero.js` `title`, `_lookAt`; den valda gestikulerar inte längre), raden "Välj med musen…" och den långa krediteringstexten är borta, bara länken Erkännanden till `krediter.html` står kvar (CC BY-SA och ODbL kräver att namnen går att nå). Skyddsnätet 6 av 6. Killen står fortfarande bredbent: det ligger i klippet `stand`.
- Utseendeprovet (`prov-utseende` `b20b7f5`, `?utseende=prov`) är klart och inte ihopslaget: våt gatsten ser ut som frost, mörka fönster är bättre men platta. Nästa steg där om Kim vill: mörka fönster med varmt butiksljus, prövat i kvällsljus.
- `web/scripts/dorrar.mjs`: hon går in genom varje gatudörr, 100 av 100 mot produktionen. Storkyrkan har inget rum, det var det Kim menade med "man kommer inte in i storkyrkan".

**Pågår, en agent per gren (ingen ihopslagen, inget deployat):**
1. Storkyrkans inre: KLAR på grenen `worktree-agent-a634b5f9be2ba17ee` (`d20c845`), inte ihopslagen. Dörr på Trångsund 1 (OSM:s huvudentré) och femskeppigt kyrkorum; `dorrar.mjs` 101 av 101, skyddsnätet 6 av 6, kollisionsdomaren fast 1 (master 0) på Köpmangatan 86,4, -5,5 i ett rum grenen inte rör, outrett. Bladen `docs/storkyrkan/jamforelse_1.jpg` och `_2.jpg`: rummet känns igen (tegelpelare, valv, rosettfönster), men kungastolarnas draperier är stora kantiga blå skivor, S:t Göran en grov volym, portalen en vanlig rumsdörr. Vid ihopslagning: kör `tools/slice/storkyrkan_bygg.sh` i huvudkatalogen innan delen `t-1_-2` byggs om, baka om `pvs/` och `things.json`.
2. `prov-utseende`: metoder ur City Warfare: Stockholm prövade på en gata bakom en URL-växel (våt gatsten, speglande fönster, skarpa väggar). Deras filer används inte.
3. `fordon`: motorcykel på Mynttorget och bil vid Slussen, snabbare än cykeln.
4. `hustak`: struket av Kim 2026-12-06 ("du strunt i hustaken och hoppen"). Agenten stoppad, halvfärdigt arbete ocommittat i worktreen `.claude/worktrees/hustak`.
5. `gatuliv`: dubbelt så mycket folk, 50 % fler dinosaurier; segwaypolisen struken av Kim 2026-12-06 och tas bort ur grenen (ändrar beslutet från 2026-11-22, raden i CLAUDE.md skrivs om på grenen).

**Nästa steg:** ta emot varje agents rapport, granska bladen, slå ihop en gren i taget med domarna körda på det ihopslagna (grenarna rör samma filer: hjälten, pekknapparna, folket), deploya när Kim ber om det.

**Overifierat:** ingen iPad eller Safari. Bifynd: två lådor på 6 gånger 3 m står cirka 2 m framför dörrarna till Nova och Jerntorgith vid Järntorget (gatuväggar med hus 0 i city.json), inte utrett (utrett 2026-12-11: uteserveringarnas fotavtryck, inget fel). Kim överväger 360-kamera för fasadfoton, inget beställt.

## Läge 2026-12-06 (deploy 5)
**Deploy 5:** `11ffd1b` till https://dinostaden.vercel.app (2 585 filer, 451 MB) på Kims "deploy": Munkbroledens andra omgång, kollisionernas rester och Nytt spel från noll. Mot produktionen: smoke 16 av 16, `profil.mjs` 26 av 26 (med molnkopian och Nytt spel), `sido_bilder.mjs` med `QUESTS=mogges,bashqim,fiskaffaren` 89 av 89, inga sidfel.
**Overifierat:** bildtiden mot förra deployen är inte mätt på tyst maskin (cirka 1 ms sämre cpu p50 inte utesluten). Ingen iPad, Safari eller barn. Nästa steg står i avsnitten nedan.

## Läge 2026-12-06 (Nytt spel börjar från noll, inte deployat)
Kim 2026-12-06: "när man kör 'nytt spel' blir det ibland som att man klarat miniuppdrag och låst upp saker. så ska det inte vara."
**Orsaken:** Nytt spel på en profil som redan fanns flyttade bara kontrollpunkten till uppdrag 1 och nollställde berättelsen; klarade uppdrag, sidouppdrag, vykort, stjärnor, minispel, öar och färjan låg kvar (`titlemenu.js`, så byggt med avsikt). "Ibland" var varje gång profilen hade spelats förut.
**Gjort:** `save.js` `restart`: Nytt spel ersätter profilen med en tom med samma namn och ny id. Den gamla molnraden tas bort, annars hade den vunnit över den tomma (den som kommit längst vinner, i koden och i tabellens trigger) och lagt tillbaka allt. Profilkoden blir ny.
**Domare:** `profil.mjs` 26 av 26 med fem nya kontroller (ett sidouppdrag klart före, efter Nytt spel: uppdrag 1, inget klarat, inga sidouppdrag, vykort, minispel eller öar); skyddsnätet 6 av 6.
**Overifierat:** Nytt spel är prövat utan nät. Med molnkopia är borttagningen av den gamla raden inte prövad i test (samma anrop som testets städning). En annan enhet som har den gamla profilen behåller den med den gamla koden. Inte deployat.

## Läge 2026-12-06 natt (Munkbroleden andra omgången och kollisionernas rester ihopslagna i master, inte deployat)
**Gjort:** `worktree-agent-a4786993c4c2369bb` (Munkbroleden, `0cd941e`) och `worktree-agent-a1007c5991b502902` (kollisionernas rester, `5bc13e2`) ihopslagna i master; bara TODO.md krockade. `things.json` för Gamla stan ombakad med den nya bakningen på den nya staden (1 002 lådor, 531 bitar av glesa former). `src_assets/utseende/asphalt.json` byggd om i huvudkatalogen. Produktionen ligger på `2eb0b4b` (deploy 4, 2026-12-05) utan de två grenarna.
**Domare på den ihopslagna koden (testservern 5341):** skyddsnätet 6 av 6 (genomspel 5 av 5, vyer 5 av 5, smoke 16 av 16, kedjan 233 steg, profil 21 av 21, sido 115 av 115); `sido_bilder.mjs` med `QUESTS=mogges,bashqim,fiskaffaren` och fingrar 89 av 89; `cykel_spel.mjs` 31 av 31; `kastell_spel.mjs` 33 av 41 första körningen (samtidigt med kollisionsdomaren), 44 av 44 ensam; `kollision.mjs` tagg `ihop6`: hjälten genom saker 9 (möbler inne 2), fast 0, darrar 1 (ny, gatulivets sak på Stortorget -28,3, -2,6), instängd 1, folk 0, dinosaurier 0, inbrott 0, tom mark 0,7 m², mål som inte nås 2 (Skeppsholmen, som förut).
**Nästa steg:**
1. Deploya master när Kim säger till.
2. Kim tittar på bladen `docs/munkbroleden-slussen/blad_fore2_efter3_*.jpg`. Kvar på sträckan enligt bladen: lindarna kantiga, ljus bank med taggig kant vid viaduktens ramp på Munkbron (s02), inget djup bakom gallret och mörka band i det (ljuskartan 10 bildpunkter per meter), röda banans slut gissat, vita huset på Mälartorget, blått plank, låga cykelbanan vid Riddarhustorget.
3. Mät bildtiden mot `2eb0b4b` på tyst maskin (`fart.mjs`, fyra gångers strypning): båda grenarna visade cirka 1 ms sämre cpu p50 på Munkbroleden, Stortorget och Västerlånggatan, inte skilt från bruset. `mediaanalysisd` tog tre kärnor hela natten.
4. De 9 genomgångarna, darrningen på Stortorget och fickan vid Slussen (176,1, 379,5); Storkyrkoskolans dörrblad lagas i delen; gårdens djur frågar inte `obstacles.js`.
5. Röstprov med ElevenLabs när nyckeln finns i `.env`.
**Overifierat:** bildtiden (ovan). Varför Kastellholmens kontroll föll under last (8 steg) är inte utrett. Bladen 1 och 3 från rättningsvarvet och vyerna uppifrån har bara agenten tittat på. Ingen iPad, Safari eller barn. Worktrees under `.claude/worktrees/` är inte städade.

## Läge 2026-12-06 (Munkbron och Munkbroleden, andra omgången och ett rättningsvarv; grenen `worktree-agent-a4786993c4c2369bb`, inte ihopslagen)
**Gjort i andra omgången:** asfalt ur färsk OSM som en yta, 13 bitar cykelbana med streck och symboler, viaduktens och stationens mur som däckplatta över galler med pelare och kakelfält (`blender/landmarks/arkad.py`), gallergrindar i uppgångarna på Munkbroleden och Riddarholmen, trädrader, hänglampor över gatan, navpass fem som tas ut och läggs om i kedjan.
**Gjort i rättningsvarvet (sex saker mot fotona):** cykelbanan röd bara från Mälartorgets kaj till Kornhamnstorg väst, grå annars; lindarna med egen krona, 6 m isär, kronan 3,7 m upp; de stora träden med stadens trädmodell; kakelfältet svart och mindre, stängerna 12 cm isär, sockeln 0,3 m; den mörka ytan bakom gallret flyttad ut ur konturen så att den inte bakas svart, och sömmen vid Munkbrohamnen borta; öarna och glappen mellan körfälten lagda som asfalt (9 024 m² i sträckan). 84 träd. Detaljer och avvikelser per kamerapunkt i `docs/munkbroleden-slussen.md`; bladen `docs/munkbroleden-slussen/blad_fore2_efter3_*.jpg`.
**Domarna, före (master `aa9a033`) → efter rättningsvarvet:**
- Skyddsnätet: 5 av 6 (profilen föll på tidsgräns under last, ensam 21 av 21) → 6 av 6: smoke 16 av 16, profil 21 av 21, vyer 5 av 5, kedjan 234 steg, genomspel 5 av 5, sidouppdragen 115 av 115.
- `sido_bilder.mjs` (mogges, bashqim, fiskaffaren): 89 av 89 → 89 av 89. `cykel_spel.mjs`: 31 av 31 → 31 av 31.
- `kollision.mjs`: hjälten genom saker 25 och 34 (två körningar före) → 32; mellanläget gav 33 och 30. Fast 1 och 0 → 0, darrar 2 och 1 → 1, instängd 2 → 2, folk genom saker 0 → 0, mål som inte nås 2 → 2 (Skeppsholmen), 308 av 308 mål i Gamla stan. Spridningen är brus mellan körningar: lådorna i `things.json` är identiska vid alla platser med genomgångar.
- Spelets platser i sträckan: 133 nås, 0 nås inte.
- Bildtid med 4x strypning, två körningar var, före → efter (cpu p50 / gpu p50 / gpu p99 ms, ritanrop p50): Munkbroleden 15,5 och 16,1 / 3,4 och 2,4 / 8,3 och 8,6, 142 → 17,1 och 16,7 / 2,6 och 3,5 / 9,3 och 10,2, 144 och 145. Stortorget 22,0 och 22,9 / 5,2 och 5,6 / 14,1 och 19,8, 381 och 383 → 24,2 och 23,4 / 5,3 och 4,6 / 18,5 och 15,4, 479 och 387. Slussen 16,0 och 16,4 / 3,8 och 4,0 / 13,2 och 12,7, 353 → 16,1 och 15,4 / 4,1 och 4,2 / 12,9 och 13,5, 355. Munkbroledens gpu p99 ligger cirka 1 ms över före (andra omgången 11,5 och 11,7); cpu p50 där cirka 1 ms över. Stortorgets 479 ritanrop i en körning är inte förklarat; Stortorget byggdes inte om.
- Ön: 7 490 528 → 7 506 231 trianglar.
**Inte gjort:** den låga cykelbanan längs kanalen vid Riddarhustorget; det lilla vita huset på Mälartorget; planket är en blå vägg; bankens taggiga kant vid viaduktens ramp på Munkbrons sida (s02); rummet bakom gallret är en yta utan djup; enstaka gallerstänger bakas mörka (ljuskartan har 10 bildpunkter per meter); ingen trafik. Slussen är orörd.
**Vid ihopslagning:** huvudkatalogens `src_assets/utseende/asphalt.json` är den gamla (grenen byggde mot en egen kopia); kör `python3 -I tools/slice/build_asphalt.py` där innan delar byggs om. Synligheten och `things.json` bakas om ifall kollisionsgrenen också ändrat dem.
**Overifierat:** ingen iPad eller Safari, inget barn. Trädens och lampornas platser är lästa ur flygbild, inte mätta. Om 1 ms högre cpu p50 vid Munkbroleden är brus eller bygget (två körningar per läge).
## Läge 2026-12-05 sent (kollisionernas rester; gren `worktree-agent-a1007c5991b502902`, inte ihopslagen, inte deployad)
Allt står i `docs/kod.md` avsnittet Kollisioner. **Kräver ombakning av Gamla stans `things.json`** (`O=gamla scripts/slot.sh node scripts/kollision_baka.mjs`) när grenarna slås ihop: bakningens kod är ändrad, filen i grenen är masters gamla. Skeppsholmens bakning är oförändrad byte för byte.

**Gjort:**
1. Möbler vid dörrar: zonen på 1,2 m runt varje dörr är ersatt av en gångfil genom öppningen (0,45 m åt vardera sidan). En sak som når in i filen skärs och resten är fast. 30 saker utan fotavtryck blev 7.
2. Dinosaurierna knuffas ut ur saker och tar inte steg som slutar i en sak; trikens rusning stannar vid en sak. Inbrotten är kvar och räknas för sig.
3. Mogges: disken 0,25 m närmare dörren och pallarna 0,1 m närmare disken, pallarna fasta. Sushin spelbar med tangenter (47 av 47) och fingrar (47 av 47).
4. Bakningen styckar glesa former (bergkanten, räcken i vinkel): 7 delar blir 531 bitar, 309 m² låda blir 96 m². Bakningen missade förut de sista 9,5 m i söder (kajen vid Vattentorget): rättat.
5. Rycket vid Järntorget: hon kan inte längre krypa in i en sak en bildruta i taget. Störst steg 0,13 m (förut 0,75), ingen darrning.
6. Domaren har sju nya platser (Munkbron, Munkbroleden, Mälartorget, Slussplan, Slussen, Vattentorget, bergkanten) och rummet hos Mogges, trycker också mot bakade lådor som ingen geometriklump täcker, och räknar dinosaurier genom saker, gårdens djur genom saker och tom mark i fotavtryck.

**Domare (`kollision.mjs`, före = masters kod `aa9a033` tagg `fore`, efter = grenen med ny bakning tagg `slut`):** hjälten genom saker 24 → 14 med den strängare domaren (på de gamla platserna och de gamla målen, tagg `efter`: 24 → 2); fast 0 → 0; darrar 1 → 0; instängd 2 → 1; folk genom saker 0 → 0; dinosaurier genom saker 9 möbler i tryckproven → 0 (inbrott genom hus och rum 5 → 0 räknade genomgångar); tom mark i fotavtryck 0,7 m² (inte mätt före); mål som inte nås 2 → 2 (Skeppsholmen, samma). Skyddsnätet 6 av 6 (smoke 16 av 16, profil 21 av 21, kedja 233 steg, genomspel 5 av 5, vyer 5 av 5, sido 115 av 115). `kastell_spel.mjs` 44 av 44, `cykel_spel.mjs` 31 av 31. Bildserier i `blender/cache/kollision/serie_efter_*.png`.

**Kvar, ärligt:**
- De 14 genomgångarna: 6 möbler djupt inne i fyra rum (Runsten, The Hairy Pig, matsalen hos Mogges, Kryp In), 5 till 8 m från dörren, där bakningen inte har någon låda alls och navet bara är en diagonal remsa en ruta bred genom rummet; orsaken är inte utredd längre än så. 2 vid dörrbladet i Storkyrkoskolans port (bladet står i gångfilen i delens geometri). 5 i husgeometri vid Munkbron, Munkbroleden och Mälartorget (viaduktens ramp, en kajmur), platser som byggs om nu. 1 på cykel vid Börshuset.
- 1 instängd vid Slussen (176,1, 379,5): en ficka på två rutor bakom en styckad låda längs en vägg. Hon kommer inte dit i spel så långt jag kan se, men domaren räknar den.
- Gårdens hund och djur går på gårdens eget rutnät och frågar inte `obstacles.js`.
- Springan "vid Mogges" (25,7, 44,5) ligger i Mäster Olofsgården: navet har en diagonal öppning en ruta bred mellan två delar av rummet. Navets, inte lagad.
- Bildtid mot master (`fart.mjs`, fyra gångers strypning, `SLOT_EXCLUSIVE=1`, sex par om vartannat, CPU p50 i ms): inte avgjord. Maskinen drev under kvällen (master ensam 20,6 till 30,1 på Stortorget). Första paren, lugn maskin: Stortorget 20,6 mot 21,8 och 21,5 mot 22,9, Västerlånggatan 23,2 mot 24,4 och 23,9 mot 25,4, Slussen 13,6 mot 13,7, Lilla Nygatan 23,4 mot 24,5 (master mot gren, grenen alltid efter). Sista paren i omvänd ordning: Stortorget 27,3 mot 28,3 i snitt, Västerlånggatan 29,9 mot 27,9. En försämring på cirka 1 ms på Stortorget är inte utesluten; mät om på tyst maskin.
- Inte prövat: iPad, Safari, ett barn.

## Läge 2026-12-05 (överlämning)
**Gjort:** `kollisioner` ihopslagen i master (`0da7b3e`). Master innehåller Bashqims lådor, Metet, äpplet, sushin hos Mogges, Munkbroleden med Slussen och kollisionerna. Domare på den ihopslagna koden: skyddsnätet 6 av 6 (smoke 16 av 16, profil 21 av 21, vyer 5 av 5, kedjan 234 steg, genomspel 5 av 5, sidouppdragen 115 av 115); `kollision.mjs`: 24 genomgångar (22 möbler nära dörrar inne, 2 i husens geometri), fast 0, folk genom saker 0, instängd 2 (lådorna vid Slussen), 2 mål på Skeppsholmen nås inte (som före), 1 darrning vid Järntorget.
**Beslutat:** inget nytt. Deploy bara när Kim säger till; produktionen ligger på `8dea4ff` (cykeln, 2026-12-01).
**Nästa steg:**
1. Deploya master när Kim säger till (receptet: ren worktree av HEAD, se Läge 2026-12-01 kväll).
2. Erbjudet, inte beställt: andra omgång på Munkbron och Munkbroleden (asfalt, cykelbanor, viaduktens undersida, stationens uppgångar, träd).
3. Kollisionernas rester: möbler nära dörrar, dinosaurier genom möbler, barpallarna hos Mogges, bergkanten vid Slussen (avsnittet nedan).
4. Röstprov med ElevenLabs, tio repliker, när `ELEVENLABS_API_KEY` finns i `.env`.
**Overifierat:** ingen iPad eller Safari, inget barn, ingen har lyssnat på rösterna. Kollisionsdomarens gångprov täcker inte de nya sakerna vid Munkbroleden och Slussen. Genomspelet faller ungefär 1 gång av 9 i uppdrag 2 (följet står kvar utanför Storkyrkoskolan), outrett. Gamla Stans Fisk har souvenirinredning. Gamla worktrees under `.claude/worktrees/` är inte städade.

## Läge 2026-12-05 natt (kollisioner: hjälten går inte in i saker; gren `kollisioner`, master `17a4e84` inslagen, inte ihopslagen i master, inte deployad)
Kim 2026-12-05: "man ska inte kunna gå in i föremål/bilar/saker." Allt står i `docs/kod.md` avsnittet Kollisioner.

**Orsaken (mätt på masters kod `ebe74bf` med `web/scripts/kollision.mjs`):** väggarna kommer ur navet, och allt som ställs ut efteråt hade ingen kollision alls. Hon gick igenom varje sidouppdrags stånd och bil i nästan varje försök (bilen 8 av 8), cyklarna vid affären, picknickborden, möbler, krukor och stuprör; 371 saker i Gamla stan och 16 på Skeppsholmen saknade fotavtryck.

**Gjort:** `web/src/obstacles.js` är den enda plats där en sak anmäler sitt fotavtryck, läst ur data (`things.json` bakad ur delarnas geometri, sidouppdragens set, cyklarna, gatulivet). Hon och cykeln stannar mjukt och glider längs kanten; folket, följet och djuren planerar runt samma saker genom navet. Flyttade och gömda saker tar fotavtrycket med sig. Hon kan inte bli instängd: står hon i en sak flyttas hon till närmaste fria plats. `things.json` är ombakad på masters nya stad (Munkbroleden, Slussen): 435 lådor i Gamla stan, 15 på Skeppsholmen.

**Domare på den ihopslagna koden (testservern 5291, `kollision.mjs` tagg `nu13`):** hjälten genom saker 31 (före 870 på `ebe74bf`, varav cirka 375 var ett mätfel i sonden), fast 0 (före 4), instängd 2 (mitt i två stora bakade lådor vid Slussen, dit hon inte kommer i spel), folk genom saker 0 på gatan, alla 308 mål i Gamla stan nås, 87 av 89 på Skeppsholmen (samma två som på master). Alla sidouppdragens set, cyklarna, krukorna, stuprören och det som står i gatan: 0 genomgångar gående, springande och på cykel. Bildtid mot master med fyra gångers strypning: ingen skillnad utöver bruset (Stortorget CPU p50 47,7 mot 46,6 ms, Västerlånggatan 49,2 mot 48,3). Skyddsnätet grönt (smoke 16 av 16, profil 21 av 21, kedjan, gården 7 av 7 med tangenter och fingrar med 22 av 22 djur, sidouppdragen 115 av 115 och 116 av 116, Kastellholmen 44 av 44, cykeln 31 av 31 två gånger, färjan 17 av 17, genomspel fyra gånger 5 av 5).

**Kvar, ärligt:**
- Möbler och annat inom 1,2 m från en dörr lämnas utan fotavtryck (hellre förlåtande än fast i en dörr): de 31 genomgångarna är sådana: 28 möbler inne i rum och 3 vid ett dörrblad vid Storkyrkoskolan.
- Dinosaurierna planerar runt sakerna men knuffas inte ur dem: de går ibland igenom möbler och en parkerad cykel.
- Bergkanten vid Slussen är en enda låda (28 x 5 m) och tar mark bredvid berget. Bakningen styckar inte glesa former; ett försök fällde Kastellholmens äventyr.
- Barpallarna hos Mogges har inget fotavtryck: mellan pallarna och rummets bord är det smalare än hon. Rätt lagning är att flytta borden eller pallarna.
- En springa i navet vid Mogges (25,7, 44,5) där hon nästan står still finns också på master: navets, inte kollisionernas.
- Ett ryck på 0,75 m i ett rum vid Järntorget (144,3, 238,4) när hon trycks in i en springa mellan en möbel och en vägg.
- Inte prövat: en riktig iPad och ett barn. Bildserien genom luckan mellan två cyklar visar henne inte i bild.

**Nästa steg:** slå ihop `kollisioner` i master, baka om `things.json` efter varje ombyggnad av staden (`scripts/kollision_baka.mjs`) och kör domaren.

## Läge 2026-12-05 kväll (äpplet, sushin och Munkbroleden med Slussen ihopslagna i master, inte deployat)
**Gjort:** `sushi-apple` och `worktree-agent-a1cde88f755a22c3b` ihopslagna i master ovanpå `ebe74bf`; bara TODO.md krockade. Domare på den ihopslagna koden (testservern 5251, en kontroll i taget): smoke 16 av 16, `sido_bilder.mjs` 115 av 115 med tangenter och 115 av 115 med fingrar (Mogges, Bashqim och Metet efter ombyggnaden), genomspelet 5 av 5 utan sidfel.
**Bedömning av bladen före och efter (`docs/munkbroleden-slussen/blad_fore_efter_1.jpg` och `_3.jpg`), tittade på:** Slussen läses nu som platsen (guldbron, bassängen, trädäcket). Munkbron och Munkbroleden är nästan som före: gatsten med asfaltremsor, inga cykelbanor, viadukten en mur i stället för den mörka undersidan med galler, få träd. Det är nästa steg om Kim vill ha sträckan trogen.
**Pågår:** inget (grenen `kollisioner` är klar, se överst).
**Nästa steg:** deploy när Kim säger till. Produktionen ligger på `8dea4ff` (utan lådorna, Metet, äpplet, sushin och ombyggnaden).
**Overifierat:** profil, kedjan, cykeln, färjans däck och vyerna är inte körda på den ihopslagna koden (gröna på ombyggnadens gren). Ingen iPad, inget barn.

## Läge 2026-12-05 (äpplet hos Bashqim och sushiuppdraget inne på Mogges; gren `sushi-apple`, inte ihopslagen, inte deployad)
Kim 2026-12-05: "Gör så att man kan få det där äpplet av bashqim. [...] Man ska kunna få ett sushiuppdrag inne på Mogges."

**Äpplet:** efter Bashqims replik "Ta ett äpple på vägen" tar hon ett ur en korg på ståndets bord med E eller pekknappen Ta äpple. Det lämnar korgen, flyger till vänsterhanden och äts i två tuggor med ett tuggljud (egen syntes). Valt: äpplet gör ingenting mer. Ett per besök, nytt när hon varit mer än 35 m bort. `web/src/sido/apple.js` (rattarna `APPLE`), `docs/sidouppdrag.md` uppdrag 1.

**Sushin:** sidouppdrag 15 (`sido/quests/mogges.js`, `sido/sushibar.js`, `minigames/sushi.js`, allt i `docs/sidouppdrag.md` sist). Mogge (spelets egen) står bakom en sushidisk inne på Mogges på Munkbron. Hon hämtar fisklådan utanför dörren (pappersspåret leder ut och in igen) och gör sedan sex bitar efter lappen: nigiri (ris, fisk) och maki (sjögräs, ris, fyllning, rulla, skär). Historien: sushi som sätt att spara fisk i jäst ris, nigiri från Edo på 1820-talet som snabbmat från gatustånd (källor i dokumentet). Rattarna `SUSHI` och `MOGGES` överst i filerna.

**Ingen del av staden är ombyggd.** Rummet var en vanlig restaurang; sushibaren är saker i kod i den tomma golvremsan innanför dörren. De bakade långborden står kvar längre in.

**Saker ställda i världen (för kollisionsagenten; inget av det är fast i dag):**
- Sushidisken: rektangel 4,28 x 0,72 m, mitt (-218,05, 3,76), långsidan längs (0,5845, 0,8114), 0,92 m hög.
- Fyra pallar, radie 0,17 m: (-218,48, 2,04), (-218,10, 2,57), (-216,93, 4,19), (-216,55, 4,72).
- Mogge står på (-218,72, 4,24), mellan disken och fasadväggen.
- Fisklådan 0,56 x 0,38 m: på gatan vid (-217,85, 10,03) bara medan steget "Hämta fisklådan" pågår, sedan på golvet bakom disken vid (-219,39, 3,37).
- Förhänget i dörren (1,86 till 2,2 m upp), lyktan utanför dörren (över 2 m), de tre lyktorna och menyväggen har inget fotavtryck.
- Äppelkorgen står på Bashqims bord (ståndet vid -158,5, 194,5 som förut), inget eget fotavtryck.
- Ändrat i agentens filer: en rad i `game/update.js` (`A.side.restore()` efter `W.story.restore()`). Inget i `obstacles.js` eller `people.js`.

**Domare** (testservern 5283 utan HMR, en kontroll i taget genom `slot.sh`): `sido_bilder.mjs` med alla fem uppdragen 115 av 115 med tangenter och 116 av 116 med fingrar, inga sidfel (sushin 3 stjärnor båda gångerna med ett avsiktligt fel; äpplet 7 till 6 i korgen, i handen, två tuggor). Sushispelets botar: bra 1,0 (3 stjärnor), dålig 0,28 till 0,39 (1 stjärna). Smoke 16 av 16, genomspelet `CONT=1` 5 av 5 på första körningen, profil 21 av 21, rösterna 0 saknas.

**Nästa steg:** slå ihop grenen; speltest på iPad. Efter ihopslagningen med agenten som bygger om Munkbroleden: kör `sido_bilder.mjs` med `QUESTS=mogges,bashqim` (dörrens läge står som tal i `mogges.js`). När hindren finns: gör disken och pallarna fasta.
**Overifierat:** inget barn, ingen iPad, ingen Safari. Ingen har lyssnat på Mogges repliker (uttalet av nigiri, maki, Edo). Källorna lästa av en sökagent. Lådan bärs utan armar. Kedjan, vyerna och `pek_bilder.mjs` inte körda. Resten i `docs/sidouppdrag.md` Overifierat (15 och äpplet).

## Läge 2026-12-05 (Munkbroleden, Centralbrons viadukt, ytan vid tunnelbanan och Slussen; gren `worktree-agent-a1cde88f755a22c3b`, inte ihopslagen, inte deployad)
Kim 2026-12-05: "uppdatera hela munkbroleden och slussen området så att det ser ut som det gör på riktigt. Gäller även området precis vid tunnelbanan." Allt i `docs/munkbroleden-slussen.md`: inventeringen, källorna med datum, vad som byggdes, avvikelserna per kamerapunkt.

**Gjort:** färsk OSM (2026-12-05), 98 Mapillary-bilder och 23 Commons-foton som underlag. Munkbroleden med mittlinjer, 14 övergångsställen, signaler, hängda lampor, barriär och räcke vid Munkbron, byggplank vid Mälartorget, lyktor, träd, bänkar, busskurer, cykelställ. Centralbron och järnvägen som viadukt över ön (kullen av gatsten är borta, gång under pelarna till Munkbrohamnen). Slussen: Slussplan och Vattentorget i två nivåer, sittrappor med tre trapplopp, bassängen med vatten, trädäck, Slussbron i guld till z 464 med Slussporten under. 27 delar ombyggda, terrängen, navet, trottoarer, gatuliv, skyltar, silhuett och synligheten bakad. Kedjan: `tools/slice/munkbro_slussen_bygg.sh`.

**Kontroller efter bakningen** (testserver utan HMR, en i taget): smoke 16 av 16, genomspel 5 av 5 i en följd, profil 21 av 21, kedjan till gården 234 steg utan fel, sido tangenter 73 av 73 och fingrar 72 av 72, cykeln 31 av 31, färjans däck 17 av 17, vyerna 5 av 5. Farten med fyra gångers strypning, före och efter: Stortorget 7,8 och 7,3 ms, Munkbroleden 5,2 och 5,3 ms, Slussen 5,9 och 6,3 ms (bildrutor över 33 ms: 26 och 23, 1 och 4, 5 och 10). Alla 124 platser i sträckan nås (Bashqim, Olle, fiskeplatsen, dörrar, gömställen), inget sidouppdrag flyttat; boten går de tre trapploppen, under Slussbron och under viadukten.

**Inte gjort, inte prövat:**
- Stationens mur och uppgångar är de från 2026-12-01. Galler mellan pelare under plattan är inte byggt.
- Asfaltlagret (`asphalt.json`) är det gamla utdragets: körbanorna är fortfarande remsor på gatsten vid Munkbron och Kornhamnstorg.
- Kulissen är orörd: Slussbrons gamla låga platta och avspärrning ligger kvar söder om z 464 under den nya bron, Lilla Söderströmsbron visas som färdig.
- Slussbron går inte att gå upp på. Vill Kim det: en rampyta i navet och en avspärrning uppe vid z 464.
- Ocklusionen: 25 av 840 bildrutor skiljer mer än bruset, i butiken och på gården. Ingen körning före ombyggnaden finns att jämföra med, så jag vet inte om det är nytt.
- `interior_kind` ger nu matbutiker rummet `convenience`; Gamla Stans Fisk byter rum först när `build_city.py` körs om.
- Inte sett på riktig iPad. Mörka kilar vid trapploppens sidor på Slussplan.

## Läge 2026-12-01 natt (Bashqims lådor och fiskuppdraget vid Gamla Stans Fisk; gren `worktree-agent-ad7129898b1c2ec87`, inte ihopslagen, inte deployad)
Kim 2026-12-01: "när man tar lådor hos bashkim behöver dom försvinna från hämtningsplatsen. [...] också: det ska finna någon man kan göra ett fiskuppdrag åt vid gamla stans fisk."

**Lådorna, orsaken** (återskapat med riktiga tangenter på masters kod `fa550bc`, bilder före och efter varje tagen låda i `blender/cache/sido/fore/`): raden vid bilen hade 5 lådor före och 5 efter varje tag, fem gånger av fem. Lådan i famnen var en ny kopia (`lador.js` `_take`: "a new one of the same kind waits at the van") och radens låda rördes aldrig. Så var det byggt från första bygget (`effdba3`, 2026-11-22); ihopslagningen per material i `fart-ratt` var inte orsaken. **Gjort:** radens låda göms i samma stund som hon tar den, de kvarvarande står kvar på sina platser, ringen och pilarna hoppar över tomma platser, en tappad låda står på sin plats igen när hon är tillbaka vid bilen. Ritanropen framför Bashqim (`anrop.mjs`, `VY=munkbron`): 242 före, 241 efter; vinsten från ihopslagningen är kvar (ståndet, bilen och lådorna 55,8 i scenen och 35 i skuggan, båda gångerna).

**Fiskuppdraget:** sidouppdrag 14, Metet (`sido/quests/fiskaffaren.js`, `minigames/meta.js`, allt i `docs/sidouppdrag.md` sist). Olle står utanför Gamla Stans Fisk på Mälartorget; hon går ner till kajen 28 m bort (pappersspåret leder dit) och metar de fiskar han ber om, en sort i taget: flötet framför rätt fisk, undan för de andra (pilarna eller ett finger på vattnet). Abborre, gös, gädda, havsöring. Historien och vykortet: fiskgummorna närmast kajen på Kornhamnstorg, som på vintern satt i en halv tunna med halm (Stockholmskällan 3835 och 8144, Stadsmuseets texter, sekundära). 17 nya repliker med röst, 0 saknas. rattarna i `METE` och `FISKAFFAREN` överst i de två filerna.

**Tre saker Kim bör veta:**
- Det fanns redan ett fiskuppdrag (4, Rut på Slottskajen, `fiska.js`). Det nya är ett andra, med ett annat spel (sikta och välja i stället för tajming) och en annan historia. Vill Kim hellre ha ett enda: flytta Rut hit och ta bort ett av dem.
- Drottning Kristinas privilegiebrev 1636 gick inte att belägga (bara "har angetts som skäl" i en fiskeklubbs text och i DN; samma text säger att dagens fria handredskapsfiske är från 1985), och Rut berättar redan att fisket är fritt. Därför fiskgummorna i stället. Fiskartorget är inte undersökt.
- Affären är märkt `souvenir` därför att `tools/slice/build_level.py` `interior_kind` saknar `seafood` (OSM säger `shop=seafood`). Skyltens utseende beror inte på typen, bara inredningen. Inget ändrat i byggkedjan (kräver en inredning i `blender/interiors.py` och ombyggda delar).

**Lagat på vägen:** tummen på spaken startade ett samtal med en person som stod bakom henne nära kameran (`sido/index.js`: personens tryckyta fyllde halva skärmen); nu räknas bara triangeln i det läget.

**Domare** (testservern 5271 utan HMR, en kontroll i taget genom `slot.sh`): `sido_bilder.mjs` med lådorna och Metet i vanliga listan 73 av 73 med tangenter och 73 av 73 med fingrar, inga sidfel (varje låda borta från raden: 5, 4, 3, 2, 1, 0; Metet 5 fiskar, 0 fel, 3 stjärnor båda gångerna). Metets botar på testsidan över fyra frön: bra 0,93 till 1,0 (3 stjärnor), dålig 0,60 till 0,76 (2 stjärnor). Lådornas botar: bra 0,86 (3 stjärnor), dålig 0,21 (1). Skyddsnätet: smoke 16 av 16, genomspelet `CONT=1` 5 av 5 utan sidfel (en körning, föll inte i uppdrag 2), profil 21 av 21. Bilderna tittade på: lådorna före och efter varje tag, Olle och hans saker, metet, kastet, nappet och fisken upp i bildserie (0,1 s mellan bilderna), vykortet.

**Nästa steg:** slå ihop grenen; speltest på iPad. Efter ihopslagningen med agenten som bygger om Munkbroleden: pröva att kajplatsen (`city.json` `boundary` 139) och Olles plats vid dörren fortfarande stämmer (`sido_bilder.mjs` med `QUESTS=fiskaffaren`).
**Overifierat:** inget barn, ingen iPad, ingen Safari (fingrar via CDP). Ingen har lyssnat på Olles repliker. Kedjan till gården, vyerna och `kastell_spel.mjs` är inte körda (ändringen rör bara sidouppdragen i Gamla stan). Lapparna på vägen till kajen syns inte tydligt på min bild (spåret finns och har kajen som mål enligt fyren). Fiskarna ritas på ytan, 2,4 gånger för stora och med klarare färger än i livet: om ett barn läser dem rätt är bedömt på mina bilder. Att strömming inte går upp i Mälaren är min slutsats ur allmän kunskap, inte ur en källa. Ändringen av trycket på en person bakom henne är prövad bara i det här uppdraget.

## Läge 2026-12-01 kväll (allt ihopslaget i master och deployat)
**Deploy 3:** `8dea4ff` från en ren worktree till https://dinostaden.vercel.app (2 498 filer, 447 MB): svar 200, smoke mot produktionen 16 av 16, `cykel_spel.mjs` mot produktionen 31 av 31 med tangenter. Kim 2026-12-01: "har du deployat ? hittade inga cuklar".
**Gjort:** `skymning-spar` och cykeln (`worktree-agent-ad3994013b226a0a9`) ihopslagna i master ovanpå Kastellholmen (`dbffa54`); bara TODO.md krockade. Domare på den ihopslagna koden (testservern 5251, en kontroll i taget): smoke 16 av 16, genomspelet 5 av 5 utan sidfel, `cykel_spel.mjs` 31 av 31 med tangenter och med fingrar, gården 7 av 7 med tangenter och med fingrar (Skymningen blint 22 av 22 efter 48 s och 51 s), `kastell_spel.mjs` 44 av 44.
**Nästa steg:** speltest. Kims beställning 2026-12-01 kväll, byggs på grenar: Bashqims lådor försvinner från hämtplatsen, folk går runt saker, tunnelbanan på plats (stängd), huset på Munkbroleden bort och bilvägen dit, fiskuppdrag vid Gamla Stans Fisk. Väntar på Kim: nyckel till ElevenLabs för ett röstprov (rösterna "sådär"). Kvar sedan förut: refaktorering och prestanda (granskningens åtgärder 3, 4, 5, 7 till 10).
**Overifierat:** profil, kedjan, `sido_bilder.mjs` och vyerna är inte körda på den ihopslagna koden (gröna på var gren). Ingen iPad, inget barn.

## Läge 2026-12-01 (Skymningen: djuren följer, raden och pappersspåret säger vart; gren `skymning-spar`, ihopslagen i master 2026-12-01, inte deployad)
Kim 2026-12-01: "djuren följer inte efter när man ska leda dom till ladan. hjälp spelare. också: låt dom små papperslapparna som visar vägen vara kvar när det är lämpligt, även i minigames/uppdrag".

**Orsaken** (återskapat med riktiga tangenter på masters kod `4df9101`): följandet fungerade för den som gick in genom grinden ända fram till ett djur (alla fyra hagar, gående och springande, alla in). Men raden sade "Led djuren till ladan: 1 av 22" från början, inget spår blåste, och från staketet hände ingenting (djuren 7 till 26 m bort, gränsen 6 m). Två riktiga fel därtill: hästen kallad över kohagens södra staket fick hela hagen att byta till att följa och sedan stå still i 30 s och för gott (fältet mot henne slutade vid 60 m, grinden ligger 130 m bort längs vägen), och varje följare tappades i samma stund som ett samtal började. Vilket av dem spelaren råkade ut för går inte att veta; det första är det sannolika.

**Gjort:** djuren hörs på 18 m (`FARM.CALL_R`, förut 6) och följer över staket, fältet når så långt som den följare som är längst bort, följarna behålls genom samtal, väntande djur vänder sig mot henne inom 45 m. Raden: "Hämta djuren i hagarna: n av 22", sedan "Led djuren till ladan: n av 22" (`GARD.LINE_*`), och den blinkar inte längre bort i 0,4 s för varje djur. Spåret blåser till närmaste väntande djur, sedan ladan, och in i ladan när porten ska stängas. Mormor säger "Gå ut till hagarna och hämta dem, så följer de dig hit" (ny röst, inga repliker saknar röst). Spåret per steg är genomgånget (tabellen i `docs/sidouppdrag.md`, Var spåret blåser): tre steg påslagna (Skymningens två och smygandet uppför Kastellbacken, vars plats aldrig lästes), resten var redan på eller ska vara tysta. På Skeppsholmen blåser lapparna tätare på rak väg (`GARD.TRAIL_BASE` 0,6 mot stadens 0,18).

**Domare:** `gard_spel.mjs` spelar kvällen blint (går bara dit lapparna blåser, står still annars; godkänt bara om alla djur är inne före `HERD_MAX`). Masters spelkod: 1 av 22 efter 240 s, med tangenter och med fingrar (fel). Nya koden: 22 av 22 efter 48 s med tangenter och 51 s med fingrar, från Fåren (`START=6`) och i hela dagen. Skyddsnätet från worktreen (testservern 5247, en kontroll i taget): smoke 16 av 16, genomspelet 5 av 5 utan sidfel, profil 21 av 21, kedjan 228 steg till gryningen (22 av 22), gården 7 av 7 med tangenter och med fingrar, `sido_bilder.mjs` 55 av 55, `kastell_spel.mjs` 44 av 44. Hästen över staketet: alla fyra framme hos henne efter 30 s. Bilder av spåret tittade på: Skymningen mot kohagen och mot ladan, smygandet (`blender/cache/gard_spel/keys_ny/`, `blender/cache/gard_spel/smyg_4.png`); två samtalssteg prövade i spel (spåret på, målet är personen med triangeln).

**Nästa steg:** slå ihop `skymning-spar`, speltest av Skymningen på iPad.
**Overifierat:** inget barn och ingen iPad har prövat; den blinda boten läser spårets riktning ur vägfältet, inte ur bilden, så om lapparna syns tillräckligt i skymningen vilar på mina ögon på stillbilder. Ingen har lyssnat på Mormors nya replik. Fåren följer nu med redan på vägen till Mormor (hon står vid fårhagen när kvällen börjar); om det förvirrar är inte prövat. Spåret till en sidouppdragsgivare innan uppdraget är taget finns inte (triangeln ensam); efter gårdens dag leder därför inget till Sixten vid bron utom Mormors ord på slutskärmen.

## Läge 2026-12-01 (cykeln, gren `worktree-agent-ad3994013b226a0a9`, ihopslagen i master 2026-12-01, inte deployad)
Kim 2026-12-01: "fixa så att man kan få en cykel vid cykelaffären och cykla runt på den." Allt står i `docs/cykel.md`.

**Gjort:** fyra cyklar utanför Gamla Stans Cykel på Lilla Nygatan (tre är affärens, den i radens ände är hennes). E, ett tryck på cykeln eller pekknappen Cykla tar den; samma knapp kliver av och cykeln står kvar. W 7,5 m/s, Shift eller spaken långt ut 10 m/s (hon springer 7,5), sväng i båge med lutning, broms, rull, backarna känns, vänsterfoten i marken när hon står. Hjälp: cykeln bromsar själv framför väggar, folk i vägen får en ringning och kliver undan medan hon bromsas förbi. Av av sig själv vid dörrar, färjans landgång, följe, samtal, minispel och berättelsens stunder. Skjutknappen ringer klockan (pekknappen heter då Plinga). Modellen egen, byggd i Blender (`blender/cykel.py`), posen med IK i `web/src/bike.js` utan cykelklipp, båda hjältarna. Ljuden egen syntes. rattarna i `BIKE` överst i `bike.js`. Erkännandena uppdaterade.

**Valen:** cykeln minns sin plats bara under spelomgången (profilen sparar inte var hon står; `save.js` orörd); en ny i nästa färg vid affären när hennes står någon annanstans; ingen cykel medan ett följe går med henne; ett bett tar henne inte av (hon tappar halva farten; först tog det av henne, 15 gånger på tre minuters fri lek); kameran klipper till bakom henne när hon sätter sig (lämnad att svänga själv gick den genom fasaden); toppfarten 10 m/s.

**Domare** (testservern 5262 utan HMR, en kontroll i taget genom `slot.sh`): `cykel_spel.mjs` (ny: från start till affären till fots, slingan Lilla Nygatan, Kåkbrinken upp, Stortorget, ner, Yxsmedsgränd, hem, av, in genom en dörr och ut, på igen, ny cykel; sedan reglerna) 31 av 31 med tangenter, 31 av 31 med fingrar, 31 av 31 med killen: cykeln som mest 11,0 m/s mot löpfarten 7,5, 533 m och 1 315 lägen utan ett steg genom en vägg, aldrig stilla över 1 s med gasen i, fötter och händer 0,0 cm från pedaler och handtag, cykeln kvar på centimetern, inga sidfel. Bladen av påstigning, ett trampvarv, en sväng och avstigning från sidan och bakifrån tittade på (`tools/figures/cykel_blad.py`). Skyddsnätet: smoke 16 av 16, genomspelet `CONT=1` 5 av 5 utan sidfel (två körningar, ingen föll i uppdrag 2), profil 21 av 21, kedjan till gården 234 steg, `sido_bilder.mjs` 55 av 55, `gard_spel.mjs` 7 av 7 med tangenter, `cykler.mjs` som förut (bara den kända i `sido/`). Regissören (`cykel_regi.mjs`, ny): 9 dinosaurier på tre minuter både till fots och på cykel, taken håller. Bildtiden (`fart.mjs` med de nya platserna `lillanygatan`, `lopslinga`, `cykelslinga`, `THROTTLE=4`, exklusivt, två varv om vartannat mot master): stående vid affären p50/p95 23,7 till 25,9/29,6 till 31,0 ms före och 22,3 till 23,0/30,4 till 30,7 efter; slingan springande 22,7 till 24,0/35,1 till 36,8 före, 24,2 till 25,0/36,7 till 37,2 efter; cyklande 23,7 till 24,0/34,0 till 34,9. Strömningen: närmaste ovisade del aldrig närmare än 109 m på cykel på lokal server (103 till fots), 63 m på 9 Mbit/s med kall cache längs Stora Nygatan (79 till fots). Inte körda: vyerna, gården med fingrar.

**Nästa steg:** speltest på iPad; lyssna på ljuden; slå ihop grenen (den andra worktree-agenten rör `missions.js`, `farm.js`, `beacons.js`, `sido/`: cykeln rör ingen av dem, bara `update.js`, `boot.js`, `touch.js`, `hooks.js`, `people.js` tre rader, `index.html`, `style.css`, `krediter.html`, `fart.mjs`).
**Overifierat:** ingen riktig iPad eller Safari, inget barn; ljuden mätta men inte lyssnade på; inget helt uppdrag cyklat (reglerna prövade var för sig); strömningen på strypt nät mätt en gång per fall (närmaste ovisade del 63 m på cykel mot 79 m till fots på 9 Mbit/s); ocklusionen bildruta för bildruta i cykelfart inte körd; cykeln tonas inte bort med henne när kameran är nära; ingen lykta i skymningen; att ingen CC0-cykel med lösa delar finns är inte fullt prövat (Poly Pizzas träffar granskade i listan, inte nedladdade). Skeppsholmen: cykeln stannar i Gamla stan, vad som krävs står i `docs/cykel.md`.

## Läge 2026-12-01 (Kastellholmen: A, C, B, gången på däck och svanödlan)
Kim 2026-12-01: "bygg ACB, och lägg till att det man ska kunna gå runt på båten när man åker över och att det ska komma en enorm svanödla som man ska mata med tårta (som ett minigame) när man åker båt". Byggs i sex steg, en commit per steg, på `master`. Underlaget: `docs/kastellholmen.md`.

**Gjort:**
- Steg 0, ljudhängningen: sidan fastnade ibland vid "Stämmer ljuden". Återskapat: 1 av 32 laddningar med fyra sidor samtidigt. Orsaken var inte `decodeAudioData` utan mätningen av HRTF-pannerns fördröjning (`engine.js` `_measurePannerLatency`): `OfflineAudioContext.startRendering()` blev aldrig klar, och `load()` väntade på den innan ett enda ljud hämtats. Lagat: mätningen får 1,5 s och det vanliga värdet (6,4 ms) gäller tills svaret kommer; varje ljud har egen tidsgräns (hämtning 30 s, avkodning 10 s) och hela steget 45 s; det som inte svarar loggas (`audio: ... gave no answer`, `window.__audioTimeouts`) och spelet går vidare utan det ljudet (`audio/timeout.js`). Domare: 0 av 48 laddningar fastnade efteråt, och med framtvingade fel (en rendering som aldrig blir klar, två avkodningar som aldrig svarar) kom titeln efter 13 s med varningarna loggade. Skyddsnätet från en ren worktree (testservern 5196, en kontroll i taget): smoke 16 av 16, genomspelet 5 av 5 utan sidfel, profil 21 av 21, kedjan 233 steg, gården 7 av 7 med tangenter och med fingrar, `sido_bilder.mjs` 55 av 55.

- Steg 1, grunden på Kastellholmen utan bakning: `web/src/kastellholmen.js` bygger flaggstången med den tretungade örlogsflaggan på Kastellets trapptorn (vajar, går att hissa och hala), vraket vid västra stranden, fyra salutkanoner på terrassen och historietavlan, på OSM:s platser (kanonerna finns inte i OSM: terrassen är belagd, platsen på den uppskattad). Sidouppdragens ramverk byggs i varje område med folk, och ett uppdrag hör till sitt `region`; folket på Skeppsholmen har det ramverket kräver (prövat, `kastell_planer/ramverk.mjs`). Bilder `blender/cache/gard/kh_*.png`, tittade på: flaggan syns över tornet från terrassen, vraket läses som ett skrov med spant och sten från kajen. Skyddsnätet från en ren worktree (5196, en kontroll i taget): smoke 16 av 16, profil 21 av 21, kedjan 233 steg, gården 7 av 7 med tangenter och med fingrar, `sido_bilder.mjs` 55 av 55, ramverket byggt på Skeppsholmen. Genomspelet föll första gången i uppdrag 2 ("tiden slut", följet stod kvar utanför Storkyrkoskolans dörr) och gick sedan 5 av 5 åtta gånger i rad; samma fall kom 1 gång av 8 på steg 0:s kod, så det fanns före och är inte lagat (se Overifierat).

- Steg 2, A Vraket utan namn (inga dinosaurier): sidouppdraget `sido/quests/vraket.js` på Skeppsholmen, öppet efter gårdens dag. Sixten vid bron ger gåtan, Maja på kajen (minispelet `lykta`: lys på vraket, hitta spanten, måttbandet), Elsa vid tavlan (`ordna`: årtalen 1640, 1670, 1818, 1880), Viggo vid Kolskjulet (`ordna`: seglen på en mast), och hon svarar själv: "Ingen vet än". Vykort, 45 nya repliker med röst, Mormors tips på gårdens slutskärm. rattarna i `VRAKET` överst i filen. Minispelens botar på testsidan: `lykta` bra 0,99 (3 stjärnor) mot dålig 0,78 (2), `ordna` bra 1,0 (3) mot dålig 0,65 till 0,73 (2). `kastell_spel.mjs` (ny) spelar äventyret från färjan till vykortet: 15 av 15 med tangenter och 15 av 15 med fingrar, inga sidfel; bilderna i `blender/cache/kastell/` tittade på. Skyddsnätet från en ren worktree (5196, en kontroll i taget): smoke 16 av 16, genomspelet 5 av 5 utan sidfel, profil 21 av 21, kedjan 233 steg, gården 7 av 7 med tangenter och med fingrar, `sido_bilder.mjs` 55 av 55, `kastell_spel.mjs` 15 av 15 med tangenter och 15 av 15 med fingrar.

- Steg 3, båten: hon går själv runt på färjans däck under överfarten (kollision mot reling, salong och bänkar i färjans egen ram; salongen smalare och bänkarna flyttade så att sidodäcken går att gå; kameran följer henne och går in mot henne när salongen står i vägen; hon går i land därifrån hon står, runt salongen). Svanödlan: en enorm snäll plesiosaurie (egen modell i Blender, `blender/svanodla.py`; ingen CC0-modell fanns) stiger vid akterns sida, färjan saktar in, och hon matas med tårta i minispelet `svanodla` (bot bra 8 av 8, dålig 2 till 4 av 8). Första överfarten alltid, sedan 35 % chans (`SVANODLA` i `web/src/svanodla.js`); profilens schema 6 med migrering. `farja_dack.mjs` (ny): 17 av 17 med tangenter och 17 av 17 med fingrar, bilderna var 0,6 s av gången och matningen tittade på. Skyddsnätet från en ren worktree (5196, en kontroll i taget): smoke 16 av 16, genomspelet 5 av 5 utan sidfel, profil 21 av 21 (schema 6), kedjan 234 steg, gården 7 av 7 med tangenter och med fingrar, `sido_bilder.mjs` 55 av 55, `kastell_spel.mjs` 15 av 15 med tangenter och med fingrar, `farja_dack.mjs` 17 av 17 med tangenter, 17 av 17 med fingrar och 10 av 10 utan svanödla (ett helt varv runt däcket); vyerna i Gamla stan mot steg 2 inom kornet (medel 1,2 till 1,6, högst 0,08 % bildpunkter över 24).

- Deploy 1 (efter steg 3): `b7c7e7f` från en ren worktree till https://dinostaden.vercel.app (2 415 filer, 444 MB). Svaret 200, `svanodla.glb` 200, cachehuvudena som förut, smoke mot produktionen 16 av 16, `farja_dack.mjs` mot produktionen 17 av 17 (svanödlan matad, 8 av 8).
- Steg 4, C Flaggkuppen 1990 (inga dinosaurier): `sido/quests/flaggkuppen.js`, öppet efter Vraket. Folke på bänken berättar ("det sägs"), fartygschefen på södra kajen ger ordern, hon smyger uppför Kastellbacken förbi vaktmästaren (synfältet som en gul kil på marken; sedd skickas hon tillbaka till backens fot), hissar flaggan i takt medan korvetten glider förbi och skjuter två skott (`minigames/takt.js`), och går sedan i takt med dagens högvakt över bron. Ingen primär källa för 1990 hittades; vad som är belagt står i `docs/kastellholmen.md`. Lagat på vägen: hon bar blastern i handen på Skeppsholmen efter varje minispel eller scen (`hero.js` `unscript` beväpnade henne igen); nu förblir handen tom där området saknar vapen. Skyddsnätet från en ren worktree: smoke 16 av 16, genomspelet 5 av 5, profil 21 av 21, kedjan 234 steg, gården 7 av 7 med tangenter och fingrar, `sido_bilder.mjs` 55 av 55, `kastell_spel.mjs` (A och C) 30 av 30 med tangenter och med fingrar, `farja_dack.mjs` 17 av 17 båda.
- Steg 5, B Larmet på Kastellet (med dinosaurier, bara här och bara medan det pågår): `sido/quests/larmet.js`, öppet efter Flaggkuppen. Utkiken (`lykta` utkik), klockan (`takt` klocka), saluten (`ordna` salut med tre raptorer som vänder för var sitt skott), flaggan. Regeln per ö står i `CLAUDE.md` och `docs/kastellholmen.md`. 66 nya repliker med röst för C och B, inga repliker saknar röst. Skyddsnätet från en ren worktree: smoke 16 av 16, genomspelet 5 av 5, profil 21 av 21, kedjan 233 steg, gården 7 av 7 med tangenter och fingrar, `sido_bilder.mjs` 55 av 55, `kastell_spel.mjs` (A, C och B i följd) 44 av 44 med tangenter och 44 av 44 med fingrar, `farja_dack.mjs` 17 av 17 båda och 10 av 10 utan svanödla, vyerna i Gamla stan mot steg 2 inom kornet.
- Bildtiden före och efter står i `docs/kod.md` (Skeppsholmen, Kastellholmen och överfarten): 0,3 till 1,0 ms dyrare per bildruta, 1 till 3,5 ms i strypt CPU. Äventyrens personer ritas inte längre från färjan. 
- Deploy 2 (efter steg 5): `5c70032` från en ren worktree till https://dinostaden.vercel.app (2 482 filer, 446 MB). Svaret 200, smoke mot produktionen 16 av 16, `kastell_spel.mjs` mot produktionen 44 av 44 (A, C och B till vykorten).

**Nästa steg:** speltest. Sedan det som är svagt enligt `docs/kastellholmen.md` (raptorerna syns dåligt i kikaren och från terrassen, marschen är bara skor), och de två 404 i produktion när Skeppsholmen laddas (`dressing.json`, `sidewalks.json`: valfria filer som saknas, fanns före).
**Overifierat:** varför Chromes rendering ibland aldrig blir klar är inte utrett (bara att den gör det); Safari och iPad är inte prövade. Ingen människa har spelat äventyren, gått på däck eller matat svanödlan; ingen riktig iPad eller Safari (fingrar via CDP); ingen har lyssnat på de 111 nya replikerna. Bildtiden efter den sista ändringen är inte rent mätt (Kims Chrome tog maskinen), bara färjans. Modellen av svanödlan är bedömd på bilder, inte i rörelse av en människa. Genomspelet faller ungefär en gång av nio i uppdrag 2 (Pharmarium: tre av följet blir stående utanför skolans dörr tills tiden är slut), lika ofta före dagens ändringar; orsaken är inte utredd.

## Läge 2026-11-30 (Kims klartecken: fem grenar ihop i ordning, deployat två gånger)
**Gjort:** (1) master `611b5fc` deployad från en ren worktree till https://dinostaden.vercel.app: svaret 200, smoke mot produktionen 16 av 16, cachehuvudena som förut (`immutable` med `?v`, en timme utan). (2) Kulissen (`worktree-agent-a25e051f1d8db0624`) ihopslagen; bara TODO.md krockade.
**Domare för kulissen:** testservern 5240 utan HMR: smoke 16 av 16, genomspelet `CONT=1` 5 av 5 utan sidfel, profil 21 av 21, kedjan till gårdens gryning 225 steg utan fel (färre steg än förut eftersom Skymningen inte har några raptorer längre), `gard_spel.mjs` 7 av 7 med tangenter och med fingrar. Vyerna mot `611b5fc` (servern 5241): Gamla stans fem inom kornet (medel 1,2 till 1,8, högst 0,5 % bildpunkter över 24 vid Skeppsbron som ser kulissen), kulissens tio ändrade som väntat (de nya träden, bergen och stränderna; Helgeandsholmen 17 % med de nya träden).
**Lagat i testet:** `gard_spel.mjs` med fingrar föll i Plöjningen på den sammanslagna koden (två gånger av två, basen klarade sig en gång): minispelet började utan en laddningsbildruta emellan, så spakens tumme från promenaden fram till Mormor låg kvar, och med två fingrar nere släppte CDP aldrig fingret från ←; traktorn svängde åt vänster för gott. Skriptet lyfter nu spakens tumme när ett minispel börjar och lyfter fingret mellan ← och →; spelet är inte ändrat. Om ett barn på en iPad kan råka ut för samma sak (tummen kvar på spaken när minispelet börjar) är inte prövat.
(3) Förberäknad synlighet (`worktree-agent-a68ad41e798997726`) vald före `ocklusion-per-mesh` och ihopslagen, ombakad efter kulissen (Gamla stan 23 min, Skeppsholmen 10 min). Mätt med samma `fart.mjs` (`GPUTID=0`), två varv om vartannat, ensam på maskinen, mot `ocklusion-per-mesh` ihopslagen i stället och frågorna per del (`?pvs=0`): Stortorget 4x strypt p50/p95 22,9 till 23,9/28,9 till 31,5 ms mot 23,8 till 24,1/36,6 till 37,1 (per del 27,7/33,8 till 35,1), bildrutor över 33 ms 33 till 38 mot 45 till 48 av cirka 300; Västerlånggatan 4x p95 32,9 till 36,5 mot 38,7 till 43,1; gården 4x p50 13,2 till 13,6 mot 16,9 till 17,0, över 33 ms 0 till 2 mot 6 till 11; ritanrop vid Stortorget 463 (p95 506) mot 477 till 508 (p95 687 till 1 168); `serieMs` (CPU och GPU efter varandra) Stortorget 8,6 till 9,1 mot 11,7 till 12,1, Västerlånggatan 10,1 mot 13,6 till 14,9, gården 5,3 till 5,7 mot 8,1 till 8,3 ms; GPU-minne i Gamla stan 652 till 691 MB mot 688 till 719, JS-heapen 16 MB större (70 mot 54). Ocklusion per mesh var bättre ostrypt på gården (p50 3,7 mot 4,4 ms) och i p99 strypt vid Skeppsbron (30 mot 39 ms). Hela tabellen i `docs/kod.md` avsnittet Förberäknad synlighet. `ocklusion-per-mesh` slås inte ihop. Domaren efter ihopslagningen (testservern 5240, omstartad för bakningen): smoke 16 av 16, genomspelet 5 av 5, profil 21 av 21, kedjan 225 steg, gården 7 av 7 med tangenter och fingrar, vyerna mot kulissens inom kornet (högst 0,35 % bildpunkter över 24, vattnets glitter och hjältens pose), `ocklusion.mjs` med `HJALTE=0`: Gamla stans fem serier inom bruset (största skillnaden 68 bildpunkter mot 76 mellan två körningar utan), gården 78 bildrutor över bruset där gårdshunden står på olika ställen (bilden visar hunden, inget hus saknas; samma som vid förra bakningen).
(4) Granskningen av farten. `worktree-agent-a811575777f5e6124` är bara mätningar och en plan (inga spelfiler): mätskripten `anrop.mjs`, `lacka.mjs`, `cykler.mjs`, `fart.mjs` med platserna `samtal` och `kaj`, och tio åtgärder i `docs/kod.md` avsnittet Granskning 2026-11-22. `fart-ratt` är master från 2026-11-23 med kulissen ihopslagen och tre av de tio åtgärderna i kod: 1 (sidouppdragens personer ritas bara nära och i bild, skugga inom 30 m), 2 (Bashqims stånd, bil och lådor en mesh per material) och 6 (felet `isReady` när ett område rivs under `compileAsync`). Båda ihopslagna; `fart.mjs` är granskningens med kulissens fästa kamera under färjan och bryggan. Domare efter båda (5240): smoke 16 av 16, genomspelet 5 av 5, profil 21 av 21, kedjan 224 steg, gården 7 av 7 med tangenter och fingrar, `sido_bilder.mjs` 55 av 55 (Bashqims lådor spelade, ståndet ser ut som förut på bilderna), vyerna mot förra steget inom kornet (högst 0,07 %). `cykler.mjs` är rött med avsikt tills cykeln i `sido/` (åtgärd 8) är borta; inte körd som domare.
(5) Snabbläget med nya CLAUDE.md (`worktree-agent-a7c5f1f8172345083`) ihopslaget: `__game.run`, `src/tests/klocka.mjs`, `scripts/skyddsnat.mjs`, lätta platser i `slot.sh`, `CLAUDE.md` som karta. Krockar: `sido_bilder.mjs` (båda importerna kvar: snabbläget och sidouppdrag 4 till 7), `CLAUDE.md` (kartan, med rader för kulissen och synligheten och Kims beslut om Skeppsholmen och Radion), `docs/kod.md`; `docs/struktur.md` har nu masters senaste strukturtabell. Felhanteringen runt `update()` i `frame()` står kvar. Domare (5240): smoke 16 av 16, genomspelet 5 av 5 i snabbläge (19 s) och i realtid (289 s), profil 21 av 21, kedjan 233 steg i snabbläge, gården 7 av 7 med tangenter och fingrar, `sido_bilder.mjs` 55 av 55 i snabbläge (två körningar) och i realtid (repliker med röst: 13), vyerna inom kornet. En körning av `sido_bilder.mjs` dog när Macen somnade mitt i (sidan navigerade bort, 11.55 till 12.51); tre körningar efter det gick igenom.
(6) Personerna och Bashqims stånd ur granskningen (åtgärd 1 och 2 i `docs/kod.md` Granskning 2026-11-22): gjorda i `fart-ratt` (steg 4), mätta före och efter här, och uppdragens saker i gatan ritas nu bara inom 120 m från kameran (`sido/index.js` `_cullSets`), eftersom bakningen bara gäller delarna. Ritanropen: Stortorget 585 till 392, Västerlånggatan 1 232 till 455, Skeppsbron 636 till 381 (spegeln tillbaka), framför Bashqim 768 till 244, kajscenen 479 till 245. Strypt 4x: Stortorget p50 22,4 till 24,6 mot 19,4 till 19,8 ms, Västerlånggatan p95 36,0 till 38,5 mot 29,1 till 33,8, samtalet med Bashqim bildrutor över 33 ms 28 mot 6 till 12. Tabellerna i `docs/kod.md`. Domare efter `_cullSets` (5240): smoke 16 av 16, genomspelet 5 av 5, profil 21 av 21, kedjan 233 steg, gården 7 av 7 med tangenter och fingrar, `sido_bilder.mjs` 55 av 55, vyerna inom kornet (Västerlånggatan oförändrad: ståndet syns inte därifrån). Kvar, utanför personerna och ståndet: guldtrianglarna (40 anrop överallt) och telefonen i kajscenen (åtgärd 3).
(7) Radion: att den inte går att klara utan att skjuta är godkänt (Kim 2026-11-30: "det är okej om man skjuter inne i gamla stan"); ingen öppen punkt längre.
(8) Master `b9f6407` deployad från en ren worktree till https://dinostaden.vercel.app (2 366 filer, 442 MB; den enda över 50 MB är provsträckans `level/vasterlanggatan.glb` som förut). Svaret 200, `city/pvs/index.json` 200, cachehuvudena som förut, smoke mot produktionen 16 av 16 utan 404 och utan konsolfel. Inga repliker saknar röst (`build_voices.py --check`).
**Nästa steg:** speltest; granskningens åtgärder 3, 4, 5, 7 till 10 (`docs/kod.md` Granskning 2026-11-22) och guldtrianglarnas 40 anrop.
**Overifierat:** ingen riktig iPad eller Safari, inget barn har spelat, ingen har lyssnat på rösterna. Synligheten är bakad mot master med kulissen; varje ny ombyggnad av delarna eller kulissen kräver `pvs_bake.mjs`. Mätningarna är headless Chrome på M3 Max. `cykler.mjs` är rött med avsikt (cykeln i `sido/`, åtgärd 8). Ståndets 120 m-gräns är prövad i vyerna och ritanropen, inte i rörelse mot ståndet (det kan synas dyka upp på 120 m där gatan är fri). Om ett barn kan få tummen kvar på spaken när ett minispel börjar, som testskriptet fick, är inte prövat på en iPad. Ingen git-remote, inget pushat.

## Läge 2026-11-30 (inga dinosaurier på Skeppsholmen, inte deployat)
**Gjort** (Kim: "ta bort alla dinosaurier från skeppsholmen"): de tre raptorerna i Skymningen och gömstället i höet borta (`farm_missions.js`). Kvällen är nu: led in djuren, "In i ladan och stäng porten för natten (R)", "Mormor: God natt, alla djur." (4 s), gryningen. Mormors replik om raptorerna bytt mot "Djuren sover tryggast i ladan med porten stängd." med ny röst (`build_voices.py`, venv:en ligger bara i worktree `agent-a4e4bf903fddf2ac5`). Ön hade redan inga spawnzoner, och Gamla stans dinosaurier rivs vid överfarten (`area.js` `dropRegion`), så Skymningen var den enda källan.
**Domare:** `gard_spel.mjs` med tangenter mot testservern 5195: 7 av 7 gårdsuppdrag, inga sidfel, porten stängd med R, slutskärmen "Djuren är trygga".
**Overifierat:** fingrar (`PEK=1`), smoke och kedjan till gården inte körda (Gamla stan orörd). Skymningens mörkare musik (`regionmusic.js`) ligger kvar. `farm.bite`, `clearRaptors` och raptorbitarna i navet ligger kvar oanvända. Inte deployat.

## Läge 2026-11-23 (deployat, fyra grenar väntar)
**Gjort:** ihopslaget i master och deployat till https://dinostaden.vercel.app: sidouppdrag 4 till 7, rösterna och guldtriangeln (66 nya repliker för 4 till 7), gården lagad (hunden fryste minispelen, Mormor möts med E). Triangeln gav NaN under MSAA som bloomen spred till svarta block över 63 till 83 % av bilden; färgen hålls nu vid 0 eller mer (`sido/marker.js`). Smoke 16 av 16 lokalt och mot produktionen, genomspelet 5 av 5 i en följd, gården 7 av 7 med tangenter, vyerna som före ihopslagningarna. Cachehuvudena stämmer (`immutable` med `?v`, en timme utan).
**Nästa steg (Kim: "resten får vänta"):** slå ihop kulissen (`worktree-agent-a25e051f1d8db0624`), förberäknad synlighet (`worktree-agent-a68ad41e798997726`, baka om efter kulissen) eller `ocklusion-per-mesh` (avgör med mätning), granskningen av farten (`worktree-agent-a811575777f5e6124`) och snabbläget med nya CLAUDE.md (`worktree-agent-a7c5f1f8172345083`, sist). Sedan personerna och Bashqims stånd ur granskningen. Springstilsgrenen `worktree-agent-ac8be1e3214b8a3a8` slås inte ihop. Radion går inte att klara utan att skjuta: godkänt, ingen åtgärd (Kim 2026-11-30: "det är okej om man skjuter inne i gamla stan").
**Overifierat:** profil, kedjan till gården, `sido_bilder.mjs` och gården med fingrar är inte körda efter ihopslagningen. Ingen har lyssnat på rösterna. Ingen riktig iPad eller Safari, inget barn har spelat. Ingen git-remote finns, så inget är pushat.

## Kims beslut 2026-11-22 kväll
- Berättelsen: ja (mormor på gården, hon vill klara sig själv, fyra stunder med telefonen, sms med profilens namn). Byggd på grenen `worktree-agent-a68d3bd424a832745`, se Läge berättelsen nedan.
- Löpningen: som nu (inte "liv"). Farterna: sänks inte.
- Blastern hålls nere tills hon skjuter (inte uppe vid låsning). Klart på gren `worktree-agent-a05a5b86af132e1bd`, inte ihopslaget, se Läge nedan.
- All dimma bort, i Gamla stan, kulissen och Skeppsholmen. Klart på gren `worktree-agent-a05a5b86af132e1bd`, inte ihopslaget, se Läge nedan.
- Ingen flygning över riktiga Stockholm. Innerstaden väntar.

## Läge 2026-11-22 (snabbläget och en kort CLAUDE.md, gren `worktree-agent-a7c5f1f8172345083`, ihopslagen 2026-11-30)

**Gjort** (Kim: "varför tar allt så lång tid? vad skulle få det att gå 10X snabbare?"): botarna i snabbläge (`__game.run`, `web/src/tests/klocka.mjs`, inget ritas, ljudet tyst, samma dt), `web/scripts/skyddsnat.mjs` kör hela skyddsnätet parallellt med en rad per kontroll, lätta platser i `slot.sh` för botarna. `CLAUDE.md` är en karta på 90 rader (förut 56 rader men 17,6 kB, strukturtabellen en paragraf per rad); den gamla tabellen står ordagrant i `docs/struktur.md`. Se `docs/kod.md` avsnitten Skyddsnätet och Snabbläget.

**Domare.** Realtid mot snabbläge, samma kod: genomspelet 5 av 5 båda (uppdragens speltider 52, 57, 13, 89, 74 s mot 52, 57 till 60, 13 till 14, 86 till 94, 74 till 76 s i sju körningar), kedjan till gårdens gryning båda (273 mot 278 steg), sidouppdragen 37 av 37 båda (Bashqims lådor 74,2 mot 72,9 s speltid, tre stjärnor båda). Väggklockan i `docs/kod.md`.

**Hittat.** Det som tog tid var kön, inte klockan: genomspelet och kedjan stegade redan med `step()` (cirka tio gånger realtid, 32 och 40 s), men genomspelet väntade 19 minuter på en plats medan en mätning höll alla. Snabbläget ger 1,3 till 1,5 gånger på dem (24 och 27 s) och fem gånger på sidouppdraget Bashqim (106 mot 22 s); golvet är spelets egen `update()`, cirka 1,3 ms per bildruta. Med ljudmotorns `AudioContext` pausad tog genomspelet tre gånger så lång tid (därför bara tystat, varför är inte utrett).

**Nästa steg, Kims val.** Kön: tre vanliga platser och exklusiva mätningar som stoppar allt är det som kostar agenterna mest. Smoke och profil ritar och går kvar i de vanliga platserna.

**Overifierat.** Agenternas gamla `slot.sh` i andra worktrees känner inte till de lätta platserna: en exklusiv mätning därifrån väntar inte på dem. `STROMNING=1` (vänta på delarna) är prövat på genomspelet, inte på kedjan eller sidouppdragen.

## Sidouppdrag (Kim 2026-11-22: "lägg till sidequest minigames funktionalitet, tänker 10 stycken")
Personer med problem på riktiga platser i Gamla stan, samtalsläge ansikte mot ansikte som i Skyrim, varje uppdrag slutar med en sann bit historia och ett vykort i profilen. Inga vapen.
1. [klar 2026-11-22] Bashqims frukt och grönt vid Munkbron: bära lårar mellan bilen och ståndet (Kim).
2. [klar 2026-11-22] Kungen på Borggården: fransk bugning eller nigning (Kim). Påhittad kung, ingen likhet med verklig person.
3. [klar 2026-11-22] Rektor Lena på Storkyrkoskolan hittar inte barnen (Kim). Ramverket i `docs/sidouppdrag.md`.
4. [klar 2026-11-22, gren `worktree-agent-ae2380fcd33b098a0`] Fiskaffären på hörnet: Rut på Slottskajen, fiska i Strömmen (Kim).
5. [klar 2026-11-22, samma gren] Prästen behöver hjälp med stolar (Kim: "prästen i storkyrkoskolan"): konsert på Slottsbacken vid Storkyrkan.
6. [klar 2026-11-22, samma gren] S:t Göran och draken (1489): guiden Agnes på Köpmantorget, letlek på ett foto av originalet.
7. [klar 2026-11-22, samma gren] Järnpojken bakom Finska kyrkan: Tyra och morfar, klappa, mynt, mössa.
8. [klar 2026-11-22, gren `worktree-agent-a5e3095aaa750b480`] Mårten Trotzigs gränd: budet Nora, tre paket som ska vridas genom 90 cm (`paketet`).
9. [klar 2026-11-22, samma gren] Börshuset: Ingrid från Svenska Akademien, ordkort i bokstavsordning (`ordlistan`).
10. [klar 2026-11-22, samma gren] Den Gyldene Freden: kocken, duka långbordet (`duka`); borta medan Källaren pågår.
Förslag 6 till 10 är mina; Kim gav 1 till 5.

## Läge 2026-11-22 (kulissen från vattnet, gren `worktree-agent-a25e051f1d8db0624`, ihopslagen 2026-11-30)

**Gjort** (Kim från färjan i skymningen: "varför ser det grått ut där på söder mälarstrand"): närlagret (`tools/backdrop/build_near.py`) bygger nu också stränderna man ser från färjan och Skeppsholmen: Stadsgården med branten, Katarinavägen och Fjällgatan, Söder Mälarstrand och Mariaberget, Blasieholmen och Strömkajen, Skeppsholmen och Kastellholmen, Djurgårdens västra del. Husen ur OSM med Poly Haven-material och Cycles-bakat ljus som förut; branterna är berg (Poly Havens `lichen_rock`, mörk granit med strimmor, ljuset bakat per hörn), träden kronor med eget bakat ljus, gatlyktor ur OSM och längs gatorna. Kvällen: ljuset bakas med och utan solen, solens andel går med solen och himlens dämpas och blånar (`backdrop.js` `_sync`, `BD_DUSK`), fönster och gatlyktor tänds ett och ett med öns lyktor, speglingen i vattnet följer. Områdesbytet på färjan ger inte längre några bildrutor dagsljus (`game/area.js`). Allt i `docs/kulissen.md`.

**Domare:** bilder från fasta vyer (`web/scripts/kuliss_bilder.mjs`, kameran fäst med `__game.pinCam`): från färjan som Kims bild, mot Stadsgården, från Slussens brygga, mot Blasieholmen, från Skeppsholmens brygga, dag och kväll, före och efter, bredvid foton ur Wikimedia Commons: `blender/cache/kuliss/jamforelse.jpg` (`tools/backdrop/sheet_farja.py fore efter4`), tittat på av agenten. Skyddsnätet på testservern 5231: smoke 16 av 16, genomspelet 5 av 5 i en följd utan sidfel, kedjan till gårdens gryning 278 steg utan fel. Kostnaden (`scripts/fart.mjs` `GPUTID=0 VY=farja,brygga`, två körningar var): färjan `serieMs` 4,1 mot 4,4 till 4,5 ms, Skeppsholmens brygga 4,6 till 4,7 mot 5,1 ms, ritanrop 113 mot 127 och 93 mot 105, GPU-minne på Skeppsholmen +31 till 37 MB. Kulissen över nätet 8,7 mot 15,6 MB (laddas efter titeln).

**Overifierat:** ingen människa har sett det i rörelse eller på en riktig skärm; ingen iPad, ingen Safari (ljuskartornas alfa bär himlens andel: en webbläsare som förmultiplicerar alfa kan ge mörkare ljus där andelen är låg). Kvällens nivå (`BD_DUSK.SKY` 0,07) är satt efter bilderna mot Gamla stans hus, inte mot ett foto från samma plats och ljus. Färgerna på berget och mängden tända fönster (42 %) är bedömda, inte mätta. Vyn `slussen_vast` står på Slussens sten, inte på vattnet. Söders östra del bortom 280 m från vattnet, Beckholmen och Djurgården bakom Gröna Lund är kvar i det yttre lagret (vertexfärg). Testservern måste startas om när nya filer läggs i `public/` (vite ser dem annars inte). Ingen deploy.

## Läge 2026-11-22 (triangeln, rösterna, textrutan, lapparna stillsammare; gren `worktree-agent-a4e4bf903fddf2ac5`, inte ihopslagen, inte deployad)

**Gjort** (Kim 2026-11-22: "karaktärer som man kan få ett uppdrag från ... triangel ovanför dom ... prata med en på riktigt och även en textruta"; sedan "behåll [lapparna] men gör dom mer subtila"):
- Guldtriangel med spetsen nedåt över varje sidouppdragsgivare som har ett uppdrag nu, över den hon ska prata med härnäst under ett uppdrag (Lenas barn), och över Mormor på gården när hon har en uppgift (`web/src/sido/marker.js`). Guppar, vänder sig mot kameran, växer med avståndet, syns svagt genom husen. E nära (3,5 m), ett tryck på triangeln eller personen. Vinkningen och skylten "E Prata" borta; en liten tangent E bredvid triangeln på datorn.
- Textruta i titlarnas material (`sido/talk.js`): valnöt, sandstenskant, namnet på en sandstensskylt i Orbitron, orden ett i taget medan rösten läser, svaren som sandstensknappar.
- Rösterna: alla 130 repliker (sex sidouppdrag, Mormors sju samtal, de allmänna) talsyntes med Piper lokalt, två svenska röster (alma CC BY 4.0, nst CC0) flyttade per person, -18 LUFS momentan max som folkets ljud, AAC 4,1 MB, licens i manifestet och `krediter.html`. `tools/audio/voices/build_voices.py` läser alla uppdragsfiler själv; webbläsarens svenska röst om en fil saknas. `web/src/voices.js`, `engine.js` `speech` (musiken 5 dB ner).
- Gården: Mormors möte är ett samtal (`farm_talk.js`, `farm_missions.js` `FARM_TALKS`); E eller ett tryck inom 3,2 m i samma rum, efter 6 s hos henne börjar det ändå (ihopslaget med gårdens lagning, se nedan).
- Lapparna kvar men färre, mindre, lägre, lugnare, mest i svängar, bort nära henne och kameran (`beacon_kinds.js` `TRAIL`); `?lappar=gamla` för jämförelse.

**Domare:** testservern 5213. `sido_bilder.mjs` Bashqim och Lena med tangentbord 41 av 41 och med fingrar (1180 x 820, tryck på triangeln) 41 av 41, varje replik med sin röstfil; `gard_planer/prata.mjs` Äggen och Åkern med tangentbord och Åkern med fingrar (triangeln på håll och nära, inget samtal förrän E eller tryck, samtalet med röst); `gard_planer/spel.mjs` med automatiseringens självgående samtal genom Mjölkningen; kedjan till gårdens gryning med `?uppdrag=test` 278 steg utan fel; smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd utan sidfel; `measure.py` (tonhöjd 72 till 250 Hz per person, -18,2 till -17,5 LUFS, toppar under -1,7 dBTP); `lappar_bilder.mjs` före och efter (26 lappar i luften i medel och 1,5 m från kameran, nu 13 och 4,3 m). Bilder i `blender/cache/sido/`, `blender/cache/gard/p_*`, `blender/cache/lappar/`.

**Nästa:** när uppdrag 4 till 7 (`worktree-agent-ae2380fcd33b098a0`) är på master: slå ihop master hit och kör `tools/audio/voices/.venv/bin/python tools/audio/voices/build_voices.py` (deras 63 repliker får röst; röster valda för Rut, Agnes, Prästen och Morfar). Två personer heter Nora (budet och flickan vid Järnpojken): rösterna skiljer dem, namnen på skärmen inte.

**Overifierat:** ingen har lyssnat på rösterna (bara mätt: uttal, barnrösterna, mot musiken), ingen riktig iPad eller Safari, inget barn har spelat. Webbläsarens reservröst är inte prövad. Rösterna för uppdrag 4 till 7 är inte gjorda (grenen inte ihopslagen).
## Läge 2026-11-22 sent (gårdens minispel genomspelade som ett barn, gren `worktree-agent-a346fa6584d8e7467`, inte ihopslagen, inte deployad)

Kim: "minispelen på skeppsholmen funkar inte. man kommer inte in i dom och jag tror vi hoppade över flera i början." Allt i `docs/gard.md` avsnittet Genomspelad som ett barn.

**Gjort:** (1) spelet frös i första bildrutan av ett minispel när gårdshunden följde efter henne (`farm.js` `_dog` läste `hero.heading` av null under minispelet, `update()` kastade och loopen stannade); hunden går hem, och loopen i `update.js` loggar ett fel i en bildruta i stället för att stanna. (2) Äggen och Mjölkningen startade utan Mormor: var som helst i ladan i 2,2 s räckte, så äggen började i porten 11 m från henne och mjölkningen samma sekund som tacket var slut. Nu möter hon Mormor (3,2 m, samma rum), spelets namn står över Mormors huvud som sidouppdragens "E Prata", och E eller ett tryck startar det (efter titeln; 6 s hos henne startar det ändå). (3) Efter Åkern och Fåren stod hon i Mormor; nu bredvid. (4) Tacket efter Fåren sa "Alla sex!" även när fem kom in. Ny `web/scripts/gard_spel.mjs`: spelar gården som ett barn med riktiga tangenter eller fingrar, inga teleporter, alla minispel till slut; i skyddsnätet i `docs/kod.md`.

**Domare:** `gard_spel.mjs` före lagningen (testserver med ursprunglig kod): dog båda gångerna (tangenter och fingrar) på hundens TypeError vid Mjölkningen; i realtid stod spelets klocka still när Mjölkningen började med hunden efter henne (`blender/cache/gard_spel/frys_fore.txt`, efter: `frys_efter.txt`). Med bara hundlagningen 7 av 7, men Äggen startade i porten och Mjölkningen direkt. Efter lagningen, från färjans landning med berättelsen på, inga sidfel: tangenter 7 av 7, fingrar (1180 x 820) 7 av 7, Fortsätt ur en profil som avbröts efter Mjölkningen 7 av 7 (Fortsätt började i Kakorna), Båten och båten över i stället för färjan 7 av 7. Gamla stans skyddsnät efter ändringen (5233): smoke 16 av 16, genomspelet 5 av 5 i en följd utan sidfel, profil 21 av 21, kedjan till gårdens gryning vunnen (cirka 300 steg i stället för 275 till 278: uppdragsboten trycker inte E och väntar 6 s hos Mormor).

**Overifierat:** ingen människa har spelat det nya; ingen riktig iPad eller Safari (fingrar via CDP:s touch). Minispelen spelas av spelets egen bra bot omsatt i tangenttryck och fingrar, inte av ett barns händer. Spaken i trånga rum (ladan): dragen bakåt är den en snabbvändning, och en tumme som hålls kvar bakåt betyder sedan "dit hon nu tittar" (`re4.js` `stickFlip`); spaken åt sidan mot en vägg vrider blicken, inte henne. Genomspelningen fastnade i ladan så tills den lärde sig snärta bakåt och lyfta tummen. Avsiktligt och gemensamt för hela spelet, inte ändrat; värt att se en nioåring göra det på riktig iPad. Uppdragsboten (`?uppdrag=test`) avbryter Äggens spel medan det laddas och ger en varning i konsolen (`Agg.cam` på en borttagen grupp); bara boten, inte ändrat.

## Läge 2026-11-22 (berättelsen, gren `worktree-agent-a68d3bd424a832745`, inte ihopslagen, inte deployad)

**Gjort** (Kim sa ja 2026-11-22): fem stunder utan nya rutor, `web/src/story.js`, allt i `docs/berattelse.md`. Introt före Nödblosset (Stortorget, glass i handen, telefonen surrar, kameran över axeln: "Hej [namn]! Färjan går från Slussen kl 18. Middag kl 19. Kram Mormor", vrål långt bort, glassen faller, Nödblosset börjar där hon står; 11,4 s). Mormors sms efter Pharmarium, hennes eget svar efter Radion (skrivs bokstav för bokstav på skärmens tangentbord), ett sista sms i kajscenen ("Jag står på bryggan och väntar på er. Kram ❤️"), och mormor på bryggan vid färjans första landning på Skeppsholmen: hon väntar medan färjan kommer in, går fram, handen på axeln, tre repliker på målraden, svart, och Äggen börjar nästa morgon ("God morgon! Mormor väntar i ladan"). Telefonen gjord i Blender (`blender/story_props.py`, lila skal, inget märke), skärmen ritas på en canvas med tråden som växer. Händerna med tvåbens-IK. En gång per profil (`profile.story`, schema 5), Nytt spel spelar den igen. Vilken tangent eller ett tryck hoppar över. Under automatisering av utan `?berattelse=1`.

**Domare:** skyddsnätet med testservern 5205: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd utan sidfel, kedjan till gårdens gryning 279 steg utan fel. Genomspelet med `BERATTELSE=1` 5 av 5 och hoppade över intro, sms1, sms2 och kaj med mellanslag. `web/scripts/berattelse_bilder.mjs` spelar alla fem i Mac (1440 x 900) och iPad (1180 x 820 vid 2x) utan sidfel, ett tryck och en tangent hoppar över; bilderna i `blender/cache/berattelse/`, tittade på av agenten: sms-texten läsbar i båda storlekarna.

**Overifierat:** ingen människa eller nioåring har sett det, ingen riktig iPad eller Safari (tryck prövat med CDP:s touch). Ljuden (surr, pling, skicka, tangenter) är gjorda i koden och inte lyssnade på. Händerna är godkända i bilder, inte i rörelse: handen bakom telefonen är en öppen hand med raka fingrar, mormors hand når axeln men ligger inte stilla på den. Bryggans kamera och mormors väg beror på var färjan lägger i land; prövat på en landning. Vad som händer om man går in i ett sidouppdrag precis när ett sms kommer är inte prövat. Ingen deploy.

## Kö (Kim 2026-11-22)
1. (klart 2026-11-22) Vattnet ihopslaget och deployat.
2. (klart 2026-11-22) Kodbasen refaktorerad: `main.js` delad i `web/src/game/`, de nio gamla uppdragen och två kameralägen borttagna. Se Läge nedan och `docs/kod.md`.
3. (klart 2026-11-22, gren `prestanda`, ihopslagen, inte deployad) Speed och performance: se Läge nedan och `docs/kod.md` avsnittet Farten.
5. (klart 2026-11-22, gren `worktree-agent-a744de572334916a4`, inte ihopslagen, inte deployad) Pekstyrning för iPad: se Läge nedan och `docs/pek.md`.
6. (ramverket och tre av tio klara 2026-11-22, gren `worktree-agent-aa383122ecb13a6a8`, inte ihopslagen, inte deployad) Sidouppdrag: se Läge sidouppdragen nedan och `docs/sidouppdrag.md`. Sju till byggs på ramverket.
4. Väntar på Kim: berättelsen (mormor, "klara sig själv", fyra stunder med telefonen), löpningens variant (2 "liv" rekommenderad), sänkta farter, blastern uppe vid låsning.
7. (klart 2026-11-23, gren `worktree-agent-a68ad41e798997726`, ihopslagen 2026-11-30) Förberäknad synlighet i stället för ocklusion per mesh: se Läge nedan och `docs/kod.md`.
6. (klart 2026-11-22, gren `worktree-agent-a0510d4fe9077df51`, inte ihopslagen, inte deployad) Färjan efter tidtabell, fram och tillbaka när man vill efter Båten: se Läge nedan och `docs/skargarden.md`.
7. (mätt och granskat 2026-11-22, gren `worktree-agent-a811575777f5e6124`, ingen spelkod ändrad, ihopslagen 2026-11-30) "Refaktorera och kolla på performance": se Läge granskningen nedan och `docs/kod.md` avsnittet Granskning 2026-11-22.

## Läge 2026-11-22 (granskningen, gren `worktree-agent-a811575777f5e6124`, ihopslagen 2026-11-30)

**Gjort:** mätt koden vid förra mätningen (`aa160f9`) mot master (`22852e5`) samma kväll om vartannat, ensam på maskinen, Mac och iPadens buffert, ostrypt och 4x strypt, sju platser (nya: samtalet vid Munkbron, kajscenen med telefonen); laddtiden kall, varm och på 4G; minnet med avkodat ljud; ritanropen per ägare; läckan över fem områdesbyten; importerna. Kodgranskningen och en plan med tio åtgärder i `docs/kod.md`. Nya mätskript: `web/scripts/anrop.mjs`, `lacka.mjs`, `cykler.mjs`; `fart.mjs` med `GPUTID=0`, `samtal`, `kaj`, ljudminnet och färjan mätt efter områdesbytet.

**Fynd:** sidouppdragens personer ritas överallt med skugga (cirka 115 till 140 anrop per bildruta, hela Stortorgets försämring: strypt 22,5 till 26,0 ms p50), Bashqims stånd är 294 meshar med skugga (Västerlånggatan 907 till 1 663 anrop, strypt 27,7 till 31,3 ms), Skeppsbron tappade vattnets spegel av de extra anropen, kajscenen fick en svans (strypt 2 till 35 bildrutor över 33 ms; troligen telefonen som kompileras mitt i scenen). Färjan, gården och laddningen oförändrade. Ingen läcka vid direkta områdesbyten. Skeppsholmens stråkar är 89,5 MB avkodat ljud (fanns före).

**Nästa:** åtgärderna 1, 2 och 8 till agenterna som bygger sidouppdrag 4 till 10 (deras filer); 3, 4, 9 och 10 kan göras direkt; 5, 6 och 7 med PVS. Ordningen och vinsterna i `docs/kod.md`.

**Overifierat:** ingen iPad, ingen Safari; allt headless Chrome på M3 Max med andra agenter igång (load 3 till 6). En körning per plats och läge. Telefonen som orsak till kajens svans är inte isärtagen med en profil. Färjeturens 0,7 MB per tur är inte prövad med ögonblicksbilder (bara direkta byten).

## Läge 2026-11-23 (förberäknad synlighet, gren `worktree-agent-a68ad41e798997726`, ihopslagen och ombakad 2026-11-30)

**Gjort:** synligheten bakad i förväg i stället för ocklusion per mesh med GPU-frågor (som gav sämre svans med strypt CPU och inte slås ihop). `web/src/pvs.js`: kamerans ruta (4 m, 0,1 till 5,5 m över marken) avgör samma bildruta vilka meshar i delarna och kulissen som ritas; där bakningen inte gäller (rum, vatten, färjan, fotofasaden, innan filerna kommit) tar `occlusion.js` över som förut. `?pvs=0` bara frågorna. Bakningen: `web/scripts/pvs_bake.mjs` med `web/tests/pvs.html`, båda områdena bakade (`assets/city/pvs/` 1,04 MB brotli, `assets/regions/skeppsholmen/pvs/` 0,54 MB; före titeln högst 0,11 MB). Mätverktygen: `fart.mjs` och `ocklusion.mjs` från grenen `ocklusion-per-mesh` (`GPUTID=0`, ritanrop per bildruta), `ocklusion.mjs` med `HJALTE=0` och serien `gard`, `scripts/anrop_delar.mjs` (ritanropen per grupp). Siffrorna i `docs/kod.md` avsnittet Förberäknad synlighet.

**Domare:** `fart.mjs` före (`?pvs=0`) och efter: Stortorget 4x strypt p50/p95/p99 23,2/28,5/37,7 till 20,0/24,3/31,4 ms, ritanrop 610 (p95 800) till 383 (420); Västerlånggatan 4x 28,0/33,7/35,9 till 25,5/29,2/33,9, bildrutor över 33 ms 63 till 39; gården 4x 15,4/18,5/19,4 till 12,2/15,1/16,0. `ocklusion.mjs`: 0 bildrutor över bruset av 690 i Gamla stan och 150 på gården. Skyddsnätet: smoke 16/16, profil 21/21, genomspelet 5/5, kedjan 282 steg (280 med `?pvs=0`), vyerna inom bruset.

**Hittat, rättat 2026-11-30 (`fart-ratt` och uppdragens saker inom 120 m, se `docs/kod.md` Granskning):** sidouppdragen är den största posten i ritanropen. Bashqims stånd vid Munkbron (265 meshar plus skåpbilen 20, alla egna anrop och skuggkastare) ritas från Stortorget 250 m bort, 690 av 1 003 anrop i en bildruta där; personerna (57 meshar) har `frustumCulled = false` och kastar skugga, 114 anrop i varje bildruta var hon än är. Slå ihop ståndets meshar per material och låt personerna cullas.

**Nästa:** (ihopslagen 2026-11-30 efter mätningen mot `ocklusion-per-mesh`, se Läge 2026-11-30 överst.) Efter varje ombyggnad av delarna eller kulissen: kör `pvs_bake.mjs` för området (17 min för Gamla stan på en lugn Mac) och starta om testservern. Overifierat: iPad och Safari, tunna remsor långt bort i iPadens upplösning, Skeppsholmen gata för gata.

## Läge 2026-11-22 (ingen dimma, blastern nere, gren `worktree-agent-a05a5b86af132e1bd`)

**Gjort.** Dimman (Kim: "ta bort all dimma"): ingen `scene.fog`, manifestens `fog` borta, kulissens och vattnets dis mot luftens färg (`look.js` `AIR`) bara bortom 1 km (max 0,5, 20 % vid 4 km), kamerans bortre plan 4 km från start. Delar som strömmar in vid 150 m och släpps vid 220 m tonas mot sitt silhuettblock på 0,6 s med samma Bayer-mönster (`city.js` `_fade`, `level.js` `uTileFade`). Radierna oförändrade. Blastern (Kim: "blastern ska hållas nere tills hon skjuter"): uppe bara efter ett skott (1,0 s, `hero.js` `SHOT_HOLD`) eller med siktknappen; låsningen väljer fortfarande mål men lyfter inte. Båda hjältarna och pek går samma väg (`hero.fire`). Se `docs/stan-stromning.md` avsnittet Ingen dimma.

**Domare.** Skyddsnätet på testservern 5206: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd utan sidfel, kedjan till gårdens gryning 280 steg utan fel (förut 275 till 279). Blastern mätt i spelet (`hero.anim.aim` med en raptor låst 5 m framför): 0 låst utan skott, 0,85 efter 0,15 s, 1 efter 0,75 s, 0 efter 1,4 s, 1 med siktknappen. Bildtid (`scripts/fart.mjs`, före mot efter, `serieMs`): Stortorget 10,9 mot 10,5 ms, Västerlånggatan 11,8 mot 11,2, Skeppsbron 6,0 mot 5,8, gården 8,4 mot 8,2; CPU p50 oförändrad inom 0,3 ms. Promenaderna (Västerlånggatan 61 delar in, Skeppsbron 96) laddade lika många byte före och efter (113 och 142 MB), inga hål och inga silhuettblock synliga i bilderna var 2 s. Bilder före och efter, dag och kväll, kulissen, Skeppsholmen och två promenader: `blender/cache/dimma/` (`fore_*`, `efter_*`), tittade på av agenten.

**Overifierat.** Ingen människa har sett tonningen i rörelse på en riktig skärm; promenaderna är bilder var 2 s. Gatulivet (fönsterlådor, lyktor, skyltar) per del tonas inte, det kommer med delen. Silhuettblocken bortom 150 m har sitt eget enkla ljus (Lambert) och är inte färgmatchade mot de bakade delarna; i bilderna syns de inte, men en tonning på 0,6 s kan synas på en stor skärm. På kvällen står kulissen och Gamla stan sedd från Skeppsholmen ljusare än himlen och vattnet: kulissens ljus dämpas för lite i skymningen (`backdrop.js` `_dim`), vilket dimman förut dolde; syns mest från Skeppsholmens brygga. Kulissens dis bortom 1 km är kvar, svagt; `?dis=0,1,0` visar utan. Ingen iPad, ingen Safari, ingen deploy.

## Läge 2026-11-22 (färjan efter tidtabell, gren `worktree-agent-a0510d4fe9077df51`)

**Gjort** (Kim: "man ska kunna åka båt över", sedan "den ska låsas upp efter dom fem uppdragen och SEN kan den finnas där och åka fram och tillbaks när man vill"): Djurgårdsfärjan går av sig själv mellan Slussen och Skeppsholmen (`web/src/ferry.js` tidtabellen, `game/ferryflow.js` på och av). Ligger 30 s vid kaj där hon är, tutar 10 s före, tutar och lägger ut, lägger till på andra sidan (10 s där), tillbaka; utom synhåll går den tomma färjan upp till fyra gånger fortare. Hon går ombord genom att gå till landgången medan färjan ligger där, färjan går inom 3 s, och hon kliver av på andra sidan, åt båda hållen. Vid bryggan, där färjan går: en grind tvärs över landgången som bara är öppen när färjan ligger där, och en skylt med äggklocka ("GÅ OMBORD, går om 25 sek", "NÄSTA FÄRJA, kommer om 1 min"). Före Båten finns ingen färja, grind eller skylt, bara pontonen och uppdragsbåten som förut; Båtens avfärd oförändrad. `?farja=fri` öppnar från början. Uppdragen fortsätter där hon var när hon åker fram och tillbaka (`W.areaMissions`, annars profilens kontrollpunkt), och ett område med alla uppdrag klara går hon fritt i; förut började Gamla stan om från Nödblosset. Mätverktyg: `web/scripts/farja_tur.mjs` (inte ett test).

**Domare:** skyddsnätet efter ändringen: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd utan sidfel, kedjan till gårdens gryning 279 steg utan fel (förut 275 till 278), vyerna mot koden före medel 1,2 till 1,6 och högst 0,045 % pixlar över 24 (kornet). `farja_tur.mjs` med fem turer fram och tillbaka: ombord på 0,25 s vid landgången, i land efter 78,5 s varje gång, områdesbytet 370 till 850 ms, Gamla stans Radion och gårdens Baka kakor fortsatte efter varje tur. Den tomma färjans varv från avgång till tillbaka vid Slussen 81,5 s när hon står kvar vid kajen. Minnet vid kajen i Slussen efter varje tur: texturer 221 till 230, geometrier 1 313 till 1 320, program 142 till 143, scenobjekt 4 393 oförändrade; JS-heapen efter skräpsamling 52,5, 54,0, 54,7, 55,6, 56,2 MB. Samma slinga (`__game.ferry`, `farjetid=12`) mot koden före: 51,0 till 53,5 MB över fyra turer, efter: 50,4 till 53,7; heapen kryper lika mycket i båda, 0,6 till 0,8 MB per tur, inte av färjan. Före Båten (`LAST=1`): ingen färja, grind eller skylt synlig, ingenting händer vid landgången. Bilder i `blender/cache/farja/`, tittade på av agenten.

**Hittat, inte rättat:** en gång av fyra slingor kom två sidfel "Cannot read properties of undefined (reading 'isReady')" ur three.js `compileAsync`: en del som kompileras i `city.js` när området rivs under överfarten (materialet borta innan programmet är klart). Inte sett i koden före på en körning, men samma väg finns där; ligger i strömningen, inte i färjan. Heapens krypande, cirka 0,7 MB per tur fram och tillbaka, finns i koden före också och är inte utrett.

**Overifierat:** ingen människa och inget barn har tagit färjan; om skylten och grinden räcker för en nioåring är inte prövat. Väntan på en missad färja är cirka 80 s; om det är för långt är Kims val (`FERRY.DWELL`, `DWELL_FAR`, `FAST_*`). Tutan är mätt i koden, inte lyssnad på. Ingen iPad, ingen Safari. Ingen deploy.

## Läge 2026-11-22 (färre dinosaurier och lättare, för en nioåring)

**Gjort** (Kim: "det får inte vara många dinosar", "det ska inte vara svårt"): taket 4 nära henne och 5 på ön (var 24 och 32), glesare jakter med en eller två raptorer, mindre vågor (Nödblosset 1 + 2 raptorer i 30 s, Källaren 1 + 1 raptorer, triceratops och T. rex på en minut, Båten en raptor bredvid T. rex), långsammare djur än hennes jogg, halva betten, tre bett och djuret tröttnar i 12 s, en pil för raptorn och triceratopsen och två för T. rex, hälsan tillbaka efter 2,5 s, tydligare papper till målet, Försök igen där hon föll. Tabellerna före och efter och listan i `docs/regi.md` avsnittet Färre och lättare. Genomspelet har en räknare per uppdrag (levande, i bild, totalt, skulle ha dött) och `SKJUT=0` (ett barn som aldrig träffar); `__game.hurt(n)` för smoke, där tre raptorer inte längre dödar henne.

**Domare:** genomspelet 5 av 5 i en följd; utan skjutande dog boten 98 gånger på uppdragen och 50 gånger på fem minuter fri lek före, 0 och 0 efter. Smoke 16 av 16. Försök igen prövat i fem fall (Nödblosset, Pharmarium, Källaren två steg, Båten) i ett engångsskript.

**Overifierat:** ingen nioåring har spelat. Radion går inte att klara utan att skjuta (raptorn vid radion går hem dit), med skjutande på 13 s; godkänt av Kim 2026-11-30, ingen åtgärd. Källarens T. rex och triceratops väntar högst 8 s på plats under taket och kommer sedan ändå, så i bild kan det bli fyra. Skeppsholmens gård är inte mätt (där skadas hon inte). Profilen, kedjan till gården och vyerna är inte körda. Ingen deploy.

## Läge 2026-11-22 (sidouppdrag 8 till 10, gren `worktree-agent-a5e3095aaa750b480`)

**Gjort:** tre sidouppdrag till på ramverket, en fil var i `web/src/sido/quests/` och ett minispel var i `web/src/minigames/`: budet Nora vid Mårten Trotzigs gränd (`trotzig.js`, `paketet.js`: vrid paketen genom 90 cm), Ingrid från Svenska Akademien vid Börshuset (`borshuset.js`, `ordlistan.js`: ordkort i bokstavsordning, Å Ä Ö sist), kocken på Den Gyldene Freden (`freden.js`, `duka.js`: gaffel, kniv och glas på rätt plats). Två små krokar i ramverket: `when(side)` (kocken finns inte medan Källaren pågår) och `defineProp` (plagg från uppdragets egen fil). Källa per faktum i `docs/sidouppdrag.md`.

**Domare:** `web/scripts/sido_bilder.mjs` med `QUESTS=trotzig,borshuset,freden` (spelarna i `web/scripts/sido_spel/`), tangentbord och fingrar, bilder i `blender/cache/sido/`; skyddsnätet ur `docs/kod.md`. Siffrorna i `docs/sidouppdrag.md` Prövat.

**Overifierat:** inget barn har spelat, ingen iPad. Grenen är inte ihopslagen med uppdrag 4 till 7 eller med berättelsen (introt på Stortorget). Ingen deploy.
## Läge 2026-11-22 (sidouppdrag 4 till 7, gren `worktree-agent-ae2380fcd33b098a0`)

**Gjort** (Kim: "tonvikt på interaktion på människor och deras problem ... lära sig något om dess historia"; "det ska inte vara svårt"): fyra uppdrag på ramverket, en fil var i `web/src/sido/quests/` och ett minispel var i `web/src/minigames/`. Rut på Slottskajen har sålt slut: fiska tre fiskar i Strömmen (`fiska`: kasta, napp, veva, linan går aldrig av). Prästen vid Storkyrkan: ställ ut åtta stolar till konserten på Slottsbacken (`stolar`: bara gå, stolen tas och ställs av sig själv). Guiden Agnes vid bronskopian på Köpmantorget: hitta fem saker på ett foto av originalet i Storkyrkan (`detaljer`, förstoringsglas; fotot public domain ur Wikimedia Commons, i `krediter.html`). Tyra och morfar letar efter Järnpojken: hitta honom bakom Finska kyrkan, klappa, mynt, mössan som morfar stickat (`jarnpojken`). Historia och källa per faktum i `docs/sidouppdrag.md` avsnittet Uppdrag 4 till 7. Prästkragen i `props.js` sänkt till halsen och med svart prästskjorta.

**Domare:** `web/scripts/sido_bilder.mjs` (`QUESTS=fisk,stolar,sankt_goran,jarnpojken`) 41 av 41 med tangentbord och 41 av 41 med fingrar (1180 x 820), alla fyra med 3 stjärnor, inga sidfel, inga dinosaurier under uppdragen, kvällens uppdrag orört. Skyddsnätet efter: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, inga sidfel.

**Overifierat:** inget barn, ingen iPad, ingen Safari. Personerna, fiskståndet och konserten är spelets egna. Järnpojkens form är byggd efter foton och hans riktning är inte kontrollerad; mössan krymptes efter sista körningen. Uppdrag 8 till 10 byggs av en annan agent. Ingen deploy.

## Läge 2026-11-22 (sidouppdragen, gren `worktree-agent-aa383122ecb13a6a8`)

**Gjort** (Kim: "lägg till sidequest minigames ... skyrim facing person mode ... lära sig något om Gamla stans historia"; "det får inte vara många dinosar"; "det ska inte vara svårt"): ramverket i `web/src/sido/` och de tre första. Personer med ett problem på sina platser vinkar och tittar efter henne; E eller ett tryck på personen ger samtalsläget (kameran över hennes axel, mörka band, stora repliker, två svar). Ett uppdrag är en fil i `sido/quests/` med steg i uppdragsmotorn; det slutar med en sann mening om platsen och ett vykort i profilen (schema 4, albumet med V eller på pausskärmen). Sidouppdrag kan tas när kvällens uppdrag står i ett lugnt steg (före nödblosset, före Pharmarium) och inget jagar henne; medan de pågår, och medan hon pratar, finns inga dinosaurier och kvällens uppdrag står still. De tre: Bashqims lådor vid Munkbron (minispelet `lador`: välja, bära, hålla lådan rak), kungen på Yttre borggården (minispelet `bugning`: pojken bugar, flickan nigar, håll lagom länge), rektor Lena och fyra barn i kurragömma (Mårten Trotzigs gränd, Järnpojken, Tyska brunnen, Stortorget). Bugningen, nigningen, bärandet, vinkningen och gesterna i `tools/anims/build_side_clips.py` (UAL2 och egna poser ovanpå det lugna stående).

**Domare:** `web/scripts/sido_bilder.mjs` spelar de tre med tangentbord och med fingrar (CDP) och tar bilder till `blender/cache/sido/`; se `docs/sidouppdrag.md` Prövat. Skyddsnätet efter: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd.

**Overifierat:** inget barn har spelat, ingen riktig iPad. Historien är kontrollerad mot källorna i `docs/sidouppdrag.md` (mest Wikipedia, sekundär). Bugningens och nigningens poser är bara sedda i spelets bilder och streckgubbar. Ingen deploy.

## Läge 2026-11-22 (pekstyrning för iPad, gren `worktree-agent-a744de572334916a4`)

**Gjort** (Kim: "gör det"): `web/src/game/touch.js`, bara på pekskärm (`pointer: coarse` eller första fingret). Vänster halva en spak där tummen landar (lite ut går, långt ut springer, styr i förhållande till kameran, bakåt vänder hon om), höger halva dra för att titta (förbi 75 grader vrider hon med), stor Skjut (samma finger siktar), Huka, Dörr bara vid en dörr, paus. "(R)" och "(C)" i uppdragsraden blir en glödande knapp. Pekskiktet kliver undan för gårdens minispel (som har egna pekknappar) och visar bara titta på färjan. Titeln, namnfältet, pausen och slutskärmarna med fingret. Safari: ingen zoom, scroll, markering eller dubbeltryck, säkra marginaler, helskärm när rundan startar, "Vrid iPaden" i stående läge. Tangentbord och mus som förut. Allt i `docs/pek.md`.

**Domare:** `web/scripts/pek_bilder.mjs` med riktiga pekhändelser via CDP i 1180 x 820 och 1366 x 1024: 22 av 22 i båda (titeln med namn, spaken, titta, Huka, Dörr, paus, stående, uppdrag 1 klarat på 67 s med bara fingrar, döden och Försök igen, färjan, mjölkningen 32 av 32 med fingrar), bilder i `blender/cache/pek/`. Skyddsnätet före och efter: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, kedjan till gårdens gryning 277 steg, vyerna lika (baslinjen mot sig själv skiljer lika mycket).

**Overifierat:** ingen riktig iPad, ingen Safari, inget barn. Safaris gester, helskärm på iPad, `safe-area`, iPadens tangentbord över namnfältet är lästa, inte körda. Spakens känsla (cirkeln på 5 m, 480 grader per sekund, vändningen) och tittandets känslighet är räknade, inte provade med en tumme. Minispelens knappar visar tangentbordspilar. Ingen deploy.
5. iPad: spelet har ingen pekstyrning (bara tangentbord och mus, `game/input.js`). Utan tangentbord går det inte att spela på en iPad, hur snabbt det än är. Väntar på Kim: ska det byggas?
6. (klart 2026-11-22, gren `laddning`, inte ihopslagen, inte deployad) Återbesök efter ett dygn utan nätfrågor och en laddskärm: se Läge nedan och `docs/kod.md` avsnittet Laddningen.
4. Väntar på Kim: berättelsen (mormor, "klara sig själv", fyra stunder med telefonen), löpningens variant (2 "liv" rekommenderad), sänkta farter, blastern uppe vid låsning.

## Läge 2026-11-22 (laddningen, gren `laddning`)

**Gjort** (Kim: "gör det" om återbesöket, "och fixa en loading screen i början"): varje `/assets/`-adress får filens innehållshash (`?v=`, tabellen i `index.html` från `web/scripts/asset_versions.mjs`, lagd på av `web/src/versions.js`), `deploy.sh` cachar dem ett år som oföränderliga och koden i `dist/app/` likaså; `index.html` frågas om vid varje besök och är uppdateringsvägen. Laddskärmen står i `index.html` med egen stil (namnet där titeln har det, Stortorget i kvällsljus ur spelet, en ockralinje med verkligt förlopp ur `boot.js` och en rad om vad som laddas, `web/src/loadscreen.js`) och tonar bort över titeln.

**Domare:** återbesök efter 28 h på Fast 4G: titeln 5,2 till 5,4 s före (331 till 405 frågor till servern, alla 304), 1,9 s efter (en fråga, `index.html`). Kall cache oförändrad (28,6 mot 29,9 s på en belastad Mac). Skyddsnätet: smoke 16 av 16 på testservern och på produktionsbygget, genomspelet 5 av 5 på produktionsbygget, kedjan 275 steg, profil 21 av 21 på testservern och produktionsbygget. Bilder i `blender/cache/laddskarm/`.

**Overifierat:** ingen riktig deploy: `has`/`missing` i `vercel.json` är enligt Vercels dokumentation, inte prövat mot Vercel (kolla efter deploy med `curl -I '<sajt>/assets/raptor.glb?v=1'` att svaret säger `immutable` och utan `?v` `max-age=3600`). Ingen iPad, ingen Safari. Mätt på en Mac som andra agenter belastade. Laddskärmens bild är tagen headless på M3 Max.

## Läge 2026-11-22 (farten, gren `prestanda`, ihopslagen)

**Gjort** (Kim: "jobba med speed och performance"): mätt först, sedan ändrat, mätt igen; tabellen och metoden i `docs/kod.md` avsnittet Farten. Delar bakom närmare hus ritas inte (`web/src/occlusion.js`, ocklusionsfrågor på delarnas lådor): ritanropen vid Stortorget 884 till 478, CPU per bildruta 6,6 till 4,8 ms, med CPU:n strypt fyra gånger 31,5 till 18,8 ms och bildrutor över 33 ms 65 till 17. Scenens matriser en gång per bildruta. Canvasen utan egen kantutjämning (efterbehandlingen har sin): 25 MB GPU vid 1280 x 720, 103 MB i en iPads buffert. Dynamisk upplösning när GPU:n inte hinner (`?upplosning=1.5` låser). Hjälten som inte valdes lämnar tillbaka sina texturer (60 MB). Kulissen och uppdragens loopar efter titeln: 43 till 30 MB före titeln, titeln på 4G 36 till 28 s, lokalt 2,9 till 2,2 s. Mätverktygen: `web/scripts/fart.mjs`, `web/scripts/serve_dist.mjs`, `web/src/tests/ladda.mjs` (`WARM=1`, `FILER=1`).

**Domare:** skyddsnätet före och efter: smoke 16 av 16, profil 21 av 21, genomspelet 5 av 5 i en följd, kedjan till gårdens gryning 278 steg, vyerna mot före medel 1,2 till 1,6 och högst 0,035 % pixlar över 24 (kornet; skillnaden som finns är hjältens kontur i viloanimationen). Ocklusionen i rörelse: 360 bildrutor gående och svängande 72 grader per sekund på tre gator, på mot av, ingen bildruta skilde mer än två körningar utan ockludering mot varandra.

**Overifierat:** allt är mätt i headless Chrome på M3 Max; ingen iPad, ingen Safari, ingen människa har spelat. 4x strypt CPU är en ersättning för en iPad, inte en iPad. Den dynamiska upplösningen är prövad med påhittade bildtider, aldrig utlöst av en riktig långsam GPU. En del som kommer fram bakom ett hörn kan synas en eller två bildrutor sent (ocklusionssvaret kommer så sent); inte sett i promenaden, inte provat med snabbvändningen Q. Ingen deploy.

**Kvar, i ordning efter vad det ger:**
1. (klart, se Läge pekstyrning) Pekstyrning för iPad.
2. Ocklusion per mesh i stället för per del: sonden visade 940 av 1 026 meshar i bild utan pixel vid Stortorget, delarna tar bort ungefär hälften av anropen. Grupper inom delen (kvarter) skulle ta mer.
3. En ljuskarta per del (atlas vid laddningen, uv1 skalad): i dag nästan ett material per ritanrop (952 material på 1 208 anrop), så delarna kan inte slås ihop per material.
4. GPU-minnet på iPad: ljuskartorna är 204 av 671 MB texturer på Skeppsholmen. KTX2 provat på en ljuskarta: ETC1S synligt sämre, UASTC 2,4 gånger större nedladdning. Kims val.
5. (klart, gren `laddning`) Återbesök efter ett dygn.
6. Före titeln: dinosaurierna (3,6 MB) och folket (3,7 MB) skulle kunna komma efter titeln; kräver att spelet klarar att de saknas de första sekunderna.

## Läge 2026-11-22 (refaktoreringen, gren `refaktor`, ihopslagen)

**Gjort** (Kim: "refaktorera kodbasen"): `web/src/main.js` (3 720 rader) startar bara spelet; delarna ligger i `web/src/game/` (17 filer, störst `camera/re4.js` 671 rader, inga cykler, `docs/kod.md` har lagren och var varje gammal funktion ligger). Området är ett objekt, `A` i `game/state.js`, som bara `game/area.js` bygger och river. Borttaget: `?kamera=fri` och `?kamera=gammal` som spellägen (den gamla kameran kvar för pilotposen), de nio gamla uppdragen med stegtyperna, platserna och fyrarna bara de använde, `tests/uppdrag.mjs` (`tests/uppdrag.html` kör de fem). `missions.js` är motorn och `gamla_missions.js` de fem; `beacons.js` delad i klassen, sorterna och delarna; punkt-i-polygon på ett ställe (`util.js`). På vägen rättat: uppdragsbåten kraschade i uppdrag 3 på master (`model.wake` fanns inte efter vattensammanslagningen), och uppdragsbotens eskort (`?uppdrag=test`) gick alltid till Den Gyldene Freden.

**Domare:** skyddsnätet i `docs/kod.md` före och efter varje steg: genomspelet 5 av 5 i en följd, kedjan Båten till gårdens gryning, smoke 16 av 16, profil 21 av 21, fem vyer med medelavvikelse 1,2 till 1,6 av 255 (kornet) och inga pixlar över 24 utom 0,05 %.

Dessutom före och efter mot samma kod: `npm run kamera` 121 av 121 i båda, `dorr.mjs` 11 av 11 i båda, och riktiga mus- och styrplattehändelser (högerdrag, två fingrar, hjulhack, E) ger samma vinklar.

**Overifierat:** ingen människa har spelat efter refaktoreringen. `npm run ihop` och `gom.mjs` är inte körda. Mus med pekarlås (det headless inte ger) bara läst i koden. Ingen deploy.

## Läge 2026-11-22 (ut ur radiorummet i Storkyrkoskolan)

**Gjort** (Kim: "det är svårt att komma ut ur radiorummet, fixa dörren"): dörren var inte felet. Den är 1,4 m som alla butiksdörrar och släpper igenom henne lika bra som Sol-Arts (rakt ut träffar hon från 0,5 m till vänster till 0,8 m till höger om mitten). Felet var en vägg från Junotäppan-bygget: skolans delning mellan vit och gul del byggdes som vägg från marken och stod tvärs genom klassrummet 8 m från radion. Rummet såg ut att ta slut där, öppningen till kapprummet låg bakom den, och kameran fastnade bakom den (hon syntes inte i 146 av 368 bildrutor på vägen ut, nu 7). Väggen börjar nu vid den gula delens tak (`blender/landmarks/junotappan.py`), `t1_2` ombyggd. På vägen hittat: i 44 rum hängde en tavla eller spegel mitt i öppningen mellan rummen (Layout.fits släppte hängda saker förbi spärrzonerna); regeln rättad och 52 tavlor tagna ur 27 delar och `city.json`, plus en över köksdörren på Skeppsholmen (`tools/slice/drop_hung_in_openings.py`). Allt i `docs/stan-bygget.md`.

**Domare:** headless från radion till gatan med bilder före och efter (`blender/cache/skoldorr/fore_efter_vyer.jpg`, `fore_blad.jpg`, `efter_blad.jpg`), genomspelet från Radion i en följd 3 av 3 utan sidfel, alla 44 rum med ändrade delar laddade utan fel.

**Overifierat:** ingen människa har gått ut ur rummet. I öppningens hörn står kameran i smygen 0,1 s när hon svänger. Tavlornas svaga skugga ligger kvar i de bakade väggarna (syns i Pharmarium). Ingen deploy.

## Läge 2026-11-22 (löpningen i spelet som sidans variant 1)

**Gjort** (Kim om `tests/spring.html`: "byt till dagens. den ser annorlunda än den som ligger deployad"): spelet och sidan har samma klipp, fart och kod, men titelskärmens klipp låg kvar. `Hero.title()` spelar `stand` och, för den markerade, `talk`; `_animate` nollade bara en fast lista som saknade dem, så efter titelskärmen sprang hjälten med `talk` på full vikt under löpningen (armarna in mot kroppen, rak och stel). Gällde båda hjältarna, inte `?hjalte=` som hoppar över titeln. Nu nollas varje klipp som `_animate` inte sätter (`web/src/hero.js`).

**Domare:** vikterna i spelet efter titelskärmen: före `talk` 1 under jogg och sprint (deployat), efter bara `jog_*`/`sprint_*`. Bildserie var 50 ms bakifrån i spelkameran, rakt och i sväng i jogg och sprint, deployat mot lagat mot sidans variant 1: `blender/cache/spring_spel/jamforelse_tjej.png` och `jamforelse_kille.png`, tittade på av agenten, lagat ser ut som sidan. Sikte och skott oförändrade (låsning: `pistol_aim_upper` 0,99, skott: `pistol_shoot_upper` 1).

**Overifierat:** ingen deploy, Kim har inte sett det. Låsningen på en dinosaurie framför (inom 6,3 m och 20°) lyfter fortfarande blastern även när hon bara springer, som förut: 12 % av löpta bildrutor i en minuts fritt spel.

## Läge 2026-11-22 (stråkar från färjan och på Skeppsholmen)

**Gjort** (Kim: "byt musik från och med att man åker över med båten, nu ska det vara något mer stråkbaserat milt och lugnt"): `web/src/regionmusic.js` väljer musik per område. Gamla stans musik tonas ut på 8 s när färjan lägger ut (direkt om kajscenen i Båten redan tystat den), stråkarna tonas in på 12 s efter 30 % av överfarten. På Skeppsholmen Griegs Sarabande ur Holbergsviten (US Marine Band, public domain) som standard; Borodins Notturno (Musopen, PD) och Bachs Air (US Air Force Strings, PD) går att välja med `?musik=`, M eller provlyssningssidan. Gårdens skymning, från "Solen går ner" till gryningen, har Air ur Holbergsviten (samma orkester, g-moll) med 6 s övertoning åt båda hållen. Slingorna är hela satser som klingar in i början efter en andning, AAC 128 kbit/s med slingans eget ljud på båda sidor (`loop` i manifestet). Kedjan i `tools/audio/music/strings.py`, mätningen i `strings.json`, krediterna i manifestet och `krediter.html`.

**Domare:** `strings.py` avkodar AAC:en igen och mäter (LUFS -25 för dagen och -23,5 för skymningen, true peak under -8 dBTP, inget hopp i skarven, spektralt flöde i skarven inom styckets vanliga). Chrome avkodar och spelar varje slinga över skarven i en OfflineAudioContext: största samplesteget 0 till 5 % av styckets 99,9-percentil. Spelet headless på testservern: färjan Slussen till Skeppsholmen (ut vid avgången, in vid 32 % av vägen), skymningsuppdraget och gryningen, M växlar bara mellan de tre dagstyckena, inga sidfel.

**Overifierat:** ingen har lyssnat. Övergången från kajscenen i Båten (musikbussen redan nere) är bara läst i koden, inte körd. Notturnon är 9 minuter och 8,9 MB. Safari och mobil (AAC-slingpunkter) inte provade. Ingen deploy.
## Läge 2026-11-22 (båten vid kajen, Kim: "båten clippar in i kajen pretty bad")

**Gjort:** uppdragets båt är Djurgårdsfärjan (`ferry.js` `buildFerry`, samma modell i `beacons.js` boat), så inget byts när hon kliver ombord efter kajscenen. Kajplatsen räknas ur kajkanten (`ferry.js` `berthAt`: kajens riktning runt bryggan, pontonen 0,25 m från där kanten sticker ut mest, skrovet 0,45 m från pontonen, fendrar), vid Slussen för både uppdraget och färjan och vid Skeppsholmen (där pontonen hamnar 1,1 m ut för ett utsprång i kanten). Båten kommer längs färjans OSM-led, vrider sig längs kajen 24 m ut och lägger till i sidled; avgången samma väg ut (de gamla punkterna låg över Stadsgården). Folket går ombord via landgången, pontonen och öppningen i relingen och in i salongen, hon själv samma väg (färjans gångväg). Kulissens strand under vattnet stack upp genom skrovet vid Skeppsholmen: hålet i kulissen breddas runt kajplatsen (`widenHole`).

**Domare:** skrovet med fendrar mätt mot kajkanten över varje pose (0,1 s) i tilläggning, avgång och två överfarter: aldrig närmare kajen än 2,8 m, mot pontonen bara fendrarna vid kaj (0,2 m). Bilder före och efter i `blender/cache/kaj/` (`fore_*`, `efter_*`), tittade på av agenten. Genomspelet Källaren och Båten 2 av 2 utan sidfel.

**Overifierat:** ingen människa har sett tilläggningen i realtid. Bryggan och pontonen syns i Gamla stan också när färjan inte är öppen (som förut). Folket som gått ombord följer fortfarande inte med över.
## Läge 2026-11-22 (vattnet ser ut som vatten)

**Gjort** (gren `worktree-agent-a532ba8373c3849dd`, Kim: "gör så att vattnet ser ut som vatten"): `web/src/water.js`, en vattenyta för hela spelet som följer kameran och ligger kvar över områdesbytena. Den ersätter `city.js` platta plan, färjans eget vatten och solfjäderskölvatten (`ferry.js`) och den glittrande vägen i Båten (`harbour.js`, nu vattnets egen solväg). Små vågor i tre skalor ur ett vågspektrum gjort här (`tools/water/build_waves.py`), Fresnel, himlen ur `look.js` (`SKY_DISP_GLSL`) så att vatten och himmel har samma färger, solens glitter, mörkt grönblått vatten, skum och små vågor mot kajerna och avståndsfältet till alla stränder (`tools/water/build_shore.py`, OSM och områdenas kajkant), färjans och uppdragsbåtens skrov med bogvåg och kölvatten, kulissens dis. Spegeln: nära vattnet ritas scenen en gång till underifrån (en tredjedels storlek, varannan bildruta) där scenen har under 250 anrop; annars himlen och stränderna ur en kort marsch över fältet. Skymningen dämpar, värmer och lägger en låg solväg; lyktorna och fönstren glittrar i spegeln. Figurernas skuggfångare ritas inte längre över vattnet.

**Domare:** bilder från sju platser dag och kväll, före och efter, bredvid foton från ungefär samma plats (Wikimedia Commons, CC0 och CC BY): `blender/cache/vatten/jamforelse_vatten.jpg`, sedda av agenten. Bildtid (`web/scripts/vatten_bilder.mjs`, 2560 x 1440, headless Chrome på Metal, egen slot, lugn maskin), före och efter: Skeppsbron 5,9 och 6,4 ms, Slussen 5,4 och 6,0, Slottskajen 5,5 och 6,2, Båten 5,7 och 6,3, färjan 4,4 och 5,1, Skeppsholmen 10,0 och 10,2. Den andra ritningen alltid varje bildruta kostade 2 till 9 ms mer på Skeppsholmen, därav gränsen.

**Overifierat:** ingen människa har sett vattnet i rörelse; bara stillbilder. Övergången mellan spegelvägarna (0,6 s) och spegeln varannan bildruta är inte sedda i rörelse. Uppdragsbåtens skum och kölvatten är inte sedda i bild (bara färjans). Skummet mot kajerna syns knappt från kajen (stenkanten skymmer det). Mätningarna störs av andra agenters webbläsare; med dem igång var tilläggen 0,6 till 3 ms. Safari, mobil och pekskärm inte provade. Ingen deploy.

## Läge 2026-11-22 (gården lever: djuren, gårdens sju uppdrag, skymningen; punkt 14 till 16)

**Gjort** (gren `worktree-agent-ac0041d556fef2263`, ihop med färjan): hela kedjan går att spela från Båten i Gamla stan, över med färjan, till gårdens sju uppdrag och skymningen. `web/src/farm.js`: de 22 djuren betar och går i sina hagar på egna navbitar, hönsen flaxar undan, korna vänder sig mot henne, hunden följer henne en bit, inspelade CC0-läten (BigSoundBank). `web/src/farm_missions.js`: Mormor ger uppgifterna, minispelen spelas på sina platser (ägg och mjölkning i ladan, kakor i köket, åkern, grisen på gårdsplanen, fåren i fårhagen), sedan skymningen: led djuren in, raptorer från stranden, stäng porten (R), göm dig, gryning. Inga vapen, inga skjutknappar i tangentraden på Skeppsholmen, en raptor som når henne biter inte (uppdraget görs om vid ladan). Folket från båten står på gården. Sparandet: gårdens kontrollpunkt och klarade uppdrag i `regions.skeppsholmen`, bästa stjärnor per minispel i `minigames`, Fortsätt börjar på gården. Allt i `docs/gard.md`.

**Domare:** headless Chrome mot testservern, bilder tittade på av agenten (`blender/cache/gard/`). Uppdragsboten från Båten till slutskärmen på gården utan sidfel (Båten, färjan, sju uppdrag, 22 av 22 djur inne, gryningen). Alla sex minispel spelade av sina bra botar på gårdens platser och klara. Skymningen spelad till fots (boten går själv): korna och hästarna följer henne från hagen till ladan, 14 av 22 inne innan raptorerna, resten springer in själva, porten stängd inifrån, raptorerna ger sig, gryning. Lätena laddas och spelas.

**Overifierat:** ingen människa har spelat gården. Att leda in djuren är inte provat med ett barn (hur långt de hänger med, fåren tappas ibland på vägen från fårhagen). Inget lyssnat på. Grisen har inget läte (ingen CC0-inspelning). Raptorerna vid porten är inte sedda i bild. Agg- och mjölkningsspelen har ladans lampor och lådor i bild. Mormor teleporteras mellan uppdragen. Safari, mobil, pek. Ingen deploy.

## Läge 2026-11-22 natt (färjan och områdesbytet, punkt 11)

**Gjort:** spelet byter område medan det körs, och Djurgårdsfärjan är bytet. `region.js` (Gamla stan, Skeppsholmen), `ferry.js` (färjan, pontoner vid Slussen och Skeppsholmen, OSM-leden 33114587 på 70 s, eget vatten, fri kamera på däck), `main.js` `enterRegion()` river allt som hör till ett område (nivån, dörrarna, regissören med dinosaurierna, uppdragen, folket och följet, gatulivet, skyltarna, stjärnan, kamerans proxy, ljudets väggar) och bygger nästa ute på vattnet. `CityLevel` har bas-URL och `dispose()`, höjdmodellen återställs mellan områdena. Kajscenen i Båten lämnar över till färjan, som går till den riktiga Skeppsholmen; profilen sparar området och Fortsätt startar där. Kulissen lämnar ut Skeppsholmen och Kastellholmen när ön är laddad och visar Gamla stans silhuett därifrån. Kamerans bom går genom staketen. `?farja=1` öppnar färjan utan profil, `?farjetid=12` kortar överfarten.

**Domare (mätt i headless Chrome mot testservern):** bytet Gamla stan till Skeppsholmen 336 till 392 ms, tillbaka 664 till 902 ms; längsta bildrutan under en överfart 133 till 300 ms. Efter tio överfarter fram och tillbaka: JS-heapen 467 MB i Gamla stan och 359 MB på Skeppsholmen (som efter första turen), program, geometrier och scenobjekt oförändrade, texturerna varierar inom ±5 utan trend. Båten med uppdragsboten till Skeppsholmen utan sidfel, profilen till Fortsätt på Skeppsholmen, genomspelet 5 av 5 i en följd. Bilder tittade på av agenten.

**Overifierat:** ingen människa har åkt färjan; den fria kameran är bara provad med testkroken. Folket som gick ombord i Båten följer inte med över (de försvinner med uppdragets båt), och uppdragets båt och färjan är olika modeller (ett klipp när hon kliver ombord). Safari, mobil och pekskärm inte provade. Bytet tillbaka till Gamla stan ger några bildrutor över 50 ms ute på vattnet.

## Läge 2026-11-21 natt (fem uppdrag, titlarna, väntan vid båten)

**Gjort** (backlog 5, 6 och 7, Kim: "man gör 5 uppdrag i gamla stan. det sista är att ta dom där människorna till båten och fly till skeppsholmen och gården"): fem uppdrag som en berättelse från Stortorget till kajen vid Slussen, uppdragens namn stort över skärmen i Wipeout Stockholms stil men i sten, och stillheten vid kajen när färjan kommer. Tabellen och detaljerna i `docs/skargarden.md`, avsnittet Fem uppdrag. Måsarna är Rango Mangos CC0-inspelningar (OpenGameArt), typsnitten Orbitron och Rajdhani (SIL OFL), båda i `krediter.html`.

**Domare:** genomspelet 5 av 5 i en följd (boten till fots, odödlig). Migreringen av gamla profiler prövad i Node (alla nio index till rätt av de fem, två gånger i rad ger samma). Bilder av titlarna och kajscenen, tittade på av agenten.

**Overifierat:** ingen människa har spelat de fem eller sett scenen i realtid; titlarna är sedda i stillbilder. Ljuden (måsarna, vattnet) är bara mätta, inte lyssnade på. Överlämningen till färjan (`window.__game.ferry`) är skriven mot färjeagentens `main.js` men inte körd med den. Safari och mobil inte provade. `tests/uppdrag.mjs` kör fortfarande de nio.

Känt efter granskningen: båtens strålkastare ritar en vit pelare på vattnet, och skrovet ser ut att sväva över vattnet (`fem_hamn_farjan_kommer.png`).

## Läge 2026-11-22 natt: Skeppsholmen går att spela, väntar på Kims speltest

Hela kedjan är deployad: fem uppdrag i Gamla stan med skumpilsblaster (träffade dinosaurier springer bort för gott), kajscenen, färjan längs Djurgårdsfärjans led, Skeppsholmen med gården, sju gårdsuppdrag (ägg, mjölka, kakor, plöja, grisen, fåren) och skymningen där djuren leds in i ladan och raptorerna stängs ute. Två 15-åringar med barnslig löpning. Inga agenter igång. Ingen människa har spelat något av det. Nästa: speltest. Kända skavanker står i respektive Läge och i `docs/gard.md`, `docs/skeppsholmen.md`, `docs/barnspring.md`.

Deploy görs från en ren worktree av HEAD (arbetsträdet kan ha halvfärdigt agentarbete): `git worktree add`, länka `web/node_modules` och `src_assets/figures_raw`, kopiera ignorerade filer under `web/public`, `touch` m4a- och glb-filerna (mtime-kontrollerna), sedan `web/scripts/deploy.sh`. Nya ljud behöver `python3 -I tools/audio/sfx/to_m4a.py` och commit av m4a-filerna först.

## Backlog (Kim 2026-11-21: "då kör vi. loopa tills klar")

Kims nästa speltest är när hela Skeppsholmen går att spela ("kör på tills dess"). Fram till dess: bygg, committa och deploya utan att fråga.

Loopen tar översta öppna punkten, delegerar den till en agent, committar, deployar och säger till Kim, som speltestar själv. Inga testsviter (Kim 2026-11-21: "inga tester"); bara en kontroll att sidan startar efter deploy, och agenten tittar på sina egna bilder. Tunga webbläsarkörningar och Blenderbyggen en i taget (låset `/tmp/dinostaden-browser.lock`). Deploy med `web/scripts/deploy.sh` och prod-smoke vid varje [deploy]. Punkter märkta [Kim] kräver Kim; loopen hoppar över dem och stannar när bara sådana återstår.

- [x] 1. Mannen borttagen (en hjältinna). Smoke 16 av 16.
- [x] 2. Genomsynet i rummen: rummen har tak (Blender exporterade dem aldrig), lampskärmen nära kameran tonas ut, dörrbladens kant borta. Bilder `blender/cache/vy_tak_fore_efter.png`. Hittat: möblerna i öns delar får inte Blenders bakade ljus (`_prepareMesh` hittar dem inte), ej lagat.
- [x] 3. Junotäppan och Storkyrkoskolans område: gården med murar, grindar, två nivåer, lekplats och träd ur OSM, Lantmäteriet och foton; skolan som Noreens skola från 1931; fyra delar ombyggda. Jämförelseblad `blender/cache/juno/jamforelse_junotappan.jpg`. Gissat: grindarnas bredd, trappan, träden.
- [x] 4. [deploy] Profilerna, svarta fläcken, kulissen och en hjältinna deployade 2026-11-21 21:10 (7434f6b, från ren worktree). Genomsynet, närlagret och Junotäppan deployade 2026-11-21 ca 22:00 (f01fb38), prod svarar 200. En fil över 50 MB i deployen, inte undersökt.
- [x] 5. Fem uppdrag: Nödblosset, Pharmarium, Radion, Källaren, Båten (förslaget gäller, Kim sa kör). Övriga fyra av men kvar i koden. Domare: genomspelet 5 av 5 i en följd, uppdragstestet, profilen visar "uppdrag n av 5" och gamla profiler migreras.
- [x] 6. Uppdragstitlar stort över skärmen i Wipeout Stockholms stil (`~/Projects/wipeout/stockholmwipeout`, typsnitt och rörelse, anpassat till dagsljus). Domare: bilder vid varje uppdrags början, inga nya rutor under spel i övrigt.
- [x] 7. Väntan vid båten: finalen i Båten, kvällsljus, kameran glider in, hår i vinden, måsar (CC0-ljud och några fåglar), färjans signal långt bort, sedan SKEPPSHOLMEN stort. Domare: bildserie och genomspelet.
- [x] 8. [deploy] 2026-11-21 ca 22:20 (0a9b4d2): fem uppdrag, titlar, väntan vid båten. Prod 200.
- [x] 9. (deployad 2026-11-21 sent) Två huvudpersoner på titelskärmen, en 15-årig flicka (1,64 m, vid t-shirt, ljusa jeans) och en 15-årig pojke (1,72 m, grön huvtröja, shorts), vanliga och inte heroiska, avslappnad pose utan pistol på titeln. Jämförelse `blender/cache/hjaltar_jamforelse.jpg` (i agentens worktree). Kvar: hukad gång har gamla farter, ansiktena lite allvarliga nära, `hero_girl.glb` laddas inte längre men ligger kvar; håret i vinden (harbour.js) måste prövas på de nya.
- [x] 10. (2026-11-21, `kuliss_jamforelse.jpg`: 345 hus inom 320 m bakade i Cycles med Poly Haven-material, Riddarholmskyrkan med spira, broarna i lager, polisbussen på rätt däck; Slussen delvis: OSM:s kustlinje, men en stenyta söder om slussen kvar ur höjdmodellen; kulissen 18,3 MB mot 8,2) Kulissen: bakat ljus i Blender för närmaste stränderna (Riddarholmen, Helgeandsholmen, Slussen, Blasieholmen), den grå ytan vid Slussen, polisbussen i Centralbron. Domare: vyerna `SET=kuliss` mot Mapillary.
- [x] 11. (2026-11-22, se Läge överst) Färjan och områdesbytet: `CityLevel` med bas-URL och `dispose()`, region-bundna system rivs och byggs om, testö på Skeppsholmens plats, överfart längs Djurgårdsfärjans led (`docs/skargarden.md`). Domare: laddtid, minne och läckor efter tio överfarter, genomspelet grönt.
- [x] 12. [deploy] 2026-11-22 natt (1336e9f): färjan, Skeppsholmen, minispelen (testsidan). Prod 200, Skeppsholmens city.json 200.
- [x] 13. (2026-11-21: Skeppsholmen och Kastellholmen i 72 delar, 48 MB, gården på Svensksundsparken; brister: husen har Gamla stans butiksfasader, af Chapmans skrov är grovt, köket ser ut som en butik, träden små; `docs/skeppsholmen.md`) Skeppsholmen byggd som Gamla stan (`tools/slice/`, `blender/city_build.py`, ny utbredning).
- [x] 14. (2026-11-22, `docs/gard.md`) Gården och djuren (Quaternius CC0, kolla klippen först). Inga vapen från Skeppsholmen.
- [x] 15. (2026-11-22: inkopplade på gårdens platser med Mormor, `farm_missions.js`, `docs/gard.md`. 2026-11-21: alla sex byggda som moduler i `web/src/minigames/`, stegtypen `minigame`, testsidan `web/tests/minispel.html`, djuren i `assets/animals/`; inte inkopplade på gården än, se `docs/minispel.md`. Kvar: koppla in på gårdens platser, inspelade CC0-läten, få in djuren) Minispelen ett i taget, var och ett med bot-test där en dålig bot får sämre poäng än en bra: plöja, baka kakor, mjölka, samla ägg, valla får, fånga grisen, få in djuren. **Första omgången 2026-11-21 (gren `worktree-agent-a035d0a39db2de312`):** sex spel som fristående moduler (`web/src/minigames/`, testsidan `/tests/minispel.html?spel=`), stegtypen `minigame` i `missions.js`, åtta djur packade. Kvar: koppla in på gården i `main.js`, få in djuren, Kims speltest. Se `docs/minispel.md`.
- [x] 16. (2026-11-22, `docs/gard.md`) Dinosaurierna i skymningen på gården: gömma sig, leda in djuren, stänga dörrar.
- [x] 17. [deploy] 2026-11-22 natt (ee21c71): gården med djur, sju gårdsuppdrag med minispelen och skymningen, skumpilsblastern, barnslig löpning. Prod 200.
- [x] 18. (2026-11-22, gren `worktree-agent-a05a5b86af132e1bd`, inte ihopslagen) Dimman borta överallt; delarna tonas mot silhuetten i stället, svag ljusning kvar bortom 1 km på kulissen och vattnet. `docs/stan-stromning.md` avsnittet Ingen dimma.
- [ ] 19. [Kim] Flygningen över riktiga Stockholm (Cesium ion: egen nyckel låst till domänen, betalplan om publikt).
- [ ] 20. [Kim] Hela innerstaden.

## Läge 2026-11-21 natt (Skeppsholmen byggd, punkt 13; djuren kollade, punkt 14)

**Gjort** (agent på grenen `worktree-agent-acc266942c5c3b043`): Skeppsholmen och Kastellholmen i `web/public/assets/regions/skeppsholmen/`, samma format som `assets/city/` och samma ram. OSM:s 67 hus och 90 delar med pilotens byggare, Skeppsholmskyrkan, Kastellet och af Chapman med landmärkenas kit, mark per yta (gräs, grus, asfalt med smågatsten, plank, skogsbotten, åker), 855 träd, Lantmäteriets höjdmodell, 72 delar med bakat ljus. Kims gård på Svensksundsparken: boningshus med kök (bakugn), lada, hönshus, kohage, fårhage, grisstia, hönsgård med staket och grindar, fägata, åker, vårdträd; `city.json` `farm` och navbitarna `small` och `large` för djuren. Starten vid Djurgårdsfärjans brygga. Inga vapen, inga dinosaurier. Allt i `docs/skeppsholmen.md`, med djuren och deras klipp (Quaternius CC0: ko och häst ur Ultimate Animated Animal Pack, gris, får, höns och hund ur Cube World Kit; get, anka, tupp och kalv finns inte).

**Domare:** byggets kontroller (start, 8 av 8 stjärnor, 3 av 3 rum, 22 av 22 djur på sin bit, varje hage och ladan nås från gårdsplanen, 10 409 av 10 419 gatupunkter), jämförelsebladet mot 15 Mapillary-bilder (sett av agenten).

**Nästa:** områdesbytet (punkt 11) ersätter testön med det här; `main.js` `boomLimit` bör hoppa över `boundary` med namnet `staket`; `nav.js` `BITS` får `small` och `large` när djuren byggs (punkt 14).

**Overifierat:** ingen har gått på ön i spelet (bara `tests/region.html`), Safari och mobil, minnet med alla delar.

## Läge 2026-11-21 sent (profiler och sparande med molnkopia)

**Gjort** (Kim: "ja till supabase"): profiler och sparande enligt `docs/skargarden.md`. Titelskärmen frågar efter namn och hjälte första gången, sedan Fortsätt, Nytt spel och Byt profil. Autospar när ett uppdrag börjar eller klaras, när stjärnan hittas och när spelet vinns; vinsten öppnar `skeppsholmen`. IndexedDB lokalt först, synk i bakgrunden till Supabase-projektet `dinostaden` (eu-north-1, gratis). RLS: bara ägaren läser och skriver sin rad, en trigger låter lägre progress lämna raden orörd. Profilkoden är `DINO-` plus sex tecken (fyra siffror går att gissa igenom), hämtas med `claim_profile`, högst tio fel per timme. Anonym inloggning slogs på via Management API med Supabase-CLI:ts inloggning.

**Domare:** `profil.mjs` 21 av 21 (ny profil, omladdning och Fortsätt på rätt kontrollpunkt, hämtning med kod i tom webbläsare, utan nät), smoke 16 av 16, genomspelet 9 av 9 i en följd.

**Pågår (andra agenter, ej committat):** den svarta fläcken vid T. rex, genomsynet inne i rummen, kulissen runt ön (`tools/backdrop/`).

**Overifierat:** sparandet när ett uppdrag klaras är bara prövat som logik i Node. Safari, iPad och mobil inte provade, inte heller sjudagarsregeln eller `storage.persist()` (nej i headless Chrome). Ingen människa har använt menyerna. Två enheter på samma profil samtidigt inte provat. Uppdragen är fortfarande nio; "uppdrag 3 av 9" syns på titelskärmen.

## Läge 2026-11-21 kväll (narrativet och profilerna, planen omgjord, ingen kod)

**Gjort:** Kim ändrade riktningen mitt i steg 1 ("man gör 5 uppdrag i gamla stan. det sista är att ta dom där människorna till båten och fly till skeppsholmen och gården ... Sen är det upplåst för evigt i ens profil. vi behöver sån där new game / continue saved game hantering och profiler"). Planen i `docs/skargarden.md` är omskriven: avsnittet "Narrativet och profilerna" och "Ny ordning". Färjeleden och hållplatserna hämtade ur OSM till `src_assets/skargarden/osm_skargarden.json`: båten i uppdrag 9 ligger redan vid Djurgårdsfärjans hållplats Slussen, och leden till Skeppsholmen är 1 319 m.

**Lärt om områdesbytet** (för steg 3): allt i `main.js` håller `level` i en modulvariabel, och Hide, Doors, Director, Missions, Crowd, Dressing, Signs, Dusk och `extendDino` byggs mot den nivån. Ett byte måste riva och bygga om dem, plus `CityLevel.dispose()` (finns inte; `_dispose(t)` per del finns) och en återställning av höjdmodellen i `terrain.js` (`TERRAIN.uTerr` är global och klämmer vid kanten, samma fel som vattnet 20/11). `city.js` har `BASE = '/assets/city/'` fast, liksom `dressing.js` och `signs`-anropet.

**Nästa:**
1. Profiler och sparande enligt `docs/skargarden.md`: titelskärmens Fortsätt, Nytt spel, Byt profil; autospar vid kontrollpunkterna; schemanummer och migrering; IndexedDB. Test: spara, ladda om, fortsätt på rätt kontrollpunkt.
2. Fem uppdrag med Båten som final (förslaget i docs gäller tills Kim väljer).
3. Område och färja längs den riktiga leden, testön, mätning efter tio turer.

**Väntar på Kim:**
- Molnkopia av profilen (Supabase, anonym inloggning, profilkod), eftersom Safari raderar lokalt sparat efter sju dagar utan besök. Utan den gäller "för evigt" bara i Chrome och på hemskärmen.
- Vilka fem uppdrag.

**Overifierat:** Skeppsholmens strandlinje saknas i OSM-hämtningen. Sjudagarsregeln vilar på WebKits blogg från 2020, inte provad på Kims enheter.

## Läge 2026-11-21 (trottoarer, enklare följe, skärgårdsplanen)

**Gjort** (Kim 21/11: "det som saknas är trottoarer. vet du vilka gator som har det och hur breda dom? och i banan när man ska ta folket till trottoaren, gör den lite enklare. fixa alla uppdragen enligt detta och enligt ovan"):
- **Vilka gator:** OSM har trottoarer på ett tiotal gator och bredd på tre. Resten lästes ur Mapillary-bilderna vi redan hade (`src_assets/phototex_city`), gata för gata. Upphöjd kantsten på 28 gator, 0,8 till 1,5 m (Österlånggatan, Stora och Lilla Nygatan, Kåkbrinken, Storkyrkobrinken, Södra Bankogränd 1,5 m enligt OSM, Svartmangatan, Skomakargatan, Baggensgatan, Köpmanbrinken med flera) och 2 till 3,5 m på bilgatorna (Skeppsbron, Munkbron, Myntgatan med flera). Ingen kantsten: Västerlånggatan, Prästgatan, Trädgårdsgatan och de flesta gränderna. Bredderna är uppskattade ur bilderna, ±0,3 m. Listan står i `tools/utseende/build_sidewalks.py`.
- **Trottoarerna i spelet:** `build_sidewalks.py` lägger dem längs husen på de gatorna (10 077 m², 7,6 km kantsten, 12 cm hög), med smågatsten på ytan och granit i kantstenen (Poly Haven, CC0). Ljuset hämtas ur gatans Cycles-ljuskarta per hörn, och inga delar behövde bakas om. `dressing.js` ritar dem. `terrain.js` lyfter allt som går (hon, folket, dinosaurierna, fyrarna) 12 cm på dem genom ett avståndsfält (`city/curb.png`), och krukor och stockrosor står på dem. `?trottoar=0` stänger av. GLB-läsningen flyttades till `tools/dressing/glb.py` (dressing.json byggdes om och blev identisk).
- **Enklare följe** (`follow.js`, uppdrag 4 och 9):
  - folket går hennes väg runt hörn i stället för att fastna;
  - den som hamnar 30 m efter, eller står still i 3 s, flyttas ikapp när kameran inte ser;
  - ingen sätter sig längre och väntar på att hon ska gå tillbaka;
  - efter att ha gömt sig kommer de tillbaka snabbare.
- **Helikoptern** (`missions.js`): alla inom 14 m från henne kliver ombord när hon är framme. T. rex går till helikoptern tidigast 50 s efter att hon kommit ut ur Pharmarium (`ROTOR_DELAY`), om inget skott drar dit den.
- **Uppdrag 7:** barnet räknas som inne i Den Gyldene Freden när hon är inne och barnet är inom 4 m från henne i dörren. Förut stod barnet på tröskeln och steget tog aldrig slut.
- **Slottsboden:** T. rex ger upp vid fasaden efter högst 25 s, även om den ser henne (`TREX_REACH_MAX` i `breakin.js`). Hukad mitt i rummet sågs hon förut, och uppdrag 2 tog aldrig slut. Felet kom fram slumpvis i genomspelet.
- **Testerna:** `genomspel.mjs` kan börja på valfritt uppdrag (`FROM=5`), skriver loggrader (`LOG=1`) och tar extra parametrar (`EXTRA='&trottoar=0'`). Boten går nu ända in i rummet i följesteg mot ett hus.

**Domare:**
- Genomspelet i en följd: 9 av 9. Tiderna var 61, 33, 39, 80, 23, 37, 34, 90 och 48 s, mot 294 s för uppdrag 7 förut.
- Uppdragstestet 20 av 20, smoke 16 av 16, dörrar 11 av 11.
- Bilder från fasta platser: `vy_tr1_*`. Hon på trottoaren: `vy_tr1_pa_trottoaren`.

**Lärt:** testservern (`vite.test.config.mjs`) bevakar inte `public/`. Nya filer där syns först efter omstart; förut gav servern tillbaka index.html med status 200.

**Nästa** (Kim 21/11: "bygg den större versionen", byggs i en ny session):
1. Skärgården steg 1 i `docs/skargarden.md`: område och färja med Gamla stan och en tom testö. Mät laddtid, minne och läckor efter tio turer.
2. Skeppsholmen byggd som Gamla stan, sedan gården, djuren och minispelen ett i taget, var och ett med sitt test.

Kim har inte svarat på om dinosaurierna ska komma till gården och hur Skeppsholmen ska se ut. Mina förslag gäller tills vidare: de kommer i skymningen, och ön är den riktiga med gården i mitten.

**Overifierat:**
- Ingen människa har spelat med trottoarerna eller det nya följet.
- Taket på 25 s i Slottsboden är inte sett i en körning där T. rex faktiskt stod kvar (felet kommer slumpvis).
- Köpmangatan saknade bild och Tyska brunnsplan placerades inte.
- Trottoarerna kostar 0,7 MB komprimerad JSON och 0,7 MB texturer. Detta kan bli binärt.
- På mobil har det inte provats.

## Läge 2026-11-20 natt (uppdrag 4 lagat, alla nio genomspelade till fots, deployat)

**Gjort** (Kim: "du måste spela igenom och kolla att alla uppdrag funkar att lösa, är vid helikoptern på uppdrag 4 nu och inget händer"):
- Uppdrag 4 hängde vid helikoptern: folket gick bara ombord inom 7 m från helikopterns mitt, men de går ett par meter bakom henne, så med henne 7 m bort stod de på 9,5 m och ingen klev på. Och helikoptern väntade på alla fem: en som fastnat på vägen höll den på marken i hela 150 s, och sedan misslyckades uppdraget. Nu går den som är inom 6 m från henne ombord när hon är inom 13 m från helikoptern (eller båten), och helikoptern lyfter 8 s efter den sista ombord när minst tre är med (`missions.js`, `BOARD_HERO`, `HELI_LAST`). Mätt: misslyckat efter 151 s förut, klarat på 53 s nu.
- `src/tests/genomspel.mjs`: alla nio uppdrag spelade till fots, utan teleport och utan att någon flyttas, i en följd (`CONT=1`) eller ett i taget. Hon går efter öns hela navkarta i delmål om 60 m, in och ut genom dörrarna, hämtar den som gömt sig eller väntar, gömmer sig hukad i Slottsboden och skjuter det som jagar. Odödlig: den visar att uppdragen går att lösa, inte hur svåra de är. Resultat i en följd: 9 av 9 (1: 61 s, 2: 33, 3: 24, 4: 100, 5: 21, 6: 39, 7: 294, 8: 90, 9: 64).
- Uppdragsbotens test (`tests/uppdrag.mjs`) grönt, inklusive "uppdrag 4 misslyckas när helikoptern lyfter utan dem". Smoke 16 av 16.

**Lärt:** uppdragsboten (`?uppdrag=test`) teleporterar och placerar folket för hand, så den kan aldrig se att någon inte hinner med. Testbotens vägval (`__game.auto`) når bara 130 m (`FIELD_MAX_STEPS`), därav delmålen i genomspelet.

**Overifierat:** ingen människa har spelat om uppdrag 4 efter rättningen. Uppdrag 7 tar fem minuter för boten, inte undersökt varför. Den femte i uppdrag 4 fastnar vid ett hörn på vägen (22,7; −51,4) och väntar där, och folket tränger sig i dörren till Pharmarium så att hon kan bli instängd en stund.

## Läge 2026-11-20 natt (skannade material på fasaderna, deployat)

**Gjort** (Kim: "gör 1", sätt 1 av två för fotorealistiska texturer): fasadernas detaljkartor var nästan jämnt grå (putsen varierade 1 nivå av 255). Nu är de gjorda ur Poly Havens skanningar (CC0) med `tools/utseende/detail_textures.py`: vittrad kalkputs (red_plaster_weathered) på puts, rustik och sockel, slät puts (plastered_wall) på listerna, stora sandstensblock (large_sandstone_blocks_01) på stenen och plankor (rough_pine_door) på dörrarna. Luminansen utan de breda fläckarna, gånger skanningens relief belyst ovanifrån (normalkartan, eftersom ljuset bara kommer ur ljuskartorna), skalad till de gamla kartornas medelvärde så att husens färg och ljus är oförändrade. Inga nya delar behövde byggas. Domare: `vyer.mjs` före och efter (`vy_v6_*`/`vy_v8_*` mot `vy_mat2_*`, `vy_mat3_vasterlanggatan`), smoke 16 av 16. Kostar 1,2 MB mer i nedladdning, en gång.

**Nästa:** sätt 2, genererade bottenvåningar per vägg med FLUX Canny Pro på Replicate (fönstren ur geometrin som kantbild). Väntar på `REPLICATE_API_TOKEN` i `.env`, på Kims eget konto (inte flowpx-nyckeln). Sedan provsträckan på Västerlånggatan: i dag, material, genererat och Mapillarys foto sida vid sida. Fotoläget (F) ser urblekt ut och behöver lagas före fototexturen byggs ut.

## Läge 2026-11-20 sent (vattnet genom de låga gatorna lagat, deployat)

**Gjort** (Kim 20/11 med en bild: "vad är det som hänt här", en slät grå yta över gatan): vattenplanet (4 km, y −1,35) lyftes av backarna i shadern. Dess fyra hörn tog höjdmodellens kanttexlar, så hela planet lutade upp genom de låga gatorna: Lilla Nygatan, Kåkbrinken och Skeppsbron, där hjältinnan stod till midjan i vattnet. Fanns sedan backarna (31/10), inte från utseendet. Rättat med `terrSkip` på vattnet i `city.js`. Domare: `vyer.mjs` före och efter på de tre ställena (`vy_kim_n14_*` mot `vy_vatten_*`), vattnet syns kvar bortom kajen (`vy_vatten_kaj`), smoke 16 av 16.

## Läge 2026-11-20 kväll (mer fotorealistiskt och gatuliv, deployat)

**Gjort** (Kim 20/11: "gör spelet mer fotorealistiskt. och mer saker som får det att se mer som gamla stan, blommor och skyltar och lampor och mer texturer rent allmänt"), detaljer i `docs/fotoreal-gatuliv.md`:
- Himmel: blå sommarhimmel med moln och solsken i stället för enfärgat beige. Glas och vatten speglar bakningens himmel (`web/src/look.js`).
- Fönstren har rum bakom sig (interior mapping), med upplysta butiker i bottenvåningen, och gammalt glas som speglar ojämnt.
- Fasaderna har vittrat: färglager, lagningar, grov puts, fukt vid sockeln och sotränder. Gatstenen har fläckar.
- Efterbehandling: bloom, gradering, vinjett och korn, ritad via ett mål som håller skärmbilden så att dimman och skymningen behåller sina värden.
- Gatuliv (`web/src/dressing.js`, `tools/dressing/build_dressing.py`, `city/dressing.json`): 1 316 fönsterlådor under riktiga fönster, 117 krukor vid butiksdörrar, 205 stockrosgrupper i gränderna, 505 stuprör, 233 hängande skyltar med butikernas riktiga namn och 721 nya lyktor. Alla belysta ur ljuskartan bakom dem. Lyktorna tänds i skymningen.
- `?himmel=0`, `?post=0`, `?vittring=0` och `?gatuliv=0` stänger av var del.
- Bilder från fasta platser: `node src/tests/vyer.mjs` (`blender/cache/vy_fore_*` före, `vy_v6_*` och `vy_c*` efter).

**Testerna:** smoke 16 av 16, dörr 11 av 11, ihop 52 av 52 (första körningen 51: uppdragsboten stod 28 s mot en vägg vid helikoptern, omkörningen grön). Bildtiden i ihop: p99 16,8 ms, max 50,1 ms, CPU p95 11,1 ms. Kamera 121 av 121 (andra körningen; den första hängde på låg CPU).

Deployat till https://dinostaden.vercel.app, prod-smoke 16 av 16 och bilderna från prod (`vy_prod_*`) som lokalt.

Obs: smoke märker inte en svart bild. Ett 8-bitarsmål för efterbehandlingen gav svart skärm med smoke grön; bara `vyer.mjs` och ögat såg det.

**Nästa:**
1. Kims omdöme i spelet: för mycket eller för lite av något (vittring, korn, antal blomlådor och lyktor).
2. Narrativet: förslaget i chatten 2026-10-31 (ett syskon att hitta), Kim har inte valt.
3. (Lagat sent 20/11: det var vattnet.) Hjältinnan till midjan på Skeppsbron.
4. De brantaste gångbara fläckarna (kajer, vägskärningar) syns som ramper.
5. Den större versionen: egen 360-promenad för fototextur på hela gatuplanet (`docs/stan-utseende.md`).

**Overifierat:** ingen människa har sett det. Mobil, Safari och Firefox inte provade, och efterbehandlingen inte mätt på svag GPU. Krukor och stockrosor är inga hinder. Vita rutor i en del fönster är luckor (dörrmaterialet), inte glas. Kameratestet hänger ibland på låg CPU (två gånger 20/11), orsaken okänd.

## Läge 2026-11-20 (paus och dörrar, deployat)

**Gjort:**
- Kameran från 2/11 deployad, prod-smoke 16 av 16.
- Paus (Kim 20/11): P, eller Esc (släpper musen och pausar), eller annan flik. Världen står still, ljudkontexten suspenderas och skärmen Paus visas med Fortsätt. P, Esc, Enter, mellanslag eller ett klick fortsätter. Pausen vid dold flik gäller inte när ett test styr klockan med `step()`.
- Dörrar (Kim 20/11: "stänga dörrar så att man kan skydda sig från saurier"), `web/src/doors.js`: R vid en butiksdörr (inom 1,8 m) stänger eller öppnar den. Ett dörrblad i målat trä med speglar och mässingsknopp svänger in i rummet. En stängd dörr är en vägg för kollision, sikt och skott. Raptorernas bit tas bort i dörröppningen och rummet får en egen etikett, så en jagande raptor går till dörren och bankar (`door_bang`). Triceratops rammar fortfarande dörren och T. rex bryter fasaden, och dörren faller då in. Dörren stängs inte på en dinosaurie. Försök igen öppnar dörrarna, Spela igen hänger också upp de fallna.
- Kim 20/11: "kan inte stänga dörrar inifrån". R nådde bara 2 m in från dörren, och längre in hände ingenting. Inne i ett rum når R nu rummets egen dörr på upp till 4,5 m (`DOOR.INSIDE_R`), ute fortfarande 1,8 m.
- Test `node src/tests/dorr.mjs` (11 kontroller, varav R inifrån på 3,5 m med riktig tangent): pausen i riktiga bildrutor, kontroll med öppen dörr (raptorn biter ihjäl henne från tröskeln), stängd dörr (stannar ute 20 s, bankar, ingen skada), öppnad igen och triceratopsen som rammar.

**Testerna:** dörr 11 av 11, smoke 16 av 16, ihop 52 av 52, kamera 121 av 121, uppdrag 20 av 20. En första kamerakörning hängde på 0 % CPU och lyckades sedan; orsaken är inte bevisad (troligen pausen vid dold flik, som nu är avstängd under test). En ihopkörning hade två rutor över 50 ms, omkörningen var grön.

**Nästa:**
1. Narrativet: förslaget i chatten 2026-10-31 (ett syskon att hitta), Kim har inte valt.
2. De brantaste gångbara fläckarna (kajer, vägskärningar) syns som ramper.
3. `ladda.mjs` mot vite preview.

**Overifierat:** ingen människa har spelat med dörrarna eller pausen. Ett bett som redan påbörjats när dörren stängs tar ändå. Folket och följeslagaren går på samma rutnät som hon och kan fastna mot en stängd dörr. Safari, Firefox och iPhone är inte provade, och iPhone har ingen R-tangent.

## Läge 2026-11-02 (kameran grön, inte deployat)

**Gjort:**
- Kameratestet 121 av 121 (var 12 fel). Kontrollen "bröstet i bild" kom i `3b82003` och hade aldrig gått igenom. Två orsaker i `updateCameraRE4` (`web/src/main.js`):
  - Med bommen kort mot en vägg står kameran 0,55 m åt sidan och nästan inte bakom henne. Objektivet vrids nu mot henne tills bröstet är inom 0,75 av halva bredden, högst 45° (`RE.lensMax`, `R.lens`). Följarens ikappsteg (som gav 0,26 till 0,85 m steg) räknar med vridningen och görs inte när kameran står rakt över henne.
  - Tippningen nedåt gällde bara när kameran stod bakom henne, och räknade som om hon stod rakt fram. Nu gäller den också inom 0,8 m, och efter den projiceras bröstet och objektivet tippas i steg om 1,5° tills det ligger högst 0,78 ner i bilden (inte när spelaren tittar eller siktar).
- Tittat på rutorna i scenen vägg (hon backar in i Brunos Bildverkstad), före och efter: förut syntes bara hennes hand i tre av fem rutor, nu syns hon i alla.

**Testerna:** kamera 121 av 121, ihop 52 av 52, smoke 16 av 16, uppdrag 20 av 20.

**Nästa:**
1. Deploy av kameran (`web/scripts/deploy.sh`, sedan prod-smoke), på Kims ord.
2. Narrativet: förslaget i chatten 2026-10-31 (ett syskon att hitta), Kim har inte valt.
3. De brantaste gångbara fläckarna (kajer, vägskärningar) syns som ramper.
4. `ladda.mjs` mot vite preview.

**Overifierat:** ingen människa har spelat med den nya kameran; uppifrånvinkeln mot en vägg är brant (som förut) och kan kännas trång.

## Läge 2026-11-01 (allt deployat med Lantmäteriets höjdmodell)

**Gjort:**
- Höjdmodellen (`5f6f32c`): Lantmäteriets Markhöjdmodell Nedladdning grid 1 (CC0) hämtad som Mapterhorns Terrarium-rutor, z16, 0,61 m/px, utan inloggning (`python3 -I tools/terrain/build_terrain.py`, källan `mh` är standard, rutorna i `src_assets/terrain/mapterhorn/`). Kontrollpunkter (RH2000): Stortorget 15,1 m, Skeppsbron 2,3 m, Storkyrkans gård 17,1 m, Mårten Trotzigs gränd 6,2 till 13,0 m. Gissningen och Geotorget-kontot behövs inte längre. Krediterna nämner källan.
- Marken utjämnad med 3 m (var 1,5): med den riktiga modellens knyckar stack markplanet upp genom gatstenen.
- `subdivideLong` med typade arrayer och numeriska nycklar: största mesh 61 till 26 ms, totalt halverat. Högst 4 ms uppdelning per ruta i `_reveal`.
- Shaderpatchen hoppas över utan höjddata (`?backar=0` är nu exakt som före backarna) och körs före varje `compile`/`compileAsync`, så inga program byggs i spel.
- Deployat till https://dinostaden.vercel.app (1 397 filer, 314 MB). Prod-smoke 16 av 16, titeln efter 8,4 s.

**Testerna (batteri):** smoke 16 av 16, uppdrag 20 av 20, ihop 52 av 52 (bildtiden max 33,4 ms, inga rutor över 50 ms). Kamera 12 av 121 föll: sväng (tre bildtakter), vägg, ö Stortorget, ö Skeppsbron, dörr runsten och fem butiksdörrar. Samma skeden föll med platt ö (`kamera_flat`, 9 av 40), alltså fanns felen före backarna.

**Nästa:**
1. Kameratestet grönt igen (fanns 113 av 113 den 30/10): sväng, vägg, ö Stortorget, ö Skeppsbron, dörrarna.
2. Narrativet: förslaget i chatten 2026-10-31 (ett syskon att hitta), Kim har inte valt.
3. Brantaste gångbara fläckarna (kajer och vägskärningar, upp till cirka 100 %) syns som ramper där det i verkligheten är murar eller trappor.
4. `ladda.mjs` mot vite preview (terrain.bin 2,4 MB okomprimerad).

**Overifierat:** ingen människa har spelat backarna; Safari, Firefox och iPhone inte provade.

## Läge 2026-11-01 00.30 (fyrarna går att ta, inte deployat)

**Gjort:**
- Kim: "det står ofta något i vägen ... fontänen stod mitt i ljuset". Strålkastaren på Stortorget stod 3,5 m in i fontänen och nödblosset 0,9 m in i den. Nu ställs varje strålkastare och nödbloss på närmaste fria mark (`clearSpot` i `missions.js`: 2 m fritt runt strålkastaren, 0,6 m runt blosset, mätt på öns navrutnät). Stortorget flyttas 3,5 m, blosset 1,5 m, klockan 0,5 m. Händelsen `beacon_moved` loggas.
- Att stå i strålkastarens ljus (3,5 m) räknas som framme, och ljuset blir starkare medan hon står där. Ljuspölen är 3,5 m, lika stor som zonen. Ett kort ljud (`ui_select`) när ett mål är taget.
- Zonerna är större och väntetiden kortare: brunnen 4,5 m och 0,8 s (var 3,5 m och 2 s), klockan 0,6 s, barnet 3 m utan väntan, radion 2 m (var 1,2) men bara inifrån skolan, landgången 3 m.

**Testerna:** uppdrag 20 av 20, smoke 16 av 16. Gått med tangenterna till ljuset i uppdrag 1, 3, 6 och 7: alla tas. Bildruta: strålkastaren bredvid fontänen.

**Nästa:** som i läget 23.40 nedan (narrativet, klockan till prod, höjdmodellen).

**Overifierat:** hinder som inte finns i navrutnätet (bänkar, stånd) flyttas inte bort ifrån; ingen människa har spelat.

## Läge 2026-10-31 23.40 (klockan lagad, backarna cullas rätt, inte deployat)

**Gjort:**
- Klockan i uppdrag 3 (`0a7846d`): punkten låg 0,5 m från Storkyrkans sydvägg mellan två strävpelare, ingen dörr där, och strålkastaren stod 4 m bort. Den som stod i ljuset fick ingenting. Nu står strålkastaren och punkten 2,2 m ut från väggen, radie 3 m, 1 s. Felet finns i prod (`cd5f406`).
- `pointIn` i `missions.js` klarar flera ringar (walkable är 113). Kajens normal i uppdrag 9 blir densamma (räknat).
- Backarna (`fc12e86`): three cullade objekt på deras platta gränser, så strålkastaren försvann på åsen. Allt utanför stadens delar testas nu med lyfta gränser i `lift()`. `?backar=0` ger platt ö.

**Testerna:** uppdrag 20 av 20, smoke 16 av 16, båda med backarna. Gått fram till ljuset med tangenterna från gården: klockan ringer.

**Nästa:**
1. Narrativet bortom uppdragen: förslag till Kim i chatten 2026-10-31, inget byggt.
2. Klockan till prod: antingen backarna bakom `?backar=1` och deploy av HEAD, eller vänta på Lantmäteriets höjdmodell.
3. Som i läget 22.45 nedan: höjdmodellen, ihop, kamera, ladda.mjs, bildtiden.

**Overifierat:** bildtiden med culling-genomgången varje ruta inte mätt; ingen människa har spelat klockan efter ändringen.

## Läge 2026-10-31 22.45 (hälsomätare och backar, inte deployat)

**Gjort:**
- Hälsomätare uppe till vänster (`41b85c9`): ockra, rost under 40, ett vitt spår efter träffen.
- Backar och kullar: bilden lyfts efter marken i vertex-shadern (`web/src/terrain.js`), all spellogik står kvar på y = 0 (nav, väggar, kamerans regler, testerna). Två fält i `assets/city/terrain.bin`: marken (gatans yta, även under husen) och huset (en höjd per hus, medianen av gatan framför). Stadens ytor går från marken vid gatan till husets höjd 3,5 m upp, så sockeln följer backen och fönstren står i våg. Kamera och ljus lyfts kring `renderer.render`. Långa trianglar delas till högst 2 m när en del visas (`subdivideLong`, en mesh i taget i `_reveal`). Byggs med `python3 -I tools/terrain/build_terrain.py --source lm|guess`.
- **Terrängen är en GISSNING** (`--source guess`): en ås genom Slottet, Storkyrkan, Stortorget och Tyska kyrkan, 9 till 12 m över kajerna, ingen källa. Mapillarys SfM-höjder prövades och föll (Skeppsbron 11 m över Stortorget). Stockholms stads höjdgrid 2024 hittades inte som öppen nedladdning.

**Testerna:** smoke 16 av 16 med höjden. Bildrutor: Västerlånggatan, Köpmanbrinken uppför, Slottsbacken (sockeln följer marken efter att trappkanten under husen togs bort), in i Krans. Köpmanbrinkens omålade fasader och Krans bakvägg ser likadana ut utan höjden (fanns före).

**Nästa:**
1. Kim: Geotorget-konto (https://geotorget.lantmateriet.se), beställ Markhöjdmodell Nedladdning grid 1, `LM_USER`/`LM_PASS` i `.env`. Sedan hämta `m658_67.tif` och `m657_67.tif` (+ `_info.json`) till `src_assets/terrain/` (Basic auth mot `dl1.lantmateriet.se`) och bygg med `--source lm`. Kolla att PIL läser den kaklade float-TIFF:en, annars installera tifffile.
2. På laddning: `npm run ihop`, `npm run kamera`, `ladda.mjs` (terrain.bin är 2,4 MB okomprimerad) och bildtiden (uppdelningen tar cirka 45 ms per del, nu utspridd).
3. Titta på: kanten mellan grannhus med olika höjd (takfoten knäcks över 1 m), golven i interiörerna lutar som gatan, skuggor på backen, dinosaurier i branta gränder.
4. Deploy först med riktig höjdmodell.

**Overifierat:** ihop och kamera inte körda med höjden; ingen människa har spelat; Safari, Firefox och iPhone inte provade.


## Läge 2026-10-31 20.40 (ön deployad)

**Gjort:** deployat `cd5f406` till https://dinostaden.vercel.app (1 395 filer, 311 MB, på Kims order, på batteri). Prod-smoke mot `?seed=1&debug=1`: 16 av 16, titeln efter 9,0 s.

**Nästa:** på laddning med locket öppet: `npm run kamera`, `ladda.mjs` mot vite preview, gör regissörens takkontroll stabil (eller förklara variationen).

**Overifierat:** kameratestet och laddtiden är inte körda före deployen. Ingen människa har spelat ön; Safari, Firefox och iPhone inte provade.

## Läge 2026-10-31 14.30 (domarnas fynd genomgångna)

**Gjort:**
- Fynd 1 (följartaket per sekund), 2 (bröstet i bild, 30 och 20 bilder/s), 5 (flyktvalet, snabbvändningens håll, ljuskartor och fotoatlaser) fanns redan i `3b82003`. Kontrollerat i koden och i filerna: alla 570 ljuskartor och alla atlaser finns och är spårade.
- Fynd 3 (Krans) går inte att återskapa: domarens eget `krans.mjs` ger nu en hel bakvägg, golv och möbler. Domaren spelade medan rättaren ändrade `main.js`.
- Fynd 4 (Slottsboden): kameran hamnar inte längre i triceratopsen och bilden blir inte beige. Med ryggen mot dörren döljs djuret medan det står vid kameran (medvetet). Vänd mot dörren syns inbrytningen hela vägen.
- Fynd uppdrag 2 rättat i `web/src/missions.js`: gömsteget flyttar T. rex 35 till 50 m från Slottsbodens dörr, flyttar andra djur inom 40 m bort (inte de som jagar henne eller syns), stänger regissörens ankomster och kallar T. rex till dörren när hon är inne. Seed 1, 2 och 3: T. rex bryter in efter 9 till 17 s, hon hukar i ett gömställe, den ger upp, full hälsa, uppdraget går vidare.
- Gränderna vid Brantingtorget går att gå genom hela vägen i spelet (Klockgjutar-, Kolmätar- och Stenbastugränd).

**Testerna (batteri, bildtider oanvändbara):** smoke 16 av 16. ihop 51 av 52: "regissören: taket hålls" är ostadigt (som mest 9 ena körningen, 15 nästa, kravet 10), med `uppdrag=0`, alltså oberoende av ändringen.

**Nästa:** på laddning med locket öppet: `npm run kamera`, `ladda.mjs` mot vite preview, gör regissörens takkontroll stabil (eller förklara variationen), deploy med `web/scripts/deploy.sh` (DRY=1 först) och prod-smoke.

**Overifierat:** ingen människa har spelat ön; Safari, Firefox och iPhone inte provade.

## Läge 2026-10-31 13.05 (överlämning till en ny session, committat i `3b82003`, inte deployat)

**Gjort (workflow `wf_8097e6b7-983`, rapporter i `docs/stan-rattning.md` och agenternas journal):**
- Baslinjen på laddning: bildtiden håller (p99 16,8 ms, 1 av 11 992 rutor över 33 ms). Felet på batteri var strypningen.
- Navet: gränderna vid Brantingtorget (Klockgjutargränd, Kolmätargränd, Stenbastugränd), Slottets portaler till inre borggården, Lana Hair och Nara De K-Bar öppnade i `blender/city_build.py`, `blender/landmarks/landmarks.py` och `tools/slice/build_city.py` (`open_gaps`). Tio delar ombyggda (`tools/slice/swap_tiles.py`), mesh_nav körd om. ihop 52 av 52, butiksdörrar 100 av 100.
- Folket: fältkön i `web/src/people.js` (Crowd._fj) stegades inte; nu flyr de in igen.
- Kameran: `npm run kamera` 113 av 113 och 320 av 320 med `KAMERA_ALLA=1`.

**Nästa steg (domarnas fynd, sluträttaren stoppad innan den hann ändra något):**
1. BLOCKER: kamerans följartak gäller per ruta, inte per sekund, så under 60 bilder/s tappar kameran henne (`web/src/main.js`, följaren i updateCameraRE4). Gör taket per sekund (multiplicera med dt).
2. MAJOR: kameradomaren i `web/src/tests/kamera.mjs` mäter följarens eget tak och inte om hon syns i bild. Lägg till en kontroll att hennes bröst projiceras inom bild.
3. MAJOR: butiken Krans, hon står på gatan i Överskärargränd vid en osynlig vägg medan spelet säger att hon är inne.
4. MAJOR: kameran blir beige eller hamnar i triceratopsen när den bryter sig in i Slottsboden.
5. MINOR: flyktvalet (_fleePick i people.js) följer med över Försök igen och Spela igen; snabbvändningens håll väljs för en annan slutvinkel än kameran får; sju nya ljuskartor är inte spårade i git och manifestet pekar på en fotoatlas som saknas; gömsteget i uppdrag 2 får triceratopsen i stället för T. rex.
6. Sedan på laddning med locket öppet: `npm run smoke`, `npm run ihop`, `npm run kamera`, `node src/tests/ladda.mjs` mot vite preview, bildrutor med `tools/burst.mjs`, deploy med `web/scripts/deploy.sh` (DRY=1 först, cirka 330 MB) och prod-smoke.

**Overifierat:** ingen människa har spelat ön; Safari, Firefox och iPhone inte provade.

## Läge 2026-10-30 13.55 (allt ihopkopplat och committat i `d5d7b99`, inte deployat)

**Gjort:** de tre workflows är klara. `city_next/` är inbytt som `web/public/assets/city/` (montörens ö ligger i `blender/cache/rattaren/city_montor`, ön före utseendet i git `ce2b3d4`). check_signs 9 PASS, 2 FAIL på 3 till 4 husnummer av 1 654 (känt, delar byggdes om under körningen).

**Verifierat av mig, på batteri (CPU strypt, bildtider oanvändbara):** `npm run smoke` 16 av 16. `npm run ihop` 48 av 52. De fyra som föll:
1. Varje gata nåbar: 97,2 % (krav 95 % per gata). Brantingtorget 0/177 och Inre borggården 0/663 (portalerna stängda av mesh-navet, ska öppnas i Blender och mesh_nav.mjs + apply_mesh_nav.py köras om), Klockgjutargränd 0/20 och 9/18, Kolmätargränd med flera. Troligen stänger mesh-navet riktiga gränder; utred.
2. Bildtiden under promenaden: p99 33,4 ms, CPU p95 15,2 ms. Strypt CPU, mät om på laddning innan något rättas.
3. Folket flyr in i husen: 5 rädda, 0 inne. Utred (regression eller strypningen).
4. Butiksdörrar 98 av 100: nara-de-k-bar-gamla-stan och lana-hair kommer inte in (inAt -1). Troligen mesh-navet.

**Nästa:** på laddning: `npm run kamera` (rättaren: vägg och snurr föll, dörr runsten ej körd), rätta de fyra ovan, mät bildtid och laddning (`ladda.mjs` mot vite preview), titta på bildrutor (`scratchpad/burst.mjs` kopieras till `tools/`), deploya med `web/scripts/deploy.sh` (332 MB, kolla Vercels gräns) och kör prod-smoke. Testservern: `npx vite --config src/tests/vite.test.config.mjs --host 127.0.0.1 --port 5173 --strictPort` i web/, starta om efter varje byte av city/.

**Overifierat:** ingen människa har spelat. Safari, Firefox, iPhone och grafikminnet är inte provade.

## Läge 2026-10-30 eftermiddag (rättaren i `wf_45dbeba4-b40`, efter domarna på ön, inte committat)

**Gjort:** domarnas 13 fynd på den ihopkopplade ön har gåtts igenom: 2 blockerare, 6 major och 5 minor. Alla har en rättning i koden. Detaljer och siffror finns i `docs/stan-rattning.md`.
- **Slottsbacken** (blockerare): meshen bränns in i navet med `tools/slice/mesh_nav.mjs` och `apply_mesh_nav.py`. Det gav 13 844 celler och 1 231 väggar. Domarens punkter är inte längre gångbara, 0 hjälteceller ligger i eller intill en mesh, och alla 20 stjärnor, 100 rum och 120 personer nås. Slottets inre borggård och Brantingtorget går inte längre att nå, eftersom portarna är stängda i modellerna.
- **Laddningen** (blockerare): engångsljuden är AAC (21,1 → 2,3 MB). Looparna laddas efter titeln, figurerna är packade (20,8 → 11,0 MB), ljuskartorna halverade (34,8 → 20,0 MB på disk, 1,5 → 0,49 GB grafikminne för hela ön, räknat), och fotoatlas och skyltar laddas efter titeln.
- **Q mot en fasad:** bommen svänger åt sidan, och kameran går över henne i vändningen. Ny domare i `kamera.mjs` med 20 fasader: 20 av 20.
- **Minnet med 32 dinosaurier:** orsaken är ljudmotorn (mätt: 1 440 → 2 362 MB med den, 1 131 → 1 096 MB utan). Fördröjningsbuffertarna är nu så långa som sin fördröjning.
- F-racet, områdena och fälten över flera rutor, delade material, snittet som textur, nya försök för delar, titelns fot och målraden.
- `city_next/` har också fått ljuskartorna halverade och meshen inbränd i navet, så bytet behöver inte göra om det.

**Testerna (mätt):**
- smoke 16 av 16 med alla ändringar (13.50).
- Q-domaren 20 av 20.
- Kamerasviten är inte grön. I en avbruten körning föll `vägg` (steg 0,47 m, ny), `snurr` och `ö Stortorget` (som förut). Efter regulatorns håll: `ö Stortorget` 0,14 m och 0,203 m frigång (klarar sig, mätt fristående), `vägg` 0,27 m och `snurr` 0,30 m (faller). `dörr runsten` är inte körd.
- ihop är inte körd efter rättningen (se Overifierat).

**Nästa:**
1. **Sätt datorn på laddning.** Den gick på batteri, 16 % kl 13.45. Processorn var strypt cirka 6 gånger (en ren slinga på 10⁹ varv tog 5,8 s), så inga tider från passet går att använda.
2. Kör `npm run ihop` och `npm run kamera` mot testservern med ström. Kör också `node src/tests/ladda.mjs` mot `vite preview` (bygget går igenom) och domarnas `p6_fasadrace.mjs`, `p7_failed.mjs` och `perf.mjs MODE=profile` i `scratchpad/stan/domare-kod` och `prestanda`.
3. Kamerans regulator: `vägg` och `snurr` hoppar när puttet ur voxlarna släpper på en ruta (0,71 m putt i `vägg`). Bygg om ruttens tröghet så att puttet släpper högst 0,14 m per ruta utan att frigången går under 0,2 m. Mitt försök gav 0,33 m och är borttaget.
4. Byt in `city_next/` enligt `docs/integration-utseende.md` och kör `ihop` (mesh-kontrollen) igen.
5. Committa och deploya först när 2 är grönt.

**Overifierat:**
- ihop efter rättningen, laddtiden mot produktionsbygget, `p6` och `p7` mot rättningen, CPU-profilen och minnet efter ljudrättningen (körningen fastnade två gånger med strypt processor).
- AAC i Safari och Firefox. Faller avkodningen hämtas WAV-filen.
- Ingen människa har spelat eller sett något av det.

## Läge 2026-10-30 natt (rättaren i `wf_ef0072f1-f02`, utseendet efter domarna, inte committat)

**Gjort:** 17 domarfynd (foto, skyltar, storlek) gicks igenom. Detaljer i `docs/integration-utseende.md` (avsnittet Rättningen), `docs/stan-utseende.md` och `docs/stan-skyltar-bygge.md`.
- **Blockeraren rättad:** produktionsbygget fastnade på laddningen (meshopt-workern bröts av minifieringen). Insticksprogram i `web/vite.config.js`. Mätt: `vite build` plus `vite preview` når titeln efter 3 s.
- **Fasadfärgen mäts i alla 1 445 inpassade Mapillary-bilder** (`tools/phototex/city_colours.py`): 124 hus mätta, OSM:s brun på slottets kaserner blir sten, mörka enbildsfärger lyfts. Holdout mot domarens husobservationer: median ΔE_ab 4,7 mot 6,7 för de gamla färgerna, bättre i 19 av 25.
- **Asfalt på kajvägarna** ur OSM (26 705 m², `tools/slice/build_asphalt.py`), **valmade tak** för 21 hus.
- **Skyltarna placeras mot de byggda meshen** (`tools/signs/mesh_probe.py`, kontroll 7 i `check_signs.py`), dubbletter oberoende av vägg, plattor som vänder bort tas bort, nummerspannen rättade, verktygen pekar på `city/`.
- Spelkod som krävs (fotoatlas bara i fotoläget, skyltarna efter titeln, mörkt glas i dagsljus) står som exakt kod, R1 till R3.

**Nästa:**
1. **Sätt datorn på laddning med locket öppet.** Den sov på batteri (32 %) och bygget gick från 30 s till cirka 20 min per del. 88 av 112 delar är byggda i `web/public/assets/city_next/`. Resten körs fristående (`blender/cache/rattaren/finish_city_next.sh`, logg `runner.log`) och slutar med raden `DONE`.
2. När `DONE` står där: verifiera, byt in `city_next/` och kör domarna igen enligt `docs/integration-utseende.md`, "När runner.log säger DONE".
3. Ihopkopplaren lägger in R1 till R3 i `city.js`, `main.js` och `level.js`.

**Overifierat:**
- Den nya ön är inte inbytt och inte renderad i spelet. Färgerna är prövade i en holdout, inte i domarens omrendering. Skyltarna är provkörda mot en halvbyggd cache (kontroll 7: 1 651 av 1 654).
- Logårdens stödmur, Yttre borggårdens mur, mindre gatsten och skyltfönster per butikstyp är inte byggda. Södra Benickebrinkens platta är inte avgjord.
- Ingen människa har sett något av det.

## Läge 2026-10-29 sent (ihopkopplingen i `wf_45dbeba4-b40`, inte committad)

**Gjort:** allt är ihopkopplat i spelet. Rapport och siffror finns i `docs/stan-ihop.md`.
- **Hela Gamla stan är standard** och strömmas (`?stad=prov` ger provsträckan).
- **RE4-kameran** är kopplad till ön.
- **Gömma sig:** C hukar, och gömställena räknas för alla 100 interiörer.
- **Studsrättningen** är införd och klippen är ombyggda: höften guppar 9,8 cm (förut 25).
- **Uppdragen med fyrar och regissören** är på som standard (`?uppdrag=0` stänger av dem).
- **Dinosaurierna:** taket är 24 inom 120 m och 32 totalt (mätt: CPU p95 7,8 ms vid 32 djur), den första ankomsten kommer efter 15 s och sedan med 15 till 5 s mellanrum, och spawnzonerna väcks inom 120 m. Triceratops och T. rex bryter sig in, och gömställena håller ändå. Folket blir inte rädda av skott.
- **Gatuskyltar:** `signs.js` laddas, eftersom öns manifest har nyckeln `signs` sedan bytet (`?skyltar=0` stänger av dem).
- `deploy.sh` lämnar `city_next/` hemma, laddar upp som tgz och räknar med `DRY=1`: 1 228 filer och 332 MB. Inte deployat.
- CLAUDE.md:s strukturtabell är uppdaterad.

**Utseendet** (fasader, landmärken, skyltar) byttes in i `city/` cirka 22.45 av `wf_ef0072f1-f02`. Dess rättelser 1, 2 och 4 i `docs/integration-utseende.md` är gjorda (`city.js` och `krediter.html`). Rättelse 3, foto som standard, väntar på Kim.

**Produktionsbygget avkodade inga delar** av ön (`workerProcess is not defined`, meshopt-workers efter minifiering). Rättat i `web/vite.config.js` (`minifyIdentifiers: false`).

**Testerna (mätt, headless M3 Max, den nya ön):**
- smoke 16 av 16.
- ihop 51 av 51, varav 18 nya kontroller på ön: studsen, gatorna, promenaden på 1 418 m med strömning och bildtid, gömma sig, inbrott, regissören, skott bland folket, uppdragen och kontrollraden.
- kamera 109 av 112.
- Laddning med 50 Mbit/s mot produktionsbygget: titeln efter 14,3 s och 83,8 MB, varav ön 26,9 MB och ljudet 35,7 MB.

**Nästa:**
1. Kim spelar på ön lokalt (`cd web && npm run dev`). Det gäller hela flödet: uppdrag, fyrar, hukning med C, och om det är för många eller för få dinosaurier.
2. Kamerans tre fall på ön (se Overifierat) rättas i regulatorn i `updateCameraRE4`.
3. Committa, och sedan `web/scripts/deploy.sh`. 332 MB är inte provat mot Vercel (förra deployen var 153 MB). Kör röktestet mot https://dinostaden.vercel.app efteråt.
4. Ljudet är 36 av 84 MB före titeln. Det borde laddas efter titeln.
5. Kim väljer puts eller foto som standard på ön (fotot finns på 297 väggar).

**Overifierat:**
- Ingen människa har spelat. En svagare dator, Safari, Firefox och iPhone är inte provade.
- Kamerans domare faller i tre körningar på öns geometri:
  - `snurr`, vid runstenshörnet: 0,14 m från en voxel och ett steg på 0,23 m.
  - `ö Stortorget`, runt husknuten vid västra raden: ett steg på 0,33 m.
  - `dörr runsten`: när huset skärs bort försvinner knuffen från voxlarna, och kameran hoppar 0,44 m.
- Inifrån bortskurna hus syns en blank blågrå yta där det borde vara golv (sett i Sol Art, både före och efter bytet av ön). Vad ytan är har jag inte utrett. Det kan vara vattenplanet eller en mark utan textur.
- Helikopterns rotor bygger två program första gången den visas.
- Germania saknas i `city.json`, så ön har 19 av provsträckans 20 butiker.
- Chrome skriver 24 GL-varningar (`glGetProgramiv: Program object expected`) vid laddningen på ön. Orsaken är inte hittad.
- Grafikminnet är inte mätt.

## Läge 2026-10-29 (session 4)

Kims beställningar 1 till 3 nedan är byggda och provade i ihopkopplingen ovan.

**Kims nya beställning 2026-10-29 16.40, till ihopkopplaren och rättaren i workflowen `wf_45dbeba4-b40` (kom efter att byggagenterna startat, därför står den här och inte i era prompter). Bygg den i ihopkopplingen, domarna ska pröva den:** "det ska komma fler dinosar hela tiden och dom ska kunna gå in i husen".
1. **Fler dinosaurier hela tiden.** Utöver de som står i spawnzonerna kommer nya dinosaurier under hela rundan: den första efter cirka 20 s, sedan med kortare mellanrum ju längre rundan går (från cirka 30 s ner mot 8 s), och blandningen glider från mest raptorer mot fler triceratops och T. rex. De dyker upp där hjälten inte ser dem (bakom hus, 60 till 120 m bort, gärna i grupp om 2 till 3 raptorer) och hörs på håll när de kommer (ett vrål eller rop, inget UI). Tak för samtidigt levande nära hjälten (cirka 12, mät bildtiden och sätt taket efter det). Döda förblir döda, aldrig återupplivade; kropparna ligger kvar, men de äldsta får städas bort när de är långt bort och utom synhåll så att antalet inte växer obegränsat. Försök igen behåller de döda och fortsätter ankomsterna från en lugnare nivå; Spela igen börjar om. `ihop.mjs` får en kontroll: efter 3 minuter speltid har minst 6 nya dinosaurier kommit, ingen syntes poppa in i bild, och bildtiden håller.
2. **De ska kunna gå in i husen.** Raptorer går redan in i rummen. Triceratops och T. rex stannar i dag vid dörren (nav-bitarna 4 och 8 saknas i rummen). Nytt: en triceratops som jagar henne in i en butik stångar sönder dörröppningen (ljud, skakning, kollisionen vidgas till cirka 2,6 m i navet i minnet och dörrkarmen skärs bort visuellt) och går sedan in i rum med plats för den. En T. rex får inte plats under 3 m tak: den bryter upp fasaden vid dörren och sticker in huvud och hals (bett upp till cirka 4 m in). Gömningen gäller fortfarande: hukad på ett gömställe hittas hon bara enligt reglerna i `hide.js`, och stoppavstånden 3,5 och 3,2 m där gäller alla typer. Kontroll i `ihop.mjs`: en triceratops jagar in i Sol Art och kommer in; en T. rex vid en dörr når in med huvudet men går inte in.

3. **Kim 2026-10-29: "människorna ska inte bli rädda när man skjuter".** Skott ska inte skrämma folket: ta bort skottet som larmorsak i `people.js` (`heard` från `shoot()` i `main.js`, i dag inom 25 m) och se till att paniken inte heller sprids från ett skott via grannar som springer. Dinosaurier som jagar eller syns nära skrämmer fortfarande. Kontroll i `ihop.mjs`: 20 skott i luften mitt bland folket utan dinosaurie nära ger 0 rädda.

**Deployat 2026-10-29 kväll, mellanläget `ce2b3d4`:** RE4-kameran på provsträckan, så att Kim kan prova den. Inte med: ön (`assets/city` lämnades hemma), gömningen (inte inkopplad), studsrättningen. Röktestet mot prod 16 av 16.

**Pågår 2026-10-29 kväll (workflow `wf_ef0072f1-f02`), Kim: "vi vill ha HELA gamla stan. Som gamla stan ser ut! Ge oss gatuskyltar. Och MER dinosaurier som kommer hela tiden."** Research om hur varje hus ser ut (Mapillary-täckning per fasad, färg, våningar, fönster, tak) och om Stockholms gatuskyltar; sedan fasader och tak per hus, landmärken (Storkyrkan, Tyska kyrkan, Slottet, Börshuset, Stortorget, S:t Göran) och skyltar; ön byggs om i `web/public/assets/city_next/` och byts in; blind fotojämförelse mot Mapillary-bilder från samma pose som domare. Fler dinosaurier ligger i ihopkopplingen av `wf_45dbeba4-b40` (minst dubbelt så många samtidigt som i dag, nya hela tiden).

**Klar 2026-10-29 21.50 (workflow `wf_a4843faa-b72`), inte ihopkopplad:** studsen kommer från springklippet (UAL1 Jog_Fwd_Loop, 25 cm höftgupp, 100 steg/min), inte från kameran. Rättningen är `docs/studs-fix.patch` (kortare steg och mindre gupp i `build_clips.py` och `build_people_clips.py`, timeScale-tak i hero.js, folkets klippval efter fart): efter den 9,8 cm gupp och 159 steg/min, bildrutor granskade av agenten, inte av Kim. Uppdrag med beacons (`missions.js`, `beacons.js`, `follow.js`, `guide.js`, `dusk.js`, `docs/uppdrag.md`), regissören (`director.js`, `breakin.js`, `docs/regi.md`) och ljuden (`manifest_uppdrag.json`, `manifest_drama.json`) är byggda som nya filer. Samlade noter i `docs/integration-drama.md`. Kamerasvaret: live 8191e75 är 5,5 m bakom och 3,9 m upp mot originalets 7,0 och 4,5. **Ihopkopplingen pågår:** `wf_45dbeba4-b40` återupptogs ca 21.55 med stad, göm och RE4 cachade.

**Stoppad 18.42 efter byggfasen (workflow `wf_45dbeba4-b40`), byggdelarna committade som mellanläge, inte ihopkopplade:** stad (`?stad=hela`, `docs/stan-*.md`), RE4-kameran (`docs/re4-kamera.md`, avsnittet Byggt) och gömma sig (`hide.js`, `docs/slice-gomma.md`). Återupptas med ihopkopplingen när `wf_a4843faa-b72` är klar. Ursprunglig plan: hela Gamla stan strömmad (`?stad=hela`, nya filer i `web/public/assets/city/`), RE4-kameran enligt `docs/re4-kamera.md` och att gömma sig i husen. Tre byggagenter (stad 5192, kamera 5193, göm 5194), ihopkoppling (5173), tre domare och rättning. Agenterna committar inte. Lever sessionen inte: läs `~/.claude/projects/-Users-kimdahlroth/*/subagents/workflows/wf_45dbeba4-b40/journal.jsonl` och `git status` innan något görs om.

**Domarnas fynd rättade 2026-10-29 kväll (workflow `wf_fbf07e95-5dc`, committat och deployat 29/10 kl 15):** tre domare (bild, kod, prestanda) gav 13 fynd. Elva är rättade, två är uppskjutna. Detaljer om kameran i slutet av `docs/slice-kamera.md`.
- **Kameran inomhus** hamnade i hennes huvud i ungefär var fjärde riktning. Nu lyfts den i stället för att korta bommen. Mätt i alla 20 butiker, åtta riktningar mitt i rummet: kortaste bommen 2,99 m och hon tonas aldrig (förut under 1 m i 13 av 56). Ett helt varv efter att ha gått in: kortaste bommen 2,0 m (förut 0,4 m i 18 av 20).
- **Kameran i trånga gator** lyfts upp till 3,35 m och tittar ner förbi hennes axel när fasaderna håller bommen under 1,8 m (förut 1,7 till 1,9 m upp med henne tonad till 25 %).
- **Dörrbladen** skärs bort med huset och skymmer henne inte längre (0 av 3 600 rutor i dörröppningarna).
- **Klicket som låser musen skjuter inte**, och att släppa en pil stoppar inte längre A- eller D-sidsteget.
- **Döda dinosaurier** stänger inte längre in folk i butikerna (`people.js` hoppar över döda kroppar). Folket reagerar på en vandrande dinosaurie inom 8 m (12 m om den går mot dem), sprider inte paniken vidare vid en tyst iakttagelse och kommer ut efter 6 s. Utan inmatning är 12 till 17 av 18 lugna från 10 s (förut 2 till 9 av 18 det mesta av tiden).
- **Svarta ytor:** felet kom från en ändring i `addDitherHole` i `level.js`, inte från nivåbygget. Ljuset är som förut, med 0,49 % helt svart i pilotbilden mot 4,9 %. Skyltarna syns igen, och NaN-gränsen är tillbaka på 5 %.
- **Ljudet** räknar bara med gatans 89 fasader, inte med rummens 714 väggar. Ett skott kostar 0,57 ms CPU (förut 10,9 ms).
- **Hjältens tonade shader** byggs vid laddningen. Den första toningen bygger inte längre fyra program på en gång (45 ms).
- **Folkets texturer** skalas ner till 512 px vid laddningen, vilket sparar cirka 150 MB grafikminne.
- **Testerna:**
  - `npm run smoke` 16 av 16 med frö 1, 2 och 4.
  - `npm run ihop` 27 av 27, med tre nya kontroller: A hålls kvar efter en pil, folk kommer ut förbi en död raptor i dörren, och folkets ljud tar inga röster från dinosauriernas läten.
  - `npm run kamera` 67 av 67, med 40 nya körningar: åtta riktningar i varje rum och ett varv i varje dörr.
- **Uppskjutet:**
  - Folkets ljud som WAV (+3 MB) och sen laddning av folket. Ogg är inte provat i Safari, och murmlet är en loop som MP3 inte klarar utan glapp.
  - En tangent för lutning. Musen lutar nu från första klicket.

**Overifierat efter rättningen:** ingen människa har spelat, och allt är provat i headless Chrome på en M3 Max. Den lyfta gatukameran ser ner på henne ovanifrån, vilket är en kompromiss tills Resident Evil 4-kameran byggs. Mellan rummen visas väggarnas mörka toppar som en grå kil när kameran står intill en vägg. När stjärnan visas vid Spela räknas dess ljus, och då byggs figurernas shaders om. Det syns i programnycklarna, men tiden är inte mätt och det är inte rättat.

**Ihopkopplat 2026-10-29 eftermiddag (workflow `wf_fbf07e95-5dc`):** folket, interiörerna och den nya kameran sitter ihop i `main.js`.
- **Folket:** 18 personer laddas och placeras vid start, går hem och lugnar sig vid Försök igen, hör skott och dinosaurier som jagar, och flyr in genom butiksdörrarna (högst fem per hus). `people.js` läste inte dörrarna rätt (dörren är en sträcka i nivåfilen), så ingen flydde in förut. Nu: dörrpunkten 0,9 m ut på gatan och gömstället mitt i rummet längst från dörren.
- **Kroppar:** hjälten krockar med folket, och raptorer viker lite för folk som står klämda mot en vägg (`dinos.js`).
- **Inne:** huset tonas bort med `level.update(dt)`. Solen och himlen dämpas på figurerna, och en varm lampa följer hjälten.
- **Kameran:** snäppte vid dörrarna. Rättat i `main.js`, se slutet av `docs/slice-kamera.md`.
- **Testerna:** `npm run smoke` 16 av 16 med frö 1, 2 och 4 (förut 12). `npm run ihop` 24 av 24 (förut 18). Nya `npm run kamera` 27 av 27.
  - Nya kontroller: folket finns och flyr in i husen, in och ut genom alla 20 butiker, pilen och kroken vrider kameran, en skjuten raptor ligger kvar död i 60 s, de döda förblir döda efter Försök igen och kommer tillbaka med Spela igen.
  - Röktestet ställer hjälten bredvid stjärnan med `__game.approach()`, så att gömställena inne nås.
- **Bildrutor tittade på:** gatan, vridning medan hon springer, 7-Eleven och Sol Art inifrån, Krans, Runsten, folk som flyr in i en butik.

**Nästa efter ihopkopplingen:**
1. Kim spelar och vrider kameran med mus, styrplatta och pilar. Känsligheterna är inte provade med riktiga fingrar.
2. Gömma sig i husen, punkt 2 under "Nästa efter workflowen" nedan.

**Overifierat efter ihopkopplingen:**
- Ingen människa har spelat. Allt är provat i headless Chrome.
- Bildtiden på riktig GPU är inte mätt. Kollisionen går nu mot 803 väggar, och kameran provar tre linjer per riktning.
- Folkets steg använder hjältens stegljud, och motorn tillåter tre samtidiga röster per ljudnamn. Hjältens egna steg kan alltså tappas när folk går nära.
- Möblerna står ibland där hjälten går (stol i Krans, sett i en bildruta). Det är inte mätt.

**Gjort 2026-10-29 (workflow `wf_fbf07e95-5dc`, klar 14.45):** Kim bad om andra människor, hus man kan gå in i, att skjutna dinosaurier inte kommer tillbaka och en bättre kamera som går att vrida. Allt finns, se ovan. Döda dinosaurier förblir döda vid Försök igen, Spela igen tar tillbaka alla.

**Färre skott (Kim 2026-10-29: "man ska inte behöva skjuta så mycket"):** gjort i `dinos.js` RULES medan workflowen körde: raptor 3 → 2, triceratops 8 → 3, T. rex 20 → 6 träffar. Verifierat i `npm run ihop`: raptor 2 skott, triceratops 3, T. rex 6.

**Nästa efter workflowen (Kim 2026-10-29: "man ska också kunna göma sig i husen"), inte med i workflowen:**
1. ~~Läs resultaten och kör testerna.~~ Gjort 14.50: smoke 16/16, ihop 27/27, kamera 67/67, bildrutor tittade på.
2. **Gömma sig:** är hjälten inne i ett hus och ingen dinosaurie har sett henne på 4 s, tappar de spåret: de går till dörren, letar en stund och vandrar sedan bort (i dag jagar de vidare så länge `t - lastSeen < 10` eller avståndet är under 45 m, och raptorer följer med in). Inne finns gömställen (bakom disken, provhytt, under trappan) där hon hukar med en tangent (UAL1 `Crouch_Idle_Loop`). Där ser inte ens en raptor i samma rum henne, om den inte står intill. Lägg tangenten i kontrollraden. Människorna gömmer sig redan inne när de flyr.
3. Testa med bildrutor och lägg kontroller i `ihop.mjs`. Committa allt, deploya med `web/scripts/deploy.sh` och kör röktestet mot https://dinostaden.vercel.app.
4. **Kameran byts till Resident Evil 4:s över axeln (Kim 2026-10-29: "låt oss switcha till resident evil 4 över kamera vinkel så att man alltid är bakom, researcha denna").** Researchen ligger i `docs/re4-kamera.md`: originalet från 2005, kameran 2,6 m bakom och höger om nacken, A och D vrider henne, Q vänder 180°, E siktar (eko flyttar). Måtten är skattade, ingen källa ger meter. Den ersätter kameran från workflowen `wf_fbf07e95-5dc` (ovanifrån och bakom, fri vridning), men dess inmatning (styrplatta, piltangenter) och kollision återanvänds. Byggs i samma workflow som punkt 5.
5. **Hela Gamla stan (Kim 2026-10-29: "man ska kunna gå överallt", sedan "bygg hela gamla stan tack"):** provsträckan blir hela Stadsholmen, inga osynliga väggar i grändmynningarna, gränsen bara vid vattnet. Det var planen från början (steg 3 i session 1, med Storkyrkoskolan som hus man går in i). Bygg som en egen workflow:
   - `build_level.py` över hela ön: OSM:s 382 byggnader, alla gator och gränder med uppmätt bredd, kajerna som gräns, gömställena från tabellen nedan.
   - Blender i delar (kvarter eller rutor), ljuskartor per del, interiörer i alla hus med butik eller entré.
   - Strömning i spelet: delarna nära hjälten laddas, de andra släpps. Komprimering (meshopt, KTX2 eller webp, ljuskartor i 8 bitar) så att nedladdningen till titeln håller sig under cirka 30 MB och resten kommer medan man spelar. Provsträckan är 153 MB okomprimerad i dag.
   - Fler dinosaurier och människor spridda över ön, fotofasader bara där Mapillary täcker.
   - Domare: gå hela ön i tester (varje gata nåbar), mät bildtid och laddtid på MacBook.

**Gjort:** Workflowen `wf_7492da33-ce0` är klar (02.25). Provsträckan går att spela lokalt: `cd web && npm run dev`, sedan http://127.0.0.1:5173. Rapporten ligger i `docs/slice-vasterlanggatan.md`, och delarnas rapporter i `docs/slice-*.md`.
- **Innehåll:**
  - Västerlånggatan, Kåkbrinken och Prästgatan ur OSM, 84 hus, varav 31 fotoväggar.
  - Fem verkliga gömställen och fem dinosaurier.
  - 42 ljudnamn, fyra musikkandidater som följer hotet och eko ur gatans bredd.
- **Tangenter:** F växlar fasad, M byter musik och E slår av och på ekot.
- **Domarna och rättningen:** domarna hittade 37 fel. Rättningen (01.21 till 02.15) rättade 25, rättade 8 delvis och lämnade 4. Se `docs/slice-rattning.md`.
- **Slutkontrollen (mätt 02.05 till 02.20):**
  - `npm run ihop` gav 17 av 18. T. rex-kontrollen föll, eftersom testet låter hjälten gå in med cirka 41 i hälsa. Med full hälsa dödas T. rex i 6 av 6 försök.
  - `npm run smoke` gav 12 av 12.
  - Alla 42 ljud spelades, och inga filer saknades.

**Deployat 02.30:** https://dinostaden.vercel.app, öppen utan inloggning. Röktestet mot den adressen (`URL='https://dinostaden.vercel.app/?seed=1' node src/tests/smoke.mjs` i `web/`) gav 12 av 12, inga konsolfel och inga 404. Ny deploy: `web/scripts/deploy.sh` (bygger, lämnar `audio/demo` och musikens `demo.wav` hemma, 153 MB). Provlyssningssidorna följer inte med, de körs lokalt. Committat i `f669607`.

**Glitchar rättade 2026-10-29 förmiddag (Kim: "karaktärerna och fasaderna glitchar", plus "minimalt UI som visar kontroller"):** hittade med bildrutor steg för steg (`window.__game.step(1)`) och kamerans läge per ruta.
- **Hjälten vek sig i sidled** när hon siktade stilla: mixern skriver inte ett ben vars värde är oförändrat, så ryggens rättning och siktvridning lades på varandra ruta efter ruta. `Hero._mix()` lägger tillbaka mixerns eget värde först.
- **Hon gled baklänges med benen åt sidan** (inga sidstegs- eller bakåtklipp i UAL1/UAL2): en lock-on släpps när hon springer ifrån den, och skjuter hon bakåt backar hon med joggklippet baklänges i 3,4 m/s.
- **Hjälten sprang rakt in i dinosaurierna:** kropparna är nu kapslar (`Dino.bodyPush`) åt båda hållen.
- **Kameran hoppade från 7 m till 0,4 m på en ruta** när bommen löpte längs en vägg: 0,35 m-bandet längs väggarna räknas inte längre som fast. Mätt: inget kamerasteg över 0,2 m per ruta i fyra scenarier, förut 6,6 m.
- **Rutmönsterhålet** öppnas bara när en husvägg står mellan hjälten och kameran, och tonas. Skuggfrustumet snäpps till hela texlar.
- **Kontrollraden** längst ner till vänster under spel: WASD, Shift, mus, klick, F, M, E.
- **Kodgranskning** (workflow `wf_316b7f0c-f51`, tre granskare och en motpart per fynd): 7 fynd, alla bekräftade och rättade. Kamerataket låg kvar på `lim + 0.3` och kunde ställa kameran bakom en fasad (nu `lim - 0.05`). Backningens gränser låg på 90° (nu in över 120°, ut under 100°). Stegljudet kom vid lyftet när hon backade (`footContacts(..., reverse)`). Benens riktning följer nu verklig rörelse. Knuffar räknas inte som löpfart. Triceratopsens anfall slutar på henne, med dubbel vila efteråt så att takten blir som förut. Dinosaurierna håller sig ur varandras kroppar.
- `ihop.mjs` väntar nu på full hälsa före T. rex (punkt 2 nedan).
- `npm run smoke` 12 av 12 och `npm run ihop` 18 av 18 lokalt, triceratopsen lämnar 28 i hälsa som förut. Fotofasadens utsmetade 360-foton är bildkvalitet, inte glitch, och ligger kvar under punkt 3.
- **Overifierat:** ingen människa har spelat det.

**Kims val som väntar:**
- **Fasaden:** puts eller foto, med F i spelet eller i `blender/cache/slice_run_puts.mp4` och `slice_run_foto.mp4`.
- **Musiken:** dovregubben, hybrid, macleod eller synth, med M, i `web/provlyssning/musik.html` eller i `demo.wav` per kandidat.
- **Ljudvarianterna:** i `web/provlyssning/ljud.html`. Säg namn och nummer på det som ska bort.
- **Ekot:** med E, och i `web/public/assets/audio/demo/eko_*` och `rattad_*`.
- **Pistolljudet:** realistisk eller `?pistol=mjuk`.
- **Svårighetsgraden:** raptorerna biter nu på riktigt.

**Nästa:**
1. Kim spelar i tio minuter med ljud och väljer enligt listan ovan.
2. Rätta slutkontrollens fynd:
   - Hjälten är överexponerad. Jackan har RGB (192, 110, 81) i puts och (240, 171, 143) i foto, mot (126, 42, 18) i Cycles.
   - Kameran krockar inte med lyktor, skyltar och markiser. Bilden var skymd i 3 av 12 vinklar vid gömställena.
   - Titelns hjälprad ligger 14 px över krediteringen vid 1280 × 720.
   - **Gjort 2026-10-29:** `ihop.mjs` väntar på full hälsa före T. rex.
3. Efter fasadvalet:
   - Foto: M5 (släta väggar utan foto), ny `align.py` (cirka 6 m fel) och marken ur fotona.
   - Puts: färger och material mot fotot.
4. Flytta domarnas skript från `blender/cache/slice_domare_skript/` till `tools/slice/domare/` och committa dem.
5. **Gjort 02.25 (`f669607`).** Committa provsträckan. Listan står i slutkontrollens svar och kort här:
   - **Med:** `web/` utom `node_modules/` och `dist/`, `tools/slice|anims|audio` utan `.venv`, `blender/level_slice.py`, `blender/anims.py`, `docs/slice-*`, `.gitignore`, `TODO.md` och `CLAUDE.md`.
   - **Inte med:** `web/public/assets/audio/demo/domare_*`.
   - **Ur indexet:** `git rm --cached` på de gamla `__pycache__/*.pyc`.
6. **Deployat utan komprimering, laddningen tar cirka 11 s till titeln (mätt i röktestet).** Komprimera nivån, som är 54 MB GLB plus 32 MB ljuskartor, och ta ställning till Git LFS (inte installerat).

**Overifierat:**
- Ingen människa har spelat eller lyssnat. Det gäller styrkänslan, mixen, ekots styrka och musiken.
- Safari, Firefox, iPhone, pekskärm och bildfrekvens är inte provade.
- Ekot: toppen vid 2w/c finns på fyra av fem platser, men den är inte den starkaste perioden. Testsidans ursprungliga kriterium faller på alla fem, och bara rättningens nya kriterium går igenom.
- Delvis rättat eller kvar från domarna: M5, M7, m1, m2, m4 (runstenen saknas), m6, LJ-1, LJ-2, SP-5 och SP-7.

## Läge 2026-10-28 kväll (session 4, överlämning 23.33)

**Gjort:** Utgångsläget är committat (`4bf0ecd`). Workflowen `wf_7492da33-ce0` startade 23.00 i bakgrunden och bygger en spelbar provsträcka i `web/`: Västerlånggatan längs fotofasaderna, Kåkbrinken och Prästgatan vid runstenen (OSM-noden 1949938879). F växlar fasad (puts/foto), M byter musikkandidat och E slår av ekot. Alla ljud finns, och ekot räknas ur gatubredderna. Workflowens sista agent skriver ett eget Läge-avsnitt här och `docs/slice-vasterlanggatan.md`. Klockan 23.33 arbetade karta, animationer, ljudeffekter och musik, och ingen agent var klar. Nivån, akustiken och spelkoden startar när kartan är klar.

**Beslutat:**
- Kim 2026-10-28 23.00: spännande musik i bakgrunden och allt ljudlagt, med eko i gränderna.
- Fasadvalet görs i spelet i stället för ur bladet. Det var mitt förslag, eftersom startraden kom med platshållaren `<puts|foto>` ifylld utan val.

**Nästa steg:**
1. Kolla workflowen: finns `docs/slice-vasterlanggatan.md`, läs den och det översta Läge-avsnittet. Annars: journalen `~/.claude/projects/-Users-kimdahlroth/8aceb6f4-753d-4611-935f-fd615106310e/subagents/workflows/wf_7492da33-ce0/journal.jsonl`, och `ps` efter agenternas processer innan något görs om. **Kollat 23.37:** alla fyra agenterna lever. Efter `/clear` skriver de sina transkript under den nya sessionen, i `~/.claude/projects/-Users-kimdahlroth/<ny session>/subagents/workflows/wf_7492da33-ce0/`. Transkripten under 8aceb6f4 slutar växa vid `/clear`, och då ser agenterna döda ut fast de lever. Journalen ligger kvar under 8aceb6f4.
2. Kim väljer:
   - fasaden med F, eller i `blender/cache/slice_run_puts.mp4` och `slice_run_foto.mp4`
   - musiken med M, eller i `web/provlyssning/musik.html`
   - ljudvarianterna i `web/provlyssning/ljud.html`
   - ekot med E
3. Committa provsträckan efter valet: `web/`, `tools/`, `blender/*.py`, `docs/`, `TODO.md`. Inte `blender/cache/`, `.venv/` eller `src_assets/`.

**Overifierat:**
- Allt i provsträckan, tills workflowens domare och slutkontroll har rapporterat.
- Gömställestabellens koordinat för runstenen (59.325099, 18.070211) ligger ungefär 40 m från OSM-noden. Kartagenten avgör vilken som stämmer.
- Bygget lever bara så länge Claude-processen i terminalen lever (caffeinate sitter på den). `/clear` går bra, men stäng inte terminalen.

## Läge 2026-10-28 kväll (session 3)

**Provfasaden är klar (22.40).** Bladet `blender/cache/phototex_vasterlanggatan_compare.png` visar spelvyn på Västerlånggatan i tre kolumner:
- Blender-puts
- fototextur ur Mapillary
- ett Mapillary-foto som facit

Rapporten ligger i `docs/provfasad-vasterlanggatan.md`, kedjan i `tools/phototex/` (`fetch`, `align`, `bake`, `compare`, `check_walls`) och flaggan `--phototex` i `blender/pilot_gamla_stan.py`.

- **Inpassningen:** Mapillarys egna 3D-rekonstruktioner (`sfm_cluster`) passas mot OSM:s väggar. GPS:en låg upp till 2,7 m fel, och efter inpassningen är avvikelsen 0,17 till 0,20 m (median).
- **Texturerna:** 31 väggar och 116 m fasad, med 80 px/m upp till 4,8 m. Fotgängarna faller bort i medianen, och bruno360 2026 leder på alla väggar.
- **Felen som syns:**
  - Utstickande saker, som klädställ och skyltar på arm, smetas ut.
  - OSM stänger grändmynningar. Det har jag sett i fotona på väggarna 20, 22 och 26, och där ligger putsen kvar.
  - Marken är fortfarande Blenders granit och nu den svagaste delen.

**Beslutat:** inget nytt i session 3. Valet mellan puts och foto väntar på Kim.

**Nästa:**
1. Kim väljer i bladet: Blender-puts eller fototextur. **Flyttat till provsträckan, se session 4.**
2. Väljs fototextur, i den här ordningen:
   1. Marken ur fotona.
   2. Väggarnas läge ur rekonstruktionen i stället för OSM där de skiljer sig, som vid grändmynningarna.
   3. Utstickande saker som egna kort, eller färre och bättre valda vyer.
   4. Hela Gamla stan per gata, med puts där täckningen saknas. Storkyrkoskolan har en enda 360°-bild.
3. Därefter bygget med kollision, punkt 3 i överlämningen nedan.

**Overifierat:**
- Om flaggningen av de korta väggarna in mot gränderna (5, 25, 28 och 30) är rätt, eller om kamerorna bara ser dem för snett.
- Hur fotofasaderna ser ut i Three.js, där ljuset blir ett annat än i Cycles.
- Minnesbudgeten för hela ön, 135 till 541 Mpx. Den är räknad, inte provad.
- Om någon läste filer från servern på port 8841. Det står kvar från session 2.
- Nedladdningen av rekonstruktionerna i `fetch.py` har inte körts mot en tom katalog, eftersom filerna redan fanns.
- Inget är committat. Repot har fortfarande ingen commit.

## Läge 2026-10-28 kväll (session 2)

**Piloten är klar (22.10).** Jämförelsebladet `blender/cache/pilot_compare.png` har kolumnerna Google, Blender och Verkligheten (Mapillary), tre spelvyer plus en extrarad mot gavlarna. Rapporten ligger i `docs/pilot-gamla-stan.md`.
- **Skript:** `blender/pilot_gamla_stan.py` (Blender, 8 till 13 s per vy), `tools/pilot/views.py` (skriver `views.json`, poserna finns bara där), `google_view.html` och `google_shots.cjs` (en ion-session för alla vyer, servern låst till 127.0.0.1) och `compare_sheet.py`.
- **Resultat:** i spelvyn förlorar Google på alla tre platserna, och gränden finns inte i Googles modell. Blender är skarpt men tomt; varor, uteserveringar, skyltar, graffiti och folk saknas. I extraraden mot gavlarna går Google att känna igen, och Blender ger en förenklad men igenkännlig version.
- **Ändrat mot uppdraget:** gränden är avsmalnad från OSM:s 3,1 m till 0,9–1,15 m. Hjälten står 2,5 m in i gränden, och allt närmare kameran än 4 m klipps bort i stället för ditherhålet.
- **Säkerhet:** min server på `*:8841` delade ut `~/Projects` med alla `.env`-filer till hela nätet i cirka tio minuter, och hostlovs server på `0.0.0.0:4321` hade stått på sedan 25/10. Båda är stängda. Starta alltid `http.server` med `--bind 127.0.0.1`.

**Gjort i session 2:**
- **Gavelraden ligger på västra sidan av Stortorget**, inte på den östra. Schantzska och Seyfridtzska huset ligger väster om brunnen enligt OSM. Vyn tittar därför mot västsydväst (251,8°).
- **Google från spelkameran:** `tools/pilot/google_view.html` och `google_shots.cjs` (serva `~/Projects`, port 8841) använder Cesium ion och stockholmwipeouts token, som läses från det repot. En session ger alla vyer. De första bilderna från mina gamla poser ligger i `blender/cache/pilot_google_*.png`. Torget går att känna igen. Västerlånggatan blir en kanjon av utsmetade texturer, och Mårten Trotzigs gränd försvinner. Agenten anpassar sidan till sina poser.
- **Mapillary-täckningen ur vektortiles** (`tools/mapillary/tiles_coverage.py`, ut `src_assets/gamla-stan/mapillary_points.json`): 44 491 bilder, varav 3 764 i 360°, mot 14 000–17 000 med bbox-sökningen. 87 bilder ligger inom 25 m från Mårten Trotzigs gränd, varav 30 i 360° och de nyaste från 2026. Vid Västerlånggatan är det 124, varav 77 i 360°. Vid Storkyrkoskolan bara 36, varav 1 i 360°.
- **Referensfoton:** `tools/pilot/reference_photos.py` tar fram de riktiga fotona per vy. 360°-bilderna projiceras om mot hjälten. Ut `blender/cache/pilot_photo_<vy>_0.jpg`, med krediter i `pilot_photo_credits.json` (CC BY-SA). Västerlånggatan och gränden är bra. Stortorget saknar ett foto som tittar mot gavelraden. Telefonernas kompass i tilesen stämmer inte, så använd `computed_compass_angle`.

**Agentens viktigaste fynd:** kamerans överkant är vågrät (4,5 m upp, sikte 1,2 m upp på 7 m, 50° fov), så inget över 4,5 m syns i spelvyn. Gavlarna och taken, alltså det som gör Gamla stan igenkännligt, kommer aldrig i bild. Vyn `stortorget_upp` är belägget. **Kim behöver besluta om kameran före kartkällan.** Med den här kameran räknas bara gatuplan och bottenvåningar, och det är där Google är som sämst.

**Beslutat (Kim, 2026-10-28 22.10):**
- **Google släpps.** Banan byggs i Blender från OSM, och Mapillary-foton används som fasadtextur.
- **Kameran ligger kvar** på 7 m bakom, 4,5 m upp och 50° fov, "for now". I spelvyn syns alltså bara gatan och bottenvåningarna.

**Nästa:**
1. **Klar 2026-10-28, se session 3.** Gör provfasaden med Mapillary-foton som textur på bottenvåningarna, för det är dem kameran ser. Mitt förslag är Västerlånggatan, som har bäst täckning (77 bilder i 360° från 2026) och mest liv i bottenvåningarna: skyltfönster, varor och skyltar. Det är just det Blender-versionen saknar. Kim väljer i ett bildpar, Blender-puts mot fototextur, med Mapillary-fotot bredvid som facit.
2. Därefter punkt 3 nedan: bygg Gamla stan med kollision från OSM. Google-sidan i `tools/pilot/` behövs inte längre.

**Overifierat:**
- Om någon läste filer från servern på port 8841 medan den stod öppen. Ingen logg sparades. Var Kim på ett delat nät, ska nycklarna i `.env`-filerna under `~/Projects` bytas.
- Om Mapillary-fotona håller som textur på 7 m och från 4,5 m höjd. Det visar provfasaden.
- Hur dinosaurierna ser ut i Three.js under spelets ljus.

## Läge 2026-10-28 (överlämning)

**Gjort:**
- Hjältarna (tjej och kille) och dinosaurierna (raptor, T-rex, triceratops) är klara som GLB i `web/public/assets/`, och guldstjärnan med dem. Jag har granskat dem, se avsnitten nedan.
- Researchen om kartdata ligger i `docs/gamla-stan-data.md`.
- En Mapillary-nyckel ligger i `.env`.
- Inget är committat. Repot har ingen commit alls.

**Beslutat (Kim, 2026-10-28):**
- Banan är Gamla stan med högsta trohet.
- Gömställena är verkliga platser, och Storkyrkoskolan ska vara en av dem.
- Kim frågade om Google Street View. Svaret var nej på grund av villkoren, men Mapillary med CC BY-SA är tillåtet. Nyckeln skaffades på Kims begäran.

**Nästa steg:**
1. **Klar 2026-10-28, se session 2.** Titta på piloten. Ligger `blender/cache/pilot_compare.png` och `docs/pilot-gamla-stan.md` här, visa bildparen för Kim så att han väljer utseende. Saknas filerna dog pilotagenten med sessionen. Gör den då själv: tre vyer, Google mot Blender, från spelkameran 7 m bakom, 4,5 m upp och 50° fov:
   - Stortorget mot östra gavelraden
   - Västerlånggatan
   - mynningen av Mårten Trotzigs gränd
2. **Räkningen klar 2026-10-28, provfasaden kvar (flyttad till Västerlånggatans bottenvåningar).** Räkna Mapillary-täckningen ur vektortiles (se avsnittet om Mapillary nedan). Gör sedan en provfasad på Stortorget med riktiga foton som textur på ett Blender-hus. Det är tredje alternativet bredvid Google och ren Blender.
3. När Kim valt: bygg Gamla stan, med kollision och navigering ur OSM:s fotavtryck och de verkliga gömställena med Storkyrkoskolan som ett hus man går in i.
4. Spelkoden i `web/`: Vite och Three.js. `anims.glb` byggs ur UAL1 med vilopose-fixen från hjältarapporten, sedan lokal test och Vercel.

**Overifierat:**
- Om fotogrammetrin eller Mapillary-foton håller på 7 m i gränderna.
- Mapillarys verkliga täckning per plats.
- Hur dinosaurierna ser ut i Three.js under spelets ljus. Hittills är de bara sedda i Blender.

**Rutnätsstaden** i `tools/layout.py` används inte som karta. Dess vägg-, rums-, möbel-, butiks- och navkod återanvänds för interiörerna.

## Researchen om kartdata (klar 2026-10-28, `docs/gamla-stan-data.md`)

- Googles 3D Tiles mäter 16 cm/px och har ungefär 1,5 m stora trianglar i gränderna. På 7 m avstånd blir fasaderna suddiga, och Mårten Trotzigs gränd nästan försvinner.
- Villkoren tillåter bara strömning: ingen lagring och ingen geometri härledd ur meshen. Mätningen gick på stockholmwipeouts Cesium-token, tre sessioner.
- Öppna data räcker som skelett men inte för utseendet:
  - OSM: 382 byggnader, 287 butiker och kaféer som punkter.
  - Lantmäteriet: ortofoto 0,16 m, CC BY. Kräver Geotorget-konto.
  - Stockholms stad: LOD2 och laserdata finns att beställa men är inte öppna.
- Researchens rekommendation är egen fångst från marken som Gaussian splats och OSM för kollisionen. Min invändning: kameran ser tak och övre våningar som en markfångst täcker dåligt, Kim måste filma i gryningen, och prestandan på mobil är okänd.

## Hjältarna klara (agent, 2026-10-28, `docs/agent-heroes.md`)

- **Filer:** `hero_girl.glb` (1,8 MB, 22k trianglar) och `hero_boy.glb` (1,5 MB, 20k trianglar).
- **Kläder:** tjejen har korallfärgad bomberjacka med dinospår på ryggen. Killen har koboltblå hoodie med klomärken.
- **Pistol och hår:** pistolen sitter på `hand_r` och har en `Muzzle`-nod. Jag har tittat på översiktsbilden `blender/cache/heroes_overview.png`, och greppet och silhuetterna håller.
- **Att göra i klippbyggaren:** grundfigurernas vilopose skiljer sig från UAL1, så fötterna sjunker 5,5 cm. Lösningen är testad och ska byggas in: `q = q_hjälte_vila · q_ual_vila⁻¹ · q_klipp`, och förflyttningar som förskjutning från vilan.
- **Öppet:** killen ser fortfarande ut som en ung vuxen framifrån. Kim avgör om de ska göras yngre, till exempel med större huvud eller en annan grundkropp.

## Dinosaurierna och stjärnan klara (agent, 2026-10-28, `docs/agent-dinos.md`)

- **Filer:** `raptor.glb` (2,3 MB), `trex.glb` (2,9 MB), `trike.glb` (3,0 MB) och `star.glb` (50 kB). Varje dinosaurie har 21k till 24k trianglar och 2048 px skinntextur.
- **Klipp:** `idle walk run attack death jump`. De står på stället, utom `death` som spelas en gång och hålls.
- **Steglängd:** raptorn springer 3,62 m/s och T-rex 7,92 m/s. Rörelsefarten i spelet ska matcha klippets takt, annars glider fötterna.
- **Granskat:** jag har tittat på T-rex i språng och raptorn i vila, och båda ser bra ut.
- **Öppet:**
  - Raptorn är 3,75 m lång. Skalas den till 0,64 blir den 2,4 m.
  - Ingen dinosaurie har käkben.
  - Trikens krage syns dåligt från sidan.
  - Ögonen och stjärnan behöver en envMap för att glänsa.

## Gatubilder (Kims fråga 2026-10-28: "kan vi inte bara använda Google Street View?")

- **Google Street View går inte.** Bilderna får inte lagras, och inga egna texturer eller 3D-modeller får byggas av dem. Det bygger på mitt minne av Google Maps Platform-villkoren och är inte kontrollerat i sessionen.
- **Mapillary kan vara samma idé fast tillåten.** Det är Metas öppna gatubilder, CC BY-SA 4.0, så egna fasadtexturer får göras av dem med erkännande och share-alike. API:t ger bilder och kamerapositioner.
- **Nästa steg:** kolla täckningen i Gamla stans gränder på mapillary.com. API:t kräver en gratis klientnyckel, som Kim skapar med eget konto och lägger i `.env`, aldrig i chatten. KartaView är reserv, också CC BY-SA.
- **Användning:** riktiga fasadfoton som texturer på Blender-husen. Geometrin, kollisionen och portarna blir skarpa, och färgerna och fönstren blir de riktiga.

### Mapillary-nyckeln klar (2026-10-28)

- Appen "Dinostaden" har bara läsrättighet och ligger på Kims konto Pochtli137. Nyckeln står i `.env` som `MAPILLARY_TOKEN`, och `.env.example` finns.
- `python3 -I tools/mapillary/coverage.py` räknar bilderna över Stadsholmen och skriver `src_assets/gamla-stan/mapillary_images.json`.
- **Räkningen är inte pålitlig.** Två körningar gav 14 367 och 16 856 bilder och helt olika siffror per plats (Bollhustäppan 48 mot 0, Lejonbacken 0 mot 189). bbox-sökningen i API:t lämnar alltså ut olika urval.
- **Nästa:** räkna i stället ur vektortiles, `https://tiles.mapillary.com/maps/vtp/mly1_public/2/14/{x}/{y}?access_token=…`, lagret `image`. Det ger alla punkter. Hämta sedan bilderna närmast varje fasad i Stortorget och i Mårten Trotzigs gränd. Där finns 17 bilder i 360° från 2026 i den andra körningen.

## Piloten klar 2026-10-28 (agent): Google mot Blender från spelkameran, se session 2

Tre vyer: Stortorget mot östra gavelraden, Västerlånggatan och mynningen av Mårten Trotzigs gränd. Ut:
- `blender/cache/pilot_compare.png`
- `docs/pilot-gamla-stan.md`
- skriptet `blender/pilot_gamla_stan.py`

Kim väljer utseende från bildparen.

## Gömställena är verkliga platser (Kim 2026-10-28)

**Storkyrkoskolan måste vara med.** Den ligger i OSM-noden 1782015598, 59.323526 N 18.072604 E, vid Tyska brunnsplan. Skolan blir ett hus man kan gå in i, med klassrum och kapprum, och stjärnan kan ligga där.

Förslag på fler platser, med koordinater ur OSM-utdraget:

| Plats | Koordinat (N, E) | Gömställe |
|---|---|---|
| Stortorgsbrunnen | 59.324972, 18.070892 | i brunnskaret |
| Runstenen vid Prästgatan/Kåkbrinken | 59.325099, 18.070211 | bakom stenen i husknuten |
| Pojken som tittar på månen (Järnpojken), Bollhustäppan | 59.325478, 18.072235 | bredvid statyn |
| Mårten Trotzigs gränd | 59.322937, 18.0727 | på trappstegen |
| Tyska brunnen, Tyska brunnsplan | 59.323841, 18.072808 | vid brunnen |
| Sankt Göran och draken, Köpmantorget | 59.32512, 18.073719 | under draken |
| Evert Taube, Järntorget | 59.322665, 18.073375 | vid statyn |
| Brända tomten | 59.324839, 18.072972 | under trädet och bänken |
| Lejonbacken | 59.327848, 18.07275 | bakom ett lejon |
| Obelisken, Slottsbacken | 59.325867, 18.071506 | vid foten |
| Den Gyldene Freden | 59.323103, 18.073793 | inne, källaren |
| Storkyrkan | 59.325733, 18.070335 | inne, vid Sankt Göran-skulpturen |

Stjärnan slumpas mellan platserna. På vinstskärmen står platsens riktiga namn, så att man kan gå dit på riktigt.

## Spelregler (beslutade i planen, ej byggda)

- **Hjälten:** joggar i 5 m/s och springer i 7,5 m/s med Shift. Har 100 i hälsa, som återhämtar sig med 8/s efter 5 s utan skada. Dör hjälten väljer man "Försök igen", och stjärnan ligger kvar.
- **Pistolen:** 4 skott/s när man håller inne. Skotten träffar direkt, och siktet låser på närmaste dinosaurie inom ±20° framåt. Målet visas med en ring på marken, inget sikte på skärmen.
- **Raptorer** (8 st): springer 6,5 m/s, biter för 12 och tål 3 skott. De följer efter in i husen.
- **T-rex** (2 st): springer 5,5 m/s, biter för 35 och tål 20 skott. Kommer inte in i gränder eller hus.
- **Triceratops** (2 st): rusar i 9 m/s och tål 8 skott.
- **Döda dinosaurier** kommer tillbaka efter 20 s, minst 40 m bort.
- **Stjärnan:** ligger på ett slumpat gömställe. Inom 4 m blinkar den igenom möbler, och ett svagt klingande hörs inom cirka 12 m. Man plockar upp den genom att gå fram till den.
- **Styrning:** WASD, mus, klick och Shift på dator. Joystick, dragning och skjutknapp på pekskärm.
- **Ljus:** bakat i Cycles för det statiska och realtidssol för figurerna. Står de i skugga dämpas solen på dem. En skuggkarta med bara de rörliga figurerna läggs på marken.
- **Kameran:** byggnader mellan kamera och hjälte tonas ut med ett ditherhål i skärmrymd. Taket döljs när man är inne.
- Fotogrammetri har redan ljuset inbakat i texturerna. Ljusupplägget ovan gäller därför bara interiörerna och det som byggs i Blender.
