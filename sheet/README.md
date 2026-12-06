# The editing sheet, versioned

A copy of the Google Sheet "kashyapnitin.com — site content", one CSV file per tab, written every time the sheet is
imported (`npm run sheet:import -- <file> --write`). Each import is a commit, so the history of this folder is the
history of the sheet.

- Live sheet: https://docs.google.com/spreadsheets/d/1Aubc0pLA-Uz2l471yuH4W2y7t-azLfRIzig7qAHYD4o
- The YAML in `content/` is what the site is built from. These files are the record of what the sheet said.
- To restore an older version of the sheet, check out these files from that commit and rebuild the workbook from them.
