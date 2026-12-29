# Refman 0.2.0 verification

All tests use fictional projects and disposable profiles. The release targets Apple Silicon Macs.

- 99 automated checks cover citation formatting, metadata import, auditing, corrections, project storage and recovery, Word safeguards and document export.
- 15 desktop workflow checks cover creation, editing, inclusion, duplicate detection, saving, reopening, restoration, verification warnings and correction history. The test supplies native file-picker responses.
- Separate desktop checks cover **Add and copy**, partial lists, keeping the current list, cancellation, warnings, formatting, filters, same-year updates and saved selections after reopening.
- The clipboard check uses the final application payload and examines text, HTML and RTF. Earlier local tests also checked the native Mac clipboard and Microsoft Word scratch documents for exact italics, selected fonts, spacing and hanging indents.
- Earlier checks covered Light, Dark and Follow Mac appearance, project transfer and recovery after a forced shutdown.

## Limits

These checks do not cover every source type, publisher or course exception. Verify metadata and claims against the original sources. Live ChatGPT sign-in and inference, use on a second physical Mac and the first launch of a downloaded copy under Gatekeeper remain unverified. There is no Windows or Intel Mac build.

## Reproduce

From the refman-github directory on an Apple Silicon Mac with Node.js 22 or newer, run these commands.

```sh
npm ci
npm test
node tests/reference-selection.cjs
node tests/citation-workspace.cjs
node tests/desktop-workflow.cjs
```

For a packaged run, set `REFMAN_EXECUTABLE` to the full path to the executable inside Refman.app/Contents/MacOS. These three desktop checks disable Word integration and use disposable projects.
