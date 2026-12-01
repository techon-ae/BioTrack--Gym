# BioTrack phone app

Expo (SDK 58) app for Android and iOS. It uses the same API as the web app.

## What is in it

| Screen | What it does | Who sees it |
| :--- | :--- | :--- |
| Sign in | Email and password, company choice, two-step code, forgot password, server address | Everyone |
| Home | Punch button with the branch clock, position in the punching area, shortcuts, today, this month, latest punches | Linked employees |
| Attendance | Swipeable month calendar coloured by result, tap a day for its punches | Linked employees |
| Requests | Own manual log, leave, overtime, training and shift change requests | Linked employees |
| Team | Approvals, reports, today's attendance with search and status filters | Accounts with one of those rights |
| Employee | One person's calendar and punches | `daily_attendance` or `punches` read |
| Reports | Every report of the web app (`REPORT_DEFINITIONS`), shown as cards | `reports` read |
| More | Punches, shifts, leave balances, password, app lock, sign out | Everyone |

Reports can be read on the phone. Exporting them to a file is done in the web app.

## Unlock at each punch

When the company does not check faces, the app asks before a punch for the phone's fingerprint, face or passcode (`src/lib/identity.ts`). A phone
with no screen lock cannot punch. This proves the phone was unlocked, not who unlocked it, and the server
cannot check it.

## Run it

Install once (the app is not part of the pnpm workspace, so it uses npm):

```bash
cd apps/mobile
npm install
```

Point it at your API and start it:

```bash
# PowerShell: $env:EXPO_PUBLIC_API_URL="http://192.168.1.20:4000/api"; npm start
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api npm start
```

Use your computer's network address, not `localhost`: the phone is a different machine.
Without the variable the app uses `https://biotec.techon.ae/api`. The address can also be changed on the
sign-in screen. Plain `http://` is accepted only in development builds.

Open it in a development build (`npm run android` needs Android Studio) or in Expo Go that supports SDK 58.

Check types with `npm run typecheck`.

## Server requirement

The API must include the sign-in change that returns `accessToken` to requests with the header
`X-Client: mobile` (`apps/api/src/modules/auth/auth.controller.ts`). Older servers refuse the app with
"This server is too old for the app".

The position drawing on the punch screen needs `office` in `GET /api/punches/mine/clock`
(`apps/api/src/modules/punches/web-clock.service.ts`). Without it the app punches as before and hides the drawing.

## Face check

When the company switches on **Face check for app punches** (web: Settings), the app asks the person to agree
once, then takes two pictures at each punch: looking straight, and with the head turned. The server compares
them with the photo HR saved for the employee. The phone unlock prompt is not shown then. The person can
withdraw under **More**, which deletes their saved pictures. The pictures are deleted from the phone after the
upload.

### Taking the pictures automatically

In the app's own build the phone finds the face (VisionCamera with ML Kit) and takes each picture by itself
once the pose is right (`autoCaptureAdvice` in `packages/shared/src/face.ts`). After 20 seconds, or if the
detector fails, a button is offered too. Expo Go and the browser preview do not contain that native code, so
they show the button. The server judges the pictures the same way in both cases.

### Your own test build (needed for automatic capture)

Built in Expo's cloud, with your Expo account:

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli build --profile development --platform android
```

The first run asks to create the project and adds its id to `app.json`. Install the APK from the link the
build shows, then start the server of the app and open it from the installed BioTrack app:

```bash
# PowerShell: $env:EXPO_PUBLIC_API_URL="http://192.168.1.20:4000/api"; npx expo start
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api npx expo start
```

For Expo Go use `npx expo start --go`. An iPhone build also needs an Apple Developer account.

## Switching on punching from the app

Punching follows the rule set setting `web_punch` (`OFF`, `BRANCH_AREA`, `ANYWHERE`), which is `OFF` by
default. The web screens for it were removed, so today it can only be set through the API:

- `PATCH /api/rules/:id` with `webPunch`. This route saves the whole rule set, so read it first
  (`GET /api/rules/:id`) and send all its settings back with the new value.
- `PATCH /api/organization/branches/:id/location` with `latitude`, `longitude`, `radiusM` and optional
  `allowedIps` for the branch area

The server decides with its own clock, the branch area and the office IP list. The phone also refuses
positions that Android marks as made up, but a server cannot verify that.

## Build for the stores

Use EAS Build (`npx eas-cli build`) with your own Expo account. The package name is `ae.techon.biotrack`.

## Not built

QR punching, push notifications, Wi-Fi auto punch, punch remarks, break punches, request attachments,
offline punching, and the admin pages of the web app.

## Files

- `src/app` screens (Expo Router)
- `src/components` UI parts that mirror `@biometric/ui`
- `src/theme.ts` the web design tokens
- `src/lib` API client, session, permissions, formatting
- `metro.config.js` lets the app use `packages/shared` straight from source
