import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  Film,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_FILM_TIMELINE,
  FilmAspectRatio,
  MOTION_MD_SOURCE,
  OPEN_MOTION_SCENES,
  ResolvedFilmTimeline,
  ResolvedSceneTiming,
  ScheduledAudioHandle,
  VOICEOVER_SPEAKERS,
  VoiceoverSpeakerId,
  buildResolvedTimeline,
  decodeVoiceoverClips,
  exportOpenMotionVideo,
  getSceneAtTime,
  measureTrimmedWavDurations,
  renderOpenMotionFrame,
  scheduleFilmSoundtrack,
  scheduleVoiceoverTrack,
  speakBrowserChineseNarration,
  stopBrowserChineseNarration,
  synthesizeAllSceneVoiceovers,
  synthesizeSceneVoiceoverWav,
} from '../../engines/openMotionFilmRenderer';
import { usePlatform } from '../../store/PlatformContext';

interface LaunchVideoStudioPageProps {
  standalone?: boolean;
  onBackToLogin?: () => void;
}

const VOICE_SPEED_OPTIONS: { value: number; label: string }[] = [
  { value: 1.0, label: '1.0x 沉稳' },
  { value: 1.15, label: '1.15x 标准发布会' },
  { value: 1.28, label: '1.28x 紧凑快节奏' },
];

