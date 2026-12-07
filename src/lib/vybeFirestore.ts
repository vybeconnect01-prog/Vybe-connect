import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from './firestoreError';
import {
  DEFAULT_ECONOMY_CONFIG,
  roundCurrency4,
} from '../data/giftCatalogue';
import {
  CommunityItem,
  DirectMessageItem,
  EconomyConfig,
  GiftTier,
  LedgerTransaction,
  LegacyWithdrawalStatus,
  MatchCandidate,
  ModerationReport,
  ReceivedGiftRecord,
  SupportTicket,
  UserProfile,
  VybePost,
  WalletState,
  WithdrawalRecord,
  normalizeWithdrawalStatus,
} from '../types/vybe';
import { getInitials } from '../utils/formatters';

function cleanId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8).replace(/[^a-zA-Z0-9]/g, '')}`;
}

export function isSeedPostId(videoId: string): boolean {
  return /^v\d+$/i.test(videoId.trim());
}

function formatTs(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString('en-KE', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

export async function ensureUserDocuments(
  fbUser: FirebaseUser,
  acceptedTermsVersion = '1.0'
): Promise<{
  profilePatch: Partial<UserProfile>;
  wallet: WalletState;
}> {
  const uid = fbUser.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const walletRef = doc(db, 'wallets', uid);

  const displayName = (fbUser.displayName || 'Vybe Creator').slice(0, 60);
  const rawBase =
    (fbUser.email ? fbUser.email.split('@')[0] : displayName)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 24) || 'vybecreator';
  const username = `@${rawBase}`;

  try {
    const [userSnap, privateSnap, walletSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(privateRef),
      getDoc(walletRef),
    ]);

    let profilePatch: Partial<UserProfile> = {
      uid,
      name: displayName,
      handle: username,
    };

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        username,
        displayName,
        bio: 'Creating on VYBE CONNECT · WATCH + MATCH + CHAT + CREATE + EARN',
        avatarInitials: getInitials(displayName),
        interests: ['Music', 'Technology', 'Creativity'],
        followersCount: 0,
        followingCount: 0,
        likesCount: 0,
        verified: false,
        ageVerified: true,
        subscriptionTier: 'free',
        accountStatus: 'active',
        createdAt: serverTimestamp(),
      });
    } else {
      const data = userSnap.data();
      profilePatch = {
        uid,
        name: String(data.displayName || displayName),
        handle: String(data.username || username),
        bio: typeof data.bio === 'string' ? data.bio : '',
        interests: Array.isArray(data.interests) ? data.interests : [],
        followingCount: Number(data.followingCount ?? 0),
        followersCount: String(data.followersCount ?? 0),
        likesCount: String(data.likesCount ?? 0),
        verified: Boolean(data.verified),
        ageVerified: Boolean(data.ageVerified ?? true),
        subscriptionTier:
          (data.subscriptionTier as UserProfile['subscriptionTier']) ?? 'free',
      };
    }

    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: (fbUser.email || '').slice(0, 160),
        country: 'Kenya',
        allowMessagesFrom: 'everyone',
        profileVisibility: 'public',
        acceptedTermsVersion,
        createdAt: serverTimestamp(),
      });
    } else {
      const pData = privateSnap.data();
      profilePatch = {
        ...profilePatch,
        country: String(pData.country || 'Kenya'),
        allowMessagesFrom:
          (pData.allowMessagesFrom as UserProfile['allowMessagesFrom']) ?? 'everyone',
        profileVisibility:
          (pData.profileVisibility as UserProfile['profileVisibility']) ?? 'public',
      };
    }

    let wallet: WalletState = {
      purchasedCoins: 0,
      bonusCoins: 0,
      giftSpendingVc: 0,
      bonusSpendingVc: 0,
      totalEarningsKes: 0,
      pendingEarningsKes: 0,
      availableEarningsKes: 0,
      withdrawnKes: 0,
    };

    if (!walletSnap.exists()) {
      await setDoc(walletRef, {
        uid,
        purchasedCoins: 0,
        bonusCoins: 0,
        giftSpendingVc: 0,
        bonusSpendingVc: 0,
        totalEarningsKes: 0,
        pendingEarningsKes: 0,
        availableEarningsKes: 0,
        withdrawnKes: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      const wData = walletSnap.data();
      wallet = {
        purchasedCoins: Number(wData.purchasedCoins ?? 0),
        bonusCoins: Number(wData.bonusCoins ?? 0),
        giftSpendingVc: Number(wData.giftSpendingVc ?? 0),
        bonusSpendingVc: Number(wData.bonusSpendingVc ?? 0),
        totalEarningsKes: Number(wData.totalEarningsKes ?? Number(wData.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(wData.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(wData.availableEarningsKes ?? 0),
        withdrawnKes: Number(wData.withdrawnKes ?? 0),
      };
    }

    return { profilePatch, wallet };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(
        'Firestore offline during user document hydration; using Firebase Auth profile and backend wallet.'
      );
      return {
        profilePatch: {
          uid,
          name: displayName,
          handle: username,
        },
        wallet: {
          purchasedCoins: 0,
          bonusCoins: 0,
          giftSpendingVc: 0,
          bonusSpendingVc: 0,
          totalEarningsKes: 0,
          pendingEarningsKes: 0,
          availableEarningsKes: 0,
          withdrawnKes: 0,
        },
      };
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updatePublicProfileInFirestore(
  uid: string,
  patch: {
    displayName?: string;
    username?: string;
    bio?: string;
    interests?: string[];
    avatarInitials?: string;
    subscriptionTier?: UserProfile['subscriptionTier'];
  }
) {
  try {
    const userRef = doc(db, 'users', uid);
    const cleanedPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined)
    );
    await updateDoc(userRef, {
      ...cleanedPatch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while updating public profile; kept local/backend profile.');
      return;
    }
    console.warn('Firestore profile update skipped:', error);
  }
}

export async function fetchPublicCreatorProfileFromFirestore(uid: string): Promise<{
  uid: string;
  handle?: string;
  name?: string;
  bio?: string;
  interests?: string[];
  avatarInitials?: string;
  verified?: boolean;
  followersCount?: number;
  followingCount?: number;
  likesCount?: number;
} | null> {
  const cleanUid = uid.trim();
  if (!cleanUid || cleanUid.startsWith('creator-') || cleanUid === 'guest-preview') {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'users', cleanUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: cleanUid,
      handle: typeof data.username === 'string' ? data.username : undefined,
      name: typeof data.displayName === 'string' ? data.displayName : undefined,
      bio: typeof data.bio === 'string' ? data.bio : undefined,
      interests: Array.isArray(data.interests)
        ? data.interests.map((i) => String(i)).filter(Boolean)
        : undefined,
      avatarInitials:
        typeof data.avatarInitials === 'string' ? data.avatarInitials : undefined,
      verified: Boolean(data.verified),
      followersCount:
        typeof data.followersCount === 'number' ? data.followersCount : undefined,
      followingCount:
        typeof data.followingCount === 'number' ? data.followingCount : undefined,
      likesCount: typeof data.likesCount === 'number' ? data.likesCount : undefined,
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return null;
    }
    console.warn('Could not load creator profile from Firestore:', error);
    return null;
  }
}

export async function updatePrivatePreferencesInFirestore(
  uid: string,
  patch: {
    allowMessagesFrom: UserProfile['allowMessagesFrom'];
    profileVisibility: UserProfile['profileVisibility'];
    country?: string;
  }
) {
  try {
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    await updateDoc(privateRef, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while updating privacy preferences; kept local state.');
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function publishVideoToFirestore(uid: string, post: VybePost) {
  const videoId = post.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await setDoc(doc(db, 'videos', videoId), {
      authorUid: uid,
      authorName: post.authorName.slice(0, 60),
      handle: post.handle.slice(0, 40),
      avatarInitials: post.avatarInitials.slice(0, 4),
      verified: Boolean(post.verified),
      caption: post.caption.slice(0, 300),
      sound: post.sound.slice(0, 120),
      category: post.category.slice(0, 40),
      visualTag: post.visualTag.slice(0, 60),
      themeIndex: Math.max(0, Math.min(10, Math.round(post.themeIndex))),
      hashtags: post.hashtags.slice(0, 10),
      ...(post.mediaUrl &&
      (post.mediaUrl.startsWith('https://') || post.mediaUrl.startsWith('/uploads/'))
        ? { mediaUrl: post.mediaUrl.slice(0, 1000) }
        : {}),
      ...(post.posterUrl &&
      !post.posterUrl.startsWith('blob:') &&
      post.posterUrl.length < 195000
        ? { posterUrl: post.posterUrl }
        : {}),
      ...(post.mediaType ? { mediaType: post.mediaType } : {}),
      likesCount: Math.max(0, Math.round(post.likes)),
      commentsCount: Math.max(0, post.comments.length),
      sharesCount: Math.max(0, Math.round(post.shares)),
      savesCount: Math.max(0, Math.round(post.saves)),
      viewsCount: Math.max(0, Math.round(post.views ?? 0)),
      status: 'published',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `videos/${videoId}`);
  }
}

export async function updateVideoMetricsIfRemote(
  videoId: string,
  metrics: {
    likesCount?: number;
    commentsCount?: number;
    sharesCount?: number;
    savesCount?: number;
    viewsCount?: number;
  }
) {
  const clean = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!clean || isSeedPostId(clean)) return;
  try {
    const ref = doc(db, 'videos', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      ...metrics,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `videos/${clean}`);
  }
}

export async function deleteVideoIfRemote(videoId: string) {
  const clean = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!clean || isSeedPostId(clean)) return;
  try {
    const ref = doc(db, 'videos', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await deleteDoc(ref);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `videos/${clean}`);
  }
}

export async function addCommentIfRemoteVideo(
  videoId: string,
  authorUid: string,
  userHandle: string,
  text: string
) {
  const cleanVid = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleanVid || isSeedPostId(cleanVid)) return;
  const commentId = cleanId('cmt');
  try {
    const videoRef = doc(db, 'videos', cleanVid);
    const snap = await getDoc(videoRef);
    if (!snap.exists()) return;
    await setDoc(doc(db, 'videos', cleanVid, 'comments', commentId), {
      videoId: cleanVid,
      authorUid,
      userHandle: userHandle.slice(0, 40),
      text: text.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `videos/${cleanVid}/comments/${commentId}`
    );
  }
}

export async function persistGiftEventAndWallet(params: {
  senderUid: string;
  senderHandle: string;
  recipientHandle: string;
  gift: GiftTier;
  quantity?: number;
  fundingSource?: 'purchased' | 'bonus';
  contextType: 'video' | 'live' | 'profile';
  contextId: string;
  config?: EconomyConfig;
}): Promise<{ ok: boolean; reference: string; wallet?: WalletState; error?: string }> {
  const {
    senderUid,
    senderHandle,
    recipientHandle,
    gift,
    quantity = 1,
    fundingSource = 'purchased',
    contextType,
    contextId,
    config = DEFAULT_ECONOMY_CONFIG,
  } = params;
  const giftEventId = cleanId('gift');
  const txId = cleanId('tx');
  const safeQty = Math.max(1, Math.min(999, Math.round(quantity)));
  const costVc = Math.round(gift.costVc * safeQty);
  const grossKes = fundingSource === 'bonus' ? 0 : roundCurrency4(costVc * config.coinToKesRate);
  const usdValue =
    fundingSource === 'bonus'
      ? 0
      : roundCurrency4(grossKes / Math.max(1, config.kesPerUsd));
  const creatorShareKes =
    fundingSource === 'bonus'
      ? 0
      : roundCurrency4(grossKes * (config.creatorSharePercent / 100));
  const platformShareKes =
    fundingSource === 'bonus' ? 0 : roundCurrency4(grossKes - creatorShareKes);

  try {
    const walletRef = doc(db, 'wallets', senderUid);
    const updatedWallet = await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const current = wSnap.exists()
        ? wSnap.data()
        : {
            purchasedCoins: 0,
            bonusCoins: 0,
            giftSpendingVc: 0,
            bonusSpendingVc: 0,
            totalEarningsKes: 0,
            pendingEarningsKes: 0,
            availableEarningsKes: 0,
            withdrawnKes: 0,
          };

      const currentCoins = Number(current.purchasedCoins ?? 0);
      const currentBonus = Number(current.bonusCoins ?? 0);

      if (fundingSource === 'bonus') {
        if (currentBonus < costVc) {
          throw new Error('INSUFFICIENT_COINS');
        }
      } else if (currentCoins < costVc) {
        throw new Error('INSUFFICIENT_COINS');
      }

      const nextWallet: WalletState = {
        purchasedCoins:
          fundingSource === 'purchased' ? Math.max(0, currentCoins - costVc) : currentCoins,
        bonusCoins:
          fundingSource === 'bonus' ? Math.max(0, currentBonus - costVc) : currentBonus,
        giftSpendingVc:
          fundingSource === 'purchased'
            ? Math.max(0, Number(current.giftSpendingVc ?? 0) + costVc)
            : Number(current.giftSpendingVc ?? 0),
        bonusSpendingVc:
          fundingSource === 'bonus'
            ? Math.max(0, Number(current.bonusSpendingVc ?? 0) + costVc)
            : Number(current.bonusSpendingVc ?? 0),
        totalEarningsKes: Number(current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(current.availableEarningsKes ?? 0),
        withdrawnKes: Number(current.withdrawnKes ?? 0),
      };

      tx.update(walletRef, {
        purchasedCoins: Math.round(nextWallet.purchasedCoins),
        bonusCoins: Math.round(nextWallet.bonusCoins),
        giftSpendingVc: Math.round(nextWallet.giftSpendingVc),
        bonusSpendingVc: Math.round(nextWallet.bonusSpendingVc ?? 0),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'giftEvents', giftEventId), {
        senderUid,
        senderHandle: senderHandle.slice(0, 40),
        recipientHandle: recipientHandle.slice(0, 40),
        giftId: gift.id.slice(0, 60),
        giftName: gift.name.slice(0, 80),
        category: gift.category.slice(0, 60),
        rarity: gift.rarity,
        quantity: safeQty,
        fundingSource,
        costVc,
        grossKes,
        usdValue,
        creatorShareKes,
        platformShareKes,
        contextType,
        contextId: contextId.slice(0, 128),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'transactions', txId), {
        uid: senderUid,
        txType: 'gift_sent',
        amountVc: costVc,
        amountKes: grossKes,
        usdAmount: usdValue,
        creatorEarningsKes: creatorShareKes,
        platformCommissionKes: platformShareKes,
        fundingSource,
        quantity: safeQty,
        recipientHandle: recipientHandle.slice(0, 40),
        reference: giftEventId,
        provider: fundingSource === 'bonus' ? 'vybe_bonus_wallet' : 'vybe_wallet',
        status: 'completed',
        description: `Sent ${safeQty}x ${gift.emoji} ${gift.name} to ${recipientHandle}${fundingSource === 'bonus' ? ' (Bonus VC)' : ''}`.slice(0, 200),
        createdAt: serverTimestamp(),
      });

      return nextWallet;
    });

    return { ok: true, reference: giftEventId, wallet: updatedWallet };
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_COINS') {
      return { ok: false, reference: giftEventId, error: 'Insufficient Vybe Coins balance.' };
    }
    handleFirestoreError(error, OperationType.WRITE, `giftEvents/${giftEventId}`);
    return { ok: false, reference: giftEventId, error: 'Gift transaction failed.' };
  }
}

export async function spendDiscoverCoinsInFirestore(params: {
  uid: string;
  costVc: number;
}): Promise<{ ok: boolean; wallet?: WalletState; error?: string }> {
  const { uid, costVc } = params;
  const safeCost = Math.max(1, Math.round(costVc));
  const walletRef = doc(db, 'wallets', uid);

  try {
    const updatedWallet = await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      if (!wSnap.exists()) {
        throw new Error('INSUFFICIENT_COINS');
      }
      const current = wSnap.data();
      const purchased = Number(current.purchasedCoins ?? 0);
      const bonus = Number(current.bonusCoins ?? 0);
      if (purchased + bonus < safeCost) {
        throw new Error('INSUFFICIENT_COINS');
      }

      const deductPurchased = Math.min(purchased, safeCost);
      const deductBonus = safeCost - deductPurchased;

      const nextWallet: WalletState = {
        purchasedCoins: Math.max(0, Math.round(purchased - deductPurchased)),
        bonusCoins: Math.max(0, Math.round(bonus - deductBonus)),
        giftSpendingVc: Math.round(Number(current.giftSpendingVc ?? 0) + deductPurchased),
        bonusSpendingVc: Math.round(Number(current.bonusSpendingVc ?? 0) + deductBonus),
        totalEarningsKes: Number(
          current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)
        ),
        pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(current.availableEarningsKes ?? 0),
        withdrawnKes: Number(current.withdrawnKes ?? 0),
      };

      tx.update(walletRef, {
        purchasedCoins: nextWallet.purchasedCoins,
        bonusCoins: nextWallet.bonusCoins,
        giftSpendingVc: nextWallet.giftSpendingVc,
        bonusSpendingVc: nextWallet.bonusSpendingVc ?? 0,
        updatedAt: serverTimestamp(),
      });

      return nextWallet;
    });

    return { ok: true, wallet: updatedWallet };
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_COINS') {
      return { ok: false, error: 'Insufficient Vybe Coins to unlock Discover.' };
    }
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
    return { ok: false, error: 'Unable to process Discover coin pass.' };
  }
}

export async function persistVerifiedPaystackPurchase(params: {
  uid: string;
  txType: 'coin_purchase' | 'subscription';
  amountVc: number;
  bonusVc?: number;
  amountKes: number;
  usdAmount?: number;
  reference: string;
  provider?: 'paystack' | 'paypal';
  subscriptionTier?: UserProfile['subscriptionTier'];
}): Promise<{ duplicate: boolean; wallet?: WalletState }> {
  const {
    uid,
    txType,
    amountVc,
    bonusVc = 0,
    amountKes,
    usdAmount = 0,
    reference,
    provider = 'paystack',
    subscriptionTier,
  } = params;
  const providerLabel = provider === 'paypal' ? 'PayPal' : 'Paystack';
  const safeRef = reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const txId = `pay_${safeRef}`;
  const walletRef = doc(db, 'wallets', uid);
  const txRef = doc(db, 'transactions', txId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) {
        return { duplicate: true };
      }

      const wSnap = await tx.get(walletRef);
      const current = wSnap.exists()
        ? wSnap.data()
        : {
            purchasedCoins: 0,
            bonusCoins: 0,
            giftSpendingVc: 0,
            bonusSpendingVc: 0,
            totalEarningsKes: 0,
            pendingEarningsKes: 0,
            availableEarningsKes: 0,
            withdrawnKes: 0,
          };

      const nextWallet: WalletState = {
        purchasedCoins: Math.max(0, Math.round(Number(current.purchasedCoins ?? 0) + amountVc)),
        bonusCoins: Math.max(0, Math.round(Number(current.bonusCoins ?? 0) + bonusVc)),
        giftSpendingVc: Math.max(0, Math.round(Number(current.giftSpendingVc ?? 0))),
        bonusSpendingVc: Math.max(0, Math.round(Number(current.bonusSpendingVc ?? 0))),
        totalEarningsKes: Number(current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(current.availableEarningsKes ?? 0),
        withdrawnKes: Number(current.withdrawnKes ?? 0),
      };

      tx.set(txRef, {
        uid,
        txType,
        amountVc: Math.max(0, Math.round(amountVc)),
        bonusVc: Math.max(0, Math.round(bonusVc)),
        amountKes,
        usdAmount,
        platformCommissionKes: 0,
        reference: reference.slice(0, 120),
        provider,
        status: 'verified',
        description:
          txType === 'coin_purchase'
            ? `${providerLabel} verified ${amountVc.toLocaleString()} VC${bonusVc > 0 ? ` + ${bonusVc.toLocaleString()} Bonus VC` : ''} ($${(usdAmount || amountKes / 130).toFixed(2)} USD)`
            : `${providerLabel} verified ${subscriptionTier ?? 'premium'} subscription`,
        createdAt: serverTimestamp(),
      });

      if (txType !== 'subscription') {
        tx.update(walletRef, {
          purchasedCoins: nextWallet.purchasedCoins,
          bonusCoins: nextWallet.bonusCoins,
          updatedAt: serverTimestamp(),
        });
      }

      return { duplicate: false, wallet: nextWallet };
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}`);
    return { duplicate: false };
  }
}

