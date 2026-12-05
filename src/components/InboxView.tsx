import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  FileText,
  Flag,
  Image as ImageIcon,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Plus,
  Search,
  Send,
  ShieldBan,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  AppSection,
  DirectMessageItem,
  DirectMessageThread,
  InboxNotification,
  UserProfile,
  UserSubscriptionState,
} from '../types/vybe';
import { getInitials } from '../utils/formatters';
import { CREATOR_MEDIA } from '../assets/creatorMedia';
import { SponsoredPlacementCard } from './SponsoredPlacementCard';
import { VybePremiumBadge } from './VybePremiumBadge';
import { StatusCreator, WhatsAppStatusRow } from './WhatsAppStatusRow';

interface InboxViewProps {
  user: UserProfile;
  notifications: InboxNotification[];
  threads: DirectMessageThread[];
  giftsVisible?: boolean;
  premiumState?: UserSubscriptionState | null;
  getAuthToken?: () => Promise<string | null>;
  onOpenPremium?: () => void;
  onNavigateSection?: (section: AppSection) => void;
  onMarkAllRead: () => void;
  onSendDirectMessage: (
    threadId: string,
    text: string,
    messageType: DirectMessageItem['messageType']
  ) => void;
  onMarkThreadRead: (threadId: string) => void;
  onBlockThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onReportThread: (handle: string) => void;
  onOpenCreate: () => void;
  onOpenMatch: () => void;
  requestedDrawerMode?: { mode: 'none' | 'activity' | 'system'; seq: number };
  systemPermission?: NotificationPermission | 'unsupported';
  onSyncSystemNotifications?: () => void;
}

const INITIAL_STATUS_CREATORS: StatusCreator[] = [
  {
    id: 'story-zuri',
    threadId: 'dm-zuri',
    name: 'Zuri Decks',
    handle: '@zuri_decks',
    avatar: CREATOR_MEDIA.zuriRooftop,
    slides: [
      {
        id: 'slide-zuri-1',
        url: CREATOR_MEDIA.zuriRooftop,
        type: 'image',
        caption: 'Dropping 114 BPM Maboneng log-drum set tonight!',
        createdAt: Date.now() - 45 * 60 * 1000,
        viewed: false,
      },
    ],
  },
  {
    id: 'story-kairo',
    threadId: 'dm-kairo',
    name: 'DJ Kairo',
    handle: '@dj_kairo_nbo',
    avatar: CREATOR_MEDIA.nairobiSkyline,
    slides: [
      {
        id: 'slide-kairo-1',
        url: CREATOR_MEDIA.nairobiSkyline,
        type: 'image',
        caption: 'Nairobi skyline rooftop stream live soon.',
        createdAt: Date.now() - 90 * 60 * 1000,
        viewed: false,
      },
    ],
  },
  {
    id: 'story-tobi',
    threadId: 'dm-tobi',
    name: 'Tobi Waves',
    handle: '@tobiwaves',
    avatar: CREATOR_MEDIA.tobiStudio,
    slides: [
      {
        id: 'slide-tobi-1',
        url: CREATOR_MEDIA.tobiStudio,
        type: 'image',
        caption: 'Cooked a fresh Afro-synth bounce in the studio 🎹',
        createdAt: Date.now() - 2 * 60 * 60 * 1000,
        viewed: false,
      },
    ],
  },
  {
    id: 'story-mila',
    threadId: 'dm-mila',
    name: 'Mila Solaire',
    handle: '@milasolaire',
    avatar: CREATOR_MEDIA.milaArtStudio,
    slides: [
      {
        id: 'slide-mila-1',
        url: CREATOR_MEDIA.milaArtStudio,
        type: 'image',
        caption: 'Speedpainting Afrofuturist portraits all afternoon.',
        createdAt: Date.now() - 3 * 60 * 60 * 1000,
        viewed: false,
      },
    ],
  },
];

