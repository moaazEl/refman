# Refman 0.2.2 verification

The release was built from the locked dependencies on an Apple Silicon Mac with Node.js 24. Desktop tests used separate profiles and fictional assignments.

## Checks on the release

- All 131 automated tests passed. These cover citation formatting, legal section years, imports, reading identity checks, assignment parsing, warning priorities, proposal scope, Word formatting, storage and recovery.
- The release ZIP was extracted and checked for integrity. App code, scripts, artwork, icon, version and executable permissions were checked against the release build.
- The extracted app passed all 15 desktop workflow checks, including creating a project, editing, saving, reopening, backup restoration, review prompts and correction history.
- Separate tests checked source numbers with gaps, copying records and Act sections, approval and cancellation, late AI replies, assignment review, date checks, both colour themes, expanded chat, saved reference-list selections, formatted copying, filters and font presets.
- Public lookups on the extracted app retrieved open article text for DOI `10.1371/journal.pmed.1000097`, an abstract for PubMed ID `18048823` through chat and selectable text from a small public PDF using **Find reading**. The reopened project retained the reading.

## Earlier checks on the same app code

With an existing ChatGPT sign-in and fictional examples, live checks covered summaries, questions about missing evidence, a follow-up, a reviewed year correction, screenshot extraction, assignment autofill from a text file and a new book proposal. Other assignment formats were exercised with fixtures. The live AI checks were performed on the local 0.2.2 build before the distribution ZIP was rebuilt.

Earlier versions were checked with the Mac clipboard and synthetic Word documents. The current release checks used Word safeguards, generated files and simulated Word actions. They did not change a real Word document.

## Limits

First-time sign-in, first launch after a browser download under macOS Gatekeeper and use on a second physical Mac remain unverified. No test guarantees access to a particular publisher, complete extraction, accurate AI output or coverage of every course rule. Check the original source before submission.

## Reproduce the offline checks

From the `refman-github` directory on an Apple Silicon Mac with Node.js 22 or later, run

```sh
npm ci
npm test
node tests/project-assistant.cjs
node tests/brief-workflow.cjs
node tests/ai-workflow.cjs
node tests/desktop-workflow.cjs
node tests/reference-selection.cjs
node tests/citation-workspace.cjs
```

For a packaged run, set `REFMAN_EXECUTABLE` to the absolute path to `Refman.app/Contents/MacOS/Refman`. Use a fresh temporary directory for `REFMAN_TEST_OUTPUT`. Keep `REFMAN_TEST_PROJECT` unset. The listed desktop scripts use disposable projects and disable Word integration.

The optional `reading-workflow.cjs` test requires a packaged executable and `REFMAN_PUBLIC_TEST=1`. It makes public web requests. The optional `REFMAN_LIVE_AI=1` mode in the AI and brief tests uses the existing Refman sign-in and consumes account allowance. Leave it off for offline checks.
