# Tunnelbanan Gamla stan (stängd) och Munkbroleden (2026-12-01)

Kim 2026-12-01: "fixa dit tunnelbanen där den ska vara (den ska dock vara stängd). också, det ligger ett stort hus där munkbroleden nu ligger, ta bort det huset och lägg bilvägen där."

Märkning: **evidens** (mätt i data eller sett i en bild, med källa), **räknat**, **uppskattat** (läst ur foto, ungefär en kvarts meter), **gissning** (allmän kunskap utan källa), **påhittat** (spelets eget).

## Vilket hus det var

OSM way **23745132**, `building=roof`, `height=6`, `layer=1`: taket över tunnelbanestationens plattformar, 150 m långt och 1 968 m² [evidens, OSM-utdraget `src_assets/gamla-stan/osm_gamla_stan_raw.osm`, objektet senast ändrat 2026-09-08]. `tools/slice/build_city.py` tog varje objekt med taggen `building` som ett hus (`load_buildings_raw`), så taket restes från gatan till en takfot med fönster, dörrar och sadeltak, och kedjan försökte till och med lägga en butik i det (Pressbyrån, som ligger inne i stationen). Delarna `building:part` 1557272468 och 1557272469 (uppgångens paviljong) följde med som husets delar.

Rättat i kedjan, inte gömt i spelet: `build_city.py` tar inte med `building=roof` eller byggnadsdelar inne i ett tak som hus. Det finns ett enda sådant objekt i utdraget. Stationen står där som landmärke.

## Vad som är belagt om platsen

| Vad | Källa | Typ |
|---|---|---|
| Stationens läge: nod 4225502323 `railway=station`, `station=subway`, `name=Gamla stan` på (−215, 190) i spelets ram | OSM | evidens, primär |
| Uppgång Mälartorget: nod 486085165, skjutdörr 2 m, i sydgaveln på det gula huset way 23745131 (kv. Icarus, Munkbrohallen) | OSM, och Holger Ellgaard 2016, Commons "Kvarteret Icarus, Munkbrohallen, 2016a.jpg" (CC BY-SA 4.0): blå skylt över dörrarna, rund T-skylt på hörnet | evidens |
| Uppgång Munkbroleden: nod 3596988872, slagdörr 1,3 m, i paviljongen way 1557272469 (höjd 4,5 m) | OSM, och AleWi 2016, Commons "Ingång till Tunnelbanan - Gamla Stan 1.jpg" (CC0): glas i mörka ramar, blå skylt, T på stolpe | evidens |
| Uppgång Riddarholmen: nod 401798228, 4 m bred utan dörr, tunnelmynning på Munkbrohamnen | OSM, och Arild Vågen 2015, Commons "Gamla stans tunnelbanestation July 2015.jpg" (CC BY-SA 4.0): vit mur, blå skylt, T på stolpe | evidens |
| Plattformarna ligger uppe på banvallen, inte i gatuplanet: höjdmodellen har en platå 5,8 till 6,2 m över kajerna under spåren | Lantmäteriet Markhöjdmodell grid 1 (CC0), spelets `terrain.bin`; OSM:s nivåer (plattform 0, biljetthall −1, trappor uppåt från gatan) säger samma sak | evidens, primär |
| Hallen: platta tak i trappsteg tvärs över spåren, i höjd med Centralbrons körbana, mörk vägg och paviljong under dem längs Munkbroleden | Holger Ellgaard 2011, Commons "Centralbron södra del 2011.jpg" (CC BY-SA 3.0) | evidens, ett foto |
| Munkbroleden: två enkelriktade körbanor med ett körfält var (way 1126693172 och 1126693174, `lanes=1`, asfalt, 30 km/h) och en cykelbana (way 1354003143, asfalt) | OSM | evidens |
| Körbanan är en sammanhängande asfaltyta från kant till kant, med gångbana och kantsten längs stationen | Holger Ellgaard 2009, Commons "Munkbroleden 2009.jpg" (CC BY-SA 3.0), och fotot från 2011 | evidens, två foton, äldre än dagens gata |
| Stationens västra plattform och två av de fyra spåren ligger under Centralbron | OSM (`tunnel=yes`, `layer=-1` på plattform och spår, Centralbrons körbanor ovanpå), AleWi 2016 "Gamla Stan perronger.jpg" (betongtak över plattformen) | evidens |

