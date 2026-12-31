// Exercises, workout types and starter templates. Used by the app and the server.

// kind: weight = load x reps, body = bodyweight x reps (optional added load),
//       time = seconds held, cardio = minutes (optional distance)
const X = (id, name, region, muscles, eq, sets, lo, hi, kind = 'weight', start = null) =>
  ({ id, name, region, muscles, eq, sets, lo, hi, kind, start });

// start = first-time suggestion in kg, deliberately light
export const EXERCISES = [
  X('back-squat', 'Back squat', 'lower', 'quads glutes legs', 'barbell', 4, 6, 8, 'weight', 20),
  X('front-squat', 'Front squat', 'lower', 'quads legs', 'barbell', 3, 6, 8, 'weight', 20),
  X('deadlift', 'Deadlift', 'lower', 'hamstrings glutes back legs', 'barbell', 3, 4, 6, 'weight', 40),
  X('romanian-deadlift', 'Romanian deadlift', 'lower', 'hamstrings glutes legs', 'barbell', 3, 8, 10, 'weight', 30),
  X('hip-thrust', 'Hip thrust', 'lower', 'glutes legs', 'barbell', 3, 8, 12, 'weight', 30),
  X('leg-press', 'Leg press', 'lower', 'quads glutes legs', 'machine', 3, 10, 12, 'weight', 40),
  X('hack-squat', 'Hack squat', 'lower', 'quads legs', 'machine', 3, 8, 12, 'weight', 30),
  X('leg-extension', 'Leg extension', 'lower', 'quads legs', 'machine', 3, 12, 15, 'weight', 20),
  X('leg-curl', 'Leg curl', 'lower', 'hamstrings legs', 'machine', 3, 10, 12, 'weight', 20),
  X('bulgarian-split-squat', 'Bulgarian split squat', 'lower', 'quads glutes legs', 'dumbbell', 3, 8, 10, 'weight', 7.5),
  X('walking-lunge', 'Walking lunge', 'lower', 'quads glutes legs', 'dumbbell', 3, 10, 12, 'weight', 7.5),
  X('goblet-squat', 'Goblet squat', 'lower', 'quads legs', 'dumbbell', 3, 10, 12, 'weight', 12),
  X('calf-raise', 'Calf raise', 'lower', 'calves legs', 'machine', 4, 12, 15, 'weight', 30),
  X('seated-calf-raise', 'Seated calf raise', 'lower', 'calves legs', 'machine', 3, 12, 15, 'weight', 20),
  X('hip-abduction', 'Hip abduction', 'lower', 'glutes legs', 'machine', 3, 12, 15, 'weight', 25),

  X('bench-press', 'Bench press', 'upper', 'chest triceps push', 'barbell', 4, 6, 8, 'weight', 20),
  X('incline-bench-press', 'Incline bench press', 'upper', 'chest push', 'barbell', 3, 6, 10, 'weight', 20),
  X('dumbbell-bench-press', 'Dumbbell bench press', 'upper', 'chest push', 'dumbbell', 3, 8, 10, 'weight', 12),
  X('incline-dumbbell-press', 'Incline dumbbell press', 'upper', 'chest push', 'dumbbell', 3, 8, 10, 'weight', 10),
  X('chest-press-machine', 'Chest press machine', 'upper', 'chest push', 'machine', 3, 8, 12, 'weight', 20),
  X('cable-fly', 'Cable fly', 'upper', 'chest', 'cable', 3, 12, 15, 'weight', 7.5),
  X('pec-deck', 'Pec deck', 'upper', 'chest fly', 'machine', 3, 10, 15, 'weight', 20),
  X('push-up', 'Push-up', 'upper', 'chest triceps push', 'body', 3, 10, 20, 'body'),
  X('dip', 'Dip', 'upper', 'chest triceps push', 'body', 3, 6, 12, 'body'),
  X('triceps-pushdown', 'Triceps pushdown', 'upper', 'triceps arms', 'cable', 3, 10, 12, 'weight', 12.5),
  X('overhead-triceps-extension', 'Overhead triceps extension', 'upper', 'triceps arms', 'cable', 3, 10, 12, 'weight', 10),
  X('skull-crusher', 'Skull crusher', 'upper', 'triceps arms', 'barbell', 3, 8, 12, 'weight', 20),
  X('close-grip-bench-press', 'Close-grip bench press', 'upper', 'triceps chest arms', 'barbell', 3, 6, 10, 'weight', 20),

  X('pull-up', 'Pull-up', 'upper', 'back lats biceps pull', 'body', 3, 5, 10, 'body'),
  X('chin-up', 'Chin-up', 'upper', 'back biceps pull', 'body', 3, 5, 10, 'body'),
  X('lat-pulldown', 'Lat pulldown', 'upper', 'back lats pull', 'cable', 4, 8, 10, 'weight', 30),
  X('barbell-row', 'Barbell row', 'upper', 'back pull', 'barbell', 4, 6, 10, 'weight', 20),
  X('dumbbell-row', 'Dumbbell row', 'upper', 'back pull', 'dumbbell', 3, 8, 12, 'weight', 15),
  X('seated-cable-row', 'Seated cable row', 'upper', 'back pull', 'cable', 3, 10, 12, 'weight', 30),
  X('t-bar-row', 'T-bar row', 'upper', 'back pull', 'machine', 3, 8, 12, 'weight', 20),
  X('face-pull', 'Face pull', 'upper', 'rear delts shoulders back', 'cable', 3, 12, 15, 'weight', 12.5),
  X('shrug', 'Shrug', 'upper', 'traps back', 'dumbbell', 3, 10, 15, 'weight', 20),
  X('barbell-curl', 'Barbell curl', 'upper', 'biceps arms', 'barbell', 3, 8, 12, 'weight', 20),
  X('dumbbell-curl', 'Dumbbell curl', 'upper', 'biceps arms', 'dumbbell', 3, 10, 12, 'weight', 7.5),
  X('hammer-curl', 'Hammer curl', 'upper', 'biceps forearms arms', 'dumbbell', 3, 10, 12, 'weight', 7.5),
  X('preacher-curl', 'Preacher curl', 'upper', 'biceps arms', 'machine', 3, 8, 12, 'weight', 15),
  X('cable-curl', 'Cable curl', 'upper', 'biceps arms', 'cable', 3, 10, 15, 'weight', 12.5),

  X('overhead-press', 'Overhead press', 'upper', 'shoulders push', 'barbell', 4, 5, 8, 'weight', 20),
  X('dumbbell-shoulder-press', 'Dumbbell shoulder press', 'upper', 'shoulders push', 'dumbbell', 3, 8, 10, 'weight', 10),
  X('lateral-raise', 'Lateral raise', 'upper', 'shoulders side delts', 'dumbbell', 3, 12, 15, 'weight', 5),
  X('rear-delt-fly', 'Rear delt fly', 'upper', 'shoulders rear delts', 'dumbbell', 3, 12, 15, 'weight', 5),

  X('plank', 'Plank', 'core', 'abs core', 'body', 3, 30, 60, 'time'),
  X('hanging-leg-raise', 'Hanging leg raise', 'core', 'abs core', 'body', 3, 8, 15, 'body'),
  X('cable-crunch', 'Cable crunch', 'core', 'abs core', 'cable', 3, 10, 15, 'weight', 20),
  X('ab-wheel', 'Ab wheel', 'core', 'abs core', 'body', 3, 6, 12, 'body'),

  X('run', 'Run', 'cardio', 'cardio treadmill', 'cardio', 1, 20, 30, 'cardio'),
  X('incline-walk', 'Incline walk', 'cardio', 'cardio treadmill', 'cardio', 1, 20, 30, 'cardio'),
  X('bike', 'Bike', 'cardio', 'cardio cycling', 'cardio', 1, 20, 30, 'cardio'),
  X('rowing-machine', 'Rowing machine', 'cardio', 'cardio row', 'cardio', 1, 10, 20, 'cardio'),
  X('stair-climber', 'Stair climber', 'cardio', 'cardio stairs', 'cardio', 1, 10, 20, 'cardio'),
];
export const EX = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

