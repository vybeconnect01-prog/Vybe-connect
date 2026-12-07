import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Hash,
  Music2,
  Search,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { TOP_CREATORS, TRENDING_HASHTAGS, TRENDING_SOUNDS } from '../data/seedData';
import { CommunityItem, MatchCandidate, StoredPlatformSound, VybePost } from '../types/vybe';

interface GlobalSearchBarProps {
  open: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  posts: VybePost[];
  communities: CommunityItem[];
  candidates: MatchCandidate[];
  storedSounds?: StoredPlatformSound[];
  blockedHandles?: string[];
  onRecordSearchQuery?: (q: string) => void;
  onSelectUser: (handle: string) => void;
  onSelectHashtag: (tag: string) => void;
  onSelectCommunity: (communityId: string) => void;
  onSelectMusic?: (query: string) => void;
  onOpenDiscover: (query: string) => void;
}

type SearchFilter = 'all' | 'music' | 'users' | 'hashtags' | 'communities';

interface UnifiedUserItem {
  handle: string;
  name: string;
  initials: string;
  subtitle: string;
  verified?: boolean;
}

interface UnifiedHashtagItem {
  tag: string;
  meta: string;
  desc: string;
}

export function GlobalSearchBar({
  open,
  query,
  onQueryChange,
  onClose,
  posts,
  communities,
  candidates,
  storedSounds = [],
  blockedHandles = [],
  onRecordSearchQuery,
  onSelectUser,
  onSelectHashtag,
  onSelectCommunity,
  onSelectMusic,
  onOpenDiscover,
}: GlobalSearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<SearchFilter>('all');

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const blockedSet = useMemo(
    () => new Set(blockedHandles.map((h) => h.trim().toLowerCase())),
    [blockedHandles]
  );

  const allUsers = useMemo<UnifiedUserItem[]>(() => {
    const map = new Map<string, UnifiedUserItem>();

    for (const c of TOP_CREATORS) {
      if (blockedSet.has(c.handle.toLowerCase())) continue;
      map.set(c.handle.toLowerCase(), {
        handle: c.handle,
        name: c.name,
        initials: c.initials,
        subtitle: `${c.specialty} · 💎 ${c.diamonds}`,
        verified: true,
      });
    }

    for (const m of candidates) {
      if (m.status === 'blocked' || blockedSet.has(m.handle.toLowerCase())) continue;
      const key = m.handle.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          handle: m.handle,
          name: m.name,
          initials: m.initials,
          subtitle: `${m.city} · ${m.interests.slice(0, 2).join(', ')}`,
        });
      }
    }

    for (const p of posts) {
      if (p.status !== 'published' || blockedSet.has(p.handle.toLowerCase())) continue;
      const key = p.handle.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          handle: p.handle,
          name: p.authorName,
          initials: p.avatarInitials,
          subtitle: `${p.category} creator`,
          verified: p.verified,
        });
      }
    }

    return Array.from(map.values());
  }, [candidates, posts, blockedSet]);

  const allHashtags = useMemo<UnifiedHashtagItem[]>(() => {
    const map = new Map<string, UnifiedHashtagItem>();

    for (const t of TRENDING_HASHTAGS) {
      map.set(t.tag.toLowerCase(), {
        tag: t.tag,
        meta: t.views,
        desc: t.desc,
      });
    }

    for (const p of posts) {
      if (p.status !== 'published') continue;
      for (const tag of p.hashtags) {
        const key = tag.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            tag,
            meta: p.category,
            desc: `Featured in ${p.handle}'s Vybe`,
          });
        }
      }
    }

    return Array.from(map.values());
  }, [posts]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const matchedUsers = allUsers.filter(
    (u) =>
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.handle.toLowerCase().includes(q) ||
      u.subtitle.toLowerCase().includes(q)
  );

  const matchedHashtags = allHashtags.filter(
    (h) =>
      !q ||
      h.tag.toLowerCase().includes(q) ||
      h.desc.toLowerCase().includes(q)
  );

  const matchedCommunities = communities.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q)
  );

  const matchedMusic = useMemo(() => {
    const items = [
      ...storedSounds
        .filter((s) => s.moderationStatus !== 'removed')
        .map((s) => ({
          id: s.id,
          title: s.title,
          artist: s.artist || s.uploaderHandle,
          genre: s.genre || 'Music',
        })),
      ...TRENDING_SOUNDS.map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist || 'Vybe Creator',
        genre: s.genre || 'Music',
      })),
    ];
    return items.filter(
      (m) =>
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.artist.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q)
    );
  }, [storedSounds, q]);

  const showMusic = filter === 'all' || filter === 'music';
  const showUsers = filter === 'all' || filter === 'users';
  const showHashtags = filter === 'all' || filter === 'hashtags';
  const showCommunities = filter === 'all' || filter === 'communities';

  const totalVisible =
    (showMusic ? matchedMusic.length : 0) +
    (showUsers ? matchedUsers.length : 0) +
    (showHashtags ? matchedHashtags.length : 0) +
    (showCommunities ? matchedCommunities.length : 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (cleaned) onRecordSearchQuery?.(cleaned);
    onOpenDiscover(cleaned);
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Top Search Bar + Results Dropdown */}
      <div
        className="fixed top-0 left-0 right-0 lg:left-64 z-50 bg-[#0B0B0F] border-b border-white/15 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Platform search"
      >
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-2.5">
          {/* Toggleable Search Input Field */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-vybeCyan absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                enterKeyHint="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Search music, users, #hashtags, or communities..."
                className="w-full bg-[#15151D] border border-white/15 focus:border-vybeCyan rounded-xl py-2.5 pl-10 pr-9 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-vybePurple text-white font-extrabold text-xs hover:brightness-110 transition cursor-pointer shrink-0"
            >
              Search
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </form>

          {/* Category Tabs: All | Music | Users | Hashtags | Communities */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'music', label: `Music (${matchedMusic.length})` },
                { id: 'users', label: `Users (${matchedUsers.length})` },
                { id: 'hashtags', label: `Hashtags (${matchedHashtags.length})` },
                {
                  id: 'communities',
                  label: `Communities (${matchedCommunities.length})`,
                },
              ] as { id: SearchFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                  filter === tab.id
                    ? 'bg-vybePurple text-white'
                    : 'bg-white/5 text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Categorized Results */}
          <div className="max-h-[60vh] overflow-y-auto no-scrollbar divide-y divide-white/8 pt-1">
            {totalVisible === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-400">
                No music, users, hashtags, or communities match &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <>
                {showMusic && matchedMusic.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <Music2 className="w-3.5 h-3.5 text-vybePink" />
                      <span>Music &amp; Sounds</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedMusic.slice(0, filter === 'music' ? 12 : 4).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (query.trim()) onRecordSearchQuery?.(query.trim());
                            if (onSelectMusic) {
                              onSelectMusic(m.title);
                            } else {
                              onOpenDiscover(m.title);
                            }
                            onClose();
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center justify-between gap-2 transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {m.artist}
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold text-vybePink shrink-0">
                            {m.genre}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {showUsers && matchedUsers.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <User className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Users &amp; Creators</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedUsers.slice(0, filter === 'users' ? 12 : 4).map((u) => (
                        <button
                          key={u.handle}
                          type="button"
                          onClick={() => {
                            onRecordSearchQuery?.(u.handle);
                            onSelectUser(u.handle);
                            onClose();
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center gap-2.5 transition cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-full vybe-gradient-bg p-0.5 shrink-0">
                            <div className="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-white">
                              {u.initials}
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-bold text-white truncate">
                                {u.name}
                              </span>
                              {u.verified && (
                                <ShieldCheck className="w-3 h-3 text-vybeCyan shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-vybeCyan truncate">
                              {u.handle}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {u.subtitle}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showHashtags && matchedHashtags.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <Hash className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Hashtags</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedHashtags
                        .slice(0, filter === 'hashtags' ? 12 : 4)
                        .map((h) => (
                          <button
                            key={h.tag}
                            type="button"
                            onClick={() => {
                              onRecordSearchQuery?.(h.tag);
                              onSelectHashtag(h.tag);
                              onClose();
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-vybeCyan truncate">
                                {h.tag}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                {h.desc}
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-zinc-300 shrink-0">
                              {h.meta}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {showCommunities && matchedCommunities.length > 0 && (
                  <div className="py-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 uppercase tracking-wider px-1">
                      <Users className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Communities</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {matchedCommunities
                        .slice(0, filter === 'communities' ? 12 : 4)
                        .map((comm) => (
                          <button
                            key={comm.id}
                            type="button"
                            onClick={() => {
                              onRecordSearchQuery?.(comm.name);
                              onSelectCommunity(comm.id);
                              onClose();
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-vybeCyan/40 flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {comm.name}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                {comm.category} · {comm.membersCount.toLocaleString()}{' '}
                                members
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-vybeCyan capitalize shrink-0">
                              {comm.visibility}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Quick Discover Link */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-zinc-500">
              Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">Esc</kbd> to close
            </span>
            <button
              type="button"
              onClick={() => {
                if (query.trim()) onRecordSearchQuery?.(query.trim());
                onOpenDiscover(query.trim());
                onClose();
              }}
              className="text-vybeCyan font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>View all results in Discover →</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
