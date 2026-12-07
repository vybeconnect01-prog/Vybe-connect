import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flag,
  Heart,
  History,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  Share2,
  ShieldBan,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { VIBE_THEMES } from '../data/seedData';
import {
  AppSection,
  FeedMode,
  GiftTier,
  LiveChatMessage,
  UserSubscriptionState,
  VybePost,
} from '../types/vybe';
import { LiveStreamView } from './LiveStreamView';
import { MotionCanvas } from './MotionCanvas';
import { VybePremiumBadge } from './VybePremiumBadge';

interface HeartBurst {
  id: string;
  x: number;
  y: number;
}

const EMPTY_BURSTS: HeartBurst[] = [];

interface FeedViewProps {
  posts: VybePost[];
  feedMode: FeedMode;
  activePostId: string;
  soundEnabled: boolean;
  unreadCount?: number;
  pendingFriendRequestsCount?: number;
  liveHostHandle: string;
  liveHostInitials: string;
  liveTitle: string;
  liveCategory: string;
  liveAllowGifts: boolean;
  giftsVisible?: boolean;
  giftCatalog?: GiftTier[];
  liveDiamonds: number;
  liveViewerCount: number;
  liveFollowed: boolean;
  coins: number;
  liveMessages: LiveChatMessage[];
  ws?: WebSocket | null;
  userHandle?: string;
  currentUserAvatarUrl?: string;
  dataSaverEnabled?: boolean;
  onTrackWatchSeconds?: (postId: string, seconds: number) => void;
  onCompleteWatch?: (postId: string) => void;
  onNotInterestedPost?: (post: VybePost) => void;
  onHideCreator?: (post: VybePost) => void;
  onBlockAccount?: (post: VybePost) => void;
  onOpenDiscoveryPreferences?: () => void;
  onOpenWatchHistory?: () => void;
  hasMoreForYou?: boolean;
  loadingMoreForYou?: boolean;
  onLoadMoreForYou?: () => void;
  onSwitchFeedMode: (mode: FeedMode) => void;
  onActivePostChange: (postId: string) => void;
  onToggleSound: () => void;
  onToggleLike: (postId: string) => void;
  onDoubleTapLike: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onToggleFollow: (postId: string) => void;
  onOpenCreatorProfile?: (post: VybePost) => void;
  onOpenComments: (postId: string) => void;
  onOpenGiftTray: (recipientHandle: string, isLive: boolean) => void;
  onSendQuickGift: (recipientHandle: string, giftId: string, isLive: boolean) => void;
  onOpenTopUp: () => void;
  onSharePost: (postId: string) => void;
  onToggleRepost?: (postId: string) => void;
  onReportTarget: (targetType: 'video' | 'stream', targetId: string) => void;
  onHashtagClick: (tag: string) => void;
  onOpenDiscover: () => void;
  onOpenFriends?: () => void;
  onOpenNotifications?: () => void;
  onOpenHub: () => void;
  onToggleLiveFollow: () => void;
  onSendLiveChat: (text: string) => void;
  onUploadPhoneMusic?: (file: File) => void;
  onOpenMusicDiscover?: (soundName?: string) => void;
  onRegisterView?: (postId: string) => void;
  onPromoteVideo?: (postId: string) => void;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
  onNavigateSection?: (section: AppSection) => void;
}

interface ManagedFeedVideoProps {
  postId: string;
  src: string;
  posterUrl?: string;
  isActive: boolean;
  isPaused: boolean;
  soundEnabled: boolean;
  videoVolume?: number;
  dataSaverEnabled?: boolean;
  onTrackWatchSeconds?: (postId: string, seconds: number) => void;
  onCompleteWatch?: (postId: string) => void;
  onMediaError: (postId: string) => void;
}

