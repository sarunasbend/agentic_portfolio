const CHAT_STARTERS = [
  'Help me build a monthly budget',
  'How big should my emergency fund be?',
  'How do I set a savings goal I can stick to?',
  'Should I pay off debt or save first?',
];

// Sample data: the backend has no endpoint for scheduled payments yet.
const UPCOMING_PAYMENTS = [
  { name: 'Rent', date: '2027-01-01', amount: 1100 },
  { name: 'Phone bill', date: '2027-01-05', amount: 35 },
  { name: 'Internet', date: '2027-01-12', amount: 48 },
];
const REGULAR_PAYMENTS = [
  { name: 'City Apartments (Rent)', day: 1, amount: 1100 },
  { name: 'MobileOne', day: 5, amount: 35 },
  { name: 'FibreNet Broadband', day: 12, amount: 48 },
  { name: 'GridPower Energy', day: 15, amount: 112.8 },
];

/* ---------- Backend ---------- */

// Calls the backend and returns its result. Throws if the request fails.
async function callBackend(path, body = {}, method = 'POST') {
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).result;
}

// Same, but logs a failure and returns the fallback, so one broken panel doesn't take the rest down.
async function loadFrom(path, body, fallback) {
  try {
    return (await callBackend(path, body)) || fallback;
  } catch (error) {
    console.error(`Could not load ${path}:`, error);
    return fallback;
  }
}

const fetchAccountHistory = range => loadFrom('/api/account-history', { period: range }, []);

// Investments arrive keyed by the moment of purchase, which the charts need.
async function fetchHoldings() {
  const result = await loadFrom('/data/fetch', {}, {});
  return Object.entries(result).map(([timestamp, lot]) => ({ timestamp, ...lot }));
}

// Sends a message to the coach and returns its reply. Throws if there is no reply.
async function sendChatMessage(text, sessionId) {
  const result = await callBackend('/api/chat', { message: text, session_id: sessionId });
  if (!result) throw new Error('The coach returned an empty reply');
  return result;
}

/* ---------- State ---------- */

const state = {
  view: 'home',
  user: { name: '', role: '' },
  current: null,            // { balance }
  currentTransactions: [],  // newest first
  savings: null,            // { balance, interest_rate, total_deposited }
  savingsTransactions: [],  // newest first
  holdings: [],             // one per purchase: { timestamp, ticker, name, volume, price_of_purchase, current_price? }
  history: [],              // portfolio value: [{ date, value }]
  portfolioValue: null,     // latest portfolio value, whatever range is on screen
  isLoaded: { accounts: false, holdings: false, history: false },
  range: '1Y',
  filters: { recent: 'all', current: 'all', savings: 'all', holdings: 'value' },
  chats: [],                // [{ id, title, messages: [{ role, text }], isWaiting, hasFailed }]
  activeChatId: null,
};

// One request at a time: the backend shares a single database cursor between requests.
// Prices come last because they are fetched live and can take several seconds.
async function loadDashboardData() {
  state.user = await loadFrom('/data/user', {}, state.user);
  renderUser();

  const current = await loadFrom('/api/account/current', {}, {});
  state.current = current.account || null;
  state.currentTransactions = current.transactions || [];
  const savings = await loadFrom('/api/account/savings', {}, {});
  state.savings = savings.account || null;
  state.savingsTransactions = savings.transactions || [];
  state.isLoaded.accounts = true;
  renderAll();

  state.holdings = await fetchHoldings();
  state.isLoaded.holdings = true;
  setPreviousSessions(await loadFrom('/api/sessions', {}, []));
  renderAll();

  await loadHistory();
}

async function loadHistory() {
  const range = state.range;
  byId('accountChart').classList.add('refreshing');
  const history = await fetchAccountHistory(range);
  if (state.range !== range) return; // another range was picked meanwhile
  state.history = history;
  state.isLoaded.history = true;
  if (history.length) state.portfolioValue = history[history.length - 1].value;
  byId('accountChart').classList.remove('refreshing');
  renderAll();
}

/* ---------- Figures worked out from the data ---------- */

const isMoneyIn = tx => tx.type === 'incoming' || tx.type === 'deposit';
const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);