function formatTimecode(sec: number, maxSec: number): string {
  const safe = Math.max(0, Math.min(maxSec, sec));
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LaunchVideoStudioPage: React.FC<LaunchVideoStudioPageProps> = ({
  standalone = false,
  onBackToLogin,
}) => {
  const { isAuthenticated, loginAsRole, switchRole, setActivePage, pushToast } = usePlatform();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastFrameTsRef = useRef<number>(0);
  const timeRef = useRef<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicHandleRef = useRef<ScheduledAudioHandle | null>(null);
  const voiceHandleRef = useRef<ScheduledAudioHandle | null>(null);
  const auditionSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const lastSpokenSceneIdRef = useRef<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);

  // Cached raw WAV bytes & trimmed durations by speaker
  const wavCacheBySpeakerRef = useRef<Record<string, Record<string, ArrayBuffer>>>({});
  const [durationsBySpeaker, setDurationsBySpeaker] = useState<
    Record<string, Record<string, number>>
  >({});

  const [aspectRatio, setAspectRatio] = useState<FilmAspectRatio>('16:9');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [showSubtitles, setShowSubtitles] = useState<boolean>(true);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(false);

  // Chinese Voiceover state
  const [voiceoverEnabled, setVoiceoverEnabled] = useState<boolean>(false);
  const [speakerId, setSpeakerId] = useState<VoiceoverSpeakerId>('Kore');
  const [voiceRate, setVoiceRate] = useState<number>(1.15);
  const [voiceMode, setVoiceMode] = useState<'idle' | 'ai_tts' | 'browser_speech'>('idle');
  const [voiceReadySpeaker, setVoiceReadySpeaker] = useState<VoiceoverSpeakerId | null>(null);
  const [voiceSynthesis, setVoiceSynthesis] = useState<{
    loading: boolean;
    completed: number;
    total: number;
    notice: string | null;
  }>({
    loading: false,
    completed: 0,
    total: OPEN_MOTION_SCENES.length,
    notice: null,
  });
  const [auditionSceneId, setAuditionSceneId] = useState<string | null>(null);

  const [showMotionSpec, setShowMotionSpec] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'script' | 'spec' | null>(null);

  const [exportState, setExportState] = useState<{
    running: boolean;
    percent: number;
    elapsedSec: number;
    totalSec: number;
    doneFilename: string | null;
    includedVoiceover: boolean;
    error: string | null;
  }>({
    running: false,
    percent: 0,
    elapsedSec: 0,
    totalSec: DEFAULT_FILM_TIMELINE.totalDurationSec,
    doneFilename: null,
    includedVoiceover: false,
    error: null,
  });

  // Dynamic audio-driven timeline: locks every scene's visual beats & subtitles to actual spoken narration length
  const resolvedTimeline: ResolvedFilmTimeline = useMemo(() => {
    const activeDurations =
      voiceoverEnabled && voiceMode === 'ai_tts' ? durationsBySpeaker[speakerId] : undefined;
    if (activeDurations && Object.keys(activeDurations).length > 0) {
      return buildResolvedTimeline(activeDurations, voiceRate);
    }
    return DEFAULT_FILM_TIMELINE;
  }, [voiceoverEnabled, voiceMode, durationsBySpeaker, speakerId, voiceRate]);

  const timelineRef = useRef<ResolvedFilmTimeline>(resolvedTimeline);
  useEffect(() => {
    timelineRef.current = resolvedTimeline;
  }, [resolvedTimeline]);

  const stopAllAudio = useCallback(() => {
    musicHandleRef.current?.stop();
    musicHandleRef.current = null;
    voiceHandleRef.current?.stop();
    voiceHandleRef.current = null;
    if (auditionSourceRef.current) {
      try {
        auditionSourceRef.current.stop();
      } catch {
        // already stopped
      }
      auditionSourceRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    stopBrowserChineseNarration();
    lastSpokenSceneIdRef.current = null;
    setAuditionSceneId(null);
  }, []);

  const startPlaybackAudio = useCallback(
    async (
      offsetSec: number,
      withMusic: boolean,
      withVoice: boolean,
      activeVoiceMode: 'idle' | 'ai_tts' | 'browser_speech',
      activeSpeaker: VoiceoverSpeakerId,
      rate: number,
      timeline: ResolvedFilmTimeline
    ) => {
      stopAllAudio();

      const wavClips =
        withVoice && activeVoiceMode === 'ai_tts'
          ? wavCacheBySpeakerRef.current[activeSpeaker]
          : undefined;
      const hasAiWav = Boolean(wavClips && Object.keys(wavClips).length > 0);

      // Browser SpeechSynthesis fallback triggers per scene in live preview
      if (withVoice && !hasAiWav) {
        const scene = getSceneAtTime(offsetSec, timeline);
        lastSpokenSceneIdRef.current = scene.id;
        speakBrowserChineseNarration(scene.subtitle, Math.max(1.15, rate + 0.1));
      }

      if (!withMusic && !hasAiWav) return;
      if (typeof AudioContext === 'undefined') return;

      try {
        const ctx = new AudioContext();
        await ctx.resume();
        audioCtxRef.current = ctx;

        if (hasAiWav && wavClips) {
          const { decodedByScene } = await decodeVoiceoverClips(ctx, wavClips);
          // Guard in case playback stopped while decoding
          if (audioCtxRef.current !== ctx) return;
          voiceHandleRef.current = scheduleVoiceoverTrack(
            ctx,
            ctx.destination,
            decodedByScene,
            offsetSec,
            rate,
            timeline
          );
        }

        if (withMusic) {
          musicHandleRef.current = scheduleFilmSoundtrack(
            ctx,
            ctx.destination,
            offsetSec,
            withVoice ? 0.1 : 0.22,
            timeline
          );
        }
      } catch {
        // Ignore browser autoplay block until user gesture
      }
    },
    [stopAllAudio]
  );

  // Render helper for current canvas
  const paintFrame = useCallback(
    (sec: number, timeline: ResolvedFilmTimeline = timelineRef.current) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderOpenMotionFrame(
        ctx,
        canvas.width,
        canvas.height,
        sec,
        aspectRatio,
        showSubtitles,
        timeline
      );
    },
    [aspectRatio, showSubtitles]
  );

  // Keep canvas painted when paused or settings/timeline change
  useEffect(() => {
    paintFrame(timeRef.current, resolvedTimeline);
  }, [paintFrame, resolvedTimeline]);

  // 60fps animation loop + synced audio tracks
  useEffect(() => {
    if (!isPlaying) {
      cancelAnimationFrame(rafRef.current);
      stopAllAudio();
      return;
    }

    const activeTimeline = resolvedTimeline;
    void startPlaybackAudio(
      timeRef.current,
      musicEnabled,
      voiceoverEnabled,
      voiceMode,
      speakerId,
      voiceRate,
      activeTimeline
    );

    lastFrameTsRef.current = performance.now();
    let uiSyncAccumulator = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;
      const totalDur = activeTimeline.totalDurationSec;

      let nextTime = timeRef.current + dt;
      if (nextTime >= totalDur) {
        nextTime = totalDur;
        timeRef.current = nextTime;
        paintFrame(nextTime, activeTimeline);
        setCurrentTime(nextTime);
        setIsPlaying(false);
        stopAllAudio();
        return;
      }

      timeRef.current = nextTime;
      paintFrame(nextTime, activeTimeline);

      // In browser speech fallback mode, speak each scene cleanly when crossing scene boundaries
      if (voiceoverEnabled && voiceMode === 'browser_speech') {
        const currentScene = getSceneAtTime(nextTime, activeTimeline);
        if (currentScene.id !== lastSpokenSceneIdRef.current) {
          lastSpokenSceneIdRef.current = currentScene.id;
          speakBrowserChineseNarration(currentScene.subtitle, Math.max(1.15, voiceRate + 0.1));
        }
      }

      uiSyncAccumulator += dt;
      if (uiSyncAccumulator >= 0.08) {
        uiSyncAccumulator = 0;
        setCurrentTime(nextTime);
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafRef.current);
      stopAllAudio();
    };
  }, [
    isPlaying,
    musicEnabled,
    voiceoverEnabled,
    voiceMode,
    voiceReadySpeaker,
    speakerId,
    voiceRate,
    resolvedTimeline,
    paintFrame,
    startPlaybackAudio,
    stopAllAudio,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
      ttsAbortRef.current?.abort();
      stopAllAudio();
    };
  }, [stopAllAudio]);

  // Synthesize all 6 scenes with Gemini TTS + measure trimmed durations so visuals lock 100% to speech
  const ensureAiVoiceoverReady = useCallback(
    async (
      targetSpeaker: VoiceoverSpeakerId,
      options?: { autoEnableAndReplay?: boolean }
    ): Promise<Record<string, ArrayBuffer> | null> => {
      const cached = wavCacheBySpeakerRef.current[targetSpeaker];
      if (cached && Object.keys(cached).length === OPEN_MOTION_SCENES.length) {
        if (!durationsBySpeaker[targetSpeaker]) {
          const measured = await measureTrimmedWavDurations(cached);
          setDurationsBySpeaker((prev) => ({ ...prev, [targetSpeaker]: measured }));
        }
        setVoiceMode('ai_tts');
        setVoiceReadySpeaker(targetSpeaker);
        setVoiceSynthesis({
          loading: false,
          completed: OPEN_MOTION_SCENES.length,
          total: OPEN_MOTION_SCENES.length,
          notice: null,
        });
        if (options?.autoEnableAndReplay) {
          setVoiceoverEnabled(true);
          timeRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(true);
        }
        return cached;
      }

      ttsAbortRef.current?.abort();
      const controller = new AbortController();
      ttsAbortRef.current = controller;

      setVoiceSynthesis({
        loading: true,
        completed: 0,
        total: OPEN_MOTION_SCENES.length,
        notice: null,
      });

      try {
        const bundle = await synthesizeAllSceneVoiceovers(
          targetSpeaker,
          (completed, total) => {
            setVoiceSynthesis((prev) => ({ ...prev, completed, total }));
          },
          controller.signal
        );

        if (bundle.mode === 'ai_tts') {
          wavCacheBySpeakerRef.current[targetSpeaker] = bundle.wavByScene;
          const measured = await measureTrimmedWavDurations(bundle.wavByScene);
          setDurationsBySpeaker((prev) => ({ ...prev, [targetSpeaker]: measured }));
          setVoiceMode('ai_tts');
          setVoiceReadySpeaker(targetSpeaker);
          setVoiceSynthesis({
            loading: false,
            completed: OPEN_MOTION_SCENES.length,
            total: OPEN_MOTION_SCENES.length,
            notice: null,
          });
          if (options?.autoEnableAndReplay) {
            setVoiceoverEnabled(true);
            setMusicEnabled(true);
            timeRef.current = 0;
            setCurrentTime(0);
            setIsPlaying(true);
          }
          pushToast(
            'AI 中文解说已就绪并自动音画对齐',
            '已自动裁剪静音并按解说实际时长对齐 6 幕镜头与字幕。',
            'success'
          );
          return bundle.wavByScene;
        }

        // Graceful fallback to browser native Chinese SpeechSynthesis
        setVoiceMode('browser_speech');
        setVoiceReadySpeaker(null);
        setVoiceSynthesis({
          loading: false,
          completed: 0,
          total: OPEN_MOTION_SCENES.length,
          notice:
            bundle.fallbackMessage ||
            '当前未启用服务端语音模型，已自动切换浏览器本地中文朗读（支持实时预览）。',
        });
        if (options?.autoEnableAndReplay) {
          setVoiceoverEnabled(true);
          timeRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(true);
        }
        return null;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return null;
        setVoiceMode('browser_speech');
        setVoiceSynthesis({
          loading: false,
          completed: 0,
          total: OPEN_MOTION_SCENES.length,
          notice: '实时语音合成请求异常，已自动切换浏览器本地中文朗读。',
        });
        if (options?.autoEnableAndReplay) {
          setVoiceoverEnabled(true);
        }
        return null;
      }
    },
    [durationsBySpeaker, pushToast]
  );

  const handleToggleVoiceover = async () => {
    if (voiceoverEnabled) {
      setVoiceoverEnabled(false);
      stopBrowserChineseNarration();
      return;
    }
    setVoiceoverEnabled(true);
    const cached = wavCacheBySpeakerRef.current[speakerId];
    if (cached && Object.keys(cached).length === OPEN_MOTION_SCENES.length) {
      setVoiceMode('ai_tts');
      setVoiceReadySpeaker(speakerId);
      timeRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(true);
      return;
    }
    await ensureAiVoiceoverReady(speakerId, { autoEnableAndReplay: true });
  };

  const handleSpeakerChange = async (nextSpeaker: VoiceoverSpeakerId) => {
    setSpeakerId(nextSpeaker);
    if (voiceoverEnabled) {
      await ensureAiVoiceoverReady(nextSpeaker, { autoEnableAndReplay: true });
    }
  };

  const handleAuditionScene = async (scene: ResolvedSceneTiming) => {
    setIsPlaying(false);
    stopAllAudio();
    setAuditionSceneId(scene.id);
    timeRef.current = scene.startSec + 0.05;
    setCurrentTime(scene.startSec + 0.05);
    paintFrame(scene.startSec + 0.05, resolvedTimeline);

    // Check cached AI WAV first
    let wavBuf = wavCacheBySpeakerRef.current[speakerId]?.[scene.id];
    if (!wavBuf && voiceMode !== 'browser_speech') {
      try {
        const res = await synthesizeSceneVoiceoverWav(scene, speakerId);
        if (res.source === 'live_llm' && res.wavBuffer) {
          wavBuf = res.wavBuffer;
          wavCacheBySpeakerRef.current[speakerId] = {
            ...(wavCacheBySpeakerRef.current[speakerId] || {}),
            [scene.id]: res.wavBuffer,
          };
        }
      } catch {
        // fall through to browser speech
      }
    }

    if (wavBuf && typeof AudioContext !== 'undefined') {
      try {
        const ctx = new AudioContext();
        await ctx.resume();
        audioCtxRef.current = ctx;
        const { decodedByScene } = await decodeVoiceoverClips(ctx, { [scene.id]: wavBuf });
        const buf = decodedByScene[scene.id];
        if (buf) {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.setValueAtTime(voiceRate, ctx.currentTime);
          src.connect(ctx.destination);
          src.onended = () => setAuditionSceneId(null);
          auditionSourceRef.current = src;
          src.start();
          return;
        }
      } catch {
        // fallback to browser speech
      }
    }

    const ok = speakBrowserChineseNarration(scene.subtitle, Math.max(1.15, voiceRate + 0.1));
    if (!ok) {
      setAuditionSceneId(null);
      pushToast('当前浏览器不支持语音播放', '请检查系统音频设备或切换新版 Chrome / Edge', 'info');
    } else {
      setTimeout(() => {
        setAuditionSceneId((curr) => (curr === scene.id ? null : curr));
      }, 5000);
    }
  };

  const handleTogglePlay = () => {
    if (timeRef.current >= resolvedTimeline.totalDurationSec - 0.1) {
      timeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleRestart = () => {
    timeRef.current = 0;
    setCurrentTime(0);
    paintFrame(0, resolvedTimeline);
    if (isPlaying) {
      void startPlaybackAudio(
        0,
        musicEnabled,
        voiceoverEnabled,
        voiceMode,
        speakerId,
        voiceRate,
        resolvedTimeline
      );
    } else {
      setIsPlaying(true);
    }
  };

  const handleSeek = (sec: number, autoPlay?: boolean) => {
    const clamped = Math.max(0, Math.min(resolvedTimeline.totalDurationSec, sec));
    timeRef.current = clamped;
    setCurrentTime(clamped);
    paintFrame(clamped, resolvedTimeline);
    if (autoPlay) {
      if (isPlaying) {
        void startPlaybackAudio(
          clamped,
          musicEnabled,
          voiceoverEnabled,
          voiceMode,
          speakerId,
          voiceRate,
          resolvedTimeline
        );
      } else {
        setIsPlaying(true);
      }
    } else if (isPlaying) {
      void startPlaybackAudio(
        clamped,
        musicEnabled,
        voiceoverEnabled,
        voiceMode,
        speakerId,
        voiceRate,
        resolvedTimeline
      );
    }
  };

  const handleExportVideo = async () => {
    if (exportState.running) return;
    setIsPlaying(false);
    stopAllAudio();

    let voiceClips = wavCacheBySpeakerRef.current[speakerId];
    if (
      voiceoverEnabled &&
      (!voiceClips || Object.keys(voiceClips).length < OPEN_MOTION_SCENES.length)
    ) {
      const synthesized = await ensureAiVoiceoverReady(speakerId);
      if (synthesized) voiceClips = synthesized;
    }

    const controller = new AbortController();
    exportAbortRef.current = controller;
    setExportState({
      running: true,
      percent: 0,
      elapsedSec: 0,
      totalSec: resolvedTimeline.totalDurationSec,
      doneFilename: null,
      includedVoiceover: false,
      error: null,
    });

    try {
      const result = await exportOpenMotionVideo({
        aspectRatio,
        showSubtitles,
        includeAudio: true,
        voiceoverWavByScene:
          voiceClips && Object.keys(voiceClips).length > 0 ? voiceClips : undefined,
        voicePlaybackRate: voiceRate,
        signal: controller.signal,
        onProgress: (percent, elapsedSec, totalSec) => {
          setExportState((prev) => ({ ...prev, percent, elapsedSec, totalSec }));
        },
      });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setExportState({
        running: false,
        percent: 100,
        elapsedSec: result.totalDurationSec,
        totalSec: result.totalDurationSec,
        doneFilename: result.filename,
        includedVoiceover: result.includesVoiceover,
        error: null,
      });
      pushToast(
        '宣传片已导出完成',
        result.includesVoiceover
          ? `已按音画同步时间轴混入中文解说与配乐：${result.filename}`
          : `已开始下载高清视频文件：${result.filename}`,
        'success'
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : '视频导出失败';
      setExportState({
        running: false,
        percent: 0,
        elapsedSec: 0,
        totalSec: resolvedTimeline.totalDurationSec,
        doneFilename: null,
        includedVoiceover: false,
        error: message === '已取消视频导出' ? null : message,
      });
    } finally {
      exportAbortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const handleDownloadMotionMd = () => {
    const blob = new Blob([MOTION_MD_SOURCE], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yunshu-launch-film-spec.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    pushToast('已下载宣传片分镜规范', '分镜脚本与视觉规范文件已保存到本地', 'success');
  };

  const handleCopyText = async (type: 'script' | 'spec') => {
    const text =
      type === 'spec'
        ? MOTION_MD_SOURCE
        : resolvedTimeline.scenes
            .map(
              (s) =>
                `[${formatTimecode(s.startSec, resolvedTimeline.totalDurationSec)}–${formatTimecode(
                  s.endSec,
                  resolvedTimeline.totalDurationSec
                )}] ${s.index}. ${s.title}\n口播：${s.subtitle}`
            )
            .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(type);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      pushToast('剪贴板受限', '当前浏览器环境限制剪贴板访问，请直接下载规范文件', 'info');
    }
  };

  const handleJumpToFeature = (scene: ResolvedSceneTiming) => {
    stopAllAudio();
    setIsPlaying(false);
    if (!isAuthenticated) {
      loginAsRole(scene.targetRole);
      setTimeout(() => setActivePage(scene.targetPage), 30);
      return;
    }
    switchRole(scene.targetRole, true);
    setActivePage(scene.targetPage);
  };

  const totalDur = resolvedTimeline.totalDurationSec;
  const activeScene = getSceneAtTime(currentTime, resolvedTimeline);
  const canvasW = aspectRatio === '16:9' ? 1280 : 720;
  const canvasH = aspectRatio === '16:9' ? 720 : 1280;
  const hasReadyAiVoice =
    voiceMode === 'ai_tts' &&
    voiceReadySpeaker === speakerId &&
    Boolean(wavCacheBySpeakerRef.current[speakerId]);

  return (
    <div className={standalone ? 'min-h-screen bg-white text-slate-900' : 'space-y-8'}>
      <div className={standalone ? 'max-w-[1320px] mx-auto px-5 lg:px-10 py-8 space-y-8' : 'space-y-8'}>
        {/* Top Masthead & Primary Export Action */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="space-y-1.5 min-w-0">
            {standalone && onBackToLogin && (
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setIsPlaying(false);
                  onBackToLogin();
                }}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-teal-700 mb-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>返回账号登录</span>
              </button>
            )}
            <div className="flex items-center gap-2 text-[13px] font-medium text-teal-700">
              <Film className="w-4 h-4 shrink-0" />
              <span>品牌发布宣传片工作室 · AI 音画自适应对齐</span>
            </div>
            <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-slate-900 leading-tight">
              云枢智费（EEMP V1.5）新品发布宣传片
            </h1>
            <p className="text-[14px] text-slate-600 max-w-2xl leading-relaxed">
              6 幕动态演绎新一代智能费控的 5 大核心差异化能力：支持 AI 中文语音解说自动裁剪静音、镜头与字幕按真实语音时长自适应锁帧，并可一键混音导出高清视频。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadMotionMd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700 transition-colors whitespace-nowrap"
            >
              <Code2 className="w-4 h-4 text-slate-500" />
              <span>下载分镜规范</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyText('script')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700 transition-colors whitespace-nowrap"
            >
              {copiedKey === 'script' ? (
                <Check className="w-4 h-4 text-teal-700" />
              ) : (
                <Copy className="w-4 h-4 text-slate-500" />
              )}
              <span>{copiedKey === 'script' ? '已复制分镜脚本' : '复制口播脚本'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportVideo}
              disabled={exportState.running || voiceSynthesis.loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-teal-700/60 text-white text-[13.5px] font-semibold shadow-xs transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportState.running
                  ? `正在渲染导出 (${exportState.percent}%)`
                  : `导出 ${aspectRatio} 高清视频`}
              </span>
            </button>
          </div>
        </header>

        {/* Voiceover Synthesis Progress or Mode Notice */}
        {(voiceSynthesis.loading || voiceSynthesis.notice || hasReadyAiVoice) && (
          <div className="rounded-xl border border-slate-200 bg-[#F7F9F9] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
            {voiceSynthesis.loading ? (
              <div className="flex items-center gap-2.5 text-slate-800">
                <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                <span className="font-medium">
                  正在通过 AI 语音模型合成 6 幕中文发布会解说并计算音画同步时间轴（
                  <span className="font-mono tabular-nums text-teal-700">
                    {voiceSynthesis.completed}/{voiceSynthesis.total}
                  </span>
                  ）...
                </span>
              </div>
            ) : hasReadyAiVoice ? (
              <div className="flex items-center gap-2 text-slate-700">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  <strong className="text-slate-900">AI 中文解说已音画锁帧对齐</strong>（
                  {VOICEOVER_SPEAKERS.find((s) => s.id === speakerId)?.label} · {voiceRate}x 语速 ·
                  总片长 <span className="font-mono tabular-nums">{totalDur.toFixed(1)}s</span>）——
                  每幕画面与字幕均已匹配真实语音时长，不拖延、不截断。
                </span>
              </div>
            ) : (
              <div className="text-slate-600">{voiceSynthesis.notice}</div>
            )}
          </div>
        )}

        {/* Export Live Progress / Completion Notice */}
        {(exportState.running || exportState.doneFilename || exportState.error) && (
          <div className="rounded-xl border border-slate-200 bg-[#F7F9F9] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {exportState.running ? (
              <>
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-slate-900">
                      正在按音画对齐时间轴实时录制高清画幅
                      {hasReadyAiVoice ? ' + 中文语音解说 + 配乐' : ' + 合成配乐'}（{aspectRatio}）...
                    </span>
                    <span className="font-mono font-semibold text-teal-700 tabular-nums">
                      {formatTimecode(exportState.elapsedSec, exportState.totalSec)} /{' '}
                      {formatTimecode(exportState.totalSec, exportState.totalSec)} ·{' '}
                      {exportState.percent}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-teal-700 transition-colors"
                      style={{ width: `${exportState.percent}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancelExport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>取消录制</span>
                </button>
              </>
            ) : exportState.error ? (
              <div className="text-[13px] font-medium text-rose-700">{exportState.error}</div>
            ) : (
              <div className="text-[13.5px] text-slate-800">
                <span className="font-semibold text-teal-700">高清宣传片已导出完成：</span>
                <span className="font-mono text-slate-700">{exportState.doneFilename}</span>
                <span className="text-slate-500 ml-2">
                  {exportState.includedVoiceover
                    ? '（已按音画同步时间轴混入中文解说、字幕与背景配乐）'
                    : '（已包含动态图形、字幕与合成配乐；开启 AI 中文解说后导出可同步写入人声）'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Primary Cinema Stage + Playback Controls */}
        <section className="space-y-4">
          {/* Format, Voiceover & Audio Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#F7F9F9] border border-slate-200">
              <button
                type="button"
                onClick={() => setAspectRatio('16:9')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                  aspectRatio === '16:9'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>16:9 发布会横屏</span>
              </button>
              <button
                type="button"
                onClick={() => setAspectRatio('9:16')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                  aspectRatio === '9:16'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>9:16 短视频竖屏</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              {/* Chinese Voiceover Primary Toggle */}
              <button
                type="button"
                onClick={handleToggleVoiceover}
                disabled={voiceSynthesis.loading}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border transition-colors ${
                  voiceoverEnabled
                    ? 'border-teal-600 bg-teal-700 text-white font-medium hover:bg-teal-800'
                    : 'border-teal-200 bg-teal-50/70 text-teal-800 font-medium hover:bg-teal-100/70'
                }`}
              >
                {voiceSynthesis.loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : voiceoverEnabled ? (
                  <Mic className="w-4 h-4" />
                ) : (
                  <MicOff className="w-4 h-4" />
                )}
                <span>
                  {voiceSynthesis.loading
                    ? `合成解说 ${voiceSynthesis.completed}/${voiceSynthesis.total}`
                    : voiceoverEnabled
                    ? '中文语音解说：已开启'
                    : '开启中文语音解说'}
                </span>
              </button>

              {/* Speaker Voice Selector */}
              <select
                value={speakerId}
                onChange={(e) => void handleSpeakerChange(e.target.value as VoiceoverSpeakerId)}
                disabled={voiceSynthesis.loading}
                aria-label="选择中文解说音色"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-700 outline-none focus:border-teal-600 transition-colors cursor-pointer"
              >
                {VOICEOVER_SPEAKERS.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.label}
                  </option>
                ))}
              </select>

              {/* Speech Rate Selector */}
              <select
                value={voiceRate}
                onChange={(e) => setVoiceRate(Number(e.target.value))}
                disabled={voiceSynthesis.loading}
                aria-label="选择解说语速"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-700 outline-none focus:border-teal-600 transition-colors cursor-pointer tabular-nums"
              >
                {VOICE_SPEED_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setMusicEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors ${
                  musicEnabled
                    ? 'border-teal-200 bg-teal-50/70 text-teal-800 font-medium'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {musicEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{musicEnabled ? '背景配乐：开' : '背景配乐'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSubtitles((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors ${
                  showSubtitles
                    ? 'border-teal-200 bg-teal-50/70 text-teal-800 font-medium'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Subtitles className="w-4 h-4" />
                <span>{showSubtitles ? '字幕：开' : '字幕：关'}</span>
              </button>
            </div>
          </div>

          {/* Live 60fps Canvas Viewport */}
          <div className="rounded-xl border border-slate-200 bg-[#F7F9F9] p-3 sm:p-5 flex justify-center">
            <div
              className={`relative overflow-hidden rounded-lg border border-slate-200/90 bg-white shadow-sm ${
                aspectRatio === '16:9' ? 'w-full max-w-[1040px] aspect-video' : 'w-full max-w-[380px] aspect-[9/16]'
              }`}
            >
              <canvas
                ref={canvasRef}
                width={canvasW}
                height={canvasH}
                onClick={handleTogglePlay}
                className="w-full h-full block cursor-pointer"
              />

              {/* Subtle centered play overlay only when paused */}
              {!isPlaying && !exportState.running && (
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label="播放宣传片"
                  className="absolute inset-0 flex items-center justify-center bg-slate-900/15 hover:bg-slate-900/20 transition-colors"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-700 text-white shadow-lg">
                    <Play className="w-7 h-7 ml-1" />
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Transport Bar & Interactive Timeline Scrubber */}
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[13px] font-semibold transition-colors"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isPlaying ? '暂停' : currentTime >= totalDur ? '重播' : '播放'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-medium transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>从头播放</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[13px]">
                <span className="font-medium text-slate-900">
                  第 {activeScene.index} 幕 · {activeScene.title}
                </span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {formatTimecode(currentTime, totalDur)} / {formatTimecode(totalDur, totalDur)}
                </span>
              </div>
            </div>

            {/* Scrubber Track with 6 Scene Markers */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={totalDur}
                step={0.1}
                value={Math.min(currentTime, totalDur)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="宣传片播放进度"
                className="w-full accent-teal-700 cursor-pointer h-1.5"
              />
              <div className="grid grid-cols-6 gap-1.5">
                {resolvedTimeline.scenes.map((scene) => {
                  const isCurrent = activeScene.id === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => handleSeek(scene.startSec + 0.05, true)}
                      className={`text-left px-2.5 py-1.5 rounded-md border text-[12px] transition-colors truncate ${
                        isCurrent
                          ? 'border-teal-600 bg-teal-50/70 text-teal-900 font-semibold'
                          : 'border-slate-200/80 bg-[#F7F9F9] text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-mono mr-1.5 text-teal-700">{scene.index}</span>
                      <span className="hidden md:inline">{scene.title.split(' · ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 6-Scene Storyboard & Interactive Product Jump List */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[19px] font-semibold text-slate-900">
                6 幕核心差异化分镜（点击即可定位播放、试听中文解说或直达体验）
              </h2>
              <p className="text-[13.5px] text-slate-500 mt-0.5">
                每一幕镜头与口播解说均对应云枢智费真实运行的底层能力。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMotionSpec((v) => !v)}
              className="text-[13px] font-medium text-teal-700 hover:text-teal-800 transition-colors shrink-0"
            >
              {showMotionSpec ? '收起分镜与视觉规范' : '查看分镜与视觉规范'}
            </button>
          </div>

          <div className="border-t border-slate-200 divide-y divide-slate-200">
            {resolvedTimeline.scenes.map((scene) => {
              const isCurrent = activeScene.id === scene.id;
              const isAuditioning = auditionSceneId === scene.id;
              return (
                <div
                  key={scene.id}
                  className={`py-4 px-3 -mx-3 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isCurrent ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleSeek(scene.startSec + 0.05, true)}
                      className="shrink-0 text-left group"
                    >
                      <div className="font-mono text-[15px] font-bold text-teal-700 tabular-nums">
                        {scene.index}
                      </div>
                      <div className="font-mono text-[12px] text-slate-400 tabular-nums mt-0.5">
                        {formatTimecode(scene.startSec, totalDur)}–{formatTimecode(scene.endSec, totalDur)}
                      </div>
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleSeek(scene.startSec + 0.05, true)}
                          className="text-[15px] font-semibold text-slate-900 hover:text-teal-700 transition-colors text-left"
                        >
                          {scene.title}
                        </button>
                        <span className="text-[12.5px] font-medium text-teal-700 tabular-nums">
                          {scene.highlightMetric}
                        </span>
                      </div>
                      <p className="text-[13.5px] text-slate-600 leading-relaxed">
                        {scene.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 lg:pl-0">
                    <button
                      type="button"
                      onClick={() => void handleAuditionScene(scene)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isAuditioning
                          ? 'border-teal-600 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5 text-teal-700" />
                      <span>{isAuditioning ? '正在试听...' : '试听解说'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSeek(scene.startSec + 0.05, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 text-teal-700" />
                      <span>播放此幕</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJumpToFeature(scene)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50/60 hover:bg-teal-100/70 text-[13px] font-medium text-teal-800 transition-colors whitespace-nowrap"
                    >
                      <span>{scene.ctaLabel}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Collapsible OpenMotion Motion.md Specification Inspector */}
        {showMotionSpec && (
          <section className="rounded-xl border border-slate-200 bg-[#F7F9F9] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900">
                <Code2 className="w-4 h-4 text-teal-700" />
                <span>云枢智费品牌宣传片分镜与视觉规范</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyText('spec')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-medium text-slate-700 transition-colors"
                >
                  {copiedKey === 'spec' ? (
                    <Check className="w-3.5 h-3.5 text-teal-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'spec' ? '已复制' : '复制规范'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMotionMd}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-[12.5px] font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>下载 .md</span>
                </button>
              </div>
            </div>
            <pre className="p-5 text-[13px] leading-relaxed font-mono text-slate-700 overflow-x-auto whitespace-pre-wrap">
              {MOTION_MD_SOURCE}
            </pre>
          </section>
        )}
      </div>
    </div>
  );
};
