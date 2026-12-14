// The article's two demos: 1,000 birds flown by a network, and one game for the reader.
// Everything runs in the visitor's browser.
import { Game, C } from "./game.js";
import { Net } from "./net.js";

const $ = (id) => document.getElementById(id);
const GOAL = 100, VIEW_H = 440;            // the picture stops just below the ground line
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const done = (g) => g.dead || g.score >= GOAL;

const img = {};
await Promise.all(["background", "pipetop", "pipebottom", "bird"].map((n) => {
  img[n] = new Image();
  img[n].src = new URL(`img/${n}.png`, import.meta.url);
  return img[n].decode();
}));

function drawGame(ctx, g, y = g.y, shift = 0) {
  ctx.imageSmoothingEnabled = false;
  const bg = img.background.width, scroll = Math.floor((g.frame / 2) % bg);
  for (let x = -scroll; x < C.W; x += bg) ctx.drawImage(img.background, x, 0);
  for (const p of g.pipes) {
    ctx.drawImage(img.pipetop, p.x + shift, p.top - img.pipetop.height, C.PIPE_W, img.pipetop.height);
    ctx.drawImage(img.pipebottom, p.x + shift, p.top + C.GAP, C.PIPE_W, img.pipebottom.height);
  }
  ctx.fillStyle = "#ded895";
  ctx.fillRect(0, C.FLOOR, C.W, C.H - C.FLOOR);
  ctx.fillStyle = "#73bf2e";
  ctx.fillRect(0, C.FLOOR, C.W, 7);
  ctx.save();
  ctx.translate(C.BIRD_X + C.BIRD_W / 2, y + C.BIRD_H / 2);
  ctx.rotate((Math.PI / 2) * (g.v / 24));
  ctx.drawImage(img.bird, -C.BIRD_W / 2, -C.BIRD_H / 2, C.BIRD_W, C.BIRD_H);
  ctx.restore();
}
const onScreen = (el, change) => new IntersectionObserver(([e]) => change(e.isIntersecting)).observe(el);

// ---------- 1,000 birds ----------
const LINE = { inputs: ["heightDiff", "speed"], neurons: [{ id: "flap", act: "linear", bias: -0.357, in: { heightDiff: 1, speed: 0.101 } }] };
const JOBS = {                             // what each neuron does, in a few words
  before: "not at the pipe yet",
  leaving: "about to leave",
  far: "far from the first pipe",
  noDrop: "next gap isn't much lower",
  rise: "next gap is much higher",
  early: "flap while there's room",
  sink: "stay low on the way in",
  approach: "still before the pipe",
  first: "far from the first pipe",
  near: "about to leave",
  higher: "next gap is much higher",
  line: "the line to follow",
  exit: "no flaps on the way out",
  preclimb: "start climbing early",
};
const grid = $("grid"), g2 = grid.getContext("2d"), one = $("one").getContext("2d");
let spec, off = new Set(), net, games = [], finished = 0, passed = 0, focus = 0, picked = false;
let speed = still ? 0 : 1, visible = true, acc = 0, last = 0, layout, flapShown = 0;

