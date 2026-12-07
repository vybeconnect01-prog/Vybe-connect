import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Check,
  ChevronDown,
  Coins,
  Crown,
  Eye,
  Gamepad2,
  Gem,
  Gift,
  ImagePlus,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Send,
  Sliders,
  Sparkles,
  Timer,
  UserX,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  VISUAL_FILTER_CATEGORIES,
  VISUAL_FILTER_PRESETS,
  VisualFilterCategory,
} from '../data/filterPresets';
import {
  COMMUNITY_CATEGORIES,
  SOUNDTRACK_OPTIONS,
  VIBE_THEMES,
} from '../data/seedData';
import { INITIAL_GIFT_CATALOGUE } from '../data/giftCatalogue';
import { useLiveWebRTC } from '../hooks/useLiveWebRTC';
import { uploadMediaWithFallback } from '../lib/mediaUpload';
import { GiftTier, LiveChatMessage, LivePoll, StoredPlatformSound } from '../types/vybe';
import { HashtagSelector } from './HashtagSelector';
import { MotionCanvas } from './MotionCanvas';
import { VybeLiveArcade } from './VybeLiveArcade';

type CaptureDurationMode = '10m' | '60s' | '15s' | 'PHOTO' | 'TEXT';

interface SelectedStudioSound {
  id?: string;
  title: string;
  label: string;
  artist?: string;
  audioUrl?: string;
  durationSec?: number;
}

interface CameraCreateStudioProps {
  open: boolean;
  canAutoActivateCamera?: boolean;
  prefillTag: string;
  preselectedSound?: SelectedStudioSound | null;
  storedSounds?: StoredPlatformSound[];
  userHandle: string;
  uid?: string | null;
  getAuthToken?: () => Promise<string | null>;
  ws?: WebSocket | null;
  coins?: number;
  giftsVisible?: boolean;
  giftCatalog?: GiftTier[];
  liveViewerCount?: number;
  liveDiamonds?: number;
  liveMessages?: LiveChatMessage[];
  onSendLiveChat?: (text: string) => void;
  onModerateLiveUser?: (action: 'mute' | 'kick', targetHandle: string) => void;
  onGoLiveStart?: (title: string, category: string, allowGifts: boolean) => void;
  onGoLiveEnd?: () => void;
  onOpenGiftTray?: (recipientHandle: string, isLive: boolean) => void;
  onSendQuickGift?: (recipientHandle: string, giftId: string, isLive: boolean) => void;
  onOpenTopUp?: () => void;
  onUploadPhoneMusic?: (file: File) => string | undefined;
  customSounds?: string[];
  createPremiumTools?: boolean;
  onOpenPremium?: () => void;
  onClose: () => void;
  onPublish: (payload: {
    caption: string;
    sound: string;
    soundId?: string;
    soundStartSec?: number;
    soundEndSec?: number;
    videoVolume?: number;
    musicVolume?: number;
    category: string;
    themeIndex: number;
    mediaUrl?: string;
    posterUrl?: string;
    mediaType?: 'image' | 'video';
    asDraft?: boolean;
  }) => void;
}

const FILTER_PRESETS = VISUAL_FILTER_PRESETS;

