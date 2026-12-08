# Regression tests (Playwright)

End-to-end tests of the admin portal and the mobile app (web build), run against the
preview stand-in in `frontend/preview-server`. Every test sees the fictional sample data
in `seed.mjs`; nothing reaches AWS or any other host (requests that leave the machine are
blocked).

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm test:regression
```

The web and mobile apps need their own dependencies (`pnpm install` in `frontend/web` and
`frontend/mobile`). Playwright starts preview mode itself (stand-in on 4010, portal on
3100, mobile app on 8090); locally it reuses servers that `pnpm preview` already started.

Useful options:

```powershell
pnpm test:regression --project=chromium       # desktop Chromium only
pnpm test:regression --project=pixel-7        # mobile app at Pixel 7 size (412x915)
pnpm test:regression e2e/admin --headed       # watch the admin tests run
pnpm exec playwright show-report e2e/.report  # open the last HTML report
```

Debugging a failure:

```powershell
pnpm test:regression --ui                                  # interactive runner: pick, watch, step
pnpm test:regression -g "task status menu" --debug         # one test, paused in the inspector
pnpm exec playwright show-trace e2e/.results/<test>/trace.zip
```

Running the pipeline on GitHub without opening a pull request:

```powershell
gh workflow run regression.yml --ref development
gh run watch
gh run download --name playwright-report
```

## Layout

- `admin/`: sign-in, board counts, reports list and details, task status, crew,
  announcements, sign out.
- `mobile/`: citizen (Home, My reports paging, a new report with a photo, thanks and
  comments), guest (report, then check it by code) and crew (start and finish a task with
  an evidence photo). These also run in the `pixel-7` project.
- `fixtures.ts`: resets the stand-in (`POST /__reset`) before every test and blocks
  outside requests. Tests run one at a time because the stand-in holds one set of data.
- `fixtures/waste-photo.y4m`: the clip Chromium's fake camera plays, so the apps' live
  camera takes a real photo.

## Writing tests

- Find elements by role, label or text (`getByRole`, `getByLabel`, `getByText`), never by
  CSS class, so the tests survive redesigns.
- When a test finds an app bug, mark it `test.fixme` with a comment linking the GitHub
  issue, rather than changing app code in the same pull request.
- Failed tests keep a trace, a screenshot and a video in `e2e/.results`; CI uploads them
  with the HTML report as the `playwright-report` artifact.
