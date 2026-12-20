# CrossCount

Mental maths practice app for addition, subtraction, two-digit crosswise multiplication, short division, and percentages (10% & 5% building blocks).

## How to check the app

You do not need to read code to check whether CrossCount is healthy. Open a terminal in the project folder and run one of these commands:

- **`npm run verify`** — Runs every check in order and stops at the first problem:
  1. TypeScript check (`npm run lint`)
  2. All logic and data tests (`scripts/verify-*.ts`)
  3. Production build (`npm run build`)
  4. Mobile browser smoke test (`scripts/ui-smoke.ts`)
- **`npm run verify:logic`** — Runs only the logic and data tests (fast; no browser needed).
- **`npm run verify:ui`** — Runs only the mobile browser smoke test on the built app (`dist/`). Run `npm run build` first if you have changed code.

### Running a single logic test directly

Each `scripts/verify-*.ts` file can be run on its own with one command:

```bash
npx tsx scripts/verify-backup.ts
npx tsx scripts/verify-restore.ts
npx tsx scripts/verify-generators.ts
npx tsx scripts/verify-progression.ts
npx tsx scripts/verify-division-integration.ts
npx tsx scripts/verify-percentages.ts
```

### First-time browser setup (on your own computer)

If the mobile browser test reports that Chromium is not installed, run this free one-time command:

```bash
npx playwright install chromium
```

### Reading the result

At the end of `npm run verify`, a summary table is printed:

- **`PASS`** — That check ran and succeeded with no errors.
- **`FAIL`** — Something broke (or a real bug was caught). Look at the error lines right above the table to see which check failed and why.
- **`SKIP`** — Skipped because an earlier step failed. Fix or investigate the `FAIL` step, then rerun `npm run verify`.

### Screenshots

Every time `npm run verify` or `npm run verify:ui` runs, it saves mobile screenshots of Home, Learn, Challenges, Stats, Profile, Practice (all 5 operations), guided strips, and Race at `320×568`, `360×640`, and `390×780` in both light and dark themes inside the **`verify-screenshots/`** folder.
