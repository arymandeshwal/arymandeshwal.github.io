// Flappy Bird. Sizes and physics follow FlapPyBird, the well-known pygame clone of the
// original: pipes are close together, so the bird must prepare for the next gap early.
// https://github.com/sourabhv/FlapPyBird (MIT). Collisions use plain rectangles.

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const courseSeed = (course) => course * 7919 + 13;

export const C = {
  W: 288, H: 512, FLOOR: 404, FPS: 30,
  BIRD_X: 57, BIRD_Y: 190, BIRD_W: 34, BIRD_H: 24,
  PIPE_W: 52, GAP: 100, SPACING: 144, FIRST_PIPE_X: 488,
  GAP_TOP_MIN: 80, GAP_TOP_RANGE: 142,
  SPEED: 4, GRAVITY: 1, MAX_FALL: 10, FLAP_V: -9,
};

const now = (g) => g.pipes[g.currentIndex()], next = (g) => g.pipes[g.currentIndex() + 1];
export const INPUTS = {
  // horizontal distance until the closest gap is fully behind the bird
  distance: (g) => (now(g).x + C.PIPE_W - C.BIRD_X) / 100,
  // bird centre minus gap centre: positive means the bird is too low
  heightDiff: (g) => (g.y + C.BIRD_H / 2 - now(g).top - C.GAP / 2) / 100,
  // vertical speed: positive means falling
  speed: (g) => g.v / 10,
  // how much lower the next gap is than this one
  nextDrop: (g) => (next(g).top - now(g).top) / 100,
};

export class Game {
  constructor(seed) {
    this.seed = seed;
    const rnd = mulberry32(courseSeed(seed));
    this.newTop = () => C.GAP_TOP_MIN + Math.floor(rnd() * C.GAP_TOP_RANGE);
    this.y = C.BIRD_Y;       // top edge of the bird
    this.v = 0;
    this.frame = 0;
    this.score = 0;
    this.dead = null;        // null, or { cause, ... }
    this.prevTop = null;     // gap of the pipe most recently cleared
    this.pipes = [];
    for (let i = 0; i < 4; i++) this.pipes.push({ x: C.FIRST_PIPE_X + i * C.SPACING, top: this.newTop(), scored: false });
  }

  // The first pipe the bird can still touch.
  currentIndex() {
    return this.pipes[0].x + C.PIPE_W > C.BIRD_X ? 0 : 1;
  }

  step(flap) {
    if (this.dead) return;
    this.frame++;
    if (flap && this.y > -2 * C.BIRD_H) this.v = C.FLAP_V;
    else if (this.v < C.MAX_FALL) this.v += C.GRAVITY;
    this.y += this.v;
    for (const p of this.pipes) p.x -= C.SPEED;
    if (this.pipes[0].x + C.PIPE_W < 0) {
      this.pipes.shift();
      this.pipes.push({ x: this.pipes.at(-1).x + C.SPACING, top: this.newTop(), scored: false });
    }
    for (const p of this.pipes) {
      if (!p.scored && p.x + C.PIPE_W <= C.BIRD_X) {
        p.scored = true;
        this.score++;
        this.prevTop = p.top;
      }
    }
    if (this.y + C.BIRD_H >= C.FLOOR) return this.die("floor");
    for (const p of this.pipes) {
      if (p.x < C.BIRD_X + C.BIRD_W && p.x + C.PIPE_W > C.BIRD_X) {
        if (this.y < p.top) return this.die("top pipe", p);
        if (this.y + C.BIRD_H > p.top + C.GAP) return this.die("bottom pipe", p);
      }
    }
  }

  die(cause, pipe = null) {
    this.dead = {
      cause,
      // how far through the pipe we were, in frames after first possible contact
      depth: pipe ? Math.floor((C.BIRD_X + C.BIRD_W - pipe.x) / C.SPEED) : null,
      gapShift: pipe && this.prevTop !== null ? pipe.top - this.prevTop : null,
    };
  }
}
