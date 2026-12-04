import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Hash,
  Heart,
  HeartHandshake,
  Play,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { TOP_CREATORS, TRENDING_HASHTAGS } from '../data/seedData';
import {
  CommunityItem,
  MatchCandidate,
  UserProfile,
  VybePost,
} from '../types/vybe';
import { formatNumber } from '../utils/formatters';

interface RecommendationsViewProps {
  user: UserProfile;
  posts: VybePost[];
  matchCandidates: MatchCandidate[];
  communities: CommunityItem[];
  giftsVisible?: boolean;
  embedded?: boolean;
  onJumpToPost: (postId: string) => void;
  onToggleFollowPost: (postId: string) => void;
  onMatchConnect: (candidateId: string) => void;
  onToggleJoinCommunity: (communityId: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onJoinChallenge: (tag: string) => void;
  onTuneInterests: () => void;
  onSearchCreator: (handle: string) => void;
}

type RecTab =
  | 'all'
  | 'videos'
  | 'creators'
  | 'matches'
  | 'communities'
  | 'challenges';

interface RankedVideoMeta {
  id: string;
  score: number;
  reason: string;
}

export function RecommendationsView({
  user,
  posts,
  matchCandidates,
  communities,
  giftsVisible = false,
  embedded = false,
  onJumpToPost,
  onToggleFollowPost,
  onMatchConnect,
  onToggleJoinCommunity,
  onOpenCommunity,
  onJoinChallenge,
  onTuneInterests,
  onSearchCreator,
}: RecommendationsViewProps) {
  const [activeTab, setActiveTab] = useState<RecTab>('all');
  const [query, setQuery] = useState('');
  const [serverRanking, setServerRanking] = useState<Record<string, RankedVideoMeta>>({});

  const publishedPosts = useMemo(
    () => posts.filter((p) => p.status === 'published'),
    [posts]
  );

  // Sync live multi-signal recommendation scores from backend /api/recommendations
  useEffect(() => {
    let cancelled = false;
    if (publishedPosts.length === 0) return;
    fetch('/api/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userInterests: user.interests,
        videos: publishedPosts.map((p) => ({
          id: p.id,
          category: p.category,
          watchTimeScore: p.watchTimeScore,
          likes: p.likes,
          shares: p.shares,
          commentsCount: p.comments.length,
          saves: p.saves,
        })),
      }),
    })
      .then((r) => r.json())
      .then((data: { ranked?: RankedVideoMeta[] }) => {
        if (cancelled || !Array.isArray(data.ranked)) return;
        const map: Record<string, RankedVideoMeta> = {};
        for (const row of data.ranked) {
          map[row.id] = row;
        }
        setServerRanking(map);
      })
      .catch(() => {
        // Fallback client scoring handles offline/disconnected preview
      });
    return () => {
      cancelled = true;
    };
  }, [publishedPosts, user.interests]);

  const q = query.trim().toLowerCase();
  const normalizedInterests = useMemo(
    () => user.interests.map((i) => i.toLowerCase()),
    [user.interests]
  );

  const recommendedVideos = useMemo(() => {
    return publishedPosts
      .filter((p) => {
        if (!q) return true;
        return (
          p.caption.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.handle.toLowerCase().includes(q) ||
          p.hashtags.some((h) => h.toLowerCase().includes(q))
        );
      })
      .map((p) => {
        const srv = serverRanking[p.id];
        const interestMatch = normalizedInterests.some(
          (i) =>
            p.category.toLowerCase().includes(i) ||
            i.includes(p.category.toLowerCase())
        );
        const fallbackScore =
          p.watchTimeScore * 0.35 +
          Math.min(100, Math.log10(Math.max(1, p.likes)) * 22) * 0.2 +
          Math.min(100, Math.log10(Math.max(1, p.shares)) * 26) * 0.2 +
          (interestMatch ? 12 : 0);

        const reason =
          srv?.reason ||
          (interestMatch
            ? `Matches your ${p.category} interest`
            : p.watchTimeScore >= 90
            ? `${p.watchTimeScore}% watch retention`
            : 'Trending on VYBE CONNECT');

        return {
          post: p,
          score: srv?.score ?? Math.round(fallbackScore * 10) / 10,
          reason,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [publishedPosts, q, serverRanking, normalizedInterests]);

  const recommendedCreators = useMemo(() => {
    return TOP_CREATORS.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        c.specialty.toLowerCase().includes(q)
      );
    })
      .map((c) => {
        const matchedInterest = user.interests.find((i) =>
          c.specialty.toLowerCase().includes(i.toLowerCase())
        );
        const engNum = parseFloat(c.engagementRate) || 8;
        const score = engNum + (matchedInterest ? 5 : 0);
        return {
          creator: c,
          score,
          reason: matchedInterest
            ? `Matches ${matchedInterest}`
            : `${c.engagementRate} engagement`,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [q, user.interests]);

  const recommendedMatches = useMemo(() => {
    const userLangTokens = user.language
      .toLowerCase()
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    return matchCandidates
      .filter((c) => c.status !== 'blocked')
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.handle.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.interests.some((i) => i.toLowerCase().includes(q))
        );
      })
      .map((c) => {
        const shared = c.interests.filter((i) =>
          normalizedInterests.includes(i.toLowerCase())
        );
        const langMatch = userLangTokens.some((l) =>
          c.language.toLowerCase().includes(l)
        );
        const sameCountry =
          c.country?.toLowerCase() === user.country.toLowerCase();
        const score = shared.length * 10 + (langMatch ? 4 : 0) + (sameCountry ? 3 : 0);
        const reasonParts: string[] = [];
        if (shared.length > 0) {
          reasonParts.push(
            `${shared.length} shared interest${shared.length > 1 ? 's' : ''}`
          );
        }
        if (sameCountry) reasonParts.push(`In ${user.country}`);
        else if (langMatch) reasonParts.push(c.language);
        return {
          candidate: c,
          shared,
          score,
          reason: reasonParts.join(' · ') || `${c.city} creator`,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [matchCandidates, normalizedInterests, q, user.country, user.language]);

  const recommendedCommunities = useMemo(() => {
    return communities
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const matchesInterest = normalizedInterests.some(
          (i) =>
            c.category.toLowerCase().includes(i) ||
            i.includes(c.category.toLowerCase())
        );
        const score =
          (matchesInterest ? 20 : 0) +
          (c.joined ? 0 : 8) +
          Math.log10(Math.max(1, c.membersCount));
        return {
          community: c,
          reason: matchesInterest
            ? `Matches your ${c.category} interest`
            : `${formatNumber(c.membersCount)} active members`,
          score,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [communities, normalizedInterests, q]);

  const recommendedChallenges = useMemo(() => {
    return TRENDING_HASHTAGS.filter((t) => {
      if (!q) return true;
      return (
        t.tag.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    })
      .map((t) => {
        const matchesInterest = normalizedInterests.some(
          (i) =>
            t.category.toLowerCase().includes(i) ||
            i.includes(t.category.toLowerCase())
        );
        return {
          tag: t,
          score: (matchesInterest ? 10 : 0) + (parseFloat(t.views) || 1),
          reason: matchesInterest ? `Fits ${t.category}` : `${t.views} views`,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [normalizedInterests, q]);

  const showSection = (tab: Exclude<RecTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  return (
    <section
      className={
        embedded
          ? 'w-full'
          : 'w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-3 pb-20 lg:pb-6 px-3 lg:px-6'
      }
    >
      <div className={embedded ? 'space-y-4' : 'max-w-6xl mx-auto space-y-4'}>
        {/* Compact Header + Taste Signal Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/8">
          <div className="min-w-0">
            {!embedded && (
              <h1 className="font-display font-extrabold text-base lg:text-lg text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-vybeCyan" />
                <span>Recommendations</span>
              </h1>
            )}
            <p className="text-[11px] text-zinc-400 truncate">
              For {user.handle}: {user.interests.length > 0 ? user.interests.join(' · ') : 'All Categories'} ·{' '}
              {user.country} · {user.language}
            </p>
          </div>
          <button
            type="button"
            onClick={onTuneInterests}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-semibold text-vybeCyan inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Tune Interests</span>
          </button>
        </div>

        {/* Compact Search & Category Filter Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative sm:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators, topics, #tags..."
              aria-label="Filter all recommendations"
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'videos', label: `Videos (${recommendedVideos.length})` },
                { id: 'creators', label: `Creators (${recommendedCreators.length})` },
                { id: 'matches', label: `Matches (${recommendedMatches.length})` },
                { id: 'communities', label: `Groups (${recommendedCommunities.length})` },
                { id: 'challenges', label: `Tags (${recommendedChallenges.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition ${
                  activeTab === tab.id
                    ? 'bg-vybePurple text-white font-bold'
                    : 'bg-white/[0.04] text-zinc-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. Recommended Videos For You */}
        {showSection('videos') && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Recommended Videos</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                By watch retention &amp; interests
              </span>
            </div>

            {recommendedVideos.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No recommended videos match your current filter.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {recommendedVideos.map(({ post, reason }) => (
                  <div
                    key={post.id}
                    className="rounded-xl overflow-hidden bg-white/[0.03] hover:bg-white/[0.06] flex flex-col justify-between transition"
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToPost(post.id)}
                      className="relative aspect-[4/5] w-full bg-surface overflow-hidden text-left group cursor-pointer"
                    >
                      {post.mediaUrl ? (
                        post.mediaType === 'video' ? (
                          <video
                            src={post.mediaUrl}
                            muted
                            playsInline
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        ) : (
                          <img
                            src={post.mediaUrl}
                            alt={post.visualTag}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                        )
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#1C1C2B] via-[#310A3F] to-[#10101B]" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1.5 text-[10px] text-white font-mono tabular-nums">
                        <span className="truncate font-bold">{post.handle}</span>
                        <span className="inline-flex items-center gap-0.5 text-vybeCyan shrink-0">
                          <Heart className="w-3 h-3" />
                          {formatNumber(post.likes)}
                        </span>
                      </div>
                    </button>

                    <div className="p-2 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-[10px] font-semibold text-vybeCyan truncate">
                          {reason}
                        </div>
                        <p className="text-[11px] text-zinc-200 line-clamp-2 mt-0.5 leading-snug">
                          {post.caption}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPost(post.id)}
                          className="flex-1 py-1.5 min-h-[30px] rounded-lg bg-vybePurple text-white text-[11px] font-bold cursor-pointer hover:brightness-110 transition"
                        >
                          Watch
                        </button>
                        {!post.isMine && (
                          <button
                            type="button"
                            onClick={() => onToggleFollowPost(post.id)}
                            className={`px-2 py-1.5 min-h-[30px] rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                              post.followed
                                ? 'bg-white/10 text-zinc-200'
                                : 'bg-white/[0.06] hover:bg-white/12 text-white'
                            }`}
                          >
                            {post.followed ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. Recommended Creators */}
        {showSection('creators') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Creators</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Top voices in your topics
              </span>
            </div>

            {recommendedCreators.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No creators match your filter.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {recommendedCreators.map(({ creator, reason }) => (
                  <button
                    key={creator.handle}
                    type="button"
                    onClick={() => onSearchCreator(creator.handle)}
                    className="rounded-xl bg-white/[0.03] hover:bg-white/[0.07] p-2.5 flex flex-col justify-between gap-2 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                        <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-bold text-[11px] text-white">
                          {creator.initials}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                          <span className="truncate">{creator.name}</span>
                          <ShieldCheck className="w-3 h-3 text-vybeCyan shrink-0" />
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {creator.handle}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-zinc-200 truncate">
                        {creator.specialty}
                      </div>
                      <div className="text-[10px] text-vybeCyan font-mono tabular-nums truncate">
                        {reason} · {creator.views}
                        {giftsVisible ? ` · 💎 ${creator.diamonds}` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. Recommended People to Match */}
        {showSection('matches') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5 text-vybeCyan" />
                <span>People &amp; Matches</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Shared interests · 18+ mutual consent
              </span>
            </div>

            {recommendedMatches.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No suggested matches available right now.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {recommendedMatches.map(({ candidate, reason }) => (
                  <div
                    key={candidate.id}
                    className="rounded-xl bg-white/[0.03] p-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                        <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center font-bold text-[11px] text-white">
                          {candidate.initials}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {candidate.name}{' '}
                          <span className="text-zinc-400 font-normal text-[10px]">
                            {candidate.handle}
                          </span>
                        </div>
                        <div className="text-[10px] text-vybeCyan truncate">
                          {reason}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {candidate.interests.slice(0, 2).join(' · ')}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onMatchConnect(candidate.id)}
                      className={`px-2.5 py-1.5 min-h-[30px] rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition ${
                        candidate.status === 'accepted'
                          ? 'bg-vybeCyan/15 text-vybeCyan'
                          : candidate.status === 'pending'
                          ? 'bg-white/10 text-zinc-200'
                          : 'bg-vybePurple text-white hover:brightness-110'
                      }`}
                    >
                      {candidate.status === 'accepted' ? (
                        <>
                          <UserCheck className="w-3 h-3" />
                          <span>Connected</span>
                        </>
                      ) : candidate.status === 'pending' ? (
                        <span>Sent</span>
                      ) : (
                        <>
                          <UserPlus className="w-3 h-3" />
                          <span>Connect</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. Recommended Communities */}
        {showSection('communities') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Communities</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Aligned with your topics
              </span>
            </div>

            {recommendedCommunities.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No communities match your filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {recommendedCommunities.map(({ community, reason }) => (
                  <div
                    key={community.id}
                    className="rounded-xl bg-white/[0.03] p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-vybeCyan truncate">
                          {community.category} · {reason}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-mono tabular-nums shrink-0">
                          {formatNumber(community.membersCount)}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xs text-white mt-0.5 truncate">
                        {community.name}
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">
                        {community.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleJoinCommunity(community.id)}
                        className={`flex-1 py-1.5 min-h-[30px] rounded-lg text-[11px] font-bold cursor-pointer transition ${
                          community.joined
                            ? 'bg-white/10 text-zinc-200 hover:bg-white/15'
                            : 'bg-vybePurple text-white hover:brightness-110'
                        }`}
                      >
                        {community.joined ? 'Joined' : 'Join'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCommunity(community.id)}
                        className="px-2.5 py-1.5 min-h-[30px] rounded-lg bg-white/[0.06] hover:bg-white/12 text-[11px] font-semibold text-white cursor-pointer transition"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. Recommended Challenges & Hashtags */}
        {showSection('challenges') && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-vybeCyan" />
                <span>Trending Challenges &amp; Tags</span>
              </h2>
              <span className="text-[10px] text-zinc-500">
                Join in Studio
              </span>
            </div>

            {recommendedChallenges.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                No challenges match your filter.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {recommendedChallenges.map(({ tag, reason }) => (
                  <button
                    key={tag.tag}
                    type="button"
                    onClick={() => onJoinChallenge(tag.tag)}
                    className="rounded-xl bg-white/[0.03] hover:bg-white/[0.07] p-2.5 flex flex-col justify-between gap-1.5 text-left cursor-pointer transition group"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="font-semibold text-vybeCyan truncate">
                          {tag.category}
                        </span>
                        <span className="text-zinc-400 font-mono tabular-nums shrink-0">
                          {reason}
                        </span>
                      </div>
                      <div className="font-display font-bold text-xs text-white group-hover:text-vybeCyan mt-0.5 truncate">
                        {tag.tag}
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5 line-clamp-1">{tag.desc}</p>
                    </div>
                    <span className="text-[10px] font-semibold text-zinc-300 inline-flex items-center gap-1">
                      <Compass className="w-3 h-3 text-vybeCyan" />
                      <span>Join challenge</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
