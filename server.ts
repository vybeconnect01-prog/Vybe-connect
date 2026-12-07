import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';
import {
  PROMOTE_TIERS,
  addLiveGameHistory,
  addModerationReport,
  addPayoutReceipt,
  adminReviewCreatorKyc,
  cancelUserSubscription,
  chargeVideoCallCoins,
  checkServerHandleAvailability,
  claimCreatorRewardsFromViews,
  clearHashedContactRegistration,
  consumeDiscoverBoost,
  createCreatorShopItem,
  createCreatorWithdrawalRequest,
  createPendingPaymentTransaction,
  createServerDirectMessage,
  createServerSocialPost,
  creditVerifiedCoinPackageToServerWallet,
  deleteGiftCategory,
  ensureServerWallet,
  getAdminFinancialSummary,
  getAdminPremiumOverview,
  getBiometricProfileRecord,
  getCreatorEarningsDashboardData,
  getCreatorEarningsSummary,
  getCreatorGiftDashboard,
  getCreatorRealAnalytics,
  getEconomyConfig,
  getFriendsOverview,
  getGiftLeaderboard,
  getMonetizationOverview,
  getMusicCreatorDashboard,
  getPaymentTransactionByGatewayOrderId,
  getPaymentTransactionByReference,
  getPayoutReceiptByRefOrId,
  getPremiumPlanConfig,
  getPublicBiometricStatus,
  getPublicPremiumPlanConfig,
  getResolvedGiftCatalogue,
  getServerCreatorProfile,
  getServerFollowStats,
  getStoredSoundDetail,
  getStoredSoundFileInfo,
  getUserAccountByUid,
  getUserPremiumState,
  getWebhookLogs,
  hasVerifiedPaystackRef,
  hashSecurityPin,
  incrementStoredSoundUses,
  insertWalletTransaction,
  interactServerSocialPost,
  listAdminWithdrawalsOverview,
  listAllServerDirectMessagesForUser,
  listCoinPackages,
  listGiftCategories,
  listGiftTransactionsForUser,
  listLiveGameHistory,
  listModerationReports,
  listPayoutReceiptsForUid,
  listServerSocialPosts,
  listServerUserAccounts,
  listStoredPlatformSounds,
  listUserPaymentTransactions,
  listUserWalletTransactions,
  markPaymentTransactionStatus,
  markPremiumNotificationsRead,
  matchHashedContacts,
  moderateStoredSound,
  promoteVideoPost,
  purchaseCreatorShopItem,
  reconcilePaymentCreditReversal,
  recordProfileVisit,
  recordStoredSoundPlay,
  refundSubscriptionTransaction,
  removeFriendOrCancelRequest,
  reportStoredSoundCopyright,
  respondToFriendRequest,
  restoreUserSubscription,
  reverseGiftTransactionsForWithdrawal,
  saveUploadedPhoneSound,
  searchVybeUsers,
  sendAuthoritativeGift,
  sendFriendRequest,
  setCoinPackages,
  setUserAccountStatus,
  setUserAgeVerified,
  submitBrandCampaignDeal,
  submitCreatorKycVerification,
  subscribeCreatorFanClub,
  toggleServerFollow,
  toggleStoredSoundSave,
  transitionWithdrawalStatus,
  updateEconomyConfig,
  updateModerationReportStatus,
  updatePayoutReceiptStatus,
  updatePremiumPlanConfig,
  updatePremiumPreferences,
  updateStoredSoundMetadata,
  upsertBiometricProfileRecord,
  upsertGiftCatalogOverride,
  upsertGiftCategory,
  upsertServerUserAccount,
  verifyAndCreditPaymentTransaction,
  verifySecurityPinHash,
  type DirectMessageType,
  type ServerDirectMessageRecord,
} from './server/store';
import {
  fetchPaystackKenyaBanks,
  getPaystackSecretKey,
  getSafeAppOrigin,
  initializePaystackCheckout,
  initiatePaystackWithdrawalTransfer,
  inspectPaystackSecretKey,
  isPaystackAnyKeyValue,
  isPaystackTransfersEnabled,
  normalizeKenyanMpesaPhone,
  processPaystackWebhook,
  verifyAndSettlePaystackReference,
  verifyPaystackTransferStatus,
} from './server/paystack';
import {
  captureAndSettlePayPalOrder,
  createPayPalCheckoutOrder,
  diagnosePayPalGatewayHealth,
  initiatePayPalPayout,
  inspectPayPalConfig,
  isPayPalPayoutsEnabled,
  processPayPalWebhook,
  verifyPayPalPayoutBatch,
} from './server/paypal';
import {
  inspectGooglePlayConfig,
  verifyGooglePlaySubscriptionPurchase,
} from './server/playBilling';
import {
  clearWatchHistory,
  deleteWatchHistoryEntry,
  getAdminDiscoveryAnalytics,
  getDiscoverCreators,
  getDiscoveryPreferences,
  getMatchRecommendations,
  getMusicRecommendations,
  invalidateUserRecommendationCache,
  listUserFeedback,
  listWatchHistory,
  rankForYouFeed,
  recordRecommendationEvent,
  recordUserSearchQuery,
  recordWatchHistoryEntry,
  removeContentFeedback,
  resetUserRecommendations,
  submitContentFeedback,
  updateDiscoveryPreferences,
} from './server/recommendationEngine';
import { COIN_PACKAGES } from './src/data/giftCatalogue';
import { buildOfficialVybePlusPlans } from './src/data/premiumConfig';
import { TRENDING_HASHTAGS } from './src/data/trendingHashtags';
import {
  CoinPackage,
  DiscoveryFeedbackAction,
  DiscoveryFeedbackTargetType,
  EconomyConfig,
  GiftFundingSource,
  GiftTier,
  PremiumUserPreferences,
  RecommendationEventType,
  RecommendationSurface,
  TrendingHashtag,
  WithdrawalChannel,
  WithdrawalChannelDetails,
} from './src/types/vybe';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAuth();
const ADMIN_EMAIL = 'vybeconnect01@gmail.com';

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

function getDynamicSubscriptionCatalog() {
  const planConfig = getPremiumPlanConfig();
  const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);
  return buildOfficialVybePlusPlans(planConfig, kesPerUsd);
}

// Simple sliding-window API rate limiter
const apiRateMap = new Map<string, number[]>();
function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const history = (apiRateMap.get(key) ?? []).filter((t) => now - t < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }
    history.push(now);
    apiRateMap.set(key, history);
    next();
  };
}

// Automated live chat / comment safety filter
const BLOCKED_TERMS_RE =
  /\b(free\s*crypto\s*giveaway|send\s*otp|verify\s*mpesa\s*pin|t\.me\/[a-z0-9_]+scam|bit\.ly\/[a-z0-9]+|kill\s*yourself|kys)\b/i;

function checkSafetyFilter(text: string): { allowed: boolean; reason?: string } {
  const cleaned = text.trim();
  if (!cleaned) return { allowed: false, reason: 'Message cannot be empty.' };
  if (cleaned.length > 500) {
    return { allowed: false, reason: 'Message exceeds 500 characters.' };
  }
  if (BLOCKED_TERMS_RE.test(cleaned)) {
    return {
      allowed: false,
      reason: 'Message held by VYBE Safety Filter (phishing or abusive content).',
    };
  }
  return { allowed: true };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = decoded;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function isVerifiedAdmin(decoded?: DecodedIdToken): boolean {
  return (
    Boolean(decoded?.email_verified) &&
    decoded?.email?.toLowerCase() === ADMIN_EMAIL
  );
}

async function resolveOptionalAuthUid(req: Request): Promise<string | undefined> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  try {
    const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
    return decoded.uid;
  } catch {
    return undefined;
  }
}

function getGeminiAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Check the Settings > Secrets panel.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type BiometricPurpose = 'enroll' | 'login' | 'deposit' | 'withdrawal' | 'manage';

const BIOMETRIC_PROOF_SECRET =
  process.env.BIOMETRIC_PROOF_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const biometricChallenges = new Map<
  string,
  { challenge: string; uid: string; purpose: BiometricPurpose; expiresAt: number }
>();

