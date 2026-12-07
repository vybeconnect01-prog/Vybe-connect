import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { SQLInputValue, SQLOutputValue } from 'node:sqlite';
import {
  COIN_PACKAGES,
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_GIFT_CATEGORY_CONFIGS,
  INITIAL_GIFT_CATALOGUE as GIFT_CATALOGUE,
  calculateGiftCommission,
  calculateWithdrawalFeeKes,
  roundCurrency2,
  roundCurrency4,
} from '../src/data/giftCatalogue';
import { DEFAULT_PREMIUM_PLAN_CONFIG } from '../src/data/premiumConfig';
import {
  AdminPremiumOverview,
  BrandCampaign,
  CoinPackage,
  CreatorAnalyticsPayload,
  CreatorEarningsDashboardData,
  CreatorEarningsLedgerEntry,
  CreatorGiftDashboardData,
  CreatorKycProfile,
  CreatorShopItem,
  DiscoverBoostHistoryEntry,
  DiscoverBoostStatus,
  EarningsByGiftBreakdown,
  EarningsSummary,
  EconomyConfig,
  FriendRelationStatus,
  FriendRequestRecord,
  FriendsOverviewPayload,
  FriendUserSummary,
  GiftCategoryConfig,
  GiftFundingSource,
  GiftLeaderboardEntry,
  GiftPeriodStats,
  GiftTier,
  MonetizationOverview,
  MusicCreatorDashboardSummary,
  PremiumBenefitsConfig,
  PremiumEntitlements,
  PremiumPlanConfig,
  PremiumProfileEffectId,
  PremiumProfileThemeId,
  PremiumUserPreferences,
  PromotedPostRecord,
  ReceivedGiftRecord,
  ServerPaymentTransactionRecord,
  ServerWalletTransactionRecord,
  SoundModerationStatus,
  StoredPlatformSound,
  SubscriptionNotification,
  SubscriptionPlanId,
  SubscriptionStatus,
  SubscriptionTransactionRecord,
  SyncedContactMatch,
  UserSubscriptionState,
  WithdrawalAuditLog,
  WithdrawalChannel,
  WithdrawalChannelDetails,
  WithdrawalRecord,
  WithdrawalStatus,
  normalizeWithdrawalStatus,
} from '../src/types/vybe';
import { getSqlDb, resetSqlDbForTest, runInSqlTransaction } from './sqlDb';

export interface WebhookLogEntry {
  id: string;
  event: string;
  reference: string;
  status: string;
  amountKes: number;
  receivedAt: string;
}

export interface ServerModerationReport {
  id: string;
  reporterUid: string;
  reporterHandle: string;
  targetType: 'video' | 'user' | 'comment' | 'stream' | 'community' | 'sound';
  targetId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  source: 'user' | 'auto_filter';
  createdAt: string;
}

