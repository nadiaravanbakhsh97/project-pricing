import { randomUUID } from 'node:crypto';
import { open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { referencePackages, referenceSeedDate } from '../reference-prices.js';

const day = 86400000;
const output = new URL('../reference-status.js', import.meta.url);
const prefix = 'globalThis.pricingReferenceStatus = ';
const number = '([0-9]+(?:[,٬ ][0-9]{3})*)';
const toman = number + ' (میلیون )?تومان';
const startPrice = 'از ' + toman;
const selectors = {
  'business-wordpress': 'سایت وردپرسی شرکتی ',
  'business-custom': 'سایت شرکتی اختصاصی ',
  'store-wordpress': 'فروشگاه وردپرسی ',
  'store-custom': 'فروشگاه اختصاصی '
};

function pageText(html) {
  return html
    .replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, entity) => {
      const code = entity[0].toLowerCase() === 'x' ? Number.parseInt(entity.slice(1), 16) : Number(entity);
      return code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&(nbsp|zwnj|lrm|rlm);/gi, ' ')
    .replace(/[۰-۹٠-٩]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(digit) % 10))
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\u200c\u200e\u200f\u2066-\u2069\s]+/g, ' ').trim();
}

function collect(text, pattern, map) {
  const values = [...text.matchAll(new RegExp(pattern, 'g'))].map(map);
  if (!values.length) return null;
  const [first] = values;
  return values.every((value) => value.amount === first.amount && value.max === first.max)
    && Number.isSafeInteger(first.amount) && first.amount > 0
    && (first.max === undefined || (Number.isSafeInteger(first.max) && first.max >= first.amount))
    ? first : null;
}

function amountValue(raw, million) {
  return Number(raw.replace(/[,٬ ]/g, '')) * (million ? 1e6 : 1);
}

function extract(text, id) {
  if (Object.hasOwn(selectors, id)) {
    return collect(text, selectors[id] + number + ' تا ' + toman + '(?= برای| ساختار| طراحی| مدیریت|$)',
      ([, low, high, million]) => ({ amount: amountValue(low, million), max: amountValue(high, million) }));
  }
  const patterns = {
    automation: 'خلاصه ی این خدمت شروع قیمت ' + startPrice + ' زمان اجرا',
    'chatbot-ready': 'شروع تا 500 گفت وگو در ماه ' + toman + ' / ماه',
    'chatbot-custom': 'چت بات سایت ' + startPrice + ' یک باره',
    agent: 'قیمت پایه از ' + toman + '(?=\\.| شروع می شود)',
    custom: 'ابزار داخلی Internal tool [^.]{0,180}\\. شروع از ' + toman + ' [0-9]+ تا [0-9]+ هفته'
  };
  return collect(text, patterns[id], ([, raw, million]) => ({ amount: amountValue(raw, million) }));
}

async function download(url, fetchPage) {
  const response = await fetchPage(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('Invalid public pricing page: ' + response.status);
  }
  return pageText(await response.text());
}

async function loadState(target) {
  const content = await readFile(target, 'utf8');
  if (!content.startsWith(prefix) || !content.trimEnd().endsWith(';')) throw new Error('Invalid reference status file');
  return JSON.parse(content.trimEnd().slice(prefix.length, -1));
}

export async function refreshReferences({ target = output, fetchPage = fetch, now = new Date(), force = false } = {}) {
  const lockPath = fileURLToPath(target) + '.lock';
  let lock;
  try {
    lock = await open(lockPath, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const age = await stat(lockPath).then((file) => Date.now() - file.mtimeMs, () => 0);
    if (age <= 10 * 60 * 1000) return null;
    await rm(lockPath, { force: true });
    lock = await open(lockPath, 'wx');
  }
  const temporary = fileURLToPath(target) + '.' + randomUUID() + '.tmp';
  try {
    const previous = await loadState(target);
    const today = now.toISOString().slice(0, 10);
    if (!force && previous?.nextDate && today < previous.nextDate) return previous;

    const sources = [...new Set(referencePackages.map(({ url }) => url))];
    const results = await Promise.allSettled(sources.map((url) => download(url, fetchPage)));
    const pages = new Map(sources.map((url, index) => [url, results[index].value]));
    const prices = {};
    let changed = 0;
    let failed = 0;
    for (const reference of referencePackages) {
      const { id, url } = reference;
      const last = previous?.prices[id] ?? {
        amount: reference.amount, max: reference.max, checked: referenceSeedDate
      };
      const page = pages.get(url);
      const price = page ? extract(page, id) : null;
      if (price) {
        if (price.amount !== last.amount || price.max !== last.max) changed++;
        prices[id] = { ...price, checked: today, status: 'ok' };
      } else {
        failed++;
        prices[id] = { ...last, status: 'failed' };
      }
    }
    const nextDate = new Date(now.getTime() + (failed ? 1 : 28) * day).toISOString().slice(0, 10);
    const state = { date: today, nextDate, checked: referencePackages.length, changed, failed, prices };
    await writeFile(temporary, prefix + JSON.stringify(state, null, 2) + ';\n', 'utf8');
    await rename(temporary, target);
    return state;
  } finally {
    await lock.close();
    await rm(temporary, { force: true });
    await rm(lockPath, { force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await refreshReferences({ force: process.argv.includes('--force') });
  if (result) process.exitCode = result.failed === result.checked ? 1 : 0;
}
