<p align="center">
  <img src="icon-512.png" alt="Dust & Motors" width="180">
</p>

<h1 align="center">Dust & Motors – Racers</h1>

<p align="center">
  <a href="README.md">Italiano</a> · <b>English</b>
</p>

<p align="center">
  <b>A 3D rally game: 15 stages set in real places, against the clock.</b><br>
  On tarmac, dirt, gravel, sand, mud and snow, from dawn to night, with rain, fog and snowfall.
</p>

<p align="center">
  <a href="https://karmatv80.github.io/dust-and-motors-racer/"><img alt="Play in the browser" src="https://img.shields.io/badge/Play_in_the_browser-2ea44f?style=for-the-badge"></a>
  <a href="https://github.com/KarmaTV80/dust-and-motors-racer/releases/latest/download/Dust-and-Motors-Setup.exe"><img alt="Download for Windows" src="https://img.shields.io/badge/Download_for_Windows-0a66c2?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="Status" src="https://img.shields.io/badge/status-BETA-orange">
  <img alt="Platforms" src="https://img.shields.io/badge/platforms-Windows%20%7C%20browser-2ea44f">
  <img alt="Languages" src="https://img.shields.io/badge/languages-9-blue">
  <img alt="Engine" src="https://img.shields.io/badge/three.js-r160-black">
</p>

---

> [!NOTE]
> **Beta version.** The game is complete and playable, but still in development: handling, graphics, sound and
> stages may change from one version to the next.

## Screenshots

<p align="center">
  <img src=".github/gioco/1-val-dorcia.jpg" alt="Val d'Orcia" title="Val d'Orcia" width="49%">
  <img src=".github/gioco/2-wadi-rum.jpg" alt="Wadi Rum" title="Wadi Rum" width="49%">
  <img src=".github/gioco/3-stelvio.jpg" alt="Stelvio Pass" title="Stelvio Pass" width="49%">
  <img src=".github/gioco/4-costa-azzurra.jpg" alt="French Riviera" title="French Riviera" width="49%">
  <img src=".github/gioco/5-big-sur.jpg" alt="Big Sur" title="Big Sur" width="49%">
  <img src=".github/gioco/6-il-cairo.jpg" alt="Cairo" title="Cairo" width="49%">
</p>

<p align="center"><sub>Val d'Orcia · Wadi Rum · Stelvio Pass · French Riviera · Big Sur · Cairo</sub></p>

## Contents

