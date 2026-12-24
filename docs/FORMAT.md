# File format

Each entity is one Markdown file: a front-matter block of `key: value` lines, then the body.
Values are either a plain string or JSON (`["a","b"]`, `{"n-1":[20,-40]}`, `"quoted: string"`, `12`),
which keeps the block valid YAML. The file name is the `id` plus `.md`.

Common fields: `id`, `type`, `author` (`human`, or `ai` / `ai:<name>`), optional `agent`, `created`, `modified`.

| type | folder | fields | body |
|---|---|---|---|
| `city` | `cities/` | `title`, `x`, `y`, `hue` (0–7) | what it is about |
| `question`, `idea` | `nodes/` | `title`, `city` (optional), `x`, `y`, `layout` (positions inside it: `{id: [x, y]}`) | thinking so far |
| `research` | `research/` | `source` (citation key), `questions` (ids it is read for) | remarks on the source |
| `note` | `notes/` | `kind` (`observation`, `quote`, `fact`), `source`, `locator`, `research` | the observation; a final `[@key, locator]` line is written for readability and ignored on load |
| `list` | `lists/` | `title`, `items` (ordered ids of notes and lists), `city`, `x`, `y`, `hue` | what connects the items |
| `connection` | `connections/` | `from`, `to` (any two ids) | what connects them |

What appears inside a Question or Idea is derived, not stored:

- every Research whose `questions` includes it, with that Research's notes;
- every List connected to it, with the List's items, recursively;
- every Note connected to it directly;
- every other Question or Idea connected to it, or to anything above (shown as a way out).

`x`, `y` on a note or research file place it on the main map as a free-standing point; `city` is optional everywhere.

`bibliography/` holds any number of `.json` (CSL JSON) and `.bib` (BibTeX) files. The citation key
is `citation-key` when present (Better BibTeX), else a plain-string `id`, else author + year +
first long title word, lower-cased (`eco2009infinity`).
