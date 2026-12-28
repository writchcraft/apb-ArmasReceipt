// Draws the receipt as a picture to share. It copies the text and colours of
// the receipt on the page, so the two cannot disagree. No item names are on it.
const WIDTH = 420;
const SCALE = 3;
const EDGE = 24; // page colour around the paper
const PADDING = 28;
const TOOTH = 12;
const ADDRESS = 'writchcraft.github.io/apb-ArmasReceipt';

const LEFT = EDGE + PADDING;
const RIGHT = WIDTH - EDGE - PADDING;

const FONTS = {
  brand: '600 20px "Barlow Condensed"',
  title: '600 24px "Barlow Condensed"',
  total: '600 78px "Barlow Condensed"',
  text: '400 17px Barlow',
  strong: '600 17px Barlow',
  small: '400 15px Barlow',
};

function wrap(context, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (context.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Lists what to draw, from top to bottom, and how tall it gets. */
function layOut(context, receipt) {
  const style = getComputedStyle(receipt);
  const ink = style.color;
  const muted = getComputedStyle(receipt.querySelector('.receipt-dates')).color;
  const textOf = (selector) => receipt.querySelector(selector).textContent;
  const texts = [];
  const rules = [];
  let y = EDGE + PADDING;

  const write = (text, font, { color = ink, height, x = LEFT, align = 'left' }) => {
    texts.push({ text, font, color, x, align, y: y + height * 0.78 });
  };

  write('Armas Receipt', FONTS.brand, { height: 22, color: muted });
  y += 38;
  write(textOf('.receipt-title'), FONTS.title, { height: 28 });
  y += 28;

  // A very large total is made smaller until it fits.
  const total = textOf('.total');
  context.font = FONTS.total;
  const size = Math.min(78, Math.floor((78 * (RIGHT - LEFT)) / context.measureText(total).width));
  write(total, FONTS.total.replace('78px', `${size}px`), { height: size * 1.05 });
  y += size * 1.05 + 4;
  write(textOf('.receipt-dates'), FONTS.text, { height: 24, color: muted });
  y += 44;

  for (const line of receipt.querySelectorAll('.line')) {
    if (line.classList.contains('rule')) {
      y += 10;
      rules.push(y);
      y += 12;
    }
    write(line.querySelector('dt').textContent, FONTS.text, { height: 24 });
    write(line.querySelector('dd').textContent, FONTS.strong, { height: 24, x: RIGHT, align: 'right' });
    y += 32;
  }

  const note = receipt.querySelector('.receipt-note').cloneNode(true);
  note.querySelector('.advice')?.remove();
  if (note.textContent.trim()) {
    y += 10;
    context.font = FONTS.small;
    for (const line of wrap(context, note.textContent.trim(), RIGHT - LEFT)) {
      write(line, FONTS.small, { height: 21, color: muted });
      y += 21;
    }
  }

  y += 16;
  write(ADDRESS, FONTS.small, { height: 21, color: muted });
  y += 21 + PADDING - 8;

  return { texts, rules, paperBottom: y, height: y + TOOTH + EDGE, paper: style.backgroundColor };
}

function drawPaper(context, bottom) {
  const teeth = Math.round((WIDTH - 2 * EDGE) / (2 * TOOTH));
  const tooth = (WIDTH - 2 * EDGE) / teeth;
  context.beginPath();
  context.moveTo(EDGE, EDGE);
  context.lineTo(WIDTH - EDGE, EDGE);
  context.lineTo(WIDTH - EDGE, bottom);
  for (let i = teeth - 1; i >= 0; i -= 1) {
    context.lineTo(EDGE + (i + 0.5) * tooth, bottom + TOOTH);
    context.lineTo(EDGE + i * tooth, bottom);
  }
  context.closePath();
  context.fill();
}

/**
 * @param {HTMLElement} receipt  the receipt drawn by renderReceipt()
 * @returns {Promise<Blob>} a PNG
 */
export async function receiptPicture(receipt) {
  await Promise.all(Object.values(FONTS).map((font) => document.fonts.load(font)));

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const { texts, rules, paperBottom, height, paper } = layOut(context, receipt);

  canvas.width = WIDTH * SCALE;
  canvas.height = Math.ceil(height) * SCALE; // setting the size also resets the context
  context.scale(SCALE, SCALE);

  context.fillStyle = getComputedStyle(document.body).backgroundColor;
  context.fillRect(0, 0, WIDTH, Math.ceil(height));
  context.fillStyle = paper;
  drawPaper(context, paperBottom);

  context.strokeStyle = '#b9b8b1';
  context.lineWidth = 2;
  context.setLineDash([6, 4]);
  for (const y of rules) {
    context.beginPath();
    context.moveTo(LEFT, y);
    context.lineTo(RIGHT, y);
    context.stroke();
  }

  for (const { text, font, color, x, y, align } of texts) {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, y);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('the browser returned nothing'))), 'image/png');
  });
}
