# Kadanarangam: architecture

How the game is put together, for anyone who needs to change it. For installing and building, see [README.md](README.md).

## 1. At a glance

Kadanarangam is a web page (HTML, CSS, JavaScript) packed inside a thin Android app. Everything runs on the phone. There is no server, no account and no third-party code library.

| Topic | Choice |
| --- | --- |
| App ID | `app.kadanarangam.chess` |
| Android versions | 7.0 (API 24) and newer, targets API 35 |
| Permissions | None |
| Screen | One activity holding one full-screen WebView |
| Game code | Plain JavaScript in `www/js`, loaded with ordinary script tags |
| Computer player | Own chess engine, run in a background Worker |
| Saved data | One JSON text, stored in the app's private folder |
| Build | One PowerShell script, no Gradle |

## 2. Tech stack

Nothing here needs a server, a cloud service or a package manager.

### In the game

| Layer | Technology | Used for |
| --- | --- | --- |
| Page | HTML5, one page (`index.html`) | Holds every screen |
| Look | CSS3: grid, variables, media queries | Layout, six board themes, night colours, small and wide screens |
| Logic | Plain JavaScript, older (ES5) style, no framework | Rules, computer player, screens |
| Pieces and icons | SVG written in the code | Sharp at any size, no image files |
| Font | Fredoka, stored inside `font.css` | Same lettering on every device, no download |
| Sound | Web Audio API | Sounds made in code, no audio files |
| Background thinking | Web Worker | The board stays smooth while the computer thinks |
| Confetti | HTML canvas | Wins and other celebrations |
| Saved data, on a computer | Browser `localStorage` | Players and progress |

### In the Android app

| Layer | Technology | Used for |
| --- | --- | --- |
| Wrapper | Java, Android SDK only, no AndroidX or other libraries | One activity |
| Display | Android System WebView | Runs the page |
| Page to phone link | `@JavascriptInterface` (`window.Native`) | Saving, vibration, screen on, night bar |
| Saved data, on a phone | `AtomicFile` in the app's private folder | Players and progress |

### To build and test

| Tool | Version used | Job |
| --- | --- | --- |
| PowerShell | 7 | Runs `build.ps1` |
| Microsoft OpenJDK | 17 | Compiles the Java, makes the key |
| Android build-tools | 36 | `aapt2`, `d8`, `zipalign`, `apksigner` |
| Android platform | 36 | Android classes to compile against |
| Node.js | 26 | Runs the tests and the puzzle maker, no npm packages |
| Microsoft Edge, no window | Any recent | Screen tests, driven over the DevTools protocol |
| Android Emulator | Android 9 and 15 | Trying the finished APK |

## 3. The big picture

```mermaid
flowchart TB
  child(["Child"])

  subgraph apk["Kadanarangam.apk"]
    subgraph shell["Android wrapper"]
      main["MainActivity.java"]
      bridge["Bridge<br/>seen by the page as window.Native"]
    end
    subgraph page["WebView: www/index.html"]
      app["app.js<br/>screens and game flow"]
      parts["board.js, pieces.js, fx.js<br/>what you see, hear and feel"]
      core["core.js<br/>chess rules"]
      store["store.js<br/>players and progress"]
      engine["engine.js<br/>link to the computer player"]
    end
    worker["Worker thread<br/>core.js + ai.js"]
  end

  file[("kadanarangam.v1.json<br/>private app folder")]

  child -->|"tap, drag"| parts
  parts --> app
  app --> core
  app --> store
  app --> engine
  engine <-->|"messages"| worker
  store -->|"load, save"| bridge
  app -->|"awake, night"| bridge
  parts -->|"buzz"| bridge
  main -->|"opens the page, passes on Back"| app
  bridge --> file
```

## 4. The web code

Files load in this order. Each one adds a single global object, and later files use earlier ones.

