// Everything that draws: banknote linework, balance and price charts, the flow of money in and out.
// Loaded before app.js. Colours come from the stylesheet, so the charts follow the theme.

const clamp = (number, min, max) => Math.min(Math.max(number, min), max);

// Creates an SVG element, sets its attributes, optionally sets its text and adds it to a parent.
function svgEl(tag, attributes, parent, text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const name in attributes) element.setAttribute(name, attributes[name]);
  if (text !== undefined) element.textContent = text;
  if (parent) parent.appendChild(element);
  return element;
}

/* ---------- Banknote linework ---------- */

// Each account has its own engraving, the way each denomination does. An engraving is a set of
// woven bands: strands of the same wave, each shifted a little, between an inner and outer radius.
// lobes and swell bend the whole thing from a circle into a flower.
const ENGRAVINGS = {
  current: { lobes: 8, swell: 0.07, bands: [
    { inner: 0.2, outer: 0.5, waves: 8, strands: 10 }, { inner: 0.5, outer: 0.72, waves: 24, strands: 6 }, { inner: 0.72, outer: 0.93, waves: 16, strands: 9 }] },
  savings: { lobes: 12, swell: 0.04, bands: [
    { inner: 0.16, outer: 0.62, waves: 6, strands: 14 }, { inner: 0.62, outer: 0.76, waves: 36, strands: 4 }, { inner: 0.76, outer: 0.96, waves: 12, strands: 10 }] },
  investments: { lobes: 5, swell: 0.11, bands: [
    { inner: 0.12, outer: 0.42, waves: 10, strands: 8 }, { inner: 0.42, outer: 0.7, waves: 15, strands: 10 }, { inner: 0.7, outer: 0.89, waves: 30, strands: 6 }] },
  mark: { lobes: 6, swell: 0.08, bands: [{ inner: 0.22, outer: 0.92, waves: 6, strands: 4 }] },
};

// Returns the path of an engraving centred on 0,0.
function engravingPath({ lobes, swell, bands }, radius) {
  let path = '';
  for (const { inner, outer, waves, strands } of bands) {
    const steps = Math.max(waves * 14, 150);
    for (let strand = 0; strand < strands; strand++) {
      for (let step = 0; step < steps; step++) {
        const angle = step / steps * Math.PI * 2;
        const wave = Math.sin(waves * angle + strand / strands * Math.PI * 2);
        const r = radius * ((inner + outer) / 2 + (outer - inner) / 2 * wave) * (1 + swell * Math.cos(lobes * angle));
        path += `${step === 0 ? 'M' : 'L'}${(r * Math.cos(angle)).toFixed(1)} ${(r * Math.sin(angle)).toFixed(1)}`;
      }
      path += 'Z';
    }
  }
  return path;
}

// Fills every <svg data-engraving="name"> that hasn't been drawn yet.
function drawEngravings(root = document) {
  root.querySelectorAll('svg[data-engraving]:not([viewBox])').forEach(svg => {
    svg.setAttribute('viewBox', '-100 -100 200 200');
    svg.setAttribute('aria-hidden', 'true');
    svgEl('path', { d: engravingPath(ENGRAVINGS[svg.dataset.engraving], 99), class: 'engraving' }, svg);
  });
}

/* ---------- Shared chart parts ---------- */

// 1, 2, 2.5 or 5 times a power of ten: gives gridlines on round numbers.
function niceStep(span, count) {
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 2.5, 5, 10].find(size => size * power >= rough) * power;
}

function createTooltip(container) {
  const element = document.createElement('div');
  element.className = 'tooltip';
  element.hidden = true;
  container.appendChild(element);
  return {
    show(html, x, y) {
      element.innerHTML = html;
      element.hidden = false;
      const half = element.offsetWidth / 2;
      element.style.left = clamp(x, half, Math.max(container.clientWidth - half, half)) + 'px';
      const above = y - element.offsetHeight - 14;
      element.style.top = (above < 0 ? y + 18 : above) + 'px';
    },
    hide() { element.hidden = true; },
  };
}

/* ---------- Line chart ---------- */

