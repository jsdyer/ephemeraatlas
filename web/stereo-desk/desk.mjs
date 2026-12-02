// Coordinates in the original 1,024-pixel Library of Congress JPEGs.
// For each card the neutral eye positions correspond at the distant landmark.
const cards = {
  bridge: {
    left: [151, 94], right: [562, 92], id: '1s08061',
    landmark: 'The distant bridge tower lines up at the starting position. Look along the rail beside the pedestrian as you switch eyes.'
  },
  rapids: {
    left: [112, 105], right: [568, 103], id: '1s08056',
    landmark: 'The trees on the far bank align at the starting position. Switch eyes and follow the curved lip of white water in the foreground.'
  }
};
const get = id => document.getElementById(id);
const viewer = get('viewer');
const plate = get('plate');
const context = plate.getContext('2d');
const selectors = [get('horizontal'), get('vertical')];
const hold = get('hold');
let selection = '';
let scan = null;
let drag = null;
let held = false;
let mode = 'overlay';

function render() {
  if (!scan) return;
  const {left, right} = cards[selection];
  const [dx, dy] = selectors.map(input => Number(input.value));
  context.globalAlpha = 1;
  if (mode !== 'right') {
    context.drawImage(scan, ...left, plate.width, plate.height, 0, 0, plate.width, plate.height);
  }
  if (mode !== 'left') {
    context.globalAlpha = mode === 'overlay' ? 0.5 : 1;
    context.drawImage(scan, right[0] - dx, right[1] - dy, plate.width, plate.height, 0, 0, plate.width, plate.height);
    context.globalAlpha = 1;
  }
  get('view-label').textContent = mode[0].toUpperCase() + mode.slice(1);
  plate.setAttribute('aria-label', get('choose-card').selectedOptions[0].text + ', ' + mode + ' view');
  for (const [id, value] of [['x-out', dx], ['y-out', dy]]) {
    get(id).textContent = (value > 0 ? '+' : '') + value + ' px';
  }
}

function setMode(next) {
  mode = next;
  get('views').querySelector('input[value="' + next + '"]').checked = true;
  render();
}

function offset(x, y) {
  [x, y].forEach((value, i) => { selectors[i].value = String(Math.round(value)); });
  setMode('overlay');
}

async function selectCard() {
  const key = get('choose-card').value;
  const image = get(key).querySelector('img');
  selection = key;
  scan = null;
  held = false;
  drag = null;
  context.clearRect(0, 0, plate.width, plate.height);
  get('desk-error').hidden = true;
  viewer.setAttribute('aria-busy', 'true');
  plate.setAttribute('aria-label', 'Loading selected card');
  get('plate-id').textContent = cards[key].id;
  get('landmark').textContent = cards[key].landmark;
  image.loading = 'eager';
  try {
    await image.decode();
    if (selection !== key) return;
    scan = image;
    offset(0, 0);
  } catch {
    if (selection !== key) return;
    get('desk-error').textContent = 'This scan could not load. Try the other card or open the Library of Congress source below.';
    get('desk-error').hidden = false;
    plate.setAttribute('aria-label', 'Selected scan unavailable');
  } finally {
    if (selection === key) viewer.setAttribute('aria-busy', 'false');
  }
}

function beginHold() {
  if (!scan || held) return;
  held = true;
  setMode('right');
}
function endHold() {
  if (!held) return;
  held = false;
  setMode('left');
}

if (context) {
  viewer.hidden = false;
  get('choose-card').addEventListener('change', selectCard);
  get('views').addEventListener('change', event => setMode(event.target.value));
  hold.setAttribute('aria-describedby', 'hold-help');
  hold.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    hold.setPointerCapture(event.pointerId);
    beginHold();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) hold.addEventListener(name, endHold);
  window.addEventListener('blur', endHold);
  for (const type of ['keydown', 'keyup']) {
    hold.addEventListener(type, event => {
      if (![' ', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      if (type === 'keyup') endHold();
      else if (!event.repeat) beginHold();
    });
  }
  hold.addEventListener('click', event => {
    if (event.detail === 0) setMode(mode === 'right' ? 'left' : 'right');
  });
  plate.addEventListener('pointerdown', event => {
    if (!scan || event.button !== 0 || !event.isPrimary) return;
    plate.setPointerCapture(event.pointerId);
    const bounds = plate.getBoundingClientRect();
    drag = {x: event.clientX, y: event.clientY, dx: Number(selectors[0].value), dy: Number(selectors[1].value), scaleX: plate.width / bounds.width, scaleY: plate.height / bounds.height};
    setMode('overlay');
  });
  plate.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary) return;
    offset(drag.dx + (event.clientX - drag.x) * drag.scaleX, drag.dy + (event.clientY - drag.y) * drag.scaleY);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) plate.addEventListener(name, () => { drag = null; });
  const arrows = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  plate.addEventListener('keydown', event => {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    offset(Number(selectors[0].value) + step[0], Number(selectors[1].value) + step[1]);
  });
  for (const input of selectors) input.addEventListener('input', () => setMode('overlay'));
  get('reset').addEventListener('click', () => offset(0, 0));
  selectCard();
}
