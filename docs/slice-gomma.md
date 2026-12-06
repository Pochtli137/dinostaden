# Provsträckan: gömma sig i husen (2026-10-29)

Kim 2026-10-29: "man ska också kunna göma sig i husen". Del: gömagenten. Ingen commit. `main.js`, `hero.js` och `index.html` är inte ändrade, kopplingen står sist under **Koppla in**.

Märkning: **mätt** (min körning), **tittat** (bildrutor jag sett), **inte provat**.

## Reglerna

| Regel | Värde | Var |
|---|---|---|
| Hjälten är inne och ingen dinosaurie har sett henne på | 4 s: den slutar följa henne | `SEARCH.LOST` i `dinos.js` |
| Därefter | går till platsen där den såg henne sist (dörren för T. rex och triceratops), stannar 3,5 m före, ser sig om 1 till 1,5 s (raptor) eller 2 till 3 s, raptorn nosar sedan 3 till 5 s vidare in längs hennes spår men aldrig närmare än 3,2 m, och sist går den hemåt i högst 12 s eller tills den är 15 m bort | `SEARCH` |
| Utomhus | som förut: hennes läge är känt i 10 s, eller så länge hon är inom 45 m | `dinos.js` |
| Hukad på ett gömställe | ingen dinosaurie ser henne om den inte står inom 1,5 m, eller inom 3 m vänd mot henne (±45°) utan en möbel emellan | `HIDE` i `hide.js` |
| Hukad utanför ett gömställe | synavståndet halveras, 35 m blir 17,5 m, och en möbel från 0,85 m skymmer henne | `HIDE.CROUCH_RANGE`, `COVER_H` |
| Skott | hörs 40 m, genom väggar (förut 25 m). Dinosaurien får hennes läge, går hela vägen fram, och i 1,5 s syns hon för alla med fri sikt | `SEARCH.HEAR`, `HIDE.REVEAL` |
| Tangent | C växlar hukläget. Shift med en riktning ställer henne upp | `hide.js`, koppling i `main.js` |

**Varför C och inte Ctrl:** Ctrl+W stänger fliken i Chrome och Firefox, och sidan kan inte stoppa det. Den som håller Ctrl och trycker W för att smyga framåt stänger alltså spelet. På Mac är Ctrl+klick högerklick, och klick är att skjuta. C krockar inte med RE4-kamerans W A S D Q E, pilarna, Shift eller Space. Ekot bör flytta till L, eftersom K väljer killen på titeln.

**Varför 3,5 m och 3,2 m:** dinosaurien stannar utanför de 3 m där regeln "rakt framför" gäller. Annars hittar den henne alltid när hon hukat sig där den såg henne sist, och då går det inte att gömma sig för en raptor som jagar en. Det är mitt val och inte Kims regel.

## Gömställena

`hide.js` tar fram gömställena när nivån laddas, ur varje interiörs dörr, `inward` och möbler (`pos`, `ax`, `ay`, `w`, `d`, `h`). Ingen tabell skrivs för hand, och ingen fil `hide_spots.json` behövs.

- **Kandidaterna** ligger 0,5 till 0,8 m från varje sida av en möbel som är minst 0,85 m hög och minst 0,95 m lång: disk, bar, köksbänk, kyldisk, hyllor, klädställ, lådor och tavelstaplar. En sockel på 0,5 m räknas inte.
- **Villkoren:**
  - Hjälten kan stå där (`nav.png`).
  - Platsen ligger i samma rum och nås från dörren.
  - Den ligger minst 2,5 m från dörren.
  - Den syns inte från en punkt 0,8 m innanför dörren, eftersom en vägg, en hög hylla eller en skymmande möbel står emellan.
- **Valet** rangordnar efter hur instängd platsen är (16 strålar på 1,2 m) och hur långt den ligger från dörren. Först tas en plats av varje sort, sedan fylls det på till högst tre, med minst 2 m mellan dem.
- **Reserv** för rum med färre än två platser: bord och skrivbord från 0,7 m räknas, och sikten bedöms från gatan 1,5 m utanför dörren i stället för innifrån.
- **Ingen provhytt:** möblerna i `interiors` har ingen provhytt och ingen trappa. Det vanligaste gömstället i klädbutikerna är mellan klädställen.

