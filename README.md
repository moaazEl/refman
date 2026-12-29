# Refman

Collect sources, keep notes and copy editable Griffith APA 7 citations into Microsoft Word on your Mac.

**[Download Refman 0.2.0 for Apple Silicon](https://github.com/moaazEl/refman/releases/download/v0.2.0/Refman-0.2.0-mac-arm64.zip)** · [Release notes](https://github.com/moaazEl/refman/releases/tag/v0.2.0) · [User guide](refman-github/docs/USER-GUIDE.md)

![Refman in dark mode with a demonstration project](refman-github/images/refman-dark.png)

## Install or update

1. Check **Apple menu → About This Mac** for an Apple M-series chip. This beta supports Apple Silicon Macs only.
2. Download the app ZIP above and double-click it. Open the extracted folder and drag **Refman.app** into **Applications**.
3. Open Refman and choose **New project** or **Open project**. You can organise sources and copy citations without Word. Direct insertion and updates require desktop Microsoft Word for Mac.

**Already using Refman?** Save your work, back up each complete `.refman` folder and quit the app before replacing it. Your projects stay where you saved them.

This beta is unsigned and has not been notarised by Apple. If macOS blocks the first launch, follow [Apple’s guidance](https://support.apple.com/en-au/102445) only if you trust the download. Stop if macOS reports damage or malware.

## Copy a reference list

1. In **Sources**, add a DOI or URL, check the details, and tick **Include** for each source you used.
2. Open **Citations & Word**. Check the count above **Reference list** and click **Copy list**.
3. If you ticked sources under **Multi-source citation**, Refman offers **Add and copy** for any missing entries. **Copy current list** keeps an existing list unchanged.
4. Review any warnings, then paste into Word with **⌘V**. Choose **Keep Source Formatting** to retain italics and hanging indents.

**New in 0.2.0** · Faster reference lists, search and filters, clearer selection controls, more accurate APA formatting and a font preview that follows your Word settings. [See what was tested](refman-github/docs/TESTING.md).

## Start your first assignment

Save your question, rubric and publication years under **Project brief**. Keep potential readings, attachments and personal notes in the same project. Use **Citation preview** for parenthetical and narrative citations. You can correct details or override individual citations.

Try **Update references in Word** on a copy of your document. Review the destination before confirming. Check your sources against the [Griffith APA 7 guide](https://www.griffith.edu.au/library/study/referencing/apa-7) and your course instructions. The citation audit cannot establish whether a source supports a claim.

[Watch the original 88-second captioned guide](https://github.com/moaazEl/refman/releases/download/v0.1.0/Refman-Quick-Start.mp4) · [Read the transcript](https://github.com/moaazEl/refman/releases/download/v0.1.0/Refman-Quick-Start-Transcript.md). The video shows the earlier interface.

## Privacy and cost

Refman is free to use. Projects are stored locally. Keep the whole project folder when moving computers, including attachments and earlier versions. Avoid editing the same synced project on two computers at once.

DOI and web imports contact Crossref or the source website. Optional ChatGPT features send the supplied project context and source material to the service and use your own eligible account allowance. Live sign-in, summaries and corrections remain experimental. You can use the library, citations, Word tools and backups without connecting ChatGPT.

## Help and development

[Report an issue](https://github.com/moaazEl/refman/issues) with the steps and error message. Keep assignments, backups, credentials and other personal information private.

The [app source](refman-github/) uses Node.js 22 or newer. To run it locally, use the following commands from the repository root.

```sh
cd refman-github
npm ci
npm test
npm start
```

Build the Mac app with `npm run package`. See the [developer notes](refman-github/README.md) and [third-party notices](refman-github/THIRD-PARTY-NOTICES.md). No open-source licence has been selected for Refman’s own code.

Refman is independent of Griffith University, Microsoft, OpenAI and EndNote.
