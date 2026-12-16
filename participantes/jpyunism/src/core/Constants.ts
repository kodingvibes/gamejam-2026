/**
 * Neon Drift — ALL magic numbers in one place.
 * Zero hardcoded values in game logic.
 */

// ─── Canvas / Arena ────────────────────────────────────────────────────
export const GAME = {
  WIDTH: 1280,
  HEIGHT: 960,
  BG_COLOR: "#070b18",
} as const;

// ─── Responsive Layout ─────────────────────────────────────────────────
export const LAYOUT = {
  BASELINE_W: 1280,
  BASELINE_H: 960,
  MIN_SCALE: 0.45,
  FONT_MIN_PX: 8,
  TOUCH_TARGET_MIN_PX: 48,
} as const;

// ─── Player ────────────────────────────────────────────────────────────
export const PLAYER = {
  HP: 100,
  MAX_HP: 100,
  SHIELD: 50,
  MAX_SHIELD: 50,
  SPEED: 200,
  SHIELD_RECHARGE_DELAY_MS: 2500,
  SHIELD_RECHARGE_RATE: 12, // per second
  INVULNERABILITY_MS: 500,
  TEXTURE_SIZE: 24,
  BODY_SIZE: 24,
  GLOW_RADIUS: 16,
  GLOW_ALPHA: 0.15,
  GLOW_TARGET_ALPHA: 0.25,
  GLOW_SCALE: 1.15,
  GLOW_TWEEN_DURATION_MS: 900,
} as const;

// ─── Input & Touch ─────────────────────────────────────────────────────
export const INPUT = {
  STICK_DEADZONE: 0.15,
  AIM_AUTOFIRE_THRESHOLD: 0.35,
  JOYSTICK_RADIUS: 50,
  JOYSTICK_OFFSET_X: 120,
  JOYSTICK_OFFSET_Y: 120,
  DRIFT_BUTTON_RADIUS: 36,
  DRIFT_BUTTON_OFFSET_X: 60,
  DRIFT_BUTTON_OFFSET_Y: 200,
  DRIFT_BUFFER_MS: 140,
} as const;

// ─── Drift Dash & Near-Miss ────────────────────────────────────────────
export const DRIFT = {
  DURATION_MS: 180,
  SPEED_PX_S: 560,
  IFRAMES_MS: 200,
  COOLDOWN_MS: 3000,
  NEAR_MISS_RADIUS_PX: 38,
  NEAR_MISS_CD_REFUND_MS: 900,
  NEAR_MISS_SHIELD_GAIN: 6,
  NEAR_MISS_COMBO_EXTEND_MS: 2500,
  AFTERIMAGE_INTERVAL_MS: 45,
} as const;

// ─── Enemy types ───────────────────────────────────────────────────────
export const ENEMY = {
  CHASER: { hp: 15, speed: 110, damage: 10, tint: 0xff5577, textureSize: 20 },
  SHOOTER: { hp: 12, speed: 60, damage: 8, tint: 0xffc857, textureSize: 20 },
  TANK: { hp: 80, speed: 40, damage: 20, tint: 0xd65cff, textureSize: 32 },

  DEFAULT_BODY_SIZE: 20,
  GLOW_ALPHA: 0.18,
  DEATH_FADE_DURATION_MS: 200,
  DEATH_SCALE: 0.5,

  LOOT_COINS_MIN: 1,
  LOOT_COINS_MAX: 3,
  HEAL_CHANCE: 0.15,
  HEAL_AMOUNT: 10,

  SHOOTER_PREFERRED_DISTANCE: 200,
  SHOOTER_FIRE_INTERVAL_MS: 2500,
  SHOOTER_WINDUP_MS: 400,
  SHOOTER_CHARGE_RING_RADIUS: 14,
  SHOOTER_AIM_LINE_LENGTH: 260,
  SHOOTER_AIM_LINE_WIDTH: 1,
  TANK_HP_BAR_W: 36,
  TANK_HP_BAR_H: 4,
  TANK_HP_BAR_Y_OFFSET: 24,
  SHOOTER_PROJECTILE_SPEED: 200,
  SHOOTER_PROJECTILE_RADIUS: 5,
  SHOOTER_PROJECTILE_DAMAGE: 8,
} as const;