Uppskattat ur fotona: murens fält och pilastrar, takens höjd över däcket (4,5 och 5,1 m), stolparnas platser, skyltarnas mått. Påhittat: allt som säger stängt (jalusierna och skyltarna "STÄNGT"); stationen är öppen i verkligheten.

## Vad som byggdes

`tools/slice/tunnelbanan.py` läser OSM och skriver `blender/cache/tunnelbanan.json` (takets kontur, plattformar, spår, uppgångarna med dörrens läge och riktning, skyltarnas platser). `blender/landmarks/tunnelbanan.py` bygger landmärket `tunnelbanan` (delen `t-4_2`) ur den:

- **Muren mot Munkbroleden** längs takets kontur, från gatan upp till däcket och en bröstning 1,1 m över det, med sockel, mörka fält mellan pilastrar och ett räcke överst.
- **Däcket** på banvallens nivå (5,9 m över kajerna, mätt i höjdmodellen innan marken formas): makadam, östra plattformen, rälerna i de spår som går genom konturen.
- **Taken**: tolv platta tak i trappsteg tvärs över spåren från plattformens norra ände till hallens södra, på stolpar.
- **Tre uppgångar på OSM:s platser**, alla stängda: neddragen jalusi, blå skylt med ett vitt T och "GAMLA STAN", skylten "STÄNGT", och en rund vit skylt med blått T (ritad för hand: en vit skiva och två blå rektanglar, ingen bildfil). Mälartorget: i gaveln på det gula huset, T-skylten på hörnet. Munkbroleden: paviljongen med glas i mörka ramar, T på stolpe. Riddarholmen: en vit betongfront in i banvallen på Munkbrohamnen, T på stolpe.
- Texten skrivs av skyltkedjan (`tools/signs/build_signs.py`, `signs.json` nyckeln `station`), inte som mesh.

Det går att gå fram till varje uppgång men inte in: konturen och tunnelmynningens block är stängd mark (`tools/slice/tunnelbanan_nav.py`, 191 m² mindre gångbar yta, allt vid tunnelmynningen).

**Vad jag valde bort:** ingen interiör, inga tåg, ingen plattform att gå på. Från gatan ser man inte upp på däcket (det ligger 4 till 4,5 m över gatan); det man ser är muren, räcket, takens undersidor och stolparna, så spåren och plattformen är byggda enkelt. Stationsnamnet på plattformen och bänkar finns inte.

**Munkbroleden:** asfalten kommer som förut ur OSM (`tools/slice/build_asphalt.py`), med körfältens antal och bredd ur taggarna. Nytt: inom 38 m från stationen sluts mellanrummen mellan de tre remsorna (två körbanor och cykelbanan) till en körbana, 1 021 m² mer asfalt. Trottoar med kantsten längs stationens mur och husen (`build_sidewalks.py`, Munkbroleden 3,0 m, uppskattat ur fotot från 2011). Kedjan ritar inga vägmarkeringar och har ingen trafik på någon bilväg (jämfört med Skeppsbron), så Munkbroleden har det inte heller.

**Det som följde:** terrängen (muren står på gatan: höjdmodellens slänt öster om konturen tas ner till gatans nivå, och marken inne i konturen stiger från gatan till strax under däcket), sex delar ombyggda med nya ljuskartor (`t-4_0`, `t-4_1`, `t-4_2`, `t-4_3`, `t-3_2`, `t-3_3`), trottoarerna, gatulivet (ingen hängskylt framför stationens skyltar; "Gamla Stans Fisk" är `seafood` som i OSM i stället för `souvenir`, och 16 andra hängskyltar har fått OSM:s typ), skyltarna (gatunamnsplattorna som satt på det borttagna huset står nu på stolpe eller föll bort), silhuetten och den förberäknade synligheten.

## Kedjan

```
tools/slice/tunnelbanan_bygg.sh          # allt nedan i ordning, cirka 3 minuter
tools/slice/tunnelbanan_bygg.sh efter    # bara trottoarer, gatuliv, skyltar, silhuett
cd web && URL=http://127.0.0.1:<port> REGION=gamla_stan scripts/slot.sh node scripts/pvs_bake.mjs
cd web && URL=http://127.0.0.1:<port> scripts/slot.sh node scripts/kollision_vagg.mjs   # väggens framsida som fotavtryck (city.json solids), efter varje ombyggnad av stationen eller väggarna
```

