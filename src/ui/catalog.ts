/**
 * Catalogo dei simboli: tutti i componenti della palette, con le varianti, la descrizione
 * del componente, la lettura del simbolo, la sigla e le porte. Generato dalle stesse voci della
 * palette dell'editor (./palette), nello stesso ordine, così un componente nuovo compare qui senza altro lavoro.
 */
import {
  ACTUATIONS, ACTUATION_LABELS, isReturn, typeList, type ComponentData, type PortKind, type TypeDef,
} from "../model/components";
import { designationPrefix, paletteCategories, paletteItems } from "./palette";
import { geometry } from "./symbols";

/** Come si legge il simbolo (pneumatici: ISO 1219-1; elettrici: CEI EN 60617). */
export const SYMBOL_NOTES: Record<string, string> = {
  pressure_source: "Triangolo vuoto con la punta sulla linea: sorgente di energia pneumatica (il triangolo vuoto indica l'aria, quello pieno l'olio).",
  air_reservoir: "Rettangolo con i lati corti arrotondati, disteso: serbatoio d'aria.",
  air_filter: "Rombo dell'elemento di trattamento (ISO 1219-1 X12010–X12220): il tratteggio perpendicolare al flusso è la cartuccia, la parte bassa del rombo chiusa da un tratto è la tazza della condensa, con lo scarico dal vertice inferiore, libero se manuale, con la V del galleggiante se automatico. Senza scarico la tazza non c'è. Il punto pieno al centro è la coalescenza; i due tratti in più accanto alla cartuccia sono tratteggiati nel disoleatore e continui nel filtro assorbente a carboni attivi. Il separatore di condensa non ha cartuccia, quello centrifugo ha la freccia curva del ciclone; l'indicatore di intasamento è una casella con la segnalazione ottica collegata a monte e a valle (X12070). Il filtro doppio, prefiltro e filtro fine, sono due rombi in serie nella cornice a tratto e punto.",
  lubricator: "Rombo dell'elemento di trattamento con il tubo di pescaggio che sale dal vertice superiore (ISO 1219-1 X12240); con il drenaggio manuale, il tratto dal vertice inferiore.",
  frl_unit: "Filtro con scarico della condensa (manuale o automatico), riduttore con molla regolabile e pilotaggio dall'uscita, manometro collegato all'uscita del riduttore e lubrificatore, racchiusi da una linea a tratto e punto, che delimita un gruppo di componenti montati come unità (ISO 1219-1 5.10). Con lo scarico automatico nel filtro c'è la V del galleggiante. Con lo scarico il riduttore ha la freccia a due punte e il triangolo dello sfogo in atmosfera. Il simbolo semplificato è una casella 10M × 6M con il filtro, il manometro e il lubrificatore (X12160). Nella versione con la valvola d'ingresso, le due caselle prima del filtro sono una 3/2 manuale con arresto: è disegnata chiusa, con l'impianto in scarico.",
  pressure_regulator: "Casella con freccia in linea con le porte (valvola normalmente aperta), molla regolabile (freccia obliqua) e pilotaggio tratteggiato dall'uscita sul lato opposto alla molla. Con lo scarico, la freccia ha due punte e un triangolino sul bordo indica lo sfogo in atmosfera (ISO 1219-1 X10540).",
  pressure_gauge: "Cerchio con freccia obliqua: strumento di misura della pressione.",
  silencer: "Rettangolo di 4M × 2M con i tre setti alternati e il triangolo dello scarico: silenziatore (ISO 1219-1 2033V1).",
  exhaust: "Triangolo vuoto con la base sulla linea e la punta verso l'esterno: uscita d'aria in atmosfera, senza raccordo (ISO 1219-1 2174V1).",
  throttle_silencer: "Strozzatore regolabile (i due archi con la freccia obliqua) e silenziatore nella cornice tratto-punto di un solo apparecchio.",
  throttle_exhaust: "Strozzatore regolabile (i due archi con la freccia obliqua) che sfoga nel triangolo piccolo dello scarico.",
  junction: "Pallino pieno: le linee che si incrociano qui sono collegate. Senza pallino, due linee che si incrociano non sono collegate.",
  plug: "Tratto trasversale in fondo alla linea: porta chiusa con un tappo.",
  directional_valve: "Una casella per ogni posizione; le frecce indicano i passaggi, la T le porte chiuse. Le linee esterne sono disegnate sulla casella di riposo: nelle valvole a tre posizioni è quella centrale, a centri chiusi (tutte le porte chiuse), in scarico (gli utilizzi collegati agli scarichi) o in pressione (gli utilizzi collegati all'alimentazione). Le valvole a cinque vie hanno la casella più larga, con le porte a 2M l'una dall'altra. Ai lati, i comandi che portano in ciascuna posizione (vedi «Comandi delle valvole»); il pulsante oltre il solenoide è il comando manuale ausiliario, con la tacca se ha l'arresto.",
  check_valve: "Sfera appoggiata nella sede a V: il flusso passa solo dal vertice della sede verso la sfera (ISO 1219-1 X10700). Con la molla, la molla sta sulla linea sopra la sfera e la preme sulla sede (X10710).",
  pilot_check_valve: "Non ritorno con la molla racchiuso in una casella: la molla a zig-zag sta sull'asse, sopra la sfera, e il pilotaggio tratteggiato arriva in diagonale alla sfera e la solleva dalla sede (ISO 1219-1 X10720).",
  shuttle_valve: "Casella con una sede a ciascun ingresso e una sfera tra le due, e il punto di connessione interno verso l'uscita: l'uscita prende l'aria dall'ingresso a pressione maggiore (funzione O, ISO 1219-1 X10740).",
  and_valve: "Casella con un otturatore tra due sedi: l'uscita è in pressione solo se lo sono entrambi gli ingressi (funzione E).",
  quick_exhaust_valve: "Casella con la sfera appoggiata alla sede dell'alimentazione 1, una seconda sede verso lo scarico 3 e il punto di connessione interno verso 2: quando 1 si svuota, 2 scarica direttamente da 3 (ISO 1219-1 X10750). Nel simbolo con il silenziatore lo scarico va in atmosfera e la porta 3 non c'è.",
  flow_control_valve: "Due archi che restringono la linea (strozzamento) attraversati dalla freccia obliqua di regolazione.",
  one_way_flow_control: "Strozzatore regolabile in parallelo a un non ritorno, con i punti di connessione dove il ramo si stacca, racchiusi da una cornice continua perché sono un solo componente con due funzioni (ISO 1219-1 5.9): strozza in un verso, nell'altro l'aria passa libera dalla valvola di ritegno.",
  relief_valve: "Casella con la freccia spostata rispetto alle porte (normalmente chiusa), molla regolabile e pilotaggio tratteggiato dall'ingresso sul lato opposto alla molla.",
  sequence_valve: "Valvola 3/2 normalmente chiusa comandata da un pilotaggio che agisce contro una molla regolabile (freccia obliqua): commuta alla pressione impostata (ISO 1219-1 X10530).",
  time_delay_valve: "Valvola 3/2 normalmente chiusa pilotata attraverso uno strozzatore regolabile e un piccolo serbatoio: commuta con ritardo.",
  single_acting_cylinder: "Camicia (9M × 4M), pistone e stelo; la molla occupa la camera stelo e riporta indietro il pistone. Una sola porta; il triangolo sotto la camera stelo è lo sfiato in atmosfera senza raccordo. In trazione porta e molla si scambiano: la porta è sulla camera stelo, la molla nella camera fondello tiene lo stelo fuori e lo sfiato è sotto il fondello.",
  double_acting_cylinder: "Camicia, pistone e stelo, con una porta per camera. Con l'ammortizzo: tampone sul pistone e freccia obliqua di regolazione sulla testata. Con il pistone magnetico: il segno pieno del magnete dentro il pistone.",
  double_rod_cylinder: "Cilindro a doppio effetto con lo stelo che esce dai due lati; se il secondo stelo ha un diametro diverso è disegnato più sottile o più grosso del primo.",
  rotary_actuator: "Semicerchio con l'albero e la freccia curva a due punte: attuatore rotante ad angolo limitato, che ruota nei due versi. A doppio effetto ha le porte A e B; a semplice effetto la sola porta A e la molla di richiamo.",
  air_motor: "Cerchio di 6M con l'albero sul lato e un triangolo vuoto rivolto verso l'interno (l'energia entra) per ogni senso di rotazione: due nel motore reversibile, uno solo in quello a un senso (ISO 1219-1 X11390, X11410).",
  shutoff_valve: "Due triangoli con i vertici affacciati sulla linea (ISO 1219-1 8.7.23): rubinetto di intercettazione, con la leva di comando. In simulazione, chiuso, la leva è di traverso e un tratto spesso sbarra il passaggio.",
  lockout_valve: "Valvola 3/2 con leva ad arresto e lucchetto accanto al comando (ISO 1219-1 X10260): aperta alimenta 2 da 1; chiusa, la molla la porta nello scarico 2→3 e il lucchetto la blocca.",
  quick_coupling: "Ogni metà ha una punta rivolta verso l'altra e, oltre la punta, il tratto della faccia di accoppiamento: staccate, le facce sono separate e la linea è interrotta; innestate, la linea è continua con un solo tratto al centro. Nella metà con la valvola di non ritorno la sfera sta dentro la punta (ISO 1219-1 X11690–X11740).",
  double_pilot_check: "Due non ritorno racchiuse nello stesso corpo, con il pilotaggio tratteggiato a croce: la pressione su una linea apre il ritorno dell'altra (ISO 1219-1 X10730).",
  fixed_orifice: "Due archi che restringono la linea, senza freccia: strozzatore fisso, non regolabile (come nella ISO 1219-3, all. C).",
  soft_start_valve: "Valvola 2/2 normalmente chiusa pilotata dall'uscita contro una molla, con lo strozzatore regolabile di riempimento in parallelo; la cornice continua indica un solo componente con due funzioni (ISO 1219-1 5.9, X10250).",
  rodless_cylinder: "Canna chiusa ai due lati con il pistone che trascina il carrello disegnato sopra la canna (ISO 1219-1 X11520, 8.4.16). Con l'accoppiamento magnetico il carrello non è collegato al pistone: i due magneti, uno nel pistone e uno nel carrello, lo trascinano attraverso la canna chiusa (X11540).",
  gripper: "Corpo della pinza con le due griffe parallele in alto, che si chiudono verso il centro; nella pinza a semplice effetto la molla nel corpo riapre le griffe (ISO 1219-1 X11630–X11660).",
  vacuum_ejector: "Corpo con lo strozzatore sulla via dall'alimentazione 1 allo scarico 3; l'aspirazione dalla porta del vuoto 2 arriva alla strozzatura (ISO 1219-1 X12380). Con il soffio di distacco, l'aria della porta 4 passa da un non ritorno e arriva nella linea del vuoto, nello stesso corpo.",
  suction_cup: "Due tratti aperti verso il pezzo con il bordo ripiegato: ventosa (ISO 1219-1 X12420).",
  compressor: "Cerchio di 6M con il triangolo vuoto rivolto verso l'esterno, sulla mandata, l'aspirazione dall'atmosfera in basso e l'albero del motore a sinistra (ISO 1219-1 X11400).",
  vacuum_pump: "Cerchio di 6M con le due linee che convergono verso lo scarico, l'aspirazione in alto e l'albero del motore a sinistra: pompa del vuoto (ISO 1219-1 X11420).",
  filter_regulator: "Filtro con lo scarico della condensa e riduttore con la molla regolabile nello stesso corpo: cornice continua, perché è un componente solo con due funzioni (ISO 1219-1 5.9). Il triangolino sul bordo del riduttore è lo scarico della sovrapressione.",
  air_dryer: "Rombo dell'elemento di trattamento con i due tratti orizzontali dell'essiccante (ISO 1219-1 X12230).",
  heat_exchanger: "Rombo dell'elemento di trattamento attraversato dalle frecce del calore: verso l'esterno nel raffreddatore, verso l'interno nel riscaldatore.",
  three_way_cock: "Cerchio con la L del passaggio: rubinetto a tre vie. La L mostra l'uscita aperta, 2 o 4; in simulazione si sposta con un clic.",
  flexible_hose: "Arco tra i due punti di giunzione: tubo flessibile (ISO 1219-1 X11670).",
  rotary_joint: "Cerchio sulla linea con le due frecce di rotazione: giunto rotante a una via (ISO 1219-1 F036V1).",
  manifold: "Canale comune con i punti di connessione delle uscite: basetta di distribuzione, come nei moduli dei simboli della ISO 1219-3.",
  sheet_reference: "Freccia in fondo alla linea: la linea prosegue nel rimando con lo stesso nome, su un altro foglio o altrove nello schema.",
  roller_flow_control: "Due caselle, aperta e chiusa, con le due linee parallele delle posizioni intermedie, il rullo da un lato e la molla dall'altro: strozzatore a comando meccanico (ISO 1219-1 X10650). A riposo passa tutta l'aria; il rullo lo chiude.",
  relieving_regulator: "Casella con la freccia a due punte, il pilotaggio dall'uscita, la molla regolabile e lo scarico 3 sul bordo: riduttore a tre vie con scarico (ISO 1219-1 X10540).",
  piloted_regulator: "Casella del riduttore con il pilotaggio esterno 12 al posto della molla: la pressione del pilotaggio dà la taratura (ISO 1219-1 X10570). Il triangolino sul bordo è lo scarico della sovrapressione in atmosfera.",
  proportional_regulator: "Riduttore a tre vie con la molla caricata da un solenoide proporzionale (casella con la freccia obliqua).",
  pressure_intensifier: "Camera grande e camera piccola con il pistone comune: l'aria sulla superficie grande spinge l'uscita a una pressione più alta (ISO 1219-1 X11590).",
  locking_cylinder: "Cilindro a doppio effetto con il cuneo che blocca lo stelo: la molla lo preme, l'aria del pilotaggio L lo solleva (ISO 1219-1 X11570).",
  end_lock_cylinder: "Cilindro a doppio effetto con la tacca nello stelo e il fermo sopra la tacca, che trattiene lo stelo a riposo (ISO 1219-1 X11550).",
  bellows_cylinder: "Soffietto tra il piatto fisso, con la porta A, e il piatto mobile (ISO 1219-1 X11600). In simulazione si allunga.",
  diaphragm_cylinder: "Camicia con la membrana curva al posto del pistone e la molla di ritorno (come nella ISO 1219-1 X11480).",
  pneumatic_muscle: "Tubo tra due piatti: muscolo pneumatico (ISO 1219-1 X11610). In simulazione si accorcia quando è in pressione.",
  pressure_sensor: "Casella con la lettera P e il segno dell'uscita analogica: trasduttore di pressione (ISO 1219-1 X11770).",
  converter: "Casella con la lettera della grandezza letta (P pressione, F portata, T temperatura, G posizione, S velocità, W forza, L livello) e il segno dell'uscita elettrica: a scambio, analogica o digitale. La casella accanto è l'elettronica integrata.",
  pressure_indicator: "Casella 5M × 3M con la freccia della misura e il segno dell'indicazione: ottica, cerchio con la croce (ISO 1219-1 X11790); digitale, display (X11800); acustica, altoparlante (X11810). In simulazione si accende quando c'è pressione.",
  flow_meter: "Cerchio sulla linea con i due archi della strozzatura: misuratore di portata.",
  differential_gauge: "Strumento di misura con due attacchi: manometro differenziale (ISO 1219-1 X11830).",
  thermometer: "Cerchio con il bulbo del termometro.",
  electric_supply: "Tratto lungo (+) e tratto corto spesso (0V): sorgente in corrente continua.",
  pushbutton: "Contatto con la lama mobile e il comando a pulsante collegato dalla linea tratteggiata; con ritenuta, la tacca d'arresto.",
  relay_coil: "Rettangolo: bobina del relè.",
  timer_relay: "Bobina con la casella del ritardo: con la croce se ritardata all'eccitazione, piena se ritardata alla diseccitazione (IEC 60617).",
  relay_contact: "Contatto NA, NC o in scambio, azionato dalla bobina che porta la stessa sigla.",
  valve_solenoid: "Rettangolo con la diagonale: bobina di un'elettrovalvola.",
  limit_switch: "Contatto azionato da un rullo (o da un rullo su leva ribaltabile).",
  proximity_sensor: "Riquadro con il rombo del sensore: sensore senza contatto a tre fili.",
  pressure_switch: "Casella con il contatto di chiusura e la molla regolabile; l'aria arriva dalla porta 1 (ISO 1219-1 X11750). Elettronico: casella con la lettera P, il segno dell'uscita a scambio e la freccia di regolazione (X11760). Il vacuostato ha lo stesso simbolo di quello a molla.",
  signal_lamp: "Cerchio con la croce: lampada di segnalazione.",
  wire_junction: "Pallino pieno: morsetto comune di più fili.",
  wire_reference: "Freccia in fondo al filo con il nome del potenziale: il filo prosegue nel rimando elettrico con lo stesso nome, su un altro foglio o altrove nello schema.",
};

