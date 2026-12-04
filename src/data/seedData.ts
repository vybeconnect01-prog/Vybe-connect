import {
  CoinPackage,
  CommunityItem,
  CreatorSummary,
  DirectMessageThread,
  GiftTier,
  InboxNotification,
  LiveChatMessage,
  MatchCandidate,
  SubscriptionPlan,
  TrendingHashtag,
  UserProfile,
  VibeTheme,
  VybePost,
} from '../types/vybe';
import { CREATOR_MEDIA } from '../assets/creatorMedia';
export { TRENDING_HASHTAGS } from './trendingHashtags';

export const COMMUNITY_CATEGORIES: string[] = [
  'Music',
  'Technology',
  'Education',
  'Business',
  'Entertainment',
  'Gaming',
  'Art',
  'Creativity',
  'Sports',
  'Lifestyle',
];

export const INITIAL_USER: UserProfile = {
  uid: 'guest-preview',
  name: 'Brian Gathura',
  handle: '@briangathura',
  bio: 'Building next-gen creator experiences in Nairobi | Tech, Afrobeats & Digital Economy',
  interests: ['Music', 'Technology', 'Creativity', 'Business'],
  language: 'English / Swahili',
  country: 'Kenya',
  followingCount: 142,
  followersCount: '18.4K',
  likesCount: '294.2K',
  verified: true,
  ageVerified: true,
  subscriptionTier: 'free',
  allowMessagesFrom: 'everyone',
  profileVisibility: 'public',
};

export const VIBE_THEMES: VibeTheme[] = [
  {
    name: 'Vybeverse Neon',
    gradient: 'linear-gradient(155deg, #2A0845 0%, #10101B 52%, #A020F0 100%)',
    accent: '#A020F0',
    secondary: '#FF2A85',
  },
  {
    name: 'Cyber Midnight',
    gradient: 'linear-gradient(155deg, #1C1C2B 0%, #10101B 55%, #00F0FF 100%)',
    accent: '#00F0FF',
    secondary: '#A020F0',
  },
  {
    name: 'Electric Orchid',
    gradient: 'linear-gradient(155deg, #10101B 0%, #310A3F 50%, #FF2A85 100%)',
    accent: '#FF2A85',
    secondary: '#A020F0',
  },
  {
    name: 'Luxury Afterglow',
    gradient: 'linear-gradient(155deg, #28104E 0%, #1C1C2B 55%, #FFD700 100%)',
    accent: '#FFD700',
    secondary: '#A020F0',
  },
];

export const SOUNDTRACK_OPTIONS: string[] = [
  'Zuri — Maboneng Dubplate (114 BPM)',
  'Nairobi Midnight (Afro-Synth) — Zuri',
  'Cyberpunk Hustle — Tobi Waves',
  'Neon Pulse Beat — DJ Kairo',
  'Original Sound — @briangathura',
];

export interface TrendingSoundItem {
  id: string;
  title: string;
  uses: string;
  category: string;
  themeIndex: number;
}

export const TRENDING_SOUNDS: TrendingSoundItem[] = [
  {
    id: 'snd-kilimani',
    title: 'Kilimani Sunrise',
    uses: '48K uses',
    category: 'Music',
    themeIndex: 0,
  },
  {
    id: 'snd-kizomba',
    title: 'Kizomba Slow',
    uses: '33K uses',
    category: 'Music',
    themeIndex: 1,
  },
  {
    id: 'snd-percussion',
    title: 'Market Percussion',
    uses: '22K uses',
    category: 'Music',
    themeIndex: 2,
  },
  {
    id: 'snd-maboneng',
    title: 'Zuri — Maboneng Dubplate',
    uses: '19K uses',
    category: 'Music',
    themeIndex: 3,
  },
  {
    id: 'snd-nbo-midnight',
    title: 'Nairobi Midnight',
    uses: '14K uses',
    category: 'Entertainment',
    themeIndex: 2,
  },
];

