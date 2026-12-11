# Ljudeffekter för provsträckan

Del: ljudeffekter. Skrivet 2026-10-28, kväll. Ingen commit.

## Läge

- **Alla 42 namn i kontraktet finns**, med varianter: 133 filer, 24,66 MB (mätt, `measure.py`). Kontraktets gräns är 40 MB.
- **Domaren godkänner alla filer** (mätt, `measure.py`, exit 0): true peak under -1 dBTP enligt ffmpeg ebur128, positionella filer mono 48 kHz, `amb_day` och `ui_*` stereo, looparna utan skarv och totalen under 40 MB.
- **Alla 133 filer avkodas i Chromium** (mätt, `decodeAudioData` på provlyssningssidan, headless playwright-cli).
- **Ingen har lyssnat.** Jag kan inte höra. Mätvärdena nedan väljer kandidater och fångar fel, men Kims öra avgör smaken: provlyssningssidan är domaren för det.

Provlyssning, med servern bunden till 127.0.0.1 och `web/` som rot:

```
python3 -m http.server 5182 --bind 127.0.0.1 --directory web
open http://127.0.0.1:5182/provlyssning/ljud.html
```

Varje rad har varianterna (torrt) och knappen **i gatan**. Den spelar senast valda variant genom en enkel efterklang. Gatan väljs överst, och bredderna läses ur kartdelens `vasterlanggatan.json`, till exempel Västerlånggatan 5,3 m. Pistolen har dessutom **salva realistisk** och **salva mjuk**: fyra skott på en sekund, som spelets 4 skott/s, med hylsorna 0,4 s efter, genom gatan. Det är det läge där riktningen ska väljas.

Sidan fungerar också under Vite på `/provlyssning/ljud.html`, eftersom den provar både `/assets/...` och `../public/assets/...`.

## Köra om allt

```
python3 -I tools/audio/sfx/fetch.py     # Commons-källorna till src_assets/sfx_20261028/commons/
python3 -I tools/audio/sfx/build.py     # alla ljud och manifest.json, cirka 10 s
python3 -I tools/audio/sfx/measure.py   # domaren: exit 1 vid fel, --md fil skriver tabellen
python3 -I tools/audio/sfx/dryness.py   # avklingningen efter varje inspelat läte
```

`build.py namn ...` bygger bara de namnen. Bygget är deterministiskt: slumpen har fröer per namn och variant. Inga nya Python-paket: numpy 2.4.3 och scipy 1.17.1 fanns redan i systemets Python, ffmpeg avkodar och rubberband (Homebrew) sträcker tid. Ingen venv behövdes.

| Fil | Gör |
|---|---|
| `tools/audio/sfx/fetch.py` | Hämtar Commons-filerna via API:t, kontrollerar licensen per fil mot vitlistan (CC0, PD, CC BY, CC BY-SA) och skriver `sources.json` |
| `tools/audio/sfx/dsp.py` | Avkodning, filter, kuvert, tonhöjd, segmentering och mätningar |
| `tools/audio/sfx/loudness.py` | BS.1770 i numpy (K-vägning, momentan och grindad integrerad ljudstyrka), true peak och en begränsare |
| `tools/audio/sfx/build.py` | Ett recept per namn, normalisering per kategori, WAV och manifest |
| `tools/audio/sfx/measure.py` | Domaren |
| `tools/audio/sfx/dryness.py` | Torrhetskontrollen för inspelningarna |
| `web/provlyssning/ljud.html` | Provlyssningen |

## Källor

