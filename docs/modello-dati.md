# Modello dati a grafo

I moduli in `src/model` rappresentano uno schema pneumatico come grafo. Lo schema è un oggetto
JSON (`CircuitDoc`): il modello lo legge, lo valida e lo trasforma; non ci sono classi da
istanziare a mano.

| Elemento | Dove | Note |
|---|---|---|
| Nodo | `ComponentData` (file) → `Component` (validato) in `components.ts` | ha un `id`, porte e parametri |
| Porta | `PortSpec`, riferimento `"V1.14"` (`parseRef`) | nome e ruolo: `supply`, `work`, `exhaust`, `pilot` |
| Arco | `ConnectionData` in `circuit.ts` | linea non orientata `{from, to}` tra due porte |
| Rete | `nets()` in `circuit.ts` | insieme di porte unite da linee, tutte alla stessa pressione |

Una porta può avere più linee: equivale a un raccordo a T.

Un **collegamento diretto** (porte di due componenti a contatto, senza linea) si salva come un collegamento
normale `{from, to}`, senza tubo né pieghe: «diretto» è solo un fatto di disegno, ricavato dalla posizione
delle porte (`src/model/direct.ts`). Per questo gli schemi delle versioni precedenti si aprono uguali, e uno
schema con collegamenti diretti si apre anche nelle versioni precedenti (lì si vede un piccolo tratto di
linea tra le due porte).

## Componenti

Il catalogo (`DEFS` in `components.ts`) è diviso in categorie, come la palette dell'editor.
Le porte seguono la numerazione ISO 5599 (1 alimentazione, 2/4 utilizzo, 3/5 scarico, 12/14 pilotaggio).
Tutti i tipi accettano `max_pressure`; i parametri di simulazione (`conductance` in dm³/(s·bar),
`critical_ratio`) hanno valori predefiniti ragionevoli. I componenti con un passaggio d'aria
accettano anche `flow`, la portata nominale Qn di catalogo (6 bar a monte, 5 bar a valle): se
`conductance` manca, la simulazione ricava C da Qn con la formula ISO 6358 e il rapporto critico
(`conductanceFromFlow`); se ci sono entrambi vale `conductance`.

Le aperture (`opening` degli strozzatori, `cushion_opening_rod` e `cushion_opening_cap` dei cilindri) si scrivono in
percentuale (`"35 %"`) oppure come frazione (`0.35`); vanno da 0 a 100 %.

