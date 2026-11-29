/*
 * Geometry for the little star (SparkStar.astro): a ball of plasma.
 *
 * - A bright core with a few thin flares flickering right around it.
 * - Wisps: small elongated blobs of light that the core keeps giving off.
 *   Each one leaves the core fast, slows as it drifts out, stretches then
 *   shrinks back into a little bubble, and fades away as it goes — so the
 *   star is never a fixed shape, only a source of light.
 *
 * All of it is plain data plus pure functions turning that data into SVG
 * paths, so the same code draws the still image at build time (what no-JS
 * and reduced-motion visitors see) and every frame in the browser.
 */
import { hashSeed, mulberry32 } from './spark-art';

export const STAR_SEED = 'little-star';
export const STAR_CX = 50;
export const STAR_CY = 50;
/** Number of green shades; each maps to a --star-ray-N CSS variable. */
export const STAR_TONES = 4;

/** Wisps given off per second at rest (0: a quiet core that only sends
    wisps out when hovered). Also sets how many the still image shows. */
export const WISPS_REST = 3;

export interface Wisp {
	angle: number;
	/** Distance from the centre where it is born. */
	r0: number;
	/** How far it drifts out over its life. */
	travel: number;
	life: number;
	age: number;
	/** Longest it gets, early in its life. */
	len: number;
	width: number;
	/** Sideways curve of the blob. */
	bend: number;
	/** How much its direction turns over its life (a slight swirl). */
	swirl: number;
	tone: number;
	/** Fraction of its life during which it stays tied to the core. */
	snap: number;
	/** Where its mass sits: < 0 heavy at the tail (comet), > 0 heavy at the
	    head (drop), around 0 a symmetric spindle. */
	asym: number;
	/** How many beads it pinches into as it ages, and how deeply. */
	beads: number;
	beadDepth: number;
	/** Phase of its beads along its length. */
	phase: number;
	/** Its own peak opacity, so they don't all glow alike. */
	alpha: number;
}

export interface Flare {
	angle: number;
	len: number;
	width: number;
	phase: number;
}

const TAU = Math.PI * 2;
const f = (v: number) => v.toFixed(2);

/** A freshly emitted wisp. `energy` (0–1) makes it longer, faster, further. */
export function newWisp(rng: () => number, energy = 0): Wisp {
	// Many short ones, a few long strands.
	const len = 5 + rng() ** 1.6 * 20 + energy * 5;
	// Short ones come out fatter: droplets rather than needles.
	const width = (1.2 + rng() * 2.2) * (1 + Math.max(0, 1 - len / 18) * 0.6);
	return {
		angle: rng() * TAU,
		r0: 4 + rng() * 2,
		travel: 14 + rng() * 20 + energy * 12,
		life: 0.9 + rng() * 1.1 - energy * 0.25,
		age: 0,
		len,
		width,
		bend: (rng() - 0.5) * 3,
		swirl: (rng() - 0.5) * 0.6,
		tone: Math.floor(rng() * STAR_TONES),
		snap: 0.16 + rng() * 0.12,
		asym: rng() * 2 - 1,
		// Only long strands bead up into several droplets.
		beads: 0.8 + (len / 25) * rng() * 2.2,
		beadDepth: rng() < 0.35 ? 0.1 : 0.35 + rng() * 0.4,
		phase: rng() * TAU,
		alpha: 0.6 + rng() * 0.4,
	};
}

/** A plausible mid-flow snapshot, so the still image and the first frame
    already look alive instead of starting from an empty core. */
export function initialWisps(seed = STAR_SEED, count = Math.round(WISPS_REST * 1.3)): Wisp[] {
	const rng = mulberry32(hashSeed(seed));
	return Array.from({ length: count }, (_, i) => {
		const w = newWisp(rng);
		// Spread them around the circle and across their lives.
		w.angle = (i / count) * TAU + (rng() - 0.5) * 0.5;
		w.age = w.life * (0.1 + 0.8 * rng());
		return w;
	});
}

export function buildFlares(seed = STAR_SEED, count = 7): Flare[] {
	const rng = mulberry32(hashSeed(`${seed}-flares`));
	return Array.from({ length: count }, (_, i) => ({
		angle: (i / count) * TAU + (rng() - 0.5) * 0.6,
		len: 7 + rng() * 8,
		width: 0.3 + rng() * 0.45,
		phase: rng() * TAU,
	}));
}

