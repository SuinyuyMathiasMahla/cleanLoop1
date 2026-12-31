# Preview mode

Run the admin portal and the mobile app against fictional sample data, with no AWS
account, no sign-in to a real user pool, and no risk to real reports.

```powershell
pnpm preview          # admin portal and mobile app (web build)
pnpm preview:web      # admin portal only, http://localhost:3100
pnpm preview:mobile   # mobile app only, http://localhost:8090
pnpm preview:empty    # both apps, with the accounts but no reports, tasks or alerts
```

Run these from the repository root. A "PREVIEW · sample data" badge shows in the corner
of both apps.

Empty mode shows every screen as a brand-new council and brand-new users see it. You
can also switch while it runs: `POST /__reset?data=empty` empties it, and
`POST /__reset?data=sample` brings the sample data back.

## Scenarios

`scenarios.mjs` reshapes the seed so particular screen states can be reached on demand:

| Scenario      | What it shows                                                         |
| ------------- | --------------------------------------------------------------------- |
| `sample`      | The standard data: reports in every status, three crews, some alerts  |
| `empty`       | Accounts only: every first-day empty state                            |
| `first-login` | A city in use, seen by a citizen who has just joined                  |
| `busy`        | 47 reports, 30 alerts per account, long French text: paging, overflow |
| `overdue`     | Active tasks past due and old pending reports, with alerts sent       |
| `crew-idle`   | Every task done and every report resolved                             |

Load one while preview runs, or start with it:

```powershell
pnpm preview:seed busy
pnpm preview --scenario overdue
```

`GET /__scenarios` lists them. Add a scenario to `scenarios.mjs` and the server, the
phone helper and the screen capture all pick it up.

## Jumping to a screen

`screens.mjs` lists every screen of both apps. In the mobile app, preview builds also
answer a sign-in link that loads a scenario, signs in as a sample account and opens a
screen in one step:

```
http://localhost:8090/preview?scenario=busy&as=crew@preview.test&to=/(crew)/tabs/tasks
```

Leave `as` empty to sign out. Outside preview mode the route only redirects home.

## On an Android phone

The mobile app runs natively on a phone, in Expo Go or a debug build, connected by USB or wireless
debugging. `adb reverse` forwards Metro (8081) and the stand-in (4010) to the phone, so
nothing listens on the network.

1. On the phone: Settings > Developer options > Wireless debugging > Pair device with
   pairing code. On the laptop, `adb pair <ip>:<pairing-port>` and type the code, then
   `adb connect <ip>:<port>` with the port shown on the Wireless debugging screen.
   Pairing is needed once per laptop.
2. Install an app to run the code in. Expo Go from the Play Store works only while it
   supports the app's Expo SDK (57), and the Play Store carries only the newest.
   Otherwise build the project's own debug app once (about 20 minutes the first time).
   On Windows, build from a short folder with flat packages: under a long path such as
   OneDrive, native files pass the 260-character limit, and pnpm's linked folders send
   CMake into a loop ("build.ninja still dirty after 100 tries").

   ```powershell
   robocopy frontend\mobile C:\cl\mobile /E /XD node_modules android ios dist .expo /XF .env*
   Set-Content C:\cl\mobile\.npmrc 'node-linker=hoisted'
   pnpm --dir C:\cl\mobile install --frozen-lockfile
   pnpm --dir C:\cl\mobile exec expo run:android --no-bundler
   ```

   The build only carries the native modules; the JavaScript still comes from this
   repository's Metro, so rebuild only when native dependencies change. The helper uses
   the debug app when it is installed, and Expo Go otherwise.

3. Start preview for the phone and drive it from a second terminal:

```powershell
pnpm preview:phone
pnpm phone list
pnpm phone open citizen-home
pnpm phone open crew-task-detail --scenario overdue
pnpm phone seed empty
pnpm phone tour --scenario busy
```

`tour` opens every screen in turn and saves a device screenshot of each to
`e2e/.screens/phone/<scenario>/`. Set `ANDROID_SERIAL` when more than one device is
attached.

## Screen capture

`pnpm screens` photographs every screen of both apps at the Chrome DevTools review
sizes (phones, tablets, foldables and the laptop) for the sample and empty data, flags
any page that scrolls sideways, and builds a gallery at `e2e/.screens/index.html`.

```powershell
pnpm screens
pnpm screens --project=mobile
$env:SCREENS_SCENARIOS='busy,overdue'; pnpm screens
$env:SCREENS_VIEWPORTS='pixel-7,laptop'; pnpm screens
```

## Sample accounts

Any password works. Sign-up confirmation and password-reset codes are always `123456`.

| Email                    | Role                                          |
| ------------------------ | --------------------------------------------- |
| `admin@preview.test`     | Admin (portal)                                |
| `citizen@preview.test`   | Citizen with reports in every status          |
| `neighbour@preview.test` | A second citizen                              |
| `crew@preview.test`      | Crew lead with an active and a completed task |
| `crew2@preview.test`     | Crew lead with an assigned task               |
| `crew3@preview.test`     | Crew companion                                |