| Categoria | Tipo (`type`) | Nome | Porte | Parametri principali |
|---|---|---|---|---|
| Alimentazione e trattamento aria | `pressure_source` | Alimentazione | 1 | `pressure`, `flow`? |
| | `air_reservoir` | Serbatoio | 1, 2 (stesso volume; 2 può restare tappata) | `volume` |
| | `compressor` | Compressore (come un'alimentazione) | 1 | `pressure`, `flow`? |
| | `air_filter` | Filtro | 1 → 2 | `filter_kind` (`none`, `manual`, `auto`, `oil`, `absorbing`, `coalescing`, `coalescing_auto`, `separator`, `separator_auto`, `centrifugal`, `carbon`, `indicator`, `double`), `clogging`? |
| | `lubricator` | Lubrificatore | 1 → 2 | `lub_drain` (`no`, `yes`) |
| | `frl_unit` | Gruppo FRL | 1 → 2 | `setpoint`, `frl_style` (`detailed`, `simplified`) |
| | `pressure_regulator` | Riduttore di pressione | 1 → 2 | `setpoint` |
| | `filter_regulator` | Filtro riduttore | 1 → 2 | `setpoint` |
| | `air_dryer` | Essiccatore | 1 → 2 | `dryer_kind`, `purge`? |
| | `heat_exchanger` | Scambiatore di calore | 1 → 2 | `exchange_kind` (`cool`, `heat`) |
| | `pressure_gauge` | Manometro | 1 | |
| | `silencer`, `exhaust`, `plug` | Silenziatore, scarico in atmosfera, tappo | 1 | |
| | `junction` | Punto di connessione: più linee unite nello stesso punto (raccordo a T o a croce) | 1 | può restare scollegata |
| Intercettazione e collegamenti | `shutoff_valve` | Rubinetto di intercettazione (parte aperto) | 1, 2 | |
| | `lockout_valve` | Valvola 3/2 di sezionamento con lucchetto (parte aperta; chiusa scarica da 3) | 1, 2, 3 | |
| | `quick_coupling` | Innesto rapido: presa 1, spina 2 | 1, 2 | `coupling` (`plain`, `check_one`, `check_both`), `coupling_state` (`coupled`, `uncoupled`) |
| | `three_way_cock` | Rubinetto a tre vie: 1 su 2 (all'avvio) o su 4 | 1, 2, 4 | |
| | `flexible_hose` | Tubo flessibile | 1, 2 | `length`?, `inner_diameter`? (volume della linea) |
| | `rotary_joint` | Giunto rotante | 1, 2 | |
| | `manifold` | Basetta di distribuzione: tutte le porte sullo stesso volume | 1, 21–24 (le uscite possono restare libere) | `volume` |
| | `sheet_reference` | Rimando ad altro foglio: collegato ai rimandi pneumatici con la stessa descrizione (`label`), anche su altri fogli | 1 | |
| Valvole distributrici | `directional_valve` | 2/2, 3/2, 3/3, 4/2, 4/3 (centri chiusi, in scarico), 5/2, 5/3 (centri chiusi, in scarico, in pressione), oppure corpo personalizzato | ISO 5599 | `function`, `actuation_14`, `actuation_12`, `cam_14`?, `cam_12`?, `override`? (`none`, `push`, `detent`), `boxes`?, `aux_14`?, `aux_12`?, `initial`? (`14`, `12`), `dominant`? (`14`, `12`): vedi «Valvole personalizzate» |
| Valvole di blocco e logiche | `check_valve` | Non ritorno | 1 → 2 | `cracking_pressure`, `check_spring` (`no`, `yes`: con la molla apre a 0,5 bar se `cracking_pressure` manca) |
| | `pilot_check_valve` | Non ritorno pilotata | 1, 2, 21 (pilotaggio) | `pilot_pressure` |
| | `double_pilot_check` | Doppia non ritorno pilotata: 1 → 2 e 3 → 4 liberi, i ritorni aperti dall'altra linea | 1, 2, 3, 4 | `pilot_pressure` |
| | `shuttle_valve` | Selettore (OR) | 1, 3 → 2 | |
| | `and_valve` | Due pressioni (AND) | 1, 3 → 2 | |
| | `quick_exhaust_valve` | Scarico rapido | 1, 2, 3 | |
| Regolazione | `flow_control_valve` | Strozzatore bidirezionale | 1, 2 | `opening` (0–100 %, predefinita 100 %), `conductance` o `flow` a tutta apertura |
| | `fixed_orifice` | Strozzatore fisso (ugello) | 1, 2 | `diameter`, `conductance`? (se manca, dal diametro) |
| | `soft_start_valve` | Valvola di avviamento progressivo | 1, 2 | `fill_opening`, `switch_ratio` |
| | `one_way_flow_control` | Regolatore di flusso unidirezionale | 1, 2 | `opening`, `conductance` o `flow` a tutta apertura nel verso strozzato, `free_conductance` |
| | `roller_flow_control` | Strozzatore a rullo: libero a riposo, strozzato con il rullo premuto | 1, 2 | `pressed_opening`, `cam_14`? |
| | `relieving_regulator` | Riduttore con scarico | 1, 2, 3 | `setpoint` |
| | `piloted_regulator` | Riduttore pilotato a distanza: l'uscita segue il pilotaggio | 1, 2, 12 | `ratio` |
| | `proportional_regulator` | Regolatore proporzionale (in simulazione alla pressione impostata) | 1, 2, 3 | `setpoint` |
| | `pressure_intensifier` | Moltiplicatore di pressione | 1, 2 | `ratio` |
| | `relief_valve` | Valvola limitatrice | 1, 3 | `setpoint` |
| | `sequence_valve` | Valvola di sequenza | 1, 2, 3, 12 | `setpoint` |
| | `time_delay_valve` | Temporizzatore | 1, 2, 3, 12 | `delay`, `pilot_pressure` |
| Attuatori | `single_acting_cylinder` | Cilindro a semplice effetto | A | `bore`, `stroke`, `rod`?, `mass`, `load`, `friction`, `static_friction`?, `mounting_angle`?, `spring_force`, `single_kind`? (`push`, `pull`), `spring_return`? (`yes`, `no`), `load_profile`?: vedi «Cilindri: varianti e profilo di forza» |
| | `double_acting_cylinder` | Cilindro a doppio effetto | A, B | come sopra |
| | `double_rod_cylinder` | Cilindro a doppio stelo | A, B | `bore`, `stroke`, `rod`, `rod2`? (secondo stelo, se diverso) |
| | `locking_cylinder` | Cilindro con bloccaggio dello stelo: fermo finché L non è in pressione | A, B, L | come il doppio effetto, `unlock_pressure` |
| | `end_lock_cylinder` | Cilindro con bloccaggio di fine corsa: a riposo resta agganciato finché A non è in pressione | A, B | come il doppio effetto, `unlock_pressure` |
| | `bellows_cylinder`, `diaphragm_cylinder`, `pneumatic_muscle` | Soffietto, cilindro a membrana, muscolo pneumatico (semplice effetto) | A | `bore`, `stroke`, `spring_force` |
| | `rodless_cylinder` | Cilindro senza stelo | A, B | `bore`, `stroke`, `cushioning`?, `magnet`? |
| | `gripper` | Pinza a griffe parallele (A chiude, B apre) | A, B (solo A a semplice effetto) | `bore`, `stroke` (per griffa), `gripper_kind` (`double`, `single`), `magnet`? |
| | `rotary_actuator` | Attuatore rotante | A, B (solo A a semplice effetto) | `angle`, `rotary_kind` (`double`, `single`); in simulazione `displacement`, `mass`, `load`, `friction`, `spring_force` |
| | `air_motor` | Motore pneumatico | 1, 2 | `motor_kind` (`reversible`, `one_way`) |
| Vuoto | `vacuum_ejector` | Generatore di vuoto (eiettore) | 1, 2 (vuoto), 3, 4 (soffio, con `blowoff: yes`) | `max_vacuum`, `suction_conductance`, `blowoff` |
| | `vacuum_pump` | Pompa del vuoto | 1 | `vacuum` |
| | `suction_cup` | Ventosa | 1 | `diameter` |
| Misura e segnalazione | `pressure_sensor` | Sensore di pressione analogico (schemi precedenti; non più nella palette) | 1 | `range_max` |
| | `converter` | Convertitore di segnale | 1 (P, T); 1, 2 (F); nessuna (G, S, W, L) | `converter_input` (`P`, `F`, `T`, `G`, `S`, `W`, `L`), `converter_output` (`switch`, `analog`, `digital`), `electronics`, `cylinder` (sigla, per G, S, W) |
| | `pressure_indicator` | Indicatore di pressione | 1 | `indicator_kind` (`optical`, `digital`, `acoustic`), `threshold`, `display_unit` (`bar`, `MPa`, `kPa`) |
| | `flow_meter` | Misuratore di portata | 1, 2 (solo 1 con l'indicatore) | `meter_kind` (`meter`, `indicator`) |
| | `differential_gauge` | Manometro differenziale | 1, 2 | `threshold`? |
| | `thermometer` | Termometro | 1 | |

Il pressostato (`pressure_switch`, categoria «Elettrico») ha l'opzione `switch_kind`: `mechanical`, `electronic`
o `vacuum` (vacuostato: interviene quando il vuoto supera `setpoint`).

Nel convertitore `threshold`, `hysteresis`, `scale_min` e `scale_max` si scrivono nell'unità dell'ingresso: `"4 bar"`,
`"500 Nl/min"`, `"60 °C"`, `"80 mm"`, `"200 mm/s"`, `"300 N"`, `"50 %"`. Con l'uscita a scambio valgono soglia, isteresi e
`switch_logic` (`no`, `nc`); con quella analogica `analog_signal` (`4-20mA`, `0-20mA`, `0-10V`, `1-5V`); con quella
digitale `resolution` (`8` … `16` bit). `output_type` e `bus` servono alla distinta.

I cilindri e la pinza hanno l'opzione `magnet` (`no`, `yes`): il pistone magnetico per i sensori reed.

Le valvole distributrici hanno `function` (`2/2`, `3/2`, `3/3`, `4/2`, `4/3`, `4/3E`, `5/2`, `5/3`, `5/3E`, `5/3P`) e un
comando per lato (`actuation_14`, `actuation_12`), con i comandi di ISO 1219-1:

| Comando | Valore | Comportamento in simulazione |
|---|---|---|
| Solenoide diretto | `solenoid` | eccitato o diseccitato con un clic |
| Solenoide e valvola pilota, alimentazione interna | `solenoid_pilot` | come il solenoide, ma commuta solo se la porta 1 supera la pressione minima di pilotaggio (`min_pressure`, 2 bar se non indicata) |
| Solenoide e valvola pilota, alimentazione esterna | `solenoid_pilot_ext` | aggiunge la porta 14 (o 12) per l'aria del pilota, che deve superare la pressione minima |
| Solenoide proporzionale, piezo, motore passo passo | `proportional`, `piezo`, `stepper` | come il solenoide (tutto o niente) |
| Pilotaggio pneumatico, differenziale | `pilot`, `pilot_differential` | aggiunge la porta 14 (o 12); commuta oltre la pressione minima |
| Pulsante, leva, pedale, pedale a bilanciere | `manual`, `lever`, `pedal`, `pedal_double` | azionati finché si tiene premuto |
| A trazione, a spinta e trazione, a rotazione, impugnatura amovibile (senza arresto) | `pull`, `pushpull`, `rotary`, `grip` | azionati finché si tiene premuto, come il pulsante `manual` |
| Leva con arresto, a spinta e trazione con arresto, selettore rotativo, chiave | `lever_detent`, `pushpull_detent`, `rotary_knob`, `key` | restano dove li si lascia; con l'arresto sui due lati è un solo comando a due (o tre) posizioni |
| Rullo, tastatore, tastatore regolabile | `mechanical`, `plunger`, `plunger_adjustable` | a mano, o da un cilindro a fine corsa (finecorsa) |
| Rullo unidirezionale (leva ribaltabile) | `roller_oneway` | con un finecorsa dà un impulso solo mentre lo stelo arriva verso la camma (ultimi 5 mm), non quando torna indietro né da fermo |
| Molla | `spring` | ritorno |
| Ritorno pneumatico, alimentazione interna | `air_return` | ritorno con l'aria della porta 1; senza pressione la valvola resta dov'è |
| Ritorno pneumatico, alimentazione esterna | `air_return_ext` | aggiunge la porta 12 (o 14) che alimenta il ritorno |
| Molla e molla pneumatica | `spring_air_return` | ritorno sempre, come la molla |

Gli scarichi lasciati liberi scaricano in atmosfera. La palette propone valvole già configurate (`presets`), per esempio
"3/2 NC a rullo" o "5/2 bistabile pneumatica", e serbatoi di volume diverso.

Un comando meccanico (`mechanical`, `plunger`, `roller_oneway`) può essere un **finecorsa** azionato da un cilindro: `"cam_14": "C1+"`
significa che il lato 14 è azionato quando lo stelo di C1 è tutto fuori, `"C1-"` quando è tutto
dentro. Con i finecorsa si costruiscono cicli automatici (esempio "Ciclo automatico A+ A- con
finecorsa").

A una quota (`"C1@60 mm"`) il comando dà un impulso al passaggio. Con `cam_14_hold` / `cam_12_hold` resta azionato
oltre il punto: `"+"` in uscita, `"-"` in rientro, con la corsa di rilascio facoltativa (`"+ 2 mm"`, predefinita
1 mm). `cam_hold` fa lo stesso per `limit_switch` e per i `proximity_sensor` non reed. Se manca vale l'impulso, come
negli schemi precedenti; a fine corsa e nei reed non ha effetto. Con `roller_oneway` il lato è il verso del
riferimento (`C1+@…`, `C1-@…`) e il rilascio avviene all'inversione dello stelo. Le versioni prima della 0.80.0
ignorano questi campi e simulano un impulso.

Nuovi tipi: una voce in `DEFS` (`src/model/components.ts`) con porte, parametri ed eventualmente
`paths` (percorsi interni della pressione) e `sources`; poi il simbolo in `src/ui/symbols.ts` e,
se va simulato, il comportamento in `src/sim/network.ts`.

### Ammortizzo dei cilindri

I cilindri a doppio effetto e a doppio stelo hanno l'opzione `cushioning`: `none`, `both`,
`cap` (fine corsa in rientro) o `rod` (fine corsa in uscita). `cushion_length` è il tratto
ammortizzato (se manca, circa 0,6 × alesaggio, tra 10 e 40 mm); `cushion_opening_rod` e
`cushion_opening_cap` sono le aperture delle due viti di regolazione, in uscita (testata) e in rientro
(fondello), da 0 % (chiusa) a 100 % (tutta aperta, 0,3 dm³/(s·bar) per l'alesaggio 32, in proporzione
all'area del pistone per gli altri), predefinite 30 %. I file con la vite unica `cushion_opening` delle
versioni precedenti si aprono come prima: il valore vale per le due viti.
In simulazione, negli ultimi millimetri di corsa l'aria che esce dalla camera passa solo dalla
vite (lo spillo conico la chiude con continuità nel primo tratto); quella che entra passa libera.
Formule e costanti in [manuale/calcoli.md](manuale/calcoli.md), §4.4.

### Strozzatori, attrito e montaggio

Negli strozzatori la conduttanza effettiva è `opening × conductance` (caratteristica lineare, come
nei modelli predefiniti di FluidSIM e Simscape): nel flusso sonico la portata è proporzionale a C,
quindi l'apertura è la percentuale della portata massima. Il verso libero del regolatore
unidirezionale non dipende dall'apertura. Uno schema con la sola `conductance` vale tutto aperto.

Nei cilindri `static_friction` è l'attrito di primo distacco (se manca, uguale a `friction`): a
velocità quasi nulla l'attrito vale quello statico e oltre circa 1 cm/s scende a quello dinamico
(curva di Stribeck). `mounting_angle` è l'inclinazione: 0° orizzontale, 90° stelo verso l'alto,
−90° verso il basso; la simulazione aggiunge `mass × g × sin(angolo)` contro l'uscita dello stelo.
`dead_volume` è il volume morto di ogni camera (se manca, area della camera × 6 mm).

Nelle valvole distributrici `switching_time` è il tempo tra il comando e il cambio di casella; se manca vale 10 ms,
o 0 con soli comandi manuali o meccanici. Zero è un valore valido.

### Libreria da catalogo

`src/model/parts.ts` elenca articoli reali (`PARTS`): codice, costruttore, serie, tipo di
componente, opzioni (funzione e comandi della valvola, ammortizzo) e parametri presi dalla scheda
tecnica, con il collegamento in `source` e in `note` come sono stati ricavati i valori dove la
scheda dà un intervallo. `applyPart` imposta opzioni e parametri del codice, toglie gli altri
parametri di catalogo (`PART_PARAMS`) e scrive il codice in `code`, il campo facoltativo del
componente con il codice articolo: `{"id": "V1", "type": "directional_valve", "code": "SY5120", …}`.
Per aggiungere un articolo basta una voce in `PARTS`; il test `test/parts.test.ts` controlla che
ogni voce dia un componente valido.

### Misure normalizzate dei cilindri

`src/model/cylinders.ts` elenca le coppie alesaggio/stelo delle serie ISO 6432 (minicilindri,
Ø8–25), ISO 21287 (compatti, Ø20–100) e ISO 15552 (Ø32–320), più alesaggi e steli normalizzati
(ISO 3320) e corse preferenziali (ISO 4393). Sono solo suggerimenti: nel file i valori restano
`bore`, `rod` e `stroke` e si possono scrivere a mano.

## Tubi

Un collegamento può avere le dimensioni del tubo:

```json
{"from": "V1.4", "to": "C1.A",
 "tube": {"outer_diameter": "6 mm", "inner_diameter": "4 mm", "length": "1.5 m"}}
```

Diametro interno e lunghezza sono obbligatori, l'esterno è facoltativo (serve a riconoscere la
misura commerciale e allo spessore del disegno). Senza `tube` la linea è ideale: le porte unite
sono un solo nodo, con volume trascurabile.

In simulazione un tubo è un orifizio ISO 6358 tra le due porte, con `b = 0,4` e conduttanza stimata
dalla sezione e dalle perdite per attrito (`C ≈ 0,2 · A_eff`, con `A_eff = A / √(1 + 0,03 · L/d)`,
C in dm³/(s·bar) e A in mm²); il suo volume interno va metà a ciascun capo. È una stima: per un
tubo 6×4 lungo 1 m dà circa 0,9 dm³/(s·bar).

Il campo `points` di un collegamento (`[[x, y], ...]`) contiene i punti di piega disegnati
nell'editor e, come `layout`, non conta per il modello.

## Foglio

La chiave facoltativa `sheet` descrive il foglio di disegno (`src/model/sheet.ts`):

```json
"sheet": {"format": "A3", "orientation": "landscape", "origin": [-120, -80],
          "author": "A. Rossi", "number": "PN-001", "revision": "B"}
```

`format` va da `A4` ad `A0` (ISO 216) più i formati allungati `A4x3` (297 × 630 mm) e `A4x5` (297 × 1050 mm); la cornice sta a 10 mm dal bordo su tutti i lati; `origin` è l'angolo in alto a sinistra in unità dello
schema, con 3 unità per millimetro di carta alla scala 1. Come `layout`, il foglio non conta per il modello.

`scale` (facoltativo, da 0,1 a 10; assente = 1) è la scala del disegno rispetto al foglio, per esempio
`"scale": 0.5` per 1:2 (50 %). Le coordinate dello schema non cambiano: cambia solo quante unità stanno in
un millimetro di carta, `3 / scale`. Simboli, linee e griglia escono quindi `scale` volte la loro misura;
testi, cornice e cartiglio restano della loro misura in mm. La scala 1 non si scrive, così un file senza
`scale` è identico a quello delle versioni precedenti e si apre a scala 1. Con più fogli ogni voce di
`sheets` ha la sua scala dentro il suo `sheet`.

## Più fogli

Un progetto può avere più fogli (`src/model/sheets.ts`), ognuno con il suo disegno, la sua cornice e
il suo cartiglio. Il circuito resta uno solo: le sigle sono uniche in tutto il progetto, i riferimenti
per sigla (bobina → solenoide, contatto → relè, finecorsa → cilindro) valgono anche tra fogli diversi, e
i rimandi con la stessa descrizione (`sheet_reference` per le linee pneumatiche, `wire_reference` per i
fili) collegano i fogli. Validazione, simulazione e distinta vedono tutti i fogli insieme.

Un progetto a un foglio si salva come sempre. Con più fogli `layout` indica per ogni componente il
foglio (`sheet`) e la chiave `sheets` elenca i fogli in ordine, con il cartiglio, i blocchi e i testi
di ciascuno; `sheet`, `blocks` e `annotations` in cima al file non si usano:

```json
"layout": {"C1": {"x": 0, "y": 0, "rot": 0, "sheet": "F2"}},
"sheets": [
  {"id": "F1", "name": "Alimentazione", "sheet": {"format": "A4"}},
  {"id": "F2", "name": "Attuatore", "sheet": {"format": "A4"}, "blocks": [...], "annotations": [...]}
]
```

Un componente senza `sheet`, o con un foglio che non c'è, va sul primo foglio: i file a foglio singolo
si aprono senza conversione. Le linee stanno sul foglio dei loro componenti.

## Blocchi

La chiave facoltativa `blocks` elenca i gruppi di componenti (`src/model/blocks.ts`):

```json
"blocks": [{"id": "B1", "name": "Comando C1", "description": "Avanzamento e ritorno",
            "components": ["V1", "C1", "SL3"]}]
```

Ogni componente appartiene al massimo a un blocco; gli id inesistenti vengono scartati alla
lettura. Come `layout`, i blocchi non contano per il modello.

## Testi e forme

La chiave facoltativa `annotations` elenca testi e forme disegnati sullo schema
(`src/model/annotations.ts`). Come `layout`, non contano per il modello: servono al disegno, al
PDF, all'SVG e al DXF.

```json
"annotations": [
  {"id": "A1", "kind": "rect", "x": 0, "y": 0, "w": 240, "h": 160, "line": "dashdot",
   "title": "1 · Gruppo avanzamento", "carry": true},
  {"id": "A2", "kind": "text", "x": 300, "y": -40, "text": "Arresto prioritario", "size": 3.5,
   "color": "#2563eb", "leader": {"x": -30, "y": 0, "end": "arrow", "attach": "S0"}},
  {"id": "A3", "kind": "line", "points": [[0, 200], [80, 200]], "end": "open"},
  {"id": "A4", "kind": "ellipse", "x": 400, "y": 0, "w": 80, "h": 80, "fill": "tint"}
]
```

| Chiave | Tipi | Significato |
|---|---|---|
| `kind` | tutti | `text`, `line` (linea, freccia o spezzata), `rect`, `ellipse` |
| `color` | tutti | `#rrggbb`; senza, «Auto»: nero sul foglio, chiaro nel tema scuro |
| `line` | tutti | `continuous` (predefinita), `dashed`, `dashdot`, `dashdotdot`, `dotted`, `double` (solo `line`) |
| `weight` | tutti | spessore in mm di carta: 0,25 / 0,35 / 0,5 (predefinito) / 0,7 |
| `fill` | `rect`, `ellipse`, `text` con riquadro | `none`, `tint` (colore chiaro), `white` (copre il disegno) |
| `locked` | tutti | `true`: non si sposta trascinando |
| `x`, `y`, `w`, `h` | `rect`, `ellipse` | riquadro in unità dello schema (3 per mm) |
| `round`, `title`, `titlePos`, `carry` | `rect` | angoli arrotondati; titolo (`\n` va a capo) e angolo (`tl`, `tr`, `bl`, `br`); `carry`: spostandolo si porta dietro i componenti racchiusi |
| `points`, `start`, `end` | `line` | punti; terminali `none`, `arrow`, `open` (triangolo vuoto, flusso ISO 1219), `dot` |
| `x`, `y`, `text` | `text` | linea di base della prima riga sul lato dell'allineamento; `\n` va a capo |
| `size`, `bold`, `italic`, `align`, `rot`, `box` | `text` | altezza in mm (ISO 3098); `left`/`center`/`right`; quarti di giro antiorari; `rect`, `round`, `triangle` (indice di revisione) |
| `leader` | `text` | richiamo: punta `x`, `y` e terminale `end`; con `attach` la punta è uno scostamento dal centro del componente e lo segue |

Alla lettura si scartano le voci non valide e si rendono uniche le sigle. Nel DXF le annotazioni
stanno sul layer ANNOTAZIONI, con il colore AutoCAD (ACI) più vicino, il tipo di linea
(DASHED, DASHDOT, DIVIDE, DOT) e lo spessore come larghezza della polilinea.

## Circuito elettrico di comando

Il circuito elettrico (24 V in corrente continua, simboli CEI EN 60617) sta nello stesso schema, accanto alla
parte pneumatica. I componenti elettrici hanno morsetti di tipo `electric`: le linee tra morsetti sono fili e
formano reti proprie, separate da quelle pneumatiche. Un filo non si collega a una porta pneumatica e non ha
`tube`. La parte elettrica e quella pneumatica si collegano **per sigla**, come negli schemi didattici: la bobina
`Y1` indica il solenoide che eccita (`"drives": "V1.14"`), il contatto `K1a` il relè che lo aziona
(`"relay": "K1"`), il finecorsa `S2` il cilindro (`"cam": "C1+"`).

Nell'editor i componenti elettrici sono nella categoria «Elettrico» della palette. I fili tra morsetti si diramano con
punti di connessione elettrici (`wire_junction`), distinti da quelli pneumatici (`junction`).

| Tipo (`type`) | Nome | Sigla | Morsetti | Opzioni, parametri e riferimenti |
|---|---|---|---|---|
| `electric_supply` | Alimentazione elettrica | G | +, 0V | `voltage` (`"24 V"`) |
| `pushbutton` | Pulsante, interruttore | S | secondo `contact` | `contact`, `operation`: `momentary` (a impulso) o `latching` (con ritenuta) |
| `relay_coil` | Bobina di relè | K | A1, A2 | `pickup_time` (tempo di attrazione, 10 ms) |
| `timer_relay` | Relè temporizzato | KT | A1, A2 | `delay`, `timer_mode`: `on_delay` (ritardato all'eccitazione) o `off_delay` |
| `relay_contact` | Contatto di relè | K | secondo `contact` | `contact`, `relay`: relè, temporizzatore, pressostato o convertitore con l'uscita a scambio |
| `valve_solenoid` | Bobina di elettrovalvola | Y | A1, A2 | `drives`: valvola e lato, `"V1.14"` |
| `limit_switch` | Finecorsa elettrico | S | secondo `contact` | `contact`, `cam` (`"C1+"`), `cam_hold`, `switch_actuation`: `roller` o `roller_oneway` |
| `proximity_sensor` | Sensore di prossimità (PNP, 3 fili) | B | BN (+), BU (0V), BK (uscita) | `cam`, `cam_hold` (non reed), `position` (dal fondello, al posto del fine corsa), `range` (campo di rilevamento ±, 3 mm), `sensor_kind` |
| `pressure_switch` | Pressostato | B | porta pneumatica 1 | `setpoint`, `hysteresis`; i suoi contatti sono `relay_contact` con `"relay": "B1"` |
| `signal_lamp` | Lampada di segnalazione | H | X1, X2 | `lamp_color` |
| `wire_reference` | Rimando elettrico | RE | 1 | collegato ai rimandi elettrici con la stessa descrizione (`label`), anche su altri fogli |

I morsetti dei contatti (`contact`) seguono la numerazione CEI EN 60947: `no` (NA) 13-14, `nc` (NC) 11-12,
`co` (in scambio) 11 comune, 12 NC, 14 NA; di un contatto in scambio basta collegare uno dei due.

```json
{"components": [
  {"id": "G", "type": "electric_supply", "params": {"voltage": "24 V"}},
  {"id": "S1", "type": "pushbutton", "contact": "no"},
  {"id": "Y1", "type": "valve_solenoid", "drives": "V1.14"}],
 "connections": [{"from": "G.+", "to": "S1.13"}, {"from": "S1.14", "to": "Y1.A1"}, {"from": "Y1.A2", "to": "G.0V"}]}
```

## Unità da catalogo

I parametri si scrivono come nei cataloghi: `"6 bar"`, `"32 mm"`, `"500 Nl/min"`, `"0,6 MPa"`,
`"90 psi"`, `"90 deg"`, `"24 V"`. `Quantity` conserva l'unità originale per la visualizzazione e il valore
SI per i calcoli; il confronto tra unità diverse è automatico. Le pressioni sono relative.

## Validazione

`analyze(doc)` (`src/model/validation.ts`) restituisce `{ok, errors, warnings, issues, ports, pressures}`.
È tollerante: un componente o un collegamento non valido diventa un problema
(`INVALID_COMPONENT`, `INVALID_CONNECTION`) invece di fermare l'analisi. La pressione viene propagata dalle sorgenti lungo le reti e attraverso i
percorsi interni dei componenti, prendendo per ogni rete il **massimo raggiungibile in una
qualunque posizione delle valvole** (analisi conservativa); i riduttori limitano al `setpoint`.

| Codice | Gravità | Quando |
|---|---|---|
| `INVALID_COMPONENT` | error | tipo sconosciuto o parametri non validi |
| `INVALID_CONNECTION` | error | collegamento verso una porta inesistente, su se stessa o duplicato |
| `INVALID_TUBE` | error | tubo senza diametro interno o lunghezza, unità sbagliate, interno ≥ esterno |
| `NO_SOURCE` | warning | nessuna sorgente nello schema |
| `UNCONNECTED_PORT` | error | porta scollegata che non può restare aperta (chiuderla con un tappo, `plug`) |
| `SOURCE_CONFLICT` | error | due sorgenti a pressione diversa sulla stessa rete |
| `SUPPLY_VENTED` | error | sorgente collegata direttamente a uno scarico |
| `OVERPRESSURE` | error | pressione raggiungibile oltre `max_pressure` del componente |
| `UNDERPRESSURE` | warning | pressione di comando sotto `min_pressure` |
| `UNSUPPLIED_ACTUATOR` | warning | attuatore che nessuna sorgente alimenta |
| `UNSUPPLIED_PILOT` | warning | pilotaggio collegato ma mai in pressione |
| `INVALID_CAM` | error | finecorsa o sensore che indica un cilindro inesistente, un lato non meccanico o una posizione oltre la corsa |
| `CAM_HOLD` | warning | finecorsa mantenuto che lungo la corsa non può scattare o rilasciarsi |
| `CAM_NO_DIRECTION` | warning | leva unidirezionale a una quota senza direzione: scatta nei due versi |
| `SETPOINT_UNREACHABLE` | warning | valvola di sequenza o pressostato tarati sopra la pressione che possono ricevere |
| `MIXED_CONNECTION` | error | linea tra un morsetto elettrico e una porta pneumatica |
| `UNCONNECTED_TERMINAL` | warning | morsetto elettrico scollegato (di un contatto in scambio basta uno tra 12 e 14) |
| `NO_ELECTRIC_SUPPLY` | warning | componenti elettrici senza alimentazione elettrica |
| `SHORT_CIRCUIT` | error | + e 0V uniti direttamente da un filo |
| `INVALID_REFERENCE` | error | bobina verso una valvola che non c'è, contatto verso qualcosa che non è un relè, un temporizzatore o un pressostato |
| `NOT_A_SOLENOID` | error | bobina su un lato della valvola senza solenoide |
| `DUPLICATE_COIL` | error | due bobine sullo stesso solenoide |
| `UNLINKED_REFERENCE` | warning | bobina, contatto, finecorsa o sensore che non indica cosa comanda o cosa lo aziona |
| `UNDRIVEN_SOLENOID` | warning | in uno schema con circuito elettrico, solenoide senza bobina (si comanda solo a mano) |
| `UNUSED_RELAY` | warning | relè, temporizzatore o pressostato senza contatti |
| `NOT_SIMULATED` | error | simbolo personalizzato (`custom_symbol`, solo grafico) con una linea collegata |

## Formato file

Gli schemi si salvano nel formato `pneutrack/circuit` versione 1 (`normalizeCircuit` controlla la forma
generale di un file). La disposizione grafica dei componenti, usata dall'editor, è nella chiave
facoltativa `layout` (`{"V1": {"x": 300, "y": 140, "rot": 0}}`, con `"mirror": true` per un simbolo
specchiato) e viene ignorata dal modello.

Esempio: [`src/examples/doppio_effetto_bistabile.json`](../src/examples/doppio_effetto_bistabile.json).

```ts
import { analyze } from "./src/model/validation";

const report = analyze({
  components: [
    { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
    { id: "V1", type: "directional_valve", function: "5/2", params: { max_pressure: "10 bar" } },
    { id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", stroke: "100 mm" } },
  ],
  connections: [{ from: "P.1", to: "V1.1" }, { from: "V1.4", to: "C1.A" }, { from: "V1.2", to: "C1.B" }],
});
console.log(report.ok, report.pressures["C1.A"]?.text); // true "6 bar"
```

## Simulazione

`compileSim(doc)` (`src/sim/network.ts`) trasforma uno schema valido in una rete a parametri
concentrati: ogni rete di porte è un volume con una pressione, valvole, riduttori e strozzatori sono
orifizi ISO 6358 (conduttanza C, rapporto critico b), i cilindri sono masse con attrito.
`Simulator` (`src/sim/simulator.ts`) la integra a passi fissi di 0,1 ms, con le pressioni
implicite (`src/sim/pressure.ts`), e lascia cambiare i comandi delle valvole mentre gira. Nel caso base (orifizi, volumi, cilindro con attrito coulombiano e
viscoso, con `exponent: κ`) le equazioni sono quelle del prototipo in `src/solver`, con cui `test/sim.test.ts` confronta i
risultati; attrito di primo distacco, ammortizzo, peso, bloccaggio e consumo d'aria esistono solo in `src/sim`.

### Simulazione del circuito elettrico

`compileSim` compila anche la parte elettrica (`src/sim/electric.ts`), e `Simulator` la aggiorna ogni
millisecondo simulato. La simulazione è logica, non circuitale: i fili uniscono i morsetti in nodi, i contatti
chiusi uniscono i nodi, e un carico (bobina, lampada) è eccitato quando un suo morsetto è unito al + e l'altro
al 0V. Se il + e il 0V si uniscono attraverso i contatti c'è un cortocircuito: nessun carico resta eccitato
finché dura.

- Un solenoide con una bobina (`drives`) segue la bobina e non si comanda più a clic (`setCommand` lo ignora).
- `setSwitch(id, on)` aziona pulsanti e interruttori; anche un finecorsa elettrico senza `cam` si aziona a mano.
- Relè: commutano dopo il tempo di attrazione `pickup_time` (10 ms) e rilasciano dopo lo stesso tempo.
  Temporizzatori: `on_delay` chiude i contatti quando la bobina resta eccitata per `delay` e li apre subito;
  `off_delay` li chiude subito e li apre `delay` dopo la diseccitazione.
- Finecorsa elettrici: premuti negli ultimi 2 mm di corsa; quelli unidirezionali solo negli ultimi 5 mm e
  mentre lo stelo va verso la camma.
- Sensori di prossimità: l'uscita BK va a tensione (unita a BN) quando lo stelo è entro `range` (3 mm) dalla
  posizione del sensore.
- Pressostati: intervengono quando la porta 1 raggiunge `setpoint` e rilasciano sotto `setpoint − hysteresis`
  (0,5 bar).
- `electricState()` restituisce carichi eccitati, relè commutati, contatti azionati, potenziale di ogni morsetto
  (`"+"`, `"0"` o `null`), cortocircuito e relè in oscillazione (più di 20 commutazioni al secondo, per esempio una
  bobina alimentata dal proprio contatto NC).


## Valvole personalizzate

Il configuratore scrive nella valvola distributrice il contenuto delle caselle quando non coincide con una
funzione normalizzata. `function` diventa vie/posizioni (`"2/3"`, `"4/3"`…) e `boxes` elenca le caselle da
sinistra (lato 14) a destra (lato 12), separate da `|`. In ogni casella `1>2` è un passaggio (freccia) tra
due porte, `x3` una porta chiusa, `2-3-4` porte collegate tra loro senza verso (linee con il punto di
giunzione). Con tre caselle la centrale è la posizione di riposo. In simulazione un collegamento senza verso
vale come un passaggio da ogni porta alla porta comune: l'alimentazione 1 se c'è, altrimenti lo scarico 3 o 5
(così `2-3-4` vale come `2>3 4>3`).

```json
{"id": "V1", "type": "directional_valve", "function": "4/3",
 "boxes": "1>4 2>3 | 1>4 1>2 x3 | 1>2 4>3",
 "actuation_14": "solenoid", "actuation_12": "solenoid", "dominant": "14"}
```

- `aux_14`, `aux_12`: secondo comando dello stesso lato, manuale (`manual`, `lever`, `lever_detent`…) o
  meccanico (`mechanical`, `plunger`, `roller_oneway`…). Non su un lato con il ritorno. Con un rullo il
  finecorsa `cam_14` / `cam_12` vale per il secondo comando.
- `initial`: solo bistabili (due posizioni, nessun ritorno), casella in cui la valvola parte; predefinita `12`.
- `dominant`: lato che vince quando 14 e 12 sono comandati insieme; solo se nessun lato ha il ritorno.

## Simboli personalizzati

Un simbolo disegnato con l'editor dei simboli grafici (`editor-simboli.html`) entra nello schema come
componente `custom_symbol`. Il componente tiene **una copia del disegno** in `symbol`: lo schema si apre
uguale anche su un altro computer, senza l'archivio dei simboli, e cambiare il simbolo nell'archivio non
cambia gli schemi già fatti.

```json
{"id": "X1", "type": "custom_symbol",
 "symbol": {"name": "Valvola speciale", "items": [
   {"t": "rect", "id": 1, "x": -2, "y": -2, "w": 4, "h": 4, "rx": 0, "fill": "none", "dash": false},
   {"t": "line", "id": 2, "pts": [[0, 2], [0, 3]], "dash": false},
   {"t": "port", "id": 3, "x": 0, "y": 3, "name": "1", "kind": "supply", "dir": "down"}]}}
```

- Le misure sono in M (1M = 2 mm, 10 unità dello schema), con l'origine (la croce dell'editor) nel centro del
  componente e y verso il basso. Forme: `line`, `poly`, `rect`, `circle`, `arc`, `text`.
- `text`: `s` è il testo (`\n` va a capo, righe a passo 1,4 × `size`), `size` l'altezza in M, `x`, `y` la linea di
  base della prima riga; `al` (facoltativo) `middle` o `end` mette x al centro o alla fine delle righe (senza: inizio).
- Le forme `port` sono le porte: `name` è il numero ISO 5599 (o `A`, `B`, `L` come nel catalogo), unico nel
  simbolo; `kind` è `supply`, `work`, `exhaust` o `pilot`; `dir` il lato da cui esce la linea. Stanno su nodi di
  1M, quindi sulla griglia dello schema. Nessuna porta è obbligatoria.
- È solo grafica: non ha parametri né comportamento. Con una linea collegata la validazione dà `NOT_SIMULATED`
  e la simulazione non parte; senza linee viene ignorato.
- **«Si comporta come»**: `symbol` si può mettere anche in un componente pneumatico del catalogo
  (`{"id": "V1", "type": "directional_valve", "function": "3/2", …, "symbol": {…}}`). Il componente resta del suo
  tipo, con dati, opzioni e simulazione; il disegno sostituisce solo il simbolo e deve avere esattamente le porte
  del tipo con quelle opzioni (stessi nomi), altrimenti il componente non è valido (`INVALID_COMPONENT`).
- **Parti mobili**: una forma con `"mv": "spool"` scorre con le caselle della valvola, una con `"mv": "rod"` segue
  pistone e stelo. `symbol.anim` (facoltativo) dà `step` (passo delle caselle in M; se manca, la larghezza del
  rettangolo `spool` più largo, altrimenti 4), `stroke` (corsa in M) e `dir` (`right`, `left`, `up`, `down`;
  di base `right`). Lo spostamento delle caselle è `indice(riposo) − indice(posizione attuale)` caselle verso
  destra; quello dello stelo è `stroke × corsa` (frazione 0…1). Il disegno è in posizione di riposo. Solo grafica:
  la simulazione non legge questi campi. I file senza `mv`/`anim` si aprono come prima (nulla si muove).
- Editor dei simboli: un elemento è `{"name", "items", "iso", "saved", "anim"}`.
  - **Componenti** (porte complete, nella palette): `localStorage` chiave `pneutrack.symbols.v1` (quella del vecchio
    archivio unico); con la cartella di lavoro un file per componente, `Librerie/<nome>.cmptrack`:
    `{"format": "pneutrack/component", "version": 1, "component": {…}}`. Le caratteristiche pneumatiche del
    componente, quando ci saranno, andranno in `component` con una versione nuova del file; un file di versione
    più nuova non si legge e non si tocca.
  - **Simboli** (solo editor): chiave `pneutrack.editor-symbols.v1`; file `Simboli/<nome>.sbltrack`:
    `{"format": "pneutrack/symbol", "version": 1, "symbol": {…}}`.
  - *Esporta archivio…*: `{"format": "pneutrack/editor-archive", "version": 1, "components": […], "symbols": […]}`.
    Si importa anche il vecchio `{"format": "pneutrack/symbols", "version": 1, "symbols": […]}` (fino alla 0.66):
    componente se le porte sono complete, altrimenti simbolo.

## Cilindri: varianti e profilo di forza

- `look`: `classic` (se manca) o `file` (scritto nei componenti nuovi). Il simbolo è lo stesso, in misura ISO 1219;
  con `classic` è girato dove serve, così gli attacchi stanno sul lato che avevano fino alla 0.69: serbatoio,
  silenziatore, regolatore unidirezionale, innesto rapido staccato, pressostato e attuatore rotante. In
  `quick_exhaust_valve` `file` toglie la porta 3 (silenziatore incorporato).
- `relief` (`pressure_regulator`, `filter_regulator`, `piloted_regulator`): `no` (se manca) o `yes`, sfogo della
  sovrapressione in atmosfera.
- `frl_inlet` (`frl_unit`): `no` (se manca) o `yes`, valvola 3/2 manuale d'ingresso. Con `yes` valgono sempre
  `frl_style` `detailed`, `filter_drain` `manual`, `frl_relief` `yes`.
- `frl_parts` (`frl_unit`): `standard` (se manca: il gruppo delle versioni precedenti) oppure la composizione del
  configuratore, `full`, `gauge` (senza lubrificatore), `lub` (senza manometro), `base`. Se non è `standard` il simbolo è
  quello del file, `frl_relief` vale sempre `yes` e lo scarico della condensa si sceglie anche con la valvola d'ingresso.
- `filter_drain` (`filter_regulator`): `manual` (se manca) o `auto`; con `auto` valgono `relief` `yes` e nessun manometro.
- `filter_kind`: `carbon`, `indicator` e `double` non sono nel configuratore; `carbon` si disegna come `absorbing`, il filtro a
  carboni attivi.
- `flow_drop`: caduta di pressione della prova di `flow` (1 bar se manca), nei componenti di trattamento dell'aria.
- `port_size`, `dryer_kind`, `lub_oil`: dati per la distinta, `none` se mancano.
- `cushion_fixed`: fine corsa con ammortizzo non regolabile, `none` (se manca), `both`, `cap`, `rod`; vale solo per
  i lati presenti in `cushioning`.
- `double_acting_cylinder`: `stroke_adjust` `yes` o `no` (se manca) e parametro `stroke_reduction`.
- `gripper`: `grip` `external` (se manca) o `internal`.
- `single_acting_cylinder`: `single_kind` `push` (predefinito, l'aria in A fa uscire lo stelo) o `pull` (A è
  sulla camera stelo, la molla tiene lo stelo fuori); `spring_return` `yes` (predefinito) o `no`.
- `rodless_cylinder`: `rodless_kind` `slide` (predefinito, carrello trascinato attraverso la fessura) o
  `magnetic` (accoppiamento magnetico).
- `load_profile` (cilindri con il parametro `load`): forza lungo la corsa, coppie «posizione: forza» separate
  da `;`, con la posizione dal fondello. Tra i punti la forza varia in linea retta; sostituisce `load`.
- `load_profile_side`: verso del profilo. Se manca, la forza agisce nei due versi; `out` è una resistenza solo in
  uscita, `in` solo in rientro (forze non negative).

```json
{"id": "C1", "type": "double_acting_cylinder", "params": {"bore": "32 mm", "stroke": "100 mm"},
 "load_profile": "0 mm: 0 N; 60 mm: 50 N; 100 mm: 400 N"}
```
