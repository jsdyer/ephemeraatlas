import {cards} from './cards.mjs';

const chooser = document.getElementById('preview-card');
const slider = document.getElementById('preview-wipe');
const divider = document.getElementById('stereo-divider');

function drawDivider() {
  const x = 332 * Number(slider.value) / 100;
  document.getElementById('stereo-crop').setAttribute('width', x);
  divider.setAttribute('x1', x);
  divider.setAttribute('x2', x);
  slider.setAttribute('aria-valuetext', slider.value + '% left photograph');
}

function changeCard() {
  const card = cards[chooser.value];
  for (const side of ['left', 'right']) {
    const image = document.getElementById('stereo-' + side);
    image.setAttribute('href', './stereo-desk/' + card.id + '.jpg');
    image.setAttribute('height', card.height);
    image.setAttribute('x', -card[side][0]);
    image.setAttribute('y', -card[side][1]);
  }
  document.getElementById('preview-record').href = 'https://www.loc.gov/pictures/item/' + card.record + '/';
  document.getElementById('stereo-description').textContent = chooser.selectedOptions[0].text + '. ' + card.landmark;
  document.getElementById('stereo-landmark').textContent = card.landmark;
}

slider.disabled = false;
chooser.disabled = false;
slider.addEventListener('input', drawDivider);
chooser.addEventListener('change', changeCard);
drawDivider();
changeCard();
