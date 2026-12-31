// The calisthenics skill tree. Nothing extra is stored: what you have unlocked is worked
// out from the sets in your log, so past workouts count and edits correct themselves.
import { EX, exInfo, readVariant } from './catalog.js';
import { workSets } from './logic.js';

export const BRANCHES = {
  push: { name: 'Push-ups', color: 'red', goal: 'One-arm push-up' },
  dips: { name: 'Dips', color: 'yellow', goal: 'Ring dips, turned out' },
  pull: { name: 'Pull-ups', color: 'violet', goal: 'Muscle-up and one-arm chin-up' },
  legs: { name: 'Legs', color: 'green', goal: 'Pistol squat and Nordic curl' },
  core: { name: 'Core', color: 'yellow', goal: 'V-sit and dragon flag' },
  handstand: { name: 'Handstand', color: 'green', goal: 'Handstand push-up' },
  planche: { name: 'Planche', color: 'red', goal: 'Full planche', note: 'Straight-arm holds load the elbows and wrists hard. About three days a week is plenty, and stop if a joint hurts.' },
  levers: { name: 'Levers', color: 'black', goal: 'Front lever and back lever', note: 'Straight-arm holds load the elbows and shoulders hard. About three days a week is plenty, and stop if a joint hurts.' },
};

// id | column 0-2, row | standard: sets x reps (seconds for holds) | what must come first | how to do it
// Rows from 4 down are advanced: the standard has to be met on two different days.
const TREE = {
  push: `
    wall-push-up|1,0|3x15||Stand at arm's length from a wall. Body in one line, chest all the way to the wall.
    knee-push-up|1,1|3x12|wall-push-up|Knees down, hips forward, straight line from knee to head. Chest touches the floor.
    incline-push-up|1,2|3x12|knee-push-up|Hands on a bench or step, legs straight. Lower the surface as you get stronger.
    push-up|1,3|3x12|incline-push-up|Elbows about 45 degrees from your sides, chest to the floor, arms straight at the top.
    diamond-push-up|0,4|3x10|push-up|Hands together under your chest. Elbows stay close to the body.
    decline-push-up|1,4|3x12|push-up|Feet on a bench. Keep your hips from sagging.
    clap-push-up|2,4|3x6|push-up|Lower with control, then push hard enough to clap. Land with soft elbows.
    archer-push-up|0,5|3x6|diamond-push-up|Wide hands. Shift over one arm while the other stays straight.
    pseudo-planche-push-up|1,5|3x8|decline-push-up|Hands by your lower ribs, fingers out. Lean your shoulders past your hands the whole time.
    incline-one-arm-push-up|0,6|3x6|archer-push-up|One hand on a bench, feet wide. Keep your hips square to the floor.
    one-arm-push-up|0,7|3x3|incline-one-arm-push-up|Feet wide, free hand behind you. Go down slowly and keep your shoulders level.`,
  dips: `
    bench-dip|1,0|3x12||Hands on a bench behind you, shoulders down. Stop when your upper arms are level with the floor.
    support-hold|1,1|3x30|bench-dip|Arms locked on parallel bars, shoulders pushed down away from your ears.
    negative-dip|1,2|3x5|support-hold|Start at the top and take five seconds to lower. Step back up.
    dip|1,3|3x8|negative-dip|Shoulders to elbow height or lower, arms locked at the top. No swinging.
    straight-bar-dip|0,4|3x6|dip|On one straight bar, lean over it and touch it with your lower chest. This is the top half of a muscle-up.
    ring-support-hold|2,4|3x20|dip|Arms locked, rings still. Turn them out slightly.
    ring-dip|2,5|3x6|ring-support-hold|Keep the rings close to your sides. Lock out with control on every rep.
    rings-turned-out-dip|2,6|3x5|ring-dip|Finish every rep with your palms facing forward and hold for a second.`,
  pull: `
    dead-hang|1,0|3x30||Hang from a bar with straight arms and a relaxed neck.
    inverted-row|0,1|3x10|dead-hang|Under a low bar, body straight, pull your chest to the bar. Walk your feet forward to make it harder.
    scapular-pull-up|2,1|3x8|dead-hang|Hang with straight arms and pull only your shoulder blades down and back.
    negative-pull-up|1,2|3x5|inverted-row,scapular-pull-up|Start with your chin over the bar and take five seconds to lower.
    chin-up|1,3|3x5|negative-pull-up|Palms facing you, dead hang to chin over the bar.
    pull-up|1,4|3x8|chin-up|Palms away, dead hang to chin over the bar, no kicking.
    chest-to-bar-pull-up|0,5|3x5|pull-up|Pull fast and high until your chest touches the bar.
    archer-pull-up|1,5|3x5|pull-up|Wide grip. Pull towards one hand while the other arm stays straight.
    l-sit-pull-up|2,5|3x5|pull-up,tuck-l-sit|Legs straight out in front for the whole set.
    muscle-up|0,6|3x2|chest-to-bar-pull-up,straight-bar-dip|Pull high and close to the bar, roll your chest over it, then press out. No big swing.
    one-arm-chin-up-negative|1,6|3x3|archer-pull-up|Start at the top on one arm and lower for five seconds. Help lightly with the other hand if you drop.
    one-arm-chin-up|1,7|1x1|one-arm-chin-up-negative|One arm, dead hang to chin over the bar.`,
  legs: `
    bodyweight-squat|1,0|3x20||Hips below knees, heels down, knees in line with your toes.
    glute-bridge|2,0|3x15||Feet close to your hips. Squeeze at the top without arching your back.
    cossack-squat|0,1|3x8|bodyweight-squat|Wide stance. Sit over one leg while the other stays straight.
    bodyweight-split-squat|1,1|3x12|bodyweight-squat|Long stance, back knee just above the floor, front heel down.
    single-leg-glute-bridge|2,1|3x12|glute-bridge|One foot down, hips level all the way up.
    bodyweight-bulgarian-split-squat|1,2|3x10|bodyweight-split-squat|Back foot on a bench. Most of your weight on the front heel.
    slider-leg-curl|2,2|3x10|single-leg-glute-bridge|Heels on a towel or sliders. Keep your hips up as your legs slide out and in.
    box-pistol-squat|0,3|3x8|cossack-squat,bodyweight-bulgarian-split-squat|One leg, sit down to a box under control and stand without rocking. Lower the box over time.
    beginner-shrimp-squat|1,3|3x8|bodyweight-bulgarian-split-squat|On one leg, lower until the back knee and foot touch down softly, then stand.
    negative-nordic-curl|2,3|3x5|slider-leg-curl|Kneel with your ankles held. Lower as slowly as you can and catch yourself with your hands.
    pistol-squat|0,4|3x5|box-pistol-squat|All the way down on one leg, the other straight in front, heel flat.
    shrimp-squat|1,4|3x5|beginner-shrimp-squat|Hold your back foot behind you and touch the knee down softly.
    nordic-curl|2,4|3x5|negative-nordic-curl|Lower and come back up with a straight line from knee to shoulder.`,
  core: `
    dead-bug|1,0|3x10||Lower back pressed into the floor the whole time. Opposite arm and leg.
    plank|0,1|3x60|dead-bug|Elbows under shoulders, ribs down, glutes tight.
    hollow-hold|1,1|3x40|dead-bug|Lower back flat on the floor, legs and shoulders just off it.
    foot-supported-l-sit|2,1|3x20|dead-bug|Hands on the floor or blocks, push your hips up, heels stay down.
    lying-leg-raise|1,2|3x12|hollow-hold|Straight legs, lower back stays down.
    tuck-l-sit|2,2|3x20|foot-supported-l-sit,support-hold|Arms locked, knees tucked, feet off the floor.
    hanging-knee-raise|1,3|3x10|lying-leg-raise|Curl your hips up, no swinging.
    dragon-flag-negative|0,4|3x5|plank,lying-leg-raise|Hold a bench behind your head and lower your straight body slowly.
    hanging-leg-raise|1,4|3x8|hanging-knee-raise|Straight legs to hip height or higher.
    one-leg-l-sit|2,4|3x15|tuck-l-sit|One leg straight, one tucked. Time each side.
    dragon-flag|0,5|3x5|dragon-flag-negative|Down and up with only your shoulders on the bench.
    toes-to-bar|1,5|3x8|hanging-leg-raise|Touch the bar with straight legs and control the way down.
    l-sit|2,5|3x15|one-leg-l-sit|Both legs straight and level with your hips, arms locked.
    v-sit|2,6|3x8|l-sit|Lift your legs above level by pushing your hips forward.`,
  handstand: `
    pike-push-up|0,0|3x10|push-up|Hips high, head goes down in front of your hands.
    box-pike-hold|1,0|3x30|plank|Feet on a box, hips stacked over your shoulders, arms locked.
    elevated-pike-push-up|0,1|3x8|pike-push-up|Feet on a box. Head touches the floor in front of your hands.
    wall-handstand|1,1|3x30|box-pike-hold|Chest facing the wall, arms locked, ribs in. Learn to walk your hands out to come down.
    handstand-shoulder-tap|2,2|3x8|wall-handstand|Chest to the wall. Shift your weight and tap one shoulder at a time.
    negative-handstand-push-up|0,3|3x4|elevated-pike-push-up,wall-handstand|Lower for five seconds until your head touches, then come down and reset.
    freestanding-handstand|2,4|3x20|handstand-shoulder-tap|Balance with your fingers, not your back. Know how to turn out of it before you leave the wall.
    wall-handstand-push-up|0,4|3x5|negative-handstand-push-up|Head to the floor and back to locked arms with control.
    freestanding-handstand-push-up|1,5|2x2|wall-handstand-push-up,freestanding-handstand|Lean forward a little on the way down to keep your balance.`,
  planche: `
    frog-stand|0,0|3x20||Knees resting on your bent elbows, lean until your feet float.
    planche-lean|1,0|3x30|push-up|Push-up position with locked arms. Lean your shoulders well past your hands.
    tuck-planche|1,1|3x15|frog-stand,planche-lean|Arms locked, knees to chest, hips level with your shoulders.
    advanced-tuck-planche|1,4|3x10|tuck-planche,pseudo-planche-push-up|Same hold with a flat back and hips opened to 90 degrees.
    straddle-planche|1,5|3x8|advanced-tuck-planche|Legs straight and wide, body level.
    full-planche|1,6|3x3|straddle-planche|Legs together, body level, arms locked.`,
  levers: `
    skin-the-cat|2,0|3x5|chin-up|From a hang, bring your legs up and over until you hang behind yourself, then come back.
    tuck-front-lever|0,1|3x20|pull-up,hollow-hold|Arms straight, knees tucked, back level with the floor.
    german-hang|2,1|3x20|skin-the-cat|Hang with your arms behind you. Ease into it with your feet on the floor first.
    tuck-back-lever|2,2|3x15|german-hang|Facing the floor, arms straight behind you, knees tucked.
    advanced-tuck-front-lever|0,4|3x12|tuck-front-lever|Flat back, hips opened to 90 degrees.
    advanced-tuck-back-lever|2,4|3x12|tuck-back-lever|Flat back, knees away from your chest.
    one-leg-front-lever|0,5|3x10|advanced-tuck-front-lever|One leg straight, one tucked. Time each side.
    straddle-back-lever|2,5|3x10|advanced-tuck-back-lever|Legs straight and wide, body level.
    straddle-front-lever|0,6|3x8|one-leg-front-lever|Legs straight and wide, hips level with your shoulders.
    back-lever|2,6|3x8|straddle-back-lever|Legs together, body level and face down.
    front-lever|0,7|3x5|straddle-front-lever|Legs together, body level and face up, arms locked.`,
};
// Logging one of these counts for the step too
const SAME = { 'pull-up': ['neutral-grip-pull-up'], 'bodyweight-bulgarian-split-squat': ['bulgarian-split-squat'], 'bodyweight-split-squat': ['split-squat'], 'bodyweight-squat': ['goblet-squat', 'jump-squat'], 'wall-handstand': ['handstand-hold'], 'wall-handstand-push-up': ['handstand-push-up'], 'single-leg-glute-bridge': ['single-leg-hip-thrust'], 'inverted-row': ['ring-row'], 'glute-bridge': ['hip-thrust', 'barbell-glute-bridge'] };

