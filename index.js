// index.js
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const https = require('https'); // For direct PDF downloads

// Configuration for the different game systems to download
const GAME_SYSTEMS = [
    { id: 2, name: 'Grimdark Future' },
    { id: 3, name: 'Grimdark Future Firefight' },
    { id: 4, name: 'Age of Fantasy' },
    { id: 5, name: 'Age of Fantasy Skirmish' },
    { id: 6, name: 'Age of Fantasy Regiments' },
    { isFtl: true, name: 'Grimdark Future Warfleets' },
];

// Base URLs
const SCRAPE_URL_BASE = 'https://army-forge.onepagerules.com';
const PREVIEW_URL_BASE = 'https://army-forge-studio.onepagerules.com';
const RESOURCES_URL = 'https://www.onepagerules.com/resources';
const SHORT_STORIES_URL = 'https://www.onepagerules.com/short-stories';
const BETA_PREVIEW_URL_BASE = 'https://army-forge-beta.onepagerules.com';
const BETA_SCRAPE_URL_BASE = 'https://army-forge-beta.onepagerules.com';

// Add an option to use beta URLs
const USE_BETA = process.argv.includes('--beta');

const SCRAPE_URL = USE_BETA ? BETA_SCRAPE_URL_BASE : SCRAPE_URL_BASE;
const PREVIEW_URL = USE_BETA ? BETA_PREVIEW_URL_BASE : PREVIEW_URL_BASE;

// Lightweight CLI helpers for testing
const parseArg = (key) => {
    const match = process.argv.find(a => a.startsWith(`${key}=`));
    return match ? match.split('=')[1] : null;
};
const ONLY_SYSTEM = parseArg('--only'); // exact name match
const DATE_OVERRIDE = parseArg('--date'); // YYYY-MM-DD
const SAMPLE_MODE = process.argv.includes('--sample') || process.argv.includes('--create-sample');
const INSPECT_MODE = process.argv.includes('--inspect');
const NO_LORE = process.argv.includes('--no-lore');

// SAMPLE/INSPECT MODE HANDLING
// These run after helper functions are defined (below) to avoid forward-reference errors.

/**
 * A utility function to introduce a delay.
 * @param {number} ms - The delay time in milliseconds.
 */
const delay = (ms) => new Promise(res => setTimeout(res, ms));

/**
 * Sanitizes a filename by removing or replacing invalid characters.
 * @param {string} filename - The original filename.
 * @returns {string} The sanitized filename.
 */