| File | Global | Job |
| --- | --- | --- |
| `core.js` | `ChessCore` | Rules: legal moves, check, mate, draws, undo and redo, move names, puzzle checks. Never touches the screen |
| `ai.js` | `ChessAI` | Computer player, hints, "Are you sure?" check, opening names. Needs `ChessCore` only |
| `engine.js` | `Engine` | Sends questions to the Worker and returns answers |
| `pieces.js` | `Pieces` | Draws the pieces as SVG |
| `fx.js` | `FX` | Sounds made in code, vibration, confetti |
| `store.js` | `Store` | Players, stars, saved games and settings |
| `board.js` | `Board` | The board: tapping, dragging, sliding, arrows, markers |
| `lessons.js` | `LESSONS` | 23 lessons, as data |
| `puzzles.js` | `PUZZLES` | 288 puzzles, as data. Generated, so do not edit by hand |
| `practice.js` | `PRACTICE` | Tournament practice, as data: 4 famous games to write down, 12 endgames |
| `words.js` | `RIBBON` | The words in the ribbon. The only place to change them: the game, the landing page and the tests read it |
| `version.js` | `RELEASE` | Version and release date. Written by `build.ps1`, so do not edit by hand |
| `app.js` | `KR` | All screens, dialogs and game flow |

```mermaid
flowchart BT
  core["core.js"]
  ai["ai.js"] --> core
  engine["engine.js"] --> ai
  engine --> core
  store["store.js"] --> core
  board["board.js"] --> core
  board --> pieces["pieces.js"]
  app["app.js"] --> engine
  app --> store
  app --> board
  app --> pieces
  app --> fx["fx.js"]
  app --> data["lessons.js, puzzles.js, practice.js"]
  app --> core
  app --> ai
```

`core.js` and `ai.js` also run in Node, which is how the rules and engine tests use them without a browser.

## 5. Starting up

```mermaid
sequenceDiagram
  participant A as Android
  participant M as MainActivity
  participant W as Page (app.js)
  participant S as store.js
  participant D as Saved file

  A->>M: onCreate
  M->>M: Create the WebView, lock it down, add window.Native
  M->>W: Load index.html from inside the APK
  W->>S: Store.load()
  S->>D: Native.load
  D-->>S: JSON text, or nothing on first start
  S->>S: Repair anything damaged, fill in defaults
  S-->>W: Players and settings
  alt A player exists
    W->>W: Show "Who is playing?"
  else First start
    W->>W: Ask for a name and a face
  end
```

If Android System WebView is switched off or updating, `MainActivity` shows a help message and tries again when the app is next opened.

## 6. Screens

`app.js` keeps a stack of screens. `go()` adds one, Back removes one. "Who is playing?" is always at the bottom and the player's own page (Home) lies on it, so Back leads from any screen to Home, then to "Who is playing?", and only from there out of the app.

```mermaid
flowchart LR
  start(["Start"]) -->|"first time"| player["Add or edit a player"]
  start --> players["Who is playing?"]
  players <--> home["Home"]
  players --> player
  player --> home
  home --> setup["Play a friend"] --> game["Game"]
  home --> setup2["Two players"] --> game
  home -->|"Carry on playing"| game
  game --> review["Look back"]
  review -->|"play on from here"| game
  home --> learn["Learn"] --> lesson["Lesson"]
  home --> puzzles["Puzzles"] --> puzzleset["Puzzle list"] --> puzzle["Puzzle"]
  puzzles -->|"Surprise me"| puzzle
  home --> games["My games"] --> review
  home --> arena["Tournament"]
  arena -->|"real rules"| setup
  arena --> writing["Write the moves"] --> scribe["One famous game"]
  arena --> endings["Endgames"] --> ending["One endgame"]
  arena --> lesson
  review --> sheet["Score sheet"]
  game -->|"after the game"| sheet
  home --> trophies["Trophies"]
  home -->|"tap the stars"| stars["Your stars"] --> trophies
  stars --> learn
  stars --> puzzleset
  home --> settings["Settings"]
  players --> settings
  player --> settings
  game --> settings
```

**The start pages** are "Who is playing?", the welcome page for a new player, and Home. All show the name in English and Telugu (`logo()`), the settings button and the ribbon. The first two share one frame, `welcome()`. A look at the settings keeps a half-typed name. The ribbon also shows the version and release date (`edition()`), and so does the end of Settings.

