/**
 * Elementi base della ISO 1219-1:2006, sezione 8 (178 figure), per l'editor dei simboli grafici.
 *
 * Le quote sono lette dalle figure della norma, in M (1M = 2 mm). Ogni elemento si disegna a partire
 * dal punto di inserimento (x;y) descritto nella nota; y verso il basso. Dove la figura è incompleta o
 * non ha tutte le quote, la nota lo dice («Approssimato»).
 */
import { DASH, type Dash, type Fill, type Item, type Pt, arc, arcPts, arrow as arrowItem, asElement, circle, line, poly, rect, text } from "./model";

export interface IsoElement {
  /** clausola della norma, es. 8.2.9 */
  cl: string;
  /** codice di registro dell'elemento, es. 2172V1 */
  id: string;
  /** nome in italiano, con le quote principali */
  n: string;
  /** punto di inserimento, scelte e verifiche */
  note?: string;
  /** disegna l'elemento con il punto di inserimento in (x;y) */
  f: (x: number, y: number) => void;
  /**
   * forme indipendenti: si inseriscono come forme separate invece che come elemento unico, perché la loro
   * posizione reciproca dipende dal simbolo (es. 8.5.25: i due rettangoli seguono la larghezza della valvola)
   */
  free?: boolean;
}

/* Le funzioni di disegno scrivono nell'elenco "out", che buildElement prepara e raccoglie. */
let out: Item[] = [];
const push = <T extends Item>(it: T): T => { out.push(it); return it; };
const L = (pts: readonly (readonly number[])[], o: { dash?: Dash } = {}) => push(line(pts, o.dash ?? false));
const RC = (x: number, y: number, w: number, h: number, o: { rx?: number; fill?: Fill; dash?: Dash } = {}) => push(rect(x, y, w, h, o));
const CI = (x: number, y: number, r: number, o: { fill?: Fill; dash?: Dash } = {}) => push(circle(x, y, r, o));
const PG = (pts: readonly (readonly number[])[], o: { fill?: Fill; dash?: Dash } = {}) => push(poly(pts, o.fill ?? "none", o.dash ?? false));
const TX = (x: number, y: number, s: string) => push(text(x, y, s));
/** freccia: un solo oggetto (vedi ArrowItem); both = punta anche sulla coda */
const arrow = (a: readonly number[], b: readonly number[], o: { hl?: number; hw?: number; hollow?: boolean; both?: boolean; dash?: Dash } = {}) => push(arrowItem(a, b, o));
/** triangolo equilatero di lato s con la base in x e la punta nella direzione dir (gradi, 0 = destra, 90 = giù) */
const tri = (x: number, y: number, s: number, dir: number, o: { fill?: Fill } = {}) => {
  const h = s * Math.sqrt(3) / 2, a = dir * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
  const P = (u: number, v: number): Pt => [x + u * c - v * sn, y + u * sn + v * c];
  return PG([P(h, 0), P(0, -s / 2), P(0, s / 2)], o);
};
/** punto pieno di diametro d */
const DOT = (x: number, y: number, d = 0.75) => CI(x, y, d / 2, { fill: "solid" });
const DSH = DASH;
/** sola punta piena, alta hl con apertura 30°, verso ang (gradi, y verso il basso) */
const head = (tip: Pt, ang: number, o: { hl?: number; hw?: number; hollow?: boolean } = {}) => {
  const hl = o.hl ?? 1, hw = o.hw ?? Math.tan(15 * Math.PI / 180), a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
  return PG([tip, [tip[0] - ux * hl - uy * hw, tip[1] - uy * hl + ux * hw], [tip[0] - ux * hl + uy * hw, tip[1] - uy * hl - ux * hw]], { fill: o.hollow ? "none" : "solid" });
};
/** barra lunga len perpendicolare al segmento, centrata nel secondo estremo */
const perpBar = (x0: number, y0: number, x1: number, y1: number, len: number) => {
  const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy), px = -dy / n * len / 2, py = dx / n * len / 2;
  L([[x1 - px, y1 - py], [x1 + px, y1 + py]]);
};
void arc; // gli archi della libreria sono polilinee (si specchiano e ruotano senza perdere la forma)

export const ISO_ELEMENTS: IsoElement[] = [];
const be = (cl: string, id: string, n: string, f: (x: number, y: number) => void, o: { note?: string; free?: boolean } = {}) =>
  { ISO_ELEMENTS.push({ cl, id, n, f, ...(o.note ? { note: o.note } : {}), ...(o.free ? { free: true } : {}) }); };

