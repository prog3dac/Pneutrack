# Registro delle modifiche

Ogni versione pubblicata su https://prog3dac.github.io/Pneutrack/ ha un numero `maggiore.minore.correzione`.
La versione in uso compare accanto al nome dell'app; un clic apre queste note.

## 0.80.0 · 2027-01-02

- **Finecorsa e sensori mantenuti oltre il punto.** A una quota in mm l'elemento può restare commutato finché lo stelo non ripassa dal punto, invece di dare solo un impulso. Si sceglie nella scheda *Sensori e finecorsa* del cilindro, in uscita o in rientro, con la corsa di rilascio (1 mm se non si scrive). Vale per valvole a rullo e a tastatore, strozzatori a rullo, finecorsa elettrici e sensori induttivi, capacitivi e ottici. Il reed resta com'era.
- **Leva unidirezionale:** a una quota ha sempre la direzione d'intervento, in uscita o in rientro. Mantenuta, tiene anche a stelo fermo e si rilascia quando lo stelo inverte.
- **Sul disegno** la sigla del finecorsa mantenuto finisce con `>` (uscita) o `<` (rientro), per esempio `C1@60>`; sul righello della corsa si vede il tratto.
- **Avvisi nuovi:** leva senza direzione, finecorsa mantenuto che non può rilasciarsi, strozzatore a rullo che a una quota intermedia frena solo per 4 mm.
- Gli schemi salvati non cambiano: senza la nuova scelta vale l'impulso. Una versione precedente dell'app ignora la scelta e simula l'impulso.

## 0.79.0 · 2026-12-26

- **Convertitori nella scheda del cilindro.** *Sensori e finecorsa* elenca anche i convertitori di posizione, velocità e forza che leggono quel cilindro: si collegano, si scollegano e se ne cambia la soglia o la scala senza aprirli.
- **Avviso** se un convertitore di posizione non copre la corsa: soglia oltre la corsa, o fondo scala più corto.
- La soglia di posizione si vede sul righello della corsa e sul grafico del profilo di forza. Dal convertitore, *Vedi nel cilindro…* apre la scheda.

## 0.78.1 · 2026-12-26

- **Profilo di forza e sensori nei dati del cilindro.** Le due pagine non sono più nel configuratore: il doppio clic su un cilindro apre i suoi dati con le schede *Dati*, *Profilo di forza* e *Sensori e finecorsa*. Ogni cilindro ha il suo profilo e i suoi elementi collegati. Nel configuratore resta solo la variante.
- **Collegare un finecorsa o un sensore:** scelto il cilindro nei dati dell'elemento, la finestra passa alla scheda del cilindro; *Torna a* riporta all'elemento.
- Le modifiche si vedono subito sul foglio, come per gli altri dati: *OK* le tiene, *Annulla* le scarta tutte. Gli schemi salvati non cambiano.
- **Corretto:** nella finestra dei dati un valore scritto subito dopo un'altra modifica poteva sparire prima di essere confermato.

## 0.78.0 · 2026-12-26

- **Pagina «Profilo di forza» nella finestra del cilindro.** La forza lungo la corsa si vede in un grafico: i punti si trascinano o si scrivono in tabella. La linea verde è la spinta del cilindro alla pressione scelta; se non basta, la pagina dice dove si ferma lo stelo. Si vedono anche le quote di sensori e finecorsa.
- **Verso della forza**, dato nuovo: nei due versi (peso, molla), solo in uscita (pressare, tagliare) o solo in rientro (tirare). Con un verso solo la forza frena lo stelo ma non lo spinge indietro.
- **Corsa accorciata:** se un punto del profilo resta fuori, *Adatta alla corsa* lo corregge.
- La tabella dei punti non è più nei dati del componente: al suo posto c'è il pulsante *Profilo di forza…*. Gli schemi già salvati si aprono e si comportano come prima.

## 0.77.0 · 2026-12-26

- **Tutti i simboli pneumatici in misura ISO 1219**, anche negli schemi già salvati. Prima compressore, filtri, riduttori, cilindri, valvole AND e OR, strozzatori e altri erano più piccoli della norma o con altre proporzioni.
- **Schemi già salvati:** i collegamenti restano e la simulazione non cambia. Gli attacchi però si spostano: se un simbolo copre una linea o un componente vicino, va spostato a mano.
- **Attacchi che cambiano lato:** riduttore pilotato (12), limitatrice (3), moltiplicatore di pressione (2), non ritorno pilotata (21), scarico rapido (3), rubinetto a tre vie (2), bloccaggio dello stelo (L), motore (1).
- **Voce *Grafica* tolta dai dati dei componenti:** il simbolo è uno solo. Nello scarico rapido resta la scelta tra attacco 3 e silenziatore incorporato, alla voce *Scarico*.
- **Descrizioni dei simboli:** corretti i riferimenti alle figure della norma.

## 0.76.0 · 2026-12-26

- **Via i simboli ricavati da Festo e Rexroth.** Gruppo FRL, silenziatore, scarico, scarico con strozzatore e silenziatore con strozzatore usano i disegni dell'editor dei simboli, in misura ISO 1219.
- **Vale anche per gli schemi già salvati.** I collegamenti restano. Il gruppo FRL è largo circa il doppio e i suoi attacchi si spostano: se copre un componente vicino, va spostato a mano. Silenziatori e scarichi tengono l'attacco dov'era.

## 0.75.1 · 2026-12-26

