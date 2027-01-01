# Refman

Organise sources for each assignment, keep your notes beside the readings and paste editable Griffith APA 7 citations and reference lists into Microsoft Word.

**[Download Refman 0.2.4 for Apple Silicon Macs](https://github.com/moaazEl/refman/releases/download/v0.2.4/Refman-0.2.4-mac-arm64.zip)** · [Install or update](#install-or-update) · [User guide](refman-github/docs/USER-GUIDE.md) · [Release notes](https://github.com/moaazEl/refman/releases/tag/v0.2.4)

![Refman 0.2.4 showing a fictional source library, formatted reference, both in-text citations and a sample conversation in dark mode](refman-github/images/refman-dark.png)

## What’s new in 0.2.4

### Read and write in a quieter workspace

- Choose **Dark** under **Appearance** for plum panels and lavender highlights. **Light** and **Follow Mac** are also available. Your Word font, spacing and citation italics stay the same.
- Reopen one of the [three most recent projects](refman-github/images/welcome.png). Hide the projects sidebar with the button beside the project title. Choose **Chat** to hide or restore the companion while keeping an unsent draft in the same project. [See the extra writing space](refman-github/images/focus.png).
- In a new conversation, choose **Connect to my brief** or **Find key points** to draft a question. Edit it and press **⌘ Enter** when you’re ready to send.
- The source title now has its own line. On small windows, **Notes & reading** and **Citation preview** shorten to **Notes** and **Citation**.

### Get a second opinion on your references

With ChatGPT connected, choose **AI check** above a source or **AI check list** under **Citations & Word**. Check one source, the included list or the whole library. Click **Run check**, compare the evidence and decide whether to apply each suggestion. Refman keeps your manual citation wording.

[See an example of a year mismatch](refman-github/images/ai-review.png). **Automatically check** is off by default. Turn it on for the current project to flag possible mistakes after edits and before copying, exporting or updating your reference list. It resets when you switch or reopen a project. Checks use your ChatGPT allowance and can miss errors. [What gets shared](refman-github/docs/USER-GUIDE.md#chatgpt-connection).

## Working on an assignment

### Fill your project brief from an assignment sheet

Go to **Project brief → Choose file → Fill from assignment**. ChatGPT can suggest your assignment question, marking criteria, source requirements and explicitly stated publication years. Edit the suggestions, tick the fields you want and click **Apply selected fields**. Your working draft stays intact.

Use a PDF, Word document (DOCX), PowerPoint (PPTX), text file or screenshot. For a scanned page, try a clear screenshot. [See the review screen](refman-github/images/assignment-review.png).

### Find full text or an abstract automatically

Paste a DOI, PubMed link or public URL into **Add source**. Refman looks for open article text, an abstract, readable webpage text or a public PDF. In **Notes & reading**, check the label and the text it found. Choose **Summarize** for assignment-specific points, limitations and a short overview of the aim, method and findings where available.

**Already saved the reference?** If the record has a DOI or URL and the text box is empty, click **Find reading**. Your notes and reference details stay as they are. If a publisher requires a login or the PDF is a scan, attach a copy you can use or paste an excerpt.

### Give chat more room and work by source number

Click the **Expand chat** icon beside **Research companion**. Press **⌘ Enter** to send and **Esc** or the **Restore sidebar** icon to return to the editor. The source numbers stay the same when you search or filter the library.

| Try this | What happens |
| --- | --- |
| “Compare Source 1 and Source 3. What evidence does each give?” | Chat uses the available text for those numbered sources, even when another record is selected. |
| Paste a DOI or a public URL on its own | Refman looks up the record and shows a proposal. Check it and choose **Add source**. |
| “Add a book” followed by its title, author, year and publisher | ChatGPT proposes a new record for review. |
| “Duplicate Source 4” or click **Duplicate** beside the title | Review a separate copy with a new number. Notes, summary and correction history start empty. |
| “Duplicate Source 4 for section 65” when Source 4 is an Act | Refman changes the section and leaves old excerpts, attachments and manual citations with the original. Check the official link and click **Create copy**. |

New sources start **unticked**. The original record stays unchanged. Citing different sections of the same Act no longer adds letters to its year.

[See expanded chat and a copy proposal](refman-github/images/expanded-chat.png)

### See important warnings first

| Level | Examples | How it appears |
| --- | --- | --- |
| 🔴 **Needs attention** | Missing title or year, or a year outside the assignment range | Stays visible. You get a chance to review it before copying, exporting or updating your reference list. |
| 🟠 **Check** | Confirming whether a source genuinely has no date | Collapsed until you open it. |
| 🔵 **Optional details** | Journal pagination or routine import notes | Collapsed so you can check later. |

Lower-priority items won’t interrupt reference-list actions. Review any details your assignment requires. Direct quotations still need a suitable locator. [See the three levels](refman-github/images/warnings.png).

## Install or update

1. Open **Apple menu → About This Mac** and check for an Apple M-series chip. This download supports Apple Silicon Macs only.
2. **Updating?** Save your work, back up each complete `.refman` project folder and quit Refman with **⌘Q**.
3. [Download the app ZIP](https://github.com/moaazEl/refman/releases/download/v0.2.4/Refman-0.2.4-mac-arm64.zip), double-click it and open the **Refman 0.2.4** folder. Drag **Refman.app** into **Applications**. Choose **Replace** if you are updating an existing copy there.
4. Launch Refman from Applications. Choose **New project** or **Open project** to open an existing `.refman` folder.

This beta is unsigned and has not been notarised by Apple. If macOS blocks the first launch, consult [Apple’s guidance](https://support.apple.com/en-au/102445) and proceed only if you trust the download. Stop if macOS reports damage or malware.

## Get citations into Word

1. **Collect and check.** Add a source and compare its details with the original. Tick **Include** for each source you cited. Other readings stay in the project.
2. **Cite.** Open **Citation preview** to copy a parenthetical or narrative citation. For several sources together, use **Citations & Word → Multi-source citation**.
3. **Copy your list.** Check the **Reference list** count, then choose **Copy list**. If a citation includes more sources, **Add and copy** includes them in the saved list. **Copy current list** keeps existing selections.
4. **Paste with formatting.** Press **⌘V** in Word and choose **Keep Source Formatting** if prompted. **APA defaults** sets 12 pt Times New Roman and double spacing. You can change these in Refman.

To update an existing list, first try **Update references in Word** on a copy of your document. Select just the entries, leave the heading outside the selection and review the destination. Desktop Word for Mac is needed for direct insertion and updates. Copying and exporting work without it.

Use **Manual corrections** for exceptions. Check the [Griffith APA 7 guide](https://www.griffith.edu.au/library/study/referencing/apa-7) and your course instructions. **Check document** can flag mismatches, but it cannot establish whether a source supports a claim.

## Privacy, backups and cost

- **Local projects.** Notes, sources, chat history, readable backups and attachments live in the project folder. Keep the entire folder when moving to another Mac. Avoid editing one synced project on two computers at once.
- **Public lookups.** DOI and URL imports can contact Crossref, Europe PMC, PubMed Central and publisher websites. Simple duplicate commands work locally.
- **Optional AI.** Connect your own eligible ChatGPT account using the refresh button beside **Research companion**. Your plan allowance applies. Refman requires no separate API key. You can organise, cite, back up and use Word without ChatGPT.
- **What AI receives.** Choosing an assignment file reads it locally. **Fill from assignment** sends the extracted text or screenshot. Source chat can share your brief and draft, selected notes and evidence, recent messages, a source index including unticked records and text for sources you mention. Reference checks share citation data, saved evidence, short reading excerpts, rules and year limits. Remove sensitive details first. [Read the sharing details](refman-github/docs/USER-GUIDE.md#chatgpt-connection).

## Help and development

[User guide](refman-github/docs/USER-GUIDE.md) · [What was tested](refman-github/docs/TESTING.md) · [Source and build instructions](refman-github/README.md) · [Third-party notices](refman-github/THIRD-PARTY-NOTICES.md)

[Watch the original 88-second guide](https://github.com/moaazEl/refman/releases/download/v0.1.0/Refman-Quick-Start.mp4) or [read its transcript](https://github.com/moaazEl/refman/releases/download/v0.1.0/Refman-Quick-Start-Transcript.md). The video shows an earlier interface. The screenshots above use fictional examples.

[Report a problem](https://github.com/moaazEl/refman/issues) with the steps and error message. Keep assignments, account details and project backups out of public issues.

Refman is independent of Griffith University, Microsoft, OpenAI and EndNote. No open-source licence has been selected for Refman’s own code.