export const INITIAL_POSTS: VybePost[] = [
  {
    id: 'v1',
    authorUid: 'creator-zuri',
    authorName: 'Zuri Decks',
    handle: '@zuri_decks',
    avatarInitials: 'ZD',
    verified: true,
    followed: false,
    isMine: false,
    caption:
      'Joburg Rooftop Amapiano Log-Drum Set — Live 114 BPM groove from Maboneng. Full set dropping tonight!',
    sound: 'Zuri — Maboneng Dubplate',
    category: 'Music',
    hashtags: ['#Amapiano', '#JoburgNights', '#LiveDJ'],
    mediaUrl: CREATOR_MEDIA.zuriRooftop,
    visualTag: 'Amapiano · Live DJ',
    themeIndex: 0,
    likes: 15200,
    liked: false,
    saved: false,
    saves: 940,
    shares: 3420,
    reposts: 418,
    watchTimeScore: 94,
    status: 'published',
    comments: [
      { id: 'c1', user: '@kairo_beats', text: 'That log-drum transition at 0:18 is pure fire 🔥', time: '2m' },
      { id: 'c2', user: '@amina.ke', text: 'Maboneng rooftops never miss!', time: '14m' },
    ],
  },
  {
    id: 'v2',
    authorUid: 'creator-nbo',
    authorName: 'Kairo Sessions',
    handle: '@dj_kairo_nbo',
    avatarInitials: 'DK',
    verified: true,
    followed: true,
    isMine: false,
    caption:
      'Nairobi Rooftop Sessions overlooking the city skyline — capturing live Afro-house & creator collabs.',
    sound: 'Nairobi Midnight (Afro-Synth) — Zuri',
    category: 'Entertainment',
    hashtags: ['#NairobiNights', '#AfroNeonVibes2026', '#VybeConnect'],
    mediaUrl: CREATOR_MEDIA.nairobiSkyline,
    visualTag: 'Nairobi · 4K',
    themeIndex: 2,
    likes: 42800,
    liked: false,
    saved: true,
    saves: 2150,
    shares: 1420,
    reposts: 265,
    watchTimeScore: 91,
    status: 'published',
    comments: [
      { id: 'c3', user: '@tobiwaves', text: 'Westlands skyline looking unreal tonight ✨', time: '9m' },
    ],
  },
  {
    id: 'v3',
    authorUid: 'creator-tobi',
    authorName: 'Tobi Waves',
    handle: '@tobiwaves',
    avatarInitials: 'TW',
    verified: true,
    followed: true,
    isMine: false,
    caption:
      'POV: You turned your bedroom studio into a late-night Afro-synth hit factory. Drop a rocket if you want the stems!',
    sound: 'Cyberpunk Hustle — Tobi Waves',
    category: 'Technology',
    hashtags: ['#MusicProducer', '#CreatorEconomy', '#AfroSynth'],
    mediaUrl: CREATOR_MEDIA.tobiStudio,
    visualTag: 'Studio Session',
    themeIndex: 1,
    likes: 19450,
    liked: true,
    saved: false,
    saves: 1120,
    shares: 890,
    reposts: 192,
    watchTimeScore: 87,
    status: 'published',
    comments: [
      { id: 'c4', user: '@brian_tech', text: 'Clean MIDI setup! Need this on Spotify 🙌', time: '5m' },
    ],
  },
  {
    id: 'v4',
    authorUid: 'creator-mila',
    authorName: 'Mila Solaire',
    handle: '@milasolaire',
    avatarInitials: 'MS',
    verified: false,
    followed: true,
    isMine: false,
    caption:
      '30-second digital portrait speedpaint in my studio — blending contemporary African motifs with warm editorial lighting.',
    sound: 'Neon Pulse Beat — DJ Kairo',
    category: 'Art',
    hashtags: ['#DigitalArt', '#Creativity', '#AfricanCreators'],
    mediaUrl: CREATOR_MEDIA.milaArtStudio,
    visualTag: 'Art Timelapse',
    themeIndex: 3,
    likes: 64100,
    liked: false,
    saved: false,
    saves: 4300,
    shares: 3100,
    reposts: 610,
    watchTimeScore: 96,
    isSponsored: true,
    sponsorBrand: 'AfroCanvas Pro',
    status: 'published',
    comments: [
      { id: 'c5', user: '@artby_sam', text: 'The palette balance is chef’s kiss 👌', time: '22m' },
    ],
  },
];

export { COIN_PACKAGES, INITIAL_GIFT_CATALOGUE as GIFT_TIERS, DEFAULT_ECONOMY_CONFIG } from './giftCatalogue';