**Mätt på provsträckan:** 58 gömställen i 20 butiker. 18 butiker har tre, och Pane Fresco och växlingskontoret har två. Kåkbrinken hade bara ett utan reserven och får sina tre med den: två vid bordet (2,5 m isär) och en vid spisen. Sorterna är 23 mellan hyllorna, 16 bakom lådorna, 15 bakom disken, 2 bakom en display och 2 bakom bordet. Planerna för alla 20 butiker är tittade.

**Mätt på hela ön** (`web/public/assets/city/city.json` som det såg ut 15.31):
- 100 interiörer gav 284 gömställen på 40 ms.
- 88 rum har tre, 9 har två, 2 har ett och 1 har inget. Det är `ant-bodyart`, som saknar möbler.
- Väggtesterna görs bara mot väggarna nära rummet. `nav.los` mot alla 5 187 väggar hade varit för långsamt.

**Sol Art har ingen disk att gömma sig bakom.** Skrivbordet står i hörnet mot väggen, och det finns ingen plats bakom det. Testet "bakom disken" körs därför i Theodore's Home, och Sol Art provas med sina tre gömställen: mellan tavlorna i förrådet, bakom lådorna och mellan tavlorna vid mellanväggen.

## Dinosaurierna (`dinos.js`)

- **Synen** går genom `Hide.canSee` efter avstånd och väggar som förut. Utan en `Hide` är allt som förut.
- **Nytt tillstånd** `search` med faserna `goto`, `look`, `sniff` och `leave`. Efter dem kommer `wander`. Händelserna `dino_lost` och `dino_gave_up` loggas.
- **Spåret** styrs med ett eget avståndsfält mot den sista platsen, inte mot hjältens fält. Annars hade dinosaurien vetat var hon är. När den inte kan stå där hon står, till exempel mellan två hyllor eller i dörren för en T. rex, går sökningen ut från platsen över hjältens rutor tills den når en ruta som dinosaurien når. `nav.nearestOk` valde förut en ruta på andra sidan väggen, och då stod raptorn kvar på gatan.
- **Fönsterfält:** fältet räknas i ett fönster runt målet, högst 200 m i sida. Mätt: ett fält över hela öns rutnät (2 824 × 3 251) tar 91 ms och 37 MB.
- **Kostnad** (mätt, 5 dinosaurier, 600 rutor): 0,05 ms per ruta med och utan `Hide`, och 13 ms för att bygga `Hide` på provsträckan.

## Klippen

`tools/anims/build_clips.py` lägger till `crouch_idle` (`Crouch_Idle_Loop`) och `crouch_walk` (`Crouch_Fwd_Loop`, med IK som gången), plus `_lower` och `_upper` av båda. Filerna har nu 30 klipp och är 1,19 MB var.

- **De 24 gamla klippen är bit för bit oförändrade** (jämfört kanal för kanal).
- **Mätt med `measure.py`:s metod**, 240 sampel per sekund:

  | | Tjej | Kille |
  |---|---|---|
  | Markfart `crouch_walk` | 0,806 m/s | 0,747 m/s |
  | Glid per markkontakt, vänster och höger fot | 23,5 och 5,1 cm | 10,5 och 1,0 cm |
  | Huvudbenet över golvet, hukad | 0,82 till 0,92 m | 0,87 till 0,97 m |
  | Fötterna under golvet | 0,0 cm | 0,02 cm |

  Källan UAL1 glider själv 27,6 cm med vänster fot, eftersom den bakre foten släpar på tårna. Felet kommer alltså från klippet och inte från överföringen.
