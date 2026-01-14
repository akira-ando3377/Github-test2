
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import LiveTutor from './components/LiveTutor';
import ReadingPractice from './components/ReadingPractice';
import VocabularyBank from './components/VocabularyBank';
import Profile from './components/Profile';
import { CEFRLevel, UserProgress, UserProfile, VocabularyWord, ReadingText } from './types';
import { GoogleGenAI, Type } from '@google/genai';

const STORAGE_KEYS = {
  VOCAB: 'ascend_vocab_list',
  READINGS: 'ascend_saved_readings',
  PROGRESS: 'ascend_user_progress',
  USER: 'ascend_user_profile'
};

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'tutor' | 'reading' | 'vocabulary' | 'profile'>('dashboard');
  
  const [vocabularyList, setVocabularyList] = useState<VocabularyWord[]>([]);
  const [savedReadings, setSavedReadings] = useState<ReadingText[]>([]);
  const [isInitializingVocab, setIsInitializingVocab] = useState(false);
  const lastLevelRef = useRef<CEFRLevel | null>(null);

  const [user, setUser] = useState<UserProfile>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER);
    if (saved) return JSON.parse(saved);
    const today = new Date();
    return {
      name: '学習者',
      email: 'learner@example.com',
      bio: '半年でC1レベルを目指しています！',
      joinedDate: `${today.getFullYear()}年${today.getMonth() + 1}月`,
      avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix'
    };
  });

  const [progress, setProgress] = useState<UserProgress>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    return saved ? JSON.parse(saved) : {
      currentLevel: CEFRLevel.B1,
      targetLevel: CEFRLevel.C1,
      speakingMinutes: 0,
      wordsLearned: 0,
      streak: 1,
      initialWordCount: 20
    };
  });

  // 初回マウント時にデータをロード
  useEffect(() => {
    const savedVocab = localStorage.getItem(STORAGE_KEYS.VOCAB);
    if (savedVocab) setVocabularyList(JSON.parse(savedVocab));

    const savedReadingsData = localStorage.getItem(STORAGE_KEYS.READINGS);
    if (savedReadingsData) setSavedReadings(JSON.parse(savedReadingsData));
  }, []);

  // 変更時にデータを保存
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.VOCAB, JSON.stringify(vocabularyList));
  }, [vocabularyList]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.READINGS, JSON.stringify(savedReadings));
  }, [savedReadings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  }, [user]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
  }, [progress]);

  const initializeVocabulary = useCallback(async (force = false) => {
    if (isInitializingVocab) return;
    if (!force && vocabularyList.length > 0 && lastLevelRef.current === progress.currentLevel) return;
    
    setIsInitializingVocab(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Generate a list of ${progress.initialWordCount} essential English vocabulary words for CEFR level ${progress.currentLevel}. Return as JSON array.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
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
        }
      });

      const initialWords: any[] = JSON.parse(response.text.trim());
      const formattedWords: VocabularyWord[] = initialWords.map(w => ({
        ...w,
        level: progress.currentLevel,
        timestamp: Date.now(),
        attempts: 0,
        correctAnswers: 0,
        isMastered: false
      }));

      setVocabularyList(prev => {
        const existing = new Set(prev.map(v => v.word.toLowerCase()));
        const newWords = formattedWords.filter(w => !existing.has(w.word.toLowerCase()));
        return [...newWords, ...prev];
      });
      
      lastLevelRef.current = progress.currentLevel;
      setProgress(prev => ({
        ...prev,
        wordsLearned: prev.wordsLearned + formattedWords.length
      }));
    } catch (err) {
      console.error('Failed to initialize vocabulary:', err);
    } finally {
      setIsInitializingVocab(false);
    }
  }, [progress.currentLevel, progress.initialWordCount, isInitializingVocab, vocabularyList.length]);

  const addVocabulary = (word: VocabularyWord) => {
    setVocabularyList(prev => {
      if (prev.some(v => v.word.toLowerCase() === word.word.toLowerCase())) {
        return prev;
      }
      return [{ ...word, timestamp: Date.now() }, ...prev];
    });
    setProgress(prev => ({
      ...prev,
      wordsLearned: prev.wordsLearned + 1
    }));
  };

  const saveReadingText = (reading: ReadingText) => {
    setSavedReadings(prev => {
      const filtered = prev.filter(r => r.id !== reading.id);
      return [reading, ...filtered].slice(0, 10);
    });
  };

  const updateVocabulary = (updatedWord: VocabularyWord) => {
    setVocabularyList(prev => prev.map(v => v.word === updatedWord.word ? updatedWord : v));
  };

  const addStudyMinutes = (minutes: number) => {
    setProgress(prev => ({
      ...prev,
      speakingMinutes: Math.round((prev.speakingMinutes + minutes) * 10) / 10
    }));
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden text-slate-900">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} user={user} />
      
      <main className="flex-1 overflow-y-auto p-4 md:p-8">
        <div className="max-w-6xl mx-auto h-full">
          {activeTab === 'dashboard' && <Dashboard progress={progress} user={user} />}
          {activeTab === 'tutor' && <LiveTutor onSessionEnd={addStudyMinutes} />}
          {activeTab === 'reading' && (
            <ReadingPractice 
              currentLevel={progress.currentLevel} 
              onAddVocabulary={addVocabulary}
              savedReadings={savedReadings}
              onSaveReading={saveReadingText}
            />
          )}
          {activeTab === 'vocabulary' && (
            <VocabularyBank 
              words={vocabularyList} 
              onUpdateWord={updateVocabulary}
              isInitializing={isInitializingVocab}
              currentLevel={progress.currentLevel}
              onRefreshRequest={() => initializeVocabulary(true)}
            />
          )}
          {activeTab === 'profile' && (
            <Profile 
              user={user} 
              setUser={setUser} 
              progress={progress} 
              setProgress={setProgress} 
            />
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