// Unknown ids are custom exercises: the log entry itself carries name and kind.
export const exInfo = (entry) =>
  EX[entry.id] || { id: entry.id, name: entry.name || 'Exercise', region: 'upper', muscles: '', eq: 'other', sets: 3, lo: 8, hi: 12, kind: entry.kind || 'weight', start: null };

export const FOCUS = {
  'legs':       { name: 'Legs', short: 'Legs', color: 'red', ex: ['back-squat', 'romanian-deadlift', 'leg-press', 'leg-curl', 'calf-raise'] },
  'chest-tri':  { name: 'Chest and triceps', short: 'Chest tri', color: 'violet', ex: ['bench-press', 'incline-dumbbell-press', 'cable-fly', 'triceps-pushdown', 'overhead-triceps-extension'] },
  'back-bi':    { name: 'Back and biceps', short: 'Back bi', color: 'yellow', ex: ['lat-pulldown', 'barbell-row', 'seated-cable-row', 'barbell-curl', 'hammer-curl'] },
  'legs-arms':  { name: 'Legs and arms', short: 'Legs arm', color: 'green', ex: ['deadlift', 'bulgarian-split-squat', 'leg-extension', 'dumbbell-curl', 'skull-crusher'] },
  'push':       { name: 'Push', short: 'Push', color: 'violet', ex: ['bench-press', 'overhead-press', 'incline-dumbbell-press', 'lateral-raise', 'triceps-pushdown'] },
  'pull':       { name: 'Pull', short: 'Pull', color: 'yellow', ex: ['pull-up', 'barbell-row', 'lat-pulldown', 'face-pull', 'barbell-curl'] },
  'upper':      { name: 'Upper body', short: 'Upper', color: 'violet', ex: ['bench-press', 'barbell-row', 'overhead-press', 'lat-pulldown', 'dumbbell-curl'] },
  'lower':      { name: 'Lower body', short: 'Lower', color: 'red', ex: ['back-squat', 'romanian-deadlift', 'leg-extension', 'leg-curl', 'calf-raise'] },
  'shoulders':  { name: 'Shoulders', short: 'Shldrs', color: 'black', ex: ['overhead-press', 'lateral-raise', 'rear-delt-fly', 'face-pull'] },
  'arms':       { name: 'Arms', short: 'Arms', color: 'black', ex: ['barbell-curl', 'skull-crusher', 'hammer-curl', 'triceps-pushdown'] },
  'full':       { name: 'Full body', short: 'Full', color: 'green', ex: ['back-squat', 'bench-press', 'barbell-row', 'plank'] },
  'core':       { name: 'Core', short: 'Core', color: 'black', ex: ['plank', 'hanging-leg-raise', 'cable-crunch'] },
  'cardio':     { name: 'Cardio', short: 'Cardio', color: 'black', ex: ['run'] },
};
export const isFocus = (f) => Object.hasOwn(FOCUS, f);

// Monday first. null is a rest day.
export const DEFAULT_WEEK = ['legs', 'chest-tri', 'back-bi', 'legs-arms', null, null, null];
export const REACTIONS = ['👏', '🔥', '💪', '👑'];
export const SHARE_LEVELS = ['checkins', 'highlights', 'everything'];
export const COLORS = ['red', 'blue', 'yellow', 'green', 'violet', 'black'];
