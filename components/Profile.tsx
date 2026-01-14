
import React, { useState } from 'react';
import { UserProfile, UserProgress, CEFRLevel } from '../types';

interface ProfileProps {
  user: UserProfile;
  setUser: React.Dispatch<React.SetStateAction<UserProfile>>;
  progress: UserProgress;
  setProgress: React.Dispatch<React.SetStateAction<UserProgress>>;
}

const Profile: React.FC<ProfileProps> = ({ user, setUser, progress, setProgress }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<UserProfile>({ ...user });

  const handleSave = () => {
    setUser(editForm);
    setIsEditing(false);
  };

  const handleProgressChange = (key: keyof UserProgress, value: any) => {
    setProgress(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-slate-800">プロフィール管理</h2>
          <p className="text-slate-500">個人情報と学習目標の設定を管理します。</p>
        </div>
        <button 
          onClick={() => isEditing ? handleSave() : setIsEditing(true)}
          className={`px-6 py-2 rounded-xl font-bold transition-all ${
            isEditing 
            ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-100' 
            : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-100'
          }`}
        >
          {isEditing ? '保存する' : '編集する'}
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* 個人情報カード */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm text-center">
            <div className="relative inline-block mb-6">
              <img src={user.avatarUrl} alt="Avatar" className="w-32 h-32 rounded-full border-4 border-indigo-50 mx-auto" />
              {isEditing && (
                <button className="absolute bottom-0 right-0 bg-indigo-600 text-white p-2 rounded-full shadow-lg border-2 border-white">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                </button>
              )}
            </div>
            
            {isEditing ? (
              <div className="space-y-4">
                <div className="text-left">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">お名前</label>
                  <input 
                    type="text" 
                    value={editForm.name} 
                    onChange={e => setEditForm({...editForm, name: e.target.value})}
                    className="w-full text-center text-xl font-bold border-b border-slate-200 focus:border-indigo-500 outline-none pb-1 mt-1"
                    placeholder="お名前"
                  />
                </div>
                <div className="text-left">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">メールアドレス</label>
                  <input 
                    type="email" 
                    value={editForm.email} 
                    onChange={e => setEditForm({...editForm, email: e.target.value})}
                    className="w-full text-center text-sm text-slate-500 border-b border-slate-100 focus:border-indigo-500 outline-none pb-1 mt-1"
                    placeholder="メールアドレス"
                  />
                </div>
              </div>
            ) : (
              <>
                <h3 className="text-2xl font-bold text-slate-900">{user.name}</h3>
                <p className="text-slate-500 text-sm mb-4">{user.email}</p>
                <p className="text-slate-600 text-sm leading-relaxed px-4">{user.bio}</p>
              </>
            )}

            <div className="mt-8 pt-8 border-t border-slate-100 grid grid-cols-2 gap-4">
              <div className="text-center">
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">参加日</p>
                <p className="text-sm font-semibold text-slate-700">{user.joinedDate}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">現在のレベル</p>
                <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2 py-0.5 rounded-full">{progress.currentLevel}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 設定・統計詳細 */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <h4 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
              <svg className="w-5 h-5 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" /></svg>
              学習データ・目標設定
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">目標レベル (CEFR)</span>
                  <select 
                    value={progress.targetLevel}
                    onChange={e => handleProgressChange('targetLevel', e.target.value)}
                    className="mt-1 block w-full bg-slate-50 border-transparent rounded-xl focus:ring-2 focus:ring-indigo-500 p-3"
                  >
                    {Object.values(CEFRLevel).map(level => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-slate-700">現在のレベル</span>
                  <select 
                    value={progress.currentLevel}
                    onChange={e => handleProgressChange('currentLevel', e.target.value)}
                    className="mt-1 block w-full bg-slate-50 border-transparent rounded-xl focus:ring-2 focus:ring-indigo-500 p-3"
                  >
                    {Object.values(CEFRLevel).map(level => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </label>

                <label className="block pt-2">
                  <div className="flex justify-between items-end mb-1">
                    <span className="text-sm font-bold text-slate-700">初期単語生成数</span>
                    <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">{progress.initialWordCount}語</span>
                  </div>
                  <input 
                    type="range" 
                    min="10" 
                    max="100" 
                    step="5"
                    value={progress.initialWordCount}
                    onChange={e => handleProgressChange('initialWordCount', parseInt(e.target.value))}
                    className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <p className="text-[10px] text-slate-400 mt-2 italic">※レベル変更時または初回起動時に適用される単語数です。デフォルトは20です。</p>
                </label>
              </div>

              <div className="space-y-4">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 group">
                  <span className="text-xs font-bold text-slate-400 uppercase">通算学習時間</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-3xl font-bold text-slate-900 tabular-nums animate-in zoom-in duration-300" key={progress.speakingMinutes}>
                      {progress.speakingMinutes.toFixed(1)}
                    </span>
                    <span className="text-sm text-slate-500 font-medium">分</span>
                  </div>
                  <p className="text-[10px] text-indigo-500 mt-1 font-medium animate-pulse">
                    ※画面内の操作（クリック）でリアルタイムに積算中
                  </p>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-400 uppercase">学習済み単語数</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-3xl font-bold text-slate-900 tabular-nums animate-in zoom-in duration-300" key={progress.wordsLearned}>
                      {progress.wordsLearned}
                    </span>
                    <span className="text-sm text-slate-500 font-medium">単語</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">※リーディングで単語帳に追加すると自動加算されます</p>
                </div>
              </div>
            </div>

            {isEditing && (
              <div className="mt-8 pt-8 border-t border-slate-100">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">自己紹介 / 学習動機</span>
                  <textarea 
                    value={editForm.bio}
                    onChange={e => setEditForm({...editForm, bio: e.target.value})}
                    rows={4}
                    className="mt-1 block w-full bg-slate-50 border-transparent rounded-2xl focus:ring-2 focus:ring-indigo-500 p-4"
                    placeholder="英語学習の目的などを記入してください"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100">
            <h4 className="text-lg font-bold text-indigo-800 mb-2">プレミアムプラン</h4>
            <p className="text-indigo-600 text-sm mb-6 leading-relaxed">
              AI音声講師との無制限会話と、専門家による詳細な発音フィードバックをご利用いただけます。
            </p>
            <button className="bg-white text-indigo-600 font-bold px-6 py-3 rounded-xl shadow-sm hover:shadow-md transition-all">
              詳細を見る
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