Every name, email and phone number in `seed.mjs` is made up.

## Cities

The stand-in serves the real list in `backend/config/cities.json` and a made-up second city from
`cities.json` in this folder, so the first launch always has a choice to make. Add a city to either
file and restart: the apps need no change. The app also ships with a copy of the real list, in
`frontend/mobile/src/config/cities.json`, for a first launch without a connection.

## Sample photos

`photos/` holds real photos from Wikimedia Commons, cropped to 4:3, resized to 800 by 600
and compressed. They stay under the licence shown. They stand in for the made-up reports and
do not show the places those reports name, apart from the university gate. Neither app ships
them.

| File                 | Original                                                                                                                                                                    | By         | Licence                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------- |
| `street-bags.jpg`    | [Accumulation de déchets en milieu urbain – Douala.jpg](https://commons.wikimedia.org/wiki/File:Accumulation_de_d%C3%A9chets_en_milieu_urbain_%E2%80%93_Douala.jpg)         | Sid Mbog   | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `market-street.jpg`  | [Accumulation de déchets en milieu urbain – Douala - 3.jpg](https://commons.wikimedia.org/wiki/File:Accumulation_de_d%C3%A9chets_en_milieu_urbain_%E2%80%93_Douala_-_3.jpg) | Sid Mbog   | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `roadside-heap.jpg`  | [Accumulation de déchets en milieu urbain – Douala - 5.jpg](https://commons.wikimedia.org/wiki/File:Accumulation_de_d%C3%A9chets_en_milieu_urbain_%E2%80%93_Douala_-_5.jpg) | Sid Mbog   | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `full-container.jpg` | [Overflowing Bin Talpiot 01.jpg](https://commons.wikimedia.org/wiki/File:Overflowing_Bin_Talpiot_01.jpg)                                                                    | SuperJew   | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| `blocked-drain.jpg`  | [Illegal waste dump in Nigeria 05.jpg](https://commons.wikimedia.org/wiki/File:Illegal_waste_dump_in_Nigeria_05.jpg)                                                        | Aishatu98  | [CC0](https://creativecommons.org/publicdomain/zero/1.0/)       |
| `loose-litter.jpg`   | [Illegal waste dump in Nigeria 10.jpg](https://commons.wikimedia.org/wiki/File:Illegal_waste_dump_in_Nigeria_10.jpg)                                                        | Aishatu98  | [CC0](https://creativecommons.org/publicdomain/zero/1.0/)       |
| `dumped-bags.jpg`    | [Illegal waste dump in Nigeria 06.jpg](https://commons.wikimedia.org/wiki/File:Illegal_waste_dump_in_Nigeria_06.jpg)                                                        | Aishatu98  | [CC0](https://creativecommons.org/publicdomain/zero/1.0/)       |
| `clean-gate.jpg`     | [UB Junction.jpg](https://commons.wikimedia.org/wiki/File:UB_Junction.jpg)                                                                                                  | Betterfoto | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## How it works

- `server.mjs` is a stand-in for the backend. It answers every route in
  `docs/api/openapi.yaml`, with the same rules as the Lambda handlers: automatic
  assignment to the nearest crew within 25 km, reports following their task, evidence
  checks and notifications.
- It also answers the Cognito calls the apps make (sign-in, sign-up, refresh) with
  unsigned tokens that carry the right role.
- Photo uploads go to the stand-in instead of S3, in memory.
- `start.mjs` starts the stand-in and the apps with their API and sign-in addresses set
  to it, through environment variables that take precedence over any `.env` file.

The stand-in listens only on this machine (`127.0.0.1:4010`). Data lives in memory:
restart it, or `POST http://127.0.0.1:4010/__reset`, to get the seed back.

## SLA watchdog

As in the backend, a watchdog runs every minute. Reports still pending after the SLA in
`backend/config/sla.json` (60 minutes) and active tasks past their due time are escalated
to the admins once, and tasks to their crew too. The sample data starts with three
pending reports older than an hour, so the admin sees three "Report waiting too long"
alerts within a minute. To run it at once instead of waiting:

```powershell
curl.exe -X POST http://127.0.0.1:4010/__sla-sweep
```

It returns how many reports and tasks it escalated; a second call returns zero.

## Keeping it honest

When a route or rule changes in the backend, change it here in the same pull request,
as with the contract. Preview mode tests the apps, not the Lambda code: backend changes
still need the dev stack.

## Limits

- Google sign-in (the Cognito hosted page) is not available in preview.
- The mobile app runs as a web build, or natively in Expo Go on an Android phone over
  adb (see above). iPhones are not covered, as `adb reverse` has no iOS equivalent.
