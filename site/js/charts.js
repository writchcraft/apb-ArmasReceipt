import { h, s } from './dom.js';
import { formatPeriod } from './format.js';

const HEIGHT = 240;
const MARGIN = { top: 26, right: 12, bottom: 28, left: 56 };
const MAX_COLUMN = 24;

/** Round steps for an axis: 1, 2, 2.5 or 5 times a power of ten. */
export function axisTicks(low, high, target = 4) {
  const rough = (high - low || high || 1) / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough);
  const start = Math.floor(low / step) * step;
  const ticks = [start];
  do ticks.push(start + ticks.length * step); while (ticks.at(-1) < high);
  return { ticks, step };
}

function frame({ host, label, ticks, step, formatTick }) {
  const width = Math.max(host.clientWidth, 260);
  const right = width - MARGIN.right;
  const bottom = HEIGHT - MARGIN.bottom;
  const low = ticks[0];
  const high = ticks.at(-1);
  const y = (value) => bottom - ((value - low) / (high - low)) * (bottom - MARGIN.top);

  const svg = s('svg', { width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img', 'aria-label': label });
  ticks.forEach((tick, index) => {
    svg.append(
      s('line', { class: index ? 'grid' : 'axis', x1: MARGIN.left, x2: right, y1: y(tick), y2: y(tick) }),
      s('text', { class: 'tick', x: MARGIN.left - 8, y: y(tick) + 4, 'text-anchor': 'end' }, formatTick(tick, step)),
    );
  });

  const tooltip = h('div', { className: 'tooltip', hidden: true });
  host.replaceChildren(svg, tooltip);

  // The hit area is larger than the mark and also works with touch.
  const addHover = (hit, mark, x, top, lines) => {
    const show = () => {
      mark.classList.add('is-active');
      tooltip.replaceChildren(...lines.map((line, i) => h(i ? 'span' : 'strong', {}, line)));
      tooltip.hidden = false;
      const half = tooltip.offsetWidth / 2;
      tooltip.style.left = `${Math.min(Math.max(x, half), width - half)}px`;
      const above = top - tooltip.offsetHeight - 10;
      tooltip.style.top = `${above < 0 ? top + 14 : above}px`;
    };
    const hide = () => {
      mark.classList.remove('is-active');
      tooltip.hidden = true;
    };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('pointerleave', hide);
  };

  return { svg, y, right, bottom, addHover };
}

/** Draws as many evenly spaced labels as fit. */
function xLabels(svg, labels, right, bottom, minGap) {
  let lastX = -Infinity;
  for (const { x, text } of labels) {
    if (x - lastX < minGap || x + 28 > right + MARGIN.right) continue;
    svg.append(s('text', { class: 'tick', x, y: bottom + 19, 'text-anchor': 'middle' }, text));
    lastX = x;
  }
}

/**
 * @param {HTMLElement} host
 * @param {{ value: number, axisLabel: string, tooltip: string[] }[]} columns
 */
export function columnChart(host, columns, { label, formatTick, formatValue }) {
  const highest = Math.max(...columns.map((column) => column.value));
  const { svg, y, right, bottom, addHover } = frame({ host, label, formatTick, ...axisTicks(0, highest) });
  const slot = (right - MARGIN.left) / columns.length;
  const width = Math.min(MAX_COLUMN, Math.max(slot - 2, 1));
  const center = (index) => MARGIN.left + slot * (index + 0.5);
  const peak = columns.findIndex((column) => column.value === highest);

  columns.forEach((column, index) => {
    const x = center(index) - width / 2;
    const top = y(column.value);
    const radius = Math.min(4, width / 2, bottom - top);
    const mark = s('path', {
      class: 'column',
      d: `M${x},${bottom}V${top + radius}q0,${-radius} ${radius},${-radius}h${width - 2 * radius}q${radius},0 ${radius},${radius}V${bottom}Z`,
    });
    const hit = s('rect', { class: 'hit', x: MARGIN.left + slot * index, y: MARGIN.top, width: slot, height: bottom - MARGIN.top });
    addHover(hit, mark, center(index), top, column.tooltip);
    svg.append(mark, hit);
  });

  svg.append(s('text', { class: 'value', x: Math.min(Math.max(center(peak), MARGIN.left + 24), right - 24), y: y(highest) - 7, 'text-anchor': 'middle' }, formatValue(highest)));
  xLabels(svg, columns.map((column, index) => ({ x: center(index), text: column.axisLabel })), right, bottom, 68);
}

/**
 * @param {HTMLElement} host
 * @param {{ date: string, value: number, tooltip: string[] }[]} points
 * @param {{ average: number, event?: { date: string, label: string } }} options  event: a labelled vertical line
 */
export function dotChart(host, points, { label, formatTick, average, event }) {
  const values = points.map((point) => point.value);
  const { svg, y, right, bottom, addHover } = frame({
    host, label, formatTick, ...axisTicks(Math.min(...values) * 0.97, Math.max(...values) * 1.02),
  });

  const times = points.map((point) => Date.parse(point.date));
  const first = Math.min(...times);
  const last = Math.max(...times);
  const left = MARGIN.left + 14;
  const end = right - 14;
  const x = (time) => (last === first ? (left + end) / 2 : left + ((time - first) / (last - first)) * (end - left));

  svg.append(s('line', { class: 'reference', x1: MARGIN.left, x2: right, y1: y(average), y2: y(average) }));

  if (event) {
    const eventX = x(Date.parse(event.date));
    svg.append(
      s('line', { class: 'event', x1: eventX, x2: eventX, y1: MARGIN.top - 4, y2: bottom }),
      s('text', { class: 'value', x: Math.min(Math.max(eventX, MARGIN.left + 28), right - 28), y: MARGIN.top - 10, 'text-anchor': 'middle' }, event.label),
    );
  }

  const marks = points.map((point, index) => {
    const cx = x(times[index]);
    const cy = y(point.value);
    const mark = s('circle', { class: 'dot', cx, cy, r: 5 });
    const hit = s('circle', { class: 'hit', cx, cy, r: 14 });
    addHover(hit, mark, cx, cy - 4, point.tooltip);
    return [mark, hit];
  });
  svg.append(...marks.map(([mark]) => mark), ...marks.map(([, hit]) => hit));

  const labelCount = last === first ? 1 : Math.max(2, Math.min(5, Math.floor((end - left) / 110)));
  const seen = new Set();
  for (let i = 0; i < labelCount; i += 1) {
    const time = labelCount === 1 ? first : first + ((last - first) * i) / (labelCount - 1);
    const text = formatPeriod(new Date(time).toISOString().slice(0, 10), 'month', 'short');
    if (seen.has(text)) continue;
    seen.add(text);
    svg.append(s('text', { class: 'tick', x: Math.min(Math.max(x(time), MARGIN.left + 24), right - 26), y: bottom + 19, 'text-anchor': 'middle' }, text));
  }
}
