URL_BASE = "http://127.0.0.1:5000"
const CHAT_STARTERS = [
  'Help me build a monthly budget',
  'How big should my emergency fund be?',
  'How do I set a savings goal I can stick to?',
  'Should I pay off debt or save first?',
];

async function fetchAccountHistory(range = state.range) {
  try {
    const response = await fetch(URL_BASE + "/api/account-history", {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ period: range }),
    });
    const parsed = await response.json();
    const result = parsed.result;
    if (Array.isArray(result)) return result;
    if (result && typeof result === "object") return Object.values(result);
    return [];
  } catch (error) {
    console.error("Failed to fetch account history:", error);
    return [];
  }
}

async function fetchPreviousSessions() {
  try {
    const response = await fetch(URL_BASE + "/api/sessions", {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const parsed = await response.json();
    const result = parsed.result;
    if (Array.isArray(result)) return result;
    if (result && typeof result === "object") return Object.values(result);
    return [];
  } catch (error) {
    console.error("Failed to load previous sessions:", error);
    return [];
  }
}

async function deleteSession(sessionId) {
  try {
    const response = await fetch(URL_BASE + "/api/sessions", {
      method: "DELETE",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({session_id: sessionId})
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error("Failed to delete session:", error);
    return null;
  }
}

async function fetchHoldings() {
  try {
    const request = await fetch(URL_BASE + "/data/fetch", {
      method: "POST",
      mode: "cors",
      headers : {
        "Content-Type" : "application/json",
      },
      body: JSON.stringify({}),
    });
    const parsed = await request.json();
    const result = parsed.result;
    if (Array.isArray(result)) return result;
    if (result && typeof result === "object") return Object.values(result);
    return [];
  } catch (error) {
    console.error("Failed to fetch holdings:", error);
    return [];
  }
}

async function fetchUser() {
    try {
    const request = await fetch(URL_BASE + "/data/user", {
      method: "POST",
      mode: "cors",
      headers : {
        "Content-Type" : "application/json",
      },
      // user ID
      body: JSON.stringify(1),
    });
    const result = await request.json();

    const parsed = JSON.parse(JSON.stringify(result));
    return parsed.result;
  } catch (error) {
    console.error(error);
    await wait(800);
    return 'This is a placeholder reply. Connect sendChatMessage() to your AI backend.';
  }
}

// Sends the user's chat message to your AI and returns its reply as a string. Throws if there is no reply.
async function sendChatMessage(text, sessionId) {
  const response = await fetch(URL_BASE + "/api/chat", {
    method: "POST",
    mode: "cors",
    headers : {
      "Content-Type" : "application/json",
    },
    body: JSON.stringify({message : text, session_id: sessionId}),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { result } = await response.json();
  if (!result) throw new Error('The coach returned an empty reply');
  return result;
}

async function fetchCurrent() {
  try {
    const response = await fetch(URL_BASE + "/api/account/current", {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = await response.json();
    return parsed.result || { account: null, transactions: [] };
  } catch (error) {
    console.error("Failed to fetch current account:", error);
    return { account: null, transactions: [] };
  }
}

async function fetchSavings() {
  try {
    const response = await fetch(URL_BASE + "/api/account/savings", {
      method: "POST",
      mode: "cors",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = await response.json();
    return parsed.result || { account: null, transactions: [] };
  } catch (error) {
    console.error("Failed to fetch savings account:", error);
    return { account: null, transactions: [] };
  }
}

const state = {
  user: { name: '', role: '' },
  history: [],      // [{ date, value }]
  historyLoaded: false,
  holdings: [],     // one per purchase: [{ timestamp, ticker, name, volume, price_of_purchase, current_price? }]
  holdingsLoaded: false,
  currentAccount: null,
  currentTransactions: [],
  savingsAccount: null,
  savingsTransactions: [],
  range: '1Y',      // selected graph range
  chats: [],        // [{ id, title, messages: [{ role, text }], isWaiting, hasFailed }]
  activeChatId: null,
};

function setCurrentAccountData(data) {
  state.currentAccount = data?.account || null;
  state.currentTransactions = Array.isArray(data?.transactions) ? data.transactions : [];
  renderCashFlow();
  renderCurrentCategories();
  renderTransactions();
  renderCurrentTransactions();
  const currentEl = byId('accountCurrent');
  if (currentEl && state.currentAccount) {
    currentEl.textContent = formatMoney(state.currentAccount.balance, 2);
  }
  const latestInvestment = state.history.length ? state.history[state.history.length - 1].value : 0;
  renderNetWorth(latestInvestment);
}

function setSavingsAccountData(data) {
  state.savingsAccount = data?.account || null;
  state.savingsTransactions = Array.isArray(data?.transactions) ? data.transactions : [];
  renderSavingsTransactions();
  renderSavingsChart();
  const savingsEl = byId('accountSavings');
  if (savingsEl && state.savingsAccount) {
    savingsEl.textContent = formatMoney(state.savingsAccount.balance, 2);
  }
  const latestInvestment = state.history.length ? state.history[state.history.length - 1].value : 0;
  renderNetWorth(latestInvestment);
}

function setUser(user) {
  state.user = user;
  renderUser();
}

function setAccountHistory(history) {
  state.history = history;
  state.historyLoaded = true;
  renderAccount();
}

function setHoldings(holdings) {
  state.holdings = holdings;
  state.holdingsLoaded = true;
  renderHoldings();
  if (state.range === 'ALL') renderAccount(); // 'ALL' starts at the first purchase
}

async function setRange(range) {
  state.range = range;
  renderRangeButtons();
  const history = await fetchAccountHistory(range);
  if (state.range === range) setAccountHistory(history); // ignore if another range was picked meanwhile
}

function setPreviousSessions(sessions) {
  const loadedChats = sessions
    .filter(session => Array.isArray(session.interactions) && session.interactions.length > 0)
    .reverse()
    .map(session => {
      const firstInput = session.interactions[0].input || '';
      const title = firstInput.length > 28 ? firstInput.slice(0, 28) + '…' : (firstInput || 'Previous chat');
      const messages = [];
      for (const item of session.interactions) {
        messages.push({ role: 'user', text: item.input });
        messages.push({ role: 'ai', text: item.output });
      }
      return {
        id: session.session_id,
        title,
        messages,
        isWaiting: false,
        hasFailed: false,
      };
    });

  state.chats = [...state.chats, ...loadedChats];
  renderChatList();
  renderMessages();
}

// Fetches everything from the backend and shows it.
async function loadDashboardData() {
  try {
    setPreviousSessions(await fetchPreviousSessions());
  } catch (error) {
    console.error('Could not load previous sessions:', error);
  }

  try {
    setUser(await fetchUser());
    setCurrentAccountData(await fetchCurrent());
    setSavingsAccountData(await fetchSavings());
    setAccountHistory(await fetchAccountHistory());
    setHoldings(await fetchHoldings());
  } catch (error) {
    console.error('Could not load data:', error);
  }
}

const RANGES = { '1M': 30, '6M': 182, '1Y': 365, 'ALL': Infinity };

function renderAll() {
  renderUser();
  renderAccount();
  renderHoldings();
  renderSavingsChart();
}

function renderUser() {
  const { name, role } = state.user;
  byId('userName').textContent = name;
  byId('userRole').textContent = role;
  byId('userInitials').textContent = name.split(' ').map(word => word[0]).join('');
}

function renderNetWorth(investmentValue = 0) {
  const netWorthEl = byId('moneyBalance');
  if (!netWorthEl) return;
  const currentBalance = state.currentAccount ? Number(state.currentAccount.balance) : 0;
  const savingsBalance = state.savingsAccount ? Number(state.savingsAccount.balance) : 0;
  const total = currentBalance + savingsBalance + investmentValue;
  netWorthEl.textContent = formatMoney(total, 2);

  // Coloured bar and percentages showing how the net worth is split between accounts
  const accounts = [
    { key: 'current', id: 'accountCurrent', value: currentBalance },
    { key: 'savings', id: 'accountSavings', value: savingsBalance },
    { key: 'investments', id: 'accountInvestment', value: investmentValue },
  ].filter(account => account.value > 0);
  byId('moneySplit').innerHTML = accounts.map(account =>
    `<span class="${account.key}" style="flex: ${account.value} 1 0;"></span>`
  ).join('');
  accounts.forEach(account => {
    byId(account.id + 'Share').textContent = total > 0 ? `${(account.value / total * 100).toFixed(1)}% of net worth` : '0.0% of net worth';
  });
}

function renderCashFlow() {
  const income = state.currentAccount ? Number(state.currentAccount.monthly_inflow) : 0;
  const spending = state.currentAccount ? Number(state.currentAccount.monthly_outflow) : 0;
  const spent = income > 0 ? spending / income * 100 : 0;
  byId('moneyIncome').textContent = formatMoney(income, 2);
  byId('moneySpending').textContent = formatMoney(spending, 2);
  byId('moneyLeftOver').textContent = formatMoney(income - spending, 2);
  byId('moneySpentBar').style.width = `${clamp(spent, 0, 100)}%`;
  byId('moneySpentText').textContent = income > 0
    ? `You have spent ${Math.round(spent)}% of this month's income`
    : 'No income recorded yet';
}

function renderAccount() {
  renderRangeButtons();
  const points = getVisibleHistory();
  if (points.length === 0) {
    renderNetWorth(0);
    byId('accountValue').textContent = '—';
    byId('accountChange').innerHTML = '';
    const message = state.historyLoaded ? 'Price history is unavailable right now.' : 'Loading price history…';
    byId('accountChart').innerHTML = `<div class="chart-message">${message}</div>`;
    return;
  }

  const first = points[0].value;
  const last = points[points.length - 1].value;

  byId('accountValue').textContent = formatMoney(last, 2);
  byId('accountInvestment').textContent = formatMoney(last, 2);
  renderNetWorth(last);
  byId('accountChange').innerHTML = changeBadge(percentChange(first, last)) +
    ` <span class="muted">since ${formatDate(points[0].date, true)}</span>`;

  drawAccountChart(byId('accountChart'), points);
}

// The history for the selected range. 'ALL' starts at the first purchase, because
// the backend returns prices from long before the user owned anything.
function getVisibleHistory() {
  if (state.range !== 'ALL') return state.history.slice(-RANGES[state.range]);
  const purchaseDates = state.holdings.map(lot => lot.timestamp.slice(0, 10)).sort();
  if (purchaseDates.length === 0) return state.history;
  const sincePurchase = state.history.filter(point => point.date >= purchaseDates[0]);
  return sincePurchase.length > 1 ? sincePurchase : state.history.slice(-2);
}

function renderRangeButtons() {
  byId('rangeButtons').innerHTML = Object.keys(RANGES).map(range =>
    `<button type="button" class="${range === state.range ? 'on' : ''}" data-range="${range}" aria-pressed="${range === state.range}">${range === 'ALL' ? 'All' : range}</button>`
  ).join('');
}

// Combines repeat purchases of the same stock into one position.
// value, gain and gainPercent are null when there is no live price.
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

const HOLDING_SORTS = {
  value: (a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || 0,
  return: (a, b) => (b.gainPercent ?? -Infinity) - (a.gainPercent ?? -Infinity) || 0,
  name: (a, b) => a.name.localeCompare(b.name),
};

function renderHoldings() {
  const positions = getPositions();
  renderInvestmentTotals(positions);
  renderAllocation(positions);

  if (positions.length === 0) {
    byId('holdings').innerHTML = `<li class="muted">${state.holdingsLoaded ? 'No holdings to show.' : 'Loading holdings…'}</li>`;
    return;
  }

  byId('holdings').innerHTML = positions.sort(HOLDING_SORTS[activeHoldingSort]).map(position => {
    const { ticker, name, shares, cost, price, value, gain, gainPercent } = position;
    const details = [
      `${shares.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${shares === 1 ? 'share' : 'shares'}`,
      price === null ? '' : `now ${formatMoney(price, 2)}`,
      `paid ${formatMoney(cost / shares, 2)}`,
    ].filter(Boolean).map(detail => `<span class="holding-detail">${detail}</span>`).join('');
    const percent = gainPercent === null ? '' : ` (${formatSignedPercent(gainPercent)})`;
    const result = value === null
      ? '<b>—</b><small class="muted">Price unavailable</small>'
      : `<b>${formatMoney(value, 2)}</b><small class="${gainClass(gain)}">${formatSignedMoney(gain)}${percent}</small>`;
    return `
      <li class="money-row">
        <span class="holding-ticker">${escapeHtml(ticker)}</span>
        <span class="money-row-main"><b>${escapeHtml(name)}</b><small>${details}</small></span>
        <span class="holding-value">${result}</span>
      </li>`;
  }).join('');
}

function renderInvestmentTotals(positions) {
  const cost = positions.reduce((sum, position) => sum + position.cost, 0);
  byId('investedTotal').textContent = positions.length ? formatMoney(cost, 2) : '—';

  // A partial total would be misleading, so only show the gain when every price is known
  const isPriced = positions.length > 0 && positions.every(position => position.value !== null);
  const gain = isPriced ? positions.reduce((sum, position) => sum + position.gain, 0) : null;
  const gainEl = byId('investedGain');
  const returnEl = byId('investedReturn');
  gainEl.textContent = gain === null ? '—' : formatSignedMoney(gain);
  returnEl.textContent = gain === null || cost === 0 ? '—' : formatSignedPercent(gain / cost * 100);
  gainEl.className = returnEl.className = gain === null ? '' : gainClass(gain);
}

function renderAllocation(positions) {
  const priced = positions.filter(position => position.value !== null).sort(HOLDING_SORTS.value);
  const total = priced.reduce((sum, position) => sum + position.value, 0);
  if (total === 0) {
    byId('allocation').innerHTML = `<div class="muted">${state.holdingsLoaded ? 'Needs live prices to calculate.' : 'Loading…'}</div>`;
    return;
  }
  byId('allocation').innerHTML = priced.map(position => {
    const share = (position.value / total * 100).toFixed(1);
    return `
      <div>
        <div class="category-row"><span>${escapeHtml(position.name)}</span><b>${share}%</b></div>
        <div class="category-bar"><div class="category-bar-fill" style="width: ${share}%;"></div></div>
      </div>`;
  }).join('');
}

// "+20.25%" in green, "-5.68%" in red
function changeBadge(change) {
  const colorClass = change < 0 ? 'down' : 'up';
  const sign = change > 0 ? '+' : '';
  return `<span class="badge ${colorClass}">${sign}${change.toFixed(2)}%</span>`;
}

const CHART_HEIGHT = 300;
const CHART_MARGIN = { left: 60, right: 14, top: 12, bottom: 28 };

function drawAccountChart(container, points) {
  container.innerHTML = '';
  const width = container.clientWidth;
  if (width === 0 || points.length < 2) return;

  // --- Work out where each point goes on the screen ---
  const { left, right, top, bottom } = CHART_MARGIN;
  const plotWidth = width - left - right;
  const plotHeight = CHART_HEIGHT - top - bottom;

  const values = points.map(point => point.value);
  const padding = (Math.max(...values) - Math.min(...values)) * 0.1 || 1;
  const minValue = Math.min(...values) - padding;
  const maxValue = Math.max(...values) + padding;

  const xAt = index => left + plotWidth * index / (points.length - 1);
  const yAt = value => top + plotHeight * (1 - (value - minValue) / (maxValue - minValue));

  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${CHART_HEIGHT}`, height: CHART_HEIGHT }, container);

  // --- Gridlines with value labels on the left ---
  for (let step = 0; step <= 4; step++) {
    const value = minValue + (maxValue - minValue) * step / 4;
    svgEl('line', { x1: left, x2: width - right, y1: yAt(value), y2: yAt(value), class: 'grid-line' }, svg);
    svgEl('text', { x: left - 8, y: yAt(value) + 4, 'text-anchor': 'end' }, svg, formatCompactMoney(value));
  }

  // --- Date labels along the bottom ---
  const labelCount = clamp(Math.floor(plotWidth / 70), 2, Math.min(6, points.length));
  for (let n = 0; n < labelCount; n++) {
    const index = Math.round((points.length - 1) * n / (labelCount - 1));
    svgEl('text', { x: xAt(index), y: CHART_HEIGHT - 8, 'text-anchor': n === 0 ? 'start' : n === labelCount - 1 ? 'end' : 'middle' }, svg, formatDate(points[index].date, false));
  }

  // --- The line and the shaded area under it ---
  const linePath = points.map((point, i) => `${i === 0 ? 'M' : 'L'}${xAt(i)} ${yAt(point.value)}`).join(' ');
  const baseline = CHART_HEIGHT - bottom;
  svgEl('path', { d: `${linePath} L${xAt(points.length - 1)} ${baseline} L${left} ${baseline} Z`, class: 'area' }, svg);
  svgEl('path', { d: linePath, class: 'line' }, svg);

  // --- Hover: guide line, marker dot and tooltip (hidden until the pointer is over the graph) ---
  const guide = svgEl('line', { y1: top, y2: baseline, class: 'guide' }, svg);
  const dot = svgEl('circle', { r: 5, class: 'dot' }, svg);
  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip';
  container.appendChild(tooltip);
  hideHover();

  const hoverArea = svgEl('rect', { x: left, y: top, width: plotWidth, height: plotHeight, fill: 'transparent' }, svg);
  hoverArea.addEventListener('pointermove', event => {
    const mouseX = event.clientX - svg.getBoundingClientRect().left;
    const index = Math.round((mouseX - left) / plotWidth * (points.length - 1));
    showHover(clamp(index, 0, points.length - 1));
  });
  hoverArea.addEventListener('pointerleave', hideHover);

  function showHover(index) {
    const point = points[index];
    const x = xAt(index);
    const y = yAt(point.value);

    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);

    // Compare with the previous day, if there is one
    let dayChange = '';
    if (index > 0) {
      const change = percentChange(points[index - 1].value, point.value);
      dayChange = `<span class="${change < 0 ? 'down' : 'up'}">${change > 0 ? '+' : ''}${change.toFixed(2)}% vs previous day</span>`;
    }
    tooltip.innerHTML = `<span class="muted">${formatDate(point.date, true)}</span><b>${formatMoney(point.value)}</b>${dayChange}`;

    // Keep the tooltip inside the graph, so it never runs off the top or the sides
    tooltip.style.left = clamp(x, 80, width - 80) + 'px';
    tooltip.style.top = Math.max(y, 80) + 'px';

    guide.style.display = dot.style.display = tooltip.style.display = '';
  }

  function hideHover() {
    guide.style.display = dot.style.display = tooltip.style.display = 'none';
  }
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
  await deleteSession(chatId);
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
        <h3>What would you like to work on?</h3>
        <p>Talk through a money question, or start with one of these.</p>
        <div class="chat-starters">${CHAT_STARTERS.map(text => `<button type="button" data-starter>${escapeHtml(text)}</button>`).join('')}</div>
      </div>`;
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
    chat.title = text.length > 28 ? text.slice(0, 28) + '…' : text;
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

// view is 'home', 'coach', 'money', 'current', 'savings', 'investments', or 'support'
function showView(view) {
  document.querySelectorAll('.nav').forEach(button => {
    button.classList.toggle('on', button.dataset.view === view);
  });
  byId('home').hidden = view !== 'home';
  byId('coach').hidden = view !== 'coach';
  byId('money').hidden = view !== 'money';
  byId('current').hidden = view !== 'current';
  byId('savings').hidden = view !== 'savings';
  byId('investments').hidden = view !== 'investments';
  byId('support').hidden = view !== 'support';
  if (view === 'coach') renderMessages(); // scrolls to the latest message
  renderAll(); // graphs can only be sized while visible
}

const SAMPLE_TRANSACTIONS = [
  { description: 'Salary', date: '2026-12-20', type: 'incoming', amount: 3200.00 },
  { description: 'Supermarket', date: '2026-12-19', type: 'outgoing', amount: 84.50 },
  { description: 'Freelance refund', date: '2026-12-17', type: 'incoming', amount: 150.00 },
  { description: 'Electricity bill', date: '2026-12-15', type: 'outgoing', amount: 112.80 },
  { description: 'Coffee shop', date: '2026-12-14', type: 'outgoing', amount: 6.40 },
];

const SAMPLE_CURRENT_TRANSACTIONS = [
  { description: 'Employer Payroll', category: 'Income', date: '2026-12-20', status: 'Completed', type: 'incoming', amount: 3200.00 },
  { description: 'FreshMart Supermarket', category: 'Groceries', date: '2026-12-19', status: 'Completed', type: 'outgoing', amount: 84.50 },
  { description: 'Freelance Client Refund', category: 'Income', date: '2026-12-17', status: 'Completed', type: 'incoming', amount: 150.00 },
  { description: 'GridPower Energy', category: 'Bills & Utilities', date: '2026-12-15', status: 'Completed', type: 'outgoing', amount: 112.80 },
  { description: 'Corner Coffee Co.', category: 'Dining', date: '2026-12-14', status: 'Completed', type: 'outgoing', amount: 6.40 },
  { description: 'Metro Rail Pass', category: 'Transport', date: '2026-12-10', status: 'Completed', type: 'outgoing', amount: 68.00 },
  { description: 'City Apartments', category: 'Housing', date: '2026-12-01', status: 'Completed', type: 'outgoing', amount: 1100.00 },
  { description: 'Transfer to Savings', category: 'Savings', date: '2026-12-01', status: 'Completed', type: 'outgoing', amount: 500.00 },
];

const SAMPLE_CATEGORIES = [
  { name: 'Housing', amount: 1100.00 },
  { name: 'Savings transfer', amount: 500.00 },
  { name: 'Bills & Utilities', amount: 112.80 },
  { name: 'Groceries', amount: 84.50 },
  { name: 'Transport', amount: 68.00 },
  { name: 'Dining', amount: 6.40 },
];

const SAMPLE_SAVINGS_HISTORY = [
  { date: '2026-07-01', value: 5600.00 },
  { date: '2026-08-01', value: 6150.00 },
  { date: '2026-09-01', value: 6720.00 },
  { date: '2026-10-01', value: 7300.00 },
  { date: '2026-11-01', value: 7920.00 },
  { date: '2026-12-01', value: 8450.00 },
];

const SAMPLE_SAVINGS_TRANSACTIONS = [
  { description: 'Monthly auto-deposit', date: '2026-12-01', type: 'deposit', amount: 500.00 },
  { description: 'Interest paid (4.25% AER)', date: '2026-11-30', type: 'deposit', amount: 30.00 },
  { description: 'Car repair withdrawal', date: '2026-11-18', type: 'withdrawal', amount: 150.00 },
  { description: 'Monthly auto-deposit', date: '2026-11-01', type: 'deposit', amount: 500.00 },
  { description: 'Interest paid (4.25% AER)', date: '2026-10-31', type: 'deposit', amount: 26.50 },
  { description: 'Monthly auto-deposit', date: '2026-10-01', type: 'deposit', amount: 500.00 },
];

let activeTransactionFilter = 'all';
let activeCurrentFilter = 'all';
let activeSavingsFilter = 'all';
let activeHoldingSort = 'value';

function renderCurrentCategories() {
  const container = byId('currentCategories');
  if (!container) return;
  const totals = {};
  for (const tx of state.currentTransactions) {
    if (tx.type !== 'outgoing') continue;
    const cat = tx.category || 'Other';
    totals[cat] = (totals[cat] || 0) + Number(tx.amount);
  }
  const categories = Object.entries(totals)
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  if (categories.length === 0) {
    container.innerHTML = '<div class="muted">No spending categories yet.</div>';
    return;
  }

  const max = Math.max(...categories.map(c => c.amount), 1);
  container.innerHTML = categories.map(cat => `
    <div>
      <div class="category-row">
        <span>${escapeHtml(cat.name)}</span>
        <b>${formatMoney(cat.amount, 2)}</b>
      </div>
      <div class="category-bar">
        <div class="category-bar-fill" style="width: ${(cat.amount / max * 100).toFixed(1)}%;"></div>
      </div>
    </div>`).join('');
}

// Fills a list with transactions. filter is 'all' or one of the transaction types.
function renderTransactionList(listId, transactions, filter) {
  const list = byId(listId);
  if (!list) return;

  const filtered = filter === 'all' ? transactions : transactions.filter(tx => tx.type === filter);
  if (filtered.length === 0) {
    list.innerHTML = '<li class="muted">No transactions found.</li>';
    return;
  }

  list.innerHTML = filtered.map(tx => {
    const isMoneyIn = tx.type === 'incoming' || tx.type === 'deposit';
    const cls = isMoneyIn ? 'in' : 'out';
    const details = [tx.category, formatDate(tx.date, true)];
    if (tx.status !== 'Completed') details.push(tx.status); // only worth showing when it isn't done yet
    return `
      <li class="money-row">
        <span class="money-icon ${cls}" aria-hidden="true">${isMoneyIn ? '↓' : '↑'}</span>
        <span class="money-row-main"><b>${escapeHtml(tx.description)}</b><small>${escapeHtml(details.filter(Boolean).join(' · '))}</small></span>
        <b class="money-amount ${cls}">${isMoneyIn ? '+' : '-'}${formatMoney(tx.amount, 2)}</b>
      </li>`;
  }).join('');
}

function renderTransactions() {
  renderTransactionList('transactionHistory', state.currentTransactions.slice(0, 5), activeTransactionFilter);
}

function renderCurrentTransactions() {
  renderTransactionList('currentTransactionHistory', state.currentTransactions, activeCurrentFilter);
}

function renderSavingsTransactions() {
  renderTransactionList('savingsTransactionHistory', state.savingsTransactions, activeSavingsFilter);
}

function renderSavingsChart() {
  const container = byId('savingsChart');
  if (!container || SAMPLE_SAVINGS_HISTORY.length < 2) return;
  const first = SAMPLE_SAVINGS_HISTORY[0].value;
  const last = SAMPLE_SAVINGS_HISTORY[SAMPLE_SAVINGS_HISTORY.length - 1].value;
  const changeEl = byId('savingsChange');
  if (changeEl) {
    changeEl.outerHTML = changeBadge(percentChange(first, last)).replace('<span class="badge', '<span id="savingsChange" class="badge');
  }
  byId('savingsSince').textContent = 'since ' + formatDate(SAMPLE_SAVINGS_HISTORY[0].date, true);
  drawAccountChart(container, SAMPLE_SAVINGS_HISTORY);
}

function startApp() {
  document.querySelectorAll('.nav').forEach(button => {
    button.addEventListener('click', () => showView(button.dataset.view));
  });

  byId('talkItThroughBtn').addEventListener('click', () => showView('coach'));
  byId('accountCurrentCard').addEventListener('click', () => showView('current'));
  byId('accountSavingsCard').addEventListener('click', () => showView('savings'));
  byId('accountInvestmentCard').addEventListener('click', () => showView('investments'));

  byId('currentTxFilterButtons').addEventListener('click', event => {
    const filter = event.target.dataset.currentFilter;
    if (!filter) return;
    activeCurrentFilter = filter;
    byId('currentTxFilterButtons').querySelectorAll('button').forEach(button => {
      button.classList.toggle('on', button.dataset.currentFilter === filter);
    });
    renderCurrentTransactions();
  });

  byId('savingsTxFilterButtons').addEventListener('click', event => {
    const filter = event.target.dataset.savingsFilter;
    if (!filter) return;
    activeSavingsFilter = filter;
    byId('savingsTxFilterButtons').querySelectorAll('button').forEach(button => {
      button.classList.toggle('on', button.dataset.savingsFilter === filter);
    });
    renderSavingsTransactions();
  });

  byId('transactionFilterButtons').addEventListener('click', event => {
    const filter = event.target.dataset.txFilter;
    if (!filter) return;
    activeTransactionFilter = filter;
    byId('transactionFilterButtons').querySelectorAll('button').forEach(button => {
      button.classList.toggle('on', button.dataset.txFilter === filter);
    });
    renderTransactions();
  });

  byId('holdingSortButtons').addEventListener('click', event => {
    const sort = event.target.dataset.holdingSort;
    if (!sort) return;
    activeHoldingSort = sort;
    byId('holdingSortButtons').querySelectorAll('button').forEach(button => {
      button.classList.toggle('on', button.dataset.holdingSort === sort);
    });
    renderHoldings();
  });

  byId('rangeButtons').addEventListener('click', event => {
    if (event.target.dataset.range) setRange(event.target.dataset.range);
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
    if (deleteBtn && deleteBtn.dataset.deleteId) {
      event.stopPropagation();
      handleDeleteChat(deleteBtn.dataset.deleteId);
      return;
    }
    const item = event.target.closest('.chat-item');
    if (item && item.dataset.chatId) switchChat(item.dataset.chatId);
  });

  let resizeFrame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(renderAll);
  });

  renderCashFlow();
  renderTransactions();
  renderCurrentCategories();
  renderCurrentTransactions();
  renderSavingsTransactions();
  renderSavingsChart();
  createChat();
  loadDashboardData();
}

const byId = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const clamp = (number, min, max) => Math.min(Math.max(number, min), max);
const percentChange = (from, to) => (to / from - 1) * 100;

// 375285 -> "$ 375,285"   (decimals = 2 -> "$ 375,285.00")
function formatMoney(value, decimals = 0) {
  return '$ ' + value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

const gainClass = gain => gain < 0 ? 'down' : 'up';

// 12.5 -> "+$ 12.50", -12.5 -> "-$ 12.50"
function formatSignedMoney(value) {
  return (value < 0 ? '-' : '+') + formatMoney(Math.abs(value), 2);
}

// 12.5 -> "+12.50%", -12.5 -> "-12.50%"
function formatSignedPercent(value) {
  return (value < 0 ? '-' : '+') + Math.abs(value).toFixed(2) + '%';
}

// 375285 -> "$375K" (for the graph axis)
function formatCompactMoney(value) {
  return value >= 10000 ? '$' + Math.round(value / 1000) + 'K' : '$' + Math.round(value);
}

// '2026-12-14' -> "Dec 14" or, with the year, "Dec 14, 2026"
function formatDate(isoDate, includeYear) {
  const options = { month: 'short', day: 'numeric' };
  if (includeYear) options.year = 'numeric';
  return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-US', options);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
}

// Creates an SVG element, sets its attributes, optionally sets its text and adds it to a parent.
function svgEl(tag, attributes, parent, text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const name in attributes) element.setAttribute(name, attributes[name]);
  if (text !== undefined) element.textContent = text;
  if (parent) parent.appendChild(element);
  return element;
}

startApp();