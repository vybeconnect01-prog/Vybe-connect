import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Coins,
  Crown,
  Gem,
  Globe,
  HeartHandshake,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Package,
  PhoneOff,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  User,
  UserCheck,
  UserPlus,
  Video,
  VideoOff,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  VISUAL_FILTER_CATEGORIES,
  VISUAL_FILTER_PRESETS,
  VisualFilterCategory,
} from '../data/filterPresets';
import { COMMUNITY_CATEGORIES } from '../data/seedData';
import {
  AppSection,
  MatchCandidate,
  UserSubscriptionState,
} from '../types/vybe';
import { SponsoredPlacementCard } from './SponsoredPlacementCard';

export const CALL_RATE_VC_PER_MIN = 5;
export const DISCOVER_SESSION_COST_VC = CALL_RATE_VC_PER_MIN;
export const LOW_BALANCE_WARNING_VC = 10;
export const DISCOVER_FREE_TRIAL_SECONDS = 30;

interface DiscoverVideoLoungeProps {
  candidates: MatchCandidate[];
  unreadCount?: number;
  pendingFriendRequestsCount?: number;
  userInitials: string;
  giftsVisible?: boolean;
  isSignedIn?: boolean;
  termsAccepted?: boolean;
  userUid?: string;
  availableCoins?: number;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onConsumeDiscoverBoost?: (opts: {
    sessionId?: string;
    targetFilter?: string;
  }) => Promise<{
    ok: boolean;
    duplicate?: boolean;
    boostType?: 'free' | 'premium';
    quota?: UserSubscriptionState['boostQuota'];
    error?: string;
  }>;
  onOpenPremium?: () => void;
  onSpendDiscoverCoins?: (
    costVc: number,
    meta?: { callSeconds?: number; sessionId?: string }
  ) => Promise<boolean> | boolean;
  onRequestSignIn?: () => void;
  onOpenSection: (section: AppSection) => void;
  onOpenWallet?: () => void;
  onOpenNotifications?: () => void;
  onSendGiftToCreator: (handle: string) => void;
  onMatchConnect: (candidateId: string) => void;
  standalone?: boolean;
}

type LoungeTab = 'video' | 'history';
type GenderOption = 'All' | 'Women' | 'Men' | 'Non-binary';

const GENDER_OPTIONS: GenderOption[] = ['All', 'Women', 'Men', 'Non-binary'];
const COUNTRY_OPTIONS: string[] = [
  'Global',
  'Kenya',
  'Nigeria',
  'South Africa',
  'Ghana',
  'Uganda',
  'Tanzania',
  'Ethiopia',
  'UK',
  'USA',
  'Canada',
  'France',
  'Germany',
  'Brazil',
  'India',
  'UAE',
];

const LANGUAGE_OPTIONS: string[] = [
  'All',
  'English',
  'Swahili',
  'Zulu',
  'Yoruba',
  'Twi',
  'French',
  'Arabic',
  'Spanish',
  'Portuguese',
];

const VIBE_OPTIONS: string[] = [
  'Any Vibe',
  'Creator Collab',
  'Live Music & Jam',
  'Language Exchange',
  'Networking',
  'Chill Hangout',
];

interface LoungeHistoryEntry {
  id: string;
  candidate: MatchCandidate;
  when: string;
  duration: string;
}

