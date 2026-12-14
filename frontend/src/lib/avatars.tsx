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
  { id: 'boat', label_en: 'Padma Boat', label_bn: 'পদ্মার নৌকা', bg: 'from-sky-500 to-indigo-600', emoji: '⛵', ring: 'ring-sky-400' },
  { id: 'kite', label_en: 'Shakrain Kite', label_bn: 'সাকরাইন ঘুড়ি', bg: 'from-rose-400 to-fuchsia-600', emoji: '🪁', ring: 'ring-rose-400' },
  { id: 'lion', label_en: 'Adda Boss', label_bn: 'আড্ডা বস', bg: 'from-yellow-500 to-orange-600', emoji: '🦁', ring: 'ring-yellow-400' },
  { id: 'penguin', label_en: 'Cool Dude', label_bn: 'কুল পেঙ্গুইন', bg: 'from-cyan-500 to-slate-700', emoji: '🐧', ring: 'ring-cyan-400' },
  { id: 'unicorn', label_en: 'Magic Star', label_bn: 'ম্যাজিক স্টার', bg: 'from-pink-400 to-purple-600', emoji: '🦄', ring: 'ring-pink-400' },
  { id: 'pizza', label_en: 'Midnight Snack', label_bn: 'রাতের নাস্তা', bg: 'from-orange-400 to-red-500', emoji: '🍕', ring: 'ring-orange-400' },
  { id: 'sunflower', label_en: 'Surjomukhi', label_bn: 'সূর্যমুখী', bg: 'from-yellow-400 to-amber-600', emoji: '🌻', ring: 'ring-yellow-400' },
  { id: 'football', label_en: 'Goal King', label_bn: 'গোল মেশিন', bg: 'from-emerald-500 to-cyan-600', emoji: '⚽', ring: 'ring-emerald-400' },
  { id: 'butterfly', label_en: 'Projapoti', label_bn: 'প্রজাপতি', bg: 'from-blue-400 to-violet-600', emoji: '🦋', ring: 'ring-blue-400' },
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
    case 'ludo':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="ludoBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1E1B4B" />
              <stop offset="0.5" stopColor="#0F172A" />
              <stop offset="1" stopColor="#172554" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#ludoBg)" />
          <rect x="26" y="18" width="44" height="44" rx="10" fill="#EF4444" />
          <rect x="82" y="18" width="44" height="44" rx="10" fill="#10B981" />
          <rect x="26" y="76" width="44" height="44" rx="10" fill="#3B82F6" />
          <rect x="82" y="76" width="44" height="44" rx="10" fill="#F59E0B" />
          <circle cx="48" cy="40" r="10" fill="#FFF" fillOpacity="0.9" />
          <circle cx="104" cy="40" r="10" fill="#FFF" fillOpacity="0.9" />
          <circle cx="48" cy="98" r="10" fill="#FFF" fillOpacity="0.9" />
          <circle cx="104" cy="98" r="10" fill="#FFF" fillOpacity="0.9" />
          <rect x="190" y="34" width="76" height="76" rx="18" fill="#F8FAFC" stroke="#FBBF24" strokeWidth="4" />
          <circle cx="212" cy="56" r="6" fill="#0F172A" />
          <circle cx="244" cy="56" r="6" fill="#0F172A" />
          <circle cx="228" cy="72" r="6" fill="#EF4444" />
          <circle cx="212" cy="88" r="6" fill="#0F172A" />
          <circle cx="244" cy="88" r="6" fill="#0F172A" />
        </svg>
      );
    case 'killer_killer':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="killBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#450A0A" />
              <stop offset="0.55" stopColor="#7F1D1D" />
              <stop offset="1" stopColor="#3B0764" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#killBg)" />
          <ellipse cx="104" cy="70" rx="46" ry="26" fill="#0F172A" stroke="#FB7185" strokeWidth="3.5" />
          <circle cx="104" cy="70" r="14" fill="#F43F5E" />
          <circle cx="104" cy="70" r="6" fill="#FFF" />
          <path d="M180 72 Q216 46 252 72" stroke="#FDE047" strokeWidth="6" strokeLinecap="round" />
          <circle cx="256" cy="50" r="5" fill="#FDE047" />
          <circle cx="272" cy="64" r="3.5" fill="#FB7185" />
        </svg>
      );
    case 'chor_police':
      return (
        <svg viewBox="0 0 320 140" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="chorBg" x1="0" y1="0" x2="320" y2="140" gradientUnits="userSpaceOnUse">
              <stop stopColor="#78350F" />
              <stop offset="0.55" stopColor="#B45309" />
              <stop offset="1" stopColor="#065F46" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" rx="18" fill="url(#chorBg)" />
          <rect x="28" y="30" width="96" height="82" rx="14" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="3" />
          <path d="M52 78L60 54L76 68L92 52L100 78H52Z" fill="#D97706" />
          <rect x="52" y="82" width="48" height="8" rx="4" fill="#92400E" />
          <rect x="194" y="28" width="96" height="82" rx="14" fill="#0F172A" fillOpacity="0.82" stroke="#38BDF8" strokeWidth="3" />
          <circle cx="242" cy="64" r="20" fill="#2563EB" stroke="#93C5FD" strokeWidth="3" />
          <text x="242" y="72" textAnchor="middle" fill="#FFF" fontSize="22">👮</text>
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
        draw_and_guess: ['#BE185D', '#0891B2', '🎨'],
        snakes_and_ladders: ['#047857', '#D97706', '🐍'],
        housie_bingo: ['#6D28D9', '#DB2777', '🎟️'],
        pass_the_bomb: ['#EA580C', '#B91C1C', '💣'],
        uno: ['#1D4ED8', '#EA580C', '🃏'],
        charades: ['#9D174D', '#6D28D9', '🎭'],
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
