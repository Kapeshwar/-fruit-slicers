'use strict';

const $ = id => document.getElementById(id);
const modes = { classic: 'Classic', blitz: 'Blitz', zen: 'Zen' };
const targets = [18, 28, 35, 45, 55, 60, 70, 75, 80, 90, 100, 110];
const isBossLevel = level => level > 0 && level % 3 === 0;
const reward = level => 10 + level * 5;
const knives = [
  { name: 'Chef', cost: 0, glow: '#64edff' },
  { name: 'Melon', cost: 30, glow: '#ff395e' },
  { name: 'Frost', cost: 80, glow: '#3583ff' },
  { name: 'Inferno', cost: 160, glow: '#ff9e12' },
  { name: 'Eclipse', cost: 280, glow: '#ed4cff' },
  { name: 'Prism', cost: 500, glow: '#ffe842' }
];

// Keep playing in memory when storage is blocked.
const key = 'fruit-slicers-v1';
const data = {
  coins: 0, owned: [0], knife: 0, cleared: 0,
  classic: 0, zen: 0, blitz: 0, total: 0, combo: 0
};
let persistent = true;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) {
    for (const field of Object.keys(data)) {
      if (Number.isSafeInteger(saved[field]) && saved[field] >= 0 && typeof data[field] === 'number')
        data[field] = saved[field];
    }
    if (Array.isArray(saved.owned))
      data.owned = knives.map((k,i) => i).filter(i => !i || saved.owned.includes(i));
    if (!data.owned.includes(data.knife)) data.knife = 0;
    data.cleared = Math.min(data.cleared, targets.length);
  }
} catch { persistent = false; }

function save() {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { persistent = false; }
  $('balance').textContent = data.coins;
  $('best').textContent = Math.max(data.classic, data.blitz, data.zen);
}
save();

const sheet = $('sheet');
const info = $('info');