// ─── Weapons ────────────────────────────────────────────────────────────
export const WEAPON = {
  PLASMA: { damage: 26, cooldownMs: 260, range: 460, speed: 620, knockback: 70 },
  PULSE: {
    damage: 5,
    cooldownMs: 135,
    range: 270,
    speed: 580,
    spreadDeg: 11,
    pellets: 3,
    knockback: 45,
  },
  GRENADE: {
    damage: 58,
    cooldownMs: 1200,
    range: 340,
    speed: 380,
    explosionRadius: 78,
    fuseMs: 650,
    knockback: 180,
  },
  ELECTRIC: { damage: 4, cooldownMs: 55, range: 290, coneDeg: 12, knockback: 18 },
  FLAMETHROWER: {
    damage: 18,
    cooldownMs: 650,
    range: 250,
    speed: 340,
    zoneRadius: 48,
    zoneDurationMs: 2400,
    tickIntervalMs: 400,
    tickDamage: 8,
    zoneTickRatio: 0.45,
    knockback: 30,
  },

  TRAIL_ALPHA: 0.5,
  TRAIL_SCALE: 2,
  TRAIL_DURATION_MS: 180,
} as const;

// ─── Elemental statuses & cross-weapon reactions ───────────────────────
export const ELEMENTAL = {
  BURN_DURATION_MS: 3000,
  BURN_TICK_INTERVAL_MS: 500,
  BURN_TICK_DAMAGE: 4,
  SHOCK_DURATION_MS: 2500,
  SHOCK_VULNERABILITY_BONUS: 0.2,
  COMBUSTION_RADIUS_PX: 56,
  COMBUSTION_DAMAGE: 22,
  COMBUSTION_COOLDOWN_MS: 600,
  ARC_CHAIN_RADIUS_PX: 150,
  ARC_CHAIN_MAX_TARGETS: 2,
  ARC_CHAIN_DAMAGE_RATIO: 0.55,
  ARC_CHAIN_COOLDOWN_MS: 450,
} as const;

// ─── Hot-Swap tactical weapon relay ────────────────────────────────────
export const HOT_SWAP = {
  COOLDOWN_MS: 2500,
  WINDOW_MS: 1500,
  CONTINUOUS_DURATION_MS: 600,
  DAMAGE_BONUS: 0.35,
  KNOCKBACK_BONUS: 0.5,
} as const;

// ─── Enemy knockback physics ───────────────────────────────────────────
export const KNOCKBACK = {
  DURATION_MS: 95,
  TANK_RESISTANCE: 0.35,
} as const;

// ─── Projectile rebound & pierce ───────────────────────────────────────
export const REBOUND = {
  BASE_BOUNCES: 1,
  BASE_PIERCES: 3,
  SEEK_RADIUS_PX: 220,
  WALL_SEPARATION_PX: 2,
} as const;

// ─── Line of sight & obstacle avoidance ────────────────────────────────
export const LOS = {
  PROJECTILE_MARGIN_PX: 2,
  STRAFE_RADIAL_GAIN: 0.25,
} as const;

// ─── Map / Arena ───────────────────────────────────────────────────────
export const MAP = {
  WALL_THICKNESS: 8,
  PILLAR_MIN_SIZE: 24,
  PILLAR_MAX_SIZE: 32,
  PILLAR_MIN_SEPARATION: 60,
  PILLAR_COUNT_MIN: 15,
  PILLAR_COUNT_MAX: 25,
  SAFE_CENTER_HALF: 200, // 400x400 safe spawn zone
  WALL_TEXTURE_SIZE: 4,
  PILLAR_TEXTURE_SIZE: 32,
  PILLAR_GLOW_ALPHA_MIN: 0.08,
  PILLAR_GLOW_ALPHA_MAX: 0.18,
  PILLAR_GLOW_DURATION_BASE_MS: 1500,
  PILLAR_GLOW_DURATION_JITTER_MS: 800,
} as const;

