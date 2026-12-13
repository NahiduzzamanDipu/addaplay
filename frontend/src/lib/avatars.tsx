import React from 'react';

export interface AvatarSpec {
  id: string;
  label_en: string;
  label_bn: string;
  bg: string;
  emoji: string;
  ring: string;
}

export const AVATARS: AvatarSpec[] = [
  { id: 'tiger', label_en: 'Bengal Tiger', label_bn: 'বাঘ মামা', bg: 'from-amber-400 to-orange-600', emoji: '🐯', ring: 'ring-amber-400' },
  { id: 'mango', label_en: 'Sweet Mango', label_bn: 'হিমসাগর আম', bg: 'from-yellow-400 to-amber-500', emoji: '🥭', ring: 'ring-yellow-400' },
  { id: 'chai', label_en: 'Adda Cha', label_bn: 'আড্ডার চা', bg: 'from-orange-400 to-rose-500', emoji: '☕', ring: 'ring-orange-400' },
  { id: 'cricket', label_en: 'Sixer Star', label_bn: 'ক্রিকেট বাজ', bg: 'from-emerald-400 to-teal-600', emoji: '🏏', ring: 'ring-emerald-400' },
  { id: 'rickshaw', label_en: 'Dhaka Vibe', label_bn: 'রিকশা আর্ট', bg: 'from-pink-500 to-violet-600', emoji: '🛺', ring: 'ring-pink-400' },
  { id: 'detective', label_en: 'Goyenda', label_bn: 'গোয়েন্দা', bg: 'from-slate-600 to-indigo-800', emoji: '🕵️', ring: 'ring-indigo-400' },
  { id: 'crown', label_en: 'Nawab', label_bn: 'নবাবজাদা', bg: 'from-violet-500 to-purple-700', emoji: '👑', ring: 'ring-violet-400' },
  { id: 'lotus', label_en: 'Shapla', label_bn: 'শাপলা', bg: 'from-fuchsia-400 to-rose-600', emoji: '🪷', ring: 'ring-fuchsia-400' },
  { id: 'guitar', label_en: 'Rockstar', label_bn: 'গিটারিস্ট', bg: 'from-blue-500 to-indigo-600', emoji: '🎸', ring: 'ring-blue-400' },
  { id: 'drum', label_en: 'Holud Dhol', label_bn: 'হলুদ ঢোল', bg: 'from-rose-500 to-orange-500', emoji: '🥁', ring: 'ring-rose-400' },
  { id: 'cat', label_en: 'Chill Cat', label_bn: 'মিউ', bg: 'from-cyan-400 to-blue-600', emoji: '😺', ring: 'ring-cyan-400' },
  { id: 'panda', label_en: 'Foodie Panda', label_bn: 'পান্ডা', bg: 'from-teal-400 to-emerald-600', emoji: '🐼', ring: 'ring-teal-400' },
  { id: 'fox', label_en: 'Clever Fox', label_bn: 'চালাক শিয়াল', bg: 'from-orange-500 to-red-600', emoji: '🦊', ring: 'ring-orange-400' },
  { id: 'owl', label_en: 'Night Owl', label_bn: 'রাতজাগা পেঁচা', bg: 'from-indigo-500 to-violet-700', emoji: '🦉', ring: 'ring-indigo-400' },
  { id: 'rocket', label_en: 'Rocket', label_bn: 'রকেট', bg: 'from-sky-400 to-blue-600', emoji: '🚀', ring: 'ring-sky-400' },
  { id: 'star', label_en: 'Superstar', label_bn: 'সুপারস্টার', bg: 'from-amber-300 to-pink-500', emoji: '🌟', ring: 'ring-amber-300' },
];

export function getAvatar(id: string): AvatarSpec {
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}

