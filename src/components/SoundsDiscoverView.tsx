import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  COMMUNITY_CATEGORIES,
  TOP_CREATORS,
  TRENDING_HASHTAGS,
  TRENDING_SOUNDS,
} from '../data/seedData';
import {
  AppSection,
  CommunityItem,
  StoredPlatformSound,
} from '../types/vybe';
import { CREATOR_MEDIA } from '../assets/creatorMedia';

interface SoundsDiscoverViewProps {
  searchQuery: string;
  communities: CommunityItem[];
  giftsVisible?: boolean;
  customSounds?: string[];
  storedSounds?: StoredPlatformSound[];
  onSearchChange: (q: string) => void;
  onJoinChallenge: (tag: string) => void;
  onOpenSection: (section: AppSection) => void;
  onOpenCommunity?: (communityId: string) => void;
  onSelectSound?: (soundTitle: string, themeIndex?: number, audioUrl?: string, soundId?: string) => void;
  onUploadPhoneMusic?: (file: File) => void;
  onBackToFeed: () => void;
}

const CREATOR_AVATAR_BY_HANDLE: Record<string, string> = {
  '@zuri_decks': CREATOR_MEDIA.zuriRooftop,
  '@dj_kairo_nbo': CREATOR_MEDIA.nairobiSkyline,
  '@tobiwaves': CREATOR_MEDIA.tobiStudio,
  '@milasolaire': CREATOR_MEDIA.milaArtStudio,
};

const COMMUNITY_COVER_BY_ID: Record<string, string> = {
  'comm-music': CREATOR_MEDIA.zuriRooftop,
  'comm-tech': CREATOR_MEDIA.nairobiSkyline,
  'comm-biz': CREATOR_MEDIA.tobiStudio,
  'comm-art': CREATOR_MEDIA.milaArtStudio,
};

