# Second Brain

A map of thought, silver on black, drawn like a tube map and coloured like galaxies.
It is deliberately flat. There are three kinds of thing:

**Items**

1. **Source** — a work you have read or seen, in Zotero's own format. Import your Zotero library, add sources here, or both.
2. **Note** — one piece of information: an observation, a quote, a fact. A note can cite a source, with a page, right in its text.
3. **Question** — connected to a note, a source, anything else, or left free-standing.

**Connections**

1. A Connection joins **two or more** things. You can then describe that connection as an idea.
2. A Connection can join other Connections.

**Hubs**

A Hub is a labelled, described group of Items and Connections. Nothing belongs to a Hub
exclusively: the same thing can be in several Hubs, several Connections, or none.

Anything can be added at any time, from anywhere.

## Run it

No install, no build, no server.

1. Download this repository and open `index.html` in **Chrome or Edge** on a computer.
2. Choose **Open or create a brain folder** and pick an empty folder. That folder is your brain.
3. Choose **Load a small example**, or start with a note, a question or a source.

It works offline. Safari and Firefox cannot write to a folder; there you can only use the
browser's private storage (and copy it out to a folder later from Chrome/Edge).

## Using it

- **+ Add** (or the keys `N` `Q` `S` `C` `H`) adds a Note, Question, Source, Connection or Hub. It is the same everywhere.
- **Follow on from this**, on every panel, adds a Note, Question or Source already connected to what you are looking at.
- **Connect** (`C`): click two or more things on the map — items or connection diamonds — then **Connect them** and, if you like, name the idea.
- **Cite a source…** under any text box inserts `[@key, p. 42]` at the cursor. You can also just type it. The references a text cites are listed beneath it, and a fine dotted thread runs from it to the source on the map.
- **Focus** (or double-click) shows one thing and only what it touches. **Everything** brings the whole map back.
- Every text is written out in full on the map; zoom out for the big picture, in to read. Texts never cover one another: when one is added, moved or grows, whatever it would cover shifts to the nearest open space.
- Scroll to zoom, drag to pan, drag a point to move it, drag a Hub's name to move the Hub and its members. `+ − 0` zoom and fit, `/` searches, `Esc` cancels.

## Zotero

Sources use Zotero's own data: CSL JSON, the format Zotero exports and imports.

1. In Zotero: **File → Export Library…** (or right-click a collection → Export). Format **CSL JSON**, **BibTeX** or **Better BibTeX**.
2. In Second Brain: **Bibliography → Import Zotero export…**, or drop the file anywhere on the window. It is copied into `bibliography/` in your brain folder.
3. To refresh, export again and import: a file with the same name replaces the old one, and a source already present from another file is not added twice.

**Add a source…** works like Zotero's own form: an item type, then creators with separate last
and first names — as many authors, editors, translators or directors as you need — then the
item's fields. You can also paste a reference from Zotero (BibTeX or CSL JSON). These are kept in `bibliography/second-brain.json`, itself a CSL JSON
file that Zotero can import, so the two bibliographies combine in either direction.