function panel(title, html, actions, wide = false) {
  $('heading').textContent = title;
  sheet.classList.toggle('wide', wide);
  $('close').hidden = $('home').hidden;
  info.innerHTML = html;
  $('actions').replaceChildren();
  for (const [label, onClick, style = 'action green'] of actions) {
    const btn = document.createElement('button');
    btn.className = style;
    btn.textContent = label;
    btn.onclick = onClick;
    $('actions').append(btn);
  }
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

const dismiss = () => sheet.close();
$('close').onclick = dismiss;
sheet.oncancel = event => {
  event.preventDefault();
  if (!$('home').hidden) dismiss();
  else if (phase === 'paused') resumeGame();
  else goHome();
};

const row = (label, value, icon = '') =>
  '<div class="row">' + (icon ? '<i class="icon ' + icon + '"></i>' : '') +
    label + '<strong>' + value + '</strong></div>';
const storageNotice = () => persistent ? '' : '<small>Storage unavailable. Progress lasts only in this tab.</small>';
$('records').onclick = () => {
  panel('Records',
    row('Classic', data.classic, 'melon') + row('Blitz', data.blitz, 'bolt') +
    row('Zen', data.zen, 'lotus') + row('Best combo', data.combo + '×') +
    row('Fruit sliced', data.total) + row('Levels cleared', data.cleared + ' / ' + targets.length) +
    storageNotice(), [['Done', dismiss]]);
};

$('help').onclick = () => panel('How to play', $('guide').innerHTML, [['Got it', dismiss]]);

function equip(i) {
  const knife = knives[i];
  if (!data.owned.includes(i)) {
    if (data.coins < knife.cost) {
      info.querySelector('.hint').textContent = 'Earn ' + (knife.cost - data.coins) +
        ' more coins to buy ' + knife.name + '.';
      sheet.scrollTop = 0;
      return;
    }
    data.coins -= knife.cost;
    data.owned.push(i);
  }
  data.knife = i;
  save();
  shop(knife.name + ' equipped!');
}

function shop(message = 'Buy a knife to equip it and change your swipe trail.') {
  const items = knives.map((knife, i) => {
    const owned = data.owned.includes(i);
    const equipped = data.knife === i;
    const label = equipped ? 'Equipped' : owned ? 'Equip' : 'Buy <i class="coin"></i>' + knife.cost;
    const pos = (i % 3 * 50) + '% ' + (i >= 3 ? 100 : 0) + '%';
    return '<button class="tile" data-knife="' + i + '" aria-pressed="' + equipped + '"' +
      (equipped ? ' disabled' : '') + '><i class="knife" style="background-position:' + pos +
      '"></i>' + knife.name + '<span class="price">' + label + '</span></button>';
  });
  const scroll = sheet.scrollTop;
  panel('Knife shop',
    '<div class="balance"><i class="coin"></i>' + data.coins + ' coins</div>' +
    '<small class="hint" role="status">' + message + '</small>' + storageNotice() +
    '<div id="items">' + items.join('') + '</div>', [['Done', dismiss]], true);
  sheet.scrollTop = scroll;
  for (const button of info.querySelectorAll('[data-knife]'))
    button.onclick = () => equip(Number(button.dataset.knife));
}
$('wallet').onclick = $('blades').onclick = () => shop();

function levels() {
  const tiles = targets.map((goal, i) => {
    const next = i === data.cleared;
    const cleared = i < data.cleared;
    const desc = cleared ? '✓ ' + goal : next ? goal + ' fruit' : 'Locked';
    const state = cleared ? 'cleared' : next ? 'next' : '';
    const crown = isBossLevel(i+1) ? '<i class="crown" aria-label="King Melon"></i>' : '';
    return '<button class="tile level ' + state + '" data-level="' + (i+1) +
      '" ' + (i > data.cleared ? 'disabled' : '') + '>' + crown + (i+1) + '<span>' + desc + '</span></button>';
  });
  const next = Math.min(targets.length, data.cleared + 1);
  const label = data.cleared === targets.length ? 'Replay Level ' : 'Play Level ';
  panel('Classic',
    '<small>Slice the target number of fruit with 3 lives. Crown levels end with a King Melon battle.</small>' +
    '<div id="levels">' + tiles.join('') + '</div><small class="hint">' +
    (data.cleared === targets.length ? 'All levels cleared!' :
      'Level ' + next + ' • Slice ' + targets[next-1] + ' fruit for a ' + reward(next) + ' coin bonus') +
    '</small>', [[label + next, () => start('classic', next)],
      ['Play endless', () => start('classic'), 'secondary']], true);
  for (const btn of info.querySelectorAll('[data-level]'))
    btn.onclick = () => start('classic', Number(btn.dataset.level));
}

for (const btn of document.querySelectorAll('[data-mode]'))
  btn.onclick = () => btn.dataset.mode === 'classic' ? levels() : start(btn.dataset.mode);

function pauseGame() {
  if (phase !== 'playing') return;
  phase = 'paused';
  cancelAnimationFrame(frame);
  release();
  save();
  panel('Paused', row('Score', run.score) + row('Fruit sliced', run.count) + row('Coins earned', run.coins),
    [['Resume', resumeGame], ['Finish run', () => finish(false, true), 'secondary']]);
}
$('pauseButton').onclick = pauseGame;
function resumeGame() {
  dismiss();
  phase = 'playing';
  lastTime = performance.now();
  frame = requestAnimationFrame(loop);
}
function goHome() {
  phase = 'home';
  dismiss();
  $('home').hidden = $('sky').hidden = false;
  $('game').hidden = true;
}

function finish(won = false, manual = false) {
  if (phase === 'over') return;
  phase = 'over';
  cancelAnimationFrame(frame);
  release();
  const { mode, level, score, count, bestCombo } = run;
  const bonus = won && level > data.cleared ? reward(level) : 0;
  if (bonus) {
    data.cleared = level;
    data.coins += bonus;
  }
  save();
  const title = won ? 'Level ' + level + ' clear!' : manual ? 'Run complete' :
    mode === 'blitz' || run.boss ? "Time’s up!" : 'Game over';
  const next = won && level < targets.length;
  const actions = [];
  if (next) actions.push(['Play Level ' + (level+1), () => start(mode, level+1)]);
  actions.push(['Play again', () => start(mode, level), next ? 'secondary' : 'action green']);
  actions.push(['Main menu', goHome, 'secondary']);
  panel(title, '<div class="big">' + score + '</div><div class="reward">' +
    (score > run.previous ? 'New ' + modes[mode] + ' record!' : modes[mode] + ' best • ' + data[mode]) +
    '</div>' + row('Fruit sliced', count + (level ? ' / ' + targets[level-1] : '')) +
    (run.boss ? row('King Melon hits', run.boss.max - run.boss.hp + ' / ' + run.boss.max) : '') +
    row('Best combo', bestCombo + '×') + row('Coins earned', '+' + run.coins) +
    (bonus ? row('First clear bonus', '+' + bonus) : '') + storageNotice(), actions);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('blur', pauseGame);
window.addEventListener('pagehide', save);
document.addEventListener('keydown', e => {
  if (e.repeat || !['Escape','p','P'].includes(e.key)) return;
  if (phase === 'playing') {
    e.preventDefault();
    pauseGame();
  } else if (phase === 'paused' && e.key !== 'Escape') resumeGame();
});

for (let n = 0; n < 38; n++) {
  const dot = document.createElement('i');
  dot.style.cssText = 'width:' + (1 + Math.random()*3) + 'px;aspect-ratio:1;top:' +
    Math.random()*100 + '%;left:' + Math.random()*100 + '%;animation-delay:-' + Math.random()*5 + 's';
  $('sky').append(dot);
}
