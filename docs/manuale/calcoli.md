# Manuale · Come calcola la simulazione

Questa parte descrive il modello fisico con cui Pneutrack simula uno schema: le equazioni, la regola
applicata a ogni componente, le costanti del modello e il metodo numerico. Il codice di riferimento è
`src/sim/network.ts` (dallo schema alla rete fisica), `src/sim/simulator.ts` (integrazione nel tempo),
`src/solver/flow.ts` (portata ISO 6358) e `src/sim/electric.ts` (circuito di comando).

Simboli usati: p pressione assoluta [Pa], p_rel = p − p_atm, V volume [m³], ṁ portata in massa [kg/s],
C conduttanza sonica [m³/(s·Pa)], b rapporto critico, x corsa del cilindro [m], v = dx/dt.

## 1. Dallo schema alla rete

Lo schema diventa una **rete a parametri concentrati**:

- **Nodi.** Le porte unite da collegamenti ideali formano un nodo: un volume con una sola pressione.
  Un collegamento diretto (porte a contatto, senza linea) è un collegamento ideale: le due porte sono lo
  stesso nodo, senza tubo e senza volume oltre a quello del nodo.
  Ogni nodo ha un volume proprio di **1 cm³** (raccordi). A questo si aggiungono il volume dei tubi
  (metà a ciascun capo), dei serbatoi, delle basette, delle ventose e delle camere dei cilindri.
- **Nodi a pressione imposta.** Alimentazioni e compressori fissano la pressione del loro nodo; scarichi,
  silenziatori e porte di scarico lasciate libere sono all'atmosfera.
- **Orifizi.** Ogni passaggio d'aria (via di una valvola, strozzatore, filtro, tubo...) è un orifizio
  ISO 6358 tra due nodi, con C e b. Un orifizio può essere attivo solo in certe caselle di una valvola,
  solo in un verso (non ritorno), o aperto in parte da una funzione delle pressioni (valvole logiche e di
  pressione).
- **Cilindri.** Masse mobili che cambiano il volume delle loro camere (§4).
- **Valvole.** Stato discreto (casella 14, 12 o 0) aggiornato dopo ogni passo di calcolo (§5).

Tutti i componenti del catalogo sono simulati. Un componente che la simulazione non sa trattare (per esempio un
simbolo personalizzato senza comportamento) resta nello schema con le porte chiuse, e un avviso lo segnala.

## 2. Portata attraverso un passaggio (ISO 6358)

### 2.1 Formula

Con p₁ la pressione a monte e p₂ quella a valle (assolute), r = p₂/p₁:

- flusso sonico (strozzato), r ≤ b: ṁ = C · ρ_ANR · p₁ · √(T_ANR / T₁)
- flusso subsonico, r > b: ṁ = C · ρ_ANR · p₁ · √(T_ANR / T₁) · √(1 − ((r − b)/(1 − b))²)

con ρ_ANR = 1,185 kg/m³ e T_ANR = 293,15 K. La portata cambia verso se p₂ > p₁. La temperatura dell'aria
è presa costante, T = 293,15 K (20 °C).

### 2.2 Conduttanza dalla portata nominale Qn

Se il componente ha la portata nominale `flow` e non la `conductance`, C si ricava dalla prova di
catalogo (6 bar relativi a monte, 5 bar a valle):

C = Qn / (p₁ · √(1 − x²)), con p₁ = 7,013 bar ass., p₂ = 6,013 bar ass., x = (p₂/p₁ − b)/(1 − b)

(`conductanceFromFlow` in `src/model/components.ts`).

Nei componenti di trattamento dell'aria la caduta di pressione della prova si può scrivere (`flow_drop`,
predefinito 1 bar): p₂ = p₁ − `flow_drop`, il resto della formula non cambia. I filtri fini e a carboni attivi
sono spesso misurati con 0,07 bar: a parità di Qn la conduttanza è circa 3,6 volte quella della prova a 1 bar
(con b = 0,4).

**Intasamento.** Nei filtri e nei gruppi la conduttanza, scritta o ricavata, si moltiplica per
(1 − `clogging`). È un modello semplice: la cartuccia sporca lascia passare meno aria in proporzione, b resta
uguale. A 100 % non passa più niente.

### 2.3 Aperture

Negli strozzatori la conduttanza è quella a tutta apertura moltiplicata per l'apertura (0–100 %):
C = C_max · `opening`.

## 3. Tubi

Un collegamento con il tubo (diametro interno d, lunghezza L) diventa un orifizio tra i nodi dei suoi due
capi, più un volume:

- volume V = π d²/4 · L, metà a ciascun capo;
- area efficace A_eff = (π d²/4) / √(1 + λ L/d), con coefficiente d'attrito di Darcy **λ = 0,03**;
- conduttanza C = 1,99·10⁻³ · A_eff [m³/(s·Pa)], cioè C [dm³/(s·bar)] ≈ 0,2 · A_eff [mm²];
- rapporto critico **b = 0,4**.

Il tubo flessibile disegnato come componente (`flexible_hose`) usa invece la sua `conductance` e, se ci
sono diametro e lunghezza, aggiunge lo stesso volume.

## 3a. Perdite del circuito e scarichi con resistenza

Le perdite d'aria del circuito (raccordi che non tengono, tubi forati) si mettono con il campo **Perdita** di
una linea, oppure con un **silenziatore con strozzatore regolabile** (`throttle_silencer`) collegato a una
linea in pressione. Le perdite interne dei componenti (guarnizioni dei cilindri, trafilamenti delle valvole)
non sono simulate.

Modello scelto: ogni perdita è un **foro a spigolo vivo verso l'atmosfera**, cioè un orifizio ISO 6358 (§2)
tra il nodo che perde e un nodo all'atmosfera. Il dato è il **diametro equivalente del foro** d:

