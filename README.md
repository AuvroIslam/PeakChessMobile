<p align="center">
  <img src="docs/readme/banner.png" alt="PeakChess: ranked chess puzzles, battles and lessons" width="100%">
</p>

# PeakChess for Android

The PeakChess app: ranked one-on-one puzzle battles, solo runs, the leaderboard and the opening trainer,
on your phone. It is built with React Native (Expo) and uses the **same accounts and database as
[peakchess.tech](https://peakchess.tech)**, so your PLO, match history, run bests, linked Chess.com /
Lichess accounts and settings are the same on the website and in the app.

**Download:** the latest APK is on the [releases page](https://github.com/AuvroIslam/PeakChessMobile/releases)
(Android 7.0 or newer; allow installing from your browser the first time).

<img src="docs/readme/arena.png" alt="Ranked puzzle battles: a puzzle in play, the Arena and the leaderboard on a phone" width="100%">

## What's in the app

| | |
|---|---|
| **Home** | greeting, Play ranked, your numbers, top 5 players, picture tiles, play a friend |
| **Arena** | ranked puzzle and position battles (3 minutes, same items for both players), friend codes |
| **Runs** | Puzzle Run and Position Run: three lives, rising difficulty, best scores |
| **Ranks** | the top 100 by PLO, player profiles with match history and linked Chess.com / Lichess games |
| **Learn** | the opening trainer; middlegame lessons and endgame drills open on the website for now |
| **Settings** | name, linked accounts, board colours, coordinates, move dots, animation, sound, motion |

Guests play straight away (an anonymous account, like the website). Signing in with Google or email keeps
everything, and a Google account is the same PeakChess account as on the website.

## How it connects

| What | Where |
|---|---|
| Accounts, PLO, leaderboard, matches, synced settings | Firebase project `chessmove` (same as the website; rules live in the website repo) |
| Ranked and friend matches | the PeakChess API server, `wss://chessmove-api.onrender.com/ws` |
| Practice puzzles and positions for the runs | `https://peakchess.tech/data/*.json` |
| Linked games | the public Chess.com and Lichess APIs. Lichess refuses game exports to unidentified clients (Android's networking says `okhttp`), so the app sends `User-Agent: PeakChess/1.0 (Android; +https://peakchess.tech)` |

`src/lib/` holds the website's own logic (auth, arena client, profiles, settings sync, game import),
copied over with small changes for the phone: storage goes through AsyncStorage (`src/lib/storage.ts`),
sounds are pre-rendered WAV files (`scripts/make-sounds.mjs`), and Google sign-in uses Android's own account
picker instead of the website's popup.

## Run it

You need Node 20+, the Android SDK and JDK 17 or 21 (Android Studio's bundled JDK works).

```bash
npm install
cp .env.example .env     # then fill in the Firebase web config (same values as the website's VITE_FIREBASE_*)
npx expo run:android     # builds, installs on a connected phone or emulator, starts Metro
```

`.env` is not committed. Its `EXPO_PUBLIC_*` values are baked into the app at build time, so set it
before every build (or set them as EAS environment variables for cloud builds).

After the first build, `npx expo start` is enough while you change JavaScript.

**Windows:** if the native build stops with `ninja: error: mkdir(...): No such file or directory`, the
path is too long for the old Ninja in CMake 3.22. Install CMake 3.31 from the SDK Manager and add
`cmake.dir=C:/Users/<you>/AppData/Local/Android/Sdk/cmake/3.31.6` to `android/local.properties`.

```bash
npm run typecheck        # TypeScript
node scripts/make-sounds.mjs   # re-render the sound effects
```

## Release build

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease   # APK in android/app/build/outputs/apk/release/
```

Or build in the cloud with EAS: `npx eas-cli build --platform android`. For the Play Store, create
an upload key and set it in `android/app/build.gradle` (or let EAS manage it); never commit the key.

## Google sign-in

The website signs in with a Google popup; the app uses `@react-native-google-signin/google-signin`
(Android's account picker) and passes the ID token to Firebase (`signInWithCredential` in
`src/lib/auth.tsx`). For it to work:

- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in `.env` is the project's OAuth **web** client ID
  (Google Cloud > Credentials > "Web client (auto created by Google Service)").
- The Firebase project has an Android app `tech.peakchess.app` with the **SHA-1 of the key that signs
  the APK**. A build signed with a different key (your own release key, or Play App Signing) needs its
  SHA-1 added there too, or Google sign-in fails with `DEVELOPER_ERROR`. Get it with
  `keytool -list -v -keystore <keystore> -alias <alias>`.

## Credits

Chess pieces: the cburnett set by Colin M.L. Burnett (CC BY-SA 3.0), the same as the website.
