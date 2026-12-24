'use strict';

const canvas = $('field');
const ctx = canvas.getContext('2d');
const fruitArt = new Image();
fruitArt.src = 'assets/fruit.webp';
const knifeArt = new Image();
knifeArt.src = 'assets/knives.webp';

// Source rectangles on a 540-unit grid exclude transparent sprite padding.
const sprites = [
  [27, 30, 139, 148], [196, 30, 143, 149], [367, 29, 146, 151],
  [29, 195, 137, 158], [196, 198, 140, 154], [362, 202, 149, 151],
  [27, 360, 135, 166], [191, 371, 154, 149], [365, 373, 148, 150]
];
const juice = ['#ff2e42','#ff9c09','#ff5268','#ff2450','#d15aff','#b3f332','#ff6941','#ffed29','#75edff'];
const BOMB = 6, STAR = 7, ICE = 8;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const random = (lo,hi) => lo + Math.random() * (hi-lo);
const clamp = (x,lo,hi) => Math.min(hi, Math.max(lo,x));
let phase = 'home', run, frame, lastTime;
let width, height, radius, pointer, lastPoint;
let fruit = [], effects = [], trail = [];

function resize() {
  const oldW = width, oldH = height;
  width = canvas.clientWidth || innerWidth;
  height = canvas.clientHeight || innerHeight;
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.setTransform(scale,0,0,scale,0,0);
  radius = clamp(Math.min(width,height) * .078, 24, 60);
  for (const f of fruit) {
    f.x *= width / oldW;
    f.vx *= width / oldW;
    f.y *= height / oldH;
    f.vy *= height / oldH;
    f.g *= height / oldH;
  }
  release();
  effects = [];
  if (run) draw();
}
window.addEventListener('resize', resize);

function start(mode, level = 0) {
  if (level > data.cleared + 1 || level > targets.length) return;
  dismiss();
  $('home').hidden = $('sky').hidden = true;
  $('game').hidden = false;
  run = {
    mode, level, score: 0, previous: data[mode], lives: 3, count: 0, coins: 0,
    combo: 0, bestCombo: 0, sinceHit: 1, streak: 0, rush: 0, star: 0, ice: 0,
    elapsed: 0, time: 60, nextWave: .25, wave: 0, nextPickup: 4,
    pickup: STAR, flash: 0, shake: 0
  };
  fruit = [];
  resize();
  $('modeName').textContent = modes[mode];
  $('meter').classList.remove('battle');
  $('status').replaceChildren();
  if (mode === 'classic') $('status').innerHTML = '<i class="icon heart"></i>'.repeat(3);
  hud();
  announce(level ? 'Slice ' + targets[level-1] + ' fruit!' :
    mode === 'blitz' ? '60 seconds • Go!' : 'Drag to slice!');
  resumeGame();
}

