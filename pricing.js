'use strict';

const byId = (id) => document.getElementById(id);
const form = byId('project');
const fields = form.elements;
const fmt = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const money = (value) => fmt.format(value) + ' تومان';
const rateKey = 'pricing.confirmedRate';
const services = {
  website: {
    label: 'طراحی سایت',
    scope: (field) => field.name !== 'websiteHours'
      && (['payment', 'shipping'].includes(field.name) ? fields.websiteType.value === 'store' : true),
    suggest: () => {
      const pages = readNumber('pages', 1, 1000, { required: true });
      const store = fields.websiteType.value === 'store';
      byId('storeFields').hidden = !store;
      if (pages === null) return null;
      const contentHours = { ready: 0, partial: 1, missing: 2 }[fields.content.value];
      return 20 + pages * (2 + contentHours) + (fields.websiteMethod.value === 'custom' ? 18 : 0)
        + (store ? 12 + 5 * Number(fields.payment.checked) + 4 * Number(fields.shipping.checked) : 0);
    },
    details: () => [
      selectText('websiteType'), selectText('websiteMethod'),
      'تعداد صفحات ' + (fields.pages.value.trim() || 'نامشخص'),
      'محتوا: ' + selectText('content'),
      ...(fields.websiteType.value === 'store' ? [
        fields.payment.checked ? 'درگاه پرداخت' : '',
        fields.shipping.checked ? 'تنظیم ارسال' : ''
      ].filter(Boolean) : [])
    ]
  },
  agent: { label: 'ایجنت هوش مصنوعی' },
  custom: { label: 'محصول سفارشی' },
  automation: {
    label: 'اتوماسیون',
    suggest: () => {
      const workflows = readNumber('workflows', 1, 1000, { required: true });
      const connections = readNumber('automationConnections', 0, 1000, { required: true });
      if (workflows === null || connections === null) return null;
      return 6 + workflows * 8 + connections * 5 + (fields.errorHandling.checked ? 4 * workflows : 0);
    },
    details: () => [
      'گردش کار: ' + (fields.workflows.value.trim() || 'نامشخص'),
      'اتصال: ' + (fields.automationConnections.value.trim() || 'نامشخص'),
      fields.systems.value.trim(),
      fields.errorHandling.checked ? 'پایش و رسیدگی به خطا' : 'بدون پایش خطا'
    ].filter(Boolean)
  },
  chatbot: {
    label: 'چت‌بات',
    scope: (field) => field.name !== 'chatbotHours' && !field.closest('[hidden]'),
    suggest: () => {
      const ready = fields.chatbotMethod.value === 'ready';
      setBotMode(ready);
      const channelHours = { website: 0, messenger: 4, both: 7 }[fields.channel.value];
      if (ready) {
        const prepHours = { ready: 0, organize: 4, prepare: 8 }[fields.prep.value];
        return 6 + channelHours + prepHours + (fields.plan.value === 'advanced' ? 3 : 0);
      }
      const connections = readNumber('botConnections', 0, 1000, { required: true });
      if (connections === null) return null;
      const knowledgeHours = { faq: 0, docs: 6, live: 12 }[fields.knowledge.value];
      return 22 + channelHours + knowledgeHours + connections * 5 + (fields.handoff.checked ? 5 : 0);
    },
    details: () => [
      selectText('chatbotMethod'), selectText('channel'),
      ...(fields.chatbotMethod.value === 'ready'
        ? [selectText('prep'), 'اشتراک: ' + selectText('plan')]
        : [selectText('knowledge'), 'اتصال: ' + (fields.botConnections.value.trim() || 'نامشخص'),
          fields.handoff.checked ? 'ارجاع به اپراتور' : 'بدون ارجاع به اپراتور'])
    ]
  }
};
const confirmedHours = new Set();
const editedHours = new Set();
let confirmedRate = null;
let current;
let copyVersion = 0;