- **Schemi grandi più fluidi in simulazione:** il disegno di ogni fotogramma costa circa la metà. Con 10 cilindri l'animazione resta a 60 immagini al secondo.
- **Avvio più leggero:** il manuale e le novità si caricano solo quando si aprono (anche senza rete, con l'app installata). Il file principale passa da 672 a 393 kB.

## 0.75.0 · 2026-12-26

- **I risultati degli schemi già salvati cambiano un po':** i file si aprono uguali, ma tempi e consumo sono più vicini a quelli reali. Negli esempi il consumo sale del 7-19 % e i cicli automatici durano il 19-31 % in più.
- **Consumo d'aria corretto.** L'aria nelle camere resta a temperatura ambiente (modello isotermo): il consumo è quello dell'aria che le riempie davvero. Prima era tra il 6 e il 20 % troppo basso, a parità di volumi.
- **Tempo di commutazione delle valvole**, dato nuovo: 10 ms con comandi elettrici o pneumatici, zero con soli comandi manuali o meccanici. Un impulso più corto non fa commutare la valvola. Una valvola che si pilota da sola non scatta più migliaia di volte al secondo.
- **Volume morto delle camere**, dato nuovo dei cilindri: se è vuoto cresce con l'area del pistone. Prima era 5 cm³ per tutti, troppo per un Ø10 e poco per un Ø160.
- **Novità:** il grassetto si vede come tale; prima comparivano gli asterischi.

## 0.74.0 · 2026-12-26

- **Pressioni e portate giuste anche con componenti di grande portata.** Con un filtro da 4100 Nl/min e la linea chiusa l'app mostrava 7,63 bar invece di 8 e un consumo a riposo di 2943 Nl/min che non c'era. Ora mostra 8 bar e zero. Un riduttore tarato a 6 bar a riposo segna 6,00.
- **Simulazione circa 10 volte più veloce:** anche gli schemi con 20 cilindri girano senza rallentare.
- **Lo stelo fermo resta fermo:** se la forza non supera l'attrito non scivola più lentamente.
- I tempi di corsa e il consumo degli schemi che già funzionavano bene restano gli stessi (differenze sotto lo 0,5 %).

## 0.73.0 · 2026-12-26

- **Lo stesso progetto in due schede non perde più modifiche.** Una scheda senza modifiche in corso si aggiorna da sola quando l'altra salva. Se il progetto è cambiato in entrambe, Pneutrack chiede se salvare una copia, aprire l'altra versione o sovrascriverla. Vale anche per la cartella di lavoro usata da due computer.
- Se il salvataggio non riesce (per esempio memoria piena), aprire un altro progetto non fa più perdere quello aperto.
- Pneutrack chiede al browser di non cancellare i progetti quando manca spazio.

## 0.72.1 · 2026-12-26

- **Simboli dei temporizzatori corretti (IEC 60617):** la croce è il ritardo all'eccitazione, la casella piena il ritardo alla diseccitazione. Prima erano scambiati. La simulazione era giusta e non cambia; gli schemi salvati mostrano il simbolo corretto quando si aprono. Le stampe e i PDF già fatti con un temporizzatore vanno rifatti.
- **File importati controllati prima di aprirli:** un file rovinato o salvato con una versione più nuova dà un messaggio e lascia aperto lo schema di prima.
- **Scritte accanto ai simboli elettrici** (tensione, colore della lampada, relè, finecorsa) non finiscono più sopra il disegno.
- **Esempi riordinati:** linee e sigle non si sovrappongono. Nel ciclo automatico il regolatore RF1 si chiama «Velocità di rientro», la corsa che regola davvero.
- **Consumo d'aria** contato anche quando l'alimentazione parte da 0 bar e si alza durante la simulazione.
- Editor dei simboli: un file con un tratteggio non valido non può più inserire codice nella pagina.
- Testi secondari più scuri, e descrizioni di attuatore rotante, misuratore di portata e pistone magnetico uguali ai disegni.

## 0.72.0 · 2026-12-25

- **Configuratore di misura, segnalazione e convertitori** (*Configura strumento…* nei dati del componente o con il tasto destro), con i simboli del file `TRATTAMENTO ARIA`: convertitori, pressostato regolabile, manometri, portata, termometro e indicatori, con una prova del segnale.
- **Convertitore di segnale**, componente nuovo: legge pressione, portata, temperatura, posizione, velocità, forza o livello e dà un'uscita a scambio, analogica o digitale, con o senza elettronica integrata. In simulazione mostra valore e segnale; l'uscita a scambio aziona i contatti come un pressostato. Posizione, velocità e forza si leggono da un cilindro.
- **Manometro differenziale** con la soglia di intasamento, **indicatore digitale** in bar, MPa o kPa, **indicatore di portata** con un attacco (solo disegno).
- Nella palette il convertitore di pressione prende il posto del pressostato elettronico e del sensore di pressione. Quelli degli schemi salvati restano come sono; il configuratore li apre come convertitori con gli stessi dati.

## 0.71.0 · 2026-12-25

- **Configuratore del trattamento aria** (*Configura trattamento aria…* nei dati del componente o con il tasto destro): filtri, separatori, essiccatore, raffreddatore e riscaldatore, lubrificatore e gruppi FRL in una finestra sola. Si scelgono tipo, scarico della condensa e, nei gruppi, valvola d'ingresso, manometro e lubrificatore; il simbolo è composto con i disegni del file `TRATTAMENTO ARIA` aggiornato.
- **Varianti nuove:** filtro senza scarico, disoleatore, assorbente a carboni attivi, a coalescenza e separatore con scarico automatico, filtro riduttore con scarico automatico, raffreddatore e riscaldatore.
- **Portata nominale con la sua prova:** il dato *Caduta di pressione della prova di Qn* dice con quanti bar il catalogo l'ha misurata (1 bar se è vuoto). Nei filtri fini è spesso 0,07 bar: senza, la conduttanza risultava circa 3,6 volte troppo piccola.
- **Intasamento** della cartuccia (riduce la conduttanza) e **aria di rigenerazione** dell'essiccatore (esce sempre in atmosfera e si conta tra gli scarichi). Vuoti valgono zero.
- **Dati di catalogo nuovi** per la distinta: attacchi, grado di filtrazione, olio residuo, condensa separata, punto di rugiada, temperature, portata minima e olio del lubrificatore. Nella finestra ci sono portate d'esempio Festo MS6N e una prova della caduta di pressione.
- Gli schemi salvati si aprono uguali, con gli stessi attacchi e la stessa simulazione. Il filtro con scarico manuale e quello a coalescenza che usavano già il simbolo del file prendono il disegno ritoccato.

## 0.70.2 · 2026-12-24

- **Linee dello schema spesse 0,1M** come vuole la ISO 1219-1 (8.1.1): simboli, collegamenti e fili elettrici. Prima erano 0,16M (0,12M i fili). Nella stampa e nel PDF anche le linee in pressione sono 0,1M. Restano più spesse le linee con un tubo, che seguono il diametro, e a schermo quelle in pressione.
- **Triangoli, punte di freccia e magneti pieni con la misura esterna della norma:** lo spessore del contorno non si somma più. La punta di freccia è alta 1M (8.3.10), i triangoli hanno il lato di 1M o 2M (8.3.11, 8.3.12).
- **Segno base 8.3.7 (F032V1):** il punto di giunzione è Ø 0,5M come chiede la 8.2.2 (prima 0,35M), anche nelle valvole del configuratore.
- Comando manuale ausiliario, secondo comando delle valvole e leva dei rubinetti si azionano in simulazione con un clic in tutta la loro area, non solo sulle linee.
- Gli schemi e i simboli salvati si aprono come prima: cambia solo lo spessore del disegno.

## 0.70.1 · 2026-12-24

- **Punti di giunzione con il diametro della ISO 1219-1:** 0,75M tra le linee (8.2.1) e 0,5M dentro un simbolo (8.2.2). Prima lo spessore del contorno si sommava al diametro e i punti apparivano più grandi. Vale per tutti i cerchi pieni, nell'editor dei simboli, nell'archivio dei segni base, nelle anteprime, nello schema e nelle esportazioni.
- Il punto di connessione tra le linee dello schema passa da 0,8M a 0,75M.
- Gli schemi e i simboli salvati si aprono come prima: cambia solo il disegno dei punti, non i dati né i collegamenti.

## 0.70.0 · 2026-12-22

- **Simboli del file `TRATTAMENTO ARIA` per i componenti senza configuratore:** filtri, lubrificatore, essiccatore, serbatoio, riduttori, gruppo FRL, non ritorno, OR, AND, scarico rapido, regolatori di flusso, limitatrice, silenziatore, strumenti, indicatori, pressostato e innesti staccati. I disegni sono quelli del file, solo spostati; il filtro riduttore ha in più la cornice continua (ISO 1219-1 X12150).
- **Gli schemi salvati si aprono uguali:** un componente già disegnato tiene il suo simbolo; quello nuovo si sceglie nei dati, alla voce *Grafica*. Gli attacchi si spostano: poi vanno controllate le linee. Manometri, termometro, non ritorno senza molla e strozzatore hanno gli attacchi dov'erano e prendono subito il disegno nuovo.
- **Scarico della sovrapressione** per riduttore di pressione, filtro riduttore e riduttore pilotato: se la pressione a valle supera la taratura, l'eccesso esce in atmosfera. I componenti nuovi ce l'hanno; quelli già salvati restano senza, finché non lo si sceglie nei dati.
- **Gruppo FRL con valvola d'ingresso:** una 3/2 manuale con arresto prima del filtro. In simulazione parte aperta; un clic la chiude e scarica l'impianto. Il gruppo senza valvola resta.
- **Scarico rapido con silenziatore incorporato** nel simbolo nuovo: scarica in atmosfera e non ha la porta 3.
- Le varianti che il file non disegna (per esempio filtro a carboni attivi, riduttore con manometro, innesti innestati) tengono il simbolo di prima.

## 0.69.0 · 2026-12-22

- **Configuratore dei cilindri come quello delle valvole, con la grafica del file `CILINDRI`.** Lato posteriore, famiglia e funzionamento al centro, lato anteriore, anteprima che segue ogni scelta. Ora configura anche **pinze, attuatori rotanti e motori**.
- **Alesaggio, corsa, carico e tutte le altre misure stanno nei dati del componente**, compreso il profilo di forza. Tipo, molla, ammortizzi e pistone magnetico si scelgono nel configuratore.
- **Ammortizzo non regolabile** per ogni fine corsa: in simulazione frena come una vite aperta al 30 %, senza regolazione.
- **Corsa regolabile** dal fondello per i cilindri a doppio effetto: la riduzione accorcia la corsa di lavoro e aumenta il volume morto della camera A.
- **Pinza con presa dall'interno:** afferra aprendo le griffe.
- **Gli schemi salvati si aprono uguali:** un cilindro già disegnato prende il simbolo nuovo solo riaprendo il configuratore, dove si può anche tenere quello di prima. Con il simbolo nuovo gli attacchi si spostano: la finestra avvisa di controllare i tubi.
- Correzione: la forza teorica in uscita del cilindro a doppio stelo toglie l'area del secondo stelo (la simulazione lo faceva già).

## 0.68.0 · 2026-12-22

- **Configuratore delle valvole come FluidSIM, con la grafica del file `VALVOLE`.** Comandi ai lati (ritorno a molla, pilotato, molla pneumatica con alimentazione esterna, mantenimento in posizione, menu a icone manuale, meccanico, pneumatico/elettrico), corpo al centro con le caselle a icone, sotto segnale dominante, portata, comando manuale ausiliario e anteprima che segue ogni scelta.
- **Dati del componente più corti per le valvole:** solo il riassunto, il pulsante *Configura valvola…* e i dati che il configuratore non ha (sigla, codice, finecorsa dei rulli, pressioni e conduttanza). Funzione, comandi, descrizione e portata si cambiano nel configuratore.
- **Posizione iniziale per ogni valvola**, come in FluidSIM: una monostabile che parte azionata torna a riposo se nessun comando la tiene; con la leva con arresto parte già spostata.
- **Valvole a una posizione** (funzione `n/1`): passaggi fissi, senza comandi.
- **Mantenimento in posizione:** il meccanismo con le tacche dal lato opposto alla leva; funziona come la leva con arresto.
- Solo grafica: stadio pilota davanti a un comando non elettrico, molla meccanica sopra un altro comando, protezione del comando manuale.
- **Simbolo della valvola nello schema e nella palette con la grafica del file `VALVOLE`** (file del 22/12): comandi, molle, mantenimento, stadio pilota, protezione e segnale dominante (riquadro al posto della «D»). Una leva uguale sui due lati si disegna una volta sola.
- **Bocche come nel file:** con 3 vie la 2 sopra la 1, con 5 vie la 4 sopra la 5 e la 2 sopra la 3 (2 e 4 vie come prima). Con l'alimentazione esterna la porta 12 o 14 va sotto la linea tratteggiata del disegno, 3M dalla valvola. Negli schemi già salvati le linee restano collegate e seguono la porta, al più con un gradino.
- Gli schemi salvati si aprono con le stesse linee e gli stessi dati.

## 0.67.1 · 2026-12-18

- **Editor dei simboli: Controlli verifica il lato delle porte.** Avvisa se una porta esce dentro una forma chiusa, lungo un tratto del simbolo (la linea dello schema ci correrebbe sopra) o di traverso rispetto alla linea che finisce sulla porta. Il lato giusto prosegue il tratto verso l'esterno.
- Così si vede anche una porta girata male da due *Ruota 45°*: il disegno gira di 90° ma la porta, che ha solo quattro lati, scatta di 180°. Per i componenti con porte conviene *Ruota 90°*.
- Sono avvisi: simboli, componenti e schemi già salvati si aprono e si salvano come prima.

## 0.67.0 · 2026-12-16

- **Editor dei simboli: simboli e componenti separati.** Al posto di «Salva nell'archivio» ci sono due pulsanti. **Salva come simbolo** tiene un disegno da riusare nell'editor, anche senza porte; non va nella palette. **Salva come componente** chiede almeno una porta e porte complete (numero, tipo, lato) sui nodi di 1M; solo i componenti sono nella palette dello schema, ora *I miei componenti*. **Controlli** dice se il disegno si può già salvare come componente.
- **Un file per elemento nella cartella di lavoro:** `Simboli/<nome>.sbltrack` e `Librerie/<nome>.cmptrack` al posto di `Librerie/simboli.json`. Un file messo o cancellato a mano entra o esce dall'app; un elemento tolto nell'app sposta il file in `Eliminati`. Senza cartella restano nel browser.
- **Archivio con due elenchi**, Componenti e Simboli: si aprono nell'editor o si **inseriscono come pezzo** del disegno aperto (un'unione, con le porte rinumerate se servono).
- *Salva JSON* diventa *Esporta file…* (`.sbltrack`); *Apri…* e *Importa…* leggono anche i vecchi `.json` e archivi: i disegni con le porte complete diventano componenti, gli altri simboli. I simboli già nel browser senza porte complete passano da soli tra i simboli. Gli schemi salvati si aprono uguali.

## 0.66.0 · 2026-12-16

- **Salva con nome** al posto di *Salva copia* (`Ctrl+Maiusc+S`): una finestra chiede il nome del nuovo progetto, proponendo «… (copia)». Da lì si lavora sul nuovo progetto; quello di prima resta com'era all'ultimo salvataggio. Con la cartella di lavoro il file è `Schemi/<nome>.pneutrack`.
- **Salvare uno schema nuovo chiede il nome**, proposto da quello dello schema. Un progetto già salvato si salva come prima, anche in automatico.
- Il nome del progetto aperto non si può riusare (basta *Salva*); quello di un altro progetto sì, con l'avviso che non viene sostituito.
- **Salvataggi nella cartella di lavoro.** Con la cartella scelta, le esportazioni (PDF, SVG, DXF, `.pneutrack`, distinta) aprono la finestra «Salva» del sistema già in `Esportazioni`; nell'editor dei simboli *Salva JSON*, *Esporta SVG* ed *Esporta archivio…* partono da `Simboli`. Senza cartella si scaricano come prima.
- **Correzione: i file in `Librerie` cancellati a mano non si ricreano più.** Cancellare `simboli.json`, `blocchi.json` o `valvole.json` (o la cartella `Librerie`) svuota quella libreria anche nell'app; il file torna solo quando si salva un nuovo elemento. Le librerie vuote non creano file.

## 0.65.0 · 2026-12-16

- **Simboli, blocchi e valvole nella cartella di lavoro.** L'archivio dell'editor dei simboli, la libreria dei blocchi e «Le mie valvole» stanno anche in `Librerie/simboli.json`, `blocchi.json` e `valvole.json`. L'editor dei simboli usa la stessa cartella dell'editor degli schemi.
- Si allineano da sole, anche tra due computer sulla stessa cartella: una modifica o un'eliminazione fatta da una parte sola passa all'altra; cambiato da tutte e due, vince il browser. Le modifiche fatte senza cartella non si perdono.
- Le librerie già salvate nel browser vengono copiate nella cartella e restano anche nel browser.

## 0.64.0 · 2026-12-16

- **Cartella di lavoro** (Chrome ed Edge su computer, app installata o pagina): *File* → «Scegli cartella di lavoro…» o il pulsante in *Progetti*. Ogni progetto diventa un file `Schemi/<nome>.pneutrack` nella cartella; rinominare rinomina il file, eliminare lo sposta in `Schemi/Eliminati`.
- Alla scelta della cartella i progetti del browser vengono copiati e verificati; restano anche nel browser. Se all'avvio il browser chiede di nuovo il permesso compare *Riconnetti*; intanto, o se la cartella non risponde, si salva nel browser e lo stato lo dice.
- **Estensione `.pneutrack`** per i file di Pneutrack: *Esporta* scrive `.pneutrack` e l'app installata apre con doppio clic solo questi (non più tutti i `.json`). *Importa* apre anche i vecchi `.pneu.json` e `.json`.
- Gli schemi e i progetti salvati prima si aprono uguali. Simboli, blocchi e valvole restano per ora nel browser.

