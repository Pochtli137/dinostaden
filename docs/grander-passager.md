# Gränderna som mesh-navet stängde (2026-10-30 kväll)

**2026-10-31 09.30:** rättningen finns i arbetskopian (`blender/city_build.py`, `PART_PIECES` och `_part_owner`), gjord av den andra sessionen, med ombyggda delar. Den är inte committad eller verifierad i `ihop` än. Texten nedan beskriver läget före rättningen.

`ihop` på ström 22.17: "varje gata nåbar" faller på samma gator som på batteri, så felet beror inte på strypningen. Före mesh-navet (`blender/cache/mesh_nav_before/city_next/nav.png`) nåddes alla gator utom två korta bitar av Järntorget. Efter mesh-navet nås inte Klockgjutargränd, Kolmätargränd, Stenbastugränd, Brantingtorget eller Inre borggården, och Högvaktsterrassen bara till 90 %.

**Orsak (mätt):** gränderna är byggnadspassager i planen (`city_plan.json` `passages`). `build_city.py` skär ut passagerna ur husens ytterkonturer (`carved`) men inte ur `building:part`. `pilot_gamla_stan.select_masses` byter en kontur mot dess låga delar när de täcker över 70 % av den, och delarna behåller hela sin polygon. Blender bygger därför en fasad tvärs över passagens mynning. Probens 1,0 m-snitt lägger en vägg där (Kolmätargrändens östra mynning: vägg vid x ≈ −118 från z −112,9 till −110,2), och navet stängs.

Delar som ligger över passager (area i m²): Kolmätargränd 1560113709 (13,6) och −342546272 (12,1), Klockgjutargränd −342546272 (20,1) och 1560113709 (12,2), Stenbastugränd −342546272 (20,8) och 1560113710 (29,4), Skeppar Olofs gränd 1557424931 och 1557424932, Myntgatan −342546288 och −342546297, och fem namnlösa passager med −342546288, −342546281, −340085305 och −340085296. Delarna −3425462xx ser ut att vara Slottets, så samma fel stänger troligen portarna till Brantingtorget och Inre borggården (inte prövat).

**Rättning (föreslagen, inte gjord):** klipp varje massas polygon mot passagerna innan Blender bygger den, på samma sätt som konturerna redan klipps. Till exempel i `city_build.py`, efter importen av `level_slice`, en omslagning av `P.select_masses` som gör `poly.difference(cut)` med `cut` = unionen av `PLANJ['passages']` och behåller den största biten. Sedan: bygg om delarna där passagerna ligger (`blender -b -P blender/city_build.py -- --tile <id>`), kör `build_city.py` igen (apply_mesh_nav vägrar en andra körning), och därefter `mesh_nav.mjs` och `apply_mesh_nav.py` enligt `docs/stan-rattning.md`. Domaren är `ihop`, steget "gatorna".

Planbild av mynningarna: rött är celler som mesh-navet tog bort, blått väggar, grönt gatornas linjer. Skriptet låg i scratchpad (`reach.py`, `plan.py`) och sparades inte i repot.