export async function submitWithdrawalToFirestore(params: {
  uid: string;
  amountKes: number;
  channel: 'bank' | 'paypal' | 'mpesa';
  destination: string;
  reference: string;
  nextWallet: WalletState;
}) {
  const { uid, amountKes, channel, destination, reference } = params;
  const wId = cleanId('wd');
  const txId = cleanId('tx');
  const walletRef = doc(db, 'wallets', uid);

  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const current = wSnap.exists() ? wSnap.data() : null;
      const available = Number(current?.availableEarningsKes ?? 0);
      if (available < amountKes) {
        throw new Error('INSUFFICIENT_EARNINGS');
      }

      tx.update(walletRef, {
        availableEarningsKes: Math.max(0, available - amountKes),
        pendingEarningsKes: Number(current?.pendingEarningsKes ?? 0) + amountKes,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'withdrawals', wId), {
        uid,
        amountKes,
        channel,
        destination: destination.slice(0, 120),
        status: 'pending',
        reference: reference.slice(0, 80),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'transactions', txId), {
        uid,
        txType: 'withdrawal',
        amountVc: 0,
        amountKes,
        platformCommissionKes: 0,
        reference: reference.slice(0, 120),
        provider: channel,
        status: 'pending',
        description: `Creator payout request (${channel.toUpperCase()} · ${destination})`.slice(0, 200),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `withdrawals/${wId}`);
  }
}

