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

type GameCover = { src: string; alt: string; position?: string };
const gameCovers: Record<string, GameCover> = {
  ludo: { src: 'ludo.jpg', alt: 'Colorful Ludo pieces and dice ready on the board', position: 'center 50%' },
  uno: { src: 'uno.jpg', alt: 'A player fans out a hand of colorful UNO cards', position: 'center 53%' },
  snakes_and_ladders: { src: 'snakes-and-ladders.jpg', alt: 'A close view of a Snakes and Ladders board and die', position: 'center 57%' },
  housie_bingo: { src: 'bingo.jpg', alt: 'Housie cards and markers spread across a table', position: 'center 54%' },
  draw_and_guess: { src: 'drawing.jpg', alt: 'An artist sketching at a cozy desk', position: '70% center' },
  charades: { src: 'guessing-party.jpg', alt: 'Friends taking turns in a blindfold guessing game outdoors', position: 'center 62%' },
  guess_the_spy: { src: 'table-friends.jpg', alt: 'Players leaning into a strategy game around a table', position: 'center 55%' },
  killer_killer: { src: 'card-friends.jpg', alt: 'Friends holding cards during a close game', position: 'center 58%' },
  chor_police: { src: 'family-table.jpg', alt: 'An Asian family gathered around a familiar board game', position: 'center 55%' },
  pass_the_bomb: { src: 'backgammon.jpg', alt: 'Friends playing a board game with dice, drinks and snacks', position: 'center 56%' },
  gk_quiz: { src: 'people-game-night.jpg', alt: 'Friends thinking together around a tabletop game', position: 'center 47%' },
  truth_or_dare: { src: 'laughing.jpg', alt: 'Friends sharing a big laugh during a night together', position: '65% center' },
  most_likely_to: { src: 'arcade-friends.jpg', alt: 'Three friends competing and cheering at an arcade game', position: 'center 52%' },
};

export const GameArtwork: React.FC<{ gameId: string; className?: string }> = ({ gameId, className = 'w-full h-36' }) => {
  const cover = gameCovers[gameId] || gameCovers.ludo;
  return <img
    src={`/images/games/${cover.src}`}
    className={`game-cover-art ${className}`}
    data-game-id={gameId}
    style={{ objectPosition: cover.position || 'center' }}
    alt={cover.alt}
    loading={gameId === 'ludo' ? 'eager' : 'lazy'}
    decoding="async"
  />;
};
