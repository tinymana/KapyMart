// Capy Mart website. No build step: plain JS reading codes.json and devnotes.json.

const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const c of children) n.append(c);
  return n;
};

// Kept in step with CHARACTERS in shared/catalog.ts.
const CREW = [
  ['capy', 'Capy', 'Fastest scanner on the island. Never takes the shades off.', '#ff4f5e'],
  ['hibi', 'Hibi', 'Loves fruit, flowers and a full cart.', '#ff4fa3'],
  ['pip', 'Pip', 'Stocks the shelves and knows every code by heart.', '#2f7bff'],
  ['coco', 'Coco', 'Straw hat, big basket, never in a hurry.', '#2fbf9a'],
  ['sunny', 'Sunny', 'Shades on, snacks in. Always buys chips.', '#ffd23f'],
  ['dottie', 'Dottie', 'Duck. Always first in line.', '#ff8a1f'],
  ['shelly', 'Shelly', 'Turtle. Counts her coins very carefully.', '#3cb862'],
  ['bunbun', 'Bun-Bun', 'Bunny. Hop-hop, check me out!', '#9a5cff'],
];

function renderCrew() {
  document.getElementById('crew-list').replaceChildren(
    ...CREW.map(([id, name, blurb, color]) =>
      el('figure', { style: `--c:${color}` },
        el('img', { src: `assets/avatar-${id}.webp`, alt: name, width: '240', height: '240', loading: 'lazy' }),
        el('figcaption', {}, el('b', {}, name), el('span', {}, blurb)),
      ),
    ),
  );
}

async function renderCodes() {
  const box = document.getElementById('code-list');
  try {
    const res = await fetch('codes.json');
    const codes = await res.json();
    box.replaceChildren(
      ...codes.map((c) =>
        el('div', { class: 'code' },
          el('img', { src: `assets/produce/${c.id}.svg`, alt: '', width: '56', height: '56', loading: 'lazy' }),
          el('b', {}, c.name),
          el('span', { class: 'plu' }, c.plu),
          el('small', {}, c.unit === 'lb' ? 'by the pound' : 'by the piece'),
        ),
      ),
    );
  } catch {
    box.replaceChildren(el('p', { class: 'fineprint' }, 'The code list could not be loaded.'));
  }
}

const TAG_LABEL = { new: 'New', improved: 'Improved', fixed: 'Fixed' };

function formatDate(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function loadNotes() {
  const list = document.getElementById('notes');
  try {
    const res = await fetch('devnotes.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.statusText);
    const { notes } = await res.json();
    list.replaceChildren(
      ...notes.map((note) =>
        el('article', { class: 'note', id: `v${note.version}` },
          el('div', { class: 'note-head' },
            el('span', { class: 'note-ver' }, `v${note.version}`),
            el('h3', {}, note.title),
            el('time', { datetime: note.date }, formatDate(note.date)),
          ),
          el('ul', {}, ...note.items.map((it) =>
            el('li', { 'data-tag': it.tag }, el('span', { class: `tag ${it.tag}` }, TAG_LABEL[it.tag] ?? it.tag), it.text),
          )),
        ),
      ),
    );
    const latest = notes[0];
    if (latest) {
      const a = el('a', { href: `#v${latest.version}` }, `New in v${latest.version}: ${latest.title}`);
      document.getElementById('latest-version').replaceChildren(a);
    }
  } catch {
    list.replaceChildren(el('p', { class: 'fineprint' }, 'Dev notes could not be loaded.'));
  }
}

function setupFilters() {
  const chips = document.querySelectorAll('.note-filters .chip');
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      chips.forEach((c) => c.classList.toggle('on', c === chip));
      const tag = chip.dataset.tag;
      document.querySelectorAll('.note').forEach((note) => {
        let any = false;
        note.querySelectorAll('li').forEach((li) => {
          const show = tag === 'all' || li.dataset.tag === tag;
          li.hidden = !show;
          any ||= show;
        });
        note.hidden = !any;
      });
    }),
  );
}

// "Play here" loads the game in a frame only when asked, so the page stays fast.
function setupGame() {
  const panel = document.getElementById('play');
  const frameBox = panel.querySelector('.game-frame');
  const open = () => {
    if (!frameBox.querySelector('iframe')) {
      const f = el('iframe', { src: 'play/', title: 'Capy Mart', allow: 'fullscreen; autoplay; screen-wake-lock', allowfullscreen: '' });
      frameBox.append(f);
      f.addEventListener('load', () => f.focus());
    }
    panel.hidden = false;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  document.getElementById('play-here').addEventListener('click', open);
  document.getElementById('close-game').addEventListener('click', () => {
    frameBox.replaceChildren();
    panel.hidden = true;
    document.getElementById('top').scrollIntoView({ behavior: 'smooth' });
  });
  document.getElementById('fullscreen').addEventListener('click', () => {
    (frameBox.requestFullscreen ?? frameBox.webkitRequestFullscreen)?.call(frameBox);
    frameBox.querySelector('iframe')?.focus();
  });
  if (location.hash === '#play') open();
}

renderCrew();
renderCodes();
setupGame();
setupFilters();
loadNotes();
