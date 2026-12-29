# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: Keep route components responsible for presentation state and use the shared `getJson` API client for every API request. Each route should render a loading status while a request is pending, a meaningful empty state when the response has no records, accessible error content when a request fails, and the returned data on success. Keep the Vite proxy and `VITE_API_BASE_URL` behavior unchanged.
- Logic tier decision: Keep Express routes thin: they should map HTTP methods/paths to service functions and pass errors to the shared error middleware. Put input validation, reference checks, computed values, aggregation, and workout matching in `octofitService.ts` so route behavior stays consistent and testable.
- Data tier decision: Make schema requirements match the API contract. Require meaningful user identity/goals, team name/mascot, activity references/type/minutes/points/date, and workout focus/duration/difficulty. Keep team members defaulting to an empty array and preserve seed records that are not owned by the demo fixtures.
- Activity tracking approach: Accept `userId`, `teamId`, `type`, and `minutes`. Validate the IDs as Mongoose ObjectIds, verify that both referenced records exist, require a positive number of minutes, and reject invalid input with a deliberate `4xx`. On valid input, store `user`, `team`, `type`, `minutes`, computed `points`, and `occurredAt`. Use one point per minute so seeded activity points and the contract's computed-point behavior remain consistent.
- Team management approach: Require a non-empty `name` and reject missing/blank names with `400`. Require a mascot in the data schema, preserve submitted `name` and `mascot`, and default `members` to `[]`. Accept member ObjectIds only when they are well-formed and existing users; otherwise reject with a deliberate `4xx`.
- Leaderboard approach: Aggregate `Activity.points` by `team`, join the team name, sum points for each team, sort descending by total points, and assign a 1-based rank in sorted order. Teams with no activities can be omitted because the contract requires entries ordered by summed activity points.
- Workout suggestions approach: Find the user by the exact email path parameter. Return `404` when no user matches. Derive the first suggestion's focus from the user's most recent activity type or fitness goal, with recent activity taking precedence. Select a workout with that focus, and explain the match in a reason that references the activity or goal. For a user with no activity, use the fitness goal.

## Test plan

This matrix maps the five implementation tiers to exact observable behavior, the contract suite that owns it, and the failure meaning. A test failure is fixed at the lowest tier that owns the behavior before dependent tiers are rerun.

| Implementation tier | Exact behavior under test | Contract suite / command | Failure meaning |
| --- | --- | --- | --- |
| 1 — Foundation | MongoDB stays on `27017`, Express stays on `8000`, Vite stays on `5173`; browser API calls remain relative `/api` with the Vite proxy and optional `VITE_API_BASE_URL`; no authentication is introduced; presentation, logic, and data responsibilities remain separated. | No dedicated contract test in the three existing suites. Verify by inspection plus backend/frontend builds. | A port, proxy, auth, or responsibility-boundary regression is outside the existing automated contract suites; report it as a gap and fix it before verification. |
| 2 — Data | User name/email/fitness goal are required and nonblank; team name/mascot are required and nonblank with `members` defaulting to `[]`; activity requires user/team/type/minutes/points/occurredAt; workout requires focus/minutes/difficulty; seed creates representative linked fixtures for all capabilities, preserves unrelated records, reconciles the demo user's previous team, and reruns idempotently. | `npm run test:data --prefix octofit-tracker/backend` (`backend/tests/data.contract.test.ts`) | Schema requirements/defaults, fixture linkage, preservation, reconciliation, or idempotent seed behavior does not match the contract. |
| 3 — API | Activity POST validates ObjectIds, positive finite minutes, existing user/team references, and nonblank type; valid POST computes one point per minute and an occurredAt date, stores references/type/minutes/points/date, and GET lists it. Team POST rejects missing/blank name and malformed/nonexisting members, accepts existing member IDs, preserves name/mascot, and GET lists it. Leaderboard aggregates activity points by team, joins team name, sums, sorts descending, and assigns 1-based ranks. Workout GET exact-email lookup returns 404 for unknown users; recent activity focus takes precedence over a differing goal, no-activity users use goal, first suggestion has matching focus/reason. | `npm run test:api --prefix octofit-tracker/backend` (`backend/tests/api.contract.test.ts`) | Input validation, reference checks, computed values, creation/listing, aggregation/ranking, lookup, focus/reason, or deliberate 4xx behavior is incomplete. |
| 4 — Presentation | `/activities`, `/teams`, `/leaderboard`, and `/workouts` use shared `getJson` requests and render returned contract fields; activity renders user/team/type/minutes/points/occurredAt, team renders name/mascot/member count, leaderboard renders rank/team name/points, workout renders title/focus/reason. Every route renders accessible loading status, meaningful empty state, and accessible alert on failure. `/workouts` requests seeded `mona@example.com`. | `npm test --prefix octofit-tracker/frontend` (`frontend/tests/app.contract.test.tsx`) | A route does not request/render contract fields, lacks accessible loading/empty/error state, or requests the wrong workout user. |
| 5 — Verification | Data contract passes first, API contract passes second, frontend contract passes third; backend build type-checks; frontend build type-checks and produces Vite production assets. | Commands below in the execution record. | A suite/build failure identifies the owning tier; fix that tier and rerun dependent suites/builds. |

### Execution record — 2026-12-29 UTC

| Order | Command | Result | Count / evidence |
| --- | --- | --- | --- |
| 1 | `npm run test:data --prefix octofit-tracker/backend -- --reporter=dot` | PASS | 1 file, 5 tests |
| 2 | `npm run test:api --prefix octofit-tracker/backend -- --reporter=dot` | PASS | 1 file, 4 tests |
| 3 | `npm test --prefix octofit-tracker/frontend -- --reporter=dot` | PASS | 1 file, 15 tests |
| 4 | `npm run build --prefix octofit-tracker/backend` | PASS | TypeScript `tsc --noEmit` completed |
| 5 | `npm run build --prefix octofit-tracker/frontend` | PASS | TypeScript completed; Vite built 30 modules and production assets |

The strengthened contract assertions added focused missing coverage without increasing test counts:

- Data: blank user identity/goals and blank team name/mascot now fail schema validation.
- API: zero/negative/NaN minutes, blank team name, malformed/nonexisting members, exact one-point-per-minute computation, recent activity precedence over a differing goal, and no-activity goal fallback.
- Frontend: success assertions now verify activity user/team/date, team mascot/member count, leaderboard rank, and workout focus/reason; components render those fields.

### Gaps

- Tier 1 ports/proxy/no-auth/separation have no automated test in the existing three contract suites; they remain inspection/build concerns.
- The frontend contract verifies API fetch behavior through the global `fetch` mock but does not statically prove every route imports `getJson`; source inspection confirms that all four routes use it.
