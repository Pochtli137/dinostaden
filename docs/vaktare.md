# Väktaren på Kastellholmsbron och programmen man skriver om (2026-12-11, röd med fenor 2026-12-14)

Kim 2026-12-11: "en stor väktardinosaur vid ingången till Kastellholmen. Man kan inte komma in där om man inte
programmerar om den, något man ska göra in game. Dvs spelet ska tillåta att man programmerar om spelet."

Kim 2026-12-14: "stordinosen står vänd åt fel håll och jag vill ha en röd med fenor på ryggen och hur ska man engaga
med den?" och samma dag om storleken: "den röda ödlan ska vara 50% större än t-rex".

## Vad som finns

En röd ödla med fenor längs ryggen ligger på Kastellholmsbron, längs bron, med huvudet mot den som kommer: mot
Skeppsholmen när hon kommer därifrån, mot Kastellholmen när hon står där. Den lyfter huvudet och ser på henne. Den
jagar ingen och skadar ingen, och inget skadar den. Den gör det dess program säger.

Storleken är en enda ratt, `VAKT.SCALE` i `web/src/vaktare.js`: 2,25 gånger Gamla stans tyrannosaurie, 20,7 m från nos
till svansspets och 9,75 m hög när den står. Kims ord lästes som hälften större än väktaren som låg där (som var en
tyrannosaurie i en och en halv gånger storleken, 13,8 m). Den andra läsningen, hälften större än Gamla stans
tyrannosaurie, är 1,5 och den storlek väktaren hade förut; `?vaktskala=1.5` visar den. Kim valde 2,25 den 20 december ("2.25 gånger större"); växeln står kvar för jämförelse. Allt annat räknas ur ratten i
`layout()`: hur snett den ligger, var den ställer sig, avstånden nedan, var lådorna står och hur fort den går. Vid 1,5
räcker kroppen inte till för att stänga bron på längden (bron är 6,9 m bred att gå på, kroppen 3,8 m över höften), så då
lägger den sig nästan tvärs över igen, 75 grader från brons linje.

Programmet är några rader som spelet kör på riktigt, tre gånger i sekunden: den översta raden vars villkor stämmer
bestämmer vad väktaren gör. Stämmer ingen rad fortsätter den med det den gjorde.

Från början:

```
1 om någon står nära mig     gör ryt
2 om någon kommer till bron  gör ställ dig i vägen
3 om ingen är här            gör lägg dig och sov
```

Vid var ände av bron står en styrlåda med programmet på skärmen. Med E (eller ett tryck på skylten "Programmet")
kommer programmet upp till vänster i bild, och väktaren syns bredvid. En ruta trycks, dess ord kommer fram, ett väljs,
och väktaren gör genast som det nya programmet säger. Raden som bestämmer just nu är tänd. Rader kan flyttas upp och
ner (ordningen avgör), läggas till (högst fem) och tas bort, och "Som från början" ger det första programmet.

### Hur man hittar programmet (2026-12-14)

Kim hittade inte styrlådan. Inget nytt ropar på henne; det som fanns har gjorts läsbart:

- Lådan står vid vägkanten till vänster om henne där hon går mot bron, 3 m från vägens mitt, med skärmen mot henne:
  på Skeppsholmen 23,5 m före brons mitt, på Kastellholmen 34 m efter den. Förut stod lådan på Skeppsholmen vid sidan
  av brofästet med skärmen åt ett annat håll.
- Skärmen är tänd och 1,8 m bred. Hela programmet står på den, och raden som bestämmer just nu står stort (läsbar från
  vägen ett tjugotal meter bort) och blinkar i takt med vad djuret gör: fort när den ryter, långsamt när den sover.
- En kabel går från varje låda längs vägkanten till djurets fot, och ett ljus löper i den mot djuret, fortare när den
  ryter. Kabeln följer med när djuret går.
- Lådorna står så långt från djuret att hon inte är "nära" där hon öppnar dem, och utanför det svansen sveper över när
  den vänder vid sidan av bron (annars fick den vänta på att hon gick från lådan innan den kunde göra det hon skrev).
- Första gången hon stoppas säger en rad text var programmet står (fanns förut).

| Kan känna | Betyder |
|---|---|
| någon står nära mig | hon är inom 11,25 m från dess kropp, räknat från nosen till svansroten (5 m gånger storleken) |
| någon kommer till bron | hon är inom 36 m från brons mitt (16 m gånger storleken) |
| någon springer | hon rör sig fortare än 4,6 m/s |
| ingen är här | varken nära eller vid bron |
| alltid, aldrig | |