| Källa | Licens | Upphov | Används i |
|---|---|---|---|
| [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) | CC0 1.0 (paketets License.txt) | Kenney | steg, slag, fall, kulträffar, metallping, dunsar |
| [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio) | CC0 1.0 | Kenney | slid och klick i pistolen, tyg, dörrgnissel till skylten, vingslag |
| [Lionroar.wav](https://commons.wikimedia.org/wiki/File:Lionroar.wav) | CC BY 4.0 | Jonathan Growcott, Alex Lobora, Andrew Markham, Charlotte E. Searle, Johan Wahlström, Matthew Wijers, Benno I. Simmons | `trex_attack`, `trex_death`, `trex_growl`, `trex_hurt`, `trex_roar` |
| [439280 schots angry-tiger.wav](https://commons.wikimedia.org/wiki/File:439280_schots_angry-tiger.wav) | CC0 | schots | `trex_attack`, `trex_growl`, `trex_hurt`, `trex_roar` |
| [Alligatorbellow1.ogg](https://commons.wikimedia.org/wiki/File:Alligatorbellow1.ogg) | Public domain | okänd | hämtad, inte använd |
| [27alligator2bellow.ogg](https://commons.wikimedia.org/wiki/File:27alligator2bellow.ogg) | Public domain | okänd | `trex_death`, `trex_growl`, `trex_roar` |
| [Elephant voice - trumpeting.ogg](https://commons.wikimedia.org/wiki/File:Elephant_voice_-_trumpeting.ogg) | CC0 | தகவலுழவன் | `trex_roar` |
| [Yellowstone sound library - Grizzly Bears Roar - 001.mp3](https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Grizzly_Bears_Roar_-_001.mp3) | Public domain | NPS & MSU Acoustic Atlas / Jennifer Jerrett | hämtad, inte använd |
| [Cri du chameau.wav](https://commons.wikimedia.org/wiki/File:Cri_du_chameau.wav) | CC BY-SA 3.0 | J.P Longre. S. Mercier. M.Harry. P. Louisons. C. Ferry. G. Muys. K. Lens. B. Picard. V. Sandrilli. H. Van Hoeven. L. Rodriguez. B. Couderc | `trike_bellow` |
| [Buteo jamaicensis - Red-tailed Hawk - XC71575.ogg](https://commons.wikimedia.org/wiki/File:Buteo_jamaicensis_-_Red-tailed_Hawk_-_XC71575.ogg) | CC BY-SA 3.0 | Jonathon Jongsma | `raptor_attack`, `raptor_death`, `raptor_hurt`, `raptor_shriek` |
| [Yellowstone sound library - Common Raven - 001.mp3](https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Common_Raven_-_001.mp3) | Public domain | NPS/David Restivo | `raptor_death`, `raptor_hurt`, `raptor_shriek` |
| [Gull 1.ogg](https://commons.wikimedia.org/wiki/File:Gull_1.ogg) | Public domain | avphillips | `gull_call` |
| [Mudchute cow 1.ogg](https://commons.wikimedia.org/wiki/File:Mudchute_cow_1.ogg) | CC BY-SA 3.0 | Secretlondon | `trike_bellow`, `trike_charge`, `trike_death` |
| [Two.european.bison.grunting.ogg](https://commons.wikimedia.org/wiki/File:Two.european.bison.grunting.ogg) | CC BY-SA 4.0 | LokYYs | `trike_bellow`, `trike_hurt` |
| [Yellowstone sound library - Sandhill Crane - 001.mp3](https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Sandhill_Crane_-_001.mp3) | Public domain | NPS & MSU Acoustic Atlas / Jennifer Jerrett | `raptor_call` |
| [Screaming Hawk.wav](https://commons.wikimedia.org/wiki/File:Screaming_Hawk.wav) | CC BY 3.0 | PsychoBird | hämtad, inte använd |
| [Geese Honking (loud).ogg](https://commons.wikimedia.org/wiki/File:Geese_Honking_(loud).ogg) | Public domain | U.S. Fish and Wildlife Service | hämtad, inte använd |
| [Gull 2.ogg](https://commons.wikimedia.org/wiki/File:Gull_2.ogg) | Public domain | avphillips | `gull_call` |
| [Möwengeschrei.ogg](https://commons.wikimedia.org/wiki/File:M%C3%B6wengeschrei.ogg) | CC BY-SA 3.0 | Moehre1992 | `gull_call` |
| Egen syntes | ingen tredjepartslicens | Dinostaden, `build.py` | pistolens knall och kropp, hylsan, rikoschetten, klickar, stjärnan, kyrkklockan, vinden, ambiensen, hjärtslagen, fnysningarna, sub-basen |

Licensen per Commons-fil kommer ur API:ts `extmetadata` (primärkälla: filsidan, länkad ovan). `manifest.json` har `credits` per namn enligt kontraktet och dessutom `sources` per fil.

**Det som inte kom med:**
- **Commons stryper nedladdningen.** upload.wikimedia.org svarade 429 med `Retry-After: 600` (mätt, svarshuvudet) efter de första filerna, troligen för att flera delar laddade ned från samma IP samtidigt (gissat). `fetch.py` respekterar väntetiden, och resten kom in under kvällen. Alla planerade filer hämtades.
- **Grizzlybjörnen (Yellowstone, PD) och `Screaming Hawk.wav` (CC BY) är hämtade men bortvalda.** Deras läten faller 41 till 47 och 10 dB/s efter att de slutat, alltså inbakad efterklang enligt mätningen nedan. Gässen är hämtade men används inte av något recept.
- **OpenGameArt:** jag sökte efter ko, tjur, mås, gås och trana. "Yak Imitation" är en människa som härmar och bryter mot regeln om inga röster. "Solo Seagull Sound Effects" (CC0) är äkta måsar men behövdes inte, eftersom Commons-måsen räckte.
- **Freesound och Google** är inte använda, enligt reglerna. Tigerinspelningen (CC0) har ett Freesound-nummer i namnet men är hämtad från Commons.

## Val per grupp

**Hjälten.** Stegen är Kenneys betongsteg (`footstep_concrete_*`), uppväxlade 12 till 16 % för ett barns lättare fot, med lite sand i fogarna. Sprintstegen är mindre uppväxlade och har en mjuk smäll under och ett skrap efter. Tyngdpunkten blev 2,2 till 3,3 kHz för jogg och 1,9 till 2,2 kHz för sprint (mätt). Första versionen låg på 4,5 kHz, för sandlagret var för starkt, så det sänktes 10 dB. `hero_hurt` och `hero_death` har ingen röst: slag mot kroppen, tyg, fallet och pistolen som slår i stenen. `hero_heartbeat_low` finns i 96 och 120 slag per minut och har en oktav och en knack ovanpå grundtonen, så att den hörs i laptop- och telefonhögtalare (tyngdpunkt 173 Hz, mätt).

**Pistolen, två riktningar.** Båda ligger under `pistol_shot`, och fältet `groups` i manifestet säger vilka filer som hör till vilken:
- **realistisk, `pistol_shot_1` till `_4`:** knall (brus under 2 ms och en N-våg), kropp (lågpassat brus och en sinus som faller från 150 till 48 Hz), slid (Kenneys `metalLatch` 28 till 38 ms efter). Tyngdpunkt 1,7 till 2,1 kHz (mätt).
- **mjuk för barn, `pistol_shot_5` till `_8`:** en rundad smäll som faller från 700 till 210 Hz, en puff och ett klick, ingen knall. Tyngdpunkt 0,86 till 0,93 kHz (mätt).

Hylsan är modalsyntes av mässing (fem moder kring 3,3 till 4 kHz) som studsar med kortare och kortare mellanrum. Den startar vid första studsen, så spelet lägger den 0,35 till 0,5 s efter skottet (står i `notes`). `bullet_hit_wall` är de första 90 ms av Kenneys hacka mot sten, en syntetisk stenknäck, grus och damm. Den första versionen ringde som stål i spektrogrammet, så hackans svans togs bort. `lockon` är två korta resonansklick utan ton.

**Raptorn.** Ljus, snabb och fågellik:
- **Rop:** tranans rullande rop (Yellowstone, PD) nedväxlat till 0,72 till 0,80, med en väsning under. Finns inte tranan använder bygget korpens krax i tre former i stället: ett rop med vråksvans, rop och svar, och tre snabba kluck.
- **Skrik:** rödstjärtad vråk nedväxlad: rak, böjd nedåt med korpkrax under, och kort och låg.
- **Attack:** väsning, ett skrikfragment och ett käkklick.
- **Ont och död:** krax och vråk, döden med glidande tonhöjd och en duns.
- **Andning:** syntetiskt väsande andetag med fladder.
- **Steg:** två till tre klor mot sten och en mjuk trampdyna.

**T-rex.** Djup och lång:
- **Vrålet:** lejon (0,56 till 0,60), tiger (0,6), alligator (0,72) och en elefanttrumpet (0,5) i början, lagrade. Under dem ligger en sub-bas från 44 till 31 Hz som följer vrålets kuvert.
- **Morret:** alligator, tiger och lejongrymtning, med sub-bas från 38 till 32 Hz.
- **Stegen:** en sinus från 52 till 30 Hz (tidskonstant 0,12 s, mjukt mättad så att övertonerna hörs i små högtalare), Kenneys mjuka och tunga slag nedväxlade och grus.

**Triceratops.** Bölar som ett nötdjur och fnyser. Bölandet är en ko (Mudchute, CC BY-SA) nedväxlad till 0,62 till 0,72, med en europeisk bisons grymtning och en kamel (`Cri du chameau`, CC BY-SA) under, och en sub-bas. `trike_hurt` är bisonens grymtningar (0,75) med ett fnys. Kamelinspelningen är ett enda sammanhängande gurglande vrål på 5,6 s, så den klipps i fasta fönster. Fnysningen är syntetisk: brus genom tre näsformanter (cirka 420, 1 150 och 2 600 Hz) med fladder. `trike_charge` är fnys, böl och fem steg som accelererar. Stegen är två dunsar per fil, fram- och bakfot.

**Stjärnan.** `star_chime` är ett klockspel i pentatonisk skala (C6 till E7) med glockenspielets deltoner, glest och svagt, med ett svagt glitter ovanpå. Det renderas cirkulärt, så att klangerna som ringer över slutet fortsätter i början. `star_pickup` är ett stigande arpeggio i stereo.

**Världen.**
- **`amb_day`:** 40 s stereo, vind i gränderna och ett avlägset muller, utan händelser. Bruset görs i frekvensplanet och moduleringen har hela perioder över loopen, så den saknar skarv.
- **Måsar:** ett rop var ur `Gull 1.ogg` och `Gull 2.ogg` (PD) och `Möwengeschrei.ogg` (CC BY-SA 3.0), alla torra (105 till 487 dB/s, mätt).
- **Duvor:** Kenneys tygflax som vingslag, de första tre med en klapp.
- **Kyrkklockan:** syntetisk med en klockas deltoner (hum, prim, ters, kvint, nominal), stämd till G4 och F4. Diskanten är bortfiltrerad för avståndet.
- **Skylten:** Kenneys dörrgnissel fram och tillbaka.
- **Vindbyar:** tre brusband som tonas mellan varandra efter byns styrka, och en svag vissling.

**Gränssnittet.** Korta resonansklick och en duns, inga pip.

## Ljudstyrka

Ljudstyrkan mäts enligt ITU-R BS.1770-4 (K-vägning, primärkälla: standarden). Engångsljud mäts som momentan max (400 ms fönster) och looparna som grindad integrerad ljudstyrka. Mina numpy-värden stämmer med ffmpeg ebur128 inom 0,8 LU, och medianen är 0,0 LU (mätt, alla filer).

| Kategori | Mål (LUFS) | Mätt som |
|---|---|---|
| weapon, dino | -14 | momentan max |
| hero | -18 | momentan max |
| star, world | -20 | momentan max |
| ui | -24 | momentan max |
| `hero_heartbeat_low` | -24 | integrerad |
| `star_chime` | -28 | integrerad |
| `amb_day` | -30 | integrerad |

- **Toppen hålls under -1,2 dBTP** med en begränsare som tar högst 6 dB. Snabba ljud som inte når målet utan att tryckas ihop mer än så hamnar under målet i stället, och värdet står i manifestet. Det gäller jogg (-25 LUFS), sprint (-22), raptorsteg (-22 till -25), `lockon` (-24), `ui_select` (-25 till -28) och den mjuka pistolen (-20) (mätt).
- **`gain_db` är mixen ovanpå normaliseringen**, till exempel -10 för hylsan och andningen, -8 för raptorstegen och -6 för skylten och rikoschetten. Alla värden är 0 eller lägre, så inget ljud går över toppen av sig självt.
- **Mätvärdena per fil** står i manifestet under `loudness`: `lufs`, `true_peak_db`, `duration_s` och `limited_db`.

## Torrhet

Positionella ljud ska vara torra. Kontrollen (`dryness.py`) mäter varje inspelat läte som bygget använder: hur snabbt kuvertet faller efter det sista starka ögonblicket, från 6 dB under toppen ned till 26 dB under, eller till 4 dB över bruset. 60 dB/s motsvarar en efterklangstid på 1 s. Över 100 dB/s räknas som torrt, 60 till 100 som tveksamt och under 60 som efterklang.

| källa | utsnitt s | SNR dB | avklingning dB/s | tid s | bedömning |
|---|---|---|---|---|---|
| Lionroar.wav | 7.69-8.45 | 23 | 77 | 0.21 | tveksam |
| Lionroar.wav | 10.35-10.90 | 27 | 156 | 0.13 | torr |
| Lionroar.wav | 16.18-17.02 | 30 | 155 | 0.17 | torr |
| Lionroar.wav | 17.76-18.45 | 29 | 150 | 0.14 | torr |
| Lionroar.wav | 12.71-13.27 | 29 | 191 | 0.13 | torr |
| 439280 schots angry-tiger.wav | 23.35-24.38 | 18 | 60 | 0.15 | tveksam |
| 439280 schots angry-tiger.wav | 11.30-12.04 | 17 | 284 | 0.03 | torr |
| 439280 schots angry-tiger.wav | 61.94-62.70 | 16 | 230 | 0.04 | torr |
| 439280 schots angry-tiger.wav | 11.30-12.04 | 17 | 284 | 0.03 | torr |
| 439280 schots angry-tiger.wav | 61.94-62.70 | 16 | 230 | 0.04 | torr |
| 27alligator2bellow.ogg | 0.90-2.36 | 37 | 72 | 0.32 | tveksam |
| 27alligator2bellow.ogg | 4.93-6.41 | 38 | 65 | 0.36 | tveksam |
| 27alligator2bellow.ogg | 9.01-10.45 | 37 | 55 | 0.39 | efterklang |
| 27alligator2bellow.ogg | 13.07-14.60 | 37 | 60 | 0.37 | efterklang |
| 27alligator2bellow.ogg | 17.60-19.05 | 37 | 63 | 0.36 | tveksam |
| Elephant voice - trumpeting.ogg | 0.25-0.90 | 23 | 90 | 0.19 | tveksam |
| Yellowstone sound library - Grizzly Bears Roar - 001.mp3 | 2.07-3.21 | 26 | nan |  | går inte att mäta |
| Yellowstone sound library - Grizzly Bears Roar - 001.mp3 | 6.98-7.76 | 31 | 41 | 0.66 | efterklang |
| Yellowstone sound library - Grizzly Bears Roar - 001.mp3 | 3.37-5.99 | 24 | 47 | 0.32 | efterklang |
| Yellowstone sound library - Common Raven - 001.mp3 | 4.97-5.22 | 35 | 258 | 0.09 | torr |
| Yellowstone sound library - Common Raven - 001.mp3 | 5.73-5.94 | 35 | 304 | 0.07 | torr |
| Yellowstone sound library - Common Raven - 001.mp3 | 6.60-6.82 | 36 | 336 | 0.07 | torr |
| Yellowstone sound library - Common Raven - 001.mp3 | 7.39-7.65 | 37 | 256 | 0.09 | torr |
| Yellowstone sound library - Common Raven - 001.mp3 | 7.96-8.18 | 35 | 323 | 0.08 | torr |
| Yellowstone sound library - Common Raven - 001.mp3 | 8.51-8.71 | 38 | 370 | 0.06 | torr |
| Buteo jamaicensis - Red-tailed Hawk - XC71575.ogg | 0.50-1.58 | 31 | 26 | 0.89 | efterklang |
| Gull 1.ogg | 0.10-0.72 | 28 | nan |  | går inte att mäta |
| Gull 1.ogg | 7.95-8.86 | 27 | 350 | 0.05 | torr |
| Gull 1.ogg | 12.47-13.28 | 27 | 106 | 0.18 | torr |
| Gull 2.ogg | 0.48-0.94 | 20 | 487 | 0.03 | torr |
| Möwengeschrei.ogg | 0.00-0.61 | 25 | 105 | 0.16 | torr |
| Yellowstone sound library - Sandhill Crane - 001.mp3 | 9.09-9.70 | 33 | 125 | 0.19 | torr |
| Yellowstone sound library - Sandhill Crane - 001.mp3 | 10.37-10.98 | 36 | 229 | 0.11 | torr |
| Yellowstone sound library - Sandhill Crane - 001.mp3 | 11.51-12.71 | 36 | 298 | 0.08 | torr |
| Two.european.bison.grunting.ogg | 4.70-5.35 | 18 | 437 | 0.03 | torr |
| Two.european.bison.grunting.ogg | 5.86-6.76 | 23 | 104 | 0.13 | torr |
| Screaming Hawk.wav | 0.07-1.66 | 22 | 10 | 1.32 | efterklang |

Vad jag gjorde med det:
- **Bortvalt:** grizzlyn (41 till 47 dB/s), tigerutsnittet 16,64 till 17,08 s (33 dB/s), `Screaming Hawk.wav` (10 dB/s) och bisonutsnittet 3,76 till 4,47 s (25 dB/s). `auto_segments` i `build.py` väljer själv bort läten som faller långsammare än 60 dB/s, så länge minst ett torrt läte finns kvar i inspelningen. Vråken XC71575 har bara ett läte och är därför kvar.
- **Svansen klipps på allt inspelat:** från sista ögonblicket inom 14 dB av toppen tonas lätet ut på 80 ms (`dsp.dry_cut`). Vrålen och skriken klipps dessutom vid 18 dB efter lagringen. Gatans eko kommer från motorn.
- **Långsam avklingning som är kvar:** i de levererade filerna faller `trex_roar` 32 till 43 dB/s och `raptor_shriek` 39 till 77 dB/s (mätt; variant 2 glider nedåt i tonhöjd och drar ut svansen). Fyra av fem lejonutsnitt är torra (150 till 191 dB/s, det femte 77), så det mesta är rösten som tonar ut, utdragen av nedväxlingen (räknat: 0,56 gånger farten ger 1,8 gånger så lång avklingning). Alligatorn (55 till 72 dB/s) och vråken (26 dB/s) kan ändå ha med sig lite rum. Mätningen kan inte skilja ett läte som tonar ut från ett rum, och det får örat avgöra.
- **Fysisk ringning är inte rum:** klockan (5 dB/s), vindbyn (17 till 29), rikoschettens vinande (54 till 72) och T-rexstegens sub-bas (66 till 83) är föremålets eller vindens egen klang.

## Looparna

Domaren kräver två saker av skarven:
- **Steget i skarven:** steget mellan sista och första samplet ska ligga under 99,5:e percentilen av loopens egna steg mellan samplen.
- **Nivån i skarven:** nivåsteget över skarven (50 ms block) får inte vara större än loopens egen 95:e percentil, eller 1 dB.

| loop | fil | steg i skarven (percentil) | nivåsteg i skarven | loopens 95:e percentil |
|---|---|---|---|---|
| hero_heartbeat_low | hero_heartbeat_low_1.wav | 26 | 12,81 dB | 70,64 dB |
| hero_heartbeat_low | hero_heartbeat_low_2.wav | 57 | 12,38 dB | 78,18 dB |
| star_chime | star_chime_1.wav | 19 | 0,28 dB | 3,00 dB |
| star_chime | star_chime_2.wav | 0 | 0,35 dB | 2,81 dB |
| amb_day | amb_day_1.wav | 73 | 0,39 dB | 2,55 dB |

Hjärtslagens 95:e percentil är stor, eftersom pauserna mellan slagen är tysta och steget in i ett slag därför blir stort. Nivåsteget i skarven (cirka 12,5 dB) är den andra tonens avklingning i pausen före nästa slag, inte ett hopp.

Alla tre är byggda så att de inte kan ha någon skarv:
- **Stjärnan och hjärtslagen:** händelserna renderas cirkulärt, och filtren körs på tre kopior där den mittersta behålls.
- **Ambiensen:** bruset görs i frekvensplanet, och moduleringen har hela perioder.
- **Hjärtslagen:** loopen börjar i pausen före ett slag, inte på slaget.

## Domarens tabell

Tabellen kommer ur `measure.py`. Kolumnerna:
- **topp:** samplets topp.
- **true peak och LUFS:** ffmpeg ebur128, med 0,5 s tystnad efter så att korta filer fyller ett 400 ms-fönster.
- **tyngdpunkt:** energivägd spektral tyngdpunkt över ramarna inom 40 dB från den starkaste.
- **anslag 50 ms:** tyngdpunkten de första 50 ms efter anslaget.
- **svans:** tiden från toppen tills kuvertet stannat 40 dB under.
- **avklingning:** dB/s från sista ögonblicket inom 6 dB av toppen ned till 30 dB under.

| namn | fil | kan. | längd s | topp dBFS | true peak dBTP | LUFS I | LUFS M max | tyngdpunkt Hz | anslag 50 ms Hz | svans s | avklingning dB/s | skarv |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| step_hero_jog | step_hero_jog_1.wav | 1 | 0.18 | -1.6 | -1.6 | -25.5 | -25.4 | 2177 | 2176 | 0.04 | 1018 |  |
| step_hero_jog | step_hero_jog_2.wav | 1 | 0.18 | -1.6 | -1.6 | -25.2 | -25.2 | 2231 | 2229 | 0.04 | 1010 |  |
| step_hero_jog | step_hero_jog_3.wav | 1 | 0.19 | -1.6 | -1.6 | -25.4 | -25.4 | 2239 | 2237 | 0.05 | 1009 |  |
| step_hero_jog | step_hero_jog_4.wav | 1 | 0.18 | -1.6 | -1.6 | -26.2 | -26.2 | 3299 | 3292 | 0.06 | 799 |  |
| step_hero_jog | step_hero_jog_5.wav | 1 | 0.19 | -1.6 | -1.6 | -25.6 | -25.6 | 2811 | 2804 | 0.06 | 830 |  |
| step_hero_jog | step_hero_jog_6.wav | 1 | 0.18 | -1.6 | -1.6 | -25.5 | -25.4 | 2183 | 2182 | 0.04 | 1009 |  |
| step_hero_sprint | step_hero_sprint_1.wav | 1 | 0.19 | -1.6 | -1.6 | -21.5 | -21.4 | 1915 | 1803 | 0.11 | 283 |  |
| step_hero_sprint | step_hero_sprint_2.wav | 1 | 0.19 | -1.6 | -1.6 | -22.2 | -22.2 | 1854 | 1782 | 0.18 | 258 |  |
| step_hero_sprint | step_hero_sprint_3.wav | 1 | 0.20 | -1.6 | -1.6 | -22.0 | -22.0 | 1855 | 1768 | 0.14 | 258 |  |
| step_hero_sprint | step_hero_sprint_4.wav | 1 | 0.19 | -1.6 | -1.6 | -23.1 | -23.1 | 2027 | 1943 | 0.14 | 683 |  |
| step_hero_sprint | step_hero_sprint_5.wav | 1 | 0.20 | -1.6 | -1.6 | -22.5 | -22.5 | 2198 | 2118 | 0.14 | 241 |  |
| step_hero_sprint | step_hero_sprint_6.wav | 1 | 0.19 | -1.6 | -1.6 | -21.4 | -21.4 | 1920 | 1849 | 0.11 | 285 |  |
| hero_hurt | hero_hurt_1.wav | 1 | 0.60 | -1.6 | -1.6 | -20.5 | -18.3 | 908 | 399 | 0.36 | 136 |  |
| hero_hurt | hero_hurt_2.wav | 1 | 0.60 | -1.6 | -1.6 | -20.8 | -18.2 | 910 | 382 | 0.29 | 125 |  |
| hero_hurt | hero_hurt_3.wav | 1 | 0.60 | -1.6 | -1.6 | -21.0 | -18.4 | 1537 | 844 | 0.34 | 122 |  |
| hero_death | hero_death_1.wav | 1 | 1.60 | -1.6 | -1.6 | -19.0 | -18.2 | 681 | 587 | 0.38 | 101 |  |
| hero_death | hero_death_2.wav | 1 | 1.60 | -1.6 | -1.6 | -19.6 | -18.3 | 417 | 297 | 0.35 | 100 |  |
| hero_heartbeat_low | hero_heartbeat_low_1.wav | 1 | 2.50 | -4.3 | -4.3 | -24.0 | -22.0 | 174 | 178 | 0.38 | 284 | steg p26, nivå 12.81 dB (p95 70.64) |
| hero_heartbeat_low | hero_heartbeat_low_2.wav | 1 | 3.00 | -4.7 | -4.7 | -24.0 | -22.7 | 173 | 178 | 1.81 | 290 | steg p57, nivå 12.38 dB (p95 78.18) |
| pistol_shot | pistol_shot_1.wav | 1 | 0.42 | -3.6 | -1.1 | -18.7 | -16.0 | 1651 | 2089 | 0.34 | 143 |  |
| pistol_shot | pistol_shot_2.wav | 1 | 0.42 | -4.2 | -1.1 | -19.7 | -17.0 | 2014 | 2484 | 0.34 | 151 |  |
| pistol_shot | pistol_shot_3.wav | 1 | 0.42 | -4.0 | -1.1 | -19.4 | -16.6 | 1897 | 2199 | 0.29 | 139 |  |
| pistol_shot | pistol_shot_4.wav | 1 | 0.42 | -4.2 | -1.1 | -19.8 | -17.0 | 2066 | 2343 | 0.30 | 155 |  |
| pistol_shot | pistol_shot_5.wav | 1 | 0.32 | -1.6 | -1.6 | -19.8 | -19.8 | 928 | 990 | 0.18 | 228 |  |
| pistol_shot | pistol_shot_6.wav | 1 | 0.32 | -1.6 | -1.6 | -20.1 | -20.1 | 864 | 918 | 0.18 | 231 |  |
| pistol_shot | pistol_shot_7.wav | 1 | 0.32 | -1.6 | -1.6 | -19.8 | -19.8 | 880 | 933 | 0.29 | 231 |  |
| pistol_shot | pistol_shot_8.wav | 1 | 0.32 | -1.6 | -1.6 | -19.6 | -19.6 | 892 | 949 | 0.29 | 225 |  |
| shell_casing | shell_casing_1.wav | 1 | 0.63 | -1.6 | -1.2 | -18.5 | -14.3 | 5592 | 5579 | 0.56 | 59 |  |
| shell_casing | shell_casing_2.wav | 1 | 0.55 | -1.6 | -1.3 | -18.0 | -14.3 | 6157 | 6410 | 0.49 | 101 |  |
| shell_casing | shell_casing_3.wav | 1 | 0.58 | -1.6 | -1.4 | -18.1 | -14.2 | 6068 | 5851 | 0.51 | 96 |  |
| shell_casing | shell_casing_4.wav | 1 | 0.65 | -1.7 | -1.2 | -18.1 | -14.4 | 5493 | 5551 | 0.56 | 73 |  |
| shell_casing | shell_casing_5.wav | 1 | 0.50 | -1.6 | -1.6 | -17.0 | -14.2 | 5648 | 5517 | 0.48 | 112 |  |
| bullet_hit_dino | bullet_hit_dino_1.wav | 1 | 0.35 | -1.6 | -1.6 | -16.2 | -16.2 | 612 | 897 | 0.26 | 254 |  |
| bullet_hit_dino | bullet_hit_dino_2.wav | 1 | 0.35 | -1.6 | -1.6 | -16.4 | -16.3 | 580 | 800 | 0.18 | 321 |  |
| bullet_hit_dino | bullet_hit_dino_3.wav | 1 | 0.35 | -1.6 | -1.6 | -18.1 | -15.3 | 577 | 770 | 0.24 | 245 |  |
| bullet_hit_dino | bullet_hit_dino_4.wav | 1 | 0.35 | -1.6 | -1.5 | -16.1 | -16.1 | 700 | 991 | 0.28 | 221 |  |
| bullet_hit_dino | bullet_hit_dino_5.wav | 1 | 0.35 | -1.6 | -1.6 | -18.7 | -15.9 | 588 | 967 | 0.25 | 200 |  |
| bullet_hit_wall | bullet_hit_wall_1.wav | 1 | 0.50 | -1.6 | -1.4 | -16.1 | -16.1 | 3281 | 3413 | 0.18 | 703 |  |
| bullet_hit_wall | bullet_hit_wall_2.wav | 1 | 0.50 | -2.0 | -1.2 | -18.8 | -18.8 | 3927 | 4129 | 0.14 | 704 |  |
| bullet_hit_wall | bullet_hit_wall_3.wav | 1 | 0.50 | -2.4 | -1.2 | -17.3 | -17.3 | 4395 | 4465 | 0.28 | 374 |  |
| bullet_hit_wall | bullet_hit_wall_4.wav | 1 | 0.50 | -1.6 | -1.4 | -17.8 | -17.8 | 3788 | 3973 | 0.26 | 640 |  |
| bullet_hit_wall | bullet_hit_wall_5.wav | 1 | 0.50 | -1.6 | -1.4 | -16.5 | -16.5 | 3291 | 3426 | 0.19 | 518 |  |
| ricochet | ricochet_1.wav | 1 | 0.57 | -4.9 | -4.9 | -17.6 | -14.0 | 4398 | 5201 | 0.53 | 72 |  |
| ricochet | ricochet_2.wav | 1 | 0.80 | -5.7 | -5.5 | -18.3 | -14.0 | 3930 | 4921 | 0.77 | 54 |  |
| ricochet | ricochet_3.wav | 1 | 0.67 | -5.8 | -5.7 | -18.1 | -14.0 | 3893 | 4995 | 0.62 | 67 |  |
| ricochet | ricochet_4.wav | 1 | 0.75 | -4.5 | -4.2 | -18.4 | -14.0 | 4384 | 5231 | 0.71 | 58 |  |
| lockon | lockon_1.wav | 1 | 0.12 | -1.6 | -1.4 | -23.8 | -23.7 | 4703 | 2858 | 0.06 | 3877 |  |
| lockon | lockon_2.wav | 1 | 0.12 | -1.6 | -1.6 | -24.2 | -24.2 | 5709 | 2738 | 0.06 | 2765 |  |
| raptor_step | raptor_step_1.wav | 1 | 0.25 | -1.6 | -1.6 | -22.0 | -22.0 | 1463 | 1232 | 0.14 | 321 |  |
| raptor_step | raptor_step_2.wav | 1 | 0.25 | -1.6 | -1.6 | -24.9 | -24.9 | 2198 | 1557 | 0.12 | 729 |  |
| raptor_step | raptor_step_3.wav | 1 | 0.25 | -1.6 | -1.6 | -23.4 | -23.4 | 1719 | 1618 | 0.14 | 223 |  |
| raptor_step | raptor_step_4.wav | 1 | 0.25 | -1.6 | -1.6 | -24.0 | -24.0 | 2129 | 1629 | 0.14 | 621 |  |
| raptor_step | raptor_step_5.wav | 1 | 0.25 | -1.6 | -1.6 | -24.0 | -24.0 | 1953 | 1532 | 0.14 | 630 |  |
| raptor_call | raptor_call_1.wav | 1 | 1.20 | -1.4 | -1.4 | -16.8 | -14.1 | 1732 | 3817 | 0.45 | 440 |  |
| raptor_call | raptor_call_2.wav | 1 | 0.93 | -3.4 | -3.4 | -15.5 | -14.1 | 1662 | 2666 | 0.25 | 267 |  |
| raptor_call | raptor_call_3.wav | 1 | 1.73 | -2.8 | -2.7 | -18.2 | -14.0 | 1361 | 3483 | 1.44 | 219 |  |
| raptor_shriek | raptor_shriek_1.wav | 1 | 1.51 | -11.1 | -11.1 | -18.4 | -14.0 | 2980 | 2703 | 1.27 | 77 |  |
| raptor_shriek | raptor_shriek_2.wav | 1 | 1.47 | -9.7 | -9.7 | -18.8 | -14.1 | 2979 | 2990 | 1.25 | 39 |  |
| raptor_shriek | raptor_shriek_3.wav | 1 | 1.09 | -11.1 | -11.1 | -18.0 | -14.0 | 2808 | 2500 | 0.86 | 67 |  |
| raptor_attack | raptor_attack_1.wav | 1 | 0.70 | -6.2 | -6.2 | -15.8 | -14.0 | 3386 | 4972 | 0.20 | 361 |  |
| raptor_attack | raptor_attack_2.wav | 1 | 0.70 | -7.1 | -7.0 | -15.8 | -14.0 | 3304 | 4877 | 0.18 | 432 |  |
| raptor_attack | raptor_attack_3.wav | 1 | 0.70 | -6.4 | -6.3 | -15.8 | -14.0 | 3467 | 4807 | 0.19 | 384 |  |
| raptor_hurt | raptor_hurt_1.wav | 1 | 0.40 | -2.1 | -2.1 | -15.8 | -14.0 | 2336 | 2574 | 0.12 | 376 |  |
| raptor_hurt | raptor_hurt_2.wav | 1 | 0.41 | -3.3 | -3.3 | -15.5 | -14.0 | 2522 | 2634 | 0.19 | 383 |  |
| raptor_hurt | raptor_hurt_3.wav | 1 | 0.38 | -1.6 | -1.6 | -14.3 | -14.0 | 2569 | 2757 | 0.12 | 379 |  |
| raptor_death | raptor_death_1.wav | 1 | 2.91 | -8.4 | -8.4 | -20.1 | -14.1 | 2488 | 2706 | 2.46 | 77 |  |
| raptor_death | raptor_death_2.wav | 1 | 2.95 | -8.4 | -8.4 | -20.1 | -14.1 | 2488 | 2705 | 2.48 | 15 |  |
| raptor_breath | raptor_breath_1.wav | 1 | 1.19 | -2.1 | -1.9 | -17.4 | -14.0 | 4095 | 3464 | 0.56 | 123 |  |
| raptor_breath | raptor_breath_2.wav | 1 | 1.25 | -2.1 | -1.9 | -17.3 | -14.0 | 4172 | 3632 | 0.59 | 96 |  |
| raptor_breath | raptor_breath_3.wav | 1 | 1.29 | -1.6 | -1.6 | -17.4 | -14.3 | 4030 | 3649 | 0.60 | 106 |  |
| trex_step | trex_step_1.wav | 1 | 1.20 | -1.6 | -1.6 | -19.2 | -14.7 | 281 | 304 | 0.64 | 68 |  |
| trex_step | trex_step_2.wav | 1 | 1.20 | -1.6 | -1.6 | -18.0 | -14.3 | 289 | 292 | 0.67 | 74 |  |
| trex_step | trex_step_3.wav | 1 | 1.20 | -1.6 | -1.6 | -17.7 | -14.3 | 294 | 294 | 0.72 | 83 |  |
| trex_step | trex_step_4.wav | 1 | 1.20 | -1.6 | -1.6 | -18.0 | -14.6 | 209 | 353 | 0.67 | 66 |  |
| trex_roar | trex_roar_1.wav | 1 | 2.35 | -2.8 | -2.8 | -16.2 | -14.0 | 511 | 1057 | 1.49 | 43 |  |
| trex_roar | trex_roar_2.wav | 1 | 2.32 | -2.3 | -2.3 | -16.5 | -14.1 | 503 | 889 | 1.03 | 34 |  |
| trex_roar | trex_roar_3.wav | 1 | 2.23 | -2.8 | -2.8 | -16.8 | -14.1 | 489 | 964 | 1.57 | 32 |  |
| trex_growl | trex_growl_1.wav | 1 | 2.59 | -4.0 | -4.0 | -16.5 | -14.1 | 431 | 530 | 1.68 | 47 |  |
| trex_growl | trex_growl_2.wav | 1 | 2.46 | -2.9 | -2.9 | -16.3 | -14.1 | 406 | 554 | 1.96 | 45 |  |
| trex_growl | trex_growl_3.wav | 1 | 2.51 | -3.7 | -3.7 | -16.7 | -14.2 | 390 | 524 | 1.10 | 42 |  |
| trex_attack | trex_attack_1.wav | 1 | 1.30 | -4.1 | -4.1 | -15.5 | -14.0 | 438 | 678 | 0.46 | 88 |  |
| trex_attack | trex_attack_2.wav | 1 | 1.30 | -4.7 | -4.7 | -15.8 | -14.1 | 505 | 1125 | 0.55 | 97 |  |
| trex_attack | trex_attack_3.wav | 1 | 1.30 | -4.1 | -4.1 | -15.3 | -14.2 | 576 | 795 | 0.42 | 139 |  |
| trex_hurt | trex_hurt_1.wav | 1 | 0.95 | -4.8 | -4.8 | -15.4 | -14.0 | 551 | 1048 | 0.26 | 301 |  |
| trex_hurt | trex_hurt_2.wav | 1 | 0.95 | -4.6 | -4.6 | -15.6 | -14.0 | 554 | 957 | 0.42 | 323 |  |
| trex_hurt | trex_hurt_3.wav | 1 | 0.95 | -4.8 | -4.8 | -15.7 | -14.1 | 504 | 702 | 0.30 | 259 |  |
| trex_death | trex_death_1.wav | 1 | 4.39 | -2.7 | -2.7 | -17.4 | -14.0 | 191 | 282 | 1.19 | 37 |  |
| trex_death | trex_death_2.wav | 1 | 4.57 | -2.1 | -2.1 | -16.5 | -14.0 | 214 | 234 | 2.79 | 36 |  |
| trike_step | trike_step_1.wav | 1 | 0.80 | -1.6 | -1.6 | -18.7 | -14.5 | 136 | 103 | 0.52 | 133 |  |
| trike_step | trike_step_2.wav | 1 | 0.80 | -1.6 | -1.6 | -17.9 | -14.3 | 154 | 112 | 0.52 | 97 |  |
| trike_step | trike_step_3.wav | 1 | 0.80 | -1.6 | -1.6 | -18.1 | -14.3 | 189 | 107 | 0.49 | 134 |  |
| trike_step | trike_step_4.wav | 1 | 0.80 | -1.6 | -1.6 | -16.2 | -14.2 | 196 | 130 | 0.49 | 184 |  |
| trike_bellow | trike_bellow_1.wav | 1 | 2.60 | -4.0 | -4.0 | -15.9 | -14.0 | 670 | 951 | 1.62 | 208 |  |
| trike_bellow | trike_bellow_2.wav | 1 | 2.37 | -4.6 | -4.6 | -15.3 | -14.0 | 807 | 1136 | 1.23 | 223 |  |
| trike_bellow | trike_bellow_3.wav | 1 | 2.30 | -4.4 | -4.4 | -15.3 | -14.1 | 811 | 1165 | 1.52 | 144 |  |
| trike_snort | trike_snort_1.wav | 1 | 0.35 | -2.2 | -1.2 | -18.0 | -15.8 | 8301 | 8166 | 0.29 | 425 |  |
| trike_snort | trike_snort_2.wav | 1 | 0.40 | -2.1 | -1.2 | -19.2 | -15.5 | 8403 | 8164 | 0.32 | 335 |  |
| trike_snort | trike_snort_3.wav | 1 | 0.65 | -1.9 | -1.2 | -18.1 | -14.9 | 8405 | 8068 | 0.56 | 467 |  |
| trike_charge | trike_charge_1.wav | 1 | 2.30 | -3.5 | -3.5 | -15.3 | -14.1 | 797 | 8505 | 0.42 | 206 |  |
| trike_charge | trike_charge_2.wav | 1 | 2.30 | -2.5 | -2.5 | -15.3 | -14.0 | 821 | 8581 | 0.42 | 207 |  |
| trike_impact | trike_impact_1.wav | 1 | 0.90 | -1.4 | -1.4 | -18.0 | -14.0 | 229 | 216 | 0.55 | 96 |  |
| trike_impact | trike_impact_2.wav | 1 | 0.90 | -1.6 | -1.6 | -17.6 | -14.1 | 288 | 317 | 0.55 | 137 |  |
| trike_impact | trike_impact_3.wav | 1 | 0.90 | -1.3 | -1.3 | -17.8 | -14.0 | 297 | 296 | 0.57 | 142 |  |
| trike_hurt | trike_hurt_1.wav | 1 | 1.00 | -4.7 | -4.7 | -15.7 | -14.1 | 682 | 7216 | 0.69 | 426 |  |
| trike_hurt | trike_hurt_2.wav | 1 | 1.00 | -4.0 | -4.0 | -16.1 | -14.1 | 726 | 8109 | 0.14 | 550 |  |
| trike_hurt | trike_hurt_3.wav | 1 | 1.00 | -4.6 | -4.6 | -15.7 | -14.1 | 713 | 7274 | 0.69 | 427 |  |
| trike_death | trike_death_1.wav | 1 | 3.76 | -1.6 | -1.6 | -16.1 | -14.0 | 421 | 845 | 0.97 | 47 |  |
| trike_death | trike_death_2.wav | 1 | 3.65 | -1.6 | -1.6 | -16.0 | -14.1 | 384 | 866 | 0.96 | 46 |  |
| star_chime | star_chime_1.wav | 1 | 8.00 | -17.5 | -17.5 | -28.0 | -24.4 | 3155 | 2450 | 5.98 | nan | steg p19, nivå 0.28 dB (p95 3.00) |
| star_chime | star_chime_2.wav | 1 | 8.00 | -16.0 | -15.7 | -28.0 | -24.0 | 3034 | 2913 | 2.33 | nan | steg p0, nivå 0.35 dB (p95 2.81) |
| star_pickup | star_pickup_1.wav | 2 | 1.60 | -14.2 | -14.0 | -23.0 | -20.0 | 2621 | 2121 | 1.18 | 155 |  |
| star_pickup | star_pickup_2.wav | 2 | 1.60 | -14.3 | -14.2 | -23.1 | -20.0 | 2956 | 2381 | 1.17 | 143 |  |
| amb_day | amb_day_1.wav | 2 | 40.00 | -16.7 | -16.7 | -30.0 | -28.8 | 518 | 570 | 21.14 | nan | steg p73, nivå 0.39 dB (p95 2.55) |
| gull_call | gull_call_1.wav | 1 | 0.90 | -12.3 | -12.3 | -22.1 | -20.3 | 2677 | 2713 | 0.32 | 907 |  |
| gull_call | gull_call_2.wav | 1 | 0.74 | -14.3 | -14.1 | -23.5 | -20.2 | 3277 | 3058 | 0.58 | 1460 |  |
| gull_call | gull_call_3.wav | 1 | 0.69 | -7.8 | -7.7 | -22.9 | -20.0 | 2280 | 1343 | 0.52 | 171 |  |
| pigeon_flutter | pigeon_flutter_1.wav | 1 | 1.70 | -2.7 | -2.6 | -23.3 | -20.8 | 2376 | 2644 | 0.59 | 936 |  |
| pigeon_flutter | pigeon_flutter_2.wav | 1 | 1.70 | -2.8 | -2.8 | -23.6 | -20.0 | 2377 | 2181 | 1.02 | 197 |  |
| pigeon_flutter | pigeon_flutter_3.wav | 1 | 1.70 | -2.0 | -1.9 | -23.4 | -20.0 | 2428 | 2608 | 0.77 | 960 |  |
| church_bell | church_bell_1.wav | 1 | 7.00 | -11.7 | -11.7 | -25.2 | -20.0 | 507 | 764 | 6.76 | 5 |  |
| church_bell | church_bell_2.wav | 1 | 7.00 | -11.4 | -11.4 | -24.5 | -20.0 | 448 | 721 | 6.29 | 6 |  |
| sign_creak | sign_creak_1.wav | 1 | 1.80 | -6.1 | -5.9 | -24.4 | -20.0 | 3439 | 4813 | 1.17 | 711 |  |
| sign_creak | sign_creak_2.wav | 1 | 1.53 | -5.7 | -5.7 | -22.5 | -20.0 | 2545 | 1802 | 0.77 | 779 |  |
| sign_creak | sign_creak_3.wav | 1 | 1.40 | -5.3 | -5.3 | -24.4 | -20.0 | 2448 | 2172 | 1.01 | 281 |  |
| wind_gust | wind_gust_1.wav | 1 | 4.69 | -9.0 | -9.0 | -25.1 | -20.0 | 1268 | 562 | 1.89 | 17 |  |
| wind_gust | wind_gust_2.wav | 1 | 4.06 | -8.6 | -8.6 | -24.3 | -20.0 | 1281 | 496 | 1.43 | 29 |  |
| wind_gust | wind_gust_3.wav | 1 | 4.31 | -7.7 | -7.6 | -25.4 | -20.0 | 1285 | 493 | 1.88 | 20 |  |
| ui_select | ui_select_1.wav | 2 | 0.05 | -1.6 | -1.6 | -27.5 | -27.5 | 2252 | 2252 | 0.02 | 2230 |  |
| ui_select | ui_select_2.wav | 2 | 0.05 | -1.6 | -1.6 | -25.2 | -25.2 | 1590 | 1590 | 0.02 | 2423 |  |
| ui_start | ui_start_1.wav | 2 | 0.55 | -3.3 | -3.3 | -26.9 | -24.0 | 1155 | 637 | 0.33 | 162 |  |
| ui_start | ui_start_2.wav | 2 | 0.55 | -2.3 | -2.3 | -26.9 | -24.0 | 1355 | 779 | 0.36 | 143 |  |
| ui_toggle | ui_toggle_1.wav | 2 | 0.07 | -1.6 | -1.5 | -24.4 | -24.4 | 5596 | 5596 | 0.03 | 5343 |  |
| ui_toggle | ui_toggle_2.wav | 2 | 0.07 | -1.6 | -1.4 | -24.4 | -24.4 | 5217 | 5217 | 0.03 | 5249 |  |

133 filer, 42 namn, totalt 24.66 MB. Högsta true peak -1.1 dBTP.

## Avvikelser mot kontraktet

- **`pistol_shot` har båda riktningarna i `files`** (1 till 4 realistisk, 5 till 8 mjuk), så en motor som slumpar bland `files` blandar dem. Fältet `groups` (`realistisk`, `mjuk`) finns för att välja. När Kim har valt plockas den andra riktningen bort ur `build.py` med en rad.
- **`hero_heartbeat_low` har två tempon** (`_1` 96 och `_2` 120 slag per minut). Motorn kan välja efter hälsan, annars slumpar den.
- **Extra fält per namn i manifestet:** `sources` (källor per fil), `loudness` (mätvärden per fil) och `groups` (bara pistolen). Kontraktets fält är oförändrade.
- **`radius_m` är 0 för ljud som inte är positionella:** `hero_heartbeat_low`, `lockon`, `star_pickup`, `amb_day` och `ui_*`. `lockon` och hjärtslagen är mono, `star_pickup` stereo.

## Öppet

1. **Kim lyssnar** på provlyssningssidan och väljer pistolriktning, i gatan och torrt. Det är domaren för allt som inte går att mäta.
2. **Commons-filerna som saknas** (se Källor): när strypningen släpper, kör `fetch.py` och sedan `build.py`. Bygget tar dem då automatiskt: de andra måsarna blandas in bland måsropen.
3. **Den riktiga akustiken är overifierad.** Ingen fil har spelats genom akustikdelens motor, som inte fanns i `web/src/audio/` när jag skrev det här. Efterklangen på provlyssningssidan är en enkel modell (flutter mellan två fasader med 1,2 dB förlust per reflektion och en svans), inte motorn.
4. **Mixen i spelet är overifierad.** `gain_db` och `radius_m` är satta efter rimlighet (gissat). Spelkoden och akustikdelen får justera dem när allt låter tillsammans.

## Rösternas villkor (läst 2026-12-11)

Rösterna i `web/public/assets/audio/voices/` är gjorda med ElevenLabs på en betald plan (Starter) och ligger i det
publika repot. ElevenLabs villkor för EES (https://elevenlabs.io/terms-of-use-eu, senast ändrade 2026-10-09, primär
källa) säger i 4(c)(ii) att användaren behåller alla rättigheter till sitt Output, i 1(c) att en betald plan får
användas kommersiellt, och i 4(a) att nedladdat Output får användas utanför tjänsten så länge villkoren och
Prohibited Use Policy följs. Inget i villkoren hindrar att filerna delas. Röstbibliotekets tillägg
(https://elevenlabs.io/vla, 2026-03-06) reglerar dem som delar en röst, inte den som använder en. Det som inte är läst:
Prohibited Use Policy i sin helhet.