export function InboxView({
  user,
  notifications,
  threads,
  giftsVisible = false,
  premiumState = null,
  getAuthToken,
  onOpenPremium,
  onNavigateSection,
  onMarkAllRead,
  onSendDirectMessage,
  onMarkThreadRead,
  onBlockThread,
  onDeleteThread,
  onReportThread,
  onOpenCreate,
  onOpenMatch,
  requestedDrawerMode,
  systemPermission = 'default',
  onSyncSystemNotifications,
}: InboxViewProps) {
  const isAdFree = Boolean(premiumState?.entitlements?.adFree);
  const isPremiumActive = Boolean(premiumState?.entitlements?.isActive);
  const showPremiumBadge =
    isPremiumActive && premiumState?.preferences?.showBadge !== false;
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [deleteTargetThread, setDeleteTargetThread] =
    useState<DirectMessageThread | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [drawerMode, setDrawerMode] = useState<'none' | 'activity' | 'system'>(
    requestedDrawerMode?.mode ?? 'none'
  );

  useEffect(() => {
    if (!requestedDrawerMode) return;
    setSelectedThreadId(null);
    setDrawerMode(requestedDrawerMode.mode);
  }, [requestedDrawerMode?.seq, requestedDrawerMode?.mode]);
  const [threadFilter, setThreadFilter] = useState<'all' | 'groups' | 'requests'>(
    'all'
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [activeStatusOnline, setActiveStatusOnline] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [callMenuOpen, setCallMenuOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<{
    mode: 'audio' | 'video';
    thread: DirectMessageThread;
    status: 'calling' | 'connected';
    durationSec: number;
  } | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [callCameraOn, setCallCameraOn] = useState(true);
  const [callSpeakerOn, setCallSpeakerOn] = useState(true);
  const [callHasVideoStream, setCallHasVideoStream] = useState(false);
  const callStreamRef = useRef<MediaStream | null>(null);
  const localCallVideoRef = useRef<HTMLVideoElement | null>(null);

  const stopCallMedia = () => {
    if (callStreamRef.current) {
      callStreamRef.current.getTracks().forEach((t) => t.stop());
      callStreamRef.current = null;
    }
    if (localCallVideoRef.current) {
      localCallVideoRef.current.srcObject = null;
    }
    setCallHasVideoStream(false);
  };

  useEffect(() => {
    return () => {
      stopCallMedia();
    };
  }, []);

  useEffect(() => {
    if (!activeCall) return;
    const connectTimer = window.setTimeout(() => {
      setActiveCall((prev) =>
        prev ? { ...prev, status: 'connected' } : prev
      );
    }, 1600);
    return () => window.clearTimeout(connectTimer);
  }, [activeCall?.thread.id, activeCall?.mode]);

  useEffect(() => {
    if (!activeCall || activeCall.status !== 'connected') return;
    const interval = window.setInterval(() => {
      setActiveCall((prev) =>
        prev && prev.status === 'connected'
          ? { ...prev, durationSec: prev.durationSec + 1 }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall?.status]);

  useEffect(() => {
    if (
      activeCall?.mode === 'video' &&
      callCameraOn &&
      callStreamRef.current &&
      localCallVideoRef.current
    ) {
      localCallVideoRef.current.srcObject = callStreamRef.current;
    }
  }, [activeCall?.mode, callCameraOn, callHasVideoStream]);

  const startCall = async (
    mode: 'audio' | 'video',
    thread: DirectMessageThread
  ) => {
    setCallMenuOpen(false);
    setCallMuted(false);
    setCallCameraOn(mode === 'video');
    setCallSpeakerOn(true);
    setActiveCall({
      mode,
      thread,
      status: 'calling',
      durationSec: 0,
    });

    stopCallMedia();
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: mode === 'video' ? { facingMode: 'user' } : false,
          });
        } catch {
          if (mode !== 'video') throw new Error('Audio unavailable');
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: 'user' },
          });
        }
        callStreamRef.current = stream;
        if (mode === 'video' && stream.getVideoTracks().length > 0) {
          setCallHasVideoStream(true);
          if (localCallVideoRef.current) {
            localCallVideoRef.current.srcObject = stream;
          }
        }
      } catch {
        setCallHasVideoStream(false);
      }
    }
  };

  const toggleCallMute = () => {
    setCallMuted((prev) => {
      const next = !prev;
      callStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  };

  const toggleCallCamera = async () => {
    if (!activeCall) return;
    if (activeCall.mode === 'audio') {
      await startCall('video', activeCall.thread);
      return;
    }
    setCallCameraOn((prev) => {
      const next = !prev;
      callStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      return next;
    });
  };

  const endCall = () => {
    if (!activeCall) return;
    const { mode, thread, durationSec, status } = activeCall;
    stopCallMedia();
    setActiveCall(null);
    const mins = Math.floor(durationSec / 60);
    const secs = String(durationSec % 60).padStart(2, '0');
    const summary =
      status === 'connected'
        ? `${mode === 'video' ? '📹 Video call' : '📞 Audio call'} · ${mins}:${secs}`
        : `${mode === 'video' ? '📹 Video call' : '📞 Audio call'} ended`;
    onSendDirectMessage(thread.id, summary, 'text');
  };

  const activeThread = threads.find((t) => t.id === selectedThreadId) ?? null;

  const socialActivity = notifications.filter(
    (n) => n.category === 'social' || (giftsVisible && n.category === 'gift')
  );
  const systemNotifs = notifications.filter(
    (n) => n.category === 'system' || n.category === 'security'
  );

  const latestActivity = socialActivity[0];
  const hasUnreadActivity = socialActivity.some((n) => n.unread);
  const latestSystem = systemNotifs[0];
  const hasUnreadSystem = systemNotifs.some((n) => n.unread);

  const q = searchQuery.trim().toLowerCase();
  const visibleThreads = threads.filter((t) => {
    const matchesTab =
      threadFilter === 'groups'
        ? Boolean(t.isGroup)
        : threadFilter === 'requests'
        ? Boolean(t.isRequest)
        : q
        ? true
        : !t.isRequest;
    const matchesQuery =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.handle.toLowerCase().includes(q) ||
      t.preview.toLowerCase().includes(q) ||
      t.messages.some((m) => m.text.toLowerCase().includes(q));
    return matchesTab && matchesQuery;
  });

  const handleRunSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchInputRef.current?.focus();
      setSearchFeedback('Type a name, @handle, or message keyword to search.');
      return;
    }
    searchInputRef.current?.blur();
    setSearchFeedback(
      `${visibleThreads.length} ${
        visibleThreads.length === 1 ? 'conversation' : 'conversations'
      } matched "${trimmed}"`
    );
  };

  const handleOpenThread = (threadId: string) => {
    setDrawerMode('none');
    setSelectedThreadId(threadId);
    onMarkThreadRead(threadId);
  };

  const startThreadLongPress = (thread: DirectMessageThread) => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setDeleteTargetThread(thread);
    }, 550);
  };

  const cancelThreadLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleWaveHi = (e: React.MouseEvent, thread: DirectMessageThread) => {
    e.stopPropagation();
    onSendDirectMessage(
      thread.id,
      `👋 Hey ${thread.name.split(' ')[0]}! Excited to connect on VYBE CONNECT.`,
      'text'
    );
    handleOpenThread(thread.id);
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !activeThread) return;
    onSendDirectMessage(activeThread.id, trimmed, 'text');
    setReplyText('');
  };

  const handleQuickAttachment = (kind: 'voice' | 'image' | 'file') => {
    if (!activeThread) return;
    const labels: Record<'voice' | 'image' | 'file', string> = {
      voice: 'Voice note (0:14) — Nairobi session audio memo',
      image: 'Shared studio snapshot.jpg',
      file: 'Project_Stems_Pack.zip',
    };
    onSendDirectMessage(activeThread.id, labels[kind], kind);
  };

  /* 1. ACTIVE CHAT ROOM VIEW */
  if (activeThread) {
    return (
      <section className="w-full h-full bg-obsidian flex flex-col">
        <div className="max-w-3xl w-full mx-auto h-full flex flex-col bg-obsidian lg:border-x lg:border-white/10">
          {/* Chat Header */}
          <header className="shrink-0 px-4 py-3 bg-surface/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedThreadId(null)}
                aria-label="Back to Inbox"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="relative w-10 h-10 rounded-full shrink-0">
                {activeThread.avatarUrl ? (
                  <img
                    src={activeThread.avatarUrl}
                    alt={activeThread.name}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full rounded-full vybe-gradient-bg p-0.5">
                    <div className="w-full h-full rounded-full bg-card flex items-center justify-center text-xs font-bold text-white">
                      {activeThread.isGroup ? (
                        <Users className="w-4 h-4 text-vybeCyan" />
                      ) : (
                        activeThread.initials
                      )}
                    </div>
                  </div>
                )}
                {activeThread.isOnline && (
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-vybeCyan border-2 border-surface" />
                )}
              </div>

              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">
                  {activeThread.name}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {activeThread.isOnline ? 'Active now · ' : ''}
                  {activeThread.handle}
                </div>
              </div>
            </div>

            <div className="relative flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setCallMenuOpen((o) => !o)}
                aria-label={`Call ${activeThread.name}`}
                title="Audio or Video call"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                  callMenuOpen
                    ? 'bg-vybePurple text-white'
                    : 'hover:bg-white/10 text-zinc-200 hover:text-vybeCyan'
                }`}
              >
                <Smartphone className="w-4.5 h-4.5" />
              </button>

              {callMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setCallMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-11 z-40 w-48 rounded-2xl bg-surface border border-white/15 shadow-2xl p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => void startCall('audio', activeThread)}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-xs font-bold text-white cursor-pointer transition"
                    >
                      <span className="w-7 h-7 rounded-full bg-vybeCyan/15 text-vybeCyan flex items-center justify-center shrink-0">
                        <Phone className="w-3.5 h-3.5" />
                      </span>
                      <span>Audio Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void startCall('video', activeThread)}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-2.5 text-left text-xs font-bold text-white cursor-pointer transition"
                    >
                      <span className="w-7 h-7 rounded-full bg-vybeCyan/15 text-vybeCyan flex items-center justify-center shrink-0">
                        <Video className="w-3.5 h-3.5" />
                      </span>
                      <span>Video Call</span>
                    </button>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => onReportThread(activeThread.handle)}
                aria-label={`Report ${activeThread.handle}`}
                title="Report user"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-vybeCyan cursor-pointer"
              >
                <Flag className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onBlockThread(activeThread.id);
                  setSelectedThreadId(null);
                }}
                aria-label={`Block ${activeThread.handle}`}
                title="Block user"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-red-400 cursor-pointer"
              >
                <ShieldBan className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
            {activeThread.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <div className="text-4xl mb-2">👋</div>
                <div className="text-sm font-bold text-white">
                  Say hi to {activeThread.name}
                </div>
                <p className="text-xs text-zinc-400 mt-1 max-w-[240px]">
                  Start a text, voice note, or media conversation.
                </p>
              </div>
            ) : (
              activeThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.isMe ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`px-3.5 py-2.5 rounded-2xl max-w-[82%] text-xs leading-relaxed ${
                      msg.isMe
                        ? 'bg-vybePurple text-white font-semibold shadow-[0_4px_18px_rgba(160,32,240,0.28)]'
                        : 'bg-card border border-white/10 text-zinc-100'
                    }`}
                  >
                    {activeThread.isGroup && !msg.isMe && (
                      <div className="text-[10px] font-bold text-vybeCyan mb-0.5">
                        {msg.sender}
                      </div>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      {msg.messageType === 'voice' && (
                        <Mic className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {msg.messageType === 'image' && (
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {msg.messageType === 'file' && (
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{msg.text}</span>
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-500 mt-1 px-1">
                    {msg.time}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Composer Dock */}
          <div className="shrink-0 p-3 border-t border-white/10 bg-surface space-y-2 pb-4 lg:pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleQuickAttachment('voice')}
                className="px-2.5 py-1 rounded-full bg-card border border-white/10 text-[11px] text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Mic className="w-3 h-3 text-vybeCyan" />
                <span>Voice</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickAttachment('image')}
                className="px-2.5 py-1 rounded-full bg-card border border-white/10 text-[11px] text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <ImageIcon className="w-3 h-3 text-vybeCyan" />
                <span>Photo</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickAttachment('file')}
                className="px-2.5 py-1 rounded-full bg-card border border-white/10 text-[11px] text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3 h-3 text-vybeCyan" />
                <span>File</span>
              </button>
            </div>

            <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenCreate}
                aria-label="Open camera"
                className="w-9 h-9 rounded-full bg-card border border-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan cursor-pointer shrink-0"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Message ${activeThread.name}...`}
                className="flex-1 bg-card border border-white/10 rounded-full px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="min-h-[38px] px-4 rounded-full bg-vybePurple text-white font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer hover:brightness-110 transition shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Active Audio / Video Call Overlay */}
        {activeCall && (
          <div
            className="fixed inset-0 z-50 bg-obsidian/95 backdrop-blur-xl flex flex-col justify-between p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeCall.mode === 'video' ? 'Video' : 'Audio'} call with ${activeCall.thread.name}`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-white/10 text-[11px] font-bold text-vybeCyan">
                {activeCall.mode === 'video' ? (
                  <Video className="w-3.5 h-3.5" />
                ) : (
                  <Phone className="w-3.5 h-3.5" />
                )}
                <span>
                  {activeCall.mode === 'video' ? 'Video Call' : 'Audio Call'}
                </span>
              </span>
              <span className="text-xs font-mono tabular-nums text-zinc-300">
                {activeCall.status === 'calling'
                  ? 'Ringing...'
                  : `${Math.floor(activeCall.durationSec / 60)}:${String(
                      activeCall.durationSec % 60
                    ).padStart(2, '0')}`}
              </span>
            </div>

            <div className="relative flex-1 my-6 rounded-3xl overflow-hidden bg-gradient-to-b from-card via-surface to-obsidian border border-white/10 flex flex-col items-center justify-center p-6 text-center">
              <div className="relative mb-4">
                <div
                  className={`w-28 h-28 rounded-full p-1 vybe-gradient-bg ${
                    activeCall.status === 'calling' ? 'animate-pulse' : ''
                  }`}
                >
                  {activeCall.thread.avatarUrl ? (
                    <img
                      src={activeCall.thread.avatarUrl}
                      alt={activeCall.thread.name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-card flex items-center justify-center font-display font-extrabold text-2xl text-white">
                      {activeCall.thread.initials}
                    </div>
                  )}
                </div>
              </div>

              <h2 className="font-display font-extrabold text-xl text-white">
                {activeCall.thread.name}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {activeCall.status === 'calling'
                  ? `Connecting ${activeCall.mode} call...`
                  : `${activeCall.thread.handle} · Encrypted Vybe Call`}
              </p>

              {/* Local Self-View PIP during Video Call */}
              {activeCall.mode === 'video' && callCameraOn && (
                <div className="absolute bottom-4 right-4 w-28 h-40 rounded-2xl overflow-hidden bg-black/80 border border-white/20 shadow-2xl flex items-center justify-center">
                  {callHasVideoStream ? (
                    <video
                      ref={localCallVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  ) : (
                    <div className="text-[11px] font-bold text-zinc-400 px-2">
                      Camera Preview
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-4 pb-2">
              <button
                type="button"
                onClick={toggleCallMute}
                aria-label={callMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                  callMuted
                    ? 'bg-white text-obsidian'
                    : 'bg-white/12 text-white hover:bg-white/20'
                }`}
              >
                {callMuted ? (
                  <MicOff className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void toggleCallCamera()}
                aria-label={
                  activeCall.mode === 'video' && callCameraOn
                    ? 'Turn camera off'
                    : 'Turn camera on'
                }
                className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                  activeCall.mode === 'video' && callCameraOn
                    ? 'bg-white/12 text-white hover:bg-white/20'
                    : 'bg-white text-obsidian'
                }`}
              >
                {activeCall.mode === 'video' && callCameraOn ? (
                  <Video className="w-5 h-5" />
                ) : (
                  <VideoOff className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setCallSpeakerOn((s) => !s)}
                aria-label="Toggle speaker"
                className={`w-13 h-13 rounded-full flex items-center justify-center transition cursor-pointer ${
                  callSpeakerOn
                    ? 'bg-vybeCyan/20 text-vybeCyan border border-vybeCyan/40'
                    : 'bg-white/12 text-zinc-300'
                }`}
              >
                <Volume2 className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={endCall}
                aria-label="End call"
                className="w-15 h-13 rounded-full bg-rose-500 hover:brightness-110 text-white flex items-center justify-center shadow-[0_0_25px_rgba(244,63,94,0.4)] cursor-pointer transition"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  /* 2. ACTIVITY OR SYSTEM NOTIFICATIONS SUB-VIEW */
  if (drawerMode !== 'none') {
    const items = drawerMode === 'activity' ? socialActivity : systemNotifs;
    return (
      <section className="w-full h-full bg-obsidian overflow-y-auto no-scrollbar pb-24 lg:pb-8">
        <div className="max-w-2xl mx-auto px-4 pt-4">
          <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerMode('none')}
                aria-label="Back to Inbox"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="font-display font-extrabold text-lg text-white">
                {drawerMode === 'activity'
                  ? 'Activity & new followers'
                  : 'System notifications'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-vybeCyan inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark read</span>
            </button>
          </div>

          {drawerMode === 'system' && (
            <div className="mb-4 rounded-2xl border border-vybeCyan/25 bg-card px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">
                  {systemPermission === 'granted'
                    ? 'Device System Notifications Active'
                    : systemPermission === 'denied'
                    ? 'System Alerts Blocked in Browser Settings'
                    : 'Receive System Notifications on Your Device'}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {systemPermission === 'granted'
                    ? 'Live alerts, messages, and platform security updates push to your system.'
                    : 'Allow notifications to receive real-time alerts straight from the system.'}
                </div>
              </div>
              {onSyncSystemNotifications && (
                <button
                  type="button"
                  onClick={onSyncSystemNotifications}
                  className="px-3 py-1.5 min-h-[34px] rounded-xl vybe-gradient-bg text-white text-[11px] font-extrabold shrink-0 cursor-pointer hover:brightness-110 transition"
                >
                  {systemPermission === 'granted' ? 'Sync System' : 'Enable Alerts'}
                </button>
              )}
            </div>
          )}

          <div className="divide-y divide-white/8">
            {items.map((n) => (
              <div
                key={n.id}
                className="py-3.5 flex items-center justify-between gap-3"
              >
                <p
                  className={`text-xs leading-relaxed ${
                    n.unread ? 'text-white font-semibold' : 'text-zinc-400'
                  }`}
                >
                  {n.text}
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-zinc-500 font-mono">
                    {n.time}
                  </span>
                  {n.unread && (
                    <span className="w-2 h-2 rounded-full bg-vybeCyan" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  /* 3. MAIN INBOX LIST */
  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pb-24 lg:pb-8">
      <div className="max-w-2xl mx-auto">
        {/* Top Header: Add Friends | Inbox ● ▾ | Search */}
        <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md px-4 pt-3.5 pb-2.5 flex items-center justify-between border-b border-white/5">
          <button
            type="button"
            onClick={onOpenMatch}
            aria-label="Find friends and creators"
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white hover:text-vybeCyan transition cursor-pointer"
          >
            <UserPlus className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveStatusOnline((s) => !s)}
            className="flex items-center gap-2 cursor-pointer group"
            title="Toggle active status"
          >
            <span className="font-display font-extrabold text-lg text-white">
              Inbox
            </span>
            {showPremiumBadge && (
              <VybePremiumBadge active={isPremiumActive} showBadge size="xs" />
            )}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-card border border-white/10">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  activeStatusOnline ? 'bg-vybeCyan' : 'bg-zinc-500'
                }`}
              />
              <ChevronDown className="w-3 h-3 text-zinc-300" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (searchOpen) {
                setSearchOpen(false);
                setSearchQuery('');
                setSearchFeedback(null);
              } else {
                setSearchOpen(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 40);
              }
            }}
            aria-label={searchOpen ? 'Close search' : 'Open search'}
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            {searchOpen ? (
              <X className="w-5 h-5 text-zinc-300" />
            ) : (
              <Search className="w-5 h-5" />
            )}
          </button>
        </header>

        {/* Expandable Search & Thread Filter Bar */}
        {searchOpen && (
          <div className="px-4 pb-3 space-y-2.5">
            <form onSubmit={handleRunSearch} className="relative flex items-center">
              <input
                ref={searchInputRef}
                type="text"
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFeedback(null);
                }}
                placeholder="Search chats, creators, or messages..."
                className="w-full bg-card border border-white/15 focus:border-vybeCyan rounded-xl py-2.5 pl-4 pr-12 text-xs text-white placeholder-zinc-500 focus:outline-none transition"
              />
              <button
                type="submit"
                aria-label="Search messages and creators"
                title="Search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-vybePurple/20 hover:bg-vybePurple text-vybeCyan hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {searchFeedback && (
              <div className="flex items-center justify-between text-[11px] text-vybeCyan px-1">
                <span>{searchFeedback}</span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchFeedback(null);
                      searchInputRef.current?.focus();
                    }}
                    className="text-zinc-400 hover:text-white underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              {[
                { id: 'all' as const, label: 'All Chats' },
                { id: 'groups' as const, label: 'Groups' },
                { id: 'requests' as const, label: 'Requests' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setThreadFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${
                    threadFilter === tab.id
                      ? 'bg-vybePurple text-white font-bold'
                      : 'bg-card border border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Horizontal Stories / "What's up?" Tray (Hidden while actively searching so results appear immediately) */}
        {!(searchOpen && q) && (
        <>
        <WhatsAppStatusRow
          currentUser={{
            name: user.name,
            initials: getInitials(user.name),
            avatarUrl: user.avatarUrl,
          }}
          initialCreators={INITIAL_STATUS_CREATORS}
          onSendReply={(creator, text) => {
            if (creator.threadId) {
              onSendDirectMessage(creator.threadId, text, 'text');
              handleOpenThread(creator.threadId);
            }
          }}
        />

        {/* Pinned Activity & System Notification Rows (Matches Screenshot) */}
        <div className="px-4 space-y-1">
          <button
            type="button"
            onClick={() => setDrawerMode('activity')}
            className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-2xl px-1 transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-full vybe-gradient-bg flex items-center justify-center text-white shrink-0 shadow-[0_0_16px_rgba(160,32,240,0.3)]">
                <Zap className="w-6 h-6 fill-white" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-white truncate">
                  Activity &amp; new followers
                </div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">
                  {latestActivity
                    ? latestActivity.text
                    : giftsVisible
                    ? 'Likes, follows & virtual gifts'
                    : 'Likes, follows & replies'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasUnreadActivity && (
                <span className="w-2 h-2 rounded-full bg-vybeCyan" />
              )}
              <ChevronRight className="w-4 h-4 text-zinc-600" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDrawerMode('system')}
            className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] rounded-2xl px-1 transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-full bg-card border border-vybeCyan/30 flex items-center justify-center text-vybeCyan shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-white truncate">
                  System notifications
                </div>
                <div className="text-xs text-zinc-400 truncate mt-0.5">
                  {latestSystem
                    ? latestSystem.text
                    : 'Security alerts, account updates & system messages'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasUnreadSystem && (
                <span className="w-2 h-2 rounded-full bg-vybeCyan" />
              )}
              <ChevronRight className="w-4 h-4 text-zinc-600" />
            </div>
          </button>
        </div>
        </>
        )}

        {!isAdFree && (
          <SponsoredPlacementCard
            surface="chat"
            adFree={isAdFree}
            getAuthToken={getAuthToken}
            onUpgrade={onOpenPremium}
            onAction={(a) => onNavigateSection?.(a as AppSection)}
            className="mx-4 mt-1 mb-2"
          />
        )}

        {/* Conversations List (Matches Screenshot Rows) */}
        <div className="px-4 mt-1 space-y-1">
          {visibleThreads.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No conversations found.
            </div>
          ) : (
            visibleThreads.map((thread) => (
              <div
                key={thread.id}
                onClick={() => {
                  if (longPressTriggeredRef.current) {
                    longPressTriggeredRef.current = false;
                    return;
                  }
                  handleOpenThread(thread.id);
                }}
                onTouchStart={() => startThreadLongPress(thread)}
                onTouchEnd={cancelThreadLongPress}
                onTouchMove={cancelThreadLongPress}
                onTouchCancel={cancelThreadLongPress}
                onMouseDown={() => startThreadLongPress(thread)}
                onMouseUp={cancelThreadLongPress}
                onMouseLeave={cancelThreadLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelThreadLongPress();
                  setDeleteTargetThread(thread);
                }}
                role="button"
                tabIndex={0}
                title="Tap to open · Hold to delete"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenThread(thread.id);
                  }
                }}
                className="w-full py-2.5 px-1 rounded-2xl hover:bg-white/[0.03] active:bg-white/[0.06] flex items-center justify-between gap-3 transition cursor-pointer select-none"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Avatar + Online Green Dot */}
                  <div className="relative w-12 h-12 rounded-full shrink-0">
                    {thread.avatarUrl ? (
                      <img
                        src={thread.avatarUrl}
                        alt={thread.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-card border border-white/10 flex items-center justify-center text-xs font-bold text-white">
                        {thread.isGroup ? (
                          <Users className="w-5 h-5 text-vybeCyan" />
                        ) : (
                          thread.initials
                        )}
                      </div>
                    )}
                    {thread.isOnline && (
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-vybeCyan border-[2.5px] border-obsidian"
                      />
                    )}
                  </div>

                  {/* Contact Name & Preview */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[15px] truncate ${
                          thread.unread
                            ? 'font-bold text-white'
                            : 'font-semibold text-zinc-100'
                        }`}
                      >
                        {thread.name}
                      </span>
                      {thread.isGroup && (
                        <span className="text-[10px] text-vybeCyan font-semibold">
                          Group
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs truncate mt-0.5 ${
                        thread.unread ? 'text-zinc-200 font-medium' : 'text-zinc-400'
                      }`}
                    >
                      {thread.preview}
                      {thread.time && !thread.needsWave ? ` · ${thread.time}` : ''}
                    </p>
                  </div>
                </div>

                {/* Right Quick Action: Say Hi Wave OR Camera */}
                <div className="flex items-center gap-2 shrink-0">
                  {thread.needsWave ? (
                    <button
                      type="button"
                      onClick={(e) => handleWaveHi(e, thread)}
                      aria-label={`Say hi to ${thread.name}`}
                      title="Say hi"
                      className="w-10 h-10 rounded-full bg-card border border-white/10 hover:border-vybeCyan/50 hover:bg-surface flex items-center justify-center text-lg transition cursor-pointer"
                    >
                      👋
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenCreate();
                      }}
                      aria-label={`Send photo or video to ${thread.name}`}
                      title="Open Camera"
                      className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 hover:text-vybeCyan transition cursor-pointer"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Long-Press Delete Chat Confirmation Modal */}
      {deleteTargetThread && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete chat confirmation"
          onClick={() => setDeleteTargetThread(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-surface border border-white/15 p-5 shadow-2xl animate-slide-up space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-extrabold text-sm text-white truncate">
                  Delete chat with {deleteTargetThread.name}?
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  This removes the conversation from your Inbox.
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTargetThread(null)}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTargetThread.id;
                  setDeleteTargetThread(null);
                  onDeleteThread(id);
                }}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-rose-500 hover:brightness-110 text-xs font-extrabold text-white cursor-pointer transition"
              >
                Delete Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