| Kan göra | Vad som händer |
|---|---|
| ställ dig i vägen | går till brons mitt och lägger sig längs bron med huvudet mot henne: ingen kommer förbi |
| kliv åt sidan | reser sig, backar av bron och ställer sig på kajen på Kastellholmen, mellan vägen och vattnet: bron är fri |
| ryt, dansa, stå still | där den är; på bron gör den det liggande (huvudet kastas upp när den ryter, kroppen gungar när den dansar), vid sidan stående |
| lägg dig och sov | där den är; sover den på bron ligger den kvar i vägen, vid sidan går den några meter in på kajen och lägger sig under trädet |

Det finns alltså flera program som öppnar ön, och flera ändringar som ser rätt ut men inte gör det (att byta villkoret
på rad 2 till "aldrig" låter den ligga kvar på bron och sova). Det enda som öppnar är en rad som faktiskt säger "kliv åt
sidan" och som får bestämma. Programmet sparas i profilen (`kod.vaktare`), så väktaren är kvar som hon programmerade den.
Lådan på Kastellholmens sida finns för att hon inte ska kunna stänga in sig där.

Väktaren går inte, vänder sig inte, reser sig inte och lägger sig inte medan hon står intill dess kropp (5,1 m från
ryggens linje, 2,27 m gånger storleken), så den kliver aldrig på henne och vrider aldrig kroppen genom henne.

### Hur den stänger bron (2026-12-14)

Förut låg den tvärs över bron med sidan mot den som kom. Nu ligger den längs bron, 11 grader snett, och det som stoppar
henne är kroppen där den faktiskt är: ett fast stycke mellan varje två ben i ryggen som ligger så lågt att de är i
vägen, så brett som kroppen är just där (mätt i Blender, vänster och höger var för sig), och ett under varje fot när
den står. Liggande fyller bål, höfter, ben och svans bron från kant till kant (högst 0,2 m lämnas, hon är 0,7 m bred).
Det finns ingen vägg utöver kroppen. På bron ligger den vad programmet än säger; bara "kliv åt sidan" får den därifrån.

När den kliver åt sidan reser den sig, backar av bron med huvudet kvar mot henne, vänder på kajen och ställer sig på
remsan mellan vägen och vattnet på Kastellholmen, till vänster om vägen sett från Skeppsholmen, med huvudet tillbaka
mot Skeppsholmen högt över vattnet bredvid bron och svansen böjd undan trädet. Bron och vägen är fria från hela djuret.
Tillbaka vänder den där och backar ut på bron, så att den lägger sig med huvudet mot henne.

### Figuren (2026-12-14)

En egen figur, `web/public/assets/vaktare.glb` (1 416 232 byte, 24 258 trianglar; Gamla stans tyrannosaurie
`trex.glb` är 1 325 664 byte och 24 376 trianglar och är orörd). Den byggs av `blender/dinos.py` (`-- vaktare`) ur
Quaternius tyrannosaurie (CC0), samma källa som Gamla stans: röd hud med mörkare rygg och ljus buk, eget arbete; fenor
längs ryggen från nacke till svans, eget arbete, bundna till ryggens ben så att de följer med i alla klipp; och ett eget
klipp `sleep` där den lägger sig på magen med benen vikta under sig och armarna framåt. Samma klipp spelas baklänges när
den reser sig. Den packas av `tools/figures/pack_figures.py`. Rytandet är tyrannosauriens ljud, spelat långsammare ju
större djuret är. Rytandet skakar inte kameran.

### Vändningen, blicken och fotavtrycket (2026-12-20)

När den vänder på stället spelas inte gångklippet längre. Den står i viloklippet och kliver: en fot i taget lyfts när
den kommit 0,2 x skalan från där klippet vill ha den, är i luften 0,45 s och sätts ner där den ska stå när vändningen
är klar. Den andra står kvar i marken under tiden, med knät böjt genom benets två leder (`VAKT.STEP`, `STEP_S`,
`STEP_LIFT`, `SETTLE`). När den har vänt sätts en fot som står mer än 0,04 x skalan fel på plats innan den går eller
lägger sig, och gången börjar där i klippet där fötterna står som i vilan. Mätt i bildrutor var 0,1 s i samma
förflyttning: en fot på marken flyttade sig i snitt 0,41 m och som mest 0,80 m per 0,1 s under vändningarna förut, nu
0,035 m och som mest 0,13 m. Förflyttningen tar ungefär 3 s längre.

Står den vid sidan på kajen och följer henne med blicken hålls huvudet utanför brodäcket. Nosen ska vara minst
0,25 x skalan och huvudets ben minst 0,45 x skalan utanför däckets kant (`VAKT.DECK` 5,4 m från brons linje, uppmätt
till 5,25 till 5,5 m), annars vrider den huvudet mindre. Förut kom nosen in över däcket, 3,2 m från brons linje och 7,5 m upp, nu som
närmast 6,0 m från linjen. Det betyder att blickens värde (`look` i `vaktare()`) vid sidan är som mest 0,19, mot 0,95
förut: den vänder huvudet lite mot henne och ser mest förbi henne.

