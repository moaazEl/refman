# Refman 0.2.4 verification

The release was built from the locked dependencies on an Apple Silicon Mac with Node.js 24. Desktop tests used separate profiles and fictional assignments.

## Checks on the release

- All 135 automated tests passed. These cover citation formatting, legal section years, imports, reading identity checks, assignment parsing, warning priorities, proposal scope, Word formatting, storage and recovery.
- The release ZIP was extracted and checked for integrity. App code, scripts, artwork, icon, version and executable permissions were checked against the release build.
- The extracted app passed all 15 desktop workflow checks, including creating a project, editing, saving, reopening, backup restoration, review prompts and correction history.
- Separate tests checked source numbers with gaps, copying records and Act sections, approval and cancellation, late AI replies, assignment review, date checks, both colour themes, expanded chat, saved reference-list selections, formatted copying, filters and font presets.
- Layout checks covered 1060 × 720, 1200 × 770, 1280 × 800 and 1440 × 920 windows. They checked panel toggles, unsent messages, recent projects, long titles, previews and horizontal overflow.
- The dark theme check sampled 274 visible text and placeholder styles in a fictional workspace, including all three warning levels. The lowest measured contrast was 5.726 to 1, above the test target of 4.5 to 1. Disabled controls were excluded.
- The optional AI checker was tested with simulated replies, including list membership, privacy, explicit approval, stale data and automatic checks. Current tests used fictional fixtures and simulated ChatGPT responses. Live sign-in, model responses and online reading availability were outside this release pass.

## Earlier checks

Earlier versions were checked with the Mac clipboard and synthetic Word documents. The current release checks used Word safeguards, generated files and simulated Word actions. They did not change a real Word document.

## Limits

First-time sign-in, first launch after a browser download under macOS Gatekeeper and use on a second physical Mac remain unverified. No test guarantees access to a particular publisher, complete extraction, accurate AI output or coverage of every course rule. Check the original source before submission.

## Reproduce the offline checks

From the `refman-github` directory on an Apple Silicon Mac with Node.js 22 or later, run

```sh
npm ci
npm test
node tests/visual-workspace.cjs
node tests/appearance-desktop.cjs
node tests/project-assistant.cjs
node tests/brief-workflow.cjs
node tests/ai-workflow.cjs
node tests/desktop-workflow.cjs
node tests/reference-selection.cjs
node tests/citation-workspace.cjs
```

For a packaged run, set `REFMAN_EXECUTABLE` to the absolute path to `Refman.app/Contents/MacOS/Refman`. Use a fresh temporary directory for `REFMAN_TEST_OUTPUT`. Keep `REFMAN_TEST_PROJECT` unset. The listed desktop scripts use disposable projects and disable Word integration.

With the packaged executable set, also run `node tests/theme-contrast.cjs`, `node tests/ai-review-workflow.cjs` and `node tests/review-auto.cjs`.

The optional `reading-workflow.cjs` test requires a packaged executable and `REFMAN_PUBLIC_TEST=1`. It makes public web requests. The optional `REFMAN_LIVE_AI=1` mode in the AI and brief tests uses the existing Refman sign-in and consumes account allowance. Leave it off for offline checks.
