// Everything that moves and needs JavaScript. The animations themselves are in styles.css.
// Loaded before app.js. People who ask their device for less motion get none of it.

const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Charts and lists that play in ---------- */

// Charts and lists are redrawn whenever data arrives or the window changes, which would restart
// their animations every time. So each one remembers when it started, and a redraw carries on from there.
const plays = new WeakMap(); // container -> { key, start }, start is null until it has been scrolled to
let visit = 0;               // goes up each time a page is opened, so that it plays again

const inView = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    inView.unobserve(target);
    plays.get(target).start = performance.now();
    target.classList.remove('waiting');
  }
}, { threshold: 0.15 });

// Call after drawing into a container. It plays again when content changes, such as a different filter.
// Animate what is inside, never the container: hidden by its own animation, it would never count as in view.
function playIn(container, content = '') {
  const key = `${visit} ${content}`;
  let play = plays.get(container);
  if (play?.key !== key) {
    play = { key, start: null };
    plays.set(container, play);
    inView.unobserve(container);
    inView.observe(container);
  }
  const elapsed = play.start === null ? 0 : performance.now() - play.start;
  container.classList.toggle('waiting', play.start === null);
  container.style.setProperty('--elapsed', `${Math.round(elapsed)}ms`);
}

/* ---------- Figures that count ---------- */

const figures = new WeakMap(); // element -> { target, shown, frame }

// Shows an amount in every element that matches, counting from the amount shown before.
// A null value shows a dash.
function showFigure(selector, value, format) {
  document.querySelectorAll(selector).forEach(element => {
    const figure = figures.get(element) || { target: null, shown: 0 };
    if (figure.target === value && value !== null) return;
    cancelAnimationFrame(figure.frame);
    figure.target = value;
    figures.set(element, figure);

    const isVisible = element.offsetParent !== null;
    element.textContent = value === null ? '—' : format(value);
    if (value === null || !isVisible || lessMotion.matches) {
      figure.shown = value ?? 0;
      return;
    }

    // Hold the final width, so that nothing beside the figure shifts while it counts
    element.style.minWidth = `${Math.ceil(element.getBoundingClientRect().width)}px`;
    const from = figure.shown;
    const start = performance.now();
    const step = now => {
      const progress = Math.min(Math.max(now - start, 0) / 1000, 1);
      figure.shown = progress === 1 ? value : from + (value - from) * (1 - (1 - progress) ** 4);
      element.textContent = format(figure.shown);
      if (progress < 1) figure.frame = requestAnimationFrame(step);
      else element.style.minWidth = '';
    };
    step(start);
  });
}

/* ---------- Menu highlight ---------- */

// Slides the highlight to the open page
function moveNavHighlight() {
  const link = document.querySelector('.nav[aria-current]');
  const highlight = document.getElementById('navHighlight');
  highlight.style.width = `${link.offsetWidth}px`;
  highlight.style.height = `${link.offsetHeight}px`;
  highlight.style.translate = `${link.offsetLeft}px ${link.offsetTop}px`;
}

/* ---------- Home rosette ---------- */

// The three layers drift by different amounts as the pointer moves, so the pattern between them changes
function followPointer(area) {
  area.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || lessMotion.matches) return;
    const box = area.getBoundingClientRect();
    area.style.setProperty('--px', ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
    area.style.setProperty('--py', ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
  });
  area.addEventListener('pointerleave', () => {
    area.style.setProperty('--px', 0);
    area.style.setProperty('--py', 0);
  });
}
