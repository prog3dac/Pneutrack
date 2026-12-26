/**
 * Descrizioni dei campi da compilare, mostrate al passaggio del mouse.
 *
 * Parametri e opzioni dei componenti sono cercati prima come "tipo.nome" (descrizione
 * specifica di un componente) e poi come "nome". Un parametro senza voce riceve una
 * descrizione generica costruita dai suoi metadati, così un componente nuovo non resta
 * mai senza aiuto.
 */
import type { OptionSpec, ParamSpec } from "../model/components";

const UNITS: Record<string, string> = {
  pressure: "bar (anche mbar, kPa, MPa, Pa, psi). Le pressioni sono relative all'atmosfera",
  length: "mm (anche cm, m, in)",
  force: "N (anche kN, daN)",
  mass: "kg (anche g)",
  speed: "mm/s (anche m/s)",
  time: "s (anche ms, min)",
  volume: "l (anche cm3, dm3, m3)",
  flow: "Nl/min (anche l/min, Nl/s, Nm3/h)",
  conductance: "dm3/(s·bar), il coefficiente C della ISO 6358",
  angle: "gradi, deg o ° (anche rad)",
  voltage: "V (anche mV, kV)",
  dimensionless: "numero puro, senza unità",
  temperature: "°C, solo per la distinta e i calcoli indicativi",
  concentration: "mg/m3",
  share: "% (nei file vale anche la frazione, 0.1 = 10 %)",
  percent: "% (0 % chiuso, 100 % tutto aperto); nei file vale anche la frazione, 0.3 = 30 %",
};

