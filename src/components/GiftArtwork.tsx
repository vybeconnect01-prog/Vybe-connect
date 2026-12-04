import React, { useState } from 'react';
import { GiftTier } from '../types/vybe';

interface GiftArtworkProps {
  gift: Pick<GiftTier, 'name' | 'emoji' | 'artworkUrl' | 'rarity' | 'category' | 'animationLevel'>;
  size?: 'sm' | 'md' | 'lg';
  showTierBadge?: boolean;
}

const RARITY_RING: Record<GiftTier['rarity'], string> = {
  Starter: 'from-emerald-500/25 to-zinc-700/40 border-white/15',
  Premium: 'from-vybeCyan/40 to-blue-500/35 border-vybeCyan/45',
  VIP: 'from-vybePink/45 to-vybePurple/45 border-vybePink/50',
  Luxury: 'from-amber-400/50 to-orange-500/40 border-amber-400/55',
  'Ultra-Exclusive':
    'from-amber-300/65 via-vybePink/55 to-vybeCyan/60 border-amber-300/80 shadow-[0_0_24px_rgba(251,191,36,0.38)]',
};

const CATEGORY_TINT: Array<{ match: string; hex: string }> = [
  { match: 'Royal', hex: '#fbbf24' },
  { match: 'Love', hex: '#ec4899' },
  { match: 'Luxury', hex: '#38bdf8' },
  { match: 'Galaxy', hex: '#818cf8' },
  { match: 'Achievement', hex: '#f59e0b' },
  { match: 'Entertainment', hex: '#a855f7' },
  { match: 'Animal', hex: '#00f5d4' },
  { match: 'Domestic', hex: '#4ade80' },
  { match: 'African', hex: '#f59e0b' },
  { match: 'Asian', hex: '#fb923c' },
  { match: 'Australian', hex: '#a78bfa' },
  { match: 'Ocean', hex: '#38bdf8' },
  { match: 'Birds', hex: '#f472b6' },
  { match: 'Reptiles', hex: '#34d399' },
  { match: 'Insects', hex: '#facc15' },
  { match: 'Rare', hex: '#fb7185' },
  { match: 'Legendary', hex: '#ffd166' },
];

export function GiftArtwork({ gift, size = 'md', showTierBadge = false }: GiftArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-xl rounded-xl'
      : size === 'lg'
      ? 'w-20 h-20 text-4xl rounded-3xl'
      : 'w-13 h-13 text-2xl rounded-2xl';

  const frameClass = RARITY_RING[gift.rarity] || RARITY_RING.Starter;
  const tint = CATEGORY_TINT.find((c) => gift.category.includes(c.match))?.hex || '#A855F7';

  const badge =
    showTierBadge && gift.animationLevel ? (
      <span className="absolute -bottom-1 -right-1 px-1 py-0.2 rounded bg-black/85 border border-white/20 text-[9px] font-extrabold text-amber-300 leading-tight z-20">
        L{gift.animationLevel}
      </span>
    ) : null;

  if (gift.artworkUrl && !imgFailed) {
    return (
      <div className="relative inline-flex shrink-0">
        <div
          className={`${dims} p-0.5 bg-gradient-to-br ${frameClass} border overflow-hidden flex items-center justify-center`}
        >
          <img
            src={gift.artworkUrl}
            alt={gift.name}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover rounded-[inherit]"
          />
        </div>
        {badge}
      </div>
    );
  }

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${dims} relative bg-gradient-to-br ${frameClass} border flex items-center justify-center overflow-hidden`}
        style={{ color: tint }}
      >
        <svg
          viewBox="0 0 64 64"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
        >
          <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="32" cy="32" r="18" fill="none" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" opacity="0.55" />
          <polygon points="32,6 38,24 58,32 38,40 32,58 26,40 6,32 26,24" fill="currentColor" opacity="0.22" />
        </svg>
        <span className="relative z-10 leading-none select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
          {gift.emoji}
        </span>
      </div>
      {badge}
    </div>
  );
}