function restart() {
  const width = $("gridBox").clientWidth, small = width < 440;    // fewer, larger tiles on a phone
  games = Array.from({ length: small ? 240 : 1000 }, (_, i) => new Game(i));
  finished = passed = acc = focus = flapShown = 0;
  picked = false;
  measure(small ? 20 : width < 640 ? 40 : 50);
}
// the tiles always form a full rectangle as wide as the column, on whole pixels
function measure(cols) {
  const width = $("gridBox").clientWidth, dpr = devicePixelRatio || 1, rows = games.length / cols;
  const height = Math.round((width / cols) * (VIEW_H / C.W) * rows);
  $("gridBox").style.height = height + "px";
  grid.width = Math.round(width * dpr);
  grid.height = Math.round(height * dpr);
  const x = (c) => Math.round((c * grid.width) / cols), y = (r) => Math.round((r * grid.height) / rows);
  layout = { cols, rows, width, height, dpr, tile: (i) => { const c = i % cols, r = Math.floor(i / cols); return [x(c), y(r), (x(c + 1) - x(c)) / dpr, (y(r + 1) - y(r)) / dpr]; } };
  for (const g of games) g.redraw = true;
}
function drawTile(i) {
  const g = games[i], { dpr } = layout, [x, y, w, h] = layout.tile(i), gap = 1, s = (w - gap) / C.W, floor = C.FLOOR * s;
  g2.setTransform(dpr, 0, 0, dpr, x, y);
  g2.clearRect(0, 0, w, h);
  const won = g.score >= GOAL;
  g2.fillStyle = g.dead ? "#d9b7ab" : won ? "#f0c24a" : "#84c3d0";
  g2.fillRect(0, 0, w - gap, h - gap);
  g2.fillStyle = g.dead ? "#c69a8b" : won ? "#c9962a" : "#4c8f1f";
  for (const p of g.pipes) {
    const a = Math.max(0, p.x * s), b = Math.min(w - gap, (p.x + C.PIPE_W) * s);
    if (b <= a) continue;
    g2.fillRect(a, 0, b - a, p.top * s);
    g2.fillRect(a, (p.top + C.GAP) * s, b - a, floor - (p.top + C.GAP) * s);
  }
  g2.fillStyle = g.dead ? "#cfa99c" : won ? "#dcab38" : "#d9d08c";
  g2.fillRect(0, floor, w - gap, h - gap - floor);
  if (!won) {
    const bw = Math.max(2.5, C.BIRD_W * s), bh = Math.max(2.5, C.BIRD_H * s);
    g2.fillStyle = g.dead ? "#8a3f28" : "#fff45c";
    g2.fillRect(C.BIRD_X * s, Math.min(floor - bh, Math.max(0, g.y * s)), bw, bh);
  }
}
function draw() {
  games.forEach((g, i) => { if (g.redraw || !done(g)) { drawTile(i); g.redraw = false; } });
  const g = games[focus], { dpr } = layout, [x, y, w, h] = layout.tile(focus);
  g2.setTransform(dpr, 0, 0, dpr, x, y);
  g2.strokeStyle = "#1d1a15";
  g2.lineWidth = 2;
  g2.strokeRect(1, 1, w - 3, h - 3);
  g.redraw = true;

  one.setTransform(2, 0, 0, 2, 0, 0);
  drawGame(one, g);
  if (net.decide(g) && !done(g)) flapShown = 5;
  $("think").textContent = `output ${net.values.at(-1) < 0 ? "−" : ""}${Math.abs(net.values.at(-1)).toFixed(2)}`;
  $("verdict").textContent = g.dead ? "crashed" : done(g) ? "passed" : flapShown > 0 ? "flap" : "wait";
  $("verdict").dataset.flap = !done(g) && flapShown > 0;
  $("flying").textContent = (games.length - finished).toLocaleString("en");
  $("crashed").textContent = (finished - passed).toLocaleString("en");
  $("passedN").textContent = passed.toLocaleString("en");
  $("pipes").textContent = Math.max(...games.map((x) => x.score));
}
function tick(now) {
  const dt = Math.min(now - last, 100);
  last = now;
  if (net && visible) {
    acc += (dt * C.FPS * speed) / 1000;
    const until = performance.now() + 10;   // never hold up the page
    while (acc >= 1 && finished < games.length) {
      for (const g of games) {
        if (done(g)) continue;
        g.step(net.decide(g));
        if (done(g)) { finished++; if (!g.dead) passed++; g.redraw = true; }
      }
      acc--;
      flapShown--;
      if (performance.now() > until) { acc = 0; break; }
    }
    if (finished === games.length) acc = 0;
    if (!picked && done(games[focus]) && finished < games.length) { games[focus].redraw = true; focus = games.findIndex((g) => !done(g)); }
    draw();
  }
  requestAnimationFrame(tick);
}

