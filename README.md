<p align="center">
  <img src="icon-512.png" alt="Dust & Motors" width="180">
</p>

<h1 align="center">Dust & Motors – Racers</h1>

<p align="center">
  <b>Italiano</b> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <b>Gioco di rally in 3D: 15 stage nei luoghi veri, contro il cronometro.</b><br>
  Su asfalto, sterrato, ghiaia, sabbia, fango e neve, dall'alba alla notte, con pioggia, nebbia e neve.
</p>

<p align="center">
  <a href="https://karmatv80.github.io/dust-and-motors-racer/"><img alt="Gioca nel browser" src="https://img.shields.io/badge/Gioca_nel_browser-2ea44f?style=for-the-badge"></a>
  <a href="https://github.com/KarmaTV80/dust-and-motors-racer/releases/latest/download/Dust-and-Motors-Setup.exe"><img alt="Scarica per Windows" src="https://img.shields.io/badge/Scarica_per_Windows-0a66c2?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="Stato" src="https://img.shields.io/badge/stato-BETA-orange">
  <img alt="Piattaforme" src="https://img.shields.io/badge/piattaforme-Windows%20%7C%20browser-2ea44f">
  <img alt="Lingue" src="https://img.shields.io/badge/lingue-9-blue">
  <img alt="Motore" src="https://img.shields.io/badge/three.js-r160-black">
</p>

---

> [!NOTE]
> **Versione beta.** Il gioco è completo e giocabile, ma ancora in sviluppo: guida, grafica, suoni e piste
> possono cambiare da una versione all'altra.

## Immagini dal gioco

<p align="center">
  <img src=".github/gioco/1-val-dorcia.jpg" alt="Val d'Orcia" title="Val d'Orcia" width="49%">
  <img src=".github/gioco/2-wadi-rum.jpg" alt="Wadi Rum" title="Wadi Rum" width="49%">
  <img src=".github/gioco/3-stelvio.jpg" alt="Passo dello Stelvio" title="Passo dello Stelvio" width="49%">
  <img src=".github/gioco/4-costa-azzurra.jpg" alt="Costa Azzurra" title="Costa Azzurra" width="49%">
  <img src=".github/gioco/5-big-sur.jpg" alt="Big Sur" title="Big Sur" width="49%">
  <img src=".github/gioco/6-il-cairo.jpg" alt="Il Cairo" title="Il Cairo" width="49%">
</p>

<p align="center"><sub>Val d'Orcia · Wadi Rum · Passo dello Stelvio · Costa Azzurra · Big Sur · Il Cairo</sub></p>

## Indice