export function SoundsDiscoverView({
  searchQuery,
  communities,
  giftsVisible = false,
  customSounds = [],
  storedSounds = [],
  onSearchChange,
  onJoinChallenge,
  onOpenSection,
  onOpenCommunity,
  onSelectSound,
  onUploadPhoneMusic,
  onBackToFeed,
}: SoundsDiscoverViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeSoundId, setActiveSoundId] = useState<string | null>(null);
  const [followedCreators, setFollowedCreators] = useState<Record<string, boolean>>({});
  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const q = searchQuery.trim().toLowerCase();

  const filteredTags = TRENDING_HASHTAGS.filter((t) => {
    const matchesQuery =
      !q ||
      t.tag.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q);
    const matchesCat =
      selectedCategory === 'All' || t.category === selectedCategory;
    return matchesQuery && matchesCat;
  });

  const filteredCreators = TOP_CREATORS.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.handle.toLowerCase().includes(q) ||
      c.specialty.toLowerCase().includes(q)
  );

  const filteredCommunities = communities.filter((c) => {
    const matchesQuery =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q);
    const matchesCat =
      selectedCategory === 'All' || c.category === selectedCategory;
    return matchesQuery && matchesCat;
  });

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-3 pb-20 lg:pb-6 px-3 lg:px-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <input
          ref={audioUploadRef}
          type="file"
          accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadPhoneMusic?.(file);
          }}
          aria-label="Upload audio from your phone"
        />

        {/* Compact Top Header + Inline Search */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToFeed}
              aria-label="Back to Feed"
              className="w-8 h-8 rounded-full bg-white/6 hover:bg-white/12 flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-display font-extrabold text-lg tracking-tight text-white">
              Discover
            </h1>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
            }}
            className="relative flex-1 min-w-[190px] max-w-md"
          >
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search people, videos, sounds..."
              className="w-full bg-white/[0.04] border border-white/10 rounded-xl py-1.5 pl-8 pr-14 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan/70 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-8 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-vybeCyan hover:brightness-110 cursor-pointer transition"
            >
              Go
            </button>
          </form>

          {onUploadPhoneMusic && (
            <button
              type="button"
              onClick={() => {
                if (audioUploadRef.current) {
                  audioUploadRef.current.value = '';
                  audioUploadRef.current.click();
                }
              }}
              className="px-2.5 py-1.5 rounded-lg bg-vybeCyan/12 text-vybeCyan hover:bg-vybeCyan/20 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition shrink-0"
            >
              <Upload className="w-3 h-3" />
              <span>Upload music</span>
            </button>
          )}
        </div>

        {/* Compact Category Chips */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-white/8">
          {['All', ...COMMUNITY_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-vybePurple text-white font-bold'
                  : 'bg-white/[0.04] text-zinc-300 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Creators to follow (Dense Grid — Visible Immediately Without Excessive Scrolling) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
              Creators to follow
            </h2>
            <span className="text-[10px] text-zinc-500">
              {giftsVisible ? 'Top Creators' : 'Rising Voices'}
            </span>
          </div>

          {filteredCreators.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              No creators match &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {filteredCreators.map((c) => {
                const avatarSrc = CREATOR_AVATAR_BY_HANDLE[c.handle];
                const isFollowing = Boolean(followedCreators[c.handle]);
                return (
                  <button
                    key={c.handle}
                    type="button"
                    onClick={() =>
                      setFollowedCreators((prev) => ({
                        ...prev,
                        [c.handle]: !prev[c.handle],
                      }))
                    }
                    aria-label={isFollowing ? `Following ${c.name}` : `Follow ${c.name}`}
                    className="flex flex-col items-center text-center p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] transition cursor-pointer group"
                  >
                    <div
                      className="relative w-12 h-12 rounded-full p-[2px]"
                      style={{
                        background: isFollowing
                          ? 'linear-gradient(135deg, #00F0FF, #A020F0)'
                          : 'linear-gradient(135deg, #8B1AD9, #FF2A85)',
                      }}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center font-bold text-xs text-white">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={c.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                        ) : (
                          c.initials
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] font-bold text-white mt-1.5 truncate w-full">
                      {c.name}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono tabular-nums truncate w-full">
                      {isFollowing ? 'Following' : `${c.views} views`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Trending hashtags (Compact Grid) */}
        <div className="pt-2 border-t border-white/8">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
              Trending hashtags
            </h2>
            <TrendingUp className="w-3.5 h-3.5 text-vybeCyan" />
          </div>
          {filteredTags.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              No hashtags match &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {filteredTags.map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => onJoinChallenge(t.tag)}
                  className="text-left bg-white/[0.03] hover:bg-white/[0.07] rounded-xl px-3 py-2 cursor-pointer transition group"
                >
                  <div className="font-display font-bold text-xs text-white group-hover:text-vybeCyan truncate">
                    {t.tag}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5 font-mono tabular-nums truncate">
                    {t.views}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Trending sounds (Compact Grid) */}
        <div className="pt-2 border-t border-white/8">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
              Trending sounds
            </h2>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {(() => {
              const storedLabels = new Set(storedSounds.map((s) => s.label));
              const sessionOnly = customSounds
                .filter((lbl) => !storedLabels.has(lbl))
                .map((title, idx) => ({
                  id: `custom-${idx}`,
                  title: title.split('—')[0].trim() || title,
                  label: title,
                  uses: 'Session upload',
                  category: 'Music',
                  themeIndex: idx % 4,
                  audioUrl: undefined as string | undefined,
                  soundId: undefined as string | undefined,
                }));
              const persisted = storedSounds.map((s, idx) => ({
                id: s.id,
                title: s.title,
                label: s.label,
                uses: `${s.usesCount} use${s.usesCount === 1 ? '' : 's'}`,
                category: 'Music',
                themeIndex: idx % 4,
                audioUrl: s.audioUrl,
                soundId: s.id,
              }));
              const builtIn = TRENDING_SOUNDS.map((s) => ({
                ...s,
                label: s.title,
                audioUrl: undefined as string | undefined,
                soundId: undefined as string | undefined,
              }));
              return [...persisted, ...sessionOnly, ...builtIn];
            })()
              .filter((snd) => {
                const matchQ =
                  !q ||
                  snd.title.toLowerCase().includes(q) ||
                  snd.category.toLowerCase().includes(q);
                const matchCat =
                  selectedCategory === 'All' ||
                  snd.category === selectedCategory ||
                  selectedCategory === 'Music';
                return matchQ && matchCat;
              })
              .map((sound) => {
                const isActive = activeSoundId === sound.id;
                return (
                  <button
                    key={sound.id}
                    type="button"
                    onClick={() => {
                      setActiveSoundId(sound.id);
                      onSelectSound?.(sound.label || sound.title, sound.themeIndex, sound.audioUrl, sound.soundId);
                    }}
                    className="text-left cursor-pointer group"
                  >
                    <div
                      className={`relative w-full aspect-square rounded-xl flex items-center justify-center overflow-hidden transition ${
                        isActive
                          ? 'ring-2 ring-vybeCyan'
                          : 'ring-1 ring-white/10 group-hover:ring-vybeCyan/60'
                      }`}
                      style={{
                        background:
                          'linear-gradient(155deg, #10101B 0%, #2D0B45 48%, #A020F0 100%)',
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 64 64"
                        className="w-10 h-10 drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)] group-hover:scale-105 transition duration-300"
                      >
                        <defs>
                          <linearGradient
                            id={`sndGold-${sound.id}`}
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="100%"
                          >
                            <stop offset="0%" stopColor="#FDE68A" />
                            <stop offset="45%" stopColor="#F59E0B" />
                            <stop offset="100%" stopColor="#B45309" />
                          </linearGradient>
                          <radialGradient
                            id={`sndPearl-${sound.id}`}
                            cx="38%"
                            cy="35%"
                            r="65%"
                          >
                            <stop offset="0%" stopColor="#FFFFFF" />
                            <stop offset="60%" stopColor="#E5E7EB" />
                            <stop offset="100%" stopColor="#9CA3AF" />
                          </radialGradient>
                        </defs>
                        <path
                          d="M34 11c0 0 7 6.5 13 8.5c3.2 1.1 5 3.6 4.2 7.2c-0.7 3.1-3.1 4.4-4.2 2.2c-1.8-3.5-5.6-6.2-9-7.1V42c0 6.8-6.4 11.8-13.5 10.6c-5.4-0.9-9.1-5.5-8.5-10.7c0.7-5.8 6.4-9.8 12.6-8.9c1.9 0.3 3.7 1 5.4 2.1V11z"
                          fill={`url(#sndGold-${sound.id})`}
                        />
                        <ellipse
                          cx="24.5"
                          cy="42.5"
                          rx="7.2"
                          ry="5.8"
                          transform="rotate(-18 24.5 42.5)"
                          fill={`url(#sndPearl-${sound.id})`}
                        />
                      </svg>
                      {isActive && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-vybePurple text-white text-[9px] font-extrabold">
                          Playing
                        </span>
                      )}
                    </div>
                    <div className="font-display font-bold text-[11px] text-white mt-1.5 truncate group-hover:text-vybeCyan">
                      {sound.title}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono tabular-nums truncate">
                      {sound.uses}
                    </div>
                  </button>
                );
              })}
          </div>
        </div>

        {/* Communities (Compact Grid) */}
        {filteredCommunities.length > 0 && (
          <div className="pt-2 border-t border-white/8">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300">
                Communities
              </h2>
              <button
                type="button"
                onClick={() => onOpenSection('communities')}
                className="text-[11px] font-semibold text-vybeCyan hover:underline cursor-pointer"
              >
                View all →
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {filteredCommunities.map((comm) => {
                const coverUrl = COMMUNITY_COVER_BY_ID[comm.id];
                return (
                  <button
                    key={comm.id}
                    type="button"
                    onClick={() =>
                      onOpenCommunity
                        ? onOpenCommunity(comm.id)
                        : onOpenSection('communities')
                    }
                    className="relative h-22 rounded-xl overflow-hidden bg-surface text-left cursor-pointer group transition"
                  >
                    {coverUrl && (
                      <img
                        src={coverUrl}
                        alt={comm.name}
                        className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:scale-105 transition duration-500"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                    <div className="relative z-10 h-full p-2.5 flex flex-col justify-end">
                      <span className="text-[9px] font-bold text-vybeCyan uppercase tracking-wide truncate">
                        {comm.category}
                      </span>
                      <div className="font-display font-bold text-xs text-white line-clamp-1">
                        {comm.name}
                      </div>
                      <div className="text-[10px] text-zinc-300 font-mono tabular-nums">
                        {comm.membersCount.toLocaleString()} members
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