// ─── Wave Manager ──────────────────────────────────────────────────────
export const WAVE = {
  HORDE_DURATION_MS: 10_000,
  HORDE_INTERVAL_MS: 25_000,
  HORDE_WARNING_MS: 3_000,
  SPAWN_TELEGRAPH_MS: 500,
  SPAWN_TELEGRAPH_RADIUS: 18,
  SPAWN_INTERVAL_MIN_MS: 720,
  SPAWN_INTERVAL_WAVE7_MS: 1150,
  SPAWN_INTERVAL_FLOOR_MS: 720,
  SPAWN_INTERVAL_MAX_MS: 2800,
  POST_WAVE7_DECAY_RATE: 0.18,
  SPAWN_MARGIN: 100,
  CHASER_WEIGHT: 60, // percent
  HORDE_BASE_UNITS: 7,
  HORDE_MIXED_MIN: 6,
  HORDE_MIXED_MAX: 10,
  HORDE_TANK_COUNT: 1,
  DIFFICULTY_WAVE_CAP: 6,
  DIFFICULTY_MULTIPLIER_PER_WAVE: 0.12,
  HP_GROWTH_TO_WAVE7: 0.12,
  HP_GROWTH_POST_WAVE7: 0.1,
  SPEED_GROWTH_START_WAVE: 4,
  SPEED_GROWTH_PER_WAVE: 0.02,
  SPEED_MULT_CAP: 1.2,
  SPAWN_CLEARANCE_PX: 22,
  SPAWN_MAX_ATTEMPTS: 12,
} as const;

// ─── Elite Enemies ─────────────────────────────────────────────────────
export const ELITE = {
  MIN_WAVE: 3,
  DOUBLE_WAVE: 7,
  SCALE: 1.22,
  HP_MULTIPLIER: 2.4,
  SWIFT_SPEED_MULT: 1.35,
  BURST_PROJECTILES: 3,
  BURST_SPREAD_DEG: 12,
  ARMORED_DAMAGE_MULT: 0.75,
  ARMORED_THRESHOLD_RATIO: 0.5,
  ARMORED_KNOCKBACK_MULT: 0.5,
} as const;

// ─── AI Steering ───────────────────────────────────────────────────────
export const STEERING = {
  SEPARATION_RADIUS_PX: 28,
  SEPARATION_MAX_SPEED: 55,
  PILLAR_SLIDE_CLEARANCE_PX: 18,
  PILLAR_SLIDE_SPEED_RATIO: 0.65,
} as const;

// ─── Level-up / Power-ups ──────────────────────────────────────────────
export const LEVEL_UP = {
  KILLS_REQUIRED_BASE: 8,
  KILLS_INCREMENT: 4,
  OFFER_COUNT: 3,
  EVOLUTION_MIN_LEVEL: 3,
  SPEED_BOOST_PCT: 0.15,
  DAMAGE_BOOST_PCT: 0.2,
  CADENCE_BOOST_PCT: 0.3, // cooldown multiplier
  SHIELD_SURGE_AMOUNT: 50,
  TIMED_DURATION_MS: 30_000,
  SHORT_DURATION_MS: 15_000,
  EXPLOSION_RADIUS: 40,
  EXPLOSION_DAMAGE: 10,
  EXPLOSION_FX_DURATION_MS: 250,
  TRIPLE_SHOT_SPREAD_RAD: 0.14,
  KINETIC_AMP_PCT: 0.18,
  CADENCE_SERVOS_PCT: 0.14,
  NEON_THRUSTERS_PCT: 0.12,
  AEGIS_SHIELD_PER_STACK: 30,
  AEGIS_REGEN_PCT_PER_STACK: 0.2,
  MAGNET_RADIUS_PER_STACK_PX: 55,
  MAGNET_CREDIT_PCT_PER_STACK: 0.15,
  VECTOR_BOUNCE_PER_STACK: 1,
  PIERCING_CORE_PER_STACK: 1,
  SPLIT_PRISM_SPREAD_DEG: 8,
  SPLIT_PRISM_SIDE_DAMAGE_RATIO: 0.65,
  CHAIN_DETONATION_RADIUS_PX: 48,
  CHAIN_DETONATION_DAMAGE: 14,
  PHASE_WAKE_NODES: 3,
  PHASE_WAKE_DURATION_MS: 1400,
  PHASE_WAKE_RADIUS_PX: 26,
  PHASE_WAKE_DAMAGE: 10,
  SWAP_TURBINE_DASH_CD_PCT: 0.25,
  SWAP_TURBINE_SHIELD_R1: 10,
  SWAP_TURBINE_SHIELD_R2: 18,
  CATALYST_COMBUSTION_BONUS: 0.35,
  CATALYST_ARC_EXTRA_TARGETS: 1,
  CATALYST_DURATION_BONUS: 0.3,
} as const;

