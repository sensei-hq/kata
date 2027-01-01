/** Tagged Exercise Library catalog.
 * Guidance entries animated by Lin/Shao. Animation files live in
 * static/chibi/anim-lib-<slug>.webp (generated in batches); until a file
 * exists the UI shows the static chibi tile (src/lib/tiles.ts — never
 * emoji). A few entries reuse loops
 * that already exist (standard push-up, strict pull-up, knee strikes,
 * horse stance, Surya Namaskar). */
import { assetUrl } from './assets';

export type LibCategory = 'push' | 'pull' | 'kickboxing' | 'yoga' | 'taichi' | 'breathing';
export type LibDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type LibType = 'strength' | 'mobility' | 'balance' | 'breathing' | 'meditation';

export interface LibEntry {
  slug: string;
  name: string;
  category: LibCategory;
  difficulty: LibDifficulty;
  equipment: string[];
  muscles: string[];
  type: LibType;
  anim: string;
  cues: string[];
  mistakes: string[];
  progression: string;
  regression: string;
  /** Daily 108 exercise + variant this entry can be used as. */
  daily108?: { exerciseId: string; variant: string };
  caution?: string;
}

export const LIB_CATEGORIES: { id: LibCategory; label: string }[] = [
  { id: 'push', label: "Push" },
  { id: 'pull', label: "Pull" },
  { id: 'kickboxing', label: "Kickboxing / Martial" },
  { id: 'yoga', label: "Yoga" },
  { id: 'taichi', label: "Tai Chi / Qigong" },
  { id: 'breathing', label: "Breathing / Meditation" },
];

/** Row tuple; the legacyEmoji column is retained positionally in the
 * data below but ignored — tile art comes from src/lib/tiles.ts. */
type Row = [slug: string, name: string, difficulty: LibDifficulty, equipment: string, muscles: string, type: LibType, legacyEmoji: string, cues: string, mistakes: string, progression: string, regression: string, variant?: string | null, caution?: string];

function build(category: LibCategory, exerciseId: string | null, rows: Row[]): LibEntry[] {
  return rows.map(([slug, name, difficulty, equipment, muscles, type, , cues, mistakes, progression, regression, variant, caution]) => ({
    slug, name, category, difficulty,
    equipment: equipment.split(',').map((s) => s.trim()),
    muscles: muscles.split(',').map((s) => s.trim()),
    type,
    anim: ANIM_OVERRIDES[slug] ?? assetUrl(`anim-lib-${slug}.webp`),
    cues: cues.split(';').map((s) => s.trim()).filter(Boolean),
    mistakes: mistakes.split(';').map((s) => s.trim()).filter(Boolean),
    progression, regression,
    daily108: exerciseId && variant ? { exerciseId, variant } : undefined,
    caution: caution === 'caution'
      ? 'Vigorous breathwork: skip if pregnant, or with uncontrolled blood pressure, heart conditions, glaucoma, or recent surgery; stop if dizzy. Learn from a qualified teacher.'
      : caution
  }));
}

const ANIM_OVERRIDES: Record<string, string> = {
  'push-standard': assetUrl('anim-pushup.webp'),
  'pull-strict': assetUrl('anim-pullup.webp'),
  'kick-knee': assetUrl('anim-abs-knee.webp'),
  'kick-horse': assetUrl('anim-abs-horse.webp'),
  'yoga-surya': assetUrl('anim-surya.webp'),
};

