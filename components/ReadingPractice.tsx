
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { GoogleGenAI, Type, Modality } from '@google/genai';
import { CEFRLevel, ReadingText, VocabularyWord } from '../types';

interface ReadingPracticeProps {
  currentLevel: CEFRLevel;
  onAddVocabulary?: (word: VocabularyWord) => void;
  savedReadings: ReadingText[];
  onSaveReading: (reading: ReadingText) => void;
}

function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(data: Uint8Array, ctx: AudioContext): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer, 0, Math.floor(data.byteLength / 2));
  const buffer = ctx.createBuffer(1, dataInt16.length, 24000);
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < dataInt16.length; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  return buffer;
}

const ReadingPractice: React.FC<ReadingPracticeProps> = ({ currentLevel, onAddVocabulary, savedReadings, onSaveReading }) => {
  const [reading, setReading] = useState<ReadingText | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedWord, setSelectedWord] = useState<VocabularyWord | null>(null);
  const [playingText, setPlayingText] = useState<string | null>(null);
  const [loadingAudioText, setLoadingAudioText] = useState<string | null>(null);
  
  const audioCache = useRef<Map<string, AudioBuffer>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);

  const fetchAudioBuffer = useCallback(async (text: string, ctx: AudioContext) => {
    if (!text || audioCache.current.has(text)) return audioCache.current.get(text);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
        },
      });
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const audioData = decodeBase64(base64Audio);
        const buffer = await decodeAudioData(audioData, ctx);
        audioCache.current.set(text, buffer);
        return buffer;
      }
    } catch (err) {
      console.warn('TTS failed:', err);
    }
    return null;
  }, []);

  useEffect(() => {
    if (!reading) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = audioCtxRef.current;
    
    // 重要な語彙のみを先行取得して負荷を軽減
    const prefetch = async () => {
      for (const v of reading.vocabulary.slice(0, 3)) {
        if (!audioCache.current.has(v.word)) {
          await fetchAudioBuffer(v.word, ctx);
          await new Promise(r => setTimeout(r, 200));
        }
      }
    };
    prefetch();
  }, [reading, fetchAudioBuffer]);

  const generateReading = async () => {
    setIsLoading(true);
    setSelectedWord(null);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Generate an educational reading passage for level ${currentLevel}. Topic: "Cultural Exchange". Include 5 vocab words as JSON.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              content: { type: Type.STRING },
              level: { type: Type.STRING },
              vocabulary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    example: { type: Type.STRING }
                  },
                  required: ['word', 'meaning', 'example']
                }
              }
            },
            required: ['title', 'content', 'level', 'vocabulary']
          }
        }
      });

      const data = JSON.parse(response.text.trim());
      const newReading: ReadingText = {
        ...data,
        id: Math.random().toString(36).substr(2, 9),
        timestamp: Date.now()
      };
      setReading(newReading);
      onSaveReading(newReading);
    } catch (err) {
      console.error('Failed to generate reading:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const playTTS = useCallback(async (text: string) => {
    if (!text || playingText) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = audioCtxRef.current;
    
    let buffer = audioCache.current.get(text);
    if (!buffer) {
      setLoadingAudioText(text);
      buffer = await fetchAudioBuffer(text, ctx) || undefined;
      setLoadingAudioText(null);
    }

    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      setPlayingText(text);
      source.onended = () => setPlayingText(null);
      source.start();
    }
  }, [playingText, fetchAudioBuffer]);

  const handleWordClick = (wordStr: string) => {
    const cleanWord = wordStr.toLowerCase().replace(/[.,!?;:]/g, '');
    const vocab = reading?.vocabulary.find(v => v.word.toLowerCase() === cleanWord);
    if (vocab) setSelectedWord(vocab);
  };

  const SpeakerIcon = ({ text, className = "w-5 h-5", label = "" }: { text: string, className?: string, label?: string }) => {
    const isLoading = loadingAudioText === text;
    const isPlaying = playingText === text;
    const isCached = audioCache.current.has(text);
    return (
      <button 
        onClick={(e) => { e.stopPropagation(); playTTS(text); }}
        disabled={isLoading || (playingText !== null && playingText !== text)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-all relative ${
          isPlaying ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600'
        }`}
      >
        {isLoading ? (
          <svg className={`animate-spin ${className}`} fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
        ) : (
          <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
        )}
        {label && <span className="text-xs font-bold uppercase tracking-tight">{label}</span>}
        {isCached && !isPlaying && <span className="absolute -top-1 -right-1 w-2 h-2 bg-indigo-400 rounded-full"></span>}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">スマート・リーディング</h2>
          <p className="text-slate-500">文章を読んで語彙を増やしましょう。</p>
        </div>
        <div className="flex gap-2">
          {savedReadings.length > 0 && (
            <div className="relative group">
              <button className="px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-600 font-bold hover:bg-slate-50 flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                履歴 ({savedReadings.length})
              </button>
              <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-2xl border border-slate-100 hidden group-hover:block z-50 p-2 space-y-1">
                {savedReadings.map(sr => (
                  <button key={sr.id} onClick={() => setReading(sr)} className={`w-full text-left px-3 py-2 rounded-lg text-sm ${reading?.id === sr.id ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>
                    <div className="truncate">{sr.title}</div>
                    <div className="text-[10px] opacity-50">{new Date(sr.timestamp).toLocaleDateString()}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
          <button onClick={generateReading} disabled={isLoading} className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-lg shadow-indigo-100">
            文章を生成
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[500px]">
            {isLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center p-20 text-center animate-pulse">
                <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                <h4 className="text-lg font-bold text-slate-800">執筆中...</h4>
              </div>
            ) : reading ? (
              <>
                <div className="p-8 border-b border-slate-100 bg-slate-50/30 flex justify-between items-center">
                  <h1 className="text-2xl font-black text-slate-900 leading-tight">{reading.title}</h1>
                  <SpeakerIcon text={reading.content} label="全文読上げ" />
                </div>
                <div className="p-8 md:p-12 flex justify-center">
                  <div className="w-full max-w-2xl space-y-8">
                    {reading.content.split('\n').filter(p => p.trim()).map((para, i) => (
                      <p key={i} className="text-lg text-slate-700 leading-relaxed text-justify font-serif">
                        {para.split(' ').map((word, j) => {
                          const cleanWord = word.toLowerCase().replace(/[.,!?;:]/g, '');
                          const isHighlight = reading.vocabulary.some(v => v.word.toLowerCase() === cleanWord);
                          return (
                            <span key={j} onClick={() => handleWordClick(word)} className={`${isHighlight ? 'text-indigo-600 font-bold underline decoration-indigo-200 underline-offset-4 cursor-pointer hover:bg-indigo-50 px-0.5 rounded transition-all' : ''} mr-1 inline-block`}>
                              {word}
                            </span>
                          );
                        })}
                      </p>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm sticky top-8">
            <h3 className="font-bold text-slate-800 mb-6 border-b pb-4">語彙の詳細</h3>
            {selectedWord ? (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <div className="p-5 bg-indigo-50 rounded-2xl border border-indigo-100">
                  <div className="flex justify-between items-start mb-4">
                    <h4 className="text-xl font-black text-indigo-700">{selectedWord.word}</h4>
                    <SpeakerIcon text={selectedWord.word} className="w-4 h-4" />
                  </div>
                  <p className="text-slate-700 font-bold mb-4">{selectedWord.meaning}</p>
                  <p className="text-sm italic text-slate-600 bg-white/50 p-3 rounded-xl">"{selectedWord.example}"</p>
                  <button onClick={() => onAddVocabulary?.(selectedWord)} className="w-full mt-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 shadow-lg flex items-center justify-center gap-2 transition-all">
                    単語帳に追加
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-20 text-center opacity-40">
                <p className="text-slate-500 text-sm">単語をクリックして<br/>詳細を表示します</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReadingPractice;