export const SKILLS = {};
for (const [branch, text] of Object.entries(TREE)) for (const line of text.trim().split('\n')) {
  const [id, at, std, from, cue] = line.trim().split('|'), [col, row] = at.split(',').map(Number), [sets, r] = std.split('x').map(Number);
  SKILLS[id] = { id, branch, col, row, sets, r, from: from ? from.split(',') : [], to: [], cue, days: row >= 4 ? 2 : 1 };
}
for (const s of Object.values(SKILLS)) for (const f of s.from) SKILLS[f].to.push(s.id);
const COUNTS = {};
for (const id of Object.keys(SKILLS)) for (const x of [id, ...(SAME[id] || [])]) COUNTS[x] = id;
const HELPED = new Set(['band', 'machine']); // assisted versions build up to a step but do not pass it
export const skillOf = (exId) => { const v = readVariant(exId); return (v.eq && HELPED.has(v.eq)) || v.style === 'partial' ? null : SKILLS[COUNTS[v.base]] || null; };
export const skillName = (id) => EX[id].name;
// for the middle of a sentence: 'pull-up', but still 'L-sit'
export const midName = (id) => EX[id].name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
export const isHold = (id) => EX[id].kind === 'time';

const memo = new WeakMap();
// { [id]: { state: 'done' | 'open' | 'locked', own, hits, near 0-1, best: { date, sets } } }
// own: you met the standard yourself. A harder step you own marks everything below it as done.
export const skillStates = (days) => {
  if (memo.has(days)) return memo.get(days);
  const st = Object.fromEntries(Object.keys(SKILLS).map((id) => [id, { state: 'locked', own: false, hits: 0, near: 0, best: null }]));
  for (const date of Object.keys(days).sort()) {
    const day = days[date], sets = {};
    if (!day || day.deleted) continue;
    for (const e of day.ex || []) { const s = skillOf(e.id); if (s) (sets[s.id] ||= []).push(...workSets(e).map((x) => x.r || 0)); }
    for (const [id, list] of Object.entries(sets)) {
      const s = SKILLS[id], x = st[id], top = list.sort((a, b) => b - a).slice(0, s.sets);
      if (!top.length) continue;
      const near = top.reduce((n, r) => n + Math.min(r, s.r), 0) / (s.r * s.sets);
      if (near >= 1) x.hits++;
      if (!x.best || near >= x.near) { x.near = near; x.best = { date, sets: top }; }
    }
  }
  const done = (id) => { if (st[id].state === 'done') return; st[id].state = 'done'; SKILLS[id].from.forEach(done); };
  for (const s of Object.values(SKILLS)) if (st[s.id].hits >= s.days) { st[s.id].own = true; done(s.id); }
  for (const s of Object.values(SKILLS)) if (st[s.id].state !== 'done' && s.from.every((f) => st[f].state === 'done')) st[s.id].state = 'open';
  memo.set(days, st);
  return st;
};
// 0-1 towards passing the step, counting that some need two days
export const skillProgress = (id, x) => (x.state === 'done' ? 1 : Math.min(0.97, (x.hits + (x.near < 1 ? x.near : 0)) / SKILLS[id].days));