function parseNumber(raw, decimal) {
  const digits = '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩';
  const normalized = raw.trim().replace(/[۰-۹٠-٩]/g, (digit) => digits.indexOf(digit) % 10).replace('٫', '.');
  const pattern = decimal
    ? /^(?:\d+|\d{1,3}(?:[٬, ]\d{3})+)(?:\.\d{1,2})?$/
    : /^(?:\d+|\d{1,3}(?:[٬, ]\d{3})+)$/;
  return pattern.test(normalized) ? Number(normalized.replace(/[٬, ]/g, '')) : null;
}

function readNumber(name, min, max, { required = false, decimal = false } = {}) {
  const field = fields[name];
  const value = parseNumber(field.value, decimal);
  const valid = value !== null && value >= min && value <= max;
  field.setAttribute('aria-invalid', String(!valid && (required || Boolean(field.value.trim()))));
  return valid ? value : null;
}

function restoreRate() {
  try {
    const saved = Number(localStorage.getItem(rateKey));
    if (Number.isSafeInteger(saved) && saved > 0 && saved <= 1e9) {
      confirmedRate = saved;
      fields.rate.value = fmt.format(saved);
    }
  } catch {
    // The form also works when browser storage is unavailable.
  }
}

function addRow(label, value) {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const detail = document.createElement('dd');
  term.textContent = label;
  detail.textContent = value;
  row.append(term, detail);
  byId('breakdown').append(row);
}

function activeServices() {
  return [...fields.service].filter((field) => field.checked).map((field) => field.value);
}

function setBotMode(ready) {
  for (const [id, active] of [['readyBot', ready], ['customBot', !ready]]) {
    const group = byId(id);
    group.hidden = !active;
    for (const field of group.querySelectorAll('input, select')) {
      field.disabled = !active;
      if (!active) field.removeAttribute('aria-invalid');
    }
  }
}

function readCosts(pending) {
  const upfront = readNumber('upfront', 0, 1e12);
  const surcharge = readNumber('surcharge', 0, 1e12);
  const reason = fields.surchargeReason.value.trim();
  const budget = readNumber('budget', 1, 1e12);
  const depositRate = readNumber('deposit', 0, 100, { decimal: true });
  const monthlyStatus = fields.monthlyStatus.value;
  const monthlyKnown = monthlyStatus === 'known';
  byId('monthlyField').hidden = !monthlyKnown;
  fields.monthly.disabled = !monthlyKnown;
  const monthly = monthlyKnown ? readNumber('monthly', 0, 1e12, { required: true }) : null;
  const executionComplete = ![fields.upfront, fields.surcharge].some((field) => field.getAttribute('aria-invalid') === 'true')
    && (!surcharge || Boolean(reason)) && (!reason || surcharge !== null);
  if (!executionComplete) pending.push('مبلغ و دلیل هزینه‌های اجرا');
  if (monthlyKnown && monthly === null) pending.push('مبلغ ماهانه');
  if (fields.budget.getAttribute('aria-invalid') === 'true') pending.push('سقف بودجهٔ معتبر');
  if (fields.deposit.getAttribute('aria-invalid') === 'true') pending.push('درصد پیش‌پرداخت معتبر');
  const monthlyText = monthlyStatus === 'none' ? ''
    : monthly === null ? 'نامعلوم' : money(monthly);
  return { upfront, extra: reason ? surcharge : null, reason, budget, depositRate, monthlyText, executionComplete };
}