/** Parametri dei componenti. */
const PARAMS: Record<string, string> = {
  displacement:
    "Volume d'aria di una camera per una rotazione completa dell'angolo, come a catalogo (cm³). Con l'angolo dà " +
    "la coppia: M = p · V / θ. La simulazione tratta l'attuatore come pignone e cremagliera con raggio primitivo " +
    "di 10 mm. Serve solo alla simulazione.",
  max_pressure:
    "Pressione massima di esercizio dichiarata a catalogo. Se nella rete a cui è collegato il " +
    "componente la pressione può superarla, la validazione segnala un errore di sovrapressione.",
  min_pressure:
    "Pressione minima di funzionamento dichiarata a catalogo: sotto questo valore il componente " +
    "non commuta o non si muove in modo affidabile. Se la pressione disponibile è più bassa compare un avviso.",
  conductance:
    "Conduttanza sonica C (ISO 6358): quanta aria lascia passare il componente in regime sonico, per " +
    "bar di pressione a monte. Più è alta, più il componente è 'largo' e veloce. Si legge a catalogo; " +
    "se non c'è e scrivi la portata nominale Qn, la simulazione ricava C da quella (circa C ≈ Qn [Nl/min] / 260). " +
    "Con entrambi vale C. Serve solo alla simulazione: se lasci vuoti C e Qn si usa il valore predefinito " +
    "indicato nel campo.",
  critical_ratio:
    "Rapporto critico di pressione b (ISO 6358), tra 0 e 1: rapporto valle/monte sotto il quale il flusso " +
    "diventa sonico e non cresce più. Valori tipici 0,2–0,5. Serve solo alla simulazione.",
  flow:
    "Portata nominale Qn dichiarata a catalogo (qnN di Festo), misurata con 6 bar a monte e 5 bar a valle. " +
    "Se la conduttanza C è vuota, la simulazione ricava C da Qn con la formula ISO 6358 e il rapporto " +
    "critico b; se scrivi anche C vale C.",
  flow_drop:
    "Caduta di pressione con cui il catalogo ha misurato la portata nominale, sempre con 6 bar in ingresso. Di solito " +
    "è 1 bar (da 6 a 5 bar); per i filtri fini e a carboni attivi spesso è molto meno, per esempio 0,07 bar: senza " +
    "questo dato la conduttanza ricavata da Qn sarebbe troppo piccola.",
  clogging:
    "Quanto la cartuccia è sporca: riduce la conduttanza, C × (1 − intasamento). È un modello semplice, utile per " +
    "vedere con un manometro differenziale quando cambiarla. A 0 % il filtro è pulito.",
  purge:
    "Aria che l'essiccatore ad adsorbimento o a membrana spreca per rigenerarsi, come parte della portata nominale a " +
    "6 bar. Esce sempre in atmosfera dal lato dell'ingresso, anche a impianto fermo, e si conta tra gli scarichi. Un " +
    "valore tipico per l'adsorbimento è 15 %, da verificare a catalogo; nel ciclo frigorifero è zero.",
  filtration:
    "Dimensione delle particelle che la cartuccia trattiene, per esempio 5 o 40 µm; 1 e 0,01 µm nei filtri a " +
    "coalescenza e disoleatori. Serve alla distinta, non alla simulazione.",
  oil_residual:
    "Olio che resta nell'aria dopo il filtro, dal catalogo. Serve alla distinta, non alla simulazione.",
  condensate_removal:
    "Parte della condensa che il separatore toglie dall'aria, dal catalogo. In simulazione non c'è umidità.",
  drain_min_pressure:
    "Pressione sotto la quale lo scarico automatico a galleggiante non lavora bene o resta aperto, dal catalogo. " +
    "Il configuratore avvisa se la prova è sotto questo valore.",
  lub_min_flow:
    "Portata sotto la quale il lubrificatore non nebulizza olio, dal catalogo. Il configuratore avvisa se la prova " +
    "è sotto questo valore.",
  dew_point:
    "Temperatura a cui comincia a formarsi condensa nell'aria in pressione dopo l'essiccatore: circa 3 °C con il " +
    "ciclo frigorifero, −40 °C con l'adsorbimento. In simulazione non c'è umidità.",
  temp_in:
    "Temperatura dell'aria che entra nello scambiatore. La simulazione tiene l'aria a 20 °C: serve alla distinta e, " +
    "nel configuratore, a stimare la potenza termica.",
  temp_out:
    "Temperatura dell'aria che esce dallo scambiatore. La simulazione tiene l'aria a 20 °C: serve alla distinta e, " +
    "nel configuratore, a stimare la potenza termica.",
  scale_min:
    "Valore della grandezza in ingresso con cui il segnale è al minimo, per esempio 0 bar con 4 mA.",
  scale_max:
    "Valore della grandezza in ingresso con cui il segnale è al massimo, per esempio 10 bar con 20 mA. Oltre, il segnale " +
    "si ferma al massimo.",
  supply_voltage:
    "Tensione di alimentazione dello strumento, per esempio 24 V. Serve alla distinta, non alla simulazione.",
  accuracy:
    "Errore massimo dichiarato a catalogo, in parte del fondo scala. Serve alla distinta: in simulazione la misura è esatta.",
  opening:
    "Apertura della vite di regolazione, da 0 % (chiuso, l'aria non passa) a 100 % (tutto aperto). " +
    "La conduttanza effettiva è apertura × C a tutta apertura: nel flusso sonico la portata è proporzionale, " +
    "quindi 50 % dà circa metà della portata massima. Serve solo alla simulazione.",
  static_friction:
    "Attrito di primo distacco delle guarnizioni, da vincere per far partire lo stelo da fermo; di solito " +
    "è più alto dell'attrito in movimento (1,2–2 volte). Oltre circa 1 cm/s l'attrito scende al valore " +
    "di «Attrito». Se vuoto è uguale all'attrito. Serve solo alla simulazione.",
  dead_volume:
    "Volume d'aria che resta in ogni camera con il pistone a fine corsa, canali interni compresi. Si riempie e si " +
    "svuota a ogni ciclo, quindi conta nel consumo. Se vuoto si calcola dall'area della camera. Serve solo alla simulazione.",
  switching_time:
    "Tempo tra il comando e il cambio di casella, dalla scheda tecnica. Un comando più breve non fa commutare la valvola. " +
    "Se vuoto vale 10 ms, o 0 con soli comandi manuali o meccanici. Serve solo alla simulazione.",
  mounting_angle:
    "Inclinazione del cilindro: 0° orizzontale, 90° verticale con lo stelo verso l'alto (il peso della massa " +
    "mobile frena l'uscita), −90° verticale con lo stelo verso il basso (il peso aiuta l'uscita). La " +
    "simulazione aggiunge la componente del peso lungo l'asse. Serve solo alla simulazione.",
  pressure: "Pressione relativa fornita dall'alimentazione (compressore o rete), ad esempio 6 bar.",
  volume:
    "Volume interno del serbatoio. Un volume grande smorza i picchi di consumo; un volume piccolo " +
    "(0,1 l) insieme a uno strozzatore crea un ritardo di tempo.",
  bore:
    "Alesaggio: diametro interno della canna, cioè del pistone. Determina la forza in uscita " +
    "(F = p × π × D² / 4) e il consumo d'aria. Usa il menu «Misura standard» per i valori ISO.",
  stroke:
    "Corsa: distanza percorsa dallo stelo da tutto dentro a tutto fuori. Insieme all'alesaggio dà il " +
    "volume d'aria consumato a ogni ciclo e incide sul tempo di corsa.",
  rod:
    "Diametro dello stelo. Riduce l'area utile della camera lato stelo, quindi la forza e il volume " +
    "in rientro. Se non lo indichi la simulazione considera la camera lato stelo senza stelo.",
  mass:
    "Massa in movimento: pistone, stelo e tutto ciò che vi è fissato. Rallenta l'avvio e determina " +
    "l'energia da smorzare a fine corsa. Serve solo alla simulazione.",
  load:
    "Forza esterna che si oppone all'uscita dello stelo, per esempio un peso da sollevare o un pezzo " +
    "da spingere. Serve solo alla simulazione.",
  friction:
    "Attrito delle guarnizioni, come forza costante che si oppone al moto nei due versi. Valori tipici " +
    "pari al 3–10 % della forza teorica. Serve solo alla simulazione.",
  spring_force:
    "Forza della molla che riporta dentro lo stelo del cilindro a semplice effetto. Se la spinta " +
    "dell'aria non la vince lo stelo non esce.",
  cushion_length:
    "Lunghezza dell'ammortizzo: tratto finale di corsa in cui l'aria in uscita passa solo dalla vite " +
    "di regolazione e frena il pistone. Se vuoto vale circa 0,6 volte l'alesaggio.",
  stroke_reduction:
    "Di quanto la vite sul fondello accorcia la corsa. Il pistone si ferma prima in rientro: la corsa di lavoro è " +
    "la corsa nominale meno questo valore, e le quote di sensori e finecorsa partono dallo stelo rientrato.",
  cushion_opening_rod:
    "Apertura della vite dell'ammortizzo in uscita (sulla testata: frena l'aria della camera stelo B " +
    "negli ultimi millimetri della corsa di uscita), da 0 % (chiusa: frenata massima, rischio di rimbalzo) " +
    "a 100 % (tutta aperta: quasi nessuna frenata). Serve solo alla simulazione.",
  cushion_opening_cap:
    "Apertura della vite dell'ammortizzo in rientro (sul fondello: frena l'aria della camera A negli " +
    "ultimi millimetri della corsa di rientro), da 0 % (chiusa: frenata massima, rischio di rimbalzo) a " +
    "100 % (tutta aperta: quasi nessuna frenata). A pari apertura il rientro è un po' più frenato " +
    "dell'uscita, perché la spinta agisce sull'area anulare e l'aria da frenare sta sull'area piena del " +
    "pistone. Serve solo alla simulazione.",
  setpoint: "Pressione di taratura del componente.",
  setpoint_min:
    "Valore più basso a cui si può regolare la taratura (campo di regolazione del catalogo, per esempio " +
    "0,5 bar). In simulazione il cursore della regolazione parte da qui; se vuoto parte da 0.",
  setpoint_max:
    "Valore più alto a cui si può regolare la taratura (campo di regolazione del catalogo, per esempio " +
    "10 bar). In simulazione il cursore della regolazione arriva fin qui; se vuoto arriva alla pressione max.",
  cracking_pressure:
    "Differenza di pressione minima tra ingresso 1 e uscita 2 perché la valvola di non ritorno si apra " +
    "(precarico della molla). Serve solo alla simulazione.",
  pilot_pressure:
    "Pressione minima sul pilotaggio perché la valvola commuti. Sotto questo valore resta in posizione " +
    "di riposo. Serve solo alla simulazione.",
  exhaust_conductance:
    "Conduttanza C del passaggio verso lo scarico 3 della valvola di scarico rapido: più è alta, più " +
    "velocemente si svuota il cilindro. Serve solo alla simulazione.",
  free_conductance:
    "Conduttanza C nel verso libero (da 2 a 1), attraverso il non ritorno in parallelo allo strozzatore. " +
    "Serve solo alla simulazione.",
  delay: "Tempo di ritardo impostato.",
  angle: "Angolo di rotazione dell'attuatore da un fine corsa all'altro, per esempio 90° o 180°.",
  voltage: "Tensione di alimentazione del circuito di comando, per esempio 24 V in corrente continua.",
  pickup_time:
    "Tempo che passa tra l'arrivo della tensione sulla bobina e la commutazione dei contatti del relè. " +
    "Serve solo alla simulazione.",
  position:
    "Posizione del sensore lungo la corsa del cilindro, misurata dal fondello (lato porta A), cioè dallo " +
    "stelo tutto dentro. Il sensore dà il segnale quando il pistone è a questa distanza, entro il campo di " +
    "rilevamento. In alternativa lo si lega a un fine corsa del cilindro (C1+ o C1−).",
  range:
    "Campo di rilevamento: il sensore resta attivo finché il pistone è entro più o meno questo tratto dalla " +
    "posizione impostata. Serve solo alla simulazione.",
  hysteresis: "Isteresi: differenza tra il punto in cui il componente si attiva e quello in cui si disattiva.",
  diameter: "Diametro nominale del componente, come indicato a catalogo.",
  rod2:
    "Diametro del secondo stelo del cilindro a doppio stelo, se è diverso dal primo: la camera A ha l'area del " +
    "pistone meno questo stelo, la camera B meno il primo, così forze e velocità nei due versi cambiano. Se " +
    "vuoto è uguale allo stelo.",
  unlock_pressure:
    "Pressione relativa alla quale il bloccaggio si apre e lascia muovere lo stelo. Sotto questo valore lo stelo " +
    "resta fermo. Serve solo alla simulazione.",
  ratio:
    "Rapporto tra la pressione in uscita e quella di comando: nel moltiplicatore l'uscita arriva fino a " +
    "rapporto × pressione in ingresso; nel riduttore pilotato l'uscita è rapporto × pressione del pilotaggio.",
  pressed_opening:
    "Apertura dello strozzatore quando il rullo è premuto, da 0 % (chiuso) a 100 %: la portata in quel tratto è " +
    "questa frazione di quella libera. Serve solo alla simulazione.",
  length: "Lunghezza del tubo. Con il diametro interno dà il volume d'aria che la simulazione aggiunge alla linea.",
  inner_diameter:
    "Diametro interno del tubo flessibile. Con la lunghezza dà il volume d'aria della linea, che la simulazione " +
    "divide tra le due porte.",
  vacuum:
    "Vuoto prodotto dalla pompa, come pressione sotto l'atmosfera: 0,8 bar vuol dire 0,2 bar assoluti. La " +
    "simulazione tiene la porta 1 a questo vuoto.",
  range_max:
    "Fondo scala del sensore: la pressione a cui l'uscita analogica arriva al massimo (per esempio 10 V o 20 mA).",
  threshold:
    "Pressione relativa sopra la quale l'indicatore segnala la presenza d'aria. Serve solo alla simulazione.",
  max_vacuum:
    "Vuoto massimo che l'eiettore raggiunge con la bocca di aspirazione chiusa, come valore positivo: 0,85 bar " +
    "vuol dire 0,85 bar sotto la pressione atmosferica (circa 0,15 bar assoluti). Lo si raggiunge con circa 4 bar " +
    "di alimentazione. Serve solo alla simulazione.",
  suction_conductance:
    "Conduttanza C dalla porta del vuoto 2 verso l'eiettore: dice quanto in fretta si svuota la ventosa. " +
    "Serve solo alla simulazione.",
  fill_opening:
    "Apertura dello strozzatore di riempimento, in percentuale della conduttanza C: più è piccola, più lento è " +
    "il riempimento dell'impianto a valle. Serve solo alla simulazione.",
  switch_ratio:
    "Soglia, in percentuale della pressione in ingresso 1, a cui la valvola apre del tutto: con 50 % e 6 bar " +
    "a monte apre in pieno quando a valle ci sono 3 bar. Serve solo alla simulazione.",
};

