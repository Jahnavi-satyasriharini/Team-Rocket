/* BriefReady frontend.
   API contract (POST /api/analyze, body: { requirements: string }) returns:
   { title, summary,
     confirmed:[{text, source}], unclear:[{text, reason}], missing:[{text, why}],
     questions:[string], deliverables:[string] }
   Set USE_MOCK=false once Dheeraj's endpoint is live. If the call fails while
   USE_MOCK is true, demo data is shown so the UI can still be tested. */
const API_URL = '/api/analyze';
const USE_MOCK = true;

const $ = id => document.getElementById(id);
const views = ['input', 'loading', 'results'];
const show = name => views.forEach(v => $('view-' + v).hidden = v !== name);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const SAMPLE = `Hi team, we're a small bakery in Pune and want an online ordering website. Customers should be able to browse our cakes and order for pickup. We want it to look warm and friendly, similar to our Instagram page. Payments should be easy, maybe UPI. We'd also like some way to manage orders. Launch is before Diwali. Budget is flexible but not huge.`;

const MOCK = {
  title: 'Bakery online ordering website',
  summary: 'A pickup-only ordering site for a Pune bakery. Core flow is clear; payments, order management and budget need answers before work starts.',
  confirmed: [
    {text: 'Customers can browse the cake catalogue', source: '"browse our cakes"'},
    {text: 'Customers can place orders for pickup', source: '"order for pickup"'},
    {text: 'Launch before Diwali', source: '"Launch is before Diwali"'}
  ],
  unclear: [
    {text: 'Warm, friendly look matching Instagram', reason: 'No brand colours, logo or reference posts given'},
    {text: 'UPI payments', reason: '"Maybe UPI". Is it required, and are cards or cash on pickup allowed?'},
    {text: 'Order management for staff', reason: 'Unknown whether this means a dashboard, email alerts or WhatsApp'},
    {text: 'Budget', reason: '"Flexible but not huge" has no number'}
  ],
  missing: [
    {text: 'Exact launch date', why: 'Diwali date alone does not set a delivery deadline'},
    {text: 'Pickup slots and cut-off times', why: 'Needed for the ordering flow'},
    {text: 'Cake customisation (messages, sizes, flavours)', why: 'Never mentioned, but common for bakeries'},
    {text: 'Who supplies photos and product content', why: 'Not stated'}
  ],
  questions: [
    'Is UPI the only payment method, or should cards and cash on pickup also work?',
    'Who will manage incoming orders, and how should they be notified?',
    'What is the maximum budget, and what is the exact launch date?',
    'Can you share your Instagram handle and logo for the visual style?',
    'Do customers choose pickup time slots?'
  ],
  deliverables: [
    'Product catalogue page', 'Cart and checkout flow', 'Payment integration',
    'Staff order dashboard', 'Mobile-responsive design', 'Deployed live website'
  ]
};

let current = null;

$('brief').addEventListener('input', e => $('count').textContent = e.target.value.length + ' characters');
$('sample').onclick = () => { $('brief').value = SAMPLE; $('brief').dispatchEvent(new Event('input')); };
$('analyze').onclick = analyze;
$('again').onclick = reset;
$('brand').onclick = e => { e.preventDefault(); reset(); };
$('copy').onclick = copyBrief;

function reset() { $('error').hidden = true; show('input'); window.scrollTo(0, 0); }

async function analyze() {
  const text = $('brief').value.trim();
  if (text.length < 20) return showError('Add a bit more detail. Paste at least a couple of sentences.');
  $('error').hidden = true;
  show('loading');
  const steps = ['Extracting requirements…', 'Classifying each one…', 'Drafting questions and checklist…'];
  let i = 0; $('loading-step').textContent = steps[0];
  const timer = setInterval(() => $('loading-step').textContent = steps[++i % steps.length], 1600);
  try {
    current = await fetchAnalysis(text);
    render(current);
    show('results'); window.scrollTo(0, 0);
  } catch (err) {
    show('input');
    showError('Could not analyze the brief. ' + (err.message || 'Please try again.'));
  } finally { clearInterval(timer); }
}

async function fetchAnalysis(text) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({requirements: text})
    });
    if (!res.ok) throw new Error('Server returned ' + res.status);
    return normalize(await res.json());
  } catch (e) {
    if (!USE_MOCK) throw e;
    await new Promise(r => setTimeout(r, 2200));
    return MOCK;
  }
}