- [How to play](#how-to-play)
- [The menu](#the-menu)
- [The stages](#the-stages)
- [The cars](#the-cars)
- [Driving and rules](#driving-and-rules)
- [Controls](#controls)
- [Graphics and audio](#graphics-and-audio)
- [Saves and data](#saves-and-data)
- [The repository](#the-repository)
- [Credits](#credits)

## How to play

### Windows program (recommended)

**[Download Dust-and-Motors-Setup.exe](https://github.com/KarmaTV80/dust-and-motors-racer/releases/latest/download/Dust-and-Motors-Setup.exe)** (latest version, about 130 MB). The installer installs everything that is needed:

- the game, which opens in its own window **in full screen** (F11 switches to a window);
- the .NET runtime, already included, and **Microsoft Edge WebView2** if it is missing;
- Start menu shortcuts (and a desktop one, if you choose it).

No administrator rights are needed and the game also works **offline**. The music starts by itself when loading
ends, and the **Exit** button in the main menu takes you back to the desktop.

**Automatic updates.** At every start the program checks GitHub for a new version and downloads only the files that
changed; a bar at the bottom of the window offers to restart. No token is needed: the repository is
public.

Requirements: 64-bit Windows 10 or 11, a graphics card with WebGL 2 support.

**The installer pages** (the installer is in Italian)

<p align="center">
  <img src=".github/installatore/1-benvenuto.png" alt="Welcome" width="32%">
  <img src=".github/installatore/2-cartella.png" alt="Folder" width="32%">
  <img src=".github/installatore/3-opzioni.png" alt="Options" width="32%">
  <img src=".github/installatore/4-pronto.png" alt="Ready to install" width="32%">
  <img src=".github/installatore/5-fine.png" alt="Finish" width="32%">
</p>

1. **Welcome**, with the version being installed.
2. **Folder**: where to put the game. Shown only the first time: updates keep the same folder.
3. **Options**: the desktop shortcut.
4. **Ready**: the summary and the *Installa* (Install) button.
5. **Finish**: with the *Avvia Dust & Motors* box ticked, the game starts right away.

### In the browser

**[Play now in the browser](https://karmatv80.github.io/dust-and-motors-racer/)**: the same version as the program, with music and 3D models, for Chrome,
Edge, Firefox or Safari, on computers and phones.

To run it from your own copy of the repository, open it from a web server (opening the file directly does not load
the 3D models), for example:

```bash
python -m http.server 8000
```

then go to `http://localhost:8000`. In the browser the music starts at the first key press or touch.

## The menu

| Item | What it does |
|---|---|
| **Story** | The career: the 15 stages one after another, with the total time. Finishing the first run unlocks **flight mode** and a second run (in flight); after the second, in the third run you choose stage by stage whether to race on the ground or in flight. At the end of each stage you can **save the game** with a name and continue it later from *Load game*. |
| **Time Attack** | Opens stage by stage: every stage completed in the Story can be replayed right away, to beat the record. This goes for every run: on the ground, in flight, with the aliens. |
| **Garage** | The car on its turntable: rotate it, zoom in and change the paint. |
| **Leaderboards** | The top 10 times of every stage, per car and overall, plus the Story ones. |
| **Options** | Driver, music and effects volume, controls, graphics, full screen, record reset. |
| **Language** | Italiano, English, Español, Français, Deutsch, Português, Русский, 中文, 日本語. |
| **Jukebox** | The game's whole soundtrack, available from the start, with a character dancing to the beat. |
| **Credits** | The authors of the third-party material used in the game. |
| **Exit** | Windows program only: closes the game. |

The bottom-right corner of the menu has quick music and effects volume controls. Every menu works with mouse,
touch, keyboard or gamepad.

## The stages

| # | Stage | Place | Surface | Light and weather |
|---|---|---|---|---|
| 1 | Val d'Orcia | Pienza → Montalcino | Tarmac and white gravel roads | Summer noon |
| 2 | Black Forest | Triberg → Glottertal | Dirt, tarmac in the villages | Morning, fog banks |
| 3 | Carrara Quarries | The marble road | Gravel and marble | Afternoon |
| 4 | Wadi Rum | The Valley of the Moon | Sand and red rock | Heat, gusts of wind |
| 5 | Turin Lingotto | Mirafiori → Lingotto | Wet tarmac | Night, heavy rain |
| 6 | Saint Petersburg | From the port to the Hermitage | Tarmac and cobbles | White nights dusk |
| 7 | Campo Imperatore | Castel del Monte → Gran Sasso | Fine gravel | Dawn |
| 8 | Louisiana Bayou | Atchafalaya | Mud | Sunset, rain |
| 9 | Is Arenas Pine Forest | Narbolia → the headland | Dirt | Dusk |
| 10 | Stelvio Pass | Trafoi → the pass | Snow, ice at the top | Snowfall |
| 11 | Cairo | Cairo → the Nile → Giza → Saqqara | Tarmac, hard sand, sand | Heat, sandy wind |
| 12 | French Riviera | From the Grand Prix to the Col de Turini | Tarmac | Afternoon |
| 13 | Welsh Forests | Llanidloes → slate quarries | Mixed | Night, rain and fog |
| 14 | Costa Brava | Tossa de Mar → Sant Feliu | Tarmac above the sea | Afternoon |
| 15 | Big Sur | Highway 1 | Tarmac, sand, dirt | Sunset over the Pacific |

Every stage follows the layout of its real road, with the local towns and cities, bridges, tunnels, lakes and
landmarks. On the **French Riviera** you drive the Grand Prix circuit (Sainte Dévote, Beau Rivage, the Casino, the hairpin,
the tunnel, the Piscine) built on the real measurements of the city, then leave the Principality towards La Turbie
and the Col de Turini.

## The cars

| Car | Drive | Character |
|---|---|---|
| **WRC Rally1** | All-wheel drive | Precise and easy to keep on line, fast on every surface. |
| **Classic Coupé '70** | Rear-wheel drive | Light at the rear, driven sideways with careful throttle. |
| **Rally Raid** | All-wheel drive | Tall and tough, soaks up jumps and bumps but is slower to change direction. |
| **Buggy** | Rear-wheel drive | Very wide track: agile and responsive, twitchy on fast dirt. |

In **flight mode** every car lifts off at the start, folds its wheels and glides on an anti-gravity cushion; **Q / E**
lower or raise the nose. Flight times and leaderboards are kept apart from the ground ones.

## Driving and rules

- Every surface has its own grip and braking; off the road the car slows down and slides more.
- Automatic 5-speed gearbox, jumps with per-wheel suspension, rollovers.
- The **co-driver** calls the upcoming corners and jumps at the top of the screen; at the **splits** you see the gap
  to your own best time.

| Situation | Penalty |
|---|---|
| Car rolled over or in the water, put back on the road | +3 s |
| Every 4 s off the track | +1 s |
| Engine overheated after staying still or slow off the track for too long | +5 s |

## Controls

| Action | Keyboard | Gamepad (Xbox, PlayStation and compatible) |
|---|---|---|
| Steering | ← → or A D | Left stick or D-pad |
| Throttle | ↑ or W | RT / R2 or A / ✕ |
| Brake / reverse | ↓ or S | LT / L2 or B / ○ |
| Nose down / up (flight) | Q / E or PgDn / PgUp | Stick forward / back |
| Camera | C | Y / △ or View / Share |
| Pause | Esc or P | Start / Options |
| Full screen (program) | F11 | — |

In the **Jukebox** the arrows move between the track list, the player buttons and the volume; **LT / RT** skip 5
seconds back and forward in the track. Every key can be remapped from the *Controls* menu. On phones: the left half
of the screen steers, the pedals are bottom right.

There are **six cameras** (three chase views, aerial, bonnet, cockpit with hands and dashboard) and, at the end of a
stage, a **replay** with TV-style direction.

## Graphics and audio

- Real-time 3D graphics with three.js: long-distance shadows, sky with volumetric clouds, reflections on wet roads
  and on the bodywork, rain and snow, headlights and street lights.
- Landscapes, houses, crowds and roads that differ for every place; the car gets dirty with what it drives through.
- Synthesised sound: a different engine for every car, tyres that change with the surface, impacts by material.
- **Original soundtrack**: a theme for the menu and a track for every stage, with fades.
- Light or Full graphics quality and adjustable resolution.

## Saves and data

Driver, records, leaderboards, saved games and options stay on the device: in the Windows program under
`%LOCALAPPDATA%\DustMotors`, in the browser in the site data. The two are not shared.

## The repository

The game is a single HTML page: graphics, physics, sounds and textures are generated by code. The soundtrack, menu
previews and 3D models are kept separately.

```
├── index.html              # the whole game
├── musiche/                # soundtrack (mp3): main theme and one track per stage
├── modelli/                # 3D models: landmarks, traffic cars, trains, boats, helicopter, plane
├── anteprime-menu/         # menu tile images
├── anteprime-stage/        # stage pictures
├── manifest.webmanifest    # data to install it as a web app
├── sw.js                   # service worker (offline play in the browser)
├── icon-192.png, icon-512.png, icon-maskable-512.png
├── README.md               # Italian version
└── README.en.md            # this file
```

Technologies: HTML, CSS and JavaScript with no framework, [three.js](https://threejs.org/) r160, Web Audio API,
Gamepad API. The Windows program is a small .NET executable with WebView2 that opens this same page.

## Credits

- **Maps** – Monaco circuit, port and coast: © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors, ODbL.
- **3D models**
  - Driver ("car racer driver, T pose") and Sphinx of Giza: **Chenzoss** (Sketchfab), CC BY 4.0, modified.
  - Pyramids of Khufu and Khafre: **pierre391** (Sketchfab), CC BY 4.0, modified.
  - Stone lion: **Thomas Flynn** (noe-3d.at), CC0.
  - Traffic cars, trains and boats: **[Quaternius](https://quaternius.com)**, CC0.
  - Driver and crowd animations: **[Adobe Mixamo](https://www.mixamo.com)**.
  - Airliner: **weirdybeardyman** (OpenGameArt), CC0. Helicopter: **kazuma**, CC0.
- **Sound** – Exhaust pops, from the "car antilag" recording by **modusmogulus** (Freesound), CC0.
- **Music** – Original game music, made with [Suno](https://suno.com).
- **Software and fonts** – [three.js](https://threejs.org/) (MIT); Russo One, Saira Semi Condensed and Teko
  (Google Fonts, SIL Open Font License). The “Dust & Motors” lettering and the
  Karma TV logo are drawn with the PEPSI typeface by **Jakub Degórski** (free for non-commercial use).

---

<p align="center"><sub>Dust & Motors – Racers · beta</sub></p>