export function DiscoverVideoLounge({
  candidates,
  pendingFriendRequestsCount = 0,
  userInitials,
  giftsVisible = false,
  isSignedIn = false,
  termsAccepted = false,
  userUid,
  availableCoins = 0,
  premiumState = null,
  getAuthToken,
  onConsumeDiscoverBoost,
  onOpenPremium,
  onSpendDiscoverCoins,
  onRequestSignIn,
  onOpenSection,
  onOpenWallet,
  onSendGiftToCreator,
  onMatchConnect,
  standalone = false,
}: DiscoverVideoLoungeProps) {
  const [loungeTab, setLoungeTab] = useState<LoungeTab>('video');

  // Matching Filters
  const [genderFilter, setGenderFilter] = useState<GenderOption>('All');
  const [countryFilter, setCountryFilter] = useState<string>('Global');
  const [languageFilter, setLanguageFilter] = useState<string>('All');
  const [interestFilter, setInterestFilter] = useState<string>('All');
  const [vibeFilter, setVibeFilter] = useState<string>('Any Vibe');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);

  // Visual Effects Filters
  const [effectCategory, setEffectCategory] = useState<VisualFilterCategory>('All');
  const [effectId, setEffectId] = useState<string>(VISUAL_FILTER_PRESETS[0].id);

  const [pickerOpen, setPickerOpen] = useState<
    'gender' | 'country' | 'effects' | 'allFilters' | null
  >(null);

  const [expandedStage, setExpandedStage] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [userPausedCamera, setUserPausedCamera] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState<boolean>(false);

  const [sessionState, setSessionState] = useState<'idle' | 'searching' | 'connected'>('idle');
  const [activeMatch, setActiveMatch] = useState<MatchCandidate | null>(null);
  const [matchCursor, setMatchCursor] = useState<number>(0);
  const [callSeconds, setCallSeconds] = useState<number>(0);
  const [connectedSeconds, setConnectedSeconds] = useState<number>(0);
  const [sessionVcSpent, setSessionVcSpent] = useState<number>(0);
  const [liveMatchesCount, setLiveMatchesCount] = useState<number>(159552);
  const [boostActive, setBoostActive] = useState<boolean>(false);
  const [boostInFlight, setBoostInFlight] = useState<boolean>(false);
  const [boostNotice, setBoostNotice] = useState<string | null>(null);

  const isAdFree = Boolean(premiumState?.entitlements?.adFree);
  const isDiscoverPremium = Boolean(premiumState?.entitlements?.discoverPremium);
  const boostRemaining = premiumState?.boostQuota?.remainingToday ?? (isDiscoverPremium ? 6 : 1);
  const boostLimit = premiumState?.boostQuota?.totalDailyLimit ?? (isDiscoverPremium ? 6 : 1);

  const trialStorageKey = `vybe_discover_trial_v1_${userUid || 'guest'}`;
  const [trialSecondsLeft, setTrialSecondsLeft] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`vybe_discover_trial_v1_${userUid || 'guest'}`);
      if (saved === null) return DISCOVER_FREE_TRIAL_SECONDS;
      const num = Number(saved);
      if (!Number.isFinite(num)) return DISCOVER_FREE_TRIAL_SECONDS;
      return Math.max(0, Math.min(DISCOVER_FREE_TRIAL_SECONDS, Math.floor(num)));
    } catch {
      return DISCOVER_FREE_TRIAL_SECONDS;
    }
  });
  const [sessionPaid, setSessionPaid] = useState<boolean>(false);
  const [discoverEndedNotice, setDiscoverEndedNotice] = useState<string | null>(null);

  const hasCoinsForDiscover =
    Boolean(isSignedIn) && availableCoins >= CALL_RATE_VC_PER_MIN;
  const discoverLockedNoCoins = !hasCoinsForDiscover && !sessionPaid && trialSecondsLeft <= 0;
  const isLowBalanceWarning =
    Boolean(isSignedIn) && sessionPaid && availableCoins < LOW_BALANCE_WARNING_VC;
  const openWallet = onOpenWallet ?? (() => onOpenSection('wallet'));

  const [historyEntries, setHistoryEntries] = useState<LoungeHistoryEntry[]>(() =>
    candidates.slice(0, 3).map((c, idx) => ({
      id: `hist-init-${c.id}`,
      candidate: c,
      when: idx === 0 ? '2h ago' : idx === 1 ? 'Yesterday' : '2d ago',
      duration: idx === 0 ? '04:18' : idx === 1 ? '02:45' : '06:02',
    }))
  );

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const billedMinutesRef = useRef<number>(-1);
  const billingInFlightRef = useRef<boolean>(false);
  const callSessionIdRef = useRef<string>('');

  const activeEffect =
    VISUAL_FILTER_PRESETS.find((e) => e.id === effectId) ?? VISUAL_FILTER_PRESETS[0];

  const visibleEffects = useMemo(
    () =>
      effectCategory === 'All'
        ? VISUAL_FILTER_PRESETS
        : VISUAL_FILTER_PRESETS.filter((f) => f.category === effectCategory),
    [effectCategory]
  );

  const activeFilterCount =
    (genderFilter !== 'All' ? 1 : 0) +
    (countryFilter !== 'Global' ? 1 : 0) +
    (languageFilter !== 'All' ? 1 : 0) +
    (interestFilter !== 'All' ? 1 : 0) +
    (vibeFilter !== 'Any Vibe' ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  const resetAllFilters = () => {
    setGenderFilter('All');
    setCountryFilter('Global');
    setLanguageFilter('All');
    setInterestFilter('All');
    setVibeFilter('Any Vibe');
    setVerifiedOnly(false);
    setEffectId(VISUAL_FILTER_PRESETS[0].id);
    setEffectCategory('All');
  };

  const matchingPool = useMemo(() => {
    const filtered = candidates.filter((c) => {
      if (c.status === 'blocked') return false;
      const genderOk = genderFilter === 'All' || c.gender === genderFilter;
      const countryOk =
        countryFilter === 'Global' ||
        c.country === countryFilter ||
        c.city.toLowerCase().includes(countryFilter.toLowerCase());
      const languageOk =
        languageFilter === 'All' ||
        c.language.toLowerCase().includes(languageFilter.toLowerCase());
      const interestOk =
        interestFilter === 'All' || c.interests.includes(interestFilter);
      const verifiedOk = !verifiedOnly || c.status === 'accepted';
      return genderOk && countryOk && languageOk && interestOk && verifiedOk;
    });
    return filtered.length > 0
      ? filtered
      : candidates.filter((c) => c.status !== 'blocked');
  }, [
    candidates,
    genderFilter,
    countryFilter,
    languageFilter,
    interestFilter,
    verifiedOnly,
  ]);

  const stopCameraStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (cameraActive && localVideoRef.current && mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [cameraActive, sessionState, loungeTab]);

  // Always auto-activate camera without extra prompts when logged in & agreed to Terms & Conditions
  useEffect(() => {
    if (
      !isSignedIn ||
      !termsAccepted ||
      loungeTab !== 'video' ||
      discoverLockedNoCoins ||
      userPausedCamera ||
      cameraActive ||
      mediaStreamRef.current
    ) {
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) return;

    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setCameraError(null);
        setCameraActive(true);
      })
      .catch(() => {
        // Keep studio backdrop smoothly active if hardware camera is unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [
    isSignedIn,
    termsAccepted,
    loungeTab,
    discoverLockedNoCoins,
    userPausedCamera,
    cameraActive,
  ]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(trialStorageKey);
      if (saved === null) {
        setTrialSecondsLeft(DISCOVER_FREE_TRIAL_SECONDS);
      } else {
        const num = Number(saved);
        setTrialSecondsLeft(
          Number.isFinite(num)
            ? Math.max(0, Math.min(DISCOVER_FREE_TRIAL_SECONDS, Math.floor(num)))
            : DISCOVER_FREE_TRIAL_SECONDS
        );
      }
    } catch {
      setTrialSecondsLeft(DISCOVER_FREE_TRIAL_SECONDS);
    }
  }, [trialStorageKey]);

  useEffect(() => {
    if (hasCoinsForDiscover) {
      setDiscoverEndedNotice(null);
    }
  }, [hasCoinsForDiscover]);

  useEffect(() => {
    if (sessionState !== 'connected') {
      setCallSeconds(0);
      if (sessionState === 'idle') {
        setConnectedSeconds(0);
        setSessionVcSpent(0);
        billedMinutesRef.current = -1;
        billingInFlightRef.current = false;
        callSessionIdRef.current = '';
      }
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
      setConnectedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionState]);

  // Connected-only 5 VC/min billing meter: zero charge while idle, searching, failed, or unanswered
  useEffect(() => {
    if (sessionState !== 'connected') return;
    if (!isSignedIn || !onSpendDiscoverCoins) return;
    const isTrialActive = !sessionPaid && !hasCoinsForDiscover && trialSecondsLeft > 0;
    if (isTrialActive) return;

    const currentMinuteIndex = Math.floor(connectedSeconds / 60);
    if (currentMinuteIndex <= billedMinutesRef.current || billingInFlightRef.current) {
      return;
    }

    if (availableCoins < CALL_RATE_VC_PER_MIN) {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
      setSessionState('idle');
      setActiveMatch(null);
      setSessionPaid(false);
      billedMinutesRef.current = -1;
      setDiscoverEndedNotice(
        `Balance under ${CALL_RATE_VC_PER_MIN} VC. Top up Vybe Coins in Wallet to continue video calls.`
      );
      return;
    }

    if (!callSessionIdRef.current) {
      callSessionIdRef.current = `vcall_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
    billingInFlightRef.current = true;
    void Promise.resolve(
      onSpendDiscoverCoins(CALL_RATE_VC_PER_MIN, {
        callSeconds: connectedSeconds,
        sessionId: callSessionIdRef.current,
      })
    )
      .then((ok) => {
        if (!ok) {
          setSessionState('idle');
          setActiveMatch(null);
          setSessionPaid(false);
          billedMinutesRef.current = -1;
          setDiscoverEndedNotice(
            `Call ended: insufficient balance (${CALL_RATE_VC_PER_MIN} VC/min). Top up coins in Wallet.`
          );
          return;
        }
        billedMinutesRef.current = currentMinuteIndex;
        setSessionPaid(true);
        setSessionVcSpent((prev) => prev + CALL_RATE_VC_PER_MIN);
      })
      .finally(() => {
        billingInFlightRef.current = false;
      });
  }, [
    sessionState,
    connectedSeconds,
    isSignedIn,
    availableCoins,
    sessionPaid,
    hasCoinsForDiscover,
    trialSecondsLeft,
    onSpendDiscoverCoins,
  ]);

  // Enforce strict 30-second countdown when discovering without coins, then end Discover
  useEffect(() => {
    if (sessionState === 'idle' || sessionPaid || hasCoinsForDiscover) return;

    const timer = window.setInterval(() => {
      setTrialSecondsLeft((prev) => {
        const next = Math.max(0, prev - 1);
        try {
          localStorage.setItem(trialStorageKey, String(next));
        } catch {
          // ignore storage limits
        }
        if (next <= 0) {
          if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
          stopCameraStream();
          setCameraActive(false);
          setSessionState('idle');
          setActiveMatch(null);
          setCallSeconds(0);
          setConnectedSeconds(0);
          setSessionPaid(false);
          setPickerOpen(null);
          setDiscoverEndedNotice(
            'Your 30-second free Discover time ended. Deposit Vybe Coins in Wallet to continue discovering.'
          );
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [sessionState, sessionPaid, hasCoinsForDiscover, trialStorageKey]);

  const handleToggleCamera = async () => {
    setCameraError(null);
    if (discoverLockedNoCoins) {
      setDiscoverEndedNotice(
        'Coins required to use Discover. Your 30-second free preview has ended.'
      );
      return;
    }
    if (cameraActive) {
      setUserPausedCamera(true);
      stopCameraStream();
      setCameraActive(false);
      return;
    }
    setUserPausedCamera(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera preview is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError('Studio backdrop active — camera device unavailable.');
      setCameraActive(false);
    }
  };

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60)
      .toString()
      .padStart(2, '0');
    const rem = (secs % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  const beginSearchingPool = (nextOffset = 0) => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    setLoungeTab('video');
    setPickerOpen(null);
    setSessionState('searching');
    setCallSeconds(0);

    searchTimerRef.current = window.setTimeout(() => {
      const pool = matchingPool;
      if (pool.length === 0) {
        setSessionState('idle');
        return;
      }
      const idx = (matchCursor + nextOffset) % pool.length;
      const chosen = pool[idx];
      setMatchCursor(idx + 1);
      setActiveMatch(chosen);
      setSessionState('connected');
      setLiveMatchesCount((c) => c + 1);
      setHistoryEntries((prev) => [
        {
          id: `hist-${Date.now()}`,
          candidate: chosen,
          when: 'Just now',
          duration: 'Live',
        },
        ...prev.filter((h) => h.candidate.id !== chosen.id).slice(0, 7),
      ]);
    }, 900);
  };

  const launchMatchSearch = async (nextOffset = 0) => {
    setDiscoverEndedNotice(null);

    // Paid mode: no upfront deduction during searching — 5 VC/min begins only upon connect
    if (hasCoinsForDiscover || sessionPaid) {
      if (availableCoins < CALL_RATE_VC_PER_MIN && !sessionPaid) {
        setDiscoverEndedNotice(
          `Need at least ${CALL_RATE_VC_PER_MIN} VC (${CALL_RATE_VC_PER_MIN} VC/min connected rate). Top up in Wallet.`
        );
        return;
      }
      beginSearchingPool(nextOffset);
      return;
    }

    // Unpaid / no-coins path: only allowed during the 30-second preview
    if (trialSecondsLeft <= 0) {
      stopCameraStream();
      setCameraActive(false);
      setSessionState('idle');
      setActiveMatch(null);
      setSessionPaid(false);
      setDiscoverEndedNotice(
        'Your 30-second free Discover time has ended. Top up coins in Wallet to continue.'
      );
      return;
    }

    setSessionPaid(false);
    beginSearchingPool(nextOffset);
  };

  const handleEndSession = () => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    if (activeMatch && callSeconds > 0) {
      const recorded = formatDuration(callSeconds);
      setHistoryEntries((prev) =>
        prev.map((entry, idx) =>
          idx === 0 && entry.candidate.id === activeMatch.id
            ? { ...entry, duration: recorded }
            : entry
        )
      );
    }
    setSessionState('idle');
    setActiveMatch(null);
    setCallSeconds(0);
    setConnectedSeconds(0);
    setSessionVcSpent(0);
    setSessionPaid(false);
    billedMinutesRef.current = -1;
    callSessionIdRef.current = '';
    setBoostActive(false);
  };

  const handleTriggerDiscoverBoost = async () => {
    if (!isSignedIn) {
      onRequestSignIn?.();
      return;
    }
    if (!onConsumeDiscoverBoost) {
      setBoostNotice('Discover Boost requires an active signed-in session.');
      return;
    }
    if (boostInFlight) return;
    setBoostInFlight(true);
    setBoostNotice(null);
    const res = await onConsumeDiscoverBoost({
      sessionId: callSessionIdRef.current || undefined,
      targetFilter: `${genderFilter}|${countryFilter}|${languageFilter}|${vibeFilter}`,
    });
    setBoostInFlight(false);
    if (res.ok) {
      setBoostActive(true);
      const left = res.quota?.remainingToday ?? Math.max(0, boostRemaining - 1);
      setBoostNotice(
        `${res.boostType === 'premium' ? 'VYBE+ Bonus' : 'Free Daily'} Boost active · ${left} boost${left === 1 ? '' : 's'} left today.`
      );
    } else {
      setBoostNotice(
        res.error || 'Daily Discover Boost limit reached for today.'
      );
    }
  };

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between transition-all ${
        standalone
          ? 'flex-1 h-full min-h-[460px] bg-obsidian'
          : expandedStage
          ? 'rounded-2xl bg-card border border-white/10 mb-5 min-h-[560px]'
          : 'rounded-2xl bg-card border border-white/10 mb-5 min-h-[460px]'
      }`}
      style={
        cameraActive || effectId !== 'natural'
          ? { background: activeEffect.backdrop }
          : undefined
      }
    >
      {/* Optional User Camera Feed ONLY when user explicitly activates camera (with selected visual filter applied) */}
      {cameraActive && loungeTab === 'video' && (
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover opacity-85 scale-x-[-1]"
          style={{ filter: activeEffect.css }}
        />
      )}

      {/* Subtle Ambient Visual Scrim matching VYBE obsidian */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-obsidian/50 via-transparent to-obsidian/85"
      />

      {/* Compact Top Row inside Stage */}
      <div className="relative z-20 flex items-center justify-between px-3 pt-2.5">
        <button
          type="button"
          onClick={() => onOpenSection('profile')}
          aria-label="Open Profile"
          title="My Profile"
          className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 flex items-center justify-center transition cursor-pointer"
        >
          <span className="w-full h-full rounded-full bg-surface flex items-center justify-center font-display font-bold text-[11px] text-white">
            {userInitials || <User className="w-4 h-4" />}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {/* Live Balance & 5 VC/min Connected Rate Indicator */}
          {sessionState !== 'idle' && !sessionPaid && !hasCoinsForDiscover ? (
            <div className="min-h-[36px] px-3 py-1 rounded-xl bg-vybePurple text-white font-mono tabular-nums font-extrabold text-xs inline-flex items-center gap-1.5 shadow-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>00:{String(trialSecondsLeft).padStart(2, '0')} Free</span>
            </div>
          ) : isSignedIn && (hasCoinsForDiscover || sessionPaid) ? (
            <button
              type="button"
              onClick={openWallet}
              className={`min-h-[36px] px-3 py-1 rounded-xl border font-mono tabular-nums font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition ${
                isLowBalanceWarning
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-surface/90 border-vybeCyan/35 text-vybeCyan hover:border-vybeCyan'
              }`}
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>
                {sessionState === 'connected' && sessionPaid
                  ? `${availableCoins.toLocaleString()} VC · -${sessionVcSpent} VC`
                  : `${availableCoins.toLocaleString()} VC · ${CALL_RATE_VC_PER_MIN} VC/min`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openWallet}
              className={`min-h-[36px] px-3 py-1 rounded-xl border font-mono tabular-nums font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition ${
                trialSecondsLeft <= 0
                  ? 'bg-vybeCyan/15 border-vybeCyan/45 text-vybeCyan'
                  : 'bg-surface/90 border-white/15 text-vybeCyan hover:border-vybeCyan/45'
              }`}
            >
              {trialSecondsLeft <= 0 ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>0 VC · Trial Ended</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>0 VC · {trialSecondsLeft}s Free</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenSection('giftstore')}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-surface/90 border border-white/10 hover:border-vybeCyan/50 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            {giftsVisible ? (
              <Gem className="w-3.5 h-3.5 text-vybeCyan" />
            ) : (
              <Coins className="w-3.5 h-3.5 text-vybeCyan" />
            )}
            <span>Gift Store</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSection('friends')}
            aria-label={
              pendingFriendRequestsCount > 0
                ? `Open Friends (${pendingFriendRequestsCount} pending friend requests)`
                : 'Open Friends'
            }
            title="Friends"
            className="relative w-10 h-10 rounded-xl bg-surface/90 hover:border-vybeCyan/50 border border-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
          >
            <UserPlus className="w-4.5 h-4.5" />
            {pendingFriendRequestsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-vybePink text-white text-[10px] font-extrabold flex items-center justify-center leading-none border-2 border-[#10101B] font-mono tabular-nums">
                {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {!isAdFree && loungeTab === 'video' && (
        <div className="relative z-20 px-3 pt-2">
          <SponsoredPlacementCard
            surface="discover"
            adFree={isAdFree}
            getAuthToken={getAuthToken}
            onUpgrade={onOpenPremium}
            onAction={(a) => onOpenSection(a as AppSection)}
          />
        </div>
      )}

      {/* Middle Area: Left Vertical Tool Dock + Center Stage + Right Matches Counter */}
      {loungeTab === 'video' ? (
        <div className="relative z-20 flex-1 flex items-center justify-between px-3 py-2 gap-2.5">
          {/* Compact Floating Vertical Controls Dock */}
          <div className="flex flex-col items-center gap-1 bg-black/45 backdrop-blur-md rounded-xl py-1.5 px-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPickerOpen((p) => (p === 'effects' ? null : 'effects'))
              }
              aria-label="Visual studio effects and camera filters"
              title="All Visual Filters"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                pickerOpen === 'effects' || effectId !== 'natural'
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Wand2 className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => void handleToggleCamera()}
              aria-label={cameraActive ? 'Turn off camera' : 'Turn on camera'}
              title={cameraActive ? 'Camera On (Click to hide)' : 'Camera Off (Studio mode)'}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                cameraActive
                  ? 'bg-vybePurple text-white'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {cameraActive ? (
                <Video className="w-4.5 h-4.5" />
              ) : (
                <VideoOff className="w-4.5 h-4.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setExpandedStage((s) => !s)}
              aria-label={expandedStage ? 'Compact stage size' : 'Expand stage size'}
              title={expandedStage ? 'Compact view' : 'Expanded view'}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                expandedStage
                  ? 'bg-white text-obsidian'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {expandedStage ? (
                <Minimize2 className="w-4.5 h-4.5" />
              ) : (
                <Maximize2 className="w-4.5 h-4.5" />
              )}
            </button>

            {giftsVisible && (
              <>
                <div className="w-5 h-px bg-white/15 my-0.5" />

                <button
                  type="button"
                  onClick={() =>
                    onSendGiftToCreator(
                      activeMatch?.handle || matchingPool[0]?.handle || '@zuri_decks'
                    )
                  }
                  aria-label="Open gift box"
                  title="Gifts & Rewards"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/15 hover:text-amber-300 transition cursor-pointer"
                >
                  <Package className="w-4.5 h-4.5" />
                </button>
              </>
            )}
          </div>

          {/* Center Stage Canvas (Stylized Match Avatar / Radar — Never Displays User Photo) */}
          <div className="flex-1 flex flex-col items-center justify-center text-center px-2 min-w-0">
            {cameraError && (
              <div className="mb-2 px-3 py-1 rounded-xl bg-black/70 border border-white/15 text-[11px] text-amber-300 max-w-xs">
                {cameraError}
              </div>
            )}

            {sessionState === 'searching' && (
              <div className="flex flex-col items-center gap-3 animate-slide-up">
                <div className="w-20 h-20 rounded-full border-2 border-vybeCyan bg-vybeCyan/15 flex items-center justify-center animate-pulse">
                  <Radio className="w-8 h-8 text-vybeCyan" />
                </div>
                <div>
                  <h2 className="font-display font-extrabold text-lg text-white">
                    Finding your next Vybe match...
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {genderFilter} · {countryFilter} · {languageFilter}
                  </p>
                </div>
              </div>
            )}

            {sessionState === 'connected' && activeMatch && (
              <div className="w-full max-w-sm bg-surface/95 backdrop-blur-md border border-white/10 rounded-2xl p-4 text-left animate-slide-up">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                      <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-display font-bold text-xs text-white">
                        {activeMatch.initials}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-white truncate">
                        {activeMatch.name}
                      </div>
                      <div className="text-[11px] text-vybeCyan truncate">
                        {activeMatch.handle} · {activeMatch.city}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] font-mono tabular-nums font-bold text-vybeCyan">
                      {formatDuration(callSeconds)}
                    </div>
                    {sessionPaid && (
                      <div className="text-[10px] font-mono text-zinc-400">
                        {CALL_RATE_VC_PER_MIN} VC/min · {availableCoins.toLocaleString()} left
                      </div>
                    )}
                  </div>
                </div>

                {isLowBalanceWarning && (
                  <div className="mb-2.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-between gap-2 text-[11px] text-amber-200">
                    <span>
                      Low balance ({availableCoins} VC · &lt;2 mins left)
                    </span>
                    <button
                      type="button"
                      onClick={openWallet}
                      className="px-2 py-1 rounded-lg bg-amber-400 text-obsidian font-extrabold text-[10px] cursor-pointer shrink-0"
                    >
                      Top Up
                    </button>
                  </div>
                )}

                <p className="text-xs text-zinc-200 line-clamp-2 leading-relaxed">
                  {activeMatch.bio}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  <button
                    type="button"
                    onClick={() => onMatchConnect(activeMatch.id)}
                    className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      activeMatch.status === 'accepted'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : activeMatch.status === 'pending'
                        ? 'bg-white/10 text-zinc-200'
                        : 'bg-vybePurple text-white'
                    }`}
                  >
                    {activeMatch.status === 'accepted' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Connected</span>
                      </>
                    ) : activeMatch.status === 'pending' ? (
                      <span>Requested</span>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Connect</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMicMuted((m) => !m)}
                    aria-label={micMuted ? 'Unmute mic' : 'Mute mic'}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition ${
                      micMuted
                        ? 'bg-red-500/25 text-red-300 border border-red-400/40'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {micMuted ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEndSession()}
                    aria-label="End video chat"
                    className="w-9 h-9 rounded-xl bg-red-500 hover:bg-red-400 text-white flex items-center justify-center cursor-pointer transition"
                  >
                    <PhoneOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {sessionState === 'idle' && discoverLockedNoCoins && (
              <div className="w-full max-w-sm rounded-3xl bg-black/75 backdrop-blur-xl border border-amber-400/40 p-5 text-center space-y-3 animate-slide-up">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center">
                  <Lock className="w-7 h-7 text-amber-300" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display font-extrabold text-base sm:text-lg text-white">
                    Discover Locked · Coins Required
                  </h2>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {discoverEndedNotice ||
                      `Rate: ${CALL_RATE_VC_PER_MIN} VC/min (charged only while connected). Deposit Vybe Coins in Wallet to keep matching live.`}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    onClick={openWallet}
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl vybe-gradient-bg text-white font-extrabold text-xs cursor-pointer hover:brightness-110 transition"
                  >
                    Deposit Coins in Wallet →
                  </button>
                  {!isSignedIn && onRequestSignIn && (
                    <button
                      type="button"
                      onClick={onRequestSignIn}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer transition"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              </div>
            )}

            {sessionState === 'idle' && !discoverLockedNoCoins && (
              <div className="flex flex-col items-center gap-2.5 max-w-xs">
                <div className="w-16 h-16 rounded-2xl bg-surface border border-white/10 flex items-center justify-center">
                  <HeartHandshake className="w-8 h-8 text-vybeCyan" />
                </div>
                <h2 className="font-display font-extrabold text-lg sm:text-xl text-white text-balance">
                  Live Video Match Lounge
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {activeEffect.name} · {genderFilter} · {countryFilter}
                  {languageFilter !== 'All' ? ` · ${languageFilter}` : ''}
                  {interestFilter !== 'All' ? ` · ${interestFilter}` : ''}
                  {vibeFilter !== 'Any Vibe' ? ` · ${vibeFilter}` : ''}
                </p>
                <div className="px-3 py-1 rounded-xl bg-surface border border-white/10 text-[11px] font-semibold text-zinc-300">
                  {hasCoinsForDiscover
                    ? `Rate: ${CALL_RATE_VC_PER_MIN} VC/min · Charged only while connected`
                    : `No coins: ${trialSecondsLeft}s free preview, then ${CALL_RATE_VC_PER_MIN} VC/min`}
                </div>
              </div>
            )}
          </div>

          {/* Right Live Matches Counter */}
          <div className="shrink-0 text-right select-none">
            <div className="inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-white font-mono tabular-nums">
              <span className="w-2 h-2 rounded-full bg-vybeCyan shrink-0" />
              <span>{liveMatchesCount.toLocaleString()}</span>
            </div>
            <div className="text-xs font-semibold text-zinc-400 leading-tight">
              matches
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-20 flex-1 overflow-y-auto no-scrollbar px-4 py-4">
          <div className="max-w-xl mx-auto space-y-2.5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display font-bold text-sm text-white">
                Recent Match History
              </h2>
              <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {historyEntries.length} sessions
              </span>
            </div>
            {historyEntries.map((item) => (
              <div
                key={item.id}
                className="bg-surface border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                    <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-bold text-xs text-white">
                      {item.candidate.initials}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {item.candidate.name}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {item.candidate.city} · {item.when} · {item.duration}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMatchConnect(item.candidate.id)}
                    className="px-3 py-1.5 min-h-[34px] rounded-xl bg-vybePurple text-white font-bold text-[11px] cursor-pointer"
                  >
                    {item.candidate.status === 'accepted' ? 'Connected' : 'Connect'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Picker Sheet for Gender, Country, All Discovery Filters, or 20 Visual Camera Filters */}
      {pickerOpen && (
        <div className="relative z-30 mx-4 mb-2 rounded-2xl bg-[#1C1C2B]/95 backdrop-blur-xl border border-white/15 p-3.5 max-h-64 overflow-y-auto no-scrollbar animate-slide-up">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              {pickerOpen === 'gender' ? (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Select Preferred Gender</span>
                </>
              ) : pickerOpen === 'country' ? (
                <>
                  <Globe className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Select Country / Region ({COUNTRY_OPTIONS.length})</span>
                </>
              ) : pickerOpen === 'allFilters' ? (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>All Discovery & Match Filters</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5 text-vybeCyan" />
                  <span>Visual & Camera Filters ({VISUAL_FILTER_PRESETS.length})</span>
                </>
              )}
            </span>
            <div className="flex items-center gap-1.5">
              {pickerOpen === 'allFilters' && activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-vybeCyan inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPickerOpen(null)}
                aria-label="Close selector"
                className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {pickerOpen === 'gender' && (
            <div className="flex flex-wrap gap-2">
              {GENDER_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGenderFilter(g);
                    setPickerOpen(null);
                  }}
                  className={`px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-bold cursor-pointer transition ${
                    genderFilter === g
                      ? 'bg-vybePurple text-white'
                      : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}

          {pickerOpen === 'country' && (
            <div className="flex flex-wrap gap-2">
              {COUNTRY_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCountryFilter(c);
                    setPickerOpen(null);
                  }}
                  className={`px-3 py-1.5 min-h-[34px] rounded-xl text-xs font-bold cursor-pointer transition ${
                    countryFilter === c
                      ? 'bg-vybePurple text-white'
                      : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          {pickerOpen === 'effects' && (
            <div className="space-y-3">
              {/* Filter Category Tabs */}
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {VISUAL_FILTER_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEffectCategory(cat)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                      effectCategory === cat
                        ? 'bg-vybePurple text-white'
                        : 'bg-white/8 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Filter Swatch Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {visibleEffects.map((eff) => {
                  const selected = effectId === eff.id;
                  return (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => setEffectId(eff.id)}
                      className={`px-2.5 py-2 min-h-[38px] rounded-xl border text-left flex items-center gap-2 cursor-pointer transition ${
                        selected
                          ? 'bg-vybeCyan/15 border-vybeCyan text-white font-bold'
                          : 'bg-white/5 border-white/10 text-zinc-200 hover:border-white/25'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-4 h-4 rounded-full bg-gradient-to-br ${eff.ring} shrink-0`}
                      />
                      <span className="text-[11px] truncate">{eff.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {pickerOpen === 'allFilters' && (
            <div className="space-y-3.5 text-left">
              {/* Language Filter */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">
                  Language
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguageFilter(lang)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                        languageFilter === lang
                          ? 'bg-vybePurple text-white'
                          : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interest Category Filter */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">
                  Interest Category
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['All', ...COMMUNITY_CATEGORIES].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setInterestFilter(cat)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                        interestFilter === cat
                          ? 'bg-vybePurple text-white'
                          : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Connection Vibe / Intent */}
              <div>
                <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">
                  Connection Vibe
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VIBE_OPTIONS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVibeFilter(v)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                        vibeFilter === v
                          ? 'bg-vybePurple text-white'
                          : 'bg-white/8 text-zinc-200 hover:bg-white/15'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Verified & Safety Toggles */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setVerifiedOnly((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    verifiedOnly
                      ? 'bg-vybeCyan/15 text-vybeCyan border border-vybeCyan/40'
                      : 'bg-white/8 text-zinc-300 hover:bg-white/15'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Connected / Trusted Only</span>
                </button>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                      isDiscoverPremium
                        ? 'bg-[#A020F0]/20 border-[#A020F0]/50 text-[#D8B4FE]'
                        : 'bg-white/5 border-white/10 text-zinc-400'
                    }`}
                  >
                    {isDiscoverPremium
                      ? `VYBE+ ${boostRemaining}/${boostLimit} boosts`
                      : `Free ${boostRemaining}/${boostLimit} boost`}
                  </span>
                  <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {matchingPool.length} available
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Controls Cluster: Gender | Country | All Filters + Start Video Chat CTA + 2 Tabs */}
      <div className="relative z-20 px-3 pb-1.5 space-y-2">
        <div className="max-w-md mx-auto w-full space-y-1.5">
          {/* Dark Surface Gender | Country | All Filters Selector Bar */}
          <div className="flex items-center rounded-xl bg-surface/90 backdrop-blur-md border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setPickerOpen((p) => (p === 'gender' ? null : 'gender'))
              }
              className={`flex-1 min-h-[38px] px-2.5 py-1.5 flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer ${
                pickerOpen === 'gender'
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-200 hover:text-white hover:bg-white/5'
              }`}
            >
              <span aria-hidden="true" className="text-vybeCyan font-extrabold text-sm">
                ⚥
              </span>
              <span className="truncate">
                {genderFilter === 'All' ? 'Gender' : genderFilter}
              </span>
            </button>

            <div className="w-px h-5 bg-white/10 shrink-0" />

            <button
              type="button"
              onClick={() =>
                setPickerOpen((p) => (p === 'country' ? null : 'country'))
              }
              className={`flex-1 min-h-[38px] px-2.5 py-1.5 flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer ${
                pickerOpen === 'country'
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-200 hover:text-white hover:bg-white/5'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-vybeCyan shrink-0" />
              <span className="truncate">
                {countryFilter === 'Global' ? 'Country' : countryFilter}
              </span>
            </button>

            <div className="w-px h-5 bg-white/10 shrink-0" />

            <button
              type="button"
              onClick={() =>
                setPickerOpen((p) => (p === 'allFilters' ? null : 'allFilters'))
              }
              aria-label="Open all discovery filters"
              className={`px-3 min-h-[38px] flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer shrink-0 ${
                pickerOpen === 'allFilters' || activeFilterCount > 0
                  ? 'bg-vybeCyan/15 text-vybeCyan'
                  : 'text-zinc-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-vybePurple text-white text-[10px] font-extrabold flex items-center justify-center font-mono tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Daily Discover Boost Bar (Free 1/day + VYBE+ +5/day = 6/day) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface/90 backdrop-blur-md border border-white/10 px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Zap
                className={`w-3.5 h-3.5 shrink-0 ${
                  boostActive ? 'text-[#C084FC]' : 'text-zinc-300'
                }`}
              />
              <span className="text-[11px] font-bold text-white truncate">
                {boostActive ? 'Priority Boost Active' : 'Discover Boost'}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#D8B4FE] bg-[#A020F0]/15 border border-[#A020F0]/35 px-1.5 py-0.5 rounded-md shrink-0">
                {boostRemaining}/{boostLimit} left
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!isDiscoverPremium && boostRemaining <= 0 && onOpenPremium && (
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#A020F0]/20 border border-[#A020F0]/50 text-[#D8B4FE] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Crown className="w-3 h-3" />
                  <span>+5 Daily</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleTriggerDiscoverBoost()}
                disabled={boostInFlight || boostRemaining <= 0}
                className="min-h-[30px] px-3 py-1 rounded-lg bg-[#A020F0] hover:bg-[#8E1BD8] disabled:opacity-45 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Zap className="w-3 h-3" />
                <span>{boostInFlight ? 'Boosting...' : boostActive ? 'Boost Again' : 'Boost'}</span>
              </button>
            </div>
          </div>

          {boostNotice && (
            <div className="rounded-xl bg-black/80 border border-[#A020F0]/40 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-zinc-200">
              <span>{boostNotice}</span>
              {!isDiscoverPremium && onOpenPremium && (
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="text-[#D8B4FE] font-bold hover:underline shrink-0 cursor-pointer"
                >
                  VYBE+
                </button>
              )}
            </div>
          )}

          {/* Primary VYBE Gradient Start Video Chat / Next Match / Coin Lock CTA */}
          {sessionState === 'connected' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void launchMatchSearch(0)}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.3)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {sessionPaid
                    ? 'Next Video Match'
                    : `Next Match (${trialSecondsLeft}s left)`}
                </span>
              </button>
            </div>
          ) : discoverLockedNoCoins ? (
            <button
              type="button"
              onClick={openWallet}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl vybe-gradient-bg text-white font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.3)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
            >
              <Coins className="w-4 h-4" />
              <span>Deposit Coins to Unlock Calls ({CALL_RATE_VC_PER_MIN} VC/min)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void launchMatchSearch(0)}
              disabled={sessionState === 'searching'}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl vybe-gradient-bg disabled:opacity-75 text-white font-display font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.3)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
            >
              <Video className="w-4 h-4 fill-white" />
              <span>
                {sessionState === 'searching'
                  ? 'Matching (0 VC until connected)...'
                  : hasCoinsForDiscover
                  ? `Start Video Chat (${CALL_RATE_VC_PER_MIN} VC/min connected)`
                  : `Start Free ${trialSecondsLeft}s Discover Preview`}
              </span>
            </button>
          )}
        </div>

        {/* Bottom Sub-Navigation Bar: Video Chat | History */}
        <div className="grid grid-cols-2 border-t border-white/10 pt-1">
          <button
            type="button"
            onClick={() => setLoungeTab('video')}
            className={`min-h-[38px] flex items-center justify-center gap-1.5 text-[11px] font-bold transition cursor-pointer ${
              loungeTab === 'video'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Video Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setLoungeTab('history')}
            className={`min-h-[38px] flex items-center justify-center gap-1.5 text-[11px] font-bold transition cursor-pointer ${
              loungeTab === 'history'
                ? 'text-vybeCyan'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>History</span>
          </button>
        </div>
      </div>
    </div>
  );
}