Lådorna under fötterna, de som stoppar henne, är så stora som foten är nära marken när den står: 0,4 x 0,62 x skalan
med mitten vid tårna (`FIG.PRINT`). Förut var de 1,7 gånger så breda som foten och stack ut över vägkanten och
kajkanten där foten inte gör det. Två kontroller i `vaktare_spel.mjs` föll på det redan i `3b5699b`.

Vakten i Flaggkuppen stod 9 m ut på bron, där väktarens hals ligger sedan den blev 2,25, och samtalet gick inte att
öppna. Han står nu där bron börjar på Skeppsholmen (`sido/quests/flaggkuppen.js`, `docs/kastellholmen.md`).

### Båda storlekarna, marschen och svansen (2026-12-20)

Kim valde mellan 1,5 och 2,25 (`?vaktskala=1.5` mot `VAKT.SCALE`) och tog 2,25 samma kväll. Grenen fungerar med båda.

Marschen i Flaggkuppen räknas ur väktarens kropp som den är när marschen börjar (`footprint()` i `vaktare.js`: en
kapsel runt varje bit av ryggens linje från nosen till svansspetsen, så bred som kroppen är där, också en lyft hals,
och stående en cirkel runt varje fot). Marschen går längs brons linje från vakten, och stövlarna och kameran håller
1,6 m på var sida fria från kroppen (`MARSCH_VAG` i `sido/quests/flaggkuppen.js`). Ligger kroppen på linjen slutar
marschen 2,5 m före den och börjar så långt bakåt som det kräver. Efteråt står hon 3,7 m förbi kroppens bortre ände,
och minst där marschen slutade innan väktaren blev större. Steglängden står i marschens inställning (`step`), som
minispelet läser.

| Väktaren | Kroppen längs bron (m) | Marschen börjar | Hon står efteråt |
|---|---|---|---|
| 2,25, liggande | 5,6 till 25,8 | -12,9 | 28,2 |
| 1,5, liggande, snett över bron | 11,6 till 16,1 | -5,7 | 26,0 |
| vid sidan, båda storlekarna | utanför linjen | 0,0 | 26,0 |

Liggande på bron håller den svansens slut på däcket. Vid 1,5 låg svansspetsen förut 3,3 m ut över vattnet och nere i
vattenytan (mätt på modellens hörn). Det är nytt på grenen: på main (`4ab7cb5`) står den gröna väktaren upprätt på
bron, och det av den som når ut över vattnet, 2,2 m på var sida, är som lägst 2,5 och 4,7 m upp. Nu böjs svansens två sista leder in där en del av svansens slut ligger lägre än
1,2 m ute över vattnet bredvid däcket (t 9 till 20), så lite som det kräver, till 0,3 m innanför kanten
(`VAKT.DECK_O`, `WET`, `TUCK_LOW`, `TUCK_IN`, `TUCK_MAX`, `tuck` i `vaktare()`). Vid 1,5 ligger spetsen nu på
däcket (18,1 m längs bron, 2,1 m från linjen, förut 16,1 och 7,6), och av svansens yta är 0,08 m ute över kanten,
0,26 m upp, under däckets ovansida (0,74 m). Vid 2,25 ligger svansen längs däcket och böjs inte. Mätt med
modellens alla hörn, böjda av skelettet, mot däckets kanter.

### Bildtiden i 2,25 (2026-12-20)

Mätt på nätström (`pmset -g batt` före varje körning), `SLOT_EXCLUSIVE=1`, processorn strypt fyra gånger, main
`4ab7cb5` mot grenen `3a07e7a` (webbträd `242b7355cfa2`), växelvis, med en uppvärmning per server först. Bron med
`vaktare_fart.mjs`: fyra körningar per kod, två med main först och två med grenen först, varje körning två varv
över de tre platserna. Kastellholmen med `fart.mjs` (`VY=kastellet,vraket,kastell_gl`): två körningar per kod, main
först. CPU p50 i ms (update plus render per bildruta); bildrutorna låg på 16,7 ms överallt.

