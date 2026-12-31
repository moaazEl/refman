# Refman 0.2.2 user guide

[Download for Apple Silicon](https://github.com/moaazEl/refman/releases/download/v0.2.2/Refman-0.2.2-mac-arm64.zip) · [Install or update](../../README.md#install-or-update) · [What was tested](TESTING.md)

## Start an assignment

Choose **New project**, give it a name and pick a folder. Each assignment has its own sources, chat, brief and backups. To reopen a project, select its name or click **↗** beside **Project library** and choose the `.refman` folder.

Choose **Light**, **Dark** or **Follow Mac** at the bottom of the sidebar. Your choice is remembered. Word formatting has separate settings.

### Fill the brief from an assignment sheet

1. Open **Project brief → Choose file**. Pick a document or screenshot. This step reads it on your Mac.
2. Choose **Fill from assignment** to send the extracted sheet text or screenshot to ChatGPT. The request excludes your existing project and draft. Remove private information from the sheet first.
3. Check the question, marking criteria, source requirements, rules and publication years against your sheet. Edit the suggested wording and choose which fields to save. Already populated written fields and the name start unticked. Suggested years may start ticked.
4. Choose **Apply selected fields**. Cancel closes the review without applying suggestions. The working draft is always preserved. You can type or edit any brief field yourself without ChatGPT.

![Example of reviewing the question, marking weights and rules before applying them](../images/assignment-review.png)

**File limits.** Use a PDF, DOCX, PPTX or TXT file up to 25 MB, or a PNG, JPEG or WebP screenshot up to 15 MB. Refman reads up to 100,000 characters, the first 100 PDF pages or the first 150 slides. For slides, check diagrams and speaker notes separately. Try a screenshot for a scan or image-only slide.

**Date limits.** New projects start with 2019–2026. Set the years required for your own assignment. Both boundaries count. A due date is different from a publication limit. If your sheet uses a relative rule such as “the last five years”, confirm the actual years yourself. An out-of-range source stays in your library.

## Collect and read

1. Choose **Sources → Add source**, paste a DOI, PubMed link or public URL and click **Find source**. Alternatively, choose **Add manually**.
2. Check **Reference details** and **View evidence** against the publication. Confirm names, year, title and publication information. If the record is similar to one already saved, review it before keeping a separate copy.
3. Open **Notes & reading**. Refman looks for open article text, an abstract, webpage text or a readable PDF during import. Check the label above **Source text / excerpts**. Some results are partial. Confirm that the retrieved text belongs to this source.
4. For an existing record with a DOI or URL and an empty text field, try **Find reading**. This adds text without replacing reference details or notes. Refman will leave text you enter during the lookup alone.
5. Keep your ideas and quotations under **My notes**. **Attach file** accepts PDFs, screenshots, Word documents and text files. **Extract source details** can suggest corrections from readable material for your approval.

**If no text appears**, the publisher may require sign-in or the file may be too large, locked or scanned. Web lookups have time and size limits, including about 3 MB per response. Attach a readable copy you have permission to use, a screenshot or an excerpt. Refman cannot unlock a paywall.

**Summarize** uses available evidence and your project brief to suggest essay relevance, possible uses and limitations, plus the aim, method and findings when available. Check whether the answer used only an abstract, a screenshot or a longer text. Verify any claims and quotations against the original. You can edit the summary. If you change it or the source text while a reply is pending, Refman keeps your edits and leaves the reply in chat.

## Research companion

Click **Expand** for more space. Send with **⌘ Enter** or the arrow. Click **Restore** or press **Esc** to return to your source. A source keeps its number when you filter the list or remove a different record. The numbers never appear in your final references.

| Goal | Try this |
| --- | --- |
| Compare evidence | “Compare Source 1 and Source 3. What did each study actually measure?” |
| Import by link | Paste just the DOI or public URL. Review the proposed details and choose **Add source**. |
| Add from written details | Supply the title, authors, year and publisher and ask chat to add a book. Check the proposal against the book before choosing **Add source**. |
| Correct a citation | Select that source. Ask chat to check the year against the attached material. Review **Suggested correction** and choose **Apply correction** or **Dismiss**. |
| Copy an existing source | Click **Duplicate** beside the title or type “Duplicate Source 4”. Check the preview and click **Create copy**. |

An exact copy keeps the reference details, manual citation wording, reading and links to existing attachments. The copy receives a new number. Its notes, summary and correction history start empty. New records start unticked. If the original changes during review, request a fresh copy.

### Legislation and court cases

Use **Legislation** for an Act. Under **Reference details → Specialty reference fields**, check the jurisdiction, country and section or subdivision. For another section of the same Act, try “Duplicate Source 4 for section 65”. The new record leaves the previous section’s text, attachments and manual citations with the original. Check the official link and supply the new section’s text if needed. Different legal pinpoints keep the same year without added letters.

![A copy proposal for a new section of a fictional Act in expanded chat](../images/expanded-chat.png)

Select **Legal case** for a reported judgment. Check the parties, year, reporter abbreviation, volume and first page. For a neutral citation or an unusual legal format, compare the output with your Griffith guidance and use a checked manual correction if needed.

For MIMS, eMIMSelite or UpToDate, choose the appropriate source type. Keep update and access dates separate. Use YYYY-MM-DD for retrieval dates. Save assignment-specific instructions under **Project brief** and any exact citation wording in the source’s **Manual corrections**.

## Warnings

![A missing year in red above collapsed amber and blue checks](../images/warnings.png)

- 🔴 **Needs attention** stays visible for important issues such as a missing title, invalid year or a date outside your range. Review these before copying, exporting or updating the reference list.
- 🟠 **Check** groups details to confirm, such as whether an undated work should use n.d.
- 🔵 **Optional details** groups routine import notes and lower-priority items such as journal pagination.

Open the amber or blue rows when you are ready. The colours indicate review priority. Your assignment’s referencing requirements still apply.

## Citations and Word

**One source.** In **Citation preview**, copy the reference entry, parenthetical citation or narrative citation. Use the first-use version for a group author when appropriate. **Manual corrections** lets you save exact wording. Enable **Use \*italics\* in manual corrections** and wrap the italicised words in single asterisks. Clear an override to restore automatic formatting. Review previous changes in **Corrections**.

**Several sources.** Choose **Citations & Word → Multi-source citation**. Tick the works to combine in APA order. Use **Copy citation** or **Insert in Word**. Add an appropriate page, paragraph or other locator for a direct quotation.

**The reference list.** Tick **Include** in the library for each work you actually cited. The ticks in the multi-source builder select one citation. They do not automatically change the saved reference list. Use **Add to reference list** or choose **Copy list → Add and copy** for missing selections. **Copy current list** leaves a saved list unchanged. Use **Choose sources** to change the list. Recheck same-author, same-year citations after changing the included works.

**Formatting.** Choose **APA defaults** for 12 pt Times New Roman and double spacing. Arial, Calibri and Georgia default to 11 pt. Reference lists use a half-inch hanging indent. Paste with **⌘V** and choose **Keep Source Formatting** if prompted. Pasting as plain text removes italics. **Export Word file** creates a separate document.

**Updating Word.** Start on a copy of your document. In desktop Word for Mac, select the existing entries only, leaving the heading outside the selection. For a new list, place the cursor below the heading. Choose **Update references in Word** and confirm the destination. Refman remembers this region and asks before replacing entries edited in Word. Keep lasting corrections in Refman too.

**Check document** flags possible missing, ambiguous or uncited entries. Review the results against your assignment and the [Griffith APA 7 guide](https://www.griffith.edu.au/library/study/referencing/apa-7). A citation match cannot establish whether a claim is supported.

## ChatGPT connection

Click the refresh button beside **Research companion** to connect your own eligible account through the official sign-in. **Signed in to ChatGPT** confirms the login. **ChatGPT replied** confirms a completed request. Your account limits apply. Refman uses the bundled Codex runtime and does not require a separate API key.

| Action | Information shared |
| --- | --- |
| Open or save a project, organise references or make an exact copy | These actions work locally without sending the project to ChatGPT. |
| Import a DOI or URL, or choose **Find reading** | The identifier or link goes to public services such as Crossref, Europe PMC, PubMed Central and the source website. |
| **Fill from assignment** | ChatGPT receives the selected sheet’s extracted text or screenshot. |
| Source chat, summaries and extraction | ChatGPT can receive the brief including the draft, rules, selected source information, notes and evidence. Chat and extraction may include recent messages. |
| Ask about numbered sources | Chat includes a short project index, including unticked sources. Up to seven detailed records, including the selected one, share the text limit. Images come from the selected source. |

Source requests can use up to 110,000 characters of reading text and up to four readable images of up to 15 MB each. Keep sensitive information out of AI requests. Check your course’s rules before using AI.

## Back up or move a project

Click **Show project folder**. Your `.refman` folder contains `project.sqlite`, `project.json`, a readable `project.txt`, attachments and previous versions. The text file updates on save and includes your notes and conversations. Keep it private.

Choose **Backups & restore** to recover an earlier version. The arrow beside **Project library** can open a folder or restore a text or JSON backup into a new folder. Keep the companion attachments folder too. A standalone text export cannot reproduce missing PDFs or screenshots.

To move to another compatible Mac, save and close Refman and copy the entire project folder. Let any sync finish before opening the other copy. Avoid editing the same synced project simultaneously.