function render() {
  const selected = activeServices();
  byId('serviceScopes').hidden = !selected.length;
  const rate = readNumber('rate', 1, 1e9, { required: true });
  const rateReady = rate !== null && rate === confirmedRate;
  byId('confirmRate').disabled = rate === null || rateReady;
  byId('confirmRate').textContent = rateReady ? 'نرخ تأیید شد' : 'تأیید نرخ اجرا';
  const pending = [];
  const entries = [];
  byId('breakdown').replaceChildren();
  addRow(rateReady ? 'نرخ اجرا' : 'نرخ تأییدنشده', rate === null ? 'نامعتبر یا وارد نشده' : money(rate) + ' در ساعت');

  for (const [id, service] of Object.entries(services)) {
    const active = selected.includes(id);
    const group = form.querySelector('[data-service="' + id + '"]');
    group.hidden = !active;
    group.disabled = !active;
    if (!active) continue;
    const name = id + 'Hours';
    const suggested = service.suggest?.() ?? null;
    if (service.suggest && !editedHours.has(id)) fields[name].value = suggested === null ? '' : fmt.format(suggested);
    byId('suggest-' + id).textContent = suggested === null
      ? (service.suggest ? 'برای پیشنهاد ساعت، دامنه را کامل کنید.' : 'ساعت را بر اساس شرح همین خدمت وارد کنید.')
      : 'ساعت اولیهٔ پیشنهادی ' + fmt.format(suggested);
    const hours = readNumber(name, 0.01, 100000, { decimal: true });
    const scope = service.suggest ? suggested !== null : Boolean(fields[id + 'Description'].value.trim());
    const ready = hours !== null && scope && confirmedHours.has(id);
    const confirm = byId('confirm-' + id);
    confirm.disabled = hours === null || !scope || ready;
    confirm.textContent = ready ? 'ساعت تأیید شد' : 'تأیید ساعت';
    if (!scope) pending.push('دامنهٔ ' + service.label);
    if (hours === null) pending.push('ساعت ' + service.label);
    else if (!ready) pending.push('تأیید ساعت ' + service.label);
    const price = rate === null || hours === null ? null : Math.round(hours * rate);
    addRow(service.label, hours === null ? 'ساعت نامشخص' : fmt.format(hours) + ' ساعت' + (price === null ? '' : ' · ' + money(price)));
    entries.push({ id, hours, price, scope });
  }

  const costs = readCosts(pending);
  const fixed = (costs.upfront ?? 0) + (costs.extra ?? 0);
  const labor = entries.reduce((sum, entry) => sum + (entry.price ?? 0), 0);
  const complete = costs.executionComplete && entries.length > 0 && rate !== null
    && entries.every(({ hours, scope }) => hours !== null && scope);
  const visible = entries.some(({ price }) => price !== null) || fixed > 0;
  const price = labor + fixed;
  const low = Math.round(labor * 0.9) + fixed;
  const high = Math.round(labor * 1.1) + fixed;
  const deposit = complete && costs.depositRate !== null ? Math.round(price * costs.depositRate / 100) : null;
  if (costs.upfront !== null) addRow('هزینهٔ یک‌باره', money(costs.upfront));
  if (costs.extra !== null) addRow('فوریت یا ابهام · ' + costs.reason, money(costs.extra));
  if (costs.monthlyText) addRow('هزینهٔ ماهانه', costs.monthlyText);
  if (deposit !== null) addRow('پیش‌پرداخت', money(deposit));
  const difference = price - costs.budget;
  byId('budgetStatus').hidden = !complete || costs.budget === null;
  byId('budgetStatus').textContent = difference === 0 ? 'مبلغ اجرا برابر سقف بودجه است.'
    : money(Math.abs(difference)) + (difference > 0 ? ' بالاتر از سقف بودجه' : ' پایین‌تر از سقف بودجه');
  byId('estimate').textContent = complete ? 'مبلغ پیشنهادی اجرا' : 'مبلغ بخش‌های قابل محاسبه';
  byId('price').textContent = visible ? fmt.format(price) : '—';
  byId('range').hidden = !complete;
  byId('low').textContent = fmt.format(low);
  byId('high').textContent = fmt.format(high);
  byId('marker').style.right = '50%';
  byId('error').hidden = complete;
  byId('error').textContent = selected.length ? 'برآورد اجرا ناقص است.' : 'دست‌کم یک خدمت را انتخاب کنید.';
  if (!rateReady) pending.push('تأیید نرخ اجرا');
  if (!fields.title.value.trim()) pending.push('نام پروژه');
  if (!fields.description.value.trim()) pending.push('شرح کوتاه پروژه');
  byId('explanation').textContent = [
    rateReady ? '' : 'برآورد نمونه',
    pending.length ? 'موارد باز — ' + pending.join('، ') : '',
    complete ? 'بازه با تغییر ۱۰٪ در بهای ساعت کار محاسبه شده است.' : ''
  ].filter(Boolean).join(' · ');
  byId('copyQuote').disabled = !complete || pending.length > 0;
  current = { entries, price, visible, pending, costs, deposit };
  renderReferences(selected);
}

