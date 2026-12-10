# E2E Tests — Playwright + Cucumber

End-to-end tests using [Playwright](https://playwright.dev/) (browser library) and [Cucumber](https://cucumber.io/) (BDD runner).

## Stack

| Layer              | Technology                                 |
| ------------------ | ------------------------------------------ |
| Browser automation | `playwright` (Chromium)                    |
| Test runner / BDD  | `@cucumber/cucumber`                       |
| Reporting          | `allure-cucumberjs` + `allure-commandline` |
| Language           | JavaScript (ESM, Node ≥ 24)                |

## Prerequisites

- **Node.js ≥ 24.22.3** (see `.nvmrc` and `engines` in `package.json`) — if your system default is older, activate it via nvm first:
  ```sh
  export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh" && nvm use
  ```
- **Docker** — required for localstack mode
- **Dependencies** — installs npm packages and the Chromium browser:
  ```sh
  npm ci
  ```

## BrowserStack (real devices)

The upload and draw journeys can run on a real iPhone (Safari) and a real Android phone (Chrome) via BrowserStack.
The app runs in the localstack docker compose stack, and the device reaches it through a BrowserStack Local tunnel
that the test run starts itself.

```sh
docker compose up --wait -d
BROWSERSTACK_USERNAME=... BROWSERSTACK_ACCESS_KEY=... BROWSERSTACK_DEVICE=iphone npm run test:e2e:browserstack
```

`BROWSERSTACK_DEVICE` picks the device or browser, for example `iphone`, `android`, `chrome-windows` or `firefox-macos-latest-3`;
the full list is in `test/support/browserstack.js`. Desktop Safari and Firefox are BrowserStack's patched Playwright WebKit and Firefox builds.
Android runs the upload and draw full journeys. The iPhone runs the upload journey only, because BrowserStack's iOS Playwright
sends synthetic events that the draw map doesn't respond to.
In GitHub Actions the **Run Journey Tests on BrowserStack** workflow runs every device and browser as its own job on manual dispatch and on weekday mornings (06:00 UTC, Monday to Friday).
It needs the `BROWSERSTACK_USERNAME` and `BROWSERSTACK_ACCESS_KEY` repository secrets.

---

## Run modes

There are three ways to run the tests, depending on what you are testing against.

### Mode 1 — Localstack (Docker Compose)

**Recommended for most developers.** Starts the full stack in Docker containers, runs the tests, then you tear down.
No manual service setup required.

```sh
# Build images from source and start all services, then run the tests
npm run test:localstack

# Tear down afterwards
npm run compose:down
```

**Sibling repositories required.** The build step compiles nrf-backend and nrf-impact-assessor from source.
Clone them as siblings of this repo before running:

```sh
git clone git@github.com:DEFRA/nrf-backend.git ../nrf-backend
git clone git@github.com:DEFRA/nrf-impact-assessor.git ../nrf-impact-assessor
```

Your directory layout should look like this:

```
parent-directory/
  nrf-journey-tests/   ← this repo
  nrf-backend/         ← required
  nrf-impact-assessor/ ← required
```

What the script does:

1. Builds `nrf-backend` and `nrf-impact-assessor` Docker images from `../nrf-backend` and `../nrf-impact-assessor`
2. `docker compose up --wait -d` — starts all services and waits for healthchecks to pass
3. `DEFRA_ID_MODE=stub npm run test:e2e:debug` — runs Cucumber against `http://localhost:3000` (the nginx proxy), signing in through the defra-id-stub in a visible (headed) browser

Services started: nrf-frontend, nrf-admin-frontend (sign-in off), nrf-backend, nrf-impact-assessor, postgres (+ liquibase migrations), mongodb (+ EDP seed), redis, localstack (AWS mock: S3, SQS, SNS), and cdp-uploader.

**With specific image tags** (uses pre-built images instead of building from source):

```sh
NRF_FRONTEND=1.2.3 NRF_BACKEND=2.3.4 npm run test:localstack
npm run compose:down
```

`test:localstack` always runs **headed** (a visible browser window) — it delegates to `npm run test:e2e:debug`, which sets `E2E_HEADFUL=true`. To run headless against the same stack:

```sh
docker compose up --wait -d
DEFRA_ID_MODE=stub npm run test:e2e
npm run compose:down
```

---

### Mode 2 — Hybrid (local nrf-frontend, Docker infrastructure)

Use this when you are actively developing nrf-frontend and want to run the full test suite against your local source without rebuilding a Docker image each time.

Infrastructure (postgres, redis, localstack, cdp-uploader, nrf-backend, etc.) runs in Docker. Only nrf-frontend runs directly on the host.

**Prerequisites** — clone nrf-frontend as a sibling if not already:

```sh
git clone git@github.com:DEFRA/nrf-frontend.git ../nrf-frontend
```

**Step 1 — start infrastructure and backend in Docker** (in one terminal):

```sh
docker compose build nrf-backend
docker compose up -d \
  localstack redis postgres mongodb \
  cdp-uploader liquibase impact-assessor-migration \
  edp-seed wwtw-seed nrf-impact-assessor nrf-backend defra-id-stub \
  nrf-admin-frontend
```

Wait for the stack to be healthy (check with `docker ps`).

**Step 2 — start nrf-frontend locally** (in a separate terminal):

```sh
cd ../nrf-frontend
NODE_ENV=development \
DEFRA_ID_BASE_URL=http://defra-id-stub.localhost:3200 \
DEFRA_ID_WELL_KNOWN_PATH=/cdp-defra-id-stub/.well-known/openid-configuration \
DEFRA_ID_CLIENT_ID=client-test \
DEFRA_ID_CLIENT_SECRET=test_value \
DEFRA_ID_SERVICE_ID=service-test \
DEFRA_ID_SCOPES=openid,offline_access \
DEFRA_ID_REDIRECT_HOSTS=http://defra-id-stub.localhost:3200 \
NRF_BACKEND_API_URL=http://localhost:3001 \
CDP_UPLOADER_URL=http://localhost:7337 \
REDIS_HOST=localhost \
node src/index.js
```

**Step 3 — run the tests**:

```sh
npm run test:e2e:local

# Headed mode — opens a visible browser window
npm run test:e2e:debug
```

Both use Playwright's bundled Chromium, which renders the draw map headed and headless. Set `BROWSER_CHANNEL=chrome` to use your system Chrome instead; it was much slower to load the map in testing.

**Tear down** when done:

```sh
docker compose down
```

> **Why these env vars?** nrf-backend is exposed on host port 3001 and cdp-uploader on 7337. Without `NRF_BACKEND_API_URL` and `CDP_UPLOADER_URL` the frontend defaults to localhost:4001 and relative upload URLs respectively, which do not work outside the Docker proxy. `REDIS_HOST=localhost` tells the frontend to use the Redis instance exposed on host port 6379.

---

### Mode 3 — CDP cloud environment

Use this to run tests against a service already deployed on the CDP platform (AWS).
No Docker Compose is needed — the service is already running in the cloud.

```sh
# Against the dev environment
ENVIRONMENT=dev npm run test:e2e

# Against the test environment
ENVIRONMENT=test npm run test:e2e
```

The URL is constructed automatically as:
`https://nrf-frontend.<ENVIRONMENT>.cdp-int.defra.cloud`

In GitHub Actions this is triggered by passing the `environment` input to the reusable action — see [Calling the action from another repo](#calling-the-action-from-another-repo) below.

---

## Generate and view the Allure report

```sh
# Generate HTML report from the latest run
npm run report

# Open the report (opens index.html in allure-report/)
npx allure open allure-report
```

Screenshots of failed scenarios are automatically attached to the report.

---

## Debug a failing scenario

1. Run headed: `npm run test:e2e:debug`
2. To pause at a specific step, add `await this.page.pause()` in a step definition — Playwright Inspector opens automatically in headed mode.
3. Check the Allure report for screenshots taken at the point of failure.

---

## Folder structure

```
test/
  features/           # Gherkin .feature files
  step-definitions/   # Cucumber step implementations
  page-objects/       # Page Object classes (extend BasePage)
    BasePage.js       # Playwright helpers: goto, click, fill, text, waitFor, title
    page.js           # Base page with pageHeading locator
    home.page.js      # HomePage — open()
  support/
    fake-sscl.js      # Control API of the local fake SSCL: clear its fault and replies, wait for a file to arrive
    defra-id/         # Sign-in for scenarios that need it: index.js picks stub or real; stub/ and real/ hold each flow
    world.js          # Cucumber World: launches browser, exposes this.page + this.pageObjects
    hooks.js          # Before/After lifecycle; screenshot on failure; FAILED file on suite failure
cucumber.js           # Cucumber profile configuration
```

## Environment variables

| Variable             | Default                 | Description                                                                                                                                                                                                                                              |
| -------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENVIRONMENT`        | —                       | CDP environment name (e.g. `dev`, `test`). Constructs the CDP cloud URL — takes highest priority.                                                                                                                                                        |
| `BASE_URL`           | `http://localhost:3000` | Full base URL override. Used when `ENVIRONMENT` is not set.                                                                                                                                                                                              |
| `ADMIN_BASE_URL`     | `http://localhost:3002` | The admin frontend, where the request to use journeys check the saved quote. Used when `ENVIRONMENT` is not set. The check runs locally and in `test` only, the environments where admin sign-in is off. Also used by the `@local-stack` SSCL scenarios. |
| `BROWSER`            | `chromium`              | Browser engine to use. Accepted values: `chromium`, `firefox`, `webkit`. Defaults to `chromium`.                                                                                                                                                         |
| `PARALLEL_WORKERS`   | `3`                     | Number of scenarios to run in parallel (ignored for BrowserStack, which runs serially).                                                                                                                                                                  |
| `E2E_HEADFUL`        | `false`                 | Set to `true` to run with a visible browser window. Always true under `test:localstack` and `test:e2e:debug`.                                                                                                                                            |
| `NRF_FRONTEND`       | `latest`                | Docker image tag for nrf-frontend used in localstack mode.                                                                                                                                                                                               |
| `NRF_BACKEND`        | `latest`                | Docker image tag for nrf-backend used in localstack mode.                                                                                                                                                                                                |
| `NRF_ADMIN_FRONTEND` | `latest`                | Docker image tag for nrf-admin-frontend used in localstack mode.                                                                                                                                                                                         |
| `NOTIFY_API_KEY`     | <secret>                | API key for test to access Notify sent emails. Get from another team dev, or CDP secrets                                                                                                                                                                 |
| `DEFRA_ID_MODE`      | `real`                  | `stub` signs in through the defra-id-stub; `real` through the non-prod Defra ID. See below.                                                                                                                                                              |
| `LOCAL_STACK`        | —                       | `true` runs the `@local-stack` scenarios, against the nrf-solution Tilt stack (see below).                                                                                                                                                               |
| `FAKE_SSCL_URL`      | `http://localhost:3020` | The fake SSCL's control API, for `@local-stack` scenarios. Local stack only.                                                                                                                                                                             |

---

### Local-stack scenarios

Scenarios tagged `@local-stack` need services that exist only in the nrf-solution Tilt stack, and run only with `LOCAL_STACK=true` and no `ENVIRONMENT`; otherwise they are skipped, as in CI, whose compose stack doesn't have those services. nrf-solution's `run-journey-tests.sh`, which its Tilt button runs, sets `LOCAL_STACK`. `@admin` scenarios drive the admin app (`ADMIN_BASE_URL`), which the local stack runs without sign-in, and skip the frontend's analytics set-up. Today that is `test/features/admin/sscl-file-exchange.feature`, which presses the SSCL test button and checks the fake SSCL (`FAKE_SSCL_URL`) accepted the file. It first clears the fake SSCL's fault and pull folder.

### Defra ID sign-in modes

Scenarios that need a signed-in user use `test/support/defra-id/index.js`, which switches on `DEFRA_ID_MODE`:

| Mode             | Used for                                 | How the user signs in                                                                                      |
| ---------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `stub`           | Pull requests and `test:localstack` runs | A fresh user is registered with the defra-id-stub per scenario, then removed. No credentials needed.       |
| `real` (default) | Deployed CDP environments, after merging | A non-prod [test account](https://eaflood.atlassian.net/wiki/spaces/NRFDT/pages/6575620298) via One Login. |

- The action sets the mode itself: `stub` for the Compose stack, `real` when the `environment` input is set.
- Real mode signs in with the shared non-prod account password, built in as a default (it is not a secret). Override it with `DEFRA_ID_USER_PASSWORD`. The account emails are also built in; override with `DEFRA_ID_INDIVIDUAL_EMAIL`, `DEFRA_ID_EMPLOYEE_EMAIL` or `DEFRA_ID_AGENT_EMAIL` if needed.
- Stub mode needs the Compose stack's `defra-id-stub` (port 3200). It is reached at `http://defra-id-stub.localhost:3200`: browsers resolve `*.localhost` to loopback, so nothing needs adding to `/etc/hosts`.
- Each user type (`individual`, `employee`, `agent`) has the same name and organisation in both modes, so one scenario can assert the same thing either way.
- Stub users must be registered before the browser reaches the sign-in page, because the stub lists users when it renders.
- A stub account's email address never matches the quote's, so the service asks about it after every sign-in. `signInToDefraId` answers that page with "Continue with this email address" unless the scenario passes `stopAtEmailCheck`. To get a matching address in stub mode, prepare an account with `email` (the step `I have a Defra ID account with the email address of my quote`).
- Signing in again asks Defra ID to show its sign-in screen again (`prompt=login`). The stub has to accept that parameter: images built before [DEFRA/cdp-defra-id-stub#43](https://github.com/DEFRA/cdp-defra-id-stub/pull/43) answer it with a 400. On the real Defra ID, `prompt=login` ends Defra ID's own session but not GOV.UK One Login's, so One Login signs the same account straight back in and the next account's sign-in page is never shown. The scenarios for signing in again are therefore tagged `@stub`.
- Scenarios tagged `@stub` run in stub mode only. They need something only the stub can do, such as an account with the email address of the quote. Real mode skips them.

### NOTIFY_API_KEY API key

Notify has two named API keys defined inside notify settings — use the one matching the environment under test:

| Environment                    | Notify key name    |
| ------------------------------ | ------------------ |
| Local, PR checks, CDP dev/test | `nrf-backend`      |
| Prod                           | `nrf-backend-prod` |

A .env.template file is provided for local development. Obtain the NOTIFY_API_KEY value from another team dev, and rename the file to .env.local
For pull requests, the secret is set in github - https://github.com/DEFRA/nrf-journey-tests/settings/secrets/actions
For journey tests running against CDP environments the secret is set in [CDP secrets](https://portal.cdp-int.defra.cloud/test-suites/nrf-journey-tests/secrets)

## Browser compatibility

By default all tests run in **Chromium**. To run against a different browser, set the `BROWSER` env var:

```sh
# Firefox
BROWSER=firefox npm run test:e2e:local

# WebKit (Safari engine)
BROWSER=webkit npm run test:e2e:local

# Chromium (default — explicit)
BROWSER=chromium npm run test:e2e:local
```

To run the full suite across all three browsers in sequence:

```sh
for browser in chromium firefox webkit; do
  BROWSER=$browser npm run test:e2e:local
done
```

> **Note:** `webkit` covers the Safari/WebKit engine. To test against the installed Microsoft Edge browser specifically, that requires Edge to be installed on the machine and is not currently wired up.

All three browser engines ship with the `playwright` package — no additional installation is needed.

---

## Calling the action from another repo

The `run-journey-tests/action.yml` composite action is designed to be called from a GitHub Actions workflow in the application repo (e.g. nrf-frontend).

**Localstack mode** — starts Docker Compose, runs tests on the runner host:

```yaml
- uses: DEFRA/nrf-journey-tests/run-journey-tests@main
  with:
    nrf-frontend: ${{ env.IMAGE_TAG }}
```

**CDP mode** — skips Docker Compose, runs tests against the deployed service:

```yaml
- uses: DEFRA/nrf-journey-tests/run-journey-tests@main
  with:
    environment: ${{ inputs.environment }} # e.g. "dev" or "test"
```

---

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

> Contains public sector information licensed under the Open Government licence v3