- [Come si gioca](#come-si-gioca)
- [Il menu](#il-menu)
- [Le piste](#le-piste)
- [Le auto](#le-auto)
- [La guida e le regole](#la-guida-e-le-regole)
- [Comandi](#comandi)
- [Grafica e audio](#grafica-e-audio)
- [Salvataggi e dati](#salvataggi-e-dati)
- [Il repository](#il-repository)
- [Riconoscimenti](#riconoscimenti)

## Come si gioca

### Programma per Windows (consigliato)

**[Scarica Dust-and-Motors-Setup.exe](https://github.com/KarmaTV80/dust-and-motors-racer/releases/latest/download/Dust-and-Motors-Setup.exe)** (ultima versione, circa 130 MB). L'installatore installa tutto il necessario:

- il gioco, che si apre in una finestra sua **a schermo intero** (F11 per passare in finestra);
- il motore .NET già incluso, e **Microsoft Edge WebView2** se manca;
- i collegamenti nel menu Start (e, se lo scegli, sul desktop).

Non servono permessi di amministratore e si gioca **anche senza internet**. La musica parte da sola alla fine del
caricamento, e il pulsante **Esci** del menu principale riporta al desktop.

**Aggiornamenti automatici.** A ogni avvio il programma controlla su GitHub se c'è una versione nuova e scarica
solo i file cambiati; un avviso in fondo alla finestra propone di riavviare. Non serve nessuna chiave: il repository è
pubblico.

Requisiti: Windows 10 o 11 a 64 bit, una scheda grafica che supporti WebGL 2.

**Le pagine dell'installatore**

<p align="center">
  <img src=".github/installatore/1-benvenuto.png" alt="Benvenuto" width="32%">
  <img src=".github/installatore/2-cartella.png" alt="Cartella" width="32%">
  <img src=".github/installatore/3-opzioni.png" alt="Opzioni" width="32%">
  <img src=".github/installatore/4-pronto.png" alt="Pronto per l'installazione" width="32%">
  <img src=".github/installatore/5-fine.png" alt="Fine" width="32%">
</p>

1. **Benvenuto**, con la versione che si installa.
2. **Cartella**: dove mettere il gioco. Compare solo la prima volta: gli aggiornamenti usano la cartella di prima.
3. **Opzioni**: l'icona sul desktop.
4. **Pronto**: il riepilogo e il tasto *Installa*.
5. **Fine**: con la casella *Avvia Dust & Motors* il gioco parte subito.

### Nel browser

**[Gioca subito nel browser](https://karmatv80.github.io/dust-and-motors-racer/)**: la stessa versione del programma, con musiche e modelli 3D, per Chrome,
Edge, Firefox o Safari, su computer e telefono.

Per provarlo dalla propria copia del repository va aperto da un server web (aprendo il file direttamente i modelli 3D
non si caricano), per esempio:

```bash
python -m http.server 8000
```

e poi `http://localhost:8000`. Nel browser la musica parte al primo tasto o tocco.

## Il menu

| Voce | Cosa fa |
|---|---|
| **Storia** | La carriera: i 15 stage uno dopo l'altro, con il tempo totale. Finita la prima run si sbloccano la **modalità volo** e la seconda run (in volo); finita la seconda, nella terza si sceglie stage per stage se correre a terra o in volo. A fine stage si può **salvare la partita** con un nome e riprenderla da *Carica partita*. |
| **Time Attack** | Si apre stage per stage: ogni stage completato nella Storia si può subito riprovare, per battere il record. Vale per ogni run: a terra, in volo, con gli alieni. |
| **Garage** | L'auto sulla pedana: si gira, si avvicina e si cambia la vernice. |
| **Classifiche** | I 10 migliori tempi di ogni pista, per ogni auto e assoluti, e quelli della Storia. |
| **Opzioni** | Pilota, volume di musica ed effetti, comandi, grafica, schermo intero, azzeramento dei record. |
| **Lingua** | Italiano, English, Español, Français, Deutsch, Português, Русский, 中文, 日本語. |
| **Jukebox** | Tutta la colonna sonora del gioco, disponibile da subito, con un personaggio che balla a tempo. |
| **Ringraziamenti** | Gli autori dei materiali usati dal gioco. |
| **Esci** | Solo nel programma per Windows: chiude il gioco. |

In basso a destra del menu c'è il volume rapido di musica ed effetti. Tutti i menu si usano con mouse, tocco,
tastiera o joypad.

## Le piste

| # | Stage | Luogo | Fondo | Luce e meteo |
|---|---|---|---|---|
| 1 | Val d'Orcia | Pienza → Montalcino | Asfalto e strade bianche | Mezzogiorno d'estate |
| 2 | Foresta Nera | Triberg → Glottertal | Sterrato, paesi asfaltati | Mattino, banchi di nebbia |
| 3 | Cave di Carrara | La strada marmifera | Ghiaia e marmo | Pomeriggio |
| 4 | Wadi Rum | La Valle della Luna | Sabbia e roccia rossa | Caldo, raffiche di vento |
| 5 | Torino Lingotto | Mirafiori → Lingotto | Asfalto bagnato | Notte, pioggia forte |
| 6 | San Pietroburgo | Dal porto all'Ermitage | Asfalto e pavé | Crepuscolo delle notti bianche |
| 7 | Campo Imperatore | Castel del Monte → Gran Sasso | Ghiaia fine | Alba |
| 8 | Bayou della Louisiana | Atchafalaya | Fango | Tramonto, pioggia |
| 9 | Pineta di Is Arenas | Narbolia → il promontorio | Sterrato | Crepuscolo |
| 10 | Passo dello Stelvio | Trafoi → il passo | Neve, ghiaccio in cima | Nevicata |
| 11 | Il Cairo | Il Cairo → il Nilo → Giza → Saqqara | Asfalto, sabbia dura, sabbia | Caldo, vento di sabbia |
| 12 | Costa Azzurra | Dal Gran Premio al Col de Turini | Asfalto | Pomeriggio |
| 13 | Foreste del Galles | Llanidloes → cave di ardesia | Misto | Notte, pioggia e nebbia |
| 14 | Costa Brava | Tossa de Mar → Sant Feliu | Asfalto sul mare | Pomeriggio |
| 15 | Big Sur | La Highway 1 | Asfalto, sabbia, sterrato | Tramonto sul Pacifico |

Ogni stage segue i tratti della sua strada vera, con paesi e città del luogo, ponti, gallerie, laghi e monumenti.
In **Costa Azzurra** si percorre il circuito del Gran Premio (Sainte Dévote, Beau Rivage, il Casinò, il tornante, il
tunnel, la Piscine) costruito sulle misure vere della città, poi si esce dal Principato verso La Turbie e il
Col de Turini.

## Le auto

| Auto | Trazione | Carattere |
|---|---|---|
| **WRC Rally1** | Integrale 4x4 | Precisa e facile da tenere in traiettoria, va forte su ogni fondo. |
| **Coupé Classica '70** | Posteriore | Leggera di coda, si guida di traverso dosando il gas. |
| **Rally Raid** | Integrale 4x4 | Alta e robusta, digerisce salti e buche ma è più lenta nei cambi di direzione. |
| **Buggy** | Posteriore | Carreggiata larghissima: agile e reattivo, nervoso sullo sterrato veloce. |

In **modalità volo** ogni auto si solleva al via, ripiega le ruote e scivola su un cuscino antigravità; con
**Q / E** si abbassa o alza il muso. Tempi e classifiche in volo sono separati da quelli a terra.

## La guida e le regole

- Ogni fondo ha aderenza e frenata proprie; fuori strada l'auto rallenta e scivola di più.
- Cambio automatico a 5 marce, salti con le sospensioni che lavorano su ogni ruota, ribaltamenti.
- Il **copilota** annuncia in alto le curve e i salti in arrivo; agli **intermedi** si vede il distacco dal proprio
  miglior tempo.

| Situazione | Penalità |
|---|---|
| Auto ribaltata o finita in acqua, rimessa in strada | +3 s |
| Ogni 4 s fuori pista | +1 s |
| Motore surriscaldato da troppo tempo fermi o lenti fuori pista | +5 s |

## Comandi

| Azione | Tastiera | Joypad (Xbox, PlayStation e compatibili) |
|---|---|---|
| Sterzo | ← → oppure A D | Levetta sinistra o croce |
| Acceleratore | ↑ oppure W | RT / R2 oppure A / ✕ |
| Freno / retromarcia | ↓ oppure S | LT / L2 oppure B / ○ |
| Muso giù / su (in volo) | Q / E oppure PagGiù / PagSu | Levetta avanti / indietro |
| Telecamera | C | Y / △ oppure View / Share |
| Pausa | Esc oppure P | Start / Options |
| Schermo intero (programma) | F11 | — |

Nel **Jukebox** le frecce si muovono fra elenco, tasti del lettore e volume; **LT / RT** vanno indietro e avanti di
5 secondi nel brano. Tutti i tasti si possono riassegnare dal menu *Comandi*. Sul telefono: metà sinistra dello
schermo per sterzare, pedali in basso a destra.

Ci sono **sei telecamere** (tre inseguimenti, aerea, cofano, abitacolo con mani e cruscotto) e, a fine pista, il
**replay** con regia televisiva.

## Grafica e audio

- Grafica 3D in tempo reale con three.js: ombre anche lontane, cielo con nuvole volumetriche, riflessi sul bagnato e
  sulla carrozzeria, pioggia e neve, luci dei fari e dei lampioni.
- Paesaggi, case, pubblico e strade diversi per ogni luogo; l'auto si sporca di ciò che attraversa.
- Suoni sintetizzati: motore diverso per ogni auto, gomme che cambiano col fondo, urti per materiale.
- **Colonna sonora originale**: un tema per il menu e un brano per ogni stage, con dissolvenze.
- Qualità grafica Leggera o Completa e risoluzione regolabile.

## Salvataggi e dati

Pilota, record, classifiche, partite salvate e opzioni restano sul dispositivo: nel programma per Windows in
`%LOCALAPPDATA%\DustMotors`, nel browser nei dati del sito. I due non si condividono.

## Il repository

Il gioco è un'unica pagina HTML: grafica, fisica, suoni e texture sono generati dal codice. A parte ci sono la
colonna sonora, le anteprime dei menu e i modelli 3D.

```
├── index.html              # il gioco completo
├── musiche/                # colonna sonora (mp3): tema principale e un brano per stage
├── modelli/                # modelli 3D: monumenti, auto di contorno, treni, barche, elicottero, aereo
├── anteprime-menu/         # immagini dei riquadri del menu
├── anteprime-stage/        # foto delle piste
├── manifest.webmanifest    # dati per installarlo come app web
├── sw.js                   # service worker (gioco offline nel browser)
├── icon-192.png, icon-512.png, icon-maskable-512.png
├── README.md               # questo file
└── README.en.md            # versione inglese
```

Tecnologie: HTML, CSS e JavaScript senza framework, [three.js](https://threejs.org/) r160, Web Audio API, Gamepad
API. Il programma per Windows è un piccolo eseguibile .NET con WebView2, che apre questa stessa pagina.

## Riconoscimenti

- **Mappe** – Circuito di Monaco, porto e costa: © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors, ODbL.
- **Modelli 3D**
  - Pilota ("car racer driver, T pose") e Sfinge di Giza: **Chenzoss** (Sketchfab), CC BY 4.0, modificati.
  - Piramidi di Cheope e Chefren: **pierre391** (Sketchfab), CC BY 4.0, modificate.
  - Leone di pietra: **Thomas Flynn** (noe-3d.at), CC0.
  - Auto di contorno, treni e barche: **[Quaternius](https://quaternius.com)**, CC0.
  - Movimenti di piloti e pubblico: **[Adobe Mixamo](https://www.mixamo.com)**.
  - Aereo di linea: **weirdybeardyman** (OpenGameArt), CC0. Elicottero: **kazuma**, CC0.
- **Suoni** – Scoppiettii degli scarichi, dalla registrazione "car antilag" di **modusmogulus** (Freesound), CC0.
- **Musiche** – Musiche originali del gioco, create con [Suno](https://suno.com).
- **Software e caratteri** – [three.js](https://threejs.org/) (MIT); Russo One, Saira Semi Condensed e Teko
  (Google Fonts, SIL Open Font License). Scritta «Dust & Motors» e logo Karma TV
  disegnati con i caratteri PEPSI di **Jakub Degórski** (gratuiti per uso non commerciale).

---

<p align="center"><sub>Dust & Motors – Racers · beta</sub></p>