function dateLabel(date) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));
}

function renderReferences(selected) {
  const categories = selected.map((id) => {
    if (id === 'website') return [id, fields.websiteType.value, fields.websiteMethod.value].join(':');
    if (id === 'chatbot') return id + ':' + fields.chatbotMethod.value;
    return id;
  });
  const matches = referencePackages.filter((reference) => categories.includes(reference.category));
  byId('references').hidden = !matches.length;
  const list = byId('referenceList');
  list.replaceChildren();
  const status = globalThis.pricingReferenceStatus;
  for (const reference of matches) {
    const card = document.createElement('article');
    const title = document.createElement('h3');
    const amount = document.createElement('p');
    const scope = document.createElement('p');
    const detail = document.createElement('p');
    const link = document.createElement('a');
    title.textContent = reference.title + ' · ' + reference.provider;
    const last = status?.prices[reference.id] ?? reference;
    amount.textContent = reference.kind === 'range'
      ? fmt.format(last.amount) + ' تا ' + money(last.max) + ' · یک‌باره'
      : (reference.kind === 'starting' ? 'از ' : '') + money(last.amount)
        + (reference.kind === 'monthly' ? ' در ماه' : ' · یک‌باره');
    scope.textContent = reference.scope;
    scope.className = 'note';
    detail.textContent = 'آخرین بررسی موفق ' + dateLabel(last.checked ?? referenceSeedDate)
      + (last.status === 'failed' ? ' · آخرین تلاش ناموفق بود' : last.status === 'ok' ? ' · آخرین تلاش موفق بود' : '');
    detail.className = 'note';
    link.href = reference.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'منبع قیمت';
    card.append(title, amount, scope, detail, link);
    list.append(card);
  }
}

function showReferenceStatus() {
  const status = globalThis.pricingReferenceStatus;
  const next = byId('referenceNext');
  if (!status) {
    next.textContent = 'موعد بررسی بعدی پس از اولین اجرای بررسی خودکار نمایش داده می‌شود.';
    return;
  }
  next.textContent = 'موعد بررسی بعدی ' + dateLabel(status.nextDate);
  const count = fmt.format(status.changed) + ' قیمت تغییر کرد.';
  let outcome;
  if (status.failed === status.checked) {
    outcome = 'بررسی همهٔ بسته‌ها ناموفق بود. آخرین قیمت‌های معتبر نمایش داده می‌شوند.';
  } else if (status.failed) {
    outcome = 'بررسی ' + fmt.format(status.failed) + ' بسته ناموفق بود. ' + count;
  } else {
    outcome = status.changed ? count : 'بررسی انجام شد و قیمت‌ها تغییر نکردند.';
  }
  const notice = byId('referenceNotice');
  notice.textContent = 'بررسی قیمت‌های مرجع در ' + dateLabel(status.date) + ' · '
    + fmt.format(status.checked) + ' بسته بررسی شد. ' + outcome;
  notice.hidden = false;
}

function selectText(name) {
  return fields[name].selectedOptions[0].textContent;
}

function serviceText({ id, hours }, forChat) {
  const service = services[id];
  const scope = service.details?.() ?? [fields[id + 'Description'].value.trim() || 'شرح نامشخص'];
  return [service.label, ...scope, ...(forChat ? [hours === null ? 'ساعت نامشخص' : fmt.format(hours) + ' ساعت'] : [])].join(' · ');
}

