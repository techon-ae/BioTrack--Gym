# BioTrack phone app

Expo (SDK 58) app for Android and iOS. It uses the same API as the web app.

## What is in it

| Screen | What it does | Who sees it |
| :--- | :--- | :--- |
| Sign in | Email and password, company choice, two-step code, forgot password, server address | Everyone |
| Home | Punch button (six punch types and an optional remark) with the branch clock, a map of where you are and the punching area, shortcuts, today, this month, latest punches (tap an app punch to see it on a map) | Linked employees |
| Dashboard (Home) | Present today with a ring, late / not in / absent / on leave tiles, waiting approvals, last 7 days, departments, devices online, latest punches | Accounts with one of the Team rights (linked employees switch between Dashboard and My day) |
| Attendance | Swipeable month calendar coloured by result, tap a day for its punches | Linked employees |
| Requests | Own manual log, leave, overtime, training and shift change requests | Linked employees |
| Team | Approvals, reports, today's attendance with search and status filters | Accounts with one of those rights |
| Employee | One person's calendar and punches | `daily_attendance` or `punches` read |
| Reports | Every report of the web app (`REPORT_DEFINITIONS`), shown as cards | `reports` read |
| Employees (Team) | Staff by department, with search | `employees` read |
| Punch map | One day's app punches on a map, with who was outside the office area | `punches` read |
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

The company must have the app: the Super Admin switches on **Phone app** in the Add or Edit company dialog of
the web console. It is off by default. While it is off, the server refuses this app at sign-in and ends the
sessions it already has.

The API must include the sign-in change that returns `accessToken` to requests with the header
`X-Client: mobile` (`apps/api/src/modules/auth/auth.controller.ts`). Older servers refuse the app with
"This server is too old for the app".

## Location and maps

A signed-in person cannot use the app until it may read a precise location and location is switched on
(`src/components/LocationGate.tsx`; it checks again every 3 seconds). This applies to everyone, including
admins. Apple may reject a store build that requires location for screens that do not need it.

Every app punch needs a location. The app waits up to 12 seconds for a position accurate to about 25 m
(`src/lib/location.ts`) and sends the best one it got. The server refuses a punch with no location, and one
rougher than 150 m (or than the radius of the branch area, when punching is limited to it). The street address
comes from the phone's own geocoder: it is shown for information and the server does not check it.

Screens use `src/components/PlaceMap.tsx`. With a Google key, a build of the app shows Google's own map
(`react-native-maps`, `src/components/GoogleMap.tsx`). Without a key the map is Esri's street map, drawn by
`src/components/TileMap.tsx` with no map library. Both show English names. Esri ties
commercial use to an ArcGIS licence. `EXPO_PUBLIC_MAP_TILES` and `EXPO_PUBLIC_MAP_CREDIT` (`VITE_MAP_TILES`
and `VITE_MAP_CREDIT` for the web app) name another tile service.

### Google Maps key

1. In the Google Cloud console, make a project with billing, and enable **Map Tiles API** (web) and
   **Maps SDK for Android** / **Maps SDK for iOS** (phone).
2. Create two keys. Web key: **API restrictions** Map Tiles API, **Application restrictions** your web
   address. Phone key: **API restrictions** the two Maps SDKs. An Android or iOS application restriction
   allows only one of the two platforms per key, and this app reads one key for both. Set a budget alert:
   anyone can read a key out of an app.
3. Web: put `VITE_GOOGLE_MAPS_KEY=...` in `apps/web/.env` (Docker: in `.env` beside `docker-compose.yml`;
   deploys: the repository variable of the same name), then build again.
4. Phone: put `EXPO_PUBLIC_GOOGLE_MAPS_KEY=...` in `apps/mobile/.env` and restart Expo (`npx expo start --clear`).
   For EAS builds set it as an EAS environment variable. The key is built into the app, so make a new build
   after adding or changing it. A key Google refuses shows an empty map on the phone, with no change to
   Esri. Expo Go on Android shows Google's map with Expo's own key; Expo Go on iOS uses the tile map.

The maps show the words "Google Maps" and Google's copyright line. Google prefers its logo where there is
room; that is not added.

## Face check

When the company switches on **Face check for app punches** (web: Settings), the app asks the person to agree
once, then takes one picture at each punch, looking straight. The server compares
it with the photo HR saved for the employee. The phone unlock prompt is not shown then. The person can
withdraw under **More**, which deletes their saved pictures. The pictures are deleted from the phone after the
upload.

### Taking the picture automatically

In the app's own build the phone finds the face (VisionCamera with ML Kit) and takes the picture by itself
once the person looks straight (`autoCaptureAdvice` in `packages/shared/src/face.ts`). After 12 seconds, or if the
detector fails, a button is offered too. Expo Go and the browser preview do not contain that native code, so
they show the button. The server judges the picture the same way in both cases.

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

All of it is done in the web app:

1. Super Admin: switch on **Phone app** for the company.
2. Rules, open a rule set, **App punching**: Off (the default), Only at their branch, or Anywhere. Use a
   personal rule set to give it to a few people.
3. Branches, row menu, **Set punching area**: click the building on the map and choose the radius.
4. Optional: Settings, Overview, Phone app, **Face check for app punches** (company admin only).

The server decides with its own clock, the branch area and the office IP list. The phone also refuses
positions that Android marks as made up, but a server cannot verify that.

## Notifications about requests

Approvers are told when a request waits, and the person when it is decided. Messages carry no names. They go
through Expo's service and Google or Apple, so they are off until you set them up:

1. Server: set `PUSH_NOTIFICATIONS=true`.
2. Run `npx eas-cli init` once (adds the project id to `app.json`).
3. Android: create a Firebase project for `ae.techon.biotrack`, put `google-services.json` in `apps/mobile`, add
   `"googleServicesFile": "./google-services.json"` under `android` in `app.json`, and upload the FCM key with
   `npx eas-cli credentials`. iPhone needs an Apple Developer account.
4. Build the app again. Expo Go cannot receive them.

## Build for the stores

Use EAS Build (`npx eas-cli build`) with your own Expo account. The package name is `ae.techon.biotrack`.

## Not built

QR punching, Wi-Fi auto punch, request attachments,
offline punching, and the admin pages of the web app.

## Files

- `src/app` screens (Expo Router)
- `src/components` UI parts that mirror `@biometric/ui`
- `src/theme.ts` the web design tokens
- `src/lib` API client, session, permissions, formatting
- `metro.config.js` lets the app use `packages/shared` straight from source