const PUSH_ROWS: Row[] = [
  ["push-standard", "Standard push-up", "beginner", "none", "chest, triceps, core", "strength", "💪", "Straight line head to heels; elbows ~45°; chest to fist-height from floor.", "Sagging hips; half reps.", "Decline or weighted.", "Incline or knee.", "Standard"],
  ["push-diamond", "Diamond push-up", "intermediate", "none", "triceps, chest", "strength", "💎", "Thumbs and index fingers touch under sternum; elbows track back.", "Flaring elbows; shrugging.", "Slow eccentrics.", "Incline diamond.", "Diamond"],
  ["push-wide", "Wide push-up", "beginner", "none", "chest, shoulders", "strength", "👐", "Hands 1.5x shoulder width; slight turn-out; full depth.", "Over-widening stresses shoulders.", "Decline wide.", "Standard.", "Wide"],
  ["push-narrow", "Narrow push-up", "intermediate", "none", "triceps, chest", "strength", "🤏", "Hands under shoulders; elbows hug ribs.", "Wrists collapsing inward.", "Diamond.", "Standard.", "Narrow"],
  ["push-decline", "Decline push-up", "intermediate", "bench", "upper chest, shoulders", "strength", "📐", "Feet on bench; body straight; head neutral.", "Piking hips to cheat depth.", "Higher bench.", "Standard.", "Decline"],
  ["push-incline", "Incline push-up", "beginner", "bench", "chest, triceps", "strength", "🪜", "Hands on bench/counter; straight line; full range.", "Bending at hips.", "Lower surface.", "Wall push-up.", "Incline"],
  ["push-pike", "Pike push-up", "intermediate", "none", "shoulders, triceps", "strength", "🔺", "Hips high, head between arms; lower crown toward floor.", "Turning it into a chest push-up.", "Elevated feet pike.", "Incline pike.", "Pike"],
  ["push-archer", "Archer push-up", "advanced", "none", "chest, triceps, core", "strength", "🏹", "One arm bends, other stays straight out to side; shift weight side to side.", "Rotating hips open.", "One-arm progression work.", "Assisted archer, shorter range.", "Archer"],
  ["push-weighted", "Weighted push-up", "intermediate", "weight", "chest, triceps, core", "strength", "🎒", "Plate/backpack centered on upper back; brace before each rep.", "Load sliding to neck; sagging.", "Add load gradually.", "Standard.", "Weighted"],
  ["push-up-down-plank", "Up-and-down plank", "intermediate", "none", "core, shoulders, triceps", "strength", "🔁", "Forearm plank to high plank, alternate lead arm; hips still.", "Rocking side to side.", "Add push-up each cycle.", "Knee plank version.", "Up-and-down plank"],
  ["push-row", "Push-up row", "intermediate", "weight", "back, chest, core", "strength", "🚣", "Push-up, then row dumbbell to ribs; hips square.", "Twisting open on the row.", "Heavier rows.", "Renegade row from knees.", "Push-up row"],
  ["push-single-leg", "Single-leg push-up", "intermediate", "none", "chest, core, glutes", "strength", "🦵", "One foot lifted, glute squeezed; hips level.", "Hip dropping on lifted side.", "Foot elevated single-leg.", "Standard.", "Single-leg"],
  ["push-rotational", "Rotational (T) push-up", "intermediate", "none", "chest, core, shoulders", "strength", "🔄", "Push up, rotate into side plank, top arm reaches up; alternate.", "Dropping hips in rotation.", "Add dumbbell in top hand.", "Knee rotational.", "Rotational (T)"],
  ["push-climber", "Climber push-up", "intermediate", "none", "chest, core, hip flexors", "strength", "🧗", "Push-up, drive knee to elbow, alternate; hips low.", "Bouncing hips high.", "Faster climbers between reps.", "Slow mountain climbers.", "Climber"],
  ["push-handstand", "Handstand push-up (wall)", "advanced", "wall", "shoulders, triceps", "strength", "🤸", "Wall-supported handstand; lower head to floor under control; press up. Bail safely sideways.", "Crashing down; arching back.", "Full range / freestanding work.", "Pike push-up, wall holds.", "Handstand (wall)"],
  ["push-one-arm", "One-arm push-up", "advanced", "none", "chest, triceps, core", "strength", "☝️", "Wide feet, free hand behind back; body rigid, slight angle.", "Twisting and shrugging.", "Feet together.", "Archer / incline one-arm.", "One-arm"],
];

