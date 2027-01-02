# Manuale d'uso di Pneutrack

Aggiornato alla versione **0.80.0**.

Questo manuale descrive i dati che si inseriscono nei componenti, come sono legati tra loro e le
regole con cui Pneutrack li usa per calcolare la simulazione. Nell'app si apre da *File* → «Manuale
d'uso…», anche senza rete. È diviso in tre parti:

| Parte | Contenuto |
|---|---|
| Questa pagina | Come si lavora con il software, convenzioni, unità di misura, come si ricavano i dati dai cataloghi |
| [calcoli.md](calcoli.md) | Il modello fisico: equazioni, formule di ogni componente, costanti del modello, metodo numerico |
| [componenti.md](componenti.md) | Riferimento di tutti i componenti: porte, opzioni, parametri, unità e valori predefiniti (generato dal catalogo) |

Altri documenti: la guida dell'interfaccia ([../interfaccia.md](../interfaccia.md)), il formato del file
([../modello-dati.md](../modello-dati.md)), il circuito elettrico di comando
([../elettropneumatica.md](../elettropneumatica.md)).

## 1. Flusso di lavoro

1. **Disegno.** Si trascinano i componenti dalla palette sul foglio e si collegano le porte con le linee.
   Una linea senza tubo è un *collegamento ideale*: le porte che unisce sono alla stessa pressione. Una linea
   con il tubo (diametro interno e lunghezza) ha un suo volume e una perdita di carico. I tubi di più linee
   si cambiano insieme: *Maiusc*+clic sulle linee, oppure un riquadro trascinato sul vuoto che le attraversa
   senza prendere componenti (vedi «Tubi» al §3).
   **Collegamento diretto.** Due componenti si collegano anche senza linea, come una valvola montata sul
   cilindro, uno strozzatore avvitato nella porta o un silenziatore sullo scarico: si sposta un componente
   finché una sua porta tocca quella dell'altro (stesso punto, rivolte una verso l'altra) e l'editor le
   collega da solo, con un messaggio; *Ctrl+Z* annulla. Vale trascinando, con le frecce, ruotando,
   specchiando, allineando o inserendo un componente. In simulazione è un collegamento ideale: le due
   porte sono lo stesso nodo, senza tubo né volume in più (vedi [calcoli.md](calcoli.md), §1).
   Allontanando i componenti il collegamento resta e torna a vedersi come una linea; per staccarlo si
   seleziona (clic accanto al punto di contatto, sul lato) e si preme *Canc*.
   **Punti di connessione.** Un punto di connessione (`junction`) divide una linea in due tratti alla stessa
   pressione. Nasce trascinando una linea sopra un'altra, dal pannello o dal menu della linea, o lasciando
   il *Punto di connessione* della palette sopra una linea. Anche un punto già sul foglio, trascinato
   sopra una linea, la divide e la incorpora al rilascio (le linee già sue restano; *Ctrl+Z* annulla).
   Non succede se la linea è già collegata al punto, è dell'altro tipo (aria o filo) o doppierebbe un
   collegamento esistente. Dal punto parte una nuova linea trascinando dall'anello attorno al pallino;
   il centro sposta il punto. Il tubo si divide in proporzione alla lunghezza disegnata.
   **Tratti iniziale e finale.** Di base una linea esce dalla porta sulla retta del tratto del simbolo
   (verticale per una porta in alto o in basso, orizzontale per una porta di lato). Ogni capo può anche
   uscire *di lato*, perpendicolare alla porta, verso la prima piega o l'altro capo: mentre si traccia la
   linea *X* cambia il capo di partenza (o, con il puntatore sopra la porta d'arrivo, quello d'arrivo); con
   la linea selezionata *X* cambia il capo più vicino al puntatore, e il pannello ha i comandi
   *Partenza ↕/↔* e *Arrivo ↕/↔*. La scelta è relativa alla porta, quindi resta giusta ruotando o
   specchiando il componente. Sui punti di connessione la linea esce già nella sua direzione. Nel file è
   `"sideFrom": true` / `"sideTo": true` sul collegamento; senza, la linea è disegnata come nelle versioni
   precedenti. Non cambia la simulazione.
   **Menu del tasto destro.** Il clic destro su un oggetto lo seleziona (se fa già parte della selezione,
   la selezione resta) e apre i suoi comandi accanto al puntatore; si apre anche da tastiera con il tasto
   *Menu* o *Maiusc+F10* sulla selezione, e si usa con frecce, *Invio* ed *Esc*. Il menu contiene solo
   comandi: sigle, parametri, tubi e stili restano nel pannello e nella finestra dei dati.
   - *Componente*: dati del componente, *Configura valvola…* / *Configura cilindro…* / *Sensori e
     finecorsa…* dove esistono, ruota, specchia, *Allinea alla griglia*, *Raddrizza le linee collegate*, taglia, copia, duplica,
     *Seleziona il blocco* (se ne fa parte), elimina.
   - *Linea*: *Aggiungi punto di connessione qui* (nel punto del clic, agganciato alla griglia, mentre il
     pulsante del pannello lo mette a metà del tratto più lungo), raddrizza, togli le pieghe,
     *Partenza* e *Arrivo* sulla retta della porta o di lato (la voce dice dove andrà il tratto), seleziona
     le linee con lo stesso tubo, elimina. Più linee selezionate: raddrizza o togli le pieghe di tutte.
   - *Più oggetti*: unisci in un blocco, seleziona le linee tra loro, *Allinea ▸* (sottomenu), specchia,
     raddrizza le linee collegate, appunti, elimina (il sottomenu ha anche *Alla griglia*). *Blocco*: dividi,
     salva nella libreria, specchia, allinea alla griglia,
     appunti, elimina.
   - *Annotazione*: richiamo e ruota (testi), *Blocca posizione*, *Porta in primo piano* / *Porta sullo
     sfondo* (cambia l'ordine tra le annotazioni dello stesso strato: i testi restano sopra i simboli, le
     forme sotto), appunti, elimina.

   **Testi su più righe.** Nel pannello di un testo, di una nota, di un richiamo e nel *Titolo* di un
   contorno di gruppo `Invio` va a capo. Le righe distano 1,25 volte il corpo del carattere; allineamento
   (a sinistra, al centro, a destra) e rotazione valgono per tutto il blocco. Nel PDF, nell'SVG e nel DXF
   ogni riga è un testo a sé. Il titolo del contorno in basso cresce verso l'alto dal bordo.
   - *Foglio vuoto*: *Incolla qui* (nel punto del clic), seleziona tutto, *Allinea tutto alla griglia*, adatta la vista, dati dello
     schema e del foglio, annulla, ripeti.
   - In *simulazione* lo schema non si modifica: il menu offre solo *Regola…* per i componenti con
     regolazioni e *Adatta la vista*.

   Ogni comando è lo stesso della tastiera, della barra sopra la selezione o del pannello, con lo stesso
   passo di *Ctrl+Z*. Il menu non cambia il formato del file.
   **Barra dei comandi.** Sotto l'intestazione c'è una barra di pulsanti con icona e nome, con lo stesso
   disegno di quella dell'editor dei simboli: *Annulla* (`Ctrl+Z`) e *Ripeti* (`Ctrl+Y`); *Taglia*, *Copia*,
   *Incolla*, *Duplica* ed *Elimina*; *Seleziona tutto* e *Dati* (la finestra del componente, come il doppio
   clic); *Ruota* (`R`), *Specchia ↔* (`H`) e *Specchia ↕* (`V`); *Su griglia* (`G`) e gli allineamenti:
   bordi a sinistra, centri sulla stessa verticale, bordi a destra, in alto, centri sulla stessa orizzontale,
   in basso, *Distribuisci ↔* e *Distribuisci ↕*. Il suggerimento dice cosa fa il pulsante e il suo tasto. I
   pulsanti che non si possono usare sono spenti: gli allineamenti vogliono almeno 2 componenti selezionati
   (3 per distribuire), *Dati* un componente solo. Con la finestra stretta restano solo le icone. In
   *Simula* la barra non c'è, perché lo schema non si modifica. Questi comandi prima erano nel menu
   *Modifica* e nelle frecce ↶ ↷ dell'intestazione, che non ci sono più. Anche la barra sopra la
   selezione e i pulsanti dello zoom in basso a destra usano le stesse icone.
   **Allinea alla griglia.** Porta il centro dei simboli sul nodo più vicino della griglia di aggancio
   (passo 1M = 10 unità dello schema; i puntini visibili sono ogni 2M). Ogni porta di ogni simbolo dista dal
   centro un multiplo di 1M, in ogni rotazione e specchiatura, quindi con il centro sul nodo **anche le porte
   cadono sui nodi** e due porte allineate si collegano con un tratto dritto. Agisce sui simboli selezionati
   (uno, più, un blocco); **senza selezione su tutti i simboli del foglio corrente** (gli altri fogli non
   cambiano). Le pieghe delle linee tra i simboli mossi si arrotondano allo stesso modo, quindi i tratti
   dritti restano dritti; le linee verso i simboli non mossi perdono i gradini di un passo, come dopo uno
   spostamento a mano. Testi, forme e numeri delle porte non si spostano (i testi usano il mezzo passo).
   Si trova nella barra dei comandi (*Su griglia*: il suggerimento dice «Allinea tutto alla griglia» senza
   selezione), nella barra sopra la selezione, nel pannello di più componenti, nel menu del tasto destro
   (componente, blocco, *Allinea ▸* di più oggetti, foglio vuoto per tutto il foglio) e con il tasto *G*.
   È un solo passo di *Ctrl+Z*. Serve soprattutto per gli schemi salvati con versioni precedenti o importati,
   dove un simbolo può essere fuori griglia: trascinare o spostare con le frecce sposta di passi interi e
   quindi conserva lo scarto. Il file non cambia formato e la simulazione non cambia.
   **Rotazione e specchiatura** tengono la griglia: un simbolo ruota e si specchia attorno al suo centro e le
   porte restano sui nodi; se il simbolo era fuori griglia, dopo la rotazione o la specchiatura il centro
   torna sul nodo più vicino (anche per un gruppo specchiato, senza cambiare le distanze tra i simboli).
   **Foglio di disegno.** Nella finestra *Schema e foglio* si sceglie il formato: A4, A3, A2, A1, A0
   (ISO 216) o i formati allungati **A4x3** (297 × 630 mm) e **A4x5** (297 × 1050 mm), che hanno la
   larghezza di un A4 e servono per schemi lunghi e bassi. La cornice (squadratura) sta a 10 mm dal
   bordo del foglio su tutti i lati, in ogni formato; il cartiglio è nell'angolo in basso a destra.
   *Formato adatto al disegno* sceglie il formato più piccolo (per area) che contiene lo schema,
   allungati compresi. Il PDF esce della misura del formato scelto. Il formato non cambia la simulazione.
   **Scala del foglio.** Nella stessa finestra *Scala* dice quanto è grande il disegno rispetto al foglio:
   100 % è la misura normale dei simboli, costruiti sul modulo M (ISO 1219, M = 10 unità dello schema,
   circa 3,3 mm sulla carta a 100 %). I pulsanti danno 50, 100, 150 e 200 %; nel campo si scrive anche un
   valore libero, in percentuale da 10 a 1000 % («75», «12,5 %») o come rapporto («1:2», «2:1»). A 50 %
   simboli, linee, tubi e griglia escono a metà misura e nel foglio entra il doppio di schema per lato; a
   200 % il contrario. L'aggancio alla griglia segue la scala, perché la griglia resta di 20 unità dello
   schema. **I testi non scalano**: sigle, descrizioni, numeri delle porte, sigle dei finecorsa, misure dei
   tubi, nomi dei blocchi, annotazioni di testo, cornice, cartiglio e distinta sul foglio restano della
   loro misura in mm. Le lettere che fanno parte del disegno di un simbolo (per esempio nei simboli
   personalizzati) seguono il simbolo. La scala vale per tutto il foglio, si salva nei dati del foglio
   (`"scale"`, vedi [../modello-dati.md](../modello-dati.md)) e compare nel cartiglio accanto al formato
   («A3 orizzontale · 1:2»). Stampa, PDF, SVG e DXF la rispettano: il foglio esce sempre nella sua misura
   in mm, con il disegno alla scala scelta. Cambiando scala il foglio si ricentra sul disegno; *Formato
   adatto al disegno* sceglie il formato alla scala impostata. Gli schemi salvati prima, senza scala, si
   aprono a 100 % come prima. La scala è solo grafica: **la simulazione non cambia** (pressioni, portate,
   tubi e corse non dipendono dalla misura del disegno).