**The note "Made by a caring & conscious parent"** (`note()`) is on the first two and in Settings, under "For grown-ups". On the start pages the players come first: `room()` leaves out its last line, then the ticks, then all of it, until the page fits. On screens under 900 pixels high the fourth and the fifth player each take a part away at once. The last line, about Android's internet permission, is only in the app, because it is not true in a browser.

**They fit one screen** and never need scrolling, from 320 x 480 up, upright or sideways, with the ribbon always in view. The pieces at the top (`.hero`) take the height that is left over, between 40 and 128 pixels, and are hidden when there is hardly any. `onescreen` in `ui-shell.test.js` checks this.

The phone's Back button follows this path:

```mermaid
flowchart TD
  b(["Back pressed"]) --> q0{"Was it really a drag<br/>from the edge of the board?"}
  q0 -->|"yes"| ign["Ignore it"]
  q0 -->|"no"| q1{"Is a dialog open?"}
  q1 -->|"yes"| close["Close it, if it may be dismissed"]
  q1 -->|"no"| q2{"Is there an earlier screen?"}
  q2 -->|"yes"| pop["Go back one screen"]
  q2 -->|"no"| bg["Send the app to the background"]
```

## 7. One move against the computer

```mermaid
sequenceDiagram
  actor C as Child
  participant B as board.js
  participant G as app.js (game)
  participant R as core.js
  participant S as store.js
  participant E as engine.js
  participant W as Worker (ai.js)

  C->>B: Tap or drag a piece
  B->>G: onMove(from, to)
  G->>R: Find the legal move
  opt Pawn reaches the last row
    G->>C: Choose a piece (skipped if "always a queen" is on)
  end
  G->>R: Game.play(move)
  G->>S: Save
  G->>B: Show the move, with sound and vibration
  G->>R: outcome()
  alt Game over
    G->>S: Record the result, trophies and stats
    G->>C: Result dialog
  else Game goes on
    opt "Are you sure?" is on, level is 6 or lower, friendly game
      G->>E: oops
      E->>W: Is this a big mistake?
      W-->>G: Yes or no, with the reply to fear
      G->>C: If yes, show an arrow and offer to take it back
    end
    G->>E: move
    E->>W: Choose a reply
    W-->>G: Chosen move
    G->>R: Check it is legal and play it
    G->>S: Save
    G->>B: Show the reply
  end
```

If the child takes the move back at the warning, the computer is not asked for a reply.

**Late answers are ignored.** Each game keeps a `token` number that goes up whenever the position changes. An answer that carries an old token is dropped, so undoing or leaving mid-think cannot play a stray move.

### Tournament rules

A game with `rules: 1` differs from a friendly one in these ways:

- **Touch-move.** King and then rook means castling. `touch` holds two squares: the own piece that has to move, and the piece that has to be taken (-1 for none). Every touch of the board first reaches `touched()`. A piece without a legal move, and a piece nobody can take, may be touched freely. `touch` is saved, so closing the app does not undo a touch.
- **No help.** No hints, take-backs, dots, danger lights or "Are you sure?".
- **Moves are not listed** until the game is over. The child writes them on paper and compares them with the score sheet.
- **Clocks** hold `base` and `inc`, the milliseconds added for every move. They run on while the menu is open.

### Endgames

The child plays out each position against level 9. After every move `judge()` decides whether the goal is reached or out of reach:

- **King and pawn against king** is known for certain (see below), so a slip is shown at once and taken back.
- **Lost material** ends it at once, unless the child can take back right away.
- **Everything else goes by the engine's score.** The limits were set by comparing about 400 positions with an exact endgame table. A verdict needs a second look at least 10 moves deep.
- **Rook against rook and pawn** has scores that prove nothing. There a draw counts as held when the pawn is no further than row 6 and the white king no further than row 5.

Hints come from `guide()` in `ai.js`: the search, held to the moves that are known to be right in king and pawn endings and to the textbook moves in "Hold the wall". `test/endgames.json` keeps the exact results, so the tests need no internet.