const PULL_ROWS: Row[] = [
  ["pull-dead-hang", "Dead hang", "beginner", "bar", "grip, lats, shoulders", "strength", "🪢", "Full grip, shoulders engaged lightly, body still; breathe.", "Shrugging to ears; swinging.", "Longer hangs, towel grip.", "Feet-supported hang.", "Dead hang"],
  ["pull-scapular", "Scapular pull", "beginner", "bar", "lats, mid-back", "strength", "🦅", "Straight arms; pull shoulder blades down/back to lift body a few inches.", "Bending elbows.", "Pause at top.", "Band-assisted scapular pull.", "Scapular pull"],
  ["pull-band", "Band-assisted pull-up", "beginner", "band,bar", "lats, biceps", "strength", "🎗️", "Band under knee/foot; chin over bar; control the lower.", "Kicking; band doing all the work.", "Thinner band.", "Scapular pull + negatives.", "Assisted · band"],
  ["pull-chinup", "Chin-up", "intermediate", "bar", "biceps, lats", "strength", "💪", "Underhand grip shoulder width; chest to bar.", "Half reps; swinging.", "Weighted chin-up.", "Band-assisted chin-up.", "Chin-up"],
  ["pull-neutral", "Neutral-grip pull-up", "intermediate", "bar", "lats, biceps, forearms", "strength", "🤝", "Palms facing; elbows drive down; full hang start.", "Shrugging at top.", "Weighted neutral.", "Band-assisted neutral.", "Neutral grip"],
  ["pull-strict", "Strict pull-up", "intermediate", "bar", "lats, biceps, core", "strength", "🧗", "Overhand grip; dead hang to chin over bar; no kip.", "Kipping; chin barely reaching.", "Weighted pull-up.", "Band-assisted / negatives.", "Strict"],
  ["pull-negative", "Negative (eccentric) pull-up", "beginner", "bar,bench", "lats, biceps", "strength", "🐢", "Jump/step to top; lower as slowly as possible (5-10s).", "Dropping the last half.", "Longer lowers, pauses.", "Band-assisted negatives.", "Negative"],
  ["pull-muscle-up", "Muscle-up", "advanced", "bar", "lats, chest, triceps", "strength", "🚀", "Explosive pull to chest, transition over bar, press to lockout.", "Chicken-winging one arm over.", "Strict / slow muscle-up.", "Chest-to-bar + straight-bar dips.", "Muscle-up"],
  ["pull-single-arm-hang", "Single-arm hang", "intermediate", "bar", "grip, shoulder, core", "strength", "🖐️", "One hand grip, shoulder packed, body quiet; switch sides.", "Hanging passive on joint.", "Longer / towel hang.", "Two-hand hang, one hand assisting.", "Single-arm hang"],
  ["pull-one-arm", "One-arm pull-up", "advanced", "bar", "lats, biceps, grip", "strength", "☝️", "One arm, slight body angle; pull chin over bar under control.", "Twisting and kicking.", "Full range from dead hang.", "Archer pull-up, towel-assisted.", "One-arm"],
];

