# Sport Quiz — Chat Handoff

This is a project and conversation summary for continuing work in a new chat. It is not a verbatim transcript.

## Project

- Android sports quiz built as a mobile-first web app.
- Stack: React, strict TypeScript, Vite, Tailwind CSS, Capacitor.
- `SPEC.md` is the product source of truth. It intentionally includes nested categories (up to three levels), hybrid local/remote dataset loading with caching/offline fallback, haptics, and quiz shuffling.
- `README.md` has a short English project and technology overview.

## Implemented features

- Native haptics through `@capacitor/haptics`, isolated behind a safe adapter.
- Persisted vibration setting `hapticsEnabled`, default `true`, with a Settings toggle.
- Haptic feedback on level start, correct/incorrect answers, timeouts, and level pass/fail.
- Fisher–Yates shuffle for level question order and answer options, using an injectable random source.
- Optional question flag `shuffleOptions: false`; omitted means options are shuffled.
- The shuffled questions/options and recalculated `correctIndex` are stored in the resumable session. Continue restores the same order. 50:50 uses the prepared option indexes.
- Runtime validation checks the optional shuffle flag.

## Latest verification

- `npm.cmd test` — passed, **31 tests**.
- `npm.cmd run build` — passed (TypeScript and Vite production build).
- `git diff --check` — passed.
- Capacitor sync and Gradle have not been run in the sandbox. The developer will run Android verification manually.

## Manual Android verification

Run in regular PowerShell outside the sandbox:

```powershell
Set-Location C:\Users\work\sport-quiz
npx cap sync android
Push-Location .\android
.\gradlew.bat assembleDebug
Pop-Location
```

Expected APK: `android\app\build\outputs\apk\debug\app-debug.apk`.

## Collaboration preferences

- Read `AGENTS.md` and `SPEC.md` before feature work.
- Follow the four-role workflow sequentially and stop at human gates unless the developer explicitly authorizes continuing.
- Keep diffs scoped and report actual test/build output.
- Do not run `npx cap sync` or Gradle in the sandbox.
- Do not add packages or Capacitor plugins without authorization.

## Last known working tree

The current shuffle feature changes are in `SPEC.md`, `src/domain/game.ts`, `src/domain/question.ts`, `src/domain/questionValidation.ts`, `src/domain/shuffle.ts`, and the related game, persistence, and question validation tests. The handoff file itself is an additional new file.