## 8. The computer player

### Asking a question

`engine.js` sends one of five commands. Each holds a position, most also the list of moves, so the Worker remembers nothing about the game between questions.

| Command | Used for |
| --- | --- |
| `move` | The computer's turn |
| `best` | Hints, looking back over a game, deciding on a draw offer, verdicts in endgames |
| `oops` | The "Are you sure?" check |
| `guide` | Hints in the endgames |
| `slip` | King and pawn against king: did the last move spoil it? |

```mermaid
flowchart TD
  ask(["Engine.ask"]) --> q{"Does the Worker run?"}
  q -->|"yes"| w["Worker thinks<br/>the board stays smooth"]
  q -->|"no"| p["Same code on the page<br/>at most 0.7 s of thinking"]
  w --> ok{"Answer within 25 s?"}
  ok -->|"yes"| done(["Callback gets the answer"])
  ok -->|"no, or the Worker crashed"| p
  p --> done
```

The Worker is built from the text of `core.js` and `ai.js` already on the page, because an Android page opened from a file cannot load a Worker file.

### Choosing a move

```mermaid
flowchart TD
  s(["Computer's turn"]) --> one{"Only one legal move?"}
  one -->|"yes"| play1["Play it"]
  one -->|"no"| book{"Level 4 or higher and<br/>a known opening fits?"}
  book -->|"yes"| playb["Play the opening move"]
  book -->|"no"| luck{"Levels 1 to 4:<br/>random slip this time?"}
  luck -->|"yes"| rnd["Play any legal move"]
  luck -->|"no"| lvl{"Which level?"}
  lvl -->|"7, 8 and 9"| full["Search as deep as time allows"]
  lvl -->|"5 and 6, against a lone king"| fin["Deeper search, to finish the game"]
  lvl -->|"1 to 6 otherwise"| noise["Score every move,<br/>add some misjudgement, take the best"]
```

| Level | Friend | Looks ahead | Random slip | Misjudgement |
| --- | --- | --- | --- | --- |
| 1 | Chick | 0 | 55% | 180 |
| 2 | Bunny | 1 | 30% | 130 |
| 3 | Kitten | 1 | 14% | 85 |
| 4 | Puppy | 2 | 6% | 60 |
| 5 | Fox | 2 | none | 35 |
| 6 | Owl | 3 | none | 18 |
| 7 | Lion | up to 5, 1.2 s | none | none |
| 8 | Dragon | up to 30, 2.6 s | none | none |
| 9 | Elephant | up to 40, 8 s, sharp search | none | none |

"Looks ahead" counts single moves, before captures and checks are followed further. Misjudgement is in hundredths of a pawn. To change how hard a friend is, edit `LEVELS` in `ai.js`.

Opening names come from the `OPENINGS` list in `ai.js`. After each move the game compares all moves so far with that list, and shows a name only while they still match.

The search is alpha-beta with iterative deepening, a table of positions already seen, null-move pruning, late-move reductions and a capture search at the end of each line.

**The sharp search** is for level 9, endgame replies and endgame hints. It skips moves that are unlikely to matter much earlier, starts each round with a narrow score window, and keeps a larger table. At equal time it scored about 65% against the plain search, and with Elephant's longer time 85% against Dragon (50 fast games, times scaled down). The other friends keep the plain search, so their strength is unchanged; `practice.test.js` checks that.

**King and pawn against king** is worked out completely when first needed (about 0.2 s on a computer): 196,608 positions, each marked win or draw.

There is no official rating for any friend.

## 9. Saved data

Everything is one JSON text under the key `kadanarangam.v1`.

```mermaid
erDiagram
  SAVE ||--|| SETTINGS : has
  SAVE ||--o{ PLAYER : "up to 6"
  PLAYER ||--o| GAME : "game in progress"
  PLAYER ||--o{ GAME : "last 60 finished"
  SAVE {
    int v
    string active "id of the current player"
  }
  SETTINGS {
    string theme
    string pieces
    string twoView
    bool switches "sound, night, oops and more"
  }
  PLAYER {
    string id
    string name
    string face
    map puz "puzzle, famous game or endgame, and its stars"
    map sheets "famous games half written"
    map les "lessons finished"
    map wins "wins per level"
    map badges "trophies"
  }
  GAME {
    string mode "cpu or two"
    int level
    string start "starting position"
    list moves
    map left "time on the clocks"
    int rules "1 = tournament rules"
    list touch "touched pieces"
  }
```

