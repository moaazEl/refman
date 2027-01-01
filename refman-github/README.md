# Refman for Mac

**[Download Refman 0.2.4 for Apple Silicon](https://github.com/moaazEl/refman/releases/download/v0.2.4/Refman-0.2.4-mac-arm64.zip)** · [Install or update](../README.md#install-or-update) · [User guide](docs/USER-GUIDE.md) · [Release notes](docs/RELEASE-NOTES.md)

Keep an assignment’s sources, notes and citations in one project. Choose which sources appear in your Griffith APA 7 reference list, then paste editable references into Word.

## Try the new features in 0.2.4

- **Choose a workspace.** Try the new purple **Dark** appearance, reopen a recent project, or hide the sidebar and **Chat** for more space. The controls return without losing an unsent question in that project.
- **Review possible mistakes.** When connected to ChatGPT, use **AI check** or **AI check list** for a source, the included list or the library. You decide which changes to apply. Automatic checks are optional and last only for the open project. [How checking works](docs/USER-GUIDE.md#optional-ai-checks).
- **Start from an assignment sheet.** In **Project brief**, choose a PDF, Word file, PowerPoint, text file or screenshot. Click **Fill from assignment**, check the suggested question, marking criteria, rules and publication years, then apply the fields you want. Your draft stays untouched.
- **Find the reading.** Add a DOI, PubMed link or public URL. Check **Notes & reading** for article text or an abstract. **Find reading** retries an existing record with a link and an empty text field. Attach a readable copy if public access is limited.
- **Use the wider chat.** Click the **Expand chat** icon. Ask about “Source 4” even when another record is selected. Paste a DOI or describe a new book, review the details and click **Add source**. Press Escape or the **Restore sidebar** icon to return.
- **Make a separate record.** Use **Duplicate** or type “Duplicate Source 4 for section 65” for an Act. Review the link and new section before choosing **Create copy**. The original is preserved and the new entry starts unticked. Separate legal pinpoints keep the same year.
- **Focus on important warnings.** Red **Needs attention** stays visible. Amber **Check** and blue **Optional details** are collapsed until you need them. Only red bibliography warnings interrupt reference-list actions.

Your project is stored locally. DOI and web imports use public services. The optional ChatGPT connection uses your own eligible account and plan allowance. Review [what is shared](docs/USER-GUIDE.md#chatgpt-connection) before using it. Check citations against the original source and your assignment instructions.

## Run from source

The downloadable app requires no developer tools. To work on the code, use an Apple Silicon Mac with Node.js 22 or newer. Release checks used Node.js 24. From this directory run

```sh
npm ci
npm test
npm start
```

Run `npm run package` to create `dist/Refman-darwin-arm64/Refman.app`. The output directory is overwritten. Quit any app running from there first, or set `REFMAN_PACKAGE_OUT` to another folder. [Testing notes](docs/TESTING.md) cover the desktop checks and optional online tests.

## Support and licensing

[Report a problem](https://github.com/moaazEl/refman/issues) with steps and redacted error text. Keep assignments, project folders, account credentials and private information out of public issues.

No open-source licence has been selected for Refman’s own code. See [third-party notices](THIRD-PARTY-NOTICES.md) for included components. Refman is independent of Griffith University, Microsoft, OpenAI and EndNote.
