# OPR PDF Downloader

This Node.js script uses Puppeteer to automatically download PDFs from One Page Rules, including faction army books, core rulebooks, resources, and short stories.

## What Gets Downloaded
- **Faction Army Books:** PDF army books for all factions across multiple game systems
- **Core Rulebooks & Resources:** Official rulebooks, beginner guides, mission cards, tournament guidelines, and other game resources
- **Short Stories:** Lore PDFs from the One Page Rules short stories collection

## Supported Game Systems
- Grimdark Future
- Grimdark Future: Firefight
- Age of Fantasy
- Age of Fantasy: Skirmish
- Age of Fantasy: Regiments
- Grimdark Future: Warfleets

## Prerequisites
- Node.js (v18 or later recommended)
- npm (comes with Node.js)

## Setup and Execution

1. **Install Dependencies:**
   Open your terminal in the project's root directory and run:
   ```sh
   npm install
   ```
   This will also download a recent version of Chromium that is guaranteed to work with Puppeteer.

2. **Run the Script:**
   After installation, start the downloader with:
   ```sh
   npm start
   ```
   Or, to use the beta URLs for scraping and previewing PDFs, run:
   ```sh
   node index.js --beta
   ```
   This will use the beta endpoints for all scraping and PDF generation.

## How It Works

The script performs the following steps:

1. **Downloads Core Rulebooks & Resources:**
   - Scrapes the One Page Rules resources page (https://www.onepagerules.com/resources)
   - Downloads core rulebooks, beginner guides, mission cards, and other official resources
   - Organizes files by game system into dated folders
   - Can be filtered to specific game systems using `--only` flag

2. **Downloads Short Stories:**
   - Scrapes the One Page Rules short stories page (https://www.onepagerules.com/short-stories)
   - Downloads lore PDFs and organizes them by universe (Age of Fantasy, Grimdark Future, etc.)
   - Adds date suffix to story filenames to avoid conflicts
   - Can be skipped entirely using `--no-lore` flag or filtered by game system

3. **Downloads Faction Army Books:**
   - **Launches a Headless Browser:** Starts a single instance of Chromium in the background
   - **Navigates to Army Forge:** Opens the faction selection page for each game system
   - **Scrapes Army IDs:** Extracts faction names and unique IDs from the army selection interface
   - **Creates Directories:** Creates dated folders for each game system (e.g., `Grimdark Future - 2025-10-20`)
   - **Generates PDFs:** Uses the browser's print-to-PDF functionality to create high-quality army book PDFs
   - **Skips Existing Files:** Avoids re-downloading files that already exist to save time on subsequent runs
   - **Smart Filtering:** Processes only specified game systems when using `--only` flag

## Output Structure

Downloaded files are organized into dated folders by game system:
```
Grimdark Future - 2025-10-20/
├── Grimdark Future - Core Rules v3.4.1.pdf
├── Alien Hives - 2025-10-20.pdf
├── Battle Brothers - 2025-10-20.pdf
├── A Cure to Hate - 2025-10-20.pdf (short story)
└── ...

Age of Fantasy - 2025-10-20/
├── Age of Fantasy - Core Rules v3.4.1.pdf
├── Beastmen - 2025-10-20.pdf
├── Human Empire - 2025-10-20.pdf
├── Humming Bird's Heart - 2025-10-20.pdf (short story)
└── ...
```

## Command Line Options

### Beta Mode

To download PDFs from the beta version of Army Forge, use the `--beta` flag:
```sh
node index.js --beta
```
This will:
- Switch army book scraping and PDF generation to beta endpoints
- Create `beta-` prefixed folders (e.g., `beta-Grimdark Future - 2025-10-20`)
- Keep beta downloads completely isolated from production downloads
- Still download core rulebooks and short stories from the main site

### Skip Short Stories

To download only army books and core resources without short story PDFs, use the `--no-lore` flag:
```sh
node index.js --no-lore
```
This will skip the short stories download step entirely while still processing core rulebooks and army books.

### Target Specific Game System

To download content for only one specific game system, use the `--only` flag:
```sh
node index.js --only="Age of Fantasy"
```
This will filter **all download types** (core rulebooks, short stories, and army books) to only process content for the specified game system.

Available game systems:
- `Grimdark Future`
- `Grimdark Future Firefight` 
- `Age of Fantasy`
- `Age of Fantasy Skirmish`
- `Age of Fantasy Regiments`
- `Grimdark Future Warfleets`

**Note:** Game system names are case-insensitive and must match exactly. If you specify an invalid game system name, the script will show available options and exit.

### Combine Options

You can combine flags as needed for precise control:

**Download everything for one game system:**
```sh
node index.js --only="Age of Fantasy"
```

**Download only army books and core rules (no lore) for one system:**
```sh
node index.js --only="Grimdark Future" --no-lore
```

**Download from beta endpoints without lore for one system:**
```sh
node index.js --beta --no-lore --only="Grimdark Future Warfleets"
```

**Download everything from beta endpoints:**
```sh
node index.js --beta
```

## Common Use Cases

- **Full Download:** `npm start` - Downloads all content for all game systems
- **Single System:** `node index.js --only="Age of Fantasy"` - Downloads all content for just one game system  
- **Quick Army Books Only:** `node index.js --only="Grimdark Future" --no-lore` - Fast download of just army books and core rules
- **Beta Testing:** `node index.js --beta --only="Age of Fantasy"` - Test beta versions for one system
- **Storage Conscious:** `node index.js --no-lore` - Skip short stories to save space