/** Come si legge ciascun comando delle valvole (ISO 1219-1). */
export const ACTUATION_NOTES: Record<string, string> = {
  solenoid: "Rettangolo con una diagonale: solenoide a un avvolgimento.",
  solenoid_pilot: "Solenoide che comanda una valvola pilota (rettangolo con triangolo vuoto), alimentata dall'interno.",
  solenoid_pilot_ext: "Come sopra, con la linea tratteggiata dell'alimentazione esterna del pilota.",
  pilot: "Triangolo vuoto a 2M dalla valvola, con la punta verso di lei (F044V1): comando pneumatico diretto in pressione.",
  manual: "Pulsante: tratto con i risvolti verso la valvola (682V1).",
  pull: "A trazione: tratto con i risvolti verso l'esterno (683V1).",
  pushpull: "A spinta e trazione: tratto con i risvolti dalle due parti (684V1).",
  rotary: "A rotazione: tratto a gradino (685V1).",
  grip: "Impugnatura amovibile: rombo in fondo allo stelo (686V1).",
  lever: "Leva inclinata con il pomello (688V1).",
  lever_detent: "Leva con le tacche d'arresto (655V1), una per posizione, che la tengono dove la si lascia.",
  pedal: "Pedale (689V1).",
  mechanical: "Rullo: azionamento meccanico da una camma o dal cilindro a fine corsa.",
  plunger: "Tastatore: asta a testa arrotondata.",
  roller_oneway: "Rullo su leva ribaltabile: aziona la valvola in un solo verso di passaggio.",
  spring: "Molla di ritorno: zig-zag 2,5M × 2M (2002V1).",
  air_return: "Molla pneumatica: riquadro con triangolo vuoto, alimentata dall'interno della valvola con una linea continua (ISO 1219-1 X10080).",
  air_return_ext: "Molla pneumatica con la linea continua dell'alimentazione dalla porta esterna (ISO 1219-1 X10100).",
  proportional: "Solenoide attraversato dalla freccia obliqua: solenoide proporzionale (ISO 1219-1 X10170).",
  piezo: "Rettangolo con la pila di dischi: attuatore piezoelettrico.",
  stepper: "Cerchio del motore con il gradino: motore passo passo.",
  pilot_differential: "Pilotaggio con due superfici di area diversa sullo stesso lato: pilotaggio differenziale.",
  pushpull_detent: "A spinta e trazione (684V1) con le tacche d'arresto, una per posizione (ISO 1219-1 X10030).",
  rotary_knob: "A rotazione (685V1) con le tacche d'arresto delle posizioni: selettore.",
  key: "Chiave: toppa (687V1) con le tacche d'arresto, resta dove la si gira.",
  pedal_double: "Pedale a bilanciere (690V1, come in ISO 1219-1 7.1.2.16): si aziona nei due versi.",
  plunger_adjustable: "Tastatore attraversato dalla freccia obliqua: la corsa è regolabile.",
  spring_air_return: "Molla meccanica e molla pneumatica insieme sullo stesso lato.",
};