const sanitizeFilename = (filename) => {
    return filename
        .replace(/[\/\\?%*:|"<>]/g, '') // Remove invalid characters
        .replace(/\s+/g, ' ')              // Collapse multiple spaces
        .trim();                            // Remove leading/trailing spaces
};

// Centralized output directory helper (adds beta- prefix when USE_BETA)
const getOutputDir = (sanitizedGameName, dateString) => {
    const prefix = USE_BETA ? 'beta-' : '';
    return path.join(__dirname, `${prefix}${sanitizedGameName} - ${dateString}`);
};

// Check whether a file exists in the preferred output dir (beta or normal). When running with --beta,
// also consider existing files in the non-beta folder to avoid duplicate downloads across channels.
const fileExistsInOutput = (sanitizedGameName, filename, dateString) => {
    const preferredDir = getOutputDir(sanitizedGameName, dateString);
    const preferredPath = path.join(preferredDir, filename);
    if (fs.existsSync(preferredPath)) return true;
    // IMPORTANT: beta runs are isolated from non-beta. Do NOT check non-beta folders when USE_BETA is true.
    return false;
};

// SAMPLE/INSPECT MODE HANDLING (moved here so helpers are available)
if (SAMPLE_MODE && ONLY_SYSTEM) {
    const target = GAME_SYSTEMS.find(g => g.name.toLowerCase() === ONLY_SYSTEM.toLowerCase());
    if (!target) {
        console.error(`No GAME_SYSTEMS entry found matching "${ONLY_SYSTEM}".`);
        process.exit(1);
    }

    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const defaultDateString = `${year}-${month}-${day}`;
    const dateString = DATE_OVERRIDE || defaultDateString;

    const sanitizedGameName = sanitizeFilename(target.name);
    const outputDir = getOutputDir(sanitizedGameName, dateString);
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const sampleArmyName = 'Alien Hives';
    const samplePdfPath = path.join(outputDir, `${sanitizeFilename(sampleArmyName)} - ${dateString}.pdf`);
    if (!fs.existsSync(samplePdfPath)) fs.writeFileSync(samplePdfPath, '');

    console.log(`Sample mode: created folder -> ${outputDir}`);
    console.log(`Sample file -> ${samplePdfPath}`);
    process.exit(0);
}

if (INSPECT_MODE && ONLY_SYSTEM) {
    const target = GAME_SYSTEMS.find(g => g.name.toLowerCase() === ONLY_SYSTEM.toLowerCase());
    if (!target) {
        console.error(`No GAME_SYSTEMS entry found matching "${ONLY_SYSTEM}".`);
        process.exit(1);
    }

    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const defaultDateString = `${year}-${month}-${day}`;
    const dateString = DATE_OVERRIDE || defaultDateString;

    const sanitizedGameName = sanitizeFilename(target.name);
    const preferredDir = getOutputDir(sanitizedGameName, dateString);
    const fallbackDir = path.join(__dirname, `${sanitizedGameName} - ${dateString}`);

    console.log(`Inspect mode for: ${ONLY_SYSTEM} (date: ${dateString})`);
    console.log(` Preferred dir: ${preferredDir}`);
    if (fs.existsSync(preferredDir)) {
        const files = fs.readdirSync(preferredDir).filter(f => f.toLowerCase().endsWith('.pdf'));
        console.log(`  -> ${files.length} PDF(s) found in preferred dir`);
        files.forEach(f => console.log(`     - ${f}`));
    } else {
        console.log('  -> Preferred dir does not exist');
    }

    if (USE_BETA) {
        console.log('Note: running in beta isolation mode. The script will NOT check or consider files in non-beta folders.');
    }

    process.exit(0);
}

/**
 * Downloads a file from a URL and saves it to a local path.
 * @param {string} url - The URL of the file to download.
 * @param {string} dest - The destination path to save the file.
 */
const downloadFile = (url, dest) => new Promise((resolve, reject) => {
    if (USE_BETA) console.log(`[beta] downloadFile URL -> ${url}  -> dest: ${dest}`);
    const file = fs.createWriteStream(dest);
    https.get(url, response => {
        if (response.statusCode !== 200) {
            if (USE_BETA) console.error(`[beta] downloadFile response ${response.statusCode} for ${url}`);
            reject(new Error(`Failed to get '${url}' (${response.statusCode})`));
            return;
        }
        response.pipe(file);
        file.on('finish', () => {
            file.close(resolve);
        });
    }).on('error', err => {
        fs.unlink(dest, () => reject(err));
    });
});


/**
 * Scrapes and downloads core rulebooks and resources.
 * @param {object} page - The Puppeteer page object.
 * @param {string} dateString - The current date string for folder naming.
 */
async function downloadCoreRulebooks(page, dateString) {
    console.log(`\n--- Processing Core Rulebooks & Resources from ${RESOURCES_URL} ---`);
    await page.goto(RESOURCES_URL, { waitUntil: 'networkidle2', timeout: 60000 });

    const resourceListSelector = '.resourses__col-list';
    await page.waitForSelector(resourceListSelector, { timeout: 30000 });

    let pageNum = 1;
    while (true) {
        console.log(`Scraping resources page ${pageNum}...`);
        
        const resourceItems = await page.$$('.w-dyn-item');
        console.log(`Found ${resourceItems.length} resource items on this page.`);

        for (const item of resourceItems) {
            try {
                const pdfName = await item.$eval('._1rem-text', el => el.textContent.trim());
                const downloadUrl = await item.$eval('a.w-button', el => el.href);
                const gameNames = await item.$$eval('div[fs-cmsfilter-field="game"]', els => els.map(el => el.textContent.trim()));

                if (!downloadUrl) continue;

                for (const gameName of gameNames) {
                    // Skip if --only is specified and this game doesn't match
                    if (ONLY_SYSTEM && gameName.toLowerCase() !== ONLY_SYSTEM.toLowerCase()) {
                        continue;
                    }
                    
                    const sanitizedGameName = sanitizeFilename(gameName);
                    const outputDir = getOutputDir(sanitizedGameName, dateString);

                    const sanitizedPdfName = sanitizeFilename(pdfName);
                    const pdfPath = path.join(outputDir, `${sanitizedPdfName}.pdf`);

                    if (fileExistsInOutput(sanitizedGameName, `${sanitizedPdfName}.pdf`, dateString)) {
                        console.log(`   -> Skipping "${pdfName}" for "${gameName}" (already exists).`);
                        continue;
                    }

                    if (INSPECT_MODE) {
                        console.log(`   -> [inspect] Would download "${pdfName}" for "${gameName}" -> ${pdfPath}`);
                        continue;
                    }

                    if (!fs.existsSync(outputDir)) {
                        fs.mkdirSync(outputDir, { recursive: true });
                        console.log(`Created directory for core rulebooks: ${outputDir}`);
                    }

                    console.log(`   -> Downloading "${pdfName}" for "${gameName}"...`);
                    await downloadFile(downloadUrl, pdfPath);
                    console.log(`   -> Saved: ${pdfPath}`);
                }
            } catch (error) {
                // This might happen if an item is not a downloadable resource, which is fine.
            }
        }

        const nextButtonSelector = 'a.w-pagination-next';
        const nextButton = await page.$(nextButtonSelector);
        
        const isVisible = await page.evaluate(selector => {
            const btn = document.querySelector(selector);
            return btn && window.getComputedStyle(btn).display !== 'none';
        }, nextButtonSelector);

        if (nextButton && isVisible) {
            pageNum++;
            console.log('Navigating to next page...');
            
            // ** FIX: Wait for the content of the list to change, not the pagination button **
            // Get the text of the first item in the current list before clicking
            const firstItemSelector = '.w-dyn-item:first-child ._1rem-text';
            const firstItemTextBeforeClick = await page.$eval(firstItemSelector, el => el.textContent.trim()).catch(() => null);
            
            // Click the button to trigger the content load
            await nextButton.click();
            
            // Wait for the first item's text to be different, which confirms the new content is loaded
            await page.waitForFunction(
                (selector, oldText) => {
                    const firstItem = document.querySelector(selector);
                    // The condition is true if the first item exists and its text is different from the old text
                    return firstItem && firstItem.textContent.trim() !== oldText;
                },
                { timeout: 30000 },
                firstItemSelector,
                firstItemTextBeforeClick
            );

            await delay(1000); // Small delay for content to settle after load
        } else {
            console.log('No more pages to process.');
            break; // Exit the loop
        }
    }
}


/**
 * Scrapes and downloads short story PDFs.
 * @param {object} page - The Puppeteer page object.
 * @param {string} dateString - The current date string for folder naming.
 */
async function downloadShortStories(page, dateString) {
    console.log(`\n--- Processing Short Stories from ${SHORT_STORIES_URL} ---`);
    await page.goto(SHORT_STORIES_URL, { waitUntil: 'networkidle2', timeout: 60000 });

    // Wait for the story list to load
    const storyListSelector = '.col-list__5x-grid.w-dyn-items';
    await page.waitForSelector(storyListSelector, { timeout: 30000 });

    let pageNum = 1;
    while (true) {
        console.log(`Scraping short stories page ${pageNum}...`);
        
        const storyItems = await page.$$('.col-item.w-dyn-item');
        console.log(`Found ${storyItems.length} story items on this page.`);

        for (const item of storyItems) {
            try {
                // Get story title from the card title link
                const storyTitle = await item.$eval('.card-title.in-5x-grid', el => el.textContent.trim());
                
                // Get download URL from the card title link or download button
                const downloadUrl = await item.$eval('.card-title.in-5x-grid', el => el.href);
                
                // Get game category from the hidden filter field
                const gameCategory = await item.$eval('div[fs-cmsfilter-field="category"]', el => el.textContent.trim());

                if (!downloadUrl || !downloadUrl.includes('.pdf')) {
                    console.log(`   -> Skipping "${storyTitle}" - no PDF download link found.`);
                    continue;
                }

                // Skip if --only is specified and this game doesn't match
                if (ONLY_SYSTEM && gameCategory.toLowerCase() !== ONLY_SYSTEM.toLowerCase()) {
                    continue;
                }

                // Use the game category as the folder name
                const sanitizedGameName = sanitizeFilename(gameCategory);
                const outputDir = path.join(getOutputDir(sanitizedGameName, dateString), `Short Stories - ${dateString}`);

                const sanitizedStoryName = sanitizeFilename(storyTitle);
                const pdfPath = path.join(outputDir, `${sanitizedStoryName} - ${dateString}.pdf`);

                if (fileExistsInOutput(outputDir, `${sanitizedStoryName} - ${dateString}.pdf`, dateString)) {
                    console.log(`   -> Skipping "${storyTitle}" for "${gameCategory}" (already exists).`);
                    continue;
                }

                if (INSPECT_MODE) {
                    console.log(`   -> [inspect] Would download short story "${storyTitle}" for "${gameCategory}" -> ${pdfPath}`);
                    continue;
                }

                if (!fs.existsSync(outputDir)) {
                    fs.mkdirSync(outputDir, { recursive: true });
                    console.log(`Created directory for short stories: ${outputDir}`);
                }

                console.log(`   -> Downloading short story "${storyTitle}" for "${gameCategory}"...`);
                await downloadFile(downloadUrl, pdfPath);
                console.log(`   -> Saved: ${pdfPath}`);
            } catch (error) {
                // Skip items that don't have the expected structure
                console.log(`   -> Skipping story item due to parsing error: ${error.message}`);
            }
        }

        // Check for pagination - look for next page button
        const nextButtonSelector = '.w-pagination-next';
        const nextButton = await page.$(nextButtonSelector);
        
        const isVisible = await page.evaluate(selector => {
            const btn = document.querySelector(selector);
            return btn && window.getComputedStyle(btn).display !== 'none';
        }, nextButtonSelector);

        if (nextButton && isVisible) {
            pageNum++;
            console.log('Navigating to next short stories page...');
            
            // Get the text of the first item in the current list before clicking
            const firstItemSelector = '.col-item.w-dyn-item:first-child .card-title';
            const firstItemTextBeforeClick = await page.$eval(firstItemSelector, el => el.textContent.trim()).catch(() => null);
            
            // Click the button to trigger the content load
            await nextButton.click();
            
            // Wait for the first item's text to be different, which confirms the new content is loaded
            await page.waitForFunction(
                (selector, oldText) => {
                    const firstItem = document.querySelector(selector);
                    return firstItem && firstItem.textContent.trim() !== oldText;
                },
                { timeout: 30000 },
                firstItemSelector,
                firstItemTextBeforeClick
            );

            await delay(1000); // Small delay for content to settle after load
        } else {
            console.log('No more short story pages to process.');
            break; // Exit the loop
        }
    }
}


/**
 * The main function to run the scraper.
 */
(async () => {
    console.log('Launching browser...');
    const browser = await puppeteer.launch({ headless: 'new' });
    const page = await browser.newPage();

    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const dateString = `${year}-${month}-${day}`;
    
    await downloadCoreRulebooks(page, dateString);
    
    if (!NO_LORE) {
        await downloadShortStories(page, dateString);
    } else {
        console.log('\n--- Skipping Short Stories (--no-lore flag enabled) ---');
    }

    // Filter game systems if --only flag is provided
    const gameSystems = ONLY_SYSTEM 
        ? GAME_SYSTEMS.filter(g => g.name.toLowerCase() === ONLY_SYSTEM.toLowerCase())
        : GAME_SYSTEMS;
    
    if (ONLY_SYSTEM && gameSystems.length === 0) {
        console.error(`No GAME_SYSTEMS entry found matching "${ONLY_SYSTEM}".`);
        console.log('Available game systems:');
        GAME_SYSTEMS.forEach(g => console.log(`  - ${g.name}`));
        await browser.close();
        process.exit(1);
    }

    for (const gameSystem of gameSystems) {
        let armySelectionUrl;
        let idParam;
        let previewGameId;
        let previewUrlTemplate;

        if (gameSystem.isFtl) {
            // Warfleets FTL pipeline
            armySelectionUrl = `${SCRAPE_URL}/ftl/fleetSelection`;
            idParam = 'fleetId';
            if (USE_BETA) {
                // Beta endpoint uses a different preview path structure; guess a beta FTL path
                previewUrlTemplate = `${PREVIEW_URL}/armyInfo/{armyId}/ftl/preview`;
            } else {
                // Production preview template (unchanged)
                previewUrlTemplate = `${PREVIEW_URL}/gfftl/view/{armyId}/preview`;
            }
        } else {
            armySelectionUrl = `${SCRAPE_URL}/armyBookSelection?gameSystem=${gameSystem.id}`;
            idParam = 'armyId';
            previewGameId = gameSystem.id;
            if (USE_BETA) {
                // Beta wants /armyInfo/{armyId}/{gameId}/preview
                previewUrlTemplate = `${PREVIEW_URL}/armyInfo/{armyId}/${previewGameId}/preview`;
            } else {
                // Production preview template (unchanged)
                previewUrlTemplate = `${PREVIEW_URL}/armyInfo/army-books/view/{armyId}~${previewGameId}/preview`;
            }
        }

    const sanitizedGameName = sanitizeFilename(gameSystem.name);
    const outputDir = getOutputDir(sanitizedGameName, dateString);
        const armiesToDownload = [];

        console.log(`\n--- Processing Army Books for: ${gameSystem.name} ---`);
        
        try {
            await page.goto(armySelectionUrl, { waitUntil: 'networkidle2', timeout: 60000 });

            const cookieButtonSelector = '#onetrust-accept-btn-handler';
            try {
                await page.waitForSelector(cookieButtonSelector, { timeout: 5000 });
                console.log('Cookie banner found. Clicking "Accept"...');
                await page.click(cookieButtonSelector);
                await delay(1500);
            } catch (e) {
                console.log('Cookie banner not found or already accepted.');
            }

            const tileSelector = '.army-book-tile';
            await page.waitForSelector(tileSelector, { timeout: 30000 });
            
            const tileCount = await page.$$eval(tileSelector, tiles => tiles.length);
            console.log(`Found ${tileCount} army book tiles. Checking each for sub-factions...`);

            for (let i = 0; i < tileCount; i++) {
                await page.waitForSelector(tileSelector, { timeout: 30000 });
                
                const tileName = await page.evaluate((selector, index) => {
                    const tile = document.querySelectorAll(selector)[index];
                    return tile ? tile.querySelector('p').textContent.trim() : 'Unknown Tile';
                }, tileSelector, i);
                console.log(`Processing tile ${i + 1}/${tileCount}: "${tileName}"`);
                
                await page.evaluate((selector, index) => {
                    const tile = document.querySelectorAll(selector)[index];
                    if (tile) tile.click();
                }, tileSelector, i);

                const menuSelector = '.MuiMenu-list';
                
                try {
                    await page.waitForSelector(menuSelector, { timeout: 2000 });
                    const menuHandle = await page.$(menuSelector);

                    if (menuHandle) {
                        console.log('   -> Sub-faction menu found. Scraping menu items...');
                        const subFactions = await page.evaluate((selector, idParam) => {
                            const links = Array.from(document.querySelectorAll(`${selector} a`));
                            return links.map(link => {
                                const href = link.getAttribute('href');
                                if (!href) return null;
                                const idMatch = href.match(new RegExp(`${idParam}=([a-zA-Z0-9-_]+)`));
                                return { name: link.textContent.trim(), id: idMatch ? idMatch[1] : null };
                            }).filter(Boolean);
                        }, menuSelector, idParam);
                        
                        armiesToDownload.push(...subFactions);
                        console.log(`      -> Found ${subFactions.length} sub-factions.`);
                        await page.keyboard.press('Escape');
                        await delay(500);
                    }
                } catch (e) {
                    console.log('   -> No sub-faction menu. Page navigated, extracting info from URL.');
                    await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {});
                    const currentUrl = page.url();
                    const urlParams = new URL(currentUrl).searchParams;
                    const armyId = urlParams.get(idParam);
                    const armyName = urlParams.get('armyName') || urlParams.get('fleetName');

                    if (armyId && armyName) {
                        armiesToDownload.push({ name: armyName, id: armyId });
                        console.log(`      -> Found single army: ${armyName}`);
                    }
                    
                    console.log('   -> Navigating back to army selection page...');
                    await page.goBack({ waitUntil: 'networkidle2', timeout: 60000 });
                }
            }
            
            console.log(`\nDiscovery complete. Total army books to download for ${gameSystem.name}: ${armiesToDownload.length}`);
            if (armiesToDownload.length === 0) continue;
			
			const subArmyBooksPath = path.join(outputDir, `Army Books - ${dateString}`);
            if (!fs.existsSync(subArmyBooksPath)) {
                fs.mkdirSync(subArmyBooksPath, { recursive: true });
                console.log(`Created directory: ${subArmyBooksPath}`);
            }

            for (let i = 0; i < armiesToDownload.length; i++) {

                const army = armiesToDownload[i];
                const sanitizedArmyName = sanitizeFilename(army.name);
				
				
                if (fileExistsInOutput(subArmyBooksPath, `${sanitizedArmyName} - ${dateString}.pdf`, dateString)) {
                    console.log(`(${i + 1}/${armiesToDownload.length}) Skipping "${army.name}" (already exists).`);
                    continue;
                }

                const pdfPath = path.join(subArmyBooksPath, `${sanitizedArmyName} - ${dateString}.pdf`);

                if (INSPECT_MODE) {
                    console.log(`(${i + 1}/${armiesToDownload.length}) [inspect] Would generate PDF for "${army.name}" -> ${pdfPath}`);
                    continue;
                }

                console.log(`(${i + 1}/${armiesToDownload.length}) Navigating to preview for "${army.name}"...`);
                let previewUrl;
                if (gameSystem.isFtl) {
                    previewUrl = previewUrlTemplate.replace('{armyId}', army.id);
                } else {
                    previewUrl = previewUrlTemplate.replace('{armyId}', army.id);
                }
                if (USE_BETA) console.log(`[beta] initial preview URL -> ${previewUrl}`);

                // Build fallback candidates to try if the first preview URL returns 4xx/5xx
                const candidates = [previewUrl];
                // Candidate: remove an /armyInfo/ segment if present (some beta endpoints differ)
                if (previewUrl.includes('/armyInfo/')) {
                    candidates.push(previewUrl.replace('/armyInfo/', '/'));
                    candidates.push(previewUrl.replace('/armyInfo', ''));
                } else {
                    // Also try adding /armyInfo/ if not present
                    candidates.push(previewUrl.replace(PREVIEW_URL, `${PREVIEW_URL}/armyInfo`));
                }

                let successfulNav = false;
                let navResponse = null;
                for (const candidate of candidates) {
                    try {
                        if (USE_BETA) console.log(`[beta] trying preview candidate -> ${candidate}`);
                        navResponse = await page.goto(candidate, { waitUntil: 'networkidle0', timeout: 60000 });
                    } catch (navErr) {
                        console.error(`[beta] preview navigation error for ${candidate}:`, navErr.message || navErr);
                        navResponse = null;
                    }

                    const status = navResponse && typeof navResponse.status === 'function' ? navResponse.status() : (navResponse ? navResponse.status : null);
                    if (USE_BETA) console.log(`[beta] candidate status -> ${status} ; final URL -> ${page.url()}`);

                    if (status && status >= 200 && status < 400) {
                        successfulNav = true;
                        break;
                    }
                }

                if (!successfulNav) {
                    console.error(`Preview navigation failed for all candidates for "${army.name}". Skipping PDF generation.`);
                    continue; // skip PDF generation for this army
                }

                await delay(2000);

                // Safety: ensure navigation response was successful before generating a PDF
                const finalStatus = navResponse && typeof navResponse.status === 'function' ? navResponse.status() : (navResponse ? navResponse.status : null);
                const finalHeaders = navResponse && typeof navResponse.headers === 'function' ? navResponse.headers() : (navResponse ? (navResponse.headers || {}) : {});

                if (!finalStatus || finalStatus < 200 || finalStatus >= 400) {
                    console.error(`[beta] Preview page returned status ${finalStatus} for "${army.name}". Skipping PDF generation.`);
                    if (USE_BETA) console.error(`[beta] final URL: ${page.url()} ; headers: ${JSON.stringify(finalHeaders)}`);
                    continue;
                }

                console.log(`   -> Generating PDF for "${army.name}"...`);
                await page.pdf({
                    path: pdfPath,
                    format: 'A4',
                    printBackground: true,
                    margin: { top: '20px', right: '20px', bottom: '20px', left: '20px' }
                });

                console.log(`   -> Saved: ${pdfPath}`);
            }

        } catch (error) {
            console.error(`An error occurred while processing army books for ${gameSystem.name}:`, error);
            continue; 
        }
    }

    console.log('\nClosing browser...');
    await browser.close();
    console.log('Process finished.');
})();