// points: [{ date, value }], one per equal step along the x axis.
// options:
//   height     in pixels
//   stepped    balances jump on the day money moves, so draw steps from a zero baseline
//   reference  { value, label } dashed line to compare against
//   markers    [{ date, label }] things that happened on a date
//   describe   (point, previousPoint) => tooltip HTML
//   label      what a screen reader hears
function drawLineChart(container, points, { height = 320, stepped = false, reference, markers = [], describe, label }) {
  container.innerHTML = '';
  const width = container.clientWidth;
  if (width === 0 || points.length < 2) return;

  const margin = { left: 66, right: 8, top: 26, bottom: 30 };
  const plotRight = width - margin.right;
  const baseline = height - margin.bottom;

  // --- Scales ---
  const values = points.map(point => point.value).concat(reference ? [reference.value] : []);
  const highest = Math.max(...values);
  const lowest = stepped ? Math.min(0, ...values) : Math.min(...values);
  const gridStep = niceStep(highest - lowest || 1, height > 300 ? 4 : 3);
  const minValue = Math.floor(lowest / gridStep) * gridStep;
  const maxValue = Math.ceil(highest / gridStep) * gridStep;
  const xAt = index => margin.left + (plotRight - margin.left) * index / (points.length - 1);
  const yAt = value => margin.top + (baseline - margin.top) * (1 - (value - minValue) / (maxValue - minValue || 1));

  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', tabindex: 0, 'aria-label': label }, container);

  // --- Gridlines with their values on the left ---
  for (let value = minValue; value <= maxValue + gridStep / 2; value += gridStep) {
    svgEl('line', { x1: margin.left, x2: plotRight, y1: yAt(value), y2: yAt(value), class: 'grid-line' }, svg);
    svgEl('text', { x: 0, y: yAt(value) + 5, class: 'axis' }, svg, formatMoney(value));
  }

  // --- Dates: over many months the year matters more than the day ---
  const spansYears = Date.parse(points[points.length - 1].date) - Date.parse(points[0].date) > 300 * 86400000;
  const labelCount = clamp(Math.floor(width / 110), 2, Math.min(7, points.length));
  for (let n = 0; n < labelCount; n++) {
    const index = Math.round((points.length - 1) * n / (labelCount - 1));
    const anchor = n === 0 ? 'start' : n === labelCount - 1 ? 'end' : 'middle';
    svgEl('text', { x: xAt(index), y: height - 6, 'text-anchor': anchor, class: 'axis' }, svg,
      spansYears ? formatMonth(points[index].date) : formatDate(points[index].date));
  }

  // --- The line ---
  let line = `M${xAt(0)} ${yAt(points[0].value)}`;
  for (let i = 1; i < points.length; i++) {
    line += stepped ? `H${xAt(i).toFixed(1)}V${yAt(points[i].value).toFixed(1)}` : `L${xAt(i).toFixed(1)} ${yAt(points[i].value).toFixed(1)}`;
  }
  if (stepped) svgEl('path', { d: `${line}V${baseline}H${xAt(0)}Z`, class: 'area' }, svg);

  if (reference) {
    const y = yAt(reference.value);
    svgEl('line', { x1: margin.left, x2: plotRight, y1: y, y2: y, class: 'reference' }, svg);
    svgEl('text', { x: plotRight, y: y + 17, 'text-anchor': 'end', class: 'chart-label' }, svg, reference.label);
  }
  svgEl('path', { d: line, class: 'line', pathLength: 1 }, svg);

  // --- Markers, labelled only where the label has room ---
  let labelledUpTo = -Infinity;
  for (const marker of markers) {
    const index = points.findIndex(point => point.date >= marker.date);
    if (index < 0 || marker.date < points[0].date) continue;
    const x = xAt(index);
    const y = yAt(points[index].value);
    const progress = `--at: ${(index / (points.length - 1)).toFixed(2)}`; // appears as the line reaches it
    svgEl('circle', { cx: x, cy: y, r: 5, class: 'marker', style: progress }, svg);
    const half = marker.label.length * 5 + 2;
    const labelX = clamp(x, margin.left + half, plotRight - half);
    if (labelX - half < labelledUpTo) continue;
    // Clear the stretch of line the label spans, on whichever side is nearer to the marker
    const nearby = points.map((point, i) => i).filter(i => Math.abs(xAt(i) - labelX) <= half + 4).map(i => yAt(points[i].value));
    const above = Math.min(...nearby, y) - 13;
    const below = Math.max(...nearby, y) + 24;
    const labelY = above > 12 && y - above <= below - y ? above : below;
    svgEl('text', { x: labelX, y: labelY, 'text-anchor': 'middle', class: 'chart-label', style: progress }, svg, marker.label);
    labelledUpTo = labelX + half;
  }

  const last = points.length - 1;
  svgEl('circle', { cx: xAt(last), cy: yAt(points[last].value), r: 6, class: 'pulse' }, svg);
  svgEl('circle', { cx: xAt(last), cy: yAt(points[last].value), r: 6, class: 'dot end' }, svg);

  // --- Hover, touch and arrow keys ---
  const guide = svgEl('line', { y1: margin.top, y2: baseline, class: 'guide' }, svg);
  const dot = svgEl('circle', { r: 6, class: 'dot' }, svg);
  const tooltip = createTooltip(container);
  let focused = last;
  hide();

  function show(index) {
    focused = clamp(index, 0, last);
    const point = points[focused];
    const x = xAt(focused);
    const y = yAt(point.value);
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    guide.style.display = dot.style.display = '';
    tooltip.show(describe(point, points[focused - 1]), x, y);
  }
  function hide() {
    guide.style.display = dot.style.display = 'none';
    tooltip.hide();
  }

  svg.addEventListener('pointermove', event => {
    const x = event.clientX - svg.getBoundingClientRect().left;
    show(Math.round((x - margin.left) / (plotRight - margin.left) * last));
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', event => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    show(focused + move);
  });
}

