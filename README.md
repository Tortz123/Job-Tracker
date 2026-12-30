# Job Tracker

A job application tracker that keeps the date each application entered every phase, instead of only its latest status.

![Board view](docs/board.png)

## Why

The tracker I was using made it hard to see an application's past statuses once I moved it to the next phase. I wanted the full history of each application in one place, and a way to see where applications stop.

## Features

- **Board:** drag an application between nine phases, search, and choose which columns to show
- **List:** every phase date side by side, with filters for "in now" and "ever reached"
- **Phase history:** add, change or remove any phase and its date
- **Insights:** a flow graph you can rearrange, applications per week, and results by role type, location and company
- **Semesters:** group applications by term
- **Duplicate warning** when an application looks like one already in the list
- **Backups:** save, load or automatically update a backup file, and export to CSV

![Insights view](docs/insights.png)

## Run it

Download the repository and open `index.html` in Chrome or Edge. There is nothing to install. It opens with sample data, which you can clear from **Back up > Start empty**.

## Where data is stored

Everything stays in the browser's local storage on your computer. The page makes no network requests. The automatic backup file uses the File System Access API, which works in Chrome and Edge.

## How it is built

Plain JavaScript, HTML and CSS, with no framework and no build step.

| File | What it does |
|---|---|
| `index.html` | Page structure |
| `styles.css` | Layout, colors, light and dark themes |
| `app.js` | Views, editing, insights and backups |
| `storage.js` | Saves to local storage and keeps open tabs in sync |
| `sample-data.js` | Made-up applications for the demo |

Each application stores its history as a list of `{ k: phase, d: date }` entries kept in phase order. Its current phase is the last entry, so moving an application adds to the history and never overwrites it.

## Credits

I designed the features and directed development. The code was written with Claude, an AI assistant.

Font: Hanken Grotesk, under the SIL Open Font License (`fonts/OFL.txt`).