| Plats | main | grenen | grenen minus main, medel av paren |
|---|---|---|---|
| bron, `langt` | 12,6 14,4; 13,5 15,0; 12,5 13,8; 13,0 14,4 | 13,1 15,0; 13,0 15,0; 12,6 14,1; 13,5 14,9 | +0,25 |
| bron, `vaken` | 12,7 13,9; 13,0 15,0; 13,8 13,8; 12,7 14,4 | 13,2 14,8; 12,7 14,4; 12,3 13,9; 13,1 14,5 | −0,05 |
| bron, `nara` | 13,1 14,2; 13,6 15,0; 12,9 13,9; 13,4 14,5 | 13,7 15,1; 13,3 14,5; 13,1 14,1; 13,7 14,7 | +0,20 |
| `kastellet` | 11,6; 11,0 | 11,3; 10,4 | −0,45 |
| `vraket` | 16,3; 15,8 | 16,1; 16,1 | +0,05 |
| `kastell_gl` | 12,2; 11,6 | 11,5; 10,9 | −0,70 |

Två körningar av samma kod skiljer 0,6 till 1,2 ms vid bron (samma varv) och 0,0 till 0,9 ms på Kastellholmen,
alltså mer än gränsen på 0,3 ms. Ingen plats är dyrare än gränsen i medel. Det andra varvet vid bron är 1 till 1,5 ms
dyrare än det första i båda koderna och har fler anrop (260 mot 276 vid `langt` på main). Väktarens egen logik syns i
`update` p50: +0,04 till +0,08 ms vid bron. Grenen har upp till 7 fler anrop vid bron (väktaren är fler delar).
GPU-tiden räknas inte: main gav 4,73 och 16,17 ms vid vraket i två körningar av samma kod. Råvärdena ligger i
`blender/cache/vaktare/fart_vf_*.json` och `blender/cache/fart/kf_*.json` (inte i git).

## Var det ligger

| Fil | Vad |
|---|---|
| `web/src/kod/program.js` | regelmotorn: ett program är ren data, `decide()` väljer rad, `edit()`, `move()`, `add()`, `remove()` |
| `web/src/kod/editor.js` | skärmen: ett programs rader som rutor man trycker på, för vilken sak som helst som har ett ordförråd |
| `web/src/vaktare.js` | väktaren, styrlådorna, ordförrådet (`VOCAB`), allt som går att ändra (`VAKT`), figurens mått (`FIG`) och `layout()` |
| `web/public/assets/vaktare.glb`, `blender/dinos.py` | figuren och hur den byggs |
| `web/scripts/vaktare_spel.mjs` | domaren: stoppad av kroppen från båda hållen (mitten, kanterna, sicksack), öppnar programmet, ändrar, går över, programmerar tillbaka, stoppad igen |
| `web/scripts/vaktare_fart.mjs` | bildtiden vid bron på tre platser |

`?vaktare=0` tar bort den, `?vaktskala=1.5` ger en annan storlek. Testkrokar: `window.__game.vaktare()` (läget) och `window.__game.vaktaren()` (saken själv,
`setProgram()`, `open()`, `close()`).

## Fler saker som går att programmera

Motorn och skärmen vet inget om väktaren. En sak blir programmerbar genom ett ordförråd (vad den kan känna och göra)
och ett första program, och genom att läsa `decide()` i sin egen bildruta. Kandidater: färjans tidtabell, traktorn,
brontosaurierna, folket på torget, gårdens djur. Inget av det är byggt.

## Beslut som ändras

Väktaren är en dinosaurie på Skeppsholmen som inte betar, vilket Kims beslut från 2026-12-06 inte räknade med. Den
jagar ingen, så regeln "inga jagande dinosaurier på Skeppsholmen" står kvar.

## Inte gjort

- Ingen röst och ingen person förklarar väktaren; en rad text första gången hon stoppas säger var programmet står.
- Sixten och Mormors tips till Vraket säger "gå över bron" utan att nämna väktaren.
- Vid sidan ser den mest förbi henne, eftersom huvudet hålls utanför brodäcket. Står den vriden utåt ungefär
  0,1 radianer (`L.sideH`) får huvudet mer utrymme, men svansen kommer då ungefär 1 m närmare vägen och trädet (uppskattat
  5,2 m från stammen, kronan har radien 4,4). Det är inte gjort.
- Marschen räknas ur kroppen när den börjar. Reser sig väktaren och går medan marschen pågår, följer marschen inte med.
  Marschen med väktaren vid sidan är räknad men inte sedd i bild.
- Bildtiden i 1,5 är inte mätt (Kim valde 2,25).
- Etiketten "ställ dig i vägen" står kvar fast den lägger sig i vägen.
- Sover den vid sidan och hon står vid lådan på Kastellholmen ligger lådan utanför "nära"; går hon mot bron längs vägen
  kommer hon inom 11,25 m från den sovande och raden om "nära" stämmer.

`web/scripts/vaktare_profil.mjs` prövar att programmet följer profilen: en ny profil, raden ändrad på skärmen, sidan omladdad och Fortsätt. Programmet är detsamma och bron är öppen (10 av 10, 2026-12-11).
