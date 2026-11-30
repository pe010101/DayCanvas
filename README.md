# DayCanvas

DayCanvas is a mobile drawing app built with React Native and Expo. Every day all users get the same drawing theme. You draw on a canvas, publish your picture, and see what other people drew.

## Features

- Register, log in and log out (the session is remembered).
- A new theme every day at 00:00 UTC, the same for everyone. There are 14 themes that repeat in a cycle.
- Free drawing with a finger or mouse: 8 colours, 3 brush sizes, an eraser (white), undo and clear.
- Save a draft on the device and continue later.
- Publish a drawing. It appears in the main feed, in your profile and on the "Theme of the day" screen.
- See all drawings for the current theme from every day it was used, not only today.
- Like drawings, comment on them (up to 300 characters) and delete your own comments and drawings.

## Tech stack

- React Native + Expo, TypeScript
- React Navigation
- AsyncStorage for local data (demo mode)
- Firebase Authentication + Realtime Database (optional, for a shared online feed)

## Getting started

You need Node.js 24 and npm.

```bash
npm ci          # install dependencies
npm run web     # run in the browser
npm start       # run on a phone with Expo Go or in an emulator
```

## Demo mode and Firebase

By default the app runs in **demo mode**: accounts and drawings are stored only on your device. This is enough for trying the app. Don't use real passwords in demo mode.

To use a real shared feed with Firebase:

1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_BACKEND=firebase` and fill in your Firebase Web App config.
3. In the Firebase console, enable Email/Password sign-in and Realtime Database.
4. Upload the rules from `database.rules.json` to your database.
5. Restart Expo (`npx expo start --clear`).

## Tests

```bash
npm run typecheck   # TypeScript check
npm test            # unit tests
npm run test:rules  # Firebase rules tests (needs Firebase CLI and Java)
```

See [docs/TESTING.md](docs/TESTING.md) for manual test steps.

## Limitations

- Up to 40 strokes per drawing and 100 points per stroke.
- The feed shows the latest 100 drawings; there is no pagination yet.
- The theme history screen loads all drawings from the database. This is fine for a small project, but it would need pagination with many users.
- No layers, fill tool or PNG export yet.
- The app has been tested in the browser, but not yet on a real phone or with a live Firebase project.