export const DEFAULT_PREMIUM_PLAN_CONFIG: import('../types/vybe').PremiumPlanConfig = {
  enabled: true,
  monthlyPriceKes: 300,
  annualPriceKes: 3000,
  additionalDailyBoosts: 5,
  freeDailyBoosts: 1,
  googlePlayMonthlySku: 'vybe_plus_monthly',
  googlePlayAnnualSku: 'vybe_plus_annual',
  benefits: {
    adFree: true,
    discoverBoosts: true,
    profileCustomization: true,
    creatorAnalytics: true,
    connectionPreferences: true,
    communityFeatures: true,
    createStudioTools: true,
  },
};

export function buildOfficialVybePlusPlans(
  config: import('../types/vybe').PremiumPlanConfig = DEFAULT_PREMIUM_PLAN_CONFIG,
  kesPerUsd = 130
): SubscriptionPlan[] {
  const monthlyKes = Math.max(50, Math.round(config.monthlyPriceKes || 300));
  const annualKes = Math.max(100, Math.round(config.annualPriceKes || 3000));
  const rate = Math.max(1, Number(kesPerUsd || 130));
  const annualSavings = Math.max(0, monthlyKes * 12 - annualKes);
  const boosts = Math.max(1, Math.round(config.additionalDailyBoosts ?? 5));

  return [
    {
      id: 'vybe_plus_monthly',
      name: 'VYBE PREMIUM Monthly',
      billingCycle: 'monthly',
      priceKes: monthlyKes,
      priceUsd: Math.max(0.5, Math.round((monthlyKes / rate) * 100) / 100),
      audience: 'Flexible monthly access · Cancel anytime',
      renewalText: `Billed monthly at KES ${monthlyKes.toLocaleString()}. Auto-renews every 30 days until canceled.`,
      features: [
        'Ad-free across Feed, Discover, Match, Chat & Communities',
        `+${boosts} additional Discover boosts daily`,
        'Official VYBE+ profile badge, monochrome themes & effects',
        'Creator analytics, enhanced connection & studio tools',
      ],
    },
    {
      id: 'vybe_plus_annual',
      name: 'VYBE PREMIUM Annual',
      billingCycle: 'annual',
      priceKes: annualKes,
      priceUsd: Math.max(0.5, Math.round((annualKes / rate) * 100) / 100),
      savingsKes: annualSavings,
      highlight: true,
      audience:
        annualSavings > 0
          ? `Best Value · Save KES ${annualSavings.toLocaleString()} per year`
          : 'Full-year membership access',
      renewalText: `Billed annually at KES ${annualKes.toLocaleString()} (saves KES ${annualSavings.toLocaleString()} vs 12 monthly payments). Auto-renews every 365 days until canceled.`,
      features: [
        annualSavings > 0
          ? `Save KES ${annualSavings.toLocaleString()} compared with 12 monthly payments`
          : 'Full 12 months of uninterrupted VYBE+ access',
        'Ad-free across Feed, Discover, Match, Chat & Communities',
        `+${boosts} additional Discover boosts daily`,
        'Exclusive VYBE+ themes, analytics & creator studio presets',
      ],
    },
  ];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = buildOfficialVybePlusPlans(
  DEFAULT_PREMIUM_PLAN_CONFIG,
  130
);

export const PREMIUM_PROFILE_THEMES: Array<{
  id: import('../types/vybe').PremiumProfileThemeId;
  name: string;
  desc: string;
  bannerClass: string;
  cardBorderClass: string;
  accentHex: string;
}> = [
  {
    id: 'default',
    name: 'Classic Obsidian',
    desc: 'Standard Vybe Connect dark surface',
    bannerClass: 'bg-zinc-950 border-white/10',
    cardBorderClass: 'border-white/10',
    accentHex: '#FFFFFF',
  },
  {
    id: 'obsidian_noir',
    name: 'Noir Monochrome',
    desc: 'Crisp black-and-white editorial contrast',
    bannerClass: 'bg-gradient-to-br from-black via-zinc-950 to-zinc-900 border-white/25',
    cardBorderClass: 'border-white/30',
    accentHex: '#F4F4F5',
  },
  {
    id: 'royal_amethyst',
    name: 'Royal Amethyst',
    desc: 'Deep black with sophisticated purple aura',
    bannerClass: 'bg-gradient-to-br from-black via-[#130820] to-[#1E0A36] border-purple-500/45',
    cardBorderClass: 'border-purple-500/45',
    accentHex: '#A855F7',
  },
  {
    id: 'platinum_monolith',
    name: 'Platinum Monolith',
    desc: 'Minimalist white/silver frame on matte black',
    bannerClass: 'bg-gradient-to-br from-zinc-950 via-zinc-900 to-black border-zinc-300/35',
    cardBorderClass: 'border-zinc-300/35',
    accentHex: '#E4E4E7',
  },
  {
    id: 'velvet_eclipse',
    name: 'Velvet Eclipse',
    desc: 'Subtle violet-noir gradient studio banner',
    bannerClass: 'bg-gradient-to-r from-[#09090B] via-[#1B0B2E] to-[#09090B] border-purple-400/40',
    cardBorderClass: 'border-purple-400/40',
    accentHex: '#C084FC',
  },
];

export const PREMIUM_COMMUNITY_THEMES: Array<{
  id: NonNullable<CommunityItem['premiumTheme']>;
  label: string;
  cardClass: string;
  badgeText: string;
}> = [
  {
    id: 'default',
    label: 'Standard Card',
    cardClass: 'bg-card border-white/10',
    badgeText: 'Community',
  },
  {
    id: 'monochrome_noir',
    label: 'Noir Editorial',
    cardClass: 'bg-zinc-950 border-white/25',
    badgeText: 'VYBE+ Noir',
  },
  {
    id: 'amethyst_club',
    label: 'Amethyst Lounge',
    cardClass: 'bg-gradient-to-br from-black via-[#140923] to-zinc-950 border-purple-500/40',
    badgeText: 'VYBE+ Amethyst',
  },
  {
    id: 'platinum_studio',
    label: 'Platinum Circle',
    cardClass: 'bg-gradient-to-br from-zinc-900/90 to-black border-zinc-300/30',
    badgeText: 'VYBE+ Platinum',
  },
];

export const TOP_CREATORS: CreatorSummary[] = [
  {
    name: 'Zuri Decks',
    handle: '@zuri_decks',
    diamonds: '84.2K',
    initials: 'ZD',
    specialty: 'Amapiano & Rooftop Sets',
    views: '4.8M',
    engagementRate: '11.4%',
  },
  {
    name: 'DJ Kairo',
    handle: '@dj_kairo_nbo',
    diamonds: '62.9K',
    initials: 'DK',
    specialty: 'Nairobi Afro-House Live',
    views: '3.6M',
    engagementRate: '9.8%',
  },
  {
    name: 'Tobi Waves',
    handle: '@tobiwaves',
    diamonds: '49.1K',
    initials: 'TW',
    specialty: 'Bedroom Studio Beats',
    views: '2.9M',
    engagementRate: '10.2%',
  },
  {
    name: 'Mila Solaire',
    handle: '@milasolaire',
    diamonds: '38.5K',
    initials: 'MS',
    specialty: 'Contemporary Digital Art',
    views: '2.1M',
    engagementRate: '12.1%',
  },
];

export const INITIAL_MATCH_CANDIDATES: MatchCandidate[] = [
  {
    id: 'm1',
    name: 'Zuri Decks',
    handle: '@zuri_decks',
    initials: 'ZD',
    city: 'Johannesburg, ZA',
    country: 'South Africa',
    gender: 'Women',
    language: 'English / Zulu',
    bio: 'Amapiano DJ & live set producer. Always open to collaborating with vocalists and visual artists.',
    interests: ['Music', 'Entertainment', 'Creativity'],
    status: 'none',
  },
  {
    id: 'm2',
    name: 'Amina Hassan',
    handle: '@amina.ke',
    initials: 'AH',
    city: 'Nairobi, KE',
    country: 'Kenya',
    gender: 'Women',
    language: 'English / Swahili',
    bio: 'Tech founder & EdTech storyteller building digital skills communities in East Africa.',
    interests: ['Technology', 'Education', 'Business'],
    status: 'none',
  },
  {
    id: 'm3',
    name: 'Kofi Mensah',
    handle: '@kofi_builds',
    initials: 'KM',
    city: 'Accra, GH',
    country: 'Ghana',
    gender: 'Men',
    language: 'English / Twi',
    bio: 'Indie game creator and esports commentator hosting weekly community tournaments.',
    interests: ['Gaming', 'Technology', 'Sports'],
    status: 'none',
  },
  {
    id: 'm4',
    name: 'Mila Solaire',
    handle: '@milasolaire',
    initials: 'MS',
    city: 'Lagos, NG',
    country: 'Nigeria',
    gender: 'Women',
    language: 'English / Yoruba',
    bio: 'Contemporary digital portrait artist exploring Afrofuturist palettes and timelapses.',
    interests: ['Art', 'Creativity', 'Lifestyle'],
    status: 'accepted',
  },
];

export const INITIAL_COMMUNITIES: CommunityItem[] = [
  {
    id: 'comm-music',
    name: 'Afro-Sound & Amapiano Producers',
    category: 'Music',
    description: 'Share drum kits, rooftop live sets, stems, and collaborate with vocalists across Africa.',
    visibility: 'public',
    membersCount: 14820,
    joined: true,
    announcement: 'Weekly Beat Cypher goes live Friday at 8:00 PM EAT.',
    upcomingEvent: 'Maboneng × Nairobi Live Synth Showcase · Fri 20:00 EAT',
    posts: [
      { id: 'cp1', author: '@zuri_decks', text: 'Dropped the 114 BPM log-drum pack for community members!', time: '18m ago' },
      { id: 'cp2', author: '@tobiwaves', text: 'Who wants to hop on a collab hook tonight?', time: '1h ago' },
    ],
  },
  {
    id: 'comm-tech',
    name: 'African Builders & Tech Creators',
    category: 'Technology',
    description: 'Product engineering, AI tools, mobile apps, and creator-tech founders sharing real builds.',
    visibility: 'public',
    membersCount: 9340,
    joined: true,
    announcement: 'Demo Day submissions open for creators building fintech & social apps.',
    upcomingEvent: 'Nairobi Builders Roundtable · Sat 15:00 EAT',
    posts: [
      { id: 'cp3', author: '@briangathura', text: 'Shipping VYBE CONNECT 2026 platform tools for creators.', time: '35m ago' },
    ],
  },
  {
    id: 'comm-biz',
    name: 'Creator Economy & Digital Business',
    category: 'Business',
    description: 'Monetisation strategies, brand deals, Paystack payouts, and audience growth playbooks.',
    visibility: 'public',
    membersCount: 6210,
    joined: false,
    announcement: 'Read the 60/40 Creator Monetisation breakdown in our pinned guide.',
    posts: [
      { id: 'cp4', author: '@amina.ke', text: 'How consistent 45-second educational clips grew my audience 3x.', time: '3h ago' },
    ],
  },
  {
    id: 'comm-art',
    name: 'Visual Arts & Motion Studio',
    category: 'Art',
    description: 'Speedpaints, 3D motion, photography, and contemporary African illustration.',
    visibility: 'public',
    membersCount: 5180,
    joined: false,
    announcement: 'Submit your portrait series for next week’s Discover Spotlight.',
    posts: [
      { id: 'cp5', author: '@milasolaire', text: 'Sharing my brush settings for warm tungsten studio glow.', time: '5h ago' },
    ],
  },
];

export const INITIAL_NOTIFICATIONS: InboxNotification[] = [
  { id: 1, category: 'gift', text: '@zuri_decks sent you a Crown gift (100 VC)', time: '4m ago', unread: true },
  { id: 2, category: 'social', text: '@tobiwaves started following you', time: '19m ago', unread: true },
  { id: 3, category: 'social', text: '@amina.ke liked your Vybe "Nairobi Rooftop Sessions..."', time: '1h ago', unread: false },
  { id: 4, category: 'system', text: 'Your account meets 18+ creator eligibility requirements', time: '3h ago', unread: false },
];

export const INITIAL_MESSAGES: DirectMessageThread[] = [
  {
    id: 'dm-zuri',
    handle: '@zuri_decks',
    name: 'Zuri Decks',
    initials: 'ZD',
    avatarUrl: CREATOR_MEDIA.zuriRooftop,
    isOnline: true,
    needsWave: true,
    preview: 'Say hi to Zuri Decks 👋',
    time: '12m',
    unread: true,
    messages: [
      { id: 'm1', sender: '@zuri_decks', text: 'Hey! Loved your energy on the feed.', time: '14m', isMe: false, messageType: 'text' },
      { id: 'm2', sender: '@zuri_decks', text: 'Yo! Let’s collab on the #Amapiano rooftop live stream 🔥', time: '12m', isMe: false, messageType: 'text' },
    ],
  },
  {
    id: 'dm-kairo',
    handle: '@dj_kairo_nbo',
    name: 'DJ Kairo',
    initials: 'DK',
    avatarUrl: CREATOR_MEDIA.nairobiSkyline,
    isOnline: false,
    preview: 'Seen',
    time: '1h',
    unread: false,
    messages: [
      { id: 'm3', sender: '@dj_kairo_nbo', text: 'Thanks for tuning into the Nairobi live set 🙌', time: '1h', isMe: false, messageType: 'text' },
    ],
  },
  {
    id: 'dm-tobi',
    handle: '@tobiwaves',
    name: 'Tobi Waves',
    initials: 'TW',
    avatarUrl: CREATOR_MEDIA.tobiStudio,
    isOnline: true,
    preview: 'Reacted ❤️ to your message',
    time: '11 Nov',
    unread: false,
    messages: [
      { id: 'm4', sender: '@tobiwaves', text: 'Mastered the Afro-synth bounce—ready for tonight!', time: '11 Nov', isMe: false, messageType: 'text' },
    ],
  },
  {
    id: 'dm-mila',
    handle: '@milasolaire',
    name: 'Mila Solaire',
    initials: 'MS',
    avatarUrl: CREATOR_MEDIA.milaArtStudio,
    needsWave: true,
    preview: 'Say hi to @milasolaire',
    time: '2d',
    unread: false,
    messages: [],
  },
  {
    id: 'grp-builders',
    handle: 'Nairobi Creators Group',
    name: 'Nairobi Creators Group',
    initials: 'NC',
    isGroup: true,
    preview: 'Tobi: Uploaded the new synth stems for Friday!',
    time: '4h',
    unread: false,
    messages: [
      { id: 'm5', sender: '@tobiwaves', text: 'Uploaded the new synth stems for Friday!', time: '4h', isMe: false, messageType: 'file' },
    ],
  },
  {
    id: 'req-amina',
    handle: '@amina.ke',
    name: 'Amina Hassan',
    initials: 'AH',
    isRequest: true,
    needsWave: true,
    preview: 'Would love to invite you to Nairobi Builders Demo Day!',
    time: '3h',
    unread: true,
    messages: [
      { id: 'm6', sender: '@amina.ke', text: 'Would love to invite you to Nairobi Builders Demo Day!', time: '3h', isMe: false, messageType: 'text' },
    ],
  },
];

export const SAMPLE_LIVE_MESSAGES: Omit<LiveChatMessage, 'id'>[] = [
  { user: '@zuri_decks', text: 'Joburg × Nairobi in the building!! 🔥' },
  { user: '@kairo_fan', text: 'Play that Afro-Tech remix next!' },
  { user: '@amina.ke', text: 'Vibes are immaculate tonight ✨' },
  { user: '@dev_sam', text: 'Just dropped a follow 🙌' },
  { user: '@tasha_v', text: 'Dropping Diamonds for the set 💎' },
];

export const HELP_FAQS = [
  {
    q: 'How do Vybe Coins (VC) work?',
    a: 'Vybe Coins (VC) are digital platform credits valued at 130 VC = $1.00 USD (~$0.0077 per VC). Official Coin Packages range from Starter (50 VC / $0.38 USD) up to Elite (20,000 VC + 5,000 Bonus / $153.85 USD) and are credited strictly after backend PayPal or Paystack USD verification.',
  },
  {
    q: 'How do creators generate income on Vybe Connect?',
    a: 'Like TikTok, eligible 18+ creators earn USD across five channels: Virtual Gifts (70% creator / 30% platform split), Creator Rewards Program ($0.65 USD per 1,000 qualified views), Fan Club Subscriptions (70/30 split), Creator Shop Affiliate Commissions (80/20 split), and Brand Marketplace campaigns.',
  },
  {
    q: 'Why does Vybe Connect require users to be 18+?',
    a: 'Per Section 2 of our Terms and Conditions (effective 19 November 2026), Vybe Connect is intended for users aged 18 and above to safeguard USD digital payments, creator monetisation, live broadcasting, and open community interactions.',
  },
  {
    q: 'Can I make Audio and Video calls in Chat?',
    a: 'Yes! Open any conversation in Inbox and tap the cellphone icon in the top-right chat header to choose between an Audio Call or Video Call.',
  },
  {
    q: 'Which email should I contact for payment vs general support?',
    a: 'For coin purchase problems, Paystack or PayPal payments, failed transactions, missing coins, wallet balance issues, refunds, duplicate charges, or creator payouts, email vybepaymentshq@gmail.com. For account, login, profile, user reporting, harassment, content complaints, technical issues, or general support, email Vybeconnect01@gmail.com.',
  },
];