export interface ServerPayoutReceipt {
  id: string;
  uid: string;
  reference: string;
  amountKes: number;
  feeKes: number;
  netAmountKes: number;
  channel: WithdrawalChannel;
  destination: string;
  status: WithdrawalStatus;
  providerMode: 'paystack_transfer' | 'paypal_payout' | 'manual_settlement';
  providerReference?: string;
  providerStatus?: string;
  clientRequestId?: string;
  channelDetails?: WithdrawalChannelDetails;
  fraudFlags?: string[];
  kycSnapshot?: {
    legalName: string;
    idLast4: string;
    kycStatus: string;
  };
  reviewedByUid?: string;
  reviewedByHandle?: string;
  reviewedAt?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface LiveGameHistoryEntry {
  id: string;
  roomId: string;
  gameType: 'tap' | 'trivia' | 'rps' | 'guess' | 'pk' | 'wheel';
  gameTitle: string;
  hostHandle: string;
  winnerHandle: string;
  winnerScore: number;
  playersCount: number;
  totalPoints: number;
  endedAt: string;
}

export interface ServerUserAccount {
  uid: string;
  handle: string;
  displayName: string;
  email: string;
  role: 'user' | 'creator' | 'admin';
  accountStatus: 'active' | 'suspended';
  ageVerified: boolean;
  followersCount: number;
  followingCount: number;
  avatarUrl?: string;
  coverUrl?: string;
  bio?: string;
  location?: string;
  websiteUrl?: string;
  socialLink?: string;
  interests?: string[];
  verified?: boolean;
  kycStatus?: 'unverified' | 'pending' | 'verified' | 'rejected';
  kycLegalName?: string;
  kycIdLast4?: string;
  kycPhone?: string;
  kycCountry?: string;
  kycSubmittedAt?: string;
  kycVerifiedAt?: string;
  kycRejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerWalletAccount {
  uid: string;
  handle: string;
  purchasedCoins: number;
  bonusCoins: number;
  giftSpendingVc: number;
  bonusSpendingVc: number;
  totalEarningsKes: number;
  pendingEarningsKes: number;
  availableEarningsKes: number;
  withdrawnKes: number;
  dailySpentVc: number;
  dailyResetKey: string;
  monthlySpentVc: number;
  monthlyResetKey: string;
  updatedAt: string;
}

export interface ServerGiftTransaction {
  id: string;
  clientRequestId: string;
  senderUid: string;
  senderHandle: string;
  recipientUid: string;
  recipientHandle: string;
  giftId: string;
  giftName: string;
  category: string;
  emoji: string;
  rarity: GiftTier['rarity'];
  quantity: number;
  fundingSource: GiftFundingSource;
  unitCostVc: number;
  costVc: number;
  grossKes: number;
  usdValue: number;
  creatorShareKes: number;
  platformShareKes: number;
  contextType: 'video' | 'live' | 'profile';
  contextId: string;
  status: 'completed' | 'reversed';
  createdAt: string;
}

export interface ServerPaymentCreditRecord {
  reference: string;
  uid: string;
  provider: 'paystack' | 'paypal';
  kind: 'coin_package' | 'subscription';
  packageId?: string;
  purchasedVc: number;
  bonusVc: number;
  amountKes: number;
  usdAmount: number;
  status: 'verified' | 'refunded' | 'chargeback';
  createdAt: string;
  reversedAt?: string;
}

export interface ServerSuspiciousActivity {
  id: string;
  uid: string;
  handle: string;
  type:
    | 'burst_gifting'
    | 'self_gift_attempt'
    | 'duplicate_payment_attempt'
    | 'overspend_attempt'
    | 'refund_reversal'
    | 'withdrawal_fraud_review'
    | 'duplicate_withdrawal_attempt';
  severity: 'low' | 'medium' | 'high';
  detail: string;
  createdAt: string;
}

export interface ServerSocialPostRecord {
  id: string;
  authorUid: string;
  authorHandle: string;
  authorName: string;
  authorAvatarUrl?: string;
  caption: string;
  sound?: string;
  soundId?: string;
  soundStartSec?: number;
  soundEndSec?: number;
  videoVolume?: number;
  musicVolume?: number;
  visualTag?: string;
  themeIndex?: number;
  mediaUrl?: string;
  posterUrl?: string;
  mediaType?: 'image' | 'video';
  isPrivate?: boolean;
  category: string;
  hashtags: string[];
  likes: number;
  views: number;
  reposts?: number;
  comments: Array<{ id: string; userHandle: string; text: string; createdAt: string }>;
  createdAt: string;
}

export type DirectMessageType = 'text' | 'voice' | 'image' | 'video' | 'file';

export interface ServerDirectMessageRecord {
  id: string;
  threadId: string;
  senderUid: string;
  senderHandle: string;
  recipientHandle: string;
  text: string;
  messageType: DirectMessageType;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  clientRequestId?: string;
  createdAt: string;
}

export interface ServerFollowRecord {
  followerUid: string;
  targetHandle: string;
  createdAt: string;
}

export interface ServerBiometricSecurityProfile {
  uid: string;
  enabled: boolean;
  protectLogin: boolean;
  protectDeposit: boolean;
  protectWithdrawal: boolean;
  credentialId?: string;
  credentialLabel?: string;
  rpId?: string;
  pinHash?: string;
  updatedAt: string;
}

export interface ServerBiometricPublicStatus {
  enabled: boolean;
  hasPasskey: boolean;
  hasPin: boolean;
  credentialId?: string;
  credentialLabel?: string;
  protectLogin: boolean;
  protectDeposit: boolean;
  protectWithdrawal: boolean;
  updatedAt?: string;
}

export interface ServerStateSnapshot {
  verifiedPaystackRefs: string[];
  webhookLogs: WebhookLogEntry[];
  moderationReports: ServerModerationReport[];
  payoutReceipts: ServerPayoutReceipt[];
  liveGameHistory: LiveGameHistoryEntry[];
  userAccounts: Record<string, ServerUserAccount>;
  wallets: Record<string, ServerWalletAccount>;
  giftTransactions: ServerGiftTransaction[];
  paymentCredits: Record<string, ServerPaymentCreditRecord>;
  coinPackages: CoinPackage[];
  economyConfig: EconomyConfig;
  giftOverrides: Record<string, GiftTier>;
  suspiciousActivities: ServerSuspiciousActivity[];
  socialPosts: ServerSocialPostRecord[];
  directMessages: ServerDirectMessageRecord[];
  follows: ServerFollowRecord[];
  biometricProfiles: Record<string, ServerBiometricSecurityProfile>;
  platformCommissionTotalKes: number;
}

type SqlRow = Record<string, SQLOutputValue>;

const DATA_DIR = path.resolve(process.cwd(), '.vybe-data');
const LEGACY_JSON_FILE = path.resolve(DATA_DIR, 'server-state.json');

function getUtcDayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function getUtcMonthKey(d = new Date()): string {
  return d.toISOString().slice(0, 7);
}

function asStr(val: SQLOutputValue | undefined, fallback = ''): string {
  return typeof val === 'string' ? val : val == null ? fallback : String(val);
}

function asOptStr(val: SQLOutputValue | undefined): string | undefined {
  return typeof val === 'string' && val.length > 0 ? val : undefined;
}

function asNum(val: SQLOutputValue | undefined, fallback = 0): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  if (typeof val === 'bigint') return Number(val);
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function asBool(val: SQLOutputValue | undefined): boolean {
  return asNum(val, 0) !== 0;
}

function normalizeHandle(handle: string): string {
  const trimmed = String(handle || '').trim().toLowerCase();
  if (!trimmed) return '@member';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

function getPlatformSetting<T>(key: string, fallback: T): T {
  const db = getSqlDb();
  const row = db
    .prepare('SELECT value_json FROM platform_settings WHERE key = ?')
    .get(key) as SqlRow | undefined;
  if (!row || typeof row.value_json !== 'string') return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

function setPlatformSetting(key: string, value: unknown): void {
  const db = getSqlDb();
  db.prepare(
    `INSERT INTO platform_settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), new Date().toISOString());
}

function insertCoinPackagesSql(packages: CoinPackage[]): void {
  const db = getSqlDb();
  db.prepare('DELETE FROM coin_packages').run();
  const stmt = db.prepare(
    `INSERT INTO coin_packages (
      id, sort_order, package_no, name, kes, vc, bonus_vc, total_vc, usd, label, popular
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  packages.forEach((p, idx) => {
    const kes = Math.max(1, Math.round(p.kes));
    const vc = Math.max(1, Math.round(p.vc));
    const bonusVc = Math.max(0, Math.round(p.bonusVc ?? 0));
    const totalVc = Math.max(1, vc + bonusVc);
    stmt.run(
      p.id,
      idx,
      p.no || idx + 1,
      p.name,
      kes,
      vc,
      bonusVc,
      totalVc,
      Number(p.usd ?? 0),
      p.label || '',
      p.popular ? 1 : 0
    );
  });
}

function rowToUserAccount(row: SqlRow): ServerUserAccount {
  const kycRaw = asStr(row.kyc_status, 'unverified');
  const kycStatus: CreatorKycProfile['kycStatus'] =
    kycRaw === 'pending' || kycRaw === 'verified' || kycRaw === 'rejected' ? kycRaw : 'unverified';
  let interests: string[] = [];
  try {
    const parsed = JSON.parse(asStr(row.interests_json, '[]'));
    if (Array.isArray(parsed)) {
      interests = parsed.map((i) => String(i).trim()).filter(Boolean).slice(0, 10);
    }
  } catch {
    interests = [];
  }
  return {
    uid: asStr(row.uid),
    handle: asStr(row.handle),
    displayName: asStr(row.display_name),
    email: asStr(row.email),
    role: (asStr(row.role, 'user') as ServerUserAccount['role']) || 'user',
    accountStatus: (asStr(row.account_status, 'active') as ServerUserAccount['accountStatus']) || 'active',
    ageVerified: asBool(row.age_verified),
    followersCount: asNum(row.followers_count),
    followingCount: asNum(row.following_count),
    avatarUrl: asOptStr(row.avatar_url),
    coverUrl: asOptStr(row.cover_url),
    bio: asOptStr(row.bio),
    location: asOptStr(row.location),
    websiteUrl: asOptStr(row.website_url),
    socialLink: asOptStr(row.social_link),
    interests,
    verified: asBool(row.verified),
    kycStatus,
    kycLegalName: asStr(row.kyc_legal_name, ''),
    kycIdLast4: asStr(row.kyc_id_last4, ''),
    kycPhone: asStr(row.kyc_phone, ''),
    kycCountry: asStr(row.kyc_country, 'Kenya'),
    kycSubmittedAt: asOptStr(row.kyc_submitted_at),
    kycVerifiedAt: asOptStr(row.kyc_verified_at),
    kycRejectionReason: asOptStr(row.kyc_rejection_reason),
    createdAt: asStr(row.created_at),
    updatedAt: asStr(row.updated_at),
  };
}

function rowToWallet(row: SqlRow): ServerWalletAccount {
  return {
    uid: asStr(row.uid),
    handle: asStr(row.handle),
    purchasedCoins: asNum(row.purchased_coins),
    bonusCoins: asNum(row.bonus_coins),
    giftSpendingVc: asNum(row.gift_spending_vc),
    bonusSpendingVc: asNum(row.bonus_spending_vc),
    totalEarningsKes: asNum(row.total_earnings_kes),
    pendingEarningsKes: asNum(row.pending_earnings_kes),
    availableEarningsKes: asNum(row.available_earnings_kes),
    withdrawnKes: asNum(row.withdrawn_kes),
    dailySpentVc: asNum(row.daily_spent_vc),
    dailyResetKey: asStr(row.daily_reset_key),
    monthlySpentVc: asNum(row.monthly_spent_vc),
    monthlyResetKey: asStr(row.monthly_reset_key),
    updatedAt: asStr(row.updated_at),
  };
}

function rowToGiftTx(row: SqlRow): ServerGiftTransaction {
  return {
    id: asStr(row.id),
    clientRequestId: asStr(row.client_request_id),
    senderUid: asStr(row.sender_uid),
    senderHandle: asStr(row.sender_handle),
    recipientUid: asStr(row.recipient_uid),
    recipientHandle: asStr(row.recipient_handle),
    giftId: asStr(row.gift_id),
    giftName: asStr(row.gift_name),
    category: asStr(row.category),
    emoji: asStr(row.emoji),
    rarity: asStr(row.rarity, 'Common') as GiftTier['rarity'],
    quantity: asNum(row.quantity, 1),
    fundingSource: asStr(row.funding_source, 'purchased') as GiftFundingSource,
    unitCostVc: asNum(row.unit_cost_vc),
    costVc: asNum(row.cost_vc),
    grossKes: asNum(row.gross_kes),
    usdValue: asNum(row.usd_value),
    creatorShareKes: asNum(row.creator_share_kes),
    platformShareKes: asNum(row.platform_share_kes),
    contextType: asStr(row.context_type, 'video') as ServerGiftTransaction['contextType'],
    contextId: asStr(row.context_id),
    status: asStr(row.status, 'completed') as ServerGiftTransaction['status'],
    createdAt: asStr(row.created_at),
  };
}

function rowToPaymentCredit(row: SqlRow): ServerPaymentCreditRecord {
  return {
    reference: asStr(row.reference),
    uid: asStr(row.uid),
    provider: asStr(row.provider, 'paystack') as ServerPaymentCreditRecord['provider'],
    kind: asStr(row.kind, 'coin_package') as ServerPaymentCreditRecord['kind'],
    packageId: asOptStr(row.package_id),
    purchasedVc: asNum(row.purchased_vc),
    bonusVc: asNum(row.bonus_vc),
    amountKes: asNum(row.amount_kes),
    usdAmount: asNum(row.usd_amount),
    status: asStr(row.status, 'verified') as ServerPaymentCreditRecord['status'],
    createdAt: asStr(row.created_at),
    reversedAt: asOptStr(row.reversed_at),
  };
}

function rowToPaymentTx(row: SqlRow): ServerPaymentTransactionRecord {
  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    provider: asStr(row.provider, 'paystack') as ServerPaymentTransactionRecord['provider'],
    reference: asStr(row.reference),
    gatewayOrderId: asOptStr(row.gateway_order_id),
    kind: asStr(row.kind, 'coin_package') as ServerPaymentTransactionRecord['kind'],
    packageId: asOptStr(row.package_id),
    amount: asNum(row.amount, 0),
    currency: asStr(row.currency, 'KES'),
    baseCoins: asNum(row.base_coins, 0),
    bonusCoins: asNum(row.bonus_coins, 0),
    coinsPurchased: asNum(row.coins_purchased, 0),
    amountKes: asNum(row.amount_kes, 0),
    usdAmount: asNum(row.usd_amount, 0),
    paymentStatus: asStr(
      row.payment_status,
      'pending'
    ) as ServerPaymentTransactionRecord['paymentStatus'],
    verificationStatus: asStr(
      row.verification_status,
      'unverified'
    ) as ServerPaymentTransactionRecord['verificationStatus'],
    processed: asBool(row.processed),
    failureReason: asOptStr(row.failure_reason),
    createdAt: asStr(row.created_at),
    updatedAt: asStr(row.updated_at),
  };
}

function rowToWalletTx(row: SqlRow): ServerWalletTransactionRecord {
  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    transactionType: asStr(
      row.transaction_type,
      'coin_purchase'
    ) as ServerWalletTransactionRecord['transactionType'],
    amount: asNum(row.amount, 0),
    currency: asStr(row.currency, 'KES'),
    coinAmount: asNum(row.coin_amount, 0),
    bonusCoinAmount: asNum(row.bonus_coin_amount, 0),
    reference: asStr(row.reference),
    provider: asStr(row.provider, 'paystack'),
    status: asStr(row.status, 'successful') as ServerWalletTransactionRecord['status'],
    description: asStr(row.description),
    createdAt: asStr(row.created_at),
  };
}

function parseJsonSafely<T>(raw: SQLOutputValue | undefined, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToPayoutReceipt(row: SqlRow): ServerPayoutReceipt {
  const amountKes = roundCurrency2(asNum(row.amount_kes));
  const feeKes = roundCurrency2(asNum(row.fee_kes, 0));
  const rawNet = asNum(row.net_amount_kes, 0);
  const netAmountKes = rawNet > 0 ? roundCurrency2(rawNet) : roundCurrency2(Math.max(0, amountKes - feeKes));
  const rawMode = asStr(row.provider_mode, 'manual_settlement');
  const providerMode: ServerPayoutReceipt['providerMode'] =
    rawMode === 'paystack_transfer' || rawMode === 'paypal_payout' ? rawMode : 'manual_settlement';

  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    reference: asStr(row.reference),
    amountKes,
    feeKes,
    netAmountKes,
    channel: (asStr(row.channel, 'mpesa') as WithdrawalChannel) || 'mpesa',
    destination: asStr(row.destination),
    status: normalizeWithdrawalStatus(asStr(row.status, 'pending')),
    providerMode,
    providerReference: asOptStr(row.provider_reference),
    providerStatus: asOptStr(row.provider_status),
    clientRequestId: asOptStr(row.client_request_id),
    channelDetails: parseJsonSafely<WithdrawalChannelDetails | undefined>(row.channel_details_json, undefined),
    fraudFlags: parseJsonSafely<string[] | undefined>(row.fraud_flags_json, undefined),
    kycSnapshot: parseJsonSafely<ServerPayoutReceipt['kycSnapshot']>(row.kyc_snapshot_json, undefined),
    reviewedByUid: asOptStr(row.reviewed_by_uid),
    reviewedByHandle: asOptStr(row.reviewed_by_handle),
    reviewedAt: asOptStr(row.reviewed_at),
    failureReason: asOptStr(row.failure_reason),
    createdAt: asStr(row.created_at),
    updatedAt: asOptStr(row.updated_at),
  };
}

function rowToWebhookLog(row: SqlRow): WebhookLogEntry {
  return {
    id: asStr(row.id),
    event: asStr(row.event),
    reference: asStr(row.reference),
    status: asStr(row.status),
    amountKes: asNum(row.amount_kes),
    receivedAt: asStr(row.received_at),
  };
}

function rowToModerationReport(row: SqlRow): ServerModerationReport {
  return {
    id: asStr(row.id),
    reporterUid: asStr(row.reporter_uid),
    reporterHandle: asStr(row.reporter_handle),
    targetType: asStr(row.target_type, 'video') as ServerModerationReport['targetType'],
    targetId: asStr(row.target_id),
    reason: asStr(row.reason),
    status: asStr(row.status, 'open') as ServerModerationReport['status'],
    source: asStr(row.source, 'user') as ServerModerationReport['source'],
    createdAt: asStr(row.created_at),
  };
}

function rowToLiveGameHistory(row: SqlRow): LiveGameHistoryEntry {
  return {
    id: asStr(row.id),
    roomId: asStr(row.room_id),
    gameType: asStr(row.game_type, 'tap') as LiveGameHistoryEntry['gameType'],
    gameTitle: asStr(row.game_title),
    hostHandle: asStr(row.host_handle),
    winnerHandle: asStr(row.winner_handle),
    winnerScore: asNum(row.winner_score),
    playersCount: asNum(row.players_count),
    totalPoints: asNum(row.total_points),
    endedAt: asStr(row.ended_at),
  };
}

function rowToSuspiciousActivity(row: SqlRow): ServerSuspiciousActivity {
  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    handle: asStr(row.handle),
    type: asStr(row.type, 'overspend_attempt') as ServerSuspiciousActivity['type'],
    severity: asStr(row.severity, 'low') as ServerSuspiciousActivity['severity'],
    detail: asStr(row.detail),
    createdAt: asStr(row.created_at),
  };
}

function sanitizeChatMediaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim().slice(0, 1000);
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return undefined;
}

function normalizeDirectMessageType(raw: unknown): DirectMessageType {
  if (raw === 'voice' || raw === 'image' || raw === 'video' || raw === 'file') {
    return raw;
  }
  return 'text';
}

function rowToDirectMessage(row: SqlRow): ServerDirectMessageRecord {
  const rawFileSize = row.file_size;
  const rawDuration = row.duration_sec;
  return {
    id: asStr(row.id),
    threadId: asStr(row.thread_id),
    senderUid: asStr(row.sender_uid),
    senderHandle: asStr(row.sender_handle),
    recipientHandle: asStr(row.recipient_handle),
    text: asStr(row.text),
    messageType: normalizeDirectMessageType(row.message_type),
    mediaUrl: asOptStr(row.media_url),
    mimeType: asOptStr(row.mime_type),
    fileName: asOptStr(row.file_name),
    fileSize:
      typeof rawFileSize === 'number' && Number.isFinite(rawFileSize)
        ? Math.max(0, Math.round(rawFileSize))
        : undefined,
    durationSec:
      typeof rawDuration === 'number' && Number.isFinite(rawDuration)
        ? Math.max(0, Math.round(rawDuration * 100) / 100)
        : undefined,
    clientRequestId: asOptStr(row.client_request_id),
    createdAt: asStr(row.created_at),
  };
}

function rowToBiometricProfile(row: SqlRow): ServerBiometricSecurityProfile {
  return {
    uid: asStr(row.uid),
    enabled: asBool(row.enabled),
    protectLogin: asBool(row.protect_login),
    protectDeposit: asBool(row.protect_deposit),
    protectWithdrawal: asBool(row.protect_withdrawal),
    credentialId: asOptStr(row.credential_id),
    credentialLabel: asOptStr(row.credential_label),
    rpId: asOptStr(row.rp_id),
    pinHash: asOptStr(row.pin_hash),
    updatedAt: asStr(row.updated_at),
  };
}

function rowToSocialPost(
  row: SqlRow,
  comments: Array<{ id: string; userHandle: string; text: string; createdAt: string }>
): ServerSocialPostRecord {
  let hashtags: string[] = [];
  try {
    const parsed = JSON.parse(asStr(row.hashtags_json, '[]'));
    if (Array.isArray(parsed)) hashtags = parsed.map((h) => String(h));
  } catch {
    hashtags = [];
  }
  const mediaTypeRaw = asOptStr(row.media_type);
  const mediaType =
    mediaTypeRaw === 'image' || mediaTypeRaw === 'video' ? mediaTypeRaw : undefined;

  const directAvatar = asOptStr(row.author_avatar_url);
  const joinedAvatar = asOptStr(row.account_avatar_url);
  return {
    id: asStr(row.id),
    authorUid: asStr(row.author_uid),
    authorHandle: asStr(row.author_handle),
    authorName: asStr(row.author_name),
    authorAvatarUrl: directAvatar || joinedAvatar,
    caption: asStr(row.caption),
    sound: asOptStr(row.sound),
    soundId: asOptStr(row.sound_id),
    soundStartSec: row.sound_start_sec !== null && row.sound_start_sec !== undefined ? asNum(row.sound_start_sec, 0) : undefined,
    soundEndSec: row.sound_end_sec !== null && row.sound_end_sec !== undefined ? asNum(row.sound_end_sec, 0) : undefined,
    videoVolume: row.video_volume !== null && row.video_volume !== undefined ? asNum(row.video_volume, 1) : undefined,
    musicVolume: row.music_volume !== null && row.music_volume !== undefined ? asNum(row.music_volume, 0.8) : undefined,
    visualTag: asOptStr(row.visual_tag),
    themeIndex: asNum(row.theme_index, 0),
    mediaUrl: asOptStr(row.media_url),
    posterUrl: asOptStr(row.poster_url),
    mediaType,
    isPrivate: asBool(row.is_private),
    category: asStr(row.category),
    hashtags,
    likes: asNum(row.likes, 0),
    views: asNum(row.views, 0),
    reposts: asNum(row.reposts, 0),
    comments,
    createdAt: asStr(row.created_at),
  };
}

function migrateLegacyJsonIfNeeded(): void {
  const db = getSqlDb();
  const migratedRow = db
    .prepare('SELECT value_json FROM platform_settings WHERE key = ?')
    .get('migrated_from_json_v1') as SqlRow | undefined;
  if (migratedRow) return;

  if (!fs.existsSync(LEGACY_JSON_FILE)) {
    setPlatformSetting('migrated_from_json_v1', { migratedAt: new Date().toISOString(), source: 'fresh' });
    return;
  }

  let parsed: Partial<ServerStateSnapshot> = {};
  try {
    const raw = fs.readFileSync(LEGACY_JSON_FILE, 'utf8');
    parsed = JSON.parse(raw) as Partial<ServerStateSnapshot>;
  } catch (err) {
    console.error('Failed to read legacy server-state.json for SQL migration:', err);
    setPlatformSetting('migrated_from_json_v1', { migratedAt: new Date().toISOString(), source: 'parse_error' });
    return;
  }

  runInSqlTransaction(() => {
    const now = new Date().toISOString();

    if (Array.isArray(parsed.verifiedPaystackRefs)) {
      const stmt = db.prepare(
        'INSERT OR IGNORE INTO verified_paystack_refs (ref, created_at) VALUES (?, ?)'
      );
      for (const ref of parsed.verifiedPaystackRefs) {
        if (typeof ref === 'string' && ref.trim()) stmt.run(ref.trim(), now);
      }
    }

    if (Array.isArray(parsed.webhookLogs)) {
      const stmt = db.prepare(
        'INSERT OR IGNORE INTO webhook_logs (id, event, reference, status, amount_kes, received_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const entry of parsed.webhookLogs) {
        stmt.run(
          entry.id,
          entry.event || '',
          entry.reference || '',
          entry.status || '',
          Number(entry.amountKes ?? 0),
          entry.receivedAt || now
        );
      }
    }

    if (Array.isArray(parsed.moderationReports)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO moderation_reports (
          id, reporter_uid, reporter_handle, target_type, target_id, reason, status, source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const r of parsed.moderationReports) {
        stmt.run(
          r.id,
          r.reporterUid || '',
          r.reporterHandle || '@member',
          r.targetType || 'video',
          r.targetId || '',
          r.reason || '',
          r.status || 'open',
          r.source || 'user',
          r.createdAt || now
        );
      }
    }

    if (Array.isArray(parsed.payoutReceipts)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO payout_receipts (
          id, uid, reference, amount_kes, channel, destination, status, provider_mode, provider_reference, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of parsed.payoutReceipts) {
        stmt.run(
          p.id,
          p.uid,
          p.reference,
          Number(p.amountKes ?? 0),
          p.channel || 'mpesa',
          p.destination || '',
          p.status || 'pending',
          p.providerMode || 'manual_settlement',
          p.providerReference ?? null,
          p.createdAt || now
        );
      }
    }

    if (Array.isArray(parsed.liveGameHistory)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO live_game_history (
          id, room_id, game_type, game_title, host_handle, winner_handle, winner_score, players_count, total_points, ended_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const h of parsed.liveGameHistory) {
        stmt.run(
          h.id,
          h.roomId || '',
          h.gameType || 'tap',
          h.gameTitle || '',
          h.hostHandle || '',
          h.winnerHandle || '',
          Number(h.winnerScore ?? 0),
          Number(h.playersCount ?? 0),
          Number(h.totalPoints ?? 0),
          h.endedAt || now
        );
      }
    }

    if (parsed.userAccounts && typeof parsed.userAccounts === 'object') {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO user_accounts (
          uid, handle, display_name, email, role, account_status, age_verified, followers_count, following_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const u of Object.values(parsed.userAccounts)) {
        stmt.run(
          u.uid,
          u.handle,
          u.displayName || u.handle,
          u.email || '',
          u.role || 'user',
          u.accountStatus || 'active',
          u.ageVerified ? 1 : 0,
          Number(u.followersCount ?? 0),
          Number(u.followingCount ?? 0),
          u.createdAt || now,
          u.updatedAt || now
        );
      }
    }

    if (parsed.wallets && typeof parsed.wallets === 'object') {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO wallets (
          uid, handle, purchased_coins, bonus_coins, gift_spending_vc, bonus_spending_vc,
          total_earnings_kes, pending_earnings_kes, available_earnings_kes, withdrawn_kes,
          daily_spent_vc, daily_reset_key, monthly_spent_vc, monthly_reset_key, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const w of Object.values(parsed.wallets)) {
        stmt.run(
          w.uid,
          w.handle || '@member',
          Number(w.purchasedCoins ?? 0),
          Number(w.bonusCoins ?? 0),
          Number(w.giftSpendingVc ?? 0),
          Number(w.bonusSpendingVc ?? 0),
          Number(w.totalEarningsKes ?? 0),
          Number(w.pendingEarningsKes ?? 0),
          Number(w.availableEarningsKes ?? 0),
          Number(w.withdrawnKes ?? 0),
          Number(w.dailySpentVc ?? 0),
          w.dailyResetKey || getUtcDayKey(),
          Number(w.monthlySpentVc ?? 0),
          w.monthlyResetKey || getUtcMonthKey(),
          w.updatedAt || now
        );
      }
    }

    if (parsed.paymentCredits && typeof parsed.paymentCredits === 'object') {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO payment_credits (
          reference, uid, provider, kind, package_id, purchased_vc, bonus_vc, amount_kes, usd_amount, status, created_at, reversed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of Object.values(parsed.paymentCredits)) {
        stmt.run(
          c.reference,
          c.uid,
          c.provider || 'paystack',
          c.kind || 'coin_package',
          c.packageId ?? null,
          Number(c.purchasedVc ?? 0),
          Number(c.bonusVc ?? 0),
          Number(c.amountKes ?? 0),
          Number(c.usdAmount ?? 0),
          c.status || 'verified',
          c.createdAt || now,
          c.reversedAt ?? null
        );
      }
    }

    if (Array.isArray(parsed.giftTransactions)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO gift_transactions (
          id, client_request_id, sender_uid, sender_handle, recipient_uid, recipient_handle,
          gift_id, gift_name, category, emoji, rarity, quantity, funding_source, unit_cost_vc,
          cost_vc, gross_kes, usd_value, creator_share_kes, platform_share_kes,
          context_type, context_id, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const g of parsed.giftTransactions) {
        stmt.run(
          g.id,
          g.clientRequestId || g.id,
          g.senderUid,
          g.senderHandle,
          g.recipientUid,
          g.recipientHandle,
          g.giftId,
          g.giftName,
          g.category || '',
          g.emoji || '',
          g.rarity || 'Common',
          Number(g.quantity ?? 1),
          g.fundingSource || 'purchased',
          Number(g.unitCostVc ?? 0),
          Number(g.costVc ?? 0),
          Number(g.grossKes ?? 0),
          Number(g.usdValue ?? 0),
          Number(g.creatorShareKes ?? 0),
          Number(g.platformShareKes ?? 0),
          g.contextType || 'video',
          g.contextId || '',
          g.status || 'completed',
          g.createdAt || now
        );
      }
    }

    if (Array.isArray(parsed.suspiciousActivities)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO suspicious_activities (
          id, uid, handle, type, severity, detail, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of parsed.suspiciousActivities) {
        stmt.run(
          s.id,
          s.uid,
          s.handle || '',
          s.type,
          s.severity || 'low',
          s.detail || '',
          s.createdAt || now
        );
      }
    }

    if (Array.isArray(parsed.socialPosts)) {
      const postStmt = db.prepare(
        `INSERT OR IGNORE INTO social_posts (
          id, author_uid, author_handle, author_name, caption, sound, visual_tag, theme_index,
          media_url, poster_url, media_type, is_private, category, hashtags_json, likes, views, reposts, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const cmtStmt = db.prepare(
        `INSERT OR IGNORE INTO post_comments (id, post_id, user_handle, text, created_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const p of parsed.socialPosts) {
        postStmt.run(
          p.id,
          p.authorUid,
          p.authorHandle,
          p.authorName,
          p.caption || '',
          p.sound ?? null,
          p.visualTag ?? null,
          Number(p.themeIndex ?? 0),
          p.mediaUrl ?? null,
          p.posterUrl ?? null,
          p.mediaType ?? null,
          p.isPrivate ? 1 : 0,
          p.category || 'general',
          JSON.stringify(Array.isArray(p.hashtags) ? p.hashtags : []),
          Number(p.likes ?? 0),
          Number(p.views ?? 0),
          Number(p.reposts ?? 0),
          p.createdAt || now
        );
        if (Array.isArray(p.comments)) {
          for (const c of p.comments) {
            cmtStmt.run(c.id, p.id, c.userHandle || '@member', c.text || '', c.createdAt || now);
          }
        }
      }
    }

    if (Array.isArray(parsed.directMessages)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO direct_messages (
          id, thread_id, sender_uid, sender_handle, recipient_handle, text, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const m of parsed.directMessages) {
        stmt.run(
          m.id,
          m.threadId,
          m.senderUid,
          m.senderHandle,
          m.recipientHandle,
          m.text || '',
          m.createdAt || now
        );
      }
    }

    if (Array.isArray(parsed.follows)) {
      const stmt = db.prepare(
        'INSERT OR IGNORE INTO follows (follower_uid, target_handle, created_at) VALUES (?, ?, ?)'
      );
      for (const f of parsed.follows) {
        stmt.run(f.followerUid, f.targetHandle, f.createdAt || now);
      }
    }

    if (parsed.biometricProfiles && typeof parsed.biometricProfiles === 'object') {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO biometric_profiles (
          uid, enabled, protect_login, protect_deposit, protect_withdrawal,
          credential_id, credential_label, rp_id, pin_hash, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const b of Object.values(parsed.biometricProfiles)) {
        stmt.run(
          b.uid,
          b.enabled ? 1 : 0,
          b.protectLogin ? 1 : 0,
          b.protectDeposit ? 1 : 0,
          b.protectWithdrawal ? 1 : 0,
          b.credentialId ?? null,
          b.credentialLabel ?? null,
          b.rpId ?? null,
          b.pinHash ?? null,
          b.updatedAt || now
        );
      }
    }

    if (Array.isArray(parsed.coinPackages) && parsed.coinPackages.length > 0) {
      insertCoinPackagesSql(parsed.coinPackages);
    }

    if (parsed.giftOverrides && typeof parsed.giftOverrides === 'object') {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO gift_overrides (id, payload_json, updated_at) VALUES (?, ?, ?)`
      );
      for (const [id, gift] of Object.entries(parsed.giftOverrides)) {
        stmt.run(id, JSON.stringify(gift), now);
      }
    }

    if (parsed.economyConfig) {
      setPlatformSetting('economy_config', { ...DEFAULT_ECONOMY_CONFIG, ...parsed.economyConfig });
    }
    if (typeof parsed.platformCommissionTotalKes === 'number') {
      setPlatformSetting('platform_commission_total_kes', parsed.platformCommissionTotalKes);
    }

    setPlatformSetting('migrated_from_json_v1', {
      migratedAt: now,
      source: 'server-state.json',
    });
  });
}

function seedDefaultsIfMissing(): void {
  const db = getSqlDb();
  const pkgCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM coin_packages').get() as SqlRow | undefined;
  const blueprintMigrationRow = db
    .prepare('SELECT key FROM platform_settings WHERE key = ?')
    .get('migrated_blueprint_coin_packages_v1') as SqlRow | undefined;

  if (asNum(pkgCountRow?.cnt, 0) === 0 || !blueprintMigrationRow) {
    runInSqlTransaction(() => {
      insertCoinPackagesSql([...COIN_PACKAGES]);
      setPlatformSetting('migrated_blueprint_coin_packages_v1', {
        migratedAt: new Date().toISOString(),
        packageCount: COIN_PACKAGES.length,
      });
    });
  }

  const econRow = db
    .prepare('SELECT key FROM platform_settings WHERE key = ?')
    .get('economy_config') as SqlRow | undefined;
  if (!econRow) {
    setPlatformSetting('economy_config', { ...DEFAULT_ECONOMY_CONFIG });
  }

  const commRow = db
    .prepare('SELECT key FROM platform_settings WHERE key = ?')
    .get('platform_commission_total_kes') as SqlRow | undefined;
  if (!commRow) {
    setPlatformSetting('platform_commission_total_kes', 0);
  }

  const catCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM gift_categories')
    .get() as SqlRow | undefined;
  if (asNum(catCountRow?.cnt, 0) === 0) {
    const now = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO gift_categories (id, name, description, icon, sort_order, active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of DEFAULT_GIFT_CATEGORY_CONFIGS) {
      stmt.run(c.id, c.name, c.description, c.icon, c.sortOrder, c.active ? 1 : 0, now);
    }
  }
}

function initializeSqlStore(): void {
  getSqlDb();
  migrateLegacyJsonIfNeeded();
  seedDefaultsIfMissing();
}

initializeSqlStore();

function buildStateSnapshot(): ServerStateSnapshot {
  const db = getSqlDb();
  const verifiedPaystackRefs = (
    db.prepare('SELECT ref FROM verified_paystack_refs ORDER BY created_at ASC').all() as SqlRow[]
  ).map((r) => asStr(r.ref));

  const userAccounts: Record<string, ServerUserAccount> = {};
  for (const row of db.prepare('SELECT * FROM user_accounts').all() as SqlRow[]) {
    const acct = rowToUserAccount(row);
    userAccounts[acct.uid] = acct;
  }

  const wallets: Record<string, ServerWalletAccount> = {};
  for (const row of db.prepare('SELECT * FROM wallets').all() as SqlRow[]) {
    const w = rowToWallet(row);
    wallets[w.uid] = w;
  }

  const paymentCredits: Record<string, ServerPaymentCreditRecord> = {};
  for (const row of db.prepare('SELECT * FROM payment_credits').all() as SqlRow[]) {
    const c = rowToPaymentCredit(row);
    paymentCredits[c.reference] = c;
  }

  const giftOverrides: Record<string, GiftTier> = {};
  for (const row of db.prepare('SELECT id, payload_json FROM gift_overrides').all() as SqlRow[]) {
    try {
      giftOverrides[asStr(row.id)] = JSON.parse(asStr(row.payload_json)) as GiftTier;
    } catch {
      // ignore invalid row
    }
  }

  const biometricProfiles: Record<string, ServerBiometricSecurityProfile> = {};
  for (const row of db.prepare('SELECT * FROM biometric_profiles').all() as SqlRow[]) {
    const b = rowToBiometricProfile(row);
    biometricProfiles[b.uid] = b;
  }

  const follows: ServerFollowRecord[] = (
    db.prepare('SELECT * FROM follows ORDER BY created_at ASC').all() as SqlRow[]
  ).map((r) => ({
    followerUid: asStr(r.follower_uid),
    targetHandle: asStr(r.target_handle),
    createdAt: asStr(r.created_at),
  }));

  return {
    verifiedPaystackRefs,
    webhookLogs: getWebhookLogs(),
    moderationReports: listModerationReports(),
    payoutReceipts: listPayoutReceiptsForUid('', true),
    liveGameHistory: listLiveGameHistory(),
    userAccounts,
    wallets,
    giftTransactions: (
      db.prepare('SELECT * FROM gift_transactions ORDER BY created_at DESC LIMIT 5000').all() as SqlRow[]
    ).map(rowToGiftTx),
    paymentCredits,
    coinPackages: listCoinPackages(),
    economyConfig: getEconomyConfig(),
    giftOverrides,
    suspiciousActivities: listSuspiciousActivities(),
    socialPosts: listServerSocialPosts(),
    directMessages: (
      db.prepare('SELECT * FROM direct_messages ORDER BY created_at DESC LIMIT 2000').all() as SqlRow[]
    ).map(rowToDirectMessage),
    follows,
    biometricProfiles,
    platformCommissionTotalKes: getPlatformSetting<number>('platform_commission_total_kes', 0),
  };
}

export function reloadStateForTest(): ServerStateSnapshot {
  resetSqlDbForTest();
  initializeSqlStore();
  return buildStateSnapshot();
}

export function hasVerifiedPaystackRef(ref: string): boolean {
  if (!ref) return false;
  const row = getSqlDb()
    .prepare('SELECT 1 AS ok FROM verified_paystack_refs WHERE ref = ? LIMIT 1')
    .get(ref) as SqlRow | undefined;
  return Boolean(row);
}

export function markVerifiedPaystackRef(ref: string): boolean {
  if (!ref) return false;
  const info = getSqlDb()
    .prepare('INSERT OR IGNORE INTO verified_paystack_refs (ref, created_at) VALUES (?, ?)')
    .run(ref, new Date().toISOString());
  return Number(info.changes ?? 0) > 0;
}

export function appendWebhookLog(entry: WebhookLogEntry): boolean {
  const info = getSqlDb()
    .prepare(
      `INSERT OR IGNORE INTO webhook_logs (id, event, reference, status, amount_kes, received_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(entry.id, entry.event, entry.reference, entry.status, entry.amountKes, entry.receivedAt);
  return Number(info.changes ?? 0) > 0;
}

export function getWebhookLogs(): WebhookLogEntry[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM webhook_logs ORDER BY received_at DESC LIMIT 500')
    .all() as SqlRow[];
  return rows.map(rowToWebhookLog);
}

export function addModerationReport(report: ServerModerationReport): ServerModerationReport {
  getSqlDb()
    .prepare(
      `INSERT INTO moderation_reports (
        id, reporter_uid, reporter_handle, target_type, target_id, reason, status, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      report.id,
      report.reporterUid,
      report.reporterHandle,
      report.targetType,
      report.targetId,
      report.reason,
      report.status,
      report.source,
      report.createdAt
    );
  return report;
}

export function listModerationReports(): ServerModerationReport[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM moderation_reports ORDER BY created_at DESC LIMIT 500')
    .all() as SqlRow[];
  return rows.map(rowToModerationReport);
}

export function updateModerationReportStatus(
  id: string,
  status: 'open' | 'reviewed' | 'resolved'
): ServerModerationReport | null {
  const db = getSqlDb();
  const info = db
    .prepare('UPDATE moderation_reports SET status = ? WHERE id = ?')
    .run(status, id);
  if (Number(info.changes ?? 0) === 0) return null;
  const row = db
    .prepare('SELECT * FROM moderation_reports WHERE id = ?')
    .get(id) as SqlRow | undefined;
  return row ? rowToModerationReport(row) : null;
}

function assertNonNegativeWallet(wallet: ServerWalletAccount) {
  if (
    wallet.purchasedCoins < 0 ||
    wallet.bonusCoins < 0 ||
    wallet.totalEarningsKes < -0.0001 ||
    wallet.pendingEarningsKes < -0.0001 ||
    wallet.availableEarningsKes < -0.0001 ||
    wallet.withdrawnKes < -0.0001
  ) {
    throw new Error('FINANCIAL_INTEGRITY_NEGATIVE_BALANCE');
  }
}

export function appendWithdrawalAuditLog(params: {
  withdrawalId: string;
  reference: string;
  uid: string;
  actorUid: string;
  actorRole: string;
  fromStatus: string;
  toStatus: string;
  note: string;
  metadata?: Record<string, unknown>;
}): WithdrawalAuditLog {
  const entry: WithdrawalAuditLog = {
    id: `wlog_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    withdrawalId: params.withdrawalId,
    reference: params.reference,
    uid: params.uid,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    note: params.note.slice(0, 400),
    createdAt: new Date().toISOString(),
  };
  getSqlDb()
    .prepare(
      `INSERT INTO withdrawal_audit_logs (
        id, withdrawal_id, reference, uid, actor_uid, actor_role, from_status, to_status, note, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.id,
      entry.withdrawalId,
      entry.reference,
      entry.uid,
      entry.actorUid,
      entry.actorRole,
      entry.fromStatus,
      entry.toStatus,
      entry.note,
      params.metadata ? JSON.stringify(params.metadata) : null,
      entry.createdAt
    );
  return entry;
}

export function getPayoutReceiptByRefOrId(idOrRef: string): ServerPayoutReceipt | null {
  const row = getSqlDb()
    .prepare('SELECT * FROM payout_receipts WHERE id = ? OR reference = ? LIMIT 1')
    .get(idOrRef, idOrRef) as SqlRow | undefined;
  return row ? rowToPayoutReceipt(row) : null;
}

export function addPayoutReceipt(receipt: ServerPayoutReceipt): ServerPayoutReceipt {
  const feeKes = roundCurrency2(receipt.feeKes ?? 0);
  const netKes =
    receipt.netAmountKes && receipt.netAmountKes > 0
      ? roundCurrency2(receipt.netAmountKes)
      : roundCurrency2(Math.max(0, receipt.amountKes - feeKes));
  const nowIso = receipt.updatedAt || receipt.createdAt || new Date().toISOString();
  getSqlDb()
    .prepare(
      `INSERT INTO payout_receipts (
        id, uid, reference, amount_kes, fee_kes, net_amount_kes, channel, destination,
        status, provider_mode, provider_reference, provider_status, client_request_id,
        channel_details_json, fraud_flags_json, kyc_snapshot_json,
        reviewed_by_uid, reviewed_by_handle, reviewed_at, failure_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      receipt.id,
      receipt.uid,
      receipt.reference,
      roundCurrency2(receipt.amountKes),
      feeKes,
      netKes,
      receipt.channel,
      receipt.destination,
      normalizeWithdrawalStatus(receipt.status),
      receipt.providerMode,
      receipt.providerReference ?? null,
      receipt.providerStatus ?? null,
      receipt.clientRequestId ?? null,
      receipt.channelDetails ? JSON.stringify(receipt.channelDetails) : null,
      receipt.fraudFlags ? JSON.stringify(receipt.fraudFlags) : null,
      receipt.kycSnapshot ? JSON.stringify(receipt.kycSnapshot) : null,
      receipt.reviewedByUid ?? null,
      receipt.reviewedByHandle ?? null,
      receipt.reviewedAt ?? null,
      receipt.failureReason ?? null,
      receipt.createdAt,
      nowIso
    );
  return { ...receipt, feeKes, netAmountKes: netKes, updatedAt: nowIso };
}

const ALLOWED_WD_TRANSITIONS: Record<WithdrawalStatus, Set<WithdrawalStatus>> = {
  pending: new Set(['under_review', 'processing', 'completed', 'failed']),
  under_review: new Set(['pending', 'processing', 'completed', 'failed']),
  processing: new Set(['completed', 'failed', 'reversed']),
  completed: new Set(['reversed']),
  failed: new Set([]),
  reversed: new Set([]),
};

export function transitionWithdrawalStatus(params: {
  idOrRef: string;
  nextStatus: string;
  actorUid?: string;
  actorRole?: string;
  actorHandle?: string;
  note?: string;
  providerReference?: string;
  providerStatus?: string;
  providerMode?: ServerPayoutReceipt['providerMode'];
  verifiedProviderConfirmation?: boolean;
  failureReason?: string;
}): {
  ok: boolean;
  error?: string;
  receipt?: ServerPayoutReceipt;
  wallet?: ServerWalletAccount;
  auditLog?: WithdrawalAuditLog;
} {
  const targetStatus = normalizeWithdrawalStatus(params.nextStatus);
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = db
      .prepare('SELECT * FROM payout_receipts WHERE id = ? OR reference = ? LIMIT 1')
      .get(params.idOrRef, params.idOrRef) as SqlRow | undefined;
    if (!row) {
      return { ok: false, error: 'Withdrawal receipt not found.' };
    }

    const receipt = rowToPayoutReceipt(row);
    const prevStatus = receipt.status;
    if (prevStatus === targetStatus) {
      const wRow = db.prepare('SELECT * FROM wallets WHERE uid = ?').get(receipt.uid) as SqlRow | undefined;
      return {
        ok: true,
        receipt,
        wallet: wRow ? rowToWallet(wRow) : undefined,
      };
    }

    if (!ALLOWED_WD_TRANSITIONS[prevStatus]?.has(targetStatus)) {
      return {
        ok: false,
        error: `Invalid withdrawal transition from "${prevStatus}" to "${targetStatus}".`,
      };
    }

    if (
      targetStatus === 'completed' &&
      !params.verifiedProviderConfirmation &&
      !params.providerReference &&
      !receipt.providerReference
    ) {
      return {
        ok: false,
        error:
          'Verified payment-provider confirmation or official settlement reference is required before marking a withdrawal completed.',
      };
    }

    const nowIso = new Date().toISOString();
    const nextProviderMode = params.providerMode || receipt.providerMode;
    const nextProviderRef = params.providerReference || receipt.providerReference;
    const nextProviderStatus = params.providerStatus || receipt.providerStatus;
    const nextFailure =
      targetStatus === 'failed' || targetStatus === 'reversed'
        ? params.failureReason || params.note || receipt.failureReason || `Marked ${targetStatus}`
        : receipt.failureReason;
    const isAdminActor = params.actorRole === 'admin';

    db.prepare(
      `UPDATE payout_receipts
       SET status = ?,
           provider_mode = ?,
           provider_reference = COALESCE(?, provider_reference),
           provider_status = COALESCE(?, provider_status),
           failure_reason = ?,
           reviewed_by_uid = COALESCE(?, reviewed_by_uid),
           reviewed_by_handle = COALESCE(?, reviewed_by_handle),
           reviewed_at = COALESCE(?, reviewed_at),
           updated_at = ?
       WHERE id = ?`
    ).run(
      targetStatus,
      nextProviderMode,
      nextProviderRef ?? null,
      nextProviderStatus ?? null,
      nextFailure ?? null,
      isAdminActor ? params.actorUid ?? null : null,
      isAdminActor ? params.actorHandle ?? null : null,
      isAdminActor ? nowIso : null,
      nowIso,
      receipt.id
    );

    const walletTxStatus =
      targetStatus === 'completed'
        ? 'successful'
        : targetStatus === 'failed' || targetStatus === 'reversed'
        ? 'failed'
        : 'pending';
    db.prepare('UPDATE wallet_transactions SET status = ? WHERE reference = ?').run(
      walletTxStatus,
      receipt.reference
    );

    let updatedWallet: ServerWalletAccount | undefined;
    const walletRow = db
      .prepare('SELECT * FROM wallets WHERE uid = ?')
      .get(receipt.uid) as SqlRow | undefined;

    if (walletRow) {
      const w = rowToWallet(walletRow);
      if (targetStatus === 'completed' && prevStatus !== 'completed') {
        w.pendingEarningsKes = Math.max(0, roundCurrency4(w.pendingEarningsKes - receipt.amountKes));
        w.withdrawnKes = roundCurrency4(w.withdrawnKes + receipt.amountKes);

        if (receipt.feeKes > 0) {
          db.prepare(
            `INSERT OR IGNORE INTO platform_revenue_ledger (
              id, source_type, source_ref_id, creator_uid, gross_kes, platform_share_kes, fee_kes, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            `prl_wd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            'withdrawal_fee',
            `wdfee_${receipt.reference}`,
            receipt.uid,
            receipt.amountKes,
            0,
            receipt.feeKes,
            'credited',
            nowIso
          );
        }
      } else if (targetStatus === 'failed' && prevStatus !== 'failed' && prevStatus !== 'reversed') {
        w.pendingEarningsKes = Math.max(0, roundCurrency4(w.pendingEarningsKes - receipt.amountKes));
        w.availableEarningsKes = roundCurrency4(w.availableEarningsKes + receipt.amountKes);
      } else if (targetStatus === 'reversed' && prevStatus !== 'reversed') {
        if (prevStatus === 'completed') {
          w.withdrawnKes = Math.max(0, roundCurrency4(w.withdrawnKes - receipt.amountKes));
        } else {
          w.pendingEarningsKes = Math.max(0, roundCurrency4(w.pendingEarningsKes - receipt.amountKes));
        }
        w.availableEarningsKes = roundCurrency4(w.availableEarningsKes + receipt.amountKes);
      }
      assertNonNegativeWallet(w);
      w.updatedAt = nowIso;
      db.prepare(
        `UPDATE wallets
         SET pending_earnings_kes = ?, available_earnings_kes = ?, withdrawn_kes = ?, updated_at = ?
         WHERE uid = ?`
      ).run(w.pendingEarningsKes, w.availableEarningsKes, w.withdrawnKes, w.updatedAt, w.uid);
      updatedWallet = w;
    }

    const updatedRow = db
      .prepare('SELECT * FROM payout_receipts WHERE id = ?')
      .get(receipt.id) as SqlRow;
    const finalizedReceipt = rowToPayoutReceipt(updatedRow);
    const auditLog = appendWithdrawalAuditLog({
      withdrawalId: finalizedReceipt.id,
      reference: finalizedReceipt.reference,
      uid: finalizedReceipt.uid,
      actorUid: params.actorUid || 'system',
      actorRole: params.actorRole || 'system',
      fromStatus: prevStatus,
      toStatus: targetStatus,
      note:
        params.note ||
        `Transitioned ${finalizedReceipt.reference} from ${prevStatus} to ${targetStatus}`,
      metadata: {
        providerMode: nextProviderMode,
        providerReference: nextProviderRef,
        providerStatus: nextProviderStatus,
      },
    });

    return { ok: true, receipt: finalizedReceipt, wallet: updatedWallet, auditLog };
  });
}

export function updatePayoutReceiptStatus(
  idOrRef: string,
  status: string,
  meta?: {
    actorUid?: string;
    actorRole?: string;
    actorHandle?: string;
    note?: string;
    providerReference?: string;
    providerStatus?: string;
    verifiedProviderConfirmation?: boolean;
  }
): ServerPayoutReceipt | null {
  const res = transitionWithdrawalStatus({
    idOrRef,
    nextStatus: status,
    actorUid: meta?.actorUid,
    actorRole: meta?.actorRole,
    actorHandle: meta?.actorHandle,
    note: meta?.note,
    providerReference: meta?.providerReference,
    providerStatus: meta?.providerStatus,
    verifiedProviderConfirmation: meta?.verifiedProviderConfirmation,
  });
  return res.ok && res.receipt ? res.receipt : null;
}

export function listPayoutReceiptsForUid(uid: string, isAdmin: boolean): ServerPayoutReceipt[] {
  const db = getSqlDb();
  const rows = isAdmin
    ? (db.prepare('SELECT * FROM payout_receipts ORDER BY created_at DESC LIMIT 1000').all() as SqlRow[])
    : (db
        .prepare('SELECT * FROM payout_receipts WHERE uid = ? ORDER BY created_at DESC LIMIT 1000')
        .all(uid) as SqlRow[]);
  return rows.map(rowToPayoutReceipt);
}

export function addLiveGameHistory(entry: LiveGameHistoryEntry): LiveGameHistoryEntry {
  getSqlDb()
    .prepare(
      `INSERT INTO live_game_history (
        id, room_id, game_type, game_title, host_handle, winner_handle, winner_score, players_count, total_points, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.id,
      entry.roomId,
      entry.gameType,
      entry.gameTitle,
      entry.hostHandle,
      entry.winnerHandle,
      entry.winnerScore,
      entry.playersCount,
      entry.totalPoints,
      entry.endedAt
    );
  return entry;
}

export function listLiveGameHistory(roomId?: string): LiveGameHistoryEntry[] {
  const db = getSqlDb();
  const rows = roomId
    ? (db
        .prepare('SELECT * FROM live_game_history WHERE room_id = ? ORDER BY ended_at DESC LIMIT 200')
        .all(roomId) as SqlRow[])
    : (db
        .prepare('SELECT * FROM live_game_history ORDER BY ended_at DESC LIMIT 200')
        .all() as SqlRow[]);
  return rows.map(rowToLiveGameHistory);
}

export function getEconomyConfig(): EconomyConfig {
  const saved = getPlatformSetting<Partial<EconomyConfig>>('economy_config', {});
  return { ...DEFAULT_ECONOMY_CONFIG, ...saved };
}

export function updateEconomyConfig(patch: Partial<EconomyConfig>): EconomyConfig {
  const current = getEconomyConfig();
  const creatorPct = Math.max(
    10,
    Math.min(90, Number(patch.creatorSharePercent ?? current.creatorSharePercent))
  );
  const minWithdrawalKes = Math.max(
    50,
    Math.round(Number(patch.minWithdrawalKes ?? current.minWithdrawalKes ?? 500))
  );
  const maxWithdrawalKes = Math.max(
    minWithdrawalKes,
    Math.round(Number(patch.maxWithdrawalKes ?? current.maxWithdrawalKes ?? 500000))
  );
  const mpesaFeeKes = Math.max(0, roundCurrency2(Number(patch.mpesaFeeKes ?? current.mpesaFeeKes ?? 25)));
  const bankFeeKes = Math.max(0, roundCurrency2(Number(patch.bankFeeKes ?? current.bankFeeKes ?? 100)));
  const paypalFeePercent = Math.max(
    0,
    Math.min(15, roundCurrency2(Number(patch.paypalFeePercent ?? current.paypalFeePercent ?? 2.5)))
  );
  const requireAdminApprovalAboveKes = Math.max(
    minWithdrawalKes,
    Math.round(Number(patch.requireAdminApprovalAboveKes ?? current.requireAdminApprovalAboveKes ?? 10000))
  );
  const updated: EconomyConfig = {
    ...current,
    ...patch,
    creatorSharePercent: creatorPct,
    platformSharePercent: roundCurrency4(100 - creatorPct),
    minGiftVc: Math.max(1, Math.round(Number(patch.minGiftVc ?? current.minGiftVc))),
    dailySpendingLimitVc: Math.max(
      1000,
      Math.round(Number(patch.dailySpendingLimitVc ?? current.dailySpendingLimitVc))
    ),
    monthlySpendingLimitVc: Math.max(
      1000,
      Math.round(
        Number(patch.monthlySpendingLimitVc ?? current.monthlySpendingLimitVc ?? 10000000)
      )
    ),
    minWithdrawalKes,
    maxWithdrawalKes,
    mpesaFeeKes,
    bankFeeKes,
    paypalFeePercent,
    autoPayoutsEnabled:
      typeof patch.autoPayoutsEnabled === 'boolean'
        ? patch.autoPayoutsEnabled
        : Boolean(current.autoPayoutsEnabled),
    requireAdminApprovalAboveKes,
    requireKycForWithdrawal:
      typeof patch.requireKycForWithdrawal === 'boolean'
        ? patch.requireKycForWithdrawal
        : current.requireKycForWithdrawal ?? true,
  };
  setPlatformSetting('economy_config', updated);
  return updated;
}

export function listCoinPackages(): CoinPackage[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM coin_packages ORDER BY sort_order ASC')
    .all() as SqlRow[];
  if (rows.length === 0) return [...COIN_PACKAGES];
  return rows.map((r) => ({
    id: asStr(r.id),
    no: asNum(r.package_no),
    name: asStr(r.name),
    kes: asNum(r.kes),
    vc: asNum(r.vc),
    bonusVc: asNum(r.bonus_vc),
    totalVc: asNum(r.total_vc),
    usd: asNum(r.usd),
    label: asStr(r.label),
    popular: asBool(r.popular),
  }));
}

export function setCoinPackages(packages: CoinPackage[]): CoinPackage[] {
  runInSqlTransaction(() => {
    insertCoinPackagesSql(packages);
  });
  return listCoinPackages();
}

export function listGiftCategories(): GiftCategoryConfig[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM gift_categories ORDER BY sort_order ASC, name ASC')
    .all() as SqlRow[];
  if (rows.length === 0) {
    return DEFAULT_GIFT_CATEGORY_CONFIGS.map((c) => ({ ...c }));
  }
  return rows.map((r) => ({
    id: asStr(r.id),
    name: asStr(r.name),
    description: asStr(r.description),
    icon: asStr(r.icon, '✨'),
    sortOrder: asNum(r.sort_order, 0),
    active: asBool(r.active),
    updatedAt: asStr(r.updated_at),
  }));
}

export function upsertGiftCategory(input: {
  id?: string;
  name: string;
  description?: string;
  icon?: string;
  sortOrder?: number;
  active?: boolean;
}): GiftCategoryConfig {
  const cleanName = String(input.name || '').trim().slice(0, 60);
  const id =
    (input.id && String(input.id).trim().slice(0, 50)) ||
    `cat_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || Date.now()}`;
  const now = new Date().toISOString();
  const db = getSqlDb();
  const existing = db.prepare('SELECT * FROM gift_categories WHERE id = ?').get(id) as SqlRow | undefined;
  const maxSortRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM gift_categories')
    .get() as SqlRow | undefined;
  const cat: GiftCategoryConfig = {
    id,
    name: cleanName || (existing ? asStr(existing.name) : 'Custom Collection'),
    description: String(input.description ?? (existing ? asStr(existing.description) : '')).slice(0, 180),
    icon: String(input.icon ?? (existing ? asStr(existing.icon, '✨') : '✨')).slice(0, 12),
    sortOrder: Number.isFinite(Number(input.sortOrder))
      ? Number(input.sortOrder)
      : existing
      ? asNum(existing.sort_order, 1)
      : asNum(maxSortRow?.m, 0) + 1,
    active: input.active ?? (existing ? asBool(existing.active) : true),
    updatedAt: now,
  };

  db.prepare(
    `INSERT INTO gift_categories (id, name, description, icon, sort_order, active, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       description = excluded.description,
       icon = excluded.icon,
       sort_order = excluded.sort_order,
       active = excluded.active,
       updated_at = excluded.updated_at`
  ).run(cat.id, cat.name, cat.description, cat.icon, cat.sortOrder, cat.active ? 1 : 0, now);

  return cat;
}

export function deleteGiftCategory(id: string): boolean {
  const info = getSqlDb().prepare('DELETE FROM gift_categories WHERE id = ?').run(id);
  return Number(info.changes ?? 0) > 0;
}

export function upsertGiftCatalogOverride(gift: GiftTier): GiftTier {
  const cfg = getEconomyConfig();
  const cleanCost = Math.max(1, Math.round(gift.costVc));
  const normalized: GiftTier = {
    ...gift,
    costVc: cleanCost,
    kesValue: roundCurrency4(cleanCost * cfg.coinToKesRate),
    usdValue: roundCurrency2((cleanCost * cfg.coinToKesRate) / Math.max(1, cfg.kesPerUsd || 130)),
    creatorEarningsKes: roundCurrency4(cleanCost * (cfg.creatorSharePercent / 100)),
    platformCommissionKes: roundCurrency4(cleanCost * (cfg.platformSharePercent / 100)),
    minorRestricted:
      typeof gift.minorRestricted === 'boolean'
        ? gift.minorRestricted
        : cleanCost > 500 || gift.category.toLowerCase().includes('luxury'),
  };
  getSqlDb()
    .prepare(
      `INSERT INTO gift_overrides (id, payload_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
    )
    .run(normalized.id, JSON.stringify(normalized), new Date().toISOString());
  return normalized;
}

export function getResolvedGiftCatalogue(): GiftTier[] {
  const byId = new Map<string, GiftTier>();
  for (const g of GIFT_CATALOGUE) {
    byId.set(g.id, g);
  }
  const rows = getSqlDb().prepare('SELECT id, payload_json FROM gift_overrides').all() as SqlRow[];
  for (const r of rows) {
    try {
      const parsed = JSON.parse(asStr(r.payload_json)) as GiftTier;
      byId.set(asStr(r.id), parsed);
    } catch {
      // ignore corrupted row
    }
  }
  return Array.from(byId.values());
}

export function recordSuspiciousActivity(entry: Omit<ServerSuspiciousActivity, 'id' | 'createdAt'>) {
  const item: ServerSuspiciousActivity = {
    ...entry,
    id: `susp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  getSqlDb()
    .prepare(
      `INSERT INTO suspicious_activities (id, uid, handle, type, severity, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(item.id, item.uid, item.handle, item.type, item.severity, item.detail, item.createdAt);
  return item;
}

export function listSuspiciousActivities(): ServerSuspiciousActivity[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM suspicious_activities ORDER BY created_at DESC LIMIT 500')
    .all() as SqlRow[];
  return rows.map(rowToSuspiciousActivity);
}

const RESERVED_CREATOR_HANDLES = new Set([
  '@zuri_decks',
  '@dj_kairo_nbo',
  '@tobiwaves',
  '@milasolaire',
]);

export function normalizeAndValidateHandle(rawHandle: string): {
  ok: boolean;
  handle: string;
  error?: string;
} {
  const cleaned = String(rawHandle || '').trim().replace(/^@+/, '');
  if (cleaned.length < 3 || cleaned.length > 24) {
    return {
      ok: false,
      handle: `@${cleaned}`,
      error: 'Username must be between 3 and 24 characters.',
    };
  }
  if (!/^[a-zA-Z0-9_.]+$/.test(cleaned)) {
    return {
      ok: false,
      handle: `@${cleaned}`,
      error: 'Username may only contain letters, numbers, underscores, and dots.',
    };
  }
  if (cleaned.startsWith('.') || cleaned.endsWith('.') || cleaned.includes('..')) {
    return {
      ok: false,
      handle: `@${cleaned}`,
      error: 'Username cannot start or end with a dot or contain consecutive dots.',
    };
  }
  return { ok: true, handle: `@${cleaned}` };
}

export function checkServerHandleAvailability(
  uid: string,
  rawHandle: string
): { available: boolean; normalizedHandle: string; error?: string } {
  const validated = normalizeAndValidateHandle(rawHandle);
  if (!validated.ok) {
    return {
      available: false,
      normalizedHandle: validated.handle,
      error: validated.error,
    };
  }
  const lower = validated.handle.toLowerCase();
  if (RESERVED_CREATOR_HANDLES.has(lower)) {
    const ownerRow = getSqlDb()
      .prepare('SELECT uid FROM user_accounts WHERE lower(handle) = ? LIMIT 1')
      .get(lower) as SqlRow | undefined;
    if (!ownerRow || asStr(ownerRow.uid) !== uid) {
      return {
        available: false,
        normalizedHandle: validated.handle,
        error: 'That username is reserved or already taken.',
      };
    }
  }
  const existing = getSqlDb()
    .prepare('SELECT uid FROM user_accounts WHERE lower(handle) = ? AND uid != ? LIMIT 1')
    .get(lower, uid) as SqlRow | undefined;
  if (existing) {
    return {
      available: false,
      normalizedHandle: validated.handle,
      error: 'That username is already taken. Try another handle.',
    };
  }
  return { available: true, normalizedHandle: validated.handle };
}

export function upsertServerUserAccount(input: {
  uid: string;
  handle: string;
  displayName?: string;
  email?: string;
  role?: 'user' | 'creator' | 'admin';
  ageVerified?: boolean;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  bio?: string;
  location?: string;
  websiteUrl?: string;
  socialLink?: string;
  interests?: string[];
  verified?: boolean;
}): ServerUserAccount {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const now = new Date().toISOString();
    const existingRow = db
      .prepare('SELECT * FROM user_accounts WHERE uid = ?')
      .get(input.uid) as SqlRow | undefined;
    const normalizedHandle = input.handle.startsWith('@') ? input.handle : `@${input.handle}`;
    const cleanAvatarUrl =
      input.avatarUrl === null
        ? ''
        : typeof input.avatarUrl === 'string'
        ? input.avatarUrl.trim().slice(0, 350_000)
        : undefined;
    const cleanCoverUrl =
      input.coverUrl === null
        ? ''
        : typeof input.coverUrl === 'string'
        ? input.coverUrl.trim().slice(0, 350_000)
        : undefined;
    const cleanBio =
      typeof input.bio === 'string' ? input.bio.trim().slice(0, 240) : undefined;
    const cleanLocation =
      typeof input.location === 'string' ? input.location.trim().slice(0, 80) : undefined;
    const cleanWebsiteUrl =
      typeof input.websiteUrl === 'string' ? input.websiteUrl.trim().slice(0, 240) : undefined;
    const cleanSocialLink =
      typeof input.socialLink === 'string' ? input.socialLink.trim().slice(0, 240) : undefined;
    const cleanInterests = Array.isArray(input.interests)
      ? input.interests.map((i) => String(i).trim()).filter(Boolean).slice(0, 10)
      : undefined;

    let acct: ServerUserAccount;
    if (existingRow) {
      const existing = rowToUserAccount(existingRow);
      const nextHandle = normalizedHandle || existing.handle;
      acct = {
        ...existing,
        handle: nextHandle,
        displayName: input.displayName || existing.displayName,
        email: input.email || existing.email,
        ageVerified: input.ageVerified ?? existing.ageVerified,
        avatarUrl:
          cleanAvatarUrl !== undefined ? (cleanAvatarUrl || undefined) : existing.avatarUrl,
        coverUrl:
          cleanCoverUrl !== undefined ? (cleanCoverUrl || undefined) : existing.coverUrl,
        bio: cleanBio !== undefined ? cleanBio : existing.bio,
        location: cleanLocation !== undefined ? cleanLocation : existing.location,
        websiteUrl: cleanWebsiteUrl !== undefined ? cleanWebsiteUrl : existing.websiteUrl,
        socialLink: cleanSocialLink !== undefined ? cleanSocialLink : existing.socialLink,
        interests: cleanInterests ?? existing.interests ?? [],
        verified: input.verified ?? existing.verified ?? false,
        updatedAt: now,
      };
      db.prepare(
        `UPDATE user_accounts
         SET handle = ?, display_name = ?, email = ?, age_verified = ?, avatar_url = ?, cover_url = ?, bio = ?, location = ?, website_url = ?, social_link = ?, interests_json = ?, verified = ?, updated_at = ?
         WHERE uid = ?`
      ).run(
        acct.handle,
        acct.displayName,
        acct.email,
        acct.ageVerified ? 1 : 0,
        acct.avatarUrl || '',
        acct.coverUrl || '',
        acct.bio || '',
        acct.location || '',
        acct.websiteUrl || '',
        acct.socialLink || '',
        JSON.stringify(acct.interests ?? []),
        acct.verified ? 1 : 0,
        acct.updatedAt,
        acct.uid
      );
      if (existing.handle !== acct.handle) {
        db.prepare('UPDATE wallets SET handle = ? WHERE uid = ?').run(acct.handle, acct.uid);
        db.prepare('UPDATE social_posts SET author_handle = ?, author_name = ? WHERE author_uid = ?').run(
          acct.handle,
          acct.displayName,
          acct.uid
        );
      } else if (existing.displayName !== acct.displayName) {
        db.prepare('UPDATE social_posts SET author_name = ? WHERE author_uid = ?').run(
          acct.displayName,
          acct.uid
        );
      }
    } else {
      acct = {
        uid: input.uid,
        handle: normalizedHandle,
        displayName: input.displayName || normalizedHandle.replace(/^@/, ''),
        email: input.email || '',
        role: input.role || 'user',
        accountStatus: 'active',
        ageVerified: input.ageVerified ?? true,
        followersCount: 0,
        followingCount: 0,
        avatarUrl: cleanAvatarUrl || undefined,
        coverUrl: cleanCoverUrl || undefined,
        bio: cleanBio || '',
        location: cleanLocation || '',
        websiteUrl: cleanWebsiteUrl || '',
        socialLink: cleanSocialLink || '',
        interests: cleanInterests ?? [],
        verified: input.verified ?? false,
        createdAt: now,
        updatedAt: now,
      };
      db.prepare(
        `INSERT INTO user_accounts (
          uid, handle, display_name, email, role, account_status, age_verified, followers_count, following_count,
          avatar_url, cover_url, bio, location, website_url, social_link, interests_json, verified, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        acct.uid,
        acct.handle,
        acct.displayName,
        acct.email,
        acct.role,
        acct.accountStatus,
        acct.ageVerified ? 1 : 0,
        acct.followersCount,
        acct.followingCount,
        acct.avatarUrl || '',
        acct.coverUrl || '',
        acct.bio || '',
        acct.location || '',
        acct.websiteUrl || '',
        acct.socialLink || '',
        JSON.stringify(acct.interests ?? []),
        acct.verified ? 1 : 0,
        acct.createdAt,
        acct.updatedAt
      );
    }

    ensureServerWallet(input.uid, acct.handle);
    return acct;
  });
}

export function getUserAccountByUid(uid: string): ServerUserAccount | undefined {
  if (!uid) return undefined;
  const row = getSqlDb()
    .prepare('SELECT * FROM user_accounts WHERE uid = ? LIMIT 1')
    .get(uid) as SqlRow | undefined;
  return row ? rowToUserAccount(row) : undefined;
}

export function listServerUserAccounts() {
  const rows = getSqlDb()
    .prepare(
      `SELECT u.*,
              COALESCE(w.purchased_coins, 0) AS wallet_purchased_coins,
              COALESCE(w.bonus_coins, 0) AS wallet_bonus_coins,
              COALESCE(w.available_earnings_kes, 0) AS wallet_available_earnings_kes
       FROM user_accounts u
       LEFT JOIN wallets w ON w.uid = u.uid
       ORDER BY u.created_at DESC`
    )
    .all() as SqlRow[];

  return rows.map((row) => ({
    ...rowToUserAccount(row),
    purchasedCoins: asNum(row.wallet_purchased_coins, 0),
    bonusCoins: asNum(row.wallet_bonus_coins, 0),
    availableEarningsKes: asNum(row.wallet_available_earnings_kes, 0),
  }));
}

export function setUserAccountStatus(
  uid: string,
  accountStatus: 'active' | 'suspended'
): ServerUserAccount | null {
  const db = getSqlDb();
  const updatedAt = new Date().toISOString();
  const info = db
    .prepare('UPDATE user_accounts SET account_status = ?, updated_at = ? WHERE uid = ?')
    .run(accountStatus, updatedAt, uid);
  if (Number(info.changes ?? 0) === 0) return null;
  const row = db.prepare('SELECT * FROM user_accounts WHERE uid = ?').get(uid) as SqlRow | undefined;
  return row ? rowToUserAccount(row) : null;
}

export function setUserAgeVerified(
  uid: string,
  ageVerified: boolean
): ServerUserAccount | null {
  const db = getSqlDb();
  const updatedAt = new Date().toISOString();
  const info = db
    .prepare('UPDATE user_accounts SET age_verified = ?, updated_at = ? WHERE uid = ?')
    .run(ageVerified ? 1 : 0, updatedAt, uid);
  if (Number(info.changes ?? 0) === 0) return null;
  const row = db.prepare('SELECT * FROM user_accounts WHERE uid = ?').get(uid) as SqlRow | undefined;
  return row ? rowToUserAccount(row) : null;
}

export function getCreatorKycProfile(uid: string): CreatorKycProfile {
  const row = getSqlDb()
    .prepare('SELECT * FROM user_accounts WHERE uid = ? LIMIT 1')
    .get(uid) as SqlRow | undefined;
  if (!row) {
    return {
      uid,
      kycStatus: 'unverified',
      legalName: '',
      idLast4: '',
      phone: '',
      country: 'Kenya',
      ageVerified: true,
    };
  }
  const acct = rowToUserAccount(row);
  return {
    uid: acct.uid,
    kycStatus: acct.kycStatus || 'unverified',
    legalName: acct.kycLegalName || '',
    idLast4: acct.kycIdLast4 || '',
    phone: acct.kycPhone || '',
    country: acct.kycCountry || 'Kenya',
    ageVerified: acct.ageVerified,
    submittedAt: acct.kycSubmittedAt,
    verifiedAt: acct.kycVerifiedAt,
    rejectionReason: acct.kycRejectionReason,
  };
}

export function submitCreatorKycVerification(params: {
  uid: string;
  handle?: string;
  legalName: string;
  idNumber: string;
  phone: string;
  country?: string;
  ageVerifiedConfirmed?: boolean;
}): { ok: boolean; error?: string; kyc?: CreatorKycProfile } {
  const legalName = String(params.legalName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const rawId = String(params.idNumber || '').trim().replace(/[^a-zA-Z0-9-]/g, '');
  const phone = String(params.phone || '').trim().slice(0, 24);
  const country = String(params.country || 'Kenya').trim().slice(0, 40) || 'Kenya';

  if (legalName.length < 3 || !legalName.includes(' ')) {
    return { ok: false, error: 'Enter your full legal name as shown on your National ID or Passport.' };
  }
  if (rawId.length < 6) {
    return { ok: false, error: 'Enter a valid National ID or Passport number (at least 6 characters).' };
  }
  if (phone.replace(/\D/g, '').length < 9) {
    return { ok: false, error: 'Enter a valid registered mobile / M-Pesa phone number.' };
  }
  if (!params.ageVerifiedConfirmed) {
    return { ok: false, error: 'You must confirm you are aged 18+ to complete creator payout verification.' };
  }

  return runInSqlTransaction(() => {
    const db = getSqlDb();
    if (!getUserAccountByUid(params.uid)) {
      upsertServerUserAccount({
        uid: params.uid,
        handle: params.handle || `@creator_${params.uid.slice(0, 6)}`,
        displayName: legalName,
        ageVerified: true,
      });
    }
    const idLast4 = rawId.slice(-4).toUpperCase();
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE user_accounts
       SET age_verified = 1,
           kyc_status = 'pending',
           kyc_legal_name = ?,
           kyc_id_last4 = ?,
           kyc_phone = ?,
           kyc_country = ?,
           kyc_submitted_at = ?,
           kyc_rejection_reason = NULL,
           updated_at = ?
       WHERE uid = ?`
    ).run(legalName, idLast4, phone, country, nowIso, nowIso, params.uid);

    return { ok: true, kyc: getCreatorKycProfile(params.uid) };
  });
}

export function adminReviewCreatorKyc(params: {
  uid: string;
  status: 'verified' | 'rejected';
  reason?: string;
}): ServerUserAccount | null {
  const db = getSqlDb();
  const nowIso = new Date().toISOString();
  const info = db
    .prepare(
      `UPDATE user_accounts
       SET kyc_status = ?,
           kyc_verified_at = CASE WHEN ? = 'verified' THEN ? ELSE kyc_verified_at END,
           kyc_rejection_reason = CASE WHEN ? = 'rejected' THEN ? ELSE NULL END,
           updated_at = ?
       WHERE uid = ?`
    )
    .run(
      params.status,
      params.status,
      nowIso,
      params.status,
      (params.reason || 'KYC documents did not match eligibility requirements.').slice(0, 200),
      nowIso,
      params.uid
    );
  if (Number(info.changes ?? 0) === 0) return null;
  const row = db.prepare('SELECT * FROM user_accounts WHERE uid = ?').get(params.uid) as SqlRow | undefined;
  return row ? rowToUserAccount(row) : null;
}

export function chargeVideoCallCoins(params: {
  uid: string;
  handle: string;
  costVc: number;
  callSeconds?: number;
  sessionId?: string;
}): { ok: boolean; error?: string; wallet?: ServerWalletAccount; paidDeducted?: number; bonusDeducted?: number } {
  const safeCost = Math.max(1, Math.round(params.costVc));
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const wallet = ensureServerWallet(params.uid, params.handle);
    const totalAvailable = wallet.purchasedCoins + wallet.bonusCoins;
    if (totalAvailable < safeCost) {
      return {
        ok: false,
        error: `Insufficient Vybe Coins (${totalAvailable} VC left, need ${safeCost} VC).`,
      };
    }
    const paidDeducted = Math.min(wallet.purchasedCoins, safeCost);
    const bonusDeducted = safeCost - paidDeducted;
    wallet.purchasedCoins -= paidDeducted;
    wallet.bonusCoins -= bonusDeducted;
    wallet.giftSpendingVc += paidDeducted;
    wallet.bonusSpendingVc += bonusDeducted;
    wallet.updatedAt = new Date().toISOString();

    db.prepare(
      `UPDATE wallets
       SET purchased_coins = ?, bonus_coins = ?, gift_spending_vc = ?, bonus_spending_vc = ?, updated_at = ?
       WHERE uid = ?`
    ).run(
      wallet.purchasedCoins,
      wallet.bonusCoins,
      wallet.giftSpendingVc,
      wallet.bonusSpendingVc,
      wallet.updatedAt,
      wallet.uid
    );

    const ref = `VCALL_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    insertWalletTransaction({
      uid: wallet.uid,
      transactionType: 'video_call',
      amount: safeCost,
      currency: 'VC',
      coinAmount: -paidDeducted,
      bonusCoinAmount: -bonusDeducted,
      reference: params.sessionId ? `${params.sessionId}_${ref}` : ref,
      provider: 'vybe_video_call',
      status: 'successful',
      description: `Connected video call charge (${safeCost} VC · 5 VC/min${
        params.callSeconds ? ` @ ${params.callSeconds}s` : ''
      })`,
    });

    return { ok: true, wallet, paidDeducted, bonusDeducted };
  });
}

export function ensureServerWallet(
  uid: string,
  handle = '@member',
  initialPurchasedCoins = 0
): ServerWalletAccount {
  const db = getSqlDb();
  const now = new Date();
  const dayKey = getUtcDayKey(now);
  const monthKey = getUtcMonthKey(now);
  const normalizedHandle = handle.startsWith('@') ? handle : `@${handle}`;

  const existingRow = db.prepare('SELECT * FROM wallets WHERE uid = ?').get(uid) as SqlRow | undefined;
  if (!existingRow) {
    const w: ServerWalletAccount = {
      uid,
      handle: normalizedHandle,
      purchasedCoins: initialPurchasedCoins,
      bonusCoins: 0,
      giftSpendingVc: 0,
      bonusSpendingVc: 0,
      totalEarningsKes: 0,
      pendingEarningsKes: 0,
      availableEarningsKes: 0,
      withdrawnKes: 0,
      dailySpentVc: 0,
      dailyResetKey: dayKey,
      monthlySpentVc: 0,
      monthlyResetKey: monthKey,
      updatedAt: now.toISOString(),
    };
    db.prepare(
      `INSERT INTO wallets (
        uid, handle, purchased_coins, bonus_coins, gift_spending_vc, bonus_spending_vc,
        total_earnings_kes, pending_earnings_kes, available_earnings_kes, withdrawn_kes,
        daily_spent_vc, daily_reset_key, monthly_spent_vc, monthly_reset_key, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      w.uid,
      w.handle,
      w.purchasedCoins,
      w.bonusCoins,
      w.giftSpendingVc,
      w.bonusSpendingVc,
      w.totalEarningsKes,
      w.pendingEarningsKes,
      w.availableEarningsKes,
      w.withdrawnKes,
      w.dailySpentVc,
      w.dailyResetKey,
      w.monthlySpentVc,
      w.monthlyResetKey,
      w.updatedAt
    );
    return w;
  }

  const w = rowToWallet(existingRow);
  let changed = false;
  if (w.dailyResetKey !== dayKey) {
    w.dailyResetKey = dayKey;
    w.dailySpentVc = 0;
    changed = true;
  }
  if (w.monthlyResetKey !== monthKey) {
    w.monthlyResetKey = monthKey;
    w.monthlySpentVc = 0;
    changed = true;
  }
  if (normalizedHandle !== '@member' && w.handle !== normalizedHandle) {
    w.handle = normalizedHandle;
    changed = true;
  }
  if (changed) {
    w.updatedAt = now.toISOString();
    db.prepare(
      `UPDATE wallets
       SET handle = ?, daily_spent_vc = ?, daily_reset_key = ?, monthly_spent_vc = ?, monthly_reset_key = ?, updated_at = ?
       WHERE uid = ?`
    ).run(
      w.handle,
      w.dailySpentVc,
      w.dailyResetKey,
      w.monthlySpentVc,
      w.monthlyResetKey,
      w.updatedAt,
      w.uid
    );
  }
  return w;
}

export function findWalletByHandle(handle: string): ServerWalletAccount | undefined {
  const target = (handle.startsWith('@') ? handle : `@${handle}`).toLowerCase();
  const row = getSqlDb()
    .prepare('SELECT * FROM wallets WHERE lower(handle) = ? LIMIT 1')
    .get(target) as SqlRow | undefined;
  return row ? rowToWallet(row) : undefined;
}

export function creditVerifiedCoinPackageToServerWallet(params: {
  reference: string;
  uid: string;
  handle: string;
  provider: 'paystack' | 'paypal';
  kind: 'coin_package' | 'subscription';
  packageId?: string;
  purchasedVc: number;
  bonusVc: number;
  amountKes: number;
  usdAmount: number;
}): { duplicate: boolean; wallet: ServerWalletAccount; credit: ServerPaymentCreditRecord } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const existingRow = db
      .prepare('SELECT * FROM payment_credits WHERE reference = ?')
      .get(params.reference) as SqlRow | undefined;
    const wallet = ensureServerWallet(params.uid, params.handle);

    if (existingRow) {
      recordSuspiciousActivity({
        uid: params.uid,
        handle: params.handle,
        type: 'duplicate_payment_attempt',
        severity: 'medium',
        detail: `Duplicate payment credit prevented for reference ${params.reference}`,
      });
      return { duplicate: true, wallet, credit: rowToPaymentCredit(existingRow) };
    }

    const nowIso = new Date().toISOString();
    if (params.kind === 'coin_package') {
      wallet.purchasedCoins = Math.max(0, Math.round(wallet.purchasedCoins + params.purchasedVc));
      wallet.bonusCoins = Math.max(0, Math.round(wallet.bonusCoins + params.bonusVc));
      wallet.updatedAt = nowIso;
      db.prepare(
        `UPDATE wallets SET purchased_coins = ?, bonus_coins = ?, updated_at = ? WHERE uid = ?`
      ).run(wallet.purchasedCoins, wallet.bonusCoins, wallet.updatedAt, wallet.uid);
    }

    const credit: ServerPaymentCreditRecord = {
      reference: params.reference,
      uid: params.uid,
      provider: params.provider,
      kind: params.kind,
      packageId: params.packageId,
      purchasedVc: Math.max(0, Math.round(params.purchasedVc)),
      bonusVc: Math.max(0, Math.round(params.bonusVc)),
      amountKes: roundCurrency4(params.amountKes),
      usdAmount: roundCurrency4(params.usdAmount),
      status: 'verified',
      createdAt: nowIso,
    };

    db.prepare(
      `INSERT INTO payment_credits (
        reference, uid, provider, kind, package_id, purchased_vc, bonus_vc, amount_kes, usd_amount, status, created_at, reversed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      credit.reference,
      credit.uid,
      credit.provider,
      credit.kind,
      credit.packageId ?? null,
      credit.purchasedVc,
      credit.bonusVc,
      credit.amountKes,
      credit.usdAmount,
      credit.status,
      credit.createdAt,
      null
    );

    return { duplicate: false, wallet, credit };
  });
}

export function insertWalletTransaction(params: {
  uid: string;
  transactionType: ServerWalletTransactionRecord['transactionType'];
  amount: number;
  currency?: string;
  coinAmount?: number;
  bonusCoinAmount?: number;
  reference: string;
  provider: string;
  status: ServerWalletTransactionRecord['status'];
  description: string;
}): ServerWalletTransactionRecord {
  const entry: ServerWalletTransactionRecord = {
    id: `wtx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    uid: params.uid,
    transactionType: params.transactionType,
    amount: roundCurrency4(params.amount),
    currency: (params.currency || 'KES').toUpperCase(),
    coinAmount: Math.round(params.coinAmount ?? 0),
    bonusCoinAmount: Math.round(params.bonusCoinAmount ?? 0),
    reference: params.reference,
    provider: params.provider,
    status: params.status,
    description: params.description.slice(0, 240),
    createdAt: new Date().toISOString(),
  };

  getSqlDb()
    .prepare(
      `INSERT INTO wallet_transactions (
        id, uid, transaction_type, amount, currency, coin_amount, bonus_coin_amount, reference, provider, status, description, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.id,
      entry.uid,
      entry.transactionType,
      entry.amount,
      entry.currency,
      entry.coinAmount,
      entry.bonusCoinAmount,
      entry.reference,
      entry.provider,
      entry.status,
      entry.description,
      entry.createdAt
    );

  return entry;
}

export function createPendingPaymentTransaction(params: {
  uid: string;
  handle: string;
  provider: 'paystack' | 'paypal';
  reference: string;
  gatewayOrderId?: string;
  kind: 'coin_package' | 'subscription';
  packageId?: string;
  amount: number;
  currency: string;
  baseCoins: number;
  bonusCoins: number;
  amountKes: number;
  usdAmount: number;
  description: string;
}): ServerPaymentTransactionRecord {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    ensureServerWallet(params.uid, params.handle);
    const now = new Date().toISOString();
    const coinsPurchased = Math.max(0, Math.round(params.baseCoins + params.bonusCoins));
    const tx: ServerPaymentTransactionRecord = {
      id: `ptx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      uid: params.uid,
      provider: params.provider,
      reference: params.reference,
      gatewayOrderId: params.gatewayOrderId,
      kind: params.kind,
      packageId: params.packageId,
      amount: roundCurrency4(params.amount),
      currency: params.currency.toUpperCase(),
      baseCoins: Math.max(0, Math.round(params.baseCoins)),
      bonusCoins: Math.max(0, Math.round(params.bonusCoins)),
      coinsPurchased,
      amountKes: roundCurrency4(params.amountKes),
      usdAmount: roundCurrency4(params.usdAmount),
      paymentStatus: 'pending',
      verificationStatus: 'unverified',
      processed: false,
      createdAt: now,
      updatedAt: now,
    };

    db.prepare(
      `INSERT INTO payment_transactions (
        id, uid, provider, reference, gateway_order_id, kind, package_id, amount, currency,
        base_coins, bonus_coins, coins_purchased, amount_kes, usd_amount, payment_status,
        verification_status, processed, failure_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      tx.id,
      tx.uid,
      tx.provider,
      tx.reference,
      tx.gatewayOrderId ?? null,
      tx.kind,
      tx.packageId ?? null,
      tx.amount,
      tx.currency,
      tx.baseCoins,
      tx.bonusCoins,
      tx.coinsPurchased,
      tx.amountKes,
      tx.usdAmount,
      tx.paymentStatus,
      tx.verificationStatus,
      0,
      null,
      tx.createdAt,
      tx.updatedAt
    );

    insertWalletTransaction({
      uid: tx.uid,
      transactionType: tx.kind === 'subscription' ? 'subscription' : 'coin_purchase',
      amount: tx.amountKes,
      currency: 'KES',
      coinAmount: tx.kind === 'subscription' ? 0 : tx.baseCoins,
      bonusCoinAmount: tx.kind === 'subscription' ? 0 : tx.bonusCoins,
      reference: tx.reference,
      provider: tx.provider,
      status: 'pending',
      description: params.description,
    });

    if (tx.kind === 'subscription') {
      const planId = normalizeSubscriptionPlanId(tx.packageId);
      recordPendingSubscriptionAttempt({
        uid: tx.uid,
        planId,
        amountKes: tx.amountKes,
        usdAmount: tx.usdAmount,
        currency: tx.currency,
        provider: tx.provider,
        reference: tx.reference,
        gatewayOrderId: tx.gatewayOrderId,
      });
    }

    return tx;
  });
}

export function getPaymentTransactionByReference(
  reference: string
): ServerPaymentTransactionRecord | undefined {
  if (!reference) return undefined;
  const row = getSqlDb()
    .prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
    .get(reference) as SqlRow | undefined;
  return row ? rowToPaymentTx(row) : undefined;
}

export function getPaymentTransactionByGatewayOrderId(
  gatewayOrderId: string
): ServerPaymentTransactionRecord | undefined {
  if (!gatewayOrderId) return undefined;
  const row = getSqlDb()
    .prepare('SELECT * FROM payment_transactions WHERE gateway_order_id = ? LIMIT 1')
    .get(gatewayOrderId) as SqlRow | undefined;
  return row ? rowToPaymentTx(row) : undefined;
}

export function markPaymentTransactionStatus(params: {
  reference: string;
  paymentStatus: 'pending' | 'failed' | 'cancelled';
  verificationStatus: 'unverified' | 'failed' | 'cancelled';
  failureReason?: string;
}): ServerPaymentTransactionRecord | null {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = db
      .prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;
    if (!row) return null;

    const current = rowToPaymentTx(row);
    // Never downgrade an already verified/processed transaction
    if (current.processed || current.paymentStatus === 'successful') {
      return current;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE payment_transactions
       SET payment_status = ?, verification_status = ?, failure_reason = ?, updated_at = ?
       WHERE reference = ?`
    ).run(
      params.paymentStatus,
      params.verificationStatus,
      params.failureReason ?? null,
      now,
      params.reference
    );

    db.prepare('UPDATE wallet_transactions SET status = ? WHERE reference = ?').run(
      params.paymentStatus,
      params.reference
    );

    if (current.kind === 'subscription' && params.paymentStatus === 'failed') {
      recordSubscriptionPaymentFailure({
        uid: current.uid,
        reference: current.reference,
        provider: current.provider,
        planId: normalizeSubscriptionPlanId(current.packageId),
        amountKes: current.amountKes,
        usdAmount: current.usdAmount,
        currency: current.currency,
        reason: params.failureReason || 'Subscription payment verification failed.',
      });
    }

    const updated = db
      .prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;
    return updated ? rowToPaymentTx(updated) : null;
  });
}

export function verifyAndCreditPaymentTransaction(params: {
  reference: string;
  uid: string;
  handle: string;
  provider: 'paystack' | 'paypal';
  kind: 'coin_package' | 'subscription';
  packageId?: string;
  baseCoins: number;
  bonusCoins: number;
  amountKes: number;
  usdAmount: number;
  currency?: string;
  gatewayAmount?: number;
  gatewayOrderId?: string;
  description?: string;
}): {
  duplicate: boolean;
  wallet: ServerWalletAccount;
  transaction: ServerPaymentTransactionRecord;
} {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const wallet = ensureServerWallet(params.uid, params.handle);
    const now = new Date().toISOString();

    const txRow = db
      .prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;

    if (txRow) {
      const existing = rowToPaymentTx(txRow);
      if (existing.processed) {
        recordSuspiciousActivity({
          uid: params.uid,
          handle: params.handle,
          type: 'duplicate_payment_attempt',
          severity: 'medium',
          detail: `Duplicate payment credit prevented for reference ${params.reference}`,
        });
        return { duplicate: true, wallet, transaction: existing };
      }
    }

    if (params.gatewayOrderId) {
      const gatewayDupRow = db
        .prepare(
          'SELECT * FROM payment_transactions WHERE gateway_order_id = ? AND processed = 1 LIMIT 1'
        )
        .get(params.gatewayOrderId) as SqlRow | undefined;
      if (gatewayDupRow) {
        const existingGatewayTx = rowToPaymentTx(gatewayDupRow);
        recordSuspiciousActivity({
          uid: params.uid,
          handle: params.handle,
          type: 'duplicate_payment_attempt',
          severity: 'medium',
          detail: `Duplicate payment credit prevented for gateway order ${params.gatewayOrderId}`,
        });
        return { duplicate: true, wallet, transaction: existingGatewayTx };
      }
    }

    const legacyCreditRow = db
      .prepare('SELECT * FROM payment_credits WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;
    if (legacyCreditRow) {
      if (txRow) {
        db.prepare(
          `UPDATE payment_transactions
           SET payment_status = 'successful', verification_status = 'verified', processed = 1, updated_at = ?
           WHERE reference = ?`
        ).run(now, params.reference);
      }
      recordSuspiciousActivity({
        uid: params.uid,
        handle: params.handle,
        type: 'duplicate_payment_attempt',
        severity: 'medium',
        detail: `Duplicate legacy credit prevented for reference ${params.reference}`,
      });
      const latestRow = db
        .prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
        .get(params.reference) as SqlRow | undefined;
      return {
        duplicate: true,
        wallet,
        transaction: latestRow
          ? rowToPaymentTx(latestRow)
          : {
              id: `ptx_${params.reference}`,
              uid: params.uid,
              provider: params.provider,
              reference: params.reference,
              gatewayOrderId: params.gatewayOrderId,
              kind: params.kind,
              packageId: params.packageId,
              amount: params.amountKes,
              currency: params.currency || 'KES',
              baseCoins: params.baseCoins,
              bonusCoins: params.bonusCoins,
              coinsPurchased: params.baseCoins + params.bonusCoins,
              amountKes: params.amountKes,
              usdAmount: params.usdAmount,
              paymentStatus: 'successful',
              verificationStatus: 'verified',
              processed: true,
              createdAt: now,
              updatedAt: now,
            },
      };
    }

    // Subscription purchases must NEVER credit purchased or promotional bonus coins.
    const cleanBase = params.kind === 'subscription' ? 0 : Math.max(0, Math.round(params.baseCoins));
    const cleanBonus = params.kind === 'subscription' ? 0 : Math.max(0, Math.round(params.bonusCoins));
    const totalCoins = cleanBase + cleanBonus;

    if (params.kind === 'coin_package') {
      wallet.purchasedCoins = Math.max(0, Math.round(wallet.purchasedCoins + cleanBase));
      wallet.bonusCoins = Math.max(0, Math.round(wallet.bonusCoins + cleanBonus));
      wallet.updatedAt = now;
      db.prepare(
        `UPDATE wallets SET purchased_coins = ?, bonus_coins = ?, updated_at = ? WHERE uid = ?`
      ).run(wallet.purchasedCoins, wallet.bonusCoins, wallet.updatedAt, wallet.uid);
    }

    db.prepare('INSERT OR IGNORE INTO verified_paystack_refs (ref, created_at) VALUES (?, ?)').run(
      params.reference,
      now
    );

    db.prepare(
      `INSERT OR IGNORE INTO payment_credits (
        reference, uid, provider, kind, package_id, purchased_vc, bonus_vc, amount_kes, usd_amount, status, created_at, reversed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.reference,
      params.uid,
      params.provider,
      params.kind,
      params.packageId ?? null,
      cleanBase,
      cleanBonus,
      roundCurrency4(params.amountKes),
      roundCurrency4(params.usdAmount),
      'verified',
      now,
      null
    );

    if (txRow) {
      db.prepare(
        `UPDATE payment_transactions
         SET payment_status = 'successful',
             verification_status = 'verified',
             processed = 1,
             gateway_order_id = COALESCE(gateway_order_id, ?),
             updated_at = ?
         WHERE reference = ?`
      ).run(params.gatewayOrderId ?? null, now, params.reference);
    } else {
      const txId = `ptx_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      db.prepare(
        `INSERT INTO payment_transactions (
          id, uid, provider, reference, gateway_order_id, kind, package_id, amount, currency,
          base_coins, bonus_coins, coins_purchased, amount_kes, usd_amount, payment_status,
          verification_status, processed, failure_reason, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        txId,
        params.uid,
        params.provider,
        params.reference,
        params.gatewayOrderId ?? null,
        params.kind,
        params.packageId ?? null,
        roundCurrency4(params.gatewayAmount ?? params.amountKes),
        (params.currency || 'KES').toUpperCase(),
        cleanBase,
        cleanBonus,
        totalCoins,
        roundCurrency4(params.amountKes),
        roundCurrency4(params.usdAmount),
        'successful',
        'verified',
        1,
        null,
        now,
        now
      );
    }

    const existingWtx = db
      .prepare('SELECT id FROM wallet_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;
    if (existingWtx) {
      db.prepare('UPDATE wallet_transactions SET status = ? WHERE reference = ?').run(
        'successful',
        params.reference
      );
    } else {
      insertWalletTransaction({
        uid: params.uid,
        transactionType: params.kind === 'subscription' ? 'subscription' : 'coin_purchase',
        amount: params.amountKes,
        currency: 'KES',
        coinAmount: cleanBase,
        bonusCoinAmount: cleanBonus,
        reference: params.reference,
        provider: params.provider,
        status: 'successful',
        description:
          params.description ||
          `Purchased ${cleanBase.toLocaleString()} coins${cleanBonus > 0 ? ` + ${cleanBonus.toLocaleString()} bonus` : ''} via ${params.provider.toUpperCase()}`,
      });
    }

    if (params.kind === 'subscription') {
      const resolvedPlan = normalizeSubscriptionPlanId(params.packageId);
      activateOrRenewSubscriptionFromVerifiedPayment({
        uid: params.uid,
        handle: params.handle,
        planId: resolvedPlan,
        provider: params.provider,
        reference: params.reference,
        gatewayOrderId: params.gatewayOrderId,
        amountKes: params.amountKes,
        usdAmount: params.usdAmount,
        currency: params.currency || 'KES',
        verifiedAt: now,
      });
    }

    const updatedTxRow = db
      .prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow;
    return {
      duplicate: false,
      wallet,
      transaction: rowToPaymentTx(updatedTxRow),
    };
  });
}

export function listUserPaymentTransactions(uid: string): ServerPaymentTransactionRecord[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM payment_transactions WHERE uid = ? ORDER BY created_at DESC LIMIT 200')
    .all(uid) as SqlRow[];
  return rows.map(rowToPaymentTx);
}

export function listUserWalletTransactions(uid: string): ServerWalletTransactionRecord[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM wallet_transactions WHERE uid = ? ORDER BY created_at DESC LIMIT 300')
    .all(uid) as SqlRow[];
  return rows.map(rowToWalletTx);
}

export function getCreatorEarningsSummary(uid: string, handle: string): EarningsSummary {
  const db = getSqlDb();
  const cfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
  const wallet = ensureServerWallet(uid, handle);
  const normHandle = (handle.startsWith('@') ? handle : `@${handle}`).toLowerCase();

  const giftRow = db
    .prepare(
      `SELECT
         COUNT(*) AS cnt,
         COALESCE(SUM(CASE WHEN funding_source = 'purchased' THEN creator_share_kes ELSE 0 END), 0) AS gift_income_kes
       FROM gift_transactions
       WHERE status = 'completed' AND (recipient_uid = ? OR lower(recipient_handle) = ?)`
    )
    .get(uid, normHandle) as SqlRow | undefined;

  const pendingWdRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM payout_receipts WHERE uid = ? AND status IN ('pending', 'under_review', 'processing', 'approved')`
    )
    .get(uid) as SqlRow | undefined;

  const giftIncomeKes = roundCurrency4(asNum(giftRow?.gift_income_kes, 0));

  return {
    totalEarningsKes: roundCurrency4(wallet.totalEarningsKes),
    availableEarningsKes: roundCurrency4(wallet.availableEarningsKes),
    pendingEarningsKes: roundCurrency4(wallet.pendingEarningsKes),
    withdrawnKes: roundCurrency4(wallet.withdrawnKes),
    giftIncomeKes,
    totalEarningsUsd: roundCurrency2(wallet.totalEarningsKes / kesPerUsd),
    availableEarningsUsd: roundCurrency2(wallet.availableEarningsKes / kesPerUsd),
    pendingEarningsUsd: roundCurrency2(wallet.pendingEarningsKes / kesPerUsd),
    withdrawnUsd: roundCurrency2(wallet.withdrawnKes / kesPerUsd),
    giftIncomeUsd: roundCurrency2(giftIncomeKes / kesPerUsd),
    giftsReceivedCount: asNum(giftRow?.cnt, 0),
    pendingWithdrawalsCount: asNum(pendingWdRow?.cnt, 0),
  };
}

export function getCreatorGiftDashboard(uid: string, handle: string): CreatorGiftDashboardData {
  const db = getSqlDb();
  const cfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
  const wallet = ensureServerWallet(uid, handle);
  const normHandle = (handle.startsWith('@') ? handle : `@${handle}`).toLowerCase();

  const rows = db
    .prepare(
      `SELECT * FROM gift_transactions
       WHERE status = 'completed' AND (recipient_uid = ? OR lower(recipient_handle) = ?)
       ORDER BY created_at DESC`
    )
    .all(uid, normHandle) as SqlRow[];

  const nowMs = Date.now();
  const dayCutoff = nowMs - 24 * 60 * 60 * 1000;
  const weekCutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
  const monthCutoff = nowMs - 30 * 24 * 60 * 60 * 1000;

  const emptyPeriod = (): GiftPeriodStats => ({
    giftsCount: 0,
    coinsEarned: 0,
    paidCoinsEarned: 0,
    bonusCoinsEarned: 0,
    creatorShareKes: 0,
    creatorShareUsd: 0,
    transactionsCount: 0,
  });

  const daily = emptyPeriod();
  const weekly = emptyPeriod();
  const monthly = emptyPeriod();

  let totalGiftsReceived = 0;
  let totalCoinsEarned = 0;
  let paidCoinsEarned = 0;
  let bonusCoinsEarned = 0;
  const giftHistory: ReceivedGiftRecord[] = [];

  for (const r of rows) {
    const g = rowToGiftTx(r);
    const createdMs = Date.parse(g.createdAt);
    const isPaid = g.fundingSource === 'purchased';

    totalGiftsReceived += g.quantity;
    totalCoinsEarned += g.costVc;
    if (isPaid) paidCoinsEarned += g.costVc;
    else bonusCoinsEarned += g.costVc;

    const addBucket = (b: GiftPeriodStats) => {
      b.giftsCount += g.quantity;
      b.coinsEarned += g.costVc;
      if (isPaid) b.paidCoinsEarned += g.costVc;
      else b.bonusCoinsEarned += g.costVc;
      b.creatorShareKes = roundCurrency4(b.creatorShareKes + g.creatorShareKes);
      b.creatorShareUsd = roundCurrency2(b.creatorShareKes / kesPerUsd);
      b.transactionsCount += 1;
    };

    if (!Number.isNaN(createdMs)) {
      if (createdMs >= dayCutoff) addBucket(daily);
      if (createdMs >= weekCutoff) addBucket(weekly);
      if (createdMs >= monthCutoff) addBucket(monthly);
    }

    if (giftHistory.length < 100) {
      giftHistory.push({
        id: g.id,
        senderHandle: g.senderHandle,
        recipientHandle: g.recipientHandle,
        giftId: g.giftId,
        giftName: g.giftName,
        emoji: g.emoji,
        quantity: g.quantity,
        costVc: g.costVc,
        grossKes: g.grossKes,
        creatorShareKes: g.creatorShareKes,
        platformShareKes: g.platformShareKes,
        fundingSource: g.fundingSource,
        contextType: g.contextType,
        createdAt: g.createdAt,
      });
    }
  }

  return {
    totalGiftsReceived,
    totalGiftEvents: rows.length,
    totalCoinsEarned,
    paidCoinsEarned,
    bonusCoinsEarned,
    pendingEarningsKes: roundCurrency4(wallet.pendingEarningsKes),
    availableEarningsKes: roundCurrency4(wallet.availableEarningsKes),
    totalEarningsKes: roundCurrency4(wallet.totalEarningsKes),
    withdrawnKes: roundCurrency4(wallet.withdrawnKes),
    pendingEarningsUsd: roundCurrency2(wallet.pendingEarningsKes / kesPerUsd),
    availableEarningsUsd: roundCurrency2(wallet.availableEarningsKes / kesPerUsd),
    totalEarningsUsd: roundCurrency2(wallet.totalEarningsKes / kesPerUsd),
    withdrawnUsd: roundCurrency2(wallet.withdrawnKes / kesPerUsd),
    stats: {
      daily,
      weekly,
      monthly,
    },
    giftHistory,
  };
}

export function reconcilePaymentCreditReversal(
  reference: string,
  action: 'refunded' | 'chargeback'
): { reconciled: boolean; credit?: ServerPaymentCreditRecord; wallet?: ServerWalletAccount } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const creditRow = db
      .prepare('SELECT * FROM payment_credits WHERE reference = ?')
      .get(reference) as SqlRow | undefined;
    if (!creditRow) {
      return { reconciled: false };
    }

    const credit = rowToPaymentCredit(creditRow);
    const walletRow = db
      .prepare('SELECT * FROM wallets WHERE uid = ?')
      .get(credit.uid) as SqlRow | undefined;
    const wallet = walletRow ? rowToWallet(walletRow) : undefined;

    if (credit.status === action) {
      return { reconciled: true, credit, wallet };
    }

    const nowIso = new Date().toISOString();
    credit.status = action;
    credit.reversedAt = nowIso;
    db.prepare('UPDATE payment_credits SET status = ?, reversed_at = ? WHERE reference = ?').run(
      credit.status,
      credit.reversedAt,
      credit.reference
    );

    if (wallet && credit.kind === 'coin_package') {
      wallet.purchasedCoins = Math.max(0, Math.round(wallet.purchasedCoins - credit.purchasedVc));
      wallet.bonusCoins = Math.max(0, Math.round(wallet.bonusCoins - credit.bonusVc));
      wallet.updatedAt = nowIso;
      db.prepare(
        'UPDATE wallets SET purchased_coins = ?, bonus_coins = ?, updated_at = ? WHERE uid = ?'
      ).run(wallet.purchasedCoins, wallet.bonusCoins, wallet.updatedAt, wallet.uid);
    }

    db.prepare(
      `UPDATE payment_transactions
       SET failure_reason = ?, updated_at = ?
       WHERE reference = ?`
    ).run(`Reconciled ${action} reversal`, nowIso, reference);

    recordSuspiciousActivity({
      uid: credit.uid,
      handle: wallet?.handle || credit.uid,
      type: 'refund_reversal',
      severity: action === 'chargeback' ? 'high' : 'medium',
      detail: `${action.toUpperCase()} reversal executed for ${reference} (${credit.purchasedVc} VC + ${credit.bonusVc} bonus VC)`,
    });

    if (credit.kind === 'subscription') {
      refundSubscriptionTransaction({
        reference,
        actorUid: 'provider_webhook',
        actorRole: 'provider_webhook',
        reason: `Automatic ${action} reversal for subscription transaction ${reference}`,
      });
    }

    return { reconciled: true, credit, wallet };
  });
}

export function sendAuthoritativeGift(params: {
  clientRequestId: string;
  senderUid: string;
  senderHandle: string;
  recipientUid?: string;
  recipientHandle: string;
  giftId: string;
  quantity: number;
  fundingSource: GiftFundingSource;
  contextType: 'video' | 'live' | 'profile';
  contextId: string;
}):
  | {
      ok: true;
      duplicate: boolean;
      giftEvent: ServerGiftTransaction;
      senderWallet: ServerWalletAccount;
      recipientWallet?: ServerWalletAccount;
    }
  | {
      ok: false;
      statusCode: number;
      error: string;
    } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const cleanReqId =
      typeof params.clientRequestId === 'string' ? params.clientRequestId.trim().slice(0, 120) : '';
    const effectiveClientRequestId =
      cleanReqId || `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const existingRow = cleanReqId
      ? (db
          .prepare(
            'SELECT * FROM gift_transactions WHERE sender_uid = ? AND client_request_id = ? LIMIT 1'
          )
          .get(params.senderUid, cleanReqId) as SqlRow | undefined)
      : undefined;

    const senderWallet = ensureServerWallet(params.senderUid, params.senderHandle);

    if (existingRow) {
      const existingTx = rowToGiftTx(existingRow);
      const rRow = db
        .prepare('SELECT * FROM wallets WHERE uid = ?')
        .get(existingTx.recipientUid) as SqlRow | undefined;
      return {
        ok: true,
        duplicate: true,
        giftEvent: existingTx,
        senderWallet,
        recipientWallet: rRow ? rowToWallet(rRow) : undefined,
      };
    }

    const senderAcctRow = db
      .prepare('SELECT account_status, age_verified FROM user_accounts WHERE uid = ?')
      .get(params.senderUid) as SqlRow | undefined;
    if (senderAcctRow && asStr(senderAcctRow.account_status) === 'suspended') {
      return { ok: false, statusCode: 403, error: 'Account is suspended from sending virtual gifts.' };
    }
    const isMinorAccount = Boolean(senderAcctRow && asNum(senderAcctRow.age_verified, 1) === 0);

    const normalizedRecipientHandle = params.recipientHandle.startsWith('@')
      ? params.recipientHandle
      : `@${params.recipientHandle}`;
    if (senderWallet.handle.toLowerCase() === normalizedRecipientHandle.toLowerCase()) {
      recordSuspiciousActivity({
        uid: params.senderUid,
        handle: senderWallet.handle,
        type: 'self_gift_attempt',
        severity: 'high',
        detail: `Blocked self-gifting attempt on gift ${params.giftId}`,
      });
      return { ok: false, statusCode: 400, error: 'Creators cannot send virtual gifts to themselves.' };
    }

    const catalog = getResolvedGiftCatalogue();
    const gift = catalog.find((g) => g.id === params.giftId && g.active);
    if (!gift) {
      return { ok: false, statusCode: 404, error: 'Gift item is unavailable or inactive.' };
    }

    const qty = Math.max(1, Math.min(99, Math.round(params.quantity || 1)));
    const totalVc = gift.costVc * qty;
    const cfg = getEconomyConfig();

    if (!cfg.giftsVisible) {
      return { ok: false, statusCode: 403, error: 'Virtual gifting is temporarily paused by Admin.' };
    }
    if (gift.costVc < cfg.minGiftVc) {
      return { ok: false, statusCode: 400, error: `Minimum gift price is ${cfg.minGiftVc} VC.` };
    }

    if (isMinorAccount) {
      const MINOR_MAX_GIFT_VC = 500;
      const MINOR_DAILY_LIMIT_VC = 500;
      if (
        gift.minorRestricted ||
        gift.category.toLowerCase().includes('luxury') ||
        gift.costVc > MINOR_MAX_GIFT_VC ||
        totalVc > MINOR_MAX_GIFT_VC
      ) {
        return {
          ok: false,
          statusCode: 403,
          error:
            'Minor accounts are restricted from luxury or high-value gifts (> 500 VC). Complete 18+ verification to unlock.',
        };
      }
      if (senderWallet.dailySpentVc + totalVc > MINOR_DAILY_LIMIT_VC) {
        return {
          ok: false,
          statusCode: 403,
          error: `Minor accounts have a ${MINOR_DAILY_LIMIT_VC} VC daily gifting safety limit.`,
        };
      }
    }

    if (senderWallet.dailySpentVc + totalVc > cfg.dailySpendingLimitVc) {
      return {
        ok: false,
        statusCode: 400,
        error: `Daily gifting limit (${cfg.dailySpendingLimitVc.toLocaleString()} VC) reached.`,
      };
    }

    if (
      cfg.monthlySpendingLimitVc &&
      senderWallet.monthlySpentVc + totalVc > cfg.monthlySpendingLimitVc
    ) {
      return {
        ok: false,
        statusCode: 400,
        error: `Monthly gifting limit (${cfg.monthlySpendingLimitVc.toLocaleString()} VC) reached.`,
      };
    }

    if (params.fundingSource === 'bonus') {
      if (senderWallet.bonusCoins < totalVc) {
        recordSuspiciousActivity({
          uid: params.senderUid,
          handle: senderWallet.handle,
          type: 'overspend_attempt',
          severity: 'low',
          detail: `Insufficient Promotional Bonus Coins for ${qty}x ${gift.name} (${totalVc} VC needed)`,
        });
        return { ok: false, statusCode: 400, error: 'Insufficient Promotional Bonus Coins balance.' };
      }
      senderWallet.bonusCoins -= totalVc;
      senderWallet.bonusSpendingVc += totalVc;
    } else {
      if (senderWallet.purchasedCoins < totalVc) {
        recordSuspiciousActivity({
          uid: params.senderUid,
          handle: senderWallet.handle,
          type: 'overspend_attempt',
          severity: 'medium',
          detail: `Insufficient Purchased Coins for ${qty}x ${gift.name} (${totalVc} VC needed)`,
        });
        return { ok: false, statusCode: 400, error: 'Insufficient Purchased Vybe Coins balance.' };
      }
      senderWallet.purchasedCoins -= totalVc;
      senderWallet.giftSpendingVc += totalVc;
    }

    const nowIso = new Date().toISOString();
    senderWallet.dailySpentVc += totalVc;
    senderWallet.monthlySpentVc += totalVc;
    senderWallet.updatedAt = nowIso;

    db.prepare(
      `UPDATE wallets
       SET purchased_coins = ?, bonus_coins = ?, gift_spending_vc = ?, bonus_spending_vc = ?,
           daily_spent_vc = ?, monthly_spent_vc = ?, updated_at = ?
       WHERE uid = ?`
    ).run(
      senderWallet.purchasedCoins,
      senderWallet.bonusCoins,
      senderWallet.giftSpendingVc,
      senderWallet.bonusSpendingVc,
      senderWallet.dailySpentVc,
      senderWallet.monthlySpentVc,
      senderWallet.updatedAt,
      senderWallet.uid
    );

    const split = calculateGiftCommission({
      unitCostVc: gift.costVc,
      publishedValuationKes: gift.kesValue,
      quantity: qty,
      fundingSource: params.fundingSource,
      config: cfg,
    });

    const recipientByUid = params.recipientUid
      ? (db.prepare('SELECT * FROM wallets WHERE uid = ?').get(params.recipientUid) as SqlRow | undefined)
      : undefined;
    let recipientWallet = recipientByUid
      ? rowToWallet(recipientByUid)
      : findWalletByHandle(normalizedRecipientHandle);

    const resolvedRecipientUid =
      recipientWallet?.uid ||
      params.recipientUid ||
      `creator_${normalizedRecipientHandle.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()}`;

    if (!recipientWallet) {
      recipientWallet = ensureServerWallet(resolvedRecipientUid, normalizedRecipientHandle);
    }

    const thirtySecAgoIso = new Date(Date.now() - 30_000).toISOString();
    const recentRow = db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM gift_transactions WHERE sender_uid = ? AND created_at >= ?'
      )
      .get(params.senderUid, thirtySecAgoIso) as SqlRow | undefined;
    const recentGiftCount = asNum(recentRow?.cnt, 0);
    if (recentGiftCount >= 15) {
      recordSuspiciousActivity({
        uid: params.senderUid,
        handle: senderWallet.handle,
        type: 'burst_gifting',
        severity: 'medium',
        detail: `High-velocity gifting detected (${recentGiftCount + 1} gifts in 30s)`,
      });
    }

    const giftEvent: ServerGiftTransaction = {
      id: `ge_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      clientRequestId: effectiveClientRequestId,
      senderUid: params.senderUid,
      senderHandle: senderWallet.handle,
      recipientUid: resolvedRecipientUid,
      recipientHandle: normalizedRecipientHandle,
      giftId: gift.id,
      giftName: gift.name,
      category: gift.category,
      emoji: gift.emoji,
      rarity: gift.rarity,
      quantity: qty,
      fundingSource: params.fundingSource,
      unitCostVc: gift.costVc,
      costVc: split.totalVc,
      grossKes: split.grossKes,
      usdValue: split.usdValue,
      creatorShareKes: split.creatorShareKes,
      platformShareKes: split.platformShareKes,
      contextType: params.contextType,
      contextId: params.contextId,
      status: 'completed',
      createdAt: nowIso,
    };

