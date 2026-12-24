# File format

Each entity is one Markdown file: a front-matter block of `key: value` lines, then the body.
Values are either a plain string or JSON (`["a","b"]`, `"quoted: string"`, `12`), which keeps
the block valid YAML. The file name is the `id` plus `.md`.

Files may be written by other programs while the app is open; it reads them within a few seconds.
`author` must be set by whoever writes the file; `id` must equal the file name.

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
