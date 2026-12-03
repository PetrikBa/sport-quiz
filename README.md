# Sport Quiz

A mobile sports quiz game built as a web application and packaged for Android. The current scope and game rules are described in [SPEC.md](SPEC.md).

## Technologies

- **React 19** – user interface.
- **TypeScript 6** – type-safe application code.
- **Vite 8** – local development server and web app build tool.
- **Tailwind CSS 4** – styling through the Vite plugin.
- **Capacitor 9** – connects the web application to the native Android app (`android/`).
- **ESLint** – code quality and style checks.
- **Node.js test runner** – runs tests in the `tests/` directory.

## Requirements

- Node.js and npm
- Android Studio and the Android SDK for Android builds

## Run locally

```bash
npm install
npm run dev
```

Vite prints the local address where you can open the app in a browser.

## Useful commands

```bash
npm run build       # TypeScript check and production web build
npm run lint        # Run ESLint
npm test            # Run tests
npm run cap:sync    # Build the web app and sync it with the Android project
```

To open the Android project, use Android Studio and select the `android/` directory.
