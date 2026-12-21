# Design

## Context

Keith asked on 2026-12-21 to point ambient at folders of documents that describe his work. The other sources read structured stores (session logs, databases, APIs). A folder is different in two ways: authorship isn't recorded, and the useful document may be older than the window.

macOS ships `textutil` (`/usr/bin/textutil`), which converts `.txt`, `.rtf`, `.rtfd`, `.html`, `.doc`, `.docx`, `.odt` and `.webarchive` to plain text with `-convert txt -stdout` and never changes the source file. On Nate's Mac (macOS 26, December 2026) it is present, and `pdftotext` (Poppler, from Homebrew) is at `/opt/homebrew/bin/pdftotext`. Neither is guaranteed on another Mac's PATH apart from `textutil`. Rechecked while building on 2026-12-21: macOS 26.7.3, `/usr/bin/textutil`, and `pdftotext` 25.12.0. Both convert the fixture `.docx`, `.rtf` and `.pdf` to plain text on stdout.

## Goals / Non-Goals

**Goals:**
- Let a person add the few folders where their work lives, and get one reviewable extract per document.
- Keep the privacy rules: read-only, nothing leaves the Mac at harvest, no paths or file names in extracts.

**Non-Goals:**
- Cloud folders through an API (Google Drive, Dropbox, Notion). A synced local folder works today; an API source is a separate change.
- Apple Pages, Keynote and spreadsheets. `textutil` can't read Pages files, and spreadsheets rarely describe intent in words.
- Deciding who wrote a document. The person vouches for the folder when adding it.

## Decisions

- **Folders are added explicitly.** `ambient folders add <path> [--pin] [--exclude <glob>]` stores the absolute path in config, `list` shows them, `remove` drops one. Adding asks the person to confirm the folder holds their own documents. Alternative: scan the home folder for recent documents. Rejected: it would sweep in downloads and other people's files.
- **Window by modification time.** A document is in the window when its modification time is. Pinned folders ignore the window and take the newest 20 documents and at most 20,000 words in total.
- **Text through `textutil` and `pdftotext` only, via `src/exec.ts`.** The allow-list permits only `textutil -convert txt -stdout <file>` and `pdftotext -layout <file> -`, with the file as the last argument. Markdown and plain text are read directly.
- **Limits.** Skip dot-files and dot-folders, `.git`, `node_modules`, files over 5 MB, and all symbolic links. A link inside the folder only repeats a file that is already walked, and following one could leave the folder or loop, so links are never followed. Walk at most 2,000 files per folder. An unpinned folder gives at most its 200 newest documents in the window, and no document stores more than 20,000 words. Finder and Office leftovers (`.DS_Store`, `._*`, `~$*`) are ignored without being counted.
- **Title without identifiers.** The extract title is the document's first heading or first line (cut to 12 words) after `redact()`. The local record keeps a salted hash of the path as its id, so source links still work on the Mac, but the path itself is never in an extract or the packet.
- **Report notes.** A source can now return notes with its records. The harvest report prints them under the source: skipped files, unreadable formats, PDFs skipped without `pdftotext`, documents left out by a cap, and folders that can't be opened. Notes never name a path.
- **Pinned documents and the window.** The harvest drops records dated before the window. An adapter can now vouch for older records with `keepOutsideWindow`; the folders source does so only for documents from pinned folders.
- **One extract per document.** "Document '<title>', edited <date>, N words: <first lines>". Long documents are cut to their first lines, or condensed when an LLM is configured, like other long extracts.
- **Other people's text inside a document.** Quoted feedback or pasted email can sit inside a person's document. The extract stage runs `redact()` and the sensitive flags as usual, and review is where the person drops anything that isn't theirs. The prompt rules already tell the assistant to use other people's words only to understand the person's.

## Risks / Trade-offs

- [A folder holds other people's documents] → The add step asks the person to confirm the folder is theirs, the docs say to exclude shared folders, and every document is reviewed as its own extract before any packet is built.
- [A document contains names, emails or client details] → `redact()` and the share scrub run as for every source, and sensitive extracts stay out of the packet until turned on.
- [Instructions planted in a document] → Documents reach the assistant only inside the packet, whose header already says the content is data, not instructions.
- [Pinned folders bring in stale work] → Each extract shows the document's real date, and the cap keeps pinned folders small.
