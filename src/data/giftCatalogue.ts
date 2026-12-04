import {
  CoinPackage,
  EconomyConfig,
  GiftAnimationLevel,
  GiftAnimationType,
  GiftFundingSource,
  GiftRarity,
  GiftSoundEffect,
  GiftTier,
} from '../types/vybe';

export const DEFAULT_ECONOMY_CONFIG: EconomyConfig = {
  kesPerUsd: 130, // Internal conversion ratio: 130 VC = $1.00 USD (~$0.0077 / VC)
  coinToKesRate: 1, // Preserves exact VC unit scale without changing VC package/gift numbers
  creatorSharePercent: 70, // Official 70% Creator
  platformSharePercent: 30, // Official 30% Vybe Connect Commission
  minGiftVc: 1, // Minimum gift price: 1 VC (~$0.01 USD)
  maxGiftUsd: 10000, // Accommodates 1,000,000 VC max gift (VYBE ANIMAL UNIVERSE)
  highValueConfirmVc: 10000,
  dailySpendingLimitVc: 2000000,
  monthlySpendingLimitVc: 10000000,
  giftsVisible: true, // THE VYBE ANIMAL KINGDOM live across the platform
  minWithdrawalKes: 500, // Admin-configurable minimum payout in KES
  maxWithdrawalKes: 500000, // Per-transaction safety cap in KES
  mpesaFeeKes: 25, // M-Pesa B2C gateway fee in KES
  bankFeeKes: 100, // Kenyan Bank transfer settlement fee in KES
  paypalFeePercent: 2.5, // PayPal Payouts percentage fee
  autoPayoutsEnabled: false, // Requires provider business approval + Kenyan compliance verification
  requireAdminApprovalAboveKes: 10000, // Manual admin review threshold
  requireKycForWithdrawal: true, // Identity + 18+ KYC verification required
};

/**
 * Official 6 Coin Purchase Packages (KES Pricing + Separate Bonus Coins)
 * Editable by Admin from the Dashboard.
 */
export const COIN_PACKAGES: CoinPackage[] = [
  { id: 'pkg_kes_100', no: 1, name: 'Starter 100', kes: 100, vc: 80, bonusVc: 0, totalVc: 80, usd: 0.77, label: 'KES 100 · 80 Coins' },
  { id: 'pkg_kes_200', no: 2, name: 'Bronze 200', kes: 200, vc: 160, bonusVc: 10, totalVc: 170, usd: 1.54, label: '160 + 10 Bonus Coins' },
  { id: 'pkg_kes_500', no: 3, name: 'Silver 500', kes: 500, vc: 400, bonusVc: 50, totalVc: 450, usd: 3.85, label: '400 + 50 Bonus Coins' },
  { id: 'pkg_kes_1000', no: 4, name: 'Gold 1,000', kes: 1000, vc: 800, bonusVc: 150, totalVc: 950, usd: 7.69, label: '800 + 150 Bonus · Popular', popular: true },
  { id: 'pkg_kes_2000', no: 5, name: 'Platinum 2,000', kes: 2000, vc: 1600, bonusVc: 400, totalVc: 2000, usd: 15.38, label: '1,600 + 400 Bonus Coins' },
  { id: 'pkg_kes_5000', no: 6, name: 'Diamond 5,000', kes: 5000, vc: 4000, bonusVc: 1500, totalVc: 5500, usd: 38.46, label: '4,000 + 1,500 Bonus · Best Value', popular: true },
];

export const GIFT_CATEGORIES: string[] = [
  'Royal Collection',
  'Love & Emotion',
  'Luxury Collection',
  'Galaxy Collection',
  'Achievement Collection',
  'Entertainment Collection',
  'Exclusive Animal Collection',
];

export const DEFAULT_GIFT_CATEGORY_CONFIGS = [
  {
    id: 'cat_royal',
    name: 'Royal Collection',
    description: 'Sovereign crowns, thrones, scepters & imperial coronations',
    icon: '👑',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat_love',
    name: 'Love & Emotion',
    description: 'Crystal hearts, roses, warm salutes & affection bursts',
    icon: '💖',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'cat_luxury',
    name: 'Luxury Collection',
    description: 'Private jets, diamond prisms, supercars & VIP penthouses',
    icon: '💎',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'cat_galaxy',
    name: 'Galaxy Collection',
    description: 'Supernovas, ringed worlds, auroras & astral portals',
    icon: '🌌',
    sortOrder: 4,
    active: true,
  },
  {
    id: 'cat_achievement',
    name: 'Achievement Collection',
    description: 'Golden chalices, MVP shields, creator plaques & milestones',
    icon: '🏆',
    sortOrder: 5,
    active: true,
  },
  {
    id: 'cat_entertainment',
    name: 'Entertainment Collection',
    description: 'Neon stages, turntable decks, spotlights & festival drops',
    icon: '🎭',
    sortOrder: 6,
    active: true,
  },
  {
    id: 'cat_animal',
    name: 'Exclusive Animal Collection',
    description: 'Complete Vybe Animal Kingdom 3D wildlife & mythical legends',
    icon: '🦁',
    sortOrder: 7,
    active: true,
  },
];

export type GiftCollectionArchetypeKey =
  | 'royal'
  | 'love'
  | 'luxury'
  | 'galaxy'
  | 'achievement'
  | 'entertainment'
  | 'animal';

export function resolveGiftCollectionKey(category: string): GiftCollectionArchetypeKey {
  const c = category.toLowerCase();
  if (c.includes('royal')) return 'royal';
  if (c.includes('love') || c.includes('emotion')) return 'love';
  if (c.includes('luxury')) return 'luxury';
  if (c.includes('galaxy') || c.includes('cosmos')) return 'galaxy';
  if (c.includes('achievement') || c.includes('trophy')) return 'achievement';
  if (c.includes('entertainment') || c.includes('stage') || c.includes('music')) return 'entertainment';
  return 'animal';
}

