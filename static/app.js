URL_BASE = "http://127.0.0.1:5000"

// Daily account value, oldest first: [{ date: '2026-12-14', value: 375285 }, ...]
async function fetchAccountHistory() {
  // Real version:
  //   const response = await fetch('/api/account-history');
  //   return await response.json();
  return SAMPLE_HISTORY;
}

// The stocks the user owns: [{ ticker: 'AAPL', name: 'Apple Inc.', shares: 40, price: 195.3 }, ...]
// "shares" is how many the user holds, "price" is the current price of one share.
async function fetchHoldings() {
  try {
    const request = await fetch(URL_BASE + "/data/fetch", {
      method: "POST",
      mode: "cors",
      headers : {
        "Content-Type" : "application/json",
      },
      body: JSON.stringify("investments.json"),
    });
    const result = await request.json();

    const parsed = JSON.parse(JSON.stringify(result));
    console.log(parsed)
    return parsed.result;
  } catch (error) {
    console.error(error);
    await wait(800);
    return 'This is a placeholder reply. Connect sendChatMessage() to your AI backend.';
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

// Sends the user's chat message to your AI and returns its reply as a string.
async function sendChatMessage(text) {
  try {
    const request = await fetch(URL_BASE + "/api/chat", {
      method: "POST",
      mode: "cors",
      headers : {
        "Content-Type" : "application/json",
      },
      body: JSON.stringify(text),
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

const state = {
  user: { name: '', role: '' },
  history: [],      // [{ date, value }]
  holdings: [],     // [{ ticker, name, shares, price }]
  range: '1Y',      // selected graph range
};

function setUser(user) {
  state.user = user;
  renderUser();
}

function setAccountHistory(history) {
  state.history = history;
  renderAccount();
}

function setHoldings(holdings) {
  state.holdings = holdings;
  renderHoldings();
}

function setRange(range) {
  state.range = range;
  renderAccount();
}

// Fetches everything from the backend and shows it.
async function loadDashboardData() {
  try {
    setUser(await fetchUser());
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
}

function renderUser() {
  const { name, role } = state.user;
  byId('userName').textContent = name;
  byId('userRole').textContent = role;
  byId('userInitials').textContent = name.split(' ').map(word => word[0]).join('');
}

function renderAccount() {
  renderRangeButtons();
  if (state.history.length === 0) return;

  const visiblePoints = state.history.slice(-RANGES[state.range]);
  const first = visiblePoints[0].value;
  const last = visiblePoints[visiblePoints.length - 1].value;

  byId('accountValue').textContent = formatMoney(last);
  byId('accountChange').innerHTML = changeBadge(percentChange(first, last)) +
    ` <span class="muted">${state.range === 'ALL' ? 'all time' : 'past ' + state.range}</span>`;

  drawAccountChart(byId('accountChart'), visiblePoints);
}

function renderRangeButtons() {
  byId('rangeButtons').innerHTML = Object.keys(RANGES).map(range =>
    `<button class="${range === state.range ? 'on' : ''}" data-range="${range}">${range}</button>`
  ).join('');
}

function renderHoldings() {
  byId('holdings').innerHTML = state.holdings.map(stock => `
    <tr>
      <td>${escapeHtml(stock.name)}<small>${escapeHtml(stock.ticker)}</small></td>
      <td class="num">${stock.volume}</td>
      <td class="num">${formatMoney(stock.price_of_purchase, 2)}</td>
      <td class="num"><b>${formatMoney(stock.volume * stock.price_of_purhcase, 2)}</b></td>
    </tr>`).join('');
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
  const labelCount = Math.min(6, points.length);
  for (let n = 0; n < labelCount; n++) {
    const index = Math.round((points.length - 1) * n / (labelCount - 1));
    svgEl('text', { x: xAt(index), y: CHART_HEIGHT - 8, 'text-anchor': 'middle' }, svg, formatDate(points[index].date, false));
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
    const index = Math.round((mouseX - left) / plotSAMPLE_HOLDINGSWidth * (points.length - 1));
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

let isWaitingForReply = false;

// Adds a message bubble. role is 'user' or 'ai'. Returns the bubble element.
function addMessage(role, text) {
  const bubble = document.createElement('div');
  bubble.className = `message ${role}`;
  bubble.textContent = text;

  const messages = byId('messages');
  messages.appendChild(bubble);
  messages.scrollTop = messages.scrollHeight;
  return bubble;
}

async function handleChatSubmit(event) {
  event.preventDefault();

  const input = byId('chatInput');
  const text = input.value.trim();
  if (!text || isWaitingForReply) return;

  input.value = '';
  addMessage('user', text);

  isWaitingForReply = true;
  const placeholder = addMessage('ai', 'Typing…');
  placeholder.classList.add('typing');

  try {
    placeholder.textContent = await sendChatMessage(text);
  } catch (error) {
    console.error('Chat request failed:', error);
    placeholder.textContent = 'Sorry, something went wrong. Please try again.';
  }

  placeholder.classList.remove('typing');
  isWaitingForReply = false;
  byId('messages').scrollTop = byId('messages').scrollHeight;
  input.focus();
}

// view is 'dashboard' or 'chat'
function showView(view) {
  document.querySelectorAll('.nav').forEach(button => {
    button.classList.toggle('on', button.dataset.view === view);
  });
  byId('dashboard').hidden = view !== 'dashboard';
  byId('chat').hidden = view !== 'chat';
  renderAll(); // the graph can only be sized while it is visible
}

function startApp() {
  document.querySelectorAll('.nav').forEach(button => {
    button.addEventListener('click', () => showView(button.dataset.view));
  });

  byId('rangeButtons').addEventListener('click', event => {
    if (event.target.dataset.range) setRange(event.target.dataset.range);
  });

  byId('chatForm').addEventListener('submit', handleChatSubmit);

  let resizeFrame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(renderAll);
  });

  addMessage('ai', 'Hi! I’m your portfolio assistant. Ask me about your stocks or your account value.');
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


const SAMPLE_USER = { name: 'John Doe', role: 'Admin' };

const SAMPLE_HOLDINGS = [
  // { ticker: 'AAPL', name: 'Apple Inc.', shares: 40, price: 195.3 },
  // { ticker: 'MSFT', name: 'Microsoft Corp.', shares: 25, price: 410.75 },
  // { ticker: 'GOOGL', name: 'Alphabet Inc.', shares: 60, price: 152.4 },
  // { ticker: 'AMZN', name: 'Amazon.com Inc.', shares: 35, price: 178.9 },
  // { ticker: 'NVDA', name: 'NVIDIA Corp.', shares: 18, price: 875.2 },
  // { ticker: 'DIS', name: 'Walt Disney Co.', shares: 50, price: 112.6 },
];

// 365 days of made-up values that end on today's date and at $375,285
const SAMPLE_HISTORY = (() => {
  const days = 365;
  const endDate = new Date('2026-12-14T00:00:00');
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  let value = 100;
  const raw = [];
  for (let i = 0; i < days; i++) {
    value *= 1 + 0.0035 + (random() - 0.5) * 0.03;
    raw.push(value);
  }

  return raw.map((v, i) => {
    const date = new Date(endDate);
    date.setDate(endDate.getDate() - (days - 1 - i));
    return { date: date.toLocaleDateString('en-CA'), value: Math.round(v / raw[days - 1] * 375285) };
  });
})();

startApp();