/* ---------- Money in and out ---------- */

// One bar for everything that came in, splitting into a ribbon for each place it went.
// Every height is to the same scale, so a ribbon's thickness is its amount.
// sources and uses: [{ name, amount, kind, items: [{ name, date, amount }] }], adding up to the same total.
function drawFlow(container, sources, uses, label) {
  container.innerHTML = '';
  const width = container.clientWidth;
  const total = sources.reduce((sum, source) => sum + source.amount, 0);
  if (width === 0 || total === 0) return;

  const isNarrow = width < 640;
  const BAR = 12;
  const GAP = 14;     // between destinations
  const ROW = 44;     // room a two-line label needs
  const scale = (isNarrow ? 240 : 300) / total;
  const leftX = isNarrow ? 98 : Math.max(...sources.map(source => source.name.length)) * 8 + 14;
  const rightX = width - (isNarrow ? 122 : 190);

  // --- Where everything sits. Small amounts still get a full row for their label ---
  const place = (items, gap, row) => {
    let y = 0;
    const placed = items.map(item => {
      const size = item.amount * scale;
      const slot = Math.max(size, row);
      const spot = { ...item, size, top: y + (slot - size) / 2, middle: y + slot / 2 };
      y += slot + gap;
      return spot;
    });
    return { placed, height: y - gap };
  };
  const right = place(uses, GAP, ROW);
  const left = place(sources, 2, 0);
  const height = Math.ceil(Math.max(right.height, left.height)) + 16;
  const shiftLeft = (height - left.height) / 2;
  const shiftRight = (height - right.height) / 2;

  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'group', 'aria-label': label }, container);
  const tooltip = createTooltip(container);

  function addGroup(item, className, x, y) {
    const group = svgEl('g', { class: `flow ${className}`, tabindex: 0, role: 'img', 'aria-label': `${item.name}, ${formatMoney(item.amount, 2)}` }, svg);
    const payments = item.items.slice(0, 6).map(payment =>
      `<span>${formatDate(payment.date)}: ${escapeHtml(payment.name)}, ${formatMoney(payment.amount, 2)}</span>`).join('');
    const more = item.items.length > 6 ? `<span>and ${item.items.length - 6} more</span>` : '';
    const show = () => tooltip.show(
      `<span>${escapeHtml(item.name)}</span><b>${formatMoney(item.amount, 2)}</b><span>${(item.amount / total * 100).toFixed(1)}% of money in</span>${payments}${more}`, x, y);
    group.addEventListener('pointerenter', show);
    group.addEventListener('focus', show);
    group.addEventListener('pointerleave', tooltip.hide);
    group.addEventListener('blur', tooltip.hide);
    return group;
  }

  // Name over amount, centred on y. Long names wrap on narrow screens.
  function addLabel(group, item, x, y, anchor) {
    const lines = isNarrow ? wrapWords(item.name, 13) : [item.name];
    const first = y - (lines.length - 1) * 9.5 - 4;
    lines.forEach((line, i) => svgEl('text', { x, y: first + i * 19, 'text-anchor': anchor, class: 'flow-name' }, group, line));
    svgEl('text', { x, y: first + lines.length * 19, 'text-anchor': anchor, class: 'flow-amount' }, group, formatMoney(item.amount, 2));
    return { top: first - 15, bottom: first + lines.length * 19 + 5 };
  }

  // --- Where it went: ribbons leave the bar in the same order they arrive ---
  let leaves = shiftLeft;
  const startX = leftX + BAR + 2;
  const middleX = (startX + rightX) / 2;
  for (const [i, use] of right.placed.entries()) {
    const y = use.middle + shiftRight;
    const thickness = Math.max(use.size, 1.5);
    const group = addGroup(use, use.kind, middleX, Math.min(y, leaves + use.size / 2));
    const top = y - thickness / 2;
    group.style.setProperty('--i', i);
    svgEl('path', {
      d: `M${startX} ${leaves}C${middleX} ${leaves} ${middleX} ${top} ${rightX - 2} ${top}V${top + thickness}C${middleX} ${top + thickness} ${middleX} ${leaves + thickness} ${startX} ${leaves + thickness}Z`,
      class: 'ribbon',
    }, group);
    // Dots travelling along the ribbon, in as many lanes as it has room for
    const lanes = use.size < 5 ? 0 : clamp(Math.round(use.size / 40), 1, 4);
    const dots = svgEl('g', { class: 'lanes' }, group);
    for (let lane = 0; lane < lanes; lane++) {
      const across = (lane + 0.5) / lanes * use.size;
      svgEl('path', {
        d: `M${startX} ${leaves + across}C${middleX} ${leaves + across} ${middleX} ${top + across} ${rightX - 2} ${top + across}`,
        class: 'lane', style: `animation-delay: ${-(lane * 1.7 + i * 0.9).toFixed(1)}s`,
      }, dots);
    }
    svgEl('rect', { x: rightX, y: y - Math.max(use.size, 3) / 2, width: BAR, height: Math.max(use.size, 3), rx: Math.min(3, use.size / 2), class: 'node' }, group);
    svgEl('rect', { x: rightX, y: y - ROW / 2, width: width - rightX, height: ROW, fill: 'transparent' }, group);
    addLabel(group, use, rightX + BAR + 10, y, 'start');
    leaves += use.size;
  }

  // --- Where it came from. Labels sit beside their part of the bar, pushed down if they would touch ---
  let free = -Infinity;
  for (const source of left.placed) {
    const y = source.top + shiftLeft;
    const group = addGroup(source, 'source', leftX, y + source.size / 2);
    svgEl('rect', { x: leftX, y, width: BAR, height: Math.max(source.size, 2), rx: Math.min(3, source.size / 2), class: 'node' }, group);
    const lineCount = isNarrow ? wrapWords(source.name, 13).length : 1;
    const middle = Math.max(y + source.size / 2, free + lineCount * 9.5 + 10);
    free = addLabel(group, source, leftX - 10, middle, 'end').bottom;
  }
  // A label pushed past the bottom of a short chart still needs room
  if (free > height) {
    svg.setAttribute('height', free + 4);
    svg.setAttribute('viewBox', `0 0 ${width} ${free + 4}`);
  }
}

function wrapWords(text, longest) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines[lines.length - 1];
    if (line && line.length + word.length + 1 > longest) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return lines;
}
