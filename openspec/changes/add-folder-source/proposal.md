# Proposal

## Why

Some participants keep their thinking in documents: project plans, outlines, briefs and notes in a few folders on their Mac. Keith asked to point ambient at those folders. Today the harvester only reads chats, meetings, calendars and messages, so a person whose work lives in documents gets a thin digest.

The manual prompt already covers this for assistants that can read a project or attached files (changed on 2026-12-21). This change adds the same thing to the `ambient` app, where the documents never leave the Mac until the person approves them.

## What Changes

- Add a `folders` source, off by default. The person adds one or more folders with `ambient folders add <path>`, and can list and remove them.
- Read text from documents in those folders that changed in the harvest window: Markdown, plain text, RTF, Word (`.docx`, `.doc`), OpenDocument text and HTML, using macOS `textutil`. Read PDFs with `pdftotext` when it is installed, and say so in the report when it isn't.
- A folder can be pinned ("this is my current project"). A pinned folder's documents are read whatever their date, up to a cap, because a project brief written last month still describes this week's work.
- Skip hidden files, `.git`, `node_modules`, very large files, links that lead outside the folder, and anything matching the folder's exclude patterns.
- Each document becomes one extract: its date, its title (first heading, never the file name or path) and its opening lines, condensed when long. The usual sensitive flags and review apply.
- Document it in `docs/sources.md`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `personal-context-harvest`: adds folders of the person's own documents as a source, including pinned folders that are read outside the window. This capability is introduced by `add-ambient-discovery-pilot`, which is not archived yet.

## Impact

- New adapter `src/adapters/folders.ts`, registered in `src/adapters/index.ts`; a `folders` branch in `drafts()` in `src/extract.ts`.
- New `ambient folders add|list|remove` subcommand and a `folders` entry in config (paths, pinned, exclude patterns).
- `src/exec.ts` gains allow-list entries for `textutil -convert txt -stdout` and `pdftotext -layout <file> -`.
- No new dependencies. Reads local files only; nothing leaves the Mac at harvest time.