Saving is built so that a crash or flat battery cannot leave a half-written file:

```mermaid
sequenceDiagram
  participant S as store.js
  participant B as Bridge (Java)
  participant T as Disk thread
  participant F as Private file

  S->>B: Native.save(key, JSON)
  B->>B: Keep a copy in memory
  B->>T: Queue the write
  B-->>S: Return at once
  T->>F: AtomicFile write, then swap
  Note over T,F: If the write fails, the last good copy stays
  Note over B,T: When the app is hidden,<br/>it waits up to 1.5 s for the write
```

- **Damaged data:** `Store.load()` checks every field and drops what makes no sense, so a bad save still opens.
- **Puzzle stars are tied to position in the list.** They are saved as set plus number (`m1` + `0`). Reordering `puzzles.js` after release would attach stars to the wrong puzzles, so add new ones at the end of a set. Famous games and endgames are saved by their `id` (`w:opera`, `e:run`), so those may be reordered but never renamed.
- **In a normal browser** there is no `Native`, so `localStorage` is used instead. Progress saved there under the game's first name (`littleknights.v1`) is found and moved to the new key.
- **Two windows at once** (browser): before each save the stored text is compared with what this window last read or wrote. If another window has saved, nothing is overwritten and the player is asked to go on in one window.
- **If the browser refuses to save**, the player is told once.
- **Uninstalling** deletes everything. Android cloud backup is switched off.

## 10. The Android bridge

The page can ask Android for seven things only:

| Call | Effect |
| --- | --- |
| `load(key)` | Read saved text |
| `save(key, text)` | Write saved text |
| `buzz(kind)` | Short vibration |
| `awake(on)` | Keep the screen on during a game |
| `night(on)` | Match the status bar to night colours |
| `author()` | Open the maker's LinkedIn page in the phone's browser. The address is fixed in `MainActivity.java`; the page cannot ask for any other |
| `website()` | Open the game's website in the phone's browser, where a newer version may be. Its address is fixed in the same way |

In the other direction, Android calls `KR.back()` when Back is pressed. If low memory closes the page, `MainActivity` opens it again and the game carries on from the last save.

## 11. Keeping it safe for children

Several independent layers keep the game offline and closed in:

```mermaid
flowchart LR
  try(["Anything trying to<br/>reach the internet"]) --> a["Page security policy<br/>no connections allowed"]
  a --> b["WebView<br/>network loads blocked"]
  b --> c["WebView client<br/>refuses to leave the page"]
  c --> d["Android<br/>no internet permission"]
  d --> stop(["Blocked"])
```

- No ads, purchases, accounts or tracking code.
- Two links, both outside the game, in the browser, and only after a grown-up question. The "Made for gang of Ruthwik & Ridhira" ribbon on the start pages (new player, "Who is playing?" and Home) opens the maker's page. In the app, "Get it" in the monthly message opens the game's website. The game itself still cannot go online.
- The monthly message (`reminder()` in `app.js`): the app cannot look for a newer version, so it goes by its own age. One month after the day of the build, and then once a month, "Who is playing?" says how old the version is. The day of the last message is saved under its own key, `kadanarangam.update`. Nothing stops working, and the browser game never asks.
- WebView usage metrics and Safe Browsing lookups are switched off in the manifest.
- Sharing, web search and autofill are switched off in the name boxes.
- Deleting a player, erasing everything or opening a link asks a grown-up question first.

## 12. Building the APK