Citations are written exactly as Zotero and pandoc expect, `[@citekey, p. 42]` (several at once:
`[@a, p. 2; @b]`), so any note or connection can be pasted into a Markdown document and turned
into a formatted bibliography. With the [Better BibTeX](https://retorque.re/zotero-better-bibtex/)
plug-in your citation keys match Zotero's and stay stable; export with *Keep updated* straight
into `your-brain/bibliography/` and the bibliography follows your library.

## Working with an AI

There is no API and no key. Your brain is a folder of Markdown files, so any AI on your computer
that can work in a folder, such as Claude Desktop, can take notes in it, and the map picks them up.

1. Press **AI** in the top bar. This puts `CLAUDE.md`, the instructions an AI needs, in your brain folder.
2. In the **Code** tab of Claude Desktop, choose that folder. It reads the instructions at the start of every session, so there is no prompt to paste.
   Set the permission mode to **Accept edits** so it does not ask before every note.
3. Keep Second Brain open beside it, and say or type what you want:
   - "Make individual notes on this PDF with page numbers" (attach it with **+**)
   - "Make a bibliography source for Ong, *Orality and Literacy*"
   - "I'm reading Goody, page 81. Note: lists have edges"
   - "Connect this thought with the one about forgetting, down to the south-east" ("this" is whatever you have clicked on the map)

New notes appear about a second after they are written, sooner in recent versions of Chrome. Keep the window in view: browsers slow down hidden pages. **In Google Drive:** use Drive for desktop, and choose the same folder on your computer
in both programs. Mirror the folder, or mark it *Available offline*, so that every file is really on your disk.

Everything an AI writes has `author: "ai:…"`, a dashed cyan ring and an **AI** badge, and can be hidden
with one click in the legend. It is told never to change what you wrote. Put standing wishes of your own in `MY-INSTRUCTIONS.md`.
What you say and the PDFs you attach go to the AI's own service; Second Brain sends nothing anywhere.

Two things to remember: `backup.json` only includes AI notes once Second Brain has been open and seen them,
so **open it before you delete files to update**; and keep PDFs outside the brain folder, since updating clears it.

## Backup

Your brain folder always contains **`backup.json`**: one file holding every source, note,
question, connection and hub, plus the bibliography. It is rewritten after every change.

- If you pick the folder that holds `index.html` as your brain folder, `backup.json` sits right beside `index.html`.
- **Files missing?** If the other files are deleted (for example when you replace the app's files with a new version) but `backup.json` is still there, everything is rebuilt from it the next time you open the folder.
- **Backup updated?** If you copy in a newer `backup.json`, anything in it that is newer than the files replaces them.
- **No backup?** It is built from scratch from the files.
- **Damaged backup?** It is set aside as `backup-damaged.json`, never overwritten.

`backup.json` also remembers where you were: position, zoom, focus and what was selected.

### Updating Second Brain

1. Open Second Brain once so the backup is current, then close the tab.
2. In its folder, delete everything **except `backup.json`** (and `MY-INSTRUCTIONS.md`, if you made one).
3. Copy the new version's files in, so that `index.html` sits beside `backup.json` again.
4. Open `index.html` and press **Reopen** (or choose that folder). Everything is rebuilt and you carry on where you left off.

The storage button (top right) can also **Download a backup** and **Restore from a backup file…**.
A browser will not let a page write beside its own `index.html` without being given the folder,
so the folder has to be opened once; after that it is automatic.

## Your data is plain Markdown

```
my-brain/
  sources/       a source's place on the map (the reference itself lives in bibliography/)
  notes/         one note per file
  questions/
  connections/   what joins two or more things, and the idea
  hubs/          a labelled group
  bibliography/  Zotero exports (.json / .bib) and second-brain.json
  backup.json    everything above in one file
```

A note looks like this:

```markdown
---
id: n-my1amthsu2dt
type: note
author: human
created: "2026-12-24T08:22:16.528Z"
kind: quote
x: 120
y: -40
---

The list relies on discontinuity rather than continuity. [@goody1977domestication, p. 81]
```

The full format is in [docs/FORMAT.md](docs/FORMAT.md). Back the folder up, sync it, or put it
in git like any other folder of text. A brain made with the first version (Cities, Ideas,
Research, Lists) is converted the first time it is opened.

## Built to grow

- **Cloud.** All reading and writing goes through a handful of functions in `js/store.js`. A cloud
  back end replaces that one file; the folder of Markdown can be uploaded as it is.

## Development

```bash
node tests/unit.js
```

```bash
python3 -m http.server 8765
```

```bash
node tests/smoke.js
```

```bash
node tests/update.js
```

The last two need Playwright; `update.js` rehearses the update routine on disk. There are no runtime dependencies.