/* Where a wisp is along its life: progress k, the distances of its head and
   tail from the centre, its length, width and direction. */
function wispFrame(w: Wisp) {
	const k = w.age / w.life;
	// Shoots out, then slows.
	const head = w.r0 + w.travel * (1 - (1 - k) ** 2.2);
	// Stretches quickly, then shrinks back towards a round bubble.
	const len = w.len * (k < 0.25 ? 0.3 + 0.7 * (k / 0.25) : 1 - 0.75 * ((k - 0.25) / 0.75));
	const width = w.width * (1 - 0.3 * k);
	const tail = Math.max(head - len, w.r0);
	const angle = w.angle + w.swirl * k;
	return { k, head, tail, len, width, angle };
}

const WISP_SAMPLES = 16;

/**
 * The wisp's outline and opacity at its current age, or null once spent.
 *
 * Its outline is sampled along its length: a lopsided body (drop, comet or
 * spindle), a gentle curve, and — the liquid touch — a necklace of pinches that deepen with age, so a strand slowly
 * beads up and breaks into droplets, like a thread of honey.
 */
export function wispShape(w: Wisp): { d: string; opacity: number } | null {
	const { k, head, tail, width, angle } = wispFrame(w);
	if (k >= 1 || k < 0) return null;
	const span = head - tail;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	const toWorld = (x: number, y: number): [number, number] => [
		STAR_CX + cos * x - sin * y,
		STAR_CY + sin * x + cos * y,
	];
	const skew = 2 ** w.asym;
	const pinch = w.beadDepth * Math.min(k / 0.7, 1) ** 1.4;
	const left: [number, number][] = [];
	const right: [number, number][] = [];
	for (let j = 0; j <= WISP_SAMPLES; j++) {
		const s = j / WISP_SAMPLES; // 0 at the tail, 1 at the head
		const body = Math.sin(Math.PI * s ** skew) ** 0.85;
		const beads = 1 - pinch * (0.5 + 0.5 * Math.cos(TAU * w.beads * s + w.phase + k * 2.5));
		const half = width * 0.5 * body * beads;
		const along = tail + s * span;
		const side = Math.sin(Math.PI * s) * w.bend * 0.5 * Math.min(span / 14, 1);
		left.push(toWorld(along, side - half));
		right.push(toWorld(along, side + half));
	}
	// Tail and head have zero width, so each appears once.
	const outline = [...left, ...right.slice(1, -1).reverse()];
	const opacity = w.alpha * Math.min(k / 0.08, 1) * (1 - k ** 1.6);
	return { d: smoothClosedPath(outline), opacity };
}

/** A thin flare flickering right at the core: its length comes and goes
    irregularly (sometimes it all but vanishes). */
export function flarePath(fl: Flare, time: number, energy: number): string {
	const p = fl.phase;
	const flicker = Math.min(
		Math.max(0.55 + 0.3 * Math.sin(time * 5.3 + p) + 0.25 * Math.sin(time * 2.1 + p * 2) + 0.15 * Math.sin(time * 13.7 + p * 3), 0.08),
		1.3,
	);
	const len = 1.5 + (fl.len - 1.5) * flicker * (1 + energy * 0.6);
	const angle = fl.angle + time * 0.15;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	const toWorld = (x: number, y: number): [number, number] => [
		STAR_CX + cos * x - sin * y,
		STAR_CY + sin * x + cos * y,
	];
	const w = fl.width * (1 + energy * 0.4);
	const pt = (x: number, y: number) => toWorld(x, y).map(f).join(' ');
	return `M${pt(1.5, -w)}L${pt(len, 0)}L${pt(1.5, w)}Z`;
}

/* ---- The core: a viscous blob rather than a circle. ---- */

export const CORE_RADIUS = 6.5;

/** A bump on the core's outline: `amp` is relative to the radius, and may be
    negative (the core sucked in for an instant as a thread snaps back). */
export interface Bulge {
	angle: number;
	amp: number;
}

/* How long the core jiggles after a thread snaps, in seconds. */
const RECOIL_TIME = 0.55;

