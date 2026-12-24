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

Press **Bibliography → Sync with Zotero…** for a guide that walks you through it. Zotero does not let web pages talk to it, so it works through a file:

- **By itself.** Zotero's free plug-in [Better BibTeX](https://retorque.re/zotero-better-bibtex/) keeps an export up to date (format *Better CSL JSON*, box *Keep updated*).
  Save it in the `bibliography` folder of your brain. What you add, correct or remove in Zotero then appears here some seconds later, or when you next open the page.
- **By hand, without a plug-in.** Export as *CSL JSON* to the same place, and replace the file when something has changed.

No login or key is needed. Zotero's file is never written to, and nothing is changed in Zotero. A source you remove there but cite here is kept in
`second-brain.json`. If a source is here twice, the guide offers to join the two: your citations then use Zotero's key, and you can undo it.
Zotero's notes, highlights and PDFs do not come across. This works whether the AI button is on or off.
You can also import an export once: **Bibliography → Import Zotero export…**, or drop the file on the window.

**Add a source…** works like Zotero's own form: an item type, then creators with separate last
and first names — as many authors, editors, translators or directors as you need — then the
item's fields. You can also paste a reference from Zotero (BibTeX or CSL JSON). These are kept in `bibliography/second-brain.json`, itself a CSL JSON
file that Zotero can import, so the two bibliographies combine in either direction.