export async function createCommunityInFirestore(
  ownerUid: string,
  payload: {
    id: string;
    name: string;
    category: string;
    description: string;
    visibility: 'public' | 'private';
  }
) {
  const cId = payload.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    await setDoc(doc(db, 'communities', cId), {
      ownerUid,
      name: payload.name.slice(0, 80),
      category: payload.category.slice(0, 40),
      description: payload.description.slice(0, 300),
      visibility: payload.visibility,
      membersCount: 1,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while saving community; kept local state.');
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `communities/${cId}`);
  }
}

export async function upsertMatchInFirestore(
  fromUid: string,
  candidate: MatchCandidate,
  nextStatus: 'pending' | 'accepted' | 'declined' | 'blocked'
) {
  const mId = `${fromUid}_${candidate.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  try {
    const ref = doc(db, 'matches', mId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        fromUid,
        targetHandle: candidate.handle.slice(0, 40),
        targetName: candidate.name.slice(0, 60),
        status: nextStatus,
        sharedInterests: candidate.interests.slice(0, 10),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while updating match status.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `matches/${mId}`);
  }
}

export async function sendMessageToFirestore(params: {
  senderUid: string;
  threadId: string;
  senderHandle: string;
  recipientHandle: string;
  text: string;
  messageType: NonNullable<DirectMessageItem['messageType']>;
}) {
  const msgId = cleanId('msg');
  const firestoreMessageType: 'text' | 'voice' | 'image' | 'file' =
    params.messageType === 'video' ? 'file' : params.messageType;
  const safeText = (params.text || `[${params.messageType}]`).trim().slice(0, 1000) || '[message]';
  try {
    await setDoc(doc(db, 'messages', msgId), {
      threadId: params.threadId.slice(0, 128),
      senderUid: params.senderUid,
      senderHandle: params.senderHandle.slice(0, 40),
      recipientHandle: params.recipientHandle.slice(0, 40),
      text: safeText,
      messageType: firestoreMessageType,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while mirroring message; server SQLite persistence active.');
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
  }
}

export async function deleteThreadMessagesIfRemote(
  senderUid: string,
  threadId: string
) {
  try {
    const q = query(
      collection(db, 'messages'),
      where('senderUid', '==', senderUid),
      where('threadId', '==', threadId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `messages/${threadId}`);
  }
}

export async function createReportInFirestore(params: {
  reporterUid: string;
  targetType: ModerationReport['targetType'];
  targetId: string;
  reason: string;
}) {
  const rId = cleanId('rep');
  try {
    await setDoc(doc(db, 'reports', rId), {
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      reason: params.reason.slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${rId}`);
  }
}