const KICKBOXING_ROWS: Row[] = [
  ["kick-jab-cross", "Jab-cross", "beginner", "none", "shoulders, core, legs", "strength", "🥊", "Step with jab, rotate hip/shoulder into cross; hands return to guard.", "Dropping hands; arm-only punches.", "Add footwork / speed.", "Slow shadow reps.", null],
  ["kick-hook", "Hook", "beginner", "none", "core, shoulders", "strength", "🪝", "Pivot foot, elbow at shoulder height, rotate through hips.", "Swinging wide with arm only.", "Lead + rear hook combos.", "Slow form reps.", null],
  ["kick-uppercut", "Uppercut", "beginner", "none", "core, legs, shoulders", "strength", "⬆️", "Dip slightly, drive up through legs, fist rises close to body.", "Winding up big; leaning back.", "Combine jab-uppercut.", "Slow form reps.", null],
  ["kick-elbow", "Elbow strike", "intermediate", "none", "core, shoulders", "strength", "💥", "Step in, rotate hip, elbow slashes horizontally at head height.", "Telegraphing; dropping other hand.", "Elbow-knee combo.", "Slow form reps.", null],
  ["kick-front", "Front kick (mae-geri)", "beginner", "none", "hip flexors, quads, core", "strength", "🦶", "Chamber knee, snap ball of foot forward, retract same path.", "Leaning back; pushing instead of snapping.", "Higher / faster; add jab.", "Knee raises to target.", null],
  ["kick-roundhouse", "Roundhouse (mawashi-geri)", "intermediate", "none", "glutes, core, hip rotators", "strength", "🌀", "Pivot standing foot, turn hip over, shin whips across.", "Kicking with foot only; no hip turn.", "Switch kick; combos.", "Low roundhouse to thigh height.", null],
  ["kick-side", "Side kick (yoko-geri)", "intermediate", "none", "glutes, core", "strength", "↔️", "Chamber across body, thrust heel out sideways, retract.", "Leaning away; toe pointed up.", "Higher side kick.", "Side leg raises.", null],
  ["kick-knee", "Knee strike (hiza-geri)", "beginner", "none", "core, hip flexors", "strength", "🦵", "Guard up, drive knee to chest, pull hands down, alternate.", "Standing tall, no hip drive.", "Clinch knees; faster.", "Standing knee raises.", "Knee strikes (hiza-geri)"],
  ["kick-horse", "Horse stance punches (kiba-dachi)", "beginner", "none", "legs, core, shoulders", "strength", "🐴", "Wide stance, thighs near parallel, fists chambered; alternate punches.", "Knees caving in; rising up.", "Longer holds; faster punches.", "Higher stance.", "Horse stance (kiba-dachi)"],
  ["kick-shadow", "Shadowboxing combo", "intermediate", "none", "full body, cardio", "strength", "👤", "Jab-cross-hook, slip, front kick; stay light on feet, guard up.", "Holding breath; flat feet.", "Longer rounds, add defense.", "Single strikes slow.", null],
];

const YOGA_ROWS: Row[] = [
  ["yoga-surya", "Surya Namaskar", "beginner", "none", "full body", "mobility", "🌞", "Flow breath to movement: reach up, fold, plank, cobra/up-dog, down-dog, rise.", "Rushing; forcing depth.", "Add holds / more rounds.", "Half sequence.", "Full sequence"],
  ["yoga-down-dog", "Downward dog", "beginner", "none", "shoulders, hamstrings, calves", "mobility", "🐕", "Hips up-back, long spine, heels reaching down, fingers spread.", "Rounding back; dumping into shoulders.", "Three-legged dog.", "Bent knees, hands on bench.", null],
  ["yoga-cobra", "Cobra", "beginner", "none", "spine, chest", "mobility", "🐍", "Prone, elbows soft, lift chest with back muscles, hips grounded.", "Cranking neck; straight-arm forcing.", "Upward dog.", "Sphinx pose.", null],
  ["yoga-warrior2", "Warrior II", "beginner", "none", "legs, hips, shoulders", "strength", "⚔️", "Front knee over ankle, arms long both ways, gaze over front hand.", "Knee caving in; leaning forward.", "Longer holds; reverse warrior flow.", "Shorter stance.", null],
  ["yoga-triangle", "Triangle", "beginner", "none", "hamstrings, obliques, hips", "mobility", "🔺", "Straight legs, hinge sideways, bottom hand to shin/block, chest open.", "Collapsing chest down.", "Revolved triangle.", "Hand on block/chair.", null],
  ["yoga-tree", "Tree pose", "beginner", "none", "ankles, glutes, core", "balance", "🌳", "Foot to calf/inner thigh (not knee), hands at heart or overhead, gaze fixed.", "Foot pressing knee joint.", "Eyes closed brief holds.", "Toe on floor kickstand.", null],
  ["yoga-chair", "Chair pose", "beginner", "none", "quads, glutes, shoulders", "strength", "🪑", "Sit hips back, knees together, arms overhead, chest lifted.", "Knees far past toes; rounded back.", "Chair twists.", "Higher sit, arms forward.", null],
  ["yoga-bridge", "Bridge", "beginner", "none", "glutes, hamstrings, spine", "strength", "🌉", "Feet hip width, lift hips squeezing glutes, shoulders under.", "Overarching low back.", "Single-leg bridge.", "Smaller lift.", null],
  ["yoga-pigeon", "Pigeon pose", "intermediate", "none", "glutes, hip rotators", "mobility", "🕊️", "Front shin angled, hips square, fold gently over front leg.", "Forcing knee; hips tilted.", "King pigeon variations.", "Figure-four stretch on back.", null],
  ["yoga-childs", "Child's pose", "beginner", "none", "back, hips, shoulders", "mobility", "🧎", "Knees wide, hips to heels, arms long, forehead down, breathe.", "Holding breath; forcing hips down.", "Extended side stretch.", "Pillow under chest/hips.", null],
];