    if (params.fundingSource === 'purchased' && split.creatorShareKes > 0) {
      // Immutable ledger insert guarded by UNIQUE(source_ref_id) prevents ever crediting earnings twice
      const ledgerRes = db
        .prepare(
          `INSERT OR IGNORE INTO creator_earnings_ledger (
            id, uid, handle, source_type, source_ref_id, gift_id, gift_name, quantity,
            published_valuation_kes, gross_kes, creator_share_kes, platform_share_kes, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `cel_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          resolvedRecipientUid,
          normalizedRecipientHandle,
          'gift',
          giftEvent.id,
          gift.id,
          gift.name,
          qty,
          gift.kesValue,
          split.grossKes,
          split.creatorShareKes,
          split.platformShareKes,
          'credited',
          nowIso
        );

      if (Number(ledgerRes.changes ?? 0) > 0) {
        recipientWallet.totalEarningsKes = roundCurrency4(
          recipientWallet.totalEarningsKes + split.creatorShareKes
        );
        recipientWallet.availableEarningsKes = roundCurrency4(
          recipientWallet.availableEarningsKes + split.creatorShareKes
        );
        assertNonNegativeWallet(recipientWallet);
        recipientWallet.updatedAt = nowIso;
        db.prepare(
          `UPDATE wallets
           SET total_earnings_kes = ?, available_earnings_kes = ?, updated_at = ?
           WHERE uid = ?`
        ).run(
          recipientWallet.totalEarningsKes,
          recipientWallet.availableEarningsKes,
          recipientWallet.updatedAt,
          recipientWallet.uid
        );

        db.prepare(
          `INSERT OR IGNORE INTO platform_revenue_ledger (
            id, source_type, source_ref_id, creator_uid, gross_kes, platform_share_kes, fee_kes, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `prl_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          'gift_commission',
          giftEvent.id,
          resolvedRecipientUid,
          split.grossKes,
          split.platformShareKes,
          0,
          'credited',
          nowIso
        );

        const prevPlatformTotal = getPlatformSetting<number>('platform_commission_total_kes', 0);
        setPlatformSetting(
          'platform_commission_total_kes',
          roundCurrency4(prevPlatformTotal + split.platformShareKes)
        );
      }
    }