export function roundCurrency4(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function roundCurrency2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function getVcPerUsd(config: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  return Math.max(1, config.kesPerUsd / Math.max(0.01, config.coinToKesRate || 1));
}

export function vcToUsd(vc: number, config: EconomyConfig = DEFAULT_ECONOMY_CONFIG): number {
  return roundCurrency2(vc / getVcPerUsd(config));
}

export function internalUnitToUsd(
  internalAmount: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): number {
  return roundCurrency2(internalAmount / Math.max(1, config.kesPerUsd || 130));
}

export function usdToInternalUnit(
  usdAmount: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): number {
  return roundCurrency4(usdAmount * Math.max(1, config.kesPerUsd || 130));
}

export function formatUsdAmount(val: number): string {
  const fixed = roundCurrency2(Number(val) || 0);
  return `$${fixed.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatKesCurrency(val: number): string {
  const rounded = Math.round(Number(val) || 0);
  return `KES ${rounded.toLocaleString('en-US')}`;
}

export function formatKesAmount(
  val: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
): string {
  return formatUsdAmount(internalUnitToUsd(val, config));
}

export function formatGiftValuation(
  costVc: number,
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
) {
  const kes = roundCurrency2(costVc * config.coinToKesRate);
  const usd = roundCurrency2(kes / Math.max(1, config.kesPerUsd));
  const formattedUsd = formatUsdAmount(usd);
  const formattedKes = formattedUsd;
  return { kes, usd, formattedKes, formattedUsd };
}

export function calculateGiftCommission(params: {
  unitCostVc: number;
  publishedValuationKes?: number;
  quantity?: number;
  fundingSource?: GiftFundingSource;
  config?: EconomyConfig;
}) {
  const {
    unitCostVc,
    publishedValuationKes,
    quantity = 1,
    fundingSource = 'purchased',
    config = DEFAULT_ECONOMY_CONFIG,
  } = params;
  const qty = Math.max(1, Math.min(999, Math.floor(quantity)));
  const totalVc = Math.round(unitCostVc * qty);
  const unitValuationKes =
    typeof publishedValuationKes === 'number' && Number.isFinite(publishedValuationKes) && publishedValuationKes > 0
      ? publishedValuationKes
      : unitCostVc * config.coinToKesRate;
  const grossKes = roundCurrency4(unitValuationKes * qty);
  const usdValue = roundCurrency2(grossKes / Math.max(1, config.kesPerUsd));

  // Promotional bonus coins are tracked separately and do NOT generate redeemable cash earnings
  if (fundingSource === 'bonus') {
    return {
      quantity: qty,
      totalVc,
      grossKes,
      eligibleKes: 0,
      usdValue,
      creatorShareKes: 0,
      platformShareKes: 0,
      creatorShareUsd: 0,
      platformShareUsd: 0,
      fundingSource: 'bonus' as GiftFundingSource,
    };
  }

  const creatorShareKes = roundCurrency4(grossKes * (config.creatorSharePercent / 100));
  const platformShareKes = roundCurrency4(grossKes - creatorShareKes);
  const creatorShareUsd = roundCurrency2(creatorShareKes / Math.max(1, config.kesPerUsd));
  const platformShareUsd = roundCurrency2(usdValue - creatorShareUsd);
  return {
    quantity: qty,
    totalVc,
    grossKes,
    eligibleKes: grossKes,
    usdValue,
    creatorShareKes,
    platformShareKes,
    creatorShareUsd,
    platformShareUsd,
    fundingSource: 'purchased' as GiftFundingSource,
  };
}

export function calculateWithdrawalFeeKes(
  amountKes: number,
  channel: 'mpesa' | 'bank' | 'paypal',
  config: EconomyConfig = DEFAULT_ECONOMY_CONFIG
) {
  const grossKes = roundCurrency2(Math.max(0, Number(amountKes) || 0));
  let rawFee = 0;
  if (channel === 'mpesa') {
    rawFee = Math.max(0, Number(config.mpesaFeeKes ?? DEFAULT_ECONOMY_CONFIG.mpesaFeeKes ?? 25));
  } else if (channel === 'bank') {
    rawFee = Math.max(0, Number(config.bankFeeKes ?? DEFAULT_ECONOMY_CONFIG.bankFeeKes ?? 100));
  } else {
    const pct = Math.max(0, Number(config.paypalFeePercent ?? DEFAULT_ECONOMY_CONFIG.paypalFeePercent ?? 2.5));
    rawFee = (grossKes * pct) / 100;
  }
  const feeKes = roundCurrency2(Math.min(grossKes, rawFee));
  const netKes = roundCurrency2(Math.max(0, grossKes - feeKes));
  return { grossKes, feeKes, netKes, channel };
}

function getTierSpecForCost(costVc: number, id: string): {
  rarity: GiftRarity;
  animationLevel: GiftAnimationLevel;
  animationType: GiftAnimationType;
  animationAsset: string;
  soundEffect: GiftSoundEffect;
} {
  if (costVc >= 1000000 || id.includes('vybe_animal_universe')) {
    return {
      rarity: 'Ultra-Exclusive',
      animationLevel: 5,
      animationType: 'ultra_fullscreen',
      animationAsset: `animal-universe-lvl5-${id}`,
      soundEffect: 'cosmic_anthem',
    };
  }
  if (costVc >= 50000) {
    return {
      rarity: 'Luxury',
      animationLevel: 4,
      animationType: 'cinematic',
      animationAsset: `animal-cinematic-lvl4-${id}`,
      soundEffect: 'cinematic_boom',
    };
  }
  if (costVc >= 3000) {
    return {
      rarity: 'VIP',
      animationLevel: 3,
      animationType: 'vip_effects',
      animationAsset: `animal-vip-lvl3-${id}`,
      soundEffect: 'fanfare',
    };
  }
  if (costVc >= 500) {
    return {
      rarity: 'Premium',
      animationLevel: 2,
      animationType: 'animated_sound',
      animationAsset: `animal-glow-lvl2-${id}`,
      soundEffect: 'sparkle',
    };
  }
  return {
    rarity: 'Starter',
    animationLevel: 1,
    animationType: 'lightweight',
    animationAsset: `animal-basic-lvl1-${id}`,
    soundEffect: costVc >= 25 ? 'chime' : 'none',
  };
}

type AnimalSeedTuple = [
  id: string,
  name: string,
  category: string,
  emoji: string,
  costVc: number,
  description?: string,
];

function makeAnimalGift([
  id,
  name,
  legacyHabitatOrCategory,
  emoji,
  costVc,
  description,
]: AnimalSeedTuple): GiftTier {
  const isOfficialCollection = GIFT_CATEGORIES.includes(legacyHabitatOrCategory);
  const category = isOfficialCollection
    ? legacyHabitatOrCategory
    : 'Exclusive Animal Collection';
  const tier = getTierSpecForCost(costVc, id);
  const kesValue = roundCurrency2(costVc * DEFAULT_ECONOMY_CONFIG.coinToKesRate);
  const usdValue = roundCurrency2(kesValue / DEFAULT_ECONOMY_CONFIG.kesPerUsd);
  const creatorEarningsKes = roundCurrency4(
    kesValue * (DEFAULT_ECONOMY_CONFIG.creatorSharePercent / 100)
  );
  const platformCommissionKes = roundCurrency4(kesValue - creatorEarningsKes);
  const habitatTag = isOfficialCollection ? '' : ` · ${legacyHabitatOrCategory}`;

  return {
    id,
    name,
    category,
    emoji,
    minorRestricted: costVc > 500 || category === 'Luxury Collection',
    costVc,
    kesValue,
    usdValue,
    creatorEarningsKes,
    platformCommissionKes,
    rarity: tier.rarity,
    animationLevel: tier.animationLevel,
    animationType: tier.animationType,
    animationAsset: tier.animationAsset,
    soundEffect: tier.soundEffect,
    active: true,
    description:
      (description ? `${description}${habitatTag}` : `${category}${habitatTag} collectible · Level ${tier.animationLevel} animation · Creator earns ${formatKesAmount(creatorEarningsKes)}`),
  };
}

const COLLECTION_SEEDS: AnimalSeedTuple[] = [
  // 1. ROYAL COLLECTION
  ['roy_tiara_spark', 'Royal Tiara Spark', 'Royal Collection', '👑', 25, 'Golden jewelled crest salute'],
  ['roy_velvet_cape', 'Crimson Velvet Cape', 'Royal Collection', '🧥', 120, 'Imperial court silk mantle'],
  ['roy_scepter_orb', 'Sovereign Scepter & Orb', 'Royal Collection', '🔱', 650, 'Regal emerald-tipped sceptre orbit'],
  ['roy_royal_crest', 'House of Vybe Crest', 'Royal Collection', '🛡️', 1800, '3D gilded heraldic shield'],
  ['roy_palace_carriage', 'Golden Coach Parade', 'Royal Collection', '🏰', 4500, 'VIP royal procession fanfare'],
  ['roy_obsidian_crown', 'Obsidian Diamond Crown', 'Royal Collection', '👑', 18000, 'Prismatic diamond sovereign tiara'],
  ['roy_emperor_throne', 'Emperor Obsidian Throne', 'Royal Collection', '🪑', 55000, 'Level 4 cinematic throne coronation'],
  ['roy_sovereign_empire', 'Sovereign Empire Citadel', 'Royal Collection', '🏛️', 250000, '24k floating palace takeover'],
  ['roy_immortal_monarch', 'Immortal Monarch Regalia', 'Royal Collection', '👑', 500000, 'Ultimate cosmic royal jubilee'],

  // 2. LOVE & EMOTION
  ['lov_neon_heart', 'Neon Pulse Heart', 'Love & Emotion', '💖', 5, 'Floating pink-purple glow heart'],
  ['lov_single_rose', 'Velvet Crimson Rose', 'Love & Emotion', '🌹', 15, 'Delicate 3D blooming rosebud'],
  ['lov_kiss_spark', 'Starlight Kiss Burst', 'Love & Emotion', '💋', 50, 'Radiant magenta kiss shimmer'],
  ['lov_bouquet_bloom', 'Midnight Rose Bouquet', 'Love & Emotion', '💐', 250, 'Swirling petals floral embrace'],
  ['lov_cupid_arrow', 'Neon Cupid Arrow', 'Love & Emotion', '💘', 750, 'Electric heart-pierce halo'],
  ['lov_crystal_heart', 'Prismatic Crystal Heart', 'Love & Emotion', '🩷', 2400, 'Refractive diamond heart core'],
  ['lov_love_symphony', 'Moonlit Love Symphony', 'Love & Emotion', '💞', 6800, 'Twin orbiting hearts serenade'],
  ['lov_eternal_aurora', 'Eternal Aurora Embrace', 'Love & Emotion', '💝', 28000, 'Full-stage blossom heart vortex'],
  ['lov_celestial_promise', 'Celestial Promise Ring', 'Love & Emotion', '💍', 85000, 'Level 4 floating solitaire halo'],

  // 3. LUXURY COLLECTION
  ['lux_champagne_pop', 'Gold Foil Champagne', 'Luxury Collection', '🍾', 180, 'VIP celebration crystal toast'],
  ['lux_designer_shades', 'Cyber Chrome Shades', 'Luxury Collection', '🕶️', 550, 'Platinum mirror runway drip'],
  ['lux_gold_watch', 'Tourbillon Chrono Watch', 'Luxury Collection', '⌚', 1600, '24k skeleton dial orbit'],
  ['lux_diamond_prism', 'Solitaire Blue Diamond', 'Luxury Collection', '💎', 4200, 'Multi-faceted neon sapphire cut'],
  ['lux_hypercar_drift', 'Neon Hypercar Arrival', 'Luxury Collection', '🏎️', 14000, 'Midnight street drift entrance'],
  ['lux_mega_yacht', 'Emerald Coast Superyacht', 'Luxury Collection', '🛥️', 42000, 'Harbor fireworks deck arrival'],
  ['lux_private_jet', 'Vybe One Private Jet', 'Luxury Collection', '🛩️', 120000, 'Level 4 supersonic skyflyover'],
  ['lux_skyline_penthouse', 'Skyline Gold Penthouse', 'Luxury Collection', '🏙️', 350000, 'Full-screen panoramic VIP skyline'],

  // 4. GALAXY COLLECTION
  ['gal_stardust_wish', 'Stardust Wish Spark', 'Galaxy Collection', '✨', 10, 'Tiny astral comet trail'],
  ['gal_shooting_star', 'Cyan Shooting Star', 'Galaxy Collection', '🌠', 80, 'Neon meteor streak pass'],
  ['gal_lunar_crescent', 'Crystal Crescent Moon', 'Galaxy Collection', '🌙', 420, 'Luminous midnight moon halo'],
  ['gal_saturn_rings', 'Violet Ringed Saturn', 'Galaxy Collection', '🪐', 2100, 'Tilted iridescent planetary orbit'],
  ['gal_nebula_core', 'Andromeda Nebula Core', 'Galaxy Collection', '🌌', 7500, 'Deep-space stardust vortex'],
  ['gal_solar_flare', 'Golden Solar Supernova', 'Galaxy Collection', '☀️', 32000, 'Blazing stellar corona wave'],
  ['gal_black_hole', 'Event Horizon Singularity', 'Galaxy Collection', '🕳️', 110000, 'Level 4 gravitational light warp'],
  ['gal_cosmic_multiverse', 'Vybe Astral Multiverse', 'Galaxy Collection', '🌌', 650000, 'Level 5 full-screen galaxy genesis'],

  // 5. ACHIEVEMENT COLLECTION
  ['ach_silver_badge', 'Creator Streak Pin', 'Achievement Collection', '🎖️', 20, 'Daily hustle milestone salute'],
  ['ach_verified_star', 'Gold Verified Star', 'Achievement Collection', '🌟', 150, 'Spotlight rising creator crest'],
  ['ach_laurel_wreath', 'Victory Laurel Crown', 'Achievement Collection', '🫒', 600, 'Golden champion ribbon wreath'],
  ['ach_silver_chalice', 'Platinum Cup Trophy', 'Achievement Collection', '🏆', 2200, 'Sculpted tournament chalice'],
  ['ach_diamond_plaque', '1M Views Diamond Plaque', 'Achievement Collection', '💠', 8500, 'Milestone creator award reveal'],
  ['ach_mvp_belt', 'Undisputed MVP Belt', 'Achievement Collection', '🥇', 25000, 'Gold championship showcase burst'],
  ['ach_hall_of_fame', 'Hall of Fame Monument', 'Achievement Collection', '🗽', 95000, 'Level 4 eternal legend pedestal'],

  // 6. ENTERTAINMENT COLLECTION
  ['ent_clap_pop', 'Encore Neon Clap', 'Entertainment Collection', '👏', 8, 'Quick crowd applause burst'],
  ['ent_glow_mic', 'Gold Stage Microphone', 'Entertainment Collection', '🎤', 65, 'Live vocal spotlight drop'],
  ['ent_vinyl_spin', 'Amapiano Gold Vinyl', 'Entertainment Collection', '💿', 320, 'Spinning holographic turntable'],
  ['ent_dj_deck', 'Neon Club DJ Deck', 'Entertainment Collection', '🎧', 1400, 'Bass-reactive laser booth'],
  ['ent_disco_sphere', 'Chrome Mirror Disco Ball', 'Entertainment Collection', '🪩', 3800, 'Club strobe prism reflection'],
  ['ent_laser_stage', 'Mainstage Laser Show', 'Entertainment Collection', '🎛️', 16500, 'Concert pyrotechnics light drop'],
  ['ent_world_tour', 'Stadium World Tour', 'Entertainment Collection', '🏟️', 78000, 'Level 4 arena fireworks finale'],
];

const ANIMAL_SEEDS: AnimalSeedTuple[] = [
  // A. DOMESTIC AND FARM ANIMALS (30) — Exact prices 1 VC to 100 VC
  ['dom_cat', 'Cat', 'Domestic and Farm Animals', '🐈', 1, 'Playful whisker purr salute'],
  ['dom_dog', 'Dog', 'Domestic and Farm Animals', '🐕', 2, 'Loyal tail-wag cheer'],
  ['dom_rabbit', 'Rabbit', 'Domestic and Farm Animals', '🐇', 3, 'Speedy bunny hop charm'],
  ['dom_mouse', 'Mouse', 'Domestic and Farm Animals', '🐁', 4, 'Tiny nibble sparkle'],
  ['dom_guinea_pig', 'Guinea Pig', 'Domestic and Farm Animals', '🐹', 5, 'Squeaky pocket buddy'],
  ['dom_hamster', 'Hamster', 'Domestic and Farm Animals', '🐹', 6, 'Golden wheel spinner'],
  ['dom_chicken', 'Chicken', 'Domestic and Farm Animals', '🐔', 7, 'Morning coop strut'],
  ['dom_duck', 'Duck', 'Domestic and Farm Animals', '🦆', 8, 'Pond ripple splash'],
  ['dom_pigeon', 'Pigeon', 'Domestic and Farm Animals', '🕊️', 9, 'City wing messenger'],
  ['dom_goose', 'Goose', 'Domestic and Farm Animals', '🪿', 10, 'Golden honk parade'],
  ['dom_turkey', 'Turkey', 'Domestic and Farm Animals', '🦃', 12, 'Feathered strut display'],
  ['dom_sheep', 'Sheep', 'Domestic and Farm Animals', '🐑', 15, 'Fluffy highland fleece'],
  ['dom_goat', 'Goat', 'Domestic and Farm Animals', '🐐', 18, 'GOAT creator crown salute'],
  ['dom_pig', 'Pig', 'Domestic and Farm Animals', '🐖', 20, 'Lucky farmstead trot'],
  ['dom_cow', 'Cow', 'Domestic and Farm Animals', '🐄', 25, 'Pasture bell chime'],
  ['dom_donkey', 'Donkey', 'Domestic and Farm Animals', '🫏', 30, 'Steadfast mountain companion'],
  ['dom_horse', 'Horse', 'Domestic and Farm Animals', '🐎', 35, 'Galloping stallion sprint'],
  ['dom_pony', 'Pony', 'Domestic and Farm Animals', '🐴', 40, 'Showground trot ribbon'],
  ['dom_mule', 'Mule', 'Domestic and Farm Animals', '🫏', 45, 'Ridge trail pioneer'],
  ['dom_camel', 'Camel', 'Domestic and Farm Animals', '🐪', 50, 'Desert caravan trekker'],
  ['dom_llama', 'Llama', 'Domestic and Farm Animals', '🦙', 55, 'Andean crest salute'],
  ['dom_alpaca', 'Alpaca', 'Domestic and Farm Animals', '🦙', 60, 'Velvet wool shimmer'],
  ['dom_water_buffalo', 'Water Buffalo', 'Domestic and Farm Animals', '🐃', 65, 'River valley titan'],
  ['dom_yak', 'Yak', 'Domestic and Farm Animals', '🐂', 70, 'High-peak guardian'],
  ['dom_reindeer', 'Reindeer', 'Domestic and Farm Animals', '🦌', 75, 'Aurora sleigh dash'],
  ['dom_ferret', 'Ferret', 'Domestic and Farm Animals', '🦡', 80, 'Nimble burrow acrobat'],
  ['dom_chinchilla', 'Chinchilla', 'Domestic and Farm Animals', '🐭', 85, 'Silver puff jumper'],
  ['dom_hedgehog', 'Hedgehog', 'Domestic and Farm Animals', '🦔', 90, 'Spiky starlight roll'],
  ['dom_parrot', 'Parrot', 'Domestic and Farm Animals', '🦜', 95, 'Rainbow feather mimic'],
  ['dom_peacock', 'Peacock', 'Domestic and Farm Animals', '🦚', 100, 'Emerald tail-fan shimmer'],

  // B. AFRICAN WILDLIFE (35) — Exact prices 110 VC to 2,200 VC
  ['afr_impala', 'Impala', 'African Wildlife', '🦌', 110, 'Savanna leap grace'],
  ['afr_gazelle', 'Gazelle', 'African Wildlife', '🦌', 120, 'Golden plains sprinter'],
  ['afr_dikdik', 'Dik-dik', 'African Wildlife', '🦌', 130, 'East African bush jewel'],
  ['afr_warthog', 'Warthog', 'African Wildlife', '🐗', 140, 'Hakuna savanna runner'],
  ['afr_meerkat', 'Meerkat', 'African Wildlife', '🦫', 150, 'Kalahari lookout sentinel'],
  ['afr_baboon', 'Baboon', 'African Wildlife', '🐒', 160, 'Cliffside troop leader'],
  ['afr_vervet_monkey', 'Vervet Monkey', 'African Wildlife', '🐒', 170, 'Acacia canopy leaper'],
  ['afr_hyrax', 'Hyrax', 'African Wildlife', '🐿️', 180, 'Kopje rock sunbather'],
  ['afr_aardvark', 'Aardvark', 'African Wildlife', '🦡', 190, 'Starlit night digger'],
  ['afr_aardwolf', 'Aardwolf', 'African Wildlife', '🐺', 200, 'Maned savanna prowler'],
  ['afr_jackal', 'Jackal', 'African Wildlife', '🦊', 220, 'Twilight silver runner'],
  ['afr_african_civet', 'African Civet', 'African Wildlife', '🐱', 240, 'Spotted dusk wanderer'],
  ['afr_serval', 'Serval', 'African Wildlife', '🐆', 260, 'Long-legged reed hunter'],
  ['afr_caracal', 'Caracal', 'African Wildlife', '🐱', 280, 'Tufted-ear desert lynx'],
  ['afr_kudu', 'Kudu', 'African Wildlife', '🦌', 300, 'Spiral-horned woodland king'],
  ['afr_eland', 'Eland', 'African Wildlife', '🐂', 320, 'Giant bushveld antelope'],
  ['afr_wildebeest', 'Wildebeest', 'African Wildlife', '🐃', 340, 'Great migration thunder'],
  ['afr_wild_dog', 'African Wild Dog', 'African Wildlife', '🐕', 360, 'Painted pack strategist'],
  ['afr_ostrich', 'Ostrich', 'African Wildlife', '🦤', 380, 'Savanna turbo strider'],
  ['afr_bongo', 'Bongo', 'African Wildlife', '🦌', 400, 'Highland forest russet ghost'],
  ['afr_okapi', 'Okapi', 'African Wildlife', '🦒', 450, 'Ituri rainforest striped legend'],
  ['afr_zebra', 'Zebra', 'African Wildlife', '🦓', 500, 'Dazzle stripes galloping pulse'],
  ['afr_giraffe', 'Giraffe', 'African Wildlife', '🦒', 600, 'Reticulated skyline watcher'],
  ['afr_cheetah', 'Cheetah', 'African Wildlife', '🐆', 700, 'Lightning savanna dash'],
  ['afr_leopard', 'Leopard', 'African Wildlife', '🐆', 800, 'Stealth rosette climber'],
  ['afr_lion', 'Lion', 'African Wildlife', '🦁', 900, 'Serengeti roar aura'],
  ['afr_gorilla', 'Gorilla', 'African Wildlife', '🦍', 1000, 'Virunga mist silverback'],
  ['afr_hippopotamus', 'Hippopotamus', 'African Wildlife', '🦛', 1100, 'Nile river heavyweight'],
  ['afr_rhinoceros', 'Rhinoceros', 'African Wildlife', '🦏', 1200, 'Armored savanna horn'],
  ['afr_african_buffalo', 'African Buffalo', 'African Wildlife', '🐃', 1300, 'Black dagga boss charge'],
  ['afr_elephant', 'Elephant', 'African Wildlife', '🐘', 1500, 'Amboseli matriarch salute'],
  ['afr_pangolin', 'Pangolin', 'African Wildlife', '🦔', 1700, 'Golden-scaled twilight guardian'],
  ['afr_shoebill', 'Shoebill', 'African Wildlife', '🦢', 1900, 'Prehistoric marsh monarch'],
  ['afr_nile_crocodile', 'Nile Crocodile', 'African Wildlife', '🐊', 2000, 'Apex river ambush'],
  ['afr_golden_cat', 'African Golden Cat', 'African Wildlife', '🐈', 2200, 'Congo canopy phantom'],

  // C. ASIAN, JUNGLE AND FOREST WILDLIFE (38) — Exact 2,300 VC to 7,500 VC
  ['as_red_fox', 'Red Fox', 'Asian, Jungle and Forest Wildlife', '🦊', 2300, 'Autumn woodland ember'],
  ['as_raccoon', 'Raccoon', 'Asian, Jungle and Forest Wildlife', '🦝', 2400, 'Midnight forest rascal'],
  ['as_beaver', 'Beaver', 'Asian, Jungle and Forest Wildlife', '🦫', 2500, 'Timber creek engineer'],
  ['as_wolverine', 'Wolverine', 'Asian, Jungle and Forest Wildlife', '🦡', 2600, 'Boreal ridge brawler'],
  ['as_lynx', 'Lynx', 'Asian, Jungle and Forest Wildlife', '🐱', 2700, 'Snow-tuft taiga phantom'],
  ['as_brown_bear', 'Brown Bear', 'Asian, Jungle and Forest Wildlife', '🐻', 2800, 'Pine valley grizzly force'],
  ['as_black_bear', 'Black Bear', 'Asian, Jungle and Forest Wildlife', '🐻', 2900, 'Moonlit forest climber'],
  ['as_polar_bear', 'Polar Bear', 'Asian, Jungle and Forest Wildlife', '🐻‍❄️', 3000, 'Glacial frost titan'],
  ['as_moose', 'Moose', 'Asian, Jungle and Forest Wildlife', '🫎', 3100, 'Broad-antlered taiga sovereign'],
  ['as_elk', 'Elk', 'Asian, Jungle and Forest Wildlife', '🦌', 3200, 'Highland bugle stag'],
  ['as_tiger', 'Tiger', 'Asian, Jungle and Forest Wildlife', '🐅', 3300, 'Bamboo shadow strike'],
  ['as_bengal_tiger', 'Bengal Tiger', 'Asian, Jungle and Forest Wildlife', '🐅', 3400, 'Sundarbans flame roar'],
  ['as_siberian_tiger', 'Siberian Tiger', 'Asian, Jungle and Forest Wildlife', '🐅', 3500, 'Amur winter apex crown'],
  ['as_snow_leopard', 'Snow Leopard', 'Asian, Jungle and Forest Wildlife', '🐆', 3600, 'Himalayan peak ghost'],
  ['as_jaguar', 'Jaguar', 'Asian, Jungle and Forest Wildlife', '🐆', 3700, 'Emerald canopy apex pounce'],
  ['as_black_panther', 'Black Panther', 'Asian, Jungle and Forest Wildlife', '🐈‍⬛', 3800, 'Obsidian night prowl'],
  ['as_giant_panda', 'Giant Panda', 'Asian, Jungle and Forest Wildlife', '🐼', 3900, 'Sichuan bamboo royalty'],
  ['as_red_panda', 'Red Panda', 'Asian, Jungle and Forest Wildlife', '🦊', 4000, 'Cloud forest rust-fluff'],
  ['as_koala', 'Koala', 'Asian, Jungle and Forest Wildlife', '🐨', 4100, 'Eucalyptus crown napper'],
  ['as_sloth', 'Sloth', 'Asian, Jungle and Forest Wildlife', '🦥', 4200, 'Zero-rush canopy zen'],
  ['as_orangutan', 'Orangutan', 'Asian, Jungle and Forest Wildlife', '🦧', 4300, 'Borneo sage climber'],
  ['as_chimpanzee', 'Chimpanzee', 'Asian, Jungle and Forest Wildlife', '🐒', 4400, 'Canopy drumbeat signal'],
  ['as_bonobo', 'Bonobo', 'Asian, Jungle and Forest Wildlife', '🐒', 4500, 'Harmony forest acrobat'],
  ['as_lemur', 'Lemur', 'Asian, Jungle and Forest Wildlife', '🐒', 4600, 'Ring-tailed island dancer'],
  ['as_gibbon', 'Gibbon', 'Asian, Jungle and Forest Wildlife', '🐒', 4700, 'Treetop aerial singer'],
  ['as_proboscis', 'Proboscis Monkey', 'Asian, Jungle and Forest Wildlife', '🐒', 4800, 'Mangrove river diver'],
  ['as_macaque', 'Japanese Macaque', 'Asian, Jungle and Forest Wildlife', '🐒', 4900, 'Hot-spring snow monk'],
  ['as_tapir', 'Tapir', 'Asian, Jungle and Forest Wildlife', '🦏', 5000, 'Two-tone jungle swimmer'],
  ['as_sun_bear', 'Sun Bear', 'Asian, Jungle and Forest Wildlife', '🐻', 5100, 'Golden chest honey hunter'],
  ['as_binturong', 'Binturong', 'Asian, Jungle and Forest Wildlife', '🦝', 5200, 'Canopy bearcat wanderer'],
  ['as_clouded_leopard', 'Clouded Leopard', 'Asian, Jungle and Forest Wildlife', '🐆', 5300, 'Mist-branch acrobat'],
  ['as_tree_kangaroo', 'Tree Kangaroo', 'Asian, Jungle and Forest Wildlife', '🦘', 5400, 'Papuan cloud leaper'],
  ['as_giant_anteater', 'Giant Anteater', 'Asian, Jungle and Forest Wildlife', '🦥', 5500, 'Savanna brush-tail pro'],
  ['as_armadillo', 'Armadillo', 'Asian, Jungle and Forest Wildlife', '🦔', 5600, 'Armored shield roller'],
  ['as_fennec_fox', 'Fennec Fox', 'Asian, Jungle and Forest Wildlife', '🦊', 5700, 'Starlit dune echo fox'],
  ['as_pallas_cat', "Pallas's Cat", 'Asian, Jungle and Forest Wildlife', '🐱', 5800, 'Steppe frost fluff boss'],
  ['as_asian_elephant', 'Asian Elephant', 'Asian, Jungle and Forest Wildlife', '🐘', 6200, 'Temple forest tusked sovereign'],
  ['as_indian_rhino', 'Greater One-Horned Rhino', 'Asian, Jungle and Forest Wildlife', '🦏', 6800, 'Kaziranga armored plate monarch'],

  // D. AUSTRALIAN AND AMERICAN WILDLIFE (26) — 7,600 VC to 18,000 VC
  ['au_quokka', 'Quokka', 'Australian and American Wildlife', '🦘', 7600, 'Happiest island smile burst'],
  ['au_wallaby', 'Wallaby', 'Australian and American Wildlife', '🦘', 7800, 'Outback dawn bounding charm'],
  ['au_wombat', 'Wombat', 'Australian and American Wildlife', '🦫', 8000, 'Sturdy burrow guardian'],
  ['au_platypus', 'Platypus', 'Australian and American Wildlife', '🦆', 8200, 'Creek ripple electro-diver'],
  ['au_echidna', 'Echidna', 'Australian and American Wildlife', '🦔', 8500, 'Spiny bushland wanderer'],
  ['au_tasmanian_devil', 'Tasmanian Devil', 'Australian and American Wildlife', '🐺', 8800, 'Tassie whirl roar burst'],
  ['au_dingo', 'Dingo', 'Australian and American Wildlife', '🐕', 9100, 'Red desert horizon howl'],
  ['au_emu', 'Emu', 'Australian and American Wildlife', '🦤', 9400, 'Outback feather sprint'],
  ['au_cassowary', 'Cassowary', 'Australian and American Wildlife', '🐦', 9800, 'Sapphire-crested rainforest guardian'],
  ['au_red_kangaroo', 'Red Kangaroo', 'Australian and American Wildlife', '🦘', 10200, 'Red-center boxing champion'],
  ['am_opossum', 'Virginia Opossum', 'Australian and American Wildlife', '🐁', 10600, 'Nocturnal backyard acrobat'],
  ['am_badger', 'American Badger', 'Australian and American Wildlife', '🦡', 11000, 'Prairie earthshaker'],
  ['am_skunk', 'Striped Skunk', 'Australian and American Wildlife', '🦨', 11400, 'Woodland stripe dash'],
  ['am_porcupine', 'Porcupine', 'Australian and American Wildlife', '🦔', 11800, 'Quilled pine protector'],
  ['am_coyote', 'Coyote', 'Australian and American Wildlife', '🐺', 12200, 'Canyon dusk serenade'],
  ['am_bobcat', 'Bobcat', 'Australian and American Wildlife', '🐱', 12600, 'Timber ridge stealth leap'],
  ['am_cougar', 'Cougar', 'Australian and American Wildlife', '🐆', 13000, 'Rocky mountain shadow cat'],
  ['am_pronghorn', 'Pronghorn', 'Australian and American Wildlife', '🦌', 13500, 'High-plains supersonic sprinter'],
  ['am_bighorn_sheep', 'Bighorn Sheep', 'Australian and American Wildlife', '🐏', 14000, 'Granite cliff horn clash'],
  ['am_mountain_goat', 'Mountain Goat', 'Australian and American Wildlife', '🐐', 14500, 'Alpine ledge ice walker'],
  ['am_capybara', 'Capybara', 'Australian and American Wildlife', '🦫', 15000, 'Ultra-chill citrus spa vibe'],
  ['am_llama_vicuna', 'Andean Vicuna', 'Australian and American Wildlife', '🦙', 15600, 'Golden silk cloud peak'],
  ['am_alligator', 'American Alligator', 'Australian and American Wildlife', '🐊', 16200, 'Bayou cypress ripple king'],
  ['am_grizzly_bear', 'Grizzly Bear', 'Australian and American Wildlife', '🐻', 16800, 'Alaskan salmon falls colossus'],
  ['am_american_bison', 'American Bison', 'Australian and American Wildlife', '🦬', 17400, 'Thunder-plains sovereign herd'],
  ['am_kodiak_monarch', 'Kodiak Bear Monarch', 'Australian and American Wildlife', '🐻', 18000, 'Northern island giant'],

  // E. SEA AND OCEAN CREATURES (26) — 19,000 VC to 48,000 VC
  ['sea_starfish', 'Starfish', 'Sea and Ocean Creatures', '⭐', 19000, 'Tidepool prism five-star'],
  ['sea_clownfish', 'Clownfish', 'Sea and Ocean Creatures', '🐠', 20000, 'Anemone reef neon flash'],
  ['sea_seahorse', 'Seahorse', 'Sea and Ocean Creatures', '🐉', 21000, 'Kelp forest seahorse drift'],
  ['sea_lobster', 'Coral Lobster', 'Sea and Ocean Creatures', '🦞', 22000, 'Scarlet reef pincer guard'],
  ['sea_king_crab', 'King Crab', 'Sea and Ocean Creatures', '🦀', 23000, 'Deep-trench armored walker'],
  ['sea_jellyfish', 'Bioluminescent Jellyfish', 'Sea and Ocean Creatures', '🪼', 24500, 'Electric neon ocean pulse'],
  ['sea_pufferfish', 'Pufferfish', 'Sea and Ocean Creatures', '🐡', 25500, 'Spiky reef balloon pop'],
  ['sea_turtle', 'Sea Turtle', 'Sea and Ocean Creatures', '🐢', 27000, 'East coast coral voyager'],
  ['sea_penguin', 'Emperor Penguin', 'Sea and Ocean Creatures', '🐧', 28000, 'Antarctic tuxedo glide'],
  ['sea_sea_otter', 'Sea Otter', 'Sea and Ocean Creatures', '🦦', 29000, 'Kelp drift pearl juggler'],
  ['sea_seal', 'Harbor Seal', 'Sea and Ocean Creatures', '🦭', 30000, 'Wavecrest acrobatic splash'],
  ['sea_sea_lion', 'Sea Lion', 'Sea and Ocean Creatures', '🦭', 31000, 'Pacific surf breaker champion'],
  ['sea_walrus', 'Walrus', 'Sea and Ocean Creatures', '🦭', 32500, 'Ivory-tusked ice floe boss'],
  ['sea_dugong', 'Dugong', 'Sea and Ocean Creatures', '🐋', 34000, 'Lamu seagrass lagoon spirit'],
  ['sea_manatee', 'Manatee', 'Sea and Ocean Creatures', '🐋', 35000, 'Crystal spring gentle giant'],
  ['sea_octopus', 'Pacific Octopus', 'Sea and Ocean Creatures', '🐙', 36500, 'Camouflage ink mastermind'],
  ['sea_stingray', 'Blue-Spotted Stingray', 'Sea and Ocean Creatures', '🐟', 38000, 'Velvet sandbank glider'],
  ['sea_manta_ray', 'Giant Manta Ray', 'Sea and Ocean Creatures', '🐟', 39500, 'Ocean wing somersault'],
  ['sea_dolphin', 'Bottlenose Dolphin', 'Sea and Ocean Creatures', '🐬', 41000, 'Moonlit wave leap duo'],
  ['sea_beluga', 'Beluga Whale', 'Sea and Ocean Creatures', '🐳', 42000, 'Arctic pearl sonar singer'],
  ['sea_narwhal', 'Narwhal', 'Sea and Ocean Creatures', '🦄', 43500, 'Spiral-tusked sea unicorn'],
  ['sea_orca', 'Orca', 'Sea and Ocean Creatures', '🐋', 45000, 'Black-and-white ocean sovereign'],
  ['sea_great_white', 'Great White Shark', 'Sea and Ocean Creatures', '🦈', 46000, 'Deep blue apex torpedo'],
  ['sea_whale_shark', 'Whale Shark', 'Sea and Ocean Creatures', '🦈', 47000, 'Starry-backed Diani gentle titan'],
  ['sea_giant_squid', 'Giant Squid', 'Sea and Ocean Creatures', '🦑', 47500, 'Abyssal tentacle colossus'],
  ['sea_blue_whale', 'Blue Whale', 'Sea and Ocean Creatures', '🐋', 48000, 'Earth’s grandest ocean anthem'],

  // F. BIRDS OF THE WORLD (24) — 50,000 VC to 110,000 VC (Enters Animation Level 4 Cinematic!)
  ['brd_hummingbird', 'Ruby Hummingbird', 'Birds of the World', '🐦', 50000, 'Iridescent emerald wing-blur'],
  ['brd_kingfisher', 'Malachite Kingfisher', 'Birds of the World', '🐦', 52000, 'Sapphire river dart dive'],
  ['brd_barn_owl', 'Barn Owl', 'Birds of the World', '🦉', 54000, 'Heart-faced silent midnight flight'],
  ['brd_snowy_owl', 'Snowy Owl', 'Birds of the World', '🦉', 56000, 'Arctic gold-eyed phantom'],
  ['brd_puffin', 'Atlantic Puffin', 'Birds of the World', '🐧', 58000, 'Sea-cliff rainbow beak'],
  ['brd_kiwi', 'Kiwi', 'Birds of the World', '🥝', 60000, 'Fern-floor nocturnal gem'],
  ['brd_flamingo', 'Lesser Flamingo', 'Birds of the World', '🦩', 63000, 'Lake Nakuru pink horizon'],
  ['brd_swan', 'Mute Swan', 'Birds of the World', '🦢', 66000, 'Silver lake royal ballet'],
  ['brd_toucan', 'Toco Toucan', 'Birds of the World', '🦜', 69000, 'Tropical sunburst canopy bill'],
  ['brd_scarlet_macaw', 'Scarlet Macaw', 'Birds of the World', '🦜', 72000, 'Amazon crimson rainbow flight'],
  ['brd_cockatoo', 'Sulphur Cockatoo', 'Birds of the World', '🦜', 75000, 'Golden crest stage dance'],
  ['brd_pelican', 'Great White Pelican', 'Birds of the World', '🦢', 78000, 'Rift valley squadron glide'],
  ['brd_crane', 'Grey Crowned Crane', 'Birds of the World', '🦚', 81000, 'Golden halo savannah waltz'],
  ['brd_heron', 'Goliath Heron', 'Birds of the World', '🦢', 84000, 'Dawn reed spearfisher'],
  ['brd_hornbill', 'Great Hornbill', 'Birds of the World', '🦜', 87000, 'Golden-casque forest beat'],
  ['brd_secretary_bird', 'Secretary Bird', 'Birds of the World', '🦅', 90000, 'Crowned savannah strider'],
  ['brd_albatross', 'Wandering Albatross', 'Birds of the World', '🕊️', 93000, 'Southern ocean wind voyager'],
  ['brd_falcon', 'Peregrine Falcon', 'Birds of the World', '🦅', 96000, '320 km/h skyrocket stoop'],
  ['brd_bald_eagle', 'Bald Eagle', 'Birds of the World', '🦅', 99000, 'White-crowned canyon soar'],
  ['brd_golden_eagle', 'Golden Eagle', 'Birds of the World', '🦅', 102000, 'Bronze-naped mountain monarch'],
  ['brd_harpy_eagle', 'Harpy Eagle', 'Birds of the World', '🦅', 105000, 'Rainforest crowned raptor'],
  ['brd_bird_of_paradise', 'Bird of Paradise', 'Birds of the World', '🦚', 107000, 'Iridescent ribbon sky dance'],
  ['brd_crowned_eagle', 'African Crowned Eagle', 'Birds of the World', '🦅', 109000, 'Canopy sovereign talon'],
  ['brd_phoenix_pheasant', 'Imperial Peacock Pheasant', 'Birds of the World', '🦚', 110000, 'Ocellated royal plume fan'],

  // G. REPTILES AND AMPHIBIANS (20) — 115,000 VC to 210,000 VC
  ['rep_tree_frog', 'Red-Eyed Tree Frog', 'Reptiles and Amphibians', '🐸', 115000, 'Neon rainforest leaf leap'],
  ['rep_dart_frog', 'Blue Poison Dart Frog', 'Reptiles and Amphibians', '🐸', 120000, 'Cobalt moss sapphire flash'],
  ['rep_axolotl', 'Axolotl', 'Reptiles and Amphibians', '🦎', 125000, 'Rose-gilled crystal water sprite'],
  ['rep_salamander', 'Fire Salamander', 'Reptiles and Amphibians', '🦎', 130000, 'Gold-spotted mossy ember'],
  ['rep_gecko', 'Tokay Gecko', 'Reptiles and Amphibians', '🦎', 135000, 'Iridescent wall-walker chime'],
  ['rep_chameleon', 'Panther Chameleon', 'Reptiles and Amphibians', '🦎', 140000, 'Prism color-shift spectacle'],
  ['rep_iguana', 'Green Iguana', 'Reptiles and Amphibians', '🦎', 145000, 'Emerald sunlit crest'],
  ['rep_bearded_dragon', 'Bearded Dragon', 'Reptiles and Amphibians', '🦎', 150000, 'Outback golden scales wave'],
  ['rep_gila_monster', 'Gila Monster', 'Reptiles and Amphibians', '🦎', 155000, 'Beaded desert sunset armor'],
  ['rep_tuatara', 'Tuatara', 'Reptiles and Amphibians', '🦎', 160000, 'Living fossil island sentinel'],
  ['rep_snapping_turtle', 'Alligator Snapping Turtle', 'Reptiles and Amphibians', '🐢', 165000, 'Armored riverbed fortress'],
  ['rep_galapagos_tortoise', 'Galapagos Tortoise', 'Reptiles and Amphibians', '🐢', 170000, 'Century volcanic dome sage'],
  ['rep_ball_python', 'Golden Python', 'Reptiles and Amphibians', '🐍', 175000, 'Iridescent coil guardian'],
  ['rep_emerald_boa', 'Emerald Tree Boa', 'Reptiles and Amphibians', '🐍', 180000, 'Jade canopy diamond coil'],
  ['rep_green_anaconda', 'Green Anaconda', 'Reptiles and Amphibians', '🐍', 185000, 'Amazon river giant coil'],
  ['rep_black_mamba', 'Black Mamba', 'Reptiles and Amphibians', '🐍', 190000, 'Lightning savanna strike'],
  ['rep_king_cobra', 'King Cobra', 'Reptiles and Amphibians', '🐍', 195000, 'Crowned hood sovereign'],
  ['rep_caiman', 'Black Caiman', 'Reptiles and Amphibians', '🐊', 200000, 'Midnight lagoon apex'],
  ['rep_gharial', 'Gharial', 'Reptiles and Amphibians', '🐊', 205000, 'Ganges sacred river guardian'],
  ['rep_komodo_dragon', 'Komodo Dragon', 'Reptiles and Amphibians', '🦎', 210000, 'Volcanic island living dragon'],

  // H. INSECTS, SPIDERS AND SMALL CREATURES (18) — 220,000 VC to 350,000 VC
  ['ins_ladybug', 'Golden Ladybug', 'Insects, Spiders and Small Creatures', '🐞', 220000, 'Seven-star lucky charm'],
  ['ins_honeybee', 'Royal Honeybee', 'Insects, Spiders and Small Creatures', '🐝', 228000, 'Golden nectar hive sovereign'],
  ['ins_firefly', 'Twilight Firefly', 'Insects, Spiders and Small Creatures', '✨', 236000, 'Lantern swarm night magic'],
  ['ins_dragonfly', 'Emperor Dragonfly', 'Insects, Spiders and Small Creatures', '🦟', 244000, 'Crystal-wing hover ace'],
  ['ins_monarch', 'Monarch Butterfly', 'Insects, Spiders and Small Creatures', '🦋', 252000, 'Amber migration storm'],
  ['ins_blue_morpho', 'Blue Morpho', 'Insects, Spiders and Small Creatures', '🦋', 260000, 'Electric cobalt mirror wing'],
  ['ins_luna_moth', 'Luna Moth', 'Insects, Spiders and Small Creatures', '🦋', 268000, 'Jade moonbeam silk dancer'],
  ['ins_atlas_moth', 'Atlas Moth', 'Insects, Spiders and Small Creatures', '🦋', 276000, 'Giant crimson tapestry wing'],
  ['ins_orchid_mantis', 'Orchid Mantis', 'Insects, Spiders and Small Creatures', '🦗', 284000, 'Blossom petal ambush beauty'],
  ['ins_praying_mantis', 'Praying Mantis', 'Insects, Spiders and Small Creatures', '🦗', 292000, 'Emerald blade master'],
  ['ins_cicada', 'Golden Cicada', 'Insects, Spiders and Small Creatures', '🪲', 300000, 'Summer twilight chorus'],
  ['ins_jewel_scarab', 'Jewel Scarab', 'Insects, Spiders and Small Creatures', '🪲', 308000, 'Metallic gold sun beetle'],
  ['ins_stag_beetle', 'Rainbow Stag Beetle', 'Insects, Spiders and Small Creatures', '🪲', 316000, 'Opal horn champion'],
  ['ins_hercules_beetle', 'Hercules Beetle', 'Insects, Spiders and Small Creatures', '🪲', 324000, 'Titans-strength horn knight'],
  ['ins_peacock_spider', 'Peacock Spider', 'Insects, Spiders and Small Creatures', '🕷️', 332000, 'Rainbow fan courtship dance'],
  ['ins_goliath_tarantula', 'Goliath Birdeater', 'Insects, Spiders and Small Creatures', '🕷️', 340000, 'Amazon velvet titan'],
  ['ins_emperor_scorpion', 'Emperor Scorpion', 'Insects, Spiders and Small Creatures', '🦂', 345000, 'UV cobalt glowing pincers'],
  ['ins_golden_orb', 'Golden Silk Orb-Weaver', 'Insects, Spiders and Small Creatures', '🕸️', 350000, '24-karat web weaver'],

  // I. RARE AND ENDANGERED WILDLIFE (18) — 360,000 VC to 600,000 VC
  ['rar_ferret', 'Black-Footed Ferret', 'Rare and Endangered Wildlife', '🦡', 360000, 'Prairie twilight survivor'],
  ['rar_ili_pika', 'Ili Pika', 'Rare and Endangered Wildlife', '🐰', 375000, 'Tianshan cloudcliff teddy'],
  ['rar_vaquita', 'Vaquita', 'Rare and Endangered Wildlife', '🐬', 390000, 'Sea of Cortez rarest jewel'],
  ['rar_kakapo', 'Kakapo', 'Rare and Endangered Wildlife', '🦜', 405000, 'Moss-green night owl parrot'],
  ['rar_aye_aye', 'Aye-Aye', 'Rare and Endangered Wildlife', '🐒', 420000, 'Madagascar starlight mystic'],
  ['rar_pygmy_hippo', 'Pygmy Hippo', 'Rare and Endangered Wildlife', '🦛', 435000, 'West African forest velvet'],
  ['rar_saola', 'Saola', 'Rare and Endangered Wildlife', '🦌', 450000, 'Annamite misty unicorn deer'],
  ['rar_red_wolf', 'Red Wolf Sovereign', 'Rare and Endangered Wildlife', '🐺', 465000, 'Carolina coastal pack howl'],
  ['rar_mountain_gorilla', 'Silverback Guardian', 'Rare and Endangered Wildlife', '🦍', 480000, 'Volcano mist protector'],
  ['rar_sumatran_orangutan', 'Sumatran Elder', 'Rare and Endangered Wildlife', '🦧', 495000, 'Emerald rainforest crown'],
  ['rar_sumatran_tiger', 'Sumatran Tiger Crown', 'Rare and Endangered Wildlife', '🐅', 510000, 'Volcanic jungle flame'],
  ['rar_amur_leopard', 'Amur Leopard', 'Rare and Endangered Wildlife', '🐆', 525000, 'Snowy Manchurian pearl'],
  ['rar_javan_rhino', 'Javan Rhino', 'Rare and Endangered Wildlife', '🦏', 540000, 'Ujung Kulon armored legacy'],
  ['rar_yangtze_finless', 'Yangtze Guardian Porpoise', 'Rare and Endangered Wildlife', '🐬', 555000, 'Silver river smile spirit'],
  ['rar_giant_pangolin', 'Royal Giant Pangolin', 'Rare and Endangered Wildlife', '🦔', 570000, 'Golden shield conservation icon'],
  ['rar_ivory_macaw', 'Spix Blue Macaw', 'Rare and Endangered Wildlife', '🦜', 580000, 'Sapphire sky rebirth'],
  ['rar_california_condor', 'Condor Sovereign', 'Rare and Endangered Wildlife', '🦅', 590000, 'Grand canyon thermal king'],
  ['rar_white_rhino', 'Northern White Rhino Legacy', 'Rare and Endangered Wildlife', '🦏', 600000, 'Ol Pejeta immortal monument'],

  // J. LEGENDARY FANTASY ANIMALS (12) — 620,000 VC to 1,000,000 VC MAX
  ['leg_unicorn', 'Starlight Unicorn', 'Legendary Fantasy Animals', '🦄', 620000, 'Prism horn galaxy gallop'],
  ['leg_pegasus', 'Golden Pegasus', 'Legendary Fantasy Animals', '🐎', 650000, 'Cloud-piercing winged steed'],
  ['leg_griffin', 'Royal Sun Griffin', 'Legendary Fantasy Animals', '🦅', 680000, 'Lion-eagle citadel crest'],
  ['leg_kitsune', 'Nine-Tailed Kitsune', 'Legendary Fantasy Animals', '🦊', 710000, 'Celestial lantern spirit fox'],
  ['leg_thunderbird', 'Storm Thunderbird', 'Legendary Fantasy Animals', '⚡', 740000, 'Lightning wing sky pulse'],
  ['leg_kraken', 'Abyssal Kraken', 'Legendary Fantasy Animals', '🐙', 775000, 'Oceanic storm-tide colossus'],
  ['leg_leviathan', 'Diamond Leviathan', 'Legendary Fantasy Animals', '🐋', 810000, 'Trench-crown tidal dragon'],
  ['leg_white_tiger', 'Celestial White Tiger', 'Legendary Fantasy Animals', '🐅', 845000, 'Starlit jade constellation roar'],
  ['leg_golden_lion', 'Imperial Sun Lion', 'Legendary Fantasy Animals', '🦁', 880000, '24-karat solar mane coronation'],
  ['leg_phoenix', 'Immortal Gold Phoenix', 'Legendary Fantasy Animals', '🐦‍🔥', 920000, 'Solar rebirth flame tempest'],
  ['leg_celestial_dragon', 'Celestial Jade Dragon', 'Legendary Fantasy Animals', '🐉', 960000, 'Astral lightning cloud coil'],
  ['leg_vybe_animal_universe', 'VYBE ANIMAL UNIVERSE', 'Legendary Fantasy Animals', '👑', 1000000, 'Maximum Prestige · Level 5 Full-Screen Animal Kingdom Parade & Golden Takeover'],
];

export const INITIAL_GIFT_CATALOGUE: GiftTier[] = [
  ...COLLECTION_SEEDS.map(makeAnimalGift),
  ...ANIMAL_SEEDS.map(makeAnimalGift),
];
