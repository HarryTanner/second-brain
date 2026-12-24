# File format

Each entity is one Markdown file: a front-matter block of `key: value` lines, then the body.
Values are either a plain string or JSON (`["a","b"]`, `"quoted: string"`, `12`), which keeps
the block valid YAML. The file name is the `id` plus `.md`.

Files may be written by other programs while the app is open and its AI button is on. `id` must equal the file name, every value stands on
one line, and a new file must say who wrote it in `author`. If something is wrong the file is left alone and the page says what.
`deleted: true` in the front matter deletes the thing (it can be undone); removing the file does not.

Common fields: `id`, `type`, `author` (`human`, or `ai` / `ai:<name>`), optional `agent`,
`created`, `modified`, and `x`, `y` (its place on the map; assigned automatically if missing).

| type | folder | fields | body |
|---|---|---|---|
| `source` | `sources/` | `key` (citation key in the bibliography) | remarks on the source |
| `note` | `notes/` | `kind` (`observation`, `quote`, `fact`) | the note |
| `question` | `questions/` | `title` | thinking so far |
| `connection` | `connections/` | `title` (the idea, optional), `members` (ordered ids of two or more items or connections), `hue` | description |
| `hub` | `hubs/` | `title`, `members` (ids of items and connections), `hue` (0–7) | what it is about |

Membership is by reference, so the same id may appear in any number of connections and hubs.

## Citations

Any body (and any title) may cite sources inline with Zotero / pandoc syntax:

```
[@goody1977domestication, p. 81]
[@eco2009infinity, ch. 2; @ong1982orality]
```

Citations are read from the text; there is no separate citation field. A citation is drawn as a
thread to the `source` entity with that `key`, if one is on the map.

## Bibliography

`bibliography/` holds any number of `.json` (CSL JSON) and `.bib` (BibTeX) files, merged on load.
`second-brain.json` holds sources added in the app, as CSL JSON. The citation key is
`citation-key` when present (Better BibTeX), else a plain-string `id`, else author + year +
first long title word, lower-cased (`eco2009infinity`).

## Beside the data

- `backup.json`: `{ app, format, saved, entities, view, bibliography, zotero, history }`. `zotero` names the bibliography files Zotero keeps up to date, which the app
  never writes to. `history` holds the steps that can be undone and done again; each
  step lists, for every entity it touched, how it was before and after. An older backup without `history` opens as before.
- `backup-damaged.json`, `backup-before-update.json`: copies set aside.
- `looking-at.json`, written only while the AI button is on: `selected` (an id), `text`, `focus`, and `middle` (`x`, `y` of the centre of the view).
- `js/version.js`: `number` and `news`. The page reads the copy on GitHub as text and never runs it.

## Projects

`projects/p-….md` holds `title`, `members` (what is in it) and `places` (`{"n-one": [120, -40]}`, where each thing stands in that project). The things
themselves are not copied; their own `x` and `y` are their place on the whole map. A member without a place is given one.
`brain` in `backup.json` is a random name by which windows open on the same brain recognise one another.