// ─── Weapon Evolutions ─────────────────────────────────────────────────
export const EVOLUTION = {
  PLASMA_PHOTONIC_SPEED_MULT: 1.4,
  PLASMA_PHOTONIC_HEAVY_MULT: 1.25,
  PLASMA_NOVA_EVERY_N: 3,
  PLASMA_NOVA_RADIUS_PX: 65,
  PLASMA_NOVA_DAMAGE_RATIO: 0.8,
  PULSE_SATURATION_PELLETS: 5,
  PULSE_SATURATION_KNOCKBACK_MULT: 2.0,
  PULSE_CHOKE_SPREAD_DEG: 5,
  PULSE_CHOKE_RANGE_MULT: 1.35,
  PULSE_CHOKE_SPEED_MULT: 1.25,
  GRENADE_CLUSTER_COUNT: 3,
  GRENADE_CLUSTER_RADIUS_PX: 42,
  GRENADE_CLUSTER_DAMAGE_RATIO: 0.5,
  GRENADE_CLUSTER_OFFSET_PX: 38,
  GRENADE_GRAVITY_RADIUS_PX: 110,
  GRENADE_GRAVITY_DURATION_MS: 180,
  GRENADE_GRAVITY_PULL_PX: 38,
  ELECTRIC_FORK_CONE_DEG: 18,
  ELECTRIC_FORK_RADIUS_PX: 120,
  ELECTRIC_FORK_DAMAGE_RATIO: 0.65,
  ELECTRIC_SURGE_HITS: 6,
  ELECTRIC_SURGE_DAMAGE: 32,
  ELECTRIC_SURGE_KNOCKBACK: 95,
  FLAME_NAPALM_RADIUS_MULT: 1.45,
  FLAME_NAPALM_EXTRA_DURATION_MS: 1500,
  FLAME_NAPALM_SLOW_MULT: 0.7,
  FLAME_NAPALM_SLOW_MS: 650,
  FLAME_JET_MAX_TRAIL_ZONES: 3,
  FLAME_JET_TRAIL_RADIUS_RATIO: 0.65,
  FLAME_JET_PIERCE_BONUS: 3,
} as const;

// ─── Physical Arena Loot ───────────────────────────────────────────────
export const PICKUP = {
  MAX_ACTIVE: 60,
  MERGE_RADIUS_PX: 36,
  BASE_MAGNET_RADIUS_PX: 90,
  COLLECT_RADIUS_PX: 20,
  MAGNET_SPEED_PX_S: 420,
  PULSE_MAGNET_SPEED_PX_S: 720,
  BLINK_AT_MS: 16_000,
  LIFETIME_MS: 20_000,
  OVERDRIVE_LIFETIME_MS: 28_000,
  CREDIT_BASE_MIN: 1,
  CREDIT_BASE_MAX: 3,
  CREDIT_TANK_MIN: 5,
  CREDIT_TANK_MAX: 9,
  CREDIT_ELITE_MIN: 10,
  CREDIT_ELITE_MAX: 16,
  REPAIR_HEAL_HP: 15,
  REPAIR_CHANCE_BASE: 0.1,
  REPAIR_CHANCE_LOW_HP: 0.22,
  LOW_HP_RATIO: 0.5,
  OVERDRIVE_CHANCE_HORDE: 0.03,
  OVERDRIVE_CHANCE_TANK: 0.35,
  OVERDRIVE_CHANCE_ELITE: 1.0,
} as const;

// ─── Overdrive Capsules ────────────────────────────────────────────────
export const OVERDRIVE = {
  DURATION_MS: 15_000,
  FRENZY_COOLDOWN_MULT: 0.55,
  FRENZY_SPEED_MULT: 1.2,
  TRIPLE_SPREAD_RAD: 0.14,
} as const;

// ─── Combo / Racha ─────────────────────────────────────────────────────
export const COMBO = {
  WINDOW_MS: 4000,
  NEAR_MISS_EXTEND_MS: 2500,
  TIERS: [
    { minKills: 0, multiplier: 1.0 },
    { minKills: 5, multiplier: 1.5 },
    { minKills: 12, multiplier: 2.0 },
    { minKills: 22, multiplier: 2.5 },
    { minKills: 35, multiplier: 3.0 },
  ] as const,
} as const;

