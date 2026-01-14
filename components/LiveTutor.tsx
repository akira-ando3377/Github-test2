
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

interface LiveTutorProps {
  onSessionEnd?: (minutes: number) => void;
}

// 音声データのデコード・エンコード処理
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const LiveTutor: React.FC<LiveTutorProps> = ({ onSessionEnd }) => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [transcription, setTranscription] = useState<{role: 'user' | 'ai', text: string}[]>([]);
  const [micLevel, setMicLevel] = useState(0);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  
  const sessionStartTimeRef = useRef<number | null>(null);
  const audioContextsRef = useRef<{ input: AudioContext; output: AudioContext } | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const topics = [
    { id: 'daily', label: '日常の出来事', icon: '☕' },
    { id: 'travel', label: '次の旅行の計画', icon: '✈️' },
    { id: 'hobby', label: '趣味について語る', icon: '🎨' },
    { id: 'work', label: '仕事・キャリア', icon: '💼' }
  ];

  const cleanup = useCallback(() => {
    if (sessionStartTimeRef.current && onSessionEnd) {
      const durationSeconds = (Date.now() - sessionStartTimeRef.current) / 1000;
      const durationMinutes = Math.max(0.5, parseFloat((durationSeconds / 60).toFixed(1)));
      onSessionEnd(durationMinutes);
    }
    sessionStartTimeRef.current = null;

    sourcesRef.current.forEach(source => {
      try { source.stop(); } catch (e) {}
    });
    sourcesRef.current.clear();
    
    if (audioContextsRef.current) {
      audioContextsRef.current.input.close();
      audioContextsRef.current.output.close();
      audioContextsRef.current = null;
    }
    setIsActive(false);
    setIsConnecting(false);
  }, [onSessionEnd]);

  const createBlob = (data: Float32Array) => {
    const l = data.length;
    const int16 = new Int16Array(l);
    let sum = 0;
    for (let i = 0; i < l; i++) {
      int16[i] = data[i] * 32768;
      sum += Math.abs(data[i]);
    }
    setMicLevel(sum / l); // 音量レベルをステートに反映
    return {
      data: encode(new Uint8Array(int16.buffer)),
      mimeType: 'audio/pcm;rate=16000',
    };
  };

  const startSession = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setTranscription([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextsRef.current = { input: inputCtx, output: outputCtx };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsConnecting(false);
            setIsActive(true);
            sessionStartTimeRef.current = Date.now();
            
            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // 音声データの受信
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && audioContextsRef.current) {
              const { output: outCtx } = audioContextsRef.current;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outCtx.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), outCtx, 24000, 1);
              const source = outCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outCtx.destination);
              source.addEventListener('ended', () => sourcesRef.current.delete(source));
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }

            // 文字起こしの受信
            if (message.serverContent?.outputTranscription) {
              const text = message.serverContent.outputTranscription.text;
              setTranscription(prev => {
                const last = prev[prev.length - 1];
                if (last?.role === 'ai') {
                  return [...prev.slice(0, -1), { role: 'ai', text: last.text + text }];
                }
                return [...prev, { role: 'ai', text }];
              });
            }
            if (message.serverContent?.inputTranscription) {
              const text = message.serverContent.inputTranscription.text;
              setTranscription(prev => {
                const last = prev[prev.length - 1];
                if (last?.role === 'user') {
                  return [...prev.slice(0, -1), { role: 'user', text: last.text + text }];
                }
                return [...prev, { role: 'user', text }];
              });
            }

            // 割り込み時の処理
            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => {
                try { s.stop(); } catch(e) {}
              });
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onerror: (e) => {
            console.error('Live API Error:', e);
            cleanup();
          },
          onclose: () => cleanup(),
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
          systemInstruction: `You are a supportive native English tutor for a Japanese learner. 
            User level: CEFR B1. 
            Instruction:
            1. Speak clearly and slightly slower than native speed.
            2. Topic focus: ${selectedTopic || 'General Conversation'}.
            3. Be encouraging! If the user makes a mistake, focus on communication first. 
            4. Gently correct one major grammar or pronunciation point after the user finishes their sentence.
            5. Ask open-ended questions to keep the conversation going.
            6. Use a friendly and professional tone.`,
          outputAudioTranscription: {},
          inputAudioTranscription: {},
        },
      });
    } catch (err) {
      console.error('Mic access denied or connection error:', err);
      setIsConnecting(false);
      alert('マイクへのアクセスを許可してください、または接続を確認してください。');
    }
  };

  useEffect(() => {
    return () => {
      if (isActive) cleanup();
    };
  }, [isActive, cleanup]);

  // 文字起こしエリアの自動スクロール
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcription]);

  return (
    <div className="flex flex-col h-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">AI発音講師 & 英会話</h2>
          <p className="text-slate-500 text-sm">リアルタイムでAIと会話し、リスニングとスピーキングを鍛えましょう。</p>
        </div>
        {isActive && (
          <button 
            onClick={cleanup}
            className="px-6 py-2 bg-rose-50 text-rose-600 font-bold rounded-xl hover:bg-rose-100 transition-all flex items-center gap-2"
          >
            <span className="w-2 h-2 bg-rose-500 rounded-full animate-pulse"></span>
            レッスンを終了
          </button>
        )}
      </div>

      <div className="flex-1 bg-white rounded-[2rem] border border-slate-200 shadow-xl shadow-slate-200/50 relative overflow-hidden flex flex-col md:flex-row">
        
        {/* 左側：会話メインエリア */}
        <div className={`flex-1 flex flex-col items-center justify-center p-8 transition-all duration-500 ${!isActive ? 'bg-slate-50/50' : 'bg-white'}`}>
          {!isActive ? (
            <div className="text-center max-w-md animate-in fade-in zoom-in duration-500">
              <div className="mb-8">
                <p className="text-sm font-bold text-indigo-600 uppercase tracking-widest mb-4">Topic Selection</p>
                <div className="grid grid-cols-2 gap-3">
                  {topics.map(topic => (
                    <button
                      key={topic.id}
                      onClick={() => setSelectedTopic(topic.label)}
                      className={`p-4 rounded-2xl border-2 transition-all text-left group ${
                        selectedTopic === topic.label 
                        ? 'border-indigo-600 bg-indigo-50 shadow-md' 
                        : 'border-slate-100 bg-white hover:border-indigo-200'
                      }`}
                    >
                      <span className="text-2xl mb-2 block group-hover:scale-110 transition-transform">{topic.icon}</span>
                      <p className={`text-sm font-bold ${selectedTopic === topic.label ? 'text-indigo-700' : 'text-slate-700'}`}>{topic.label}</p>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={startSession}
                disabled={isConnecting}
                className={`w-full py-5 ${isConnecting ? 'bg-slate-300' : 'bg-indigo-600 hover:bg-indigo-700'} text-white font-bold rounded-2xl shadow-xl shadow-indigo-200 transition-all transform hover:-translate-y-1 active:translate-y-0 flex items-center justify-center gap-3`}
              >
                {isConnecting ? (
                  <>
                    <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    接続中...
                  </>
                ) : (
                  <>
                    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>
                    レッスンを開始
                  </>
                )}
              </button>
              <p className="mt-4 text-xs text-slate-400">※マイクの使用許可が必要です</p>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center justify-center space-y-12">
              <div className="relative">
                {/* 音声波形アニメーション */}
                <div 
                  className="absolute -inset-12 bg-indigo-500/10 rounded-full transition-transform duration-75 ease-out"
                  style={{ transform: `scale(${1 + micLevel * 5})` }}
                ></div>
                <div 
                  className="absolute -inset-6 bg-indigo-500/20 rounded-full transition-transform duration-100 ease-out"
                  style={{ transform: `scale(${1 + micLevel * 3})` }}
                ></div>
                <div className="relative w-32 h-32 bg-indigo-600 rounded-full flex items-center justify-center shadow-2xl z-10">
                  <svg className="w-16 h-16 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
              </div>
              
              <div className="text-center">
                <h3 className="text-2xl font-bold text-slate-800 mb-2">会話中...</h3>
                <p className="text-slate-500 font-medium">
                  {selectedTopic ? `テーマ：${selectedTopic}` : '自由なテーマで話してみましょう'}
                </p>
              </div>

              {/* クイックボタン */}
              <div className="flex gap-3">
                <button className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-full text-xs font-bold text-slate-600 transition-colors">"Could you repeat that?"</button>
                <button className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-full text-xs font-bold text-slate-600 transition-colors">"How do you say...?"</button>
              </div>
            </div>
          )}
        </div>

        {/* 右側：文字起こしサイドパネル */}
        <div className="w-full md:w-80 bg-slate-50 border-l border-slate-200 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-white/50">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Transcript (リアルタイム)</h4>
          </div>
          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-4 font-sans text-sm scroll-smooth"
          >
            {transcription.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full opacity-30 text-center">
                <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                <p>会話の内容が<br/>ここに表示されます</p>
              </div>
            ) : (
              transcription.map((item, i) => (
                <div key={i} className={`flex flex-col ${item.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <span className="text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-tighter">
                    {item.role === 'user' ? 'You' : 'AI Tutor'}
                  </span>
                  <div className={`max-w-[90%] p-3 rounded-2xl shadow-sm ${
                    item.role === 'user' 
                      ? 'bg-indigo-600 text-white rounded-tr-none' 
                      : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                  }`}>
                    {item.text}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ヒント・ガイドエリア */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-4">
          <div className="bg-amber-100 p-2.5 rounded-xl text-amber-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
          </div>
          <div>
            <h5 className="text-sm font-bold text-slate-800">ヒアリング強化</h5>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">AIはゆっくり話します。文字起こしも活用してリズムに慣れましょう。</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-4">
          <div className="bg-emerald-100 p-2.5 rounded-xl text-emerald-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </div>
          <div>
            <h5 className="text-sm font-bold text-slate-800">完璧でなくてOK</h5>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">まずは声に出すことが大切です。AIは文脈からあなたの意図を汲み取ります。</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-4">
          <div className="bg-indigo-100 p-2.5 rounded-xl text-indigo-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
          </div>
          <div>
            <h5 className="text-sm font-bold text-slate-800">発音フィードバック</h5>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">AIはあなたの発音を理解しようとします。詰まったらヒントを求めてみてください。</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveTutor;
