// Runs the in-app self-test suite (index.html?selftest=1) in headless
// Chromium and exits non-zero if any assertion fails. Used by CI
// (.github/workflows/selftest.yml) so the 70+ assertions actually gate
// every push instead of only running when someone opens the page by hand.
//
// Requires playwright:  npm i -D playwright && npx playwright install chromium
const path = require('path');
const { pathToFileURL } = require('url');

(async () => {
    let chromium;
    try {
        ({ chromium } = require('playwright'));
    } catch (e) {
        console.error('playwright is not installed.');
        console.error('Run: npm i -D playwright && npx playwright install --with-deps chromium');
        process.exit(2);
    }

    const url = pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '?selftest=1';
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.on('pageerror', (e) => console.error('page error:', e.message));
        await page.goto(url);
        // The suite is sync + one async crypto pass; the gate sets
        // window.__selfTests when both finish (well under 30s).
        await page.waitForFunction(() => window.__selfTests, null, { timeout: 30000 });
        const res = await page.evaluate(() => window.__selfTests);

        if (res.failures.length) {
            console.error('SELFTEST FAILURES:');
            for (const f of res.failures) console.error('  - ' + f);
        }
        console.log(`selftest: ${res.passed} passed, ${res.failed} failed`);
        process.exitCode = res.failed ? 1 : 0;
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