const ManagedFeedVideo = React.memo(function ManagedFeedVideo({
  postId,
  src,
  posterUrl,
  isActive,
  isPaused,
  soundEnabled,
  videoVolume = 1,
  dataSaverEnabled = false,
  onTrackWatchSeconds,
  onCompleteWatch,
  onMediaError,
}: ManagedFeedVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watchRef = useRef<{ lastTime: number; pendingSec: number; totalSec: number; completed: boolean }>({
    lastTime: 0,
    pendingSec: 0,
    totalSec: 0,
    completed: false,
  });

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(videoVolume) ? videoVolume : 1));
    el.volume = soundEnabled && isActive ? clampedVol : 0;
  }, [soundEnabled, isActive, videoVolume]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isActive && !isPaused) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay may require user interaction when sound is unmuted
        });
      }
    } else {
      if (!el.paused) {
        el.pause();
      }
    }
  }, [isActive, isPaused]);

  // Release hardware video decoder buffers immediately when this slide leaves the active window
  useEffect(() => {
    const el = videoRef.current;
    return () => {
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={posterUrl}
      preload={dataSaverEnabled ? (isActive ? 'metadata' : 'none') : isActive ? 'auto' : 'metadata'}
      loop
      playsInline
      muted={!soundEnabled || !isActive || (videoVolume ?? 1) === 0}
      onTimeUpdate={(e) => {
        if (isPaused || !isActive) return;
        const cur = e.currentTarget.currentTime;
        const dur = e.currentTarget.duration;
        const rec = watchRef.current;
        const delta = cur - rec.lastTime;
        if (delta > 0 && delta < 3) {
          rec.pendingSec += delta;
          rec.totalSec += delta;
        }
        rec.lastTime = cur;
        if (onTrackWatchSeconds && rec.pendingSec >= 5) {
          const flush = Math.floor(rec.pendingSec);
          rec.pendingSec -= flush;
          onTrackWatchSeconds(postId, flush);
        }
        if (
          !rec.completed &&
          onCompleteWatch &&
          ((Number.isFinite(dur) && dur > 0 && cur / dur >= 0.8) || rec.totalSec >= 12)
        ) {
          rec.completed = true;
          onCompleteWatch(postId);
        }
      }}
      onError={() => onMediaError(postId)}
      className="absolute inset-0 w-full h-full object-cover"
    />
  );
});

interface FeedPostSlideProps {
  post: VybePost;
  idx: number;
  distanceFromActive: number;
  isPaused: boolean;
  soundEnabled: boolean;
  bursts: HeartBurst[];
  imageFailed: boolean;
  avatarFailed: boolean;
  currentUserAvatarUrl?: string;
  dataSaverEnabled?: boolean;
  onSingleClick: (e: React.MouseEvent<HTMLElement>, postId: string) => void;
  onDoubleClick: (e: React.MouseEvent<HTMLElement>, postId: string) => void;
  onMediaError: (postId: string) => void;
  onAvatarError: (postId: string) => void;
  onTrackWatchSeconds?: (postId: string, seconds: number) => void;
  onCompleteWatch?: (postId: string) => void;
  onToggleFollow: (postId: string) => void;
  onOpenCreatorProfile?: (post: VybePost) => void;
  onToggleLike: (postId: string) => void;
  onOpenComments: (postId: string) => void;
  onSharePost: (postId: string) => void;
  onToggleRepost?: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onOpenMusic: (soundName?: string) => void;
  onReportVideo: (postId: string) => void;
  onNotInterestedPost?: (post: VybePost) => void;
  onHideCreator?: (post: VybePost) => void;
  onBlockAccount?: (post: VybePost) => void;
  onOpenDiscoveryPreferences?: () => void;
  onOpenWatchHistory?: () => void;
  onHashtagClick: (tag: string) => void;
  onPromoteVideo?: (postId: string) => void;
  showOwnPremiumBadge?: boolean;
}

