# Kadanarangam (కదనరంగం)

A chess game to train for competitions. Fully offline: no ads, no purchases, no accounts, no tracking.
The app has no internet permission, so Android itself stops it from going online.

**Play it or get the Android app: https://shiv-kt.github.io/Chess_Kadanarangam/**

It runs on Android phones and in a browser on a computer. For how it works inside, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Play on a computer

No install and no internet needed. Open `www/index.html` in Edge or Chrome.

### Copy it to another computer

Copy **the whole `www` folder**, by USB stick, zip or network. It is under 0.5 MB. Nothing else in this project is needed.

```text
www
  index.html   open this one
  icon.png     picture on the browser tab
  css          needed
  js           needed
  fonts        font licence only. The game runs without it, but keep it when sharing
```

1. If you zipped it, extract it first. The game does not start from inside a zip.
2. Keep the files together as they are. The `www` folder itself may be renamed or moved.
3. Double-click `index.html`. For quick access, right-click it and make a desktop shortcut.

Good to know:

- **Progress stays on each computer.** It is saved by the browser, not in the folder, so copying the folder does not copy players or stars.
- Edge and Chrome each keep their own progress. Use the same one every time.
- Clearing the browser's site data deletes progress. A private window does not keep it.
- Play in one window at a time. If the game was used in a second window, it says so and goes on with the newest progress.
- Mouse or keyboard: Tab reaches the board, the arrow keys walk over it, Enter picks up and puts down, Escape closes a box.

## Install on the phone