```mermaid
flowchart LR
  res["android/res<br/>AndroidManifest.xml"] --> aapt["aapt2"]
  java["MainActivity.java"] --> javac["javac"] --> d8["d8"]
  www["www"] --> jar["jar<br/>puts it together"]
  aapt --> jar
  d8 --> jar
  jar --> zip["zipalign"] --> sign["apksigner"]
  key["signing key"] --> sign
  sign --> check["Compare every file<br/>with www"] --> out[("dist/Kadanarangam.apk")]
```

- Assets are added with `jar`, not `aapt2`. On Windows `aapt2` writes `www\index.html` style names, which Android cannot open.
- The key is created on the first build and reused. **If `signing/` is lost, updates cannot be installed over the old app**, and uninstalling first deletes all progress.
- Raise `-Code` for every update.
- Before anything else the build writes `-Version` and the day of the build into `www/js/version.js`. The phone and the browser therefore show the same, and the APK still equals `www`. `apk.test.js` checks that the version shown is the version of the APK.

### Making puzzles

```mermaid
flowchart LR
  gen["tools/gen-puzzles.js<br/>computer plays itself"] --> raw[("Raw puzzle files")]
  raw --> merge["tools/merge-puzzles.js<br/>re-checks every puzzle"]
  rev["tools/puzzle-review.json<br/>review decisions"] --> merge
  merge --> out["www/js/puzzles.js"]
  alt["tools/puzzle-alternatives.js<br/>other follow-ups that are just as good"] --> out
```

Run `puzzle-alternatives.js` after `merge-puzzles.js`. A capture may be up to one pawn weaker than the best move and still counts as right.

Each puzzle is a list: position, key move, what follows, other good follow-ups. Mate puzzles hold only the first two. In a "Win a piece" puzzle, "what follows" alternates between the other side and the child. The game plays the other side; the child plays every move of their own.

## 13. Tests

Run everything with `node test/run-all.js`. No packages are needed. The screen tests use Microsoft Edge with no window.

| Test | Checks |
| --- | --- |
| `perft.test.js` | Move counts against published figures |
| `rules.test.js` | Rules against a second, separately written rule book |
| `ai.test.js`, `ai-deep.test.js` | Computer player, hints, "Are you sure?", Worker link |
| `content.test.js` | Every puzzle and lesson can be solved and is true |
| `practice.test.js` | Famous games, endgame positions, the king and pawn table against a second solver, hints and verdicts against exact results, Elephant against Dragon |
| `ui-tournament.test.js` | Touch-move, added seconds, score sheet, writing games, endgames, on ten screen sizes |
| `ui-game.test.js` | Whole games through the real screens |
| `ui-shell.test.js` | Saved data, players, settings, screen sizes, start pages without scrolling, accessibility |
| `ui-pc.test.js` | On a computer: mouse, keyboard, browser Back, two windows, no storage, served as a website |
| `apk.test.js` | The finished APK. Run it after a build |
| `site.test.js` | The landing page: banner the same as in the game, version, download, links, screen sizes. Add the web address to test the live site |

`phone.js` drives Edge as if it were a phone. `ladder.js` plays the levels against each other to confirm each is stronger than the one below.

## 14. Where to change things

| To change | Edit |
| --- | --- |
| How hard a friend is | `LEVELS` in `www/js/ai.js` |
| Openings | `OPENINGS` in `www/js/ai.js` |
| Lessons | `www/js/lessons.js` |
| Famous games, endgames | `www/js/practice.js` |
| Piece drawings | `www/js/pieces.js` |
| Board colours and layout | `www/css/style.css` |
| The maker's banner | Ribbon words: `www/js/words.js`, and nowhere else. Card words: `note()` in `www/js/app.js`, and the same words in `index.html`. Looks: `.note` and `.ribbon` in `www/css/style.css`, which the landing page uses too |
| Sounds | `SOUNDS` in `www/js/fx.js` |
| Screens, trophies, game types | `www/js/app.js` |
| A new setting | `SETTINGS` in `www/js/store.js`, then the settings screen in `app.js` |
| Phone features | `Bridge` in `MainActivity.java` |

Use older-style JavaScript and CSS in `www`. The phone's WebView may be years old (the emulator used for testing has version 66), and newer syntax can stop the page from starting.