2. **Dati.** Doppio clic sul simbolo (o *Invio*) apre la finestra del componente: a destra i parametri,
   divisi in *dati di catalogo* e *parametri di simulazione*. Un campo vuoto usa il valore predefinito
   indicato in [componenti.md](componenti.md). Il valore si scrive con l'unità (`6 bar`, `32 mm`,
   `400 Nl/min`); un'unità sbagliata (per esempio un alesaggio in bar) segna il campo in rosso.
   **Configuratore di cilindri e attuatori.** *Configura cilindro…* (*Configura attuatore…* per pinze, rotanti e
   motori) sceglie la variante: al centro la famiglia (con stelo, senza stelo, pinza, rotante, motore), il
   funzionamento, la presa della pinza e il pistone magnetico; a sinistra il lato posteriore (ammortizzo,
   avanzamento a molla, stelo passante, corsa regolabile), a destra il lato anteriore (ammortizzo, ritorno a
   molla). Una scelta non possibile è spenta e il suggerimento dice perché. **Le misure non sono nella finestra**:
   alesaggio, corsa, riduzione della corsa e carico costante stanno nei dati del componente. Cambiando famiglia, un dato obbligatorio che manca parte dal valore della palette.
   **Misure dei simboli.** Tutti i simboli pneumatici sono in misura ISO 1219 (modulo M = un quadretto della griglia),
   anche negli schemi già salvati: per esempio il cilindro è 9M × 4M, il compressore ha il cerchio di 6M e la valvola AND
   è 8M × 4M. Aprendo uno schema salvato prima della 0.77 i collegamenti restano tutti e la simulazione non cambia, ma
   gli attacchi possono essere più vicini o più lontani e un simbolo può coprire una linea: in quel caso va spostato.
   Cambiano lato gli attacchi di: riduttore pilotato (12 in basso), valvola limitatrice (3 in alto), moltiplicatore di
   pressione (2 in basso), non ritorno pilotata (21 in basso), scarico rapido (3 a destra), rubinetto a tre vie (2 a
   sinistra), cilindro con bloccaggio (L a destra) e motore (1 in alto). La norma non ha un simbolo pronto per filtro
   doppio in serie, temporizzatore pneumatico, basetta ed eiettore con soffio: sono composti con i suoi elementi. I
   simboli elettrici seguono la IEC 60617.
   Lo scarico rapido si sceglie, alla voce *Scarico*, con l'attacco 3 o con il silenziatore incorporato. Il *gruppo FRL con
   valvola d'ingresso* ha una 3/2 manuale con arresto: in simulazione un clic la chiude e scarica l'impianto.
   **Trattamento dell'aria.** *Configura trattamento aria…* (nei dati del componente o con il tasto destro) sceglie
   la variante di filtri, separatori, essiccatore, scambiatori di calore, lubrificatore e gruppi FRL: a sinistra la
   famiglia, il tipo, lo scarico della condensa e le parti del gruppo, a destra l'anteprima e gli avvisi. Sotto ci
   sono i dati, divisi tra quelli che entrano nel calcolo e quelli per la distinta, e una **prova**: con la pressione
   e la portata dei cursori mostra la caduta di pressione (o l'uscita del gruppo) con la formula della simulazione.
   *Portate d'esempio* compila attacchi, grado di filtrazione, portata e caduta della prova dalle schede Festo MS6N:
   sono esempi, per un altro costruttore vanno sostituiti. Cambiando tipo restano pressione massima e taratura; la
   portata si svuota, perché era dell'altro pezzo. Un gruppo senza valvola, manometro e lubrificatore è un filtro
   riduttore. Il riduttore ha sempre lo scarico della sovrapressione: in un componente senza scarico la finestra avvisa
   che cambia. Filtro con indicatore di intasamento, filtro doppio e gruppo semplificato non sono nella finestra: si
   trovano nella palette.
   **Misura, segnalazione e convertitori.** *Configura strumento…* (nei dati del componente o con il tasto destro)
   sceglie tra convertitori, pressostato regolabile, manometri, misuratore e indicatore di portata, termometro e
   indicatori, con i simboli del file `TRATTAMENTO ARIA`. Nel convertitore si scelgono la grandezza (P pressione, F
   portata, T temperatura, G posizione, S velocità, W forza, L livello) e l'uscita: a scambio, analogica o digitale.
   Posizione, velocità e forza si leggono dal cilindro indicato. Il cursore della prova mostra che cosa darebbe
   l'uscita. In simulazione il valore e il segnale compaiono accanto alla sigla e tra le misure; l'uscita a scambio
   aziona i contatti che indicano il convertitore nel dato *Azionato da*, mentre i segnali analogici e digitali si
   vedono soltanto. L'indicatore di portata e il convertitore di livello sono solo grafica e la temperatura è sempre
   20 °C. Il pressostato elettronico e il sensore di pressione degli schemi già salvati restano come sono: aprendo il
   configuratore diventano convertitori di pressione con gli stessi dati.

   **Profilo di forza.** Ogni cilindro ha il suo: nella finestra dei dati (doppio clic) la scheda *Profilo di forza*,
   accanto a *Dati*, descrive una forza che cambia lungo la corsa, al posto del carico costante. I punti si
   scrivono in tabella (posizione dal fondello in mm, forza in N) o si trascinano nel grafico. *La forza agisce*
   dice come: **nei due versi** (peso, molla: frena l'uscita e aiuta il rientro), **solo in uscita** (pressare,
   tagliare) o **solo in rientro** (tirare). Con un verso solo è una resistenza, sempre positiva: non spinge lo
   stelo. La linea verde è la spinta netta da fermo alla *pressione di confronto*, che serve solo al grafico e non
   si salva; se il profilo la supera, la scheda dice dove si ferma lo stelo. In moto la spinta è minore: serve
   margine. Il grafico mostra anche le quote di sensori e finecorsa. Se la corsa si accorcia e un punto resta
   fuori, *Adatta alla corsa* taglia il profilo tenendo la forza che aveva a quella quota.

   **Sensori e finecorsa.** Nella finestra dei dati del cilindro (doppio clic) la scheda *Sensori e
   finecorsa* elenca in una tabella gli elementi dello schema che il cilindro aziona: finecorsa elettrici,
   sensori di prossimità, valvole con comando meccanico (rullo, tastatore, leva unidirezionale, lato per
   lato) e strozzatori a rullo. Per ogni elemento si sceglie la quota (fine corsa in rientro, fine corsa in
   uscita o una quota in mm dal fondello, con la percentuale della corsa), il verso per la leva
   unidirezionale a una quota intermedia e, per i sensori, il campo di rilevamento (±). Sopra la tabella un
   righello mostra le quote sulla corsa; una quota oltre la corsa si segna in rosso. *+ Aggiungi elemento*
   propone prima gli elementi liberi, poi quelli già su un altro cilindro (che passano a questo: un elemento
   è azionato da un solo cilindro). Le modifiche arrivano subito negli elementi: *OK* le tiene in un solo passo di
   annulla, *Annulla* le scarta. Nelle opzioni dell'elemento il collegamento si legge («C1 a 80 mm dal fondello
   (40 %)») e si modifica con *Modifica nel cilindro C1…*; un elemento non collegato ha *Collega a un cilindro…*,
   che lo collega a fine corsa in uscita e passa alla scheda del cilindro scelto. *Torna a* riporta ai dati
   dell'elemento. La scheda c'è in tutti i cilindri, anche quelli fuori dal configuratore (con bloccaggio, a
   soffietto, a membrana). Un cilindro che sta su un altro foglio apre solo questa scheda.
   **Impulso o mantenuto.** A una quota in mm si sceglie anche come commuta l'elemento. *Impulso al passaggio*:
   solo mentre la camma gli passa sopra (±2 mm). *Mantenuto oltre, in uscita* o *in rientro*: resta commutato per
   tutta la corsa oltre il punto e si rilascia al ritorno, 1 mm prima della quota (il rilascio si può cambiare).
   Nella realtà serve una camma lunga quanto il tratto oltre il punto. Il righello mostra il tratto con una fascia
   e la sigla accanto al simbolo finisce con `>` (uscita) o `<` (rientro), per esempio `C1@60>`.
   La *leva unidirezionale* chiede sempre la direzione d'intervento; mantenuta, tiene anche a stelo fermo e si
   rilascia quando lo stelo inverte. Negli schemi precedenti può mancare la direzione: la leva scatta nei due
   versi, come prima, con un avviso. Il sensore reed non si può mantenere: per tenere il segnale si usa un relè.
   Attenzione: un finecorsa mantenuto continua a pilotare, e su una valvola bistabile blocca il comando opposto.
   Lo *strozzatore a rullo* a una quota va mantenuto, altrimenti frena solo per 4 mm.
   **Convertitori del cilindro.** Sotto, la stessa scheda elenca i convertitori di posizione, velocità e forza che
   leggono il cilindro. Non intervengono a una quota: misurano sempre. Per ognuno si cambia la soglia e l'isteresi
   (uscita a scambio) o l'inizio e il fondo scala (analogica e digitale). Un convertitore legge un solo cilindro; un
   cilindro può averne più di uno. Un avviso dice se la soglia di posizione è oltre la corsa o se il fondo scala è
   più corto della corsa. Pressione, portata e temperatura si leggono dalla linea e non sono in questo elenco.