const FeedPostSlide = React.memo(function FeedPostSlide({
  post,
  idx,
  distanceFromActive,
  isPaused,
  soundEnabled,
  bursts,
  imageFailed,
  avatarFailed,
  currentUserAvatarUrl,
  dataSaverEnabled = false,
  onSingleClick,
  onDoubleClick,
  onMediaError,
  onAvatarError,
  onTrackWatchSeconds,
  onCompleteWatch,
  onToggleFollow,
  onOpenCreatorProfile,
  onToggleLike,
  onOpenComments,
  onSharePost,
  onToggleRepost,
  onToggleSave,
  onOpenMusic,
  onReportVideo,
  onNotInterestedPost,
  onHideCreator,
  onBlockAccount,
  onOpenDiscoveryPreferences,
  onOpenWatchHistory,
  onHashtagClick,
  onPromoteVideo,
  showOwnPremiumBadge = false,
}: FeedPostSlideProps) {
  const [controlsOpen, setControlsOpen] = useState(false);
  const isActive = distanceFromActive === 0;
  const inMediaWindow = distanceFromActive <= 1;
  const showPhoto = Boolean(post.mediaUrl) && !imageFailed;
  const resolvedCreatorAvatarUrl =
    post.authorAvatarUrl || (post.isMine ? currentUserAvatarUrl : undefined);
  const showCreatorAvatar = Boolean(resolvedCreatorAvatarUrl) && !avatarFailed;
  const theme = VIBE_THEMES[post.themeIndex % VIBE_THEMES.length];

  return (
    <article
      data-post-id={post.id}
      onClick={(e) => onSingleClick(e, post.id)}
      onDoubleClick={(e) => onDoubleClick(e, post.id)}
      className="feed-snap-item flex flex-col justify-end overflow-hidden select-none cursor-pointer bg-obsidian"
    >
      {/* Visual Backdrop: Windowed Video, Async-Decoded Image, or Windowed MotionCanvas */}
      {showPhoto ? (
        post.mediaType === 'video' ? (
          inMediaWindow && post.mediaUrl ? (
            <ManagedFeedVideo
              postId={post.id}
              src={post.mediaUrl}
              posterUrl={post.posterUrl}
              isActive={isActive}
              isPaused={isPaused}
              soundEnabled={soundEnabled}
              videoVolume={post.videoVolume}
              dataSaverEnabled={dataSaverEnabled}
              onTrackWatchSeconds={onTrackWatchSeconds}
              onCompleteWatch={onCompleteWatch}
              onMediaError={onMediaError}
            />
          ) : post.posterUrl ? (
            <img
              src={post.posterUrl}
              alt={`${post.authorName} — ${post.visualTag}`}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 w-full h-full"
              style={{
                background: `linear-gradient(160deg, #10101B 0%, ${theme.accent}33 50%, #10101B 100%)`,
              }}
            />
          )
        ) : (
          <img
            src={post.mediaUrl}
            alt={`${post.authorName} — ${post.visualTag}`}
            referrerPolicy="no-referrer"
            loading={distanceFromActive <= 2 ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isActive ? 'high' : 'low'}
            onError={() => onMediaError(post.id)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )
      ) : inMediaWindow ? (
        <MotionCanvas
          mode="feed"
          themeIndex={post.themeIndex}
          seedOffset={idx}
          paused={isPaused}
          active={isActive}
          className="absolute inset-0 w-full h-full"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 w-full h-full"
          style={{
            background: `linear-gradient(160deg, #10101B 0%, ${theme.accent}2E 50%, #10101B 100%)`,
          }}
        />
      )}

      {/* Top & Bottom Contrast Scrim */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/80 via-transparent to-black/20"
      />

      {/* Promoted Creator Boost Badge */}
      {post.isPromoted && (
        <div className="absolute top-2.5 left-3 z-20 px-2 py-0.5 rounded bg-black/60 text-[10px] font-semibold text-vybeCyan inline-flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5 text-vybeCyan" />
          <span>Promoted</span>
        </div>
      )}

      {/* Double-tap heart bursts */}
      {bursts.map((b) => (
        <div
          key={b.id}
          className="heart-burst absolute z-40 text-6xl drop-shadow-[0_0_20px_rgba(255,42,133,0.9)]"
          style={{ left: `${b.x}px`, top: `${b.y}px` }}
        >
          💖
        </div>
      ))}

      {/* Subtle Paused Play Indicator (no dark overlay or dimming) */}
      {isPaused && (
        <div
          aria-hidden="true"
          data-testid="feed-paused-indicator"
          className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none select-none"
        >
          <Play className="w-10 h-10 text-white/85 fill-white/75 ml-0.5 transition-opacity duration-150" />
        </div>
      )}

      {/* Compact Right Vertical Action Rail */}
      <div className="absolute right-2 bottom-3 z-20 flex flex-col items-center gap-1.5">
        {/* Creator Avatar + Follow Badge */}
        <div className="relative mb-1">
          <button
            type="button"
            data-creator-trigger="true"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCreatorProfile?.(post);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            aria-label={`Open ${post.handle} profile`}
            title={`View ${post.handle} profile`}
            className="w-10 h-10 rounded-full vybe-gradient-bg p-0.5 shadow-lg block cursor-pointer transition hover:scale-105 active:scale-95"
          >
            <div className="w-full h-full rounded-full bg-zinc-900 overflow-hidden flex items-center justify-center font-display font-extrabold text-[11px] text-white">
              {showCreatorAvatar ? (
                <img
                  src={resolvedCreatorAvatarUrl}
                  alt={post.authorName || post.handle}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  onError={() => onAvatarError(post.id)}
                  className="w-full h-full object-cover"
                />
              ) : (
                post.avatarInitials
              )}
            </div>
          </button>
          {!post.isMine && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFollow(post.id);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label={
                post.followed ? `Unfollow ${post.handle}` : `Follow ${post.handle}`
              }
              className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-4.5 h-4.5 rounded-full flex items-center justify-center shadow-md transition active:scale-90 cursor-pointer ${
                post.followed ? 'bg-white text-obsidian' : 'bg-vybePurple text-white'
              }`}
            >
              {post.followed ? (
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              ) : (
                <Plus className="w-2.5 h-2.5 stroke-[3]" />
              )}
            </button>
          )}
        </div>

        {/* Like */}
        <button
          type="button"
          onClick={() => onToggleLike(post.id)}
          aria-label={post.liked ? 'Unlike Vybe' : 'Like Vybe'}
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div
            className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-75 ${
              post.liked ? 'text-vybePink' : 'text-white group-hover:text-vybePink'
            }`}
          >
            <Heart className={`w-5 h-5 drop-shadow ${post.liked ? 'fill-vybePink' : ''}`} />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
            {post.likes.toLocaleString()}
          </span>
        </button>

        {/* Comment */}
        <button
          type="button"
          onClick={() => onOpenComments(post.id)}
          aria-label="Open comments"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center text-white group-hover:text-vybeCyan active:scale-90 transition">
            <MessageCircle className="w-5 h-5 drop-shadow" />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
            {post.comments.length}
          </span>
        </button>

        {/* Share */}
        <button
          type="button"
          onClick={() => onSharePost(post.id)}
          aria-label="Share Vybe"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center text-white group-hover:text-vybeCyan active:scale-90 transition">
            <Share2 className="w-4.5 h-4.5 drop-shadow" />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
            {post.shares.toLocaleString()}
          </span>
        </button>

        {/* Repost */}
        {onToggleRepost && (
          <button
            type="button"
            onClick={() => onToggleRepost(post.id)}
            aria-label={post.reposted ? 'Undo Repost' : 'Repost Vybe'}
            className="flex flex-col items-center gap-0.5 cursor-pointer group"
          >
            <div
              className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-90 ${
                post.reposted ? 'text-emerald-400' : 'text-white group-hover:text-emerald-400'
              }`}
            >
              <Repeat2 className="w-4.5 h-4.5 drop-shadow" />
            </div>
            <span className="text-[10px] font-bold text-white drop-shadow font-mono tabular-nums">
              {(post.reposts ?? 0).toLocaleString()}
            </span>
          </button>
        )}

        {/* Save */}
        <button
          type="button"
          onClick={() => onToggleSave(post.id)}
          aria-label={post.saved ? 'Unsave Vybe' : 'Save Vybe'}
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div
            className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-90 ${
              post.saved ? 'text-vybeCyan' : 'text-white'
            }`}
          >
            <Bookmark
              className={`w-4.5 h-4.5 drop-shadow ${post.saved ? 'fill-vybeCyan' : ''}`}
            />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow">
            {post.saved ? 'Saved' : 'Save'}
          </span>
        </button>

        {/* Open Discover Trending Sounds & Audio Library */}
        <button
          type="button"
          onClick={() => onOpenMusic(post.sound)}
          aria-label="Open Trending Sounds & Music Discover"
          title="Explore Trending Sounds & Music"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div
            className={`w-9 h-9 rounded-full bg-black/45 flex items-center justify-center transition active:scale-90 ${
              soundEnabled ? 'text-vybeCyan' : 'text-white hover:text-vybeCyan'
            }`}
          >
            <Music2 className="w-4.5 h-4.5 drop-shadow" />
          </div>
          <span className="text-[10px] font-bold text-white drop-shadow">Music</span>
        </button>

        {/* Feed Content & Discovery Controls */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setControlsOpen((v) => !v);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          aria-label={`More options for ${post.handle}`}
          title="Not interested, hide creator, block, or preferences"
          className="flex flex-col items-center gap-0.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center text-white hover:text-vybeCyan active:scale-90 transition">
            <MoreHorizontal className="w-4.5 h-4.5 drop-shadow" />
          </div>
        </button>
      </div>

      {/* Contextual Feed Controls Sheet */}
      {controlsOpen && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setControlsOpen(false);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-30 bg-black/55 flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#141422] border border-white/15 shadow-2xl overflow-hidden divide-y divide-white/8"
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-xs font-extrabold text-white truncate">
                Controls · {post.handle}
              </span>
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                aria-label="Close options"
                className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {!post.isMine && onNotInterestedPost && (
              <button
                type="button"
                onClick={() => {
                  setControlsOpen(false);
                  onNotInterestedPost(post);
                }}
                className="w-full px-3.5 py-2.5 min-h-[42px] flex items-center gap-2.5 text-xs font-semibold text-white hover:bg-white/6 text-left cursor-pointer"
              >
                <EyeOff className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Not Interested</span>
              </button>
            )}
            {!post.isMine && onHideCreator && (
              <button
                type="button"
                onClick={() => {
                  setControlsOpen(false);
                  onHideCreator(post);
                }}
                className="w-full px-3.5 py-2.5 min-h-[42px] flex items-center gap-2.5 text-xs font-semibold text-white hover:bg-white/6 text-left cursor-pointer"
              >
                <UserX className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>Hide Creator ({post.handle})</span>
              </button>
            )}
            {!post.isMine && onBlockAccount && (
              <button
                type="button"
                onClick={() => {
                  setControlsOpen(false);
                  onBlockAccount(post);
                }}
                className="w-full px-3.5 py-2.5 min-h-[42px] flex items-center gap-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 text-left cursor-pointer"
              >
                <ShieldBan className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Block Account</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setControlsOpen(false);
                onReportVideo(post.id);
              }}
              className="w-full px-3.5 py-2.5 min-h-[42px] flex items-center gap-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/6 text-left cursor-pointer"
            >
              <Flag className="w-4 h-4 text-vybePink shrink-0" />
              <span>Report Content</span>
            </button>
            {onOpenWatchHistory && (
              <button
                type="button"
                onClick={() => {
                  setControlsOpen(false);
                  onOpenWatchHistory();
                }}
                className="w-full px-3.5 py-2.5 min-h-[42px] flex items-center gap-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/6 text-left cursor-pointer"
              >
                <History className="w-4 h-4 text-vybeCyan shrink-0" />
                <span>Watch History</span>
              </button>
            )}
            {onOpenDiscoveryPreferences && (
              <button
                type="button"
                onClick={() => {
                  setControlsOpen(false);
                  onOpenDiscoveryPreferences();
                }}
                className="w-full px-3.5 py-2.5 min-h-[42px] flex items-center gap-2.5 text-xs font-semibold text-vybeCyan hover:bg-white/6 text-left cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-vybeCyan shrink-0" />
                <span>Manage Discovery Preferences</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unobtrusive Bottom-Left Creator Metadata, Caption & Sound */}
      <div className="relative z-10 pl-3 pr-14 pb-3 pt-6">
        <div className="flex items-center gap-1.5 mb-0.5">
          <button
            type="button"
            data-creator-trigger="true"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCreatorProfile?.(post);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            aria-label={`Open ${post.handle} profile`}
            className="font-display font-extrabold text-sm text-white hover:text-vybeCyan transition drop-shadow cursor-pointer text-left"
          >
            {post.handle}
          </button>
          {post.verified && (
            <ShieldCheck
              className="w-3.5 h-3.5 text-vybeCyan shrink-0"
              aria-label="Verified creator"
            />
          )}
          {post.isMine && showOwnPremiumBadge && (
            <VybePremiumBadge active showBadge size="xs" />
          )}
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-300/90 tabular-nums drop-shadow">
            <Eye className="w-3 h-3 text-vybeCyan" />
            {(post.views ?? 0).toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => onReportVideo(post.id)}
            aria-label={`Report ${post.handle} video`}
            title="Report content"
            className="p-0.5 text-zinc-400/80 hover:text-vybePink transition cursor-pointer"
          >
            <Flag className="w-3 h-3" />
          </button>
        </div>

        <p className="text-[11px] text-zinc-100 leading-snug mb-1.5 line-clamp-2 max-w-[310px] drop-shadow">
          {post.caption}
        </p>

        {/* Lightweight Sound & Hashtag Links */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 max-w-[310px]">
          <button
            type="button"
            onClick={() => onOpenMusic(post.sound)}
            title="Explore Trending Sounds & Music"
            className="flex items-center gap-1 bg-black/45 px-2 py-0.5 rounded-full text-[10px] font-medium text-white hover:text-vybeCyan transition cursor-pointer max-w-[175px]"
          >
            <Music2 className="w-3 h-3 text-vybeCyan shrink-0" />
            <span className="truncate">{post.sound}</span>
          </button>

          {post.hashtags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onHashtagClick(tag)}
              className="text-[11px] font-semibold text-zinc-200 hover:text-vybeCyan transition cursor-pointer drop-shadow"
            >
              {tag}
            </button>
          ))}
          {post.isMine && onPromoteVideo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPromoteVideo(post.id);
              }}
              className="px-2 py-0.5 rounded-full bg-vybeCyan/20 text-[10px] font-bold text-vybeCyan hover:bg-vybeCyan/30 transition cursor-pointer inline-flex items-center gap-1"
            >
              <Sparkles className="w-2.5 h-2.5" />
              <span>Promote</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

export function FeedView({
  posts,
  feedMode,
  activePostId,
  soundEnabled,
  pendingFriendRequestsCount = 0,
  liveHostHandle,
  liveHostInitials,
  liveTitle,
  liveCategory,
  liveAllowGifts,
  giftsVisible = false,
  giftCatalog,
  liveDiamonds,
  liveViewerCount,
  liveFollowed,
  coins,
  liveMessages,
  ws,
  userHandle,
  currentUserAvatarUrl,
  dataSaverEnabled = false,
  onTrackWatchSeconds,
  onCompleteWatch,
  onNotInterestedPost,
  onHideCreator,
  onBlockAccount,
  onOpenDiscoveryPreferences,
  onOpenWatchHistory,
  hasMoreForYou = false,
  loadingMoreForYou = false,
  onLoadMoreForYou,
  onSwitchFeedMode,
  onActivePostChange,
  onToggleSound,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onToggleFollow,
  onOpenCreatorProfile,
  onOpenComments,
  onOpenGiftTray,
  onSendQuickGift,
  onOpenTopUp,
  onSharePost,
  onToggleRepost,
  onReportTarget,
  onHashtagClick,
  onOpenDiscover,
  onOpenFriends,
  onOpenHub,
  onToggleLiveFollow,
  onSendLiveChat,
  onUploadPhoneMusic,
  onOpenMusicDiscover,
  onRegisterView,
  onPromoteVideo,
  premiumState = null,
  getAuthToken,
  onOpenPremium,
  onNavigateSection,
}: FeedViewProps) {
  const showOwnPremiumBadge = Boolean(
    premiumState?.entitlements?.isActive && premiumState?.preferences?.showBadge !== false
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const musicUploadInputRef = useRef<HTMLInputElement | null>(null);
  const viewedPostsRef = useRef<Set<string>>(new Set());
  const lastObservedPostIdRef = useRef<string | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  const [bursts, setBursts] = useState<Record<string, HeartBurst[]>>({});
  const [pausedPosts, setPausedPosts] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (feedMode === 'live' || !activePostId || !onRegisterView) return;
    if (viewedPostsRef.current.has(activePostId)) return;
    viewedPostsRef.current.add(activePostId);
    onRegisterView(activePostId);
  }, [activePostId, feedMode, onRegisterView]);

  const handleTriggerPhoneMusicUpload = useCallback(() => {
    if (musicUploadInputRef.current) {
      musicUploadInputRef.current.value = '';
      musicUploadInputRef.current.click();
    } else {
      onToggleSound();
    }
  }, [onToggleSound]);

  const handlePhoneMusicFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPhoneMusic?.(file);
    }
  };

  const visiblePosts = useMemo(() => {
    if (feedMode === 'following') {
      return posts.filter((p) => p.followed || p.isMine);
    }
    if (feedMode === 'trending') {
      return [...posts].sort((a, b) => b.likes + b.shares - (a.likes + a.shares));
    }
    return posts;
  }, [posts, feedMode]);

  const activeIndex = useMemo(() => {
    const idx = visiblePosts.findIndex((p) => p.id === activePostId);
    return idx === -1 ? 0 : idx;
  }, [visiblePosts, activePostId]);

  // Auto-load next For You recommendation page as viewer nears bottom
  useEffect(() => {
    if (
      feedMode === 'foryou' &&
      hasMoreForYou &&
      !loadingMoreForYou &&
      onLoadMoreForYou &&
      visiblePosts.length > 0 &&
      activeIndex >= visiblePosts.length - 2
    ) {
      onLoadMoreForYou();
    }
  }, [feedMode, hasMoreForYou, loadingMoreForYou, onLoadMoreForYou, visiblePosts.length, activeIndex]);

  // Programmatically scroll ONLY when activePostId changed outside touch/scroll IntersectionObserver
  // (e.g., jumping to a post from Discover/Profile or changing feedMode), preventing scroll-fight lag.
  useEffect(() => {
    if (feedMode === 'live' || !activePostId) return;
    if (lastObservedPostIdRef.current === activePostId) return;
    const container = containerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(
      `[data-post-id="${activePostId}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: 'auto' });
    }
  }, [activePostId, feedMode]);

  useEffect(() => {
    if (feedMode === 'live') return;
    const container = containerRef.current;
    if (!container) return;

    const items = container.querySelectorAll<HTMLElement>('[data-post-id]');
    if (items.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = entry.target.getAttribute('data-post-id');
            if (id && id !== lastObservedPostIdRef.current) {
              lastObservedPostIdRef.current = id;
              onActivePostChange(id);
            }
          }
        }
      },
      { root: container, threshold: 0.6 }
    );

    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [feedMode, visiblePosts.length, onActivePostChange]);

  const scrollByStep = useCallback(
    (direction: -1 | 1) => {
      const container = containerRef.current;
      if (!container) return;
      const currentIndex = visiblePosts.findIndex((p) => p.id === activePostId);
      const nextIndex = Math.max(
        0,
        Math.min(
          visiblePosts.length - 1,
          (currentIndex === -1 ? 0 : currentIndex) + direction
        )
      );
      const nextPost = visiblePosts[nextIndex];
      if (nextPost) {
        const target = container.querySelector<HTMLElement>(
          `[data-post-id="${nextPost.id}"]`
        );
        target?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [visiblePosts, activePostId]
  );

  useEffect(() => {
    if (feedMode === 'live') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollByStep(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollByStep(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [feedMode, scrollByStep]);

  const handleStageDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>, postId: string) => {
      if ((e.target as HTMLElement).closest('button, a, [data-creator-trigger="true"]')) return;
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const burstId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      setBursts((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), { id: burstId, x, y }],
      }));
      onDoubleTapLike(postId);

      window.setTimeout(() => {
        setBursts((prev) => ({
          ...prev,
          [postId]: (prev[postId] ?? []).filter((b) => b.id !== burstId),
        }));
      }, 900);
    },
    [onDoubleTapLike]
  );

  const handleStageSingleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>, postId: string) => {
      if ((e.target as HTMLElement).closest('button, a, [data-creator-trigger="true"]')) return;
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
        return;
      }
      tapTimerRef.current = window.setTimeout(() => {
        setPausedPosts((prev) => ({ ...prev, [postId]: !prev[postId] }));
        tapTimerRef.current = null;
      }, 220);
    },
    []
  );

  const handleMediaError = useCallback((postId: string) => {
    setFailedImages((prev) => (prev[postId] ? prev : { ...prev, [postId]: true }));
  }, []);

  const handleAvatarError = useCallback((postId: string) => {
    setFailedAvatars((prev) => (prev[postId] ? prev : { ...prev, [postId]: true }));
  }, []);

  const handleOpenMusic = useCallback(
    (soundName?: string) => {
      if (onOpenMusicDiscover) {
        onOpenMusicDiscover(soundName);
      } else {
        handleTriggerPhoneMusicUpload();
      }
    },
    [onOpenMusicDiscover, handleTriggerPhoneMusicUpload]
  );

  const handleReportVideo = useCallback(
    (postId: string) => {
      onReportTarget('video', postId);
    },
    [onReportTarget]
  );

  const tabs: { id: FeedMode; label: string }[] = [
    { id: 'foryou', label: 'For You' },
    { id: 'following', label: 'Following' },
    { id: 'trending', label: 'Trending' },
    { id: 'live', label: 'Live Now' },
  ];

  return (
    <section className="relative w-full h-full bg-obsidian flex flex-col overflow-hidden">
      <input
        ref={musicUploadInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
        onChange={handlePhoneMusicFileChange}
        className="hidden"
        aria-label="Upload music from your phone"
      />
      {/* Compact 2-Row Top Header Above Video Viewport */}
      <header className="shrink-0 z-30 bg-[#0B0B0F] border-b border-white/8 px-3 pt-2 pb-0">
        {/* Row 1: VYBE CONNECT wordmark + Search & Friends */}
        <div className="flex items-center justify-between gap-2 pb-1">
          <button
            type="button"
            onClick={onOpenHub}
            aria-label="Open VYBE CONNECT sections hub"
            className="flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="font-display font-extrabold italic text-sm tracking-tight text-white">
              VYBE
            </span>
            <span className="font-display font-extrabold text-xs tracking-wide text-vybeCyan">
              CONNECT
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenDiscover}
              aria-label="Toggle platform search"
              title="Search users, #hashtags, communities"
              className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => (onOpenFriends ? onOpenFriends() : onNavigateSection?.('friends'))}
              aria-label={
                pendingFriendRequestsCount > 0
                  ? `Open Friends (${pendingFriendRequestsCount} pending friend requests)`
                  : 'Open Friends'
              }
              title="Friends"
              className="relative w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white hover:text-vybeCyan transition cursor-pointer shrink-0"
            >
              <UserPlus className="w-4.5 h-4.5" />
              {pendingFriendRequestsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-vybePink text-white text-[9px] font-extrabold flex items-center justify-center leading-none border-2 border-[#10101B] font-mono tabular-nums">
                  {pendingFriendRequestsCount > 9 ? '9+' : pendingFriendRequestsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Row 2: For You | Following | Trending | Live Now */}
        <div className="flex items-center justify-between gap-1">
          {tabs.map((tab) => {
            const active = feedMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSwitchFeedMode(tab.id)}
                className={`relative flex-1 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap text-center ${
                  active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-full bg-vybeCyan" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Stage Area */}
      <div className="relative flex-1 w-full overflow-hidden">
        {/* Desktop Up/Down Quick Stepper */}
        {feedMode !== 'live' && visiblePosts.length > 1 && (
          <div className="hidden lg:flex flex-col gap-2 absolute left-3 top-1/2 -translate-y-1/2 z-30">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              aria-label="Previous Vybe"
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              aria-label="Next Vybe"
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>
        )}

        {feedMode === 'live' ? (
          <LiveStreamView
            ws={ws}
            roomId="global-live"
            userHandle={userHandle}
            liveHostHandle={liveHostHandle}
            liveHostInitials={liveHostInitials}
            liveTitle={liveTitle}
            liveCategory={liveCategory}
            liveAllowGifts={liveAllowGifts}
            giftsVisible={giftsVisible}
            giftCatalog={giftCatalog}
            liveDiamonds={liveDiamonds}
            liveViewerCount={liveViewerCount}
            liveFollowed={liveFollowed}
            coins={coins}
            messages={liveMessages}
            onToggleFollow={onToggleLiveFollow}
            onExitLive={() => onSwitchFeedMode('foryou')}
            onOpenGiftTray={onOpenGiftTray}
            onSendQuickGift={onSendQuickGift}
            onOpenTopUp={onOpenTopUp}
            onSendChat={onSendLiveChat}
            onReportStream={() => onReportTarget('stream', liveHostHandle)}
          />
        ) : (
          <div ref={containerRef} className="feed-snap-container no-scrollbar">
            {visiblePosts.length === 0 ? (
              <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center">
                <div className="text-4xl mb-3" aria-hidden="true">
                  🔭
                </div>
                <h3 className="font-display font-bold text-base text-white">
                  No Vybes here yet
                </h3>
                <p className="text-xs text-zinc-400 mt-1 max-w-[260px]">
                  Follow creators on For You to populate your Following stream.
                </p>
                <button
                  type="button"
                  onClick={() => onSwitchFeedMode('foryou')}
                  className="mt-4 px-5 py-2.5 min-h-[44px] rounded-full bg-vybePurple text-white font-bold text-xs cursor-pointer hover:brightness-110 transition"
                >
                  Explore For You
                </button>
              </div>
            ) : (
              visiblePosts.map((post, idx) => (
                <FeedPostSlide
                  key={post.id}
                  post={post}
                  idx={idx}
                  distanceFromActive={Math.abs(idx - activeIndex)}
                  isPaused={Boolean(pausedPosts[post.id])}
                  soundEnabled={soundEnabled}
                  bursts={bursts[post.id] ?? EMPTY_BURSTS}
                  imageFailed={Boolean(failedImages[post.id])}
                  avatarFailed={Boolean(failedAvatars[post.id])}
                  currentUserAvatarUrl={currentUserAvatarUrl}
                  dataSaverEnabled={dataSaverEnabled}
                  onSingleClick={handleStageSingleClick}
                  onDoubleClick={handleStageDoubleClick}
                  onMediaError={handleMediaError}
                  onAvatarError={handleAvatarError}
                  onTrackWatchSeconds={onTrackWatchSeconds}
                  onCompleteWatch={onCompleteWatch}
                  onToggleFollow={onToggleFollow}
                  onOpenCreatorProfile={onOpenCreatorProfile}
                  onToggleLike={onToggleLike}
                  onOpenComments={onOpenComments}
                  onSharePost={onSharePost}
                  onToggleRepost={onToggleRepost}
                  onToggleSave={onToggleSave}
                  onOpenMusic={handleOpenMusic}
                  onReportVideo={handleReportVideo}
                  onNotInterestedPost={onNotInterestedPost}
                  onHideCreator={onHideCreator}
                  onBlockAccount={onBlockAccount}
                  onOpenDiscoveryPreferences={onOpenDiscoveryPreferences}
                  onOpenWatchHistory={onOpenWatchHistory}
                  onHashtagClick={onHashtagClick}
                  onPromoteVideo={onPromoteVideo}
                  showOwnPremiumBadge={showOwnPremiumBadge}
                />
              ))
            )}
            {feedMode === 'foryou' && visiblePosts.length > 0 && hasMoreForYou && onLoadMoreForYou && (
              <div className="feed-snap-item flex flex-col items-center justify-center p-6 text-center bg-obsidian">
                <Sparkles className="w-8 h-8 text-vybeCyan mb-2" />
                <h3 className="font-display font-bold text-base text-white">
                  Load More Personalized Vybes
                </h3>
                <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                  Fetch the next ranked page of videos based on your watch signals and interests.
                </p>
                <button
                  type="button"
                  disabled={loadingMoreForYou}
                  onClick={onLoadMoreForYou}
                  className="mt-4 px-5 py-2.5 min-h-[44px] rounded-full bg-vybePurple text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingMoreForYou ? 'animate-spin' : ''}`} />
                  <span>{loadingMoreForYou ? 'Loading...' : 'Load More For You'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