function issueBiometricProofToken(uid: string, purpose: BiometricPurpose): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      purpose,
      exp: Date.now() + 3 * 60 * 1000,
      nonce: crypto.randomBytes(12).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', BIOMETRIC_PROOF_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyBiometricProofToken(
  token: string | undefined,
  uid: string,
  expectedPurpose: BiometricPurpose
): boolean {
  if (!token || !token.includes('.')) return false;
  const [payloadB64, sigB64] = token.split('.', 2);
  if (!payloadB64 || !sigB64) return false;
  const expectedSig = crypto
    .createHmac('sha256', BIOMETRIC_PROOF_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      purpose?: string;
      exp?: number;
    };
    return (
      parsed.uid === uid &&
      parsed.purpose === expectedPurpose &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function checkBiometricEnforcement(
  uid: string,
  purpose: 'deposit' | 'withdrawal',
  proofHeader: string | undefined
): { ok: true } | { ok: false; error: string } {
  const status = getPublicBiometricStatus(uid);
  if (!status.enabled) return { ok: true };
  if (purpose === 'deposit' && !status.protectDeposit) return { ok: true };
  if (purpose === 'withdrawal' && !status.protectWithdrawal) return { ok: true };
  if (verifyBiometricProofToken(proofHeader, uid, purpose)) return { ok: true };
  return {
    ok: false,
    error: `Biometric security verification required to authorize this ${purpose}.`,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const server = http.createServer(app);
  const PORT = 3000;

  // Paystack Webhook (Must read raw body BEFORE express.json() for HMAC-SHA512 verification)
  app.post(
    '/api/payments/paystack/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    (req: Request, res: Response) => {
      const result = processPaystackWebhook({
        signature: req.headers['x-paystack-signature'],
        rawBody: req.body,
      });
      res.status(result.httpStatus).type('application/json').json(result.body);
    }
  );

  // PayPal Webhook (Must read raw body BEFORE express.json() for signature verification)
  app.post(
    '/api/payments/paypal/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req: Request, res: Response) => {
      const result = await processPayPalWebhook({
        headers: req.headers as Record<string, string | string[] | undefined>,
        rawBody: req.body,
      });
      res.status(result.httpStatus).type('application/json').json(result.body);
    }
  );

  let dispatchDirectMessageWs: ((msg: ServerDirectMessageRecord) => void) | null = null;

  const uploadsDir = path.resolve(process.cwd(), '.vybe-data/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const ATTACHMENT_DOWNLOAD_EXTS = new Set([
    '.zip',
    '.doc',
    '.docx',
    '.xls',
    '.xlsx',
    '.ppt',
    '.pptx',
    '.txt',
    '.csv',
  ]);
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const ext = path.extname(filePath).toLowerCase();
        if (filePath.endsWith('.glb')) {
          res.setHeader('Content-Type', 'model/gltf-binary');
        } else if (filePath.endsWith('.gltf')) {
          res.setHeader('Content-Type', 'model/gltf+json');
        } else if (ATTACHMENT_DOWNLOAD_EXTS.has(ext)) {
          res.setHeader('Content-Disposition', 'attachment');
        }
      },
    })
  );

  const MIME_EXT_MAP: Record<string, string> = {
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
    'video/x-m4v': '.m4v',
    'video/3gpp': '.3gp',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/heic': '.heic',
    'image/heif': '.heif',
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/x-wav': '.wav',
    'audio/mp4': '.m4a',
    'audio/x-m4a': '.m4a',
    'audio/aac': '.aac',
    'audio/ogg': '.ogg',
    'audio/opus': '.opus',
    'audio/webm': '.webm',
    'application/pdf': '.pdf',
    'text/plain': '.txt',
    'text/csv': '.csv',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.ms-excel': '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'application/vnd.ms-powerpoint': '.ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
    'application/zip': '.zip',
    'application/x-zip-compressed': '.zip',
    'model/gltf-binary': '.glb',
    'model/gltf+json': '.gltf',
  };

  const BLOCKED_UPLOAD_EXTS = new Set([
    '.html',
    '.htm',
    '.svg',
    '.js',
    '.mjs',
    '.cjs',
    '.php',
    '.exe',
    '.bat',
    '.cmd',
    '.sh',
    '.apk',
    '.dmg',
    '.dll',
  ]);

  const EXT_MIME_MAP: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4v': 'video/x-m4v',
    '.3gp': 'video/3gpp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.ogg': 'audio/ogg',
    '.oga': 'audio/ogg',
    '.opus': 'audio/opus',
    '.weba': 'audio/webm',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.csv': 'text/csv',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.zip': 'application/zip',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
  };

  app.post(
    '/api/media/upload',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    express.raw({
      type: (req) => {
        const ct = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        return Boolean(ct) && !ct.startsWith('multipart/');
      },
      limit: '25mb',
    }),
    (err: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
        res.status(413).json({ error: 'File exceeds the 25 MB maximum upload limit.' });
        return;
      }
      next(err);
    },
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required to upload media.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Non-empty binary media payload is required.' });
        return;
      }

      const contentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (
        contentType === 'image/svg+xml' ||
        contentType === 'text/html' ||
        contentType === 'application/javascript' ||
        contentType === 'text/javascript'
      ) {
        res.status(415).json({ error: `Unsupported or unsafe file MIME type (${contentType}).` });
        return;
      }

      const displayFileName = path
        .basename(String(req.headers['x-file-name'] || 'vybe_media'))
        .replace(/[^\w.\-() ]+/g, '_')
        .slice(0, 140);
      const rawName = displayFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const extFromName = path.extname(rawName).toLowerCase();
      if (extFromName && BLOCKED_UPLOAD_EXTS.has(extFromName)) {
        res.status(415).json({ error: `File extension ${extFromName} is not permitted.` });
        return;
      }

      const allowedExts = new Set(Object.keys(EXT_MIME_MAP));
      const ext =
        (extFromName === '.glb' || extFromName === '.gltf' ? extFromName : null) ||
        (extFromName && allowedExts.has(extFromName) ? extFromName : null) ||
        MIME_EXT_MAP[contentType] ||
        null;

      if (!ext) {
        res.status(415).json({
          error:
            'Unsupported file format. Supported: JPG, PNG, WebP, MP4, WebM, MOV, MP3/M4A/OGG, PDF, Office docs, TXT, CSV, ZIP, or GLB/GLTF.',
        });
        return;
      }

      if (ext === '.glb') {
        if (req.body.length < 12 || req.body.subarray(0, 4).toString('ascii') !== 'glTF') {
          res.status(400).json({ error: 'Invalid GLB binary header (expected glTF magic bytes).' });
          return;
        }
      } else if (ext === '.gltf') {
        try {
          const parsedGltf = JSON.parse(req.body.toString('utf8')) as { asset?: unknown };
          if (!parsedGltf || typeof parsedGltf !== 'object' || !parsedGltf.asset) {
            res.status(400).json({ error: 'Invalid glTF JSON asset definition.' });
            return;
          }
        } catch {
          res.status(400).json({ error: 'Malformed glTF JSON payload.' });
          return;
        }
      }

      const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      const fileName = `${safeUid}_${Date.now()}_${crypto
        .randomBytes(4)
        .toString('hex')}${ext}`;
      const targetPath = path.resolve(uploadsDir, fileName);
      if (!targetPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination path.' });
        return;
      }
      fs.writeFileSync(targetPath, req.body);

      const resolvedMime =
        contentType && contentType !== 'application/octet-stream'
          ? contentType
          : EXT_MIME_MAP[ext] || 'application/octet-stream';

      res.status(201).json({
        url: `/uploads/${fileName}`,
        fileName: displayFileName || fileName,
        mimeType: resolvedMime,
        sizeBytes: req.body.length,
        storageBacked: true,
        contentType: resolvedMime,
      });
    }
  );

  // Persistent Phone Audio Upload -> Disk (.vybe-data/sounds) + SQLite
  app.post(
    '/api/sounds/upload',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    express.raw({
      type: ['audio/*', 'application/octet-stream'],
      limit: '25mb',
    }),
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required to store uploaded music.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Audio file cannot be empty.' });
        return;
      }

      const contentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const rawName = String(req.headers['x-file-name'] || 'phone_track.mp3').replace(
        /[^a-zA-Z0-9._\s-]/g,
        '_'
      );
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );

      const decodeHeader = (name: string): string => {
        const raw = String(req.headers[name] || '').trim();
        if (!raw) return '';
        try {
          return decodeURIComponent(raw).trim();
        } catch {
          return raw;
        }
      };

      const rawCover = decodeHeader('x-sound-cover-url');
      const safeCoverUrl =
        rawCover.startsWith('/uploads/') ||
        rawCover.startsWith('https://') ||
        rawCover.startsWith('data:image/jpeg;base64,') ||
        rawCover.startsWith('data:image/png;base64,') ||
        rawCover.startsWith('data:image/webp;base64,')
          ? rawCover.slice(0, 250_000)
          : '';

      const rawTagsHeader = decodeHeader('x-sound-tags');
      let parsedTags: string[] = [];
      if (rawTagsHeader) {
        try {
          const maybeArr = JSON.parse(rawTagsHeader);
          if (Array.isArray(maybeArr)) parsedTags = maybeArr.map((t) => String(t).trim()).filter(Boolean);
        } catch {
          parsedTags = rawTagsHeader.split(',').map((t) => t.trim()).filter(Boolean);
        }
      }
      const durationSecRaw = Number(decodeHeader('x-sound-duration-sec') || '0');
      const allowReuseHeader = decodeHeader('x-sound-allow-reuse').toLowerCase();
      const rightsDeclaredHeader = decodeHeader('x-sound-rights-declared').toLowerCase();
      const rightsDeclared = rightsDeclaredHeader === '0' || rightsDeclaredHeader === 'false' ? false : true;
      const allowReuse = allowReuseHeader === '0' || allowReuseHeader === 'false' ? false : true;

      const saved = saveUploadedPhoneSound({
        buffer: req.body,
        fileName: rawName,
        mimeType: contentType,
        title: decodeHeader('x-sound-title') || undefined,
        artist: decodeHeader('x-sound-artist') || undefined,
        album: decodeHeader('x-sound-album') || undefined,
        coverUrl: safeCoverUrl || undefined,
        description: decodeHeader('x-sound-description') || undefined,
        genre: decodeHeader('x-sound-genre') || undefined,
        tags: parsedTags,
        durationSec: Number.isFinite(durationSecRaw) ? durationSecRaw : 0,
        allowReuse,
        rightsDeclared,
        uploaderUid: uid,
        uploaderHandle: acct.handle,
      });

      if ('error' in saved) {
        const statusCode = saved.error.includes('Ownership') ? 400 : 415;
        res.status(statusCode).json({ error: saved.error });
        return;
      }

      res.status(201).json({ sound: saved });
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // Health & provider configuration status
  app.get('/api/health', (_req, res) => {
    const paystackKeyInfo = inspectPaystackSecretKey();
    const paypalConfig = inspectPayPalConfig();
    const playConfig = inspectGooglePlayConfig();
    res.json({
      status: 'ok',
      platform: 'VYBE CONNECT',
      version: '2026.2',
      preferredPaymentGateway: 'paypal',
      paystackConfigured: paystackKeyInfo.configured,
      paystackMode: paystackKeyInfo.mode,
      paystackReason: paystackKeyInfo.reason,
      paypalConfigured: paypalConfig.configured,
      paypalMode: paypalConfig.mode,
      paypalWebhookConfigured: paypalConfig.webhookConfigured,
      paypalKeyMismatch: paypalConfig.keyMismatch,
      googlePlayBillingEnabled: playConfig.enabled,
      googlePlayBillingComingSoon: playConfig.comingSoon,
      paystackTransfersEnabled: isPaystackTransfersEnabled(),
      paypalPayoutsEnabled: isPayPalPayoutsEnabled(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      webrtcSignalingReady: true,
    });
  });

  // Public catalog pricing endpoints (single source of truth)
  app.get('/api/catalog/economy', (_req, res) => {
    const cfg = getEconomyConfig();
    const resolvedGifts = getResolvedGiftCatalogue();
    const premiumConfig = getPremiumPlanConfig();
    res.json({
      coinPackages: listCoinPackages(),
      subscriptions: getDynamicSubscriptionCatalog(),
      premiumConfig,
      currency: {
        coinToKesRate: cfg.coinToKesRate,
        kesPerUsd: cfg.kesPerUsd,
        minGiftVc: cfg.minGiftVc,
        maxGiftUsd: cfg.maxGiftUsd,
        dailySpendingLimitVc: cfg.dailySpendingLimitVc,
        monthlySpendingLimitVc: cfg.monthlySpendingLimitVc ?? 10000000,
      },
      revenueSplit: {
        creatorPercent: cfg.creatorSharePercent,
        platformPercent: cfg.platformSharePercent,
      },
      marketplaceName: 'VYBE VIRTUAL GIFT UNIVERSE',
      giftsVisible: cfg.giftsVisible,
      giftCatalogCount: resolvedGifts.length,
      giftCategories: listGiftCategories(),
      gifts: resolvedGifts,
    });
  });

  app.get('/api/gifts/leaderboard', (req, res) => {
    const rawPeriod = String(req.query.period || 'weekly');
    const period =
      rawPeriod === 'live' || rawPeriod === 'monthly' ? rawPeriod : 'weekly';
    res.json({
      period,
      ...getGiftLeaderboard(period),
    });
  });

  // Persistent Music Library & Creator Sound Endpoints
  app.get('/api/sounds', async (req: Request, res: Response) => {
    let viewerUid: string | undefined;
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
        viewerUid = decoded.uid;
      } catch {
        // Public list fallback
      }
    }
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const genre = typeof req.query.genre === 'string' ? req.query.genre : undefined;
    const uploaderUid = typeof req.query.uid === 'string' ? req.query.uid : undefined;
    res.json({
      sounds: listStoredPlatformSounds({
        query: q,
        genre,
        uploaderUid,
        viewerUid,
      }),
    });
  });

  app.get(
    '/api/sounds/creator/dashboard',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      res.json({ dashboard: getMusicCreatorDashboard(uid) });
    }
  );

  app.get('/api/sounds/file/:id', (req, res) => {
    const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const info = getStoredSoundFileInfo(soundId);
    if (!info) {
      res.status(404).json({ error: 'Audio track not found.' });
      return;
    }
    res.setHeader('Content-Type', info.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.sendFile(info.resolvedPath);
  });

  app.get('/api/sounds/:id', async (req: Request, res: Response) => {
    const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    let viewerUid: string | undefined;
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
        viewerUid = decoded.uid;
      } catch {
        // Optional viewer auth
      }
    }
    const detail = getStoredSoundDetail(soundId, viewerUid);
    if (!detail) {
      res.status(404).json({ error: 'Music track not found.' });
      return;
    }
    res.json(detail);
  });

  app.patch(
    '/api/sounds/:id',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const body = (req.body || {}) as {
        title?: string;
        artist?: string;
        album?: string;
        coverUrl?: string;
        description?: string;
        genre?: string;
        tags?: string[];
        allowReuse?: boolean;
      };
      const safeCoverUrl =
        typeof body.coverUrl === 'string' &&
        (body.coverUrl === '' ||
          body.coverUrl.startsWith('/uploads/') ||
          body.coverUrl.startsWith('https://'))
          ? body.coverUrl
          : undefined;
      const updated = updateStoredSoundMetadata(soundId, uid, isVerifiedAdmin(req.authUser), {
        title: typeof body.title === 'string' ? body.title : undefined,
        artist: typeof body.artist === 'string' ? body.artist : undefined,
        album: typeof body.album === 'string' ? body.album : undefined,
        coverUrl: safeCoverUrl,
        description: typeof body.description === 'string' ? body.description : undefined,
        genre: typeof body.genre === 'string' ? body.genre : undefined,
        tags: Array.isArray(body.tags) ? body.tags : undefined,
        allowReuse: typeof body.allowReuse === 'boolean' ? body.allowReuse : undefined,
      });
      if ('error' in updated) {
        res.status(updated.status).json({ error: updated.error });
        return;
      }
      res.json({ sound: updated });
    }
  );

  app.post(
    '/api/sounds/:id/play',
    createRateLimiter(60, 60_000),
    async (req: Request, res: Response) => {
      const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      let listenerKey = '';
      const header = req.headers.authorization;
      if (header && header.startsWith('Bearer ')) {
        try {
          const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
          listenerKey = `uid:${decoded.uid}`;
        } catch {
          // fallback to ip/session hash
        }
      }
      if (!listenerKey) {
        const ip = String(req.headers['x-forwarded-for'] || req.ip || 'anon').split(',')[0].trim();
        listenerKey = `anon:${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16)}`;
      }
      const result = recordStoredSoundPlay(soundId, listenerKey);
      if (!result) {
        res.status(404).json({ error: 'Music track not found.' });
        return;
      }
      res.json({ id: soundId, ...result });
    }
  );

  app.post(
    '/api/sounds/:id/save',
    createRateLimiter(30, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const result = toggleStoredSoundSave(soundId, uid);
      if (!result) {
        res.status(404).json({ error: 'Music track not found.' });
        return;
      }
      res.json({ id: soundId, ...result });
    }
  );

  app.post('/api/sounds/:id/use', (req, res) => {
    const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const result = incrementStoredSoundUses(soundId);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, id: soundId, usesCount: result.usesCount });
  });

  app.post(
    '/api/sounds/:id/report',
    createRateLimiter(12, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const reason = String(req.body?.reason || '').trim();
      if (!reason) {
        res.status(400).json({ error: 'A copyright or policy report reason is required.' });
        return;
      }
      const acct = ensureServerWallet(uid);
      const report = reportStoredSoundCopyright({
        soundId,
        reporterUid: uid,
        reporterHandle: acct.handle,
        reason,
      });
      if (!report) {
        res.status(404).json({ error: 'Music track not found.' });
        return;
      }
      res.status(201).json({ ok: true, report });
    }
  );

  // TikTok-Style Multi-Stream Creator Monetization Endpoints (USD)
  app.get('/api/monetization/overview', async (req: Request, res: Response) => {
    let uid: string | undefined;
    let handle: string | undefined;
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
        uid = decoded.uid;
        const wallet = ensureServerWallet(
          decoded.uid,
          decoded.email ? `@${decoded.email.split('@')[0]}` : undefined
        );
        handle = wallet.handle;
      } catch {
        // Optional auth for public catalog/overview
      }
    }
    res.json({
      overview: getMonetizationOverview(uid, handle),
      promoteTiers: PROMOTE_TIERS,
    });
  });

  app.post(
    '/api/monetization/claim-rewards',
    createRateLimiter(12, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : undefined
      );
      const clientTotalViews = Number(req.body?.clientTotalViews ?? 0);
      const result = claimCreatorRewardsFromViews({
        uid,
        handle: String(req.body?.handle || acct.handle),
        clientTotalViews: Number.isFinite(clientTotalViews) ? clientTotalViews : 0,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        earnedUsd: result.earnedUsd,
        qualifiedViews: result.qualifiedViews,
        wallet: result.wallet,
        overview: getMonetizationOverview(uid, acct.handle),
      });
    }
  );

  app.post(
    '/api/monetization/promote',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const postId = String(req.body?.postId || '').trim();
      const tierId = String(req.body?.tierId || '').trim();
      if (!postId || !tierId) {
        res.status(400).json({ error: 'postId and tierId are required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : undefined
      );
      const result = promoteVideoPost({
        uid,
        handle: acct.handle,
        postId,
        tierId,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        promo: result.promo,
        wallet: result.wallet,
        overview: getMonetizationOverview(uid, acct.handle),
      });
    }
  );

  app.post(
    '/api/monetization/shop/create',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : undefined
      );
      const result = createCreatorShopItem({
        uid,
        handle: String(req.body?.handle || acct.handle),
        title: String(req.body?.title || ''),
        category: String(req.body?.category || 'Digital Kit'),
        priceUsd: Number(req.body?.priceUsd ?? 4.99),
        mediaEmoji: typeof req.body?.mediaEmoji === 'string' ? req.body.mediaEmoji : '🛍️',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.status(201).json({
        ok: true,
        item: result.item,
        overview: getMonetizationOverview(uid, acct.handle),
      });
    }
  );

  app.post(
    '/api/monetization/shop/buy',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const itemId = String(req.body?.itemId || '').trim();
      if (!itemId) {
        res.status(400).json({ error: 'itemId is required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : undefined
      );
      const result = purchaseCreatorShopItem({
        buyerUid: uid,
        buyerHandle: acct.handle,
        itemId,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        priceUsd: result.priceUsd,
        coinsVc: result.coinsVc,
        wallet: result.wallet,
        overview: getMonetizationOverview(uid, acct.handle),
      });
    }
  );

  app.post(
    '/api/monetization/fan-subscribe',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const creatorHandle = String(req.body?.creatorHandle || '').trim();
      if (!creatorHandle) {
        res.status(400).json({ error: 'creatorHandle is required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : undefined
      );
      const result = subscribeCreatorFanClub({
        subscriberUid: uid,
        subscriberHandle: acct.handle,
        creatorHandle,
        priceUsd: req.body?.priceUsd !== undefined ? Number(req.body.priceUsd) : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        priceUsd: result.priceUsd,
        coinsVc: result.coinsVc,
        wallet: result.wallet,
        overview: getMonetizationOverview(uid, acct.handle),
      });
    }
  );

  app.post(
    '/api/monetization/brand-submit',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const campaignId = String(req.body?.campaignId || '').trim();
      const postId = String(req.body?.postId || '').trim();
      if (!campaignId || !postId) {
        res.status(400).json({ error: 'campaignId and postId are required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : undefined
      );
      const result = submitBrandCampaignDeal({
        uid,
        handle: acct.handle,
        campaignId,
        postId,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        payoutUsd: result.payoutUsd,
        wallet: result.wallet,
        overview: getMonetizationOverview(uid, acct.handle),
      });
    }
  );

  app.get('/api/social/posts', (_req, res) => {
    const posts = listServerSocialPosts().filter((p) => !p.isPrivate);
    res.json({ posts });
  });

  app.post(
    '/api/social/posts',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(uid);
      const body = (req.body || {}) as {
        id?: string;
        authorHandle?: string;
        authorName?: string;
        authorAvatarUrl?: string;
        caption?: string;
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
        category?: string;
        hashtags?: string[];
      };
      const caption = String(body.caption || '').trim();
      const safety = checkSafetyFilter(caption || 'New Vybe');
      if (!safety.allowed) {
        res.status(400).json({ error: safety.reason });
        return;
      }
      const cleanSoundId =
        typeof body.soundId === 'string' && body.soundId.trim()
          ? body.soundId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : undefined;
      if (cleanSoundId && !body.isPrivate) {
        const useRes = incrementStoredSoundUses(cleanSoundId);
        if (useRes.ok === false && useRes.status === 403) {
          res.status(403).json({ error: useRes.error });
          return;
        }
      }
      const isSafeMediaRef = (val: unknown, maxLen: number): string | undefined => {
        if (typeof val !== 'string') return undefined;
        const s = val.trim();
        if (!s || s.length > maxLen) return undefined;
        if (
          s.startsWith('/uploads/') ||
          s.startsWith('https://') ||
          s.startsWith('data:image/jpeg;base64,') ||
          s.startsWith('data:image/png;base64,') ||
          s.startsWith('data:image/webp;base64,')
        ) {
          return s;
        }
        return undefined;
      };
      const safeHashtags = Array.isArray(body.hashtags)
        ? body.hashtags
            .map((h) => String(h).trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 10)
        : [];
      const acctRecord = getUserAccountByUid(uid);
      const post = createServerSocialPost({
        id: typeof body.id === 'string' && body.id ? body.id.slice(0, 64) : undefined,
        authorUid: uid,
        authorHandle:
          typeof body.authorHandle === 'string' && body.authorHandle.trim()
            ? body.authorHandle.trim().slice(0, 40)
            : acct.handle,
        authorName:
          typeof body.authorName === 'string' && body.authorName.trim()
            ? body.authorName.trim().slice(0, 50)
            : 'Vybe Creator',
        authorAvatarUrl:
          isSafeMediaRef(body.authorAvatarUrl, 250_000) ?? acctRecord?.avatarUrl,
        caption,
        sound: typeof body.sound === 'string' ? body.sound.slice(0, 120) : undefined,
        soundId: cleanSoundId,
        soundStartSec: typeof body.soundStartSec === 'number' ? body.soundStartSec : undefined,
        soundEndSec: typeof body.soundEndSec === 'number' ? body.soundEndSec : undefined,
        videoVolume: typeof body.videoVolume === 'number' ? body.videoVolume : undefined,
        musicVolume: typeof body.musicVolume === 'number' ? body.musicVolume : undefined,
        visualTag: typeof body.visualTag === 'string' ? body.visualTag.slice(0, 60) : undefined,
        themeIndex: typeof body.themeIndex === 'number' ? body.themeIndex : 0,
        mediaUrl: isSafeMediaRef(body.mediaUrl, 400_000),
        posterUrl: isSafeMediaRef(body.posterUrl, 250_000),
        mediaType:
          body.mediaType === 'video' || body.mediaType === 'image'
            ? body.mediaType
            : undefined,
        isPrivate: Boolean(body.isPrivate),
        category:
          typeof body.category === 'string' && body.category.trim()
            ? body.category.trim().slice(0, 40)
            : 'Creators',
        hashtags: safeHashtags,
      });
      invalidateUserRecommendationCache();
      res.status(201).json({ post });
    }
  );

  app.get('/api/creators/profile', async (req: Request, res: Response) => {
    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim().slice(0, 128) : '';
    const handle = typeof req.query.handle === 'string' ? req.query.handle.trim().slice(0, 40) : '';
    if (!uid && !handle) {
      res.status(400).json({ error: 'Creator uid or handle query parameter is required.' });
      return;
    }

    let viewerUid: string | undefined;
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      try {
        const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length).trim());
        viewerUid = decoded.uid;
      } catch {
        // Optional auth for public creator profile reads
      }
    }

    const profile = getServerCreatorProfile({ uid, handle, viewerUid });
    if (!profile) {
      res.json({ found: false, profile: null });
      return;
    }
    res.json({ found: true, profile });
  });

  app.post(
    '/api/social/posts/:id/interact',
    createRateLimiter(60, 60_000),
    (req: Request, res: Response) => {
      const postId = String(req.params.id || '').trim();
      const action = req.body?.action;
      if (action !== 'like' && action !== 'view' && action !== 'comment' && action !== 'repost') {
        res.status(400).json({ error: 'Valid action (like, view, comment, repost) required.' });
        return;
      }
      if (action === 'comment') {
        const commentText = String(req.body?.text || '').trim();
        const safety = checkSafetyFilter(commentText);
        if (!safety.allowed) {
          res.status(400).json({ error: safety.reason });
          return;
        }
      }
      const updated = interactServerSocialPost(
        postId,
        action,
        typeof req.body?.userHandle === 'string' ? req.body.userHandle.slice(0, 40) : undefined,
        typeof req.body?.text === 'string' ? req.body.text : undefined
      );
      if (!updated) {
        res.status(404).json({ error: 'Post not found on server feed.' });
        return;
      }
      res.json({ post: updated });
    }
  );

  app.get(
    '/api/social/follows',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(uid);
      res.json(getServerFollowStats(uid, acct.handle));
    }
  );

  app.post(
    '/api/social/follows/toggle',
    createRateLimiter(40, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const targetHandle = String(req.body?.targetHandle || '').trim();
      if (!targetHandle || targetHandle.length > 60) {
        res.status(400).json({ error: 'Valid targetHandle is required.' });
        return;
      }
      const desiredFollowing =
        typeof req.body?.desiredFollowing === 'boolean'
          ? req.body.desiredFollowing
          : undefined;
      const result = toggleServerFollow(uid, targetHandle, desiredFollowing);
      invalidateUserRecommendationCache(uid);
      res.json({ ok: true, ...result });
    }
  );

  app.get(
    '/api/social/messages',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(uid);
      const handle =
        typeof req.query.handle === 'string' && req.query.handle.trim()
          ? req.query.handle.trim()
          : acct.handle;
      const messages = listAllServerDirectMessagesForUser(uid, handle).slice(0, 200);
      res.json({ messages });
    }
  );

  app.post(
    '/api/social/messages',
    createRateLimiter(40, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const body = (req.body || {}) as {
        threadId?: string;
        recipientHandle?: string;
        senderHandle?: string;
        text?: string;
        messageType?: DirectMessageType;
        mediaUrl?: string;
        mimeType?: string;
        fileName?: string;
        fileSize?: number;
        durationSec?: number;
        clientRequestId?: string;
      };
      const threadId = String(body.threadId || '').trim().slice(0, 80);
      const recipientHandle = String(body.recipientHandle || '').trim().slice(0, 60);
      const text = String(body.text || '').trim().slice(0, 1000);
      const messageType: DirectMessageType =
        body.messageType === 'voice' ||
        body.messageType === 'image' ||
        body.messageType === 'video' ||
        body.messageType === 'file'
          ? body.messageType
          : 'text';
      const rawMediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 1000) : '';
      if (rawMediaUrl && !rawMediaUrl.startsWith('/uploads/') && !rawMediaUrl.startsWith('https://')) {
        res.status(400).json({ error: 'Invalid mediaUrl scheme.' });
        return;
      }
      if (!threadId || !recipientHandle) {
        res.status(400).json({ error: 'threadId and recipientHandle are required.' });
        return;
      }
      if (!text && !rawMediaUrl) {
        res.status(400).json({ error: 'Message text or media attachment is required.' });
        return;
      }
      if (text) {
        const safety = checkSafetyFilter(text);
        if (!safety.allowed) {
          res.status(400).json({ error: safety.reason });
          return;
        }
      }
      const fileSize =
        typeof body.fileSize === 'number' && Number.isFinite(body.fileSize)
          ? body.fileSize
          : undefined;
      if (fileSize !== undefined && (fileSize < 0 || fileSize > 25 * 1024 * 1024)) {
        res.status(413).json({ error: 'Attachment fileSize exceeds 25 MB limit.' });
        return;
      }
      const durationSec =
        typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)
          ? Math.max(0, Math.min(3600, body.durationSec))
          : undefined;

      const acct = ensureServerWallet(uid);
      const senderHandle =
        typeof body.senderHandle === 'string' && body.senderHandle.trim()
          ? body.senderHandle.trim().slice(0, 60)
          : acct.handle;
      const msg = createServerDirectMessage({
        threadId,
        senderUid: uid,
        senderHandle,
        recipientHandle,
        text: text || (body.fileName ? String(body.fileName).slice(0, 120) : `[${messageType}]`),
        messageType,
        mediaUrl: rawMediaUrl || undefined,
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
        fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
        fileSize,
        durationSec,
        clientRequestId: typeof body.clientRequestId === 'string' ? body.clientRequestId : undefined,
      });
      dispatchDirectMessageWs?.(msg);
      res.status(201).json({ message: msg });
    }
  );

  // Friends, Friend Requests, Search & Secure Hashed Contact Matching
  app.get(
    '/api/friends/overview',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const preferredHandle =
        typeof req.query.handle === 'string' && req.query.handle.trim()
          ? req.query.handle.trim()
          : acct.handle;
      res.json(getFriendsOverview(uid, preferredHandle));
    }
  );

  app.get(
    '/api/friends/search',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const preferredHandle =
        typeof req.query.handle === 'string' && req.query.handle.trim()
          ? req.query.handle.trim()
          : acct.handle;
      res.json({ users: searchVybeUsers(uid, preferredHandle, query) });
    }
  );

  app.post(
    '/api/friends/request',
    createRateLimiter(40, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const body = (req.body || {}) as {
        senderHandle?: string;
        displayName?: string;
        targetUid?: string;
        targetHandle?: string;
        targetName?: string;
        targetCity?: string;
        targetBio?: string;
      };
      const targetHandle = String(body.targetHandle || '').trim();
      if (!targetHandle) {
        res.status(400).json({ error: 'targetHandle is required.' });
        return;
      }
      const callerHandle =
        typeof body.senderHandle === 'string' && body.senderHandle.trim()
          ? body.senderHandle.trim()
          : acct.handle;
      const result = sendFriendRequest({
        uid,
        handle: callerHandle,
        displayName: body.displayName,
        targetUid: body.targetUid,
        targetHandle,
        targetName: body.targetName,
        targetCity: body.targetCity,
        targetBio: body.targetBio,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Could not send friend request.' });
        return;
      }
      res.json({
        ok: true,
        status: result.status,
        requestId: result.requestId,
        overview: getFriendsOverview(uid, callerHandle),
      });
    }
  );

  app.post(
    '/api/friends/respond',
    createRateLimiter(40, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const body = (req.body || {}) as {
        requestId?: string;
        action?: 'accept' | 'decline';
        handle?: string;
      };
      if (!body.requestId || (body.action !== 'accept' && body.action !== 'decline')) {
        res.status(400).json({ error: 'requestId and action (accept or decline) are required.' });
        return;
      }
      const callerHandle =
        typeof body.handle === 'string' && body.handle.trim() ? body.handle.trim() : acct.handle;
      const result = respondToFriendRequest({
        uid,
        handle: callerHandle,
        requestId: body.requestId,
        action: body.action,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Unable to update friend request.' });
        return;
      }
      res.json({
        ok: true,
        status: result.status,
        overview: getFriendsOverview(uid, callerHandle),
      });
    }
  );

  app.post(
    '/api/friends/remove',
    createRateLimiter(40, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const body = (req.body || {}) as {
        requestId?: string;
        targetHandle?: string;
        handle?: string;
      };
      const callerHandle =
        typeof body.handle === 'string' && body.handle.trim() ? body.handle.trim() : acct.handle;
      const result = removeFriendOrCancelRequest({
        uid,
        handle: callerHandle,
        requestId: body.requestId,
        targetHandle: body.targetHandle,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Unable to remove friend.' });
        return;
      }
      res.json({
        ok: true,
        overview: getFriendsOverview(uid, callerHandle),
      });
    }
  );

  app.post(
    '/api/friends/contacts/match',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const body = (req.body || {}) as {
        handle?: string;
        selfPhoneHash?: string;
        entries?: Array<{ contactId: string; displayName: string; phoneHashes: string[] }>;
      };
      const callerHandle =
        typeof body.handle === 'string' && body.handle.trim() ? body.handle.trim() : acct.handle;
      const result = matchHashedContacts({
        uid,
        handle: callerHandle,
        selfPhoneHash: body.selfPhoneHash,
        entries: Array.isArray(body.entries) ? body.entries : [],
      });
      res.json(result);
    }
  );

  app.post(
    '/api/friends/contacts/revoke',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      clearHashedContactRegistration(uid);
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/profile/check-username',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const raw = typeof req.query.username === 'string' ? req.query.username : '';
      const result = checkServerHandleAvailability(uid, raw);
      res.json(result);
    }
  );

  app.post(
    '/api/economy/profile-sync',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const existingAcct = getUserAccountByUid(uid);
      const explicitHandleChange = req.body?.explicitUsernameUpdate === true;
      const requestedRawHandle = String(
        req.body?.handle ||
          existingAcct?.handle ||
          (req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`)
      );

      let finalHandle = existingAcct?.handle || requestedRawHandle;
      if (explicitHandleChange || !existingAcct) {
        const availability = checkServerHandleAvailability(uid, requestedRawHandle);
        if (!availability.available) {
          if (explicitHandleChange) {
            const isFormatError = !availability.error?.includes('already taken') && !availability.error?.includes('reserved');
            res.status(isFormatError ? 400 : 409).json({
              error: availability.error || 'Username is unavailable.',
              normalizedHandle: availability.normalizedHandle,
            });
            return;
          }
          // Passive first-time registration fallback: keep valid format and disambiguate cleanly
          const cleanBase = requestedRawHandle
            .replace(/^@+/, '')
            .replace(/[^a-zA-Z0-9_.]/g, '')
            .slice(0, 17) || 'member';
          finalHandle = `@${cleanBase}_${uid.slice(0, 4).toLowerCase()}`;
        } else {
          finalHandle = availability.normalizedHandle;
        }
      }

      const sanitizeMediaField = (val: unknown): string | null | undefined => {
        if (val === null) return null;
        if (typeof val !== 'string') return undefined;
        const s = val.trim();
        if (!s) return '';
        if (s.length > 350_000) return undefined;
        if (
          s.startsWith('/uploads/') ||
          s.startsWith('https://') ||
          s.startsWith('data:image/jpeg;base64,') ||
          s.startsWith('data:image/png;base64,') ||
          s.startsWith('data:image/webp;base64,')
        ) {
          return s;
        }
        return undefined;
      };

      const sanitizeExternalUrl = (val: unknown): { ok: boolean; value?: string; error?: string } => {
        if (typeof val !== 'string') return { ok: true, value: undefined };
        const trimmed = val.trim().slice(0, 240);
        if (!trimmed) return { ok: true, value: '' };
        const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        try {
          const parsed = new URL(normalized);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return { ok: false, error: 'Links must start with https:// or http://.' };
          }
          return { ok: true, value: parsed.toString() };
        } catch {
          return { ok: false, error: 'Please enter a valid website or social URL.' };
        }
      };

      const safeWebsite = sanitizeExternalUrl(req.body?.websiteUrl);
      if (!safeWebsite.ok) {
        res.status(400).json({ error: safeWebsite.error });
        return;
      }
      const safeSocial = sanitizeExternalUrl(req.body?.socialLink);
      if (!safeSocial.ok) {
        res.status(400).json({ error: safeSocial.error });
        return;
      }

      const safeAvatarUrl = sanitizeMediaField(req.body?.avatarUrl);
      const safeCoverUrl = sanitizeMediaField(req.body?.coverUrl);
      const acct = upsertServerUserAccount({
        uid,
        handle: finalHandle,
        displayName: typeof req.body?.displayName === 'string' ? req.body.displayName : undefined,
        email: req.authUser?.email || '',
        role: isVerifiedAdmin(req.authUser) ? 'admin' : 'creator',
        ageVerified: req.body?.ageVerified !== false,
        avatarUrl: safeAvatarUrl,
        coverUrl: safeCoverUrl,
        bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
        location: typeof req.body?.location === 'string' ? req.body.location : undefined,
        websiteUrl: safeWebsite.value,
        socialLink: safeSocial.value,
        interests: Array.isArray(req.body?.interests) ? req.body.interests : undefined,
        verified: typeof req.body?.verified === 'boolean' ? req.body.verified : undefined,
      });
      const wallet = ensureServerWallet(uid, acct.handle);
      res.json({ account: acct, wallet });
    }
  );

  app.get(
    '/api/economy/wallet',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const handle = req.authUser?.email
        ? `@${req.authUser.email.split('@')[0]}`
        : `@user_${uid.slice(0, 6)}`;
      const wallet = ensureServerWallet(uid, handle);
      const account = upsertServerUserAccount({
        uid,
        handle: wallet.handle,
        email: req.authUser?.email || '',
      });
      res.json({
        wallet,
        accountStatus: account.accountStatus,
        paymentTransactions: listUserPaymentTransactions(uid),
        walletTransactions: listUserWalletTransactions(uid),
        giftTransactions: listGiftTransactionsForUser(uid, wallet.handle).slice(0, 100),
        payoutReceipts: listPayoutReceiptsForUid(uid, false),
        earningsSummary: getCreatorEarningsSummary(uid, wallet.handle),
      });
    }
  );

  app.post(
    '/api/economy/gift/send',
    createRateLimiter(30, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const {
        clientRequestId,
        senderHandle,
        recipientUid,
        recipientHandle,
        giftId,
        quantity,
        fundingSource,
        contextType,
        contextId,
      } = req.body as {
        clientRequestId?: string;
        senderHandle?: string;
        recipientUid?: string;
        recipientHandle?: string;
        giftId?: string;
        quantity?: number;
        fundingSource?: GiftFundingSource;
        contextType?: 'video' | 'live' | 'profile';
        contextId?: string;
      };

      if (!giftId || !recipientHandle) {
        res.status(400).json({ error: 'giftId and recipientHandle are required.' });
        return;
      }

      const result = sendAuthoritativeGift({
        clientRequestId: String(
          clientRequestId || `srv_${uid}_${giftId}_${Date.now()}`
        ),
        senderUid: uid,
        senderHandle: String(
          senderHandle || (req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : '@member')
        ),
        recipientUid,
        recipientHandle,
        giftId,
        quantity: Number(quantity ?? 1),
        fundingSource: fundingSource === 'bonus' ? 'bonus' : 'purchased',
        contextType:
          contextType === 'live' || contextType === 'profile' ? contextType : 'video',
        contextId: String(contextId || 'feed'),
      });

      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }

      if (!result.duplicate) {
        const resolvedGift = getResolvedGiftCatalogue().find(
          (g) => g.id === result.giftEvent.giftId
        );
        const deliveryPayload = {
          type: 'gift:delivered',
          roomId: 'global-live',
          payload: {
            giftEvent: result.giftEvent,
            gift: resolvedGift
              ? {
                  id: resolvedGift.id,
                  name: resolvedGift.name,
                  emoji: resolvedGift.emoji,
                  category: resolvedGift.category,
                  rarity: resolvedGift.rarity,
                  animationLevel: resolvedGift.animationLevel,
                  animationType: resolvedGift.animationType,
                  soundEffect: resolvedGift.soundEffect,
                  artworkUrl: resolvedGift.artworkUrl,
                  model3dUrl: resolvedGift.model3dUrl,
                }
              : undefined,
          },
        };
        broadcastToRoom('global-live', deliveryPayload);
        if (result.giftEvent.contextId && result.giftEvent.contextId !== 'global-live') {
          broadcastToRoom(result.giftEvent.contextId, deliveryPayload);
        }
      }

      res.json({
        ok: true,
        duplicate: result.duplicate,
        giftEvent: result.giftEvent,
        senderWallet: result.senderWallet,
        recipientCreatorShareKes: result.giftEvent.creatorShareKes,
        platformCommissionKes: result.giftEvent.platformShareKes,
      });
    }
  );

  app.post(
    '/api/economy/video-call/charge',
    createRateLimiter(30, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const handle = String(
        req.body?.handle ||
          (req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`)
      );
      const costVc = Math.max(1, Math.min(100, Math.round(Number(req.body?.costVc ?? 5))));
      const callSeconds =
        req.body?.callSeconds !== undefined ? Math.max(0, Math.round(Number(req.body.callSeconds))) : undefined;
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.slice(0, 64) : undefined;
      const result = chargeVideoCallCoins({ uid, handle, costVc, callSeconds, sessionId });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        wallet: result.wallet,
        chargedVc: costVc,
      });
    }
  );

  app.get(
    '/api/creator/gift-dashboard',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const defaultHandle = req.authUser?.email
        ? `@${req.authUser.email.split('@')[0]}`
        : `@user_${uid.slice(0, 6)}`;
      const wallet = ensureServerWallet(uid, defaultHandle);
      const requestedHandle =
        typeof req.query.handle === 'string' && req.query.handle.trim()
          ? req.query.handle.trim()
          : wallet.handle;
      res.json({
        dashboard: getCreatorGiftDashboard(uid, requestedHandle),
      });
    }
  );

  // Live System Notifications feed for Bell icon subscribers
  app.get('/api/system-notifications', (_req, res) => {
    const serverTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    res.json({
      serverTimestamp: Date.now(),
      notifications: [
        {
          id: Math.floor(Date.now() / 60000),
          text: `System Alert: Real-time WebRTC live stream & safety monitor connected (${serverTime}).`,
          time: 'Just now',
          unread: true,
          category: 'system',
        },
        {
          id: 900002,
          text: getPaystackSecretKey() || inspectPayPalConfig().configured
            ? 'System Billing: Paystack & PayPal USD checkout and creator payout guard online.'
            : 'System Account: Creator insights & multi-signal For You engine synced.',
          time: 'Today',
          unread: true,
          category: 'system',
        },
        {
          id: 900003,
          text: 'System Security: Account session verified with TLS & Firebase Auth protection.',
          time: 'Today',
          unread: false,
          category: 'system',
        },
      ],
    });
  });

  // Personalized Multi-Signal For You Recommendation Engine
  app.post('/api/recommendations', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    const videos = Array.isArray(req.body?.videos) ? req.body.videos : [];
    const userInterests: string[] = Array.isArray(req.body?.userInterests)
      ? req.body.userInterests.map((x: unknown) => String(x))
      : [];
    const followedHandles: string[] = Array.isArray(req.body?.followedHandles)
      ? req.body.followedHandles.map((x: unknown) => String(x))
      : [];
    const blockedHandles: string[] = Array.isArray(req.body?.blockedHandles)
      ? req.body.blockedHandles.map((x: unknown) => String(x))
      : [];
    const searchHistory: string[] = Array.isArray(req.body?.searchHistory)
      ? req.body.searchHistory.map((x: unknown) => String(x))
      : [];
    const offset = Number(req.body?.offset ?? 0);
    const limit = Number(req.body?.limit ?? 50);

    const result = rankForYouFeed({
      uid,
      videos,
      userInterests,
      followedHandles,
      blockedHandles,
      searchHistory,
      offset,
      limit,
    });
    res.json(result);
  });

  app.get('/api/recommendations/feed', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    const interestsParam = typeof req.query.interests === 'string' ? req.query.interests : '';
    const userInterests = interestsParam
      ? interestsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const offset = Number(req.query.offset ?? 0);
    const limit = Number(req.query.limit ?? 20);
    res.json(rankForYouFeed({ uid, userInterests, offset, limit }));
  });

  app.get('/api/recommendations/creators', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    const interestsParam = typeof req.query.interests === 'string' ? req.query.interests : '';
    const userInterests = interestsParam
      ? interestsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const userHandle = typeof req.query.userHandle === 'string' ? req.query.userHandle : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const limit = Number(req.query.limit ?? 12);
    res.json(getDiscoverCreators({ uid, userHandle, userInterests, query, limit }));
  });

  app.post('/api/recommendations/creators', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    res.json(
      getDiscoverCreators({
        uid,
        userHandle: typeof req.body?.userHandle === 'string' ? req.body.userHandle : undefined,
        userInterests: Array.isArray(req.body?.userInterests) ? req.body.userInterests : undefined,
        followedHandles: Array.isArray(req.body?.followedHandles) ? req.body.followedHandles : undefined,
        blockedHandles: Array.isArray(req.body?.blockedHandles) ? req.body.blockedHandles : undefined,
        query: typeof req.body?.query === 'string' ? req.body.query : undefined,
        limit: Number(req.body?.limit ?? 12),
      })
    );
  });

  app.get('/api/recommendations/match', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    const interestsParam = typeof req.query.interests === 'string' ? req.query.interests : '';
    const userInterests = interestsParam
      ? interestsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    res.json(
      getMatchRecommendations({
        uid,
        userInterests,
        userCountry: typeof req.query.country === 'string' ? req.query.country : undefined,
        userLanguage: typeof req.query.language === 'string' ? req.query.language : undefined,
        interestFilter: typeof req.query.interestFilter === 'string' ? req.query.interestFilter : undefined,
        languageFilter: typeof req.query.languageFilter === 'string' ? req.query.languageFilter : undefined,
        preferredCity: typeof req.query.preferredCity === 'string' ? req.query.preferredCity : undefined,
        offset: Number(req.query.offset ?? 0),
        limit: Number(req.query.limit ?? 20),
      })
    );
  });

  app.post('/api/recommendations/match', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    const sortMode =
      req.body?.sortMode === 'shared_interests' || req.body?.sortMode === 'recent_active'
        ? req.body.sortMode
        : 'relevance';
    res.json(
      getMatchRecommendations({
        uid,
        userInterests: Array.isArray(req.body?.userInterests) ? req.body.userInterests : undefined,
        userCountry: typeof req.body?.userCountry === 'string' ? req.body.userCountry : undefined,
        userLanguage: typeof req.body?.userLanguage === 'string' ? req.body.userLanguage : undefined,
        followedHandles: Array.isArray(req.body?.followedHandles) ? req.body.followedHandles : undefined,
        blockedHandles: Array.isArray(req.body?.blockedHandles) ? req.body.blockedHandles : undefined,
        joinedCommunityCategories: Array.isArray(req.body?.joinedCommunityCategories)
          ? req.body.joinedCommunityCategories
          : undefined,
        candidates: Array.isArray(req.body?.candidates) ? req.body.candidates : undefined,
        interestFilter: typeof req.body?.interestFilter === 'string' ? req.body.interestFilter : undefined,
        languageFilter: typeof req.body?.languageFilter === 'string' ? req.body.languageFilter : undefined,
        preferredCity: typeof req.body?.preferredCity === 'string' ? req.body.preferredCity : undefined,
        sortMode,
        verifiedOnly: Boolean(req.body?.verifiedOnly),
        offset: Number(req.body?.offset ?? 0),
        limit: Number(req.body?.limit ?? 20),
      })
    );
  });

  app.get('/api/recommendations/music', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    const interestsParam = typeof req.query.interests === 'string' ? req.query.interests : '';
    const userInterests = interestsParam
      ? interestsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    res.json(
      getMusicRecommendations({
        uid,
        userInterests,
        limit: Number(req.query.limit ?? 12),
      })
    );
  });

  app.post('/api/recommendations/music', async (req: Request, res: Response) => {
    const uid = await resolveOptionalAuthUid(req);
    res.json(
      getMusicRecommendations({
        uid,
        userInterests: Array.isArray(req.body?.userInterests) ? req.body.userInterests : undefined,
        followedHandles: Array.isArray(req.body?.followedHandles) ? req.body.followedHandles : undefined,
        blockedHandles: Array.isArray(req.body?.blockedHandles) ? req.body.blockedHandles : undefined,
        limit: Number(req.body?.limit ?? 12),
      })
    );
  });

  app.post(
    '/api/recommendations/event',
    createRateLimiter(90, 60_000),
    async (req: Request, res: Response) => {
      const uid = await resolveOptionalAuthUid(req);
      const validSurfaces: RecommendationSurface[] = [
        'foryou',
        'discover_creators',
        'match',
        'music',
        'search',
      ];
      const validItemTypes = ['video', 'creator', 'match', 'sound'] as const;
      const validEvents: RecommendationEventType[] = [
        'impression',
        'click',
        'watch_complete',
        'like',
        'save',
        'follow',
        'connect',
        'not_interested',
        'hide_creator',
        'skip',
      ];
      const surface = req.body?.surface;
      const itemType = req.body?.itemType;
      const eventType = req.body?.eventType;
      const itemId = String(req.body?.itemId || '').trim();
      if (
        !validSurfaces.includes(surface) ||
        !validItemTypes.includes(itemType) ||
        !validEvents.includes(eventType) ||
        !itemId
      ) {
        res.status(400).json({ error: 'Valid surface, itemType, eventType, and itemId are required.' });
        return;
      }
      recordRecommendationEvent({
        uid,
        surface,
        itemType,
        itemId,
        eventType,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
      });
      res.status(201).json({ ok: true });
    }
  );

  // Private Per-User Watch History System (Strictly authenticated, per-UID scoped)
  app.get(
    '/api/watch-history',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const limit = Number(req.query.limit ?? 40);
      const offset = Number(req.query.offset ?? 0);
      res.json(listWatchHistory(uid, limit, offset));
    }
  );

  app.post(
    '/api/watch-history',
    createRateLimiter(80, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const postId = String(req.body?.postId || '').trim();
      if (!postId || postId.length > 80) {
        res.status(400).json({ error: 'Valid postId is required.' });
        return;
      }
      const result = recordWatchHistoryEntry(uid, {
        postId,
        creatorUid: typeof req.body?.creatorUid === 'string' ? req.body.creatorUid : undefined,
        creatorHandle: typeof req.body?.creatorHandle === 'string' ? req.body.creatorHandle : undefined,
        creatorName: typeof req.body?.creatorName === 'string' ? req.body.creatorName : undefined,
        caption: typeof req.body?.caption === 'string' ? req.body.caption : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        sound: typeof req.body?.sound === 'string' ? req.body.sound : undefined,
        soundId: typeof req.body?.soundId === 'string' ? req.body.soundId : undefined,
        mediaUrl: typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : undefined,
        posterUrl: typeof req.body?.posterUrl === 'string' ? req.body.posterUrl : undefined,
        mediaType:
          req.body?.mediaType === 'video' || req.body?.mediaType === 'image'
            ? req.body.mediaType
            : undefined,
        durationSec: req.body?.durationSec !== undefined ? Number(req.body.durationSec) : undefined,
        completed: Boolean(req.body?.completed),
      });
      res.status(201).json({ ok: true, ...result });
    }
  );

  app.delete(
    '/api/watch-history/:id',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const entryId = String(req.params.id || '').trim();
      if (!entryId) {
        res.status(400).json({ error: 'Watch history entry id is required.' });
        return;
      }
      const removed = deleteWatchHistoryEntry(uid, entryId);
      if (!removed) {
        res.status(404).json({ error: 'Watch history entry not found.' });
        return;
      }
      res.json({ ok: true, deletedId: entryId });
    }
  );

  app.delete(
    '/api/watch-history',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const clearedCount = clearWatchHistory(uid);
      res.json({ ok: true, clearedCount });
    }
  );

  // Discovery Preferences, Search History Signal & Reset Recommendations
  app.get(
    '/api/discovery/preferences',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      res.json({ preferences: getDiscoveryPreferences(uid) });
    }
  );

  app.patch(
    '/api/discovery/preferences',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const updated = updateDiscoveryPreferences(uid, {
        preferredTopics: Array.isArray(req.body?.preferredTopics) ? req.body.preferredTopics : undefined,
        preferredGenres: Array.isArray(req.body?.preferredGenres) ? req.body.preferredGenres : undefined,
        preferredLanguages: Array.isArray(req.body?.preferredLanguages)
          ? req.body.preferredLanguages
          : undefined,
        preferredCity: typeof req.body?.preferredCity === 'string' ? req.body.preferredCity : undefined,
        discoveryEnabled:
          typeof req.body?.discoveryEnabled === 'boolean' ? req.body.discoveryEnabled : undefined,
        watchHistoryPaused:
          typeof req.body?.watchHistoryPaused === 'boolean'
            ? req.body.watchHistoryPaused
            : undefined,
        showInMatch: typeof req.body?.showInMatch === 'boolean' ? req.body.showInMatch : undefined,
        matchGoal:
          req.body?.matchGoal === 'all' ||
          req.body?.matchGoal === 'creators' ||
          req.body?.matchGoal === 'friends' ||
          req.body?.matchGoal === 'collab'
            ? req.body.matchGoal
            : undefined,
        locationScope:
          req.body?.locationScope === 'global' ||
          req.body?.locationScope === 'country' ||
          req.body?.locationScope === 'city'
            ? req.body.locationScope
            : undefined,
      });
      res.json({ ok: true, preferences: updated });
    }
  );

  app.post(
    '/api/discovery/search-signal',
    createRateLimiter(60, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const query = String(req.body?.query || '').trim();
      const searchHistory = recordUserSearchQuery(uid, query);
      res.json({ ok: true, searchHistory });
    }
  );

  app.post(
    '/api/discovery/reset',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const preferences = resetUserRecommendations(uid);
      res.json({ ok: true, preferences });
    }
  );

  // User Content Feedback & Account Blocking Controls
  app.get(
    '/api/discovery/feedback',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const rawAction = typeof req.query.action === 'string' ? req.query.action : undefined;
      const validActions: DiscoveryFeedbackAction[] = [
        'not_interested',
        'hide_creator',
        'skip',
        'block',
      ];
      const action =
        rawAction && validActions.includes(rawAction as DiscoveryFeedbackAction)
          ? (rawAction as DiscoveryFeedbackAction)
          : undefined;
      res.json({ feedback: listUserFeedback(uid, action) });
    }
  );

  app.post(
    '/api/discovery/feedback',
    createRateLimiter(60, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const validTypes: DiscoveryFeedbackTargetType[] = [
        'video',
        'creator',
        'match',
        'sound',
        'topic',
      ];
      const validActions: DiscoveryFeedbackAction[] = [
        'not_interested',
        'hide_creator',
        'skip',
        'block',
      ];
      const targetType = req.body?.targetType;
      const action = req.body?.action;
      const targetId = String(req.body?.targetId || '').trim();
      if (!validTypes.includes(targetType) || !validActions.includes(action) || !targetId) {
        res.status(400).json({ error: 'Valid targetType, action, and targetId are required.' });
        return;
      }
      const record = submitContentFeedback(uid, {
        targetType,
        targetId,
        targetHandle: typeof req.body?.targetHandle === 'string' ? req.body.targetHandle : undefined,
        action,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        surface: req.body?.surface,
      });
      res.status(201).json({ ok: true, record });
    }
  );

  app.delete(
    '/api/discovery/feedback',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const id =
        typeof req.query.id === 'string'
          ? req.query.id
          : typeof req.body?.id === 'string'
          ? req.body.id
          : undefined;
      const targetId =
        typeof req.query.targetId === 'string'
          ? req.query.targetId
          : typeof req.body?.targetId === 'string'
          ? req.body.targetId
          : undefined;
      const targetHandle =
        typeof req.query.targetHandle === 'string'
          ? req.query.targetHandle
          : typeof req.body?.targetHandle === 'string'
          ? req.body.targetHandle
          : undefined;
      const action =
        typeof req.query.action === 'string'
          ? (req.query.action as DiscoveryFeedbackAction)
          : typeof req.body?.action === 'string'
          ? (req.body.action as DiscoveryFeedbackAction)
          : undefined;

      const removed = removeContentFeedback(uid, { id, targetId, targetHandle, action });
      res.json({ ok: true, removed });
    }
  );

  // Admin Discovery & Recommendation Analytics (SQLite-backed, Admin-only)
  app.get(
    '/api/admin/analytics/discovery',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({ analytics: getAdminDiscoveryAnalytics() });
    }
  );

  // Trending Hashtags Endpoint (Merges live SQLite post hashtags + curated platform trends)
  app.get('/api/trending-hashtags', (req, res) => {
    const requestedCategory = String(req.query.category || '').trim().toLowerCase();
    const posts = listServerSocialPosts();
    const dynamicMap = new Map<
      string,
      { tag: string; posts: number; views: number; category: string }
    >();

    for (const post of posts) {
      const tags = Array.isArray(post.hashtags) ? post.hashtags : [];
      for (const rawTag of tags) {
        const clean = String(rawTag || '').trim();
        if (!clean.startsWith('#') || clean.length < 2) continue;
        const lower = clean.toLowerCase();
        const current = dynamicMap.get(lower);
        if (current) {
          current.posts += 1;
          current.views += Number(post.views ?? 0);
        } else {
          dynamicMap.set(lower, {
            tag: clean,
            posts: 1,
            views: Number(post.views ?? 0),
            category: post.category || 'Creators',
          });
        }
      }
    }

    const merged = new Map<string, TrendingHashtag>();
    for (const base of TRENDING_HASHTAGS) {
      merged.set(base.tag.toLowerCase(), base);
    }

    for (const [lower, stat] of dynamicMap.entries()) {
      if (merged.has(lower)) continue;
      merged.set(lower, {
        tag: stat.tag,
        views:
          stat.views >= 1000
            ? `${(stat.views / 1000).toFixed(1)}K views`
            : `${stat.posts} ${stat.posts === 1 ? 'post' : 'posts'} · Trending`,
        desc: `Community tag in ${stat.category}`,
        category: stat.category,
      });
    }

    let hashtags = Array.from(merged.values());
    if (requestedCategory && requestedCategory !== 'all') {
      const filtered = hashtags.filter(
        (item) => item.category.toLowerCase() === requestedCategory
      );
      if (filtered.length > 0) hashtags = filtered;
    }

    res.json({
      hashtags: hashtags.slice(0, 20),
      total: hashtags.length,
    });
  });

  // Moderation Queue API (User reporting + Admin queue & resolution)
  app.post(
    '/api/moderation/reports',
    createRateLimiter(12, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { targetType, targetId, reason, reporterHandle } = req.body as {
        targetType?: 'video' | 'user' | 'comment' | 'stream' | 'community' | 'sound';
        targetId?: string;
        reason?: string;
        reporterHandle?: string;
      };
      if (!targetType || !targetId || !reason?.trim()) {
        res.status(400).json({ error: 'targetType, targetId, and reason are required.' });
        return;
      }
      const created = addModerationReport({
        id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        reporterUid: req.authUser?.uid || 'unknown',
        reporterHandle: String(reporterHandle || req.authUser?.email || '@member').slice(0, 40),
        targetType,
        targetId: String(targetId).slice(0, 128),
        reason: reason.trim().slice(0, 300),
        status: 'open',
        source: 'user',
        createdAt: new Date().toISOString(),
      });
      res.status(201).json({ report: created });
    }
  );

  app.get(
    '/api/moderation/reports',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({ reports: listModerationReports() });
    }
  );

  app.patch(
    '/api/moderation/reports/:id',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const status = req.body?.status;
      if (status !== 'open' && status !== 'reviewed' && status !== 'resolved') {
        res.status(400).json({ error: 'Valid status is required.' });
        return;
      }
      const updated = updateModerationReportStatus(String(req.params.id), status);
      if (!updated) {
        res.status(404).json({ error: 'Moderation report not found.' });
        return;
      }
      res.json({ report: updated });
    }
  );

  // Real Paystack Payment Initialization (Server-Side Only, KES-first Pricing)
  app.post(
    '/api/payments/paystack/initialize',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const result = await initializePaystackCheckout({
          authUser: req.authUser,
          body: (req.body ?? {}) as {
            packageId?: string;
            kind?: 'coin_package' | 'subscription';
            customAmountUsd?: number;
            customAmountKes?: number;
          },
          origin: getSafeAppOrigin(req),
          biometricCheck: (uid) =>
            checkBiometricEnforcement(uid, 'deposit', req.header('X-Biometric-Proof')),
          deps: {
            lookupFirebaseUserEmail: async (uid) => {
              const userRecord = await adminAuth.getUser(uid);
              return (
                userRecord.email ||
                userRecord.providerData.find((p) => Boolean(p.email))?.email
              );
            },
          },
        });
        res.status(result.httpStatus).type('application/json').json(result.body);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unexpected server error';
        console.error('[Paystack][Initialize][Unhandled]', errMsg);
        res.status(500).type('application/json').json({
          error: 'Unable to initialize Paystack checkout.',
        });
      }
    }
  );

  // Real Paystack Payment Verification (Server-Side Only + Atomic Single-Credit Idempotency)
  app.get(
    '/api/payments/paystack/verify/:reference',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).type('application/json').json({
          verified: false,
          error: 'Authentication required.',
        });
        return;
      }
      try {
        const result = await verifyAndSettlePaystackReference(
          String(req.params.reference || ''),
          uid,
          req.authUser?.email
        );
        res.status(result.httpStatus).type('application/json').json(result.body);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unexpected error';
        console.error('[Paystack][Verify][Unhandled]', errMsg);
        res.status(500).type('application/json').json({
          verified: false,
          error: 'Paystack verification request failed.',
        });
      }
    }
  );

  // Real PayPal Orders v2 Checkout Initialization (Server-Side Only)
  app.get('/api/payments/paypal/health', async (_req: Request, res: Response) => {
    const report = await diagnosePayPalGatewayHealth();
    res.status(200).type('application/json').json(report);
  });

  const handlePayPalInitialize = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await createPayPalCheckoutOrder({
        authUser: req.authUser,
        body: (req.body ?? {}) as {
          packageId?: string;
          kind?: 'coin_package' | 'subscription';
          customAmountUsd?: number;
          customAmountKes?: number;
        },
        origin: getSafeAppOrigin(req),
        biometricCheck: (uid) =>
          checkBiometricEnforcement(uid, 'deposit', req.header('X-Biometric-Proof')),
      });
      res.status(result.httpStatus).type('application/json').json(result.body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('[PayPal][Initialize][Unhandled]', msg);
      res.status(500).type('application/json').json({
        success: false,
        error: 'Unable to reach PayPal gateway.',
      });
    }
  };

  app.post(
    '/api/payments/paypal/initialize',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    handlePayPalInitialize
  );

  app.post(
    '/api/payments/paypal/create-order',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    handlePayPalInitialize
  );

  app.post(
    '/api/payments/paypal/capture-order/:orderId',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ verified: false, error: 'Authentication required.' });
        return;
      }
      try {
        const result = await captureAndSettlePayPalOrder(
          String(req.params.orderId || ''),
          uid,
          req.authUser?.email
        );
        res.status(result.httpStatus).json(result.body);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected error';
        console.error('[PayPal][Capture][Unhandled]', msg);
        res.status(500).json({ verified: false, error: 'PayPal capture request failed.' });
      }
    }
  );

  // Explicit User Cancellation / Abandonment Endpoint (Never Credits Coins)
  app.post(
    '/api/payments/cancel',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const { reference, gatewayOrderId, reason } = req.body as {
        reference?: string;
        gatewayOrderId?: string;
        reason?: string;
      };
      const tx =
        (reference ? getPaymentTransactionByReference(String(reference)) : undefined) ||
        (gatewayOrderId
          ? getPaymentTransactionByGatewayOrderId(String(gatewayOrderId))
          : undefined);
      if (!tx) {
        res.json({ cancelled: true, found: false });
        return;
      }
      if (tx.uid !== uid) {
        res.status(403).json({ error: 'This payment belongs to another user account.' });
        return;
      }
      if (tx.processed) {
        res.json({
          cancelled: false,
          alreadyProcessed: true,
          transaction: tx,
        });
        return;
      }
      const updated = markPaymentTransactionStatus({
        reference: tx.reference,
        paymentStatus: 'cancelled',
        verificationStatus: 'cancelled',
        failureReason: reason || 'Cancelled at payment checkout',
      });
      res.json({ cancelled: true, found: true, transaction: updated });
    }
  );

  // Retry Verification for Pending Payment References
  app.post(
    '/api/payments/verify-retry/:reference',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const ref = String(req.params.reference || '').trim();
      const tx = getPaymentTransactionByReference(ref);
      if (!tx) {
        // Fallback to direct Paystack verification if no local pending row existed
        try {
          const fallback = await verifyAndSettlePaystackReference(ref, uid, req.authUser?.email);
          res.status(fallback.httpStatus).json(fallback.body);
        } catch (err) {
          console.error('Verify retry fallback error:', err);
          res.status(500).json({ verified: false, error: 'Verification retry failed.' });
        }
        return;
      }
      if (tx.uid !== uid) {
        res.status(403).json({ verified: false, error: 'Payment reference belongs to another account.' });
        return;
      }
      if (tx.processed) {
        res.json({
          verified: true,
          alreadyCredited: true,
          paymentStatus: 'successful',
          reference: tx.reference,
          amountKes: tx.amountKes,
          usdAmount: tx.usdAmount,
          purchasedVc: tx.baseCoins,
          bonusVc: tx.bonusCoins,
          wallet: ensureServerWallet(uid),
          transaction: tx,
        });
        return;
      }
      try {
        if (tx.provider === 'paypal') {
          if (!tx.gatewayOrderId) {
            res.status(400).json({ verified: false, error: 'Missing PayPal order ID for retry.' });
            return;
          }
          const result = await captureAndSettlePayPalOrder(
            tx.gatewayOrderId,
            uid,
            req.authUser?.email
          );
          res.status(result.httpStatus).json(result.body);
          return;
        }
        const result = await verifyAndSettlePaystackReference(
          tx.reference,
          uid,
          req.authUser?.email
        );
        res.status(result.httpStatus).json(result.body);
      } catch (err) {
        console.error('Payment verification retry error:', err);
        res.status(500).json({ verified: false, error: 'Unable to retry payment verification.' });
      }
    }
  );

  // Admin Payment Webhook Logs Monitoring (Paystack & PayPal)
  app.get(
    '/api/payments/webhooks',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const paypalCfg = inspectPayPalConfig();
      res.json({
        paystackConfigured: Boolean(getPaystackSecretKey()),
        paypalConfigured: paypalCfg.configured,
        paypalMode: paypalCfg.mode,
        paypalWebhookConfigured: paypalCfg.webhookConfigured,
        logs: getWebhookLogs(),
      });
    }
  );

  // Admin Refund & Chargeback Reconciliation Endpoint
  app.post(
    '/api/payments/reconcile',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required for reconciliation.' });
        return;
      }
      const { reference, action, reason } = req.body as {
        reference?: string;
        action?: 'refunded' | 'chargeback';
        reason?: string;
      };
      if (!reference || (action !== 'refunded' && action !== 'chargeback')) {
        res.status(400).json({ error: 'Valid reference and reconciliation action are required.' });
        return;
      }
      const reversed = reconcilePaymentCreditReversal(reference, action);
      res.json({
        reconciled: true,
        serverCreditReversed: reversed.reconciled,
        reference,
        status: action,
        reason: reason || `Reconciled as ${action} by admin`,
        reconciledAt: new Date().toISOString(),
      });
    }
  );

  // Admin Account, Economy, Coin Package, and Financial Reporting Controls
  app.get(
    '/api/admin/users',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({ users: listServerUserAccounts() });
    }
  );

  app.patch(
    '/api/admin/users/:uid/status',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const status = req.body?.accountStatus;
      if (status !== 'active' && status !== 'suspended') {
        res.status(400).json({ error: 'accountStatus must be active or suspended.' });
        return;
      }
      const updated = setUserAccountStatus(String(req.params.uid), status);
      if (!updated) {
        res.status(404).json({ error: 'User account not found on server ledger.' });
        return;
      }
      res.json({ user: updated });
    }
  );

  app.patch(
    '/api/admin/users/:uid/age-verified',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const ageVerified = Boolean(req.body?.ageVerified);
      const updated = setUserAgeVerified(String(req.params.uid), ageVerified);
      if (!updated) {
        res.status(404).json({ error: 'User account not found on server ledger.' });
        return;
      }
      res.json({ user: updated });
    }
  );

  app.patch(
    '/api/admin/users/:uid/kyc',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const status = req.body?.status;
      if (status !== 'verified' && status !== 'rejected') {
        res.status(400).json({ error: 'KYC review status must be verified or rejected.' });
        return;
      }
      const updated = adminReviewCreatorKyc({
        uid: String(req.params.uid),
        status,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'User account not found on server ledger.' });
        return;
      }
      res.json({ user: updated });
    }
  );

  app.post(
    '/api/admin/coin-packages',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      if (!Array.isArray(req.body?.coinPackages)) {
        res.status(400).json({ error: 'coinPackages array is required.' });
        return;
      }
      const updated = setCoinPackages(req.body.coinPackages as CoinPackage[]);
      res.json({ coinPackages: updated });
    }
  );

  app.post(
    '/api/admin/economy-config',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const updated = updateEconomyConfig((req.body || {}) as Partial<EconomyConfig>);
      res.json({ economyConfig: updated });
    }
  );

  app.post(
    '/api/admin/gift-catalog',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      if (!req.body?.gift?.id) {
        res.status(400).json({ error: 'Gift payload is required.' });
        return;
      }
      const updated = upsertGiftCatalogOverride(req.body.gift as GiftTier);
      res.json({ gift: updated });
    }
  );

  app.get(
    '/api/admin/gift-categories',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({ giftCategories: listGiftCategories() });
    }
  );

  app.post(
    '/api/admin/gift-categories',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const body = (req.body || {}) as {
        id?: string;
        name?: string;
        description?: string;
        icon?: string;
        sortOrder?: number;
        active?: boolean;
      };
      if (!body.name || !String(body.name).trim()) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const category = upsertGiftCategory({
        id: body.id,
        name: String(body.name),
        description: body.description,
        icon: body.icon,
        sortOrder: body.sortOrder,
        active: body.active,
      });
      res.json({ category, giftCategories: listGiftCategories() });
    }
  );

  app.delete(
    '/api/admin/gift-categories/:id',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const deleted = deleteGiftCategory(String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Gift category not found.' });
        return;
      }
      res.json({ deleted: true, giftCategories: listGiftCategories() });
    }
  );

  app.get(
    '/api/admin/sounds',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({ sounds: listStoredPlatformSounds({ includeRemoved: true }) });
    }
  );

  app.post(
    '/api/admin/sounds/:id/moderate',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const soundId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const status = req.body?.moderationStatus;
      const allowReuse = req.body?.allowReuse;
      const updated = moderateStoredSound(soundId, {
        moderationStatus:
          status === 'active' || status === 'restricted' || status === 'removed'
            ? status
            : undefined,
        allowReuse: typeof allowReuse === 'boolean' ? allowReuse : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Music track not found.' });
        return;
      }
      res.json({ ok: true, sound: updated });
    }
  );

  app.get(
    '/api/admin/withdrawals',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const overview = listAdminWithdrawalsOverview();
      res.json({
        ...overview,
        paystackTransfersReady: isPaystackTransfersEnabled(),
        paypalPayoutsReady: isPayPalPayoutsEnabled(),
      });
    }
  );

  app.patch(
    '/api/admin/payouts/:reference',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const refOrId = String(req.params.reference);
      const receipt = getPayoutReceiptByRefOrId(refOrId);
      if (!receipt) {
        res.status(404).json({ error: 'Withdrawal receipt not found.' });
        return;
      }

      const actorUid = req.authUser?.uid || 'admin';
      const actorHandle = req.authUser?.email
        ? `@${req.authUser.email.split('@')[0]}`
        : '@vybe_admin';

      const { action, status, note, providerReference } = (req.body || {}) as {
        action?:
          | 'under_review'
          | 'dispatch_provider'
          | 'confirm_manual_settlement'
          | 'fail'
          | 'reverse';
        status?: string;
        note?: string;
        providerReference?: string;
      };

      // Automated provider dispatch requested by admin
      if (action === 'dispatch_provider' || status === 'approved') {
        const cfg = getEconomyConfig();
        if (receipt.channel === 'paypal') {
          if (!isPayPalPayoutsEnabled()) {
            // Move into processing manual settlement queue if admin clicked 'approved' or reject dispatch_provider cleanly
            if (action === 'dispatch_provider') {
              res.status(422).json({
                error:
                  'PayPal Payouts API is not enabled (PAYPAL_PAYOUTS_ENABLED=true required). Use verified off-platform settlement with receipt reference after sending PayPal payout.',
              });
              return;
            }
          } else {
            const dispatch = await initiatePayPalPayout({
              reference: receipt.reference,
              netKes: receipt.netAmountKes || receipt.amountKes,
              kesPerUsd: cfg.kesPerUsd || 130,
              recipientEmail: receipt.destination,
              note: note || `Admin approved payout ${receipt.reference}`,
            });
            if (!dispatch.ok) {
              res.status(422).json({ error: dispatch.error || 'PayPal Payouts dispatch failed.' });
              return;
            }
            const moved = transitionWithdrawalStatus({
              idOrRef: receipt.reference,
              nextStatus: dispatch.nextStatus || 'processing',
              actorUid,
              actorRole: 'admin',
              actorHandle,
              providerMode: 'paypal_payout',
              providerReference: dispatch.providerReference,
              providerStatus: dispatch.providerStatus,
              note: note || `Dispatched via PayPal Payouts (${dispatch.providerReference})`,
            });
            res.json({ receipt: moved.receipt, wallet: moved.wallet, auditLog: moved.auditLog });
            return;
          }
        } else {
          if (!isPaystackTransfersEnabled()) {
            if (action === 'dispatch_provider') {
              res.status(422).json({
                error:
                  'Paystack Transfers API is not enabled (PAYSTACK_TRANSFER_ENABLED=true required). Use verified manual settlement with M-Pesa/Bank receipt reference after transferring.',
              });
              return;
            }
          } else {
            const creatorAcct = getUserAccountByUid(receipt.uid);
            const dispatch = await initiatePaystackWithdrawalTransfer({
              reference: receipt.reference,
              netAmountKes: receipt.netAmountKes || receipt.amountKes,
              channel: receipt.channel,
              destination: receipt.destination,
              accountName:
                receipt.channelDetails?.accountName ||
                receipt.kycSnapshot?.legalName ||
                creatorAcct?.displayName ||
                'Vybe Creator',
              bankCode: receipt.channelDetails?.bankCode,
              reason: note || `Vybe Connect payout ${receipt.reference}`,
            });
            if (!dispatch.ok) {
              res.status(422).json({ error: dispatch.error || 'Paystack transfer dispatch failed.' });
              return;
            }
            const moved = transitionWithdrawalStatus({
              idOrRef: receipt.reference,
              nextStatus: dispatch.nextStatus || 'processing',
              actorUid,
              actorRole: 'admin',
              actorHandle,
              providerMode: 'paystack_transfer',
              providerReference: dispatch.providerReference,
              providerStatus: dispatch.providerStatus,
              verifiedProviderConfirmation: dispatch.nextStatus === 'completed',
              note: note || `Dispatched via Paystack Transfers (${dispatch.providerReference})`,
            });
            res.json({ receipt: moved.receipt, wallet: moved.wallet, auditLog: moved.auditLog });
            return;
          }
        }

        const processingFallback = transitionWithdrawalStatus({
          idOrRef: receipt.reference,
          nextStatus: 'processing',
          actorUid,
          actorRole: 'admin',
          actorHandle,
          note: note || 'Approved by admin; queued for verified settlement confirmation',
        });
        if (!processingFallback.ok) {
          res.status(400).json({ error: processingFallback.error });
          return;
        }
        res.json({
          receipt: processingFallback.receipt,
          wallet: processingFallback.wallet,
          auditLog: processingFallback.auditLog,
        });
        return;
      }

      if (action === 'confirm_manual_settlement' || status === 'paid' || status === 'completed') {
        const cleanProvRef = String(providerReference || '').trim();
        if (!cleanProvRef || cleanProvRef.length < 4) {
          res.status(400).json({
            error:
              'Official settlement/provider transaction reference (e.g. M-Pesa/Bank/PayPal TX code, min 4 chars) is required before marking Completed.',
          });
          return;
        }
        const done = transitionWithdrawalStatus({
          idOrRef: receipt.reference,
          nextStatus: 'completed',
          actorUid,
          actorRole: 'admin',
          actorHandle,
          providerMode: 'manual_settlement',
          providerReference: cleanProvRef,
          providerStatus: 'verified_manual_settlement',
          verifiedProviderConfirmation: true,
          note: note || `Verified manual settlement reference: ${cleanProvRef}`,
        });
        if (!done.ok) {
          res.status(400).json({ error: done.error });
          return;
        }
        res.json({ receipt: done.receipt, wallet: done.wallet, auditLog: done.auditLog });
        return;
      }

      const mappedTarget =
        action === 'under_review'
          ? 'under_review'
          : action === 'fail' || status === 'rejected'
          ? 'failed'
          : action === 'reverse'
          ? 'reversed'
          : status;

      if (!mappedTarget) {
        res.status(400).json({ error: 'Valid withdrawal action or target status required.' });
        return;
      }

      const result = transitionWithdrawalStatus({
        idOrRef: receipt.reference,
        nextStatus: mappedTarget,
        actorUid,
        actorRole: 'admin',
        actorHandle,
        note: note || `Admin action: ${mappedTarget}`,
        providerReference: providerReference?.trim() || undefined,
        failureReason:
          mappedTarget === 'failed' || mappedTarget === 'reversed'
            ? note || `Marked ${mappedTarget} by admin`
            : undefined,
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Unable to update withdrawal status.' });
        return;
      }
      res.json({ receipt: result.receipt, wallet: result.wallet, auditLog: result.auditLog });
    }
  );

  app.get(
    '/api/admin/financial-report',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({
        summary: getAdminFinancialSummary(),
        generatedAt: new Date().toISOString(),
      });
    }
  );

  // Biometric Security (WebAuthn Passkey + Server-Hashed Backup PIN) Routes
  app.get(
    '/api/security/biometric/status',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated account required.' });
        return;
      }
      res.json({ status: getPublicBiometricStatus(uid) });
    }
  );

  app.post(
    '/api/security/biometric/challenge',
    createRateLimiter(30, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated account required.' });
        return;
      }
      const { purpose } = req.body as { purpose?: BiometricPurpose };
      const allowedPurposes: BiometricPurpose[] = [
        'enroll',
        'login',
        'deposit',
        'withdrawal',
        'manage',
      ];
      if (!purpose || !allowedPurposes.includes(purpose)) {
        res.status(400).json({ error: 'Valid biometric challenge purpose is required.' });
        return;
      }

      const challenge = crypto.randomBytes(32).toString('base64url');
      biometricChallenges.set(`${uid}:${purpose}`, {
        challenge,
        uid,
        purpose,
        expiresAt: Date.now() + 2 * 60 * 1000,
      });

      const status = getPublicBiometricStatus(uid);
      res.json({
        challenge,
        credentialId: status.credentialId ?? null,
      });
    }
  );

  app.post(
    '/api/security/biometric/enroll',
    createRateLimiter(12, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated account required.' });
        return;
      }

      const {
        credentialId,
        credentialLabel,
        clientDataJSON,
        rpId,
        pin,
        protectLogin = true,
        protectDeposit = true,
        protectWithdrawal = true,
      } = req.body as {
        credentialId?: string;
        credentialLabel?: string;
        clientDataJSON?: string;
        rpId?: string;
        pin?: string;
        protectLogin?: boolean;
        protectDeposit?: boolean;
        protectWithdrawal?: boolean;
      };

      const existing = getBiometricProfileRecord(uid);
      if (existing?.enabled) {
        const proof = req.header('X-Biometric-Proof');
        if (!verifyBiometricProofToken(proof, uid, 'manage')) {
          res.status(403).json({
            code: 'BIOMETRIC_REQUIRED',
            error: 'Verify your current biometric lock before replacing credentials.',
          });
          return;
        }
      }

      let nextCredentialId = existing?.credentialId;
      let nextCredentialLabel = existing?.credentialLabel;
      let nextRpId = existing?.rpId;

      if (credentialId && clientDataJSON) {
        const challengeRec = biometricChallenges.get(`${uid}:enroll`);
        if (!challengeRec || challengeRec.expiresAt < Date.now()) {
          res.status(400).json({ error: 'Enrollment challenge expired. Please try again.' });
          return;
        }
        try {
          const parsedClientData = JSON.parse(
            Buffer.from(clientDataJSON, 'base64url').toString('utf8')
          ) as { type?: string; challenge?: string };
          if (
            parsedClientData.type !== 'webauthn.create' ||
            parsedClientData.challenge !== challengeRec.challenge
          ) {
            res.status(400).json({ error: 'Invalid biometric registration challenge.' });
            return;
          }
          biometricChallenges.delete(`${uid}:enroll`);
          nextCredentialId = String(credentialId).slice(0, 512);
          nextCredentialLabel = String(credentialLabel || 'Device Biometrics').slice(0, 80);
          nextRpId = rpId ? String(rpId).slice(0, 120) : undefined;
        } catch {
          res.status(400).json({ error: 'Malformed biometric registration payload.' });
          return;
        }
      }

      let nextPinHash = existing?.pinHash;
      if (typeof pin === 'string' && pin.trim().length > 0) {
        if (!/^\d{6}$/.test(pin.trim())) {
          res.status(400).json({ error: 'Security PIN must be exactly 6 digits.' });
          return;
        }
        nextPinHash = hashSecurityPin(pin.trim());
      }

      if (!nextCredentialId && !nextPinHash) {
        res.status(400).json({
          error: 'Register device biometrics (Fingerprint/Face ID) or set a 6-digit Security PIN.',
        });
        return;
      }

      const status = upsertBiometricProfileRecord(uid, {
        enabled: true,
        credentialId: nextCredentialId,
        credentialLabel: nextCredentialLabel,
        rpId: nextRpId,
        pinHash: nextPinHash,
        protectLogin: Boolean(protectLogin),
        protectDeposit: Boolean(protectDeposit),
        protectWithdrawal: Boolean(protectWithdrawal),
      });

      res.json({
        status,
        loginProof: issueBiometricProofToken(uid, 'login'),
      });
    }
  );

  app.post(
    '/api/security/biometric/verify',
    createRateLimiter(25, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated account required.' });
        return;
      }

      const { purpose, credentialId, clientDataJSON, pin } = req.body as {
        purpose?: BiometricPurpose;
        credentialId?: string;
        clientDataJSON?: string;
        pin?: string;
      };

      const allowedPurposes: BiometricPurpose[] = ['login', 'deposit', 'withdrawal', 'manage'];
      if (!purpose || !allowedPurposes.includes(purpose)) {
        res.status(400).json({ error: 'Invalid biometric verification purpose.' });
        return;
      }

      const record = getBiometricProfileRecord(uid);
      if (!record || !record.enabled) {
        res.status(400).json({ error: 'Biometric security is not enabled for this account.' });
        return;
      }

      if (typeof pin === 'string' && pin.trim().length > 0) {
        if (!record.pinHash) {
          res.status(400).json({ error: 'No backup Security PIN is set on this account.' });
          return;
        }
        if (!verifySecurityPinHash(pin.trim(), record.pinHash)) {
          res.status(403).json({ error: 'Incorrect 6-digit Security PIN.' });
          return;
        }
        res.json({
          verified: true,
          method: 'pin',
          biometricProof: issueBiometricProofToken(uid, purpose),
        });
        return;
      }

      if (!credentialId || !clientDataJSON) {
        res.status(400).json({ error: 'Biometric assertion payload is required.' });
        return;
      }
      if (!record.credentialId || record.credentialId !== credentialId) {
        res.status(403).json({ error: 'Biometric passkey does not match this account.' });
        return;
      }

      const challengeRec = biometricChallenges.get(`${uid}:${purpose}`);
      if (!challengeRec || challengeRec.expiresAt < Date.now()) {
        res.status(400).json({ error: 'Biometric verification expired. Please try again.' });
        return;
      }

      try {
        const parsedClientData = JSON.parse(
          Buffer.from(clientDataJSON, 'base64url').toString('utf8')
        ) as { type?: string; challenge?: string };
        if (
          parsedClientData.type !== 'webauthn.get' ||
          parsedClientData.challenge !== challengeRec.challenge
        ) {
          res.status(403).json({ error: 'Biometric challenge verification failed.' });
          return;
        }
        biometricChallenges.delete(`${uid}:${purpose}`);
        res.json({
          verified: true,
          method: 'passkey',
          biometricProof: issueBiometricProofToken(uid, purpose),
        });
      } catch {
        res.status(400).json({ error: 'Malformed biometric assertion data.' });
      }
    }
  );

  app.post(
    '/api/security/biometric/preferences',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated account required.' });
        return;
      }
      const { enabled, protectLogin, protectDeposit, protectWithdrawal } = req.body as {
        enabled?: boolean;
        protectLogin?: boolean;
        protectDeposit?: boolean;
        protectWithdrawal?: boolean;
      };

      const current = getBiometricProfileRecord(uid);
      if (current?.enabled) {
        const proof = req.header('X-Biometric-Proof');
        if (!verifyBiometricProofToken(proof, uid, 'manage')) {
          res.status(403).json({
            code: 'BIOMETRIC_REQUIRED',
            error: 'Verify biometrics before changing security lock preferences.',
          });
          return;
        }
      }

      if (enabled === false) {
        const status = upsertBiometricProfileRecord(uid, {
          enabled: false,
          protectLogin: false,
          protectDeposit: false,
          protectWithdrawal: false,
          credentialId: undefined,
          credentialLabel: undefined,
          rpId: undefined,
          pinHash: undefined,
        });
        res.json({ status });
        return;
      }

      const status = upsertBiometricProfileRecord(uid, {
        ...(typeof protectLogin === 'boolean' ? { protectLogin } : {}),
        ...(typeof protectDeposit === 'boolean' ? { protectDeposit } : {}),
        ...(typeof protectWithdrawal === 'boolean' ? { protectWithdrawal } : {}),
      });
      res.json({ status });
    }
  );

  // Real-Time Google Search Grounding Agent (@google/genai)
  app.post(
    '/api/google-search/ask',
    createRateLimiter(15, 60_000),
    async (req: Request, res: Response) => {
      const body = (req.body || {}) as {
        query?: unknown;
        focus?: unknown;
        history?: unknown;
      };
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      if (query.length < 2 || query.length > 500) {
        res.status(400).json({
          error: 'Enter a search question between 2 and 500 characters.',
        });
        return;
      }

      const focus =
        body.focus === 'news' ||
        body.focus === 'events' ||
        body.focus === 'factcheck'
          ? body.focus
          : 'general';

      const focusDirective =
        focus === 'factcheck'
          ? 'Focus on fact-checking the claim clearly: state what is verified, what is misleading or unconfirmed, and cite live sources.'
          : focus === 'news'
          ? 'Focus on recent news coverage, dates, and key developments from reputable sources.'
          : focus === 'events'
          ? 'Focus on current events, schedules, locations, and real-time updates.'
          : 'Provide a clear, accurate, up-to-date answer grounded in live Google Search results.';

      const rawHistory = Array.isArray(body.history) ? body.history.slice(-6) : [];
      const historyContents = rawHistory
        .filter(
          (item): item is { role: 'user' | 'model'; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: unknown }).role === 'user' ||
              (item as { role?: unknown }).role === 'model') &&
            typeof (item as { text?: unknown }).text === 'string' &&
            Boolean((item as { text: string }).text.trim())
        )
        .map((item) => ({
          role: item.role,
          parts: [{ text: item.text.trim().slice(0, 800) }],
        }));

      try {
        const ai = getGeminiAiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            ...historyContents,
            { role: 'user', parts: [{ text: query }] },
          ],
          config: {
            systemInstruction: `You are the VYBE CONNECT Google Search assistant. ${focusDirective} Keep responses concise, accurate, and easy to read.`,
            tools: [{ googleSearch: {} }],
          },
        });

        const answer = response.text?.trim() || '';
        const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
        const rawChunks = groundingMetadata?.groundingChunks ?? [];
        const seenUrls = new Set<string>();
        const sources: Array<{ title: string; url: string; domain: string }> = [];

        for (const chunk of rawChunks) {
          const uri = chunk.web?.uri;
          if (!uri || seenUrls.has(uri)) continue;
          try {
            const parsedUrl = new URL(uri);
            if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
              continue;
            }
            seenUrls.add(uri);
            sources.push({
              title: (chunk.web?.title || parsedUrl.hostname).slice(0, 120),
              url: uri,
              domain: parsedUrl.hostname.replace(/^www\./, ''),
            });
          } catch {
            // Skip malformed URI
          }
        }

        const searchQueries = Array.isArray(groundingMetadata?.webSearchQueries)
          ? groundingMetadata.webSearchQueries
              .filter((q): q is string => typeof q === 'string' && Boolean(q.trim()))
              .slice(0, 6)
          : [];

        if (!answer) {
          res.status(502).json({
            error: 'No answer was returned from Google Search grounding. Try rephrasing your query.',
          });
          return;
        }

        res.json({
          answer,
          sources,
          searchQueries,
          model: 'gemini-4-hydrogen',
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Google Search request failed.';
        const lower = message.toLowerCase();
        if (lower.includes('not configured')) {
          res.status(503).json({
            error: 'Google Search grounding requires GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }
        if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
          res.status(429).json({
            error: 'Google Search rate limit reached. Please wait a moment and try again.',
          });
          return;
        }
        if (lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
          res.status(403).json({
            error: 'Check your GEMINI_API_KEY in the Settings > Secrets panel.',
          });
          return;
        }
        console.error('Google Search grounding error:', err);
        res.status(500).json({ error: message });
      }
    }
  );

  // Creator Earnings Dashboard, KYC & KES Withdrawals (M-Pesa, Kenyan Bank & PayPal)
  app.get(
    '/api/earnings/dashboard',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated creator account required.' });
        return;
      }
      const acct = getUserAccountByUid(uid);
      const handle =
        acct?.handle ||
        (req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`);
      const dashboard = getCreatorEarningsDashboardData(uid, handle, {
        paystackTransfersReady: isPaystackTransfersEnabled(),
        paypalPayoutsReady: isPayPalPayoutsEnabled(),
      });
      res.json({ dashboard });
    }
  );

  app.post(
    '/api/creator/kyc',
    createRateLimiter(10, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated creator account required.' });
        return;
      }
      const handle = req.authUser?.email
        ? `@${req.authUser.email.split('@')[0]}`
        : `@user_${uid.slice(0, 6)}`;
      const { legalName, idNumber, phone, country, ageVerifiedConfirmed } = (req.body || {}) as {
        legalName?: string;
        idNumber?: string;
        phone?: string;
        country?: string;
        ageVerifiedConfirmed?: boolean;
      };
      const result = submitCreatorKycVerification({
        uid,
        handle,
        legalName: String(legalName || ''),
        idNumber: String(idNumber || ''),
        phone: String(phone || ''),
        country: country || 'Kenya',
        ageVerifiedConfirmed: Boolean(ageVerifiedConfirmed),
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ kyc: result.kyc });
    }
  );

  app.get(
    '/api/payouts/banks/kenya',
    requireFirebaseAuth,
    async (_req: AuthenticatedRequest, res: Response) => {
      const result = await fetchPaystackKenyaBanks();
      res.json({
        banks: result.banks,
        source: result.source,
        paystackTransfersReady: isPaystackTransfersEnabled(),
        paypalPayoutsReady: isPayPalPayoutsEnabled(),
      });
    }
  );

  app.post(
    '/api/payouts/withdraw',
    createRateLimiter(8, 60_000),
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authenticated creator account required.' });
        return;
      }

      const bioCheck = checkBiometricEnforcement(
        uid,
        'withdrawal',
        req.header('X-Biometric-Proof')
      );
      if (!bioCheck.ok) {
        res.status(403).json({ code: 'BIOMETRIC_REQUIRED', error: bioCheck.error });
        return;
      }

      const {
        amountKes,
        amountUsd,
        channel,
        destination,
        bankCode,
        bankName,
        accountName,
        clientRequestId,
        ageVerified,
      } = (req.body || {}) as {
        amountKes?: number;
        amountUsd?: number;
        channel?: WithdrawalChannel;
        destination?: string;
        bankCode?: string;
        bankName?: string;
        accountName?: string;
        clientRequestId?: string;
        ageVerified?: boolean;
      };

      if (ageVerified === false) {
        res.status(403).json({
          error: '18+ age verification is required before requesting a withdrawal.',
        });
        return;
      }

      const cfg = getEconomyConfig();
      const kesPerUsd = Math.max(1, cfg.kesPerUsd || 130);
      const requestedKes =
        amountKes !== undefined && Number.isFinite(Number(amountKes))
          ? Math.round(Number(amountKes) * 100) / 100
          : Number.isFinite(Number(amountUsd))
          ? Math.round(Number(amountUsd) * kesPerUsd)
          : 0;

      if (channel !== 'mpesa' && channel !== 'bank' && channel !== 'paypal') {
        res.status(400).json({
          error: 'Select a valid payout channel: M-Pesa, Kenyan Bank Account, or PayPal.',
        });
        return;
      }

      const rawDest = String(destination || '').trim();
      let normalizedDestination = rawDest;
      let channelDetails: WithdrawalChannelDetails | undefined;

      if (channel === 'mpesa') {
        const phoneCheck = normalizeKenyanMpesaPhone(rawDest);
        if (!phoneCheck.ok) {
          res.status(400).json({ error: phoneCheck.error });
          return;
        }
        normalizedDestination = phoneCheck.msisdn;
        channelDetails = {
          phone: phoneCheck.msisdn,
          accountName: accountName?.trim() || undefined,
        };
      } else if (channel === 'paypal') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawDest)) {
          res.status(400).json({ error: 'Enter a valid PayPal email address.' });
          return;
        }
        normalizedDestination = rawDest.toLowerCase();
        channelDetails = { paypalEmail: normalizedDestination };
      } else {
        const digitsOrAcct = rawDest.replace(/\s+/g, '');
        if (digitsOrAcct.length < 6 || !String(bankCode || '').trim() || !String(accountName || '').trim()) {
          res.status(400).json({
            error: 'Select a Kenyan bank and enter your bank account number and account holder name.',
          });
          return;
        }
        normalizedDestination = digitsOrAcct;
        channelDetails = {
          bankCode: String(bankCode).trim(),
          bankName: String(bankName || bankCode).trim(),
          accountName: String(accountName).trim(),
          accountNumberLast4: digitsOrAcct.slice(-4),
        };
      }

      const acct = getUserAccountByUid(uid);
      const handle =
        acct?.handle ||
        (req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`);

      const creation = createCreatorWithdrawalRequest({
        uid,
        handle,
        amountKes: requestedKes,
        channel,
        destination: normalizedDestination,
        channelDetails,
        clientRequestId,
        ageVerifiedConfirmed: ageVerified ?? true,
        providerMode:
          channel === 'paypal'
            ? isPayPalPayoutsEnabled()
              ? 'paypal_payout'
              : 'manual_settlement'
            : isPaystackTransfersEnabled()
            ? 'paystack_transfer'
            : 'manual_settlement',
      });

      if (!creation.ok || !creation.receipt) {
        res.status(creation.statusCode || 400).json({ error: creation.error });
        return;
      }

      let finalReceipt = creation.receipt;
      let finalWallet = creation.wallet;
      let dispatchNote: string | undefined;

      // Dispatch automatically only when admin enabled autoPayoutsEnabled, NOT duplicate, NOT flagged under_review, and provider rail is live-configured
      if (!creation.duplicate && cfg.autoPayoutsEnabled && finalReceipt.status === 'pending') {
        if ((channel === 'mpesa' || channel === 'bank') && isPaystackTransfersEnabled()) {
          const dispatch = await initiatePaystackWithdrawalTransfer({
            reference: finalReceipt.reference,
            netAmountKes: finalReceipt.netAmountKes,
            channel,
            destination: normalizedDestination,
            accountName:
              channelDetails?.accountName ||
              finalReceipt.kycSnapshot?.legalName ||
              acct?.displayName ||
              handle,
            bankCode: channelDetails?.bankCode,
          });
          if (dispatch.ok && dispatch.nextStatus) {
            const moved = transitionWithdrawalStatus({
              idOrRef: finalReceipt.reference,
              nextStatus: dispatch.nextStatus,
              actorUid: 'paystack_auto_dispatch',
              actorRole: 'system',
              providerMode: 'paystack_transfer',
              providerReference: dispatch.providerReference,
              providerStatus: dispatch.providerStatus,
              verifiedProviderConfirmation: dispatch.nextStatus === 'completed',
              note: `Auto-dispatched via Paystack Transfers (${dispatch.providerReference})`,
            });
            if (moved.ok && moved.receipt) {
              finalReceipt = moved.receipt;
              finalWallet = moved.wallet || finalWallet;
            }
          } else {
            dispatchNote = dispatch.error || 'Queued for admin review (Paystack transfer deferred).';
          }
        } else if (channel === 'paypal' && isPayPalPayoutsEnabled()) {
          const dispatch = await initiatePayPalPayout({
            reference: finalReceipt.reference,
            netKes: finalReceipt.netAmountKes,
            kesPerUsd,
            recipientEmail: normalizedDestination,
          });
          if (dispatch.ok && dispatch.nextStatus) {
            const moved = transitionWithdrawalStatus({
              idOrRef: finalReceipt.reference,
              nextStatus: dispatch.nextStatus,
              actorUid: 'paypal_auto_dispatch',
              actorRole: 'system',
              providerMode: 'paypal_payout',
              providerReference: dispatch.providerReference,
              providerStatus: dispatch.providerStatus,
              note: `Auto-dispatched via PayPal Payouts (${dispatch.providerReference})`,
            });
            if (moved.ok && moved.receipt) {
              finalReceipt = moved.receipt;
              finalWallet = moved.wallet || finalWallet;
            }
          } else {
            dispatchNote = dispatch.error || 'Queued for admin review (PayPal payout deferred).';
          }
        }
      }

      res.status(creation.duplicate ? 200 : 201).json({
        accepted: true,
        duplicate: Boolean(creation.duplicate),
        amountKes: finalReceipt.amountKes,
        feeKes: finalReceipt.feeKes,
        netAmountKes: finalReceipt.netAmountKes,
        amountUsd: Math.round((finalReceipt.amountKes / kesPerUsd) * 100) / 100,
        receipt: {
          ...finalReceipt,
          amountUsd: Math.round((finalReceipt.amountKes / kesPerUsd) * 100) / 100,
        },
        wallet: finalWallet,
        auditLog: creation.auditLog,
        dispatchNote,
      });
    }
  );

  app.post(
    '/api/payouts/reconcile/:reference',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid || '';
      const admin = isVerifiedAdmin(req.authUser);
      const refOrId = String(req.params.reference);
      const receipt = getPayoutReceiptByRefOrId(refOrId);
      if (!receipt) {
        res.status(404).json({ error: 'Withdrawal receipt not found.' });
        return;
      }
      if (receipt.uid !== uid && !admin) {
        res.status(403).json({ error: 'You do not have permission to reconcile this withdrawal.' });
        return;
      }

      if (receipt.status === 'completed' || receipt.status === 'failed' || receipt.status === 'reversed') {
        res.json({ reconciled: true, unchanged: true, receipt });
        return;
      }

      if (receipt.channel === 'paypal') {
        if (!receipt.providerReference || !isPayPalPayoutsEnabled()) {
          res.json({
            reconciled: false,
            receipt,
            message:
              'Awaiting verified PayPal Payouts webhook or manual settlement reference from Vybe Connect Finance.',
          });
          return;
        }
        const check = await verifyPayPalPayoutBatch(receipt.providerReference, receipt.reference);
        if (!check.ok || !check.nextStatus) {
          res.status(422).json({ error: check.error || 'PayPal reconciliation failed.' });
          return;
        }
        if (check.nextStatus === receipt.status) {
          res.json({ reconciled: true, unchanged: true, providerStatus: check.providerStatus, receipt });
          return;
        }
        const moved = transitionWithdrawalStatus({
          idOrRef: receipt.reference,
          nextStatus: check.nextStatus,
          actorUid: uid,
          actorRole: admin ? 'admin' : 'creator_reconcile',
          providerMode: 'paypal_payout',
          providerReference: check.providerReference,
          providerStatus: check.providerStatus,
          verifiedProviderConfirmation: check.nextStatus === 'completed',
          note: `Reconciled against PayPal Payouts API (${check.providerStatus})`,
        });
        res.json({ reconciled: true, receipt: moved.receipt, wallet: moved.wallet });
        return;
      }

      if (!isPaystackTransfersEnabled() && receipt.providerMode !== 'paystack_transfer') {
        res.json({
          reconciled: false,
          receipt,
          message:
            'Awaiting verified Paystack Transfer webhook or manual settlement reference confirmation.',
        });
        return;
      }

      const check = await verifyPaystackTransferStatus(receipt.reference);
      if (!check.ok || !check.nextStatus) {
        res.status(422).json({ error: check.error || 'Paystack transfer verification unavailable.' });
        return;
      }
      if (check.nextStatus === receipt.status) {
        res.json({ reconciled: true, unchanged: true, providerStatus: check.providerStatus, receipt });
        return;
      }
      const moved = transitionWithdrawalStatus({
        idOrRef: receipt.reference,
        nextStatus: check.nextStatus,
        actorUid: uid,
        actorRole: admin ? 'admin' : 'creator_reconcile',
        providerMode: 'paystack_transfer',
        providerReference: check.providerReference,
        providerStatus: check.providerStatus,
        verifiedProviderConfirmation: check.nextStatus === 'completed',
        note: `Reconciled against Paystack Transfers API (${check.providerStatus})`,
      });
      res.json({ reconciled: true, receipt: moved.receipt, wallet: moved.wallet });
    }
  );

  app.get(
    '/api/payouts/history',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid || '';
      res.json({
        receipts: listPayoutReceiptsForUid(uid, isVerifiedAdmin(req.authUser)),
      });
    }
  );

  // Vybe Live Games Authoritative State & History
  type GameType = 'tap' | 'trivia' | 'rps' | 'guess' | 'pk' | 'wheel';

  const GAME_META: Record<GameType, { title: string; durationSec: number }> = {
    tap: { title: 'Tap Battle', durationSec: 25 },
    trivia: { title: 'Live Trivia', durationSec: 45 },
    rps: { title: 'Rock Paper Scissors', durationSec: 40 },
    guess: { title: 'Guess the Number', durationSec: 40 },
    pk: { title: 'Creator Battle (PK)', durationSec: 45 },
    wheel: { title: 'Spin the Wheel', durationSec: 45 },
  };

  const TRIVIA_BANK = [
    {
      question: 'Which city is known as the Green City in the Sun & hosts Vybe Hub?',
      answers: ['Nairobi', 'Kampala', 'Dar es Salaam', 'Kigali'],
      correct: 'Nairobi',
    },
    {
      question: 'Which West & South African genre blends house, jazz & log drums?',
      answers: ['Amapiano', 'Benga', 'Rhumba', 'Kwaito'],
      correct: 'Amapiano',
    },
    {
      question: 'What percentage of eligible monetary gift revenue goes to Vybe creators?',
      answers: ['40%', '50%', '70%', '85%'],
      correct: '70%',
    },
    {
      question: 'Which planet is famous as the Red Planet?',
      answers: ['Earth', 'Mars', 'Venus', 'Saturn'],
      correct: 'Mars',
    },
    {
      question: 'What primary currency is used for creator earnings and Kenyan payouts on Vybe Connect?',
      answers: ['KES', 'EUR', 'GBP', 'JPY'],
      correct: 'KES',
    },
  ];

  const WHEEL_CHALLENGES = [
    { label: '+25 Instant Bonus Points!', bonusPoints: 25 },
    { label: 'Drop 3 🔥 in Live Chat!', bonusPoints: 15 },
    { label: 'Creator Shoutout Ticket', bonusPoints: 20 },
    { label: '2x Energy Tap Burst', bonusPoints: 30 },
    { label: 'Sing /Hum Your Favorite Hook', bonusPoints: 15 },
    { label: 'Grand Jackpot +50 Points!', bonusPoints: 50 },
  ];

  interface InternalGameRoom {
    roomId: string;
    roundId: string;
    active: boolean;
    gameType: GameType;
    gameTitle: string;
    hostHandle: string;
    startedAt: number;
    endsAt: number;
    durationSec: number;
    scores: Map<string, { handle: string; score: number; team?: 'A' | 'B' }>;
    tapTimestamps: Map<string, number[]>;
    secretNumber: number;
    triviaIdx: number;
    triviaAnsweredHandles: Set<string>;
    pkTeams: {
      teamAName: string;
      teamBName: string;
      teamAScore: number;
      teamBScore: number;
    };
    wheelChallenge: {
      spunBy: string;
      label: string;
      bonusPoints: number;
      spinSeq: number;
    } | null;
    giftBoostsCount: number;
    endTimer?: ReturnType<typeof setTimeout>;
  }

  const gameRooms = new Map<string, InternalGameRoom>();

  function serializeGameRoom(room: InternalGameRoom) {
    const leaderboard = Array.from(room.scores.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 15);
    const totalPoints = Array.from(room.scores.values()).reduce(
      (sum, p) => sum + p.score,
      0
    );
    const q =
      room.gameType === 'trivia' && room.triviaIdx < TRIVIA_BANK.length
        ? {
            index: room.triviaIdx,
            total: TRIVIA_BANK.length,
            question: TRIVIA_BANK[room.triviaIdx].question,
            answers: TRIVIA_BANK[room.triviaIdx].answers,
          }
        : null;

    return {
      roomId: room.roomId,
      roundId: room.roundId,
      active: room.active,
      gameType: room.gameType,
      gameTitle: room.gameTitle,
      hostHandle: room.hostHandle,
      startedAt: room.startedAt,
      endsAt: room.endsAt,
      durationSec: room.durationSec,
      triviaQuestion: q,
      pkTeams: room.gameType === 'pk' ? room.pkTeams : undefined,
      wheelChallenge: room.gameType === 'wheel' ? room.wheelChallenge : undefined,
      leaderboard,
      playersCount: room.scores.size,
      totalPoints,
      giftBoostsCount: room.giftBoostsCount,
    };
  }

  app.get('/api/live-games/history', (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    res.json({ history: listLiveGameHistory(roomId) });
  });

  app.get('/api/live-games/state', (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : 'global-live';
    const room = gameRooms.get(roomId);
    res.json({ state: room ? serializeGameRoom(room) : null });
  });

  // Live Polls Authoritative Room State
  interface InternalPollRoom {
    id: string;
    roomId: string;
    question: string;
    hostHandle: string;
    active: boolean;
    options: { id: string; text: string; votes: number }[];
    votedHandles: Set<string>;
    createdAt: number;
  }

  const pollRooms = new Map<string, InternalPollRoom>();

  function serializePollRoom(poll: InternalPollRoom) {
    const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
    return {
      id: poll.id,
      roomId: poll.roomId,
      question: poll.question,
      hostHandle: poll.hostHandle,
      active: poll.active,
      options: poll.options,
      totalVotes,
      createdAt: poll.createdAt,
    };
  }

  app.get('/api/live-polls/state', (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : 'global-live';
    const poll = pollRooms.get(roomId);
    res.json({ poll: poll ? serializePollRoom(poll) : null });
  });

  // WebSocket Server for Real-Time Live Streams, WebRTC Signaling, Games & Moderation
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(
        request.url || '/',
        `http://${request.headers.host || 'localhost'}`
      );
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });
  const liveRooms = new Map<string, Set<WebSocket>>();
  const peerSockets = new Map<string, WebSocket>();
  const roomHostPeer = new Map<string, string>();
  const roomMutedHandles = new Map<string, Set<string>>();
  const roomKickedHandles = new Map<string, Set<string>>();
  const wsMessageRate = new Map<WebSocket, number[]>();
  const wsChatMeta = new Map<
    WebSocket,
    { uid?: string; handle?: string; threads: Set<string> }
  >();

  dispatchDirectMessageWs = (record: ServerDirectMessageRecord) => {
    const senderNorm = record.senderHandle.trim().toLowerCase();
    const recipientNorm = record.recipientHandle.trim().toLowerCase();
    const isGroupThread = record.threadId.startsWith('grp-');
    const eventRaw = JSON.stringify({
      type: 'chat:message',
      roomId: record.threadId,
      payload: record,
      serverTime: record.createdAt,
    });
    for (const [client, meta] of wsChatMeta.entries()) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const authorizedForThread = isGroupThread
        ? meta.threads.has(record.threadId) || Boolean(meta.uid || meta.handle)
        : Boolean(
            (meta.uid && meta.uid === record.senderUid) ||
              (meta.handle && (meta.handle === senderNorm || meta.handle === recipientNorm))
          );
      if (authorizedForThread) {
        client.send(eventRaw);
      }
    }
  };

  function broadcastToRoom(roomId: string, event: unknown) {
    const clients = liveRooms.get(roomId);
    if (!clients) return;
    const raw = JSON.stringify(event);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  }

  function sendToPeer(peerId: string, event: unknown) {
    const target = peerSockets.get(peerId);
    if (target && target.readyState === WebSocket.OPEN) {
      target.send(JSON.stringify(event));
    }
  }

  function checkWsRateLimit(ws: WebSocket): boolean {
    const now = Date.now();
    const recent = (wsMessageRate.get(ws) ?? []).filter((t) => now - t < 10_000);
    if (recent.length >= 16) return false;
    recent.push(now);
    wsMessageRate.set(ws, recent);
    return true;
  }

  wss.on('connection', (ws) => {
    const peerId = `peer_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    peerSockets.set(peerId, ws);
    wsChatMeta.set(ws, { threads: new Set() });

    let joinedRoom = 'global-live';
    if (!liveRooms.has(joinedRoom)) liveRooms.set(joinedRoom, new Set());
    liveRooms.get(joinedRoom)!.add(ws);

    ws.send(
      JSON.stringify({
        type: 'rtc:welcome',
        peerId,
        hostPeerId: roomHostPeer.get(joinedRoom) ?? null,
      })
    );

    broadcastToRoom(joinedRoom, {
      type: 'live:presence',
      roomId: joinedRoom,
      viewerCount: liveRooms.get(joinedRoom)!.size,
    });

    ws.on('message', (rawMsg) => {
      try {
        const msg = JSON.parse(rawMsg.toString()) as {
          type?: string;
          roomId?: string;
          toPeerId?: string;
          payload?: Record<string, unknown>;
        };

        const targetRoom = typeof msg.roomId === 'string' && msg.roomId ? msg.roomId : joinedRoom;

        if (msg.type === 'chat:register' && msg.payload) {
          const meta = wsChatMeta.get(ws) ?? { threads: new Set<string>() };
          if (typeof msg.payload.handle === 'string' && msg.payload.handle.trim()) {
            meta.handle = msg.payload.handle.trim().toLowerCase().slice(0, 60);
          }
          if (Array.isArray(msg.payload.threadIds)) {
            for (const tid of msg.payload.threadIds.slice(0, 100)) {
              if (typeof tid === 'string' && tid.trim()) {
                meta.threads.add(tid.trim().slice(0, 80));
              }
            }
          }
          wsChatMeta.set(ws, meta);
          if (typeof msg.payload.token === 'string' && msg.payload.token.trim()) {
            void adminAuth
              .verifyIdToken(msg.payload.token.trim())
              .then((decoded) => {
                const cur = wsChatMeta.get(ws);
                if (cur) {
                  cur.uid = decoded.uid;
                }
              })
              .catch(() => {
                // Keep thread subscription without uid verification
              });
          }
          return;
        }

        if (msg.type === 'room:join' && typeof msg.roomId === 'string') {
          liveRooms.get(joinedRoom)?.delete(ws);
          joinedRoom = msg.roomId;
          if (!liveRooms.has(joinedRoom)) liveRooms.set(joinedRoom, new Set());
          liveRooms.get(joinedRoom)!.add(ws);

          ws.send(
            JSON.stringify({
              type: 'rtc:welcome',
              peerId,
              hostPeerId: roomHostPeer.get(joinedRoom) ?? null,
            })
          );

          const activeGame = gameRooms.get(joinedRoom);
          if (activeGame) {
            ws.send(
              JSON.stringify({
                type: 'game:state',
                roomId: joinedRoom,
                payload: serializeGameRoom(activeGame),
              })
            );
          }

          const activePoll = pollRooms.get(joinedRoom);
          if (activePoll) {
            ws.send(
              JSON.stringify({
                type: 'poll:state',
                roomId: joinedRoom,
                payload: serializePollRoom(activePoll),
              })
            );
          }

          broadcastToRoom(joinedRoom, {
            type: 'live:presence',
            roomId: joinedRoom,
            viewerCount: liveRooms.get(joinedRoom)!.size,
          });
          return;
        }

        const finalizeGameRoom = (room: InternalGameRoom) => {
          if (!room.active) return;
          room.active = false;
          if (room.endTimer) {
            clearTimeout(room.endTimer);
            room.endTimer = undefined;
          }
          const snapshot = serializeGameRoom(room);
          const top = snapshot.leaderboard[0];
          const historyEntry = addLiveGameHistory({
            id: `gh_${Date.now()}`,
            roomId: room.roomId,
            gameType: room.gameType,
            gameTitle: room.gameTitle,
            hostHandle: room.hostHandle,
            winnerHandle: top?.handle || room.hostHandle,
            winnerScore: top?.score || 0,
            playersCount: snapshot.playersCount,
            totalPoints: snapshot.totalPoints,
            endedAt: new Date().toISOString(),
          });
          broadcastToRoom(room.roomId, {
            type: 'game:end',
            roomId: room.roomId,
            payload: { state: snapshot, historyEntry },
          });
        };

        // Start a synchronized Live Game round
        if (msg.type === 'game:start' && msg.payload) {
          const requestedType = String(msg.payload.gameType || 'tap') as GameType;
          const meta = GAME_META[requestedType] ?? GAME_META.tap;
          const prev = gameRooms.get(targetRoom);
          if (prev?.endTimer) clearTimeout(prev.endTimer);

          const now = Date.now();
          const hostHandle = String(msg.payload.hostHandle || '@dj_kairo_nbo').slice(0, 40);
          const opponentHandle = String(msg.payload.opponentHandle || '@zuri_decks').slice(0, 40);
          const newRoom: InternalGameRoom = {
            roomId: targetRoom,
            roundId: `rnd_${now}`,
            active: true,
            gameType: requestedType in GAME_META ? requestedType : 'tap',
            gameTitle: meta.title,
            hostHandle,
            startedAt: now,
            endsAt: now + meta.durationSec * 1000,
            durationSec: meta.durationSec,
            scores: new Map(),
            tapTimestamps: new Map(),
            secretNumber: Math.floor(Math.random() * 20) + 1,
            triviaIdx: 0,
            triviaAnsweredHandles: new Set(),
            pkTeams: {
              teamAName: hostHandle,
              teamBName: opponentHandle,
              teamAScore: 0,
              teamBScore: 0,
            },
            wheelChallenge: null,
            giftBoostsCount: 0,
          };
          newRoom.endTimer = setTimeout(() => {
            finalizeGameRoom(newRoom);
          }, meta.durationSec * 1000);
          gameRooms.set(targetRoom, newRoom);

          broadcastToRoom(targetRoom, {
            type: 'game:state',
            roomId: targetRoom,
            payload: serializeGameRoom(newRoom),
          });
          return;
        }

        if (msg.type === 'game:end') {
          const room = gameRooms.get(targetRoom);
          if (room) finalizeGameRoom(room);
          return;
        }

        // Player Game Actions with Server Anti-Cheat Validation
        if (msg.type === 'game:action' && msg.payload) {
          const room = gameRooms.get(targetRoom);
          if (!room || !room.active) return;

          const rawHandle = String(msg.payload.handle || '@viewer').trim().slice(0, 40);
          const normHandle = rawHandle.toLowerCase();
          if (
            roomKickedHandles.get(targetRoom)?.has(normHandle) ||
            roomMutedHandles.get(targetRoom)?.has(normHandle)
          ) {
            ws.send(
              JSON.stringify({
                type: 'live:system',
                roomId: targetRoom,
                payload: { message: 'Removed or muted viewers cannot participate in Live Games.' },
              })
            );
            return;
          }

          const ensurePlayer = (team?: 'A' | 'B') => {
            let p = room.scores.get(normHandle);
            if (!p) {
              p = { handle: rawHandle, score: 0, team };
              room.scores.set(normHandle, p);
            } else if (team && !p.team) {
              p.team = team;
            }
            return p;
          };

          const action = String(msg.payload.action || '');

          if (room.gameType === 'tap' && action === 'tap') {
            const now = Date.now();
            const stamps = (room.tapTimestamps.get(normHandle) ?? []).filter(
              (t) => now - t < 1000
            );
            // Server anti-cheat: cap max 20 taps per second
            if (stamps.length >= 20) return;
            stamps.push(now);
            room.tapTimestamps.set(normHandle, stamps);
            const player = ensurePlayer();
            player.score += 1;
            broadcastToRoom(targetRoom, {
              type: 'game:state',
              roomId: targetRoom,
              payload: serializeGameRoom(room),
            });
            return;
          }

          if (room.gameType === 'pk' && action === 'pk_tap') {
            const now = Date.now();
            const stamps = (room.tapTimestamps.get(normHandle) ?? []).filter(
              (t) => now - t < 1000
            );
            if (stamps.length >= 20) return;
            stamps.push(now);
            room.tapTimestamps.set(normHandle, stamps);
            const team: 'A' | 'B' = msg.payload.team === 'B' ? 'B' : 'A';
            const player = ensurePlayer(team);
            player.team = team;
            player.score += 2;
            if (team === 'A') room.pkTeams.teamAScore += 2;
            else room.pkTeams.teamBScore += 2;
            broadcastToRoom(targetRoom, {
              type: 'game:state',
              roomId: targetRoom,
              payload: serializeGameRoom(room),
            });
            return;
          }

          if (room.gameType === 'trivia' && action === 'answer') {
            const q = TRIVIA_BANK[room.triviaIdx];
            if (!q || room.triviaAnsweredHandles.has(normHandle)) return;
            const choice = String(msg.payload.answer || '');
            room.triviaAnsweredHandles.add(normHandle);
            const player = ensurePlayer();
            const correct = choice === q.correct;
            if (correct) {
              player.score += 15;
            }
            ws.send(
              JSON.stringify({
                type: 'game:feedback',
                roomId: targetRoom,
                payload: {
                  gameType: 'trivia',
                  correct,
                  message: correct
                    ? `Correct! "${q.correct}" (+15 pts)`
                    : `Answer was "${q.correct}". Next question coming up!`,
                },
              })
            );
            if (action === 'answer' && room.triviaAnsweredHandles.size >= 1) {
              // Advance question smoothly if host triggers or after first wave
              if (msg.payload.advance !== false && room.triviaIdx < TRIVIA_BANK.length - 1) {
                room.triviaIdx += 1;
                room.triviaAnsweredHandles.clear();
              } else if (room.triviaIdx >= TRIVIA_BANK.length - 1) {
                finalizeGameRoom(room);
                return;
              }
            }
            broadcastToRoom(targetRoom, {
              type: 'game:state',
              roomId: targetRoom,
              payload: serializeGameRoom(room),
            });
            return;
          }

          if (room.gameType === 'guess' && action === 'guess') {
            const val = Number(msg.payload.value);
            if (!Number.isInteger(val) || val < 1 || val > 20) return;
            const player = ensurePlayer();
            if (val === room.secretNumber) {
              player.score += 25;
              const prevSecret = room.secretNumber;
              room.secretNumber = Math.floor(Math.random() * 20) + 1;
              ws.send(
                JSON.stringify({
                  type: 'game:feedback',
                  roomId: targetRoom,
                  payload: {
                    gameType: 'guess',
                    correct: true,
                    message: `Bullseye ${prevSecret}! +25 pts! New secret number generated.`,
                  },
                })
              );
            } else {
              ws.send(
                JSON.stringify({
                  type: 'game:feedback',
                  roomId: targetRoom,
                  payload: {
                    gameType: 'guess',
                    correct: false,
                    message:
                      val < room.secretNumber
                        ? `${val} is too low — try higher!`
                        : `${val} is too high — try lower!`,
                  },
                })
              );
            }
            broadcastToRoom(targetRoom, {
              type: 'game:state',
              roomId: targetRoom,
              payload: serializeGameRoom(room),
            });
            return;
          }

          if (room.gameType === 'rps' && action === 'rps') {
            const move = String(msg.payload.move || '');
            if (move !== 'rock' && move !== 'paper' && move !== 'scissors') return;
            const moves = ['rock', 'paper', 'scissors'] as const;
            const oppMove = moves[Math.floor(Math.random() * 3)];
            const player = ensurePlayer();
            let outcome: 'win' | 'draw' | 'lose' = 'lose';
            if (move === oppMove) {
              outcome = 'draw';
              player.score += 5;
            } else if (
              (move === 'rock' && oppMove === 'scissors') ||
              (move === 'paper' && oppMove === 'rock') ||
              (move === 'scissors' && oppMove === 'paper')
            ) {
              outcome = 'win';
              player.score += 15;
            } else {
              player.score += 2;
            }
            ws.send(
              JSON.stringify({
                type: 'game:feedback',
                roomId: targetRoom,
                payload: {
                  gameType: 'rps',
                  correct: outcome === 'win',
                  playerMove: move,
                  opponentMove: oppMove,
                  outcome,
                  message:
                    outcome === 'win'
                      ? `You played ${move} vs ${oppMove} — WIN! +15 pts`
                      : outcome === 'draw'
                      ? `Both chose ${move} — Draw! +5 pts`
                      : `Opponent played ${oppMove} — +2 participation pts`,
                },
              })
            );
            broadcastToRoom(targetRoom, {
              type: 'game:state',
              roomId: targetRoom,
              payload: serializeGameRoom(room),
            });
            return;
          }

          if (room.gameType === 'wheel' && action === 'spin') {
            const challenge =
              WHEEL_CHALLENGES[Math.floor(Math.random() * WHEEL_CHALLENGES.length)];
            const player = ensurePlayer();
            player.score += challenge.bonusPoints;
            room.wheelChallenge = {
              spunBy: rawHandle,
              label: challenge.label,
              bonusPoints: challenge.bonusPoints,
              spinSeq: (room.wheelChallenge?.spinSeq ?? 0) + 1,
            };
            broadcastToRoom(targetRoom, {
              type: 'game:state',
              roomId: targetRoom,
              payload: serializeGameRoom(room),
            });
            return;
          }
        }

        // Creator Live Polls (Start, Vote, End)
        if (msg.type === 'poll:start' && msg.payload) {
          const question = String(msg.payload.question || '').trim().slice(0, 120);
          const rawOptions = Array.isArray(msg.payload.options)
            ? msg.payload.options.map((o) => String(o).trim().slice(0, 60)).filter(Boolean)
            : [];
          if (!question || rawOptions.length < 2) return;
          const poll: InternalPollRoom = {
            id: `poll_${Date.now()}`,
            roomId: targetRoom,
            question,
            hostHandle: String(msg.payload.hostHandle || '@creator').slice(0, 40),
            active: true,
            options: rawOptions.slice(0, 4).map((text, idx) => ({
              id: `opt_${idx}`,
              text,
              votes: 0,
            })),
            votedHandles: new Set(),
            createdAt: Date.now(),
          };
          pollRooms.set(targetRoom, poll);
          broadcastToRoom(targetRoom, {
            type: 'poll:state',
            roomId: targetRoom,
            payload: serializePollRoom(poll),
          });
          return;
        }

        if (msg.type === 'poll:vote' && msg.payload) {
          const poll = pollRooms.get(targetRoom);
          if (!poll || !poll.active) return;
          const voterHandle = String(msg.payload.handle || peerId).trim().toLowerCase();
          if (poll.votedHandles.has(voterHandle)) return;
          const opt = poll.options.find((o) => o.id === String(msg.payload?.optionId || ''));
          if (!opt) return;
          poll.votedHandles.add(voterHandle);
          opt.votes += 1;
          broadcastToRoom(targetRoom, {
            type: 'poll:state',
            roomId: targetRoom,
            payload: serializePollRoom(poll),
          });
          return;
        }

        if (msg.type === 'poll:end') {
          const poll = pollRooms.get(targetRoom);
          if (!poll) return;
          poll.active = false;
          broadcastToRoom(targetRoom, {
            type: 'poll:state',
            roomId: targetRoom,
            payload: serializePollRoom(poll),
          });
          return;
        }

        // WebRTC Live Video/Audio Signaling Events
        if (msg.type === 'rtc:host-ready') {
          roomHostPeer.set(targetRoom, peerId);
          broadcastToRoom(targetRoom, {
            type: 'rtc:host-ready',
            roomId: targetRoom,
            hostPeerId: peerId,
          });
          return;
        }

        if (msg.type === 'rtc:viewer-join') {
          const hostId = roomHostPeer.get(targetRoom);
          if (hostId && hostId !== peerId) {
            sendToPeer(hostId, {
              type: 'rtc:viewer-join',
              roomId: targetRoom,
              fromPeerId: peerId,
            });
          }
          return;
        }

        if (
          (msg.type === 'rtc:offer' ||
            msg.type === 'rtc:answer' ||
            msg.type === 'rtc:ice-candidate') &&
          typeof msg.toPeerId === 'string'
        ) {
          sendToPeer(msg.toPeerId, {
            type: msg.type,
            roomId: targetRoom,
            fromPeerId: peerId,
            payload: msg.payload ?? {},
          });
          return;
        }

        // Host Moderation (Mute / Unmute / Kick Viewer)
        if (msg.type === 'live:moderate' && msg.payload) {
          const action = String(msg.payload.action || '');
          const targetHandle = String(msg.payload.targetHandle || '').toLowerCase();
          if (!targetHandle) return;
          if (!roomMutedHandles.has(targetRoom)) roomMutedHandles.set(targetRoom, new Set());
          if (!roomKickedHandles.has(targetRoom)) roomKickedHandles.set(targetRoom, new Set());

          if (action === 'mute') {
            roomMutedHandles.get(targetRoom)!.add(targetHandle);
          } else if (action === 'unmute') {
            roomMutedHandles.get(targetRoom)!.delete(targetHandle);
          } else if (action === 'kick') {
            roomKickedHandles.get(targetRoom)!.add(targetHandle);
            roomMutedHandles.get(targetRoom)!.add(targetHandle);
            const activeRoom = gameRooms.get(targetRoom);
            if (activeRoom) {
              activeRoom.scores.delete(targetHandle);
              broadcastToRoom(targetRoom, {
                type: 'game:state',
                roomId: targetRoom,
                payload: serializeGameRoom(activeRoom),
              });
            }
          }

          broadcastToRoom(targetRoom, {
            type: 'live:moderate',
            roomId: targetRoom,
            payload: { action, targetHandle: String(msg.payload.targetHandle || '') },
            serverTime: new Date().toISOString(),
          });
          return;
        }

        if (msg.type === 'live:end') {
          if (roomHostPeer.get(targetRoom) === peerId) {
            roomHostPeer.delete(targetRoom);
          }
          const activeRoom = gameRooms.get(targetRoom);
          if (activeRoom?.active) {
            activeRoom.active = false;
            if (activeRoom.endTimer) clearTimeout(activeRoom.endTimer);
          }
          broadcastToRoom(targetRoom, {
            type: 'live:end',
            roomId: targetRoom,
            payload: msg.payload ?? {},
            serverTime: new Date().toISOString(),
          });
          return;
        }

        // Chat / Live Comments with Rate Limit, Ban Check & Safety Filter
        if (msg.type === 'live:comment' || msg.type === 'chat:message') {
          if (!checkWsRateLimit(ws)) {
            ws.send(
              JSON.stringify({
                type: 'live:system',
                roomId: targetRoom,
                payload: { message: 'Slow down — message rate limit reached.' },
              })
            );
            return;
          }

          const senderHandle = String(msg.payload?.user || msg.payload?.sender || '')
            .trim()
            .toLowerCase();
          if (
            senderHandle &&
            (roomKickedHandles.get(targetRoom)?.has(senderHandle) ||
              roomMutedHandles.get(targetRoom)?.has(senderHandle))
          ) {
            ws.send(
              JSON.stringify({
                type: 'live:system',
                roomId: targetRoom,
                payload: { message: 'You are muted or removed in this live room by the host.' },
              })
            );
            return;
          }

          const text = String(msg.payload?.text || '');
          const safety = checkSafetyFilter(text);
          if (!safety.allowed) {
            addModerationReport({
              id: `auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              reporterUid: 'system_auto_filter',
              reporterHandle: '@vybe_safety_bot',
              targetType: 'comment',
              targetId: senderHandle || targetRoom,
              reason: `Auto-flagged message: "${text.slice(0, 90)}"`,
              status: 'open',
              source: 'auto_filter',
              createdAt: new Date().toISOString(),
            });
            ws.send(
              JSON.stringify({
                type: 'live:system',
                roomId: targetRoom,
                payload: { message: safety.reason || 'Message blocked by safety filter.' },
              })
            );
            return;
          }

          if (msg.type === 'chat:message') {
            const payload = msg.payload ?? {};
            const threadId = targetRoom;
            const senderHandle = String(payload.senderHandle || payload.sender || '@member').trim().slice(0, 60);
            const recipientHandle = String(payload.recipientHandle || '').trim().slice(0, 60);
            const senderNorm = senderHandle.toLowerCase();
            const recipientNorm = recipientHandle.toLowerCase();
            const isGroupThread = threadId.startsWith('grp-');
            const eventRaw = JSON.stringify({
              type: 'chat:message',
              roomId: threadId,
              payload: {
                ...payload,
                threadId,
                senderHandle,
                recipientHandle,
              },
              serverTime: new Date().toISOString(),
            });
            for (const [client, meta] of wsChatMeta.entries()) {
              if (client.readyState !== WebSocket.OPEN) continue;
              const match =
                meta.threads.has(threadId) ||
                (meta.handle && (meta.handle === senderNorm || meta.handle === recipientNorm)) ||
                isGroupThread;
              if (match) {
                client.send(eventRaw);
              }
            }
            return;
          }

          broadcastToRoom(targetRoom, {
            type: msg.type,
            roomId: targetRoom,
            payload: msg.payload ?? {},
            serverTime: new Date().toISOString(),
          });
          return;
        }

        if (
          msg.type === 'live:reaction' ||
          msg.type === 'live:gift' ||
          msg.type === 'live:start' ||
          msg.type === 'system:notification'
        ) {
          if (msg.type === 'live:gift' && msg.payload) {
            const room = gameRooms.get(targetRoom);
            const sender = String(msg.payload.user || '@supporter').trim();
            const costVc = Math.max(0, Number(msg.payload.costVc ?? 0));
            const bonus = Math.max(10, Math.round(costVc / 5));
            if (room && room.active && costVc > 0) {
              const key = sender.toLowerCase();
              const existing = room.scores.get(key) ?? {
                handle: sender,
                score: 0,
                team: 'A' as const,
              };
              existing.score += bonus;
              room.scores.set(key, existing);
              room.giftBoostsCount += 1;
              if (room.gameType === 'pk') {
                if (existing.team === 'B') room.pkTeams.teamBScore += bonus;
                else room.pkTeams.teamAScore += bonus;
              }
              broadcastToRoom(targetRoom, {
                type: 'game:state',
                roomId: targetRoom,
                payload: serializeGameRoom(room),
              });
              broadcastToRoom(targetRoom, {
                type: 'game:gift-boost',
                roomId: targetRoom,
                payload: {
                  sender,
                  emoji: String(msg.payload.emoji || '🎁'),
                  giftName: String(msg.payload.giftName || 'Gift'),
                  bonusPoints: bonus,
                },
              });
            }
          }

          broadcastToRoom(targetRoom, {
            type: msg.type,
            roomId: targetRoom,
            payload: msg.payload ?? {},
            serverTime: new Date().toISOString(),
          });
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      peerSockets.delete(peerId);
      wsMessageRate.delete(ws);
      wsChatMeta.delete(ws);
      for (const [room, hostId] of roomHostPeer.entries()) {
        if (hostId === peerId) {
          roomHostPeer.delete(room);
          broadcastToRoom(room, { type: 'rtc:host-left', roomId: room });
        }
      }
      liveRooms.get(joinedRoom)?.delete(ws);
      broadcastToRoom(joinedRoom, {
        type: 'live:presence',
        roomId: joinedRoom,
        viewerCount: liveRooms.get(joinedRoom)?.size ?? 0,
      });
    });
  });

  // ==================== VYBE PREMIUM (VYBE+) ROUTES ====================
  app.get('/api/premium/config', (_req: Request, res: Response) => {
    const planConfig = getPublicPremiumPlanConfig();
    const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);
    const plans = buildOfficialVybePlusPlans(planConfig, kesPerUsd);
    const annualSavingsKes = Math.max(0, planConfig.monthlyPriceKes * 12 - planConfig.annualPriceKes);
    const playStatus = inspectGooglePlayConfig();
    const paypalConfig = inspectPayPalConfig();
    const paystackInfo = inspectPaystackSecretKey();
    res.json({
      planConfig,
      plans,
      annualSavingsKes,
      kesPerUsd,
      preferredGateway: 'paypal',
      gateways: {
        paypal: { configured: paypalConfig.configured, mode: paypalConfig.mode, preferred: true },
        paystack: { configured: paystackInfo.configured, mode: paystackInfo.mode },
        googlePlay: playStatus,
      },
    });
  });

  app.get(
    '/api/premium/status',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (req.query.markRead === '1') {
        markPremiumNotificationsRead(uid);
      }
      res.json({
        subscription: getUserPremiumState(uid),
        preferredGateway: 'paypal',
        googlePlay: inspectGooglePlayConfig(),
      });
    }
  );

  app.post(
    '/api/premium/notifications/read',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      markPremiumNotificationsRead(uid);
      res.json({ ok: true, subscription: getUserPremiumState(uid) });
    }
  );

  app.post(
    '/api/premium/preferences',
    createRateLimiter(25, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const patch = (req.body || {}) as Partial<PremiumUserPreferences>;
      const result = updatePremiumPreferences(uid, patch);
      if (!result.ok) {
        res.status(403).json({ error: result.error || 'VYBE+ membership required.', subscription: result.state });
        return;
      }
      res.json({ ok: true, subscription: result.state });
    }
  );

  app.post(
    '/api/premium/discover-boost',
    createRateLimiter(20, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const body = (req.body || {}) as {
        clientRequestId?: string;
        sessionId?: string;
        targetFilter?: string;
      };
      const clientRequestId =
        typeof body.clientRequestId === 'string' && body.clientRequestId.trim()
          ? body.clientRequestId.trim()
          : `boost_${uid}_${Date.now()}`;
      const result = consumeDiscoverBoost({
        uid,
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        targetFilter: typeof body.targetFilter === 'string' ? body.targetFilter : undefined,
        clientRequestId,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error, quota: result.quota });
        return;
      }
      res.json({
        ok: true,
        duplicate: Boolean(result.duplicate),
        boostType: result.boostType,
        quota: result.quota,
        subscription: getUserPremiumState(uid),
      });
    }
  );

  app.post(
    '/api/premium/cancel',
    createRateLimiter(10, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const result = cancelUserSubscription({
        uid,
        reason,
        actorUid: uid,
        actorRole: 'user',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Unable to cancel membership.', subscription: result.state });
        return;
      }
      res.json({ ok: true, subscription: result.state });
    }
  );

  app.post(
    '/api/premium/restore',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const result = restoreUserSubscription(uid);
      res.json({
        ok: result.restored,
        restored: result.restored,
        message: result.message,
        subscription: result.state,
      });
    }
  );

  // Google Play Billing verification route (Coming Soon - disabled until credentials configured)
  app.post(
    '/api/payments/google-play/verify',
    createRateLimiter(15, 60_000),
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ verified: false, error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const result = await verifyGooglePlaySubscriptionPurchase({
        uid,
        handle: acct.handle,
        sku: typeof req.body?.sku === 'string' ? req.body.sku : undefined,
        purchaseToken: String(req.body?.purchaseToken || ''),
        orderId: typeof req.body?.orderId === 'string' ? req.body.orderId : undefined,
      });
      res.status(result.httpStatus).json(result.body);
    }
  );

  // Creator Analytics (Authoritative SQLite data gated by VYBE+ entitlement)
  app.get(
    '/api/creator/analytics',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const rawRange = String(req.query.range || 'weekly');
      const range =
        rawRange === 'daily' || rawRange === 'monthly' ? rawRange : 'weekly';
      const analytics = getCreatorRealAnalytics(uid, acct.handle, range);
      res.json({ analytics });
    }
  );

  app.post(
    '/api/profile/visit',
    createRateLimiter(40, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const acct = ensureServerWallet(
        uid,
        req.authUser?.email ? `@${req.authUser.email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`
      );
      const targetHandle = String(req.body?.targetHandle || '').trim();
      const targetUid = String(req.body?.targetUid || targetHandle).trim();
      if (!targetHandle) {
        res.status(400).json({ error: 'targetHandle is required.' });
        return;
      }
      recordProfileVisit({
        viewerUid: uid,
        viewerHandle: acct.handle,
        viewerName:
          typeof req.body?.viewerName === 'string' && req.body.viewerName.trim()
            ? req.body.viewerName.trim()
            : acct.handle,
        targetUid,
        targetHandle,
      });
      res.json({ ok: true });
    }
  );

  app.get('/api/ads/placements', (_req: Request, res: Response) => {
    res.json({ adFree: true, placements: [] });
  });

  // Admin VYBE+ Management Routes
  app.get(
    '/api/admin/premium/overview',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      res.json({
        overview: getAdminPremiumOverview(),
        googlePlay: inspectGooglePlayConfig(),
      });
    }
  );

  app.post(
    '/api/admin/premium/config',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const actorUid = req.authUser?.uid || ADMIN_EMAIL;
      const updated = updatePremiumPlanConfig((req.body || {}) as Record<string, unknown>, actorUid);
      res.json({
        ok: true,
        planConfig: updated,
        overview: getAdminPremiumOverview(),
      });
    }
  );

  app.post(
    '/api/admin/premium/refund',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (!isVerifiedAdmin(req.authUser)) {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      const reference = String(req.body?.reference || '').trim();
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;
      if (!reference) {
        res.status(400).json({ error: 'Subscription transaction reference is required.' });
        return;
      }
      const result = refundSubscriptionTransaction({
        reference,
        actorUid: req.authUser?.uid || ADMIN_EMAIL,
        actorRole: 'admin',
        reason: reason || 'Admin revoked and refunded subscription',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Refund failed.' });
        return;
      }
      res.json({
        ok: true,
        transaction: result.transaction,
        overview: getAdminPremiumOverview(),
      });
    }
  );

  // Guarantee /api/* routes always return JSON (never fall through to Vite SPA or HTML error pages)
  app.all('/api/*', (req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.originalUrl.startsWith('/api/')) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unexpected API request error.';
      res.status(status).json({ success: false, error: message });
      return;
    }
    next(err);
  });

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VYBE CONNECT server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VYBE CONNECT server:', err);
  process.exit(1);
});
