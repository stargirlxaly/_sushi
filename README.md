# Kicsi Japan Sushi — Staff Desk

**Authentic Japanese Restaurant**  
Made by Alyda Temsulivan

A frontend-only restaurant reservation and order tracker, ready for GitHub Pages.

## Files

- `index.html` — Website entry page.
- `styles.css` — Design, layout, responsive views, floor plan and highlights.
- `app.js` — Login, bookings, table selection, orders, reports and browser storage.
- `model.js` — Table names and capacities, connected-table logic, menu, validation and report calculations.
- `package.json` and `dev.mjs` — Optional local-preview command; the viewer serves static files only.
- `test.mjs` — Automated frontend and booking checks.
- `.nojekyll` — Lets GitHub Pages publish the static files directly.

No backend API, SQL, database service, account configuration, framework, or custom domain is needed. There are no npm dependencies.

## Run on your computer

1. Extract the ZIP and open the extracted folder in VS Code.
2. Install Node.js 18 or later if not already installed.
3. In the terminal, navigate into the folder containing `package.json` and run:

   ```bash
   npm run dev
   ```

4. Open **http://127.0.0.1:5174** in your browser.
5. Enter any staff name and demo PIN **1234**.

Press Ctrl+C to stop the optional local preview. The application runs entirely in browser JavaScript; `dev.mjs` is only a static file viewer. Do not double-click `index.html` from your file manager, because browsers may block JavaScript modules on file URLs. The GitHub Pages link works without running any terminal command.

## Publish on GitHub Pages

1. Create a GitHub repository, for example `kicsi-sushi`.
2. Upload the **contents** of this folder (not the ZIP and not an extra enclosing folder) to the repository's `main` branch. Make sure `index.html` is at the repository root.
3. Open repository **Settings → Pages**.
4. Choose **Deploy from a branch** as the source, then select `main` and `/(root)`.
5. Save, wait for the Pages deployment, then open the link shown in Settings → Pages.

Typically, the link is `https://YOUR-USERNAME.github.io/kicsi-sushi/`. No purchased domain is needed. There is no build step or npm command on GitHub Pages.

Reference: [GitHub Pages publishing source documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Features

- One dining room with 9 named two-chair tables (18 dining seats) and 5 separate counter seats — 23 seats total.
- Availability checks for the entire requested reservation duration.
- Free = green, busy = red. Click a busy table to add a yellow outer glow and highlight its daily booking; press **View booking** to jump to the matching row.
- Walk-in numbering starting at 1 for each day, plus named reservations.
- Guest counts, duration, nearby connected-table suggestions, booking edits, cancellation and completion.
- Mori, Sushi plates and Special, including separate three- and four-person variants for KJ Mori Sakura and Grilled Mori Kiku; individual dish and category totals per party and day.
- Daily guest background, arrival time, booking type and order popularity reports. Print to PDF or export CSV.
- Download JSON backups and import bookings from an existing Kicsi backup.
- Budapest time zone, automatic local saving, same-browser updates when another tab saves.

## Sushi floor plan and menu

Dining row 1: TAKO, UNI, FUGU, IKA.  
Dining row 2: IKURA, TAI, EBI, MAGURO, KATSUO.  
Counter: BAR 1 through BAR 5.

All dining tables have two chairs. The bar positions are interpreted as individual seats, based on the provided reference screenshot. Groups of adjacent free tables may be combined within each dining row. A seven-person party needs four nearby tables. The app never combines tables across the aisle or combines counter seats with dining tables; confirm the physically joinable table runs in your restaurant.

**Mori**
- KJ Mori Sakura — 3 persons / 4 persons
- Grilled Mori Kiku — 3 persons / 4 persons
- Mix Mori Ume — 4 persons
- Mayo Mori Matsu — 4 persons
- Deluxe Mori Sushi Plate

**Sushi plates**
- KJ Sushi Plate
- Grilled Sushi Plate
- Salmon Sushi Plate
- Mayo Sushi Plate

**Special**
- Wagyu
- Bluefin Fatty Tuna
- Uni
- Oysters
- Jumbo Ebi

The size variants and every Special menu item are separate items in the order counters and daily reports. The Special category has its own party and daily totals. No ramen, rice bowls, or beer are included. The theme is navy and rose-red; green means free, red means busy, and a selected busy booking keeps its yellow outer glow.

## How data is saved — important

This version stores all bookings, orders, and reports in your browser's localStorage. They remain after refreshing or signing out, and using a different staff name in the **same browser profile** does not change the stored records.

This version does **not** synchronize between phones, tablets, laptops, browsers, private/incognito windows, or the Izakaya branch. Use one primary device for real service; multi-device synchronization would require a backend. Different links (for example localhost and GitHub Pages) have separate storage.

The PIN is a demo screen lock only. GitHub Pages is normally public, and the PIN is visible in the frontend code. Do not treat it as secure authentication. Do not upload customer names, contacts, reservations, or exported backup files to GitHub. Browser storage is not encrypted by this app and is lost if site data is cleared. Backups may contain personal information: store them securely and do not share them publicly.

You can download a JSON backup from **Reports → Backup all records**. To move bookings to another device, download a backup first and choose **Import backup** in the other desk. The import merges missing booking IDs from compatible Sushi backups and skips conflicting records; it does not overwrite existing bookings or copy historical saved report snapshots. You can regenerate reports for the relevant service dates. Do not assume it copies edits to existing records.

Sushi and Izakaya have separate browser-storage keys, so their records do not mix. Use one active tab for booking changes if your browser does not support Web Locks. Different devices cannot prevent double bookings on one shared dataset because there is no shared database.

## Edit the design

- Change text or buttons in `app.js`.
- Change themes, fonts and spacing in `styles.css`.
- Adjust tables or menu items in `model.js`. Look for `TABLES`, `EDGES` and `MENU`.
- The HTML references JavaScript and CSS with relative file paths, so the app works from a GitHub project URL.

## Tests

```bash
npm test
```

These tests verify seating suggestions, conflict checks, order counts, reports, local-storage persistence across sign-ins, login copy and busy-table selection. They use simulated UI events; a real browser check on your intended device is recommended before using the desk during service.