## 0.63.0 · 2026-12-15

- **Editor dei simboli: Unisci e Dividi.** Si selezionano due o più parti (elementi ISO, forme disegnate, altre unioni) e *Unisci* (`Ctrl+G`, nella barra in alto o in *Proprietà*) ne fa un'unione che si seleziona, sposta, ruota, specchia, copia ed elimina tutta insieme. *Dividi* (`Ctrl+Maiusc+G`) la riporta com'era: gli elementi ISO restano interi e le unioni annidate tornano quelle di prima.
- Le forme non si spostano e non cambiano (quote in M, movimento delle parti mobili). Le porte restano fuori dalle unioni, sui nodi di 1M. Copia, incolla, duplica e *Ctrl+Z* tengono le unioni.
- Simboli e schemi salvati si aprono uguali; nello schema e in simulazione i simboli non cambiano.

## 0.62.0 · 2026-12-15

- **Editor degli schemi: barra dei comandi con icone**, come nell'editor dei simboli. Sotto l'intestazione: Annulla e Ripeti, Taglia, Copia, Incolla, Duplica, Elimina, Seleziona tutto, Dati del componente, Ruota, Specchia ↔ e ↕, Su griglia e gli otto allineamenti (bordi, centri, distribuisci). Il suggerimento dice il tasto; i pulsanti che non servono sono spenti. In Simula la barra non c'è.
- Il menu *Modifica* e le frecce ↶ ↷ dell'intestazione non ci sono più: gli stessi comandi sono nella barra.
- La barra sopra la selezione e i pulsanti dello zoom usano le stesse icone al posto dei caratteri.
- Gli schemi salvati si aprono uguali.

## 0.61.0 · 2026-12-15

- **Editor dei simboli: barra dei comandi in alto.** Sotto l'intestazione ci sono i comandi più usati, con icona e nome: Annulla e Ripeti, Taglia, Copia e Incolla, Duplica ed Elimina, Seleziona tutto, Ruota 90° e 45°, Specchia ↔ e ↕, Su griglia, Riduci, Ingrandisci e Adatta, e il Passo griglia. Il suggerimento dice il tasto; i pulsanti che non servono (per esempio Ruota senza selezione) sono spenti.
- **Nuovi tasti nell'editor dei simboli:** `Ctrl+A` seleziona tutto, `+` e `−` fanno zoom attorno al centro del foglio, `0` inquadra tutto il disegno.
- Annulla, Ripeti e Adatta non sono più tra i pulsanti dell'intestazione: sono nella barra. I simboli salvati si aprono uguali.
- **Editor dei simboli: strumenti a sinistra come pulsanti piccoli con icona** (selezione, mano, linea, rettangolo, cerchio, arco, triangolo, freccia, testo, porta): il nome e il tasto sono nel suggerimento, la lettera del tasto è nell'angolo. Il foglio di disegno guadagna spazio.

## 0.60.0 · 2026-12-15

- **Editor dei simboli: copia e incolla da un simbolo a un altro.** Seleziona delle forme, *Ctrl+C* (o *Copia* in *Proprietà*), apri un altro simbolo dall'archivio, da file o con *Nuovo*, e *Ctrl+V* (o *Incolla*). *Ctrl+X* taglia. Gli appunti restano nel browser anche cambiando simbolo, ricaricando la pagina o in un'altra scheda, e passano dagli appunti del sistema.
- Le forme incollate vanno nello stesso punto dell'originale, con le stesse quote in M; se lì c'è già la stessa copia si spostano di 1M (le porte restano sui nodi). Gli elementi ISO restano elementi unici; una porta con un numero già presente prende il primo numero libero.
- Simboli salvati e archivio non cambiano.

## 0.59.1 · 2026-12-15