export async function createSupportTicketInFirestore(params: {
  uid: string;
  referenceCode: string;
  category: string;
  subject: string;
  message: string;
}) {
  const tId = cleanId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', tId), {
      uid: params.uid,
      referenceCode: params.referenceCode.slice(0, 40),
      category: params.category.slice(0, 60),
      subject: params.subject.slice(0, 140),
      message: params.message.slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${tId}`);
  }
}

export async function adminLogAction(
  adminUid: string,
  adminEmail: string,
  action: string,
  targetId: string
) {
  const lId = cleanId('alog');
  try {
    await setDoc(doc(db, 'adminLogs', lId), {
      adminUid,
      adminEmail: adminEmail.slice(0, 160),
      action: action.slice(0, 120),
      targetId: targetId.slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `adminLogs/${lId}`);
  }
}

export async function loadUserAccountCollections(
  uid: string,
  isAdmin: boolean
): Promise<{
  transactions: LedgerTransaction[];
  withdrawals: WithdrawalRecord[];
  reports: ModerationReport[];
  tickets: SupportTicket[];
  remoteVideos: VybePost[];
  remoteCommunities: CommunityItem[];
  remoteMatches: Record<string, 'pending' | 'accepted' | 'declined' | 'blocked'>;
}> {
  try {
    const txQuery = isAdmin
      ? query(collection(db, 'transactions'))
      : query(collection(db, 'transactions'), where('uid', '==', uid));
    const wdQuery = isAdmin
      ? query(collection(db, 'withdrawals'))
      : query(collection(db, 'withdrawals'), where('uid', '==', uid));
    const repQuery = isAdmin
      ? query(collection(db, 'reports'))
      : query(collection(db, 'reports'), where('reporterUid', '==', uid));
    const tktQuery = isAdmin
      ? query(collection(db, 'supportTickets'))
      : query(collection(db, 'supportTickets'), where('uid', '==', uid));
    const vidQuery = query(
      collection(db, 'videos'),
      where('status', '==', 'published')
    );
    const commQuery = query(collection(db, 'communities'));
    const matchQuery = query(
      collection(db, 'matches'),
      where('fromUid', '==', uid)
    );

    const [txSnap, wdSnap, repSnap, tktSnap, vidSnap, commSnap, matchSnap] = await Promise.all([
      getDocs(txQuery),
      getDocs(wdQuery),
      getDocs(repQuery),
      getDocs(tktQuery),
      getDocs(vidQuery),
      getDocs(commQuery),
      getDocs(matchQuery),
    ]);

    const transactions: LedgerTransaction[] = txSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        txType: data.txType,
        amountVc: Number(data.amountVc ?? 0),
        bonusVc: data.bonusVc !== undefined ? Number(data.bonusVc) : undefined,
        amountKes: Number(data.amountKes ?? 0),
        usdAmount: data.usdAmount !== undefined ? Number(data.usdAmount) : undefined,
        creatorEarningsKes:
          data.creatorEarningsKes !== undefined ? Number(data.creatorEarningsKes) : undefined,
        platformCommissionKes: Number(data.platformCommissionKes ?? 0),
        fundingSource: data.fundingSource,
        quantity: data.quantity !== undefined ? Number(data.quantity) : undefined,
        recipientHandle:
          typeof data.recipientHandle === 'string' ? data.recipientHandle : undefined,
        reference: String(data.reference ?? ''),
        provider: String(data.provider ?? ''),
        status: data.status,
        createdAt: formatTs(data.createdAt),
        description:
          typeof data.description === 'string' && data.description.trim()
            ? data.description
            : `${String(data.txType).replace('_', ' ').toUpperCase()} · ${String(data.reference)}`,
      };
    });

    const withdrawals: WithdrawalRecord[] = wdSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        amountKes: Number(data.amountKes ?? 0),
        feeKes: typeof data.feeKes === 'number' ? data.feeKes : undefined,
        netAmountKes: typeof data.netAmountKes === 'number' ? data.netAmountKes : undefined,
        channel: data.channel,
        destination: String(data.destination ?? ''),
        status: normalizeWithdrawalStatus(String(data.status ?? 'pending')),
        reference: String(data.reference ?? ''),
        createdAt: formatTs(data.createdAt),
      };
    });

    const reports: ModerationReport[] = repSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        targetType: data.targetType,
        targetId: String(data.targetId ?? ''),
        reason: String(data.reason ?? ''),
        status: data.status,
        createdAt: formatTs(data.createdAt),
      };
    });

    const tickets: SupportTicket[] = tktSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        referenceCode: String(data.referenceCode ?? ''),
        category: String(data.category ?? ''),
        subject: String(data.subject ?? ''),
        message: String(data.message ?? ''),
        status: data.status,
        createdAt: formatTs(data.createdAt),
      };
    });

    const remoteVideos: VybePost[] = vidSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: String(data.authorUid ?? ''),
        authorName: String(data.authorName ?? 'Creator'),
        handle: String(data.handle ?? '@creator'),
        avatarInitials: String(data.avatarInitials ?? 'VC'),
        verified: Boolean(data.verified),
        followed: false,
        isMine: data.authorUid === uid,
        caption: String(data.caption ?? ''),
        sound: String(data.sound ?? 'Original Sound'),
        category: String(data.category ?? 'Entertainment'),
        hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
        mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
        posterUrl: typeof data.posterUrl === 'string' ? data.posterUrl : undefined,
        mediaType:
          data.mediaType === 'video'
            ? 'video'
            : typeof data.mediaUrl === 'string'
            ? 'image'
            : undefined,
        visualTag: String(data.visualTag ?? 'Vybe Clip'),
        themeIndex: Number(data.themeIndex ?? 0),
        likes: Number(data.likesCount ?? 0),
        liked: false,
        saved: false,
        saves: Number(data.savesCount ?? 0),
        shares: Number(data.sharesCount ?? 0),
        views: Number(data.viewsCount ?? 0),
        watchTimeScore: 88,
        publishedAt:
          data.createdAt instanceof Timestamp
            ? data.createdAt.toDate().toISOString()
            : undefined,
        status: data.status,
        comments: [],
      };
    });

    const remoteCommunities: CommunityItem[] = commSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        category: String(data.category ?? 'Music'),
        description: String(data.description ?? ''),
        visibility: data.visibility === 'private' ? 'private' : 'public',
        membersCount: Number(data.membersCount ?? 1),
        joined: data.ownerUid === uid,
        announcement: 'Welcome to this community space on VYBE CONNECT.',
        posts: [],
      };
    });

    const remoteMatches: Record<string, 'pending' | 'accepted' | 'declined' | 'blocked'> = {};
    matchSnap.docs.forEach((d) => {
      const data = d.data();
      const targetHandle = String(data.targetHandle ?? '');
      if (targetHandle && data.status) {
        remoteMatches[targetHandle] = data.status;
      }
    });

    return {
      transactions,
      withdrawals,
      reports,
      tickets,
      remoteVideos,
      remoteCommunities,
      remoteMatches,
    };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore offline while loading account collections; continuing with backend data.');
      return {
        transactions: [],
        withdrawals: [],
        reports: [],
        tickets: [],
        remoteVideos: [],
        remoteCommunities: [],
        remoteMatches: {},
      };
    }
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/collections`);
  }
}