function createText(forChat) {
  const name = fields.title.value.trim();
  const description = fields.description.value.trim();
  const lines = current.entries.map((entry) => '– ' + serviceText(entry, forChat));
  if (forChat) return [
    'برآورد این پروژه را به تومان بررسی کن، ابهام‌ها را مشخص کن و پیشنهاد اجرای کامل یا فاز اول بده.',
    'پروژه — ' + (name || 'نامشخص'),
    'شرح — ' + (description || 'نامشخص'),
    ...lines,
    'نرخ ساعتی واردشده — ' + (fields.rate.value.trim() || 'نامشخص'),
    'هزینهٔ یک‌باره — ' + (fields.upfront.value.trim() || 'وارد نشده'),
    'فوریت یا ابهام — ' + [fields.surcharge.value.trim(), fields.surchargeReason.value.trim()].filter(Boolean).join(' · '),
    'هزینهٔ ماهانه — ' + (current.costs.monthlyText || 'بدون هزینهٔ ماهانه'),
    'سقف بودجه — ' + (fields.budget.value.trim() || 'نامشخص'),
    'پیش‌پرداخت — ' + (fields.deposit.value.trim() || 'وارد نشده'),
    'مبلغ بخش‌های قابل محاسبه — ' + (current.visible ? money(current.price) : 'نامشخص'),
    'موارد باز — ' + (current.pending.join('، ') || 'موردی ثبت نشده')
  ].join('\n');

  return [
    'پیشنهاد اجرای «' + name + '»',
    description,
    ...lines,
    'مبلغ پیشنهادی اجرا — ' + money(current.price),
    ...(current.costs.monthlyText ? ['هزینهٔ ماهانه — ' + current.costs.monthlyText] : []),
    ...(current.deposit !== null ? ['پیش‌پرداخت — ' + money(current.deposit)] : [])
  ].join('\n');
}

async function copy(forChat) {
  if (!forChat && byId('copyQuote').disabled) return;
  const version = ++copyVersion;
  const content = createText(forChat);
  const fallback = byId('clipboardFallback');
  fallback.hidden = true;
  byId('chatLink').hidden = !forChat;
  try {
    await navigator.clipboard.writeText(content);
    if (version === copyVersion) byId('copyStatus').textContent = 'متن کپی شد.';
  } catch {
    if (version !== copyVersion) return;
    fallback.value = content;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    byId('copyStatus').textContent = 'متن را از کادر زیر کپی کنید.';
  }
}

function clearCopy() {
  copyVersion++;
  byId('copyStatus').textContent = '';
  byId('clipboardFallback').hidden = true;
  byId('chatLink').hidden = true;
}

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', ({ target }) => {
  if (target === fields.rate) confirmedRate = null;
  const id = target.closest('[data-service]')?.dataset.service;
  if (id && target.name !== id + 'Hours' && (services[id].scope?.(target) ?? true)) confirmedHours.delete(id);
  if (id && target.name === id + 'Hours') {
    editedHours.add(id);
    confirmedHours.delete(id);
  }
  clearCopy();
  render();
});
for (const id of Object.keys(services)) {
  byId('confirm-' + id).addEventListener('click', () => {
    confirmedHours.add(id);
    clearCopy();
    render();
  });
}
byId('confirmRate').addEventListener('click', () => {
  confirmedRate = readNumber('rate', 1, 1e9);
  if (confirmedRate !== null) {
    try { localStorage.setItem(rateKey, String(confirmedRate)); }
    catch { byId('copyStatus').textContent = 'نرخ برای این جلسه تأیید شد. ذخیرهٔ مرورگر در دسترس نیست.'; }
  }
  render();
});
byId('copyQuote').addEventListener('click', () => copy(false));
byId('copyPrompt').addEventListener('click', () => copy(true));
byId('sample').addEventListener('click', () => {
  form.reset();
  confirmedRate = null;
  editedHours.clear();
  confirmedHours.clear();
  restoreRate();
  fields.title.value = 'فروشگاه نمونه';
  fields.description.value = 'طراحی فروشگاه، ورود محتوای اولیه و راه‌اندازی درگاه پرداخت.';
  fields.websiteType.value = 'store';
  fields.payment.checked = true;
  clearCopy();
  render();
});
restoreRate();
showReferenceStatus();
render();
