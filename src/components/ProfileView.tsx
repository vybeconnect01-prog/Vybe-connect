import React, { useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Crown,
  EyeOff,
  Footprints,
  Heart,
  Lock,
  Pencil,
  Play,
  Repeat2,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { VIBE_THEMES } from '../data/seedData';
import { PREMIUM_PROFILE_THEMES } from '../data/premiumConfig';
import {
  ProfileTab,
  UserProfile,
  UserSubscriptionState,
  VybePost,
} from '../types/vybe';
import { formatNumber, getInitials } from '../utils/formatters';
import { VybePremiumBadge } from './VybePremiumBadge';

export interface ProfileViewerEntry {
  id: string;
  name: string;
  handle: string;
  viewedAt: string;
}

interface ProfileViewProps {
  user: UserProfile;
  posts: VybePost[];
  profileTab: ProfileTab;
  profileViewers?: ProfileViewerEntry[];
  profileViewHistoryEnabled?: boolean;
  followedHandles?: string[];
  followerHandles?: string[];
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
  onToggleFollowHandle?: (handle: string) => void;
  onToggleLikePost?: (postId: string) => void;
  onToggleProfileViewHistory?: (enabled: boolean) => void;
  onSwitchProfileTab: (tab: ProfileTab) => void;
  onOpenEditProfile: () => void;
  onOpenHub: () => void;
  onOpenSearch: () => void;
  onJumpToPost: (postId: string) => void;
  onDeletePost: (postId: string) => void;
  onUploadAvatar?: (file: File) => void;
}

export function ProfileView({
  user,
  posts,
  profileTab,
  profileViewers = [],
  profileViewHistoryEnabled = true,
  followedHandles = [],
  followerHandles = [],
  premiumState = null,
  getAuthToken,
  onOpenPremium,
  onToggleFollowHandle,
  onToggleLikePost,
  onToggleProfileViewHistory,
  onSwitchProfileTab,
  onOpenEditProfile,
  onOpenHub,
  onOpenSearch,
  onJumpToPost,
  onDeletePost,
  onUploadAvatar,
}: ProfileViewProps) {
  const [deleteTargetPost, setDeleteTargetPost] = useState<VybePost | null>(null);
  const [profileViewsOpen, setProfileViewsOpen] = useState(false);
  const [serverProfileVisitors, setServerProfileVisitors] = useState<ProfileViewerEntry[]>([]);
  const [statsModal, setStatsModal] = useState<'following' | 'followers' | 'likes' | null>(null);
  const [postSort, setPostSort] = useState<'latest' | 'popular'>('latest');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const startPostLongPress = (post: VybePost) => {
    if (profileTab !== 'posted' && profileTab !== 'private') return;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setDeleteTargetPost(post);
    }, 550);
  };

  const cancelPostLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const myPosts = posts
    .filter((p) => p.isMine && !p.isPrivate)
    .sort((a, b) => (postSort === 'popular' ? b.likes - a.likes : 0));
  const privatePosts = posts.filter((p) => p.isMine && p.isPrivate);
  const repostedPosts = posts.filter((p) => p.reposted);
  const savedPosts = posts.filter((p) => p.saved);
  const likedPosts = posts.filter((p) => p.liked);

  const visibleItems =
    profileTab === 'posted'
      ? myPosts
      : profileTab === 'private'
      ? privatePosts
      : profileTab === 'reposts'
      ? repostedPosts
      : profileTab === 'saved'
      ? savedPosts
      : likedPosts;

  const initials = getInitials(user.name);
  const isPremiumActive = Boolean(premiumState?.entitlements?.isActive);
  const showPremiumBadge = isPremiumActive && premiumState?.preferences?.showBadge !== false;
  const activeProfileTheme =
    (isPremiumActive
      ? PREMIUM_PROFILE_THEMES.find((t) => t.id === premiumState?.preferences?.profileTheme)
      : null) ?? PREMIUM_PROFILE_THEMES[0];
  const profileEffect = isPremiumActive
    ? premiumState?.preferences?.profileEffect || 'none'
    : 'none';
  const customTagline = isPremiumActive
    ? premiumState?.preferences?.customTagline?.trim() || ''
    : '';
  const avatarRingClass =
    profileEffect === 'amethyst_shimmer'
      ? 'bg-gradient-to-br from-[#A020F0] via-white to-[#7C3AED] shadow-[0_0_28px_rgba(160,32,240,0.55)]'
      : profileEffect === 'obsidian_aura'
      ? 'bg-gradient-to-br from-white via-zinc-500 to-black shadow-[0_0_24px_rgba(255,255,255,0.22)]'
      : profileEffect === 'pulse_ring'
      ? 'bg-gradient-to-br from-[#A020F0] to-[#C084FC] ring-2 ring-[#A020F0]/50 shadow-[0_0_26px_rgba(160,32,240,0.45)]'
      : 'vybe-gradient-bg shadow-[0_0_24px_rgba(160,32,240,0.3)]';
  const tierLabel = isPremiumActive
    ? premiumState?.planId === 'vybe_plus_annual'
      ? 'VYBE+ Annual'
      : 'VYBE+ Monthly'
    : 'Member';

  const followingMap = new Map<string, string>();
  followedHandles.forEach((h) => {
    const clean = h.trim();
    if (clean) followingMap.set(clean.toLowerCase(), clean);
  });
  posts.forEach((p) => {
    if (p.followed && p.handle) {
      followingMap.set(p.handle.toLowerCase(), p.handle);
    }
  });
  const followingList = Array.from(followingMap.values());
  const followingSet = new Set(followingList.map((h) => h.toLowerCase()));

  const suggestedCreatorsMap = new Map<string, { handle: string; creatorName: string; tag: string }>();
  posts.forEach((p) => {
    if (!p.handle) return;
    const norm = p.handle.toLowerCase();
    if (norm === user.handle.toLowerCase() || followingSet.has(norm)) return;
    if (!suggestedCreatorsMap.has(norm)) {
      suggestedCreatorsMap.set(norm, {
        handle: p.handle,
        creatorName: p.authorName || p.handle.replace(/^@/, ''),
        tag: p.visualTag?.split('·')[0]?.trim() || 'Creator',
      });
    }
  });
  const suggestedCreators = Array.from(suggestedCreatorsMap.values()).slice(0, 8);

  const followerList = Array.from(
    new Set(followerHandles.map((h) => h.trim()).filter(Boolean))
  );
  const myLikesReceived = posts
    .filter((p) => p.isMine)
    .reduce((sum, p) => sum + Math.max(0, Number(p.likes) || 0), 0);
  const displayFollowing = Math.max(user.followingCount || 0, followingList.length);
  const displayFollowers =
    followerList.length > 0 && (!user.followersCount || user.followersCount === '0')
      ? formatNumber(followerList.length)
      : user.followersCount;
  const numericLikes = Number(user.likesCount);
  const displayLikes =
    !Number.isNaN(numericLikes) && myLikesReceived > numericLikes
      ? formatNumber(myLikesReceived)
      : user.likesCount;

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-8 px-4 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Top Profile Header */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-extrabold text-base lg:text-lg text-white truncate">
              {user.name}
            </span>
            {user.verified && (
              <ShieldCheck
                className="w-4 h-4 text-vybeCyan shrink-0"
                aria-label="Verified creator"
              />
            )}
            {showPremiumBadge ? (
              <VybePremiumBadge active={isPremiumActive} showBadge size="xs" />
            ) : (
              <span className="text-[11px] font-bold text-zinc-400 shrink-0 inline-flex items-center gap-1 whitespace-nowrap">
                <span>· {tierLabel}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setProfileViewsOpen(true);
                if (isPremiumActive && getAuthToken) {
                  void getAuthToken().then(async (token) => {
                    if (!token) return;
                    try {
                      const res = await fetch('/api/creator/analytics?range=daily', {
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      if (!res.ok) return;
                      const data = (await res.json()) as {
                        analytics?: {
                          recentProfileVisitors?: Array<{
                            id: string;
                            viewerName: string;
                            viewerHandle: string;
                            visitedAt: string;
                          }>;
                        };
                      };
                      const rows = data.analytics?.recentProfileVisitors ?? [];
                      setServerProfileVisitors(
                        rows.map((r) => ({
                          id: r.id,
                          name: r.viewerName || r.viewerHandle,
                          handle: r.viewerHandle,
                          viewedAt: new Date(r.visitedAt).toLocaleString(),
                        }))
                      );
                    } catch {
                      // Non-blocking fallback to local viewers
                    }
                  });
                }
              }}
              aria-label="Profile views"
              title="Profile views (Footsteps)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-zinc-200 hover:text-vybeCyan transition cursor-pointer shrink-0"
            >
              <Footprints className="w-3.5 h-3.5 text-vybeCyan" />
              {(serverProfileVisitors.length > 0 ? serverProfileVisitors.length : profileViewers.length) > 0 && (
                <span className="text-[10px] font-mono font-bold tabular-nums">
                  {serverProfileVisitors.length > 0 ? serverProfileVisitors.length : profileViewers.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="hidden sm:inline-flex min-h-[38px] px-3.5 py-1.5 rounded-xl glass text-xs font-semibold text-zinc-200 hover:text-white border border-white/10 items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Toggle platform search"
              title="Search users, #hashtags, communities"
              className="w-9 h-9 rounded-xl glass border border-white/10 hover:border-vybeCyan/50 flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenHub}
              aria-label="Open Shop and platform sections menu"
              title="Shop & All Sections"
              className="w-9 h-9 rounded-xl glass border border-white/10 hover:border-vybeCyan/50 flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer shrink-0"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                <rect x="2" y="2" width="7" height="7" rx="1.8" />
                <rect x="11" y="2" width="7" height="7" rx="1.8" />
                <rect x="2" y="11" width="7" height="7" rx="1.8" />
                <rect x="11" y="11" width="7" height="7" rx="1.8" />
              </svg>
            </button>
          </div>
        </div>

        {/* Avatar, Handle, Premium Theme Surface & Bio */}
        <div
          className={`flex flex-col items-center text-center mt-2 rounded-2xl border p-5 transition ${activeProfileTheme.bannerClass}`}
        >
          <div className="relative w-24 h-24">
            <label
              htmlFor="vybe-profile-avatar-input"
              aria-label="Upload profile photo from phone gallery"
              title="Tap to open phone gallery and upload profile photo"
              className={`group relative block w-24 h-24 rounded-full p-1 hover:brightness-110 active:scale-95 transition cursor-pointer ${avatarRingClass}`}
            >
              <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-display font-extrabold text-2xl text-white overflow-hidden">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={`${user.name} profile`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <span className="pointer-events-none absolute bottom-0 right-0 z-10 w-7 h-7 rounded-full bg-vybePurple border-2 border-obsidian flex items-center justify-center text-white shadow-md group-hover:scale-105 transition">
                <Camera className="w-3.5 h-3.5" />
              </span>
              <input
                id="vybe-profile-avatar-input"
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                aria-label="Choose profile photo from phone gallery"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onUploadAvatar?.(file);
                  }
                  e.target.value = '';
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer rounded-full z-20"
              />
            </label>
          </div>
          <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
            <h2 className="font-display font-bold text-base text-white">
              {user.handle}
            </h2>
            {showPremiumBadge && (
              <VybePremiumBadge active={isPremiumActive} showBadge size="xs" />
            )}
          </div>
          {customTagline && (
            <div className="text-[11px] font-semibold text-[#D8B4FE] mt-1">
              {customTagline}
            </div>
          )}
          <p className="text-xs text-zinc-300 mt-1.5 max-w-sm leading-relaxed">
            {user.bio}
          </p>
          {user.interests.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5 mt-3">
              {user.interests.map((interest) => (
                <span
                  key={interest}
                  className="text-[11px] text-zinc-300 bg-card border border-white/10 rounded-lg px-2.5 py-0.5"
                >
                  {interest}
                </span>
              ))}
            </div>
          )}

          {/* Mobile Profile Actions (keeps top-right corner clean for Search + Menu Grid) */}
          <div className="flex sm:hidden flex-wrap items-center justify-center gap-2 mt-4">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="min-h-[38px] px-4 py-1.5 rounded-xl glass text-xs font-semibold text-zinc-200 hover:text-white border border-white/10 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
          </div>
        </div>

        {/* Stats Row (Following / Followers / Likes) */}
        <div className="flex items-center justify-center gap-4 sm:gap-7 mt-5 py-2.5 border-y border-white/10">
          <button
            type="button"
            onClick={() => setStatsModal('following')}
            aria-label={`View Following (${displayFollowing})`}
            className="text-center px-3 py-1.5 rounded-xl hover:bg-white/6 active:scale-95 transition cursor-pointer"
          >
            <div className="font-display font-extrabold text-base text-white font-mono tabular-nums">
              {formatNumber(displayFollowing)}
            </div>
            <div className="text-[11px] text-zinc-400">Following</div>
          </button>
          <div className="w-px h-6 bg-white/10" />
          <button
            type="button"
            onClick={() => setStatsModal('followers')}
            aria-label={`View Followers (${displayFollowers})`}
            className="text-center px-3 py-1.5 rounded-xl hover:bg-white/6 active:scale-95 transition cursor-pointer"
          >
            <div className="font-display font-extrabold text-base text-white font-mono tabular-nums">
              {displayFollowers}
            </div>
            <div className="text-[11px] text-zinc-400">Followers</div>
          </button>
          <div className="w-px h-6 bg-white/10" />
          <button
            type="button"
            onClick={() => setStatsModal('likes')}
            aria-label={`View Likes (${displayLikes})`}
            className="text-center px-3 py-1.5 rounded-xl hover:bg-white/6 active:scale-95 transition cursor-pointer"
          >
            <div className="font-display font-extrabold text-base text-white font-mono tabular-nums">
              {displayLikes}
            </div>
            <div className="text-[11px] text-zinc-400">Likes</div>
          </button>
        </div>

        {/* Profile 5-Icon Navigation Bar beneath Following / Followers / Likes */}
        <div
          role="tablist"
          aria-label="Profile content sections"
          className="flex items-center border-b border-white/10 mt-2"
        >
          {/* 1. Posts Vertical Bars Grid + Dropdown Caret */}
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'posted'}
            aria-label={`Posts (${myPosts.length}) — tap to toggle ${
              postSort === 'latest' ? 'popular' : 'latest'
            } sort`}
            title={`Posts (${myPosts.length}) · Sort: ${
              postSort === 'latest' ? 'Latest' : 'Most Liked'
            }`}
            onClick={() => {
              if (profileTab === 'posted') {
                setPostSort((s) => (s === 'latest' ? 'popular' : 'latest'));
              } else {
                onSwitchProfileTab('posted');
              }
            }}
            className={`relative flex-1 py-3 flex items-center justify-center gap-1 transition cursor-pointer ${
              profileTab === 'posted'
                ? 'text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="w-[19px] h-[19px]"
            >
              <rect x="2.2" y="2.5" width="2.5" height="6.2" rx="1" />
              <rect x="8.7" y="2.5" width="2.5" height="6.2" rx="1" />
              <rect x="15.2" y="2.5" width="2.5" height="6.2" rx="1" />
              <rect x="2.2" y="11.3" width="2.5" height="6.2" rx="1" />
              <rect x="8.7" y="11.3" width="2.5" height="6.2" rx="1" />
              <rect x="15.2" y="11.3" width="2.5" height="6.2" rx="1" />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 10 6"
              fill="currentColor"
              className={`w-2 h-2 transition-transform ${
                postSort === 'popular' ? 'rotate-180' : ''
              }`}
            >
              <path d="M1 1l4 4 4-4H1z" />
            </svg>
            {profileTab === 'posted' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] rounded-full bg-white" />
            )}
          </button>

          {/* 2. Private Videos (Lock) */}
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'private'}
            aria-label={`Private videos (${privatePosts.length})`}
            title={`Private (${privatePosts.length})`}
            onClick={() => onSwitchProfileTab('private')}
            className={`relative flex-1 py-3 flex items-center justify-center transition cursor-pointer ${
              profileTab === 'private'
                ? 'text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Lock className="w-[19px] h-[19px]" />
            {profileTab === 'private' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] rounded-full bg-white" />
            )}
          </button>

          {/* 3. Reposted Videos (Repeat2) */}
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'reposts'}
            aria-label={`Reposted videos (${repostedPosts.length})`}
            title={`Reposts (${repostedPosts.length})`}
            onClick={() => onSwitchProfileTab('reposts')}
            className={`relative flex-1 py-3 flex items-center justify-center transition cursor-pointer ${
              profileTab === 'reposts'
                ? 'text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Repeat2 className="w-[21px] h-[21px]" />
            {profileTab === 'reposts' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] rounded-full bg-white" />
            )}
          </button>

          {/* 4. Saved / Bookmarked Videos (Bookmark) */}
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'saved'}
            aria-label={`Saved videos (${savedPosts.length})`}
            title={`Saved (${savedPosts.length})`}
            onClick={() => onSwitchProfileTab('saved')}
            className={`relative flex-1 py-3 flex items-center justify-center transition cursor-pointer ${
              profileTab === 'saved'
                ? 'text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Bookmark className="w-[19px] h-[19px]" />
            {profileTab === 'saved' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] rounded-full bg-white" />
            )}
          </button>

          {/* 5. Liked Videos (Heart) */}
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'liked'}
            aria-label={`Liked videos (${likedPosts.length})`}
            title={`Liked (${likedPosts.length})`}
            onClick={() => onSwitchProfileTab('liked')}
            className={`relative flex-1 py-3 flex items-center justify-center transition cursor-pointer ${
              profileTab === 'liked'
                ? 'text-white'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Heart className="w-[19px] h-[19px]" />
            {profileTab === 'liked' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] rounded-full bg-white" />
            )}
          </button>
        </div>

        {/* Vybes Thumbnail Grid */}
        {visibleItems.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <div className="text-xs font-semibold text-zinc-400">
              {profileTab === 'private'
                ? 'Your private Vybes are visible only to you'
                : profileTab === 'reposts'
                ? 'No reposted Vybes yet'
                : profileTab === 'saved'
                ? 'No saved Vybes yet'
                : profileTab === 'liked'
                ? 'No liked Vybes yet'
                : 'No posted Vybes yet'}
            </div>
            <div className="text-[11px] text-zinc-500">
              {profileTab === 'private'
                ? 'Drafts or private videos saved only for you appear here.'
                : profileTab === 'reposts'
                ? 'Videos you repost from the feed appear here.'
                : profileTab === 'saved'
                ? 'Bookmark videos on the feed to keep them here.'
                : profileTab === 'liked'
                ? 'Tap or double-tap any video on the feed to like it.'
                : 'Create your first Vybe to showcase it here.'}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2 mt-3">
            {visibleItems.map((post) => {
              const theme = VIBE_THEMES[post.themeIndex % VIBE_THEMES.length];
              return (
                <div
                  key={post.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (longPressTriggeredRef.current) {
                      longPressTriggeredRef.current = false;
                      return;
                    }
                    onJumpToPost(post.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onJumpToPost(post.id);
                    }
                  }}
                  onTouchStart={() => startPostLongPress(post)}
                  onTouchEnd={cancelPostLongPress}
                  onTouchMove={cancelPostLongPress}
                  onTouchCancel={cancelPostLongPress}
                  onMouseDown={() => startPostLongPress(post)}
                  onMouseUp={cancelPostLongPress}
                  onMouseLeave={cancelPostLongPress}
                  onContextMenu={(e) => {
                    if (profileTab === 'posted' || profileTab === 'private') {
                      e.preventDefault();
                      cancelPostLongPress();
                      setDeleteTargetPost(post);
                    }
                  }}
                  className="relative aspect-[3/4] rounded-xl overflow-hidden border border-white/10 hover:border-vybeCyan/60 p-2.5 flex flex-col justify-between text-left cursor-pointer group transition select-none"
                  style={{ background: theme.gradient }}
                >
                  {post.mediaUrl &&
                    (post.mediaType === 'video' ? (
                      <video
                        src={post.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 w-full h-full object-cover opacity-85 group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <img
                        src={post.mediaUrl}
                        alt={post.visualTag}
                        className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition duration-500"
                      />
                    ))}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/35" />

                  <div className="relative z-10 flex items-start justify-between gap-1 w-full">
                    <span className="text-[10px] font-semibold text-white/90 truncate">
                      {post.visualTag.split('·')[0].trim()}
                    </span>
                    {(profileTab === 'posted' || profileTab === 'private') && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetPost(post);
                        }}
                        aria-label={`Delete ${post.caption}`}
                        title="Delete uploaded content"
                        className="w-7 h-7 rounded-full bg-black/60 hover:bg-rose-500 border border-white/15 flex items-center justify-center text-white transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="relative z-10 w-full">
                    <p className="text-[11px] text-white font-medium line-clamp-2 leading-snug mb-1.5">
                      {post.caption}
                    </p>
                    <div className="text-[11px] font-bold text-vybeCyan flex items-center gap-1 font-mono tabular-nums">
                      <Play className="w-3 h-3 fill-vybeCyan" />
                      <span>{formatNumber(post.likes)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Uploaded Content Confirmation Modal */}
      {deleteTargetPost && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete uploaded content confirmation"
          onClick={() => setDeleteTargetPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#121218] border border-white/15 p-5 shadow-2xl animate-slide-up space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-extrabold text-sm text-white">
                  Delete uploaded{' '}
                  {deleteTargetPost.mediaType === 'video'
                    ? 'video'
                    : deleteTargetPost.mediaUrl
                    ? 'image'
                    : 'Vybe'}
                  ?
                </h3>
                <p className="text-xs text-zinc-400 mt-1 line-clamp-2">
                  {deleteTargetPost.caption}
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTargetPost(null)}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTargetPost.id;
                  setDeleteTargetPost(null);
                  onDeletePost(id);
                }}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-rose-500 hover:brightness-110 text-xs font-extrabold text-white cursor-pointer transition"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Profile Views (Two Footsteps) Modal */}
      {profileViewsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Profile views"
          onClick={() => setProfileViewsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#121218] border border-white/15 p-5 shadow-2xl animate-slide-up space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center text-vybeCyan">
                  <Footprints className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-display font-extrabold text-sm text-white">
                    Profile Views
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Creators who viewed your profile in the last 30 days
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileViewsOpen(false)}
                aria-label="Close profile views"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onToggleProfileViewHistory && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-card border border-white/10">
                <div className="text-xs text-zinc-200 font-semibold">
                  Profile view history
                </div>
                <button
                  type="button"
                  onClick={() => onToggleProfileViewHistory(!profileViewHistoryEnabled)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    profileViewHistoryEnabled
                      ? 'bg-vybePurple text-white'
                      : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {profileViewHistoryEnabled ? 'On' : 'Off'}
                </button>
              </div>
            )}

            {!profileViewHistoryEnabled ? (
              <div className="py-6 text-center space-y-1.5">
                <EyeOff className="w-6 h-6 text-zinc-500 mx-auto" />
                <div className="text-xs font-bold text-zinc-300">
                  Profile view history is turned off
                </div>
                <p className="text-[11px] text-zinc-500 max-w-xs mx-auto">
                  Turn on Profile view history above to see who viewed your profile when mutual visitors have it enabled too.
                </p>
              </div>
            ) : (serverProfileVisitors.length > 0 ? serverProfileVisitors : profileViewers).length === 0 ? (
              <div className="py-6 text-center space-y-1.5">
                <Footprints className="w-6 h-6 text-zinc-500 mx-auto" />
                <div className="text-xs font-bold text-zinc-300">
                  No recent profile views yet
                </div>
                <p className="text-[11px] text-zinc-500 max-w-xs mx-auto">
                  {isPremiumActive
                    ? 'Real profile visits from verified VYBE CONNECT members will appear here.'
                    : 'Upgrade to VYBE+ for detailed profile visitor analytics and 30-day history.'}
                </p>
                {!isPremiumActive && onOpenPremium && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileViewsOpen(false);
                      onOpenPremium();
                    }}
                    className="mt-2 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#A020F0] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>Unlock VYBE+</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto no-scrollbar">
                {(serverProfileVisitors.length > 0 ? serverProfileVisitors : profileViewers).map((viewer) => (
                  <div
                    key={viewer.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-card border border-white/10"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                        <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-white">
                          {getInitials(viewer.name)}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {viewer.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {viewer.handle}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400 tabular-nums shrink-0">
                      {viewer.viewedAt}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Following / Followers / Likes Interactive Modal */}
      {statsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            statsModal === 'following'
              ? 'Following list'
              : statsModal === 'followers'
              ? 'Followers list'
              : 'Likes summary'
          }
          onClick={() => setStatsModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#121218] border border-white/15 p-5 shadow-2xl animate-slide-up space-y-4 max-h-[82vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-vybePurple/20 border border-vybePurple/40 flex items-center justify-center text-vybeCyan">
                  {statsModal === 'likes' ? (
                    <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />
                  ) : (
                    <Users className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h3 className="font-display font-extrabold text-sm text-white">
                    {statsModal === 'following'
                      ? `Following (${formatNumber(displayFollowing)})`
                      : statsModal === 'followers'
                      ? `Followers (${displayFollowers})`
                      : `Likes (${displayLikes})`}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    {statsModal === 'following'
                      ? 'Creators you follow across Vybe Connect'
                      : statsModal === 'followers'
                      ? 'Creators & members following your profile'
                      : 'Likes received on your Vybes & videos you liked'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStatsModal(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto no-scrollbar space-y-3 pr-0.5">
              {statsModal === 'following' && (
                <>
                  {followingList.length === 0 ? (
                    <div className="py-5 text-center rounded-2xl bg-card border border-white/10 px-4">
                      <div className="text-xs font-bold text-zinc-200">
                        Not following anyone yet
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Follow creators below or tap Follow on any video in the Feed.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {followingList.map((handle) => {
                        const matchPost = posts.find(
                          (p) => p.handle.toLowerCase() === handle.toLowerCase()
                        );
                        const label =
                          matchPost?.authorName || handle.replace(/^@/, '');
                        return (
                          <div
                            key={handle}
                            className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-card border border-white/10"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                                <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-white">
                                  {getInitials(label)}
                                </div>
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {label}
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate">
                                  {handle}
                                </div>
                              </div>
                            </div>
                            {onToggleFollowHandle && (
                              <button
                                type="button"
                                onClick={() => onToggleFollowHandle(handle)}
                                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-[11px] font-bold text-zinc-200 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer transition shrink-0"
                              >
                                <UserCheck className="w-3.5 h-3.5 text-vybeCyan" />
                                <span>Following</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {suggestedCreators.length > 0 && onToggleFollowHandle && (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Suggested Creators
                      </div>
                      {suggestedCreators.map((creator) => (
                        <div
                          key={creator.handle}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-card/70 border border-white/10"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                              {getInitials(creator.creatorName)}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {creator.creatorName}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {creator.handle} · {creator.tag}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleFollowHandle(creator.handle)}
                            className="px-3 py-1.5 rounded-xl vybe-gradient-bg text-[11px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer hover:brightness-110 transition shrink-0"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Follow</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {statsModal === 'followers' && (
                <>
                  {followerList.length === 0 ? (
                    <div className="py-7 text-center space-y-2 rounded-2xl bg-card border border-white/10 px-4">
                      <Users className="w-6 h-6 text-vybeCyan mx-auto" />
                      <div className="text-xs font-bold text-white">
                        {displayFollowers === '0'
                          ? 'No followers yet'
                          : `${displayFollowers} Followers`}
                      </div>
                      <p className="text-[11px] text-zinc-400 max-w-xs mx-auto">
                        {displayFollowers === '0'
                          ? 'Post Vybes and connect in Discover to grow your followers.'
                          : 'Verified members following your profile will appear here as they connect.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {followerList.map((handle) => {
                        const isFollowingBack = followingSet.has(handle.toLowerCase());
                        const label = handle.replace(/^@/, '');
                        return (
                          <div
                            key={handle}
                            className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-card border border-white/10"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                                <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-white">
                                  {getInitials(label)}
                                </div>
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {label}
                                </div>
                                <div className="text-[11px] text-zinc-400 truncate">
                                  {handle}
                                </div>
                              </div>
                            </div>
                            {onToggleFollowHandle && (
                              <button
                                type="button"
                                onClick={() => onToggleFollowHandle(handle)}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition shrink-0 ${
                                  isFollowingBack
                                    ? 'bg-white/10 border border-white/15 text-zinc-200'
                                    : 'vybe-gradient-bg text-white'
                                }`}
                              >
                                {isFollowingBack ? (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5 text-vybeCyan" />
                                    <span>Following</span>
                                  </>
                                ) : (
                                  <>
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>Follow back</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {statsModal === 'likes' && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-2xl bg-card border border-white/10">
                      <div className="text-[11px] text-zinc-400">Likes on your Vybes</div>
                      <div className="font-display font-extrabold text-lg text-white font-mono tabular-nums mt-0.5">
                        {displayLikes}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-card border border-white/10">
                      <div className="text-[11px] text-zinc-400">Vybes you liked</div>
                      <div className="font-display font-extrabold text-lg text-vybeCyan font-mono tabular-nums mt-0.5">
                        {formatNumber(likedPosts.length)}
                      </div>
                    </div>
                  </div>

                  {likedPosts.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Videos you liked
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSwitchProfileTab('liked');
                            setStatsModal(null);
                          }}
                          className="text-[11px] font-bold text-vybeCyan hover:underline cursor-pointer"
                        >
                          Open Liked tab
                        </button>
                      </div>
                      {likedPosts.slice(0, 8).map((post) => (
                        <div
                          key={post.id}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-card border border-white/10"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setStatsModal(null);
                              onJumpToPost(post.id);
                            }}
                            className="min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <div className="text-xs font-bold text-white truncate">
                              {post.caption}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {post.handle} · {formatNumber(post.likes)} likes
                            </div>
                          </button>
                          {onToggleLikePost && (
                            <button
                              type="button"
                              onClick={() => onToggleLikePost(post.id)}
                              aria-label={`Unlike ${post.caption}`}
                              className="w-8 h-8 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 hover:bg-rose-500/25 cursor-pointer shrink-0"
                            >
                              <Heart className="w-4 h-4 fill-rose-400" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-5 text-center rounded-2xl bg-card border border-white/10 px-4">
                      <Heart className="w-5 h-5 text-rose-400 mx-auto mb-1" />
                      <div className="text-xs font-bold text-zinc-200">
                        No liked videos yet
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Tap the heart or double-tap any video on the Feed to like it.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