/** Descrizioni specifiche di un tipo di componente ("tipo.nome"), prioritarie sulle generiche. */
const TYPE_PARAMS: Record<string, string> = {
  "differential_gauge.threshold":
    "Differenza di pressione oltre la quale la cartuccia del filtro è da cambiare. In simulazione, quando si supera, " +
    "compare accanto al manometro. Vuota: nessuna segnalazione.",
  "converter.threshold":
    "Valore della grandezza in ingresso a cui l'uscita a scambio commuta. Torna indietro quando il valore scende sotto " +
    "la soglia meno l'isteresi.",
  "pressure_gauge.range_max":
    "Fondo scala dello strumento, dal catalogo. Conviene che la pressione di lavoro resti sotto tre quarti del fondo scala.",
  "converter.hysteresis":
    "Differenza tra il valore a cui l'uscita commuta e quello a cui torna indietro.",
  "fixed_orifice.diameter":
    "Diametro del foro dell'ugello calibrato, per esempio 0,5 mm. Se la conduttanza C è vuota, la simulazione " +
    "la ricava da qui con C ≈ 0,13 × d² dm³/(s·bar), d in mm (foro a spigolo vivo).",
  "fixed_orifice.conductance":
    "Conduttanza sonica C (ISO 6358) dell'ugello, se è indicata a catalogo. Se è vuota la simulazione la ricava " +
    "dal diametro del foro.",
  "silencer.flow":
    "Portata nominale del silenziatore da catalogo, misurata a 6 bar con lo scarico libero. Con questo dato la " +
    "simulazione tratta il silenziatore come un passaggio verso l'atmosfera con C = Qn / 7,013 bar (flusso sonico); " +
    "vuoto (e senza conduttanza) il silenziatore è uno scarico libero, senza resistenza.",
  "silencer.conductance":
    "Conduttanza sonica C (ISO 6358) del silenziatore, se è indicata a catalogo: vale al posto della portata " +
    "nominale. Vuota, e senza portata nominale, il silenziatore è uno scarico libero.",
  "exhaust.diameter":
    "Diametro del foro d'uscita, se si vuole che lo scarico freni l'aria: C ≈ 0,13 × d² dm³/(s·bar), d in mm. " +
    "Vuoto (e senza conduttanza) lo scarico è libero, senza resistenza.",
  "exhaust.conductance":
    "Conduttanza sonica C (ISO 6358) dello scarico: vale al posto del diametro. Vuota, e senza diametro, lo " +
    "scarico è libero.",
  "throttle_silencer.diameter":
    "Diametro del foro dello strozzatore tutto aperto. Con 6 bar a monte 0,5 mm fanno uscire circa 13 Nl/min e 1 mm " +
    "circa 54 (Q ≈ 54 × d² Nl/min, d in mm). Messo su una linea in pressione simula una perdita.",
  "throttle_exhaust.diameter":
    "Diametro del foro dello strozzatore tutto aperto. Con 6 bar a monte 0,5 mm fanno uscire circa 13 Nl/min e 1 mm " +
    "circa 54 (Q ≈ 54 × d² Nl/min, d in mm).",
  "suction_cup.diameter":
    "Diametro della ventosa a contatto con il pezzo. La forza di presa è il vuoto per l'area: con Ø 20 mm e " +
    "0,7 bar di vuoto circa 22 N, da dividere per un fattore di sicurezza.",
  "gripper.bore":
    "Diametro del pistone della pinza, dal catalogo: con la pressione dà la forza di chiusura (le griffe la " +
    "dividono in due).",
  "gripper.stroke":
    "Corsa di una griffa da tutta aperta a tutta chiusa, dal catalogo (spesso indicata come corsa per griffa).",
  "frl_unit.setpoint":
    "Pressione regolata dal riduttore del gruppo FRL: l'uscita 2 non la supera qualunque sia la pressione " +
    "in ingresso (purché più alta).",
  "pressure_regulator.setpoint":
    "Pressione regolata: l'uscita 2 non la supera qualunque sia la pressione in ingresso (purché più alta). " +
    "A valle tutte le linee sono limitate a questo valore.",
  "relief_valve.setpoint":
    "Pressione di taratura della valvola di sicurezza: oltre questo valore la valvola apre da 1 verso lo " +
    "scarico 3 e impedisce che la pressione salga ancora.",
  "sequence_valve.setpoint":
    "Pressione sul pilotaggio 12 alla quale la valvola di sequenza commuta e mette in comunicazione 1 con 2. " +
    "Si usa per far partire un movimento solo quando il precedente ha raggiunto una certa forza.",
  "pressure_switch.setpoint":
    "Pressione alla quale il pressostato commuta il suo contatto elettrico.",
  "pressure_switch.hysteresis":
    "Isteresi del pressostato: il contatto torna a riposo quando la pressione scende di questo valore " +
    "sotto la pressione di intervento. Serve solo alla simulazione.",
  "time_delay_valve.delay":
    "Tempo per cui il pilotaggio 12 deve restare in pressione prima che il temporizzatore commuti.",
  "time_delay_valve.pilot_pressure":
    "Pressione sul pilotaggio 12 dalla quale comincia a contare il ritardo. Serve solo alla simulazione.",
  "timer_relay.delay":
    "Tempo di ritardo del relè temporizzato: all'eccitazione o alla diseccitazione, secondo la funzione scelta.",
  "flow_control_valve.flow":
    "Portata nominale Qn del catalogo con la vite tutta aperta (6 bar a monte, 5 bar a valle). Se la " +
    "conduttanza C a tutta apertura è vuota, la simulazione la ricava da qui; l'apertura la riduce.",
  "one_way_flow_control.flow":
    "Portata nominale Qn del catalogo nel verso strozzato (da 1 a 2) con la vite tutta aperta, misurata " +
    "con 6 bar a monte e 5 bar a valle. Se la conduttanza C a tutta apertura è vuota, la simulazione la " +
    "ricava da qui; l'apertura la riduce. Il verso libero non dipende dall'apertura.",
  "flow_control_valve.conductance":
    "Conduttanza sonica C (ISO 6358) con la vite tutta aperta, dal catalogo. La simulazione usa apertura × C. " +
    "Se è vuota e scrivi la portata nominale Qn, C si ricava da quella (circa C ≈ Qn [Nl/min] / 260).",
  "one_way_flow_control.conductance":
    "Conduttanza sonica C (ISO 6358) nel verso strozzato (da 1 a 2) con la vite tutta aperta, dal catalogo. " +
    "La simulazione usa apertura × C. Se è vuota e scrivi la portata nominale Qn, C si ricava da quella " +
    "(circa C ≈ Qn [Nl/min] / 260).",
  "pressure_source.flow":
    "Portata massima che l'alimentazione può fornire. È un dato informativo.",
};

