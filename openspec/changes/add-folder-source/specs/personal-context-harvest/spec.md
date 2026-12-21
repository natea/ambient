# Spec Delta

## ADDED Requirements

### Requirement: Folders of the person's own documents
The harvester SHALL support folders the person names as a source, off by default. It SHALL read only folders the person added, SHALL treat them as holding the person's own documents, and SHALL read text from documents changed in the harvest window. It SHALL NOT store file names, folder names or paths in extracts, and SHALL NOT change, move or create any file in those folders.

#### Scenario: Only documents changed in the window
- **WHEN** an added folder holds one document edited yesterday and one last edited three months ago
- **THEN** the harvest reads the first and not the second

#### Scenario: No paths or file names in extracts
- **WHEN** a document at `~/Clients/Acme/plan-for-jane.docx` with the heading "Q1 plan" is harvested
- **THEN** its extract is titled "Q1 plan" and contains no part of the path or file name

#### Scenario: Folders are never changed
- **WHEN** a harvest reads an added folder
- **THEN** every file in it has the same contents and modification time afterwards

#### Scenario: Skipped files
- **WHEN** an added folder holds a hidden file, a `.git` folder, a 50 MB file, and a link to a folder outside it
- **THEN** none of them is read, and the harvest report gives the count of skipped files

#### Scenario: Unsupported or unreadable document
- **WHEN** a folder holds a PDF and `pdftotext` is not installed
- **THEN** the harvest completes, the PDF is skipped, and the report says how to read PDFs

### Requirement: Pinned project folders
The person SHALL be able to pin an added folder. A pinned folder's documents SHALL be read whatever their date, newest first, up to a fixed number of documents and words, so that a current project's older brief can describe this week's work.

#### Scenario: Pinned folder outside the window
- **WHEN** a pinned folder holds a project brief last edited two months ago
- **THEN** the harvest reads it, and its extract shows its real date

#### Scenario: Pinned folder over the cap
- **WHEN** a pinned folder holds 60 documents and the cap is 20
- **THEN** the harvest reads the 20 most recently changed and the report says 40 were left out