    db.prepare(
      `INSERT INTO gift_transactions (
        id, client_request_id, sender_uid, sender_handle, recipient_uid, recipient_handle,
        gift_id, gift_name, category, emoji, rarity, quantity, funding_source, unit_cost_vc,
        cost_vc, gross_kes, usd_value, creator_share_kes, platform_share_kes,
        context_type, context_id, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      giftEvent.id,
      giftEvent.clientRequestId,
      giftEvent.senderUid,
      giftEvent.senderHandle,
      giftEvent.recipientUid,
      giftEvent.recipientHandle,
      giftEvent.giftId,
      giftEvent.giftName,
      giftEvent.category,
      giftEvent.emoji,
      giftEvent.rarity,
      giftEvent.quantity,
      giftEvent.fundingSource,
      giftEvent.unitCostVc,
      giftEvent.costVc,
      giftEvent.grossKes,
      giftEvent.usdValue,
      giftEvent.creatorShareKes,
      giftEvent.platformShareKes,
      giftEvent.contextType,
      giftEvent.contextId,
      giftEvent.status,
      giftEvent.createdAt
    );

    insertWalletTransaction({
      uid: giftEvent.senderUid,
      transactionType: 'gift_sent',
      amount: giftEvent.grossKes,
      currency: 'KES',
      coinAmount: -giftEvent.costVc,
      bonusCoinAmount: 0,
      reference: giftEvent.id,
      provider: params.fundingSource === 'bonus' ? 'bonus_coins' : 'vybe_wallet',
      status: 'successful',
      description: `Sent ${qty}x ${gift.name} ${gift.emoji} to ${normalizedRecipientHandle}`,
    });

    insertWalletTransaction({
      uid: resolvedRecipientUid,
      transactionType: params.fundingSource === 'purchased' ? 'creator_earning' : 'gift_received',
      amount: giftEvent.creatorShareKes,
      currency: 'KES',
      coinAmount: 0,
      bonusCoinAmount: 0,
      reference: `${giftEvent.id}_rcpt`,
      provider: 'creator_split_70_30',
      status: 'successful',
      description:
        params.fundingSource === 'purchased'
          ? `Creator Earnings (70%): ${qty}x ${gift.name} from ${senderWallet.handle}`
          : `Gift Received (Bonus Coins): ${qty}x ${gift.name} from ${senderWallet.handle}`,
    });

    return {
      ok: true,
      duplicate: false,
      giftEvent,
      senderWallet,
      recipientWallet,
    };
  });
}

export function createCreatorWithdrawalRequest(params: {
  uid: string;
  handle: string;
  amountKes: number;
  channel: WithdrawalChannel;
  destination: string;
  channelDetails?: WithdrawalChannelDetails;
  clientRequestId?: string;
  ageVerifiedConfirmed?: boolean;
  providerMode?: ServerPayoutReceipt['providerMode'];
}): {
  ok: boolean;
  statusCode?: number;
  duplicate?: boolean;
  error?: string;
  receipt?: ServerPayoutReceipt;
  wallet?: ServerWalletAccount;
  auditLog?: WithdrawalAuditLog;
} {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const cfg = getEconomyConfig();
    const nowIso = new Date().toISOString();
    const cleanReqId =
      typeof params.clientRequestId === 'string' && params.clientRequestId.trim()
        ? params.clientRequestId.trim().slice(0, 120)
        : undefined;

    if (cleanReqId) {
      const existingReqRow = db
        .prepare('SELECT * FROM payout_receipts WHERE uid = ? AND client_request_id = ? LIMIT 1')
        .get(params.uid, cleanReqId) as SqlRow | undefined;
      if (existingReqRow) {
        const wRow = db.prepare('SELECT * FROM wallets WHERE uid = ?').get(params.uid) as SqlRow | undefined;
        return {
          ok: true,
          duplicate: true,
          receipt: rowToPayoutReceipt(existingReqRow),
          wallet: wRow ? rowToWallet(wRow) : undefined,
        };
      }
    }

    const acct = getUserAccountByUid(params.uid);
    if (acct && acct.accountStatus === 'suspended') {
      return { ok: false, statusCode: 403, error: 'Suspended accounts cannot request withdrawals.' };
    }
    const isAgeVerified = acct ? acct.ageVerified : Boolean(params.ageVerifiedConfirmed ?? true);
    if (!isAgeVerified) {
      return {
        ok: false,
        statusCode: 403,
        error: 'You must be 18+ age-verified before withdrawing creator earnings.',
      };
    }

    const kyc = getCreatorKycProfile(params.uid);
    if (cfg.requireKycForWithdrawal && kyc.kycStatus !== 'verified') {
      return {
        ok: false,
        statusCode: 403,
        error:
          kyc.kycStatus === 'pending'
            ? 'Your Creator KYC identity verification is pending Admin review before real-money withdrawals.'
            : 'Complete 18+ Creator KYC identity verification before withdrawing earnings.',
      };
    }

    const amountKes = roundCurrency2(Number(params.amountKes));
    const minKes = Math.max(50, Number(cfg.minWithdrawalKes ?? 500));
    const maxKes = Math.max(minKes, Number(cfg.maxWithdrawalKes ?? 500000));
    if (!Number.isFinite(amountKes) || amountKes < minKes) {
      return {
        ok: false,
        statusCode: 400,
        error: `Minimum withdrawal threshold is KES ${minKes.toLocaleString('en-US')}.`,
      };
    }
    if (amountKes > maxKes) {
      return {
        ok: false,
        statusCode: 400,
        error: `Maximum single withdrawal is KES ${maxKes.toLocaleString('en-US')}.`,
      };
    }

    const feeBreakdown = calculateWithdrawalFeeKes(amountKes, params.channel, cfg);
    if (feeBreakdown.netKes <= 0) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Withdrawal amount must exceed transaction fee so net payout is positive.',
      };
    }

    const wallet = ensureServerWallet(params.uid, params.handle);
    // Strict wallet separation: ONLY availableEarningsKes can ever be withdrawn. Purchased VC & Bonus VC are non-withdrawable.
    if (wallet.availableEarningsKes < amountKes) {
      return {
        ok: false,
        statusCode: 400,
        error: `Insufficient withdrawable Creator Earnings (Available: KES ${Math.floor(wallet.availableEarningsKes).toLocaleString()}). Purchased VC and Bonus VC are non-withdrawable.`,
      };
    }

    // Duplicate burst withdrawal guard (same destination + amount within 60s)
    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
    const recentDupRow = db
      .prepare(
        `SELECT id FROM payout_receipts
         WHERE uid = ? AND channel = ? AND destination = ? AND ABS(amount_kes - ?) < 0.01
           AND status IN ('pending', 'under_review', 'processing') AND created_at >= ?
         LIMIT 1`
      )
      .get(params.uid, params.channel, params.destination, amountKes, oneMinAgo) as SqlRow | undefined;
    if (recentDupRow) {
      recordSuspiciousActivity({
        uid: params.uid,
        handle: wallet.handle,
        type: 'duplicate_withdrawal_attempt',
        severity: 'medium',
        detail: `Duplicate KES ${amountKes} withdrawal blocked within 60s on ${params.channel}`,
      });
      return {
        ok: false,
        statusCode: 409,
        error: 'Duplicate withdrawal request detected. Please wait for your active request to be processed.',
      };
    }

    // Fraud risk evaluation
    const fraudFlags: string[] = [];
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const suspRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM suspicious_activities WHERE uid = ? AND created_at >= ?')
      .get(params.uid, sevenDaysAgo) as SqlRow | undefined;
    if (asNum(suspRow?.cnt, 0) > 0) {
      fraudFlags.push('recent_suspicious_activity_alert');
    }

    const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    const rapidInflowRow = db
      .prepare(
        `SELECT COALESCE(SUM(creator_share_kes), 0) AS recent_kes
         FROM creator_earnings_ledger
         WHERE uid = ? AND created_at >= ? AND status = 'credited'`
      )
      .get(params.uid, tenMinsAgo) as SqlRow | undefined;
    const rapidKes = asNum(rapidInflowRow?.recent_kes, 0);
    if (amountKes >= 2000 && rapidKes >= amountKes * 0.8) {
      fraudFlags.push('rapid_inflow_cashout_velocity');
    }

    const highThresholdKes = Number(cfg.requireAdminApprovalAboveKes ?? 10000);
    if (amountKes >= highThresholdKes) {
      fraudFlags.push('above_auto_threshold_review');
    }

    const openWdRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM payout_receipts WHERE uid = ? AND status IN ('pending', 'under_review', 'processing')`
      )
      .get(params.uid) as SqlRow | undefined;
    if (asNum(openWdRow?.cnt, 0) >= 3) {
      fraudFlags.push('multiple_concurrent_withdrawals');
    }

    const initialStatus: WithdrawalStatus = fraudFlags.length > 0 ? 'under_review' : 'pending';
    if (fraudFlags.includes('rapid_inflow_cashout_velocity') || fraudFlags.includes('recent_suspicious_activity_alert')) {
      recordSuspiciousActivity({
        uid: params.uid,
        handle: wallet.handle,
        type: 'withdrawal_fraud_review',
        severity: 'high',
        detail: `Withdrawal KES ${amountKes} flagged for review (${fraudFlags.join(', ')})`,
      });
    }

    wallet.availableEarningsKes = roundCurrency4(wallet.availableEarningsKes - amountKes);
    wallet.pendingEarningsKes = roundCurrency4(wallet.pendingEarningsKes + amountKes);
    assertNonNegativeWallet(wallet);
    wallet.updatedAt = nowIso;

    db.prepare(
      `UPDATE wallets
       SET available_earnings_kes = ?, pending_earnings_kes = ?, updated_at = ?
       WHERE uid = ?`
    ).run(wallet.availableEarningsKes, wallet.pendingEarningsKes, wallet.updatedAt, wallet.uid);

    const reference = `VYBWD_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const receipt = addPayoutReceipt({
      id: `wd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      uid: params.uid,
      reference,
      amountKes,
      feeKes: feeBreakdown.feeKes,
      netAmountKes: feeBreakdown.netKes,
      channel: params.channel,
      destination: params.destination.slice(0, 120),
      status: initialStatus,
      providerMode:
        params.providerMode ||
        (params.channel === 'paypal' ? 'paypal_payout' : 'paystack_transfer'),
      clientRequestId: cleanReqId,
      channelDetails: params.channelDetails,
      fraudFlags,
      kycSnapshot: {
        legalName: kyc.legalName || acct?.displayName || params.handle,
        idLast4: kyc.idLast4 || 'N/A',
        kycStatus: kyc.kycStatus,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    insertWalletTransaction({
      uid: params.uid,
      transactionType: 'withdrawal',
      amount: amountKes,
      currency: 'KES',
      coinAmount: 0,
      bonusCoinAmount: 0,
      reference,
      provider: params.channel,
      status: 'pending',
      description: `Creator withdrawal KES ${amountKes.toLocaleString()} (Fee: KES ${feeBreakdown.feeKes} · Net: KES ${feeBreakdown.netKes}) via ${params.channel.toUpperCase()}`,
    });

    const auditLog = appendWithdrawalAuditLog({
      withdrawalId: receipt.id,
      reference: receipt.reference,
      uid: params.uid,
      actorUid: params.uid,
      actorRole: 'creator',
      fromStatus: 'none',
      toStatus: initialStatus,
      note:
        fraudFlags.length > 0
          ? `Withdrawal queued Under Review (${fraudFlags.join(', ')})`
          : 'Withdrawal request submitted awaiting provider/admin processing',
      metadata: {
        amountKes,
        feeKes: feeBreakdown.feeKes,
        netAmountKes: feeBreakdown.netKes,
        channel: params.channel,
        fraudFlags,
      },
    });

    return { ok: true, duplicate: false, receipt, wallet, auditLog };
  });
}

export function reverseGiftTransactionsForWithdrawal(
  uid: string,
  amountKes: number,
  _channel: 'mpesa' | 'bank' | 'paypal',
  _destination: string,
  _reference: string
): { ok: boolean; error?: string; wallet?: ServerWalletAccount } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = db.prepare('SELECT * FROM wallets WHERE uid = ?').get(uid) as SqlRow | undefined;
    if (!row) {
      return { ok: false, error: 'Insufficient available creator earnings on server ledger.' };
    }
    const wallet = rowToWallet(row);
    if (wallet.availableEarningsKes < amountKes) {
      return { ok: false, error: 'Insufficient available creator earnings on server ledger.' };
    }
    wallet.availableEarningsKes = roundCurrency4(wallet.availableEarningsKes - amountKes);
    wallet.pendingEarningsKes = roundCurrency4(wallet.pendingEarningsKes + amountKes);
    assertNonNegativeWallet(wallet);
    wallet.updatedAt = new Date().toISOString();

    db.prepare(
      `UPDATE wallets
       SET available_earnings_kes = ?, pending_earnings_kes = ?, updated_at = ?
       WHERE uid = ?`
    ).run(wallet.availableEarningsKes, wallet.pendingEarningsKes, wallet.updatedAt, wallet.uid);

    return { ok: true, wallet };
  });
}