/* eslint-disable */
// prettier-ignore
// 8.1 linee
be('8.1.1','401V1','Linea continua (alimentazione, ritorno, involucro) 0,1M',(x,y)=>L([[x,y],[x+6,y]]),{note:'Spessore 0,1M'});
be('8.1.2','422V1','Linea tratteggiata (pilotaggio, drenaggio)',(x,y)=>L([[x,y],[x+6,y]],{dash:DSH}),{note:'Tratto 12d, vuoto 3d, d=0,1M (ISO 128)'});
be('8.1.3','F001V1','Cornice per più componenti (tratto-punto)',(x,y)=>L([[x,y],[x+8,y]],{dash:'2.4 0.3 0.1 0.3'}),{note:'ISO 128, linea tratto-punto'});
// 8.2 collegamenti
be('8.2.1','501V1','Giunzione di due linee (Ø 0,75M)',(x,y)=>DOT(x,y,.75));
be('8.2.2','501V2','Giunzione dentro un simbolo (Ø 0,5M)',(x,y)=>DOT(x,y,.5));
be('8.2.3','401V2','Porta (linea di 2M dal componente)',(x,y)=>{L([[x,y],[x,y+2]])},{note:'Uscita 2M dal bordo'});
be('8.2.4','F035V1','Porta con linea di pilotaggio o drenaggio (2M)',(x,y)=>L([[x,y],[x,y+2]],{dash:DSH}));
be('8.2.5','422V2','Linea di pilotaggio dentro una valvola limitatrice di pressione',(x,y)=>L([[x,y-1],[x-2,y-1],[x-2,y+2],[x,y+2],[x+2,y]],{dash:DSH}),{note:'Punto = angolo basso sinistro della casella 4M; la linea entra a 1M dal basso ed esce a 45° verso il centro del lato basso'});
be('8.2.6','422V3','Linea di pilotaggio dentro una valvola riduttrice di pressione',(x,y)=>L([[x,y+3],[x-2,y+3],[x-2,y-1],[x+1,y-1],[x+2,y]],{dash:DSH}),{note:'Punto = angolo alto sinistro della casella 4M'});
be('8.2.7','422V4','Linea di pilotaggio dentro una riduttrice a tre vie',(x,y)=>L([[x,y+3],[x-2,y+3],[x-2,y-1],[x,y-1],[x+1,y]],{dash:DSH}),{note:'Punto = angolo alto sinistro della casella 4M'});
be('8.2.8','452V1','Linea flessibile (arco R 2,5M, corda 4M, freccia 1M)',(x,y)=>L(arcPts(x+2,y-1.5,2.5,36.87,143.13)),{note:'Punto = estremo sinistro dell\'arco. Le linee verticali in figura sono linee di riferimento, non fanno parte del simbolo'});
be('8.2.9','2172V1','Via o porta chiusa (linea 1M, barra 1M)',(x,y)=>{L([[x,y],[x,y+1]]);L([[x-.5,y+1],[x+.5,y+1]])},{note:'Punto = bordo della casella'});
be('8.2.10','F038V1','Tappo dentro una linea (croce a X, tratti 1M)',(x,y)=>{const k=.5*Math.SQRT1_2;L([[x-k,y-k],[x+k,y+k]]);L([[x-k,y+k],[x+k,y-k]])},{note:'Punto = centro sulla linea. Due tratti di 1M a 45° rispetto alla linea, come disegnati nella figura'});
be('8.2.11','F036V1','Giunto rotante (cerchio Ø 3M, due punte 1M/30°)',(x,y)=>{CI(x,y,1.5);const c=2*1.5*Math.sin(22.5*Math.PI/180);head([x,y-1.5],-22.5,{hl:c,hw:c*Math.tan(15*Math.PI/180)});head([x+1.5*Math.SQRT1_2,y+1.5*Math.SQRT1_2],-22.5,{hl:c,hw:c*Math.tan(15*Math.PI/180)})},{note:'Punto = centro. Punte sulle corde del cerchio, entrambe verso destra, come nel simbolo X11680'});
be('8.2.12','F037V1','Rubinetto a tre vie (cerchio Ø 3M, T interna)',(x,y)=>{CI(x,y,1.5);L([[x-1.5,y],[x,y],[x,y+1.5]])});
// 8.3 percorsi e direzione del flusso (casella 4M)
be('8.3.1','F026V1','Percorso del flusso, rettilineo (freccia 4M)',(x,y)=>arrow([x,y+4],[x,y]));
be('8.3.2','F027V1','Percorso del flusso, diagonale (2M x 4M)',(x,y)=>arrow([x+2,y],[x,y+4]));
be('8.3.3','F028V1','Percorso del flusso nei due versi (freccia 4M)',(x,y)=>arrow([x,y+4],[x,y],{both:true}));
be('8.3.4','F029V1','Flusso diagonale nei due versi (2M x 4M)',(x,y)=>arrow([x,y+4],[x+2,y],{both:true}));
be('8.3.5','F030V1','Percorso interno ad L (2M x 2M)',(x,y)=>L([[x+2,y],[x+2,y+2],[x,y+2]]));
be('8.3.6','F031V1','Percorso interno ad U rovesciata (2M)',(x,y)=>L([[x,y+2],[x,y],[x+2,y],[x+2,y+2]]));
be('8.3.7','F032V1','Percorso interno a U con derivazione (4M)',(x,y)=>{L([[x,y],[x,y+2],[x+4,y+2],[x+4,y]]);DOT(x+2,y+2,.5);L([[x+2,y+2],[x+2,y+4]])},{note:'Punto Ø 0,5M (8.2.2)'});
be('8.3.8','F033V1','Due vie comunicanti (2M, cerchietti)',(x,y)=>{L([[x,y],[x,y+4]]);L([[x+2,y],[x+2,y+4]]);L([[x,y+2],[x+2,y+2]]);CI(x,y+2,.15);CI(x+2,y+2,.15)});
be('8.3.9','F034V1','Percorso con derivazione (2M)',(x,y)=>{L([[x,y],[x,y+2],[x+2,y+2]]);L([[x+2,y],[x+2,y+4]]);CI(x+2,y+2,.15)});
be('8.3.10','242V1','Direzione del flusso (triangolo pieno, altezza 1M, apertura 30°)',(x,y)=>{const w=Math.tan(15*Math.PI/180);PG([[x,y],[x-w,y+1],[x+w,y+1]],{fill:'solid'})},{note:'Punta in alto, altezza 1M, angolo 30°'});
be('8.3.11','243V2','Forza idraulica, piccolo (triangolo pieno, lato 1M)',(x,y)=>tri(x,y,1,0,{fill:'solid'}));
be('8.3.12','243V1','Forza idraulica, grande (triangolo pieno, lato 2M)',(x,y)=>tri(x,y,2,0,{fill:'solid'}));
be('8.3.13','244V2','Forza pneumatica, piccolo (triangolo vuoto, lato 1M)',(x,y)=>tri(x,y,1,0));
be('8.3.14','244V1','Forza pneumatica, grande (triangolo vuoto, lato 2M)',(x,y)=>tri(x,y,2,0));
be('8.3.15','241V1','Movimento lineare (freccia 3M)',(x,y)=>arrow([x,y],[x+3,y]));
be('8.3.16','245V1','Movimento lineare nei due versi (3M)',(x,y)=>arrow([x,y],[x+3,y],{both:true}));
be('8.3.17','255V1','Rotazione oraria (arco 60° su Ø 9M)',(x,y)=>{const p=arcPts(x,y,4.5,-30,30);L(p);const q=p[p.length-1]!,q2=p[p.length-3]!;arrow(q2,q)},{note:'Arco di raggio 4,5M, 60°'});
be('8.3.18','255V2','Rotazione antioraria (arco 60° su Ø 9M)',(x,y)=>{const p=arcPts(x,y,4.5,30,-30);L(p);arrow(p[p.length-3]!,p[p.length-1]!)});
be('8.3.19','256V1','Rotazione nei due versi (arco 60° su Ø 9M)',(x,y)=>{const p=arcPts(x,y,4.5,-30,30);L(p);arrow(p[2]!,p[0]!);arrow(p[p.length-3]!,p[p.length-1]!)});
be('8.3.20','148V1','Freccia per indicatori (45°, lunga 2,5M)',(x,y)=>{const k=1.25*Math.SQRT1_2;arrow([x+k,y+k],[x-k,y-k])},{note:'Punto = centro della freccia (centro del cerchio Ø 2,5M)'});
be('8.3.21','F024V1','Coppia (asse 2,5M con due frecce a 45°)',(x,y)=>{L([[x,y-1.25],[x,y+1.25]]);arrow([x,y-1.25],[x+.884,y-.884],{hl:.75,hw:.2});arrow([x,y+1.25],[x-.884,y+.884],{hl:.75,hw:.2})},{note:'Punto = centro dell\'asse'});
be('8.3.22','F025V1','Velocità (cerchio Ø 2,5M con punta in alto)',(x,y)=>{CI(x,y,1.25);PG([[x+.5,y-1.25],[x-.5,y-1.25-.268],[x-.5,y-1.25+.268]],{fill:'solid'})},{note:'Punto = centro del cerchio'});
// 8.4 caselle, involucri e parti
be('8.4.1','2163V2','Parte mobile di valvola di non ritorno, piccola (Ø 0,75M)',(x,y)=>CI(x,y,.375));
be('8.4.2','2163V1','Parte mobile di valvola di non ritorno, grande (Ø 1M)',(x,y)=>CI(x,y,.5));
be('8.4.3','F002V1','Cornice per strumento di misura (Ø 4M)',(x,y)=>CI(x,y,2));
be('8.4.4','2065V1','Cornice per unità di conversione: pompa, compressore, motore (Ø 6M)',(x,y)=>CI(x,y,3));
be('8.4.5','F003V1','Cornice per motore/pompa semirotante (semicerchio R 3M)',(x,y)=>{L(arcPts(x,y,3,-90,90,30).concat([[x,y-3]]))});
be('8.4.6','101V21','Cornice comando, versione ridotta (quadrato 2M)',(x,y)=>RC(x,y,2,2));
be('8.4.7','101V5','Cornice per interruttore, convertitore (quadrato 3M)',(x,y)=>RC(x,y,3,3));
be('8.4.8','101V7','Unità funzionale valvola, fino a 4 vie (quadrato 4M)',(x,y)=>RC(x,y,4,4));
be('8.4.9','101V12','Cornice motore a combustione (quadrato 6M)',(x,y)=>RC(x,y,6,6));
be('8.4.10','101V15','Cornice trattamento fluido (quadrato 4M a 45°)',(x,y)=>{const d=2*Math.SQRT2;PG([[x,y-d],[x+d,y],[x,y+d],[x-d,y]])},{note:'Quadrato di lato 4M ruotato di 45° (rombo)'});
be('8.4.11','101V2','Cornice comando, standard (3M x 2M)',(x,y)=>RC(x,y,3,2));
be('8.4.12','101V3','Cornice comando, allungata (4M x 2M)',(x,y)=>RC(x,y,4,2));
be('8.4.13','101V6','Cornice per indicatori (5M x 3M)',(x,y)=>RC(x,y,5,3));
be('8.4.14','101V8','Unità funzionale valvola a 5 vie (6M x 4M)',(x,y)=>RC(x,y,6,4));
be('8.4.15','101V16','Unità funzionale valvola AND (8M x 4M)',(x,y)=>RC(x,y,8,4));
be('8.4.16','101V20','Carrello di cilindro senza stelo (4M x 1M)',(x,y)=>RC(x,y,4,1));
be('8.4.17','101V1','Unità funzionale (n x m M)',(x,y)=>RC(x,y,8,6),{note:'Dimensioni libere n x m (qui 8M x 6M): adattare con la scheda Proprietà'});
be('8.4.18','101V17','Cornice pinza (7M x 4M)',(x,y)=>RC(x,y,7,4));
be('8.4.19','101V18','Stelo di cilindro a tuffante (9M x 3M)',(x,y)=>RC(x,y,9,3));
be('8.4.20','101V13','Cornice cilindro (9M x 4M)',(x,y)=>RC(x,y,9,4));
be('8.4.21','101V22','Cornice cilindro telescopico (9M x 5M)',(x,y)=>RC(x,y,9,5));
be('8.4.22','F004V1','Stelo (9M, interasse 1M)',(x,y)=>{L([[x,y],[x+9,y],[x+9,y+1],[x,y+1]])});
be('8.4.23','F004V2','Stelo di grande diametro (9M, interasse 1,5M)',(x,y)=>{L([[x,y],[x+9,y],[x+9,y+1.5],[x,y+1.5]])});
be('8.4.24','F004V3','Stelo di cilindro telescopico (9M, interasse 3M)',(x,y)=>{L([[x,y],[x+9,y],[x+9,y+3],[x,y+3]])});
be('8.4.25','F005V1','Stelo telescopico doppio effetto (9M; 3M e 1M)',(x,y)=>L([[x,y],[x,y+1],[x+9,y+1],[x+9,y+2],[x,y+2],[x,y+3]]),{note:'Punto = estremo alto del tratto verticale sinistro'});
be('8.4.26','F005V2','Stelo telescopico doppio effetto (9M; 5M e 3M)',(x,y)=>L([[x,y],[x,y+1],[x+9,y+1],[x+9,y+4],[x,y+4],[x,y+5]]),{note:'Punto = estremo alto del tratto verticale sinistro'});
be('8.4.27','661V1','Dispositivo di blocco (triangolo 2M x 1M)',(x,y)=>PG([[x,y],[x,y+1],[x+2,y+1]]),{note:'Triangolo rettangolo, cateti 2M e 1M'});
be('8.4.28','326V1','Magnete permanente (profilo a C, 1M x 2,5M)',(x,y)=>PG([[x,y],[x+1,y],[x+1,y+.5],[x+.5,y+.5],[x+.5,y+2],[x+1,y+2],[x+1,y+2.5],[x,y+2.5]],{fill:'solid'}));
be('8.4.29','F006V1','Pistone a membrana (linea 4M, arco con freccia 1M)',(x,y)=>{L([[x,y],[x,y+4]]);L(arcPts(x+1.5,y+2,2.5,126.87,233.13,16))},{note:'Punto = estremo alto della linea. Arco R 2,5M (freccia 1M) come disegnato nella figura e nel cilindro X11470; la figura riporta 5M, probabilmente il diametro'});
be('8.4.30','F007V1','Corpo di moltiplicatore di pressione (9M, gradino 4M/2M)',(x,y)=>PG([[x,y],[x+4.5,y],[x+4.5,y+1],[x+9,y+1],[x+9,y+3],[x+4.5,y+3],[x+4.5,y+4],[x,y+4]]));
be('8.4.31','F008V1','Pistone di moltiplicatore (2M x 4M, stelo 3M, testa 2M x 2M)',(x,y)=>{RC(x,y,2,4);L([[x+2,y+1.5],[x+5,y+1.5]]);L([[x+2,y+2.5],[x+5,y+2.5]]);RC(x+5,y+1,2,2)});
be('8.4.32','F009V1','Elemento di pinza, presa dall\'esterno (griffe 3M x 1M, interasse 2M)',(x,y)=>{L([[x,y-1],[x+3,y-1],[x+3,y],[x+2,y],[x+1.5,y+.5],[x+1,y],[x,y]]);L([[x,y+3],[x+3,y+3],[x+3,y+2],[x+2,y+2],[x+1.5,y+1.5],[x+1,y+2],[x,y+2]])},{note:'Punto = estremo sinistro della faccia interna della griffa alta. Griffe di 3M x 1M chiuse a destra e aperte a sinistra, dove si attaccano alla pinza; tacca a V di 1M x 0,5M al centro della faccia interna, verso il pezzo'});
be('8.4.33','F009V2','Elemento di pinza, presa dall\'interno (3M)',(x,y)=>{L([[x,y],[x+1,y],[x+1.5,y-.5],[x+2,y],[x+3,y],[x+3,y+1],[x,y+1]]);L([[x,y+2],[x+3,y+2],[x+3,y+3],[x+2,y+3],[x+1.5,y+3.5],[x+1,y+3],[x,y+3]])});
be('8.4.34','2174V1','Scarico senza possibilità di raccordo (V 1M x 1M sul bordo)',(x,y)=>{L([[x-.5,y],[x,y+1],[x+.5,y]])},{note:'Punto = centro sul bordo del riquadro. Larghezza e profondità 1M come nella figura quotata'});
be('8.4.35','101V19','Ammortizzo in un cilindro (0,5M x 2M)',(x,y)=>RC(x,y,.5,2));
be('8.4.36','101V14','Pistone di un cilindro (2M x 4M)',(x,y)=>RC(x,y,2,4));
be('8.4.37','101V9','Otturatore di valvola a cartuccia (4M x 3,5M)',(x,y)=>RC(x,y,4,3.5));
be('8.4.38','101V10','Inserto di valvola a cartuccia, a cassetto (4M x 8M)',(x,y)=>RC(x,y,4,8));
be('8.4.39','101V11','Cursore di valvola a cartuccia, a cassetto (4M x 4,5M)',(x,y)=>RC(x,y,4,4.5));
be('8.4.40','F010V1','Sede di montaggio di valvola a cartuccia (4M x 8M, punta)',(x,y)=>PG([[x,y],[x+4,y],[x+4,y+6],[x+2,y+8],[x,y+6]]));
be('8.4.41','F011V1','Otturatore di cartuccia, a sede (4M x 3M + 1,5M)',(x,y)=>{RC(x,y,4,3);RC(x+1.25,y+3,1.5,1.75)});
be('8.4.42','F012V1','Otturatore di cartuccia, a sede (4M x 3M + 3M x 1M)',(x,y)=>{RC(x,y,4,3);RC(x+.5,y+3,3,1)});
be('8.4.43','F013V1','Inserto di cartuccia, sede attiva (6M x 9,5M)',(x,y)=>PG([[x,y],[x+6,y],[x+6,y+5.5],[x+5,y+5.5],[x+5,y+7.5],[x+3,y+9.5],[x+1,y+7.5],[x+1,y+5.5],[x,y+5.5]]));
be('8.4.44','F014V1','Otturatore di cartuccia, sede attiva (coperchio 6M x 1M, corpo 4M x 3,5M, punta 1,5M x 1,75M)',(x,y)=>{RC(x,y,6,1);L([[x+1,y+1],[x+1,y+4.5],[x+5,y+4.5],[x+5,y+1]]);RC(x+2.25,y+4.5,1.5,1.75)},{note:'Punto = angolo alto sinistro del coperchio. Il lato alto del corpo coincide con il lato basso del coperchio'});
be('8.4.45','F015V1','Pistone di cartuccia, sede attiva (6M x 1M + 4M x 4M)',(x,y)=>{RC(x,y,6,1);RC(x+1,y+1,4,4)});
be('8.4.46','F016V1','Coperchio di comando senza attacchi (32M x n·2M, apertura 4M)',(x,y)=>L([[x+14,y+4],[x,y+4],[x,y],[x+32,y],[x+32,y+4],[x+18,y+4]]),{note:'Punto = angolo alto sinistro; qui n=2 (alto 4M). Il lato basso è aperto per 4M a 14M dal bordo sinistro. La figura della norma mostra solo la metà sinistra: la destra è presa simmetrica (14M + 4M + 14M = 32M)'});
be('8.4.47','402V1','Collegamento meccanico (2 linee a 0,5M, lunghezza 3M)',(x,y)=>{L([[x,y],[x+3,y]]);L([[x,y+.5],[x+3,y+.5]])});
be('8.4.48','F017V1','Collegamento meccanico: albero, leva (3M x 1M, chiuso a sinistra)',(x,y)=>L([[x+3,y],[x,y],[x,y+1],[x+3,y+1]]));
be('8.4.49','402V5','Collegamento meccanico (2 linee a 1M, lunghezza 3M)',(x,y)=>{L([[x,y],[x+3,y]]);L([[x,y+1],[x+3,y+1]])});
be('8.4.50','F018V1','Accoppiamento di alberi (due barre 2M a 1M)',(x,y)=>{L([[x,y-1],[x,y+1]]);L([[x+1,y-1],[x+1,y+1]])},{note:'Punto = centro della barra sinistra, sull\'asse degli alberi'});
be('8.4.51','F019V2','Lettera M per il motore (2,5M x 2,5M)',(x,y)=>L([[x,y+2.5],[x,y],[x+1.25,y+1.25],[x+2.5,y],[x+2.5,y+2.5]]));
be('8.4.52','F023V1','Elemento per pompa per vuoto (in cerchio Ø 6M)',(x,y)=>{L([[x-1,y-2.828],[x-2.5,y+1.658]]);L([[x+1,y-2.828],[x+2.5,y+1.658]])},{note:'Punto = centro del cerchio Ø 6M (2065V1)'});
be('8.4.53','2162V2','Sede di valvola di non ritorno, piccola (V 1,5M)',(x,y)=>L([[x-.75,y-.75],[x,y],[x+.75,y-.75]]),{note:'Punto = vertice. Va con la sfera 2163V2'});
be('8.4.54','2162V1','Sede di valvola di non ritorno, grande (V 2M)',(x,y)=>L([[x-1,y-1],[x,y],[x+1,y-1]]),{note:'Punto = vertice. Va con la sfera 2163V1'});
be('8.4.55','F020V1','Limitatore meccanico di corsa (barra 2,5M, stelo 2,5M)',(x,y)=>{L([[x,y],[x+2.5,y]]);L([[x+.5,y],[x+.5,y+2.5]]);L([[x+1,y],[x+1,y+2.5]])},{note:'Punto = estremo sinistro della barra. Stelo di due linee a 0,5M e 1M dall\'estremo, lungo 2,5M. Le linee verticali lunghe della figura sono linee di quota, non pareti'});
be('8.4.56','2031V21','Strozzatura, piccola (due archi R 0,75M)',(x,y)=>{L(arcPts(x-1.15,y,.75,-41.81,41.81,12));L(arcPts(x+1.15,y,.75,138.19,221.81,12))},{note:'Punto = centro della strozzatura, sulla linea'});
be('8.4.57','2031V1','Strozzatura dipendente dalla viscosità (due archi R 2,25M)',(x,y)=>{L(arcPts(x-2.75,y,2.25,-41.81,41.81,16));L(arcPts(x+2.75,y,2.25,138.19,221.81,16))},{note:'Punto = centro della strozzatura, sulla linea'});
be('8.4.58','F021V1','Orifizio, piccolo (due V)',(x,y)=>{L([[x-.8,y-.5],[x-.3,y],[x-.8,y+.5]]);L([[x+.8,y-.5],[x+.3,y],[x+.8,y+.5]])},{note:'Punto = centro dell\'orifizio, sulla linea'});
be('8.4.59','F022V1','Orifizio a spigolo vivo, poco dipendente dalla viscosità (due V)',(x,y)=>{L([[x-1.5,y-1],[x-.5,y],[x-1.5,y+1]]);L([[x+1.5,y-1],[x+.5,y],[x+1.5,y+1]])},{note:'Punto = centro dell\'orifizio, sulla linea'});
be('8.4.60','2002V2','Molla per inserti (lunga 2,5M, larga 1M)',(x,y)=>{const p:Pt[]=[];for(let i=0;i<10;i++)p.push([x+(i%2?.5:-.5),y+2.5*i/9]);L(p)},{note:'Punto = centro del lato alto. Zig-zag da bordo a bordo in 9 tratti: parte in alto a sinistra e finisce in basso a destra'});
be('8.4.61','2002V4','Molla per pinza (4M x 4M)',(x,y)=>L([[x,y+4],[x+1,y],[x+2,y+4],[x+3,y],[x+4,y+4]]));
be('8.4.62','2002V3','Molla per cilindro (6M x 4M)',(x,y)=>L([[x,y+4],[x+1,y],[x+2,y+4],[x+3,y],[x+4,y+4],[x+5,y],[x+6,y+4]]));
// 8.5 elementi di comando (origine = punto di contatto con la cornice, salvo nota)
be('8.5.1','F039V1','Blocco (lucchetto 2M x 1,5M)',(x,y)=>{RC(x,y,2,1.5);DOT(x+1,y+.75,.5);L([[x+.5,y],[x+.5,y-.5],...arcPts(x+1,y-.5,.5,180,360,10).slice(1),[x+1.5,y]])},{note:'Archetto di 1M sopra il corpo'});
be('8.5.2','402V2','Collegamento meccanico, albero, leva (2 linee 2M a 1M)',(x,y)=>{L([[x,y],[x+2,y]]);L([[x,y+1],[x+2,y+1]])});
be('8.5.3','402V3','Collegamento meccanico, leva (linea alta accorciata di 0,25M)',(x,y)=>{L([[x+.25,y],[x+3,y]]);L([[x,y+1],[x+3,y+1]])});
be('8.5.4','402V4','Collegamento meccanico, leva (linea bassa accorciata di 0,25M)',(x,y)=>{L([[x,y],[x+3,y]]);L([[x+.25,y+1],[x+3,y+1]])});
be('8.5.5','F040V1','Collegamento meccanico per valvola a due pressioni (6M x 2M)',(x,y)=>{L([[x,y+.75],[x+6,y+.75]]);L([[x,y+1.25],[x+6,y+1.25]]);L([[x,y],[x,y+2]]);L([[x+6,y],[x+6,y+2]])});
be('8.5.6','655V1','Arresto (tacca a V, bracci 0,75M, apertura 60°)',(x,y)=>L([[x-.625,y-.65],[x-.375,y-.65],[x,y],[x+.375,y-.65],[x+.625,y-.65]]),{note:'Punto = vertice della tacca'});
be('8.5.7','F041V1','Blocco del fermo (trattino 1M, 0,5M sopra il collegamento)',(x,y)=>L([[x,y-.5],[x,y-1.5]]),{note:'Punto = sulla linea alta del collegamento meccanico, sotto il trattino; va accanto alla tacca dell\'arresto (655V1). Le linee orizzontali della figura sono linee di quota'});
be('8.5.8','658V1','Posizione non bloccabile (trattino 0,5M)',(x,y)=>L([[x,y],[x,y+.5]]),{note:'Punto = sulla linea alta del collegamento meccanico; il trattino scende di 0,5M verso l\'interno. Le linee orizzontali della figura sono linee di quota'});
be('8.5.9','681V2','Elemento per comando manuale ausiliario (1,5M)',(x,y)=>L([[x,y-.75],[x,y+.75]]),{note:'Punto = centro della barra'});
be('8.5.10','682V1','Spinta: staffa 0,75M x 2M aperta a destra',(x,y)=>L([[x+.75,y-1],[x,y-1],[x,y+1],[x+.75,y+1]]),{note:'Punto = centro della piastra'});
be('8.5.11','683V1','Tiro: staffa 0,75M x 2M aperta a sinistra',(x,y)=>L([[x-.75,y-1],[x,y-1],[x,y+1],[x-.75,y+1]]),{note:'Punto = centro della piastra'});
be('8.5.12','684V1','Elemento per comando a spinta e tiro (piastra 2M, barre 1,5M)',(x,y)=>{L([[x,y-1],[x,y+1]]);L([[x-.75,y-1],[x+.75,y-1]]);L([[x-.75,y+1],[x+.75,y+1]])},{note:'Punto = centro della piastra'});
be('8.5.13','685V1','Elemento per comando a rotazione (piastra 2M, bracci 0,75M opposti)',(x,y)=>L([[x-.75,y-1],[x,y-1],[x,y+1],[x+.75,y+1]]),{note:'Punto = centro della piastra, sul bordo della cornice'});
be('8.5.14','686V1','Manopola removibile (rombo, diagonale 2M)',(x,y)=>PG([[x-2,y],[x-1,y-1],[x,y],[x-1,y+1]]));
be('8.5.15','687V1','Chiave (testa Ø 1M, gambo a cuneo 20°, largo 0,75M)',(x,y)=>{const c=x-.5,n=Math.hypot(.375,2),dx=.375/n,dy=2/n,a=Math.atan2(dy*dy-.5,dx*dy)*180/Math.PI;PG([...arcPts(c,y-.5,.5,180-a,360+a,24),[c+.375,y+1],[c-.375,y+1]])},{note:'Punto = bordo della cornice, asse del comando: la testa tocca il collegamento. Profilo a toppa chiuso: testa Ø 1M in alto, gambo a cuneo di 20° lungo 1M, largo 0,75M sul bordo basso della valvola; altezza totale 2M'});
be('8.5.16','688V1','Leva (asta 3,1M a 74°, pomello Ø 1M)',(x,y)=>{CI(x-1,y-3.5,.5);L([[x,y],[x-.86,y-3.02]])},{note:'Punto = fulcro sulla cornice'});
be('8.5.17','689V1','Pedale (pedana 2M inclinata di 75°, piede 0,5M)',(x,y)=>{const c=Math.cos(75*Math.PI/180),s=Math.sin(75*Math.PI/180),B:Pt=[x-1/Math.tan(75*Math.PI/180),y+1],T:Pt=[B[0]+2*c,B[1]-2*s];L([T,B,[B[0]-.5*s,B[1]-.5*c]])},{note:'Punto = pedana sull\'asse del comando (1M sopra il bordo basso della valvola). Pedana lunga 2M inclinata di 75°, dal bordo basso verso l\'alto e verso la valvola; piede di 0,5M perpendicolare all\'estremo basso, verso l\'esterno. Il rettangolo della figura è fatto di linee di quota'});
be('8.5.18','690V1','Pedale a bilanciere (pedana 2M inclinata di 75°, due piedi 0,5M)',(x,y)=>{const c=Math.cos(75*Math.PI/180),s=Math.sin(75*Math.PI/180),B:Pt=[x-1/Math.tan(75*Math.PI/180),y+1],T:Pt=[B[0]+2*c,B[1]-2*s];L([[T[0]-.5*s,T[1]-.5*c],T,B,[B[0]-.5*s,B[1]-.5*c]])},{note:'Come il pedale (689V1), con un piede di 0,5M anche all\'estremo alto: la pedana si aziona nei due versi. Punto = pedana sull\'asse del comando'});
be('8.5.19','692V1','Dispositivo che limita l\'accesso al comando (staffa 2M, estremi a 3M)',(x,y)=>L([[x-.5,y-1.5],[x-.5,y-1],[x-1,y-1],[x-1,y+1],[x-.5,y+1],[x-.5,y+1.5]]),{note:'Punto = sull\'asse del comando, 1M a destra della barra (inizio del collegamento). Barra verticale di 2M; alle estremità un tratto di 0,5M verso la valvola e poi 0,5M verso l\'esterno, così gli estremi distano 3M. Le due linee orizzontali lunghe della figura sono linee di riferimento della quota 3M, non fanno parte del segno'});
be('8.5.20','711V1','Tastatore (testa arrotondata, altezza 1M)',(x,y)=>{L([[x,y-.5],[x-.5,y-.5],...arcPts(x-.5,y,.5,270,90,12).slice(1),[x,y+.5]])});
be('8.5.21','2005V1','Collegamento a giunto rotante (cerchio Ø 1M)',(x,y)=>CI(x,y,.5),{note:'Punto = centro, sul bordo della cornice'});
be('8.5.22','712V1','Rullo (Ø 1,5M con punto Ø 0,5M)',(x,y)=>{CI(x,y,.75);DOT(x,y,.5)},{note:'Punto = centro, sul bordo della cornice'});
be('8.5.23','2002V1','Molla (2,5M x 2M)',(x,y)=>{const p:Pt[]=[[x-2.5,y]];for(let i=1;i<7;i++)p.push([x-2.5+2.5*(2*i-1)/12,y+(i%2?-1:1)]);p.push([x,y]);L(p)},{note:'Punto = estremo destro, sull\'asse del comando. Altezza totale 2M; tre punte in alto e tre in basso con la stessa pendenza, il primo e l\'ultimo tratto partono dall\'asse'});
be('8.5.24','F042V1','Molla con meccanismo di comando (linea 2,5M + molla 1,5M)',(x,y)=>{L([[x-4,y],[x-1.5,y]]);const p=[[x-1.5,y]];for(let i=1;i<6;i++)p.push([x-1.5+1.5*i/6,y+(i%2?-.5:.5)]);p.push([x,y]);L(p)},{note:'Punto = bordo della cornice, asse del comando. Molla alta 1M'});
be('8.5.25','2177V1','Comando diretto da aree contrapposte di diversa grandezza (rettangoli 1M x 3M e 1M x 1,5M)',(x,y)=>{RC(x-1,y-3,1,3);RC(x+8,y-1.5,1,1.5)},{note:'Punto = angolo basso sinistro della valvola. Le due aree sono rettangoli chiusi fuori dalla valvola, appoggiati ai suoi lati e allineati al bordo basso: quella grande a sinistra, quella piccola a destra. Distanza tra le aree 8M (valvola a 2 caselle da 4M); per altre larghezze sposta l\'area piccola. I due rettangoli sono forme separate: si spostano uno per uno per adattarli alla larghezza della valvola',free:true});
be('8.5.26','211V1','Regolabilità a gradini (gradino 1,5M, alzate 0,5M)',(x,y)=>L([[x-.75,y+1.5],[x-.75,y+1],[x+.75,y+1],[x+.75,y+.5]]),{note:'Punto = centro del cerchio F002V1 (Ø 4M), sotto la lettera M'});
be('8.5.26','F019V2','Lettera M per motore dentro il cerchio Ø 4M (1,5M)',(x,y)=>L([[x-.75,y],[x-.75,y-1.5],[x,y-.75],[x+.75,y-1.5],[x+.75,y]]),{note:'Punto = centro del cerchio F002V1 (Ø 4M)'});
be('8.5.27','F043V1','Pilotaggio idraulico diretto (triangolo pieno, punta a 2M)',(x,y)=>{const t=x-2-Math.sqrt(3);tri(t,y,2,0,{fill:'solid'});L([[t-1.5,y],[t,y]],{dash:DSH});L([[x-2,y],[x,y]],{dash:DSH})},{note:'Punto = bordo della cornice; la punta del triangolo è a 2M'});
be('8.5.28','F044V1','Pilotaggio pneumatico diretto (triangolo vuoto, punta a 2M)',(x,y)=>{const t=x-2-Math.sqrt(3);tri(t,y,2,0);L([[t-1.5,y],[t,y]]);L([[x-2,y],[x,y]])},{note:'Punto = bordo della cornice; la punta del triangolo è a 2M'});
be('8.5.29','212V1','Avvolgimento verso l\'elemento (diagonale 1M x 2M)',(x,y)=>L([[x,y+2],[x+1,y]]),{note:'Dentro la cornice 101V2 (3M x 2M); punto = angolo alto sinistro'});
be('8.5.30','212V2','Avvolgimento lontano dall\'elemento (diagonale 1M x 2M)',(x,y)=>L([[x,y],[x+1,y+2]]),{note:'Dentro la cornice 101V2'});
be('8.5.31','212V4','Due avvolgimenti opposti',(x,y)=>{L([[x-1.25,y+2],[x-.25,y]]);L([[x+1.25,y+2],[x+.25,y]])},{note:'Distanza in alto 0,5M, in basso 2,5M'});
// 8.6 regolazione (frecce inclinate)
be('8.6.1','201V1','Regolabilità, es. limitazione corsa (1M x 3M)',(x,y)=>arrow([x,y+3],[x+1,y]));
be('8.6.2','203V1','Preregolazione, es. limitazione corsa (1M x 3M, barra 1,5M)',(x,y)=>{L([[x,y+3],[x+1,y]]);perpBar(x,y+3,x+1,y,1.5)});
be('8.6.3','201V2','Regolabilità di molla o elettromagnete proporzionale (1M x 4,5M)',(x,y)=>arrow([x,y+4.5],[x+1,y]));
be('8.6.4','201V3','Regolabilità di un orifizio (3M x 5M)',(x,y)=>arrow([x,y+5],[x+3,y]));
be('8.6.5','203V2','Preregolazione di un orifizio (3M x 5M, barra 1,5M)',(x,y)=>{L([[x,y+5],[x+3,y]]);perpBar(x,y+5,x+3,y,1.5)});
be('8.6.6','201V4','Regolabilità di una strozzatura (3,5M x 1,5M)',(x,y)=>arrow([x,y+1.5],[x+3.5,y]));
be('8.6.7','201V7','Regolabilità dell\'ammortizzo di fine corsa (2M x 7,5M)',(x,y)=>arrow([x,y+7.5],[x+2,y]));
be('8.6.8','201V5','Regolabilità pompa/motore (45°, 9M)',(x,y)=>arrow([x,y+9],[x+9,y]));
// 8.7 altri elementi
be('8.7.1','753V1','Convertitore di segnale (quadrato 3M, diagonale)',(x,y)=>{RC(x,y,3,3);L([[x,y],[x+3,y+3]])});
be('8.7.2','753V2','Convertitore di segnale (quadrato 4M, diagonale)',(x,y)=>{RC(x,y,4,4);L([[x,y],[x+4,y+4]])});
be('8.7.3','F045V1','Segnale di ingresso (*) e di uscita (**)',(x,y)=>{RC(x,y,3,3);L([[x,y],[x+3,y+3]]);TX(x+.25,y+2.75,'*');TX(x+1.4,y+1.2,'**')},{note:'* = segnale di ingresso (in basso a sinistra), ** = segnale di uscita (in alto a destra)'});
be('8.7.4','F046V1','Segnale di ingresso (lettera)',(x,y)=>TX(x,y,'P'),{note:'Lettere: F portata, G posizione o lunghezza, L livello, P pressione o vuoto, S velocità o frequenza, T temperatura, W peso o forza'});
be('8.7.5','F047V1','Elemento piezoelettrico (esagono 2M x 1M)',(x,y)=>PG([[x+.5,y],[x+1.5,y],[x+2,y+.5],[x+1.5,y+1],[x+.5,y+1],[x,y+.5]]));
be('8.7.6','435V1','Simbolo di linea elettrica (zig-zag)',(x,y)=>L([[x-.5,y+1],[x+.5,y-1],[x+1.5,y-1]]),{note:'Punto = centro del tratto inclinato'});
be('8.7.7','F048V1','Segnale di uscita, commutazione elettrica',(x,y)=>{L([[x,y],[x+.35,y],[x+1.25,y-.35]]);L([[x+1.1,y],[x+1.45,y]])},{note:'Approssimato: contatto nell\'angolo alto destro della cornice 3M. Punto = inizio del tratto sinistro (1,75M dal bordo destro). Contatto fisso di 0,35M senza gambo: i tratti verticali in figura sono linee di quota'});
be('8.7.8','234V1','Segnale di uscita, elettrico analogico (∩ 1M)',(x,y)=>L([[x-.5,y+1],[x-.5,y+.5],...arcPts(x,y+.5,.5,180,360,12).slice(1,-1),[x+.5,y+.5],[x+.5,y+1]]),{note:'Punto = sommità dell\'arco'});
be('8.7.9','235V1','Segnale di uscita, elettrico digitale (# 1M)',(x,y)=>{L([[x+.33,y],[x+.33,y+1]]);L([[x+.67,y],[x+.67,y+1]]);L([[x,y+.33],[x+1,y+.33]]);L([[x,y+.67],[x+1,y+.67]])});
be('8.7.10','F049V1','Contatto elettrico, in apertura (NC)',(x,y)=>{L([[x,y],[x+.5,y],[x+1.75,y-.5]]);L([[x+1.35,y-.75],[x+1.35,y],[x+1.85,y]])},{note:'Punto = inizio del tratto sinistro. Lama 1,75M che sale di 0,5M e attraversa il dente di 0,75M del contatto fisso (barra 0,5M sulla linea del tratto). I tratti verticali sotto la barra sono linee di quota'});
be('8.7.11','F050V1','Contatto elettrico, in chiusura (NO)',(x,y)=>{L([[x,y],[x+.5,y],[x+1.75,y-.5]]);L([[x+1.35,y],[x+1.85,y]])},{note:'Punto = inizio del tratto sinistro. Lama 1,75M sollevata di 0,5M sopra il contatto fisso (barra 0,5M, punta della lama 0,4M dentro la barra). I tratti verticali sono linee di quota'});
be('8.7.12','F051V1','Contatto elettrico, in scambio',(x,y)=>{L([[x,y],[x+.5,y],[x+1.75,y-.5]]);L([[x+1.35,y-.75],[x+1.35,y],[x+1.85,y]]);L([[x+1.35,y-1],[x+1.85,y-1]])},{note:'Punto = inizio del tratto sinistro. Contatto basso come 8.7.10 (dente 0,75M e barra 0,5M), contatto alto: barra 0,5M a 1M, 0,25M sopra il dente. I tratti verticali sono linee di quota'});
be('8.7.13','F052V1','Elettronica integrata (triangolo 1,5M a tratti)',(x,y)=>{const P:Pt[]=[[x,y],[x+1.5,y-.75],[x+1.5,y+.75]];for(let i=0;i<3;i++){const a=P[i]!,b=P[(i+1)%3]!,n=Math.hypot(b[0]-a[0],b[1]-a[1]),t=(n-.4)/2/n;L([a,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]]);L([[b[0]-(b[0]-a[0])*t,b[1]-(b[1]-a[1])*t],b])}},{note:'Punto = vertice sinistro. Ogni lato ha un\'interruzione di 0,4M al centro'});
be('8.7.14','1103V1','Indicazione del livello del fluido (linea 4M)',(x,y)=>L([[x,y],[x+4,y]]));
be('8.7.15','F053V1','Segno di sommatore (Σ 1,5M x 2M)',(x,y)=>L([[x+1.5,y],[x,y],[x+.75,y+1],[x,y+2],[x+1.5,y+2]]));
be('8.7.16','F054V1','Indicazione di flusso (due archi R 1,5M)',(x,y)=>{L(arcPts(x,y-1.5,1.5,19.47,160.53,16));L(arcPts(x,y+2.5,1.5,199.47,340.53,16))},{note:'Punto = punto basso dell\'arco superiore; l\'arco inferiore è 1M più in basso'});
be('8.7.17','F055V1','Indicazione di temperatura (termometro 3M)',(x,y)=>{L([[x,y],[x,y+2.75]]);DOT(x,y+2.75,.5)},{note:'Punto = estremo alto. Bulbo Ø 0,5M, altezza totale 3M'});
be('8.7.18','F056V1','Indicatore ottico (cerchio Ø 1,5M con croce)',(x,y)=>{CI(x,y,.75);const k=.75*Math.SQRT1_2;L([[x-k,y-k],[x+k,y+k]]);L([[x-k,y+k],[x+k,y-k]])});
be('8.7.19','F057V1','Elemento per indicazione acustica (altoparlante)',(x,y)=>{RC(x,y,.5,2);L([[x+.5,y+.5],[x+1.5,y]]);L([[x+.5,y+1.5],[x+1.5,y+2]]);L([[x+1.5,y],[x+1.5,y+2]])});
be('8.7.20','F058V1','Elemento per interruttore a galleggiante (lente 1,8M, gambo 0,6M)',(x,y)=>{const w=.9,t=y+.6,s1=.35,s2=.25,R1=(w*w+s1*s1)/(2*s1),R2=(w*w+s2*s2)/(2*s2),a1=Math.asin(w/R1)*180/Math.PI,a2=Math.asin(w/R2)*180/Math.PI,yt=t+s1;L([[x,y],[x,t]]);L(arcPts(x,t+R1,R1,270-a1,270+a1,12));L(arcPts(x,yt+s2-R2,R2,90-a2,90+a2,12))},{note:'Punto = estremo alto del gambo. Arco alto 0,35M (quotato), arco basso circa 0,25M (letto dalla figura)'});
be('8.7.21','F059V1','Elemento per unità temporizzata (orologio Ø 1,5M)',(x,y)=>{CI(x,y,.75);L([[x,y-.75],[x,y],[x-.75,y]])},{note:'Punto = centro'});
be('8.7.22','F060V1','Contatore (cerchio Ø 3M)',(x,y)=>CI(x,y,1.5));
be('8.7.23','2101V1','Valvola di intercettazione (1,5M x 4M)',(x,y)=>PG([[x-.75,y-2],[x+.75,y-2],[x-.75,y+2],[x+.75,y+2]]));
be('8.7.24','F061V1','Elemento filtrante (tratteggio 5,65M)',(x,y)=>L([[x-2.828,y],[x+2.828,y]],{dash:'0.9 0.3'}),{note:'Diagonale di un quadrato di 4M'});
be('8.7.25','F062V1','Funzione di coalescenza in un filtro (punto Ø 1M)',(x,y)=>DOT(x,y,1));
be('8.7.26','F063V1','Funzione di vuoto in un filtro (due V da 0,75M e 1,5M)',(x,y)=>{const a=.75*Math.SQRT1_2,b=1.5*Math.SQRT1_2;L([[x-a,y+a],[x,y+2*a],[x+a,y+a]]);L([[x-b,y+b],[x,y+2*b],[x+b,y+b]])},{note:'Punto = vertice alto del filtro (101V15): i due V chiudono due quadrati con i lati del filtro'});
be('8.7.27','F064V1','Separatore con scarico manuale (triangolo ▽ 2M x 1M)',(x,y)=>PG([[x-1,y],[x+1,y],[x,y+1]]),{note:'Punto = centro del lato alto. Lati a 45°: il triangolo riempie l\'angolo basso del filtro (101V15)'});
be('8.7.28','F074V1','Separatore (triangolo ▽ 5M x 2,5M)',(x,y)=>PG([[x-2.5,y],[x+2.5,y],[x,y+2.5]]),{note:'Punto = centro del lato alto. Lati a 45°: il triangolo riempie l\'angolo basso del filtro (101V15)'});
be('8.7.29','F065V1','Elemento per separatore automatico (triangolo 3,5M con V)',(x,y)=>{PG([[x-1.75,y],[x+1.75,y],[x,y+1.75]]);L([[x-.75,y],[x,y+.75],[x+.75,y]])},{note:'Punto = centro del lato alto'});
be('8.7.30','F066V1','Elemento centrifugo di un filtro (arco R 4M)',(x,y)=>L(arcPts(x,y,4,48.59,131.41,16)),{note:'Punto = centro del cerchio Ø 8M'});
be('8.7.31','F067V1','Elemento di scambio termico (freccia 2,8M)',(x,y)=>arrow([x,y],[x-2.825,y]),{note:'Punto = coda della freccia'});
be('8.7.32','F068V1','Serbatoio con coperchio (6M + nM x n·2M)',(x,y)=>{L([[x,y],[x,y+4],[x+8,y+4],[x+8,y]]);L([[x,y+1],[x+8,y+1]])},{note:'Qui n=2 (8M x 4M). Coperchio 1M sotto il bordo. Punto = estremo alto della parete sinistra'});
be('8.7.33','2061V1','Ritorno al serbatoio (U 2M x 1M)',(x,y)=>L([[x,y],[x,y+1],[x+2,y+1],[x+2,y]]),{note:'Punto = estremo alto del lato sinistro'});
be('8.7.34','F069V1','Accumulatore/serbatoio (capsula 4M x 8M)',(x,y)=>{RC(x,y,4,8,{rx:2})});
be('8.7.35','F070V1','Sorgente di energia pneumatica (triangolo vuoto 2M)',(x,y)=>{tri(x-Math.sqrt(3),y,2,0);L([[x,y],[x+4,y]])},{note:'Punta in (x;y), linea di 4M'});
be('8.7.36','F071V1','Sorgente di energia idraulica (triangolo pieno 2M)',(x,y)=>{tri(x-Math.sqrt(3),y,2,0,{fill:'solid'});L([[x,y],[x+4,y]])});
be('8.7.37','2033V1','Silenziatore (4M x 2M, tre setti)',(x,y)=>{RC(x,y,4,2);L([[x+1,y],[x+1,y+1]]);L([[x+3,y],[x+3,y+1]]);L([[x+2,y+2],[x+2,y+1]])});
be('8.7.38','F072V1','Ventola (due pale)',(x,y)=>{L([[x,y],[x-.5,y-1.5],...arcPts(x,y-1.5,.5,180,360,10).slice(1),[x,y]]);L([[x,y],[x-.5,y+1.5],...arcPts(x,y+1.5,.5,180,0,10).slice(1),[x,y]])},{note:'Punto = mozzo'});
be('8.7.39','F073V1','Ventosa (stelo 3M, coppa 4M)',(x,y)=>{L([[x,y-3],[x,y],[x-2,y+2]]);L([[x,y],[x+2,y+2]]);L([[x-2,y+2],[x-1.47,y+2.53]]);L([[x+2,y+2],[x+1.47,y+2.53]])},{note:'Punto = attacco della coppa'});