const PORT_KIND: Record<PortKind, string> = {
  supply: "alimentazione", work: "utilizzo", exhaust: "scarico", pilot: "pilotaggio", electric: "morsetto",
};

const esc = (t: string) => t.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function symbolSvg(comp: ComponentData, scale = 1.4): string {
  const g = geometry(comp);
  const pad = 14;
  const w = g.w + 2 * pad, h = g.h + 2 * pad;
  return `<svg class="symbol" viewBox="${-w / 2} ${-h / 2} ${w} ${h}" width="${Math.round(w * scale)}" ` +
    `height="${Math.round(h * scale)}" role="img">${g.svg}</svg>`;
}

/** Simbolo del catalogo: una o più voci della palette dello stesso tipo che hanno lo stesso disegno. */
export interface CatalogEntry {
  /** nomi delle voci della palette, il primo è il titolo della scheda */
  labels: string[];
  /** indici delle configurazioni predefinite (-1 per un tipo senza configurazioni) */
  presets: number[];
  comp: ComponentData;
}

/**
 * Schede di un tipo: le sue voci della palette, nello stesso ordine; quelle che cambiano solo i
 * parametri (es. il volume del serbatoio) hanno lo stesso disegno e stanno nella stessa scheda.
 */
export function catalogEntries(def: TypeDef): CatalogEntry[] {
  const out: (CatalogEntry & { svg: string })[] = [];
  for (const it of paletteItems([def])) {
    const comp = { ...it.data, id: designationPrefix(def.type) + "1" };
    const svg = geometry(comp).svg;
    const same = out.find((e) => e.svg === svg);
    if (same) { same.labels.push(it.label); same.presets.push(it.preset); }
    else out.push({ labels: [it.label], presets: [it.preset], comp, svg });
  }
  return out.map(({ svg: _svg, ...e }) => e);
}

