// Exercises, workout types and starter templates. Used by the app and the server.

// kind: weight = load x reps, body = bodyweight x reps (optional added load),
//       time = seconds held, cardio = minutes (optional distance),
//       assist = reps with help: the weight is what the machine takes off you, so less is better
// uni:  done one side at a time, so reps count for each side
// start = first-time suggestion in kg, deliberately light
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const REGION = { quads: 'lower', hamstrings: 'lower', glutes: 'lower', calves: 'lower', core: 'core', cardio: 'cardio', mobility: 'core', 'full body': 'full' };
export const GROUPS = { chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Core', 'full body': 'Full body', cardio: 'Cardio', mobility: 'Mobility' };
export const EQUIPMENT = { barbell: 'Barbell', dumbbell: 'Dumbbell', kettlebell: 'Kettlebell', cable: 'Cable', machine: 'Machine', smith: 'Smith machine', ez: 'EZ bar', trap: 'Trap bar', landmine: 'Landmine', plate: 'Weight plate', band: 'Band', body: 'Bodyweight' };

// name | search words | equipment | sets | low reps | high reps | start kg | flags (u = one side, b = bodyweight, t = timed, s = a skill step, never loaded, a = assisted)
const LIST = {
  quads: `
    Back squat|legs glutes|barbell|4|6|8|20
    Front squat|legs|barbell|3|6|8|20
    High-bar squat|legs|barbell|4|6|10|20
    Low-bar squat|legs glutes powerlifting|barbell|4|4|6|20
    Box squat|legs glutes|barbell|4|4|6|20
    Zercher squat|legs core|barbell|3|6|8|20
    Safety bar squat|legs ssb|barbell|4|6|8|30
    Overhead squat|legs shoulders mobility|barbell|3|5|8|20
    Smith machine squat|legs|smith|3|8|12|20
    Goblet squat|legs|dumbbell|3|10|12|12
    Dumbbell squat|legs|dumbbell|3|8|12|10
    Landmine squat|legs|landmine|3|10|12|10
    Belt squat|legs glutes|machine|3|8|12|30
    Hack squat|legs|machine|3|8|12|30
    Pendulum squat|legs|machine|3|8|12|20
    V-squat|legs|machine|3|8|12|30
    Leg press|legs glutes|machine|3|10|12|40
    Single-leg press|legs glutes unilateral|machine|3|10|12|20|u
    Leg extension|legs|machine|3|12|15|20
    Bulgarian split squat|legs glutes unilateral rear foot elevated|dumbbell|3|8|10|7.5|u
    Split squat|legs glutes unilateral|dumbbell|3|8|12|7.5|u
    Walking lunge|legs glutes unilateral|dumbbell|3|10|12|7.5|u
    Reverse lunge|legs glutes unilateral|dumbbell|3|8|12|7.5|u
    Forward lunge|legs glutes unilateral|dumbbell|3|8|12|7.5|u
    Lateral lunge|legs adductors groin unilateral cossack|dumbbell|3|8|12|5|u
    Barbell lunge|legs glutes unilateral|barbell|3|8|10|20|u
    Step-up|legs glutes unilateral box|dumbbell|3|8|12|7.5|u
    Pistol squat|legs unilateral|body|3|3|8||ub
    Shrimp squat|legs unilateral|body|3|3|8||ub
    Sissy squat|legs|body|3|8|15||b
    Reverse Nordic curl|legs|body|3|6|12||b
    Spanish squat|legs knee band|band|3|12|20||b
    Bodyweight squat|legs air squat|body|3|15|25||b
    Jump squat|legs plyometric|body|3|6|10||b
    Box jump|legs plyometric|body|3|4|6||b
    Wall sit|legs isometric|body|3|30|60||t
    Sled push|legs conditioning prowler|machine|4|20|30||t
    Cossack squat|legs adductors mobility unilateral|body|3|5|8||ubs
    Bodyweight split squat|legs glutes unilateral|body|3|8|12||ubs
    Bodyweight Bulgarian split squat|legs glutes unilateral rear foot elevated|body|3|6|10||ubs
    Box pistol squat|legs unilateral assisted|body|3|4|8||ubs
    Beginner shrimp squat|legs unilateral|body|3|4|8||ubs`,
  hamstrings: `
    Deadlift|glutes back legs conventional|barbell|3|4|6|40
    Sumo deadlift|glutes legs|barbell|3|4|6|40
    Trap bar deadlift|glutes legs hex|trap|3|5|8|40
    Romanian deadlift|glutes legs rdl|barbell|3|8|10|30
    Stiff-leg deadlift|glutes legs|barbell|3|8|10|30
    Deficit deadlift|glutes legs back|barbell|3|4|6|40
    Rack pull|glutes back legs block|barbell|3|4|6|40
    Dumbbell Romanian deadlift|glutes legs rdl|dumbbell|3|8|12|12
    Single-leg Romanian deadlift|glutes legs unilateral balance rdl|dumbbell|3|8|10|7.5|u
    Kickstand Romanian deadlift|glutes legs unilateral b-stance|dumbbell|3|8|12|10|u
    Good morning|glutes back legs|barbell|3|8|12|20
    Leg curl|legs lying|machine|3|10|12|20
    Seated leg curl|legs|machine|3|10|12|20
    Standing leg curl|legs unilateral|machine|3|10|12|10|u
    Nordic curl|legs|body|3|4|8||b
    Glute-ham raise|glutes legs ghd|body|3|6|12||b
    Swiss ball leg curl|legs stability|body|3|10|15||b
    Slider leg curl|legs|body|3|8|12||b
    Cable pull-through|glutes legs|cable|3|12|15|15
    Kettlebell swing|glutes legs conditioning|kettlebell|4|12|20|12
    Negative Nordic curl|legs eccentric|body|3|3|5||bs`,
  glutes: `
    Hip thrust|legs|barbell|3|8|12|30
    Single-leg hip thrust|legs unilateral|body|3|8|12||ub
    Hip thrust machine|legs|machine|3|8|12|30
    Glute bridge|legs|body|3|12|20||b
    Barbell glute bridge|legs|barbell|3|8|12|30
    Hip abduction|legs abductors|machine|3|12|15|25
    Cable hip abduction|legs abductors unilateral|cable|3|12|15|5|u
    Hip adduction|legs adductors groin inner thigh|machine|3|12|15|25
    Copenhagen plank|legs adductors groin unilateral|body|3|15|30||ut
    Cable kickback|legs unilateral|cable|3|12|15|5|u
    Glute kickback machine|legs unilateral|machine|3|10|15|15|u
    Banded lateral walk|legs abductors|band|3|12|20||ub
    Clamshell|legs abductors|band|3|12|20||ub
    Frog pump|legs|body|3|15|30||b
    Back extension|hamstrings legs lower back hyperextension|body|3|10|15||b
    Reverse hyperextension|hamstrings legs lower back|machine|3|10|15|20
    Curtsy lunge|legs unilateral|dumbbell|3|8|12|7.5|u
    Single-leg glute bridge|legs hamstrings unilateral|body|3|8|12||ubs`,
  calves: `
    Calf raise|legs|machine|4|12|15|30
    Seated calf raise|legs soleus|machine|3|12|15|20
    Standing calf raise|legs|machine|4|10|15|30
    Single-leg calf raise|legs unilateral|body|3|10|15||ub
    Leg press calf raise|legs|machine|4|12|15|40
    Donkey calf raise|legs|machine|3|12|15|30
    Smith machine calf raise|legs|smith|4|10|15|30
    Tibialis raise|legs shin|body|3|15|25||b
    Pogo jump|legs plyometric|body|3|15|25||b`,
  chest: `
    Bench press|triceps push|barbell|4|6|8|20
    Incline bench press|push upper chest|barbell|3|6|10|20
    Decline bench press|push lower chest|barbell|3|6|10|20
    Larsen press|triceps push powerlifting|barbell|3|6|8|20
    Spoto press|triceps push powerlifting|barbell|3|5|8|20
    Floor press|triceps push|barbell|3|6|10|20
    Smith machine bench press|push|smith|3|8|12|20
    Smith machine incline press|push upper chest|smith|3|8|12|20
    Dumbbell bench press|push|dumbbell|3|8|10|12
    Incline dumbbell press|push upper chest|dumbbell|3|8|10|10
    Decline dumbbell press|push lower chest|dumbbell|3|8|10|12
    Single-arm dumbbell press|push unilateral core|dumbbell|3|8|10|10|u
    Dumbbell squeeze press|push hex|dumbbell|3|10|12|8
    Chest press machine|push|machine|3|8|12|20
    Incline press machine|push upper chest hammer strength|machine|3|8|12|20
    Single-arm chest press machine|push unilateral|machine|3|8|12|10|u
    Landmine press|shoulders push unilateral upper chest|landmine|3|8|12|10|u
    Cable fly|crossover|cable|3|12|15|7.5
    High-to-low cable fly|lower chest crossover|cable|3|12|15|7.5
    Low-to-high cable fly|upper chest crossover|cable|3|12|15|5
    Single-arm cable fly|unilateral|cable|3|12|15|5|u
    Cable chest press|push|cable|3|10|12|10
    Dumbbell fly|chest|dumbbell|3|10|12|7.5
    Incline dumbbell fly|upper chest|dumbbell|3|10|12|6
    Pec deck|fly machine|machine|3|10|15|20
    Push-up|triceps push|body|3|10|20||b
    Incline push-up|triceps push|body|3|10|20||b
    Decline push-up|triceps push|body|3|8|15||b
    Deficit push-up|triceps push|body|3|8|15||b
    Archer push-up|triceps push unilateral|body|3|4|8||ub
    Dip|triceps push|body|3|6|12||b
    Ring dip|triceps push|body|3|5|10||b
    Assisted dip|triceps push|machine|3|6|10|30|a
    Dumbbell pullover|back lats|dumbbell|3|10|12|12
    Svend press|squeeze|plate|3|12|15|5
    Wall push-up|triceps push|body|3|8|15||bs
    Knee push-up|triceps push|body|3|6|12||bs
    Clap push-up|triceps push explosive plyometric|body|3|3|6||bs
    Pseudo planche push-up|triceps push shoulders lean|body|3|4|8||bs
    Incline one-arm push-up|triceps push unilateral|body|3|3|6||ubs
    One-arm push-up|triceps push unilateral|body|3|1|3||ubs
    Support hold|triceps push parallel bars|body|3|15|30||ts
    Negative dip|triceps push eccentric|body|3|3|5||bs
    Straight bar dip|triceps push muscle-up|body|3|3|6||bs
    Ring support hold|triceps push|body|3|10|20||ts
    Rings turned out dip|triceps push rto|body|3|2|5||bs`,
  back: `
    Pull-up|lats biceps pull|body|3|5|10||b
    Chin-up|biceps lats pull|body|3|5|10||b
    Neutral-grip pull-up|lats biceps pull|body|3|5|10||b
    Assisted pull-up|lats biceps pull|machine|3|6|10|30|a
    Assisted chin-up|lats biceps pull|machine|3|6|10|30|a
    Archer pull-up|lats biceps pull unilateral|body|3|3|6||ub
    Muscle-up|lats chest pull|body|3|2|6||b
    Dead hang|grip lats|body|3|30|60||t
    Scapular pull-up|traps|body|3|8|12||b
    Lat pulldown|lats pull|cable|4|8|10|30
    Close-grip lat pulldown|lats pull v-bar|cable|3|8|12|30
    Wide-grip lat pulldown|lats pull|cable|3|8|12|30
    Single-arm lat pulldown|lats pull unilateral|cable|3|10|12|12.5|u
    Straight-arm pulldown|lats|cable|3|12|15|12.5
    Pulldown machine|lats pull hammer strength|machine|3|8|12|30
    Barbell row|pull bent over|barbell|4|6|10|20
    Pendlay row|pull|barbell|4|5|8|20
    Yates row|pull underhand|barbell|3|8|10|20
    Dumbbell row|pull unilateral single arm|dumbbell|3|8|12|15|u
    Kroc row|pull unilateral|dumbbell|2|15|25|20|u
    Chest-supported row|pull incline|dumbbell|3|8|12|12
    Chest-supported row machine|pull|machine|3|8|12|20
    Seated cable row|pull|cable|3|10|12|30
    Single-arm cable row|pull unilateral|cable|3|10|12|12.5|u
    T-bar row|pull|machine|3|8|12|20
    Landmine row|pull|landmine|3|8|12|15
    Meadows row|pull unilateral lats|landmine|3|8|12|10|u
    Machine row|pull hammer strength|machine|3|8|12|25
    Single-arm machine row|pull unilateral|machine|3|8|12|15|u
    Seal row|pull|barbell|3|8|10|20
    Inverted row|pull bodyweight australian|body|3|8|15||b
    Ring row|pull|body|3|8|15||b
    Renegade row|pull core unilateral|dumbbell|3|6|10|7.5|u
    Shrug|traps|dumbbell|3|10|15|20
    Barbell shrug|traps|barbell|3|10|15|40
    Superman|lower back|body|3|10|15||b
    Negative pull-up|lats biceps pull eccentric|body|3|3|5||bs
    Chest-to-bar pull-up|lats biceps pull explosive|body|3|2|5||bs
    L-sit pull-up|lats biceps pull core|body|3|2|5||bs
    One-arm chin-up negative|lats biceps pull unilateral eccentric|body|3|1|3||ubs
    One-arm chin-up|lats biceps pull unilateral pull-up|body|1|1|1||ubs
    Skin the cat|lats shoulders rings|body|3|2|5||bs
    German hang|shoulders stretch rings|body|3|10|20||ts
    Tuck front lever|lats core isometric|body|3|8|20||ts
    Advanced tuck front lever|lats core isometric|body|3|5|12||ts
    One-leg front lever|lats core isometric unilateral|body|3|4|10||uts
    Straddle front lever|lats core isometric|body|3|3|8||ts
    Front lever|lats core isometric|body|3|2|5||ts
    Tuck back lever|shoulders biceps isometric|body|3|6|15||ts
    Advanced tuck back lever|shoulders biceps isometric|body|3|5|12||ts
    Straddle back lever|shoulders biceps isometric|body|3|4|10||ts
    Back lever|shoulders biceps isometric|body|3|3|8||ts`,
  shoulders: `
    Overhead press|push military ohp|barbell|4|5|8|20
    Seated overhead press|push|barbell|3|6|10|20
    Push press|push power legs|barbell|3|4|6|20
    Z press|push core|barbell|3|6|8|20
    Behind-the-neck press|push|barbell|3|8|10|20
    Smith machine shoulder press|push|smith|3|8|12|20
    Dumbbell shoulder press|push|dumbbell|3|8|10|10
    Single-arm dumbbell shoulder press|push unilateral core|dumbbell|3|8|10|8|u
    Arnold press|push|dumbbell|3|8|12|8
    Shoulder press machine|push|machine|3|8|12|20
    Kettlebell press|push unilateral|kettlebell|3|5|8|8|u
    Pike push-up|push|body|3|6|12||b
    Handstand push-up|push|body|3|3|8||b
    Handstand hold|push balance|body|3|20|40||t
    Lateral raise|side delts|dumbbell|3|12|15|5
    Cable lateral raise|side delts unilateral|cable|3|12|15|2.5|u
    Lateral raise machine|side delts|machine|3|12|15|15
    Lean-away lateral raise|side delts unilateral|dumbbell|3|12|15|4|u
    Front raise|front delts|dumbbell|3|12|15|5
    Cable front raise|front delts|cable|3|12|15|5
    Plate front raise|front delts|plate|3|12|15|5
    Upright row|traps side delts|barbell|3|10|12|20
    Cable upright row|traps side delts|cable|3|10|15|12.5
    Rear delt fly|rear delts|dumbbell|3|12|15|5
    Reverse pec deck|rear delts machine|machine|3|12|15|15
    Cable rear delt fly|rear delts|cable|3|12|15|2.5
    Face pull|rear delts back|cable|3|12|15|12.5
    Band pull-apart|rear delts|band|3|15|25||b
    Y-raise|rear delts traps|dumbbell|3|10|15|2.5
    Cable external rotation|rotator cuff unilateral|cable|3|12|15|2.5|u
    Cable internal rotation|rotator cuff unilateral|cable|3|12|15|5|u
    Cuban press|rotator cuff|dumbbell|3|10|12|4
    Box pike hold|push handstand balance|body|3|15|30||ts
    Elevated pike push-up|push handstand|body|3|4|8||bs
    Wall handstand|push balance chest to wall|body|3|15|30||ts
    Handstand shoulder tap|push balance wall unilateral|body|3|4|8||ubs
    Negative handstand push-up|push eccentric wall|body|3|2|4||bs
    Wall handstand push-up|push hspu|body|3|2|5||bs
    Freestanding handstand|push balance|body|3|5|20||ts
    Freestanding handstand push-up|push balance hspu|body|2|1|2||bs
    Frog stand|push balance crow|body|3|10|20||ts
    Planche lean|push isometric|body|3|15|30||ts
    Tuck planche|push isometric|body|3|5|15||ts
    Advanced tuck planche|push isometric|body|3|4|10||ts
    Straddle planche|push isometric|body|3|3|8||ts
    Full planche|push isometric|body|3|1|3||ts`,
  biceps: `
    Barbell curl|arms|barbell|3|8|12|20
    EZ bar curl|arms|ez|3|8|12|15
    Dumbbell curl|arms|dumbbell|3|10|12|7.5
    Alternating dumbbell curl|arms unilateral|dumbbell|3|8|12|7.5|u
    Hammer curl|forearms arms|dumbbell|3|10|12|7.5
    Cross-body hammer curl|forearms arms unilateral|dumbbell|3|10|12|7.5|u
    Incline dumbbell curl|arms|dumbbell|3|10|12|6
    Preacher curl|arms|machine|3|8|12|15
    EZ bar preacher curl|arms|ez|3|8|12|12.5
    Single-arm preacher curl|arms unilateral|dumbbell|3|8|12|6|u
    Concentration curl|arms unilateral|dumbbell|3|10|12|6|u
    Spider curl|arms|dumbbell|3|10|12|6
    Zottman curl|forearms arms|dumbbell|3|8|12|6
    Drag curl|arms|barbell|3|8|12|15
    Cable curl|arms|cable|3|10|15|12.5
    Single-arm cable curl|arms unilateral|cable|3|10|15|5|u
    Bayesian curl|arms unilateral behind|cable|3|10|15|5|u
    Rope hammer curl|forearms arms|cable|3|10|15|12.5
    High cable curl|arms|cable|3|12|15|7.5
    Curl machine|arms|machine|3|10|12|15`,
  triceps: `
    Close-grip bench press|chest arms push|barbell|3|6|10|20
    Skull crusher|arms lying extension|barbell|3|8|12|20
    EZ bar skull crusher|arms|ez|3|8|12|15
    Dumbbell skull crusher|arms|dumbbell|3|10|12|6
    JM press|arms push|barbell|3|6|10|20
    Tate press|arms|dumbbell|3|10|12|6
    Triceps pushdown|arms|cable|3|10|12|12.5
    Rope pushdown|arms|cable|3|10|15|12.5
    Single-arm pushdown|arms unilateral|cable|3|10|15|5|u
    Overhead triceps extension|arms|cable|3|10|12|10
    Dumbbell overhead extension|arms|dumbbell|3|10|12|10
    Single-arm overhead extension|arms unilateral|dumbbell|3|10|12|5|u
    Cross-body cable extension|arms unilateral|cable|3|10|15|5|u
    Triceps kickback|arms unilateral|dumbbell|3|12|15|4|u
    Triceps extension machine|arms|machine|3|10|12|15
    Triceps dip machine|arms push|machine|3|8|12|30
    Bench dip|arms push|body|3|10|20||b
    Diamond push-up|arms chest push|body|3|8|15||b`,
  forearms: `
    Wrist curl|arms grip|barbell|3|12|20|15
    Reverse wrist curl|arms grip|barbell|3|12|20|10
    Reverse curl|arms biceps|ez|3|10|12|10
    Farmer carry|grip core traps conditioning|dumbbell|3|30|45||t
    Suitcase carry|grip core obliques unilateral|dumbbell|3|20|40||ut
    Plate pinch|grip|plate|3|20|40||t
    Wrist roller|arms grip|plate|3|2|4|2.5
    Gripper|grip unilateral|machine|3|8|15|20|u`,
  core: `
    Plank|abs|body|3|30|60||t
    Side plank|abs obliques unilateral|body|3|20|45||ut
    Hollow hold|abs|body|3|20|40||t
    L-sit|abs|body|3|10|30||t
    Hanging leg raise|abs|body|3|8|15||b
    Hanging knee raise|abs|body|3|10|15||b
    Toes-to-bar|abs|body|3|5|12||b
    Captain's chair leg raise|abs|body|3|10|15||b
    Lying leg raise|abs|body|3|10|20||b
    Crunch|abs|body|3|15|25||b
    Cable crunch|abs|cable|3|10|15|20
    Crunch machine|abs|machine|3|10|15|20
    Decline sit-up|abs|body|3|10|15||b
    Sit-up|abs|body|3|15|25||b
    V-up|abs|body|3|10|15||b
    Ab wheel|abs rollout|body|3|6|12||b
    Barbell rollout|abs|barbell|3|6|12||b
    Dragon flag|abs|body|3|3|8||b
    Dead bug|abs unilateral|body|3|8|12||ub
    Bird dog|abs lower back unilateral|body|3|8|12||ub
    Pallof press|abs obliques anti-rotation unilateral|cable|3|10|12|7.5|u
    Cable woodchop|abs obliques rotation unilateral|cable|3|10|15|10|u
    Landmine rotation|abs obliques|landmine|3|8|12|5
    Russian twist|abs obliques|plate|3|16|30|5
    Side bend|obliques unilateral|dumbbell|3|12|15|12|u
    Bicycle crunch|abs obliques|body|3|16|30||b
    Mountain climber|abs conditioning|body|3|20|45||t
    Foot-supported L-sit|abs isometric|body|3|10|20||ts
    Tuck L-sit|abs isometric|body|3|8|20||ts
    One-leg L-sit|abs isometric unilateral|body|3|6|15||uts
    V-sit|abs isometric|body|3|3|8||ts
    Dragon flag negative|abs eccentric|body|3|2|5||bs`,
  'full body': `
    Power clean|olympic legs back|barbell|4|2|4|20
    Hang clean|olympic legs back|barbell|4|2|4|20
    Clean and jerk|olympic|barbell|5|1|3|20
    Snatch|olympic|barbell|5|1|3|20
    Power snatch|olympic|barbell|4|2|3|20
    Clean pull|olympic back legs|barbell|3|3|5|30
    Kettlebell clean and press|conditioning unilateral|kettlebell|3|5|8|8|u
    Kettlebell snatch|conditioning unilateral|kettlebell|3|6|10|8|u
    Turkish get-up|core shoulders unilateral|kettlebell|3|1|3|8|u
    Thruster|legs shoulders conditioning|barbell|3|8|12|20
    Dumbbell thruster|legs shoulders conditioning|dumbbell|3|8|12|7.5
    Man maker|conditioning|dumbbell|3|5|8|7.5
    Wall ball|legs shoulders conditioning medicine ball|plate|3|12|20|4
    Medicine ball slam|core conditioning|plate|3|10|15|4
    Burpee|conditioning|body|3|8|15||b
    Bear crawl|core conditioning|body|3|20|40||t
    Battle ropes|arms conditioning|machine|4|20|40||t
    Tire flip|strongman|machine|3|4|8|60
    Atlas stone|strongman|machine|3|2|5|30
    Sandbag carry|strongman core|machine|3|20|40||t
    Yoke carry|strongman legs core|machine|3|15|30||t`,
  mobility: `
    Hip flexor stretch|legs couch stretch unilateral|body|2|30|60||ut
    Hamstring stretch|legs unilateral|body|2|30|60||ut
    Pigeon stretch|glutes hips unilateral|body|2|30|60||ut
    90/90 hip switch|hips|body|2|8|12||b
    Ankle mobility|calves unilateral|body|2|10|15||ub
    Deep squat hold|hips ankles legs|body|2|30|60||t
    World's greatest stretch|hips back unilateral|body|2|5|8||ub
    Thoracic rotation|upper back unilateral|body|2|8|12||ub
    Cat-cow|back spine|body|2|8|12||b
    Doorway chest stretch|chest shoulders|body|2|30|60||t
    Shoulder dislocate|shoulders band|band|2|10|15||b
    Foam rolling|recovery|body|1|60|180||t`,
};
const CARDIO = `Run|treadmill jog|20|30;Interval run|sprints hiit|10|20;Incline walk|treadmill 12-3-30|20|30;Walk|steps|20|45;Hike|outdoors|45|90;Ruck|weighted walk|30|60;Bike|cycling|20|30;Spin class|cycling|30|45;Assault bike|air bike conditioning|10|20;Rowing machine|erg row|10|20;Ski erg|conditioning|10|20;Stair climber|stairmaster|10|20;Elliptical|cross trainer|20|30;Swim|laps|20|30;Jump rope|skipping|5|10;Basketball|sport|30|60;Soccer|sport football|30|60;Tennis|sport racket|45|60;Pickleball|sport racket|45|60;Climbing|bouldering grip|45|60;Boxing|bag conditioning martial arts|20|30;Yoga|flexibility|20|45;Pilates|core|20|45;Dance|class|20|45`;

const row = (group, line) => {
  const [name, words, eq, sets, lo, hi, start, flags = ''] = line.trim().split('|');
  return { id: slug(name), name, region: REGION[group] || 'upper', group, muscles: `${group} ${words}`, eq, sets: +sets, lo: +lo, hi: +hi, kind: flags.includes('a') ? 'assist' : flags.includes('b') ? 'body' : flags.includes('t') ? 'time' : 'weight', start: start ? +start : null, uni: flags.includes('u'), ...(flags.includes('s') && { plain: true }) };
};
export const EXERCISES = [
  ...Object.entries(LIST).flatMap(([g, text]) => text.trim().split('\n').map((l) => row(g, l))),
  ...CARDIO.split(';').map((l) => { const [name, words, lo, hi] = l.split('|'); return { id: slug(name), name, region: 'cardio', group: 'cardio', muscles: `cardio ${words}`, eq: 'cardio', sets: 1, lo: +lo, hi: +hi, kind: 'cardio', start: null, uni: false }; }),
];
export const EX = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

/* ---------- variations ---------- */
// A variation is part of the id: 'leg-extension~uni~s-paused'. So a one-leg set never mixes
// with two-leg history, targets or records, and everything keyed by id simply works.
export const GRIPS = { wide: 'Wide grip', close: 'Close grip', neutral: 'Neutral grip', under: 'Underhand', over: 'Overhand', mixed: 'Mixed grip', rope: 'Rope', straight: 'Straight bar', vbar: 'V-bar', handle: 'Single handle', fat: 'Thick grip' };
export const POSITIONS = { seated: 'Seated', standing: 'Standing', lying: 'Lying', kneeling: 'Kneeling', incline: 'Incline', decline: 'Decline', deficit: 'Deficit', supported: 'Chest supported', heels: 'Heels raised' };
export const STYLES = { paused: 'Paused', slow: 'Slow lowering', explosive: 'Explosive', partial: 'Partial reps', stretch: 'Stretched partials', half: 'One and a half reps', dead: 'Dead stop', bands: 'With bands', chains: 'With chains' };
export const GEAR = { belt: 'Belt', straps: 'Lifting straps', wraps: 'Wrist wraps', elbow: 'Elbow sleeves', sleeves: 'Knee sleeves', kneewraps: 'Knee wraps', shoes: 'Lifting shoes', chalk: 'Chalk', vest: 'Weighted vest' };
const AXES = { e: ['eq', EQUIPMENT], g: ['grip', GRIPS], p: ['pos', POSITIONS], s: ['style', STYLES] };
const has = (o, k) => Object.hasOwn(o, k);

export const readVariant = (id) => {
  const [base, ...mods] = String(id).split('~'), v = { base, uni: null, eq: null, grip: null, pos: null, style: null };
  for (const m of mods) {
    if (m === 'uni') v.uni = true; else if (m === 'bi') v.uni = false;
    else { const axis = has(AXES, m[0]) && m[1] === '-' ? AXES[m[0]] : null; if (axis && has(axis[1], m.slice(2))) v[axis[0]] = m.slice(2); }
  }
  return v;
};
export const variantId = (base, v) => {
  const b = EX[base], uni = !!b?.uni;
  return [base, v.uni != null && v.uni !== uni && (v.uni ? 'uni' : 'bi'), v.eq && v.eq !== b?.eq && `e-${v.eq}`, v.grip && `g-${v.grip}`, v.pos && `p-${v.pos}`, v.style && `s-${v.style}`].filter(Boolean).join('~');
};
const START = { barbell: 20, dumbbell: 7.5, kettlebell: 8, cable: 10, machine: 15, smith: 20, ez: 12.5, trap: 30, landmine: 10, plate: 5 };
const cache = new Map();

// Unknown ids are custom exercises: the log entry itself carries name and kind.
export const exInfo = (entry) => {
  const known = cache.get(entry.id);
  if (known) return known;
  const v = readVariant(entry.id), listed = has(EX, v.base);
  // your own exercises called "assisted ..." count as assisted, however they were first set up
  const kind = /\bassist/i.test(entry.name || '') && ['weight', 'body', undefined].includes(entry.kind) ? 'assist' : entry.kind;
  const b = listed ? EX[v.base] : { id: v.base, name: entry.name || 'Exercise', region: 'upper', group: '', muscles: '', eq: 'other', sets: 3, lo: 8, hi: 12, kind: kind || 'weight', start: kind === 'assist' ? 30 : null, uni: false };
  if (!entry.id.includes('~')) { if (listed) cache.set(entry.id, b); return b; }
  const uni = v.uni ?? b.uni, eq = v.eq || b.eq, loose = v.eq === 'band' || v.eq === 'body';
  const words = [v.eq && EQUIPMENT[v.eq], v.uni === true && 'one side', v.uni === false && 'both sides', v.grip && GRIPS[v.grip], v.pos && POSITIONS[v.pos], v.style && STYLES[v.style]].filter(Boolean).map((w, i) => (i || w.startsWith('EZ') || w.startsWith('V-') ? w.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()) : w.toLowerCase()));
  const helped = v.eq === 'machine' && b.kind === 'body' && /\b(pull|push)\b/.test(b.muscles); // a pull-up or dip on the assisted machine
  const start = helped ? 30 : v.eq ? START[v.eq] ?? null : b.start;
  const out = { ...b, id: entry.id, base: v.base, title: b.name, detail: words.join(', ').replace(/^./, (c) => c.toUpperCase()), name: `${b.name} (${words.join(', ')})`, eq, uni, kind: helped ? 'assist' : b.kind === 'weight' && loose ? 'body' : b.kind, start: start && uni && !b.uni ? Math.max(2.5, start / 2) : start };
  if (listed) cache.set(entry.id, out);
  return out;
};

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
  'calisthenics': { name: 'Calisthenics', short: 'Skills', color: 'black', ex: ['pull-up', 'push-up', 'bodyweight-squat', 'hollow-hold'] }, // the real list comes from the skill tree
  'cardio':     { name: 'Cardio', short: 'Cardio', color: 'black', ex: ['run'] },
};
export const isFocus = (f) => Object.hasOwn(FOCUS, f);

// Monday first. null is a rest day.
export const DEFAULT_WEEK = ['legs', 'chest-tri', 'back-bi', 'legs-arms', null, null, null];
export const REACTIONS = ['👏', '🔥', '💪', '👑'];
export const SHARE_LEVELS = ['checkins', 'highlights', 'everything'];
export const COLORS = ['red', 'blue', 'yellow', 'green', 'violet', 'black'];