- **Tittat:**
  - 16 bildrutor av fötterna under ett varv. Den främre foten står still mot golvets linjer, och den bakre släpar på tån.
  - 12 bildrutor av `crouch_idle` för båda. De står stilla.
  - I spelet, med hjälten tillfälligt kopplad till klippet i testet: hon sitter hukad vid disken i Theodore's Home medan raptorn letar.
- **Inte provat:** att sikta med pistolen hukad. Överkroppens rättning av ryggen är gjord för stående klipp.

## Test: `web/src/tests/gom.mjs`

`URL=http://127.0.0.1:<port>/ node web/src/tests/gom.mjs`. Det tar cirka 6 minuter. Med `SNABB=1` hoppar testet över genomgången av alla butiker.

Testet installerar `Hide` självt om `main.js` inte har gjort det. Det flyttar hjälten längs rutnätet med `__game.teleport` i 7,5 m/s, spelets sprint, så att det inte beror på kamerans tangenter. Stjärnan flyttas bort från kartan, eftersom de flesta frön lägger den i Sol Arts förråd.

**12 av 12, mätt mot både arbetskatalogen och en kopia med HEAD:s `main.js`:**

| Kontroll | Utfall |
|---|---|
| Gömställen per butik | 58 i 20, ingen med färre än 2 |
| Sol Art, tre gömställen: raptorn ser henne vid dörren från 14 m och jagar | den tappar spåret 4,02 till 4,18 s efter att den såg henne sist och ger upp efter 9,2 till 10,6 s. Den slutar 11 till 14 m bort och har inte bitit |
| Skott från gömstället | raptorn är i jakt direkt, hittar henne efter 3,4 s med regeln "rakt framför" och biter efter 3,8 s |
| Stående på samma ställe | raptorn letar, nosar in, ser henne och biter efter 9,8 s |
| Theodore's Home, hukad bakom disken | tappar spåret efter 4,03 s och slutar 9,7 m bort |
| De 19 andra butikerna, första gömstället | 19 av 19 tappar henne och vandrar bort |
| Hukad utomhus | syns på 15 m, inte på 20 m. Stående syns hon på 30 m |
| T. rex jagar henne till Sol Art | går till dörren, letar och vandrar bort |

Spåren ritas i `spar_*.png` i testets OUT, med hjälten blå, dinosaurien röd och sökfaserna som prickar. De är tittade för Sol Art (alla fall) och för Theodore's Home.

**Röktest och ihop med `dinos.js` mot HEAD:s `main.js` (mätt):**
- `smoke` 16 av 16 med frö 1, 2 och 4.
- `ihop` 27 av 27.

Mot arbetskatalogen, där kameraagenten arbetar, föll `kameran vrids` (75° mot 129,8° på 1 s). Den kontrollen rör inte `dinos.js`.

## Inte provat, och vad som är kvar

- **Ingen människa har spelat.** Allt är provat headless.
- **Hjältens hukning finns inte i spelet** förrän `hero.js` och `main.js` har kopplats in enligt nedan.
- **En raptor som är nära** hinner ikapp. Med raptorn 9 m bakom och hjälten i 5 m/s hann den fram innan hon nådde förrådet (sett i en tidig körning). Att gömma sig kräver ett försprång eller en bruten sikt.
- **Ingen syns som är gömd.** Spelaren får ingen markering för gömställena, eftersom inga nya rutor fick läggas till. Disken och hyllorna är ledtråden.
- **`main.js`:s `updateFields`** räknar fält över hela rutnätet. På hela ön tar det 91 ms per fält (mätt), och det gäller jakten och inte gömningen.
- **Musiken** räknar inte `search` som hot. Se kopplingen.
- **Folket** hör fortfarande skott på 25 m (`people.js`).

## Koppla in

Se integrationsanteckningen i agentens svar. I korthet:
- `main.js` skapar `new Hide(level)`, växlar med C och anropar `hide.update(G.t, hero, input)` före `hero.update`.
- `hero.update` får `crouch: hide.crouch` och spelar `crouch_idle_*` och `crouch_walk_*` i 1,2 m/s utan stegljud.
- Kontrollraden får `<kbd>C</kbd> huka`.
