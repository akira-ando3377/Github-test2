
import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { VocabularyWord, CEFRLevel } from '../types';
import { GoogleGenAI, Modality } from '@google/genai';

interface VocabularyBankProps {
  words: VocabularyWord[];
  onUpdateWord: (word: VocabularyWord) => void;
  isInitializing?: boolean;
  currentLevel: CEFRLevel;
  onRefreshRequest?: () => void;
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

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const VocabularyBank: React.FC<VocabularyBankProps> = ({ words, onUpdateWord, isInitializing, onRefreshRequest }) => {
  const [filterLetter, setFilterLetter] = useState<string | null>(null);
  const [playingText, setPlayingText] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState<string | null>(null);
  
  const audioCache = useRef<Map<string, AudioBuffer>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);

  const fetchAudio = useCallback(async (text: string, ctx: AudioContext) => {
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
      console.warn('TTS fetch failed:', err);
    }
    return null;
  }, []);

  const playTTS = useCallback(async (text: string) => {
    if (!text || playingText) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = audioCtxRef.current;
    let buffer = audioCache.current.get(text);
    if (!buffer) {
      setLoadingText(text);
      buffer = await fetchAudio(text, ctx) || undefined;
      setLoadingText(null);
    }
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      setPlayingText(text);
      source.onended = () => setPlayingText(null);
      source.start();
    }
  }, [playingText, fetchAudio]);

  const filteredWords = useMemo(() => {
    let list = [...words];
    if (filterLetter) {
      list = list.filter(w => w.word.toUpperCase().startsWith(filterLetter));
      return list.sort((a, b) => a.word.localeCompare(b.word));
    }
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [words, filterLetter]);

  const SpeakerIcon = ({ text, className = "w-5 h-5" }: { text: string, className?: string }) => {
    const isLoading = loadingText === text;
    const isPlaying = playingText === text;
    return (
      <button 
        onClick={(e) => { e.stopPropagation(); playTTS(text); }}
        disabled={isLoading || (playingText !== null && playingText !== text)}
        className={`p-2 rounded-lg transition-all ${isPlaying ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-400 hover:text-indigo-600'}`}
      >
        {isLoading ? (
          <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
        ) : (
          <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">単語帳</h2>
          <p className="text-slate-500">学んだ語彙が蓄積されます。</p>
        </div>
        <button onClick={onRefreshRequest} disabled={isInitializing} className="px-6 py-2 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 shadow-lg transition-all">
          AI単語を追加
        </button>
      </header>

      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex gap-1 overflow-x-auto">
          <button onClick={() => setFilterLetter(null)} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${!filterLetter ? 'bg-indigo-600 text-white' : 'bg-white text-slate-400 border border-slate-200'}`}>All</button>
          {ALPHABET.map(l => (
            <button key={l} onClick={() => setFilterLetter(l)} className={`w-8 h-8 rounded-lg text-xs font-bold border transition-all ${filterLetter === l ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'}`}>{l}</button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200 text-xs font-black text-slate-400 uppercase tracking-widest">
                <th className="px-6 py-4">単語</th>
                <th className="px-6 py-4">意味</th>
                <th className="px-6 py-4 text-right">登録日</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredWords.map((w, i) => (
                <tr key={i} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <SpeakerIcon text={w.word} className="w-4 h-4" />
                      <span className="font-bold text-slate-900">{w.word}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600">{w.meaning}</td>
                  <td className="px-6 py-4 text-right text-xs text-slate-400">
                    {new Date(w.timestamp).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredWords.length === 0 && (
            <div className="p-20 text-center opacity-30">登録されている単語がありません</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VocabularyBank;
