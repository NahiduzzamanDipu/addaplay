import React from 'react';

export interface AvatarSpec { id: string; label_en: string; label_bn: string; bg: string; emoji: string; ring: string }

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
  { id: 'sunflower', label_en: 'Surjomukhi', label_bn: 'সূর্যমুখি', bg: 'from-yellow-400 to-amber-600', emoji: '🌻', ring: 'ring-yellow-400' },
  { id: 'football', label_en: 'Goal King', label_bn: 'গোল মেশিন', bg: 'from-emerald-500 to-cyan-600', emoji: '⚽', ring: 'ring-emerald-400' },
  { id: 'butterfly', label_en: 'Projapoti', label_bn: 'প্রজাপতি', bg: 'from-blue-400 to-violet-600', emoji: '🦋', ring: 'ring-blue-400' },
];

export function getAvatar(id: string): AvatarSpec { return AVATARS.find((a) => a.id === id) || AVATARS[0]; }

export const PlayerAvatar: React.FC<{ avatarId: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; className?: string; highlight?: boolean }> = ({ avatarId, size = 'md', className = '', highlight = false }) => {
  const spec = getAvatar(avatarId);
  const sizeClass = { xs: 'w-7 h-7 text-sm', sm: 'w-9 h-9 text-lg', md: 'w-12 h-12 text-2xl', lg: 'w-16 h-16 text-3xl', xl: 'w-20 h-20 text-4xl' }[size];
  return <div className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${spec.bg} shadow-md select-none ${sizeClass} ${highlight ? `ring-2 ${spec.ring} ring-offset-2 ring-offset-[var(--bg-canvas)]` : ''} ${className}`} aria-hidden="true"><span>{spec.emoji}</span></div>;
};

type GameCover = { alt: string; colors: [string, string, string]; kind: string; label: string };
const gameCovers: Record<string, GameCover> = {
  ludo: { alt: 'Original illustrated Ludo board with colorful home squares and tokens', colors: ['#6558E8', '#9C93FF', '#E7E4FF'], kind: 'ludo', label: 'LUDO' },
  uno: { alt: 'Original illustration of a playful fan of colorful UNO cards', colors: ['#FF9364', '#FFC857', '#FFF0D5'], kind: 'uno', label: 'UNO' },
  snakes_and_ladders: { alt: 'Original Snakes and Ladders board with a winding snake and ladder', colors: ['#19B89A', '#8BE2C8', '#E5FAF2'], kind: 'snakes', label: 'SNAKES & LADDERS' },
  housie_bingo: { alt: 'Original Housie bingo ticket with numbered balls', colors: ['#4778F5', '#91B5FF', '#E8F0FF'], kind: 'bingo', label: 'HOUSIE' },
  draw_and_guess: { alt: 'Original drawing game illustration with a sketchpad and pencil', colors: ['#FF9364', '#FFC2A8', '#FFF0E9'], kind: 'draw', label: 'DRAW & GUESS' },
  charades: { alt: 'Original charades illustration with a prompt card and playful gestures', colors: ['#6558E8', '#B8AEFF', '#F0EDFF'], kind: 'charades', label: 'CHARADES' },
  guess_the_spy: { alt: 'Original mystery game illustration with a hidden eye and clue cards', colors: ['#4778F5', '#A8C0FF', '#EDF3FF'], kind: 'spy', label: 'GUESS THE SPY' },
  killer_killer: { alt: 'Original deduction game illustration with character cards and a crown', colors: ['#E87979', '#FFC0B8', '#FFF0EC'], kind: 'killer', label: 'KILLER KILLER' },
  chor_police: { alt: 'Original Chor Police illustration with role cards and a badge', colors: ['#19B89A', '#9CE8D4', '#E8FBF5'], kind: 'police', label: 'CHOR POLICE' },
  pass_the_bomb: { alt: 'Original party game illustration with a ticking timer and fuse', colors: ['#FF9364', '#FFC857', '#FFF4DF'], kind: 'bomb', label: 'PASS THE BOMB' },
  gk_quiz: { alt: 'Original general knowledge quiz illustration with a podium and idea bulb', colors: ['#4778F5', '#9FC0FF', '#EDF4FF'], kind: 'quiz', label: 'QUICK QUIZ' },
  truth_or_dare: { alt: 'Original Truth or Dare illustration with truth and dare prompt cards', colors: ['#C187DF', '#F0C6FF', '#FBF0FF'], kind: 'truth', label: 'TRUTH OR DARE' },
  most_likely_to: { alt: 'Original party vote illustration with friends choosing a funny answer', colors: ['#E88972', '#FFC3AC', '#FFF0E9'], kind: 'vote', label: 'MOST LIKELY TO' },
};

export const GameArtwork: React.FC<{ gameId: string; className?: string }> = ({ gameId, className = 'w-full h-36' }) => {
  const cover = gameCovers[gameId] || gameCovers.ludo;
  const [base, glow, paper] = cover.colors;
  return <svg className={`game-cover-art ${className}`} data-game-id={gameId} viewBox="0 0 640 420" preserveAspectRatio="xMidYMid slice" role="img" aria-label={cover.alt} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id={`aurora-${gameId}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={paper}/><stop offset="1" stopColor={glow}/></linearGradient>
      <linearGradient id={`ink-${gameId}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={base}/><stop offset="1" stopColor={glow}/></linearGradient>
      <filter id={`shadow-${gameId}`} x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#24304D" floodOpacity=".16"/></filter>
      <pattern id={`dots-${gameId}`} width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill={base} opacity=".14"/></pattern>
    </defs>
    <rect width="640" height="420" fill={`url(#aurora-${gameId})`}/>
    <rect width="640" height="420" fill={`url(#dots-${gameId})`}/>
    <circle cx="555" cy="34" r="150" fill={glow} opacity=".43"/><circle cx="64" cy="403" r="170" fill={base} opacity=".11"/>
    <path d="M0 326c108-54 199-57 286-12s181 48 354-24v130H0z" fill="#fff" opacity=".26"/>
    <g filter={`url(#shadow-${gameId})`}>
      {cover.kind === 'ludo' && <g transform="rotate(-8 320 214)"><rect x="191" y="82" width="258" height="258" rx="32" fill="#fff"/><rect x="211" y="102" width="104" height="104" rx="24" fill="#FF9364"/><rect x="325" y="102" width="104" height="104" rx="24" fill="#FFC857"/><rect x="211" y="216" width="104" height="104" rx="24" fill="#19B89A"/><rect x="325" y="216" width="104" height="104" rx="24" fill="#6558E8"/><path d="M315 205h14v14h-14z" fill="#fff"/><circle cx="252" cy="145" r="16" fill="#fff"/><circle cx="365" cy="145" r="16" fill="#fff"/><circle cx="252" cy="259" r="16" fill="#fff"/><circle cx="365" cy="259" r="16" fill="#fff"/><rect x="464" y="244" width="72" height="72" rx="19" fill="#fff" transform="rotate(12 464 244)"/><circle cx="489" cy="269" r="5" fill={base}/><circle cx="512" cy="289" r="5" fill={base}/></g>}
      {cover.kind === 'uno' && <g transform="rotate(-8 320 210)"><rect x="186" y="96" width="182" height="250" rx="24" fill="#fff" transform="rotate(-18 186 96)"/><rect x="246" y="80" width="182" height="250" rx="24" fill="#fff" transform="rotate(-3 246 80)"/><rect x="309" y="91" width="182" height="250" rx="24" fill="#fff" transform="rotate(13 309 91)"/><rect x="205" y="117" width="138" height="204" rx="64" fill="#4778F5" transform="rotate(-18 205 117)"/><rect x="273" y="100" width="138" height="204" rx="64" fill="#FF9364" transform="rotate(-3 273 100)"/><rect x="342" y="119" width="138" height="204" rx="64" fill="#19B89A" transform="rotate(13 342 119)"/><text x="335" y="237" fill="#fff" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="68" textAnchor="middle" transform="rotate(-3 335 237)">UNO</text></g>}
      {cover.kind === 'snakes' && <g transform="rotate(-7 320 210)"><rect x="190" y="76" width="258" height="258" rx="28" fill="#fff"/><path d="M190 140h258M190 205h258M190 270h258M255 76v258M320 76v258M385 76v258" stroke={base} strokeOpacity=".22" strokeWidth="3"/><path d="M239 293c52-46 105 33 150-25s-25-90 26-118 42-44 13-61" fill="none" stroke="#FF9364" strokeWidth="19" strokeLinecap="round"/><circle cx="431" cy="86" r="12" fill="#FF9364"/><circle cx="426" cy="83" r="3" fill="#fff"/><path d="m231 290 52-74m20 74 52-74" stroke="#4778F5" strokeWidth="11" strokeLinecap="round"/><path d="m265 220-5 14 14-5m20-9-5 14 14-5" fill="none" stroke="#fff" strokeWidth="3"/></g>}
      {cover.kind === 'bingo' && <g transform="rotate(5 320 210)"><rect x="180" y="90" width="290" height="228" rx="27" fill="#fff"/><text x="325" y="132" textAnchor="middle" fontFamily="Arial,sans-serif" fontSize="26" fontWeight="900" fill={base}>B I N G O</text>{Array.from({length:25},(_,i)=><g key={i}><rect x={203+(i%5)*50} y={151+Math.floor(i/5)*29} width="43" height="23" rx="6" fill={i===12?glow:'#F1F5F9'}/><circle cx={224+(i%5)*50} cy={162+Math.floor(i/5)*29} r="4" fill={base} opacity=".7"/></g>)}<circle cx="459" cy="102" r="40" fill="#FF9364"/><text x="459" y="113" textAnchor="middle" fill="#fff" fontSize="27" fontWeight="900">24</text></g>}
      {cover.kind === 'draw' && <g transform="rotate(-7 320 210)"><rect x="180" y="84" width="278" height="245" rx="28" fill="#fff"/><path d="M220 276c36-100 68-34 101-103s64 8 95-54" fill="none" stroke={base} strokeWidth="16" strokeLinecap="round"/><circle cx="416" cy="115" r="15" fill="#FFC857"/><path d="m421 282 119-131 28 27-119 131-39 14z" fill="#6558E8"/><path d="m540 151 28 27 17-18-28-27z" fill="#FFC857"/><path d="m421 282 39 27-52-13z" fill="#F08A6A"/></g>}
      {cover.kind === 'charades' && <g transform="rotate(7 320 210)"><rect x="203" y="87" width="236" height="258" rx="30" fill="#fff"/><rect x="226" y="111" width="190" height="34" rx="17" fill={glow}/><path d="M269 262c3-56 23-88 53-88s50 32 53 88v25H269z" fill={base}/><circle cx="322" cy="159" r="31" fill="#FFC857"/><path d="m289 182-37-26m103 27 37-26M284 250h-26m142 0h-25" stroke={base} strokeWidth="10" strokeLinecap="round"/><path d="M290 126h64" stroke="#fff" strokeWidth="8" strokeLinecap="round"/><circle cx="322" cy="315" r="8" fill="#19B89A"/></g>}
      {cover.kind === 'spy' && <g><rect x="173" y="93" width="294" height="224" rx="28" fill="#fff" transform="rotate(-4 173 93)"/><rect x="198" y="119" width="240" height="173" rx="18" fill="#EDF3FF" transform="rotate(-4 198 119)"/><path d="M244 205c32-43 92-43 123 0-31 43-91 43-123 0Z" fill="#fff" stroke={base} strokeWidth="7"/><circle cx="305" cy="205" r="24" fill={base}/><circle cx="312" cy="198" r="7" fill="#fff"/><circle cx="427" cy="279" r="53" fill="#fff" stroke={base} strokeWidth="13"/><path d="m463 316 44 44" stroke={base} strokeWidth="18" strokeLinecap="round"/><rect x="232" y="129" width="87" height="16" rx="8" fill={glow}/></g>}
      {cover.kind === 'killer' && <g transform="rotate(-6 320 210)"><rect x="191" y="95" width="170" height="230" rx="22" fill="#fff" transform="rotate(-12 191 95)"/><rect x="307" y="90" width="170" height="230" rx="22" fill="#fff" transform="rotate(9 307 90)"/><circle cx="313" cy="182" r="44" fill="#FFC857"/><path d="M294 189c9-32 39-33 48 0-12 15-36 15-48 0Z" fill="#6558E8"/><path d="m282 250 31-16 31 16v37h-62z" fill={base}/><path d="m388 140 18-28 18 28-18 11z" fill="#19B89A"/><circle cx="406" cy="183" r="22" fill={glow}/></g>}
      {cover.kind === 'police' && <g><rect x="179" y="101" width="220" height="192" rx="24" fill="#fff" transform="rotate(-9 179 101)"/><rect x="241" y="82" width="220" height="192" rx="24" fill="#fff" transform="rotate(8 241 82)"/><path d="m328 123 79 30v65c0 44-32 75-79 96-47-21-79-52-79-96v-65z" fill={base}/><path d="m328 145 56 21v51c0 31-22 53-56 70-34-17-56-39-56-70v-51z" fill="#fff"/><path d="m328 168 12 24 27 4-20 19 5 27-24-13-24 13 5-27-20-19 27-4z" fill="#FFC857"/></g>}
      {cover.kind === 'bomb' && <g><circle cx="322" cy="219" r="117" fill="#fff"/><circle cx="322" cy="219" r="91" fill={base}/><circle cx="322" cy="219" r="72" fill="#fff"/><path d="M322 169v55l40 23" fill="none" stroke={base} strokeWidth="15" strokeLinecap="round"/><path d="m381 122 31-36 28 24-30 35" fill="#FFC857"/><path d="m440 110 24-26m-5 47 34-4m-61-29-3-31" stroke="#FF9364" strokeWidth="8" strokeLinecap="round"/><circle cx="322" cy="219" r="8" fill="#172033"/><path d="M247 319h150" stroke={glow} strokeWidth="13" strokeLinecap="round"/></g>}
      {cover.kind === 'quiz' && <g><rect x="177" y="100" width="286" height="222" rx="27" fill="#fff"/><rect x="210" y="256" width="65" height="40" rx="10" fill="#19B89A"/><rect x="286" y="217" width="65" height="79" rx="10" fill="#FFC857"/><rect x="362" y="171" width="65" height="125" rx="10" fill={base}/><path d="M322 112c-31 0-56 25-56 56 0 22 12 36 27 48v18h58v-18c15-12 27-26 27-48 0-31-25-56-56-56Z" fill="#FFE28A"/><path d="M300 237h44m-40 14h36" stroke="#C38B1D" strokeWidth="9" strokeLinecap="round"/><path d="M322 88v-18m-53 43-12-13m118 13 13-13" stroke={base} strokeWidth="8" strokeLinecap="round"/></g>}
      {cover.kind === 'truth' && <g transform="rotate(-6 320 210)"><rect x="190" y="89" width="180" height="241" rx="23" fill="#fff"/><rect x="265" y="89" width="180" height="241" rx="23" fill={base}/><circle cx="280" cy="162" r="35" fill={glow}/><path d="M257 162h46m-23-23v46" stroke="#fff" strokeWidth="10" strokeLinecap="round"/><path d="m352 148 40 70h-80z" fill="#FFC857"/><path d="M352 174v19m0 13v2" stroke={base} strokeWidth="8" strokeLinecap="round"/><text x="280" y="284" textAnchor="middle" fontSize="17" fontWeight="900" fill={base}>TRUTH</text><text x="370" y="284" textAnchor="middle" fontSize="17" fontWeight="900" fill="#fff">DARE</text></g>}
      {cover.kind === 'vote' && <g><rect x="180" y="133" width="280" height="168" rx="25" fill="#fff"/><path d="M235 275v-61c0-20 14-37 33-37s33 17 33 37v61m-33-116v-29c0-13 10-23 23-23s23 10 23 23v29" fill="none" stroke={base} strokeWidth="17" strokeLinecap="round"/><path d="M360 275v-60c0-20 14-37 33-37s33 17 33 37v60" fill="none" stroke="#19B89A" strokeWidth="17" strokeLinecap="round"/><circle cx="270" cy="134" r="35" fill="#FFC857"/><circle cx="393" cy="160" r="35" fill={glow}/><path d="m270 111 7 14 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#fff"/><path d="m393 140 17 30h-34z" fill="#fff"/></g>}
    </g>
    <g><rect x="26" y="24" width="185" height="36" rx="18" fill="#fff" fillOpacity=".76"/><circle cx="48" cy="42" r="6" fill={base}/><text x="64" y="47" fill="#172033" fontFamily="Arial,sans-serif" fontSize="12" fontWeight="800" letterSpacing="2">ADdAPLAY / {cover.label}</text></g>
  </svg>;
};