export function getCreatorEarningsDashboardData(
  uid: string,
  handle: string,
  providerFlags?: { paystackTransfersReady?: boolean; paypalPayoutsReady?: boolean }
): CreatorEarningsDashboardData {
  const db = getSqlDb();
  const cfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
  const acct = getUserAccountByUid(uid);
  const wallet = ensureServerWallet(uid, handle || acct?.handle || '@creator');
  const kyc = getCreatorKycProfile(uid);
  const normHandle = normalizeHandle(handle || acct?.handle || '');

  // Earnings grouped by gift from authoritative gift_transactions
  const giftGroups = db
    .prepare(
      `SELECT gift_id, gift_name, emoji,
              COUNT(*) AS gifts_count,
              COALESCE(SUM(quantity), 0) AS total_units,
              COALESCE(SUM(cost_vc), 0) AS total_vc,
              COALESCE(SUM(gross_kes), 0) AS gross_kes,
              COALESCE(SUM(creator_share_kes), 0) AS creator_share_kes,
              COALESCE(SUM(platform_share_kes), 0) AS platform_share_kes
       FROM gift_transactions
       WHERE status = 'completed' AND funding_source = 'purchased'
         AND (recipient_uid = ? OR lower(recipient_handle) = ?)
       GROUP BY gift_id, gift_name, emoji
       ORDER BY creator_share_kes DESC
       LIMIT 100`
    )
    .all(uid, normHandle) as SqlRow[];

  const earningsByGift: EarningsByGiftBreakdown[] = giftGroups.map((r) => ({
    giftId: asStr(r.gift_id),
    giftName: asStr(r.gift_name),
    emoji: asStr(r.emoji, '🎁'),
    giftsCount: asNum(r.gifts_count, 0),
    totalUnits: asNum(r.total_units, 0),
    totalCoinsVc: asNum(r.total_vc, 0),
    publishedGrossKes: roundCurrency2(asNum(r.gross_kes, 0)),
    creatorShareKes: roundCurrency2(asNum(r.creator_share_kes, 0)),
    platformShareKes: roundCurrency2(asNum(r.platform_share_kes, 0)),
  }));

  const ledgerRows = db
    .prepare(
      `SELECT * FROM creator_earnings_ledger
       WHERE uid = ? OR lower(handle) = ?
       ORDER BY created_at DESC LIMIT 120`
    )
    .all(uid, normHandle) as SqlRow[];
  const ledger: CreatorEarningsLedgerEntry[] = ledgerRows.map((r) => ({
    id: asStr(r.id),
    uid: asStr(r.uid),
    handle: asStr(r.handle),
    sourceType: asStr(r.source_type, 'gift') as CreatorEarningsLedgerEntry['sourceType'],
    sourceRefId: asStr(r.source_ref_id),
    giftId: asOptStr(r.gift_id),
    giftName: asOptStr(r.gift_name),
    quantity: asNum(r.quantity, 1),
    publishedValuationKes: roundCurrency2(asNum(r.published_valuation_kes, 0)),
    grossKes: roundCurrency2(asNum(r.gross_kes, 0)),
    creatorShareKes: roundCurrency2(asNum(r.creator_share_kes, 0)),
    platformShareKes: roundCurrency2(asNum(r.platform_share_kes, 0)),
    status: asStr(r.status, 'credited') === 'reversed' ? 'reversed' : 'credited',
    createdAt: asStr(r.created_at),
  }));

  const withdrawals: WithdrawalRecord[] = listPayoutReceiptsForUid(uid, false).map((r) => ({
    id: r.id,
    uid: r.uid,
    amountKes: r.amountKes,
    feeKes: r.feeKes,
    netAmountKes: r.netAmountKes,
    amountUsd: roundCurrency2(r.amountKes / kesPerUsd),
    channel: r.channel,
    destination: r.destination,
    channelDetails: r.channelDetails,
    status: r.status,
    reference: r.reference,
    providerMode: r.providerMode,
    providerReference: r.providerReference,
    providerStatus: r.providerStatus,
    fraudFlags: r.fraudFlags,
    reviewedByHandle: r.reviewedByHandle,
    reviewedAt: r.reviewedAt,
    failureReason: r.failureReason,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  const auditRows = db
    .prepare('SELECT * FROM withdrawal_audit_logs WHERE uid = ? ORDER BY created_at DESC LIMIT 100')
    .all(uid) as SqlRow[];
  const auditLogs: WithdrawalAuditLog[] = auditRows.map((r) => ({
    id: asStr(r.id),
    withdrawalId: asStr(r.withdrawal_id),
    reference: asStr(r.reference),
    uid: asStr(r.uid),
    actorUid: asStr(r.actor_uid),
    actorRole: asStr(r.actor_role),
    fromStatus: asStr(r.from_status),
    toStatus: asStr(r.to_status),
    note: asStr(r.note),
    createdAt: asStr(r.created_at),
  }));

  const minWithdrawalKes = Math.max(50, Number(cfg.minWithdrawalKes ?? 500));
  const paystackTransfersReady = Boolean(providerFlags?.paystackTransfersReady);
  const paypalPayoutsReady = Boolean(providerFlags?.paypalPayoutsReady);

  const complianceChecklist = [
    {
      id: 'age_18',
      label: '18+ Age Eligibility',
      met: kyc.ageVerified,
      detail: 'Creators must be at least 18 years old under Kenyan law and Vybe Connect Terms.',
    },
    {
      id: 'kyc_identity',
      label: 'Creator KYC Identity Verification',
      met: kyc.kycStatus === 'verified',
      detail:
        kyc.kycStatus === 'verified'
          ? `Verified legal name (${kyc.legalName}) · ID ending ${kyc.idLast4}`
          : 'Submit National ID / Passport details and pass compliance review before payout settlement.',
    },
    {
      id: 'provider_rails',
      label: 'Payment Provider Payout Approval',
      met: paystackTransfersReady || paypalPayoutsReady,
      detail:
        paystackTransfersReady || paypalPayoutsReady
          ? `Live payout rail enabled (${[paystackTransfersReady ? 'Paystack M-Pesa/Bank Transfers' : '', paypalPayoutsReady ? 'PayPal Payouts' : ''].filter(Boolean).join(' + ')})`
          : 'Auto-disbursement requires verified Paystack Transfers / PayPal Payouts merchant approval; queue requests undergo manual verified settlement.',
    },
    {
      id: 'kenya_regs',
      label: 'Kenyan Financial, CBK & Tax Compliance',
      met: kyc.kycStatus === 'verified' && acct?.accountStatus !== 'suspended',
      detail:
        'Subject to Central Bank of Kenya payment guidelines, AML screening, and applicable Kenya Revenue Authority reporting.',
    },
  ];

  return {
    wallet: {
      purchasedCoins: wallet.purchasedCoins,
      bonusCoins: wallet.bonusCoins,
      giftSpendingVc: wallet.giftSpendingVc,
      bonusSpendingVc: wallet.bonusSpendingVc,
      totalEarningsKes: roundCurrency2(wallet.totalEarningsKes),
      pendingEarningsKes: roundCurrency2(wallet.pendingEarningsKes),
      availableEarningsKes: roundCurrency2(wallet.availableEarningsKes),
      withdrawnKes: roundCurrency2(wallet.withdrawnKes),
    },
    kyc,
    earningsByGift,
    ledger,
    withdrawals,
    auditLogs,
    withdrawalConfig: {
      minWithdrawalKes,
      maxWithdrawalKes: Math.max(minWithdrawalKes, Number(cfg.maxWithdrawalKes ?? 500000)),
      mpesaFeeKes: Number(cfg.mpesaFeeKes ?? 25),
      bankFeeKes: Number(cfg.bankFeeKes ?? 100),
      paypalFeePercent: Number(cfg.paypalFeePercent ?? 2.5),
      autoPayoutsEnabled: Boolean(cfg.autoPayoutsEnabled),
      requireAdminApprovalAboveKes: Number(cfg.requireAdminApprovalAboveKes ?? 10000),
      requireKycForWithdrawal: Boolean(cfg.requireKycForWithdrawal ?? true),
      kesPerUsd,
      paystackTransfersReady,
      paypalPayoutsReady,
    },
    complianceChecklist,
  };
}

export function listAllWithdrawalAuditLogs(limit = 150): WithdrawalAuditLog[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM withdrawal_audit_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as SqlRow[];
  return rows.map((r) => ({
    id: asStr(r.id),
    withdrawalId: asStr(r.withdrawal_id),
    reference: asStr(r.reference),
    uid: asStr(r.uid),
    actorUid: asStr(r.actor_uid),
    actorRole: asStr(r.actor_role),
    fromStatus: asStr(r.from_status),
    toStatus: asStr(r.to_status),
    note: asStr(r.note),
    createdAt: asStr(r.created_at),
  }));
}

export function getGiftLeaderboard(period: 'live' | 'weekly' | 'monthly'): {
  topCreators: GiftLeaderboardEntry[];
  topSupporters: GiftLeaderboardEntry[];
} {
  const now = Date.now();
  const cutoffMs =
    period === 'live'
      ? now - 24 * 60 * 60 * 1000
      : period === 'weekly'
      ? now - 7 * 24 * 60 * 60 * 1000
      : now - 30 * 24 * 60 * 60 * 1000;
  const cutoffIso = new Date(cutoffMs).toISOString();

  const rows = getSqlDb()
    .prepare(
      `SELECT * FROM gift_transactions
       WHERE status = 'completed' AND created_at >= ?
       ORDER BY created_at ASC`
    )
    .all(cutoffIso) as SqlRow[];

  const creatorMap = new Map<
    string,
    { handle: string; totalVc: number; totalKes: number; giftsCount: number; topGiftName: string }
  >();
  const supporterMap = new Map<
    string,
    { handle: string; totalVc: number; totalKes: number; giftsCount: number; topGiftName: string }
  >();

  for (const row of rows) {
    const g = rowToGiftTx(row);

    const cKey = g.recipientHandle.toLowerCase();
    const prevC = creatorMap.get(cKey) ?? {
      handle: g.recipientHandle,
      totalVc: 0,
      totalKes: 0,
      giftsCount: 0,
      topGiftName: g.giftName,
    };
    prevC.totalVc += g.costVc;
    prevC.totalKes = roundCurrency4(prevC.totalKes + g.creatorShareKes);
    prevC.giftsCount += g.quantity;
    if (g.giftName) prevC.topGiftName = g.giftName;
    creatorMap.set(cKey, prevC);

    const sKey = g.senderHandle.toLowerCase();
    const prevS = supporterMap.get(sKey) ?? {
      handle: g.senderHandle,
      totalVc: 0,
      totalKes: 0,
      giftsCount: 0,
      topGiftName: g.giftName,
    };
    prevS.totalVc += g.costVc;
    prevS.totalKes = roundCurrency4(prevS.totalKes + g.grossKes);
    prevS.giftsCount += g.quantity;
    if (g.giftName) prevS.topGiftName = g.giftName;
    supporterMap.set(sKey, prevS);
  }

  const badgeForIndex = (idx: number) =>
    idx === 0
      ? 'Apex Crown'
      : idx === 1
      ? 'Royal Patron'
      : idx === 2
      ? 'Alpha Guardian'
      : 'Kingdom Supporter';

  const topCreators: GiftLeaderboardEntry[] = Array.from(creatorMap.values())
    .sort((a, b) => b.totalVc - a.totalVc)
    .slice(0, 15)
    .map((entry, idx) => ({
      rank: idx + 1,
      handle: entry.handle,
      totalVc: entry.totalVc,
      totalKes: entry.totalKes,
      topGiftName: entry.topGiftName,
      giftsCount: entry.giftsCount,
      badge: badgeForIndex(idx),
      period,
    }));

  const topSupporters: GiftLeaderboardEntry[] = Array.from(supporterMap.values())
    .sort((a, b) => b.totalVc - a.totalVc)
    .slice(0, 15)
    .map((entry, idx) => ({
      rank: idx + 1,
      handle: entry.handle,
      totalVc: entry.totalVc,
      totalKes: entry.totalKes,
      topGiftName: entry.topGiftName,
      giftsCount: entry.giftsCount,
      badge: badgeForIndex(idx),
      period,
    }));

  return { topCreators, topSupporters };
}

export function getAdminFinancialSummary() {
  const db = getSqlDb();

  const aggRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total_gifts_sent,
         COALESCE(SUM(CASE WHEN funding_source = 'purchased' THEN gross_kes ELSE 0 END), 0) AS total_gross_gift_kes,
         COALESCE(SUM(CASE WHEN funding_source = 'purchased' THEN creator_share_kes ELSE 0 END), 0) AS total_creator_earnings_kes,
         COALESCE(SUM(CASE WHEN funding_source = 'purchased' THEN platform_share_kes ELSE 0 END), 0) AS total_platform_commission_kes,
         COALESCE(SUM(CASE WHEN funding_source = 'bonus' THEN cost_vc ELSE 0 END), 0) AS total_bonus_vc_gifted
       FROM gift_transactions
       WHERE status = 'completed'`
    )
    .get() as SqlRow | undefined;

  const creditRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_kes ELSE 0 END), 0) AS verified_topups_kes,
         COALESCE(SUM(CASE WHEN status != 'verified' THEN amount_kes ELSE 0 END), 0) AS reversed_topups_kes,
         COUNT(CASE WHEN status = 'verified' THEN 1 END) AS verified_count
       FROM payment_credits`
    )
    .get() as SqlRow | undefined;

  const payTxRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total_payment_tx,
         COALESCE(SUM(CASE WHEN provider = 'paystack' THEN 1 ELSE 0 END), 0) AS paystack_count,
         COALESCE(SUM(CASE WHEN provider = 'paypal' THEN 1 ELSE 0 END), 0) AS paypal_count,
         COALESCE(SUM(CASE WHEN payment_status = 'successful' THEN 1 ELSE 0 END), 0) AS successful_count,
         COALESCE(SUM(CASE WHEN payment_status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count,
         COALESCE(SUM(CASE WHEN payment_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count,
         COALESCE(SUM(CASE WHEN payment_status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count,
         COALESCE(SUM(CASE WHEN payment_status = 'successful' THEN amount_kes ELSE 0 END), 0) AS successful_kes
       FROM payment_transactions`
    )
    .get() as SqlRow | undefined;

  const wdRow = db
    .prepare(
      `SELECT
         COUNT(CASE WHEN status IN ('pending', 'under_review', 'processing', 'approved') THEN 1 END) AS pending_wd_count,
         COALESCE(SUM(CASE WHEN status IN ('pending', 'under_review', 'processing', 'approved') THEN amount_kes ELSE 0 END), 0) AS pending_wd_kes
       FROM payout_receipts`
    )
    .get() as SqlRow | undefined;

  const userRow = db
    .prepare(
      `SELECT
         COUNT(*) AS registered_users,
         COALESCE(SUM(CASE WHEN account_status = 'suspended' THEN 1 ELSE 0 END), 0) AS suspended_users,
         COALESCE(SUM(CASE WHEN kyc_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_kyc_count
       FROM user_accounts`
    )
    .get() as SqlRow | undefined;

  const platformLedgerRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(platform_share_kes), 0) AS total_platform_share_kes,
         COALESCE(SUM(fee_kes), 0) AS total_fee_kes
       FROM platform_revenue_ledger
       WHERE status = 'credited'`
    )
    .get() as SqlRow | undefined;

  const suspCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM suspicious_activities')
    .get() as SqlRow | undefined;

  const recentGiftTransactions = (
    db.prepare('SELECT * FROM gift_transactions ORDER BY created_at DESC LIMIT 100').all() as SqlRow[]
  ).map(rowToGiftTx);

  const recentPaymentTransactions = (
    db.prepare('SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT 100').all() as SqlRow[]
  ).map(rowToPaymentTx);

  const suspiciousActivities = (
    db
      .prepare('SELECT * FROM suspicious_activities ORDER BY created_at DESC LIMIT 50')
      .all() as SqlRow[]
  ).map(rowToSuspiciousActivity);

  const successfulPaymentsCount = asNum(payTxRow?.successful_count, 0);
  const totalCoinPurchasesCount = Math.max(
    successfulPaymentsCount,
    asNum(creditRow?.verified_count, 0)
  );

  return {
    totalGiftsSent: asNum(aggRow?.total_gifts_sent, 0),
    totalGrossGiftKes: roundCurrency4(asNum(aggRow?.total_gross_gift_kes, 0)),
    totalCreatorEarningsKes: roundCurrency4(asNum(aggRow?.total_creator_earnings_kes, 0)),
    totalPlatformCommissionKes: roundCurrency4(asNum(aggRow?.total_platform_commission_kes, 0)),
    totalPlatformLedgerKes: roundCurrency2(asNum(platformLedgerRow?.total_platform_share_kes, 0)),
    totalWithdrawalFeesKes: roundCurrency2(asNum(platformLedgerRow?.total_fee_kes, 0)),
    totalBonusVcGifted: asNum(aggRow?.total_bonus_vc_gifted, 0),
    verifiedTopUpsKes: roundCurrency4(asNum(creditRow?.verified_topups_kes, 0)),
    reversedTopUpsKes: roundCurrency4(asNum(creditRow?.reversed_topups_kes, 0)),
    totalCoinPurchasesCount,
    paystackTxCount: asNum(payTxRow?.paystack_count, 0),
    paypalTxCount: asNum(payTxRow?.paypal_count, 0),
    successfulPaymentsCount,
    failedPaymentsCount: asNum(payTxRow?.failed_count, 0),
    pendingPaymentsCount: asNum(payTxRow?.pending_count, 0),
    cancelledPaymentsCount: asNum(payTxRow?.cancelled_count, 0),
    pendingWithdrawalsCount: asNum(wdRow?.pending_wd_count, 0),
    pendingWithdrawalsKes: roundCurrency4(asNum(wdRow?.pending_wd_kes, 0)),
    pendingKycCount: asNum(userRow?.pending_kyc_count, 0),
    registeredUsers: asNum(userRow?.registered_users, 0),
    suspendedUsers: asNum(userRow?.suspended_users, 0),
    suspiciousAlertsCount: asNum(suspCountRow?.cnt, 0),
    recentGiftTransactions,
    recentPaymentTransactions,
    suspiciousActivities,
    withdrawalAuditLogs: listAllWithdrawalAuditLogs(100),
  };
}

export function listAdminWithdrawalsOverview() {
  const db = getSqlDb();
  const withdrawals = listPayoutReceiptsForUid('', true);
  const auditLogs = listAllWithdrawalAuditLogs(200);
  const kycQueue = (
    db
      .prepare(
        `SELECT uid, handle, display_name, email, kyc_status, kyc_legal_name, kyc_id_last4, kyc_phone, kyc_country, kyc_submitted_at
         FROM user_accounts
         WHERE kyc_status IN ('pending', 'verified', 'rejected')
         ORDER BY kyc_submitted_at DESC LIMIT 100`
      )
      .all() as SqlRow[]
  ).map((r) => ({
    uid: asStr(r.uid),
    handle: asStr(r.handle),
    displayName: asStr(r.display_name),
    email: asStr(r.email),
    kycStatus: asStr(r.kyc_status, 'unverified'),
    legalName: asStr(r.kyc_legal_name),
    idLast4: asStr(r.kyc_id_last4),
    phone: asStr(r.kyc_phone),
    country: asStr(r.kyc_country, 'Kenya'),
    submittedAt: asOptStr(r.kyc_submitted_at),
  }));
  const platformRow = db
    .prepare(
      `SELECT COALESCE(SUM(platform_share_kes), 0) AS shares, COALESCE(SUM(fee_kes), 0) AS fees
       FROM platform_revenue_ledger WHERE status = 'credited'`
    )
    .get() as SqlRow | undefined;

  return {
    withdrawals,
    auditLogs,
    kycQueue,
    platformRevenueKes: roundCurrency2(asNum(platformRow?.shares, 0)),
    withdrawalFeesKes: roundCurrency2(asNum(platformRow?.fees, 0)),
  };
}

export function listGiftTransactionsForUser(uid: string, handle: string): ServerGiftTransaction[] {
  const norm = (handle.startsWith('@') ? handle : `@${handle}`).toLowerCase();
  const rows = getSqlDb()
    .prepare(
      `SELECT * FROM gift_transactions
       WHERE sender_uid = ? OR recipient_uid = ? OR lower(recipient_handle) = ?
       ORDER BY created_at DESC LIMIT 1000`
    )
    .all(uid, uid, norm) as SqlRow[];
  return rows.map(rowToGiftTx);
}

export function createServerSocialPost(input: {
  id?: string;
  authorUid: string;
  authorHandle: string;
  authorName: string;
  authorAvatarUrl?: string;
  caption: string;
  sound?: string;
  soundId?: string;
  soundStartSec?: number;
  soundEndSec?: number;
  videoVolume?: number;
  musicVolume?: number;
  visualTag?: string;
  themeIndex?: number;
  mediaUrl?: string;
  posterUrl?: string;
  mediaType?: 'image' | 'video';
  isPrivate?: boolean;
  category: string;
  hashtags?: string[];
}): ServerSocialPostRecord {
  const safeVideoVolume =
    typeof input.videoVolume === 'number' && Number.isFinite(input.videoVolume)
      ? Math.max(0, Math.min(1, input.videoVolume))
      : 1;
  const safeMusicVolume =
    typeof input.musicVolume === 'number' && Number.isFinite(input.musicVolume)
      ? Math.max(0, Math.min(1, input.musicVolume))
      : 0.8;
  const safeStartSec =
    typeof input.soundStartSec === 'number' && Number.isFinite(input.soundStartSec)
      ? Math.max(0, input.soundStartSec)
      : 0;
  const safeEndSec =
    typeof input.soundEndSec === 'number' && Number.isFinite(input.soundEndSec)
      ? Math.max(0, input.soundEndSec)
      : 0;
  const post: ServerSocialPostRecord = {
    id: input.id || `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    authorUid: input.authorUid,
    authorHandle: input.authorHandle,
    authorName: input.authorName,
    authorAvatarUrl: input.authorAvatarUrl?.slice(0, 250_000),
    caption: input.caption.slice(0, 300),
    sound: input.sound?.slice(0, 120),
    soundId: input.soundId?.slice(0, 64),
    soundStartSec: safeStartSec,
    soundEndSec: safeEndSec,
    videoVolume: safeVideoVolume,
    musicVolume: safeMusicVolume,
    visualTag: input.visualTag?.slice(0, 80),
    themeIndex: typeof input.themeIndex === 'number' ? input.themeIndex : 0,
    mediaUrl: input.mediaUrl?.slice(0, 500),
    posterUrl: input.posterUrl?.slice(0, 500000),
    mediaType: input.mediaType,
    isPrivate: Boolean(input.isPrivate),
    category: input.category.slice(0, 40),
    hashtags: Array.isArray(input.hashtags) ? input.hashtags.slice(0, 10) : [],
    likes: 0,
    views: 0,
    reposts: 0,
    comments: [],
    createdAt: new Date().toISOString(),
  };

  getSqlDb()
    .prepare(
      `INSERT INTO social_posts (
        id, author_uid, author_handle, author_name, author_avatar_url, caption, sound,
        sound_id, sound_start_sec, sound_end_sec, video_volume, music_volume,
        visual_tag, theme_index, media_url, poster_url, media_type, is_private, category, hashtags_json, likes, views, reposts, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        author_uid = excluded.author_uid,
        author_handle = excluded.author_handle,
        author_name = excluded.author_name,
        author_avatar_url = COALESCE(excluded.author_avatar_url, social_posts.author_avatar_url),
        caption = excluded.caption,
        sound = excluded.sound,
        sound_id = COALESCE(excluded.sound_id, social_posts.sound_id),
        sound_start_sec = excluded.sound_start_sec,
        sound_end_sec = excluded.sound_end_sec,
        video_volume = excluded.video_volume,
        music_volume = excluded.music_volume,
        visual_tag = excluded.visual_tag,
        theme_index = excluded.theme_index,
        media_url = excluded.media_url,
        poster_url = excluded.poster_url,
        media_type = excluded.media_type,
        is_private = excluded.is_private,
        category = excluded.category,
        hashtags_json = excluded.hashtags_json`
    )
    .run(
      post.id,
      post.authorUid,
      post.authorHandle,
      post.authorName,
      post.authorAvatarUrl ?? null,
      post.caption,
      post.sound ?? null,
      post.soundId ?? null,
      post.soundStartSec ?? 0,
      post.soundEndSec ?? 0,
      post.videoVolume ?? 1,
      post.musicVolume ?? 0.8,
      post.visualTag ?? null,
      post.themeIndex ?? 0,
      post.mediaUrl ?? null,
      post.posterUrl ?? null,
      post.mediaType ?? null,
      post.isPrivate ? 1 : 0,
      post.category,
      JSON.stringify(post.hashtags),
      post.likes,
      post.views,
      post.reposts ?? 0,
      post.createdAt
    );

  return post;
}

export function interactServerSocialPost(
  postId: string,
  action: 'like' | 'view' | 'comment' | 'repost',
  userHandle?: string,
  commentText?: string
): ServerSocialPostRecord | null {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const existing = db
      .prepare('SELECT * FROM social_posts WHERE id = ?')
      .get(postId) as SqlRow | undefined;
    if (!existing) return null;

    if (action === 'like') {
      db.prepare('UPDATE social_posts SET likes = likes + 1 WHERE id = ?').run(postId);
    } else if (action === 'view') {
      db.prepare('UPDATE social_posts SET views = views + 1 WHERE id = ?').run(postId);
    } else if (action === 'repost') {
      db.prepare('UPDATE social_posts SET reposts = reposts + 1 WHERE id = ?').run(postId);
    } else if (action === 'comment' && commentText?.trim()) {
      db.prepare(
        `INSERT INTO post_comments (id, post_id, user_handle, text, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        postId,
        userHandle || '@member',
        commentText.trim().slice(0, 500),
        new Date().toISOString()
      );
    }

    const updatedRow = db
      .prepare(
        `SELECT p.*, NULLIF(u.avatar_url, '') AS account_avatar_url
         FROM social_posts p
         LEFT JOIN user_accounts u ON u.uid = p.author_uid
         WHERE p.id = ?`
      )
      .get(postId) as SqlRow | undefined;
    if (!updatedRow) return null;

    const cmtRows = db
      .prepare('SELECT * FROM post_comments WHERE post_id = ? ORDER BY created_at ASC')
      .all(postId) as SqlRow[];
    const comments = cmtRows.map((c) => ({
      id: asStr(c.id),
      userHandle: asStr(c.user_handle),
      text: asStr(c.text),
      createdAt: asStr(c.created_at),
    }));

    return rowToSocialPost(updatedRow, comments);
  });
}

export function listServerSocialPosts(): ServerSocialPostRecord[] {
  const db = getSqlDb();
  const postRows = db
    .prepare(
      `SELECT p.*, NULLIF(u.avatar_url, '') AS account_avatar_url
       FROM social_posts p
       LEFT JOIN user_accounts u ON u.uid = p.author_uid
       ORDER BY p.created_at DESC
       LIMIT 1000`
    )
    .all() as SqlRow[];
  if (postRows.length === 0) return [];

  const postIds = postRows.map((p) => asStr(p.id));
  const placeholders = postIds.map(() => '?').join(',');
  const cmtRows = db
    .prepare(
      `SELECT * FROM post_comments WHERE post_id IN (${placeholders}) ORDER BY created_at ASC`
    )
    .all(...(postIds as SQLInputValue[])) as SqlRow[];

  const commentsByPost = new Map<
    string,
    Array<{ id: string; userHandle: string; text: string; createdAt: string }>
  >();
  for (const c of cmtRows) {
    const pid = asStr(c.post_id);
    const list = commentsByPost.get(pid) ?? [];
    list.push({
      id: asStr(c.id),
      userHandle: asStr(c.user_handle),
      text: asStr(c.text),
      createdAt: asStr(c.created_at),
    });
    commentsByPost.set(pid, list);
  }

  return postRows.map((row) => rowToSocialPost(row, commentsByPost.get(asStr(row.id)) ?? []));
}

export interface ServerCreatorProfileResult {
  uid: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl?: string;
  coverUrl?: string;
  location?: string;
  websiteUrl?: string;
  socialLink?: string;
  verified: boolean;
  interests: string[];
  followersCount: number;
  followingCount: number;
  likesCount: number;
  isFollowed: boolean;
  posts: ServerSocialPostRecord[];
}

export function getServerCreatorProfile(input: {
  uid?: string;
  handle?: string;
  viewerUid?: string;
}): ServerCreatorProfileResult | null {
  const db = getSqlDb();
  const rawUid = String(input.uid || '').trim();
  const rawHandle = String(input.handle || '').trim();
  const normalizedHandle = rawHandle
    ? rawHandle.startsWith('@')
      ? rawHandle
      : `@${rawHandle}`
    : '';

  let acctRow: SqlRow | undefined;
  if (rawUid) {
    acctRow = db
      .prepare('SELECT * FROM user_accounts WHERE uid = ? LIMIT 1')
      .get(rawUid) as SqlRow | undefined;
  }
  if (!acctRow && normalizedHandle) {
    acctRow = db
      .prepare('SELECT * FROM user_accounts WHERE lower(handle) = ? LIMIT 1')
      .get(normalizedHandle.toLowerCase()) as SqlRow | undefined;
  }

  const acct = acctRow ? rowToUserAccount(acctRow) : undefined;
  const resolvedUid = acct?.uid || rawUid;
  const resolvedHandle = acct?.handle || normalizedHandle;

  const postRows = (
    resolvedUid && resolvedHandle
      ? db
          .prepare(
            `SELECT p.*, NULLIF(u.avatar_url, '') AS account_avatar_url
             FROM social_posts p
             LEFT JOIN user_accounts u ON u.uid = p.author_uid
             WHERE p.is_private = 0
               AND (p.author_uid = ? OR lower(p.author_handle) = ?)
             ORDER BY p.created_at DESC
             LIMIT 200`
          )
          .all(resolvedUid, resolvedHandle.toLowerCase())
      : resolvedUid
      ? db
          .prepare(
            `SELECT p.*, NULLIF(u.avatar_url, '') AS account_avatar_url
             FROM social_posts p
             LEFT JOIN user_accounts u ON u.uid = p.author_uid
             WHERE p.is_private = 0 AND p.author_uid = ?
             ORDER BY p.created_at DESC
             LIMIT 200`
          )
          .all(resolvedUid)
      : resolvedHandle
      ? db
          .prepare(
            `SELECT p.*, NULLIF(u.avatar_url, '') AS account_avatar_url
             FROM social_posts p
             LEFT JOIN user_accounts u ON u.uid = p.author_uid
             WHERE p.is_private = 0 AND lower(p.author_handle) = ?
             ORDER BY p.created_at DESC
             LIMIT 200`
          )
          .all(resolvedHandle.toLowerCase())
      : []
  ) as SqlRow[];

  if (!acct && postRows.length === 0) {
    return null;
  }

  const postIds = postRows.map((p) => asStr(p.id));
  const commentsByPost = new Map<
    string,
    Array<{ id: string; userHandle: string; text: string; createdAt: string }>
  >();
  if (postIds.length > 0) {
    const placeholders = postIds.map(() => '?').join(',');
    const cmtRows = db
      .prepare(
        `SELECT * FROM post_comments WHERE post_id IN (${placeholders}) ORDER BY created_at ASC`
      )
      .all(...(postIds as SQLInputValue[])) as SqlRow[];
    for (const c of cmtRows) {
      const pid = asStr(c.post_id);
      const list = commentsByPost.get(pid) ?? [];
      list.push({
        id: asStr(c.id),
        userHandle: asStr(c.user_handle),
        text: asStr(c.text),
        createdAt: asStr(c.created_at),
      });
      commentsByPost.set(pid, list);
    }
  }

  const posts = postRows.map((row) =>
    rowToSocialPost(row, commentsByPost.get(asStr(row.id)) ?? [])
  );
  const firstPost = posts[0];
  const finalHandle = acct?.handle || firstPost?.authorHandle || resolvedHandle;
  const finalUid = acct?.uid || firstPost?.authorUid || resolvedUid || finalHandle;
  const finalName =
    acct?.displayName || firstPost?.authorName || finalHandle.replace(/^@/, '') || 'Vybe Creator';

  const followRow = finalHandle
    ? (db
        .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE lower(target_handle) = ?')
        .get(finalHandle.toLowerCase()) as SqlRow | undefined)
    : undefined;
  const followingRow = finalUid
    ? (db
        .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE follower_uid = ?')
        .get(finalUid) as SqlRow | undefined)
    : undefined;
  const viewerFollowRow =
    input.viewerUid && finalHandle
      ? (db
          .prepare(
            'SELECT 1 AS ok FROM follows WHERE follower_uid = ? AND lower(target_handle) = ? LIMIT 1'
          )
          .get(input.viewerUid, finalHandle.toLowerCase()) as SqlRow | undefined)
      : undefined;

  const likesCount = posts.reduce((sum, p) => sum + Math.max(0, p.likes || 0), 0);
  const followersCount = Math.max(asNum(followRow?.cnt, 0), acct?.followersCount ?? 0);
  const followingCount = Math.max(asNum(followingRow?.cnt, 0), acct?.followingCount ?? 0);

  return {
    uid: finalUid,
    handle: finalHandle,
    displayName: finalName,
    bio: acct?.bio || '',
    avatarUrl: acct?.avatarUrl || firstPost?.authorAvatarUrl || undefined,
    coverUrl: acct?.coverUrl || undefined,
    location: acct?.location || undefined,
    websiteUrl: acct?.websiteUrl || undefined,
    socialLink: acct?.socialLink || undefined,
    verified: Boolean(acct?.verified),
    interests: acct?.interests ?? [],
    followersCount,
    followingCount,
    likesCount,
    isFollowed: Boolean(viewerFollowRow),
    posts,
  };
}

export function createServerFollow(followerUid: string, targetHandle: string): { created: boolean } {
  const db = getSqlDb();
  const norm = targetHandle.toLowerCase();
  const existing = db
    .prepare(
      'SELECT 1 AS ok FROM follows WHERE follower_uid = ? AND lower(target_handle) = ? LIMIT 1'
    )
    .get(followerUid, norm) as SqlRow | undefined;
  if (existing) return { created: false };

  db.prepare(
    'INSERT INTO follows (follower_uid, target_handle, created_at) VALUES (?, ?, ?)'
  ).run(followerUid, targetHandle, new Date().toISOString());
  return { created: true };
}

export function listServerFollows(followerUid: string): string[] {
  const rows = getSqlDb()
    .prepare('SELECT target_handle FROM follows WHERE follower_uid = ? ORDER BY created_at ASC')
    .all(followerUid) as SqlRow[];
  return rows.map((r) => asStr(r.target_handle));
}

export function getServerFollowStats(
  uid: string,
  userHandle?: string
): {
  followedHandles: string[];
  followerHandles: string[];
  followingCount: number;
  followersCount: number;
} {
  const db = getSqlDb();
  const followedHandles = listServerFollows(uid);
  const acctRow = db
    .prepare('SELECT handle, followers_count FROM user_accounts WHERE uid = ? LIMIT 1')
    .get(uid) as SqlRow | undefined;
  const resolvedHandle = (userHandle || asStr(acctRow?.handle)).trim();
  const followerRows = resolvedHandle
    ? (db
        .prepare(
          `SELECT f.follower_uid, u.handle AS follower_handle
           FROM follows f
           LEFT JOIN user_accounts u ON u.uid = f.follower_uid
           WHERE lower(f.target_handle) = ?
           ORDER BY f.created_at DESC`
        )
        .all(resolvedHandle.toLowerCase()) as SqlRow[])
    : [];
  const followerHandles = Array.from(
    new Set(
      followerRows
        .map((r) => {
          const handle = asStr(r.follower_handle);
          if (handle) return handle;
          const fUid = asStr(r.follower_uid);
          return fUid ? `@user_${fUid.slice(0, 8)}` : '';
        })
        .filter(Boolean)
    )
  );
  const storedFollowers = asNum(acctRow?.followers_count, 0);
  return {
    followedHandles,
    followerHandles,
    followingCount: followedHandles.length,
    followersCount: Math.max(followerHandles.length, storedFollowers),
  };
}

export function toggleServerFollow(
  followerUid: string,
  targetHandle: string,
  desiredFollowing?: boolean
): {
  following: boolean;
  followedHandles: string[];
  followingCount: number;
  targetFollowersCount: number;
} {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const cleanHandle = targetHandle.trim().slice(0, 60);
    const norm = cleanHandle.toLowerCase();
    const nowIso = new Date().toISOString();

    const existingRow = db
      .prepare(
        'SELECT target_handle FROM follows WHERE follower_uid = ? AND lower(target_handle) = ? LIMIT 1'
      )
      .get(followerUid, norm) as SqlRow | undefined;
    const isCurrentlyFollowing = Boolean(existingRow);
    const shouldFollow =
      typeof desiredFollowing === 'boolean' ? desiredFollowing : !isCurrentlyFollowing;

    if (!shouldFollow && isCurrentlyFollowing) {
      db.prepare('DELETE FROM follows WHERE follower_uid = ? AND lower(target_handle) = ?').run(
        followerUid,
        norm
      );
    } else if (shouldFollow && !isCurrentlyFollowing) {
      db.prepare(
        'INSERT INTO follows (follower_uid, target_handle, created_at) VALUES (?, ?, ?)'
      ).run(followerUid, cleanHandle, nowIso);
    }

    const cntRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE follower_uid = ?')
      .get(followerUid) as SqlRow | undefined;
    const followingCount = asNum(cntRow?.cnt, 0);
    db.prepare('UPDATE user_accounts SET following_count = ?, updated_at = ? WHERE uid = ?').run(
      followingCount,
      nowIso,
      followerUid
    );

    const targetFollowerRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE lower(target_handle) = ?')
      .get(norm) as SqlRow | undefined;
    const targetFollowersCount = asNum(targetFollowerRow?.cnt, 0);
    db.prepare(
      'UPDATE user_accounts SET followers_count = ?, updated_at = ? WHERE lower(handle) = ?'
    ).run(targetFollowersCount, nowIso, norm);

    return {
      following: shouldFollow,
      followedHandles: listServerFollows(followerUid),
      followingCount,
      targetFollowersCount,
    };
  });
}

export function createServerDirectMessage(input: {
  threadId: string;
  senderUid: string;
  senderHandle: string;
  recipientHandle: string;
  text: string;
  messageType?: DirectMessageType;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  clientRequestId?: string;
}): ServerDirectMessageRecord {
  const db = getSqlDb();
  const cleanClientReqId = input.clientRequestId
    ? String(input.clientRequestId).trim().slice(0, 80)
    : undefined;
  if (cleanClientReqId) {
    const existing = db
      .prepare(
        'SELECT * FROM direct_messages WHERE sender_uid = ? AND client_request_id = ? LIMIT 1'
      )
      .get(input.senderUid, cleanClientReqId) as SqlRow | undefined;
    if (existing) {
      return rowToDirectMessage(existing);
    }
  }

  const safeMediaUrl = sanitizeChatMediaUrl(input.mediaUrl);
  const safeFileName = input.fileName
    ? path
        .basename(String(input.fileName).replace(/\\/g, '/'))
        .replace(/[\u0000-\u001f\u007f]/g, '_')
        .slice(0, 160)
    : undefined;
  const safeMimeType = input.mimeType
    ? String(input.mimeType).split(';')[0].trim().toLowerCase().slice(0, 120)
    : undefined;
  const safeFileSize =
    typeof input.fileSize === 'number' && Number.isFinite(input.fileSize) && input.fileSize >= 0
      ? Math.min(25 * 1024 * 1024, Math.round(input.fileSize))
      : undefined;
  const safeDuration =
    typeof input.durationSec === 'number' &&
    Number.isFinite(input.durationSec) &&
    input.durationSec >= 0
      ? Math.min(3600, Math.round(input.durationSec * 100) / 100)
      : undefined;

  const msg: ServerDirectMessageRecord = {
    id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    threadId: input.threadId.slice(0, 80),
    senderUid: input.senderUid,
    senderHandle: input.senderHandle.slice(0, 60),
    recipientHandle: input.recipientHandle.slice(0, 60),
    text: input.text.slice(0, 1000),
    messageType: normalizeDirectMessageType(input.messageType),
    mediaUrl: safeMediaUrl,
    mimeType: safeMimeType,
    fileName: safeFileName,
    fileSize: safeFileSize,
    durationSec: safeDuration,
    clientRequestId: cleanClientReqId,
    createdAt: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO direct_messages (
      id, thread_id, sender_uid, sender_handle, recipient_handle, text,
      message_type, media_url, mime_type, file_name, file_size, duration_sec, client_request_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    msg.id,
    msg.threadId,
    msg.senderUid,
    msg.senderHandle,
    msg.recipientHandle,
    msg.text,
    msg.messageType,
    msg.mediaUrl ?? null,
    msg.mimeType ?? null,
    msg.fileName ?? null,
    msg.fileSize ?? null,
    msg.durationSec ?? null,
    msg.clientRequestId ?? null,
    msg.createdAt
  );
  return msg;
}

export function listServerDirectMessages(threadId: string): ServerDirectMessageRecord[] {
  const rows = getSqlDb()
    .prepare('SELECT * FROM direct_messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 2000')
    .all(threadId) as SqlRow[];
  return rows.map(rowToDirectMessage);
}

export function listAllServerDirectMessagesForUser(
  uid: string,
  handle: string
): ServerDirectMessageRecord[] {
  const normHandle = handle.trim().toLowerCase();
  const rows = normHandle
    ? (getSqlDb()
        .prepare(
          `SELECT * FROM direct_messages
           WHERE sender_uid = ?
              OR lower(sender_handle) = ?
              OR lower(recipient_handle) = ?
              OR thread_id = 'grp-builders'
              OR (thread_id LIKE 'grp-%' AND thread_id IN (
                SELECT DISTINCT thread_id FROM direct_messages WHERE sender_uid = ? OR lower(sender_handle) = ?
              ))
           ORDER BY created_at DESC LIMIT 2000`
        )
        .all(uid, normHandle, normHandle, uid, normHandle) as SqlRow[])
    : (getSqlDb()
        .prepare(
          `SELECT * FROM direct_messages
           WHERE sender_uid = ?
              OR thread_id = 'grp-builders'
              OR (thread_id LIKE 'grp-%' AND thread_id IN (
                SELECT DISTINCT thread_id FROM direct_messages WHERE sender_uid = ?
              ))
           ORDER BY created_at DESC LIMIT 2000`
        )
        .all(uid, uid) as SqlRow[]);
  return rows.map(rowToDirectMessage);
}

export function hashSecurityPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecurityPinHash(pin: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(pin, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function getBiometricProfileRecord(
  uid: string
): ServerBiometricSecurityProfile | undefined {
  const row = getSqlDb()
    .prepare('SELECT * FROM biometric_profiles WHERE uid = ?')
    .get(uid) as SqlRow | undefined;
  return row ? rowToBiometricProfile(row) : undefined;
}

export function getPublicBiometricStatus(uid: string): ServerBiometricPublicStatus {
  const record = getBiometricProfileRecord(uid);
  if (!record) {
    return {
      enabled: false,
      hasPasskey: false,
      hasPin: false,
      protectLogin: false,
      protectDeposit: false,
      protectWithdrawal: false,
    };
  }
  return {
    enabled: Boolean(record.enabled && (record.credentialId || record.pinHash)),
    hasPasskey: Boolean(record.credentialId),
    hasPin: Boolean(record.pinHash),
    credentialId: record.credentialId,
    credentialLabel: record.credentialLabel,
    protectLogin: Boolean(record.protectLogin),
    protectDeposit: Boolean(record.protectDeposit),
    protectWithdrawal: Boolean(record.protectWithdrawal),
    updatedAt: record.updatedAt,
  };
}

export function upsertBiometricProfileRecord(
  uid: string,
  patch: Partial<ServerBiometricSecurityProfile>
): ServerBiometricPublicStatus {
  const existing = getBiometricProfileRecord(uid) ?? {
    uid,
    enabled: false,
    protectLogin: true,
    protectDeposit: true,
    protectWithdrawal: true,
    updatedAt: new Date().toISOString(),
  };

  const merged: ServerBiometricSecurityProfile = {
    ...existing,
    ...patch,
    uid,
    updatedAt: new Date().toISOString(),
  };

  getSqlDb()
    .prepare(
      `INSERT INTO biometric_profiles (
        uid, enabled, protect_login, protect_deposit, protect_withdrawal,
        credential_id, credential_label, rp_id, pin_hash, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        enabled = excluded.enabled,
        protect_login = excluded.protect_login,
        protect_deposit = excluded.protect_deposit,
        protect_withdrawal = excluded.protect_withdrawal,
        credential_id = excluded.credential_id,
        credential_label = excluded.credential_label,
        rp_id = excluded.rp_id,
        pin_hash = excluded.pin_hash,
        updated_at = excluded.updated_at`
    )
    .run(
      merged.uid,
      merged.enabled ? 1 : 0,
      merged.protectLogin ? 1 : 0,
      merged.protectDeposit ? 1 : 0,
      merged.protectWithdrawal ? 1 : 0,
      merged.credentialId ?? null,
      merged.credentialLabel ?? null,
      merged.rpId ?? null,
      merged.pinHash ?? null,
      merged.updatedAt
    );

  return getPublicBiometricStatus(uid);
}

/* ================= PERSISTENT PHONE MUSIC STORAGE ================= */

const SOUNDS_DIR = path.resolve(DATA_DIR, 'sounds');

const ALLOWED_AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/ogg': '.ogg',
  'audio/webm': '.webm',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
};

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.webm', '.flac']);

function ensureSoundsDir() {
  if (!fs.existsSync(SOUNDS_DIR)) {
    fs.mkdirSync(SOUNDS_DIR, { recursive: true });
  }
}

export function getSoundsDirectory(): string {
  ensureSoundsDir();
  return SOUNDS_DIR;
}

function parseTagsJson(raw: SQLOutputValue | undefined): string[] {
  try {
    const parsed = JSON.parse(asStr(raw, '[]'));
    if (Array.isArray(parsed)) {
      return parsed.map((t) => String(t).trim()).filter(Boolean).slice(0, 10);
    }
  } catch {
    // ignore invalid json
  }
  return [];
}

function rowToStoredPlatformSound(
  r: SqlRow,
  opts?: { savedSet?: Set<string>; videoUsesCount?: number }
): StoredPlatformSound {
  const id = asStr(r.id);
  const modRaw = asStr(r.moderation_status, 'active');
  const moderationStatus: SoundModerationStatus =
    modRaw === 'restricted' || modRaw === 'removed' ? modRaw : 'active';
  const storedUses = asNum(r.uses_count, 0);
  const usesCount =
    typeof opts?.videoUsesCount === 'number'
      ? Math.max(storedUses, opts.videoUsesCount)
      : storedUses;
  const artist = asStr(r.artist, '').trim();
  return {
    id,
    title: asStr(r.title),
    label: asStr(r.label),
    artist: artist || asStr(r.uploader_handle, '@creator').replace(/^@/, ''),
    album: asOptStr(r.album),
    coverUrl: asOptStr(r.cover_url),
    description: asOptStr(r.description),
    genre: asStr(r.genre, 'Afrobeats') || 'Afrobeats',
    tags: parseTagsJson(r.tags_json),
    durationSec: asNum(r.duration_sec, 0),
    allowReuse: asBool(r.allow_reuse ?? 1) && moderationStatus === 'active',
    rightsDeclared: asBool(r.rights_declared ?? 1),
    playsCount: asNum(r.plays_count, 0),
    uniqueListenersCount: asNum(r.unique_listeners_count, 0),
    savesCount: asNum(r.saves_count, 0),
    isSavedByMe: opts?.savedSet ? opts.savedSet.has(id) : false,
    moderationStatus,
    copyrightReported: asBool(r.copyright_reported ?? 0),
    audioUrl: `/api/sounds/file/${id}`,
    uploaderUid: asStr(r.uploader_uid, ''),
    uploaderHandle: asStr(r.uploader_handle, '@creator'),
    usesCount,
    mimeType: asStr(r.mime_type, 'audio/mpeg'),
    sizeBytes: asNum(r.size_bytes, 0),
    createdAt: asStr(r.created_at),
  };
}

export function saveUploadedPhoneSound(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  title?: string;
  artist?: string;
  album?: string;
  coverUrl?: string;
  description?: string;
  genre?: string;
  tags?: string[];
  durationSec?: number;
  allowReuse?: boolean;
  rightsDeclared?: boolean;
  uploaderUid?: string;
  uploaderHandle?: string;
}): StoredPlatformSound | { error: string } {
  if (params.rightsDeclared === false) {
    return { error: 'Ownership or permission declaration is required to publish music.' };
  }
  if (!Buffer.isBuffer(params.buffer) || params.buffer.length === 0) {
    return { error: 'Audio file cannot be empty.' };
  }
  if (params.buffer.length > 25 * 1024 * 1024) {
    return { error: 'Audio file exceeds 25 MB limit.' };
  }

  const rawExt = path.extname(params.fileName || '').toLowerCase();
  const normMime = String(params.mimeType || '').toLowerCase().split(';')[0].trim();
  const resolvedExt =
    ALLOWED_AUDIO_MIME_TO_EXT[normMime] ||
    (ALLOWED_AUDIO_EXTS.has(rawExt) ? rawExt : '');
  if (!resolvedExt) {
    return { error: 'Unsupported audio format. Upload MP3, M4A, WAV, AAC, OGG, or FLAC.' };
  }

  const resolvedMime =
    Object.keys(ALLOWED_AUDIO_MIME_TO_EXT).find(
      (k) => ALLOWED_AUDIO_MIME_TO_EXT[k] === resolvedExt
    ) || 'audio/mpeg';

  ensureSoundsDir();
  const id = `snd_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const diskFilename = `${id}${resolvedExt}`;
  const diskPath = path.resolve(SOUNDS_DIR, diskFilename);
  if (!diskPath.startsWith(SOUNDS_DIR + path.sep)) {
    return { error: 'Invalid sound storage path.' };
  }

  fs.writeFileSync(diskPath, params.buffer);

  const cleanBase =
    (params.title || path.basename(params.fileName, rawExt))
      .replace(/[_-]+/g, ' ')
      .replace(/[^\w\s&'.-]/g, '')
      .trim()
      .slice(0, 72) || 'Uploaded Track';
  const uploaderUid = String(params.uploaderUid || 'guest').slice(0, 128);
  const uploaderHandle = String(params.uploaderHandle || '@creator').slice(0, 40);
  const cleanArtist =
    (params.artist || uploaderHandle.replace(/^@/, '') || 'Creator')
      .replace(/[^\w\s&'.-]/g, '')
      .trim()
      .slice(0, 64) || 'Creator';
  const label = `${cleanBase} — ${cleanArtist}`;
  const cleanAlbum = String(params.album || '').trim().slice(0, 72);
  const cleanCoverUrl = String(params.coverUrl || '').trim().slice(0, 250_000);
  const cleanDesc = String(params.description || '').trim().slice(0, 400);
  const cleanGenre = String(params.genre || 'Afrobeats').trim().slice(0, 40) || 'Afrobeats';
  const cleanTags = Array.isArray(params.tags)
    ? params.tags.map((t) => String(t).trim().slice(0, 28)).filter(Boolean).slice(0, 10)
    : [];
  const durationSec =
    typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
      ? Math.max(0, Math.min(3600, Math.round(params.durationSec * 10) / 10))
      : 0;
  const allowReuse = params.allowReuse !== false;
  const createdAt = new Date().toISOString();

  getSqlDb()
    .prepare(
      `INSERT INTO platform_sounds (
        id, title, label, original_filename, mime_type, file_path, size_bytes,
        uploader_uid, uploader_handle, uses_count, artist, album, cover_url,
        description, genre, tags_json, duration_sec, allow_reuse, rights_declared,
        plays_count, unique_listeners_count, saves_count, moderation_status,
        copyright_reported, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      cleanBase,
      label,
      path.basename(params.fileName || diskFilename).slice(0, 120),
      resolvedMime,
      diskFilename,
      params.buffer.length,
      uploaderUid,
      uploaderHandle,
      0,
      cleanArtist,
      cleanAlbum,
      cleanCoverUrl,
      cleanDesc,
      cleanGenre,
      JSON.stringify(cleanTags),
      durationSec,
      allowReuse ? 1 : 0,
      1,
      0,
      0,
      0,
      'active',
      0,
      createdAt
    );

  return {
    id,
    title: cleanBase,
    label,
    artist: cleanArtist,
    album: cleanAlbum || undefined,
    coverUrl: cleanCoverUrl || undefined,
    description: cleanDesc || undefined,
    genre: cleanGenre,
    tags: cleanTags,
    durationSec,
    allowReuse,
    rightsDeclared: true,
    playsCount: 0,
    uniqueListenersCount: 0,
    savesCount: 0,
    isSavedByMe: false,
    moderationStatus: 'active',
    copyrightReported: false,
    audioUrl: `/api/sounds/file/${id}`,
    uploaderUid,
    uploaderHandle,
    usesCount: 0,
    mimeType: resolvedMime,
    sizeBytes: params.buffer.length,
    createdAt,
  };
}

export function listStoredPlatformSounds(opts?: {
  query?: string;
  genre?: string;
  uploaderUid?: string;
  viewerUid?: string;
  includeRemoved?: boolean;
}): StoredPlatformSound[] {
  const db = getSqlDb();
  const clauses: string[] = [];
  const params: SQLInputValue[] = [];
  if (!opts?.includeRemoved) {
    clauses.push("COALESCE(moderation_status, 'active') != 'removed'");
  }
  if (opts?.uploaderUid) {
    clauses.push('uploader_uid = ?');
    params.push(opts.uploaderUid);
  }
  if (opts?.genre && opts.genre.toLowerCase() !== 'all' && opts.genre.toLowerCase() !== 'music') {
    clauses.push('lower(genre) = lower(?)');
    params.push(opts.genre);
  }
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM platform_sounds ${whereSql} ORDER BY created_at DESC LIMIT 250`)
    .all(...params) as SqlRow[];

  const savedSet = new Set<string>();
  if (opts?.viewerUid) {
    const savedRows = db
      .prepare('SELECT sound_id FROM sound_saves WHERE uid = ?')
      .all(opts.viewerUid) as SqlRow[];
    for (const sr of savedRows) {
      savedSet.add(asStr(sr.sound_id));
    }
  }

  const mapped = rows.map((r) => rowToStoredPlatformSound(r, { savedSet }));
  const q = opts?.query?.trim().toLowerCase();
  if (!q) return mapped;
  return mapped.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      (s.artist || '').toLowerCase().includes(q) ||
      (s.album || '').toLowerCase().includes(q) ||
      (s.genre || '').toLowerCase().includes(q) ||
      s.uploaderHandle.toLowerCase().includes(q) ||
      (s.tags || []).some((t) => t.toLowerCase().includes(q))
  );
}

export function getStoredSoundDetail(
  soundId: string,
  viewerUid?: string
): { sound: StoredPlatformSound; videos: ServerSocialPostRecord[] } | null {
  const db = getSqlDb();
  const row = db
    .prepare('SELECT * FROM platform_sounds WHERE id = ? LIMIT 1')
    .get(soundId) as SqlRow | undefined;
  if (!row) return null;
  if (asStr(row.moderation_status, 'active') === 'removed') return null;

  const savedSet = new Set<string>();
  if (viewerUid) {
    const savedRow = db
      .prepare('SELECT sound_id FROM sound_saves WHERE sound_id = ? AND uid = ? LIMIT 1')
      .get(soundId, viewerUid) as SqlRow | undefined;
    if (savedRow) savedSet.add(soundId);
  }

  const label = asStr(row.label);
  const title = asStr(row.title);
  const postRows = db
    .prepare(
      `SELECT p.*, NULLIF(u.avatar_url, '') AS account_avatar_url
       FROM social_posts p
       LEFT JOIN user_accounts u ON u.uid = p.author_uid
       WHERE p.is_private = 0
         AND (p.sound_id = ? OR lower(COALESCE(p.sound, '')) = lower(?) OR lower(COALESCE(p.sound, '')) = lower(?))
       ORDER BY p.created_at DESC
       LIMIT 60`
    )
    .all(soundId, label, title) as SqlRow[];
  const videos = postRows.map((pr) => rowToSocialPost(pr, []));
  const sound = rowToStoredPlatformSound(row, {
    savedSet,
    videoUsesCount: videos.length,
  });
  return { sound, videos };
}

export function updateStoredSoundMetadata(
  soundId: string,
  actorUid: string,
  isAdmin: boolean,
  patch: {
    title?: string;
    artist?: string;
    album?: string;
    coverUrl?: string;
    description?: string;
    genre?: string;
    tags?: string[];
    allowReuse?: boolean;
  }
): StoredPlatformSound | { error: string; status: number } {
  const db = getSqlDb();
  const row = db
    .prepare('SELECT * FROM platform_sounds WHERE id = ? LIMIT 1')
    .get(soundId) as SqlRow | undefined;
  if (!row) return { error: 'Music track not found.', status: 404 };
  const ownerUid = asStr(row.uploader_uid);
  if (ownerUid !== actorUid && !isAdmin) {
    return { error: 'Only the uploader or an admin can edit this track.', status: 403 };
  }

  const nextTitle =
    typeof patch.title === 'string' && patch.title.trim()
      ? patch.title.trim().slice(0, 72)
      : asStr(row.title);
  const nextArtist =
    typeof patch.artist === 'string' ? patch.artist.trim().slice(0, 64) : asStr(row.artist);
  const nextLabel = nextArtist ? `${nextTitle} — ${nextArtist}` : asStr(row.label);
  const nextAlbum =
    typeof patch.album === 'string' ? patch.album.trim().slice(0, 72) : asStr(row.album);
  const nextCoverUrl =
    typeof patch.coverUrl === 'string' ? patch.coverUrl.trim().slice(0, 250_000) : asStr(row.cover_url);
  const nextDesc =
    typeof patch.description === 'string'
      ? patch.description.trim().slice(0, 400)
      : asStr(row.description);
  const nextGenre =
    typeof patch.genre === 'string' && patch.genre.trim()
      ? patch.genre.trim().slice(0, 40)
      : asStr(row.genre, 'Afrobeats');
  const nextTagsJson = Array.isArray(patch.tags)
    ? JSON.stringify(patch.tags.map((t) => String(t).trim().slice(0, 28)).filter(Boolean).slice(0, 10))
    : asStr(row.tags_json, '[]');
  const nextAllowReuse =
    typeof patch.allowReuse === 'boolean' ? (patch.allowReuse ? 1 : 0) : asNum(row.allow_reuse, 1);

  db.prepare(
    `UPDATE platform_sounds
     SET title = ?, label = ?, artist = ?, album = ?, cover_url = ?, description = ?,
         genre = ?, tags_json = ?, allow_reuse = ?
     WHERE id = ?`
  ).run(
    nextTitle,
    nextLabel,
    nextArtist,
    nextAlbum,
    nextCoverUrl,
    nextDesc,
    nextGenre,
    nextTagsJson,
    nextAllowReuse,
    soundId
  );

  const updated = db
    .prepare('SELECT * FROM platform_sounds WHERE id = ? LIMIT 1')
    .get(soundId) as SqlRow;
  return rowToStoredPlatformSound(updated);
}

export function recordStoredSoundPlay(
  soundId: string,
  listenerKey: string
): { ok: boolean; playsCount: number; uniqueListenersCount: number } | null {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const existing = db
      .prepare('SELECT id, moderation_status FROM platform_sounds WHERE id = ? LIMIT 1')
      .get(soundId) as SqlRow | undefined;
    if (!existing || asStr(existing.moderation_status, 'active') === 'removed') {
      return null;
    }
    const safeKey = String(listenerKey || 'anon').slice(0, 128);
    db.prepare(
      'INSERT INTO sound_plays (id, sound_id, listener_key, created_at) VALUES (?, ?, ?, ?)'
    ).run(
      `splay_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      soundId,
      safeKey,
      new Date().toISOString()
    );
    const uniqRow = db
      .prepare('SELECT COUNT(DISTINCT listener_key) AS cnt FROM sound_plays WHERE sound_id = ?')
      .get(soundId) as SqlRow | undefined;
    const uniqCount = Math.max(1, asNum(uniqRow?.cnt, 1));
    db.prepare(
      'UPDATE platform_sounds SET plays_count = COALESCE(plays_count, 0) + 1, unique_listeners_count = ? WHERE id = ?'
    ).run(uniqCount, soundId);
    const updated = db
      .prepare('SELECT plays_count, unique_listeners_count FROM platform_sounds WHERE id = ?')
      .get(soundId) as SqlRow | undefined;
    return {
      ok: true,
      playsCount: asNum(updated?.plays_count, 1),
      uniqueListenersCount: asNum(updated?.unique_listeners_count, uniqCount),
    };
  });
}

export function toggleStoredSoundSave(
  soundId: string,
  uid: string
): { ok: boolean; saved: boolean; savesCount: number } | null {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const existing = db
      .prepare('SELECT id, moderation_status FROM platform_sounds WHERE id = ? LIMIT 1')
      .get(soundId) as SqlRow | undefined;
    if (!existing || asStr(existing.moderation_status, 'active') === 'removed') {
      return null;
    }
    const savedRow = db
      .prepare('SELECT sound_id FROM sound_saves WHERE sound_id = ? AND uid = ? LIMIT 1')
      .get(soundId, uid) as SqlRow | undefined;
    let saved = false;
    if (savedRow) {
      db.prepare('DELETE FROM sound_saves WHERE sound_id = ? AND uid = ?').run(soundId, uid);
      saved = false;
    } else {
      db.prepare('INSERT INTO sound_saves (sound_id, uid, created_at) VALUES (?, ?, ?)').run(
        soundId,
        uid,
        new Date().toISOString()
      );
      saved = true;
    }
    const cntRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM sound_saves WHERE sound_id = ?')
      .get(soundId) as SqlRow | undefined;
    const savesCount = asNum(cntRow?.cnt, 0);
    db.prepare('UPDATE platform_sounds SET saves_count = ? WHERE id = ?').run(savesCount, soundId);
    return { ok: true, saved, savesCount };
  });
}

export function reportStoredSoundCopyright(params: {
  soundId: string;
  reporterUid: string;
  reporterHandle: string;
  reason: string;
}): ServerModerationReport | null {
  const db = getSqlDb();
  const existing = db
    .prepare('SELECT id FROM platform_sounds WHERE id = ? LIMIT 1')
    .get(params.soundId) as SqlRow | undefined;
  if (!existing) return null;
  db.prepare('UPDATE platform_sounds SET copyright_reported = 1 WHERE id = ?').run(params.soundId);
  return addModerationReport({
    id: `rep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    reporterUid: params.reporterUid,
    reporterHandle: params.reporterHandle,
    targetType: 'sound',
    targetId: params.soundId,
    reason: params.reason.trim().slice(0, 300),
    status: 'open',
    source: 'user',
    createdAt: new Date().toISOString(),
  });
}

export function getMusicCreatorDashboard(uid: string): MusicCreatorDashboardSummary {
  const tracks = listStoredPlatformSounds({
    uploaderUid: uid,
    viewerUid: uid,
    includeRemoved: false,
  });
  return {
    totalTracks: tracks.length,
    totalPlays: tracks.reduce((sum, t) => sum + (t.playsCount ?? 0), 0),
    totalUniqueListeners: tracks.reduce((sum, t) => sum + (t.uniqueListenersCount ?? 0), 0),
    totalVideosCreated: tracks.reduce((sum, t) => sum + (t.usesCount ?? 0), 0),
    totalSaves: tracks.reduce((sum, t) => sum + (t.savesCount ?? 0), 0),
    tracks,
  };
}

export function moderateStoredSound(
  soundId: string,
  patch: { moderationStatus?: SoundModerationStatus; allowReuse?: boolean }
): StoredPlatformSound | null {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = db
      .prepare('SELECT * FROM platform_sounds WHERE id = ? LIMIT 1')
      .get(soundId) as SqlRow | undefined;
    if (!row) return null;
    const nextStatus: SoundModerationStatus =
      patch.moderationStatus === 'active' ||
      patch.moderationStatus === 'restricted' ||
      patch.moderationStatus === 'removed'
        ? patch.moderationStatus
        : (asStr(row.moderation_status, 'active') as SoundModerationStatus);
    const nextAllowReuse =
      nextStatus !== 'active'
        ? 0
        : typeof patch.allowReuse === 'boolean'
        ? patch.allowReuse
          ? 1
          : 0
        : asNum(row.allow_reuse, 1);
    const nextReported = nextStatus === 'active' ? 0 : asNum(row.copyright_reported, 0);

    db.prepare(
      'UPDATE platform_sounds SET moderation_status = ?, allow_reuse = ?, copyright_reported = ? WHERE id = ?'
    ).run(nextStatus, nextAllowReuse, nextReported, soundId);

    if (nextStatus === 'restricted' || nextStatus === 'removed') {
      db.prepare(
        "UPDATE moderation_reports SET status = 'resolved' WHERE target_type = 'sound' AND target_id = ?"
      ).run(soundId);
    }

    const updated = db
      .prepare('SELECT * FROM platform_sounds WHERE id = ? LIMIT 1')
      .get(soundId) as SqlRow;
    return rowToStoredPlatformSound(updated);
  });
}

export function getStoredSoundFileInfo(soundId: string): {
  id: string;
  mimeType: string;
  resolvedPath: string;
} | null {
  const row = getSqlDb()
    .prepare('SELECT id, mime_type, file_path, moderation_status FROM platform_sounds WHERE id = ? LIMIT 1')
    .get(soundId) as SqlRow | undefined;
  if (!row || asStr(row.moderation_status, 'active') === 'removed') return null;
  ensureSoundsDir();
  const rel = path.basename(asStr(row.file_path));
  const resolvedPath = path.resolve(SOUNDS_DIR, rel);
  if (!resolvedPath.startsWith(SOUNDS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    return null;
  }
  return {
    id: asStr(row.id),
    mimeType: asStr(row.mime_type, 'audio/mpeg'),
    resolvedPath,
  };
}

export function incrementStoredSoundUses(
  soundId: string
): { ok: true; usesCount: number } | { ok: false; error: string; status: number } {
  const db = getSqlDb();
  const row = db
    .prepare('SELECT id, allow_reuse, moderation_status FROM platform_sounds WHERE id = ? LIMIT 1')
    .get(soundId) as SqlRow | undefined;
  if (!row || asStr(row.moderation_status, 'active') === 'removed') {
    return { ok: false, error: 'Sound track not found.', status: 404 };
  }
  if (asStr(row.moderation_status, 'active') !== 'active' || !asBool(row.allow_reuse ?? 1)) {
    return { ok: false, error: 'Sound reuse is disabled for this track.', status: 403 };
  }
  db.prepare('UPDATE platform_sounds SET uses_count = COALESCE(uses_count, 0) + 1 WHERE id = ?').run(
    soundId
  );
  const updated = db
    .prepare('SELECT uses_count FROM platform_sounds WHERE id = ?')
    .get(soundId) as SqlRow | undefined;
  return { ok: true, usesCount: asNum(updated?.uses_count, 1) };
}

/* ================= TIKTOK-STYLE MULTI-STREAM MONETIZATION (USD) ================= */

const DEFAULT_BRAND_CAMPAIGNS: BrandCampaign[] = [
  {
    id: 'camp_afrocanvas',
    brandName: 'AfroCanvas Pro',
    title: 'Creator Studio Palette & Motion Showcase',
    category: 'Art & Design',
    payoutUsd: 25,
    minViews: 100,
    status: 'open',
  },
  {
    id: 'camp_pulseaudio',
    brandName: 'PulseAudio Wireless',
    title: 'Use a Custom Sound in a 15s Beat Transition',
    category: 'Music & Audio',
    payoutUsd: 40,
    minViews: 250,
    status: 'open',
  },
  {
    id: 'camp_lumix',
    brandName: 'Lumix Mobile Creator Rig',
    title: 'Behind-the-Scenes Night Mode Shoot',
    category: 'Tech & Gear',
    payoutUsd: 65,
    minViews: 500,
    status: 'open',
  },
];

const DEFAULT_SHOP_ITEMS: Array<{
  id: string;
  creatorUid: string;
  creatorHandle: string;
  title: string;
  category: string;
  priceUsd: number;
  commissionPct: number;
  mediaEmoji: string;
}> = [
  {
    id: 'shop_lut_pack',
    creatorUid: 'creator_zuri',
    creatorHandle: '@zuri_decks',
    title: 'Amapiano Rooftop Color LUTs + Stem Pack',
    category: 'Audio & Video Pack',
    priceUsd: 4.99,
    commissionPct: 80,
    mediaEmoji: '🎧',
  },
  {
    id: 'shop_ringlight_kit',
    creatorUid: 'creator_mila',
    creatorHandle: '@milasolaire',
    title: 'Studio Glow Portrait Brushes & Presets',
    category: 'Creator Digital Kit',
    priceUsd: 7.99,
    commissionPct: 80,
    mediaEmoji: '🎨',
  },
];

let monetizationSeeded = false;

function ensureMonetizationCatalogSeeded() {
  if (monetizationSeeded) return;
  const db = getSqlDb();
  const campCount = asNum(
    (db.prepare('SELECT COUNT(*) AS cnt FROM brand_campaigns').get() as SqlRow | undefined)?.cnt,
    0
  );
  if (campCount === 0) {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO brand_campaigns (id, brand_name, title, category, payout_usd, min_views, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of DEFAULT_BRAND_CAMPAIGNS) {
      stmt.run(c.id, c.brandName, c.title, c.category, c.payoutUsd, c.minViews, c.status);
    }
  }

  const shopCount = asNum(
    (db.prepare('SELECT COUNT(*) AS cnt FROM creator_shop_items').get() as SqlRow | undefined)?.cnt,
    0
  );
  if (shopCount === 0) {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO creator_shop_items (
        id, creator_uid, creator_handle, title, category, price_usd, commission_pct, sales_count, media_emoji, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const now = new Date().toISOString();
    for (const item of DEFAULT_SHOP_ITEMS) {
      stmt.run(
        item.id,
        item.creatorUid,
        item.creatorHandle,
        item.title,
        item.category,
        item.priceUsd,
        item.commissionPct,
        14,
        item.mediaEmoji,
        1,
        now
      );
    }
  }
  monetizationSeeded = true;
}

function creditCreatorUsdEarnings(
  uid: string,
  handle: string,
  usdAmount: number,
  meta?: {
    sourceType?: CreatorEarningsLedgerEntry['sourceType'];
    sourceRefId?: string;
    grossUsd?: number;
    platformFeeUsd?: number;
    label?: string;
  }
) {
  if (usdAmount <= 0) return;
  const db = getSqlDb();
  const cfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
  const internalDelta = roundCurrency4(usdAmount * kesPerUsd);
  const grossKes = roundCurrency4((meta?.grossUsd ?? usdAmount) * kesPerUsd);
  const platformShareKes = roundCurrency4((meta?.platformFeeUsd ?? 0) * kesPerUsd);
  const nowIso = new Date().toISOString();
  const refId =
    meta?.sourceRefId || `mon_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const ledgerInfo = db
    .prepare(
      `INSERT OR IGNORE INTO creator_earnings_ledger (
        id, uid, handle, source_type, source_ref_id, gift_id, gift_name, quantity,
        published_valuation_kes, gross_kes, creator_share_kes, platform_share_kes, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      `cel_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      uid,
      normalizeHandle(handle),
      meta?.sourceType || 'creator_reward',
      refId,
      null,
      meta?.label || null,
      1,
      grossKes,
      grossKes,
      internalDelta,
      platformShareKes,
      'credited',
      nowIso
    );

  if (Number(ledgerInfo.changes ?? 0) === 0) {
    return;
  }

  if (platformShareKes > 0) {
    db.prepare(
      `INSERT OR IGNORE INTO platform_revenue_ledger (
        id, source_type, source_ref_id, creator_uid, gross_kes, platform_share_kes, fee_kes, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `prl_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      meta?.sourceType || 'creator_reward',
      refId,
      uid,
      grossKes,
      platformShareKes,
      0,
      'credited',
      nowIso
    );
  }

  const wallet = ensureServerWallet(uid, handle);
  wallet.totalEarningsKes = roundCurrency4(wallet.totalEarningsKes + internalDelta);
  wallet.availableEarningsKes = roundCurrency4(wallet.availableEarningsKes + internalDelta);
  assertNonNegativeWallet(wallet);
  wallet.updatedAt = nowIso;
  db.prepare(
    `UPDATE wallets
     SET total_earnings_kes = ?, available_earnings_kes = ?, updated_at = ?
     WHERE uid = ?`
  ).run(wallet.totalEarningsKes, wallet.availableEarningsKes, wallet.updatedAt, wallet.uid);
}

function debitUserPaidVc(uid: string, handle: string, vcCost: number): { ok: boolean; error?: string; wallet: ServerWalletAccount } {
  const wallet = ensureServerWallet(uid, handle);
  if (vcCost <= 0 || wallet.purchasedCoins < vcCost) {
    return {
      ok: false,
      error: `Insufficient Paid Vybe Coins (need ${vcCost.toLocaleString()} VC). Deposit USD to top up.`,
      wallet,
    };
  }
  wallet.purchasedCoins -= vcCost;
  wallet.giftSpendingVc += vcCost;
  wallet.updatedAt = new Date().toISOString();
  getSqlDb()
    .prepare(
      `UPDATE wallets SET purchased_coins = ?, gift_spending_vc = ?, updated_at = ? WHERE uid = ?`
    )
    .run(wallet.purchasedCoins, wallet.giftSpendingVc, wallet.updatedAt, wallet.uid);
  return { ok: true, wallet };
}

export const PROMOTE_TIERS: Record<string, { label: string; budgetUsd: number; coinsVc: number; estViews: number }> = {
  boost_starter: { label: 'Starter Boost', budgetUsd: 5, coinsVc: 650, estViews: 2500 },
  boost_growth: { label: 'For You Surge', budgetUsd: 15, coinsVc: 1950, estViews: 8500 },
  boost_viral: { label: 'Viral Takeover', budgetUsd: 40, coinsVc: 5200, estViews: 25000 },
};

export const CREATOR_REWARDS_RPM_USD = 0.65; // $0.65 USD per 1,000 qualified views

export function getMonetizationOverview(uid?: string, handle?: string): MonetizationOverview {
  ensureMonetizationCatalogSeeded();
  const db = getSqlDb();
  const cfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
  const normHandle = normalizeHandle(handle || '');

  // Views from user's server posts
  let totalViews = 0;
  if (uid) {
    const viewRow = db
      .prepare('SELECT COALESCE(SUM(views), 0) AS v FROM social_posts WHERE author_uid = ? OR lower(author_handle) = ?')
      .get(uid, normHandle) as SqlRow | undefined;
    totalViews = asNum(viewRow?.v, 0);
  }

  let claimedViews = 0;
  let creatorRewardsUsd = 0;
  if (uid) {
    const rewardRow = db
      .prepare('SELECT COALESCE(SUM(qualified_views), 0) AS qv, COALESCE(SUM(earned_usd), 0) AS eu FROM creator_rewards_claims WHERE uid = ?')
      .get(uid) as SqlRow | undefined;
    claimedViews = asNum(rewardRow?.qv, 0);
    creatorRewardsUsd = roundCurrency2(asNum(rewardRow?.eu, 0));
  }
  const unclaimedViews = Math.max(0, totalViews - claimedViews);
  const claimableRewardsUsd = roundCurrency2((unclaimedViews / 1000) * CREATOR_REWARDS_RPM_USD);

  let giftsUsd = 0;
  if (uid) {
    const giftRow = db
      .prepare(
        `SELECT COALESCE(SUM(creator_share_kes), 0) AS cs
         FROM gift_transactions
         WHERE status = 'completed' AND (recipient_uid = ? OR lower(recipient_handle) = ?)`
      )
      .get(uid, normHandle) as SqlRow | undefined;
    giftsUsd = roundCurrency2(asNum(giftRow?.cs, 0) / kesPerUsd);
  }

  let fanSubUsd = 0;
  let activeSubscribersCount = 0;
  if (uid) {
    const fanRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(creator_share_usd), 0) AS su
         FROM creator_fan_subscriptions
         WHERE lower(creator_handle) = ? AND status = 'active'`
      )
      .get(normHandle) as SqlRow | undefined;
    activeSubscribersCount = asNum(fanRow?.cnt, 0);
    fanSubUsd = roundCurrency2(asNum(fanRow?.su, 0));
  }

  let shopAffiliateUsd = 0;
  if (uid) {
    const shopRow = db
      .prepare(
        `SELECT COALESCE(SUM(creator_commission_usd), 0) AS su
         FROM shop_orders
         WHERE lower(creator_handle) = ?`
      )
      .get(normHandle) as SqlRow | undefined;
    shopAffiliateUsd = roundCurrency2(asNum(shopRow?.su, 0));
  }

  let brandDealsUsd = 0;
  const completedCampaignIds: string[] = [];
  if (uid) {
    const brandRows = db
      .prepare('SELECT campaign_id, payout_usd FROM brand_submissions WHERE uid = ?')
      .all(uid) as SqlRow[];
    for (const r of brandRows) {
      completedCampaignIds.push(asStr(r.campaign_id));
      brandDealsUsd = roundCurrency2(brandDealsUsd + asNum(r.payout_usd, 0));
    }
  }

  // Platform-wide TikTok revenue summary (USD)
  const giftCommissionRow = db
    .prepare("SELECT COALESCE(SUM(platform_share_kes), 0) AS ps FROM gift_transactions WHERE status = 'completed'")
    .get() as SqlRow | undefined;
  const giftCommissionUsd = roundCurrency2(asNum(giftCommissionRow?.ps, 0) / kesPerUsd);

  const promoteSumRow = db
    .prepare('SELECT COALESCE(SUM(budget_usd), 0) AS bu FROM promoted_posts')
    .get() as SqlRow | undefined;
  const promoteAdsUsd = roundCurrency2(asNum(promoteSumRow?.bu, 0));

  const subSumRow = db
    .prepare('SELECT COALESCE(SUM(platform_share_usd), 0) AS pu FROM creator_fan_subscriptions')
    .get() as SqlRow | undefined;
  const premiumSubsRow = db
    .prepare("SELECT COALESCE(SUM(usd_amount), 0) AS pu FROM payment_credits WHERE kind = 'subscription' AND status = 'verified'")
    .get() as SqlRow | undefined;
  const subscriptionsUsd = roundCurrency2(asNum(subSumRow?.pu, 0) + asNum(premiumSubsRow?.pu, 0));

  const shopFeeRow = db
    .prepare('SELECT COALESCE(SUM(platform_fee_usd), 0) AS fu FROM shop_orders')
    .get() as SqlRow | undefined;
  const shopFeesUsd = roundCurrency2(asNum(shopFeeRow?.fu, 0));

  const brandFeeRow = db
    .prepare('SELECT COALESCE(SUM(platform_fee_usd), 0) AS fu FROM brand_submissions')
    .get() as SqlRow | undefined;
  const brandFeesUsd = roundCurrency2(asNum(brandFeeRow?.fu, 0));

  const shopItems = (
    db
      .prepare('SELECT * FROM creator_shop_items WHERE active = 1 ORDER BY created_at DESC LIMIT 60')
      .all() as SqlRow[]
  ).map((r): CreatorShopItem => ({
    id: asStr(r.id),
    creatorUid: asStr(r.creator_uid),
    creatorHandle: asStr(r.creator_handle),
    title: asStr(r.title),
    category: asStr(r.category),
    priceUsd: roundCurrency2(asNum(r.price_usd, 4.99)),
    commissionPct: asNum(r.commission_pct, 80),
    salesCount: asNum(r.sales_count, 0),
    mediaEmoji: asStr(r.media_emoji, '🛍️'),
    active: asBool(r.active),
    createdAt: asStr(r.created_at),
  }));

  const brandCampaigns = (
    db.prepare('SELECT * FROM brand_campaigns ORDER BY payout_usd DESC').all() as SqlRow[]
  ).map((r): BrandCampaign => ({
    id: asStr(r.id),
    brandName: asStr(r.brand_name),
    title: asStr(r.title),
    category: asStr(r.category),
    payoutUsd: roundCurrency2(asNum(r.payout_usd, 25)),
    minViews: asNum(r.min_views, 100),
    status: completedCampaignIds.includes(asStr(r.id)) ? 'completed' : 'open',
  }));

  const promotedPosts = (
    (uid
      ? db.prepare('SELECT * FROM promoted_posts WHERE uid = ? ORDER BY created_at DESC LIMIT 40').all(uid)
      : db.prepare('SELECT * FROM promoted_posts ORDER BY created_at DESC LIMIT 40').all()) as SqlRow[]
  ).map((r): PromotedPostRecord => ({
    id: asStr(r.id),
    postId: asStr(r.post_id),
    uid: asStr(r.uid),
    handle: asStr(r.handle),
    tierId: asStr(r.tier_id),
    budgetUsd: roundCurrency2(asNum(r.budget_usd, 5)),
    coinsVc: asNum(r.coins_vc, 650),
    estViews: asNum(r.est_views, 2500),
    impressionsAdded: asNum(r.impressions_added, 0),
    status: asStr(r.status, 'active') as 'active' | 'completed',
    createdAt: asStr(r.created_at),
  }));

  const fanClubPriceUsd = uid ? getPlatformSetting<number>(`fan_club_price_${uid}`, 4.99) : 4.99;

  return {
    rpmUsdPer1k: CREATOR_REWARDS_RPM_USD,
    totalViews,
    claimedViews,
    unclaimedViews,
    claimableRewardsUsd,
    streamsUsd: {
      gifts: giftsUsd,
      creatorRewards: creatorRewardsUsd,
      fanSubscriptions: fanSubUsd,
      shopAffiliate: shopAffiliateUsd,
      brandDeals: brandDealsUsd,
      totalEarned: roundCurrency2(giftsUsd + creatorRewardsUsd + fanSubUsd + shopAffiliateUsd + brandDealsUsd),
    },
    platformRevenueUsd: {
      giftCommission: giftCommissionUsd,
      promoteAds: promoteAdsUsd,
      subscriptions: subscriptionsUsd,
      shopFees: shopFeesUsd,
      brandFees: brandFeesUsd,
      totalPlatform: roundCurrency2(giftCommissionUsd + promoteAdsUsd + subscriptionsUsd + shopFeesUsd + brandFeesUsd),
    },
    fanClubPriceUsd,
    activeSubscribersCount,
    shopItems,
    brandCampaigns,
    promotedPosts,
    completedCampaignIds,
  };
}

export function claimCreatorRewardsFromViews(params: {
  uid: string;
  handle: string;
  clientTotalViews?: number;
}): { ok: boolean; error?: string; earnedUsd?: number; qualifiedViews?: number; wallet?: ServerWalletAccount } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const normHandle = normalizeHandle(params.handle);
    const viewRow = db
      .prepare('SELECT COALESCE(SUM(views), 0) AS v FROM social_posts WHERE author_uid = ? OR lower(author_handle) = ?')
      .get(params.uid, normHandle) as SqlRow | undefined;
    const dbViews = asNum(viewRow?.v, 0);
    // Allow bounded sync of client session views alongside server views (capped safely per claim)
    const effectiveTotalViews = Math.max(dbViews, Math.min(dbViews + 50000, Math.max(0, Math.floor(params.clientTotalViews ?? 0))));

    const claimedRow = db
      .prepare('SELECT COALESCE(SUM(qualified_views), 0) AS qv FROM creator_rewards_claims WHERE uid = ?')
      .get(params.uid) as SqlRow | undefined;
    const alreadyClaimed = asNum(claimedRow?.qv, 0);
    const newlyQualified = Math.max(0, effectiveTotalViews - alreadyClaimed);

    if (newlyQualified < 100) {
      return {
        ok: false,
        error: 'Accumulate at least 100 new qualified video views before claiming Creator Rewards.',
      };
    }

    const earnedUsd = roundCurrency2((newlyQualified / 1000) * CREATOR_REWARDS_RPM_USD);
    if (earnedUsd < 0.01) {
      return { ok: false, error: 'Reward accrual is below $0.01 USD minimum claim.' };
    }

    const id = `crw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO creator_rewards_claims (id, uid, handle, qualified_views, rpm_usd, earned_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, params.uid, normHandle, newlyQualified, CREATOR_REWARDS_RPM_USD, earnedUsd, now);

    creditCreatorUsdEarnings(params.uid, normHandle, earnedUsd, {
      sourceType: 'creator_reward',
      sourceRefId: id,
      grossUsd: earnedUsd,
      platformFeeUsd: 0,
      label: `${newlyQualified.toLocaleString()} Qualified Views Reward`,
    });
    const wallet = ensureServerWallet(params.uid, normHandle);
    return { ok: true, earnedUsd, qualifiedViews: newlyQualified, wallet };
  });
}

export function promoteVideoPost(params: {
  uid: string;
  handle: string;
  postId: string;
  tierId: string;
}): { ok: boolean; error?: string; promo?: PromotedPostRecord; wallet?: ServerWalletAccount } {
  const tier = PROMOTE_TIERS[params.tierId];
  if (!tier) {
    return { ok: false, error: 'Invalid Promote boost tier.' };
  }
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const normHandle = normalizeHandle(params.handle);
    const debit = debitUserPaidVc(params.uid, normHandle, tier.coinsVc);
    if (!debit.ok) {
      return { ok: false, error: debit.error };
    }

    const id = `promo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const initialBoostViews = Math.round(tier.estViews * 0.25);

    db.prepare(
      `INSERT INTO promoted_posts (
        id, post_id, uid, handle, tier_id, budget_usd, coins_vc, est_views, impressions_added, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      params.postId,
      params.uid,
      normHandle,
      params.tierId,
      tier.budgetUsd,
      tier.coinsVc,
      tier.estViews,
      initialBoostViews,
      'active',
      now
    );

    db.prepare('UPDATE social_posts SET views = views + ? WHERE id = ?').run(
      initialBoostViews,
      params.postId
    );

    return {
      ok: true,
      wallet: debit.wallet,
      promo: {
        id,
        postId: params.postId,
        uid: params.uid,
        handle: normHandle,
        tierId: params.tierId,
        budgetUsd: tier.budgetUsd,
        coinsVc: tier.coinsVc,
        estViews: tier.estViews,
        impressionsAdded: initialBoostViews,
        status: 'active',
        createdAt: now,
      },
    };
  });
}

