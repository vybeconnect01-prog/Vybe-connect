import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';

export interface BackendAdPlacement {
  id: string;
  surface: 'home' | 'discover' | 'match' | 'chat' | 'communities';
  advertiser: string;
  headline: string;
  body: string;
  ctaLabel: string;
  ctaAction: string;
}

interface SponsoredPlacementCardProps {
  surface: 'home' | 'discover' | 'match' | 'chat' | 'communities';
  adFree: boolean;
  getAuthToken?: () => Promise<string | null>;
  onAction?: (action: string) => void;
  onUpgrade?: () => void;
  className?: string;
}

export function SponsoredPlacementCard({
  surface,
  adFree,
  getAuthToken,
  onAction,
  onUpgrade,
  className = '',
}: SponsoredPlacementCardProps) {
  const [placement, setPlacement] = useState<BackendAdPlacement | null>(null);
  const [serverAdFree, setServerAdFree] = useState(adFree);

  useEffect(() => {
    if (adFree) {
      setServerAdFree(true);
      setPlacement(null);
      return;
    }

    let cancelled = false;
    const loadPlacements = async () => {
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        const headers: Record<string, string> = {};
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const resp = await fetch(`/api/ads/placements?surface=${encodeURIComponent(surface)}`, {
          headers,
        });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as {
          adFree?: boolean;
          placements?: BackendAdPlacement[];
        };
        if (cancelled) return;
        if (data.adFree) {
          setServerAdFree(true);
          setPlacement(null);
        } else {
          setServerAdFree(false);
          setPlacement(Array.isArray(data.placements) && data.placements.length > 0 ? data.placements[0] : null);
        }
      } catch {
        // Silent fallback if offline; never block primary screen content
      }
    };

    void loadPlacements();
    return () => {
      cancelled = true;
    };
  }, [adFree, getAuthToken, surface]);

  if (adFree || serverAdFree || !placement) {
    return null;
  }

  return (
    <div
      data-sponsored-surface={surface}
      className={`rounded-2xl bg-zinc-950/95 border border-white/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
          <span>Sponsored</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-300 truncate">{placement.advertiser}</span>
        </div>
        <h3 className="font-display font-bold text-sm text-white truncate">
          {placement.headline}
        </h3>
        <p className="text-xs text-zinc-400 line-clamp-2">{placement.body}</p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onUpgrade && (
          <button
            type="button"
            onClick={onUpgrade}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-black hover:bg-[#190B2A] border border-[#A020F0]/45 text-[11px] font-bold text-[#D8B4FE] inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3 text-[#C084FC]" />
            <span>Remove ads</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onAction?.(placement.ctaAction)}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
        >
          <span>{placement.ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
