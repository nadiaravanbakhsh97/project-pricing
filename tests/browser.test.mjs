import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { refreshReferences } from '../scripts/refresh-references.mjs';

const chrome = process.env.PRICING_BROWSER || (process.platform === 'win32'
  ? join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe')
  : 'chromium');

async function checkBrowser(page) {
  const profile = await mkdtemp(join(tmpdir(), 'pricing-chromium-'));
  try {
    const { stdout } = await promisify(execFile)(chrome, [
      '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
      '--disable-gpu-sandbox', '--allow-file-access-from-files',
      '--user-data-dir=' + profile, '--virtual-time-budget=8000', '--dump-dom',
      page.href
    ], { timeout: 30000 });
    assert.match(stdout, /<pre id="result">PASS<\/pre>/, stdout.match(/<pre id="result">.*?<\/pre>/)?.[0]);
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

test('pricing acceptance scenarios in Chromium', () =>
  checkBrowser(new URL('./pricing.browser.html', import.meta.url)));

test('scheduled source results are reflected in Chromium after reopening', async () => {
  const project = await mkdtemp(join(tmpdir(), 'pricing-fixtures-'));
  try {
    await mkdir(join(project, 'tests'));
    for (const file of ['index.html', 'pricing.js', 'reference-prices.js', 'tests/pricing.browser.html']) {
      await copyFile(new URL('../' + file, import.meta.url), join(project, file));
    }
    const target = pathToFileURL(join(project, 'reference-status.js'));
    await writeFile(target, 'globalThis.pricingReferenceStatus = null;\n', 'utf8');
    const browserPage = pathToFileURL(join(project, 'tests/pricing.browser.html'));
    const iranTarah = (low) => [
      '<h3>سایت وردپرسی شرکتی</h3><p>۲۵ تا ۴۰ میلیون تومان</p><p>برای شرکت‌ها</p>',
      '<h3>سایت شرکتی اختصاصی</h3><p>۳۵ تا ۶۰ میلیون تومان</p><p>طراحی پنل</p>',
      '<h3>فروشگاه وردپرسی</h3><p>' + low + ' تا ۶۰ میلیون تومان</p><p>برای فروش آنلاین</p>',
      '<h3>فروشگاه اختصاصی</h3><p>۵۰ تا ۹۰ میلیون تومان</p><p>برای فروش آنلاین</p>'
    ].join('');
    const sources = new Map([
      ['https://irantarah.com/services/web-design/pricing/', iranTarah('۴۱')],
      ['https://yazyap.ir/services/automation', 'خلاصه‌ی این خدمت <dt>شروع قیمت</dt><dd>از ۱۵٬۰۰۰٬۰۰۰ تومان</dd><dt>زمان اجرا</dt>'],
      ['https://yazyap.ir/products/ai-assistant', '<h3>شروع</h3><p>تا ۵۰۰ گفت‌وگو در ماه</p><p>۸۹۰٬۰۰۰ تومان / ماه</p>'],
      ['https://dgsm.ir/automation/pricing/', '<h3>چت بات سایت</h3><b>از ۲۰ میلیون تومان</b><p>یک‌باره</p>'],
      ['https://arvinzax.ir/gheymat-ai-agent', '<p>قیمت پایه از ۲۲,۰۰۰,۰۰۰ تومان.</p>'],
      ['https://niasa.io/pricing/custom-software', 'ابزار داخلی Internal tool <p>یک فرایند مشخص.</p><b>شروع از ۹۰ میلیون تومان</b> ۳ تا ۶ هفته']
    ]);
    const fetchPage = async (url) => new Response(sources.get(url) || '', {
      status: sources.has(url) ? 200 : 503, headers: { 'Content-Type': 'text/html' }
    });
    const run = (date, force = false) => refreshReferences({ target, fetchPage, now: new Date(date), force });
    const checkNotice = async (notice) => {
      browserPage.searchParams.set('notice', notice);
      browserPage.searchParams.set('reference', '۴۱٬۰۰۰٬۰۰۰');
      await checkBrowser(browserPage);
    };
    const changed = await run('2026-12-29');
    assert.equal(changed.changed, 1);
    assert.equal(changed.failed, 0);
    assert.equal(changed.nextDate, '2027-01-26');
    await checkNotice('۱ قیمت تغییر کرد');
    assert.deepEqual(await run('2026-12-30'), changed);
    const unchanged = await run('2027-01-26');
    assert.equal(unchanged.changed, 0);
    await checkNotice('قیمت‌ها تغییر نکردند');
    sources.set('https://irantarah.com/services/web-design/pricing/', iranTarah('۴۲').replace('۶۰ میلیون تومان</p><p>برای فروش آنلاین', '۶۰ میلیون ریال</p><p>برای فروش آنلاین'));
    const partial = await run('2027-01-27', true);
    assert.equal(partial.failed, 1);
    assert.equal(partial.prices['store-wordpress'].amount, 41e6);
    assert.equal(partial.prices['store-wordpress'].checked, '2027-01-26');
    await checkNotice('بررسی ۱ بسته ناموفق بود');
    sources.clear();
    const failed = await run('2027-01-28');
    assert.equal(failed.failed, failed.checked);
    await checkNotice('بررسی همهٔ بسته‌ها ناموفق بود');
  } finally {
    await rm(project, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