3. **Validazione.** Mentre si disegna, lo schema viene controllato. Gli **errori** (porta di lavoro non
   collegata, sorgenti a pressioni diverse sulla stessa linea, alimentazione che scarica direttamente,
   pressione oltre la `max_pressure` di un componente, finecorsa che indica un cilindro inesistente,
   cortocircuito elettrico...) impediscono la simulazione. Gli **avvisi** (nessuna alimentazione,
   pilotaggio che non riceve mai pressione, taratura fuori dal campo di regolazione...) la lasciano partire.
4. **Simulazione.** *Simula* compila lo schema in una rete fisica (vedi [calcoli.md](calcoli.md)) e la fa
   avanzare nel tempo. Si azionano pulsanti, leve e solenoidi con un clic, si leggono pressioni, posizioni,
   velocità, tempi di corsa, consumo d'aria e la portata dei misuratori di portata (Nl/min accanto alla
   sigla e tra i *Valori*, negativa quando l'aria va da 2 verso 1), e si cambiano le regolazioni (riduttori, strozzatori, viti
   di ammortizzo, ritardi) mentre il circuito gira.

   **Perdite d'aria e scarichi.** Il circuito si considera a tenuta finché non si mettono le perdite: il campo
   *Perdita d'aria* nel pannello di una linea (raccordi che non tengono) o un *Silenziatore con strozzatore
   regolabile* collegato a una linea in pressione. Si danno come diametro equivalente del foro. In
   simulazione la perdita di una linea pulsa in arancione sullo schema (il segno a metà linea non va nel
   PDF) e tra le *Misure* compaiono le *Perdite* (portata, aria persa e quota dell'aria consumata) e il
   *Consumo a riposo*: la portata dalle alimentazioni con i cilindri fermi, che a impianto a tenuta va a
   zero. Silenziatore e scarico sono liberi finché non si dà loro una portata nominale, un diametro o una
   conduttanza; i due componenti con lo strozzatore regolabile hanno l'apertura che si cambia con il
   cursore. Quelli con un dato mostrano i loro Nl/min accanto alla sigla e nelle *Misure* sotto *Scarichi
   in atmosfera*. Le perdite interne dei componenti (guarnizioni, valvole) non sono simulate. Il modello è
   in [calcoli.md](calcoli.md), §3a.

### Dove si salvano i progetti: cartella di lavoro e file .pneutrack

**Salva e Salva con nome.** *Salva* (`Ctrl+S`) su uno schema nuovo chiede prima il nome, proponendo quello
dello schema; su un progetto già salvato salva e basta (poi le modifiche si salvano da sole). *Salva con
nome…* (`Ctrl+Maiusc+S`) crea un nuovo progetto con il nome scelto: da lì si lavora su quello, e il
progetto di prima resta com'era all'ultimo salvataggio. Il nome del progetto aperto non si può riusare
(basta *Salva*); il nome di un altro progetto sì, ma non lo sostituisce: se ne crea un secondo e la finestra
lo dice.

**Lo stesso progetto in due schede.** Se il progetto è aperto anche in un'altra scheda, quella senza modifiche in
corso si aggiorna da sola. Se invece è cambiato in entrambe (o su un altro computer, con la cartella di lavoro),
Pneutrack non sovrascrive niente e chiede: *Salva la mia come copia* tiene entrambe le versioni, *Apri l'altra versione*
carica quella salvata (con *Ctrl+Z* si torna alla propria), *Sovrascrivi con la mia* tiene solo la propria.

I file di Pneutrack hanno l'estensione **`.pneutrack`** (il contenuto è JSON). *Esporta file .pneutrack* scarica lo
schema aperto; *Importa file…* apre i `.pneutrack` e anche i file delle versioni precedenti (`.pneu.json`,
`.json`). Con l'app installata da Chrome o Edge un doppio clic su un `.pneutrack` lo apre in Pneutrack.

Senza altro, i progetti restano nella memoria del browser, solo su quel computer e quel browser. Con
**Chrome o Edge su computer** (app installata o pagina) si può scegliere una **cartella di lavoro**:
*File* → «Scegli cartella di lavoro…», oppure il pulsante nella finestra *Progetti*.

- Ogni progetto diventa un file `Schemi/<nome>.pneutrack` nella cartella; accanto c'è `pneutrack-cartella.json`
  (formato e versione della cartella). Rinominare un progetto rinomina il file; due progetti con lo stesso
  nome diventano `Nome.pneutrack` e `Nome-2.pneutrack`. Si possono salvare copie della cartella o metterla su un disco
  condiviso.
- **Eliminare** un progetto lo sposta in `Schemi/Eliminati`: il file non si cancella.
- Alla scelta della cartella i progetti del browser vengono **copiati** (ogni copia si rilegge per
  verificarla) e restano anche nel browser. Un progetto già copiato ed eliminato nella cartella non torna;
  uno più recente nella cartella non si sovrascrive.
- Uno schema esportato (`.pneutrack`, `.pneu.json`) messo a mano in `Schemi` compare tra i progetti; al primo
  salvataggio diventa un file `.pneutrack` di progetto.
- All'avvio il browser può chiedere di nuovo il permesso sulla cartella: compare una barra con
  *Riconnetti*. Scegliendo «Consenti sempre» non lo chiede più. Finché non si riconnette, e se la cartella
  non risponde (disco scollegato), si salva nel browser e lo stato in alto dice «Salvato solo nel
  browser»; il progetto torna nella cartella al primo salvataggio riuscito o alla riconnessione.
- *Usa la memoria del browser* (finestra *Progetti*) smette di usare la cartella: i file restano lì.
- Una cartella creata da una versione più nuova di Pneutrack si apre in sola lettura.
- Due finestre aperte sullo stesso progetto: vale l'ultimo salvataggio, come prima.

- **Librerie**: la libreria dei blocchi e «Le mie valvole» stanno in `Librerie/blocchi.json` e
  `Librerie/valvole.json`. I **componenti** dell'editor dei simboli sono un file ciascuno,
  `Librerie/<nome>.cmptrack`, e i **simboli** `Simboli/<nome>.sbltrack` (vedi «Editor dei simboli grafici»).
  L'editor dei simboli usa la cartella scelta nell'editor degli schemi, se il permesso c'è. L'app le allinea all'avvio, ogni pochi secondi e quando la finestra torna in primo
  piano: un simbolo, blocco o valvola cambiato o tolto da una parte sola (browser o file, per esempio da un
  altro computer sulla stessa cartella) prende quella modifica; cambiato da tutte e due, vince il browser.
  Le modifiche fatte senza cartella si portano nella cartella alla riconnessione. Un file di libreria
  rovinato o di una versione più nuova non si tocca. **Cancellare a mano** un file di `Librerie` (o tutta
  la cartella) svuota quella libreria anche nell'app, e il file non si ricrea finché non si salva un nuovo
  elemento; le librerie vuote non hanno file. Su Windows il file cancellato resta nel Cestino.
  Per simboli e componenti vale lo stesso, un file alla volta: un `.sbltrack` o `.cmptrack` messo a mano nella
  cartella entra nell'app, uno cancellato a mano toglie quell'elemento; un elemento tolto nell'app sposta il suo
  file in `Simboli/Eliminati` o `Librerie/Eliminati`. Due file con lo stesso nome di elemento: vale il primo in
  ordine alfabetico, l'altro si ignora. Il vecchio `Librerie/simboli.json` (fino alla 0.66) non si legge più da
  solo: si carica con *Importa…* nell'editor dei simboli.
- **Esportazioni e simboli**: con la cartella scelta, *Esporta* (PDF, SVG, DXF, `.pneutrack`, distinta)
  apre la finestra «Salva» del sistema nella sottocartella `Esportazioni`, e nell'editor dei simboli
  *Esporta file…*, *Esporta SVG* ed *Esporta archivio…* nella sottocartella `Simboli` (un `.sbltrack` salvato lì
  entra tra i simboli); nome e posto si possono
  cambiare. Senza cartella i file si scaricano come prima.

Safari, Firefox e iPad non permettono di scegliere una cartella: lì si usano la memoria del browser ed
*Esporta*.

### Editor dei simboli grafici

*File* → «Editor dei simboli grafici ↗» apre in un'altra scheda una pagina per **disegnare simboli**, anche
senza rete. È solo grafica: i simboli si mettono negli schemi e si collegano con le linee, ma non hanno un
comportamento in simulazione.

- Si lavora in **M**, il modulo della ISO 1219-1 (1M = 2 mm), con la linea di 0,1M. La griglia ha il passo
  scelto in alto (0,5M di base); l'origine è la croce azzurra.
- Una **forma piena** (cerchio, triangolo, punta di freccia, rettangolo) si disegna senza contorno: la sua misura
  è quella esterna, come le quote della norma. I punti di giunzione misurano
  quindi 0,75M tra le linee (8.2.1) e 0,5M dentro un simbolo (8.2.2), anche nello schema.
- Nello schema le linee dei simboli e i collegamenti sono spessi 0,1M (8.1.1), come nell'editor. Restano più
  spessi le linee con un tubo (seguono il diametro) e, a schermo, quelle in pressione.
- **Barra dei comandi** sotto l'intestazione, con i comandi più usati e il loro tasto nel suggerimento:
  *Annulla* (`Ctrl+Z`) e *Ripeti* (`Ctrl+Y`); *Taglia* (`Ctrl+X`), *Copia* (`Ctrl+C`) e *Incolla* (`Ctrl+V`); *Duplica* (`Ctrl+D`) ed *Elimina* (`Canc`); *Seleziona tutto*
  (`Ctrl+A`); *Unisci* (`Ctrl+G`) e *Dividi* (`Ctrl+Maiusc+G`); *Ruota 90°*, *Ruota 45°*, *Specchia ↔*, *Specchia ↕*; *Su griglia* (allinea alla griglia,
  `Maiusc+G`); *Riduci* (`−`), *Ingrandisci* (`+`) e *Adatta* (`0`, inquadra tutto il disegno); infine il
  *Passo griglia*. Un pulsante è spento quando il comando non si può usare (per esempio Ruota senza
  selezione). Gli stessi comandi restano in *Proprietà*.
- Strumenti a sinistra, come pulsanti con icona (nome e tasto nel suggerimento, lettera del tasto nell'angolo): selezione (`V`), mano (`Spazio`), linea a più punti (`L`: clic per i punti, doppio
  clic o `Invio` per chiudere), rettangolo (`R`), cerchio (`C`), arco (`O`: centro, inizio, fine), triangolo
  equilatero (`G`), freccia (`A`) e testo (`T`).
- **Freccia**: si disegna trascinando dalla coda alla punta ed è una forma sola. In **Proprietà** si
  cambiano coda e punta, la lunghezza (la coda resta ferma), l'altezza della punta (1M di base, apertura 30°),
  punta piena o vuota e la doppia punta (freccia nei due versi).
- **Testo**: con lo strumento testo si fa clic sul foglio e si scrive nella casella che compare lì; `Invio`
  o un clic altrove conferma, `Maiusc+Invio` va a capo, `Esc` annulla. Il testo è alto 1,25M (2,5 mm, come
  vuole la norma) e le righe distano 1,4 volte l'altezza (1,75M, scrittura tipo B della ISO 3098-1). Per
  cambiarlo: doppio clic sul testo, oppure si seleziona e si preme `Invio`. In **Proprietà** il testo si
  scrive in una casella su più righe (lì `Invio` va a capo) e l'**allineamento** mette x a sinistra, al
  centro o alla fine delle righe; x e y sono sulla linea di base della prima riga. Ruotando o specchiando
  il disegno il testo si sposta con il suo punto e resta orizzontale. Nello schema ogni riga del simbolo
  personalizzato è un testo a sé (anche nel DXF).
- La scheda **Elementi ISO** a destra ha le 178 figure della ISO 1219-1, sezione 8 (linee, cornici,
  frecce, segni di comando…), con le quote della norma e il punto di inserimento nella nota: un clic
  sull'elemento e uno sul foglio per inserirlo. Si cerca per clausola, codice (es. `2172V1`) o nome.
  **Ogni elemento è un oggetto unico**, anche se è fatto di più forme: un clic su una sua parte lo
  seleziona tutto (in *Proprietà* compare «Elemento unico»), e si sposta, ruota, specchia, duplica ed elimina
  tutto insieme; la selezione a riquadro lo prende solo se è dentro per intero. Non si scompone: per
  cambiarne una parte lo si elimina e si ridisegna con gli strumenti (nemmeno *Dividi* lo spezza). Le forme disegnate a mano restano
  separate. Unica eccezione l'8.5.25 (aree contrapposte, 2177V1): i due rettangoli si inseriscono come forme
  separate, perché la loro posizione segue la larghezza della valvola e va adattata uno per uno. Nei disegni salvati prima della versione 0.54.0 le frecce fatte di linea più punta diventano da
  sole una freccia unica; gli altri elementi inseriti allora restano forme separate.
- **Proprietà** cambia quote, tratteggio e riempimento della forma selezionata (di una linea, come le
  8.1.1, 8.1.2 e 8.1.3, gli estremi e la **lunghezza**: l'inizio e la direzione restano, si sposta la fine;
  su una linea a più punti cambia l'ultimo tratto), e specchia, ruota di 90° o di 45°
  (in senso orario, attorno al centro della selezione), allinea alla griglia, duplica (`Ctrl+D`) o elimina (`Canc`). **Controlli** segnala le quote fuori dalla griglia di 0,125M e i
  testi di altezza diversa da 2,5 mm: aiuta, ma non sostituisce la verifica sulla norma.
- **Allinea alla griglia** (*Proprietà*, o `Maiusc+G`): sposta le forme selezionate sul nodo più vicino del
  *Passo griglia* scelto in alto; senza selezione, «Allinea tutto alla griglia» vale per tutto il disegno.
  Le forme **si spostano senza deformarsi**: ognuna, o ogni elemento ISO inserito (le sue forme insieme), si
  sposta del poco che porta sul nodo il suo punto di riferimento (il primo punto di una linea o di una
  freccia, l'angolo in alto a sinistra di un rettangolo, il centro di cerchi e archi, l'inizio di un testo).
  Le quote della norma restano quindi quelle; un cerchio di raggio 1,5M, per esempio, ha il centro sul nodo
  e non il bordo. Le porte vanno sempre sui nodi di 1M, anche con un passo più fine. Un solo passo di
  *Ctrl+Z*.
- **Unisci e Dividi** (barra in alto, `Ctrl+G` e `Ctrl+Maiusc+G`, o i pulsanti in *Proprietà*): si
  selezionano due o più parti (elementi ISO, forme disegnate a mano, altre unioni) e *Unisci* ne fa
  un'**unione**, che da quel momento si seleziona con un clic, si sposta, ruota, specchia, allinea alla
  griglia, duplica, copia ed elimina tutta insieme (in *Proprietà* compare «Unione»). Le forme non si
  spostano e non cambiano: quote in M, tratteggio, riempimento e movimento (parti mobili) restano quelli di
  prima. *Dividi* scioglie l'unione selezionata e riporta le parti **come erano prima di Unisci**: gli
  elementi ISO restano elementi unici, e se si erano unite delle unioni tornano quelle (le unioni si
  possono annidare, *Dividi* toglie un livello per volta). Un elemento ISO da solo non si divide. **Le
  porte non entrano nelle unioni**, come negli elementi ISO: restano sui nodi di 1M e con il loro numero, e
  spostando un'unione non la seguono. Con *Allinea alla griglia* l'unione si sposta tutta dello stesso
  passo, quindi le distanze tra le parti restano. Unire e dividere si annullano con *Ctrl+Z*. Un'unione
  incollata o duplicata resta un'unione, distinta dall'originale. Nel file l'unione è un campo in più
  delle forme: i simboli salvati prima si aprono uguali, e nello schema e in simulazione il simbolo si
  disegna e si muove come prima.
- **Copia e incolla tra simboli** (`Ctrl+C`, `Ctrl+X`, `Ctrl+V`, o i pulsanti *Copia*, *Taglia* e *Incolla* nella barra in alto e in
  *Proprietà*): si copiano le forme selezionate, si apre un altro simbolo (dall'archivio, da file o con
  *Nuovo*) e si incollano. Gli appunti restano nella memoria del browser: valgono anche dopo aver aperto un
  altro simbolo, ricaricato la pagina o in un'altra scheda; passano anche dagli appunti del sistema, per
  copiare da un browser all'altro. Le forme incollate **restano in M con le stesse coordinate**: vanno nello
  stesso punto dell'originale, così le quote ISO restano. Se lì c'è già la stessa copia (incolla nello stesso
  simbolo o più volte) si spostano di 1M in basso a destra per volta, e le porte restano sui nodi di 1M.
  Un elemento ISO resta un elemento unico; tratteggio, riempimento e movimento (parti mobili) restano. Una
  porta con un numero già presente nel simbolo prende il primo numero libero (ISO 5599: ogni numero una volta
  sola), e il messaggio in alto lo dice. Il passo casella e la corsa sono del simbolo, non delle forme: non
  si copiano. Un incolla si annulla con *Ctrl+Z*. Nelle caselle di testo `Ctrl+C`/`Ctrl+V` copiano il testo
  come sempre.
- **Rotazione di 90° e specchiatura sulla griglia**: il centro attorno a cui si ruota è il nodo più vicino al
  centro della selezione (per lo specchio basta il mezzo passo), quindi ciò che era sui nodi resta sui nodi;
  con porte selezionate si usa la griglia di 1M. La selezione può spostarsi di mezzo passo al massimo. La
  rotazione di 45° gira attorno al centro esatto, perché a 45° i nodi non tornano comunque sui nodi.
- **Porte** (`P`): un clic sul foglio mette una porta sul nodo di 1M più vicino. È il punto da cui partono le
  linee dello schema. Il numero (ISO 5599: 1, 2, 3, 4, 5, 10, 12, 14, 81, 82, 84; per gli attuatori A, B, L)
  è proposto in ordine e si cambia in **Proprietà**, con il tipo (alimentazione, utilizzo, scarico,
  pilotaggio) e il lato da cui esce la linea. Il numero compare accanto alla porta, nell'editor e sullo
  schema. **Controlli** dà errore se due porte hanno lo stesso numero, se il numero non è previsto o se la
  porta non sta su un nodo di 1M, e avvisa se una porta non tocca il disegno.
  **Lato della porta.** La linea dello schema esce dalla porta per un passo nel verso scelto, poi piega. Il lato
  giusto è quello che **prosegue il tratto** del disegno verso l'esterno: per un tratto verticale che scende dalla
  casella, «verso il basso»; per una porta sul bordo di una forma, il lato fuori dalla forma. **Controlli** avvisa
  se una porta esce dentro una forma chiusa (rettangolo, poligono, cerchio), se esce lungo un tratto del simbolo
  (la linea ci correrebbe sopra) o se chiude una linea ed esce di traverso. Una porta a metà di una linea, rivolta
  di lato, va bene (è una derivazione). Il lato è sempre uno dei quattro: dopo *Ruota 45°* la porta scatta al lato
  successivo, quindi due rotazioni da 45° la girano di 180°; l'avviso lo segnala. Per girare un componente
  con le porte si usa *Ruota 90°*. Sono avvisi: il componente si salva lo stesso.
- **Simbolo o componente.** Al salvataggio si sceglie:
  - **Salva come simbolo**: un disegno da riusare nell'editor, come base o pezzo di altri disegni. Si salva anche
    senza porte. Non va nella palette dello schema. Con la cartella di lavoro è il file `Simboli/<nome>.sbltrack`.
  - **Salva come componente**: un disegno con almeno una porta e le porte complete (numero ISO 5599 ammesso e
    usato una volta sola, tipo, lato da cui esce la linea) su un nodo di 1M. Va nella palette dello schema, in
    *I miei componenti*. Con la cartella di lavoro è il file `Librerie/<nome>.cmptrack`. Se manca qualcosa non si
    salva, e **Controlli** dice cosa: «Si salva come simbolo, non ancora come componente: …».
  Senza cartella di lavoro tutti e due stanno nella memoria del browser. Lo stesso nome sostituisce l'elemento di
  prima dello stesso tipo; un simbolo e un componente possono avere lo stesso nome. Nel nome del file i caratteri
  vietati dal sistema (`/ \ : * ? " < > |`) diventano `_`.
- **Archivio** (scheda a destra): due elenchi, *Componenti* e *Simboli*. Un clic sul disegno lo **apre**
  nell'editor; **Inserisci** lo mette nel disegno aperto come **pezzo**, con le sue quote, tenuto insieme da
  un'unione (*Dividi* lo scompone); le sue porte con un numero già usato prendono il primo numero libero. × lo
  toglie. *Esporta archivio…* scarica simboli e componenti in un file (`pneutrack/editor-archive`); *Importa…*
  carica questo file, i file `.sbltrack` e `.cmptrack` e i vecchi archivi e disegni `.json`: per quelli vecchi,
  un disegno con le porte complete diventa componente, gli altri simboli. Lo stesso nome sostituisce.
- **Simboli salvati prima della 0.67.** L'archivio unico di prima è diventato quello dei componenti: quelli con le
  porte complete restano nella palette, gli altri passano (una volta sola, all'avvio) tra i simboli, così nella
  palette ci sono solo componenti e non si perde niente. Gli schemi che li usano non cambiano.
- **Archivio dei segni base** (in alto, o *File* → «Archivio dei segni base ↗» nell'editor degli schemi) apre
  in un'altra scheda una pagina di sola consultazione con gli stessi 178 elementi della scheda *Elementi ISO*,
  divisi per parte della sezione 8. Per ciascuno: disegno, clausola, codice di registro, quote in M, significato
  e uso, e in grigio il punto di inserimento e le scelte di disegno. La casella in alto cerca per clausola,
  codice, nome o uso; con più parole mostra i segni che le contengono tutte. Per inserire un segno nel disegno
  si usa la scheda *Elementi ISO*.
- *Esporta file…* scarica il disegno come simbolo `.sbltrack`, per riaprirlo con *Apri…*. *Apri…* apre i file
  `.sbltrack` e `.cmptrack` e i vecchi `.json` dell'editor (anche quelli del prototipo, con le loro porte). *Esporta SVG* scarica il simbolo in millimetri reali, da usare in
  un CAD o in un documento. Il disegno in corso resta anche nel browser e si ritrova riaprendo la pagina.

**Componenti nello schema.** I componenti dell'editor sono nella palette dello schema, nel gruppo *I miei
componenti* (si aggiorna da solo quando salvi nell'editor); i simboli no. Si inseriscono con un clic o trascinandoli, e si ruotano,
specchiano, siglano e collegano come gli altri componenti. Il componente tiene una copia del disegno, quindi lo
schema si apre uguale anche su un altro computer; un simbolo cambiato nell'archivio non cambia quelli già
inseriti. Nella distinta compare con il suo nome. **Simulazione:** finché il simbolo non ha linee collegate è
solo un disegno e lo schema si simula; con una linea collegata la simulazione non parte, con l'errore
«… è un simbolo solo grafico e non si simula», perché Pneutrack non sa come si comporta.

**Simboli che si simulano: «Si comporta come».** Nei dati del simbolo (doppio clic) il campo *Si comporta come*
elenca i componenti del catalogo con **le stesse porte del disegno** (stessi numeri ISO 5599): per un disegno
con le porte 1, 2, 3 le valvole 3/2, per uno con 1 e 2 strozzatori, rubinetti, non ritorno… Scelto il
componente, il disegno resta il tuo ma il componente **è** quello del catalogo: ha i suoi dati e le sue opzioni
(che compaiono sotto), la sua riga di distinta e la sua simulazione, identica a quella del simbolo normale.
Non c'è un modello fisico nuovo: si usa quello del componente scelto (vedi [calcoli.md](calcoli.md)).
- Se cambi un'opzione che cambia le porte (per esempio una valvola da 3/2 a 5/2), il componente va in errore
  finché il disegno non ha le stesse porte: cambia l'opzione o il disegno.
- In simulazione si muovono solo le **parti mobili** segnate nell'editor (vedi sotto); il resto del disegno sta
  fermo. I valori si leggono anche nell'etichetta e nelle *Misure*. I comandi si azionano con un clic sulla metà
  sinistra (lato 14) o destra (lato 12) del simbolo; il lato comandato si colora.
- **Contorno e zona cliccabile** seguono il disegno, come per i simboli del catalogo: il riquadro sta attorno
  alle forme (nella posizione in cui sono ora), anche se l'origine dell'editor non è al centro. Fuori dal disegno
  linee e componenti si selezionano normalmente.
- *Usa il simbolo del catalogo* toglie il disegno personalizzato; *Niente: solo grafica* torna al simbolo
  solo grafico.

**Parti mobili (animazione).** Nell'editor, in **Proprietà**, il campo *movimento* segna le forme selezionate
come «si sposta con la valvola» (le caselle, in azzurro) o «si muove con il pistone» (pistone e stelo, in viola);
le altre forme restano ferme (molla, comandi, porte, corpo del cilindro). Il riquadro *Parti mobili* ha:
- **passo casella** (M): di quanto scorrono le caselle per ogni posizione. Di base vale la larghezza del
  rettangolo mobile più largo (4M per le caselle standard).
- **corsa disegnata** (M) e **lo stelo esce** (verso): di quanto si spostano pistone e stelo a corsa completa, e
  in che direzione (destra di base). Con la corsa a 0 lo stelo non si muove e *Controlli* avvisa.
- I pulsanti di **anteprima** mostrano il disegno come in simulazione: riposo, caselle spostate di uno a destra o
  a sinistra, stelo tutto fuori. L'anteprima non cambia il disegno.

Il disegno va fatto **in posizione di riposo** (cilindro rientrato, valvola nella posizione che ha senza comandi).
In simulazione le caselle scorrono di un passo per ogni posizione di differenza da quella di riposo (comando 14:
verso destra, come i simboli del catalogo), e pistone e stelo seguono la corsa del cilindro, da 0 a 100 %.
Limiti: lo spostamento è solo una traslazione (niente rotazione per gli attuatori rotanti); è solo grafica e
non cambia la simulazione.

## 2. Convenzioni

### Pressioni

- Tutte le pressioni che si scrivono e che si leggono nell'editor sono **relative** (manometriche):
  `6 bar` significa 6 bar sopra l'atmosfera.
- Dentro la simulazione le pressioni sono **assolute**: p_ass = p_rel + p_atm, con
  **p_atm = 101 325 Pa** (1,013 bar).
- Il vuoto (`vacuum`, `max_vacuum`) si scrive come grado di vuoto positivo: `0.85 bar` vuol dire
  0,85 bar sotto l'atmosfera.

### Portate e aria consumata

- Le portate (`flow`, Qn) e il consumo sono in **condizioni normali ANR** (ISO 8778): 20 °C, 1 bar
  assoluto, 65 % di umidità relativa, densità **ρ_ANR = 1,185 kg/m³**. `Nl/min` sono litri normali al minuto.
- La conduttanza sonica C (ISO 6358) si scrive in `dm3/(s·bar)`, come nei cataloghi.

### Numerazione delle porte (ISO 5599 / ISO 11727)

| Numero | Ruolo |
|---|---|
| 1 | alimentazione |
| 2, 4 | utilizzo (uscite di lavoro) |
| 3, 5 | scarico |
| 12, 14 | pilotaggio: il 14 porta la valvola nella casella che collega 1 con 4, il 12 in quella che collega 1 con 2 |
| 21 | pilotaggio della non ritorno pilotata |
| A, B | camere dei cilindri: A fondello (fa uscire lo stelo), B testata (lo fa rientrare) |

Le caselle di una valvola si chiamano come il lato che le comanda: casella **14** (quella vicino al comando
14), casella **12**, e casella **0** (centrale) nelle valvole a tre posizioni.

### Configuratore delle valvole

Una valvola distributrice si definisce solo dal configuratore (*Configura valvola…* nei dati del componente,
nel menu del tasto destro o *Nuova valvola…*). I dati del componente mostrano il riassunto e solo quello che
il configuratore non ha: sigla, codice articolo, finecorsa dei rulli e parametri (pressioni, conduttanza).
La finestra è organizzata come quella di FluidSIM, con i disegni del file `VALVOLE` dell'editor dei simboli
(`src/assets/simboli/VALVOLE.json`):

- **ai lati** i comandi 14 (sinistra) e 12 (destra): *Ritorno a molla*, *Pilotato* (con *Alimentazione
  esterna*), *Molla pneumatica* (con *Alimentazione esterna*), *Mantenimento in posizione* e i menu a icone
  *Manuale*, *Meccanico*, *Pneumatico / Elettrico* (solo i comandi disegnati nel file), più la protezione del
  comando manuale. Al massimo due comandi per lato;
- **al centro** descrizione, vie e quattro menu delle caselle (da 1 a 3 posizioni; la quarta è spenta), con
  i pallini della **posizione iniziale** sotto le caselle;
- **sotto** segnale dominante, portata Qn, comando manuale ausiliario (vale con un comando elettrico),
  messaggi, passaggi di ogni posizione in simulazione e anteprima, che segue ogni scelta anche quando non va
  ancora bene.

Regole del disegno prese dagli esempi del file: la molla meccanica insieme a un altro comando sta sopra,
centrata sul lato alto della casella (con tre posizioni è la molla di centraggio); il comando ausiliario sta
sopra il solenoide; *Pilotato* disegna il riquadro pilota attaccato alla casella; il *Mantenimento in
posizione* disegna il riquadro con le tacche dal lato opposto alla leva, che perde le tacche; una leva (o pedale a
bilanciere, selettore, chiave, pulsante a tirare e spingere) uguale sui due lati si disegna una volta sola, sul
lato 14, e in simulazione il lato 12 si aziona con un clic nello stesso punto a destra; sul lato 12 molla e
mantenimento sono ripetuti spostati, non specchiati; il segnale dominante è un riquadro alto 3M sul lato che
vince e basso 1,5M sull'altro. Stadio pilota sui comandi non elettrici, molla in più e protezione sono solo
grafica (vedi [calcoli.md](calcoli.md)).

Lo stesso disegno è il **simbolo della valvola nello schema** e nella palette, con le **bocche dove le mette il
file**: con 2 e 4 vie come prima; con 3 vie la 2 sopra la 1; con 5 vie la 4 sopra la 5 e la 2 sopra la 3
(come in FluidSIM). Negli schemi salvati prima della 0.68 le linee restano collegate e si ridisegnano verso
la nuova posizione (al più un gradino di 1M, che *Raddrizza le linee* toglie). I comandi che il file non ha
(proporzionale, piezo, pilotaggio differenziale, tastatore regolabile) restano col disegno di Pneutrack. La
porta dell'alimentazione esterna sta sotto la linea tratteggiata del disegno, 1M sotto la casella; la porta del
pilotaggio con il solo stadio pilota sta sul riquadro, 3M dalla valvola.

Le porte di pilotaggio 12 e 14 (anche con alimentazione esterna) stanno dove si trova il comando con la
valvola a riposo, così nel disegno la linea arriva dritta sul comando, fuori dal corpo. In simulazione il
corpo scorre sotto le porte e una linea unisce la porta al comando che si è spostato; quando il comando si
sposta verso la porta, la linea può finire sul corpo (è solo il disegno: la simulazione non cambia).

### Segni e versi

- La corsa x di un cilindro va da 0 (stelo tutto dentro) alla corsa `stroke` (stelo tutto fuori);
  la velocità è positiva quando lo stelo esce.
- Il **carico** `load` è positivo quando si oppone all'uscita dello stelo.
- L'**angolo di montaggio** `mounting_angle` è 0° in orizzontale, +90° con lo stelo che esce verso l'alto
  (il peso si oppone all'uscita), −90° verso il basso.
- Con la corsa regolabile (`stroke_adjust`) la corsa di lavoro è `stroke` − `stroke_reduction` e x = 0 è lo stelo
  fermo sulla vite del fondello: quote, camme e profilo di forza si contano da lì.
- Il fine corsa in uscita di un cilindro si scrive `C1+`, quello in rientro `C1-` (per esempio nei rulli
  `cam_14` e nei finecorsa elettrici). Una quota intermedia, misurata dal fondello, si scrive `C1@80 mm`
  (un numero senza unità vale mm); per una leva unidirezionale il verso va prima della chiocciola:
  `C1+@80 mm` scatta solo in uscita, `C1-@80 mm` solo in rientro. Le quote `C1+`/`C1-` seguono la corsa
  quando cambia, le quote in mm restano dove sono. Un `>` o `<` in fondo alla sigla sul disegno indica la
  commutazione mantenuta oltre il punto, in uscita o in rientro.

### Unità ammesse

Ogni valore numerico si scrive con un'unità. Le unità ammesse per ogni grandezza sono elencate in
[componenti.md](componenti.md). Le principali:

| Grandezza | Unità |
|---|---|
| pressione | Pa, kPa, MPa, bar, mbar, psi |
| lunghezza | m, cm, mm, in |
| volume | m3, l, cm3 |
| forza | N, kN, daN |
| portata ANR | Nl/min, Nl/s, Nm3/h, Nm3/s |
| conduttanza | dm3/(s·bar), m3/(s·Pa) |
| massa | kg, g |
| tempo | s, ms, min |
| angolo | deg, rad |
| aperture | % (0–100 %) oppure frazione 0–1 |

Nei file `.pneu.json` i valori sono stringhe con l'unità (`"6 bar"`); un'apertura scritta senza unità è
una frazione (`0.3` = 30 %).

## 3. Come si ricavano i dati

La simulazione usa i dati come si leggono sui cataloghi dei costruttori. Dove il catalogo dà una grandezza
diversa da quella che serve, la conversione è questa.

### Capacità di portata delle valvole e dei componenti in linea

Il modello di ogni passaggio d'aria è quello della norma ISO 6358: una **conduttanza sonica C** e un
**rapporto critico b** (vedi [calcoli.md](calcoli.md), §2).

| Il catalogo dà | Cosa scrivere |
|---|---|
| C e b (ISO 6358) | `conductance` e `critical_ratio` così come sono |
| Portata nominale Qn (Nl/min, 6 bar a monte, Δp = 1 bar) | `flow`: il programma ricava C da Qn e b (formula in [calcoli.md](calcoli.md), §2.2) |
| Qn misurata con un'altra caduta di pressione (filtri fini: spesso Δp = 0,07 bar) | `flow` e `flow_drop`, sempre con 6 bar a monte: C si ricava con la caduta indicata. Vale per il trattamento dell'aria |
| Coefficiente Cv | C ≈ 5 × Cv dm³/(s·bar) (conversione approssimata dei cataloghi); b ≈ 0,3 se non indicato |
| Area efficace S (mm²) | C ≈ S / 5 dm³/(s·bar) |

Se ci sono sia `conductance` sia `flow`, vale `conductance`. Se mancano entrambi vale il valore predefinito
del tipo (elencato in [componenti.md](componenti.md)).

### Cilindri

| Dato | Da dove si prende |
|---|---|
| `bore`, `rod`, `stroke` | codice d'ordine del cilindro |
| `mass` | massa mobile: pistone e stelo (scheda del cilindro) più tutto ciò che lo stelo trascina (attrezzatura, pezzo) |
| `load` | forza esterna costante che si oppone all'uscita; per un carico che cambia lungo la corsa si usa il profilo di forza |
| `friction` | attrito delle guarnizioni a camere scariche (cataloghi: qualche newton per gli alesaggi piccoli) |
| `static_friction` | attrito di primo distacco, se il catalogo lo dà (di solito 1,5–2 volte quello dinamico) |
| `dead_volume` | volume morto di ogni camera (scheda tecnica; se manca area della camera × 6 mm): conta nel consumo d'aria |
| `mounting_angle` | angolo dell'asse del cilindro rispetto all'orizzontale |
| `cushion_length` | lunghezza dell'ammortizzo pneumatico (scheda tecnica; se manca ≈ 0,6 × alesaggio) |
| `stroke_reduction` | corsa regolabile: di quanto la vite sul fondello accorcia la corsa (campo di regolazione della scheda) |
| `cushion_opening_rod`, `cushion_opening_cap` | aperture delle due viti dell'ammortizzo, in uscita (testata) e in rientro (fondello): si trovano provando in simulazione, come in macchina. Negli schemi delle versioni precedenti la vite unica `cushion_opening` vale per tutte e due |

L'attrito che cresce con la pressione nelle camere e l'attrito viscoso non si inseriscono: il programma li
calcola dall'alesaggio e dalle pressioni (vedi [calcoli.md](calcoli.md), §4.3).

### Attuatori rotanti

| Dato | Da dove si prende |
|---|---|
| `angle` | angolo di rotazione del codice d'ordine (90°, 180°...) |
| `displacement` | volume per corsa (cm³) della scheda: l'aria di una camera per tutto l'angolo. Se il catalogo dà la coppia teorica M a una pressione p, `displacement` = M · θ / p (θ in radianti) |
| `mass` | massa equivalente sul raggio primitivo di 10 mm: J / r², con J il momento d'inerzia del carico. Per esempio J = 0,001 kg·m² → 10 kg |
| `load` | coppia resistente divisa per il raggio primitivo: M / 0,01 m |

### Tubi

Diametro interno e lunghezza della linea: dalla misura commerciale (Ø6×4 vuol dire esterno 6 mm, interno
4 mm) e dal percorso reale. Il programma ne ricava volume e conduttanza (vedi [calcoli.md](calcoli.md), §3).

Con più linee selezionate il pannello mostra i campi del tubo comuni a tutte: un campo con valori diversi
resta vuoto con la scritta «valori diversi» (la misura mostra «misure diverse») e, lasciato vuoto, non cambia
niente. Le regole della modifica in blocco:

| Campo | Effetto sulle linee selezionate |
|---|---|
| Misura | stessi diametri per tutte; ogni linea tiene la sua lunghezza, quelle senza tubo prendono la lunghezza dell'ultimo tubo scelto (1 m se non ce n'è uno). «Non specificato» le rende tutte ideali |
| Ø esterno, Ø interno | lo stesso valore su tutte le linee che hanno il tubo |
| Lunghezza | **la stessa lunghezza** su tutte le linee che hanno il tubo |
| Scala le lunghezze | ogni lunghezza moltiplicata per lo stesso fattore, ciascuna dalla sua (120 % o ×1,2 allunga di un quinto), arrotondata al millimetro |

Le linee ideali restano ideali finché non si sceglie una misura; i fili elettrici selezionati insieme non
cambiano. Il pannello riporta la lunghezza e il volume totali dei tubi selezionati. Ogni modifica è un solo
passo di *Ctrl+Z*.

### Perdite d'aria

Il dato di una perdita è il **diametro equivalente del foro** (per esempio `0.3 mm`): il foro a spigolo vivo
che lascerebbe uscire la stessa aria. Se si conosce la portata persa misurata a 6 bar (prova con il
misuratore o tabelle di manutenzione), il diametro si ricava da Q ≈ 54 · d² Nl/min con d in mm: 1 Nl/min
vale circa 0,14 mm, 10 Nl/min circa 0,43 mm, 50 Nl/min circa 0,96 mm. Il pannello della linea mostra la
portata persa a 6 bar per il diametro scritto.

Lo stesso vale per il diametro a tutta apertura degli strozzatori di scarico. Per il silenziatore si usa la
portata nominale del catalogo, che i costruttori danno a 6 bar con lo scarico libero: si scrive così com'è
(per esempio `300 l/min`) e la simulazione ne ricava C = Qn / 7,013 bar (vedi [calcoli.md](calcoli.md), §3a).

### Riduttori, valvole di pressione, pressostati

`setpoint` è la taratura (pressione relativa). `setpoint_min` e `setpoint_max` sono il campo di regolazione
del catalogo: i cursori della simulazione restano in quel campo e la validazione segnala una taratura fuori
dal campo.

## 4. Tenere aggiornato il manuale

Il manuale fa parte del software: **ogni modifica che cambia parametri, componenti, formule o
convenzioni della simulazione aggiorna il manuale nella stessa modifica.**

- [componenti.md](componenti.md) si rigenera con `npm run manuale` dopo ogni modifica al catalogo
  (`src/model/components.ts`). Il test `test/manuale.test.ts` fallisce se il file non è aggiornato.
- [calcoli.md](calcoli.md) si aggiorna a mano quando cambia il modello fisico (`src/sim`, `src/solver`):
  equazioni, costanti, regole dei componenti. Il test controlla che ogni tipo di componente pneumatico vi
  sia descritto.
- La riga «Aggiornato alla versione» in cima a questa pagina segue la versione di `package.json`: il test
  fallisce se a una nuova versione non corrisponde un manuale rivisto.
