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
    defra-id/         # Sign-in for scenarios that need it: index.js picks stub or real; stub/ and real/ hold each flow
    world.js          # Cucumber World: launches browser, exposes this.page + this.pageObjects
    hooks.js          # Before/After lifecycle; screenshot on failure; FAILED file on suite failure
cucumber.js           # Cucumber profile configuration
```

## Environment variables

| Variable             | Default                 | Description                                                                                                                                                                                                                  |
| -------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ENVIRONMENT`        | —                       | CDP environment name (e.g. `dev`, `test`). Constructs the CDP cloud URL — takes highest priority.                                                                                                                            |
| `BASE_URL`           | `http://localhost:3000` | Full base URL override. Used when `ENVIRONMENT` is unset or empty.                                                                                                                                                           |
| `ADMIN_BASE_URL`     | `http://localhost:3002` | The admin frontend, where the request to use journeys check the saved quote. Used when `ENVIRONMENT` is unset or empty. The check runs wherever admin sign-in is off: by hand or in a workflow's local stack, and in `test`. |
| `BROWSER`            | `chromium`              | Browser engine to use. Accepted values: `chromium`, `firefox`, `webkit`. Defaults to `chromium`.                                                                                                                             |
| `PARALLEL_WORKERS`   | `3`                     | Number of scenarios to run in parallel (ignored for BrowserStack, which runs serially).                                                                                                                                      |
| `E2E_HEADFUL`        | `false`                 | Set to `true` to run with a visible browser window. Always true under `test:localstack` and `test:e2e:debug`.                                                                                                                |
| `NRF_FRONTEND`       | `latest`                | Docker image tag for nrf-frontend used in localstack mode.                                                                                                                                                                   |
| `NRF_BACKEND`        | `latest`                | Docker image tag for nrf-backend used in localstack mode.                                                                                                                                                                    |
| `NRF_ADMIN_FRONTEND` | `latest`                | Docker image tag for nrf-admin-frontend used in localstack mode.                                                                                                                                                             |
| `NOTIFY_API_KEY`     | <secret>                | API key for test to access Notify sent emails. Get from another team dev, or CDP secrets                                                                                                                                     |
| `DEFRA_ID_MODE`      | `real`                  | `stub` signs in through the defra-id-stub; `real` through the non-prod Defra ID. See below.                                                                                                                                  |

---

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
- A stub account's email address never matches the quote's, so the service asks about it after every sign-in. `signInToDefraId` answers that page with "Continue with this email address" unless the scenario passes `stopAtEmailCheck`. For an account that does match, a scenario prepares it with `stubEmail: 'seed'` (the step `I have a matching Defra ID account as an ...`) and creates the quote with its email address (`I have created a quote ... with the email address of my matching Defra ID account`). In stub mode the stub account then has the shared test mailbox's address, which no other scenario registers. In real mode the account has its own address, as every real account does, and the quote is created with that.
- A scenario that reads an email the service sends to the signed-in account, the request to use confirmation email, prepares that account as one `that can be emailed`, which sets `stubEmail: 'real'`. Notify delivers only to addresses allowed for its key, so the `nrf-backend` key must allow the agent's address: `DEFRA_ID_AGENT_EMAIL` where that is set, otherwise `nrfnonprod+argentagentsemployee@gmail.com`. The agent scenario reads its email in both modes. In stub mode only an account prepared that way holds the real test account's address. Any other scenario completes a request to use on an address made up for it: Notify refuses to send there, the service does not retry a refused send, and the scenario opens the certificate with `I open my commitment certificate` if it needs it. In real mode every account signs in on its own address, so the employee and individual scenarios complete on Helen Hanks's and Chas Chandler's.
- A fixed stub address belongs to one scenario at a time. On the stub a second registration with an email removes the first, so the first scenario signs in as a different Defra ID and cannot sign in at all once the second has expired. And the second scenario to complete a request to use with an address takes the first one's user over.
- Signing in again signs the user out of Defra ID, then returns them to a page that needs a sign-in. Scenarios run in both modes: none is stub-only.
- One Login blocks an IP address that signs in too often (a CloudFront 403 in place of its email page), and every run on a CDP environment shares one. So in real mode the step `I have submitted my request to use the levy` signs in once per run and shares that Defra ID session between scenarios and workers (`signInWithSharedSession`). Use it for any setup that needs a signed-in user but isn't testing sign-in. Several runs at once, as when several services are deployed together, can still reach the limit.

### Private beta access

Every page of the service is behind the private beta invite list. Before each scenario, the `Before` hook enters an invited email address on the access page, so the scenario starts with access, as a user who has already been let in.

- The address is `nrfjourneytests@gmail.com` (`test/support/invited-email.js`). It has to be on the invite list of every environment the suite runs against: add it in that environment's admin.
- The hook adds the address to the list itself only on a local stack (a pull request check or `test:localstack`), where the admin needs no sign-in and the list belongs to the run. In every deployed environment, `test` included, the list is the team's to manage: a missing address fails the scenario with a message naming it.
- A scenario tagged `@without-private-beta-access` starts without access, to test the access page and the gate. The address it enters later still has to be on the list, so the hook makes sure of that first, once per worker, and then drops the access it gave.
- A scenario tagged `@admin-sign-in-off` changes the invite list in the admin, so it runs only where the admin's sign-in is off: on a local stack and in `test`.
- Access runs out after three hours without a request. No scenario waits that long: `my private beta access runs out` drops the access cookie instead, which leaves the browser in the same state. The frontend's own tests cover the three hours.

### EDP capacity

Continuing from the review page checks the EDP still has capacity for the quote's housing units, less those held by commitment certificates. On a shared environment the certificates other runs and manual testing leave behind would in time use it all up and fail every request to use.

- On `test`, before the first scenario, each worker raises every EDP's capacity to 1,000,000 in the admin's EDP capacity page (`test/support/edp-capacity.js`). It does this every run, in case something has changed it. The page is there in every environment but production, and the change needs admin sign-in off, so other deployed environments are left as they are.
- A local stack keeps the real capacity, since its database belongs to the run.
- The not enough capacity scenario sets the capacity back to 15,780 in the admin, and an `After` hook restores the previous value, so it runs locally, on PRs and on `test`. It's tagged `@changes-edp-capacity`, which makes it wait until no other scenario is running and hold the others back until it has finished: a request to use running alongside it would otherwise find no capacity. This only covers one run, so two runs against `test` mustn't overlap.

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