export function subscribeToUserWallet(
  uid: string,
  onWallet: (wallet: WalletState) => void
) {
  const walletRef = doc(db, 'wallets', uid);
  return onSnapshot(
    walletRef,
    (snap) => {
      if (!snap.exists()) return;
      const wData = snap.data();
      onWallet({
        purchasedCoins: Number(wData.purchasedCoins ?? 0),
        bonusCoins: Number(wData.bonusCoins ?? 0),
        giftSpendingVc: Number(wData.giftSpendingVc ?? 0),
        bonusSpendingVc: Number(wData.bonusSpendingVc ?? 0),
        totalEarningsKes: Number(wData.totalEarningsKes ?? Number(wData.availableEarningsKes ?? 0)),
        pendingEarningsKes: Number(wData.pendingEarningsKes ?? 0),
        availableEarningsKes: Number(wData.availableEarningsKes ?? 0),
        withdrawnKes: Number(wData.withdrawnKes ?? 0),
      });
    },
    (error) => {
      if (isFirestoreOfflineError(error)) {
        console.warn('Firestore wallet listener offline; backend wallet remains active.');
        return;
      }
      handleFirestoreError(error, OperationType.GET, `wallets/${uid}`);
    }
  );
}

export async function adminResolveReportInFirestore(reportId: string) {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminRemoveVideoInFirestore(videoId: string) {
  const clean = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const ref = doc(db, 'videos', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: 'removed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${clean}`);
  }
}

export async function adminApproveWithdrawalInFirestore(withdrawalId: string) {
  try {
    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function startLiveStreamInFirestore(params: {
  streamId: string;
  hostUid: string;
  hostHandle: string;
  title: string;
}) {
  const clean = params.streamId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeTitle = params.title.trim().length >= 2 ? params.title.trim() : 'Live Creator Stream';
  try {
    await setDoc(doc(db, 'liveStreams', clean), {
      hostUid: params.hostUid,
      hostHandle: params.hostHandle.slice(0, 40),
      title: safeTitle.slice(0, 140),
      status: 'live',
      viewerCount: 1,
      diamondsTotal: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `liveStreams/${clean}`);
  }
}

export async function incrementLiveStreamGiftsIfRemote(
  streamId: string,
  diamondsTotal: number,
  viewerCount?: number
) {
  const clean = streamId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const ref = doc(db, 'liveStreams', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const patch: Record<string, unknown> = {
      diamondsTotal: Math.max(0, Math.round(diamondsTotal)),
      updatedAt: serverTimestamp(),
    };
    if (typeof viewerCount === 'number') {
      patch.viewerCount = Math.max(0, Math.round(viewerCount));
    }
    await updateDoc(ref, patch);
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${clean}`);
  }
}

export async function endLiveStreamInFirestore(
  streamId: string,
  diamondsTotal: number,
  viewerCount: number
) {
  const clean = streamId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const ref = doc(db, 'liveStreams', clean);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: 'ended',
      diamondsTotal: Math.max(0, Math.round(diamondsTotal)),
      viewerCount: Math.max(0, Math.round(viewerCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${clean}`);
  }
}

export async function loadGiftCatalogAndEconomyConfig(): Promise<{
  economyConfig: EconomyConfig | null;
  giftOverrides: GiftTier[];
}> {
  try {
    const [cfgSnap, catSnap] = await Promise.all([
      getDoc(doc(db, 'economyConfig', 'global')),
      getDocs(collection(db, 'giftCatalog')),
    ]);

    let economyConfig: EconomyConfig | null = null;
    if (cfgSnap.exists()) {
      const d = cfgSnap.data();
      economyConfig = {
        kesPerUsd: Number(d.kesPerUsd ?? DEFAULT_ECONOMY_CONFIG.kesPerUsd),
        coinToKesRate: Number(d.coinToKesRate ?? DEFAULT_ECONOMY_CONFIG.coinToKesRate),
        creatorSharePercent: Number(
          d.creatorSharePercent ?? DEFAULT_ECONOMY_CONFIG.creatorSharePercent
        ),
        platformSharePercent: Number(
          d.platformSharePercent ?? DEFAULT_ECONOMY_CONFIG.platformSharePercent
        ),
        minGiftVc: Number(d.minGiftVc ?? DEFAULT_ECONOMY_CONFIG.minGiftVc),
        maxGiftUsd: Number(d.maxGiftUsd ?? DEFAULT_ECONOMY_CONFIG.maxGiftUsd),
        highValueConfirmVc: Number(
          d.highValueConfirmVc ?? DEFAULT_ECONOMY_CONFIG.highValueConfirmVc
        ),
        dailySpendingLimitVc: Number(
          d.dailySpendingLimitVc ?? DEFAULT_ECONOMY_CONFIG.dailySpendingLimitVc
        ),
        monthlySpendingLimitVc: Number(
          d.monthlySpendingLimitVc ?? DEFAULT_ECONOMY_CONFIG.monthlySpendingLimitVc
        ),
        giftsVisible:
          typeof d.giftsVisible === 'boolean'
            ? d.giftsVisible
            : DEFAULT_ECONOMY_CONFIG.giftsVisible,
      };
    }

    const giftOverrides: GiftTier[] = catSnap.docs.map((d) => {
      const g = d.data();
      const costVc = Math.max(1, Number(g.costVc ?? 1));
      return {
        id: String(g.id ?? d.id),
        name: String(g.name ?? 'Gift'),
        category: String(g.category ?? 'Domestic and Farm Animals'),
        emoji: String(g.emoji ?? '🎁'),
        artworkUrl: typeof g.artworkUrl === 'string' ? g.artworkUrl : undefined,
        costVc,
        kesValue: Number(g.kesValue ?? costVc),
        usdValue: Number(g.usdValue ?? roundCurrency4(costVc / 130)),
        creatorEarningsKes: roundCurrency4(costVc * 0.7),
        platformCommissionKes: roundCurrency4(costVc * 0.3),
        rarity: g.rarity ?? 'Starter',
        animationLevel:
          costVc >= 1000000 ? 5 : costVc >= 50000 ? 4 : costVc >= 3000 ? 3 : costVc >= 500 ? 2 : 1,
        animationType: g.animationType ?? 'lightweight',
        animationAsset: String(g.animationAsset ?? 'float-pulse-v1'),
        soundEffect: g.soundEffect ?? 'chime',
        active: Boolean(g.active ?? true),
        description: String(g.description ?? ''),
      };
    });

    return { economyConfig, giftOverrides };
  } catch {
    return { economyConfig: null, giftOverrides: [] };
  }
}

export async function saveEconomyConfigToFirestore(config: EconomyConfig) {
  try {
    await setDoc(doc(db, 'economyConfig', 'global'), {
      ...config,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'economyConfig/global');
  }
}

export async function upsertGiftCatalogItemToFirestore(gift: GiftTier) {
  const clean = gift.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  try {
    await setDoc(doc(db, 'giftCatalog', clean), {
      id: clean,
      name: gift.name.slice(0, 80),
      category: gift.category.slice(0, 60),
      emoji: gift.emoji.slice(0, 16),
      ...(gift.artworkUrl ? { artworkUrl: gift.artworkUrl.slice(0, 200000) } : {}),
      costVc: Math.max(1, Math.round(gift.costVc)),
      kesValue: gift.kesValue,
      usdValue: gift.usdValue,
      rarity: gift.rarity,
      animationType: gift.animationType,
      animationAsset: gift.animationAsset.slice(0, 120),
      soundEffect: gift.soundEffect,
      active: gift.active,
      description: gift.description.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `giftCatalog/${clean}`);
  }
}

export async function reconcileTransactionInFirestore(
  txId: string,
  status: 'refunded' | 'chargeback'
) {
  try {
    await updateDoc(doc(db, 'transactions', txId), {
      status,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${txId}`);
  }
}

export async function adminUpdateWithdrawalStatusInFirestore(
  withdrawalId: string,
  status: LegacyWithdrawalStatus
) {
  try {
    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status: normalizeWithdrawalStatus(status),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function loadReceivedGiftsForUser(
  recipientHandle: string
): Promise<ReceivedGiftRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'giftEvents'), where('recipientHandle', '==', recipientHandle))
    );
    return snap.docs.map((d) => {
      const g = d.data();
      return {
        id: d.id,
        senderHandle: String(g.senderHandle ?? '@viewer'),
        recipientHandle: String(g.recipientHandle ?? recipientHandle),
        giftId: String(g.giftId ?? ''),
        giftName: String(g.giftName ?? 'Gift'),
        emoji: '🎁',
        quantity: Number(g.quantity ?? 1),
        fundingSource: g.fundingSource === 'bonus' ? 'bonus' : 'purchased',
        costVc: Number(g.costVc ?? 0),
        grossKes: Number(g.grossKes ?? 0),
        creatorShareKes: Number(g.creatorShareKes ?? 0),
        platformShareKes: Number(g.platformShareKes ?? 0),
        contextType: g.contextType ?? 'live',
        createdAt: formatTs(g.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function syncAdminDemoCreditsToFirestore(
  uid: string,
  demoGrants: Array<{
    reference: string;
    coinAmount: number;
    bonusCoinAmount: number;
    description: string;
  }>
): Promise<WalletState | undefined> {
  if (!uid || demoGrants.length === 0) return undefined;
  let latestWallet: WalletState | undefined;

  for (const grant of demoGrants) {
    const safeRef = grant.reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const txId = `demo_${safeRef}`;
    const walletRef = doc(db, 'wallets', uid);
    const txRef = doc(db, 'transactions', txId);

    try {
      const existingSnap = await getDocs(
        query(
          collection(db, 'transactions'),
          where('uid', '==', uid),
          where('reference', '==', grant.reference)
        )
      );
      if (!existingSnap.empty) {
        continue;
      }

      const syncedWallet = await runTransaction(db, async (tx) => {
        const wSnap = await tx.get(walletRef);
        if (!wSnap.exists()) return undefined;
        const current = wSnap.data();

        const nextWallet: WalletState = {
          purchasedCoins: Math.max(
            0,
            Math.round(Number(current.purchasedCoins ?? 0) + grant.coinAmount)
          ),
          bonusCoins: Math.max(
            0,
            Math.round(Number(current.bonusCoins ?? 0) + grant.bonusCoinAmount)
          ),
          giftSpendingVc: Math.max(0, Math.round(Number(current.giftSpendingVc ?? 0))),
          bonusSpendingVc: Math.max(0, Math.round(Number(current.bonusSpendingVc ?? 0))),
          totalEarningsKes: Number(
            current.totalEarningsKes ?? Number(current.availableEarningsKes ?? 0)
          ),
          pendingEarningsKes: Number(current.pendingEarningsKes ?? 0),
          availableEarningsKes: Number(current.availableEarningsKes ?? 0),
          withdrawnKes: Number(current.withdrawnKes ?? 0),
        };

        tx.update(walletRef, {
          purchasedCoins: nextWallet.purchasedCoins,
          bonusCoins: nextWallet.bonusCoins,
          updatedAt: serverTimestamp(),
        });

        tx.set(txRef, {
          uid,
          txType: 'bonus_credit',
          amountVc: Math.max(0, Math.round(grant.coinAmount)),
          bonusVc: Math.max(0, Math.round(grant.bonusCoinAmount)),
          amountKes: 0,
          usdAmount: 0,
          reference: grant.reference.slice(0, 120),
          provider: 'admin_demo',
          status: 'completed',
          description: grant.description.slice(0, 200),
          createdAt: serverTimestamp(),
        });

        return nextWallet;
      });

      if (syncedWallet) {
        latestWallet = syncedWallet;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}`);
    }
  }

  return latestWallet;
}