Citations are written exactly as Zotero and pandoc expect, `[@citekey, p. 42]` (several at once:
`[@a, p. 2; @b]`), so any note or connection can be pasted into a Markdown document and turned
into a formatted bibliography. With the [Better BibTeX](https://retorque.re/zotero-better-bibtex/)
plug-in your citation keys match Zotero's and stay stable; export with *Keep updated* straight
into `your-brain/bibliography/` and the bibliography follows your library.

## Folder set-up

Live notes, Zotero and one-click updates all depend on one thing: the app, your brain and the AI use **the same folder**, with everything directly in it.

```
Second Brain/
├── index.html          ← open this in Chrome or Edge
├── backup.json         ← your brain, in one file
├── AI-GUIDE.md, CLAUDE.md, AGENTS.md, README.md, update.sh, update.ps1
├── .claude/  .codex/   ← hidden on a Mac until you press Cmd+Shift+.
├── css/  js/  docs/  tests/
├── bibliography/       ← your sources' details, and Zotero's file
└── sources/  notes/  questions/  connections/  hubs/  projects/   ← your own notes
```

`Second Brain/second-brain/index.html` would be one level too deep. The home screen shows this, the page tells you when the app is somewhere else than
the folder you open, and *Settings → Folder set-up* checks everything: folder, AI instructions, live notes, updates and Zotero.

## Projects

**Projects → New Project…** opens a window of its own for an essay, a chapter or a talk. It starts empty and shows only what you put in it.

- **Bring in…** lists every quote, fact, observation, question, connection and source you have, from the whole map, other projects and the bibliography.
  What you choose comes with what it is connected to, if you like.
- **Connect → From another project…** joins something here with something elsewhere, and brings that in with its own connections. Any thing's
  side panel also has *Bring in what it is connected to*.
- Nothing is copied. Change a note in one window and it changes in all of them, at once; undo works from any window. Each project has its own arrangement.
- *Take out of this project* and deleting a project keep the things themselves. *Everything* is always the whole map.

*How it all works* on the home screen, and in Settings, explains the whole app step by step.

## Undo

`↶` and `↷`, or `Ctrl+Z` and `Ctrl+Shift+Z`: everything can be undone and done again, including deletions, imports and whatever an AI did,
and also after closing the browser. The last 300 steps are kept in `backup.json` (fewer if they grow beyond about 10 MB).

## Working with an AI

Press **AI: off** in the toolbar to turn it on. The page then follows the files in your folder: what an AI writes there appears on
the map in well under a second in Chrome and Edge 133 or later (else within a few seconds), ringed in gold for a moment, and can be undone.

Turning it on opens a guide, step by step, for Claude (its desktop app, *Code* tab) and for ChatGPT (its desktop app, *Codex*),
by keyboard or by voice. You sign in there with your own account and open the folder with your brain. Then say what you want:

- "Make individual notes on this PDF with page numbers" (attach it there)
- "Make a source for Ong, *Orality and Literacy*"
- "I'm reading Goody, page 81. Note: lists have edges"
- "Connect this thought with the one about forgetting, down to the south-east" ("this" is whatever you have clicked on the map)

**It uses your own plan's allowance**, so it is set low: `.claude/settings.json` chooses Sonnet at low effort, `.codex/config.toml`
GPT-6.1 Terra at low effort, and `AI-GUIDE.md` tells it to read and say little. These are only defaults, which you can change in either app.
They also hold when you ask an AI to change the app itself; choose a stronger model for that.

**No API key is needed, and there is none in this code.** Everyone who downloads the app signs in for themselves, in the AI's own window.
The page never sees that login. What you say, and the files the AI reads, go to Anthropic or OpenAI; Second Brain sends them nowhere.

- Everything an AI writes has `author: "ai:…"`, a dashed cyan ring and an **AI** badge, and can be hidden with one click in the legend.
- Turning it off makes the page ignore what others write until you turn it on again, except in a thing you edit yourself, where
  both edits are kept. It does not stop the AI: do that in its own window.
- If you both edit the same thing at once, both edits are kept; if you both edit the same field, yours is.
- A file with a mistake in it is left out, and the page says why. A file that disappears is not treated as deleted.
- `AI-GUIDE.md`, `CLAUDE.md`, `AGENTS.md`, `.claude` and `.codex` must be in the same folder as your brain. Names that begin with a dot
  may be hidden on your computer; copying the whole app folder brings them along.
- While the button is on, the page writes `looking-at.json`: what you have selected, so that the AI knows what "this" is.
- Standing wishes of your own go in `MY-INSTRUCTIONS.md` in that folder. Updates leave it alone.
- **Google Drive**: use Drive for desktop, mirror the folder or mark it *Available offline*, and choose the same folder in both programs.

## Backup

Your brain folder always contains **`backup.json`**: one file holding every source, note,
question, connection and hub, plus the bibliography. It is rewritten after every change.

- If you pick the folder that holds `index.html` as your brain folder, `backup.json` sits right beside `index.html`.
- **Files missing?** If the other files are deleted (for example when you replace the app's files with a new version) but `backup.json` is still there, everything is rebuilt from it the next time you open the folder.
- **Backup updated?** If you copy in a newer `backup.json`, anything in it that is newer than the files replaces them.
- **No backup?** It is built from scratch from the files.
- **Damaged backup?** It is set aside as `backup-damaged.json`, never overwritten.

`backup.json` also remembers where you were: position, zoom, focus and what was selected.

**Settings** can also download a backup or restore from one. A browser will not let a page write beside its own `index.html`
without being given the folder, so the folder has to be opened once; after that it is automatic.

## Updating

When you open the page it looks on GitHub for a newer version, and again every hour; *Settings → Check for an update* looks at once.
Press **Update now** and the page downloads the new version, checks every file, replaces the app's own files and reloads itself.
`backup.json`, your notes, sources, `MY-INSTRUCTIONS.md` and any other file stay, and the backup is copied to `backup-before-update.json` first.
If a file cannot be written, the old version is put back.

| the app on GitHub | how |
|---|---|
| **public** (as now) | one click |
| **private, and yours** | connect once in *Check for an update* with a read-only GitHub key for this one repository; from then on, one click |
| **private, and you are invited** | download the ZIP file with your normal GitHub login and choose it in *Check for an update*. The page cannot tell you of updates by itself |

Such a key is kept in the browser only: not in this code, the folder or the backup. It is sent only to GitHub. Browsers may let other web pages
that are opened as files on the same computer read it, which is why it can do no more than read this repository. *Forget the GitHub key* removes it.

`update.sh` (Mac, Linux) and `update.ps1` (Windows) do the same from a terminal; the popup gives the exact command.

**A copy from before this version has no update button.** Close the page, unzip the new version into the folder that holds `backup.json`, replacing
what is there, and open `index.html`. It still works to delete everything except `backup.json` first: the rest is rebuilt from it.

**To publish an update**, raise `number` in `js/version.js`, say what is new in `news`, and push to `main`. `node tests/update.js` fails if you forget.

## Your data is plain Markdown

```
my-brain/
  sources/       a source's place on the map (the reference itself lives in bibliography/)
  notes/         one note per file
  questions/
  connections/   what joins two or more things, and the idea
  hubs/          a labelled group
  projects/      what is in each project, and where
  bibliography/  Zotero exports (.json / .bib) and second-brain.json
  backup.json    everything above in one file, and the steps you can undo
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

There are no dependencies; `smoke.js` and `folder.js` need Playwright. None of the tests uses the network.

```bash
node tests/unit.js
```

```bash
node tests/folder.js
```

```bash
node tests/update.js
```

```bash
node tests/secrets.js
```

`smoke.js` needs the repository served first:

```bash
python3 -m http.server 8765
```

```bash
node tests/smoke.js
```

`folder.js` runs the app on a real folder: undo, an AI at work, updating with one click, Zotero, the folder set-up and projects. `update.js` runs the two update scripts on throwaway copies;
give it the path to PowerShell to include `update.ps1`. Run `secrets.js` before every push: it looks for keys and private files, also in the history.