/** Opzioni dei componenti (menu a tendina). */
const OPTIONS: Record<string, string> = {
  function:
    "Funzione della valvola, nella forma vie/posizioni. 2/2: apre o chiude una linea. 3/2: alimenta o scarica " +
    "un'utenza (NC chiusa a riposo, NA aperta). 4/2 e 5/2: comandano un cilindro a doppio effetto. 3/3, 4/3 e " +
    "5/3: tre posizioni, con il centro chiuso (blocca il cilindro), in scarico (lo lascia libero) o in pressione; " +
    "il centro è la posizione di riposo. Con «Configura valvola…» si sceglie il contenuto di ogni casella " +
    "(per esempio un 4/3 a centri in pressione o un 2/2 normalmente aperta).",
  actuation_14:
    "Comando che porta la valvola nella posizione «14» (la casella collegata a 1→4 / 1→2 attivo). Per esempio " +
    "solenoide, pilotaggio pneumatico, pulsante, leva o rullo. Con un comando meccanico puoi scegliere qui " +
    "sotto quale cilindro lo aziona a fine corsa.",
  actuation_12:
    "Comando sul lato opposto, che riporta la valvola nella posizione di riposo «12». Una molla rende la " +
    "valvola monostabile; un altro comando attivo (solenoide, pilota) la rende bistabile, cioè con memoria.",
  cushioning:
    "Ammortizzo pneumatico regolabile: frena il pistone nell'ultimo tratto di corsa per evitare urti. Puoi " +
    "averlo a entrambi i fine corsa, solo sul fondello (rientro) o solo sulla testata (uscita).",
  contact:
    "Tipo di contatto. NA (normalmente aperto): chiude il circuito quando è azionato. NC (normalmente chiuso): " +
    "lo apre quando è azionato. In scambio: un comune con un'uscita NA e una NC.",
  operation:
    "A impulso: il contatto resta azionato solo finché lo tieni premuto. Con ritenuta: resta nella nuova " +
    "posizione finché non lo azioni di nuovo, come un interruttore.",
  timer_mode:
    "Ritardato all'eccitazione: i contatti commutano trascorso il ritardo dopo l'arrivo della tensione. " +
    "Ritardato alla diseccitazione: commutano subito e tornano a riposo trascorso il ritardo dopo che la " +
    "tensione è stata tolta.",
  switch_actuation:
    "Come viene azionato il finecorsa: rullo (in entrambi i versi di passaggio della camma) oppure rullo " +
    "unidirezionale a leva ribaltabile, azionato in un solo verso.",
  sensor_kind:
    "Principio di funzionamento del sensore. Magnetico (reed): legge il magnete del pistone attraverso la " +
    "canna. Induttivo: rileva metalli. Capacitivo: rileva anche materiali non metallici. Ottico: a fascio di luce.",
  override:
    "Comando manuale ausiliario dei solenoidi, presente su quasi tutte le elettrovalvole: permette di azionare " +
    "la valvola a mano senza corrente, per provare l'impianto. A impulso torna indietro quando lo si rilascia; " +
    "con arresto resta azionato finché non lo si sblocca. Si disegna e funziona solo sui lati con un solenoide.",
  magnet:
    "Pistone con l'anello magnetico, necessario per i sensori magnetici (reed) montati sulla canna. Cambia solo " +
    "il simbolo e il codice da ordinare, non la simulazione.",
  look:
    "Il disegno del componente: quello del file dell'editor dei simboli (CILINDRI, TRATTAMENTO ARIA) o quello delle " +
    "versioni precedenti, che gli schemi già salvati tengono finché non lo si cambia. Con l'altro disegno gli " +
    "attacchi possono stare in altri punti: poi vanno controllate le linee. La simulazione non cambia.",
  relief:
    "Riduttore con scarico: se la pressione a valle supera la taratura di 0,1 bar (per esempio quando la si abbassa) " +
    "l'eccesso esce in atmosfera dal corpo. Senza scarico l'aria a valle resta finché non la si consuma.",
  frl_inlet:
    "Valvola 3/2 manuale con arresto prima del filtro: aperta alimenta il gruppo, chiusa toglie l'aria e scarica " +
    "l'impianto a valle. In simulazione parte aperta; un clic sulla valvola la chiude. Con la valvola il gruppo ha lo " +
    "scarico manuale della condensa e il riduttore con scarico.",
  cushion_fixed:
    "Fine corsa con l'ammortizzo senza vite di regolazione. In simulazione frena come una vite aperta al 30 % e " +
    "non si può regolare.",
  stroke_adjust:
    "Una vite sul fondello limita il rientro dello stelo e accorcia la corsa. La riduzione si scrive tra le misure.",
  grip:
    "Dall'esterno la pinza afferra chiudendo le griffe, dall'interno aprendole (per esempio in un foro). In tutti e " +
    "due i casi afferra con l'aria in A.",
  single_kind:
    "In spinta l'aria entra dal fondello (A) e fa uscire lo stelo, la molla lo riporta dentro. In trazione A è " +
    "sulla camera stelo: l'aria fa rientrare lo stelo e la molla lo spinge fuori, quindi a riposo è fuori.",
  spring_return:
    "Con la molla il cilindro torna da solo quando A scarica. Senza molla torna solo se lo spinge il carico, " +
    "la gravità (angolo di montaggio) o il profilo di forza.",
  rodless_kind:
    "Meccanico: il pistone trascina il carrello attraverso la fessura della canna. Magnetico: la canna è chiusa " +
    "e il carrello segue il pistone per attrazione magnetica; nel simbolo i magneti affacciati.",
  gripper_kind:
    "Doppio effetto: l'aria afferra da A e rilascia da B. Semplice effetto: l'aria afferra da A e una molla " +
    "rilascia il pezzo quando A scarica.",
  coupling:
    "Valvole di non ritorno nell'innesto. Senza: staccato, i due lati restano aperti in atmosfera. Con una " +
    "(nella presa, lato 1): staccato, la linea di alimentazione resta chiusa. Con due: restano chiusi entrambi.",
  coupling_state:
    "Innestato: l'aria passa tra 1 e 2. Staccato: le due metà sono separate; si usa per disegnare un punto di " +
    "collegamento aperto, per esempio per un attrezzo da staccare.",
  check_spring:
    "Con la molla la sfera è tenuta sulla sede: la valvola apre solo quando la differenza di pressione tra 1 e 2 " +
    "supera la pressione di apertura (se non la indichi, 0,5 bar) e si chiude anche montata in verticale.",
  rotary_kind:
    "Doppio effetto: l'aria fa ruotare da A in un verso e da B nell'altro. Semplice effetto: l'aria ruota da A " +
    "e una molla riporta indietro l'albero quando A scarica.",
  motor_kind:
    "Reversibile: il motore gira in un verso con l'aria da 1 e nell'altro con l'aria da 2. A un senso: gira solo " +
    "con l'aria che entra da 1 ed esce da 2.",
  filter_kind:
    "Tipo di filtro, come si disegna nella ISO 1219-1. Senza scarico o con scarico manuale o automatico della " +
    "condensa; a coalescenza per le particelle fini, disoleatore per l'olio; a carboni attivi per gli odori e i vapori d'olio; " +
    "separatore di condensa o centrifugo senza cartuccia; con indicatore di intasamento; doppio, con prefiltro. " +
    "Cambia il simbolo, non la simulazione.",
  frl_style:
    "Dettagliato: filtro, riduttore con manometro e lubrificatore, racchiusi nella cornice del gruppo. " +
    "Semplificato: una sola casella, utile negli schemi piccoli. Non cambia la simulazione: in tutti e due i " +
    "casi Simula mostra la pressione del manometro, a valle del riduttore.",
  filter_drain:
    "Scarico della condensa del filtro del gruppo FRL: manuale (vite o rubinetto sul fondo della tazza) o " +
    "automatico (a galleggiante). Cambia il simbolo, non la simulazione.",
  frl_relief:
    "Riduttore con scarico (detto anche con sfogo o relieving): se la pressione a valle supera la taratura, per " +
    "esempio quando la si abbassa, l'eccesso esce in atmosfera dal corpo. Senza scarico la pressione a valle " +
    "resta finché l'aria non viene consumata.",
  lub_drain:
    "Lubrificatore con il drenaggio manuale sul fondo della tazza (per scaricare la condensa o l'olio in eccesso).",
  frl_parts:
    "Apparecchi del gruppo dopo il filtro: riduttore, manometro, lubrificatore. Si sceglie con «Configura trattamento " +
    "aria…». Il gruppo resta un solo passaggio con la sua conduttanza.",
  exchange_kind:
    "Raffreddatore o riscaldatore dell'aria. Cambia il simbolo, non la simulazione, che tiene l'aria a 20 °C.",
  port_size:
    "Filettatura degli attacchi, per la distinta. Non cambia la simulazione: conta la portata nominale.",
  dryer_kind:
    "Come l'essiccatore toglie l'umidità. L'adsorbimento e la membrana consumano una parte dell'aria per rigenerarsi " +
    "(dato «Aria di rigenerazione»), il ciclo frigorifero no.",
  lub_oil:
    "Viscosità dell'olio del lubrificatore, per la distinta.",
  converter_input:
    "Grandezza che il convertitore legge, con la lettera del simbolo. Pressione, portata e temperatura si leggono sulla " +
    "linea; posizione, velocità e forza dal cilindro collegato; il livello è solo grafica.",
  converter_output:
    "A scambio: commuta alla soglia e aziona i contatti che indicano questa sigla. Analogica o digitale: mostra il segnale, " +
    "che non comanda il circuito elettrico.",
  electronics:
    "Aggiunge al simbolo la casella dell'elettronica integrata. Non cambia la simulazione.",
  switch_logic:
    "NA: l'uscita è attiva sopra la soglia. NC: è attiva sotto.",
  analog_signal:
    "Campo del segnale elettrico: va dal minimo al massimo tra inizio e fondo scala.",
  resolution:
    "Numero di bit dell'uscita digitale: con 12 bit la scala è divisa in 4095 passi.",
  output_type:
    "Stadio dell'uscita a scambio (PNP, NPN o relè), per la distinta. Non cambia la simulazione.",
  bus:
    "Protocollo dell'uscita digitale, per la distinta. Non cambia la simulazione.",
  meter_kind:
    "Il misuratore ha due attacchi e misura l'aria che lo attraversa. L'indicatore ha un solo attacco: è solo un disegno.",
  display_unit:
    "Unità con cui l'indicatore digitale mostra la pressione in simulazione.",
  gauge_fitted:
    "Manometro montato sul corpo del riduttore: compare nel simbolo e in simulazione mostra la pressione " +
    "regolata, a valle (porta 2). Non cambia il passaggio dell'aria.",
  switch_kind:
    "Meccanico: contatto azionato contro una molla regolabile. Elettronico: sensore con uscita di commutazione " +
    "(con l'amplificatore nel simbolo). Vacuostato: interviene quando il vuoto sulla porta 1 supera la taratura, " +
    "scritta come grado di vuoto (0,5 bar vuol dire 0,5 bar sotto l'atmosfera).",
  indicator_kind:
    "Come segnala la pressione: ottico (un disco colorato che compare), digitale (un display) o acustico (un " +
    "fischio o una tromba). In simulazione il simbolo si accende sopra la soglia.",
  blowoff:
    "Soffio di distacco: una porta 4 in più, che quando è in pressione soffia aria nella porta del vuoto 2 e " +
    "stacca subito il pezzo dalla ventosa, invece di aspettare che il vuoto si esaurisca.",
  lamp_color:
    "Colore della lampada secondo la norma CEI EN 60204-1: verde marcia o stato normale, rosso emergenza o " +
    "guasto, giallo condizione anomala, bianco o blu informazioni.",
};