// What to train next: the step you are closest to finishing in each branch.
export const nextSkills = (st, branches = Object.keys(BRANCHES)) => branches.map((b) =>
  Object.values(SKILLS).filter((s) => s.branch === b && st[s.id].state === 'open')
    .sort((x, y) => skillProgress(y.id, st[y.id]) - skillProgress(x.id, st[x.id]) || y.row - x.row)[0]?.id).filter(Boolean);
// A balanced session: balance work while fresh, then pull, push, legs and core.
// Pressing alternates between push-ups and dips, whichever you did longer ago.
export const skillSession = (days) => {
  const st = skillStates(days), last = (b) => Object.values(SKILLS).filter((s) => s.branch === b).reduce((d, s) => (st[s.id].best?.date > d ? st[s.id].best.date : d), '');
  const press = last('dips') < last('push') ? 'dips' : 'push';
  const list = nextSkills(st, ['handstand', 'pull', press, 'legs', 'core']);
  return list.length ? list : ['pull-up', 'dip', 'pistol-squat', 'l-sit'];
};
export const standardText = (s) => `${s.sets} × ${s.r}${isHold(s.id) ? 's' : ''}${EX[s.id].uni ? ' a side' : ''}`;
export const skillInfo = (id) => ({ ...SKILLS[id], name: exInfo({ id }).name });