export function createCreatorShopItem(params: {
  uid: string;
  handle: string;
  title: string;
  category: string;
  priceUsd: number;
  mediaEmoji?: string;
}): { ok: boolean; error?: string; item?: CreatorShopItem } {
  ensureMonetizationCatalogSeeded();
  const title = String(params.title || '').trim().slice(0, 80);
  const priceUsd = roundCurrency2(Number(params.priceUsd));
  if (title.length < 3) {
    return { ok: false, error: 'Product title must be at least 3 characters.' };
  }
  if (!Number.isFinite(priceUsd) || priceUsd < 1 || priceUsd > 500) {
    return { ok: false, error: 'Product price must be between $1.00 and $500.00 USD.' };
  }
  const id = `shop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  const normHandle = normalizeHandle(params.handle);
  const category = String(params.category || 'Digital Kit').trim().slice(0, 40);
  const mediaEmoji = String(params.mediaEmoji || '🛍️').slice(0, 8);

  getSqlDb()
    .prepare(
      `INSERT INTO creator_shop_items (
        id, creator_uid, creator_handle, title, category, price_usd, commission_pct, sales_count, media_emoji, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, params.uid, normHandle, title, category, priceUsd, 80, 0, mediaEmoji, 1, now);

  return {
    ok: true,
    item: {
      id,
      creatorUid: params.uid,
      creatorHandle: normHandle,
      title,
      category,
      priceUsd,
      commissionPct: 80,
      salesCount: 0,
      mediaEmoji,
      active: true,
      createdAt: now,
    },
  };
}

export function purchaseCreatorShopItem(params: {
  buyerUid: string;
  buyerHandle: string;
  itemId: string;
}): { ok: boolean; error?: string; priceUsd?: number; coinsVc?: number; wallet?: ServerWalletAccount } {
  ensureMonetizationCatalogSeeded();
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = db
      .prepare('SELECT * FROM creator_shop_items WHERE id = ? AND active = 1 LIMIT 1')
      .get(params.itemId) as SqlRow | undefined;
    if (!row) {
      return { ok: false, error: 'Showcase item not found.' };
    }
    const priceUsd = roundCurrency2(asNum(row.price_usd, 4.99));
    const cfg = getEconomyConfig();
    const vcCost = Math.max(1, Math.round(priceUsd * Math.max(1, cfg.kesPerUsd || 130)));
    const buyerHandle = normalizeHandle(params.buyerHandle);
    const debit = debitUserPaidVc(params.buyerUid, buyerHandle, vcCost);
    if (!debit.ok) {
      return { ok: false, error: debit.error };
    }

    const commPct = Math.min(90, Math.max(50, asNum(row.commission_pct, 80)));
    const creatorCommUsd = roundCurrency2(priceUsd * (commPct / 100));
    const platformFeeUsd = roundCurrency2(priceUsd - creatorCommUsd);
    const creatorUid = asStr(row.creator_uid);
    const creatorHandle = normalizeHandle(asStr(row.creator_handle));
    const now = new Date().toISOString();

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    db.prepare(
      `INSERT INTO shop_orders (
        id, item_id, buyer_uid, buyer_handle, creator_handle, price_usd, creator_commission_usd, platform_fee_usd, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      orderId,
      params.itemId,
      params.buyerUid,
      buyerHandle,
      creatorHandle,
      priceUsd,
      creatorCommUsd,
      platformFeeUsd,
      now
    );

    db.prepare('UPDATE creator_shop_items SET sales_count = sales_count + 1 WHERE id = ?').run(
      params.itemId
    );
    creditCreatorUsdEarnings(creatorUid, creatorHandle, creatorCommUsd, {
      sourceType: 'shop_sale',
      sourceRefId: orderId,
      grossUsd: priceUsd,
      platformFeeUsd,
      label: asStr(row.title, 'Shop Order'),
    });

    return { ok: true, priceUsd, coinsVc: vcCost, wallet: debit.wallet };
  });
}

export function subscribeCreatorFanClub(params: {
  subscriberUid: string;
  subscriberHandle: string;
  creatorHandle: string;
  priceUsd?: number;
}): { ok: boolean; error?: string; priceUsd?: number; coinsVc?: number; wallet?: ServerWalletAccount } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const creatorHandle = normalizeHandle(params.creatorHandle);
    const subscriberHandle = normalizeHandle(params.subscriberHandle);
    if (creatorHandle === subscriberHandle) {
      return { ok: false, error: 'You cannot subscribe to your own Fan Club.' };
    }
    const existing = db
      .prepare("SELECT id FROM creator_fan_subscriptions WHERE subscriber_uid = ? AND lower(creator_handle) = ? AND status = 'active'")
      .get(params.subscriberUid, creatorHandle) as SqlRow | undefined;
    if (existing) {
      return { ok: false, error: `You are already subscribed to ${creatorHandle}'s Fan Club.` };
    }

    const priceUsd = roundCurrency2(Math.min(49.99, Math.max(1.99, Number(params.priceUsd ?? 4.99))));
    const cfg = getEconomyConfig();
    const vcCost = Math.round(priceUsd * Math.max(1, cfg.kesPerUsd || 130));
    const debit = debitUserPaidVc(params.subscriberUid, subscriberHandle, vcCost);
    if (!debit.ok) {
      return { ok: false, error: debit.error };
    }

    const creatorShareUsd = roundCurrency2(priceUsd * (cfg.creatorSharePercent / 100));
    const platformShareUsd = roundCurrency2(priceUsd - creatorShareUsd);
    const now = new Date().toISOString();
    const fsubId = `fsub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    db.prepare(
      `INSERT INTO creator_fan_subscriptions (
        id, subscriber_uid, subscriber_handle, creator_handle, tier_name, price_usd, creator_share_usd, platform_share_usd, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      fsubId,
      params.subscriberUid,
      subscriberHandle,
      creatorHandle,
      'Fan Club Monthly',
      priceUsd,
      creatorShareUsd,
      platformShareUsd,
      'active',
      now
    );

    const creatorAcc = findWalletByHandle(creatorHandle);
    creditCreatorUsdEarnings(
      creatorAcc?.uid || `creator_${creatorHandle.replace(/^@/, '')}`,
      creatorHandle,
      creatorShareUsd,
      {
        sourceType: 'fan_subscription',
        sourceRefId: fsubId,
        grossUsd: priceUsd,
        platformFeeUsd: platformShareUsd,
        label: 'Fan Club Subscription',
      }
    );

    return { ok: true, priceUsd, coinsVc: vcCost, wallet: debit.wallet };
  });
}

export function submitBrandCampaignDeal(params: {
  uid: string;
  handle: string;
  campaignId: string;
  postId: string;
}): { ok: boolean; error?: string; payoutUsd?: number; wallet?: ServerWalletAccount } {
  ensureMonetizationCatalogSeeded();
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const camp = db
      .prepare('SELECT * FROM brand_campaigns WHERE id = ? LIMIT 1')
      .get(params.campaignId) as SqlRow | undefined;
    if (!camp) {
      return { ok: false, error: 'Brand campaign not found.' };
    }
    const already = db
      .prepare('SELECT id FROM brand_submissions WHERE uid = ? AND campaign_id = ? LIMIT 1')
      .get(params.uid, params.campaignId) as SqlRow | undefined;
    if (already) {
      return { ok: false, error: 'You have already claimed this brand partnership campaign.' };
    }

    const grossUsd = roundCurrency2(asNum(camp.payout_usd, 25));
    const platformFeeUsd = roundCurrency2(grossUsd * 0.15); // 15% Creator Marketplace fee
    const creatorPayoutUsd = roundCurrency2(grossUsd - platformFeeUsd);
    const normHandle = normalizeHandle(params.handle);
    const now = new Date().toISOString();
    const bsubId = `bsub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    db.prepare(
      `INSERT INTO brand_submissions (
        id, campaign_id, uid, handle, post_id, brand_name, payout_usd, platform_fee_usd, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      bsubId,
      params.campaignId,
      params.uid,
      normHandle,
      params.postId,
      asStr(camp.brand_name),
      creatorPayoutUsd,
      platformFeeUsd,
      'credited',
      now
    );

    creditCreatorUsdEarnings(params.uid, normHandle, creatorPayoutUsd, {
      sourceType: 'brand_deal',
      sourceRefId: bsubId,
      grossUsd,
      platformFeeUsd,
      label: asStr(camp.brand_name, 'Brand Deal'),
    });
    const wallet = ensureServerWallet(params.uid, normHandle);
    return { ok: true, payoutUsd: creatorPayoutUsd, wallet };
  });
}

/* ================= FRIENDS, REQUESTS & SECURE CONTACT MATCHING ================= */

interface DirectoryProfileSeed {
  uid: string;
  handle: string;
  name: string;
  city: string;
  bio: string;
  interests: string[];
  mutualCount: number;
  verified: boolean;
  reasonTag: string;
  category: 'suggested' | 'pymk';
}

const COMMUNITY_DIRECTORY_PROFILES: DirectoryProfileSeed[] = [
  {
    uid: 'creator_zuri_decks',
    handle: '@zuri_decks',
    name: 'Zuri Mbeki',
    city: 'Johannesburg',
    bio: 'Amapiano & Afro-house DJ · Rooftop live vinyl streams',
    interests: ['Music', 'Dance', 'Live'],
    mutualCount: 6,
    verified: true,
    reasonTag: 'Suggested creator · Amapiano & Live',
    category: 'suggested',
  },
  {
    uid: 'creator_dj_kairo',
    handle: '@dj_kairo_nbo',
    name: 'DJ Kairo',
    city: 'Nairobi',
    bio: 'Afro-Tech producer & Westlands rooftop host',
    interests: ['Music', 'Nightlife', 'Tech'],
    mutualCount: 9,
    verified: true,
    reasonTag: '9 mutual friends in Nairobi',
    category: 'pymk',
  },
  {
    uid: 'creator_amina_ke',
    handle: '@amina.ke',
    name: 'Amina Hassan',
    city: 'Nairobi',
    bio: 'Nairobi Builders host · Indie maker & creator ops',
    interests: ['Tech', 'Communities', 'Design'],
    mutualCount: 5,
    verified: true,
    reasonTag: 'Sent you a friend request',
    category: 'pymk',
  },
  {
    uid: 'creator_tobiwaves',
    handle: '@tobiwaves',
    name: 'Tobi Waves',
    city: 'Lagos',
    bio: 'Afrobeats synth designer · Sound pack collaborations',
    interests: ['Music', 'Sounds', 'Tech'],
    mutualCount: 4,
    verified: true,
    reasonTag: 'Shares Music & Sounds interests',
    category: 'suggested',
  },
  {
    uid: 'creator_milasolaire',
    handle: '@milasolaire',
    name: 'Mila Solaire',
    city: 'Cape Town',
    bio: '3D neon visual artist & portrait glow creator',
    interests: ['Art', 'Motion', 'Fashion'],
    mutualCount: 3,
    verified: true,
    reasonTag: 'Popular in Visual Creators',
    category: 'suggested',
  },
  {
    uid: 'creator_tasha_v',
    handle: '@tasha_v',
    name: 'Tasha V',
    city: 'Mombasa',
    bio: 'Travel stories, coastal sunsets & live acoustic sets',
    interests: ['Travel', 'Music', 'Food'],
    mutualCount: 7,
    verified: false,
    reasonTag: '7 mutual connections',
    category: 'pymk',
  },
  {
    uid: 'creator_dev_sam',
    handle: '@dev_sam',
    name: 'Sam Ochieng',
    city: 'Nairobi',
    bio: 'Full-stack creator tooling & weekend hackathons',
    interests: ['Tech', 'Startups', 'Gaming'],
    mutualCount: 4,
    verified: false,
    reasonTag: 'Member in Nairobi Creators Hub',
    category: 'pymk',
  },
  {
    uid: 'creator_nia_glow',
    handle: '@niaglow',
    name: 'Nia Wanjiku',
    city: 'Kisumu',
    bio: 'Dance choreography challenges & fitness sessions',
    interests: ['Dance', 'Fitness', 'Fashion'],
    mutualCount: 2,
    verified: false,
    reasonTag: 'Suggested for your interests',
    category: 'suggested',
  },
];