export const PlayerAvatar: React.FC<{
  avatarId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  highlight?: boolean;
}> = ({ avatarId, size = 'md', className = '', highlight = false }) => {
  const spec = getAvatar(avatarId);
  const sizeClass = {
    xs: 'w-7 h-7 text-sm',
    sm: 'w-9 h-9 text-lg',
    md: 'w-12 h-12 text-2xl',
    lg: 'w-16 h-16 text-3xl',
    xl: 'w-20 h-20 text-4xl',
  }[size];

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${spec.bg} shadow-md select-none ${sizeClass} ${
        highlight ? `ring-2 ${spec.ring} ring-offset-2 ring-offset-[#0B0719]` : ''
      } ${className}`}
      aria-hidden="true"
    >
      <span className="drop-shadow-sm">{spec.emoji}</span>
    </div>
  );
};

export const GameArtwork: React.FC<{
  gameId: string;
  className?: string;
}> = ({ gameId, className = 'w-full h-36' }) => {
  switch (gameId) {
    case 'guess_the_spy':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="spyBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1E1B4B" />
              <stop offset="0.55" stopColor="#7C2D12" />
              <stop offset="1" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#spyBg)" />
          <circle cx="245" cy="72" r="52" stroke="#F59E0B" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="6 6" />
          <circle cx="245" cy="72" r="32" stroke="#F59E0B" strokeOpacity="0.55" strokeWidth="2" />
          <rect x="26" y="26" width="128" height="88" rx="12" fill="#0F172A" fillOpacity="0.82" stroke="#F59E0B" strokeOpacity="0.55" />
          <rect x="40" y="42" width="64" height="10" rx="5" fill="#F59E0B" />
          <rect x="40" y="60" width="96" height="8" rx="4" fill="#E2E8F0" fillOpacity="0.45" />
          <rect x="40" y="75" width="76" height="8" rx="4" fill="#E2E8F0" fillOpacity="0.35" />
          <rect x="40" y="92" width="52" height="12" rx="6" fill="#EF4444" />
          <circle cx="235" cy="64" r="24" fill="#1E293B" stroke="#FBBF24" strokeWidth="5" />
          <line x1="252" y1="81" x2="276" y2="105" stroke="#FBBF24" strokeWidth="8" strokeLinecap="round" />
          <circle cx="235" cy="64" r="9" fill="#EF4444" />
          <circle cx="235" cy="64" r="3.5" fill="#FFF" />
        </svg>
      );
    case 'imposter_word':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="impBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#064E3B" />
              <stop offset="0.55" stopColor="#0E7490" />
              <stop offset="1" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#impBg)" />
          <rect x="24" y="34" width="80" height="72" rx="14" fill="#10B981" fillOpacity="0.28" stroke="#34D399" strokeWidth="2.5" />
          <rect x="120" y="24" width="80" height="72" rx="14" fill="#06B6D4" fillOpacity="0.3" stroke="#67E8F9" strokeWidth="2.5" />
          <rect x="216" y="38" width="80" height="72" rx="14" fill="#EC4899" fillOpacity="0.35" stroke="#F472B6" strokeWidth="3" />
          <circle cx="64" cy="68" r="14" fill="#A7F3D0" />
          <circle cx="160" cy="58" r="14" fill="#A5F3FC" />
          <path d="M244 64L256 76L272 58" stroke="#FFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <text x="246" y="96" fill="#FDF2F8" fontSize="14" fontWeight="700">?!?</text>
        </svg>
      );
    case 'truth_or_dare':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="todBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#9D174D" />
              <stop offset="0.55" stopColor="#E11D48" />
              <stop offset="1" stopColor="#F97316" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#todBg)" />
          <circle cx="160" cy="72" r="50" fill="#1F1235" stroke="#FDE047" strokeWidth="5" />
          <path d="M160 22 A50 50 0 0 1 210 72 L160 72 Z" fill="#FF4F7B" />
          <path d="M210 72 A50 50 0 0 1 160 122 L160 72 Z" fill="#7C3AED" />
          <path d="M160 122 A50 50 0 0 1 110 72 L160 72 Z" fill="#FF8A2B" />
          <path d="M110 72 A50 50 0 0 1 160 22 L160 72 Z" fill="#2563EB" />
          <circle cx="160" cy="72" r="12" fill="#FDE047" />
          <polygon points="160,8 150,24 170,24" fill="#FFFFFF" />
          <circle cx="62" cy="44" r="10" fill="#FDE047" fillOpacity="0.8" />
          <circle cx="264" cy="94" r="12" fill="#FDA4AF" fillOpacity="0.8" />
        </svg>
      );
    case 'most_likely_to':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mltBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#3B0764" />
              <stop offset="0.55" stopColor="#6D28D9" />
              <stop offset="1" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#mltBg)" />
          <rect x="34" y="34" width="142" height="18" rx="9" fill="#FDE047" />
          <rect x="34" y="62" width="104" height="18" rx="9" fill="#C4B5FD" />
          <rect x="34" y="90" width="70" height="18" rx="9" fill="#F472B6" />
          <path d="M218 86L228 48L246 66L262 42L276 86H218Z" fill="#FDE047" stroke="#FEF08A" strokeWidth="3" strokeLinejoin="round" />
          <rect x="218" y="90" width="58" height="12" rx="6" fill="#F59E0B" />
        </svg>
      );
    default: {
      const palette: Record<string, [string, string, string]> = {
        mafia: ['#1E1B4B', '#991B1B', '🌙'],
        uno: ['#1D4ED8', '#EA580C', '🃏'],
        charades: ['#9D174D', '#6D28D9', '🎭'],
        word_association: ['#0369A1', '#4F46E5', '⚡'],
        never_have_i_ever: ['#BE123C', '#EA580C', '🤫'],
        gk_quiz: ['#1E40AF', '#059669', '🧠'],
      };
      const [c1, c2, icon] = palette[gameId] || ['#4C1D95', '#2563EB', '🎮'];
      return (
        <div
          className={`relative flex items-center justify-center rounded-2xl overflow-hidden ${className}`}
          style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
        >
          <div className="absolute inset-0 party-grid-bg opacity-45" />
          <span className="relative text-5xl drop-shadow-lg">{icon}</span>
        </div>
      );
    }
  }
};