const sigla = (def: TypeDef) => `<p class="cat-sigla">Sigla <b>${esc(designationPrefix(def.type))}</b>1, ` +
  `${esc(designationPrefix(def.type))}2…</p>`;

function card(def: TypeDef, e: CatalogEntry, single: boolean): string {
  // le porte dipendono solo dalle opzioni, che hanno gli stessi nomi nel file e nel componente validato
  const ports = def.ports(e.comp as never);
  const portList = ports.map((p) => `<span class="cat-port"><b>${esc(p.name)}</b> ${PORT_KIND[p.kind]}</span>`).join(" ");
  const also = e.labels.length > 1
    ? `<p class="cat-also">Stesso simbolo: ${e.labels.slice(1).map(esc).join(", ")}</p>` : "";
  return `<article class="cat-card" data-type="${def.type}" data-presets="${e.presets.join(" ")}">` +
    `<div class="cat-symbol">${symbolSvg(e.comp)}</div>` +
    `<h3>${esc(e.labels[0]!)}</h3>` + also +
    (single ? `<p class="cat-doc">${esc(def.doc)}</p><p class="cat-note">${esc(SYMBOL_NOTES[def.type] ?? "")}</p>` +
      sigla(def) : "") +
    `<p class="cat-ports">${portList}</p>` +
    `</article>`;
}