- conduttanza C = 0,128 · d² dm³/(s·bar) con d in mm (la stessa degli ugelli `fixed_orifice`: flusso sonico
  ideale con coefficiente di efflusso 0,8; `orificeConductance` in `src/solver/flow.ts`);
- rapporto critico b = 0,5.

Con 6 bar relativi a monte il flusso è sonico: un foro di 1 mm perde circa 54 Nl/min, uno di 0,5 mm circa
13 Nl/min. La portata cresce con l'area del foro (d²) e con la pressione assoluta a monte.

**Perdita di una linea.** Il campo `leak` del collegamento (es. `"leak": "0.3 mm"`) vale per i raccordi
della linea: il foro si divide a metà sui due capi (C/2 su ciascun nodo d'estremità). Con una linea ideale
i due capi sono lo stesso nodo e la perdita è tutta lì. Un valore vuoto o zero vuol dire linea a tenuta,
come gli schemi salvati prima della 0.45.0, che quindi si simulano come prima. Dividendo una linea con un
punto di connessione la perdita resta sul primo tratto; unendo due linee i fori si sommano come aree,
d = √(d₁² + d₂²). Un filo elettrico non può avere una perdita (`INVALID_LEAK`).

Sotto vuoto l'aria entra dal foro invece di uscire: la portata della perdita si conta sempre positiva.

**Silenziatori e scarichi.** Senza dati (come negli schemi salvati prima della 0.46.0) silenziatore
(`silencer`) e scarico (`exhaust`) sono uno **scarico libero**: il loro nodo è all'atmosfera, senza
resistenza. Con un dato diventano un orifizio ISO 6358 dalla porta 1 all'atmosfera, con b = `critical_ratio`
(predefinito 0,5):

- `silencer`: C = `conductance`, oppure dalla portata nominale `flow` presa come nei cataloghi dei
  silenziatori, a 6 bar relativi con scarico libero e quindi in flusso sonico: **C = Qn / p₁** con
  p₁ = 7,013 bar ass. (`SILENCER_TEST_PRESSURE`, `src/sim/network.ts`). Non si usa la formula delle valvole
  (§2.2), che vale per la prova 6 → 5 bar.
- `exhaust`: C = `conductance`, oppure dal diametro equivalente dell'uscita `diameter`, C = 0,128 · d².

Un silenziatore o uno scarico con la sua resistenza può stare anche su una linea in pressione: la
validazione non lo segnala come alimentazione scaricata (`SUPPLY_VENTED`), perché l'aria esce da un
passaggio e non da un corto.

**Strozzatore regolabile.** Il silenziatore con strozzatore regolabile (`throttle_silencer`) e lo scarico con
strozzatore regolabile (`throttle_exhaust`) sono un orifizio
dalla porta 1 all'atmosfera con **C = C_max · `opening`**, dove C_max = `conductance` oppure 0,128 · d² dal
diametro a tutta apertura `diameter`. L'apertura si regola anche durante la simulazione. Nel silenziatore con
strozzatore conta solo lo strozzatore: il silenziatore a valle si considera libero, perché di solito il suo
passaggio è molto più largo.

Il componente **Perdita** (`leak`) della 0.45.0 si legge come `throttle_silencer` con gli stessi parametri
(diametro, conduttanza, b) e apertura 100 %: la simulazione non cambia (`LEGACY_TYPES`,
`src/model/components.ts`).

## 4. Cilindri e attuatori lineari

### 4.1 Camere

- Area del fondello A₁ = π D²/4 (D = `bore`); area anulare A₂ = A₁ − π d²/4 (d = `rod`).
- Doppio stelo: A₁ = A₁ − π d₂²/4 (d₂ = `rod2`, se manca uguale a `rod`). Senza stelo: A₁ = A₂ = π D²/4.
- Volume della camera A: V_A = V₀ + A₁ x; della camera B: V_B = V₀ + A₂ (s − x), con s la corsa e
  V₀ il volume morto della camera (gioco a fine corsa e canali interni): `dead_volume`, oppure l'area della
  camera per **6 mm** (4,8 cm³ per il fondello di un Ø32, 121 cm³ per un Ø160). Negli attuatori rotanti il
  predefinito è il 10 % del volume per corsa.
- Semplice effetto in spinta: la camera B è all'atmosfera. In trazione (`single_kind: pull`) la porta A
  è la camera stelo, la camera fondello sfiata e lo stelo parte fuori (x = s).
- **Corsa regolabile** (`stroke_adjust`): la vite sul fondello ferma il rientro r = `stroke_reduction` prima.
  La corsa di lavoro è s = `stroke` − r, x parte dalla vite e il volume che resta dietro il pistone si somma
  al volume morto della camera A: V_A = V₀ + A₁ (r + x). L'ammortizzo del fondello si accorcia di r.
- Pinza, soffietto, cilindro a membrana e muscolo pneumatico sono modellati come cilindri con la loro
  corsa e area (soffietto, membrana e muscolo come semplice effetto con la molla `spring_force`).

### 4.2 Equazione del moto

m ẍ = p_A A₁ − p_B A₂ − p_atm (A₁ − A₂) − F_molla − F_carico − F_peso − F_attrito

- m = `mass`; F_carico = `load` (positivo contro l'uscita) oppure il profilo di forza `load_profile`,
  interpolato linearmente tra i punti.
- **Verso del profilo** (`load_profile_side`). Senza verso il profilo è una forza applicata allo stelo, uguale
  in uscita e in rientro: frena l'uscita e aiuta il rientro, come un peso o una molla. Con `out` o `in` è invece
  una **resistenza R(x)**, che esiste solo mentre lo stelo prova a muoversi in quel verso (pressare, tagliare,
  tirare): F_carico = 0 e R(x) si somma all'attrito coulombiano di quel verso. Può fermare lo stelo ma non lo
  spinge indietro, neanche quando la pressione scende. Il ritorno elastico del pezzo non è simulato: se conta, si
  usa il profilo nei due versi.
- **Spinta netta di confronto** (scheda *Profilo di forza*): p · A · (1 − μ_p) − F_c, meno molla e peso in uscita,
  più molla e peso in rientro, con l'altra camera scarica. È la spinta da fermo, proporzionale all'area del
  pistone; in moto la contropressione la riduce. Le forze del profilo sono in N e non cambiano con l'alesaggio.
- F_peso = m · g · sin(`mounting_angle`), g = 9,81 m/s².
- F_molla = `spring_force`, costante lungo la corsa (semplice effetto; negativa in trazione, perché spinge
  lo stelo fuori).
- **Fine corsa**: arresto anelastico. Arrivato a 0 o a s, lo stelo si ferma (v = 0) e ci resta finché la
  forza non lo spinge via.
- **Bloccaggi**: con il cilindro con bloccaggio dello stelo, sotto la pressione di sblocco
  `unlock_pressure` sulla porta L lo stelo resta fermo in qualunque posizione; con il bloccaggio di fine
  corsa resta fermo solo tutto rientrato, finché la pressione in A non supera `unlock_pressure`.

### 4.3 Attrito

F_attrito = [F_c + F_p + (F_s − F_c) · e^(−(v/v_s)²)] · segno(v) + c_v · v

| Termine | Significato | Valore |
|---|---|---|
| F_c | attrito coulombiano a camere scariche | `friction` (predefinito 5 N) |
| F_s | attrito di primo distacco (Stribeck) | `static_friction` (predefinito uguale a `friction`) |
| v_s | velocità di Stribeck: sotto questa l'attrito sale verso F_s | 0,01 m/s |
| F_p | attrito delle guarnizioni dovuto alla pressione: le labbra premono di più sulla canna quando la camera è in pressione | μ_p · (p_rel,A · A₁ + p_rel,B · A₂), **μ_p = 0,03** |
| c_v | attrito viscoso, proporzionale alla circonferenza del pistone (lunghezza delle guarnizioni) | c_v = 1000 N·s/m² · π D (≈ 100 N·s/m per l'alesaggio 32) |

Da fermo l'attrito arriva al valore tra parentesi quadre: se le altre forze non lo superano lo stelo resta fermo,
senza scivolare.
Con μ_p = 0,03 un cilindro Ø32 a 6 bar ha circa 15 N di attrito in più, nell'ordine di grandezza dei
cataloghi (3–8 % della forza teorica). I valori di c_v misurati in letteratura per questi alesaggi sono
50–150 N·s/m.

### 4.4 Ammortizzo pneumatico di fine corsa

Con `cushioning` diverso da `none` la camera ammortizzata è un nodo a sé, collegato alla porta del
cilindro da un orifizio speciale:

- **Fuori dall'ammortizzo** l'aria passa libera: C_libera = 5 dm³/(s·bar) · (D / 32 mm)², b = 0,4.
- **Dentro l'ammortizzo** (gli ultimi L metri di corsa verso quella camera, L = `cushion_length`) l'aria
  che esce dalla camera passa solo dalla vite di quel lato: C_vite = apertura × 0,3 dm³/(s·bar) · (D / 32 mm)².
  Le viti sono due: `cushion_opening_rod` per l'ammortizzo in uscita (testata, frena la camera B) e
  `cushion_opening_cap` per quello in rientro (fondello, frena la camera A). L'apertura minima è 1 %
  (anche a vite chiusa resta un piccolo trafilamento).
- **Ammortizzo non regolabile** (`cushion_fixed`): stesso modello con l'apertura equivalente fissa al 30 %. I
  cataloghi non danno questo dato: è una scelta del modello, uguale al valore predefinito delle viti.
- **Scala con l'alesaggio.** I passaggi della testata e la vite crescono con l'area del pistone: così a pari
  apertura la velocità di avvicinamento nell'ammortizzo, v ≈ Q_vite / A, è simile per tutti gli alesaggi.
- **Spillo conico.** Il passaggio libero non si chiude di colpo: nel primo tratto dell'ammortizzo,
  lungo L_c = 0,2 · L (tra 1 e 5 mm), la conduttanza scende con continuità da C_libera a C_vite. Con
  s = profondità / L_c e k = s² (3 − 2 s):
  C = exp(ln C_libera + (ln C_vite − ln C_libera) · k).
- **Valvola di non ritorno dell'ammortizzo.** L'aria che entra nella camera (ripartenza dal fine corsa)
  passa sempre libera.
- Se `cushion_length` manca: L = 0,6 · D, tra 10 e 40 mm, e mai più della corsa (della metà con
  l'ammortizzo ai due lati).

**Perché uscita e rientro non sono uguali a pari apertura.** In uscita l'aria da frenare sta sull'area
anulare A₂ e spinge l'area piena A₁; in rientro è il contrario: la spinta agisce su A₂ e la camera frenata
ha l'area piena A₁, con più aria da far uscire dalla vite. Con la stessa apertura il rientro è quindi più
lento nell'ammortizzo (per un Ø32 con stelo 12 circa il 20–35 % in più di tempo; la differenza cresce con
il diametro dello stelo). Le due viti separate servono proprio a pareggiare i due fine corsa, come sul
cilindro reale.

L'aria chiusa nella camera si comprime e frena lo stelo come una molla d'aria; l'energia si dissipa
nell'aria che passa dalla vite e nell'attrito. Con la vite molto chiusa e una massa grande lo stelo può
ancora rimbalzare una volta di qualche millimetro, come in un cilindro reale regolato male: la vite si
apre fino a quando l'arrivo è morbido e senza ritorni.

## 5. Valvole distributrici e comandi

- Ogni casella della valvola ha i suoi passaggi (letti dalle stesse caselle del simbolo); ogni passaggio è
  un orifizio con la C e la b della valvola, attivo solo con la valvola in quella casella. La
  casella cambia dopo il **tempo di commutazione** `switching_time`: predefinito 10 ms se un lato è elettrico o
  pneumatico, 0 se i comandi sono solo manuali o meccanici, dove la spola segue il comando. Un comando più breve
  non fa commutare la valvola. La valvola di sequenza ha 10 ms, il temporizzatore solo il suo ritardo.
- **Pilotaggio pneumatico**: il lato è comandato quando la pressione relativa sulla porta 12 o 14 supera la
  soglia `min_pressure` (predefinita **2 bar**).
- **Servopilotata** (`solenoid_pilot`): il solenoide comanda solo se la porta 1 (pilotaggio interno) o
  la porta di pilotaggio esterna ha almeno la soglia. Ritorno pneumatico (`air_return`): riporta la valvola
  solo se c'è pressione.
- **Collegamenti senza verso** nelle caselle (`2-3-4`, linee con il punto di giunzione): un passaggio da ogni
  porta alla porta comune, l'alimentazione 1 se c'è, altrimenti lo scarico 3 o 5, ognuno con la C e la b della
  valvola. Così il centro in scarico `2-3-4` dà gli stessi passaggi di `2>3 4>3` e il centro in pressione
  `1-2-4` quelli di `1>2 1>4`.
- **Comandi manuali** `pull`, `pushpull`, `rotary`, `grip`: azionati finché si tiene premuto (come `manual`);
  `pushpull_detent`, `rotary_knob`, `key`, `lever_detent` restano dove li si lascia.
- **Molla**: riporta sempre la valvola nella casella di riposo quando l'altro lato non è comandato.
- **Bistabile**: senza comandi resta dov'è.
- **Posizione iniziale** (`initial`): si sceglie per ogni valvola, come in FluidSIM (`14`, `12`, e `0` con tre
  posizioni); senza la scelta la valvola parte dalla casella di riposo. Una valvola che parte fuori riposo senza un
  comando che la tenga torna a riposo al primo passo; con un comando manuale con arresto da quel lato la leva parte
  già spostata e la valvola ci resta.
- **Una posizione** (funzione `n/1`, una sola casella): passaggi fissi, nessun comando; la casella è sempre attiva.
- **Mantenimento in posizione** (`detent_at`): il riquadro con le tacche disegnato dalla parte opposta alla leva.
  Funziona come la leva con arresto: i due lati hanno lo stesso comando con arresto.
- **Solo grafica**: stadio pilota davanti a un comando non elettrico (`piloted_14`, `piloted_12`), molla meccanica
  disegnata sopra un altro comando (`spring_14`, `spring_12`) e protezione del comando manuale (`guard_14`,
  `guard_12`) non cambiano la simulazione.
- **Tre posizioni**: con un solo lato comandato va in quella casella, altrimenti nella centrale.
- **Segnale dominante** (`dominant`): con 14 e 12 comandati insieme vince il lato indicato.
- **Rulli e tastatori** (`cam_14`, `cam_12`): premuti negli ultimi **2 mm** di corsa del cilindro indicato
  (le stesse soglie valgono per i finecorsa elettrici: `ROLLER_ZONE`, `ONEWAY_ZONE`, `ONEWAY_MIN_SPEED` in
  `src/solver/constants.ts`).
  **Leva ribaltabile** (`roller_oneway`): azionata negli ultimi 5 mm, solo mentre lo stelo va verso quel
  fine corsa a più di 1 mm/s.
  **Quota intermedia** (`C1@80 mm`): una camma sullo stelo preme il rullo o il tastatore mentre |x − quota|
  ≤ 2 mm (`ROLLER_ZONE`), in entrambi i versi. La leva ribaltabile scatta nello stesso tratto solo nel verso
  indicato (`C1+@…` in uscita, `C1-@…` in rientro, a più di 1 mm/s); senza verso in entrambi. Il modello è
  lo stesso per i finecorsa elettrici (`src/model/cams.ts`). A 2,5 m/s lo stelo percorre i 4 mm della camma
  in 1,6 ms: la parte pneumatica la vede sempre (passo 0,1 ms), il circuito elettrico, che si aggiorna ogni
  millisecondo, almeno una volta.
- **Commutazione mantenuta** (`cam_hold`, `cam_14_hold`, `cam_12_hold`; `camHeld` in `src/model/cams.ts`): a una
  quota intermedia la camma può essere lunga, e l'elemento resta azionato oltre il punto. Vale per rulli,
  tastatori, strozzatori a rullo, finecorsa elettrici e sensori induttivi, capacitivi e ottici. Il modello è un
  livello con isteresi: con `+` è azionato da x ≥ quota e si rilascia a x ≤ quota − rilascio; con `-` il
  contrario (x ≤ quota, rilascio a quota + rilascio). Il rilascio è 1 mm se non è scritto (`HOLD_RELEASE`): è una
  scelta di Pneutrack, non un dato di catalogo. Se lo stelo parte già oltre il punto l'elemento è azionato da
  subito. Il punto di scatto è la quota esatta, mentre l'impulso comincia 2 mm prima.
  La **leva ribaltabile mantenuta** scatta quando lo stelo passa la quota nel suo verso, resta azionata anche a
  stelo fermo e si rilascia quando lo stelo inverte di 1 mm (la camma la ribalta); scatta di nuovo solo
  ripassando dal punto, e parte a riposo anche se lo stelo è già oltre. Il reed legge il magnete del pistone e
  non si può mantenere. La forza del rullo sullo stelo è trascurata.
- **Comando manuale ausiliario e secondo comando** (`aux_14`, `aux_12`): si azionano con un clic; un rullo
  come secondo comando può essere premuto da un cilindro.

## 6. Regole dei singoli componenti

### Alimentazione e trattamento aria

| Tipo | Modello |
|---|---|
| `pressure_source`, `compressor` | nodo a pressione imposta p_atm + `pressure` |
| `air_reservoir` | volume `volume` aggiunto al nodo; le porte 1 e 2 sono sullo stesso nodo |
| `air_filter`, `lubricator`, `air_dryer`, `heat_exchanger` | orifizio 1 → 2 (con C e b del componente, §2.2). Condensa, olio, umidità e temperatura non si simulano: l'aria resta a 20 °C anche dopo un raffreddatore o un riscaldatore |
| `air_dryer` con `purge` | in più uno sfogo dalla porta 1 all'atmosfera, sempre aperto: C = `purge` · Qn / 7,013 bar ass., così a 6 bar esce in regime sonico la parte indicata della portata nominale e alle altre pressioni una portata proporzionale alla pressione assoluta. Senza Qn si usa la portata che la conduttanza darebbe nella prova. Nelle misure compare tra gli scarichi in atmosfera |
| `frl_unit` con `frl_parts` | le parti cambiano solo il simbolo e il manometro: il gruppo resta un passaggio unico, sempre con lo sfogo del riduttore |
| `pressure_regulator`, `frl_unit`, `filter_regulator` | orifizio 1 → 2 che si chiude quando la pressione a valle raggiunge `setpoint`: portata × min(1, max(0, (p_set − p₂)/0,1 bar)), solo da 1 a 2 |
| `frl_unit` con `frl_relief` = `yes` | come il riduttore, più uno sfogo dalla porta 2 all'atmosfera (senza attacco) che apre quando la pressione a valle supera la taratura di 0,1 bar, del tutto a 0,2 bar, con la stessa conduttanza del gruppo; senza l'opzione (anche negli schemi salvati prima della 0.41.0) non c'è sfogo |
| `pressure_regulator`, `filter_regulator` con `relief` = `yes` | come `frl_unit` con lo scarico: sfogo dalla porta 2 all'atmosfera, da 0,1 a 0,2 bar sopra la taratura, con la stessa conduttanza del riduttore (nei riduttori veri lo sfogo è spesso più piccolo: i tempi di scarico calcolati sono quindi ottimistici). Senza l'opzione, come negli schemi salvati prima della 0.70.0, non c'è sfogo |
| `frl_unit` con `frl_inlet` = `yes` | 3/2 manuale in ingresso, all'avvio aperta: aperta lascia agire l'orifizio 1 → 2 del gruppo; chiusa lo chiude e apre 2 → atmosfera con la stessa conduttanza (l'aria torna indietro attraverso il gruppo ed esce dallo scarico della valvola). Il riduttore è sempre con scarico |
| `pressure_gauge` | nessun effetto: legge la pressione del nodo |
| `silencer`, `exhaust` | senza dati: nodo all'atmosfera (scarico libero); con `flow`, `diameter` o `conductance`: orifizio verso l'atmosfera (§3a) |
| `throttle_silencer`, `throttle_exhaust` | orifizio dalla porta 1 all'atmosfera, C = C_max · `opening`, C_max = `conductance` oppure 0,128 · d² dal `diameter` [mm] (§3a) |
| `plug`, `junction` | nessun effetto (la porta tappata o il punto di unione fanno parte del nodo) |

### Intercettazione e collegamenti

| Tipo | Modello |
|---|---|
| `shutoff_valve` | 2/2 a leva con arresto: parte aperto, un clic lo chiude |
| `lockout_valve` | 3/2 a leva: parte aperta; chiusa scarica l'utilizzo da 3 |
| `three_way_cock` | 1 collegato a 2 (all'avvio) o a 4 |
| `quick_coupling` | innestato: orifizio 1 – 2. Staccato: la metà con la non ritorno resta chiusa, quella senza scarica in atmosfera |
| `flexible_hose` | orifizio 1 – 2 e, con `inner_diameter` e `length`, il volume della linea |
| `rotary_joint` | orifizio 1 – 2 |
| `manifold` | tutte le porte sullo stesso nodo, con il volume `volume` |
| `sheet_reference` | i rimandi con la stessa descrizione sono lo stesso nodo |

### Valvole di blocco e logiche

Le aperture «progressive» qui sotto sono rampe lineari da chiuso a aperto: evitano commutazioni a scatto
che renderebbero instabile il calcolo.

| Tipo | Modello |
|---|---|
| `directional_valve` | §5 |
| `check_valve` | solo 1 → 2; apre quando p₁ − p₂ supera la pressione di apertura `cracking_pressure` (0,1 bar, 0,5 bar con la molla), del tutto 0,05 bar più su |
| `pilot_check_valve` | 1 → 2 libero; 2 → 1 solo con il pilotaggio 21 sopra `pilot_pressure` (apertura progressiva da −0,1 a +0,1 bar attorno alla soglia) |
| `double_pilot_check` | 1 → 2 e 3 → 4 liberi; i ritorni 2 → 1 e 4 → 3 aperti dalla pressione dell'altra linea, come sopra |
| `shuttle_valve` (OR) | l'uscita 2 è collegata all'ingresso a pressione maggiore; con gli ingressi entro 0,02 bar l'uno dall'altro la sfera passa gradualmente da una sede all'altra (restano aperti entrambi in parte) |
| `and_valve` (AND) | l'uscita 2 è collegata all'ingresso a pressione minore, con lo stesso passaggio graduale di 0,02 bar |
| `quick_exhaust_valve` | 1 → 2 libero; 2 → 3 (conduttanza `exhaust_conductance`) quando p₂ supera p₁ di più di 0,1 bar, del tutto a 0,2 bar. Con `look` = `file` il silenziatore è incorporato: 2 → atmosfera con la stessa regola, senza porta 3 |

### Regolazione di portata e pressione

| Tipo | Modello |
|---|---|
| `flow_control_valve` | orifizio 1 – 2 con C = C_max · `opening`, nei due versi |
| `fixed_orifice` | orifizio con C = `conductance` oppure, dal diametro d [mm] dell'ugello, C = 0,128 · d² dm³/(s·bar) |
| `one_way_flow_control` | strozzato 1 → 2 (C_max · `opening`), libero 2 → 1 con `free_conductance` |
| `roller_flow_control` | libero a rullo rilasciato; con il rullo premuto (dal cilindro di `cam_14`) C × `pressed_opening` |
| `soft_start_valve` | riempie a valle con C × `fill_opening`; apre del tutto quando p_rel,2 raggiunge `switch_ratio` · p_rel,1 (apertura progressiva da 0,05 bar sotto a 0,05 bar sopra la soglia); da 2 a 1 scarica libera |
| `relieving_regulator`, `proportional_regulator` | come il riduttore, più lo scarico 2 → 3 che apre quando la pressione a valle supera la taratura di 0,1 bar, del tutto a 0,2 bar |
| `piloted_regulator` | riduttore con taratura `ratio` × pressione relativa del pilotaggio 12; con `relief` = `yes` lo sfogo all'atmosfera segue la stessa taratura (da 0,1 a 0,2 bar sopra) |
| `pressure_intensifier` | solo 1 → 2, con la pressione a monte equivalente p_atm + `ratio` · p_rel,1; il nodo 1 cede `ratio` volte la massa che passa |
| `relief_valve` | scarico 1 → 3 che apre quando p_rel,1 supera `setpoint`, del tutto 0,2 bar più su |
| `sequence_valve` | 3/2 normalmente chiusa (1 → 2) pilotata da 12, che commuta quando il pilotaggio supera `setpoint` |
| `time_delay_valve` | 3/2 normalmente chiusa pilotata da 12 (soglia `pilot_pressure`): commuta dopo che il pilotaggio è rimasto attivo per `delay` |

### Attuatori

| Tipo | Modello |
|---|---|
| `single_acting_cylinder`, `double_acting_cylinder`, `double_rod_cylinder`, `rodless_cylinder` | §4 |
| `locking_cylinder`, `end_lock_cylinder` | §4, con il bloccaggio (§4.2) |
| `gripper`, `bellows_cylinder`, `diaphragm_cylinder`, `pneumatic_muscle` | §4.1 (cilindri con la loro corsa e area); la pinza non sente il peso. Con la presa dall'interno (`grip: internal`) il calcolo è lo stesso: A è la camera che afferra e x = s è la presa |
| `air_motor` | orifizio 1 – 2 (solo 1 → 2 se `motor_kind` è `one_way`): ne simula il consumo, non la rotazione |
| `rotary_actuator` | pignone e cremagliera con raggio primitivo r = 10 mm: la rotazione θ (`angle`) è la corsa r·θ di un pistone di area A = `displacement` / (r·θ), uguale nelle due camere (A e B; a semplice effetto B sfiata e la molla `spring_force` lo riporta). `mass`, `load` e `friction` sono riportati al raggio primitivo (massa equivalente J / r², carico M / r). Coppia teorica M = p · `displacement` / θ. In simulazione mostra l'angolo raggiunto |

### Vuoto

| Tipo | Modello |
|---|---|
| `vacuum_pump` | nodo a pressione imposta p_atm − `vacuum` (almeno 0,05 bar assoluti); il grado di vuoto si regola anche durante la simulazione |
| `vacuum_ejector` | consuma aria da 1 a 3; aspira dalla porta 2 verso un nodo a p_atm − `max_vacuum` con `suction_conductance`. Il vuoto cresce con l'alimentazione: nullo sotto 0,5 bar, pieno sopra 4 bar. Senza aria la porta 2 sfiata all'atmosfera. Con il soffio (`blowoff`) l'aria della porta 4 entra nella porta 2 |
| `suction_cup` | volume π d²/4 · d/4 aggiunto al nodo |

### Misura e segnalazione

| Tipo | Modello |
|---|---|
| `pressure_gauge`, `pressure_indicator`, `differential_gauge`, `thermometer` | nessun effetto sul circuito: leggono le grandezze dei loro nodi. Il manometro differenziale segnala quando Δp raggiunge `threshold`; il termometro segna sempre 20 °C |
| `pressure_sensor` | sensore di pressione degli schemi delle versioni precedenti: legge la porta 1. Il configuratore lo apre come `converter` |
| `flow_meter` | orifizio 1 – 2 (C predefinita 3 dm³/(s·bar), b 0,45): legge la portata che lo attraversa, vedi §9. L'indicatore (`meter_kind: indicator`) ha un solo attacco e non misura |
| `converter` | legge una grandezza e dà un segnale elettrico, vedi sotto. Solo con l'ingresso F agisce sul circuito, come un orifizio 1 – 2 (C predefinita 3 dm³/(s·bar), b 0,45) |

**Convertitori** (`converter`). Lo strumento è ideale: nessun ritardo e nessun errore; `accuracy` serve solo alla
distinta. Grandezza letta:

| Ingresso | Valore |
|---|---|
| P pressione | pressione relativa della porta 1 |
| F portata | portata da 1 a 2, come il misuratore di portata (§9) |
| T temperatura | sempre 20 °C, la temperatura della simulazione |
| G posizione | corsa x del cilindro indicato |
| S velocità | \|v\| del cilindro indicato, senza verso |
| W forza | p_A·A₁ − p_B·A₂ del cilindro indicato, con le pressioni relative delle camere: è la spinta dell'aria, senza attriti né molla, non la forza sul pezzo |
| L livello | non si simula: solo grafica |

- **Uscita a scambio**: commuta quando il valore raggiunge `threshold` e torna indietro sotto `threshold` −
  `hysteresis`. Con la logica NC l'uscita è attiva sotto la soglia. Aziona i `relay_contact` che indicano la sua
  sigla, come un pressostato.
- **Uscita analogica**: lineare tra `scale_min` e `scale_max`, per esempio 4–20 mA; fuori scala si ferma ai limiti.
- **Uscita digitale**: codice intero da 0 a 2ⁿ − 1 sulla stessa scala, con n bit (`resolution`).

I segnali analogici e digitali si mostrano ma non comandano il circuito elettrico, che è solo logico (§6). Se soglia,
isteresi o scala sono vuote valgono i dati del componente per quella grandezza (per la pressione 4 bar, 0,2 bar e
0–10 bar).

### Simboli personalizzati

| Tipo | Modello |
|---|---|
| `custom_symbol` | nessuno: è un disegno fatto con l'editor dei simboli grafici. Senza linee collegate è ignorato; con una linea collegata la validazione dà l'errore `NOT_SIMULATED` e la simulazione non parte |

Un componente del catalogo con un disegno personalizzato («Si comporta come») resta del suo tipo: si simula con
il modello di quel tipo, senza differenze. Il disegno conta solo per la grafica e deve avere le stesse porte.
Le parti mobili del disegno (caselle e stelo) si spostano in base alla posizione della valvola e alla corsa
calcolate dal modello: è solo un'animazione e non entra nei calcoli.

## 7. Circuito elettrico di comando

Il circuito elettrico (componenti in [componenti.md](componenti.md), categoria «Elettrico») è simulato in
modo **logico**: i fili uniscono i morsetti in nodi, i contatti chiusi uniscono i nodi, un carico è
eccitato quando un suo morsetto è unito al + e l'altro allo 0V. Se + e 0V finiscono uniti è un
cortocircuito e tutto resta senza tensione. Il circuito si aggiorna ogni **1 ms** di tempo simulato.

| Componente | Regola |
|---|---|
| `relay_coil` | il relè attrae (e rilascia) dopo `pickup_time` (predefinito 10 ms) |
| `timer_relay` | ritardato all'eccitazione (`on_delay`) o alla diseccitazione (`off_delay`) di `delay` |
| `valve_solenoid` | comanda subito il solenoide della valvola indicata |
| `limit_switch` | azionato negli ultimi 2 mm di corsa del cilindro; a leva ribaltabile negli ultimi 5 mm e solo andando verso il fine corsa; a una quota intermedia (`C1@80 mm`) entro ±2 mm, la leva ribaltabile solo nel verso indicato |
| `proximity_sensor` | chiuso quando |x − quota| ≤ `range` (predefinito 3 mm); la quota è quella del riferimento (`C1@80 mm`), o il parametro `position` degli schemi delle versioni precedenti, o il fine corsa indicato (`C1+`, `C1-`) |
| `pressure_switch` | interviene quando la pressione relativa della porta 1 raggiunge `setpoint`, rilascia sotto `setpoint` − `hysteresis` (predefinita 0,5 bar); il vacuostato lavora sul grado di vuoto |
| `pushbutton`, `relay_contact`, `signal_lamp`, `electric_supply`, `wire_reference` | contatti, carichi, sorgente e rimandi della rete logica |

Dettagli e esempi in [../elettropneumatica.md](../elettropneumatica.md).

## 8. Metodo numerico

- **Equazione dei nodi** (gas perfetto, trasformazione **isoterma**, aria sempre a T = 20 °C):
  dp/dt = (R T / V) · ṁ_entrante − (p / V) · dV/dt, con R = 287,05 J/(kg·K). La massa in ogni volume è p V / (R T),
  quindi il consumo è quello dell'aria che riempie davvero le camere. Fino alla 0.74 la trasformazione era adiabatica
  (κ = 1,4) con la massa contata a 20 °C: il consumo risultava tra il 6 e il 20 % più basso.
- **Limite**: nelle corse molto rapide l'aria reale si scalda e si raffredda, e sta tra l'isoterma e l'adiabatica;
  gli ammortizzi reali frenano un po' di più di quelli simulati.
- **Passo fisso Δt = 0,1 ms**, in quattro tempi: mezzo impulso delle forze sui cilindri, spostamento, pressioni,
  altro mezzo impulso. L'attrito è implicito. A fine corsa lo stelo si ferma (urto anelastico).
- **Pressioni: Eulero implicito** (`src/sim/pressure.ts`). Le portate del passo dipendono dalle pressioni di fine passo:
  p⁺ = p · V/V⁺ + (R T Δt / V⁺) · Σ ṁ(p⁺) per ogni nodo libero. Il sistema si risolve con Newton (derivate
  esatte degli orifizi, matrice sparsa) finché nessuna pressione cambia più di 1 Pa. Se non converge il passo si
  divide a metà. Così un nodo piccolo tra due passaggi grandi (un gruppo da 4000 Nl/min con le linee corte) ha la
  pressione e la portata giuste: con il metodo di prima, Runge-Kutta a 20 µs, segnava fino a 0,4 bar in meno e un
  consumo a riposo che non esisteva.
- **Tratto laminare**: con le due pressioni entro lo 0,1 % la portata è lineare con la differenza di pressione, come
  propone la ISO 6358, invece di seguire la radice.
- Dopo ogni passo si aggiorna la logica delle valvole; ogni 10 passi (1 ms) il circuito elettrico.
- Le **regolazioni** cambiate durante la simulazione (riduttori, strozzatori, viti, ritardi, pressione
  dell'alimentazione, grado di vuoto) agiscono subito sulla rete, senza ripartire.
- **Tempo di calcolo**: l'editor dedica alla simulazione al più 12 ms per fotogramma (`SIM_BUDGET_MS`,
  `src/ui/app.ts`). Con schemi grandi, se il calcolo non tiene la velocità scelta, la simulazione va più
  piano e accanto al tempo compare «rallentata al N %»: i passi e quindi i risultati restano gli stessi.

## 9. Grandezze misurate

- **Consumo d'aria**: massa uscita dalle alimentazioni (quella che vi rientra si sottrae) divisa per
  ρ_ANR, in litri normali; la portata istantanea in Nl/min.
- **Perdite**: la massa che esce da ogni perdita (§3a) si integra come quella dei misuratori di portata (vedi
  sotto), in valore assoluto; la portata persa è in Nl/min e l'aria persa in Nl dall'inizio. La loro
  percentuale si calcola sull'aria consumata.
- **Scarichi in atmosfera**: l'aria che esce da silenziatori, scarichi e strozzatori di scarico con la loro
  resistenza (§3a) si integra come quella delle perdite, in valore assoluto: portata in Nl/min (anche
  accanto alla sigla) e aria uscita in Nl dall'inizio. Gli scarichi liberi non si misurano.
- **Consumo a riposo**: la portata dalle alimentazioni quando tutti i cilindri sono fermi da almeno 0,5 s;
  con le perdite non scende mai a zero.
- **Tempi di corsa**: da quando lo stelo lascia un fine corsa a quando arriva all'altro, con una tolleranza
  dell'1 % della corsa.
- **Cicli**: dalla partenza del primo cilindro dalla posizione di riposo al ritorno di tutti a riposo; il
  consumo del ciclo parte quando la portata scende sotto 1 Nl/min, contando la portata dalle alimentazioni
  meno quella delle perdite (che non si fermano mai). L'aria del ciclo comprende anche quella persa
  durante il ciclo.
- **Portate mostrate** (alimentazioni, misuratori, perdite, scarichi): la massa passata nell'ultimo passo divisa per Δt
  e per ρ_ANR, in Nl/min. È la stessa massa che ha cambiato le pressioni dei nodi, quindi a impianto fermo e senza
  perdite è zero.
- **Misuratore di portata** (`flow_meter`): positiva da 1 verso 2 e negativa nel verso opposto.

## 10. Costanti del modello

| Costante | Valore | Dove |
|---|---|---|
| p_atm | 101 325 Pa | `src/solver/constants.ts` |
| T (aria) | 293,15 K | `src/sim/network.ts` |
| R | 287,05 J/(kg·K) | `src/solver/constants.ts` |
| ρ_ANR | 1,185 kg/m³ | `src/solver/constants.ts` |
| volume di un nodo | 1 cm³ | `NODE_VOLUME`, `src/sim/network.ts` |
| volume morto di una camera | area × 6 mm; rotanti 10 % del volume per corsa | `DEAD_LENGTH`, `ROTARY_DEAD_FRACTION`, `src/sim/network.ts` |
| tempo di commutazione | 10 ms (0 con soli comandi manuali o meccanici) | `SWITCHING_TIME`, `src/sim/network.ts` |
| soglia di pilotaggio predefinita | 2 bar | `DEFAULT_PILOT_THRESHOLD`, `src/sim/network.ts` |
| attrito delle guarnizioni con la pressione μ_p | 0,03 | `SEAL_PRESSURE_FRICTION`, `src/solver/constants.ts` |
| attrito viscoso per circonferenza | 1000 N·s/m² | `VISCOUS_PER_PERIMETER`, `src/solver/constants.ts` |
| velocità di Stribeck | 0,01 m/s | `STRIBECK_V`, `src/sim/simulator.ts` |
| ammortizzo: C libera, C vite a tutta apertura (Ø32, crescono con D²), apertura minima | 5 e 0,3 dm³/(s·bar), 1 % | `src/sim/network.ts` |
| ammortizzo: tratto conico | 0,2 × lunghezza, tra 1 e 5 mm | `cushionTaper`, `src/sim/network.ts` |
| tubi: λ, b | 0,03; 0,4 | `src/model/tubes.ts` |
| perdite: C del foro, b | 0,128 · d² dm³/(s·bar) con d in mm; 0,5 | `orificeConductance`, `src/solver/flow.ts`; `LEAK_CRITICAL_RATIO`, `src/sim/network.ts` |
| passo di integrazione | 0,1 ms | `DT`, `src/sim/simulator.ts` |
| tratto laminare: rapporto di pressioni | oltre 0,999 | `LAMINAR_RATIO`, `src/sim/pressure.ts` |
| aggiornamento del circuito elettrico | 1 ms | `ELECTRIC_EVERY`, `src/sim/simulator.ts` |
| finecorsa: rullo, leva ribaltabile, velocità minima della leva | 2 mm; 5 mm; 1 mm/s | `ROLLER_ZONE`, `ONEWAY_ZONE`, `ONEWAY_MIN_SPEED`, `src/solver/constants.ts` |
| finecorsa mantenuti: corsa di rilascio predefinita | 1 mm | `HOLD_RELEASE`, `src/solver/constants.ts` |
| valvole OR e AND: passaggio tra gli ingressi | 0,02 bar | `LOGIC_SWAP`, `src/sim/network.ts` |
| attuatore rotante: raggio primitivo | 10 mm | `ROTARY_PITCH_RADIUS`, `src/sim/network.ts` |