const TAICHI_ROWS: Row[] = [
  ["tai-zhan-zhuang", "Zhan zhuang (standing pole)", "beginner", "none", "legs, posture, mind", "balance", "🌲", "Feet shoulder width, knees soft, arms rounded as if hugging a tree; stand and breathe.", "Tensing shoulders; locking knees.", "Longer stands.", "Higher stance, shorter time.", null],
  ["tai-opening", "Opening / commencing", "beginner", "none", "shoulders, legs, breath", "mobility", "🌅", "Raise arms slowly to shoulder height, sink and lower with breath.", "Rushing; lifting shoulders.", "Link into full form.", "Smaller range.", null],
  ["tai-cloud-hands", "Cloud hands", "beginner", "none", "waist, shoulders, legs", "mobility", "☁️", "Shift weight side to side, hands wave across body like clouds, waist turns.", "Arm-only movement; crossing feet.", "Add stepping.", "Stationary weight shifts.", null],
  ["tai-brush-knee", "Brush knee", "beginner", "none", "legs, waist, coordination", "balance", "🦵", "Step forward, brush hand past knee, other palm pushes forward.", "Leaning; knee collapsing in.", "Both sides flowing.", "Smaller step.", null],
  ["tai-repulse-monkey", "Repulse monkey", "intermediate", "none", "legs, coordination, balance", "balance", "🐒", "Step back alternating, palm pushes forward as other hand draws back.", "Looking at feet; rushing.", "Continuous backward flow.", "Practice in place.", null],
  ["tai-golden-rooster", "Golden rooster stands on one leg", "intermediate", "none", "ankle, glutes, core", "balance", "🐓", "Stand on one leg, opposite knee lifts, hands rise/fall in opposition.", "Hopping; holding breath.", "Longer holds each side.", "Toe tap support.", null],
  ["tai-parting-mane", "Parting wild horse's mane", "beginner", "none", "legs, waist, shoulders", "mobility", "🐎", "Step diagonally, hands part as if stroking a horse's mane, weight shifts.", "Shoulders rising; narrow steps.", "Link both sides.", "In-place weight shift.", null],
  ["tai-closing", "Closing form", "beginner", "none", "breath, posture", "meditation", "🌇", "Hands float down, gather to center, stand quietly, breathe out.", "Ending abruptly.", "Add standing meditation after.", "Shorter closing.", null],
];