/** Corpo HTML del catalogo. */
export function renderCatalog(): string {
  const defs = typeList().filter((d) => !d.hidden);
  let html = "";
  const toc: string[] = [];
  // stesse sezioni, nello stesso ordine, della palette dell'editor
  paletteCategories(defs).forEach((cat, i) => {
    const id = `cat-${i}`;
    toc.push(`<a href="#${id}">${esc(cat)}</a>`);
    html += `<section id="${id}" data-category="${esc(cat)}"><h2>${esc(cat)}</h2>`;
    // stesso ordine della palette: i componenti con un solo simbolo consecutivi stanno in un'unica griglia,
    // quelli con più varianti hanno un blocco proprio
    let singles = "";
    const flush = () => { if (singles) html += `<div class="cat-grid">${singles}</div>`; singles = ""; };
    for (const def of defs.filter((d) => d.category === cat)) {
      const es = catalogEntries(def);
      if (es.length === 1) { singles += card(def, es[0]!, true); continue; }
      flush();
      html += `<div class="cat-type"><h3>${esc(def.label)}</h3><p class="cat-doc">${esc(def.doc)}</p>` +
        `<p class="cat-note">${esc(SYMBOL_NOTES[def.type] ?? "")}</p>${sigla(def)}` +
        `<div class="cat-grid">${es.map((e) => card(def, e, false)).join("")}</div></div>`;
    }
    flush();
    html += `</section>`;
  });
  // comandi delle valvole, ciascuno disegnato su una 3/2
  toc.push(`<a href="#cat-act">Comandi delle valvole</a>`);
  html += `<section id="cat-act"><h2>Comandi delle valvole</h2><p class="cat-doc">Ogni comando è mostrato a ` +
    `sinistra di una valvola 3/2 con ritorno a molla (la molla a destra), tranne i ritorni, mostrati a destra.</p><div class="cat-grid">`;
  for (const a of ACTUATIONS) {
    const ret = isReturn(a);
    const comp: ComponentData = { id: "X", type: "directional_valve", function: "3/2",
      actuation_14: ret ? "manual" : a, actuation_12: ret ? a : "spring" };
    html += `<article class="cat-card"><div class="cat-symbol">${symbolSvg(comp)}</div>` +
      `<h3>${esc(ACTUATION_LABELS[a])}</h3><p class="cat-note">${esc(ACTUATION_NOTES[a] ?? "")}</p></article>`;
  }
  html += `</div></section>`;
  return `<nav class="cat-toc">${toc.join("")}</nav>${html}`;
}
