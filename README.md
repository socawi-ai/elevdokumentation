# Elevdokumentation

A Swedish-language web app for a teacher to keep track of students, assignments and grades, and generate a printable, duplex-friendly PDF form per student.

## What it does

- **Elever** — add students one at a time, or paste in a whole list from a spreadsheet with a preview before import. Search, filter by klass/årskull, and sort the list; the filter is kept in the URL, so the edit page's sidebar and prev/next walk the same filtered list. Print the filtered list or a selection. Duplicate students (same name + klass) are blocked automatically.
- **Grupper** — a group is the students taught one course together (e.g. "SV3 SA24" for Svenska 3), and can mix students from different klasser; a student can be in several groups. Mark students in the student list to add/remove them, or tick groups on a student's page. Filter the student list by group; choosing a group in Betyg opens its course.
- **Gruppöversikt (PDF)** — one landscape grade sheet per group for its course: every student in the group as a row, the course's assignments (plus nationella prov, if shown) as columns. Grades already entered are printed and empty cells are left blank to grade by hand.
- **Betyg** — a spreadsheet-style grid per course (and optionally klass): students as rows, assignments and nationella prov as columns. Type A–F to grade and jump to the next student; empty cells and per-column "saknas" counts show what's still missing. Saves automatically.
- **Kurser** — add, rename, reorder and remove courses, choose which PDF page each is printed on, and set its nationella prov delprov. Manage each course's assignments (rename, reorder). Choose which courses each klass takes; the student page, grade grid, statistics and PDF then only show those.
- **Inställningar** (⚙) — switch off what you don't use to declutter the app: grading in the app (if you grade by hand on the printouts), per-course notes, groups and statistics. Switching off only hides things; stored data is kept and still printed on the PDFs.
- **Flytta data** (under Inställningar) — export all data (students, klasser, groups, courses, assignments, grades, notes and settings) to one JSON file, and import it in another instance to move everything there. Import replaces all data in the receiving instance, after showing what the file contains and asking for confirmation; the data it replaces is first saved to `data/backups/fore-import-*.json` (the 10 most recent are kept). Both instances should run the same app version or the receiving one a newer version. The file contains student data — keep it safe and delete it once the move is done.
- **PDF export** — every student's PDF is exactly 2 A4 pages, so a duplex print gives one double-sided sheet per student. Export one student, all students, or just the ones you've selected, as a single merged PDF.

## Running it with Docker

```
git clone https://github.com/socawi-ai/elevdokumentation.git
cd elevdokumentation
docker compose pull
docker compose up -d
```

The app is then available at `http://localhost:3000` on that machine. The database is stored in `./data` next to the compose file, so it survives image updates and is easy to back up.

`./data` must exist and be owned by the container's non-root user before the first start — cloning this repo already takes care of that, since `data/.gitkeep` is tracked. If you ever delete that folder, recreate it yourself first (`mkdir -p data`) rather than letting Docker Compose auto-create it (it would do so as root, which breaks the container's ability to write its own database).

To update to a newer image later: `docker compose pull && docker compose up -d` — migrations run automatically on every start. Each migration is applied in a single transaction, so if one fails the database is left exactly as it was and the container stops with the reason in its log. The app also refuses to open a database created by a newer version of itself, so an accidental downgrade can't damage data.

Put this behind whatever reverse proxy + auth (e.g. TinyAuth forward-auth) you already run — the app itself has no authentication built in, so it must never be reachable directly from outside that proxy. The compose file therefore publishes port 3000 on `127.0.0.1` only; if your proxy runs on another machine, use a firewall rule that only lets the proxy reach the port rather than publishing it on all interfaces, and if it runs in Docker, put both containers on a shared network and drop `ports:`.

The app itself adds: strict security headers (Content-Security-Policy, no framing, no referrer), a block on cross-site requests that change data (CSRF), and `noindex` for search engines and crawlers. Logins, rate limiting and blocking of bots are up to the proxy.

## Desktop app

Installation guide for teachers (Swedish): [docs/installera.md](docs/installera.md).

`desktop/` packages the same app as a desktop program (Electron) for Mac, Windows and Linux. It runs the backend inside the app and keeps all data on the computer, in the user's app-data folder (`~/Library/Application Support/Elevdokumentation` on Mac, `%APPDATA%\Elevdokumentation` on Windows, `~/.config/Elevdokumentation` on Linux). The data and its backups can be opened from the **Arkiv** menu.

- **Backups:** a copy of all data is saved once a day to `data/backups/auto-YYYY-MM-DD.json` (the last 30 are kept), in the same format as Inställningar → Exportera, so any of them can be imported back. They stay on the same computer — copy them elsewhere too.
- **Security:** the built-in server listens only on `127.0.0.1` and refuses every request without a secret that changes on each launch and is known only to the app's own window, so other programs and web pages on the computer can't read the data.
- **Updates:** at most once a day the app asks GitHub for the latest published release and, if it is newer, offers to open its download page. It never downloads or installs anything by itself, and it is the app's only connection to the internet; it can be switched off under **Hjälp**.
- **Disk encryption:** student data on a laptop should be protected with FileVault (Mac) or BitLocker (Windows).

To run it from source: `cd desktop && npm install && npm start` (builds the web app and backend, assembles `desktop/app/` and opens it).

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). You may use, change and share it; if you share a changed version, or run one as a network service for others, you must make its source available under the same license.