export function CameraCreateStudio({
  open,
  canAutoActivateCamera = true,
  prefillTag,
  preselectedSound = null,
  storedSounds = [],
  userHandle,
  uid = null,
  getAuthToken,
  ws = null,
  coins = 0,
  giftsVisible = false,
  giftCatalog = INITIAL_GIFT_CATALOGUE,
  liveViewerCount = 1,
  liveDiamonds = 0,
  liveMessages = [],
  onSendLiveChat,
  onModerateLiveUser,
  onGoLiveStart,
  onGoLiveEnd,
  onOpenGiftTray,
  onSendQuickGift,
  onOpenTopUp,
  onUploadPhoneMusic,
  customSounds = [],
  createPremiumTools = false,
  onOpenPremium,
  onClose,
  onPublish,
}: CameraCreateStudioProps) {
  const liveQuickGifts = giftCatalog.filter((g) => g.active).slice(0, 5);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const composerVideoRef = useRef<HTMLVideoElement | null>(null);
  const studioAudioRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const selectedFileRef = useRef<File | Blob | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioUploadInputRef = useRef<HTMLInputElement | null>(null);

  const [bottomTab, setBottomTab] = useState<'camera' | 'create' | 'live'>('camera');
  const [liveTitle, setLiveTitle] = useState('Late Night Creator Session & Live Q&A');
  const [liveAllowGifts, setLiveAllowGifts] = useState(true);
  const [isLiveBroadcasting, setIsLiveBroadcasting] = useState(false);
  const [liveCountdown, setLiveCountdown] = useState<number | null>(null);
  const liveCountdownTimerRef = useRef<number | null>(null);
  const [liveElapsedSec, setLiveElapsedSec] = useState(0);
  const [liveChatInput, setLiveChatInput] = useState('');
  const [liveEndedSummary, setLiveEndedSummary] = useState<{
    duration: string;
    viewers: number;
  } | null>(null);
  const [captureMode, setCaptureMode] = useState<CaptureDurationMode>('PHOTO');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);

  const [flashOn, setFlashOn] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [timerSec, setTimerSec] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [expandedFrame, setExpandedFrame] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [soundSheetOpen, setSoundSheetOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);

  const [filterIdx, setFilterIdx] = useState(0);
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState<VisualFilterCategory>('All');
  const [studioPremiumFrame, setStudioPremiumFrame] = useState(false);
  const [selectedSound, setSelectedSound] = useState<string>(() => preselectedSound?.label || '');
  const [selectedSoundMeta, setSelectedSoundMeta] = useState<SelectedStudioSound | null>(
    () => preselectedSound || null
  );
  const [musicStartSec, setMusicStartSec] = useState<number>(0);
  const [videoVolume, setVideoVolume] = useState<number>(0.75);
  const [musicVolume, setMusicVolume] = useState<number>(0.85);
  const [studioAudioPlaying, setStudioAudioPlaying] = useState(false);
  const [category, setCategory] = useState<string>(COMMUNITY_CATEGORIES[0]);
  const [caption, setCaption] = useState(
    'Late night Nairobi vibes on VYBE CONNECT #VybeConnect #Amapiano'
  );
  const [textCardCopy, setTextCardCopy] = useState(
    'Drop your vibe today on VYBE CONNECT ✨'
  );

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | undefined>(
    undefined
  );
  const [capturedPosterUrl, setCapturedPosterUrl] = useState<string | undefined>(
    undefined
  );
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [autoUploadReady, setAutoUploadReady] = useState(false);
  const [autoPublishAfterUpload, setAutoPublishAfterUpload] = useState(false);
  const autoPublishRef = useRef(false);
  const autoUploadPromiseRef = useRef<Promise<{ url: string; posterUrl?: string; storageBacked: boolean } | null> | null>(null);
  const autoUploadedResultRef = useRef<{ url: string; posterUrl?: string; storageBacked: boolean } | null>(null);
  const [capturedKind, setCapturedKind] = useState<'photo' | 'video' | 'text' | null>(
    null
  );

  useEffect(() => {
    autoPublishRef.current = autoPublishAfterUpload;
  }, [autoPublishAfterUpload]);

  // Live Games & Live Polls for Host
  const [hostArcadeOpen, setHostArcadeOpen] = useState(false);
  const [pollComposerOpen, setPollComposerOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsInput, setPollOptionsInput] = useState(['Yes 🔥', 'No', 'Drop another track']);
  const [activePoll, setActivePoll] = useState<LivePoll | null>(null);

  const { rtcStatus } = useLiveWebRTC({
    ws,
    roomId: 'global-live',
    role: 'host',
    enabled:
      open &&
      bottomTab === 'live' &&
      isLiveBroadcasting &&
      Boolean(streamRef.current),
    localStream: streamRef.current,
  });

  useEffect(() => {
    if (!ws || !open) return;
    const onMsg = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type?: string; payload?: unknown };
        if (msg.type === 'poll:state' && msg.payload) {
          setActivePoll(msg.payload as LivePoll);
        }
      } catch {
        // ignore
      }
    };
    ws.addEventListener('message', onMsg);
    return () => ws.removeEventListener('message', onMsg);
  }, [ws, open]);

  const stopStudioAudio = () => {
    const audio = studioAudioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // ignore
      }
    }
    setStudioAudioPlaying(false);
  };

  // Sync tag prefill & preselected sound when studio opens
  useEffect(() => {
    if (!open) {
      if (liveCountdownTimerRef.current) {
        window.clearInterval(liveCountdownTimerRef.current);
        liveCountdownTimerRef.current = null;
      }
      setLiveCountdown(null);
      stopStudioAudio();
      return;
    }
    setBottomTab('camera');
    setCapturedPreviewUrl(undefined);
    setCapturedPosterUrl(undefined);
    selectedFileRef.current = null;
    autoUploadPromiseRef.current = null;
    autoUploadedResultRef.current = null;
    setAutoUploadReady(false);
    setUploadProgress(null);
    setCapturedKind(null);
    setIsRecording(false);
    setRecordSeconds(0);
    setIsLiveBroadcasting(false);
    setHostArcadeOpen(false);
    setPollComposerOpen(false);
    setSoundSheetOpen(false);
    setCategoryMenuOpen(false);
    if (liveCountdownTimerRef.current) {
      window.clearInterval(liveCountdownTimerRef.current);
      liveCountdownTimerRef.current = null;
    }
    setLiveCountdown(null);
    setLiveElapsedSec(0);
    setLiveEndedSummary(null);
    stopStudioAudio();
    if (preselectedSound) {
      setSelectedSound(preselectedSound.label);
      setSelectedSoundMeta(preselectedSound);
      setMusicStartSec(0);
      setVideoVolume(0.75);
      setMusicVolume(0.85);
    } else {
      setSelectedSoundMeta(null);
      setMusicStartSec(0);
    }
    if (prefillTag) {
      setCaption(`Joining ${prefillTag} on VYBE CONNECT! #VybeConnect`);
    }
  }, [open, prefillTag, preselectedSound]);

  // Keep preview video/music volumes synced and stop studio audio cleanly when hidden/unmounted
  useEffect(() => {
    if (composerVideoRef.current) {
      composerVideoRef.current.volume = Math.max(0, Math.min(1, videoVolume));
    }
  }, [videoVolume, capturedPreviewUrl]);

  useEffect(() => {
    if (studioAudioRef.current) {
      studioAudioRef.current.volume = Math.max(0, Math.min(1, musicVolume));
    }
  }, [musicVolume]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopStudioAudio();
      }
    };
    const onPageHide = () => {
      stopStudioAudio();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      if (liveCountdownTimerRef.current) {
        window.clearInterval(liveCountdownTimerRef.current);
        liveCountdownTimerRef.current = null;
      }
      stopStudioAudio();
    };
  }, []);

  // Live broadcast duration timer
  useEffect(() => {
    if (!isLiveBroadcasting) return;
    const id = window.setInterval(() => {
      setLiveElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLiveBroadcasting]);

  // Manage live Web Camera stream
  useEffect(() => {
    if (
      !open ||
      !canAutoActivateCamera ||
      (bottomTab !== 'camera' && bottomTab !== 'live') ||
      capturedKind !== null ||
      (bottomTab === 'camera' && captureMode === 'TEXT')
    ) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraReady(false);
      return;
    }

    let cancelled = false;
    setCameraFallback(false);

    async function initCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) setCameraFallback(true);
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: !micMuted,
          });
        } catch {
          // If combined audio+video is blocked, automatically activate video-only camera
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraReady(true);
      } catch {
        if (!cancelled) {
          setCameraReady(false);
          setCameraFallback(true);
        }
      }
    }

    void initCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open, canAutoActivateCamera, bottomTab, facingMode, micMuted, capturedKind, captureMode]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return;
    const maxSec = captureMode === '15s' ? 15 : captureMode === '60s' ? 60 : 600;
    const id = window.setInterval(() => {
      setRecordSeconds((s) => {
        if (s + 1 >= maxSec) {
          stopVideoRecording();
          return maxSec;
        }
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording, captureMode]);

  if (!open) return null;

  const activeFilter = FILTER_PRESETS[filterIdx];
  const themeIndex = activeFilter.themeIdx;

  const snapPhotoNow = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.filter = activeFilter.css;
      if (videoRef.current && cameraReady && videoRef.current.videoWidth > 0) {
        const vw = videoRef.current.videoWidth;
        const vh = videoRef.current.videoHeight;
        const targetRatio = 720 / 1280;
        const srcRatio = vw / vh;
        let sx = 0;
        let sy = 0;
        let sw = vw;
        let sh = vh;
        if (srcRatio > targetRatio) {
          sw = vh * targetRatio;
          sx = (vw - sw) / 2;
        } else {
          sh = vw / targetRatio;
          sy = (vh - sh) / 2;
        }
        if (facingMode === 'user') {
          ctx.translate(720, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(videoRef.current, sx, sy, sw, sh, 0, 0, 720, 1280);
      } else {
        const grad = ctx.createLinearGradient(0, 0, 720, 1280);
        grad.addColorStop(0, '#2E1065');
        grad.addColorStop(0.5, '#1E1B4B');
        grad.addColorStop(1, '#6D28D9');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 720, 1280);
      }
      setCapturedPreviewUrl(canvas.toDataURL('image/jpeg', 0.86));
      canvas.toBlob(
        (blob) => {
          if (blob) {
            selectedFileRef.current = blob;
            startAutoUpload(blob, 'photo');
          }
        },
        'image/jpeg',
        0.86
      );
    }
    setCapturedKind('photo');
    setBottomTab('create');
  };

  const startAutoUpload = (fileOrBlob: File | Blob, kind: 'photo' | 'video') => {
    autoUploadedResultRef.current = null;
    setAutoUploadReady(false);
    setUploadProgress(5);

    const job = (async () => {
      try {
        const uploaded = await uploadMediaWithFallback({
          file: fileOrBlob,
          folder: kind === 'video' ? 'videos' : 'images',
          uid,
          getAuthToken,
          fileName:
            fileOrBlob instanceof File
              ? fileOrBlob.name
              : `vybe_${kind}_${Date.now()}.${kind === 'video' ? 'webm' : 'jpg'}`,
          onProgress: (pct) => setUploadProgress(pct),
        });
        autoUploadedResultRef.current = uploaded;
        setCapturedPreviewUrl(uploaded.url);
        if (uploaded.posterUrl) setCapturedPosterUrl(uploaded.posterUrl);
        setAutoUploadReady(true);
        setUploadProgress(null);

        if (autoPublishRef.current) {
          stopStudioAudio();
          onPublish({
            caption:
              caption.trim() || 'Fresh Vybe on VYBE CONNECT #VybeConnect',
            sound: selectedSoundMeta?.label || selectedSound || SOUNDTRACK_OPTIONS[0],
            soundId: selectedSoundMeta?.id,
            soundStartSec: selectedSoundMeta ? musicStartSec : undefined,
            soundEndSec:
              selectedSoundMeta?.durationSec && selectedSoundMeta.durationSec > musicStartSec
                ? Math.min(selectedSoundMeta.durationSec, musicStartSec + 60)
                : undefined,
            videoVolume,
            musicVolume,
            category,
            themeIndex,
            mediaUrl: uploaded.url,
            posterUrl: uploaded.posterUrl,
            mediaType: kind === 'video' ? 'video' : 'image',
            asDraft: false,
          });
        }
        return uploaded;
      } catch {
        setUploadProgress(null);
        return null;
      }
    })();

    autoUploadPromiseRef.current = job;
  };

  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setIsRecording(false);
      setCapturedKind('video');
      setBottomTab('create');
    }
  };

  const startVideoRecording = () => {
    if (streamRef.current && typeof MediaRecorder !== 'undefined') {
      try {
        recordedChunksRef.current = [];
        const recorder = new MediaRecorder(streamRef.current);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          selectedFileRef.current = blob;
          const url = URL.createObjectURL(blob);
          setCapturedPreviewUrl(url);
          setIsRecording(false);
          setCapturedKind('video');
          setBottomTab('create');
          startAutoUpload(blob, 'video');
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecordSeconds(0);
        setIsRecording(true);
        return;
      } catch {
        // Fallback timed studio recording
      }
    }
    setRecordSeconds(0);
    setIsRecording(true);
  };

  const executeShutter = () => {
    if (captureMode === 'TEXT') {
      setCaption(textCardCopy.trim() || caption);
      setCapturedKind('text');
      setBottomTab('create');
      return;
    }

    if (captureMode === 'PHOTO') {
      snapPhotoNow();
      return;
    }

    if (isRecording) {
      stopVideoRecording();
    } else {
      startVideoRecording();
    }
  };

  const handleShutterClick = () => {
    if (isRecording) {
      stopVideoRecording();
      return;
    }
    if (timerSec > 0) {
      let remaining: number = timerSec;
      setCountdown(remaining);
      const tick = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          window.clearInterval(tick);
          setCountdown(null);
          executeShutter();
        } else {
          setCountdown(remaining);
        }
      }, 1000);
      return;
    }
    executeShutter();
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    selectedFileRef.current = file;
    const objectUrl = URL.createObjectURL(file);
    setCapturedPreviewUrl(objectUrl);
    const kind: 'video' | 'photo' = file.type.startsWith('video/') ? 'video' : 'photo';
    setCapturedKind(kind);
    setBottomTab('create');
    startAutoUpload(file, kind);
  };

  const handlePublishWithUpload = async (asDraft: boolean) => {
    let finalMediaUrl = capturedPreviewUrl;
    let finalPosterUrl = capturedPosterUrl;

    if (!asDraft && capturedKind && capturedKind !== 'text') {
      if (autoUploadedResultRef.current) {
        finalMediaUrl = autoUploadedResultRef.current.url;
        if (autoUploadedResultRef.current.posterUrl) {
          finalPosterUrl = autoUploadedResultRef.current.posterUrl;
        }
      } else if (autoUploadPromiseRef.current) {
        const awaited = await autoUploadPromiseRef.current;
        if (awaited) {
          finalMediaUrl = awaited.url;
          if (awaited.posterUrl) finalPosterUrl = awaited.posterUrl;
        }
      } else if (selectedFileRef.current) {
        try {
          setUploadProgress(5);
          const uploaded = await uploadMediaWithFallback({
            file: selectedFileRef.current,
            folder: capturedKind === 'video' ? 'videos' : 'images',
            uid,
            getAuthToken,
            fileName:
              selectedFileRef.current instanceof File
                ? selectedFileRef.current.name
                : `vybe_${capturedKind}_${Date.now()}`,
            onProgress: (pct) => setUploadProgress(pct),
          });
          finalMediaUrl = uploaded.url;
          if (uploaded.posterUrl) finalPosterUrl = uploaded.posterUrl;
        } finally {
          setUploadProgress(null);
        }
      }
    }

    stopStudioAudio();
    onPublish({
      caption:
        caption.trim() ||
        (asDraft ? 'Draft Vybe' : 'Fresh Vybe on VYBE CONNECT #VybeConnect'),
      sound: selectedSoundMeta?.label || selectedSound || SOUNDTRACK_OPTIONS[0],
      soundId: selectedSoundMeta?.id,
      soundStartSec: selectedSoundMeta ? musicStartSec : undefined,
      soundEndSec:
        selectedSoundMeta?.durationSec && selectedSoundMeta.durationSec > musicStartSec
          ? Math.min(selectedSoundMeta.durationSec, musicStartSec + 60)
          : undefined,
      videoVolume,
      musicVolume,
      category,
      themeIndex,
      mediaUrl: finalMediaUrl,
      posterUrl: finalPosterUrl,
      mediaType:
        capturedKind === 'video'
          ? 'video'
          : capturedKind === 'photo'
          ? 'image'
          : undefined,
      asDraft,
    });
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Vybe Camera Studio"
    >
      <div className="relative w-full h-full bg-black flex flex-col overflow-hidden">
        {/* Hidden Gallery File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleGalleryUpload}
          className="hidden"
        />

        {bottomTab === 'camera' && capturedKind === null ? (
          <>
            {/* Full-Screen Camera Viewfinder Stage */}
            <div className="relative w-full h-full overflow-hidden bg-[#121216]">
              {/* Live Camera Video OR Studio Canvas OR Text Mode */}
              {captureMode === 'TEXT' ? (
                <div
                  className="w-full h-full flex flex-col items-center justify-center p-6 text-center"
                  style={{ background: VIBE_THEMES[themeIndex].gradient }}
                >
                  <textarea
                    value={textCardCopy}
                    onChange={(e) => setTextCardCopy(e.target.value)}
                    rows={4}
                    maxLength={180}
                    placeholder="Type your Vybe story or quote..."
                    className="w-full bg-black/35 backdrop-blur-md border border-white/15 rounded-2xl p-4 text-center font-display font-bold text-lg text-white placeholder-zinc-400 focus:outline-none focus:border-vybeCyan resize-none"
                  />
                  <span className="text-[11px] text-white/75 mt-2">
                    Tap the shutter or Create to publish your Text Vybe
                  </span>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ${
                      facingMode === 'user' ? '-scale-x-100' : ''
                    } ${expandedFrame ? 'scale-110' : 'scale-100'} ${
                      cameraReady ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{ filter: activeFilter.css }}
                  />
                  {(!cameraReady || cameraFallback) && (
                    <div
                      className="absolute inset-0"
                      style={{ filter: activeFilter.css }}
                    >
                      <MotionCanvas
                        mode="feed"
                        themeIndex={themeIndex}
                        className="w-full h-full"
                      />
                    </div>
                  )}
                </>
              )}

              {/* Flash Simulated Screen Illumination */}
              {flashOn && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none border-4 border-white/50 bg-white/10"
                />
              )}

              {/* Top Camera Header Overlay: X | Add sound | Flip */}
              <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close camera"
                  className="w-10 h-10 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/60 transition cursor-pointer"
                >
                  <X className="w-6 h-6 stroke-[2.2]" />
                </button>

                <input
                  ref={audioUploadInputRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const formatted =
                      onUploadPhoneMusic?.(file) ||
                      `${file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')} — Phone Upload`;
                    setSelectedSound(formatted);
                    setSoundSheetOpen(false);
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (audioUploadInputRef.current) {
                      audioUploadInputRef.current.value = '';
                      audioUploadInputRef.current.click();
                    } else {
                      setSoundSheetOpen(true);
                    }
                  }}
                  title="Upload music direct from your phone"
                  className="px-4 py-2 min-h-[38px] rounded-full bg-black/50 backdrop-blur-md border border-white/10 flex items-center gap-2 text-xs font-bold text-white hover:bg-black/70 transition cursor-pointer max-w-[200px]"
                >
                  <Music2 className="w-3.5 h-3.5 text-vybeCyan shrink-0" />
                  <span className="truncate">
                    {selectedSound
                      ? selectedSound.split('—')[0].trim()
                      : 'Add sound'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))
                  }
                  aria-label="Flip camera"
                  title="Flip camera"
                  className="w-10 h-10 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/60 transition cursor-pointer"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>

              {/* Camera Fallback Hint (Clean & Unobtrusive) */}
              {cameraFallback && captureMode !== 'TEXT' && (
                <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-[11px] text-zinc-200 whitespace-nowrap">
                  Studio Canvas active · Upload or capture anytime
                </div>
              )}

              {/* Live Recording Timer */}
              {isRecording && (
                <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-mono font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>REC {formatTimer(recordSeconds)}</span>
                </div>
              )}

              {/* Countdown Overlay */}
              {countdown !== null && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 pointer-events-none">
                  <span className="font-display font-extrabold text-7xl text-white drop-shadow-lg animate-ping">
                    {countdown}
                  </span>
                </div>
              )}

              {/* Right Vertical Camera Tools Rail (Matches Screenshot Icons) */}
              <div className="absolute right-3 top-16 z-20 flex flex-col items-center gap-4">
                <button
                  type="button"
                  onClick={() => setFlashOn((f) => !f)}
                  aria-label="Toggle flash"
                  title="Flash"
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer drop-shadow ${
                    flashOn ? 'text-vybeCyan bg-black/45' : 'text-white'
                  }`}
                >
                  <Zap className="w-5 h-5" />
                </button>

                <div className="w-5 h-px bg-white/30" />

                <button
                  type="button"
                  onClick={() =>
                    setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))
                  }
                  aria-label="Timer countdown"
                  title={`Timer: ${timerSec === 0 ? 'Off' : `${timerSec}s`}`}
                  className="relative w-9 h-9 rounded-full flex items-center justify-center text-white drop-shadow cursor-pointer"
                >
                  <Timer className="w-5 h-5" />
                  {timerSec > 0 && (
                    <span className="absolute -bottom-1 -right-1 text-[10px] font-extrabold bg-vybePurple text-white rounded-full px-1">
                      {timerSec}s
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMicMuted((m) => !m)}
                  aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                  title={micMuted ? 'Mic Muted' : 'Mic On'}
                  className="relative w-9 h-9 rounded-full flex items-center justify-center text-white drop-shadow cursor-pointer"
                >
                  {micMuted ? (
                    <MicOff className="w-5 h-5 text-white" />
                  ) : (
                    <Mic className="w-5 h-5 text-white" />
                  )}
                  {micMuted && (
                    <span className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full bg-vybePink border border-black" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedFrame((e) => !e)}
                  aria-label="Toggle zoom framing"
                  title="Expand frame"
                  className={`w-9 h-9 rounded-full flex items-center justify-center drop-shadow cursor-pointer ${
                    expandedFrame ? 'text-vybeCyan' : 'text-white'
                  }`}
                >
                  <Maximize2 className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowMoreOptions((s) => !s)}
                  aria-label="More studio options"
                  title="Category & Filter"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white drop-shadow cursor-pointer"
                >
                  <ChevronDown
                    className={`w-5 h-5 transition-transform ${
                      showMoreOptions ? 'rotate-180 text-vybeCyan' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Quick Category Drawer when Chevron Clicked */}
              {showMoreOptions && (
                <div className="absolute right-14 top-48 z-20 bg-black/85 backdrop-blur-md border border-white/15 rounded-2xl p-3 w-52 space-y-2">
                  <div className="text-[11px] font-bold text-vybeCyan">
                    Filter: {activeFilter.name}
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto no-scrollbar">
                    {COMMUNITY_CATEGORIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setCategory(c);
                          setShowMoreOptions(false);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                          category === c
                            ? 'bg-vybePurple text-white font-bold'
                            : 'bg-zinc-900 border border-white/10 text-zinc-200 hover:border-vybeCyan/50'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Floating Bottom Controls Over Full-Screen Video Stage */}
              <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pt-10 pb-5 flex flex-col gap-3">
                {/* Duration & Capture Modes (10m · 60s · 15s · PHOTO · TEXT) */}
                <div className="flex items-center justify-center gap-2 px-3">
                  {(['10m', '60s', '15s', 'PHOTO', 'TEXT'] as const).map((m) => {
                    const active = captureMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setCaptureMode(m)}
                        className={`px-3 py-1 rounded-full text-xs transition cursor-pointer ${
                          active
                            ? 'bg-white text-black font-extrabold shadow-md'
                            : 'text-white/90 font-semibold hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              {filterTrayOpen && (
                <div className="bg-zinc-950/95 border border-white/10 rounded-2xl p-2.5 space-y-2 animate-slide-up">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-1 overflow-x-auto no-scrollbar">
                      {VISUAL_FILTER_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFilterCategory(cat)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap cursor-pointer transition ${
                            filterCategory === cat
                              ? 'bg-vybePurple text-white'
                              : 'bg-white/8 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!createPremiumTools) {
                            onOpenPremium?.();
                            return;
                          }
                          setStudioPremiumFrame((v) => !v);
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer border transition ${
                          studioPremiumFrame && createPremiumTools
                            ? 'bg-[#A020F0] border-[#C084FC] text-white'
                            : 'bg-black border-[#A020F0]/50 text-[#D8B4FE]'
                        }`}
                      >
                        {createPremiumTools ? (
                          <Crown className="w-3 h-3" />
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                        <span>VYBE+ Frame</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterTrayOpen(false)}
                        aria-label="Close filter tray"
                        className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {FILTER_PRESETS.filter(
                      (f) => filterCategory === 'All' || f.category === filterCategory
                    ).map((f) => {
                      const realIndex = FILTER_PRESETS.findIndex((x) => x.id === f.id);
                      const active = realIndex === filterIdx;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFilterIdx(realIndex)}
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                            active
                              ? 'bg-vybeCyan/15 border-vybeCyan text-white'
                              : 'bg-white/5 border-white/10 text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-3.5 h-3.5 rounded-full bg-gradient-to-br ${f.ring}`}
                          />
                          <span>{f.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Row 1: Center Shutter + Right Effect/Filter Orbs */}
              <div className="grid grid-cols-3 items-center">
                <button
                  type="button"
                  onClick={() => setFilterTrayOpen((o) => !o)}
                  className="text-left text-[11px] text-zinc-300 hover:text-vybeCyan font-semibold truncate cursor-pointer"
                >
                  {activeFilter.name} ({FILTER_PRESETS.length})
                </button>

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleShutterClick}
                    aria-label={
                      isRecording
                        ? 'Stop recording'
                        : captureMode === 'PHOTO'
                        ? 'Take photo'
                        : captureMode === 'TEXT'
                        ? 'Create text Vybe'
                        : 'Start recording'
                    }
                    className="w-[74px] h-[74px] rounded-full border-[3.5px] border-white p-1 flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    {isRecording ? (
                      <div className="w-7 h-7 rounded-md bg-vybePink animate-pulse" />
                    ) : (
                      <div
                        className={`w-full h-full rounded-full ${
                          captureMode === '10m' ||
                          captureMode === '60s' ||
                          captureMode === '15s'
                            ? 'bg-vybePink'
                            : 'bg-white'
                        }`}
                      />
                    )}
                  </button>
                </div>

                {/* Right Two Effect Orbs */}
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFilterTrayOpen((o) => !o)}
                    aria-label="Browse all camera filters"
                    title={`Filters: ${activeFilter.name}`}
                    className={`w-11 h-11 rounded-full p-0.5 border ${
                      filterTrayOpen ? 'border-vybeCyan scale-105' : 'border-white/30'
                    } bg-gradient-to-br from-vybeCyan via-vybePurple to-vybePink cursor-pointer hover:scale-105 transition flex items-center justify-center`}
                  >
                    <Sparkles className="w-4 h-4 text-white" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterIdx((i) => (i + 1) % FILTER_PRESETS.length)}
                    aria-label="Next visual filter"
                    title="Next Filter"
                    className={`w-11 h-11 rounded-full p-0.5 border border-white/30 bg-gradient-to-br ${
                      FILTER_PRESETS[(filterIdx + 1) % FILTER_PRESETS.length].ring
                    } cursor-pointer hover:scale-105 transition flex items-center justify-center`}
                  >
                    <span className="text-xs font-extrabold text-white">FX</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Upload Thumbnail | CAMERA · CREATE Switcher */}
              <div className="grid grid-cols-3 items-center">
                <div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Upload photo or video from device"
                    title="Upload media"
                    className="w-10 h-10 rounded-xl border border-white/30 bg-gradient-to-br from-zinc-800 to-zinc-900 flex items-center justify-center text-white hover:border-vybeCyan transition cursor-pointer"
                  >
                    <ImagePlus className="w-4.5 h-4.5" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-5">
                  <button
                    type="button"
                    onClick={() => setBottomTab('camera')}
                    className="text-xs font-extrabold tracking-wider text-white cursor-pointer"
                  >
                    CAMERA
                  </button>
                  <button
                    type="button"
                    onClick={() => setBottomTab('create')}
                    className="text-xs font-bold tracking-wider text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                  >
                    CREATE
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setLiveEndedSummary(null);
                      setBottomTab('live');
                    }}
                    aria-label="Go Live creator broadcast"
                    className="px-3 py-1.5 min-h-[38px] rounded-full bg-vybePurple hover:brightness-110 text-white text-xs font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-[0_0_18px_rgba(124,58,237,0.4)] cursor-pointer transition whitespace-nowrap"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>GO LIVE</span>
                  </button>
                </div>
              </div>
            </div>
            </div>
          </>
        ) : bottomTab === 'live' ? (
          /* FULL-SCREEN CREATOR GO LIVE STUDIO */
          <div className="relative w-full h-full bg-[#121216] overflow-hidden flex flex-col justify-between">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              } ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
              style={{ filter: activeFilter.css }}
            />
            {(!cameraReady || cameraFallback) && (
              <div className="absolute inset-0" style={{ filter: activeFilter.css }}>
                <MotionCanvas
                  mode="live"
                  themeIndex={themeIndex}
                  className="w-full h-full"
                />
              </div>
            )}

            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/65 via-transparent to-black/85"
            />

            {/* Top Live Header */}
            <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-4">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (liveCountdownTimerRef.current) {
                      window.clearInterval(liveCountdownTimerRef.current);
                      liveCountdownTimerRef.current = null;
                    }
                    setLiveCountdown(null);
                    if (isLiveBroadcasting) {
                      setIsLiveBroadcasting(false);
                      setLiveEndedSummary({
                        duration: formatTimer(liveElapsedSec),
                        viewers: liveViewerCount,
                      });
                      onGoLiveEnd?.();
                    } else {
                      setBottomTab('camera');
                    }
                  }}
                  aria-label="Exit Live setup"
                  className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/70 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-nowrap">
                    {isLiveBroadcasting ? (
                      <>
                        <span className="px-2 py-0.5 rounded-md bg-vybePurple text-white text-[10px] font-extrabold tracking-wide inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          <span>LIVE · {formatTimer(liveElapsedSec)}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-vybeCyan/15 border border-vybeCyan/35 text-vybeCyan text-[10px] font-bold whitespace-nowrap shrink-0">
                          {rtcStatus === 'live' || rtcStatus === 'advertising'
                            ? 'HD'
                            : 'Stage'}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-extrabold text-vybeCyan whitespace-nowrap">
                        Creator Live Studio
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-200 truncate mt-0.5">
                    {userHandle} · {category}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isLiveBroadcasting && (
                  <>
                    <div className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[11px] font-bold text-white inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
                      <Eye className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>{liveViewerCount}</span>
                    </div>
                    {giftsVisible && (
                      <div className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[11px] font-bold text-vybeCyan inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
                        <Gem className="w-3.5 h-3.5" />
                        <span>{liveDiamonds}</span>
                      </div>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))
                  }
                  aria-label="Flip live camera"
                  title="Flip camera"
                  className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:bg-black/70 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMicMuted((m) => !m)}
                  aria-label={micMuted ? 'Unmute live mic' : 'Mute live mic'}
                  title={micMuted ? 'Unmute mic' : 'Mute mic'}
                  className={`w-9 h-9 rounded-full backdrop-blur-md border border-white/10 flex items-center justify-center cursor-pointer shrink-0 ${
                    micMuted ? 'bg-vybePurple text-white border-vybePurple' : 'bg-black/45 text-white hover:bg-black/70'
                  }`}
                >
                  {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Top-Right Vertical Interactive Rail (Vybe Live Games & Live Poll) */}
            {isLiveBroadcasting && !liveEndedSummary && (
              <div className="absolute top-[66px] right-4 z-20 bg-black/50 backdrop-blur-xl border border-white/12 rounded-2xl p-1.5 flex flex-col items-center gap-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => setHostArcadeOpen((o) => !o)}
                  title="Vybe Live Games Arcade"
                  aria-label="Toggle Vybe Live Games Arcade"
                  className={`w-12 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                    hostArcadeOpen
                      ? 'bg-vybePurple text-white shadow-md'
                      : 'text-vybeCyan hover:bg-white/10'
                  }`}
                >
                  <Gamepad2 className="w-4.5 h-4.5" />
                  <span className="text-[9px] font-extrabold leading-none tracking-wide">
                    Games
                  </span>
                </button>

                <div className="w-7 h-px bg-white/15" />

                <button
                  type="button"
                  onClick={() => setPollComposerOpen((o) => !o)}
                  title="Launch Live Audience Poll"
                  aria-label="Create Live Poll"
                  className={`relative w-12 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                    pollComposerOpen
                      ? 'bg-vybePurple text-white shadow-md'
                      : 'text-vybeCyan hover:bg-white/10'
                  }`}
                >
                  {activePoll?.active && !pollComposerOpen && (
                    <span className="absolute top-1 right-1.5 w-1.5 h-1.5 rounded-full bg-vybeCyan animate-pulse" />
                  )}
                  <BarChart2 className="w-4.5 h-4.5" />
                  <span className="text-[9px] font-extrabold leading-none tracking-wide">
                    Poll
                  </span>
                </button>
              </div>
            )}

            {/* Centered 3-Second Countdown Overlay Before Going Live */}
            {liveCountdown !== null && (
              <div
                role="status"
                aria-live="assertive"
                aria-label={`Going live in ${liveCountdown} seconds`}
                className="absolute inset-0 z-30 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center"
              >
                <div className="w-28 h-28 rounded-full bg-vybeCyan/20 border-2 border-vybeCyan flex items-center justify-center shadow-[0_0_45px_rgba(124,58,237,0.45)]">
                  <span className="font-display font-extrabold text-6xl text-white font-mono tabular-nums">
                    {liveCountdown}
                  </span>
                </div>
                <p className="font-display font-bold text-base text-white mt-4">
                  Going Live in {liveCountdown}...
                </p>
                <p className="text-xs text-zinc-300 mt-1">
                  Prepare your camera and microphone
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (liveCountdownTimerRef.current) {
                      window.clearInterval(liveCountdownTimerRef.current);
                      liveCountdownTimerRef.current = null;
                    }
                    setLiveCountdown(null);
                  }}
                  className="mt-5 min-h-[42px] px-5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white cursor-pointer transition"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Bottom Live Setup OR On-Air Broadcast Controls */}
            <div className="relative z-20 p-4 space-y-3 max-w-xl w-full mx-auto">
              {liveEndedSummary ? (
                <div className="rounded-3xl bg-[#121218]/92 backdrop-blur-xl border border-white/15 p-5 space-y-4 animate-slide-up">
                  <div>
                    <div className="text-xs font-bold text-vybeCyan">
                      Live Broadcast Ended
                    </div>
                    <h3 className="font-display font-extrabold text-lg text-white mt-0.5">
                      {liveTitle || 'Creator Live Session'}
                    </h3>
                    <p className="text-xs text-zinc-300 mt-1 font-mono tabular-nums">
                      Duration: {liveEndedSummary.duration} · Viewers: {liveEndedSummary.viewers}
                      {giftsVisible ? ` · Diamonds: ${liveDiamonds}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLiveEndedSummary(null);
                        setBottomTab('camera');
                      }}
                      className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      Back to Camera
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : isLiveBroadcasting ? (
                <>
                  {/* Host Vybe Live Arcade Overlay */}
                  <VybeLiveArcade
                    open={hostArcadeOpen}
                    onClose={() => setHostArcadeOpen(false)}
                    ws={ws}
                    roomId="global-live"
                    userHandle={userHandle}
                    hostHandle={userHandle}
                    isHost={true}
                    onModerateUser={onModerateLiveUser}
                    onOpenGiftTray={
                      giftsVisible && liveAllowGifts
                        ? () => onOpenGiftTray?.(userHandle, true)
                        : undefined
                    }
                  />

                  {/* Active Poll Results Summary for Host */}
                  {activePoll && activePoll.active && (
                    <div className="rounded-2xl bg-black/65 backdrop-blur-md border border-vybeCyan/35 p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-vybeCyan">
                          📊 LIVE POLL · {activePoll.totalVotes} votes
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            ws?.send(
                              JSON.stringify({ type: 'poll:end', roomId: 'global-live' })
                            );
                            setActivePoll((p) => (p ? { ...p, active: false } : p));
                          }}
                          className="text-[10px] font-bold text-red-300 hover:text-white cursor-pointer"
                        >
                          End Poll
                        </button>
                      </div>
                      <p className="text-xs font-bold text-white">{activePoll.question}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {activePoll.options.map((opt) => (
                          <span
                            key={opt.id}
                            className="px-2 py-0.5 rounded-lg bg-white/10 text-[10px] text-zinc-200 font-mono"
                          >
                            {opt.text}: {opt.votes}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Host Poll Composer Drawer */}
                  {pollComposerOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const q = pollQuestion.trim();
                        const opts = pollOptionsInput.map((o) => o.trim()).filter(Boolean);
                        if (!q || opts.length < 2) return;
                        if (ws && ws.readyState === WebSocket.OPEN) {
                          ws.send(
                            JSON.stringify({
                              type: 'poll:start',
                              roomId: 'global-live',
                              payload: {
                                hostHandle: userHandle,
                                question: q,
                                options: opts,
                              },
                            })
                          );
                        } else {
                          setActivePoll({
                            id: `poll_${Date.now()}`,
                            roomId: 'global-live',
                            question: q,
                            hostHandle: userHandle,
                            active: true,
                            options: opts.map((text, idx) => ({
                              id: `opt_${idx}`,
                              text,
                              votes: 0,
                            })),
                            totalVotes: 0,
                            createdAt: Date.now(),
                          });
                        }
                        setPollQuestion('');
                        setPollComposerOpen(false);
                      }}
                      className="rounded-2xl bg-[#121218]/95 border border-vybeCyan/35 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-vybeCyan">
                          Launch Live Audience Poll
                        </span>
                        <button
                          type="button"
                          onClick={() => setPollComposerOpen(false)}
                          className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={pollQuestion}
                        onChange={(e) => setPollQuestion(e.target.value)}
                        placeholder="Ask viewers a question (e.g. Next song beat?)"
                        className="w-full bg-white/8 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        {pollOptionsInput.map((opt, i) => (
                          <input
                            key={i}
                            type="text"
                            maxLength={50}
                            value={opt}
                            onChange={(e) =>
                              setPollOptionsInput((prev) =>
                                prev.map((v, idx) => (idx === i ? e.target.value : v))
                              )
                            }
                            placeholder={`Option ${i + 1}`}
                            className="bg-white/8 border border-white/15 rounded-lg px-2 py-1.5 text-[11px] text-white"
                          />
                        ))}
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2 rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
                      >
                        Broadcast Live Poll
                      </button>
                    </form>
                  )}

                  {/* Incoming Live Chat Messages with Host Mute & Kick Moderation */}
                  <div className="max-h-44 overflow-y-auto no-scrollbar space-y-1.5">
                    {liveMessages.slice(-6).map((msg) => {
                      const canModerate =
                        onModerateLiveUser &&
                        msg.user.toLowerCase() !== userHandle.toLowerCase();
                      return (
                        <div
                          key={msg.id}
                          className={`px-3 py-1.5 rounded-xl backdrop-blur-md text-xs max-w-[92%] flex items-center justify-between gap-2 ${
                            msg.highlight
                              ? 'bg-amber-500/25 border border-amber-400/40 text-amber-100'
                              : 'bg-black/50 text-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-vybeCyan mr-1.5">
                              {msg.user}
                            </span>
                            <span>{msg.text}</span>
                          </div>
                          {canModerate && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onModerateLiveUser('mute', msg.user)}
                                title={`Mute ${msg.user}`}
                                aria-label={`Mute ${msg.user}`}
                                className="w-6 h-6 rounded-md bg-white/10 hover:bg-amber-500/30 text-zinc-300 hover:text-amber-200 flex items-center justify-center cursor-pointer"
                              >
                                <VolumeX className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onModerateLiveUser('kick', msg.user)}
                                title={`Remove ${msg.user}`}
                                aria-label={`Remove ${msg.user}`}
                                className="w-6 h-6 rounded-md bg-white/10 hover:bg-red-500/40 text-zinc-300 hover:text-red-200 flex items-center justify-center cursor-pointer"
                              >
                                <UserX className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Viewer Gifts Strip on Go Live */}
                  {giftsVisible && liveAllowGifts && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={onOpenTopUp}
                        title="Top up Vybe Coins"
                        className="px-2.5 py-1.5 min-h-[32px] rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-bold text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer font-mono tabular-nums"
                      >
                        <Coins className="w-3 h-3" />
                        <span>{coins.toLocaleString()} VC</span>
                      </button>

                      {liveQuickGifts.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => onSendQuickGift?.(userHandle, g.id, true)}
                          aria-label={`Send ${g.name} gift (${g.costVc} VC)`}
                          className="px-2.5 py-1.5 min-h-[32px] rounded-full bg-black/55 hover:bg-vybePink/25 border border-white/15 hover:border-vybePink/60 text-[11px] font-bold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
                        >
                          <span>{g.emoji}</span>
                          <span className="text-amber-300 font-mono tabular-nums">
                            {g.costVc}
                          </span>
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => onOpenGiftTray?.(userHandle, true)}
                        className="px-2.5 py-1.5 min-h-[32px] rounded-full vybe-gradient-bg text-white text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Gift className="w-3 h-3" />
                        <span>All Gifts</span>
                      </button>
                    </div>
                  )}

                  {/* Host Reply Bar, Arcade, Live Poll & End Live */}
                  <div className="flex items-center gap-1.5">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = liveChatInput.trim();
                        if (!text) return;
                        onSendLiveChat?.(text);
                        setLiveChatInput('');
                      }}
                      className="flex-1 flex items-center gap-2 bg-black/55 backdrop-blur-md border border-white/15 rounded-full pl-3.5 pr-1.5 py-1"
                    >
                      <input
                        type="text"
                        value={liveChatInput}
                        onChange={(e) => setLiveChatInput(e.target.value)}
                        placeholder="Say something to viewers..."
                        className="flex-1 bg-transparent text-xs text-white placeholder-zinc-400 focus:outline-none min-w-0"
                      />
                      <button
                        type="submit"
                        aria-label="Send live host message"
                        className="w-8 h-8 rounded-full bg-vybePurple text-white flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>

                    {giftsVisible && liveAllowGifts && (
                      <button
                        type="button"
                        onClick={() => onOpenGiftTray?.(userHandle, true)}
                        aria-label="Send virtual gift on live stream"
                        title="Send Gift"
                        className="w-10 h-10 rounded-full vybe-gradient-bg flex items-center justify-center text-white shadow-lg active:scale-90 transition cursor-pointer shrink-0"
                      >
                        <Gift className="w-4.5 h-4.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsLiveBroadcasting(false);
                        setLiveEndedSummary({
                          duration: formatTimer(liveElapsedSec),
                          viewers: liveViewerCount,
                        });
                        onGoLiveEnd?.();
                      }}
                      className="px-3.5 min-h-[40px] rounded-full bg-rose-500 hover:brightness-110 text-white font-extrabold text-xs cursor-pointer shrink-0"
                    >
                      End Live
                    </button>
                  </div>
                </>
              ) : (
                /* Pre-Live Setup Card */
                <div className="rounded-3xl bg-[#121218]/90 backdrop-blur-xl border border-white/15 p-4 space-y-3 animate-slide-up">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Live Broadcast Title
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="Add a title for viewers..."
                      className="w-full bg-white/8 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-vybeCyan"
                    />
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {COMMUNITY_CATEGORIES.slice(0, 6).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategory(c)}
                        className={`px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                          category === c
                            ? 'bg-vybePurple text-white'
                            : 'bg-white/8 text-zinc-300 hover:text-white'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    {giftsVisible ? (
                      <button
                        type="button"
                        onClick={() => setLiveAllowGifts((g) => !g)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                          liveAllowGifts
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/35'
                            : 'bg-white/8 text-zinc-400'
                        }`}
                      >
                        <Gem className="w-3.5 h-3.5" />
                        <span>Viewer Gifts: {liveAllowGifts ? 'On' : 'Off'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-zinc-400 font-semibold">
                        Live Camera Ready
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setFilterIdx((i) => (i + 1) % FILTER_PRESETS.length)}
                      className="px-3 py-1.5 rounded-xl bg-white/8 text-[11px] font-semibold text-zinc-200 hover:text-vybeCyan cursor-pointer"
                    >
                      Filter: {activeFilter.name}
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setBottomTab('camera')}
                      className="px-4 min-h-[46px] rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      Camera
                    </button>
                    <button
                      type="button"
                      disabled={liveCountdown !== null}
                      onClick={() => {
                        if (liveCountdownTimerRef.current) {
                          window.clearInterval(liveCountdownTimerRef.current);
                        }
                        let remaining = 3;
                        setLiveCountdown(remaining);
                        liveCountdownTimerRef.current = window.setInterval(() => {
                          remaining -= 1;
                          if (remaining <= 0) {
                            if (liveCountdownTimerRef.current) {
                              window.clearInterval(liveCountdownTimerRef.current);
                              liveCountdownTimerRef.current = null;
                            }
                            setLiveCountdown(null);
                            setLiveElapsedSec(0);
                            setIsLiveBroadcasting(true);
                            onGoLiveStart?.(
                              liveTitle.trim() || 'Live Creator Broadcast',
                              category,
                              liveAllowGifts
                            );
                          } else {
                            setLiveCountdown(remaining);
                          }
                        }, 1000);
                      }}
                      className="flex-1 min-h-[46px] rounded-2xl bg-vybePurple hover:brightness-110 disabled:opacity-60 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(124,58,237,0.38)] cursor-pointer transition"
                    >
                      <Radio className="w-4 h-4" />
                      <span>Go Live Now</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* CREATE / POST COMPOSER VIEW */
          <div className="flex-1 w-full max-w-2xl mx-auto flex flex-col justify-between p-5 bg-obsidian overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <button
                type="button"
                onClick={() => {
                  setCapturedKind(null);
                  setCapturedPreviewUrl(undefined);
                  setBottomTab('camera');
                }}
                className="text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
              >
                ← Back to Camera
              </button>
              <span className="font-display font-extrabold text-sm text-vybeCyan">
                Create Vybe Post
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close studio"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 py-4 my-auto">
              {/* Preview Card */}
              <div
                className={`relative w-full h-52 rounded-2xl overflow-hidden border flex flex-col justify-end p-4 transition ${
                  studioPremiumFrame && createPremiumTools
                    ? 'border-[#A020F0] shadow-[0_0_24px_rgba(160,32,240,0.4)] ring-1 ring-[#C084FC]/60'
                    : 'border-white/15'
                }`}
                style={{ background: VIBE_THEMES[themeIndex].gradient }}
              >
                {capturedPreviewUrl && capturedKind === 'photo' && (
                  <img
                    src={capturedPreviewUrl}
                    alt="Captured preview"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                {capturedPreviewUrl && capturedKind === 'video' && (
                  <video
                    ref={composerVideoRef}
                    src={capturedPreviewUrl}
                    controls
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                <div className="relative z-10 flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <span>{userHandle}</span>
                    {studioPremiumFrame && createPremiumTools && (
                      <span className="px-1.5 py-0.5 rounded bg-[#A020F0] text-[9px] font-extrabold text-white">
                        VYBE+ STUDIO
                      </span>
                    )}
                  </span>
                  <span className="text-vybeCyan font-semibold">
                    {category} · {activeFilter.name}
                  </span>
                </div>
              </div>

              {/* Hidden Synced Studio Audio Player */}
              <audio
                ref={studioAudioRef}
                onEnded={() => setStudioAudioPlaying(false)}
                className="hidden"
              />

              {/* Attached Music Trim & Audio Mix Controls */}
              {(selectedSoundMeta || selectedSound) && (
                <div className="rounded-2xl bg-[#12121A] border border-vybeCyan/30 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sliders className="w-4 h-4 text-vybeCyan shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {selectedSoundMeta?.title || selectedSound}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {selectedSoundMeta?.artist || 'Vybe Sound Library'}
                          {selectedSoundMeta?.id ? ' · Track attributed automatically' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {selectedSoundMeta?.audioUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const audio = studioAudioRef.current;
                            if (!audio || !selectedSoundMeta.audioUrl) return;
                            if (studioAudioPlaying) {
                              audio.pause();
                              composerVideoRef.current?.pause();
                              setStudioAudioPlaying(false);
                              return;
                            }
                            if (
                              audio.src !== selectedSoundMeta.audioUrl &&
                              !audio.src.endsWith(selectedSoundMeta.audioUrl)
                            ) {
                              audio.src = selectedSoundMeta.audioUrl;
                            }
                            audio.currentTime = musicStartSec;
                            audio.volume = musicVolume;
                            void audio.play().catch(() => {});
                            if (composerVideoRef.current) {
                              composerVideoRef.current.volume = videoVolume;
                              void composerVideoRef.current.play().catch(() => {});
                            }
                            setStudioAudioPlaying(true);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-vybeCyan text-black text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {studioAudioPlaying ? (
                            <>
                              <Pause className="w-3.5 h-3.5 fill-black" />
                              <span>Pause Mix</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-black" />
                              <span>Preview Mix</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          stopStudioAudio();
                          setSelectedSound('');
                          setSelectedSoundMeta(null);
                          setMusicStartSec(0);
                        }}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-[11px] font-semibold text-zinc-300 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {selectedSoundMeta?.audioUrl && (
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-300 mb-1">
                        <span>Music Trim Start</span>
                        <span className="font-mono text-vybeCyan">
                          {formatTimer(musicStartSec)} / {formatTimer(selectedSoundMeta.durationSec || 60)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(15, (selectedSoundMeta.durationSec || 60) - 5)}
                        step={1}
                        value={musicStartSec}
                        onChange={(e) => {
                          const next = Number(e.target.value) || 0;
                          setMusicStartSec(next);
                          if (studioAudioRef.current && studioAudioPlaying) {
                            studioAudioRef.current.currentTime = next;
                          }
                        }}
                        aria-label="Music trim start seconds"
                        className="w-full accent-vybeCyan cursor-pointer"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-300 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
                          Original Video Volume
                        </span>
                        <span className="font-mono">{Math.round(videoVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={videoVolume}
                        onChange={(e) => setVideoVolume(Number(e.target.value))}
                        aria-label="Original video volume"
                        className="w-full accent-vybePink cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-300 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Music2 className="w-3.5 h-3.5 text-vybeCyan" />
                          Music Volume
                        </span>
                        <span className="font-mono">{Math.round(musicVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={musicVolume}
                        onChange={(e) => setMusicVolume(Number(e.target.value))}
                        aria-label="Added music volume"
                        className="w-full accent-vybeCyan cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Category + Soundtrack (Custom Instant-Close Pickers) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <label className="block text-xs font-bold text-zinc-400 mb-1">
                    Category
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSoundSheetOpen(false);
                      setCategoryMenuOpen((o) => !o);
                    }}
                    aria-haspopup="listbox"
                    aria-expanded={categoryMenuOpen}
                    className="w-full bg-card border border-white/10 hover:border-vybeCyan/50 rounded-xl px-3 py-2.5 text-xs text-white flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <span className="truncate">{category}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
                        categoryMenuOpen ? 'rotate-180 text-vybeCyan' : ''
                      }`}
                    />
                  </button>
                  {categoryMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Choose category"
                      className="absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-2xl bg-[#16161E] border border-white/15 shadow-2xl p-1.5 max-h-52 overflow-y-auto no-scrollbar space-y-0.5"
                    >
                      {COMMUNITY_CATEGORIES.map((c) => {
                        const active = category === c;
                        return (
                          <button
                            key={c}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setCategory(c);
                              setCategoryMenuOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer transition ${
                              active
                                ? 'bg-vybeCyan/15 text-vybeCyan font-bold'
                                : 'text-zinc-200 hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">{c}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1">
                    Soundtrack
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryMenuOpen(false);
                      setSoundSheetOpen(true);
                    }}
                    className="w-full bg-card border border-white/10 hover:border-vybeCyan/50 rounded-xl px-3 py-2.5 text-xs text-white flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <span className="truncate">
                      {selectedSound || SOUNDTRACK_OPTIONS[0]}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Caption */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-zinc-400">
                    Caption &amp; Hashtags
                  </label>
                  <span className="text-[11px] text-zinc-500 font-mono tabular-nums">
                    {caption.length}/280
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={280}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Describe your Vybe and tap trending tags below..."
                  className="w-full bg-card border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-vybeCyan resize-none"
                />
              </div>

              <HashtagSelector
                caption={caption}
                category={category}
                onCaptionChange={setCaption}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 rounded-xl bg-card border border-white/10 hover:border-vybeCyan/40 text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-vybeCyan" />
                <span>Select Photo or Video (Uploads Automatically)</span>
              </button>

              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-card border border-white/10 text-xs cursor-pointer">
                <div className="min-w-0">
                  <div className="font-semibold text-white">Auto-Publish After Upload</div>
                  <div className="text-[10px] text-zinc-400">
                    Automatically publish to For You as soon as background upload finishes
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoPublishAfterUpload}
                  onChange={(e) => setAutoPublishAfterUpload(e.target.checked)}
                  className="accent-vybeCyan w-4 h-4 shrink-0 cursor-pointer"
                />
              </label>

              {/* VYBE+ Create Studio Tools Row */}
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#121218] border border-[#A020F0]/35 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>VYBE+ Studio Presentation Frame</span>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Apply amethyst obsidian border &amp; studio grading preset
                  </div>
                </div>
                {createPremiumTools ? (
                  <button
                    type="button"
                    onClick={() => setStudioPremiumFrame((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0 ${
                      studioPremiumFrame
                        ? 'bg-[#A020F0] text-white'
                        : 'bg-black border border-white/15 text-zinc-300'
                    }`}
                  >
                    {studioPremiumFrame ? 'Active' : 'Enable'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenPremium?.()}
                    className="px-3 py-1.5 rounded-lg bg-[#A020F0] text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                  >
                    Unlock VYBE+
                  </button>
                )}
              </div>
            </div>

            {autoUploadReady && uploadProgress === null && (
              <div className="mb-2 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-bold text-emerald-300 flex items-center justify-between">
                <span>Media uploaded automatically &amp; thumbnail ready</span>
                <span>100% ✓</span>
              </div>
            )}

            {uploadProgress !== null && (
              <div className="space-y-1 pb-2">
                <div className="flex justify-between text-[11px] font-bold text-vybeCyan font-mono">
                  <span>Auto-uploading media &amp; generating thumbnail...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-vybeCyan transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={uploadProgress !== null}
                onClick={() => void handlePublishWithUpload(true)}
                className="px-4 py-3 min-h-[46px] rounded-2xl bg-card border border-white/15 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={uploadProgress !== null}
                onClick={() => void handlePublishWithUpload(false)}
                className="flex-1 py-3 min-h-[46px] rounded-2xl vybe-gradient-bg text-white font-display font-extrabold text-sm shadow-[0_0_25px_rgba(124,58,237,0.38)] hover:brightness-110 transition cursor-pointer disabled:opacity-50"
              >
                {uploadProgress !== null ? 'Uploading...' : 'Publish to Feed'}
              </button>
            </div>
          </div>
        )}

        {/* Sound Picker Overlay Sheet */}
        {soundSheetOpen && (
          <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col justify-end">
            <div className="flex-1" onClick={() => setSoundSheetOpen(false)} />
            <div className="bg-[#121218] border-t border-white/15 rounded-t-3xl p-5 space-y-3 animate-slide-up">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-white">
                  Add Approved Sound
                </h3>
                <button
                  type="button"
                  onClick={() => setSoundSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    if (audioUploadInputRef.current) {
                      audioUploadInputRef.current.value = '';
                      audioUploadInputRef.current.click();
                    }
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl border border-vybeCyan/50 bg-vybeCyan/15 text-xs font-bold text-vybeCyan flex items-center justify-between cursor-pointer hover:bg-vybeCyan/25 transition"
                >
                  <span>📱 Upload Music Direct From Phone</span>
                  <Music2 className="w-4 h-4 shrink-0" />
                </button>
                {storedSounds
                  .filter(
                    (s) =>
                      s.allowReuse !== false &&
                      s.moderationStatus !== 'restricted' &&
                      s.moderationStatus !== 'removed'
                  )
                  .map((s) => {
                    const chosen =
                      selectedSoundMeta?.id === s.id || selectedSound === s.label;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedSound(s.label);
                          setSelectedSoundMeta({
                            id: s.id,
                            title: s.title,
                            label: s.label,
                            artist: s.artist || s.uploaderHandle,
                            audioUrl: s.audioUrl,
                            durationSec: s.durationSec,
                          });
                          setMusicStartSec(0);
                          setSoundSheetOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between cursor-pointer transition ${
                          chosen
                            ? 'bg-vybeCyan/15 border-vybeCyan text-white font-bold'
                            : 'bg-card border-white/10 text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        <span className="truncate pr-2">
                          🎵 {s.title} · {s.artist || s.uploaderHandle}
                        </span>
                        {chosen && <Check className="w-4 h-4 text-vybeCyan shrink-0" />}
                      </button>
                    );
                  })}
                {[...customSounds, ...SOUNDTRACK_OPTIONS].map((opt) => {
                  const chosen = selectedSound === opt && !selectedSoundMeta?.id;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setSelectedSound(opt);
                        setSelectedSoundMeta({
                          title: opt.split('—')[0].trim(),
                          label: opt,
                          artist: opt.includes('—') ? opt.split('—')[1].trim() : 'Vybe Sound',
                        });
                        setSoundSheetOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between cursor-pointer transition ${
                        chosen
                          ? 'bg-vybeCyan/15 border-vybeCyan text-white font-bold'
                          : 'bg-card border-white/10 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      <span className="truncate pr-2">🎵 {opt}</span>
                      {chosen && <Check className="w-4 h-4 text-vybeCyan shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