// ─── Meta-progression ──────────────────────────────────────────────────
export const META = {
  STORAGE_KEY: "neon-drift:meta",
  COST_BASE: 100,
  COST_MULTIPLIER: 2,
  DAMAGE_PCT_PER_LV: 10,
  SPEED_PCT_PER_LV: 8,
  SHIELD_PER_LV: 20,
  REGEN_PCT_PER_LV: 15,
  CADENCE_PCT_PER_LV: 8,
  MAX_DAMAGE_LV: 5,
  MAX_SPEED_LV: 3,
  MAX_SHIELD_LV: 5,
  MAX_REGEN_LV: 3,
  MAX_CADENCE_LV: 5,
  MIN_SHIELD_DELAY_MS: 1000,
  MIN_WEAPON_COOLDOWN_MS: 50,
} as const;

// ─── Audio ──────────────────────────────────────────────────────────────
export const AUDIO = {
  DEFAULT_VOLUME: 0.5,
  DEFAULT_MUTED: false,
  STORAGE_KEY: "neon-drift:audio",
  FADE_IN_MS: 1000,
  MENU_MUSIC_KEY: "menu-music",
  BATTLE_TRACK_KEYS: ["battle-1", "battle-2", "battle-3", "battle-4"] as const,
} as const;

// ─── UI / HUD ──────────────────────────────────────────────────────────
export const HUD = {
  LEFT_PANEL_X: 10,
  LEFT_PANEL_Y: 10,
  LEFT_PANEL_W: 200,
  LEFT_PANEL_H: 70,
  BAR_PAD_X: 10,
  BAR_W: 180,
  HP_BAR_Y: 32,
  SHIELD_BAR_Y: 56,
  BAR_HEIGHT: 14,

  HP_BAR_BG: 0x220000,
  HP_BAR_FILL: 0xff3344,
  SHIELD_BAR_BG: 0x001a33,
  SHIELD_BAR_FILL: 0x44aaff,

  COINS_FONT_SIZE: "14px",
  COINS_COLOR: "#ffd700",

  RIGHT_PANEL_W: 180,
  RIGHT_PANEL_H: 50,
  RIGHT_PANEL_MARGIN: 10,

  WAVE_FONT_SIZE: "12px",
  LEVEL_FONT_SIZE: "12px",
  KILLS_FONT_SIZE: "11px",

  XP_BAR_HEIGHT: 6,
  XP_BAR_BG: 0x222244,
  XP_BAR_FILL: 0x00ff66,

  SLOT_W: 100,
  SLOT_H: 40,
  SLOT_GAP: 10,
  SLOT_BOTTOM_MARGIN: 50,
  SLOT_NAME_FONT_SIZE: "12px",
  SLOT_EMPTY_FONT_SIZE: "16px",
  COOLDOWN_BAR_H: 3,
  COOLDOWN_BAR_BG: 0x111122,
  COOLDOWN_BAR_FILL: 0x00ffff,

  DEPTH_BG: 900,
  DEPTH_BORDER: 901,
  DEPTH_LABEL: 903,
  BUFF_LABEL_Y_OFFSET: 8,
  BUFF_ROW_H: 15,
  BUFF_FONT_SIZE: 12,
  BUFF_MIN_FONT_PX: 11,
  BUFF_MAX_VISIBLE: 6,
  PAUSE_BUTTON_Y: 46,
  PAUSE_BUTTON_W: 120,
} as const;