- **Simboli dell'editor nello schema: contorno aderente al disegno.** Valvole, cilindri e altri componenti con un disegno dell'editor avevano un riquadro simmetrico attorno all'origine, allargato a tutte le posizioni delle parti mobili: era molto più grande del simbolo e copriva linee e componenti vicini, che non si riuscivano a selezionare. Ora contorno, zona cliccabile, zone di comando 14/12, etichetta automatica e barra sopra la selezione seguono il disegno, come per i simboli del catalogo.
- **Stesso aspetto per la selezione.** Un componente selezionato ha sempre il contorno azzurro tratteggiato, anche se ha errori o avvisi (prima il rosso dell'errore copriva la selezione). A riposo il contorno rosso (errore) o arancione (avviso) resta; le porte in errore restano rosse anche da selezionato.
- **Niente cornice nera attorno allo schema.** Dopo un clic su un componente il browser poteva disegnare una spessa cornice nera attorno a tutti i simboli (il fuoco della tastiera sul gruppo dei componenti): ora non compare più.
- Schemi e simboli salvati si aprono uguali; le etichette spostate a mano restano dove sono.

## 0.59.0 · 2026-12-15

- **Editor dei simboli: testo su più righe.** Nella casella sul foglio *Maiusc+Invio* va a capo (*Invio* conferma come prima); in *Proprietà* il testo ha una casella su più righe. Le righe distano 1,4 volte l'altezza (ISO 3098-1, tipo B).
- **Editor dei simboli: allineamento del testo** a sinistra, al centro o a destra rispetto al suo punto, in *Proprietà*.
- **Schema: titolo del contorno di gruppo su più righe** (*Invio* va a capo nel campo *Titolo*); in basso le righe salgono dal bordo. I testi liberi, le note e i richiami andavano già a capo.
- Nei simboli personalizzati, nel PDF, nell'SVG e nel DXF ogni riga è un testo a sé. Simboli e schemi salvati prima si aprono uguali.

## 0.58.1 · 2026-12-14

- **Segni base dei contatti elettrici ricontrollati sulle figure della norma.** Erano state disegnate come parte del simbolo alcune linee di quota:
  - 8.7.7 segnale di uscita, commutazione elettrica (F048V1), 8.7.10 contatto in apertura (F049V1) e 8.7.11 contatto in chiusura (F050V1): tolto il gambo verticale di 1,25M sotto il contatto fisso.
  - 8.7.12 contatto in scambio (F051V1): il contatto basso ha il dente di 0,75M come il contatto in apertura; il contatto alto è solo la barra di 0,5M a 1M, 0,25M sopra il dente (tolti i due tratti verticali).
  - I simboli già salvati non cambiano.

## 0.58.0 · 2026-12-11

- **Editor dei simboli: allinea alla griglia.** In *Proprietà* (o con *Maiusc+G*) le forme selezionate, o senza selezione tutto il disegno, vanno sul nodo più vicino del passo griglia. Si spostano senza deformarsi: ogni elemento ISO si sposta tutto insieme, quindi le quote della norma restano. Le porte vanno sempre sui nodi di 1M. *Ctrl+Z* lo annulla.
- **Editor dei simboli: rotazione di 90° e specchiatura sulla griglia.** Il centro di rotazione è il nodo più vicino al centro della selezione, così ciò che era sui nodi resta sui nodi (la selezione si sposta al massimo di mezzo passo). La rotazione di 45° non cambia.

## 0.57.0 · 2026-12-11

- **Allinea alla griglia.** Nuovo comando che porta il centro dei simboli sul nodo più vicino della griglia di aggancio (1M): con il centro sul nodo anche tutte le porte cadono sui nodi, quindi le linee tornano dritte. Vale per i simboli selezionati o, senza selezione, per tutti i simboli del foglio. Si trova nel menu *Modifica*, nella barra sopra la selezione, nel pannello di più componenti, nel menu del tasto destro e con il tasto *G*; *Ctrl+Z* lo annulla. Le pieghe delle linee tra i simboli mossi seguono, quelle verso gli altri simboli si raddrizzano. Utile per gli schemi salvati prima o importati, che si aprono come sempre.
- **Rotazione e specchiatura sulla griglia.** Un simbolo fuori griglia, ruotato o specchiato, torna con il centro e le porte sui nodi; per un gruppo specchiato le distanze tra i simboli non cambiano.

## 0.56.1 · 2026-12-10

- **Segno base 8.5.19, dispositivo che limita l'accesso al comando (692V1):** tolte le due linee orizzontali lunghe, che nella figura della norma sono linee di riferimento della quota 3M. Resta la staffa: barra di 2M con i gradini di 0,5M alle estremità. I simboli già salvati non cambiano.

## 0.56.0 · 2026-12-09

- **Editor dei simboli: lunghezza delle linee.** Selezionando una linea, in *Proprietà* ci sono inizio, fine e **lunghezza (M)**. Cambiando la lunghezza l'inizio e la direzione restano e si sposta la fine; il tratteggio non cambia. Vale per le linee ISO 8.1.1 (continua), 8.1.2 (tratteggiata) e 8.1.3 (tratto-punto) e per tutte le linee disegnate. Su una linea a più punti la lunghezza è quella totale e cambia l'ultimo tratto.

## 0.55.0 · 2026-12-09

- **Editor dei simboli: rotazione di 45°.** In *Proprietà* c'è il pulsante «Ruota 45°» accanto a «Ruota 90°»: gira la selezione in senso orario attorno al suo centro. Un rettangolo ruotato di 45° diventa un poligono con la stessa campitura e lo stesso tratteggio; cerchi e testi si spostano senza cambiare forma; una porta prende il lato più vicino.
- **Segni base ISO 1219-1 riverificati sulle figure della norma**, uno per uno. Corretti quelli dove erano state prese per disegno le linee di quota o mancava una parte:
  - 8.4.32 pinza, presa dall'esterno (F009V1): le griffe sono rettangoli 3M × 1M chiusi, con la tacca a V sulla faccia interna (prima solo le facce interne).
  - 8.4.44 otturatore di cartuccia a sede attiva (F014V1): coperchio rettangolare chiuso 6M × 1M (prima due alette aperte di 0,75M).
  - 8.4.46 coperchio di comando senza attacchi (F016V1): lato basso aperto per 4M a 14M dal bordo sinistro (prima rettangolo chiuso).
  - 8.4.55 limitatore meccanico di corsa (F020V1): barra di 2,5M con lo stelo, senza pareti laterali (le pareti erano linee di quota).
  - 8.4.60 molla per inserti (2002V2): zig-zag da bordo a bordo in 9 tratti, come nella figura.
  - 8.5.7 blocco del fermo (F041V1): solo il trattino di 1M, 0,5M sopra il collegamento (prima con una linea di 3M che era di quota).
  - 8.5.8 posizione non bloccabile (658V1): solo il trattino di 0,5M che scende dalla linea del collegamento.
  - 8.5.15 chiave (687V1): profilo a toppa chiuso, testa Ø 1M e gambo a cuneo di 20° largo 0,75M in basso (prima gambo a lati paralleli, aperto).
  - 8.5.17 pedale (689V1) e 8.5.18 pedale a bilanciere (690V1): pedana di 2M inclinata di 75° con piede di 0,5M in basso (il pedale) o ai due estremi (il bilanciere); prima una piastra spessa 2M, fatta in realtà di linee di quota, uguale per i due.
  - 8.5.19 dispositivo che limita l'accesso (692V1): le linee interne si fermano alla barra; prima correvano per tutta la lunghezza dei rebbi.
  - 8.5.23 molla (2002V1): punte con la stessa pendenza, il primo e l'ultimo tratto partono dall'asse.
  - 8.7.27 separatore con scarico manuale (F064V1) e 8.7.28 separatore (F074V1): triangoli con i lati a 45° che riempiono l'angolo basso del filtro, 2M × 1M e 5M × 2,5M (prima equilateri, più stretti).
- I simboli e gli schemi già disegnati non cambiano: le correzioni valgono per gli elementi inseriti da ora in poi.

## 0.54.1 · 2026-12-09

- **Editor dei simboli, elemento ISO 8.5.25** (comando diretto da aree contrapposte, 2177V1): i due rettangoli tornano **forme separate**, così la loro posizione si cambia uno per uno (trascinando o con le quote in *Proprietà*) per adattarla alla larghezza della valvola. Gli altri elementi ISO restano oggetti unici. Anche gli 8.5.25 già inseriti con la 0.54.0 si riaprono con i due rettangoli separati, senza cambiare le quote.

## 0.54.0 · 2026-12-06

- **Editor dei simboli: ogni segno base è un oggetto unico.** La freccia (strumento `A` ed elementi ISO) è ora una forma sola: si seleziona, sposta, ruota, specchia, duplica ed elimina tutta insieme. In *Proprietà* si cambiano coda, punta, lunghezza, altezza della punta, punta piena o vuota e doppia punta. Le frecce nei due versi (8.3.3, 8.3.4, 8.3.16) sono una freccia con doppia punta.
- Gli elementi ISO fatti di più forme (per esempio rotazioni, coppia, molle, contatti, silenziatore) diventano un **elemento unico**: un clic su una parte lo seleziona tutto, e la selezione a riquadro lo prende solo se è dentro per intero. Non si scompongono: per cambiarne una parte si elimina e si ridisegna.
- Linee, rettangoli, cerchi, archi, triangoli e testi disegnati a mano restano forme separate, come prima. Le porte non fanno mai parte di un elemento.
- **Simboli e schemi salvati prima** si aprono senza perdite: le frecce fatte di linea più punta diventano da sole una freccia unica, con la stessa geometria. Gli altri elementi ISO inseriti prima restano forme separate, perché il file non dice quali andavano insieme. Nello schema i simboli personalizzati si disegnano come prima.

## 0.53.0 · 2026-12-06

- **Archivio dei segni base.** Una pagina nuova, da *File* → «Archivio dei segni base ↗» o dall'editor dei simboli grafici, raccoglie per la consultazione i 178 segni elementari della ISO 1219-1, sezione 8 (linee, collegamenti, frecce del flusso, cornici e parti, comandi, regolazioni, altri elementi). Per ciascuno ci sono il disegno, la clausola, il codice di registro, le quote, il significato e l'uso, e il punto di inserimento.
- Si cerca per clausola, codice, nome o uso (anche più parole, es. «molla cilindro»). La pagina funziona anche senza rete. È solo consultazione: schemi, simboli e simulazione non cambiano.

## 0.52.0 · 2026-12-06

- **Scala del foglio.** Nella finestra *Schema e foglio* si sceglie la scala del disegno rispetto al foglio: 50, 100, 150 o 200 %, oppure un valore libero (da 10 a 1000 %, anche come rapporto 1:2). Simboli, linee, tubi e griglia si rimpiccioliscono o si ingrandiscono rispetto al foglio, e l'aggancio segue la griglia; sigle, numeri delle porte, testi, cornice e cartiglio restano della loro misura. Con 50 % nello stesso foglio entra il doppio di schema per lato.
- La scala vale per tutto il foglio (ogni foglio del progetto ha la sua), compare nel cartiglio accanto al formato e viene rispettata da stampa, PDF, SVG e DXF. *Formato adatto al disegno* tiene conto della scala.
- È solo grafica: la simulazione non cambia. Gli schemi salvati prima si aprono a 100 %, come prima.

## 0.51.1 · 2026-12-04

- **Editor dei simboli, elemento ISO 8.5.25** (comando diretto da aree contrapposte di diversa grandezza, 2177V1) corretto come nella figura della norma: due **rettangoli chiusi** fuori dalla valvola, appoggiati ai suoi lati e allineati al bordo basso, 1M × 3M a sinistra e 1M × 1,5M a destra. Prima erano due staffe aperte in basso, appese in alto. Ora il punto di inserimento è l'angolo basso sinistro della valvola. I simboli già disegnati non cambiano.

## 0.51.0 · 2026-12-04

- **Simboli personalizzati animati.** Nell'editor dei simboli, in *Proprietà*, si segnano le **parti mobili**: le caselle della valvola (scorrono di un passo per posizione) e pistone e stelo del cilindro (seguono la corsa). Si scelgono il passo delle caselle, la corsa e il verso dello stelo, e i pulsanti di anteprima mostrano il disegno come in simulazione.
- In simulazione i simboli con «Si comporta come» si muovono come quelli del catalogo: le caselle scorrono quando la valvola cambia posizione, lo stelo esce e rientra. Il resto del disegno sta fermo. È solo grafica: la simulazione non cambia.
- I simboli e gli schemi salvati prima si aprono come prima (senza parti mobili non si muove nulla).

## 0.50.0 · 2026-12-04

- **I simboli personalizzati si simulano: «Si comporta come».** Nei dati di un simbolo disegnato con l'editor dei simboli si sceglie il componente del catalogo con cui funziona: l'elenco propone solo quelli con le stesse porte del disegno (stessi numeri ISO 5599). Il disegno resta il tuo; dati, opzioni, distinta e simulazione sono quelli del componente scelto, senza un modello fisico nuovo.
- In simulazione i comandi del simbolo personalizzato si azionano con un clic sulla metà sinistra (lato 14) o destra (lato 12), che si colora quando il lato è comandato. Il disegno non mostra la posizione della valvola né la corsa del cilindro.
- Se un'opzione cambia le porte (per esempio da 3/2 a 5/2) il componente segnala l'errore finché disegno e porte non corrispondono. *Usa il simbolo del catalogo* toglie il disegno personalizzato.
- Gli schemi salvati prima si aprono come prima.

## 0.49.0 · 2026-12-04

- **Porte nell'editor dei simboli grafici**: con lo strumento *Porta* (`P`) si mettono i punti da cui partono le linee, sui nodi di 1M. Ogni porta ha il suo numero ISO 5599 (1, 2, 3, 4, 5, 10, 12, 14, 81, 82, 84, oppure A, B, L per gli attuatori), unico nel simbolo e scritto accanto alla porta, il tipo (alimentazione, utilizzo, scarico, pilotaggio) e il lato da cui esce la linea. I *Controlli* danno errore per i numeri doppi o non previsti e per le porte fuori griglia.
- **Archivio dei simboli**: «Salva nell'archivio» tiene il simbolo nel browser; la scheda *Archivio* lo riapre o lo toglie, e l'archivio si esporta e importa come file per portarlo su un altro computer.
- **I simboli negli schemi**: nella palette c'è il gruppo *I miei simboli*. Il simbolo si inserisce, si ruota, si specchia e si collega come gli altri componenti, con i numeri delle porte; compare nella distinta con il suo nome ed esce in PDF, SVG e DXF. Lo schema tiene una copia del disegno, quindi si apre uguale anche senza l'archivio.
- I simboli sono solo grafica: con una linea collegata la simulazione non parte (errore «… è un simbolo solo grafico e non si simula»); senza linee lo schema si simula come prima.
- I file dell'editor fatti con il prototipo riaprono anche le loro porte. Gli schemi salvati prima si aprono come prima.

## 0.48.0 · 2026-12-03

- **Editor dei simboli grafici**, nuovo: si apre da *File* → «Editor dei simboli grafici ↗» (e dal catalogo dei simboli) e funziona anche senza rete. Si disegnano simboli in M (1M = 2 mm) sulla griglia con linee, rettangoli, cerchi, archi, triangoli, frecce e testi, e si inseriscono le 178 figure della ISO 1219-1, sezione 8, con le quote della norma. Il simbolo si salva in JSON e si esporta in SVG in millimetri. È solo grafica: i simboli disegnati non entrano negli schemi né nella simulazione.
- **Testo sul foglio**: il testo si scrive in una casella che compare dove si fa clic (`Invio` conferma, `Esc` annulla) e si modifica con un doppio clic. Nel prototipo dell'editor l'inserimento del testo usava una finestra del browser che in molti visualizzatori è bloccata, e il testo non entrava.
- Nulla cambia per gli schemi: i file salvati prima si aprono come prima.

## 0.47.0 · 2026-12-03

- Nuovi formati di foglio allungati **A4x3** (297 × 630 mm) e **A4x5** (297 × 1050 mm), accanto ad A4–A0 nell'elenco *Formato* del pannello Foglio. Hanno cornice e cartiglio come gli altri e il PDF esce della stessa misura. Il pulsante «Formato adatto al disegno» li sceglie quando il disegno è lungo ma basso e non entra nei formati più piccoli (nell'elenco A4x3 sta tra A3 e A2, A4x5 tra A2 e A1).
- La cornice (squadratura) sta a **10 mm dal bordo del foglio su tutti i lati**, per tutti i formati: prima a sinistra era a 20 mm. L'area utile cresce di 10 mm in larghezza; i componenti non si spostano.
- I file salvati con i formati precedenti si aprono come prima; un file che usa A4x3 o A4x5 si apre solo da questa versione in poi.

## 0.46.0 · 2026-12-02

- **Silenziatore con strozzatore regolabile** (al posto del componente *Perdita*) e **scarico con strozzatore regolabile**, nuovi: l'aria esce in atmosfera da uno strozzatore con il diametro a tutta apertura e l'apertura, che si regola con il cursore anche durante la simulazione. Messo su una linea in pressione il silenziatore con strozzatore simula una perdita.
- **Silenziatore e scarico con la loro resistenza.** Il silenziatore accetta la portata nominale di catalogo (a 6 bar con scarico libero) o la conduttanza, lo scarico il diametro dell'uscita o la conduttanza: in simulazione frenano l'aria che esce, per esempio rallentando il cilindro se il silenziatore è piccolo. Senza dati restano scarichi liberi come prima.
- In simulazione questi componenti mostrano i loro Nl/min accanto alla sigla e nelle *Misure* sotto *Scarichi in atmosfera*. Le *Perdite* contano ora solo le linee con la perdita.
- **Simboli secondo gli archivi Rexroth r360**: silenziatore come il p4 (ISO 1219-1 2033V1, rettangolo con i denti), scarico come il p7 (triangolo con la base sulla linea), silenziatore con strozzatore come il p3 (cornice tratto-punto), scarico con strozzatore come il p1.
- Gli schemi salvati prima si aprono senza perdite: la *Perdita* della 0.45.0 diventa un silenziatore con strozzatore con lo stesso diametro, aperto del tutto, e si simula uguale; silenziatori e scarichi hanno la porta nello stesso punto e cambia solo il disegno.

## 0.45.0 · 2026-12-02