/**
 * The pull a wisp has on the core: while its thread holds, a bump that grows
 * as the thread stretches; once it snaps, a damped jiggle — out, in, out —
 * like a jelly let go. Null once the core has settled.
 */
export function wispBulge(w: Wisp): Bulge | null {
	const { k, angle } = wispFrame(w);
	if (k < w.snap) {
		const stretch = k / w.snap;
		return { angle, amp: 0.15 + 0.35 * stretch };
	}
	const t = (k - w.snap) * w.life;
	if (t > RECOIL_TIME) return null;
	return { angle, amp: 0.5 * Math.exp(-6 * t) * Math.cos(17 * t) };
}

/**
 * The viscous thread tying a young wisp to the core: wide where it leaves
 * the core, pinched thinner and thinner in the middle as it stretches, and
 * gone once it snaps. Null when there is no thread.
 */
export function threadPath(w: Wisp, coreScale = 1): string | null {
	const { k, tail, width, angle } = wispFrame(w);
	if (k < 0 || k >= w.snap) return null;
	const stretch = k / w.snap;
	const start = CORE_RADIUS * coreScale * 0.4;
	const end = tail + width * 0.5;
	if (end <= start + 0.5) return null;
	const hb = CORE_RADIUS * coreScale * 0.55 * (1 - 0.35 * stretch);
	const ht = width * 0.55;
	// Half-width at the middle: thick at first, a mere strand just before it breaks.
	const hm = Math.min(hb, ht) * (1 - stretch) ** 0.8 * 0.95 + 0.12;
	// Quadratic control so the curve actually passes through ±hm at the middle.
	const hc = 2 * hm - (hb + ht) / 2;
	const mid = (start + end) / 2;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	const p = (x: number, y: number) => `${f(STAR_CX + cos * x - sin * y)} ${f(STAR_CY + sin * x + cos * y)}`;
	return `M${p(start, -hb)}Q${p(mid, -hc)} ${p(end, -ht)}L${p(end, ht)}Q${p(mid, hc)} ${p(start, hb)}Z`;
}

/* Slow undulations of the outline: [lobes, amplitude, speed, phase]. */
const CORE_WAVES: [number, number, number, number][] = [
	[2, 0.09, 0.9, 0.3],
	[3, 0.08, -1.3, 2.1],
	[4, 0.05, 1.7, 4.0],
	[5, 0.03, -2.4, 1.2],
];
const CORE_SAMPLES = 36;

/* Closed Catmull-Rom spline through the points, as cubic Béziers. */
function smoothClosedPath(points: [number, number][]): string {
	const n = points.length;
	let d = `M${f(points[0][0])} ${f(points[0][1])}`;
	for (let i = 0; i < n; i++) {
		const p0 = points[(i - 1 + n) % n];
		const p1 = points[i];
		const p2 = points[(i + 1) % n];
		const p3 = points[(i + 2) % n];
		d +=
			`C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ` +
			`${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
	}
	return `${d}Z`;
}

/**
 * @param wobble accumulated phase of the undulations; the caller advances it
 *               faster while excited (accumulating rather than scaling time
 *               keeps a speed change from making the outline jump)
 * @param energy 0 at rest, 1 fully excited: deeper undulations
 * @param scale  overall size (the caller's pulse)
 */
export function corePath(wobble: number, energy: number, scale: number, bulges: Bulge[] = []): string {
	const depth = 1 + energy * 1.3;
	const points: [number, number][] = [];
	for (let i = 0; i < CORE_SAMPLES; i++) {
		const theta = (i / CORE_SAMPLES) * TAU;
		let r = 1;
		for (const [lobes, amp, speed, phase] of CORE_WAVES) {
			r += amp * depth * Math.sin(lobes * theta + wobble * speed + phase);
		}
		for (const b of bulges) {
			const d = Math.atan2(Math.sin(theta - b.angle), Math.cos(theta - b.angle));
			r += b.amp * Math.exp(-((d / 0.5) ** 2));
		}
		const rr = CORE_RADIUS * scale * r;
		points.push([STAR_CX + Math.cos(theta) * rr, STAR_CY + Math.sin(theta) * rr]);
	}
	return smoothClosedPath(points);
}