function addDays(isoDate, days) {
  const date = new Date(isoDate + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function todayIso() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

// Walks back from today's balance through the transactions, giving one point per day
// from the day before the first transaction.
function getDailyBalances(balance, transactions) {
  if (transactions.length === 0) return [];
  const dates = transactions.map(tx => tx.date).sort();
  const start = addDays(dates[0], -1);
  const newest = dates[dates.length - 1];
  const end = todayIso() > newest ? todayIso() : newest;

  const points = [];
  let value = balance;
  for (let date = end; date >= start; date = addDays(date, -1)) {
    const moved = transactions.filter(tx => tx.date === date);
    points.push({ date, value: Math.round(value * 100) / 100, moved });
    value -= sum(moved, tx => isMoneyIn(tx) ? tx.amount : -tx.amount);
  }
  return points.reverse();
}

// The latest month with current account payments, added up from the payments themselves
// so that every figure agrees with the transactions on screen.
function getMonth() {
  const newest = state.currentTransactions.map(tx => tx.date).sort().pop() || todayIso();
  const transactions = state.currentTransactions.filter(tx => tx.date.slice(0, 7) === newest.slice(0, 7));
  return {
    name: new Date(newest + 'T00:00:00').toLocaleDateString('en-US', { month: 'long' }),
    transactions,
    moneyIn: sum(transactions.filter(isMoneyIn), tx => tx.amount),
    moneyOut: sum(transactions.filter(tx => !isMoneyIn(tx)), tx => tx.amount),
  };
}

function getAccounts() {
  const accounts = [
    { key: 'current', name: 'Current account', value: state.current?.balance },
    { key: 'savings', name: 'Savings account', value: state.savings?.balance },
    { key: 'investments', name: 'Investments', value: state.portfolioValue },
  ];
  const known = accounts.filter(account => account.value > 0);
  const total = sum(known, account => account.value);
  return { accounts: accounts.map(account => ({ ...account, share: account.value > 0 ? account.value / total : 0 })), total };
}

// Combines repeat purchases of the same stock into one position.
// value, gain and gainPercent are null when the backend sends no live price.
function getPositions() {
  const positions = new Map();
  for (const lot of state.holdings) {
    const position = positions.get(lot.ticker) ||
      { ticker: lot.ticker, name: lot.name, shares: 0, cost: 0, price: lot.current_price ?? null };
    position.shares += lot.volume;
    position.cost += lot.volume * lot.price_of_purchase;
    positions.set(lot.ticker, position);
  }
  return [...positions.values()].map(position => {
    const value = position.price === null ? null : position.shares * position.price;
    const gain = value === null ? null : value - position.cost;
    const gainPercent = gain === null || position.cost === 0 ? null : gain / position.cost * 100;
    return { ...position, value, gain, gainPercent };
  });
}

// The history for the selected range. 'ALL' starts at the first purchase, because
// the backend returns prices from long before the user owned anything.
function getVisibleHistory() {
  if (state.range !== 'ALL' || state.holdings.length === 0) return state.history;
  const firstPurchase = state.holdings.map(lot => lot.timestamp.slice(0, 10)).sort()[0];
  const sincePurchase = state.history.filter(point => point.date >= firstPurchase);
  return sincePurchase.length > 1 ? sincePurchase : state.history.slice(-2);
}

/* ---------- Rendering: every view ---------- */

const RENDERERS = {
  coach: renderMessages,
  money: renderMoney,
  current: renderCurrent,
  savings: renderSavings,
  investments: renderInvestments,
};

// Charts can only be sized while visible, so only the open view is drawn.
function renderAll() {
  renderNetWorth();
  if (state.view !== 'coach') RENDERERS[state.view]?.();
}

function renderUser() {
  const { name, role } = state.user;
  byId('userName').textContent = name;
  byId('userRole').textContent = role;
  byId('userInitials').textContent = name.split(' ').filter(Boolean).map(word => word[0]).join('').slice(0, 2);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  byId('homeGreeting').textContent = name ? `${greeting}, ${name.split(' ')[0]}` : greeting;
}

const setText = (selector, text) =>
  document.querySelectorAll(selector).forEach(element => { element.textContent = text; });

// The figures and lists that appear in more than one view
function renderNetWorth() {
  const { accounts, total } = getAccounts();
  showFigure('[data-net-worth]', total > 0 ? total : null, formatCents);

  // Never pass off a partial total as the whole
  const isMissingInvestments = state.portfolioValue === null;
  byId('moneyLabel').textContent = !isMissingInvestments || total === 0 ? 'Net worth'
    : state.isLoaded.history ? 'Net worth, without investments' : 'Net worth, still adding investments';

  const list = accounts.map(account => `
    <li><a href="#${account.key}"><i class="key ${account.key}"></i><span>${account.name}</span><b>${account.value == null ? '—' : formatMoney(account.value, 2)}</b></a></li>`).join('');
  byId('homeSplitList').innerHTML = byId('coachSplitList').innerHTML = list;
  byId('homeSplit').innerHTML = accounts.filter(account => account.share > 0).map((account, i) =>
    `<span class="${account.key}" style="flex-grow: ${account.share}; --i: ${i}"></span>`).join('');
  playIn(byId('homeSplit'), accounts.filter(account => account.share > 0).length);

  const month = getMonth();
  setText('[data-month]', month.name);
  showFigure('[data-money-in]', state.current ? month.moneyIn : null, formatCents);
  showFigure('[data-money-out]', state.current ? month.moneyOut : null, formatCents);
  showFigure('[data-left-over]', state.current ? month.moneyIn - month.moneyOut : null, formatCents);
}

function renderPaymentLists() {
  const upcoming = UPCOMING_PAYMENTS.map((payment, i) => {
    const [month, day] = formatDate(payment.date).split(' ');
    return paymentRow(`<small>${month}</small>${day}`, payment.name, `Due ${formatDate(payment.date, true)}`, payment.amount, i);
  }).join('');
  document.querySelectorAll('[data-upcoming]').forEach(list => { list.innerHTML = upcoming; });
  setText('[data-upcoming-total]', `${formatMoney(sum(UPCOMING_PAYMENTS, payment => payment.amount), 2)} total`);

  byId('regularPayments').innerHTML = REGULAR_PAYMENTS.map((payment, i) =>
    paymentRow(payment.day, payment.name, `Monthly, on the ${ordinal(payment.day)}`, payment.amount, i)).join('');
  byId('regularTotal').textContent = `${formatMoney(sum(REGULAR_PAYMENTS, payment => payment.amount), 2)} a month`;
}

const paymentRow = (day, name, detail, amount, i) => `
  <li style="--i: ${i}">
    <span class="day" aria-hidden="true">${day}</span>
    <span class="what"><b>${escapeHtml(name)}</b><small>${detail}</small></span>
    <span class="amount">${formatMoney(amount, 2)}</span>
  </li>`;

/* ---------- Rendering: My money ---------- */

function renderMoney() {
  renderNotes();

  renderFlow();
  renderTransactionList('transactionHistory', state.currentTransactions.slice(0, 5), state.filters.recent);
}

function renderFlow() {
  const { name, transactions, moneyIn, moneyOut } = getMonth();
  if (transactions.length === 0) {
    byId('flowSummary').textContent = '';
    byId('flowChart').innerHTML = emptyMessage('No payments to show.', state.isLoaded.accounts);
    return;
  }

  const sources = groupPayments(transactions.filter(isMoneyIn), tx => tx.description, 4);
  const uses = groupPayments(transactions.filter(tx => !isMoneyIn(tx)), tx => tx.category || 'Other', 8)
    .map(use => ({ ...use, kind: use.name === 'Savings' ? 'savings' : 'spent' }));
  const biggest = uses.find(use => use.kind === 'spent');

  // Both sides must add up: what's left stays in the account, and any shortfall came out of it
  const left = moneyIn - moneyOut;
  uses.sort((a, b) => (b.kind === 'savings') - (a.kind === 'savings')); // what was kept, then what was spent
  if (left > 0) uses.unshift({ name: 'Left over', amount: left, kind: 'current', items: [] });
  if (left < 0) sources.push({ name: 'From your balance', amount: -left, items: [] });

  const cost = biggest ? ` ${biggest.name} was your biggest cost.` : '';
  byId('flowSummary').textContent = left >= 0
    ? `${Math.round(left / moneyIn * 100)}% of what came in is still in your current account.${cost}`
    : `${formatMoney(-left, 2)} more went out than came in.${cost}`;
  drawFlow(byId('flowChart'), sources, uses, `Where money came from and where it went in ${name}`);
  playIn(byId('flowChart'));
}

// Adds up payments that share a name, biggest first. Past the limit, the smallest become "Everything else".
function groupPayments(transactions, nameOf, limit) {
  const groups = new Map();
  for (const tx of transactions) {
    const group = groups.get(nameOf(tx)) || { name: nameOf(tx), amount: 0, items: [] };
    group.amount += tx.amount;
    group.items.push({ name: tx.description, date: tx.date, amount: tx.amount });
    groups.set(group.name, group);
  }
  const sorted = [...groups.values()].sort((a, b) => b.amount - a.amount);
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit - 1);
  return [...sorted.slice(0, limit - 1), {
    name: 'Everything else', amount: sum(rest, group => group.amount), items: rest.flatMap(group => group.items),
  }];
}

// The three accounts as banknotes. Each note's area is its share of net worth:
// the largest takes the left, the other two share the right.
function renderNotes() {
  const notes = getAccounts().accounts.filter(account => account.share > 0).sort((a, b) => b.share - a.share);
  const container = byId('moneyNotes');
  if (notes.length === 0) {
    container.innerHTML = emptyMessage('No accounts to show.', state.isLoaded.accounts);
    return;
  }
  const note = ({ key, name, value, share }, grow) => `
    <a class="banknote ${key}" href="#${key}" style="flex-grow: ${grow}">
      <svg data-engraving="${key}"></svg>
      <span class="banknote-name">${name}</span>
      <b>${formatMoney(value, 2)}</b>
      <span>${(share * 100).toFixed(1)}% of net worth</span>
    </a>`;
  const [largest, ...others] = notes;
  const rest = sum(others, account => account.share);
  container.innerHTML = note(largest, largest.share) + (others.length
    ? `<div class="notes-rest" style="flex-grow: ${rest}">${others.map(account => note(account, account.share / rest)).join('')}</div>`
    : '');
  drawEngravings(container);
  playIn(container, notes.length);
}

/* ---------- Rendering: accounts ---------- */

// Tooltip for a day on a balance chart: the balance, then whatever moved it
function describeBalance({ date, value, moved }) {
  const moves = moved.map(tx =>
    `<span>${isMoneyIn(tx) ? '+' : '−'}${formatMoney(tx.amount, 2)} ${escapeHtml(tx.description)}</span>`).join('');
  return `<span>${formatDate(date, true)}</span><b>${formatMoney(value, 2)}</b>${moves}`;
}

function drawBalanceChart(id, account, transactions) {
  const points = account ? getDailyBalances(account.balance, transactions) : [];
  if (points.length < 2) {
    byId(id).innerHTML = emptyMessage('No balance history to show.', state.isLoaded.accounts);
    return points;
  }
  const first = points[0];
  const last = points[points.length - 1];
  drawLineChart(byId(id), points, {
    height: chartHeight(),
    stepped: true,
    describe: describeBalance,
    label: `Daily balance, from ${formatMoney(first.value, 2)} on ${formatDate(first.date, true)} to ${formatMoney(last.value, 2)} today. Use the arrow keys to move through the days.`,
  });
  playIn(byId(id));
  return points;
}

function renderCurrent() {
  if (state.current) {
    const { moneyIn, moneyOut } = getMonth();
    showFigure('#currentBalance', state.current.balance, formatCents);
    showFigure('#currentIn', moneyIn, formatSignedMoney);
    showFigure('#currentOut', -moneyOut, formatSignedMoney);
    showFigure('#currentDifference', moneyIn - moneyOut, formatSignedMoney);
  }
  drawBalanceChart('currentChart', state.current, state.currentTransactions);
  renderTransactionList('currentTransactionHistory', state.currentTransactions, state.filters.current);

  const totals = {};
  for (const tx of state.currentTransactions) {
    if (!isMoneyIn(tx)) totals[tx.category || 'Other'] = (totals[tx.category || 'Other'] || 0) + tx.amount;
  }
  renderBars('currentCategories', Object.entries(totals)
    .map(([name, amount]) => ({ name, amount, text: formatMoney(amount, 2) }))
    .sort((a, b) => b.amount - a.amount));
}

function renderSavings() {
  if (state.savings) {
    showFigure('#savingsBalance', state.savings.balance, formatCents);
    showFigure('#savingsRate', state.savings.interest_rate, rate => `${rate.toFixed(2)}%`);
    showFigure('#savingsDeposited', state.savings.total_deposited, formatCents);
  }
  const points = drawBalanceChart('savingsChart', state.savings, state.savingsTransactions);
  byId('savingsChange').textContent = points.length > 1
    ? describeChange(points[points.length - 1].value - points[0].value, points[0].value, points[0].date) : '';
  renderTransactionList('savingsTransactionHistory', state.savingsTransactions, state.filters.savings);

  const isInterest = tx => isMoneyIn(tx) && /^interest/i.test(tx.description);
  const total = matches => sum(state.savingsTransactions.filter(matches), tx => tx.amount);
  renderBars('savingsMovers', [
    { name: 'Deposits', amount: total(tx => isMoneyIn(tx) && !isInterest(tx)), sign: 1 },
    { name: 'Interest', amount: total(isInterest), sign: 1 },
    { name: 'Withdrawals', amount: total(tx => !isMoneyIn(tx)), sign: -1 },
  ].filter(mover => mover.amount > 0).map(mover => ({ ...mover, text: formatSignedMoney(mover.amount * mover.sign) })));
}

// bars: [{ name, amount, text }]
function renderBars(id, bars) {
  const longest = Math.max(...bars.map(bar => bar.amount), 1);
  byId(id).innerHTML = bars.length === 0 ? emptyMessage('Nothing to show yet.', state.isLoaded.accounts) : bars.map((bar, i) => `
    <div style="--i: ${i}">
      <span>${escapeHtml(bar.name)}</span><b>${bar.text}</b>
      <i style="width: ${(bar.amount / longest * 100).toFixed(1)}%"></i>
    </div>`).join('');
  playIn(byId(id), bars.length);
}

// Fills a list with transactions. filter is 'all' or a transaction type.
function renderTransactionList(listId, transactions, filter) {
  const shown = filter === 'all' ? transactions : transactions.filter(tx => tx.type === filter);
  if (shown.length === 0) {
    byId(listId).innerHTML = `<li>${emptyMessage('No transactions found.', state.isLoaded.accounts)}</li>`;
    return;
  }
  byId(listId).innerHTML = shown.map((tx, i) => {
    const [month, day] = formatDate(tx.date).split(' ');
    const details = [tx.category, tx.status && tx.status !== 'Completed' ? tx.status : '']; // status only matters until it's done
    return `
      <li style="--i: ${Math.min(i, 10)}">
        <time class="day" datetime="${escapeHtml(tx.date)}"><small>${month}</small>${day}</time>
        <span class="what"><b>${escapeHtml(tx.description)}</b><small>${escapeHtml(details.filter(Boolean).join(', '))}</small></span>
        <span class="amount ${isMoneyIn(tx) ? 'in' : ''}">${formatSignedMoney(isMoneyIn(tx) ? tx.amount : -tx.amount)}</span>
      </li>`;
  }).join('');
  playIn(byId(listId), `${filter} ${shown.length}`);
}

/* ---------- Rendering: Investments ---------- */

function renderInvestments() {
  const positions = getPositions();
  const cost = sum(positions, position => position.cost);
  const gain = state.portfolioValue === null || cost === 0 ? null : state.portfolioValue - cost;
  showFigure('#accountValue', state.portfolioValue, formatCents);
  showFigure('#investedTotal', cost || null, formatCents);
  showFigure('#investedGain', gain, formatSignedMoney);
  showFigure('#investedReturn', gain === null ? null : gain / cost * 100, formatSignedPercent);

  renderPriceChart(cost);
  renderHoldings(positions, cost);
}

function renderPriceChart(cost) {
  const points = getVisibleHistory();
  if (points.length < 2) {
    byId('accountChange').textContent = '';
    byId('accountChart').innerHTML = emptyMessage('Price history is unavailable right now.', state.isLoaded.history);
    return;
  }
  const first = points[0];
  const last = points[points.length - 1];
  byId('accountChange').textContent = describeChange(last.value - first.value, first.value, first.date);
  drawLineChart(byId('accountChart'), points, {
    height: chartHeight(1.15),
    reference: cost ? { value: cost, label: `You paid ${formatMoney(cost)}` } : undefined,
    markers: state.holdings.map(lot => ({ date: lot.timestamp.slice(0, 10), label: lot.ticker })),
    describe: (point, previous) => {
      const change = previous ? `<span>${formatSignedPercent((point.value / previous.value - 1) * 100)} on the day before</span>` : '';
      return `<span>${formatDate(point.date, true)}</span><b>${formatMoney(point.value, 2)}</b>${change}`;
    },
    label: `Portfolio value, from ${formatMoney(first.value, 2)} on ${formatDate(first.date, true)} to ${formatMoney(last.value, 2)}. Use the arrow keys to move through the days.`,
  });
  playIn(byId('accountChart'), points.length);
}

const HOLDING_SORTS = {
  value: (a, b) => (b.value ?? b.cost) - (a.value ?? a.cost),
  return: (a, b) => (b.gainPercent ?? -Infinity) - (a.gainPercent ?? -Infinity) || 0,
  name: (a, b) => a.name.localeCompare(b.name),
};

function renderHoldings(positions, cost) {
  // Without a live price for every holding, compare them by what was paid instead
  const isPriced = positions.length > 0 && positions.every(position => position.value !== null);
  byId('sortByReturn').hidden = !isPriced;
  if (positions.length === 0) {
    byId('holdings').innerHTML = emptyMessage('No holdings to show.', state.isLoaded.holdings);
    return;
  }

  const total = isPriced ? sum(positions, position => position.value) : cost;
  const largest = Math.max(...positions.map(position => position.value ?? position.cost));
  const rows = positions.sort(HOLDING_SORTS[state.filters.holdings]).map((position, i) => {
    const size = isPriced ? position.value : position.cost;
    return `
      <tr style="--i: ${Math.min(i, 10)}">
        <th scope="row"><b>${escapeHtml(position.ticker)}</b><span>${escapeHtml(position.name)}</span></th>
        <td class="num" data-label="Shares">${position.shares.toLocaleString('en-US', { maximumFractionDigits: 6 })}</td>
        <td class="num" data-label="Average price paid">${formatMoney(position.cost / position.shares, 2)}</td>
        <td class="num" data-label="Amount invested">${formatMoney(position.cost, 2)}</td>
        ${isPriced ? `<td class="num" data-label="Value now">${formatMoney(position.value, 2)}</td>
        <td class="num" data-label="Gain or loss">${formatSignedMoney(position.gain)} (${formatSignedPercent(position.gainPercent)})</td>` : ''}
        <td class="share" data-label="Share"><span><i style="width: ${(size / largest * 100).toFixed(1)}%"></i></span>${(size / total * 100).toFixed(1)}%</td>
      </tr>`;
  }).join('');
  byId('holdings').innerHTML = `
    <table>
      <thead><tr>
        <th scope="col">Holding</th><th scope="col" class="num">Shares</th><th scope="col" class="num">Average price paid</th><th scope="col" class="num">Amount invested</th>
        ${isPriced ? '<th scope="col" class="num">Value now</th><th scope="col" class="num">Gain or loss</th>' : ''}
        <th scope="col" class="share">${isPriced ? 'Share of value' : 'Share of amount invested'}</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  playIn(byId('holdings'), state.filters.holdings);
}

/* ---------- Coach ---------- */

function setPreviousSessions(sessions) {
  const loadedChats = sessions
    .filter(session => Array.isArray(session.interactions) && session.interactions.length > 0)
    .reverse()
    .map(session => ({
      id: session.session_id,
      title: session.interactions[0].input || 'Previous chat',
      messages: session.interactions.flatMap(item => [{ role: 'user', text: item.input }, { role: 'ai', text: item.output }]),
      isWaiting: false,
      hasFailed: false,
    }))
    .filter(chat => !state.chats.some(existing => existing.id === chat.id)); // started while this was loading
  state.chats = [...state.chats, ...loadedChats];
  renderChatList();
}

function getActiveChat() {
  return state.chats.find(chat => chat.id === state.activeChatId) || null;
}

function createChat() {
  // Go back to an unused chat instead of stacking up empty ones
  let chat = state.chats.find(chat => chat.messages.length === 0);
  if (!chat) {
    chat = { id: crypto.randomUUID(), title: 'New chat', messages: [], isWaiting: false, hasFailed: false };
    state.chats.unshift(chat);
  }
  state.activeChatId = chat.id;
  renderChatList();
  renderMessages();
  byId('chatInput').focus();
  return chat;
}

function switchChat(chatId) {
  if (state.activeChatId === chatId) return;
  state.activeChatId = chatId;
  renderChatList();
  renderMessages();
  byId('chatInput').focus();
}

async function handleDeleteChat(chatId) {
  try {
    await callBackend('/api/sessions', { session_id: chatId }, 'DELETE');
  } catch (error) {
    console.error('Could not delete chat:', error); // keep it listed, it still exists
    return;
  }
  state.chats = state.chats.filter(chat => chat.id !== chatId);

  if (state.chats.length === 0) {
    createChat();
    return;
  }
  if (state.activeChatId === chatId) {
    state.activeChatId = state.chats[0].id;
  }
  renderChatList();
  renderMessages();
}

function renderChatList() {
  byId('chatList').innerHTML = state.chats.map(chat => {
    const id = escapeHtml(chat.id);
    const title = escapeHtml(chat.title);
    const isActive = chat.id === state.activeChatId;
    return `
    <div class="chat-item ${isActive ? 'on' : ''}" data-chat-id="${id}" role="listitem">
      <button type="button" class="chat-item-title" title="${title}" ${isActive ? 'aria-current="true"' : ''}>${title}</button>
      <button type="button" class="chat-delete" data-delete-id="${id}" aria-label="Delete chat: ${title}" title="Delete chat">&times;</button>
    </div>`;
  }).join('');
}

function renderMessages() {
  const chat = getActiveChat();
  if (!chat) return;
  byId('chatTitle').textContent = chat.title;
  byId('chatSendBtn').disabled = chat.isWaiting;

  const messagesEl = byId('messages');
  if (chat.messages.length === 0) {
    messagesEl.innerHTML = `
      <div class="chat-welcome">
        <div class="rosette">
          <svg class="investments" data-engraving="investments"></svg>
          <svg class="savings" data-engraving="savings"></svg>
          <svg class="current" data-engraving="current"></svg>
        </div>
        <h3>What would you like to work on?</h3>
        <p>Talk through a money question, or start with one of these.</p>
        <div class="starters">${starterButtons()}</div>
      </div>`;
    drawEngravings(messagesEl);
    return;
  }

  let html = chat.messages.map(({ role, text }) =>
    `<div class="message ${role}">${role === 'ai' ? formatReply(text) : escapeHtml(text)}</div>`
  ).join('');
  if (chat.isWaiting) {
    html += '<div class="message ai typing" role="status" aria-label="Coach is typing"><i></i><i></i><i></i></div>';
  } else if (chat.hasFailed) {
    html += '<div class="chat-error">Couldn\'t get a reply. <button type="button" data-retry>Try again</button></div>';
  }
  messagesEl.innerHTML = html;
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

const starterButtons = () =>
  CHAT_STARTERS.map(text => `<button type="button" data-starter>${escapeHtml(text)}</button>`).join('');

// Turns the coach's reply into HTML: paragraphs, headings, lists and **bold**.
// The text is escaped first, so any HTML inside a reply is shown as plain text.
function formatReply(text) {
  const inline = line => line.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const blocks = [];
  let paragraph = [];
  let list = null; // { tag, start, items }

  const endParagraph = () => {
    if (paragraph.length) blocks.push(`<p>${paragraph.join('<br>')}</p>`);
    paragraph = [];
  };
  const endList = () => {
    if (list) blocks.push(`<${list.tag}${list.tag === 'ol' ? ` start="${list.start}"` : ''}>${list.items.map(item => `<li>${item}</li>`).join('')}</${list.tag}>`);
    list = null;
  };

  for (const rawLine of escapeHtml(text).split('\n')) {
    const line = rawLine.trim();
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    const item = line.match(/^(?:[-*•]|(\d+)[.)])\s+(.+)$/);

    if (item) {
      endParagraph();
      const tag = item[1] ? 'ol' : 'ul';
      if (list && list.tag !== tag) endList();
      list = list || { tag, start: item[1], items: [] };
      list.items.push(inline(item[2]));
    } else if (!line) {
      endParagraph(); // a list carries on over blank lines between its items
    } else {
      endList();
      if (heading) {
        endParagraph();
        blocks.push(`<p><b>${heading[1].replace(/\*\*/g, '')}</b></p>`);
      } else {
        paragraph.push(inline(line));
      }
    }
  }
  endParagraph();
  endList();
  return blocks.join('');
}

function submitMessage(text) {
  const chat = getActiveChat();
  if (!chat || chat.isWaiting) return;

  if (chat.messages.length === 0) {
    chat.title = text;
  }
  chat.messages.push({ role: 'user', text });
  requestReply(chat);
}

// Sends the last message in the chat, which is also what "Try again" does.
async function requestReply(chat) {
  // The backend saves the session before it calls the AI, so a chat whose first
  // message failed can't reuse its ID.
  if (chat.hasFailed && !chat.messages.some(message => message.role === 'ai')) {
    const newId = crypto.randomUUID();
    if (state.activeChatId === chat.id) state.activeChatId = newId;
    chat.id = newId;
  }

  chat.hasFailed = false;
  chat.isWaiting = true;
  renderChatList();
  renderMessages();

  try {
    const text = chat.messages[chat.messages.length - 1].text;
    chat.messages.push({ role: 'ai', text: await sendChatMessage(text, chat.id) });
  } catch (error) {
    console.error('Chat request failed:', error);
    chat.hasFailed = true;
  }

  chat.isWaiting = false;
  if (state.activeChatId === chat.id) {
    renderMessages();
    byId('chatInput').focus();
  }
}

function handleChatSubmit(event) {
  event.preventDefault();
  const input = byId('chatInput');
  const text = input.value.trim();
  if (!text || getActiveChat()?.isWaiting) return;
  input.value = '';
  resizeChatInput();
  submitMessage(text);
}

// Grows the message box with its text, up to the max-height in the stylesheet
function resizeChatInput() {
  const input = byId('chatInput');
  input.style.height = 'auto';
  input.style.height = input.scrollHeight + 2 + 'px'; // + 2 for the borders
}


// Starts a new chat with a question asked from Home
function askFromHome(text) {
  location.hash = 'coach';
  showView('coach');
  createChat();
  submitMessage(text);
}

/* ---------- Navigation and start-up ---------- */

const VIEWS = ['home', 'coach', 'money', 'current', 'savings', 'investments', 'support'];

// The view lives in the address (#savings), so refresh, bookmarks and the back button work.
function showView(view) {
  state.view = view;
  visit++;
  document.body.dataset.view = view;
  VIEWS.forEach(name => { byId(name).hidden = name !== view; });
  document.querySelectorAll('.nav').forEach(link => {
    if (link.hash === '#' + view) {
      link.setAttribute('aria-current', 'page');
      link.scrollIntoView({ block: 'nearest', inline: 'center' });
    } else {
      link.removeAttribute('aria-current');
    }
  });
  moveNavHighlight();
  window.scrollTo(0, 0);
  if (view === 'coach') {
    renderMessages(); // scrolls to the latest message
    byId('chatInput').focus();
  }
  renderAll();
}

function openViewFromAddress() {
  const view = location.hash.slice(1);
  showView(VIEWS.includes(view) ? view : 'home');
}

// Makes a group of buttons act as a single choice. Each button's data-value is what it picks.
function setUpToggle(groupId, value, onPick) {
  const group = byId(groupId);
  const mark = picked => group.querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed', button.dataset.value === picked));
  mark(value);
  group.addEventListener('click', event => {
    const picked = event.target.dataset.value;
    if (!picked) return;
    mark(picked);
    onPick(picked);
  });
}

function startApp() {
  drawEngravings();
  renderUser();
  renderPaymentLists();
  byId('homeStarters').innerHTML = starterButtons();

  const filterBy = name => value => { state.filters[name] = value; renderAll(); };
  setUpToggle('transactionFilterButtons', 'all', filterBy('recent'));
  setUpToggle('currentTxFilterButtons', 'all', filterBy('current'));
  setUpToggle('savingsTxFilterButtons', 'all', filterBy('savings'));
  setUpToggle('holdingSortButtons', 'value', filterBy('holdings'));
  setUpToggle('rangeButtons', state.range, range => { state.range = range; loadHistory(); });

  byId('homeAskForm').addEventListener('submit', event => {
    event.preventDefault();
    const text = byId('homeAskInput').value.trim();
    if (!text) return byId('homeAskInput').focus();
    byId('homeAskInput').value = '';
    askFromHome(text);
  });
  byId('homeStarters').addEventListener('click', event => {
    if (event.target.matches('[data-starter]')) askFromHome(event.target.textContent);
  });

  byId('chatForm').addEventListener('submit', handleChatSubmit);
  byId('chatInput').addEventListener('input', resizeChatInput);
  byId('chatInput').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    byId('chatForm').requestSubmit();
  });
  byId('messages').addEventListener('click', event => {
    if (event.target.matches('[data-starter]')) submitMessage(event.target.textContent);
    if (event.target.matches('[data-retry]')) requestReply(getActiveChat());
  });
  byId('newChatBtn').addEventListener('click', createChat);
  byId('chatList').addEventListener('click', event => {
    const deleteBtn = event.target.closest('.chat-delete');
    if (deleteBtn) return handleDeleteChat(deleteBtn.dataset.deleteId);
    const item = event.target.closest('.chat-item');
    if (item) switchChat(item.dataset.chatId);
  });

  let resizeFrame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => { moveNavHighlight(); renderAll(); });
  });
  window.addEventListener('hashchange', openViewFromAddress);

  followPointer(document.querySelector('.home-field'));

  createChat();
  openViewFromAddress();
  document.fonts.ready.then(moveNavHighlight); // the links change width when the fonts arrive
  loadDashboardData();
}

/* ---------- Helpers ---------- */

const byId = id => document.getElementById(id);

// Charts take a share of the window's height, so they fill large screens
const chartHeight = (scale = 1) => Math.round(clamp(window.innerHeight * 0.36, 240, 460) * scale);

const emptyMessage = (message, isLoaded) => `<p class="empty">${isLoaded ? message : 'Loading…'}</p>`;

// 375285 -> "$375,285"   (decimals = 2 -> "$375,285.00")
function formatMoney(value, decimals = 0) {
  const amount = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${value < 0 ? '−' : ''}$${amount}`;
}

const formatCents = value => formatMoney(value, 2);

// 12.5 -> "+$12.50", -12.5 -> "−$12.50"
const formatSignedMoney = value => (value < 0 ? '' : '+') + formatMoney(value, 2);

// 12.5 -> "+12.50%", -12.5 -> "−12.50%"
const formatSignedPercent = value => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(2)}%`;

// "Up $1,406.50 (+19.97%) since Sep 30, 2026"
const describeChange = (change, from, since) =>
  `${change < 0 ? 'Down' : 'Up'} ${formatMoney(Math.abs(change), 2)} (${formatSignedPercent(change / from * 100)}) since ${formatDate(since, true)}`;

// '2026-12-14' -> "Dec 14" or, with the year, "Dec 14, 2026"
function formatDate(isoDate, includeYear) {
  const options = { month: 'short', day: 'numeric' };
  if (includeYear) options.year = 'numeric';
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-US', options);
}

// '2026-12-14' -> "Dec 2026"
const formatMonth = isoDate =>
  new Date(isoDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

// 1 -> "1st"
function ordinal(day) {
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(day)];
  return day + suffix;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

startApp();