function computeInitials(nameOrHandle: string): string {
  const cleaned = String(nameOrHandle || '').replace(/^@/, '').trim();
  if (!cleaned) return 'VC';
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function ensureInitialFriendRequestsSeeded(uid: string, normHandle: string): void {
  const seedKey = `seeded_friends_v1_${uid}`;
  const already = getPlatformSetting<{ seeded?: boolean } | null>(seedKey, null);
  if (already?.seeded) return;

  const db = getSqlDb();
  const countRow = db
    .prepare(
      'SELECT COUNT(*) AS cnt FROM friendships WHERE requester_uid = ? OR target_uid = ? OR lower(target_handle) = ?'
    )
    .get(uid, uid, normHandle) as SqlRow | undefined;

  if (asNum(countRow?.cnt, 0) === 0) {
    const now = new Date().toISOString();
    const earlier = new Date(Date.now() - 45 * 60 * 1000).toISOString();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO friendships (
        id, requester_uid, requester_handle, requester_name, target_uid, target_handle, target_name, target_city, target_bio, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    stmt.run(
      `fr_seed_amina_${uid.slice(0, 12)}`,
      'creator_amina_ke',
      '@amina.ke',
      'Amina Hassan',
      uid,
      normHandle,
      '',
      'Nairobi',
      'Nairobi Builders host · Indie maker & creator ops',
      'pending',
      now,
      now
    );
    stmt.run(
      `fr_seed_tobi_${uid.slice(0, 12)}`,
      'creator_tobiwaves',
      '@tobiwaves',
      'Tobi Waves',
      uid,
      normHandle,
      '',
      'Lagos',
      'Afrobeats synth designer · Sound pack collaborations',
      'pending',
      earlier,
      earlier
    );
  }
  setPlatformSetting(seedKey, { seeded: true, seededAt: new Date().toISOString() });
}

function buildPublicDirectoryPool(excludeUid: string, excludeNormHandle: string): DirectoryProfileSeed[] {
  const db = getSqlDb();
  const byHandle = new Map<string, DirectoryProfileSeed>();

  for (const seed of COMMUNITY_DIRECTORY_PROFILES) {
    if (seed.uid === excludeUid || seed.handle.toLowerCase() === excludeNormHandle) continue;
    byHandle.set(seed.handle.toLowerCase(), seed);
  }

  const accountRows = db
    .prepare(
      `SELECT uid, handle, display_name, account_status, followers_count
       FROM user_accounts
       WHERE account_status = 'active'
       ORDER BY followers_count DESC, updated_at DESC
       LIMIT 100`
    )
    .all() as SqlRow[];

  for (const row of accountRows) {
    const rUid = asStr(row.uid);
    const rHandle = normalizeHandle(asStr(row.handle));
    if (!rUid || rUid === excludeUid || rHandle === excludeNormHandle) continue;
    if (byHandle.has(rHandle)) continue;
    const displayName = asStr(row.display_name) || rHandle.replace(/^@/, '');
    byHandle.set(rHandle, {
      uid: rUid,
      handle: rHandle,
      name: displayName,
      city: 'Vybe Community',
      bio: 'Active Vybe Connect creator',
      interests: ['Creators', 'Live'],
      mutualCount: Math.max(1, Math.min(8, asNum(row.followers_count, 1))),
      verified: asNum(row.followers_count, 0) >= 5,
      reasonTag: 'Active on Vybe Connect',
      category: 'suggested',
    });
  }

  return Array.from(byHandle.values());
}

export function getFriendsOverview(uid: string, handle: string): FriendsOverviewPayload {
  const db = getSqlDb();
  const normHandle = normalizeHandle(handle);
  ensureInitialFriendRequestsSeeded(uid, normHandle);

  const directory = buildPublicDirectoryPool(uid, normHandle);
  const directoryByHandle = new Map<string, DirectoryProfileSeed>();
  for (const d of directory) {
    directoryByHandle.set(d.handle.toLowerCase(), d);
  }

  const rows = db
    .prepare(
      `SELECT * FROM friendships
       WHERE requester_uid = ?
          OR lower(requester_handle) = ?
          OR target_uid = ?
          OR lower(target_handle) = ?
       ORDER BY updated_at DESC`
    )
    .all(uid, normHandle, uid, normHandle) as SqlRow[];

  const friends: FriendUserSummary[] = [];
  const incomingRequests: FriendRequestRecord[] = [];
  const sentRequests: FriendRequestRecord[] = [];
  const relatedHandles = new Set<string>();

  for (const row of rows) {
    const id = asStr(row.id);
    const reqUid = asStr(row.requester_uid);
    const reqHandle = normalizeHandle(asStr(row.requester_handle));
    const reqName = asStr(row.requester_name);
    const tgtUid = asStr(row.target_uid);
    const tgtHandle = normalizeHandle(asStr(row.target_handle));
    const tgtName = asStr(row.target_name);
    const status = asStr(row.status, 'pending');
    const createdAt = asStr(row.created_at);
    const updatedAt = asStr(row.updated_at);

    const iAmRequester = reqUid === uid || reqHandle === normHandle;
    const peerUid = iAmRequester ? tgtUid : reqUid;
    const peerHandle = iAmRequester ? tgtHandle : reqHandle;
    if (!peerHandle || peerHandle === normHandle) continue;

    const dir = directoryByHandle.get(peerHandle);
    const peerName =
      (iAmRequester ? tgtName : reqName) ||
      dir?.name ||
      peerHandle.replace(/^@/, '');
    const peerCity = asStr(row.target_city) || dir?.city || 'Vybe Connect';
    const peerBio = asStr(row.target_bio) || dir?.bio || '';

    if (status === 'accepted') {
      relatedHandles.add(peerHandle);
      friends.push({
        uid: peerUid,
        handle: peerHandle,
        name: peerName,
        initials: computeInitials(peerName || peerHandle),
        city: peerCity,
        bio: peerBio,
        interests: dir?.interests ?? [],
        mutualCount: dir?.mutualCount ?? 1,
        verified: dir?.verified ?? false,
        relationStatus: 'friends',
        requestId: id,
        connectedAt: updatedAt || createdAt,
      });
    } else if (status === 'pending') {
      relatedHandles.add(peerHandle);
      if (iAmRequester) {
        sentRequests.push({
          id,
          direction: 'outgoing',
          uid: peerUid,
          handle: peerHandle,
          name: peerName,
          initials: computeInitials(peerName || peerHandle),
          city: peerCity,
          bio: peerBio,
          mutualCount: dir?.mutualCount ?? 1,
          status: 'pending',
          createdAt,
        });
      } else {
        incomingRequests.push({
          id,
          direction: 'incoming',
          uid: peerUid,
          handle: peerHandle,
          name: peerName,
          initials: computeInitials(peerName || peerHandle),
          city: peerCity,
          bio: peerBio,
          mutualCount: dir?.mutualCount ?? 2,
          status: 'pending',
          createdAt,
        });
      }
    }
  }

  const remaining = directory.filter((d) => !relatedHandles.has(d.handle.toLowerCase()));
  const toSummary = (d: DirectoryProfileSeed): FriendUserSummary => ({
    uid: d.uid,
    handle: d.handle,
    name: d.name,
    initials: computeInitials(d.name),
    city: d.city,
    bio: d.bio,
    interests: d.interests,
    mutualCount: d.mutualCount,
    verified: d.verified,
    relationStatus: 'none',
    reasonTag: d.reasonTag,
  });

  const suggestedFriends = remaining
    .filter((d) => d.category === 'suggested')
    .map(toSummary);
  const peopleYouMayKnow = remaining
    .filter((d) => d.category === 'pymk')
    .map(toSummary);

  return {
    friends,
    incomingRequests,
    sentRequests,
    suggestedFriends,
    peopleYouMayKnow,
  };
}

export function searchVybeUsers(
  uid: string,
  handle: string,
  query: string
): FriendUserSummary[] {
  const normHandle = normalizeHandle(handle);
  const overview = getFriendsOverview(uid, normHandle);
  const directory = buildPublicDirectoryPool(uid, normHandle);

  const relationByHandle = new Map<
    string,
    { status: FriendRelationStatus; requestId?: string }
  >();
  for (const f of overview.friends) {
    relationByHandle.set(f.handle.toLowerCase(), {
      status: 'friends',
      requestId: f.requestId,
    });
  }
  for (const req of overview.sentRequests) {
    relationByHandle.set(req.handle.toLowerCase(), {
      status: 'pending_sent',
      requestId: req.id,
    });
  }
  for (const req of overview.incomingRequests) {
    relationByHandle.set(req.handle.toLowerCase(), {
      status: 'pending_received',
      requestId: req.id,
    });
  }

  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? directory.filter(
        (d) =>
          d.handle.toLowerCase().includes(q) ||
          d.name.toLowerCase().includes(q) ||
          d.city.toLowerCase().includes(q) ||
          d.bio.toLowerCase().includes(q) ||
          d.interests.some((tag) => tag.toLowerCase().includes(q))
      )
    : directory;

  return filtered.slice(0, 30).map((d) => {
    const rel = relationByHandle.get(d.handle.toLowerCase());
    return {
      uid: d.uid,
      handle: d.handle,
      name: d.name,
      initials: computeInitials(d.name),
      city: d.city,
      bio: d.bio,
      interests: d.interests,
      mutualCount: d.mutualCount,
      verified: d.verified,
      relationStatus: rel?.status ?? 'none',
      requestId: rel?.requestId,
      reasonTag: d.reasonTag,
    };
  });
}

export function sendFriendRequest(params: {
  uid: string;
  handle: string;
  displayName?: string;
  targetUid?: string;
  targetHandle: string;
  targetName?: string;
  targetCity?: string;
  targetBio?: string;
}): { ok: boolean; error?: string; status?: 'pending' | 'accepted'; requestId?: string } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const normCaller = normalizeHandle(params.handle);
    const normTarget = normalizeHandle(params.targetHandle);
    if (!normTarget || normTarget === '@member') {
      return { ok: false, error: 'Valid target user handle is required.' };
    }
    if (normTarget === normCaller) {
      return { ok: false, error: 'You cannot send a friend request to yourself.' };
    }

    const dirMatch = COMMUNITY_DIRECTORY_PROFILES.find(
      (d) => d.handle.toLowerCase() === normTarget
    );
    const resolvedTargetUid =
      params.targetUid ||
      dirMatch?.uid ||
      `user_${normTarget.replace(/[^a-z0-9_]/g, '')}`;
    const resolvedTargetName =
      String(params.targetName || '').trim().slice(0, 60) ||
      dirMatch?.name ||
      normTarget.replace(/^@/, '');
    const resolvedCity =
      String(params.targetCity || '').trim().slice(0, 50) || dirMatch?.city || '';
    const resolvedBio =
      String(params.targetBio || '').trim().slice(0, 140) || dirMatch?.bio || '';

    const existing = db
      .prepare(
        `SELECT * FROM friendships
         WHERE (
           (requester_uid = ? OR lower(requester_handle) = ?)
           AND (target_uid = ? OR lower(target_handle) = ?)
         ) OR (
           (requester_uid = ? OR lower(requester_handle) = ?)
           AND (target_uid = ? OR lower(target_handle) = ?)
         )
         ORDER BY updated_at DESC
         LIMIT 1`
      )
      .get(
        params.uid,
        normCaller,
        resolvedTargetUid,
        normTarget,
        resolvedTargetUid,
        normTarget,
        params.uid,
        normCaller
      ) as SqlRow | undefined;

    const now = new Date().toISOString();

    if (existing) {
      const existingStatus = asStr(existing.status);
      const existingId = asStr(existing.id);
      const existingReqUid = asStr(existing.requester_uid);
      const existingReqHandle = normalizeHandle(asStr(existing.requester_handle));
      const callerWasRequester =
        existingReqUid === params.uid || existingReqHandle === normCaller;

      if (existingStatus === 'accepted') {
        return { ok: true, status: 'accepted', requestId: existingId };
      }
      if (existingStatus === 'pending') {
        if (!callerWasRequester) {
          db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?').run(
            'accepted',
            now,
            existingId
          );
          createServerFollow(params.uid, normTarget);
          return { ok: true, status: 'accepted', requestId: existingId };
        }
        return { ok: true, status: 'pending', requestId: existingId };
      }
      // Previously declined — allow a fresh request from caller
      db.prepare(
        `UPDATE friendships
         SET requester_uid = ?, requester_handle = ?, requester_name = ?,
             target_uid = ?, target_handle = ?, target_name = ?,
             target_city = ?, target_bio = ?, status = 'pending', updated_at = ?
         WHERE id = ?`
      ).run(
        params.uid,
        normCaller,
        String(params.displayName || normCaller.replace(/^@/, '')).slice(0, 60),
        resolvedTargetUid,
        normTarget,
        resolvedTargetName,
        resolvedCity,
        resolvedBio,
        now,
        existingId
      );
      return { ok: true, status: 'pending', requestId: existingId };
    }

    const id = `fr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    db.prepare(
      `INSERT INTO friendships (
        id, requester_uid, requester_handle, requester_name,
        target_uid, target_handle, target_name, target_city, target_bio,
        status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
    ).run(
      id,
      params.uid,
      normCaller,
      String(params.displayName || normCaller.replace(/^@/, '')).slice(0, 60),
      resolvedTargetUid,
      normTarget,
      resolvedTargetName,
      resolvedCity,
      resolvedBio,
      now,
      now
    );
    return { ok: true, status: 'pending', requestId: id };
  });
}

export function respondToFriendRequest(params: {
  uid: string;
  handle: string;
  requestId: string;
  action: 'accept' | 'decline';
}): { ok: boolean; error?: string; status?: 'accepted' | 'declined' } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const normHandle = normalizeHandle(params.handle);
    const row = db
      .prepare('SELECT * FROM friendships WHERE id = ? LIMIT 1')
      .get(params.requestId) as SqlRow | undefined;
    if (!row) {
      return { ok: false, error: 'Friend request not found.' };
    }

    const tgtUid = asStr(row.target_uid);
    const tgtHandle = normalizeHandle(asStr(row.target_handle));
    if (tgtUid !== params.uid && tgtHandle !== normHandle) {
      return { ok: false, error: 'Only the recipient can respond to this friend request.' };
    }

    const nextStatus = params.action === 'accept' ? 'accepted' : 'declined';
    const now = new Date().toISOString();
    db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      now,
      params.requestId
    );

    if (nextStatus === 'accepted') {
      const peerHandle = normalizeHandle(asStr(row.requester_handle));
      if (peerHandle && peerHandle !== normHandle) {
        createServerFollow(params.uid, peerHandle);
      }
    }

    return { ok: true, status: nextStatus };
  });
}

export function removeFriendOrCancelRequest(params: {
  uid: string;
  handle: string;
  requestId?: string;
  targetHandle?: string;
}): { ok: boolean; error?: string } {
  const db = getSqlDb();
  const normCaller = normalizeHandle(params.handle);

  if (params.requestId) {
    const info = db
      .prepare(
        `DELETE FROM friendships
         WHERE id = ?
           AND (requester_uid = ? OR lower(requester_handle) = ? OR target_uid = ? OR lower(target_handle) = ?)`
      )
      .run(params.requestId, params.uid, normCaller, params.uid, normCaller);
    if (Number(info.changes ?? 0) === 0) {
      return { ok: false, error: 'Friend connection not found.' };
    }
    return { ok: true };
  }

  if (params.targetHandle) {
    const normTarget = normalizeHandle(params.targetHandle);
    db.prepare(
      `DELETE FROM friendships
       WHERE ((requester_uid = ? OR lower(requester_handle) = ?) AND lower(target_handle) = ?)
          OR ((target_uid = ? OR lower(target_handle) = ?) AND lower(requester_handle) = ?)`
    ).run(params.uid, normCaller, normTarget, params.uid, normCaller, normTarget);
    return { ok: true };
  }

  return { ok: false, error: 'requestId or targetHandle is required.' };
}

export function matchHashedContacts(params: {
  uid: string;
  handle: string;
  entries: Array<{ contactId: string; displayName: string; phoneHashes: string[] }>;
  selfPhoneHash?: string;
}): { matches: SyncedContactMatch[] } {
  const db = getSqlDb();
  const normCaller = normalizeHandle(params.handle);
  const overview = getFriendsOverview(params.uid, normCaller);

  // Store only a one-way SHA-256 hash if user opted in; never accept raw phone numbers
  const isSha256Hex = (h: unknown): h is string =>
    typeof h === 'string' && /^[a-f0-9]{64}$/i.test(h.trim());

  if (isSha256Hex(params.selfPhoneHash)) {
    db.prepare(
      `INSERT INTO contact_hash_directory (uid, handle, phone_hash, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET handle = excluded.handle, phone_hash = excluded.phone_hash, updated_at = excluded.updated_at`
    ).run(params.uid, normCaller, params.selfPhoneHash.trim().toLowerCase(), new Date().toISOString());
  }

  const relationByHandle = new Map<
    string,
    { status: FriendRelationStatus; requestId?: string }
  >();
  for (const f of overview.friends) {
    relationByHandle.set(f.handle.toLowerCase(), { status: 'friends', requestId: f.requestId });
  }
  for (const r of overview.sentRequests) {
    relationByHandle.set(r.handle.toLowerCase(), { status: 'pending_sent', requestId: r.id });
  }
  for (const r of overview.incomingRequests) {
    relationByHandle.set(r.handle.toLowerCase(), { status: 'pending_received', requestId: r.id });
  }

  const allHashes = new Set<string>();
  const cleanEntries = (Array.isArray(params.entries) ? params.entries : [])
    .slice(0, 250)
    .map((entry) => {
      const validHashes = (Array.isArray(entry.phoneHashes) ? entry.phoneHashes : [])
        .filter(isSha256Hex)
        .map((h) => h.trim().toLowerCase())
        .slice(0, 5);
      for (const h of validHashes) allHashes.add(h);
      return {
        contactId: String(entry.contactId || '').slice(0, 64),
        displayName: String(entry.displayName || 'Contact').trim().slice(0, 60) || 'Contact',
        phoneHashes: validHashes,
      };
    });

  const directoryByHash = new Map<string, { uid: string; handle: string; name: string }>();
  if (allHashes.size > 0) {
    const hashList = Array.from(allHashes);
    const placeholders = hashList.map(() => '?').join(',');
    const rows = db
      .prepare(
        `SELECT c.phone_hash, c.uid, c.handle, u.display_name
         FROM contact_hash_directory c
         LEFT JOIN user_accounts u ON u.uid = c.uid
         WHERE c.phone_hash IN (${placeholders})
           AND c.uid != ?`
      )
      .all(...(hashList as SQLInputValue[]), params.uid) as SqlRow[];

    for (const row of rows) {
      const ph = asStr(row.phone_hash).toLowerCase();
      const matchedHandle = normalizeHandle(asStr(row.handle));
      if (!ph || !matchedHandle || matchedHandle === normCaller) continue;
      directoryByHash.set(ph, {
        uid: asStr(row.uid),
        handle: matchedHandle,
        name: asStr(row.display_name) || matchedHandle.replace(/^@/, ''),
      });
    }
  }

  const matches: SyncedContactMatch[] = cleanEntries.map((entry) => {
    let found: { uid: string; handle: string; name: string } | undefined;
    for (const h of entry.phoneHashes) {
      const hit = directoryByHash.get(h);
      if (hit) {
        found = hit;
        break;
      }
    }
    if (!found) {
      return {
        contactId: entry.contactId,
        displayName: entry.displayName,
        matchedUser: null,
      };
    }
    const rel = relationByHandle.get(found.handle.toLowerCase());
    return {
      contactId: entry.contactId,
      displayName: entry.displayName,
      matchedUser: {
        uid: found.uid,
        handle: found.handle,
        name: found.name,
        initials: computeInitials(found.name),
        relationStatus: rel?.status ?? 'none',
        requestId: rel?.requestId,
        reasonTag: 'Matched securely from encrypted phone hash',
      },
    };
  });

  return { matches };
}

export function clearHashedContactRegistration(uid: string): void {
  getSqlDb().prepare('DELETE FROM contact_hash_directory WHERE uid = ?').run(uid);
}

/* ================= VYBE PREMIUM (VYBE+) SUBSCRIPTION & ENTITLEMENT ENGINE ================= */

const ALLOWED_PROFILE_THEMES = new Set<PremiumProfileThemeId>([
  'default',
  'obsidian_noir',
  'royal_amethyst',
  'platinum_monolith',
  'velvet_eclipse',
]);

const ALLOWED_PROFILE_EFFECTS = new Set<PremiumProfileEffectId>([
  'none',
  'pulse_ring',
  'amethyst_shimmer',
  'obsidian_aura',
]);

export function normalizeSubscriptionPlanId(raw?: string | null): SubscriptionPlanId {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'vybe_plus_annual' || s === 'annual' || s === 'yearly' || s === 'ultimate') {
    return 'vybe_plus_annual';
  }
  return 'vybe_plus_monthly';
}

function sanitizePaystackPlanCode(raw?: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  // Paystack subscription plan codes always begin with PLN_. Reject API keys (sk_/pk_) or arbitrary strings.
  if (!/^PLN_[A-Za-z0-9_-]{4,}$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function getPremiumPlanConfig(): PremiumPlanConfig {
  const saved = getPlatformSetting<Partial<PremiumPlanConfig> | null>('premium_config', null);
  const envMonthlyPlan = sanitizePaystackPlanCode(process.env.PAYSTACK_MONTHLY_PLAN_CODE);
  const envAnnualPlan = sanitizePaystackPlanCode(process.env.PAYSTACK_ANNUAL_PLAN_CODE);
  const base = DEFAULT_PREMIUM_PLAN_CONFIG;
  return {
    enabled: typeof saved?.enabled === 'boolean' ? saved.enabled : base.enabled,
    monthlyPriceKes: Math.max(50, Math.round(Number(saved?.monthlyPriceKes ?? base.monthlyPriceKes))),
    annualPriceKes: Math.max(100, Math.round(Number(saved?.annualPriceKes ?? base.annualPriceKes))),
    additionalDailyBoosts: Math.max(
      0,
      Math.min(50, Math.round(Number(saved?.additionalDailyBoosts ?? base.additionalDailyBoosts)))
    ),
    freeDailyBoosts: Math.max(
      0,
      Math.min(10, Math.round(Number(saved?.freeDailyBoosts ?? base.freeDailyBoosts)))
    ),
    paystackMonthlyPlanCode:
      sanitizePaystackPlanCode(saved?.paystackMonthlyPlanCode) || envMonthlyPlan,
    paystackAnnualPlanCode:
      sanitizePaystackPlanCode(saved?.paystackAnnualPlanCode) || envAnnualPlan,
    googlePlayMonthlySku:
      (typeof saved?.googlePlayMonthlySku === 'string' && saved.googlePlayMonthlySku.trim()) ||
      base.googlePlayMonthlySku,
    googlePlayAnnualSku:
      (typeof saved?.googlePlayAnnualSku === 'string' && saved.googlePlayAnnualSku.trim()) ||
      base.googlePlayAnnualSku,
    benefits: {
      adFree: saved?.benefits?.adFree ?? base.benefits.adFree,
      discoverBoosts: saved?.benefits?.discoverBoosts ?? base.benefits.discoverBoosts,
      profileCustomization: saved?.benefits?.profileCustomization ?? base.benefits.profileCustomization,
      creatorAnalytics: saved?.benefits?.creatorAnalytics ?? base.benefits.creatorAnalytics,
      connectionPreferences: saved?.benefits?.connectionPreferences ?? base.benefits.connectionPreferences,
      communityFeatures: saved?.benefits?.communityFeatures ?? base.benefits.communityFeatures,
      createStudioTools: saved?.benefits?.createStudioTools ?? base.benefits.createStudioTools,
    },
    updatedAt: saved?.updatedAt,
    updatedBy: saved?.updatedBy,
  };
}

export function getPublicPremiumPlanConfig(): PremiumPlanConfig {
  const cfg = getPremiumPlanConfig();
  return {
    ...cfg,
    paystackMonthlyPlanCode: undefined,
    paystackAnnualPlanCode: undefined,
  };
}

function appendSubscriptionAuditLog(params: {
  actorUid: string;
  actorRole: string;
  targetUid?: string;
  action: string;
  details: Record<string, unknown>;
}) {
  getSqlDb()
    .prepare(
      `INSERT INTO subscription_audit_logs (id, actor_uid, actor_role, target_uid, action, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      `saud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      params.actorUid,
      params.actorRole,
      params.targetUid ?? null,
      params.action,
      JSON.stringify(params.details || {}),
      new Date().toISOString()
    );
}

function appendSubscriptionNotification(params: {
  uid: string;
  kind: SubscriptionNotification['kind'];
  title: string;
  message: string;
}) {
  getSqlDb()
    .prepare(
      `INSERT INTO subscription_notifications (id, uid, kind, title, message, read, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`
    )
    .run(
      `snot_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      params.uid,
      params.kind,
      params.title.slice(0, 120),
      params.message.slice(0, 320),
      new Date().toISOString()
    );
}

export function updatePremiumPlanConfig(
  patch: Partial<PremiumPlanConfig>,
  actorUid: string
): PremiumPlanConfig {
  const current = getPremiumPlanConfig();
  const nextBenefits: PremiumBenefitsConfig = {
    adFree: patch.benefits?.adFree ?? current.benefits.adFree,
    discoverBoosts: patch.benefits?.discoverBoosts ?? current.benefits.discoverBoosts,
    profileCustomization: patch.benefits?.profileCustomization ?? current.benefits.profileCustomization,
    creatorAnalytics: patch.benefits?.creatorAnalytics ?? current.benefits.creatorAnalytics,
    connectionPreferences: patch.benefits?.connectionPreferences ?? current.benefits.connectionPreferences,
    communityFeatures: patch.benefits?.communityFeatures ?? current.benefits.communityFeatures,
    createStudioTools: patch.benefits?.createStudioTools ?? current.benefits.createStudioTools,
  };

  const monthlyPriceKes = Math.max(
    50,
    Math.min(50000, Math.round(Number(patch.monthlyPriceKes ?? current.monthlyPriceKes)))
  );
  const annualPriceKes = Math.max(
    100,
    Math.min(500000, Math.round(Number(patch.annualPriceKes ?? current.annualPriceKes)))
  );
  const additionalDailyBoosts = Math.max(
    0,
    Math.min(50, Math.round(Number(patch.additionalDailyBoosts ?? current.additionalDailyBoosts)))
  );
  const freeDailyBoosts = Math.max(
    0,
    Math.min(10, Math.round(Number(patch.freeDailyBoosts ?? current.freeDailyBoosts)))
  );

  const updated: PremiumPlanConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    monthlyPriceKes,
    annualPriceKes,
    additionalDailyBoosts,
    freeDailyBoosts,
    paystackMonthlyPlanCode:
      typeof patch.paystackMonthlyPlanCode === 'string'
        ? sanitizePaystackPlanCode(patch.paystackMonthlyPlanCode)
        : sanitizePaystackPlanCode(current.paystackMonthlyPlanCode),
    paystackAnnualPlanCode:
      typeof patch.paystackAnnualPlanCode === 'string'
        ? sanitizePaystackPlanCode(patch.paystackAnnualPlanCode)
        : sanitizePaystackPlanCode(current.paystackAnnualPlanCode),
    googlePlayMonthlySku:
      (typeof patch.googlePlayMonthlySku === 'string' && patch.googlePlayMonthlySku.trim()) ||
      current.googlePlayMonthlySku,
    googlePlayAnnualSku:
      (typeof patch.googlePlayAnnualSku === 'string' && patch.googlePlayAnnualSku.trim()) ||
      current.googlePlayAnnualSku,
    benefits: nextBenefits,
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
  };

  setPlatformSetting('premium_config', updated);
  appendSubscriptionAuditLog({
    actorUid,
    actorRole: 'admin',
    action: 'update_premium_config',
    details: {
      enabled: updated.enabled,
      monthlyPriceKes: updated.monthlyPriceKes,
      annualPriceKes: updated.annualPriceKes,
      additionalDailyBoosts: updated.additionalDailyBoosts,
      freeDailyBoosts: updated.freeDailyBoosts,
      benefits: updated.benefits,
    },
  });

  return updated;
}

function getNextUtcResetIso(): string {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  );
  return next.toISOString();
}

function defaultSubscriptionRow(uid: string) {
  const now = new Date().toISOString();
  return {
    uid,
    subscription_id: `sub_${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'member'}`,
    plan_id: null as string | null,
    billing_cycle: null as string | null,
    price_kes: 0,
    currency: 'KES',
    provider: null as string | null,
    provider_reference: null as string | null,
    provider_subscription_code: null as string | null,
    play_purchase_token: null as string | null,
    start_date: null as string | null,
    renewal_date: null as string | null,
    expiration_date: null as string | null,
    status: 'free',
    canceled_at: null as string | null,
    auto_renew: 0,
    show_badge: 1,
    profile_theme: 'default',
    profile_effect: 'none',
    custom_tagline: '',
    connection_categories_json: '{}',
    connection_prefs_json: '{}',
    created_at: now,
    updated_at: now,
  };
}

function ensureUserSubscriptionRow(uid: string): SqlRow {
  const db = getSqlDb();
  const existing = db
    .prepare('SELECT * FROM user_subscriptions WHERE uid = ? LIMIT 1')
    .get(uid) as SqlRow | undefined;
  if (existing) return existing;

  const d = defaultSubscriptionRow(uid);
  db.prepare(
    `INSERT INTO user_subscriptions (
      uid, subscription_id, plan_id, billing_cycle, price_kes, currency, provider,
      provider_reference, provider_subscription_code, play_purchase_token, start_date,
      renewal_date, expiration_date, status, canceled_at, auto_renew, show_badge,
      profile_theme, profile_effect, custom_tagline, connection_categories_json,
      connection_prefs_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    d.uid,
    d.subscription_id,
    d.plan_id,
    d.billing_cycle,
    d.price_kes,
    d.currency,
    d.provider,
    d.provider_reference,
    d.provider_subscription_code,
    d.play_purchase_token,
    d.start_date,
    d.renewal_date,
    d.expiration_date,
    d.status,
    d.canceled_at,
    d.auto_renew,
    d.show_badge,
    d.profile_theme,
    d.profile_effect,
    d.custom_tagline,
    d.connection_categories_json,
    d.connection_prefs_json,
    d.created_at,
    d.updated_at
  );
  return db.prepare('SELECT * FROM user_subscriptions WHERE uid = ? LIMIT 1').get(uid) as SqlRow;
}

export function validateAndNormalizeSubscriptionExpiration(uid: string): SqlRow {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = ensureUserSubscriptionRow(uid);
    const status = asStr(row.status, 'free') as SubscriptionStatus;
    const expStr = row.expiration_date ? asStr(row.expiration_date) : '';
    const nowMs = Date.now();

    if ((status === 'active' || status === 'canceled') && expStr) {
      const expMs = Date.parse(expStr);
      if (Number.isFinite(expMs) && expMs <= nowMs) {
        const nowIso = new Date().toISOString();
        db.prepare(
          `UPDATE user_subscriptions
           SET status = 'expired', auto_renew = 0, updated_at = ?
           WHERE uid = ?`
        ).run(nowIso, uid);

        appendSubscriptionNotification({
          uid,
          kind: 'expired',
          title: 'VYBE+ Membership Expired',
          message:
            'Your VYBE PREMIUM billing period ended. Renew anytime to restore ad-free access, +5 daily boosts, and analytics.',
        });

        appendSubscriptionAuditLog({
          actorUid: 'system',
          actorRole: 'system',
          targetUid: uid,
          action: 'subscription_expired',
          details: { previousStatus: status, expirationDate: expStr },
        });

        return db
          .prepare('SELECT * FROM user_subscriptions WHERE uid = ? LIMIT 1')
          .get(uid) as SqlRow;
      }
    }

    return row;
  });
}

function rowToSubscriptionTransaction(row: SqlRow): SubscriptionTransactionRecord {
  return {
    id: asStr(row.id),
    uid: asStr(row.uid),
    subscriptionId: asStr(row.subscription_id),
    planId: normalizeSubscriptionPlanId(asStr(row.plan_id)),
    billingCycle: asStr(row.billing_cycle) === 'annual' ? 'annual' : 'monthly',
    amountKes: asNum(row.amount_kes, 0),
    usdAmount: asNum(row.usd_amount, 0),
    currency: asStr(row.currency, 'KES'),
    provider: (asStr(row.provider, 'paystack') as SubscriptionTransactionRecord['provider']),
    reference: asStr(row.reference),
    gatewayOrderId: row.gateway_order_id ? asStr(row.gateway_order_id) : undefined,
    playPurchaseToken: row.play_purchase_token ? asStr(row.play_purchase_token) : undefined,
    eventType: asStr(row.event_type, 'initial_purchase') as SubscriptionTransactionRecord['eventType'],
    status: asStr(row.status, 'pending') as SubscriptionTransactionRecord['status'],
    failureReason: row.failure_reason ? asStr(row.failure_reason) : undefined,
    verifiedAt: row.verified_at ? asStr(row.verified_at) : undefined,
    createdAt: asStr(row.created_at),
  };
}

function computeEntitlementsFromRow(row: SqlRow, planConfig: PremiumPlanConfig): PremiumEntitlements {
  const status = asStr(row.status, 'free') as SubscriptionStatus;
  const expStr = row.expiration_date ? asStr(row.expiration_date) : '';
  const expMs = expStr ? Date.parse(expStr) : 0;
  const withinPeriod = Boolean(expStr && Number.isFinite(expMs) && expMs > Date.now());
  const isActive = status === 'active' || (status === 'canceled' && withinPeriod);

  return {
    isActive,
    adFree: isActive && planConfig.benefits.adFree,
    discoverPremium: isActive && planConfig.benefits.discoverBoosts,
    profilePremium: isActive && planConfig.benefits.profileCustomization,
    creatorAnalytics: isActive && planConfig.benefits.creatorAnalytics,
    connectionPremium: isActive && planConfig.benefits.connectionPreferences,
    communityPremium: isActive && planConfig.benefits.communityFeatures,
    createPremiumTools: isActive && planConfig.benefits.createStudioTools,
  };
}

export function getDiscoverBoostQuotaForUid(
  uid: string,
  entitlements: PremiumEntitlements,
  planConfig: PremiumPlanConfig
): DiscoverBoostStatus {
  const db = getSqlDb();
  const usageDate = getUtcDayKey();
  const rows = db
    .prepare(
      `SELECT * FROM discover_boost_usage
       WHERE uid = ? AND usage_date = ?
       ORDER BY created_at DESC`
    )
    .all(uid, usageDate) as SqlRow[];

  const historyRows = db
    .prepare(
      `SELECT * FROM discover_boost_usage
       WHERE uid = ?
       ORDER BY created_at DESC
       LIMIT 25`
    )
    .all(uid) as SqlRow[];

  const freeDailyLimit = Math.max(0, planConfig.freeDailyBoosts ?? 1);
  const premiumAdditionalDaily =
    entitlements.discoverPremium ? Math.max(0, planConfig.additionalDailyBoosts ?? 5) : 0;
  const totalDailyLimit = freeDailyLimit + premiumAdditionalDaily;
  const usedToday = rows.length;
  const remainingToday = Math.max(0, totalDailyLimit - usedToday);

  const history: DiscoverBoostHistoryEntry[] = historyRows.map((r) => ({
    id: asStr(r.id),
    usageDate: asStr(r.usage_date),
    boostType: asStr(r.boost_type) === 'premium' ? 'premium' : 'free',
    sessionId: r.session_id ? asStr(r.session_id) : undefined,
    targetFilter: r.target_filter ? asStr(r.target_filter) : undefined,
    createdAt: asStr(r.created_at),
  }));

  return {
    usageDate,
    freeDailyLimit,
    premiumAdditionalDaily,
    totalDailyLimit,
    usedToday,
    remainingToday,
    resetAtIso: getNextUtcResetIso(),
    history,
  };
}

export function getUserPremiumState(uid: string): UserSubscriptionState {
  const planConfig = getPremiumPlanConfig();
  const row = validateAndNormalizeSubscriptionExpiration(uid);
  const entitlements = computeEntitlementsFromRow(row, planConfig);
  const boostQuota = getDiscoverBoostQuotaForUid(uid, entitlements, planConfig);

  let connectionCategories: Record<string, string> = {};
  try {
    connectionCategories = JSON.parse(asStr(row.connection_categories_json, '{}')) as Record<
      string,
      string
    >;
  } catch {
    connectionCategories = {};
  }

  let discoveryPreferences: PremiumUserPreferences['discoveryPreferences'] = {};
  try {
    discoveryPreferences = JSON.parse(
      asStr(row.connection_prefs_json, '{}')
    ) as PremiumUserPreferences['discoveryPreferences'];
  } catch {
    discoveryPreferences = {};
  }

  const rawTheme = asStr(row.profile_theme, 'default') as PremiumProfileThemeId;
  const rawEffect = asStr(row.profile_effect, 'none') as PremiumProfileEffectId;

  const db = getSqlDb();
  const transactions = (
    db
      .prepare('SELECT * FROM subscription_transactions WHERE uid = ? ORDER BY created_at DESC LIMIT 50')
      .all(uid) as SqlRow[]
  ).map(rowToSubscriptionTransaction);

  const notifications: SubscriptionNotification[] = (
    db
      .prepare('SELECT * FROM subscription_notifications WHERE uid = ? ORDER BY created_at DESC LIMIT 20')
      .all(uid) as SqlRow[]
  ).map((n) => ({
    id: asStr(n.id),
    uid: asStr(n.uid),
    kind: asStr(n.kind, 'activation') as SubscriptionNotification['kind'],
    title: asStr(n.title),
    message: asStr(n.message),
    read: asBool(n.read),
    createdAt: asStr(n.created_at),
  }));

  const status = asStr(row.status, 'free') as SubscriptionStatus;

  return {
    uid,
    subscriptionId: asStr(row.subscription_id),
    planId: row.plan_id ? normalizeSubscriptionPlanId(asStr(row.plan_id)) : null,
    billingCycle:
      row.billing_cycle === 'annual' ? 'annual' : row.billing_cycle === 'monthly' ? 'monthly' : null,
    priceKes: asNum(row.price_kes, 0),
    currency: asStr(row.currency, 'KES'),
    provider: row.provider ? (asStr(row.provider) as UserSubscriptionState['provider']) : null,
    providerReference: row.provider_reference ? asStr(row.provider_reference) : undefined,
    startDate: row.start_date ? asStr(row.start_date) : undefined,
    renewalDate: row.renewal_date ? asStr(row.renewal_date) : undefined,
    expirationDate: row.expiration_date ? asStr(row.expiration_date) : undefined,
    status,
    canceledAt: row.canceled_at ? asStr(row.canceled_at) : undefined,
    autoRenew: asBool(row.auto_renew),
    entitlements,
    boostQuota,
    preferences: {
      showBadge: asBool(row.show_badge),
      profileTheme: entitlements.profilePremium && ALLOWED_PROFILE_THEMES.has(rawTheme) ? rawTheme : 'default',
      profileEffect: entitlements.profilePremium && ALLOWED_PROFILE_EFFECTS.has(rawEffect) ? rawEffect : 'none',
      customTagline: entitlements.profilePremium ? asStr(row.custom_tagline, '') : '',
      connectionCategories: entitlements.connectionPremium ? connectionCategories : {},
      discoveryPreferences: entitlements.connectionPremium ? discoveryPreferences : {},
    },
    planConfig: getPublicPremiumPlanConfig(),
    transactions,
    notifications,
  };
}

export function recordPendingSubscriptionAttempt(params: {
  uid: string;
  planId: SubscriptionPlanId;
  amountKes: number;
  usdAmount: number;
  currency: string;
  provider: 'paystack' | 'paypal' | 'google_play';
  reference: string;
  gatewayOrderId?: string;
  playPurchaseToken?: string;
}): void {
  runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = validateAndNormalizeSubscriptionExpiration(params.uid);
    const currentStatus = asStr(row.status, 'free') as SubscriptionStatus;
    const expStr = row.expiration_date ? asStr(row.expiration_date) : '';
    const hasActiveUnexpired =
      (currentStatus === 'active' || currentStatus === 'canceled') &&
      Boolean(expStr && Date.parse(expStr) > Date.now());
    const nowIso = new Date().toISOString();
    const billingCycle = params.planId === 'vybe_plus_annual' ? 'annual' : 'monthly';
    const subId = asStr(row.subscription_id);

    if (!hasActiveUnexpired) {
      db.prepare(
        `UPDATE user_subscriptions
         SET plan_id = ?, billing_cycle = ?, price_kes = ?, currency = ?, provider = ?,
             provider_reference = ?, status = 'pending', updated_at = ?
         WHERE uid = ?`
      ).run(
        params.planId,
        billingCycle,
        roundCurrency2(params.amountKes),
        params.currency.toUpperCase(),
        params.provider,
        params.reference,
        nowIso,
        params.uid
      );
    }

    db.prepare(
      `INSERT OR IGNORE INTO subscription_transactions (
        id, uid, subscription_id, plan_id, billing_cycle, amount_kes, usd_amount, currency,
        provider, reference, gateway_order_id, play_purchase_token, event_type, status,
        failure_reason, verified_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'initial_purchase', 'pending', NULL, NULL, ?)`
    ).run(
      `subtx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      params.uid,
      subId,
      params.planId,
      billingCycle,
      roundCurrency2(params.amountKes),
      roundCurrency2(params.usdAmount),
      params.currency.toUpperCase(),
      params.provider,
      params.reference,
      params.gatewayOrderId ?? null,
      params.playPurchaseToken ?? null,
      nowIso
    );
  });
}

export function recordSubscriptionPaymentFailure(params: {
  uid: string;
  reference: string;
  provider: 'paystack' | 'paypal' | 'google_play';
  planId: SubscriptionPlanId;
  amountKes: number;
  usdAmount: number;
  currency: string;
  reason: string;
}): void {
  runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = validateAndNormalizeSubscriptionExpiration(params.uid);
    const currentStatus = asStr(row.status, 'free') as SubscriptionStatus;
    const expStr = row.expiration_date ? asStr(row.expiration_date) : '';
    const hasActiveUnexpired =
      (currentStatus === 'active' || currentStatus === 'canceled') &&
      Boolean(expStr && Date.parse(expStr) > Date.now());
    const nowIso = new Date().toISOString();
    const billingCycle = params.planId === 'vybe_plus_annual' ? 'annual' : 'monthly';
    const subId = asStr(row.subscription_id);

    if (!hasActiveUnexpired) {
      db.prepare(
        `UPDATE user_subscriptions
         SET status = 'payment_failed', auto_renew = 0, updated_at = ?
         WHERE uid = ?`
      ).run(nowIso, params.uid);
    }

    const existingSubTx = db
      .prepare('SELECT id FROM subscription_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;

    if (existingSubTx) {
      db.prepare(
        `UPDATE subscription_transactions
         SET status = 'failed', event_type = 'payment_failed', failure_reason = ?
         WHERE reference = ?`
      ).run(params.reason.slice(0, 300), params.reference);
    } else {
      db.prepare(
        `INSERT INTO subscription_transactions (
          id, uid, subscription_id, plan_id, billing_cycle, amount_kes, usd_amount, currency,
          provider, reference, gateway_order_id, play_purchase_token, event_type, status,
          failure_reason, verified_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'payment_failed', 'failed', ?, NULL, ?)`
      ).run(
        `subtx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        params.uid,
        subId,
        params.planId,
        billingCycle,
        roundCurrency2(params.amountKes),
        roundCurrency2(params.usdAmount),
        (params.currency || 'KES').toUpperCase(),
        params.provider,
        params.reference,
        params.reason.slice(0, 300),
        nowIso
      );
    }

    appendSubscriptionNotification({
      uid: params.uid,
      kind: 'payment_failed',
      title: 'VYBE+ Payment Failed',
      message: `${params.reason} Membership benefits remain inactive until payment is confirmed.`,
    });

    appendSubscriptionAuditLog({
      actorUid: params.uid,
      actorRole: 'user',
      targetUid: params.uid,
      action: 'subscription_payment_failed',
      details: { reference: params.reference, provider: params.provider, reason: params.reason },
    });
  });
}