export const MENU = {
  TITLE_FONT_SIZE: "44px",
  SUBTITLE_FONT_SIZE: "14px",
  TITLE_Y_PCT: 0.18,
  SUBTITLE_OFFSET_Y: 32,
  ROW_Y_PCT: 0.55,
  INSTRUCTION_Y_PCT: 0.78,
  START_HINT_Y_PCT: 0.85,
  COINS_Y_OFFSET: 40,
  SETTINGS_BTN_X_OFFSET: 90,
  SETTINGS_BTN_Y_OFFSET: 30,
  START_HINT_FONT_SIZE: "20px",
  START_HINT_MIN_FONT_PX: 18,
  SETTINGS_FONT_SIZE: "14px",
  TITLE_SHADOW_SIZE: 16,
  HINT_SHADOW_SIZE: 8,

  CARD_W: 180,
  CARD_H: 160,
  CARD_GAP: 18,
  CARD_BORDER_DEFAULT: 0x00ffff,
  CARD_BORDER_SELECTED: 0x00ff66,
  CARD_BG: 0x101830,
  CARD_BORDER_HOVER: 0x66ddff,
  CARD_NAME_FONT_SIZE: "18px",
  CARD_DMG_FONT_SIZE: "13px",
  CARD_DESC_FONT_SIZE: "11px",
  CARD_ID_FONT_SIZE: "9px",
  CARD_NAME_Y_OFFSET: -50,
  CARD_DMG_Y_OFFSET: -20,
  CARD_DESC_Y_OFFSET: 18,
  CARD_ID_Y_OFFSET: 56,
  CARD_DESC_WORD_WRAP_PAD: 16,

  REQUIRED_PICKS: 2,
} as const;

export const GAME_OVER = {
  TITLE_FONT_SIZE: "56px",
  TITLE_Y: 100,
  TITLE_SHADOW: 18,
  SUMMARY_FONT_SIZE: "20px",
  SUMMARY_Y_START: 200,
  SUMMARY_Y_STEP: 32,
  COINS_FONT_SIZE: "18px",
  COINS_Y: 296,
  HINT_FONT_SIZE: "16px",
  HINT_Y_START: 360,
  HINT_Y_STEP: 56,
  ACTION_W: 260,
  ACTION_H: 48,
  SHOP_CLOSE_Y: 150,
  TIP_FONT_SIZE: "12px",
  TIP_BOTTOM_MARGIN: 40,

  SHOP_W: 520,
  SHOP_H: 360,
  SHOP_BG: 0x10102a,
  SHOP_BG_ALPHA: 0.92,
  SHOP_BORDER: 0x00ffff,
  SHOP_HEADER_FONT_SIZE: "16px",
  SHOP_HEADER_Y: -150,
  SHOP_LINE_FONT_SIZE: "14px",
  SHOP_LINE_Y_START: -110,
  SHOP_LINE_Y_STEP: 38,
  SHOP_STATUS_FONT_SIZE: "12px",
  SHOP_STATUS_Y: 110,
} as const;

export const POWERUP_SELECT = {
  DEPTH: 2000,
  TITLE_FONT_SIZE: "26px",
  TITLE_Y_OFFSET: -200,
  HINT_FONT_SIZE: "12px",
  HINT_Y_OFFSET: -165,
  CARD_W: 420,
  CARD_H: 90,
  CARD_GAP: 18,
  CARD_BG: 0x0a0a1a,
  CARD_BG_ALPHA: 0.92,
  CARD_BORDER_W: 2,
  CARD_HIGHLIGHT_BORDER_W: 3,
  CARD_HIGHLIGHT_BG: 0x112233,
  CARD_HIGHLIGHT_ALPHA: 0.95,
  KEY_FONT_SIZE: "22px",
  KEY_X_OFFSET: 16,
  NAME_FONT_SIZE: "18px",
  NAME_X_OFFSET: 80,
  NAME_Y_OFFSET: 28,
  DESC_FONT_SIZE: "12px",
  DESC_Y_OFFSET: 58,
  PALETTE: [0x00ffff, 0xff00ff, 0xffd700] as readonly number[],
} as const;

export const SETTINGS = {
  STORAGE_KEY: "neon-drift:settings",
  DEFAULT_SCREEN_SHAKE: true,
  PANEL_W: 360,
  PANEL_H: 280,
  PANEL_BG: 0x10102a,
  PANEL_ALPHA: 0.95,
  PANEL_BORDER: 0x00ffff,
  DEPTH: 2100,
  TITLE_FONT_SIZE: "18px",
  SLIDER_PAD_X: 40,
  SLIDER_TRACK_H: 6,
  SLIDER_KNOB_RADIUS: 10,
  SLIDER_Y: 24,
  SLIDER_STEP: 0.05,
  SLIDER_SAVE_DEBOUNCE_MS: 100,
  VOLUME_LABEL_FONT_SIZE: "12px",
  VALUE_LABEL_FONT_SIZE: "12px",
  MUTE_BTN_W: 120,
  MUTE_BTN_H: 36,
  MUTE_BTN_Y: 80,
  MUTE_LABEL_FONT_SIZE: "14px",
  SHAKE_BTN_Y: 116,
  SHAKE_BTN_W: 190,
  SHAKE_BTN_H: 36,
  SHAKE_FONT_SIZE: "12px",
  SHAKE_TOGGLE_KEY: "T",
  HINT_FONT_SIZE: "11px",
} as const;