1. Download the APK from the [website](https://shiv-kt.github.io/Chess_Kadanarangam/) on the phone, or copy `dist/Kadanarangam.apk` to it (USB cable, or your own cloud drive).
2. Open it in the phone's Files app.
3. Android asks to allow installs from that app. Allow it, then tap Install.
4. Play Protect may say it does not know the developer, because the app is not from the Play Store. Choose to install anyway.
5. Turn the "allow installs" permission off again afterwards.

Needs Android 7.0 or newer.

To update later, install the new APK over the old one. Progress is kept. Uninstalling the app deletes all progress.

## What is in it

- Tournament practice: touch-move, clocks with added seconds, writing down moves, and 12 endgames against Elephant, the strongest friend
- Play nine animal friends, from very easy to hard, with optional head starts and clocks
- Two players on one screen: side by side, turning board, or face to face
- 23 lessons and 288 puzzles
- Hints, take-backs, an "Are you sure?" helper, and a look back over finished games
- Up to six players, each with their own stars, trophies and games
- Six boards, three piece sets, night colours

## Folders

| Folder | What it holds |
| --- | --- |
| `dist` | The finished APK |
| `index.html` | The website with the download link. It takes the banner design from `www/css/style.css` the version and date from `www/js/version.js`, and the ribbon words from `www/js/words.js` |
| `www` | The game (HTML, CSS, JavaScript, no libraries). **All you need on a computer** |
| `android` | The small Android wrapper |
| `signing` | **Not on GitHub.** The signing key and its password, which only the maker has |
| `test` | Tests. Run them all with `node test/run-all.js` |
| `tools` | Puzzle maker |

## Build

`build.ps1` needs no Gradle. It expects these, unzipped under `%USERPROFILE%\android-build`:

| Folder | Contents |
| --- | --- |
| `jdk` | Microsoft OpenJDK 17 |
| `build-tools` | Android build-tools 36 |
| `platform` | Android platform 36 |

### Rebuild the APK after a change

Everything the app shows is in `www`. After changing a file there, build a new APK. Run these in PowerShell, in this project's folder. Windows PowerShell 5.1 and PowerShell 7 both work.

**1.a First switch to the project folder.**
```powershell
Set-Location "C:\.......\Chess_Kadanarangam"
```

**1.b See which version you have.** Look for `versionCode` and `versionName`.

```powershell
& (Get-ChildItem "$env:USERPROFILE\android-build\build-tools\*\aapt2.exe" | Select-Object -First 1).FullName dump badging dist\Kadanarangam.apk | Select-Object -First 1
```

**2. Keep the old APK.** The build always writes to `dist\Kadanarangam.apk`, so copy the current one first, with its version in the name.

```powershell
Copy-Item dist\Kadanarangam.apk dist\Kadanarangam-<<VERSION>>.apk
```

**3. Make the change and save it.** The words in the ribbon are in `www\js\words.js`, and only there: the website follows by itself. Most other words are in `www\js\app.js`. Change only the words between the quotes, and write an apostrophe as `\'`, for example `'Let\'s play'`. For a quick look, open `www\index.html` in Edge.

**4. Build**, with both numbers higher than in step 1. It takes about 10 seconds.

```powershell
.\build.ps1 -Code 11 -Version 1.7.2
```

It worked if you see `Contents match www`. `-Version` is the number for people. `-Code` is the one Android compares: a phone refuses an APK with a lower code than the one it has. Raise it every time, so each build can be told apart.

The game shows `-Version` and the day of the build, for example "V 1.7.2 | 2 Jan 2027", in the ribbon on the start pages and at the end of Settings. The build writes both into `www\js\version.js`, so do not change that file by hand.

**5. Check the new APK.** This takes a few seconds and needs Node.js.

```powershell
node test/apk.test.js
```

**6. Try it on a virtual phone,** see [the next part](#try-the-apk-on-a-virtual-phone).

**7. Install it** over the old app, as described in [Install on the phone](#install-on-the-phone). Do not uninstall the old app first: that deletes all players and stars.

**Only the maker can build the APK for the website.** Without the `signing` folder the build makes a new key, and that APK cannot be installed over the published app. It is fine for testing. Please do not add an APK to a pull request.

### Try the APK on a virtual phone

This runs Android in a window on your computer (the Android Emulator). Besides the folders above it needs these, unzipped under `%USERPROFILE%\android-build\sdk`:

| Folder | Contents |
| --- | --- |
| `emulator` | Android Emulator |
| `platform-tools` | Android platform-tools, with `adb` |
| `system-images\android-35\default\x86_64` | Android 15 system image |

Run all steps in the same PowerShell window.

**1. Go to the project folder and say where the tools are.** Do both again in every new window.

```powershell
Set-Location "C:\.......\Chess_Kadanarangam"
```

```powershell
$sdk = "$env:USERPROFILE\android-build\sdk"; $adb = "$sdk\platform-tools\adb.exe"; $env:ANDROID_AVD_HOME = "$env:USERPROFILE\android-build\avd"
```

**2. Create the phone. Only once.** It is called `testphone` and has Android 15. Copy the whole block.

```powershell
$phone = "$env:ANDROID_AVD_HOME\testphone"
New-Item -ItemType Directory -Force "$phone.avd" | Out-Null
"path=$phone.avd", 'target=android-35' | Set-Content "$phone.ini"
@'
AvdId=testphone
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=2
hw.ramSize=3072
hw.lcd.width=720
hw.lcd.height=1480
hw.lcd.density=320
hw.keyboard=yes
hw.gpu.enabled=yes
hw.gpu.mode=auto
disk.dataPartition.size=6442450944
image.sysdir.1=system-images\android-35\default\x86_64\
tag.id=default
target=android-35
'@ | Set-Content "$phone.avd\config.ini"
```

It worked if `testphone` is in this list:

```powershell
& "$sdk\emulator\emulator.exe" -list-avds
```

**3. Start it.** Two windows open: the phone, and a black one with its messages. Leave the black one open, because closing it stops the phone. Type the next steps in your first PowerShell window, where you typed this one. On the first start the black window prints a few warnings, for example about `default_boot`, `quickbootChoice.ini` or `opengl32sw`. They are harmless: a new phone has nothing saved yet.

```powershell
Start-Process "$sdk\emulator\emulator.exe" '-avd testphone -port 5584'
```

**4. Wait until Android is ready.** The first start can take a few minutes. Go on when it says `Ready`.

```powershell
do { Start-Sleep 3; $up = & $adb -s emulator-5584 shell getprop sys.boot_completed 2>$null } until ("$up".Trim() -eq '1'); 'Ready'
```

**5.a. Install the APK.** It worked if the last line is `Success`. Players and stars of an older version stay. If it says `failed to stat`, you are not in the project folder: do the first line of step 1.

```powershell
& $adb -s emulator-5584 install -r dist\Kadanarangam.apk
```
**5.b. Check the installed Version.**  

```powershell
$adb -s emulator-5584 shell dumpsys package app.kadanarangam.chess | Select-String 'versionCode|versionName'
```

**6. Open the game.** Play a little, and check the ribbon and the version in it.

```powershell
& $adb -s emulator-5584 shell am start -n app.kadanarangam.chess/.MainActivity
```

Following warning message can be ignored: `Warning: Activity not started, intent has been delivered to currently running top-most instance.` This happens when the game/app is started but you again issued this command.

**7. Switch the phone off** when you are done.

```powershell
& $adb -s emulator-5584 emu kill
```

### Publish to GitHub

For the maker. Do this after the steps above, in the same project folder. The game, the website and git are all in this one folder. `.gitignore` keeps the `signing` folder, private notes and old APKs off GitHub, so never use `git add -f`. If the folder is in OneDrive, let it finish syncing first.

If a step shows something else than described here, stop there.

**1. Switch to the project folder.**

```powershell
Set-Location "C:\.......\Chess_Kadanarangam"
```

**2. Check the APK and the website.** Go on only if both pass: the first says `apk: ok`, the second says that all checks passed, for example `108 of 108`.

```powershell
node test/apk.test.js
```

```powershell
node test/site.test.js
```

**3. Save your changes in git.** First collect them and look at the list.

```powershell
git add .
```

```powershell
git status
```

`signing`, passwords and private notes must not be in the list. Then save them, with the new version and what changed between the quotes:

```powershell
git commit -m "Version 1.7.2: what changed"
```

**4. Get what others changed, then send yours.** If `git pull` brings changes to the game, build the APK again before you push. With nothing new it says `Already up to date.`

```powershell
git pull --no-rebase
```

```powershell
git push
```

It worked if the last lines contain `main -> main`.

**5. Check the live website.** Wait a minute or two first. If a check fails, wait another minute and try again.

```powershell
node test/site.test.js https://shiv-kt.github.io/Chess_Kadanarangam/
```

## Credits

Made by : **https://www.linkedin.com/in/shivtumma/.**

Code, pieces, sounds, lessons and puzzles were made for this game. The font is Fredoka, SIL Open Font License (`www/fonts/OFL.txt`).
