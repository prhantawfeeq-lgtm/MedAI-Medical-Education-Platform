import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Volume2,
  Send,
  Loader2,
  AlertCircle,
  Headphones,
  Play,
  Pause,
} from 'lucide-react';
import type { VoiceLearningTurn } from '../types/medai';
import { apiPost, blobToBase64 } from '../utils/api';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { BilingualText } from '../components/BilingualText';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

const VOICE_SAMPLES = [
  'ما الفرق بين البنسلينات والسيفالوسبورينات من حيث آلية العمل؟',
  'اشرح لي باختصار وظيفة الكبيبة الكلوية ومعدل الترشيح الكبيبي GFR.',
  'لماذا يحدث ارتفاع البوتاسيوم مع مثبطات الإنزيم المحول للأنجيوتنسين ACE inhibitors؟',
];

export const VoiceLearningScreen: React.FC = () => {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [textFallback, setTextFallback] = useState('');
  const [turns, setTurns] = useState<VoiceLearningTurn[]>([]);
  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { recordStudiedTopic } = useSmartMemory();

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      audioRef.current?.pause();
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const playOrToggleTurnAudio = (turn: VoiceLearningTurn) => {
    if (!turn.audioBase64 || !turn.mimeType) return;
    if (playingTurnId === turn.id && audioRef.current) {
      if (isAudioPlaying) {
        audioRef.current.pause();
        setIsAudioPlaying(false);
      } else {
        void audioRef.current.play();
        setIsAudioPlaying(true);
      }
      return;
    }

    audioRef.current?.pause();
    const audio = new Audio(`data:${turn.mimeType};base64,${turn.audioBase64}`);
    audioRef.current = audio;
    setPlayingTurnId(turn.id);
    setIsAudioPlaying(true);
    audio.onended = () => setIsAudioPlaying(false);
    audio.onpause = () => setIsAudioPlaying(false);
    audio.onplay = () => setIsAudioPlaying(true);
    audio.play().catch(() => {
      setIsAudioPlaying(false);
    });
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        stopTimer();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        await submitAudio(blob, recorder.mimeType || 'audio/webm');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError('تعذر الوصول إلى الميكروفون. تأكد من منح الإذن أو اكتب سؤالك بالأسفل للاستماع للإجابة المنطوقة.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const submitAudio = async (blob: Blob, mimeType: string) => {
    setProcessing(true);
    setError(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await apiPost<Omit<VoiceLearningTurn, 'id' | 'timestamp'>>('/api/voice/ask', {
        audioBase64,
        mimeType,
      });
      pushTurn(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر معالجة السؤال الصوتي.');
    } finally {
      setProcessing(false);
    }
  };

  const submitTextQuestion = async (question: string) => {
    const q = question.trim();
    if (!q || processing) return;
    setProcessing(true);
    setError(null);
    setTextFallback('');
    try {
      const res = await apiPost<Omit<VoiceLearningTurn, 'id' | 'timestamp'>>('/api/voice/ask', {
        textQuestion: q,
      });
      pushTurn(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توليد الإجابة الصوتية.');
    } finally {
      setProcessing(false);
    }
  };

  const pushTurn = (res: Omit<VoiceLearningTurn, 'id' | 'timestamp'>) => {
    const turn: VoiceLearningTurn = {
      id: `v-${Date.now()}`,
      ...res,
      timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    };
    setTurns((prev) => [turn, ...prev]);
    void recordStudiedTopic({
      topicTitleArabic: turn.transcript.slice(0, 120),
      topicTitleEnglish: turn.keyTerms?.[0]?.english || 'Voice Medical Q&A',
      subject: 'Voice Medical Learning',
      sourceFeature: 'voice',
      summaryFactArabic: turn.spokenSummaryArabic || turn.answerArabic.slice(0, 300),
      fullExplanationArabic: turn.answerArabic,
    });

    if (turn.audioBase64 && turn.mimeType) {
      playOrToggleTurnAudio(turn);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0A1F44]">التعلّم الصوتي الطبي</h1>
        <p className="text-sm text-slate-600 mt-1">
          اسأل بصوتك بالعربية مع المصطلحات الإنجليزية واستمع لإجابة طبية واضحة مع إمكانية الإيقاف والاستئناف وعرض النص المتزامن.
        </p>
      </div>

      {/* Microphone Studio Panel */}
      <div className="rounded-3xl bg-[#0A1F44] text-white p-6 md:p-8 flex flex-col items-center text-center gap-5">
        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2 text-xs text-[#22D3EE]">
            <Headphones className="h-4 w-4" />
            <span className="font-bold">جلسة سؤال وجواب صوتية</span>
          </div>
          <h2 className="text-lg md:text-xl font-extrabold">
            {recording
              ? `جارٍ الاستماع... ${seconds} ثانية`
              : processing
                ? 'جارٍ تفريغ الصوت وتحضير الإجابة المنطوقة...'
                : 'اضغط على الميكروفون واطرح سؤالك الطبي'}
          </h2>
        </div>

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={processing}
          className={`h-20 w-20 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer disabled:opacity-60 ${
            recording
              ? 'bg-red-500 hover:bg-red-600 text-white ring-8 ring-red-500/25'
              : 'bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] ring-8 ring-[#06B6D4]/20'
          }`}
          aria-label={recording ? 'إيقاف التسجيل' : 'بدء التسجيل الصوتي'}
        >
          {processing ? (
            <Loader2 className="h-8 w-8 animate-spin" />
          ) : recording ? (
            <Square className="h-7 w-7 fill-current" />
          ) : (
            <Mic className="h-8 w-8" />
          )}
        </button>

        <p className="text-xs text-slate-300 max-w-md">
          {recording
            ? 'اضغط لإيقاف التسجيل وإرسال السؤال للمعلم الصوتي'
            : 'يتم تحويل سؤالك إلى نص وتوليد إجابة صوتية عبر الخادم الآمن'}
        </p>

        {/* Quick Sample Voice Prompts */}
        <div className="w-full pt-2 border-t border-white/10 space-y-2">
          <p className="text-xs text-slate-300 font-semibold">أو جرّب سؤالاً سريعاً للاستماع للإجابة الصوتية:</p>
          <div className="flex flex-wrap justify-center gap-2">
            {VOICE_SAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={processing || recording}
                onClick={() => submitTextQuestion(sample)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Text Fallback Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitTextQuestion(textFallback);
        }}
        className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={textFallback}
          onChange={(e) => setTextFallback(e.target.value)}
          placeholder="أو اكتب سؤالك هنا للحصول على إجابة مكتوبة ومنطوقة بالصوت..."
          className="flex-1 h-11 px-3 text-sm text-[#0A1F44] focus:outline-none"
        />
        <button
          type="submit"
          disabled={processing || !textFallback.trim()}
          className="min-h-[44px] px-5 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>أجب بالصوت والنص</span>
          <Send className="h-4 w-4" />
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Voice History Turns */}
      <div className="space-y-4">
        {turns.map((turn) => {
          const isCurrentPlaying = playingTurnId === turn.id && isAudioPlaying;
          return (
            <div key={turn.id} className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-bold text-[#0E7490]">السؤال المفرّغ</p>
                  <p className="text-sm font-bold text-[#0A1F44] mt-0.5">{turn.transcript}</p>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">{turn.timestamp}</span>
              </div>

              {turn.audioBase64 && turn.mimeType && (
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0A1F44] shrink-0">
                    <Volume2 className="h-4 w-4 text-[#0E7490]" />
                    <span>الإجابة الصوتية</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => playOrToggleTurnAudio(turn)}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0A1F44] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isCurrentPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>إيقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>تشغيل / استئناف الصوت</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {turn.spokenSummaryArabic && (
                <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 px-4 py-3 text-xs md:text-sm text-[#0A1F44]">
                  <span className="font-bold text-[#0E7490] ml-1.5">النص المنطوق أثناء الاستماع:</span>
                  <BilingualText text={turn.spokenSummaryArabic} className="inline" />
                </div>
              )}

              <BilingualText text={turn.answerArabic} className="text-sm md:text-[15px]" />

              {turn.keyTerms?.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {turn.keyTerms.map((term, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[#0A1F44]">{term.arabic}</span>
                      <span dir="ltr" className="font-medical-en font-bold text-[#0E7490]">
                        {term.english}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <DisclaimerBanner compact />
    </div>
  );
};
