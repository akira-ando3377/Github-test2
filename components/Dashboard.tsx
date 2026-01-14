
import React from 'react';
import { UserProgress, UserProfile } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface DashboardProps {
  progress: UserProgress;
  user: UserProfile;
}

const mockWeeklyData = [
  { name: '月', minutes: 15, words: 4 },
  { name: '火', minutes: 45, words: 12 },
  { name: '水', minutes: 30, words: 8 },
  { name: '木', minutes: 60, words: 15 },
  { name: '金', minutes: 20, words: 5 },
  { name: '土', minutes: 80, words: 22 },
  { name: '日', minutes: 45, words: 10 },
];

const Dashboard: React.FC<DashboardProps> = ({ progress, user }) => {
  // 分を時間に変換した表示用データ
  const displayData = mockWeeklyData.map(d => ({
    ...d,
    hours: parseFloat((d.minutes / 60).toFixed(2))
  }));

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header>
        <h2 className="text-3xl font-bold text-slate-800">おかえりなさい、{user.name}さん</h2>
        <p className="text-slate-500">{user.joinedDate}から学習を継続しています。C1レベルへの道のりは順調です。</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-slate-500 text-sm font-medium">通算学習時間</p>
            <h3 className="text-4xl font-bold text-slate-900 mt-1 tabular-nums transition-all">
              {progress.speakingMinutes.toFixed(1)} <span className="text-lg font-normal text-slate-400">分</span>
            </h3>
          </div>
          <div className="mt-4 flex items-center gap-2 text-indigo-600 text-sm font-medium">
            <svg className="w-4 h-4 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            アクティブに学習中
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-slate-500 text-sm font-medium">学習済み単語数</p>
            <h3 className="text-4xl font-bold text-slate-900 mt-1 tabular-nums">
              {progress.wordsLearned} <span className="text-lg font-normal text-slate-400">単語</span>
            </h3>
          </div>
          <p className="mt-4 text-slate-400 text-sm">着実に語彙が増えています</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-slate-500 text-sm font-medium">連続学習日数</p>
            <h3 className="text-4xl font-bold text-orange-500 mt-1">{progress.streak} <span className="text-lg font-normal text-slate-400">日</span></h3>
          </div>
          <div className="flex gap-1 mt-4">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <div key={d} className={`h-2 flex-1 rounded-full ${d <= progress.streak ? 'bg-orange-400' : 'bg-slate-100'}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex justify-between items-center mb-8">
            <h4 className="font-bold text-slate-800">学習アクティビティ (直近1週間)</h4>
            <div className="flex gap-4 text-[10px] font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5 text-indigo-600"><span className="w-2 h-2 rounded-full bg-indigo-500"></span>時間 (h)</span>
              <span className="flex items-center gap-1.5 text-emerald-600"><span className="w-2 h-2 rounded-full bg-emerald-500"></span>単語 (個)</span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={displayData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#94a3b8', fontSize: 12}} 
                  dy={10} 
                />
                {/* 左軸: 学習時間 */}
                <YAxis 
                  yAxisId="left"
                  orientation="left"
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#6366f1', fontSize: 10, fontWeight: 'bold'}}
                  domain={[0, 'auto']}
                />
                {/* 右軸: 単語数 */}
                <YAxis 
                  yAxisId="right"
                  orientation="right"
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#10b981', fontSize: 10, fontWeight: 'bold'}}
                  domain={[0, 'auto']}
                />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: any, name: string) => {
                    if (name.includes('時間')) return [`${value} 時間`, '学習時間'];
                    if (name.includes('単語')) return [`${value} 個`, '学習単語数'];
                    return [value, name];
                  }}
                />
                <Bar 
                  yAxisId="left"
                  dataKey="hours" 
                  name="学習時間(h)" 
                  fill="#6366f1" 
                  radius={[4, 4, 0, 0]} 
                  barSize={12}
                />
                <Bar 
                  yAxisId="right"
                  dataKey="words" 
                  name="学習単語数(個)" 
                  fill="#10b981" 
                  radius={[4, 4, 0, 0]} 
                  barSize={12}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-between mt-4 px-2">
            <p className="text-[10px] text-indigo-400 font-bold uppercase">← 学習時間 (h)</p>
            <p className="text-[10px] text-emerald-400 font-bold uppercase">学習単語数 (個) →</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h4 className="font-bold text-slate-800 mb-4">あなたへのおすすめ</h4>
          <div className="space-y-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 hover:border-indigo-200 transition-colors cursor-pointer group">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded">スピーキング</span>
                <span className="text-slate-400 text-xs">15 分</span>
              </div>
              <p className="font-semibold text-slate-900 group-hover:text-indigo-600">最新技術について語る</p>
              <p className="text-sm text-slate-500 mt-1">重点項目：多音節単語の発音</p>
            </div>
            
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 hover:border-indigo-200 transition-colors cursor-pointer group">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded">リーディング</span>
                <span className="text-slate-400 text-xs">10 分</span>
              </div>
              <p className="font-semibold text-slate-900 group-hover:text-indigo-600">リモートワークの未来</p>
              <p className="text-sm text-slate-500 mt-1">難易度：B1+ (あなたのレベルより少し高め)</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