// the chosen network without the neurons that are switched off
function build() {
  const straight = $("straight").checked;
  const neurons = spec.neurons.filter((n) => !off.has(n.id)).map((n) => ({ ...n, act: straight ? "linear" : n.act, in: Object.fromEntries(Object.entries(n.in).filter(([k]) => !off.has(k))) }));
  net = new Net({ inputs: spec.inputs, neurons });
  const count = neurons.reduce((a, n) => a + 1 + Object.keys(n.in).length, 0);
  $("size").textContent = `${neurons.length} ${neurons.length === 1 ? "neuron" : "neurons"}, ${count} numbers`;
  restart();
}
function showNeurons() {
  const hidden = spec.neurons.slice(0, -1);
  $("parts").hidden = !hidden.length;
  $("neurons").replaceChildren(...hidden.map((n) => {
    const b = document.createElement("button"), name = document.createElement("b");
    name.textContent = n.id;
    b.append(name, JOBS[n.id] ? ` ${JOBS[n.id]}` : "");
    b.setAttribute("aria-pressed", "true");
    b.onclick = () => { off.has(n.id) ? off.delete(n.id) : off.add(n.id); b.setAttribute("aria-pressed", !off.has(n.id)); build(); };
    return b;
  }));
}
async function load(name) {
  if (name === "line") spec = LINE;
  else {
    const r = await fetch(new URL(`networks/${name}.json`, import.meta.url));
    if (!r.ok) throw new Error(`could not load ${name}`);
    spec = await r.json();
  }
  off = new Set();
  for (const b of $("network").children) b.setAttribute("aria-pressed", b.dataset.net === name);
  $("straight").checked = false;
  showNeurons();
  build();
}
$("network").onclick = (e) => { const b = e.target.closest("button"); if (b) load(b.dataset.net); };
$("straight").onchange = build;
function setSpeed(s) {
  speed = s;
  acc = 0;
  for (const b of $("speeds").children) if (b.dataset.speed) b.setAttribute("aria-pressed", Number(b.dataset.speed) === s);
}
$("speeds").onclick = (e) => {
  const b = e.target.closest("button");
  if (b?.id === "again") restart();
  else if (b) setSpeed(Number(b.dataset.speed));
};
grid.onclick = (e) => {
  const i = Math.floor((e.offsetY / layout.height) * layout.rows) * layout.cols + Math.floor((e.offsetX / layout.width) * layout.cols);
  if (games[i]) { games[focus].redraw = true; focus = i; picked = true; }
};
let resized;
addEventListener("resize", () => { clearTimeout(resized); resized = setTimeout(() => { if (net && Math.abs($("gridBox").clientWidth - layout.width) > 1) restart(); }, 200); });
onScreen($("demo"), (v) => (visible = v));
setSpeed(speed);
await load("v1.4");
requestAnimationFrame(tick);

// ---------- the reader's game ----------
const play = $("play"), p2 = play.getContext("2d"), STEP = 1000 / C.FPS;
let mine, prevY, state, flapNext, best = 0, over = 0, pacc = 0, plast = 0, shown = true;
function fresh() {
  mine = new Game(Math.floor(Math.random() * 1000));
  prevY = mine.y;
  state = "ready";
  flapNext = false;
}
function press() {
  if (state === "over") { if (performance.now() - over > 500) fresh(); return; }
  if (state === "ready") { state = "playing"; pacc = STEP; }
  flapNext = true;
}
play.addEventListener("pointerdown", (e) => { e.preventDefault(); play.focus({ preventScroll: true }); press(); });
play.addEventListener("keydown", (e) => { if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); if (!e.repeat) press(); } });
function say(text, y, size) {
  p2.font = `600 ${size}px Geist, system-ui, sans-serif`;
  p2.textAlign = "center";
  p2.lineJoin = "round";
  p2.lineWidth = size / 5;
  p2.strokeStyle = "#1d1a15";
  p2.fillStyle = "#fff";
  p2.strokeText(text, C.W / 2, y);
  p2.fillText(text, C.W / 2, y);
}
function playTick(now) {
  pacc += Math.min(now - plast, 200);
  plast = now;
  if (state !== "playing") pacc = Math.min(pacc, STEP);
  while (state === "playing" && pacc >= STEP) {
    pacc -= STEP;
    prevY = mine.y;
    mine.step(flapNext);
    flapNext = false;
    best = Math.max(best, mine.score);
    if (done(mine)) { state = "over"; over = now; }
  }
  if (shown) {
    const a = state === "playing" ? pacc / STEP : 1;
    p2.setTransform(3, 0, 0, 3, 0, 0);
    drawGame(p2, mine, prevY + (mine.y - prevY) * a, state === "playing" ? C.SPEED * (1 - a) : 0);
    say(mine.score, 50, 34);
    if (state === "ready") say("Tap or press space", 150, 18);
    if (state === "over") {
      say(mine.dead ? `${mine.score} of 100` : "100 pipes!", 150, 24);
      say(`Best ${best}. Tap to try again`, 178, 14);
    }
  }
  requestAnimationFrame(playTick);
}
onScreen(play, (v) => (shown = v));
fresh();
requestAnimationFrame(playTick);
