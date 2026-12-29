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

Record the commands you run and what each failure means.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - A failure in user/team/activity/workout validation means a schema requirement or default does not match the contract.
  - A failure in the seed test means representative fixtures, linked user/team records, preservation of unrelated records, or idempotent reruns do not match the contract.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - A failure in activity tests means input validation, reference checks, point/date computation, creation, or listing is incomplete.
  - A failure in team tests means name validation, member handling, creation, or listing is incomplete.
  - A failure in leaderboard tests means aggregation, team naming, point totals, sorting, or ranks are incomplete.
  - A failure in workout tests means user lookup, focus matching, reason generation, or unknown-email `4xx` behavior is incomplete.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - A failure in activity/team/leaderboard/workout rendering means a route component does not use the shared API client and render the contract fields.
  - A failure in loading, empty, or alert assertions means the route component lacks the required accessible state.
  - A failure in the workout request assertion means the component does not request the seeded `mona@example.com` user.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - A failure means TypeScript cannot type-check the backend after schema, service, route, or seed changes.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - A failure means TypeScript or the Vite production build cannot compile the frontend after component/API-client changes.

Run the data contract first, then the API contract, then the frontend contract. Run both builds after their corresponding test suites pass. A test failure should be fixed at the lowest tier that owns the behavior before moving to dependent tiers.