// in ordine di clausola
const clk = (c: string) => c.split(".").map(Number);
ISO_ELEMENTS.sort((a, b) => {
  const p = clk(a.cl), q = clk(b.cl);
  for (let i = 0; i < 3; i++) if ((p[i] ?? 0) !== (q[i] ?? 0)) return (p[i] ?? 0) - (q[i] ?? 0);
  return 0;
});

/**
 * Le forme dell'elemento con il punto di inserimento in (x;y); id 0, da assegnare con addItems.
 * Se l'elemento ha più forme, sono un gruppo (un elemento unico) con un numero libero rispetto a `existing`,
 * salvo gli elementi con forme indipendenti (`free`).
 */
export function buildElement(e: IsoElement, x = 0, y = 0, existing: readonly Item[] = []): Item[] {
  const keep = out;
  out = [];
  try { e.f(x, y); return e.free ? out : asElement(out, existing); } finally { out = keep; }
}

/** titoli delle parti della sezione 8 */
export const ISO_SECTIONS: Record<string, string> = {
  "8.1": "Linee", "8.2": "Collegamenti e giunzioni", "8.3": "Percorso e direzione del flusso",
  "8.4": "Caselle, involucri e parti", "8.5": "Elementi di comando", "8.6": "Regolazione", "8.7": "Altri elementi",
};