1. `python3 -I tools/slice/tunnelbanan.py --apply`: taket ur planen (`blender/cache/city_plan.json`) och ur `city.json`:s lista över hus. Väggarna och den stängda marken är takets kontur som förut, och varje väggindex är kvar, så `houses.json`, skyltarna och fotoväggarna pekar rätt. En ny körning av `build_city.py` ger samma väggar.
2. `tools/terrain/build_terrain.py` (läser konturen), sedan `tunnelbanan.py` igen (läser höjderna).
3. `tunnelbanan_nav.py` och `apply_mesh_nav.py --add`: tunnelmynningens block i navet (fjärde passet i `city.json` `mesh_nav.pass_tools`).
4. `build_asphalt.py`, `tools/phototex/city_tiles.py` för de sex delarna, `swap_tiles.py`, `manifest_totals.py`.
5. `build_sidewalks.py`, `build_dressing.py`, `build_signs.py`, `build_silhouette.py`.
6. Baka om synligheten.
7. `kollision_vagg.mjs`: `build_city.py` skriver `city.json` på nytt utan `solids`, och utan dem går hon 0,17 till 0,23 m in i väggens galler och kakelfält (`docs/kod.md` Kollisioner, 2026-12-13).

Kedjan behöver de råa delarna för resten av ön i `blender/cache/city/` och `blender/cache/city_next/` (länkar till huvudkatalogens cache räcker), och `blender/cache/junotappan.json`. Om `build_city.py` körs om måste navpassen köras igen, som för Junotäppan.

**Stationen byggs i absoluta höjder** (meter över kajerna) och flyttas ner med det lyft spelets shader lägger på, som Junotäppan. Delbygget kastar allt som ligger under marken, så marken inne i konturen måste ligga under allt som byggs: därför formas terrängen där.

## Bilder

`web/scripts/munkbro_bilder.mjs` tar femton vyer (nio där hon står, sex med fäst kamera) till `blender/cache/munkbro/<TAG>_<vy>.png`. Bladen med före, efter och ett foto bredvid: `blender/cache/munkbro/jamforelse_*.jpg`.

## Avviker från verkligheten

- **Centralbron och järnvägen saknas på ön.** I verkligheten går Centralbrons sex körfält över stationens västra halva och Västra stambanan väster om den, på viadukt över Munkbrohamnen. I spelet är banvallen väster om stationen en kulle av gatsten som hon kan gå upp på, som förut, och kulissens broar börjar först vid öns kant. Stationens västra plattform och två spår, som ligger under bron, är inte byggda. Det är den största avvikelsen.
- **Tunnelmynningen på Munkbrohamnen** sitter i verkligheten i en lång vit mur under järnvägen. I spelet är den ett fristående betongblock in i slänten.
- **Tunnelbanebroarna mot Slussen** i kulissen landar på kajen i gatunivå (som förut), inte på däckets nivå, så spåren slutar i hallens södra gavel.
- **Körbanans bredd** följer OSM (ett körfält i var riktning). Fotona från 2009 och 2011 visar en bredare gata; den har byggts om sedan dess, och jag har inget foto av dagens gata sedd uppifrån.
- **Mälartorgets uppgång** är en jalusi och en skylt framför husets vanliga fasad. Den riktiga har glasade dörrar i ett skyltfönsterparti, och husets inglasade uteservering bredvid är i spelet ett litet vitt hus (OSM:s byggnadsdel 1557272872).
- **Muren** är betong med mörka fält. Fotot från 2011 visar mörka skärmar och galler under takkanten, på avstånd; detaljerna är gissade.

## Större versionen (byggd 2026-12-05, se `docs/munkbroleden-slussen.md`)

Bygg Centralbron och järnvägsviadukten över ön mellan kulissens brofästen (Centralbron lämnar ön vid z 77 till 105 i norr och z 270 i söder, alltså just över stationen). Då hamnar stationens västra halva under bron som i verkligheten, kullen av gatsten försvinner, och tunnelmynningen får sin mur.