- **Perdite d'aria del circuito in simulazione.** Finora il circuito era sempre a tenuta. Ora una perdita si mette in due modi: con il nuovo componente *Perdita* (strozzatore che sfoga nello scarico, da collegare a una linea o a una porta) o con il campo *Perdita d'aria* nel pannello di una linea (raccordi che non tengono). Il dato è il diametro equivalente del foro: con 6 bar 0,5 mm perdono circa 13 Nl/min e 1 mm circa 54. L'aria esce secondo la ISO 6358, come negli ugelli.
- In simulazione la perdita che soffia pulsa in arancione sullo schema e il componente mostra i suoi Nl/min. Tra le *Misure*: *Perdite* (portata, aria persa e quota dell'aria consumata), una riga per ogni perdita e il *Consumo a riposo*, la portata dalle alimentazioni con i cilindri fermi, che a impianto a tenuta va a zero.
- Il consumo dei cicli non conta più dall'inizio quando ci sono perdite: il ciclo parte quando si ferma la portata al netto delle perdite.
- Le perdite interne dei componenti (guarnizioni, valvole) non sono simulate.
- Gli schemi salvati prima si aprono e si simulano come prima: senza perdite il circuito resta a tenuta.

## 0.44.0 · 2026-12-02

- **Punto di connessione trascinato su una linea.** Un punto di connessione già sul foglio (per esempio lasciato nel vuoto dalla palette) si può trascinare sopra una linea: al rilascio la linea si divide in due e lo incorpora, e le linee già collegate al punto restano. Un messaggio lo conferma; *Ctrl+Z* annulla. Vale anche per i punti dei fili elettrici, solo su fili.
- Il formato del file non cambia: gli schemi salvati prima si aprono uguali.

## 0.43.0 · 2026-12-02

- **Menu del tasto destro.** Il clic destro su un componente, una linea, un'annotazione, un blocco o sul foglio vuoto seleziona l'oggetto e apre i suoi comandi accanto al puntatore: dati e configuratori, ruota, specchia, appunti, elimina; per le linee *Partenza* e *Arrivo* di lato, raddrizza e togli le pieghe; per più oggetti *Allinea ▸*. Si apre anche con il tasto *Menu* o *Maiusc+F10* e si usa con frecce, *Invio* ed *Esc*. In simulazione offre solo le regolazioni e la vista.
- Comandi che contano il punto del clic: *Aggiungi punto di connessione qui* spezza la linea dove si è cliccato, *Incolla qui* incolla nel punto del clic sul foglio.
- Comandi nuovi: *Raddrizza le linee collegate* (componenti e blocchi), raddrizza e togli le pieghe su più linee insieme, *Porta in primo piano* / *Porta sullo sfondo* per le annotazioni.
- Il formato del file non cambia: gli schemi salvati prima si aprono uguali.

## 0.42.0 · 2026-12-02

- **Tratti iniziale e finale delle linee anche di lato.** Ogni capo di una linea può proseguire il tratto del simbolo (come prima) o uscire perpendicolare alla porta, in orizzontale o in verticale. Mentre si traccia la linea *X* cambia il capo di partenza o, sopra la porta d'arrivo, quello d'arrivo; con la linea selezionata *X* cambia il capo più vicino al puntatore e il pannello ha i comandi *Partenza ↕/↔* e *Arrivo ↕/↔*. La scelta segue la porta quando si ruota o si specchia il componente.
- Corretto: nelle valvole a due posizioni con il ritorno sul lato 14 (molla o molla pneumatica) e il pilotaggio sul 12, a riposo la porta 12 stava dentro il corpo valvola e la linea collegata entrava nella casella. Ora la porta è sul comando pilota. Allo stesso modo le porte del pilotaggio esterno (molla pneumatica o elettropilota con alimentazione esterna) stanno sotto il comando, e la linea non fa più l'angolo sulla porta. L'ingombro della valvola (selezione, allineamento) comprende il corpo spostato.
- Gli schemi salvati prima si aprono senza perdite: le linee sono disegnate come prima. Fanno eccezione solo le valvole dei casi corretti qui sopra: la loro porta pilota si sposta sul comando e la linea collegata la segue. La simulazione non cambia.

## 0.41.1 · 2026-12-01

- **Gruppo FRL ricalcato sui disegni Festo originali** (DXF 00991549 e 00991509), con le stesse proporzioni: cornice, filtro, riduttore, manometro e lubrificatore sono nelle posizioni del disegno originale. Il riduttore con scarico ha la freccia a due punte e il triangolo dello sfogo sul corpo; il pilotaggio esce dall'uscita e passa sotto il corpo; il manometro ha la lancetta con la punta.
- Scarico automatico della condensa disegnato come nel 00991509, con la V dentro il separatore (prima un galleggiante); con lo scarico manuale il separatore è il tratto corto sul vertice basso, come nel 00991549.
- Le porte restano nella stessa posizione e le opzioni non cambiano: gli schemi salvati prima si aprono come prima.

## 0.41.0 · 2026-12-01

- **Gruppo FRL ridisegnato** secondo la ISO 1219, prendendo come riferimento i gruppi Festo 00991549 e 00991509: il filtro ha il separatore e lo scarico della condensa che esce dalla cornice, il riduttore ha la molla regolabile sopra e il pilotaggio interno dall'uscita sotto, il manometro è collegato all'uscita del riduttore con il punto di giunzione (prima era staccato dalla linea).
- Due nuove opzioni del gruppo FRL: *Scarico condensa* manuale o automatico (galleggiante) e *Riduttore* senza o con scarico. Con lo scarico il simbolo ha la freccia verso il triangolo dello sfogo e in simulazione la pressione a valle oltre la taratura esce in atmosfera, come nel riduttore con scarico.
- Nella palette i gruppi FRL sono ora due, «scarico condensa manuale» e «scarico condensa automatico», tutti e due con il riduttore con scarico, più il simbolo semplificato.
- Gli schemi salvati prima si aprono senza perdite: le porte restano nella stessa posizione, il filtro ha lo scarico manuale e il riduttore resta senza scarico, quindi la simulazione non cambia. Il simbolo dettagliato è più alto di prima (manometro e scarico).

## 0.40.0 · 2026-11-30

- **Collegamento diretto tra componenti**, senza linea in mezzo: spostando un componente finché una sua porta tocca quella di un altro (stesso punto, porte rivolte una verso l'altra) le due porte si collegano da sole, come una valvola montata sul cilindro, uno strozzatore avvitato nella porta o un silenziatore sullo scarico. Funziona trascinando, con le frecce, ruotando, specchiando, allineando, inserendo e incollando; un messaggio dice che cosa si è collegato e *Ctrl+Z* annulla tutto in un passo.
- Il collegamento diretto non disegna linee (quindi nulla nel PDF e nel DXF) e in simulazione è un collegamento ideale: le due porte sono lo stesso nodo, senza tubo né volume in più. Nel pannello del componente la porta dice «diretta su C1.A»; con un clic accanto al punto di contatto si seleziona e *Canc* lo toglie. Allontanando i componenti il collegamento resta e torna una linea normale.
- Nel file è un collegamento normale: gli schemi salvati prima si aprono uguali, e quelli nuovi si aprono anche nelle versioni precedenti.

## 0.39.0 · 2026-11-28

- Nuova scheda **Sensori e finecorsa** nella finestra del cilindro: una tabella con gli elementi dello schema che il cilindro aziona (finecorsa elettrici, sensori di prossimità, valvole a rullo, a tastatore o a leva unidirezionale, strozzatori a rullo), la quota a cui intervengono (fine corsa in rientro, in uscita o una quota in mm dal fondello, con la percentuale della corsa), il verso della leva unidirezionale e il campo di rilevamento dei sensori. Un righello mostra le quote sulla corsa e una quota oltre la corsa si segna in rosso. *Applica* aggiorna cilindro ed elementi in un solo passo di annulla.
- Nelle opzioni di sensori, finecorsa e valvole a rullo il menu del cilindro è sostituito da una riga che dice chi li aziona e dove («C1 a 80 mm dal fondello (40 %)»), con *Modifica nel cilindro…*; un elemento libero ha *Collega a un cilindro…*. Il pannello del cilindro dice quanti elementi aziona.
- Finecorsa elettrici e valvole a rullo anche a metà corsa: nel file `C1@80 mm` (la camma preme il rullo entro ±2 mm dalla quota), `C1+@80 mm` / `C1-@80 mm` per la leva unidirezionale che scatta solo in uscita o in rientro. La sigla accanto al simbolo mostra la quota («C1@80»). I sensori di prossimità usano lo stesso riferimento; quelli salvati con il parametro *Posizione dal fondello* si aprono e funzionano come prima, e passano al nuovo riferimento quando li si modifica nella scheda.
- Corretto: incollando un frammento con il cilindro, i finecorsa elettrici e i sensori restavano collegati al cilindro originale (le valvole a rullo no). Ora seguono la copia.
- Gli schemi salvati con le versioni precedenti si aprono senza modifiche. Uno schema con le quote intermedie non si apre nelle versioni precedenti.

## 0.38.2 · 2026-11-28

- Simbolo della non ritorno pilotata: la casella è centrata sulla linea, che ora sporge della stessa lunghezza sopra e sotto (prima sotto era molto più lunga). La sfera sta nella parte bassa della casella e il pilotaggio, come nel disegno della ISO 1219-3, sale in diagonale alla sfera ed esce tratteggiato verso la porta 21. Porte e simulazione non cambiano.

## 0.38.1 · 2026-11-28

- Simbolo della non ritorno pilotata (NRP) corretto secondo la ISO 1219-1 (X10720), con il disegno degli esempi della ISO 1219-3: la molla è uno zig-zag centrato sull'asse della linea che occupa la parte alta del corpo, sopra la sfera; prima era un piccolo ricciolo in alto a sinistra. Il pilotaggio tratteggiato ora entra nel corpo e arriva in diagonale alla sfera, che solleva dalla sede. In tutti i simboli con non ritorno (non ritorno, con molla, pilotata, doppia pilotata, strozzatore unidirezionale, innesto rapido, OR e scarico rapido) la sfera è tangente ai due lati della sede. Porte, dimensioni e simulazione non cambiano: gli schemi salvati si aprono come prima.

## 0.38.0 · 2026-11-28

- Tubi di più linee cambiati insieme. Si selezionano più linee con *Maiusc*+clic, con un riquadro trascinato sul vuoto che le attraversa (senza prendere componenti), con «Seleziona le linee con questo tubo» dal pannello di una linea, o con «Seleziona le linee tra questi componenti» da una selezione di componenti. Il pannello mostra misura, diametri e lunghezza comuni («valori diversi» dove non lo sono) e la lunghezza e il volume totali.
- La misura cambia i diametri di tutte tenendo la lunghezza di ognuna; *Lunghezza* dà a tutte la stessa lunghezza; il nuovo campo «Scala le lunghezze» le moltiplica tutte per lo stesso fattore (120 % o ×1,2), ciascuna dalla sua. Le linee senza tubo restano ideali finché non si sceglie una misura, i fili elettrici non cambiano. *Canc* elimina tutte le linee selezionate.

## 0.37.1 · 2026-11-27

- Misuratore di portata: in simulazione mostra la portata che lo attraversa, in Nl/min accanto alla sigla e tra i *Valori* del pannello, con l'aria passata dall'inizio (con il segno − quando l'aria va da 2 verso 1, per esempio nello scarico del rientro). Prima la portata era calcolata ma non compariva da nessuna parte. A cilindro fermo segna zero.

## 0.37.0 · 2026-11-27

- Simulazione più veloce: circa il doppio sugli schemi grandi, e la pagina non si blocca più. L'editor dedica alla simulazione al più 12 ms per fotogramma; se uno schema grande non riesce a tenere la velocità scelta, la simulazione va più piano e accanto al tempo compare «rallentata al N %» (i risultati non cambiano).
- Attuatore rotante simulato (pignone e cremagliera): ruota di tutto l'angolo, a semplice effetto torna con la molla; in simulazione mostra l'angolo raggiunto. Nuovi dati: volume per corsa, massa, carico, attrito e forza della molla. Ora tutti i componenti del catalogo sono simulati.
- Pompa del vuoto: il grado di vuoto si regola anche durante la simulazione.
- Valvole OR e AND: con i due ingressi quasi alla stessa pressione l'uscita passa gradualmente da uno all'altro, senza scatti a ogni passo di calcolo.
- Una bozza non salvata non si perde più aprendo un esempio, un file, un progetto o uno schema nuovo: diventa un progetto («Bozza del …» se non ha nome) e un messaggio lo dice.
- *Adatta* e l'ingresso in Simula centrano lo schema nella parte del foglio non coperta da legenda e zoom.
- Duplicando un foglio, i rimandi copiati finiscono in «(copia)» e restano staccati finché non li si rinomina: prima la copia si collegava da sola alle linee del foglio originale.
- Diagramma delle fasi: le valvole a tre posizioni hanno tre livelli (casella 14, centro, casella 12).
- Tastiera: *Tab* passa da un componente all'altro, le frecce spostano la selezione (con *Maiusc* di cinque passi).
- Le linee in pressione cambiano anche spessore con il livello, non solo colore.
- I file esportati tengono le lettere accentate e i segni + e − del nome dello schema («…_con_relè», «A+_B+»).
- Con più avvisi all'avvio della simulazione il messaggio rimanda al pannello che li elenca tutti.
- Sviluppo: vitest 5 e vite 8 (nessuna vulnerabilità segnalata da npm audit); il sito su GitHub Pages si pubblica solo dopo che test, build e prove nel browser sono passati; test nel browser più stabili.

## 0.36.0 · 2026-11-27

- Cilindri con l'ammortizzo ai due fine corsa: due viti di regolazione separate, «Apertura vite ammortizzo in uscita (testata)» e «in rientro (fondello)», sia nella finestra del componente sia tra i cursori della simulazione. Si vedono solo le viti dell'ammortizzo scelto. Gli schemi salvati con la vite unica si aprono come prima: il valore vale per le due viti.
- A pari apertura il rientro resta un po' più frenato dell'uscita (la spinta agisce sull'area anulare e l'aria da frenare sta sull'area piena): è il comportamento del cilindro reale, e con le due viti si pareggia.
- La vite e i passaggi dell'ammortizzo crescono con l'area del pistone: prima erano uguali per tutti gli alesaggi e i cilindri grandi risultavano molto più frenati (un Ø63 restava nell'ammortizzo quasi quattro volte di più di un Ø32).

## 0.35.0 · 2026-11-27

- Ammortizzo dei cilindri più realistico: niente più rimbalzi e ripartenze a scatti entrando nell'ammortizzo. Lo spillo conico chiude il passaggio con continuità nei primi millimetri invece che di colpo, l'attrito delle guarnizioni cresce con la pressione nelle camere (3 % della forza di pressione) e l'attrito viscoso dipende dall'alesaggio (circa 100 N·s/m per il Ø32). Con la vite molto chiusa e una massa grande resta un piccolo rimbalzo, come in un cilindro reale regolato male.
- Manuale d'uso in docs/manuale: convenzioni e unità, come si ricavano i dati dai cataloghi, il modello fisico con le formule di ogni componente e le costanti, e il riferimento di tutti i parametri dei componenti. Si consulta nell'app da *File* → «Manuale d'uso…» (anche senza rete), con i collegamenti tra le parti. I test controllano che resti aggiornato.

## 0.34.0 · 2026-11-26

- I dati di un componente si cambiano in una finestra, come quelle dei configuratori: doppio clic sul simbolo (oppure *Invio* con il componente selezionato, o ✎ nella barra sopra la selezione). A sinistra simbolo, sigla, descrizione, codice e opzioni, con «Configura valvola…» e «Configura cilindro…»; a destra i parametri da catalogo e di simulazione; sotto porte e valori teorici.
- Le modifiche si vedono subito sul foglio. *OK* (o *Ctrl+Invio*) le tiene in un solo passo di *Ctrl+Z*; *Annulla* (o *Esc*) le scarta tutte.
- Nome dello schema, formato del foglio e cartiglio nella finestra «Schema e foglio»: pulsante *Foglio* nella barra a sinistra o doppio clic su un punto vuoto.
- La colonna di destra compare solo quando serve: in Simula e, in Disegno, per testi e forme, linee e tubi, blocchi e selezioni di più elementi. Con un componente selezionato o niente selezionato il foglio usa tutta la larghezza; una linea appena disegnata resta evidenziata senza aprire la colonna (un clic sulla linea la apre).
- Un parametro con un valore non valido (per esempio un alesaggio in bar) ora si vede segnato in rosso nel suo campo.

## 0.33.0 · 2026-11-26

- Configuratore delle valvole distributrici: nel pannello della valvola «Configura valvola…», nella palette «Le mie valvole» → «Nuova valvola…». Si scelgono vie (2–5) e posizioni (2 o 3), il contenuto di ogni casella da un elenco di caselle ISO 1219-1 (per esempio 4/3 a centri in pressione, 2/2 normalmente aperta, 3/3 con le caselle che servono), i comandi dei due lati, la portata Qn; l'anteprima del simbolo e i passaggi di ogni posizione si aggiornano a ogni scelta. *Applica* si annulla con *Ctrl+Z*.
- Secondo comando sullo stesso lato, manuale o meccanico (per esempio pilotaggio più pulsante): si disegna sopra il primo e in simulazione si aziona con un clic come il comando manuale ausiliario; un rullo come secondo comando può essere premuto da un cilindro.
- Valvole bistabili: si sceglie la casella in cui partono. Segnale dominante: con 14 e 12 comandati insieme vince il lato scelto; nel simbolo è marcato con «D» (la norma non ha un segno per questo).
- «Le mie valvole»: le valvole configurate si salvano nella palette di questo browser, si inseriscono con un clic o trascinandole e si tolgono con ×.
- Simbolo e simulazione leggono le stesse caselle: quello che si disegna è quello che si simula. Le valvole di sempre non cambiano; le monostabili con il ritorno sul lato 14 (per esempio la 3/2 NA) ora mostrano sotto le porte la casella di riposo, come vuole la norma. Le porte restano dove sono: le linee già disegnate non si spostano.
- Configuratore dei cilindri: nel pannello del cilindro «Configura cilindro…». Una sola finestra per semplice effetto in spinta o in trazione, doppio effetto, stelo passante e senza stelo: cambiando tipo restano misure, codice e finecorsa. Si scelgono ammortizzo, pistone magnetico, alesaggio, stelo e corsa (con le misure normalizzate), massa, angolo di montaggio, carico; anteprima del simbolo e forze teoriche a 6 bar.
- Cilindro a semplice effetto in trazione: l'aria in A fa rientrare lo stelo e la molla lo spinge fuori (a riposo è fuori). Semplice effetto senza molla: torna indietro solo per il carico o la gravità. Nuove voci della palette.
- Cilindro senza stelo ad accoppiamento magnetico: nel simbolo i magneti affacciati di pistone e carrello al posto del collegamento meccanico.
- Profilo di forza lungo la corsa: punti posizione → forza (per esempio una molla da comprimere o un carico che cresce), con il grafico nel configuratore; in simulazione sostituisce il carico costante, con la forza interpolata tra i punti.
- Nel file la valvola personalizzata porta le sue caselle nel campo `boxes` (`"1>4 2>3 | 1>4 1>2 x3 | 1>2 4>3"`); nuovi campi facoltativi `aux_14`, `aux_12`, `initial`, `dominant` per le valvole e `single_kind`, `spring_return`, `rodless_kind`, `load_profile` per i cilindri. I file delle versioni precedenti si aprono come prima.

## 0.32.0 · 2026-11-26

- In simulazione si regolano gli elementi mentre il circuito gira: pressione di riduttori, gruppi FRL, filtri riduttori e riduttori con scarico, taratura di valvole limitatrici, di sequenza e pressostati, apertura di strozzatori, regolatori di flusso e viti di ammortizzo, ritardo dei temporizzatori, pressione dell'alimentazione. Il cilindro rallenta o accelera subito, senza ripartire.
- I cursori stanno nel pannello a destra, sotto «Regolazioni» (quello del componente selezionato in cima). Un clic sul simbolo apre il cursore accanto al simbolo; la rotellina sul simbolo cambia il valore a piccoli passi (con *Maiusc* dieci passi). La freccia di regolazione del simbolo si colora quando è regolabile.
- I valori trovati provando valgono finché si resta in Simula, anche dopo *Ricomincia*. «Riporta nello schema» li scrive nello schema (si annulla con *Ctrl+Z*), «Valori dello schema» rimette quelli di partenza.
- Nuovo campo di regolazione (min e max) per riduttori, FRL, limitatrici, valvole di sequenza e pressostati: il cursore resta in quel campo; se manca va da 0 alla pressione max. I riduttori nuovi partono con 0,5…10 bar. La validazione segnala una taratura fuori dal campo.
- I gruppi con il manometro mostrano la pressione regolata: nel gruppo FRL e, con la nuova opzione «Con manometro», nel riduttore e nel filtro riduttore la lancetta si muove e il valore compare accanto alla sigla e tra le misure.

## 0.31.0 · 2026-11-26

- Pneutrack si installa come app: nel menu *File* c'è «Installa l'app…» (in Chrome ed Edge apre la richiesta del browser, in Safari e negli altri mostra come fare). Installata, si apre dal menu Start, dal Dock o dalla schermata Home in una finestra sua, con la sua icona.
- Funziona anche senza rete: dopo la prima apertura l'editor, il catalogo dei simboli, la simulazione e le esportazioni restano disponibili offline, nel browser come nell'app installata. I progetti restano quelli salvati in questo browser.
- Quando esce una versione nuova compare l'avviso «È pronta una versione nuova» con il pulsante *Aggiorna*: la pagina si ricarica senza perdere il lavoro aperto e mostra le novità. Con ✕ si aggiorna alla prossima apertura.
- Con l'app installata in Chrome o Edge i file .pneu.json si aprono anche dal sistema (*Apri con* → Pneutrack).

## 0.30.1 · 2026-11-26

- Catalogo dei simboli allineato alla palette: stesse sezioni e stesso ordine dei componenti, una scheda per ogni voce della palette (le voci con lo stesso disegno, come i serbatoi di volume diverso, stanno nella stessa scheda con i nomi di tutte) e la sigla di ogni componente (V1, C1…).
- Letture dei simboli aggiornate dopo la verifica sulla ISO 1219-1: tipi di filtro, lubrificatore con scarico, FRL semplificato, motore a un senso, attuatore rotante a semplice effetto, generatore di vuoto con soffio di distacco, pressostato elettronico e vacuostato, valvole a tre posizioni, cornice continua dello strozzatore unidirezionale e dell'avviamento progressivo, punto di connessione interno di selettore e scarico rapido, molla pneumatica con alimentazione a linea continua.
- Un test verifica che ogni voce della palette compaia nel catalogo, con lettura del simbolo e sigla, nella sezione e nell'ordine giusti.

## 0.30.0 · 2026-11-26

- Più fogli nello stesso progetto: schede sotto l'area di lavoro per aprire, aggiungere, rinominare (doppio clic), riordinare (trascinando), duplicare ed eliminare i fogli. Ogni foglio ha il suo disegno e il suo cartiglio, con «Foglio n di N» e il nome del foglio. *PagSu* e *PagGiù* passano da un foglio all'altro, anche in simulazione.
- I rimandi collegano i fogli: quelli con la stessa descrizione sono lo stesso punto del circuito. Nuovo rimando elettrico per i fili; accanto a ogni rimando compare il foglio dove prosegue, e un clic ci porta. Nel pannello del rimando i nomi già usati si scelgono da un elenco.
- Validazione, simulazione e distinta vedono tutti i fogli insieme: un pulsante su un foglio comanda la bobina su un altro, un finecorsa può indicare un cilindro di un altro foglio. Nella distinta le sigle sono raggruppate per foglio; nella validazione ogni problema indica il foglio e un clic ci porta.
- Copia e incolla tra fogli con sigle nuove; annulla e ripeti valgono per tutto il progetto e riportano al foglio della modifica.
- Esportazione con più fogli: si sceglie il foglio aperto o tutti. Il PDF ha una pagina per foglio, l'SVG un file per foglio, il DXF i fogli affiancati nello stesso file.
- I file a foglio singolo restano uguali e si aprono come prima; con più fogli il file indica il foglio di ogni componente.

## 0.29.0 · 2026-11-26

- Completate le voci a priorità media e bassa dell'elenco dalla ISO 1219-1, con simbolo, simulazione dove ha senso, descrizioni e scheda nel catalogo dei simboli.
- Valvole distributrici: funzioni 3/3 a centro chiuso, 4/3 a centri chiusi e 4/3 a centri in scarico (il centro è la posizione di riposo). Nuovi comandi: pulsante a tirare e spingere con arresto, selettore rotativo, chiave, pedale a bilanciere, tastatore a corsa regolabile, pilotaggio differenziale, solenoide proporzionale, attuatore piezoelettrico, motore passo passo, ritorno a molla e molla pneumatica. Nuove voci della palette: 3/3, 4/3, 5/3 a selettore, 5/3 proporzionale, 3/2 a chiave.
- Alimentazione e trattamento aria: compressore, filtro riduttore, essiccatore; il filtro ha il tipo (scarico automatico, a coalescenza, a carboni attivi, separatore di condensa, separatore centrifugo, con indicatore di intasamento, doppio), il lubrificatore lo scarico e il gruppo FRL il simbolo semplificato.
- Regolazione: non ritorno con molla, strozzatore a rullo per rallentare a fine corsa, riduttore con scarico, riduttore pilotato a distanza, regolatore proporzionale di pressione, moltiplicatore di pressione.
- Attuatori: cilindro con bloccaggio dello stelo (pilotaggio L) e con bloccaggio di fine corsa, attuatore a soffietto, cilindro a membrana, muscolo pneumatico; attuatore rotante a semplice effetto, motore a un senso, cilindro a doppio stelo con il secondo stelo di diametro diverso.
- Vuoto: pompa del vuoto, soffio di distacco del generatore di vuoto (porta 4), vacuostato (opzione del pressostato, che ha anche la versione elettronica).
- Collegamenti: rubinetto a tre vie, tubo flessibile, giunto rotante, basetta di distribuzione e rimando ad altro foglio (i rimandi con la stessa descrizione sono collegati, anche in simulazione).
- Nuova sezione «Misura e segnalazione»: sensore di pressione analogico, indicatore ottico, digitale o acustico (si accende in simulazione), misuratore di portata, manometro differenziale, termometro.

## 0.28.0 · 2026-11-26

- Simboli verificati sul testo della ISO 1219-1:2006 (regole quotate dei capitoli 5 e 9 e composizione di ogni esempio in elementi base).
- Valvole a cinque vie: casella rettangolare 6M × 4M (elemento 101V8) con le porte a 2M l'una dall'altra (RF020); prima le porte 5, 1 e 3 stavano a 1M. Le valvole a 5 vie sono più larghe e le loro porte si spostano.
- Comandi delle valvole sull'asse 1M sopra il bordo inferiore della casella (RF004), non più a metà altezza; i pilotaggi 12 e 14 si spostano di un passo.
- Molla pneumatica: l'alimentazione (interna o dalla porta esterna) è una linea continua (X10080, X10100), non tratteggiata.
- Strozzatore unidirezionale e valvola di avviamento progressivo: cornice continua (5.9, un componente con due funzioni principali) al posto del tratto e punto, che resta per i gruppi di più componenti come l'FRL (5.10); punti di connessione dove il ramo si stacca.
- Cilindri: porte 0,5M dalle testate e pistone, a riposo, 1M dal fondello (RF044); fuori simulazione il simbolo mostra il cilindro rientrato, la sua posizione di riposo (5.4).
- Selettore di circuito e scarico rapido con il punto di connessione interno (X10740, X10750); non ritorno pilotata con la molla (X10720); leva con arresto con le tacche 0,5M sopra lo stelo (RF006) e lucchetto 1M dalla leva (RF014).
- Generatore di vuoto disegnato come nella norma: corpo con lo strozzatore sulla via 1 → 3 (X12380). Pressostato senza triangolo di pilotaggio, con molla regolabile e contatto di chiusura (X11750). Tappo con lo spessore di linea normale (5.12).

## 0.27.0 · 2026-11-26

- Nuovi componenti dalla ISO 1219-1, con simbolo, simulazione, descrizioni e scheda nel catalogo dei simboli: rubinetto di intercettazione, valvola 3/2 di sezionamento con lucchetto e innesto rapido (nuova sezione «Intercettazione e collegamenti»), doppia non ritorno pilotata, strozzatore fisso (ugello calibrato), valvola di avviamento progressivo, cilindro senza stelo, pinza pneumatica a doppio e semplice effetto, generatore di vuoto (eiettore) e ventosa (nuova sezione «Vuoto»).
- Comando manuale ausiliario sulle elettrovalvole (opzione nel pannello: a impulso o con arresto): si disegna oltre il solenoide e in simulazione aziona la valvola senza corrente, anche quando il solenoide segue una bobina.
- Pistone magnetico (opzione dei cilindri e della pinza): due piccoli magneti sul pistone nel simbolo e la voce in distinta.
- Rubinetto e valvola di sezionamento partono aperti in simulazione; un clic li chiude. L'innesto rapido si disegna innestato o staccato e, staccato, chiude il lato con il non ritorno e scarica l'altro.
- Un finecorsa o un sensore può indicare anche la pinza («PZ1+» è la pinza chiusa).

## 0.26.0 · 2026-11-26

- Linee dei tubi sulla griglia: tutte le porte dei simboli cadono ora sui nodi della griglia, in ogni rotazione e specchiate, e il tratto d'uscita dalla porta è lungo un passo. Due porte sulla stessa verticale o orizzontale si collegano con un tratto dritto, senza più i piccoli scalini di prima, e tutti i gomiti cadono sui nodi. Le porte di valvole, cilindri, gruppo FRL, filtro, lubrificatore, manometro, non ritorno, strozzatori, scarico rapido, limitatrice, sorgente, silenziatore, scarico e sensore si sono spostate di pochi punti.
- Raddrizza automatico: dopo aver spostato un componente, un gruppo o una piega, la linea perde da sola i gradini di un passo, i tratti allineati e le pieghe che non servono più. Gli schemi salvati con la versione precedente si sistemano allo stesso modo quando si aprono.
- «Raddrizza linea» nel pannello del collegamento toglie i gradini fino a due passi e tiene le pieghe che servono; il vecchio comportamento (togliere tutte le pieghe) è nel nuovo pulsante «Togli le pieghe».

## 0.25.0 · 2026-11-26

- Testi e forme sullo schema: nuova sezione «Annot.» nella barra a sinistra con testo, nota in riquadro, richiamo con freccia, indice di revisione, linea, freccia, polilinea, rettangolo, cerchio ed ellisse.
- Elementi grafici della norma: contorno di gruppo tratto-punto con titolo (ISO 1219-2), linea tratto-punto, collegamento meccanico a doppia linea e freccia di direzione del flusso (ISO 1219-1).
- Per ogni elemento si scelgono colore (sette colori o uno a piacere), tipo di linea (continua, tratteggiata, tratto-punto, tratto-due-punti, punteggiata, doppia), spessore da 0,25 a 0,7 mm, riempimento e punte delle frecce; per i testi altezza ISO 3098, grassetto, corsivo, allineamento, rotazione e riquadro.
- Il contorno di gruppo sposta con sé i componenti che racchiude; la punta di un richiamo si aggancia a un componente e lo segue.
- Testi e forme finiscono nel PDF, nell'SVG e nel DXF, dove stanno sul layer ANNOTAZIONI con colore, tipo di linea e spessore propri.

## 0.24.1 · 2026-11-26

- Simboli dei cilindri in simulazione: il pistone e i tamponi degli ammortizzi restano sempre dentro la camicia per tutta la corsa, anche nei cilindri ammortizzati (prima, a cilindro rientrato, il tampone lato fondello usciva dal fondo). Lo stelo sporge sempre dalla testata, anche a cilindro tutto rientrato, e nel cilindro a stelo passante sporge da entrambi i lati anche a fine corsa. Vale per singolo e doppio effetto, ammortizzati e stelo passante, negli schemi, negli esempi e nel catalogo dei simboli.

## 0.24.0 · 2026-11-26

- Libreria di componenti da catalogo: nel pannello di valvole distributrici, regolatori di flusso unidirezionali e cilindri a doppio effetto il menu «Codice da catalogo» compila in un colpo i dati della scheda tecnica e le opzioni. Ci sono i regolatori Festo GRLA (M5–1/2), le elettrovalvole Festo VUVG-L14 e L18 e SMC SY3000, SY5000 e SY7000 (monostabili e bistabili), i cilindri ISO 15552 Festo DSBC e SMC CP96 (Ø32–125).
- Il codice scelto finisce nel campo «Codice articolo», quindi anche nella distinta; sotto il menu compaiono il costruttore, come sono stati ricavati i valori e il collegamento alla scheda tecnica.

## 0.23.1 · 2026-11-26

- Simulazione: un cilindro fermo a fine corsa e spinto contro l'arresto non consuma più aria. Prima, nei passi intermedi del calcolo, il pistone entrava appena nell'arresto e tornava indietro a ogni passo, e a impianto fermo si contavano circa 0,9 Nl/min che non esistono.

## 0.23.0 · 2026-11-26

- Esportazione DXF per AutoCAD (menu File → Esporta DXF): il foglio con cornice, cartiglio ed eventuale distinta, in millimetri reali e formato R12, che aprono anche LibreCAD, DraftSight e QCAD. Ogni tipo di elemento ha il suo layer (CORNICE, LINEE, PILOTAGGI a tratti, SCARICHI, FILI, SIMBOLI, TESTI, BLOCCHI); sigle e descrizioni restano testi modificabili.
- Esportazione SVG (menu File → Esporta SVG): il foglio in grafica vettoriale per Inkscape, Illustrator o il browser.
- Nel menu File c'è anche «Esporta PDF», oltre al pulsante PDF nella barra in alto.

## 0.22.0 · 2026-11-26

- Simula: nuova sezione «Misure» nel pannello, con la pressione dei manometri, l'aria consumata e la portata attuale in litri normali (Nl e Nl/min, ANR), i cicli completati con durata e aria dell'ultimo ciclo, la media per ciclo, il consumo medio in Nl/min e il tempo dell'ultima uscita e dell'ultimo rientro di ogni cilindro. Ogni voce si spiega al passaggio del mouse.
- Diagramma delle fasi: una corsia per ogni manometro con la pressione nel tempo, il tempo di ogni corsa accanto all'arrivo a fine corsa e la fascia «Cicli» con durata e aria di ogni ciclo.

## 0.21.0 · 2026-11-25

- Distinta componenti (menu File): i pezzi dello schema raggruppati per tipo, varianti, dati da catalogo e codice articolo, con sigle e quantità. Si scarica in CSV (si apre con Excel o LibreOffice) o in PDF su A4.
- Nuovo campo «Codice articolo» nel pannello di ogni componente, con la descrizione al passaggio del mouse: compare nella distinta e non cambia la simulazione.
- Distinta sul foglio: con «Distinta sul foglio» (pannello Foglio o finestra della distinta) la tabella compare sopra il cartiglio, come vuole la ISO 7573, e finisce anche nel PDF del foglio.
- Restano fuori dalla distinta i simboli che non si ordinano: punti di connessione, scarichi liberi, alimentazioni, contatti dei relè e bobine delle elettrovalvole.

## 0.20.0 · 2026-11-25

- Allineamento dei componenti selezionati (almeno 2), dal menu Modifica o dal pannello della selezione multipla: bordi a sinistra, a destra, in alto, in basso, oppure centri sulla stessa verticale (valvola sotto il suo cilindro) o sulla stessa orizzontale (fila di valvole). Le posizioni restano sulla griglia e Ctrl+Z annulla.
- Distribuzione in orizzontale o in verticale (almeno 3 componenti): il primo e l'ultimo restano fermi, gli altri prendono lo stesso passo tra i centri.

## 0.19.0 · 2026-11-25

- Strozzatore bidirezionale e regolatore di flusso unidirezionale: nuovo campo «Apertura», da 0 % (chiuso) a 100 % (tutto aperto). La conduttanza C ora è quella a tutta apertura, come a catalogo, e la simulazione usa apertura × C; nel regolatore unidirezionale il verso libero non cambia. Un regolatore nuovo parte al 20 % di 1,5 dm³/(s·bar). Gli schemi salvati con la sola C simulano come prima; quelli con C vuota ora usano 1,5 dm³/(s·bar) tutto aperto: per ritrovare la velocità di prima basta scrivere 20 % nell'apertura.
- Portata nominale Qn su valvole distributrici, filtri, riduttori, valvole logiche e di regolazione e motore pneumatico: se la conduttanza C è vuota, la simulazione la ricava da Qn (6 bar a monte, 5 bar a valle) con la formula ISO 6358. Corretto il suggerimento della conduttanza: C ≈ Qn / 260, non Qn / 600.
- Apertura della vite dell'ammortizzo in percentuale (0–100 %); i valori già scritti come frazione restano validi e compaiono in %.
- Cilindri: nuovi parametri «Attrito statico (di primo distacco)», per lo spunto da fermo, e «Angolo di montaggio», che aggiunge il peso della massa mobile lungo l'asse (90° stelo verso l'alto, −90° verso il basso).

## 0.18.2 · 2026-11-25

- Valvole a 5 vie (5/2 e posizioni esterne delle 5/3): nelle caselle compare il simbolo della bocca chiusa sullo scarico che non lavora (5 col comando 14, 3 col comando 12), come vuole la ISO 1219-1.
- I numeri delle bocche stanno accanto al tratto tra simbolo e porta (a destra per le porte in alto e in basso, sopra per quelle laterali), dove le linee collegate non li coprono.

## 0.18.1 · 2026-11-25

- Un clic sulla sezione già attiva della barra a sinistra nasconde la palette, un altro clic la riapre; la scelta resta salvata nel browser.
- Scegliendo Elettrico o Blocchi nella barra a sinistra la sezione resta evidenziata anche quando la palette non scorre fino in cima al gruppo.

## 0.18.0 · 2026-11-25

- Simboli pneumatici ricontrollati sulla ISO 1219-1 e sugli esempi di schema delle ISO 1219-2 e 1219-3: pilotaggi, elettropiloti e motore pneumatico con il triangolo vuoto dell'aria (quello pieno indica l'olio); triangoli del motore rivolti verso l'interno.
- Alimentazione disegnata come triangolo vuoto con la punta sulla linea, senza cerchio; molla pneumatica di ritorno nel suo riquadro con il triangolo.
- Non ritorno, non ritorno pilotata, regolatore di flusso unidirezionale, valvola selettrice e scarico rapido: la sfera ora è appoggiata dentro la sede a V, orientata secondo il verso di passaggio libero; lo scarico rapido ha anche la sede verso lo scarico 3.
- Riduttore di pressione e gruppo FRL: freccia in linea con le porte (valvola normalmente aperta) e molla regolabile; gruppo FRL e regolatore di flusso unidirezionale racchiusi dalla cornice a tratto e punto dei componenti montati in un unico corpo.
- Filtro con separatore e scarico manuale, lubrificatore con il tubo di pescaggio, come negli esempi della ISO 1219-2.
- Valvola limitatrice: pilotaggio sul lato opposto alla molla. Valvola di sequenza: molla di taratura regolabile. Cilindro a semplice effetto: molla a tutta altezza e sfiato in atmosfera disegnato col triangolo al posto del tappo.
- Nuova pagina «Catalogo dei simboli» (menu File e finestra delle Novità): tutti i componenti con simbolo, descrizione, lettura del simbolo e porte, più i comandi delle valvole.
- Sigla e descrizione dei componenti vanno sul lato del simbolo libero dalle connessioni, così non coprono le linee; si possono trascinare dove si vuole e un doppio clic le rimette al loro posto.

## 0.17.0 · 2026-11-25

- Interfaccia riorganizzata in due modalità, Disegno e Simula, scelte con l'interruttore al centro della barra in alto.
- Barra in alto più leggera: i comandi dei progetti sono nel menu File, taglia/copia/incolla nel menu Modifica.
- Palette a icone su due colonne, con una barra laterale che porta a componenti pneumatici, elettrici, blocchi salvati e foglio.
- Ruota, Specchia, Duplica ed Elimina compaiono in una barra sopra la selezione; zoom, Adatta e Mostra sono in basso a destra del foglio.
- Il bollino di validazione apre l'elenco dei problemi, così il pannello delle proprietà usa tutta l'altezza.
- In Simula il diagramma delle fasi ha una fascia fissa in basso, insieme a Pausa, Ricomincia, velocità e tempo.

## 0.16.0 · 2026-11-25

- Diagramma delle fasi in simulazione: il pulsante «Diagramma» mostra la corsa dei cilindri e lo stato di bobine, lampade e contatti dei relè, nel tempo o per passi del ciclo.

## 0.15.0 · 2026-11-25

- Quattro esempi elettropneumatici nel menu Esempi: marcia e arresto con autoritenuta, ciclo automatico A+ A− con finecorsa elettrici, sequenza A+ B+ B− A− con relè di memoria, sosta a fine corsa con temporizzatore e pressostato.
- Nuova guida all'elettropneumatica (docs/elettropneumatica.md) con la spiegazione degli esempi.

## 0.14.0 · 2026-11-25

- Il circuito elettrico si simula nell'editor: pulsanti, interruttori e finecorsa senza cilindro si azionano con un clic sul disegno o dal pannello, i fili sotto tensione diventano rossi, i contatti si chiudono, bobine e lampade si accendono.
- I solenoidi comandati da una bobina seguono il circuito elettrico e non si azionano più a mano; relè e temporizzatori mostrano lo stato e il tempo che manca.
- Cortocircuiti e relè che continuano a commutare da soli vengono segnalati nel pannello di simulazione.

## 0.13.0 · 2026-11-25

- Circuito elettrico di comando: nella nuova categoria «Elettrico» della palette ci sono alimentazione 24 V, pulsanti e interruttori, relè e loro contatti, temporizzatori, bobine di elettrovalvola, finecorsa elettrici, sensori di prossimità, pressostati e lampade, con i simboli CEI EN 60617.
- I fili elettrici si disegnano accanto alle linee pneumatiche, più sottili e di un altro colore; un filo non si collega a una porta pneumatica.
- Bobine, contatti, finecorsa e sensori si legano alla parte pneumatica per sigla dal pannello delle proprietà; la sigla della bobina compare accanto al solenoide della valvola.

## 0.12.0 · 2026-11-25

- Griglia più visibile: punti più grandi e più scuri, e ora compare anche sopra il foglio di disegno (non viene stampata nel PDF).

## 0.11.0 · 2026-11-25

- Ogni campo da compilare ha una descrizione al passaggio del mouse (segnalata da un «?» accanto all'etichetta): a che cosa serve il dato, come incide sul circuito e sulla simulazione, le unità accettate, se è obbligatorio e il valore usato quando resta vuoto.
- Coperti parametri e opzioni di tutti i componenti, tubi, misure standard dei cilindri, finecorsa, foglio e cartiglio, blocchi.

## 0.10.0 · 2026-11-25

- Specchia i componenti, oltre a ruotarli: «Specchia ↔» (tasto H) da sinistra a destra e «Specchia ↕» (tasto V) dall'alto in basso. Porte e linee seguono il simbolo, le scritte restano leggibili.
- Con più componenti o un blocco si specchia il gruppo intero attorno al suo centro, con le pieghe delle linee interne.

## 0.9.0 · 2026-11-25

- Copia, taglia e incolla (Ctrl+C, Ctrl+X, Ctrl+V e pulsanti nella barra): si copiano i componenti scelti con le linee tra loro, e un blocco resta un blocco. Si incolla sotto il puntatore, anche in un altro progetto o in un'altra scheda.
- Selezione a riquadro trascinando sul vuoto, con Maiusc per aggiungere alla selezione.
- La vista si sposta con Spazio+trascina o con il tasto centrale del mouse.

## 0.8.0 · 2026-11-25

- Punti di connessione: si trascina una linea sopra un'altra per diramarla, e allo stesso punto si collegano tutte le linee che servono. Il pallino prende il colore della pressione.
- «Aggiungi punto di connessione» nel pannello della linea; eliminando un punto tra due sole linee la linea si ricuce.
- Simbolo di scarico diretto in atmosfera (triangolo ISO 1219), oltre al silenziatore.

## 0.7.0 · 2026-11-25

- Blocchi: gruppi di componenti con i loro condotti, con nome e descrizione. «Unisci» (Ctrl+G) crea il blocco dalla selezione, «Dividi» (Ctrl+Maiusc+G) lo scioglie.
- Un blocco si sposta, duplica (Ctrl+D) ed elimina per intero; un secondo clic seleziona il singolo componente.
- Selezione multipla con Maiusc+clic o trascinando un riquadro con Maiusc; Ctrl+A seleziona tutto.
- Libreria «Blocchi salvati» nella palette per riusare un blocco in altri progetti.
- Filtro «Riquadri dei blocchi» in «Mostra».

## 0.6.0 · 2026-11-25

- Fogli di disegno da A4 ad A0, orizzontali o verticali, con cornice ISO 5457 e cartiglio (titolo, autore, data, numero disegno, revisione, formato).
- Scelta automatica del formato più piccolo che contiene il disegno e centratura del foglio.
- Esportazione del foglio in PDF vettoriale (pulsante PDF).

## 0.5.0 · 2026-11-25

- Ammortizzo pneumatico regolabile nei cilindri a doppio effetto e a doppio stelo: ai due fine corsa o su uno solo, con lunghezza e apertura della vite.
- Comandi di ritorno pneumatico delle valvole, con alimentazione interna (dalla porta 1) o esterna (porta 12/14).
- La linea selezionata diventa arancione e passa in primo piano; le altre si attenuano per seguirne il percorso.
- Colori delle linee per fascia di pressione e legenda in basso a destra.
- Numero di versione dell'app e finestra "Novità".

## 0.4.0 · 2026-11-25

- Comandi delle valvole ISO 1219: solenoide con valvola pilota (alimentazione interna o esterna), leva, leva con arresto, pedale, tastatore, rullo unidirezionale.
- Cilindri: misure standard ISO 6432, ISO 21287, ISO 15552 e suggerimenti di alesaggi, steli e corse normalizzati.

## 0.3.0 · 2026-11-25

- Catalogo di 25 componenti in categorie, con ricerca nella palette e valvole già configurate.
- Serbatoi, trattamento aria, valvole logiche e di blocco, regolatori, temporizzatore, finecorsa comandati dai cilindri.
- Esempio di ciclo automatico A+ A- con finecorsa.

## 0.2.0 · 2026-11-25

- Tubi con misura e lunghezza, che influenzano la simulazione.
- Punti di piega trascinabili per organizzare le linee.

## 0.1.0 · 2026-11-25

- Prima versione: editor grafico, validazione, simulazione nel browser, archivio dei progetti, pubblicazione su GitHub Pages.