export function activateOrRenewSubscriptionFromVerifiedPayment(params: {
  uid: string;
  handle?: string;
  planId: SubscriptionPlanId;
  provider: 'paystack' | 'paypal' | 'google_play';
  reference: string;
  gatewayOrderId?: string;
  providerSubscriptionCode?: string;
  playPurchaseToken?: string;
  amountKes: number;
  usdAmount: number;
  currency?: string;
  verifiedAt?: string;
  explicitExpirationIso?: string;
}): { duplicate: boolean; state: UserSubscriptionState } {
  const duplicate = runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = ensureUserSubscriptionRow(params.uid);
    const nowIso = params.verifiedAt || new Date().toISOString();
    const existingVerifiedTx = db
      .prepare(
        `SELECT id FROM subscription_transactions
         WHERE reference = ? AND status = 'successful' LIMIT 1`
      )
      .get(params.reference) as SqlRow | undefined;

    if (existingVerifiedTx) {
      return true;
    }

    const billingCycle = params.planId === 'vybe_plus_annual' ? 'annual' : 'monthly';
    const durationDays = billingCycle === 'annual' ? 365 : 30;
    const prevExpStr = row.expiration_date ? asStr(row.expiration_date) : '';
    const prevExpMs = prevExpStr ? Date.parse(prevExpStr) : 0;
    const nowMs = Date.parse(nowIso) || Date.now();
    const isRenewal = Boolean(row.start_date && prevExpMs > 0);
    const anchorMs = prevExpMs > nowMs && asStr(row.status) === 'active' ? prevExpMs : nowMs;
    const computedExpIso =
      params.explicitExpirationIso && Number.isFinite(Date.parse(params.explicitExpirationIso))
        ? new Date(params.explicitExpirationIso).toISOString()
        : new Date(anchorMs + durationDays * 24 * 60 * 60 * 1000).toISOString();
    const startDate =
      asStr(row.status) === 'active' && row.start_date ? asStr(row.start_date) : nowIso;
    const subId = asStr(row.subscription_id);

    db.prepare(
      `UPDATE user_subscriptions
       SET plan_id = ?,
           billing_cycle = ?,
           price_kes = ?,
           currency = ?,
           provider = ?,
           provider_reference = ?,
           provider_subscription_code = COALESCE(?, provider_subscription_code),
           play_purchase_token = COALESCE(?, play_purchase_token),
           start_date = ?,
           renewal_date = ?,
           expiration_date = ?,
           status = 'active',
           canceled_at = NULL,
           auto_renew = 1,
           updated_at = ?
       WHERE uid = ?`
    ).run(
      params.planId,
      billingCycle,
      roundCurrency2(params.amountKes),
      (params.currency || 'KES').toUpperCase(),
      params.provider,
      params.reference,
      params.providerSubscriptionCode ?? null,
      params.playPurchaseToken ?? null,
      startDate,
      computedExpIso,
      computedExpIso,
      nowIso,
      params.uid
    );

    const existingPendingTx = db
      .prepare('SELECT id FROM subscription_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;

    if (existingPendingTx) {
      db.prepare(
        `UPDATE subscription_transactions
         SET plan_id = ?, billing_cycle = ?, amount_kes = ?, usd_amount = ?, currency = ?,
             provider = ?, gateway_order_id = COALESCE(?, gateway_order_id),
             play_purchase_token = COALESCE(?, play_purchase_token),
             event_type = ?, status = 'successful', failure_reason = NULL, verified_at = ?
         WHERE reference = ?`
      ).run(
        params.planId,
        billingCycle,
        roundCurrency2(params.amountKes),
        roundCurrency2(params.usdAmount),
        (params.currency || 'KES').toUpperCase(),
        params.provider,
        params.gatewayOrderId ?? null,
        params.playPurchaseToken ?? null,
        isRenewal ? 'renewal' : 'initial_purchase',
        nowIso,
        params.reference
      );
    } else {
      db.prepare(
        `INSERT INTO subscription_transactions (
          id, uid, subscription_id, plan_id, billing_cycle, amount_kes, usd_amount, currency,
          provider, reference, gateway_order_id, play_purchase_token, event_type, status,
          failure_reason, verified_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'successful', NULL, ?, ?)`
      ).run(
        `subtx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        params.uid,
        subId,
        params.planId,
        billingCycle,
        roundCurrency2(params.amountKes),
        roundCurrency2(params.usdAmount),
        (params.currency || 'KES').toUpperCase(),
        params.provider,
        params.reference,
        params.gatewayOrderId ?? null,
        params.playPurchaseToken ?? null,
        isRenewal ? 'renewal' : 'initial_purchase',
        nowIso,
        nowIso
      );
    }

    appendSubscriptionNotification({
      uid: params.uid,
      kind: isRenewal ? 'renewal' : 'activation',
      title: isRenewal ? 'VYBE+ Membership Renewed' : 'Welcome to VYBE PREMIUM (VYBE+)',
      message: `${
        billingCycle === 'annual' ? 'Annual Plan' : 'Monthly Plan'
      } verified via ${params.provider.toUpperCase()}. Next renewal date: ${new Date(
        computedExpIso
      ).toLocaleDateString()}.`,
    });

    appendSubscriptionAuditLog({
      actorUid: params.uid,
      actorRole: 'system_verified',
      targetUid: params.uid,
      action: isRenewal ? 'subscription_renewed' : 'subscription_activated',
      details: {
        planId: params.planId,
        provider: params.provider,
        reference: params.reference,
        amountKes: params.amountKes,
        expirationDate: computedExpIso,
      },
    });

    return false;
  });

  return { duplicate, state: getUserPremiumState(params.uid) };
}

export function cancelUserSubscription(params: {
  uid: string;
  reason?: string;
  actorUid?: string;
  actorRole?: string;
}): { ok: boolean; error?: string; state: UserSubscriptionState } {
  const result = runInSqlTransaction(() => {
    const db = getSqlDb();
    const row = validateAndNormalizeSubscriptionExpiration(params.uid);
    const status = asStr(row.status, 'free') as SubscriptionStatus;
    const expStr = row.expiration_date ? asStr(row.expiration_date) : '';

    if (status !== 'active' && status !== 'canceled') {
      return {
        ok: false,
        error: 'No active VYBE+ subscription found to cancel.',
      };
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE user_subscriptions
       SET status = 'canceled', auto_renew = 0, canceled_at = COALESCE(canceled_at, ?), updated_at = ?
       WHERE uid = ?`
    ).run(nowIso, nowIso, params.uid);

    if (status === 'active') {
      const subId = asStr(row.subscription_id);
      const planId = normalizeSubscriptionPlanId(asStr(row.plan_id));
      const billingCycle = asStr(row.billing_cycle) === 'annual' ? 'annual' : 'monthly';
      db.prepare(
        `INSERT INTO subscription_transactions (
          id, uid, subscription_id, plan_id, billing_cycle, amount_kes, usd_amount, currency,
          provider, reference, gateway_order_id, play_purchase_token, event_type, status,
          failure_reason, verified_at, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, 0, 'KES', ?, ?, NULL, NULL, 'canceled', 'canceled', ?, ?, ?)`
      ).run(
        `subtx_cancel_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        params.uid,
        subId,
        planId,
        billingCycle,
        asStr(row.provider, 'paystack'),
        `CANCEL_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        params.reason ? params.reason.slice(0, 240) : 'User requested cancellation',
        nowIso,
        nowIso
      );

      appendSubscriptionNotification({
        uid: params.uid,
        kind: 'canceled',
        title: 'VYBE+ Auto-Renewal Canceled',
        message: expStr
          ? `Auto-renewal is turned off. Your VYBE+ benefits remain active until ${new Date(
              expStr
            ).toLocaleDateString()}.`
          : 'Auto-renewal has been canceled.',
      });

      appendSubscriptionAuditLog({
        actorUid: params.actorUid || params.uid,
        actorRole: params.actorRole || 'user',
        targetUid: params.uid,
        action: 'subscription_canceled',
        details: { expirationDate: expStr, reason: params.reason || 'user_cancel' },
      });
    }

    return { ok: true };
  });

  return { ...result, state: getUserPremiumState(params.uid) };
}

export function restoreUserSubscription(uid: string): {
  restored: boolean;
  message: string;
  state: UserSubscriptionState;
} {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const current = getUserPremiumState(uid);
    if (current.entitlements.isActive) {
      if (current.status === 'canceled' && current.expirationDate && Date.parse(current.expirationDate) > Date.now()) {
        const nowIso = new Date().toISOString();
        db.prepare(
          `UPDATE user_subscriptions
           SET status = 'active', auto_renew = 1, canceled_at = NULL, updated_at = ?
           WHERE uid = ?`
        ).run(nowIso, uid);
        appendSubscriptionNotification({
          uid,
          kind: 'restored',
          title: 'VYBE+ Membership Restored',
          message: 'Your active billing period and auto-renewal preference have been synced.',
        });
        return {
          restored: true,
          message: 'Active VYBE+ membership synced and restored across your account.',
          state: getUserPremiumState(uid),
        };
      }
      return {
        restored: true,
        message: 'Your VYBE+ membership is already active on this account.',
        state: current,
      };
    }

    // Reconcile from verified successful subscription_transactions or payment_transactions
    const latestTx = db
      .prepare(
        `SELECT * FROM subscription_transactions
         WHERE uid = ? AND status = 'successful'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(uid) as SqlRow | undefined;

    if (latestTx) {
      const tx = rowToSubscriptionTransaction(latestTx);
      const durationMs = (tx.billingCycle === 'annual' ? 365 : 30) * 24 * 60 * 60 * 1000;
      const baseMs = Date.parse(tx.verifiedAt || tx.createdAt);
      const calcExpMs = baseMs + durationMs;
      if (Number.isFinite(calcExpMs) && calcExpMs > Date.now()) {
        const expIso = new Date(calcExpMs).toISOString();
        const nowIso = new Date().toISOString();
        db.prepare(
          `UPDATE user_subscriptions
           SET plan_id = ?, billing_cycle = ?, price_kes = ?, currency = ?, provider = ?,
               provider_reference = ?, start_date = ?, renewal_date = ?, expiration_date = ?,
               status = 'active', canceled_at = NULL, auto_renew = 1, updated_at = ?
           WHERE uid = ?`
        ).run(
          tx.planId,
          tx.billingCycle,
          tx.amountKes,
          tx.currency,
          tx.provider,
          tx.reference,
          tx.verifiedAt || tx.createdAt,
          expIso,
          expIso,
          nowIso,
          uid
        );
        appendSubscriptionNotification({
          uid,
          kind: 'restored',
          title: 'VYBE+ Membership Restored',
          message: `Verified purchase ${tx.reference} restored until ${new Date(
            expIso
          ).toLocaleDateString()}.`,
        });
        return {
          restored: true,
          message: `Restored verified VYBE+ subscription (${tx.reference}).`,
          state: getUserPremiumState(uid),
        };
      }
    }

    return {
      restored: false,
      message: 'No active or unexpired VYBE+ subscription found to restore.',
      state: getUserPremiumState(uid),
    };
  });
}

export function refundSubscriptionTransaction(params: {
  reference: string;
  actorUid: string;
  actorRole?: string;
  reason?: string;
}): { ok: boolean; error?: string; transaction?: SubscriptionTransactionRecord } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const txRow = db
      .prepare('SELECT * FROM subscription_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow | undefined;

    if (!txRow) {
      return { ok: false, error: 'Subscription transaction not found.' };
    }
    const tx = rowToSubscriptionTransaction(txRow);
    if (tx.status === 'refunded') {
      return { ok: true, transaction: tx };
    }
    if (tx.status !== 'successful') {
      return { ok: false, error: 'Only verified successful subscription payments can be refunded.' };
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE subscription_transactions
       SET status = 'refunded', event_type = 'refunded', failure_reason = ?
       WHERE reference = ?`
    ).run((params.reason || 'Refunded and access revoked').slice(0, 280), params.reference);

    db.prepare(
      `UPDATE payment_transactions
       SET failure_reason = ?, updated_at = ?
       WHERE reference = ?`
    ).run((params.reason || 'Subscription refunded').slice(0, 240), nowIso, params.reference);

    db.prepare(
      `UPDATE user_subscriptions
       SET status = 'refunded', auto_renew = 0, expiration_date = ?, canceled_at = ?, updated_at = ?
       WHERE uid = ?`
    ).run(nowIso, nowIso, nowIso, tx.uid);

    appendSubscriptionNotification({
      uid: tx.uid,
      kind: 'refunded',
      title: 'VYBE+ Subscription Refunded',
      message: `Transaction ${tx.reference} was refunded and VYBE+ privileges have been revoked immediately.`,
    });

    appendSubscriptionAuditLog({
      actorUid: params.actorUid,
      actorRole: params.actorRole || 'admin',
      targetUid: tx.uid,
      action: 'subscription_refunded',
      details: { reference: tx.reference, amountKes: tx.amountKes, reason: params.reason || 'refund' },
    });

    const updated = db
      .prepare('SELECT * FROM subscription_transactions WHERE reference = ? LIMIT 1')
      .get(params.reference) as SqlRow;
    return { ok: true, transaction: rowToSubscriptionTransaction(updated) };
  });
}

export function consumeDiscoverBoost(params: {
  uid: string;
  sessionId?: string;
  targetFilter?: string;
  clientRequestId: string;
}): {
  ok: boolean;
  duplicate?: boolean;
  error?: string;
  boostType?: 'free' | 'premium';
  quota: DiscoverBoostStatus;
} {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const planConfig = getPremiumPlanConfig();
    const row = validateAndNormalizeSubscriptionExpiration(params.uid);
    const entitlements = computeEntitlementsFromRow(row, planConfig);
    const cleanReqId = String(params.clientRequestId || '').trim().slice(0, 96);

    if (!cleanReqId) {
      return {
        ok: false,
        error: 'Client request ID is required for boost tracking.',
        quota: getDiscoverBoostQuotaForUid(params.uid, entitlements, planConfig),
      };
    }

    const existing = db
      .prepare('SELECT * FROM discover_boost_usage WHERE uid = ? AND client_request_id = ? LIMIT 1')
      .get(params.uid, cleanReqId) as SqlRow | undefined;
    if (existing) {
      return {
        ok: true,
        duplicate: true,
        boostType: asStr(existing.boost_type) === 'premium' ? 'premium' : 'free',
        quota: getDiscoverBoostQuotaForUid(params.uid, entitlements, planConfig),
      };
    }

    const quotaBefore = getDiscoverBoostQuotaForUid(params.uid, entitlements, planConfig);
    if (quotaBefore.remainingToday <= 0) {
      return {
        ok: false,
        error: entitlements.discoverPremium
          ? `All ${quotaBefore.totalDailyLimit} daily Discover boosts used today. Resets at UTC midnight.`
          : `Your ${quotaBefore.freeDailyLimit} free daily Discover boost is used. Activate VYBE+ for +${planConfig.additionalDailyBoosts} additional daily boosts.`,
        quota: quotaBefore,
      };
    }

    const boostType: 'free' | 'premium' =
      quotaBefore.usedToday < quotaBefore.freeDailyLimit ? 'free' : 'premium';

    db.prepare(
      `INSERT INTO discover_boost_usage (
        id, uid, usage_date, boost_type, session_id, target_filter, client_request_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `boost_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      params.uid,
      quotaBefore.usageDate,
      boostType,
      params.sessionId ? String(params.sessionId).slice(0, 80) : null,
      params.targetFilter ? String(params.targetFilter).slice(0, 80) : null,
      cleanReqId,
      new Date().toISOString()
    );

    const quotaAfter = getDiscoverBoostQuotaForUid(params.uid, entitlements, planConfig);
    return {
      ok: true,
      duplicate: false,
      boostType,
      quota: quotaAfter,
    };
  });
}

export function updatePremiumPreferences(
  uid: string,
  patch: Partial<PremiumUserPreferences>
): { ok: boolean; error?: string; state: UserSubscriptionState } {
  return runInSqlTransaction(() => {
    const db = getSqlDb();
    const state = getUserPremiumState(uid);
    const nowIso = new Date().toISOString();

    const nextShowBadge =
      typeof patch.showBadge === 'boolean' ? patch.showBadge : state.preferences.showBadge;

    if (
      (patch.profileTheme && patch.profileTheme !== 'default' && !state.entitlements.profilePremium) ||
      (patch.profileEffect && patch.profileEffect !== 'none' && !state.entitlements.profilePremium) ||
      (patch.customTagline && patch.customTagline.trim().length > 0 && !state.entitlements.profilePremium)
    ) {
      return {
        ok: false,
        error: 'Exclusive profile themes, animated effects, and taglines require an active VYBE+ membership.',
        state,
      };
    }

    const nextTheme =
      patch.profileTheme && ALLOWED_PROFILE_THEMES.has(patch.profileTheme)
        ? patch.profileTheme
        : state.preferences.profileTheme;
    const nextEffect =
      patch.profileEffect && ALLOWED_PROFILE_EFFECTS.has(patch.profileEffect)
        ? patch.profileEffect
        : state.preferences.profileEffect;
    const nextTagline =
      typeof patch.customTagline === 'string'
        ? patch.customTagline.trim().slice(0, 60)
        : state.preferences.customTagline;

    const nextCategories =
      patch.connectionCategories && state.entitlements.connectionPremium
        ? patch.connectionCategories
        : state.preferences.connectionCategories;
    const nextDiscoveryPrefs =
      patch.discoveryPreferences && state.entitlements.connectionPremium
        ? { ...state.preferences.discoveryPreferences, ...patch.discoveryPreferences }
        : state.preferences.discoveryPreferences;

    db.prepare(
      `UPDATE user_subscriptions
       SET show_badge = ?,
           profile_theme = ?,
           profile_effect = ?,
           custom_tagline = ?,
           connection_categories_json = ?,
           connection_prefs_json = ?,
           updated_at = ?
       WHERE uid = ?`
    ).run(
      nextShowBadge ? 1 : 0,
      nextTheme,
      nextEffect,
      nextTagline,
      JSON.stringify(nextCategories || {}),
      JSON.stringify(nextDiscoveryPrefs || {}),
      nowIso,
      uid
    );

    return { ok: true, state: getUserPremiumState(uid) };
  });
}

export function markPremiumNotificationsRead(uid: string): void {
  getSqlDb()
    .prepare('UPDATE subscription_notifications SET read = 1 WHERE uid = ?')
    .run(uid);
}

export function recordProfileVisit(params: {
  viewerUid: string;
  viewerHandle: string;
  viewerName: string;
  targetUid: string;
  targetHandle: string;
}): void {
  if (!params.viewerUid || (!params.targetUid && !params.targetHandle)) return;
  if (params.viewerUid === params.targetUid) return;
  const db = getSqlDb();
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const recent = db
    .prepare(
      `SELECT id FROM profile_views
       WHERE viewer_uid = ? AND lower(target_handle) = ? AND created_at >= ?
       LIMIT 1`
    )
    .get(params.viewerUid, normalizeHandle(params.targetHandle), cutoff) as SqlRow | undefined;
  if (recent) return;

  db.prepare(
    `INSERT INTO profile_views (
      id, viewer_uid, viewer_handle, viewer_name, target_uid, target_handle, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `pv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    params.viewerUid,
    normalizeHandle(params.viewerHandle),
    String(params.viewerName || params.viewerHandle).slice(0, 60),
    params.targetUid || params.targetHandle,
    normalizeHandle(params.targetHandle),
    new Date().toISOString()
  );
}

export function getCreatorRealAnalytics(
  uid: string,
  handle: string,
  range: 'daily' | 'weekly' | 'monthly' = 'weekly'
): CreatorAnalyticsPayload {
  const db = getSqlDb();
  const state = getUserPremiumState(uid);
  const entitled = state.entitlements.creatorAnalytics;
  const normHandle = normalizeHandle(handle);

  const postRows = db
    .prepare(
      `SELECT * FROM social_posts
       WHERE author_uid = ? OR lower(author_handle) = ?
       ORDER BY created_at DESC`
    )
    .all(uid, normHandle) as SqlRow[];

  const acctRow = db
    .prepare('SELECT followers_count, following_count FROM user_accounts WHERE uid = ? LIMIT 1')
    .get(uid) as SqlRow | undefined;

  const followInRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE lower(target_handle) = ?')
    .get(normHandle) as SqlRow | undefined;
  const followOutRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM follows WHERE follower_uid = ?')
    .get(uid) as SqlRow | undefined;

  const followersCount = Math.max(asNum(acctRow?.followers_count, 0), asNum(followInRow?.cnt, 0));
  const followingCount = Math.max(asNum(acctRow?.following_count, 0), asNum(followOutRow?.cnt, 0));

  const postIds = postRows.map((p) => asStr(p.id));
  const commentsByPost = new Map<string, number>();
  let totalComments = 0;
  if (postIds.length > 0) {
    const placeholders = postIds.map(() => '?').join(',');
    const cRows = db
      .prepare(
        `SELECT post_id, COUNT(*) AS cnt FROM post_comments
         WHERE post_id IN (${placeholders})
         GROUP BY post_id`
      )
      .all(...(postIds as SQLInputValue[])) as SqlRow[];
    for (const r of cRows) {
      const cnt = asNum(r.cnt, 0);
      commentsByPost.set(asStr(r.post_id), cnt);
      totalComments += cnt;
    }
  }

  let totalViews = 0;
  let totalLikes = 0;
  let totalShares = 0;
  for (const p of postRows) {
    totalViews += asNum(p.views, 0);
    totalLikes += asNum(p.likes, 0);
    totalShares += asNum(p.reposts, 0);
  }

  const giftRows = db
    .prepare(
      `SELECT creator_share_kes, quantity, created_at
       FROM gift_transactions
       WHERE status = 'completed' AND (recipient_uid = ? OR lower(recipient_handle) = ?)
       ORDER BY created_at DESC`
    )
    .all(uid, normHandle) as SqlRow[];

  let totalGiftsReceived = 0;
  let totalGiftEarningsKes = 0;
  for (const g of giftRows) {
    totalGiftsReceived += Math.max(1, asNum(g.quantity, 1));
    totalGiftEarningsKes = roundCurrency2(totalGiftEarningsKes + asNum(g.creator_share_kes, 0));
  }

  const liveRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM live_game_history WHERE lower(host_handle) = ?')
    .get(normHandle) as SqlRow | undefined;
  const liveGamesHosted = asNum(liveRow?.cnt, 0);

  const pvRows = db
    .prepare(
      `SELECT viewer_handle, viewer_name, created_at
       FROM profile_views
       WHERE target_uid = ? OR lower(target_handle) = ?
       ORDER BY created_at DESC
       LIMIT 100`
    )
    .all(uid, normHandle) as SqlRow[];

  const engagementRatePct =
    totalViews > 0
      ? roundCurrency2(((totalLikes + totalComments + totalShares) / totalViews) * 100)
      : 0;

  if (!entitled) {
    return {
      range,
      entitled: false,
      summary: {
        totalViews,
        totalLikes,
        totalComments,
        totalShares,
        followersCount,
        followingCount,
        profileVisitorsCount: pvRows.length,
        engagementRatePct,
        totalGiftsReceived,
        totalGiftEarningsKes,
        liveGamesHosted,
        postsCount: postRows.length,
        viewsDeltaPct: 0,
        engagementDeltaPct: 0,
      },
      series: [],
      topPosts: [],
      recentProfileVisitors: [],
    };
  }

  const bucketsCount = range === 'daily' ? 7 : range === 'weekly' ? 8 : 6;
  const msPerBucket =
    range === 'daily'
      ? 24 * 60 * 60 * 1000
      : range === 'weekly'
      ? 7 * 24 * 60 * 60 * 1000
      : 30 * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  const series = Array.from({ length: bucketsCount }, (_, idx) => {
    const bucketOffset = bucketsCount - 1 - idx;
    const bucketStartMs = nowMs - (bucketOffset + 1) * msPerBucket;
    const bucketEndMs = nowMs - bucketOffset * msPerBucket;
    const d = new Date(bucketEndMs);
    const label =
      range === 'daily'
        ? d.toLocaleDateString('en-US', { weekday: 'short' })
        : range === 'weekly'
        ? `Wk ${idx + 1}`
        : d.toLocaleDateString('en-US', { month: 'short' });

    let views = 0;
    let likes = 0;
    let comments = 0;
    for (const p of postRows) {
      const createdMs = Date.parse(asStr(p.created_at));
      if (Number.isFinite(createdMs) && createdMs >= bucketStartMs && createdMs <= bucketEndMs) {
        views += asNum(p.views, 0);
        likes += asNum(p.likes, 0);
        comments += commentsByPost.get(asStr(p.id)) ?? 0;
      }
    }

    let profileViews = 0;
    for (const pv of pvRows) {
      const createdMs = Date.parse(asStr(pv.created_at));
      if (Number.isFinite(createdMs) && createdMs >= bucketStartMs && createdMs <= bucketEndMs) {
        profileViews += 1;
      }
    }

    let giftsKes = 0;
    for (const g of giftRows) {
      const createdMs = Date.parse(asStr(g.created_at));
      if (Number.isFinite(createdMs) && createdMs >= bucketStartMs && createdMs <= bucketEndMs) {
        giftsKes = roundCurrency2(giftsKes + asNum(g.creator_share_kes, 0));
      }
    }

    return { label, views, likes, comments, profileViews, giftsKes };
  });

  const lastBucket = series[series.length - 1];
  const prevBucket = series[series.length - 2];
  const viewsDeltaPct =
    prevBucket && prevBucket.views > 0
      ? Math.round(((lastBucket.views - prevBucket.views) / prevBucket.views) * 100)
      : lastBucket && lastBucket.views > 0
      ? 100
      : 0;
  const lastEng = lastBucket ? lastBucket.likes + lastBucket.comments : 0;
  const prevEng = prevBucket ? prevBucket.likes + prevBucket.comments : 0;
  const engagementDeltaPct =
    prevEng > 0 ? Math.round(((lastEng - prevEng) / prevEng) * 100) : lastEng > 0 ? 100 : 0;

  const topPosts = [...postRows]
    .map((p) => {
      const id = asStr(p.id);
      const views = asNum(p.views, 0);
      const likes = asNum(p.likes, 0);
      const comments = commentsByPost.get(id) ?? 0;
      const shares = asNum(p.reposts, 0);
      return {
        id,
        caption: asStr(p.caption).slice(0, 90),
        category: asStr(p.category, 'General'),
        views,
        likes,
        comments,
        shares,
        engagementScore: likes * 2 + comments * 3 + shares * 3 + views,
      };
    })
    .sort((a, b) => b.engagementScore - a.engagementScore)
    .slice(0, 8);

  const recentProfileVisitors = pvRows.slice(0, 15).map((pv) => ({
    handle: asStr(pv.viewer_handle),
    name: asStr(pv.viewer_name),
    viewedAt: asStr(pv.created_at),
  }));

  return {
    range,
    entitled: true,
    summary: {
      totalViews,
      totalLikes,
      totalComments,
      totalShares,
      followersCount,
      followingCount,
      profileVisitorsCount: pvRows.length,
      engagementRatePct,
      totalGiftsReceived,
      totalGiftEarningsKes,
      liveGamesHosted,
      postsCount: postRows.length,
      viewsDeltaPct,
      engagementDeltaPct,
    },
    series,
    topPosts,
    recentProfileVisitors,
  };
}

export function getAdminPremiumOverview(): AdminPremiumOverview {
  const db = getSqlDb();
  const planConfig = getPremiumPlanConfig();
  const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);

  // Normalize any expired subscriptions before computing metrics
  const activeUids = db
    .prepare(`SELECT uid FROM user_subscriptions WHERE status IN ('active', 'canceled')`)
    .all() as SqlRow[];
  for (const r of activeUids) {
    validateAndNormalizeSubscriptionExpiration(asStr(r.uid));
  }

  const subRows = db
    .prepare(
      `SELECT s.*, u.handle, u.display_name, u.email
       FROM user_subscriptions s
       LEFT JOIN user_accounts u ON u.uid = s.uid
       ORDER BY s.updated_at DESC
       LIMIT 300`
    )
    .all() as SqlRow[];

  let totalActiveMembers = 0;
  let monthlySubscribers = 0;
  let annualSubscribers = 0;
  let canceledMembershipsCount = 0;
  let expiredMembershipsCount = 0;

  const subscribers = subRows.map((row) => {
    const status = asStr(row.status, 'free') as SubscriptionStatus;
    const planId = row.plan_id ? normalizeSubscriptionPlanId(asStr(row.plan_id)) : null;
    const billingCycle: 'monthly' | 'annual' | null =
      row.billing_cycle === 'annual' ? 'annual' : row.billing_cycle === 'monthly' ? 'monthly' : null;
    const entitlements = computeEntitlementsFromRow(row, planConfig);

    if (entitlements.isActive) {
      totalActiveMembers += 1;
      if (billingCycle === 'annual') annualSubscribers += 1;
      else monthlySubscribers += 1;
    }
    if (status === 'canceled') canceledMembershipsCount += 1;
    if (status === 'expired') expiredMembershipsCount += 1;

    return {
      uid: asStr(row.uid),
      handle: asStr(row.handle) || `@user_${asStr(row.uid).slice(0, 6)}`,
      displayName: asStr(row.display_name) || asStr(row.handle) || 'Vybe Member',
      email: asStr(row.email),
      planId,
      billingCycle,
      status,
      provider: row.provider ? asStr(row.provider) : null,
      priceKes: asNum(row.price_kes, 0),
      autoRenew: asBool(row.auto_renew),
      startDate: row.start_date ? asStr(row.start_date) : undefined,
      renewalDate: row.renewal_date ? asStr(row.renewal_date) : undefined,
      expirationDate: row.expiration_date ? asStr(row.expiration_date) : undefined,
      updatedAt: asStr(row.updated_at),
    };
  });

  const txRows = db
    .prepare('SELECT * FROM subscription_transactions ORDER BY created_at DESC LIMIT 200')
    .all() as SqlRow[];
  const transactions = txRows.map(rowToSubscriptionTransaction);

  let totalRevenueKes = 0;
  let renewalsCount = 0;
  let failedPaymentsCount = 0;
  let refundRecordsCount = 0;
  for (const tx of transactions) {
    if (tx.status === 'successful') {
      totalRevenueKes = roundCurrency2(totalRevenueKes + tx.amountKes);
      if (tx.eventType === 'renewal') renewalsCount += 1;
    } else if (tx.status === 'failed') {
      failedPaymentsCount += 1;
    } else if (tx.status === 'refunded') {
      refundRecordsCount += 1;
    }
  }

  const usersCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM user_accounts').get() as SqlRow | undefined;
  const totalUsersCount = Math.max(asNum(usersCountRow?.cnt, 0), subRows.length);
  const conversionRatePct =
    totalUsersCount > 0 ? roundCurrency2((totalActiveMembers / totalUsersCount) * 100) : 0;

  const auditLogs = (
    db
      .prepare('SELECT * FROM subscription_audit_logs ORDER BY created_at DESC LIMIT 100')
      .all() as SqlRow[]
  ).map((a) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(asStr(a.details_json, '{}')) as Record<string, unknown>;
    } catch {
      details = {};
    }
    return {
      id: asStr(a.id),
      actorUid: asStr(a.actor_uid),
      actorRole: asStr(a.actor_role),
      targetUid: a.target_uid ? asStr(a.target_uid) : undefined,
      action: asStr(a.action),
      details,
      createdAt: asStr(a.created_at),
    };
  });

  return {
    metrics: {
      totalActiveMembers,
      monthlySubscribers,
      annualSubscribers,
      totalRevenueKes,
      totalRevenueUsd: roundCurrency2(totalRevenueKes / kesPerUsd),
      renewalsCount,
      failedPaymentsCount,
      canceledMembershipsCount,
      expiredMembershipsCount,
      refundRecordsCount,
      totalUsersCount,
      conversionRatePct,
    },
    planConfig,
    subscribers,
    transactions,
    auditLogs,
  };
}


