import React from 'react';
import {
  AppSection,
  CommunityItem,
  MatchCandidate,
  UserProfile,
  UserSubscriptionState,
  VybePost,
} from '../types/vybe';
import { DiscoverVideoLounge } from './DiscoverVideoLounge';
import { RecommendationsView } from './RecommendationsView';

interface DiscoverViewProps {
  initialTab?: 'lounge' | 'recommendations';
  user: UserProfile;
  posts: VybePost[];
  communities: CommunityItem[];
  matchCandidates: MatchCandidate[];
  unreadCount: number;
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
  onSendGiftToCreator: (handle: string) => void;
  onOpenSection: (section: AppSection) => void;
  onMatchConnect: (candidateId: string) => void;
  onOpenNotifications?: () => void;
  onJumpToPost: (postId: string) => void;
  onToggleFollowPost: (postId: string) => void;
  onToggleJoinCommunity: (communityId: string) => void;
  onOpenCommunity: (communityId: string) => void;
  onJoinChallenge: (tag: string) => void;
  onTuneInterests: () => void;
  onSearchCreator: (handle: string) => void;
}

export function DiscoverView({
  initialTab = 'lounge',
  user,
  posts,
  communities,
  matchCandidates,
  unreadCount,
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
  onSendGiftToCreator,
  onOpenSection,
  onMatchConnect,
  onOpenNotifications,
  onJumpToPost,
  onToggleFollowPost,
  onToggleJoinCommunity,
  onOpenCommunity,
  onJoinChallenge,
  onTuneInterests,
  onSearchCreator,
}: DiscoverViewProps) {
  return (
    <section
      className={`w-full h-full overflow-y-auto no-scrollbar bg-obsidian flex flex-col ${
        initialTab === 'recommendations' ? 'p-3 lg:p-5' : 'p-0'
      }`}
    >
      {initialTab === 'recommendations' ? (
        <RecommendationsView
          embedded
          user={user}
          posts={posts}
          matchCandidates={matchCandidates}
          communities={communities}
          giftsVisible={giftsVisible}
          onJumpToPost={onJumpToPost}
          onToggleFollowPost={onToggleFollowPost}
          onMatchConnect={onMatchConnect}
          onToggleJoinCommunity={onToggleJoinCommunity}
          onOpenCommunity={onOpenCommunity}
          onJoinChallenge={onJoinChallenge}
          onTuneInterests={onTuneInterests}
          onSearchCreator={onSearchCreator}
        />
      ) : (
        <DiscoverVideoLounge
          standalone
          candidates={matchCandidates}
          unreadCount={unreadCount}
          pendingFriendRequestsCount={pendingFriendRequestsCount}
          userInitials={userInitials}
          giftsVisible={giftsVisible}
          isSignedIn={isSignedIn}
          termsAccepted={termsAccepted}
          userUid={userUid}
          availableCoins={availableCoins}
          premiumState={premiumState}
          getAuthToken={getAuthToken}
          onConsumeDiscoverBoost={onConsumeDiscoverBoost}
          onOpenPremium={onOpenPremium}
          onSpendDiscoverCoins={onSpendDiscoverCoins}
          onRequestSignIn={onRequestSignIn}
          onOpenSection={onOpenSection}
          onOpenWallet={() => onOpenSection('wallet')}
          onOpenNotifications={onOpenNotifications}
          onSendGiftToCreator={onSendGiftToCreator}
          onMatchConnect={onMatchConnect}
        />
      )}
    </section>
  );
}
