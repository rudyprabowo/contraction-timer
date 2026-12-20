# ContractionTimer

A calm, distraction-free mobile contraction timer for expectant parents approaching labor, built with **React Native + Expo SDK 52 (TypeScript)** and a local **Android native module** for the floating overlay bubble and foreground service.

## Features

- **Large, accessible single-button timer** — warm dark-first palette (with light mode toggle), high-contrast tabular numerals, gentle pulse while active, haptic feedback, and keep-screen-awake while timing.
- **Accidental-tap protection** — taps under 5 seconds prompt to discard or keep, plus a brief **Undo** banner after starting, stopping, or deleting.
- **Reliable background timing** — stores epoch timestamps in `AsyncStorage` and immediately recalculates on app resume, so elapsed/rest timers stay accurate even when the screen locks.
- **Android floating overlay bubble** — compact draggable Start/Stop pill over other apps backed by a Foreground Service and persistent notification (`modules/floating-overlay/`), with a graceful permission modal explaining *"Display over other apps"*.
- **Optional post-contraction context** — quick one-tap `Mild` / `Moderate` / `Strong` intensity chips, optional notes on edit, and a **Water broke** timestamp toggle.
- **Pattern tracking & summaries** — automatic duration and start-to-start interval math, rolling 1-hour stats (count, average duration, average interval), customizable **5-1-1 / 4-1-1 / 3-1-1 / Custom** rule indicators, archived past sessions, and **Share / Copy** plain-text export.
- **Supportive care-provider shortcut** — configurable OB/midwife/triage and emergency contacts with confirmation before dialing, paired with a clear medical disclaimer.

## Local Setup

> **Note on Node.js version:** Expo SDK 52's CLI (`npm start`) requires **Node.js 20 or 22 LTS**. TypeScript checking (`npm run typecheck`) and unit tests (`npm test`) also run on Node 16.

```bash
cd d:\Works\Project\contraction-timer
npm install
```

### Scripts

- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run unit tests (`vitest run`)
- `npm start` — Start Expo dev server (requires Node 20/22 LTS)
- `npm run android` — Launch on Android emulator/device (requires Node 20/22 LTS + Android SDK)
- `npm run web` — Preview in browser (requires Node 20/22 LTS)

## Build Installable APK via GitHub Actions (Recommended)

This project includes a GitHub Actions workflow at `.github/workflows/build-android-apk.yml` that builds a ready-to-install Android `.apk` (including the native floating overlay bubble) in the cloud — no Android Studio, JDK, or Expo account required.

1. Create a new empty repository on [GitHub](https://github.com/new) (e.g., `contraction-timer`).
2. Push this folder to your repository:
   ```bash
   cd d:\Works\Project\contraction-timer
   git remote add origin https://github.com/<YOUR_USERNAME>/contraction-timer.git
   git push -u origin main
   ```
3. Open your repository on GitHub and click the **Actions** tab.
4. Wait for **Build Android APK** to finish (you can also trigger it manually via **Run workflow**).
5. Open the completed run, scroll to **Artifacts**, and download **`ContractionTimer-android-apk`**.
6. Unzip the download on your computer or Android phone, transfer `app-release.apk` to your phone, tap it, and allow *"Install unknown apps"* when prompted.
7. Inside the app, tap **Bubble** in the top bar (or enable **Floating Overlay Bubble** in **Settings**) and grant *"Display over other apps"*.

## Enable Instant Code-Only Partner Sync (Supabase — No Email Required)

1. Create a free project at [supabase.com](https://supabase.com) (or via **Vercel → Storage → Supabase**).
2. Open **SQL Editor** in Supabase, paste the contents of [supabase/schema.sql](supabase/schema.sql), and click **Run**.
   - Creates `partner_rooms`, `room_members`, and `shared_contractions` with Row-Level Security, `join_room_by_code` & `regenerate_room_code` RPCs, and Realtime enabled.
3. Enable **Anonymous Sign-Ins** so partners can link immediately with zero email or login:
   - Go to **Authentication → Providers → Anonymous Sign-Ins** and toggle it **On**.
4. *(Optional)* Enable Google OAuth if you want account backup:
   - Go to **Authentication → Providers → Google** and add your Google Cloud OAuth Client ID & Secret.
   - Go to **Authentication → URL Configuration → Redirect URLs** and add `contractiontimer://auth-callback`.
5. Add your Supabase keys as GitHub repository secrets (**Settings → Secrets and variables → Actions → New repository secret**):
   - `EXPO_PUBLIC_SUPABASE_URL` — your Supabase Project URL
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` — your Supabase `anon` / public key
6. Push (or click **Run workflow** in the Actions tab) to rebuild `app-release.apk`.
7. On both phones: open **Settings → Partner sync**, enter a short display name (e.g., `Mom` / `Partner`), tap **Create share code** on one phone, and enter that 6-character code on the other and tap **Join**. The room owner can **Remove** a partner or generate a **New code** anytime (removed phones stop syncing immediately while keeping their local copy).

## Enabling the Android Floating Overlay Bubble (Manual / Local)

Expo Go does not load custom native modules, so the system-wide floating overlay bubble is active in custom Android dev builds or release APKs:

```bash
# Option A: Build locally (requires Android Studio / JDK 17 + Node 20/22 LTS)
npx expo prebuild --platform android
npx expo run:android

# Option B: Cloud APK build with EAS Build
npx eas-cli build --platform android --profile preview
```

In Expo Go or Web preview, all other features (timing, background-accurate math, summaries, editing, sessions, and export) work normally, and tapping **Bubble** shows a helpful note.

## Project Structure

- `App.tsx` — App shell, header actions (Bubble toggle + Care Contacts call button), and 3-tab bottom bar.
- `src/screens/` — `TimerScreen.tsx`, `SummaryScreen.tsx`, `SettingsScreen.tsx`.
- `src/components/` — `CallContactModal.tsx`, `OverlayPermissionModal.tsx`, `EditContractionModal.tsx`.
- `src/context/ContractionContext.tsx` — State, persistence sync, undo logic, `AppState` resume handling, and overlay bridge.
- `src/utils/contractionMath.ts` — Pure duration, interval, rolling stats, pattern evaluation, and text summary export logic (tested in `contractionMath.test.ts`).
- `src/native/floatingOverlay.ts` — Safe TypeScript wrapper for the native Android module.
- `modules/floating-overlay/` — Local Expo Android Kotlin module & `ContractionOverlayService` foreground service.
- `plugins/withFloatingOverlay.js` — Expo config plugin ensuring Android overlay & foreground service permissions are merged.

## Medical Disclaimer

ContractionTimer tracks timing patterns for reference only. It cannot predict the exact time of labor or replace medical advice from your doctor, OB/GYN, or midwife. Always contact your care provider if you have concerns, your water breaks, you notice bleeding, reduced baby movement, or severe pain.
