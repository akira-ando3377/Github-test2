
export enum CEFRLevel {
  A1 = 'A1',
  A2 = 'A2',
  B1 = 'B1',
  B2 = 'B2',
  C1 = 'C1',
  C2 = 'C2'
}

export interface VocabularyWord {
  word: string;
  meaning: string;
  example: string;
  level: CEFRLevel;
  timestamp: number;
  attempts: number;
  correctAnswers: number;
  isMastered: boolean;
}

export interface UserProgress {
  currentLevel: CEFRLevel;
  targetLevel: CEFRLevel;
  speakingMinutes: number;
  wordsLearned: number;
  streak: number;
  initialWordCount: number;
}

export interface UserProfile {
  name: string;
  email: string;
  bio: string;
  joinedDate: string;
  avatarUrl?: string;
}

export interface ReadingText {
  id: string;
  title: string;
  content: string;
  level: CEFRLevel;
  vocabulary: VocabularyWord[];
  timestamp: number;
}