/** Altri campi dei pannelli, per chiave. */
export const FIELD_HELP: Record<string, string> = {
  id:
    "Sigla del componente: un codice breve e unico nello schema (per esempio V1, C2, P). Compare sul disegno " +
    "e nei riferimenti alle porte (C1.A). Solo lettere, numeri, - e _; cambiandola si aggiornano linee e camme.",
  code:
    "Codice articolo del costruttore (per esempio «DSBC-32-100-PPVA-N3»). Compare nella distinta componenti " +
    "(menu File) e la separa: pezzi con codici diversi stanno su righe diverse. Non cambia la simulazione.",
  "sheet-bom":
    "Disegna la distinta componenti sopra il cartiglio, con posizione, sigle, descrizione, codice e quantità. " +
    "Compare anche nel PDF del foglio; lascia libero lo spazio sopra il cartiglio.",
  label:
    "Descrizione libera del componente, per esempio «Pulsante avanti» o «Cilindro di bloccaggio». Compare " +
    "accanto alla sigla sul disegno se nel menu Mostra sono attive le descrizioni.",
  cam:
    "Cilindro che preme questo comando meccanico: a fine corsa («C1+» stelo tutto fuori, «C1−» tutto dentro) o " +
    "con una camma a una quota della corsa («C1@80 mm»). In simulazione la valvola commuta da sola quando il " +
    "cilindro passa di lì. Il collegamento si imposta nella scheda Sensori e finecorsa del cilindro; senza " +
    "cilindro la valvola si aziona con un clic.",
  "switch-cam":
    "Cilindro che preme il rullo di questo finecorsa elettrico, a fine corsa o a una quota della corsa. Si " +
    "imposta nella scheda Sensori e finecorsa del cilindro. Senza cilindro il finecorsa si aziona a mano in " +
    "simulazione.",
  cylinder:
    "Cilindro di cui il convertitore legge la posizione, la velocità (senza verso) o la forza delle pressioni nelle camere. " +
    "Senza cilindro l'uscita non cambia.",
  "sensor-cam":
    "Cilindro di cui il sensore rileva il pistone, a fine corsa o a una quota dal fondello, con il suo campo " +
    "di rilevamento. Si imposta nella scheda Sensori e finecorsa del cilindro.",
  "catalog-part":
    "Articolo reale da catalogo Festo o SMC. Scegliendolo si compilano insieme i dati della scheda tecnica " +
    "(portata nominale Qn o conduttanza C e b, pressioni, alesaggio, stelo, ammortizzo) e le opzioni del " +
    "componente; i dati di catalogo scritti prima vengono sostituiti, corsa, massa, carico e apertura " +
    "restano. Il codice va nella distinta. Dopo la scelta puoi ancora correggere ogni valore a mano.",
  "cylinder-size":
    "Misure normalizzate di alesaggio e stelo secondo le serie ISO 15552, ISO 6432 e ISO 21287. Scegliendone " +
    "una si compilano insieme alesaggio e diametro stelo; «Personalizzata» lascia i valori scritti a mano.",
  "block-name":
    "Nome del blocco, mostrato sul riquadro tratteggiato e nella libreria dei blocchi salvati.",
  "block-description":
    "Descrizione del blocco: che cosa fa, quando si usa, eventuali tarature. Appare al passaggio del mouse " +
    "sul riquadro e viene salvata nella libreria insieme al blocco.",
  "circuit-name":
    "Nome dello schema. Compare nel titolo, nell'archivio dei progetti, nel cartiglio del foglio e nel nome " +
    "dei file esportati.",
  "page-name":
    "Nome del foglio, mostrato sulla scheda sotto l'area di lavoro e nel cartiglio accanto al numero del foglio " +
    "(per esempio «Pneumatico», «Comando elettrico»). Le schede si rinominano anche con un doppio clic.",
  "sheet-format":
    "Formato del foglio di disegno, da A4 ad A0 (ISO 216), oppure A4x3 (297 × 630 mm) e A4x5 (297 × 1050 mm), con cornice a 10 mm dal bordo e " +
    "cartiglio. «Nessuno» lascia l'area " +
    "di lavoro libera, senza foglio. Il PDF esportato ha il formato scelto.",
  "sheet-scale":
    "Scala del disegno rispetto al foglio: 100 % è la misura normale dei simboli (modulo M), 50 % li disegna " +
    "a metà misura e fa entrare il doppio di schema per lato, 200 % li raddoppia. Scrivi una percentuale " +
    "(10–1000 %) o un rapporto come 1:2. Simboli, linee, griglia e aggancio seguono la scala; sigle, numeri " +
    "delle porte, testi, cornice e cartiglio restano della loro misura. Vale per tutto il foglio, anche in " +
    "stampa, PDF, SVG e DXF. Non cambia la simulazione.",
  "sheet-orientation":
    "Orientamento del foglio: orizzontale (lato lungo in basso) o verticale.",
  "sheet-author": "Nome di chi ha disegnato lo schema, riportato nel cartiglio.",
  "sheet-number": "Numero o codice del disegno, riportato nel cartiglio (per esempio PN-001).",
  "sheet-revision":
    "Indice di revisione del disegno (A, B, C… oppure 0, 1, 2…), da aggiornare a ogni modifica rilasciata.",
  "tube-size":
    "Misura del tubo in poliuretano, diametro esterno × interno in mm. «Non specificato» considera la linea senza " +
    "volume e senza perdita di carico; con un tubo la simulazione conta il volume da riempire e la perdita di carico. " +
    "«Personalizzato» permette di scrivere i diametri.",
  "tube-outer_diameter":
    "Diametro esterno del tubo, quello del raccordo a innesto (per esempio 6 mm). Serve al disegno e alla " +
    "scelta dei raccordi; la simulazione usa il diametro interno.",
  "tube-inner_diameter":
    "Diametro interno del tubo, il passaggio dell'aria. Determina volume e perdita di carico: un tubo " +
    "stretto e lungo rallenta il cilindro.",
  "tube-length":
    "Lunghezza del tubo tra le due porte, in metri. Determina il volume d'aria da riempire a ogni ciclo e la " +
    "perdita di carico.",
  "line-leak":
    "Perdita d'aria dei raccordi della linea, come diametro equivalente del foro verso l'atmosfera (per esempio " +
    "0,3 mm). In simulazione l'aria esce secondo la ISO 6358, metà per ciascun capo della linea: con 6 bar un foro di " +
    "0,5 mm perde circa 13 Nl/min, uno di 1 mm circa 54. Vuoto: la linea è a tenuta. Per una perdita in un punto " +
    "preciso usa il silenziatore con strozzatore regolabile.",
  "tube-scale":
    "Con più linee selezionate moltiplica la lunghezza di ogni tubo, ciascuna dalla sua: 120 % (o ×1,2) le allunga " +
    "di un quinto, 50 % le dimezza. Per dare a tutte la stessa lunghezza scrivila nel campo «Lunghezza».",
};