function announce(text) {
  const el = $('message');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
function setText(id, value) {
  if ($(id).textContent !== String(value)) $(id).textContent = value;
}

function hud() {
  const r = run;
  setText('score', r.score);
  setText('earned', r.coins);
  if (r.mode === 'classic') {
    if (r.level) setText('modeName', 'Lv ' + r.level + ' • ' + r.count + '/' + targets[r.level-1]);
    Array.from($('status').children).forEach((heart,i) => heart.classList.toggle('empty',i >= r.lives));
  } else if (r.mode === 'blitz') {
    setText('status', Math.ceil(Math.max(0,r.time)) + 's');
    $('status').style.color = r.time <= 10 ? '#ff8368' : '';
  }
  if (r.boss) {
    $('fill').style.width = r.boss.hp / r.boss.max * 100 + '%';
    setText('streak', 'King Melon • ' + r.boss.hp + ' left');
  } else {
    $('fill').style.width = (r.rush ? r.rush / 5 : r.streak / 12) * 100 + '%';
    setText('streak', r.rush ? 'RUSH! ' + Math.ceil(r.rush) + 's' : 'Rush  ' + r.streak + ' / 12');
  }
  $('star').hidden = !r.star && !r.boss;
  $('ice').hidden = !r.ice;
  if (r.star) setText('star', '2× ' + Math.ceil(r.star) + 's');
  if (r.ice) setText('ice', 'Ice ' + Math.ceil(r.ice) + 's');
  if (r.boss) setText('star', Math.ceil(r.boss.time) + 's');
}

// Parallel lanes keep bombs separate from nearby fruit in the same throw.
// Solve gravity and launch speed from desired peak height and time to apex.
function launch() {
  const r = run;
  const zen = r.mode === 'zen';
  const difficulty = zen ? 0 : r.level ? (r.level-1)/11 :
    Math.min(1, r.mode === 'blitz' ? .35 + r.elapsed/90 : r.elapsed/95);
  const rush = r.rush > 0;
  const types = [];
  if (!rush && r.wave >= r.nextPickup) {
    types.push(r.pickup);
    r.pickup = r.pickup === STAR ? ICE : STAR;
    r.nextPickup = r.wave + 5;
  } else if (!zen && !rush && r.wave > 1 && Math.random() < .25 + difficulty * .34) {
    types.push(BOMB);
  }
  const count = rush ? 2 : r.wave === 0 ? 2 : 1 + (Math.random() < .66 + .25*difficulty) +
    (Math.random() < .20 + .34*difficulty);
  for (let i=0; i<count; i++) types.push(Math.floor(Math.random()*6));
  if (Math.random() < .5) types.reverse();
  const gap = Math.min(radius*3.05, (width - 3*radius)/Math.max(1,types.length-1));
  const margin = radius * 1.35 + (types.length-1)*gap/2;
  const center = random(margin,width-margin);
  const drift = clamp((width/2 - center)*.35 + random(-radius,radius), margin-center, width-margin-center);
  const apex = (zen ? 1.15 : .99 - .26*difficulty) * (rush ? .86 : 1);
  const top = Math.max(height*.22, Math.min(150, height*.27)) + radius;
  const peak = random(top,Math.max(top, height*.47));
  types.forEach((type,i) => {
    const x = center + (i-(types.length-1)/2)*gap;
    const y = height + radius;
    const h = y - Math.max(top,peak + random(-radius,radius));
    const t = apex * random(.94,1.06);
    fruit.push({
      type,x,y,vx:drift/(2*t),vy:-2*h/t,g:2*h/(t*t),
      rot:random(-.4,.4), spin:random(-1.7,1.7), safe:rush
    });
  });
  if (!rush) r.wave++;
  r.nextWave = rush ? .55 : zen ? 1.23 : 1.17 - .5*difficulty;
}

function lose(bomb) {
  const r = run;
  r.streak = 0;
  r.combo = 0;
  if (r.mode === 'classic') {
    r.lives--;
    r.flash = .32;
  } else if (bomb) {
    r.time = Math.max(0,r.time - 3);
    r.flash = .32;
  }
  if (bomb) r.shake = .24;
  hud();
  if (r.lives <= 0 || r.time <= 0) finish();
}

function beginRush() {
  run.rush = 5;
  run.streak = 0;
  run.nextWave = .1;
  fruit = fruit.filter(f => f.type !== BOMB);
  fruit.forEach(f => f.safe = true);
  announce('Fruit Rush!');
}

function beginBoss() {
  run.rush = run.star = run.ice = 0;
  const hp = 3 + run.level;
  run.boss = {
    x:width/2, y:height*.6, vx:0, vy:0, g:0, type:2, rot:0,
    max:hp, hp, time:10, cooldown:0
  };
  fruit = [run.boss];
  $('meter').classList.add('battle');
  announce('Swipe ' + hp + ' times in 10s!');
}

function hitBoss(f, angle) {
  if (f.cooldown > 0) return;
  f.hp--;
  f.cooldown = .18;
  run.score += 30;
  data.classic = Math.max(data.classic,run.score);
  label(f,'+30','#fff078');
  hud();
  if (!f.hp) {
    fruit = [];
    burst(f,angle);
    finish(true);
  }
}

function slice(f, angle) {
  const r = run;
  const index = fruit.indexOf(f);
  if (index < 0) return;
  if (f === r.boss) return hitBoss(f, angle);
  fruit.splice(index,1);
  burst(f,angle);
  if (f.type === BOMB) {
    label(f, r.mode === 'blitz' ? '−3s' : 'Boom!', '#ff8270');
    lose(true);
    return;
  }
  if (f.type >= STAR) {
    if (f.type === STAR) r.star = 6;
    else r.ice = 5;
    label(f, f.type === STAR ? '2× points!' : 'Slow motion!',juice[f.type]);
    hud();
    return;
  }
  r.combo = r.sinceHit < .5 ? r.combo + 1 : 1;
  r.sinceHit = 0;
  r.bestCombo = Math.max(r.combo,r.bestCombo);
  const points = 10 * Math.min(5,r.combo) * (r.star ? 2 : 1);
  const coins = r.combo >= 3 ? 2 : 1;
  r.score += points;
  r.coins += coins;
  r.count++;
  data.coins += coins;
  data.total++;
  data.combo = Math.max(data.combo,r.combo);
  data[r.mode] = Math.max(data[r.mode],r.score);
  save();
  label(f, (r.combo > 1 ? r.combo + '×  ' : '') + '+' + points, r.combo > 1 ? '#ffeb45' : 'white');
  if (r.level && r.count >= targets[r.level-1]) {
    if (isBossLevel(r.level)) beginBoss();
    hud();
    if (!r.boss) finish(true);
    return;
  }
  if (!r.rush && ++r.streak === 12) beginRush();
  hud();
}

function release() {
  pointer = null;
  lastPoint = null;
  trail = [];
}
canvas.onpointerdown = e => {
  if (phase !== 'playing' || !e.isPrimary || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  lastPoint = {x:e.clientX, y:e.clientY, age:0};
  trail = [lastPoint];
};

function swipe(e) {
  if (phase !== 'playing' || e.pointerId !== pointer) return;
  const a = lastPoint;
  const b = {x:e.clientX,y:e.clientY,age:0};
  const dx = b.x-a.x, dy = b.y-a.y, length2 = dx*dx + dy*dy;
  if (length2 < 1) return;
  lastPoint = b;
  trail.push(b);
  const hits = [];
  // Process intersections in swipe order, including very fast swipes.
  for (const f of fruit) {
    const t = clamp(((f.x-a.x)*dx + (f.y-a.y)*dy)/length2, 0, 1);
    const hitRadius = radius * (f === run.boss ? 1.65 : f.type === BOMB ? .85 : 1.04);
    if (Math.hypot(f.x-a.x-t*dx, f.y-a.y-t*dy) < hitRadius) hits.push({f,t});
  }
  for (const hit of hits.sort((m,n) => m.t-n.t)) {
    if (phase !== 'playing') break;
    slice(hit.f, Math.atan2(dy,dx));
  }
}
canvas.onpointermove = swipe;
canvas.onpointerup = e => {
  if (pointer !== e.pointerId) return;
  swipe(e);
  pointer = lastPoint = null;
};
canvas.onpointercancel = canvas.onlostpointercapture = e => {
  if (pointer === e.pointerId) release();
};
canvas.oncontextmenu = e => e.preventDefault();

function label(f, text, color) {
  effects.push({x:f.x,y:f.y-radius*.55,vx:0,vy:-90,life:.64,text,color});
}

function burst(f, angle) {
  const bomb = f.type === BOMB;
  const count = reduced.matches ? 6 : bomb ? 34 : 18;
  for (let i=0; i<count; i++) {
    const a = random(0,2*Math.PI);
    const speed = random(2,10)*radius;
    effects.push({
      x:f.x,y:f.y, vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-90,
      size:random(.04,.16)*radius,life:random(.24,.55),
      color:i%4 === 0 ? (bomb ? '#ffcf26' : '#fff9c4') : juice[f.type]
    });
  }
  if (f.type < BOMB && !reduced.matches) {
    for (const side of [-1,1]) {
      effects.push({
        x:f.x,y:f.y, vx:f.vx - side*Math.sin(angle)*radius*3,
        vy:Math.min(0,f.vy*.25) + side*Math.cos(angle)*radius*3-80,
        life:.52, side, angle, type:f.type, rot:f.rot-angle, spin:side*2.8
      });
    }
  }
}

function step(dt) {
  const r = run;
  r.elapsed += dt;
  r.sinceHit += dt;
  for (const name of ['star','ice','rush','flash','shake']) r[name] = Math.max(0,r[name]-dt);
  if (r.mode === 'blitz') {
    r.time = Math.max(0,r.time-dt);
    if (!r.time) { hud(); finish(); return; }
  }
  const move = dt * (r.ice > 0 ? .55 : 1);
  if (!r.boss) {
    r.nextWave -= move;
    if (r.nextWave <= 0) launch();
  }
  for (let i = fruit.length-1; i >= 0; i--) {
    const f = fruit[i];
    if (f === r.boss) {
      f.time = Math.max(0,f.time-dt);
      if (!f.time) { hud(); finish(); return; }
      f.cooldown = Math.max(0,f.cooldown-dt);
      const t = (10 - f.time) * (1.35 + r.level*.06);
      f.x = width/2 + Math.min(width*.33, radius*5)*Math.sin(t);
      f.y = height*(.6 + .12*Math.sin(1.8*t));
      f.rot = t;
      continue;
    }
    f.x += f.vx*move;
    f.y += (f.vy + f.g*move/2)*move;
    f.vy += f.g*move;
    f.rot += f.spin*move;
    if (f.y > height + radius && f.vy > 0) {
      fruit.splice(i,1);
      if (!f.safe && f.type < BOMB) lose(false);
      if (phase !== 'playing') return;
    }
  }
  for (const p of effects) {
    p.life -= dt;
    p.x += p.vx*dt;
    p.y += p.vy*dt;
    if (!p.text) p.vy += 1250*dt;
    if (p.side) p.angle += p.spin*dt;
  }
  effects = effects.filter(p => p.life > 0);
  trail.forEach(p => p.age += dt);
  trail = trail.filter(p => p.age < .145);
  hud();
}

function sprite(type,rot) {
  if (!fruitArt.naturalWidth) return;
  const [x,y,w,h] = sprites[type];
  const k = fruitArt.naturalWidth/540;
  ctx.rotate(rot);
  ctx.drawImage(fruitArt,x*k,y*k,w*k,h*k,-radius, -radius*(type===BOMB?1.36:1.07),
    radius*2,radius*(type===BOMB?2.43:2.14));
}

function drawFruit(f) {
  ctx.save();
  ctx.translate(f.x,f.y);
  if (f === run.boss) {
    const size = 1.65 - f.cooldown;
    ctx.scale(size,size);
    ctx.shadowColor = '#ffd932';
    ctx.shadowBlur = 18;
    sprite(f.type, f.rot);
    ctx.rotate(-f.rot);
    ctx.scale(radius,radius);
    ctx.rotate(.12);
    ctx.translate(0,-.81);
    ctx.beginPath();
    ctx.moveTo(-.47,0);
    ctx.lineTo(-.62,-.54);
    ctx.lineTo(-.25,-.29);
    ctx.lineTo(0,-.7);
    ctx.lineTo(.25,-.29);
    ctx.lineTo(.62,-.54);
    ctx.lineTo(.47,0);
    ctx.closePath();
    ctx.strokeStyle = '#9c3911';
    ctx.lineWidth = .09;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#ffdf36';
    ctx.fill();
    ctx.fillStyle = '#ff3f50';
    ctx.beginPath();
    ctx.arc(0,-.22,.1,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (f.type >= BOMB) {
    ctx.shadowColor = juice[f.type];
    ctx.shadowBlur = 15;
    ctx.strokeStyle = juice[f.type];
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0,0,radius*(1.1 + .06*Math.sin(8*run.elapsed)),0,Math.PI*2);
    ctx.stroke();
  } else {
    ctx.shadowColor = '#15052b99';
    ctx.shadowOffsetY = 5;
    ctx.shadowBlur = 5;
  }
  sprite(f.type, f.type === BOMB ? f.rot*.36 : f.rot);
  ctx.restore();
}

function drawEffect(p) {
  ctx.save();
  ctx.globalAlpha = clamp(p.life*4,0,1);
  ctx.translate(p.x,p.y);
  if (p.side) {
    ctx.rotate(p.angle);
    ctx.beginPath();
    ctx.rect(-radius*1.5,0,radius*3,p.side*radius*1.5);
    ctx.clip();
    sprite(p.type,p.rot);
  } else if (p.text) {
    const size = clamp(radius*.66,20,42);
    ctx.font = size + 'px Lilita, sans-serif';
    ctx.textAlign = 'center';
    const margin = ctx.measureText(p.text).width/2 + 4;
    const offset = clamp(p.x,margin,width-margin) - p.x;
    ctx.lineJoin = 'round';
    ctx.lineWidth = size*.18;
    ctx.strokeStyle = '#291244';
    ctx.strokeText(p.text,offset,0);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text,offset,0);
  } else {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(0,0,p.size,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBlade() {
  if (!trail.length) return;
  const id = data.knife;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i=1; i<trail.length; i++) {
    const a = trail[i-1], b = trail[i];
    const color = id === 5 ? 'hsl(' + ((run.elapsed*240 + i*12)%360) + ',100%,62%)' : knives[id].glow;
    ctx.globalAlpha = 1-b.age/.145;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    ctx.shadowBlur = 11;
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 11*ctx.globalAlpha;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'white';
    ctx.lineWidth *= .38;
    ctx.stroke();
  }
  const tip = trail.at(-1);
  const size = radius*1.32;
  ctx.globalAlpha = 1-tip.age/.145;
  ctx.shadowColor = knives[id].glow;
  ctx.shadowBlur = 9;
  if (knifeArt.naturalWidth)
    ctx.drawImage(knifeArt, (id%3)*256,Math.floor(id/3)*256,256,256,
      tip.x-size*.5,tip.y-size*.5,size,size);
  ctx.restore();
}

function draw() {
  ctx.clearRect(0,0,width,height);
  ctx.save();
  if (run.flash || run.ice || run.rush) {
    ctx.fillStyle = run.flash ? 'rgba(255,40,40,' + run.flash + ')' : run.ice ? '#1fbaff25' : '#ffb21a20';
    ctx.fillRect(0,0,width,height);
  }
  if (run.shake && !reduced.matches)
    ctx.translate(random(-24,24)*run.shake,random(-24,24)*run.shake);
  for (const p of effects) if (!p.text) drawEffect(p);
  for (const f of fruit) drawFruit(f);
  for (const p of effects) if (p.text) drawEffect(p);
  drawBlade();
  ctx.restore();
}

function loop(time) {
  if (phase !== 'playing') return;
  const dt = Math.max(0, (time-lastTime)/1000);
  lastTime = time;
  step(dt);
  draw();
  if (phase === 'playing') frame = requestAnimationFrame(loop);
}
