# Tasks

## 1. Reading folders

- [x] 1.1 Add `textutil -convert txt -stdout <file>` and `pdftotext -layout <file> -` to the `src/exec.ts` allow-lists, with the file as the only free argument. Verify with a test that any other `textutil` or `pdftotext` arguments are refused. (Done: `docReaderArgs` in `src/exec.ts`, nine refused shapes in `tests/folders.test.ts`.)
- [x] 1.2 Build fixtures under `tests/fixtures/folders/`: a Markdown file, a `.docx`, an RTF, a PDF, a hidden file, a `.git` folder, an oversize file, a link to a folder outside, and a file dated outside the window. Verify each fixture opens with the tool it needs. (Done: the four documents are committed; the hidden file, `.git`, `node_modules`, 6 MB file, link and old file are made per test, since git keeps neither dates nor large files. Each opened with `textutil` or `pdftotext 25.12.0`.)
- [x] 1.3 Build `src/adapters/folders.ts`: walk the added folders with the skip rules and limits, keep documents changed in the window, read pinned folders up to 20 documents and 20,000 words, and store text, date, title and a salted path hash. Verify with the fixtures that only the in-window documents are read, that skipped files are counted, that no stored field contains a path or file name, and that every fixture file's contents and modification time are unchanged afterwards. (Done: 11 tests in `tests/folders.test.ts`, 118 in the full suite.)
- [x] 1.4 Report a missing `pdftotext` as a note in the harvest report, not an error. Verify that a harvest without it completes and names the skipped PDF count and the install hint.

## 2. Commands and extracts

- [x] 2.1 Add `ambient folders add <path> [--pin] [--exclude <glob>]`, `list` and `remove`, storing folders in config. `add` asks the person to confirm the folder holds their own documents. Verify with a temporary `AMBIENT_HOME` that add, list and remove change config as expected and that a path that isn't a folder is refused.
- [x] 2.2 Register the adapter (off by default) and add a `folders` branch to `drafts()`: one extract per document with title, date, word count and opening lines. Verify with a fixture harvest that each document gives one extract with no path or file name and that a health-related fixture document is flagged sensitive.

## 3. Docs and a real run

- [x] 3.1 Add a Folders section to `docs/sources.md` and a row to its table: how to add, pin, exclude and remove folders, which formats are read, and why shared folders should be left out. Verify each command on Nate's Mac. (Done 2026-12-21 with a throwaway `AMBIENT_HOME`: add refused without `--yes` and for a file, add with `--pin`, list, remove.)
- [x] 3.2 Add one of Nate's project folders, pinned, and run a 14-day harvest. Verify the document count against a manual count, and that a search of the packet finds no path or file name. (Done 2026-12-21: the repo's `openspec` folder, pinned. 44 Markdown files by `find`; the harvest read the newest 20 and reported 24 left out, 11 skipped (hidden files) and 1 unreadable format (YAML). The packet of 19 extracts had no path, file name or redaction marker; one extract was held out as sensitive.)
