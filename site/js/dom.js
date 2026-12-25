// Small helpers that build elements. Text always goes in as text, never as
// HTML, because item names come from whatever was pasted.

function append(element, children) {
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) element.append(child);
  }
  return element;
}

export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else if (key in element) element[key] = value;
    else element.setAttribute(key, value);
  }
  return append(element, children);
}

export function s(tag, attributes = {}, ...children) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return append(element, children);
}

/**
 * @param {{ label: string, value: (row: object) => string, number?: boolean }[]} columns
 * @param {object[]} rows
 */
export function table(columns, rows) {
  const cellClass = (column) => (column.number ? 'number' : '');
  return h('div', { className: 'table-scroll', tabIndex: 0 },
    h('table', {},
      h('thead', {}, h('tr', {},
        columns.map((column) => h('th', { scope: 'col', className: cellClass(column) }, column.label)))),
      h('tbody', {}, rows.map((row) => h('tr', {},
        columns.map((column) => h('td', { className: cellClass(column) }, column.value(row))))))));
}