const BREATHING_ROWS: Row[] = [
  ["breath-box", "Box breathing", "beginner", "none", "nervous system, focus", "breathing", "⬛", "Inhale 4, hold 4, exhale 4, hold 4. Smooth, no strain.", "Gasping; forcing holds.", "Longer counts (5-5-5-5).", "Shorter counts (3s).", null],
  ["breath-478", "4-7-8 breathing", "beginner", "none", "nervous system, sleep", "breathing", "🌙", "Inhale 4 through nose, hold 7, exhale 8 through mouth. A few rounds.", "Dizziness from overdoing.", "More rounds gradually.", "4-4-6 pattern.", null],
  ["breath-nadi", "Alternate nostril (nadi shodhana)", "beginner", "none", "focus, balance", "breathing", "👃", "Close right nostril inhale left, switch, exhale right; reverse. Slow and even.", "Pressing hard; rushing.", "Add gentle breath retention (learned properly).", "Without hand, visualize alternation.", null],
  ["breath-ujjayi", "Ujjayi breath", "beginner", "none", "breath control, focus", "breathing", "🌊", "Slight throat constriction, ocean-like sound, slow nasal inhale/exhale.", "Straining throat; loud forcing.", "Longer exhales.", "Natural slow nasal breathing.", null],
  ["breath-bhastrika", "Bhastrika (bellows breath)", "intermediate", "none", "energy, lungs", "breathing", "🔥", "Forceful inhale and exhale through nose, belly pumping, short rounds.", "Overdoing; dizziness.", "More rounds with guidance.", "Slow deep breathing.", "caution"],
  ["breath-kapalabhati", "Kapalabhati (skull-shining)", "intermediate", "none", "core, lungs", "breathing", "💨", "Sharp exhales snapping belly in, passive inhales, rhythmic.", "Shoulders bouncing; strain.", "Longer sets with guidance.", "Slow abdominal breathing.", "caution"],
  ["breath-sudarshan", "Sudarshan Kriya (overview)", "intermediate", "none", "breath, mind", "breathing", "🪷", "Stages generally: slow ujjayi, bhastrika, chanting Om, cyclical rhythmic breathing, then meditation/rest. Learn the full practice from a certified Art of Living teacher — counts and rhythm are taught in person.", "Trying to self-teach exact counts from snippets.", "Take the Happiness Program / SKY course.", "Box breathing meanwhile.", null],
  ["breath-orbit", "Microcosmic orbit (qi circulation visualization)", "beginner", "none", "attention, breath", "meditation", "🔮", "Breathe slowly and imagine warmth/attention flowing up the spine on inhale and down the front on exhale, a loop. Treat qi as a visualization/attention practice — many feel tingling/warmth from focused attention and breath; evidence for literal energy channels is not established.", "Straining to force sensations.", "Longer sits, add lower dantian focus.", "Simple breath awareness.", null],
  ["breath-bodyscan", "Body scan meditation", "beginner", "none", "awareness, relaxation", "meditation", "🧘", "Lying or seated, move attention slowly head to toe, noticing without fixing.", "Falling asleep every time (fine sometimes).", "Longer scans.", "Short 5-minute scan.", null],
  ["breath-seated", "Seated meditation posture", "beginner", "none", "posture, mind", "meditation", "🪑", "Sit tall on cushion/chair, spine natural, hands resting, breath natural; return attention gently.", "Slumping; fighting thoughts.", "Longer sits.", "Chair with back support.", null],
];

export const LIBRARY: LibEntry[] = [
  ...build('push', "push-ups", PUSH_ROWS),
  ...build('pull', "pull-ups", PULL_ROWS),
  ...build('kickboxing', "abs", KICKBOXING_ROWS),
  ...build('yoga', "surya-namaskar", YOGA_ROWS),
  ...build('taichi', null, TAICHI_ROWS),
  ...build('breathing', null, BREATHING_ROWS),
];

/** variant label -> animation, for Daily 108 setup/session headers. */
export const LIB_VARIANT_ANIMS: Record<string, string> = Object.fromEntries(
  LIBRARY.filter((e) => e.daily108).map((e) => [`${e.daily108!.exerciseId}:${e.daily108!.variant}`, e.anim])
);