const normalize = d => ({
  title: d.title || 'Project brief', summary: d.summary || '',
  confirmed: d.confirmed || [], unclear: d.unclear || [], missing: d.missing || [],
  questions: d.questions || [], deliverables: d.deliverables || []
});

function showError(msg) { const e = $('error'); e.textContent = msg; e.hidden = false; }

const COLS = [
  {key: 'confirmed', cls: 'ok', label: 'Confirmed', cls2: 's-ok', note: it => it.source && `<i>Said:</i> ${esc(it.source)}`},
  {key: 'unclear', cls: 'warn', label: 'Unclear', cls2: 's-warn', note: it => it.reason && `<i>Why:</i> ${esc(it.reason)}`},
  {key: 'missing', cls: 'bad', label: 'Missing', cls2: 's-bad', note: it => it.why && `<i>Why it matters:</i> ${esc(it.why)}`}
];

function render(d) {
  $('r-title').textContent = d.title;
  $('r-summary').textContent = d.summary;
  const total = COLS.reduce((n, c) => n + d[c.key].length, 0) || 1;

  $('meter').innerHTML = COLS.map(c => `<span class="${c.cls2}" style="flex-grow:${d[c.key].length}"></span>`).join('');
  $('legend').innerHTML = COLS.map(c =>
    `<span><span class="dot ${c.cls2}"></span><b>${d[c.key].length}</b> ${c.label}</span>`).join('') +
    `<span>${total === 1 && !d.confirmed.length && !d.unclear.length && !d.missing.length ? 0 : total} requirements in total</span>`;

  $('columns').innerHTML = COLS.map(c => `
    <section class="col ${c.cls}" data-key="${c.key}" aria-label="${c.label} requirements">
      <div class="col-head">${c.label}<small>${d[c.key].length}</small></div>
      <div class="col-body">${d[c.key].length ? d[c.key].map(it =>
        `<article class="req"><p>${esc(it.text)}</p>${c.note(it) ? `<div class="note">${c.note(it)}</div>` : ''}</article>`
      ).join('') : '<p class="empty">Nothing here.</p>'}</div>
    </section>`).join('');

  const tabs = [{k: 'all', l: 'All'}, ...COLS.map(c => ({k: c.key, l: c.label}))];
  $('filters').innerHTML = tabs.map((t, i) =>
    `<button class="chip" role="tab" data-k="${t.k}" aria-selected="${i === 0}">${t.l}</button>`).join('');
  $('filters').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    $('filters').querySelectorAll('.chip').forEach(x => x.setAttribute('aria-selected', x === b));
    document.querySelectorAll('.col').forEach(c => c.hidden = b.dataset.k !== 'all' && c.dataset.key !== b.dataset.k);
    $('columns').classList.toggle('single', b.dataset.k !== 'all');
  };
  $('columns').classList.remove('single');

  $('questions').innerHTML = d.questions.map(q => `<li>${esc(q)}</li>`).join('') || '<li class="empty">No questions needed.</li>';
  $('deliverables').innerHTML = d.deliverables.map((x, i) =>
    `<li><label><input type="checkbox" data-i="${i}"><span>${esc(x)}</span></label></li>`).join('');
  $('deliverables').onchange = updateProgress;
  updateProgress();
}

function updateProgress() {
  const all = document.querySelectorAll('#deliverables input');
  const done = [...all].filter(i => i.checked).length;
  $('progress').textContent = all.length ? `${done} of ${all.length} done` : '';
}

function copyBrief() {
  if (!current) return;
  const list = (t, a, f) => `${t}\n` + (a.length ? a.map(x => '- ' + f(x)).join('\n') : '- None') + '\n';
  const out = `${current.title}\n${current.summary}\n\n` +
    list('CONFIRMED', current.confirmed, x => x.text) + '\n' +
    list('UNCLEAR', current.unclear, x => `${x.text} (${x.reason || ''})`) + '\n' +
    list('MISSING', current.missing, x => `${x.text} (${x.why || ''})`) + '\n' +
    list('QUESTIONS FOR CLIENT', current.questions, x => x) + '\n' +
    list('DELIVERABLES', current.deliverables, x => '[ ] ' + x);
  (navigator.clipboard ? navigator.clipboard.writeText(out) : Promise.reject())
    .then(() => toast('Brief copied'), () => toast('Copy failed. Select the text manually.'));
}

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 1800);
}