/** Descrizione di un parametro di un componente, con unità e valore predefinito. */
export function paramHelp(type: string, p: ParamSpec): string {
  const base = TYPE_PARAMS[`${type}.${p.name}`] ?? PARAMS[p.name] ?? `${p.label}.`;
  const parts = [base];
  if (p.byInput) return `${base} Si scrive nell'unità della grandezza in ingresso; se è vuoto vale il valore indicato nel campo.`;
  const unit = p.unit === "µm" ? "µm (anche mm)" : UNITS[p.share ? "share" : p.percent ? "percent" : p.dimension];
  if (unit) parts.push(`Unità: ${unit}; se scrivi solo il numero si usa l'unità principale.`);
  if (p.required) parts.push("Obbligatorio.");
  if (p.simDefault) parts.push(`Se vuoto: ${p.simDefault}.`);
  if (p.below !== undefined) parts.push(`Deve essere minore di ${p.below}.`);
  return parts.join(" ");
}

/** Descrizione di un'opzione (menu) di un componente. */
export function optionHelp(type: string, o: OptionSpec): string {
  return TYPE_PARAMS[`${type}.${o.name}`] ?? OPTIONS[o.name] ?? `${o.label}.`;
}

/** Nomi dei parametri e delle opzioni descritti in modo specifico (usato dai test). */
export const describedParams = (): string[] => Object.keys(PARAMS);
export const describedOptions = (): string[] => Object.keys(OPTIONS);
