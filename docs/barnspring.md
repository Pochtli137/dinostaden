# Barnen springer som barn (2026-11-21)

Kim 2026-11-21: "barnen springer jättekonstigt. tror det är för att dom är mindre men har samma långa löpsteg. fixa det. tänk hur pojken i ICO springer. som ett barn."

Kim hade rätt om orsaken. Klippen ur UAL1 är byggda för en vuxen: långa, svävande steg med benen i spagat, rak bål och tajta armar. På 15-åringarna (1,64 och 1,72 m) blev det 1,7 till 2,3 m långa steg. Nu tar de korta, snabba steg och lutar sig framåt, med armarna lösare och längre ut från kroppen. Gång, jogg och sprint är gjorda på samma sätt så att de hänger ihop. Spelets farter i m/s är oförändrade: gång upp till 2,2, jogg 5 och sprint 7,5.

## Vad som ändrats

`tools/anims/build_clips.py`, tabellen `CHILD`. Den gäller bara `girl15` och `boy15`, så de vuxna klippen byggs som förut.

| | gång | jogg | sprint |
|---|---|---|---|
| fötternas väg längs löpningen relativt höften (UAL1 = 1, förut jogg 0,6 och sprint 0,765) | 0,86 | 0,42 | 0,58 |
| svingfotens höjd över de första 8 cm (mindre hälspark bakåt och knälyft framåt) | 1 | 0,6 | 0,65 |
| framåtlutning över ryggen, huvudet tillbaka upp med 60 % av den | 3° | 13° | 15° |
| överarmarna ut från kroppen | 6° | 13° | 13° |
| armsvingens storlek | 1,15 | 1,1 | 1,0 |
| armbågen släppt mot rak | 0 | 20 % | 15 % |
| klippets takt (`tempo`) | 1,22 | 1,45 | 1,25 |

Vänster hand är 30 % mindre knuten. Höger hand behåller sitt pistolgrepp, och pistolen och greppet är orörda. Höftens studs är kvar på 10 cm i joggen och 8 till 9 cm i sprinten, men i nästan den dubbla takten. Benen böjs med samma tvåbens-IK som förut (`reshape_run`), och fötterna behåller sin vridning. Höjden skalas bara över de första 8 cm, så rullningen från häl till tå i marken är orörd. Den första versionen skalade hela höjden, och då gled foten 5 till 6 cm per steg i joggen.

`tools/figures/pack_figures.py` packar hjältarnas klipp med 60 nycklar per sekund (`ANIM_RATE`) i stället för gltfpacks 30. Med 30 blev det bara 19 nycklar per löpcykel, och markfarten i spelet hamnade 2 till 4 % ifrån det `speeds.json` mäter. Filerna blir 0,35 MB i stället för 0,32 MB.

## Siffrorna i spelets fart

Steg per minut och steglängd följer av markfarten i `speeds.json` och spelets fart. Gången räknas vid 1,4 m/s. Värdena står som tjejen / killen.

| | före | efter |
|---|---|---|
| gång 1,4 m/s | 119 / 115 steg/min, 0,71 / 0,73 m | 135 / 130 steg/min, 0,62 / 0,64 m |
| jogg 5 m/s | 176 / 169 steg/min, 1,70 / 1,77 m | 233 / 226 steg/min, 1,29 / 1,33 m |
| sprint 7,5 m/s | 201 / 193 steg/min, 2,24 / 2,33 m | 264 / 252 steg/min, 1,70 / 1,78 m |
| timeScale jogg / sprint | 1,37 / 1,11 och 1,32 / 1,07 | 1,25 / 1,17 och 1,21 / 1,12 |

Alla timeScale ligger inom `hero.js` tak. Siktgången i 2,0 m/s spelar nu gångklippet i 1,76, mot taket 1,8. Förut slog den i taket, och fötterna gled 5 %.

Fotglid per kontakt (`measure.py`, rå klippfil, vänster / höger fot, cm):

| | tjejen före | tjejen efter | killen före | killen efter |
|---|---|---|---|---|
| gång | 6,3 / 3,5 | 5,4 / 2,8 | 4,4 / 4,1 | 3,8 / 3,4 |
| jogg | 0,7 / 1,4 | 0,9 / 1,9 | 0,6 / 1,2 | 0,6 / 1,2 |
| sprint | 9,8 / 4,4 | 10,9 / 3,7 | 9,3 / 3,5 | 10,6 / 3,6 |

Sprintens vänsterfot är samma tåsnudd före isättningen som i `docs/studs.md`. Den räknas som kontakt, är oförändrad och är inte lagad. Lägsta sulpunkt i det packade klippet är −0,1 cm i joggen och −0,4 cm i sprinten.

## Bilder

`docs/barnspring/` innehåller två sorters blad:

- `blender_<tjejen|killen>_<gang|jogg|sprint>.jpg`: Blender (`blender/anims.py ... views=side,back real=0.05 n=16`, ihopsatt av `tools/anims/compare_sheets.py`). Raderna är sidan före och efter, sedan bakifrån före och efter. En bild visas var 50 ms i spelets tid, och marken rullar med spelets fart.
- `spelet_<tjejen|killen>_<jogg|sprint>.jpg`: i spelet på Västerlånggatan, var 50 ms. Bilderna är tagna bredvid hjälten och ur spelkameran, med de gamla och de nya klippen i samma testserver.

## Bygga om

```
DINO_FIGURES_RAW=$PWD/blender/cache/figures_raw     # bara i en worktree: rådata utanför den delade src_assets
python3 tools/anims/build_clips.py girl15 boy15
python3 tools/anims/measure.py girl15 boy15
python3 -I tools/figures/pack_figures.py anims/hero_girl15_clips.glb anims/hero_boy15_clips.glb
```

`gltfio.read_glb` läser nu en packad figur ur dess råkopia (`DINO_FIGURES_RAW` eller `src_assets/figures_raw`). Därför går mätningen och Blenderbladen att köra efter packningen.

## Overifierat

- Ingen har sett det i realtid. Allt ovan är stillbilder var 50 ms.
- Övergångarna mellan gång, jogg och sprint är inte granskade i bilder. Det gäller också uppbromsningen och vändningen på stället, som spelar gångklippet.
- Joggen bakåt (backning och tank-bakåt) spelar samma klipp baklänges och är inte tittad på.
- Sprinten mäts 2,6 % (tjejen) och 1,6 % (killen) snabbare i den packade filen än i råfilen som `speeds.json` bygger på. Det motsvarar ungefär 1 cm glid per steg i 7,5 m/s.
- Pistolen i sikte (`pistol_aim_upper` över benen) har ingen framåtlutning, eftersom överkroppen då kommer från siktklippet. Hur det ser ut när hon springer och siktar är inte tittat på.