// ─── Background grid ────────────────────────────────────────────────────
export const GRID = {
  STEP: 40,
  COLOR: 0x00ffff,
  ALPHA: 0.03,
  DEPTH: -10,
} as const;

// ─── Coin drop visual ───────────────────────────────────────────────────
export const COIN_DROP = {
  RADIUS: 4,
  COLOR: 0xffd700,
  FLOAT_Y: -20,
  FADE_DURATION_MS: 600,
} as const;

// ─── Trail (shared projectile trail) ───────────────────────────────────
export const TRAIL = {
  RADIUS: 4,
  ALPHA: 0.5,
  SCALE: 2,
  DURATION_MS: 180,
} as const;

// ─── Pause overlay ──────────────────────────────────────────────────────
export const PAUSE = {
  DEPTH: 2000,
  BACKDROP_ALPHA: 0.55,
  TEXT_FONT_SIZE: "32px",
  TEXT_Y_OFFSET: -130,
  RESUME_BOTTOM_MARGIN: 36,
  RESUME_W: 200,
  RESUME_H: 48,
} as const;

// ─── Camera ─────────────────────────────────────────────────────────────
export const CAMERA = {
  FOLLOW_LERP_X: 0.1,
  FOLLOW_LERP_Y: 0.1,
  LOOK_AHEAD_PX: 20,
  LOOK_AHEAD_LERP: 0.08,
  PLAYER_HURT_SHAKE_MS: 80,
  PLAYER_HURT_SHAKE_INTENSITY: 0.002,
  TANK_DEATH_SHAKE_MS: 140,
  TANK_DEATH_SHAKE_INTENSITY: 0.004,
} as const;

// ─── Bounded combat feedback ────────────────────────────────────────────
export const FX = {
  MAX_PARTICLES: 80,
  HIT_STOP_MS: 30,
  HIT_STOP_COOLDOWN_MS: 220,
  MAX_FLOATING_TAGS: 8,
  FLOATING_TAG_DURATION_MS: 520,
  HIT_FLASH_MS: 60,
  HIT_PARTICLES: 3,
  DEATH_PARTICLES: 12,
  MUZZLE_PARTICLES: 3,
  HIT_LIFETIME_MS: 140,
  DEATH_LIFETIME_MS: 260,
  MUZZLE_LIFETIME_MS: 120,
  PARTICLE_RADIUS: 2.5,
  HIT_PARTICLE_SPEED: 70,
  DEATH_PARTICLE_SPEED: 120,
  MUZZLE_PARTICLE_SPEED: 90,
  MUZZLE_OFFSET: 14,
  MUZZLE_SPREAD_RAD: 0.35,
  ELECTRIC_SFX_MIN_INTERVAL_MS: 120,
  SFX_PITCH_JITTER: 0.07,
  COMBAT_CUE_MIN_INTERVAL_MS: 45,
} as const;

// ─── Colors (shared) ────────────────────────────────────────────────────
export const COLOR = {
  BACKGROUND: "#070b18",
  PANEL: "#10182b",
  GRID: "#17304a",
  TEXT: "#eaf6ff",
  CYAN: "#35f2ff",
  CORAL: "#ff5577",
  AMBER: "#ffc857",
  TANK: "#d65cff",
  WHITE_HEX: 0xffffff,
  CYAN_HEX: 0x35f2ff,
  CORAL_HEX: 0xff5577,
  AMBER_HEX: 0xffc857,
  TANK_HEX: 0xd65cff,
  MAGENTA: "#ff00ff",
  GOLD: "#ffd700",
  WHITE: "#ffffff",
  DIM: "#888888",
  DARK: "#446688",
  ORANGE: "#ff5500",
  RED: "#ff0000",
  YELLOW: "#ffff00",
  GREEN: "#00ff66",
  ERROR: "#ff4444",
  SUCCESS: "#00ff00",
  WARNING: "#ffaa00",
} as const;
