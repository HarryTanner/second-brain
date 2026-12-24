# Second Brain

A map of thought. Questions and Ideas are stations in Cities; open one and you see the
Research you read for it, the single-observation Notes you took, and the **Babylonian Lists**
that thread those notes together. Silver on black, drawn like a tube map, coloured like galaxies.

Everything is connected through individual observations rather than through the works they came
from: a note lives once and can sit in any number of Lists, Questions and Cities.

## Run it

No install, no build, no server.

1. Download this repository and open `index.html` in **Chrome or Edge** on a computer.
2. Choose **Open or create a brain folder** and pick an empty folder. That folder is your brain.
3. Choose **Load a small example** to see how it fits together, or **Found a City**.

It works offline. Safari and Firefox cannot write to a folder; there you can only use the
browser's private storage (and copy it out to a folder later from Chrome/Edge).

## The pieces

There is no hierarchy. Anything can be added at any time, from anywhere, and nothing has to
belong to anything else: **+ Add** (or the keys `N` `Q` `I` `R` `L`) is the same on every screen,
and every panel has **Follow on from this** buttons that create the next thing already linked.

| Thing | What it is |
|---|---|
| **Note** | One observation, quote or fact. It can stand entirely alone on the main map, cite a source, sit in any number of Lists, and be connected to anything. |
| **Question / Idea** | A station on the map. Click it to open it, like a link. Raise a new Question from any note, list, source or other Question: it is linked to where it came from and shows as a new line leaving that point. |
| **Research** | One source from your bibliography that you are reading. It can be read for several Questions, or for none yet. |
| **Babylonian List** | An ordered list of notes (no limit) with a description of what connects them. Lists can contain lists. |
| **City** | An optional territory of thought. Things can be moved into or out of a City at any time; deleting a City keeps everything that was in it. |
| **Connection** | A line between any two things, with a sentence saying why. Works across Cities. |

On the map: scroll to zoom, drag to pan, drag a point to move it, `+ − 0` to zoom and fit,
`/` to search, `C` to connect two points, `Esc` to cancel. Questions that share notes are
joined by a faint dotted thread even if you never linked them. Notes and sources made inside a
Question stay inside it unless you choose **Put on the main map**.

## Zotero

Zotero stays the one true bibliography; Second Brain reads its export.

1. In Zotero: **File → Export Library…** (or right-click a collection → Export). Format **CSL JSON**, **BibTeX**, or **Better BibTeX**.
2. In Second Brain: **Bibliography → Import Zotero export…**, or drop the file anywhere on the window. It is copied into `bibliography/` in your brain folder.
3. To refresh, export again and import: a file with the same name replaces the old one, and a source already present from another file is not added twice.

The Bibliography window searches by author, title, year or citation key, shows how many notes cite each source, and lets you start reading any source straight from the list.

Tip: with the [Better BibTeX](https://retorque.re/zotero-better-bibtex/) plug-in, export with
*Keep updated* straight into `your-brain/bibliography/`. Zotero then rewrites the file whenever
your library changes, and citation keys stay stable.

Notes cite sources with Zotero/pandoc citation syntax, `[@citekey, p. 42]`, so they can be pasted
into any Markdown document that Zotero or pandoc will later turn into a formatted bibliography.
CSL JSON exported by plain Zotero also gives each source an **Open in Zotero** link.

## Your data is plain Markdown

```
my-brain/
  cities/        one file per City
  nodes/         Questions and Ideas
  research/      a source being read, and which Questions it is read for
  notes/         one observation per file
  lists/         Babylonian Lists
  connections/   one line between two things
  bibliography/  your Zotero exports (.json / .bib)
```

A note looks like this:

```markdown
---
id: n-my1amthsu2dt
type: note
author: human
created: "2026-12-24T08:22:16.528Z"
kind: observation
source: goody1977domestication
locator: p. 81
research: r-my1amrrhse92
---

Writing makes the list visible as a thing.

[@goody1977domestication, p. 81]
```

The full format is in [docs/FORMAT.md](docs/FORMAT.md). Back the folder up, sync it, or put it
in git like any other folder of text.

## Built to grow

- **AI alongside you (not built yet).** Every file has an `author` field. Anything whose author
  starts with `ai` is drawn with a dashed cyan ring and an **AI** badge, and can be hidden with one
  click. A future assistant only has to write Markdown files in the format above.
- **Cloud.** All reading and writing goes through five functions in `js/store.js`. A cloud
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

The smoke test needs Playwright. There are no runtime dependencies.
