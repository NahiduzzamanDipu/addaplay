export type Language = 'en' | 'bn';
export type ThemeMode = 'dark' | 'light';

export interface GameCategory {
  id: string;
  name_en: string;
  name_bn: string;
}

export interface GameCatalogItem {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  tagline_en: string;
  tagline_bn: string;
  description_en: string;
  description_bn: string;
  category_id: string;
  category_en: string;
  category_bn: string;
  min_players: number;
  max_players: number;
  duration_minutes: string;
  difficulty: string;
  accent_from: string;
  accent_to: string;
  theme_key: string;
  playable: boolean;
  featured: boolean;
  popular: boolean;
  rules_en: string[];
  rules_bn: string[];
  content_pack_type: string | null;
  default_settings: Record<string, unknown>;
}

export interface RoomPlayer {
  id: string;
  nickname: string;
  avatar_id: string;
  is_host: boolean;
  ready: boolean;
  connection_status: 'connected' | 'reconnecting' | 'disconnected';
  score: number;
}

export interface ActiveTimerInfo {
  phase: string;
  ends_at: string | null;
  remaining_seconds: number;
  paused: boolean;
}

export interface RoomSummary {
  code: string;
  privacy: 'private' | 'public';
  max_players: number;
  player_count: number;
  connected_count: number;
  status: 'lobby' | 'countdown' | 'in_game' | 'results' | 'closed';
  host_id: string;
  selected_game: string;
  game_settings: Record<string, unknown>;
  timer: ActiveTimerInfo | null;
  created_at: string;
}

export interface PublicRoomListing {
  code: string;
  host_nickname: string;
  selected_game: string;
  player_count: number;
  max_players: number;
  created_at: string;
}

export interface WordPairRecord {
  id?: string;
  category_en: string;
  category_bn: string;
  common_word_en: string;
  common_word_bn: string;
  common_aliases: string[];
  spy_word_en: string;
  spy_word_bn: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface PromptItemRecord {
  id?: string;
  prompt_type: 'truth' | 'dare' | 'most_likely_to';
  text_en: string;
  text_bn: string;
  intensity: 'mild' | 'fun' | 'bold';
  cultural_mode: string;
}

export interface ContentPack {
  id: string;
  slug: string;
  game_type: 'word_pairs' | 'truth_or_dare' | 'most_likely_to';
  title_en: string;
  title_bn: string;
  description_en: string;
  description_bn: string;
  cultural_mode: string;
  is_builtin: boolean;
  can_edit: boolean;
  item_count: number;
  word_pairs: WordPairRecord[];
  prompt_items: PromptItemRecord[];
}

export interface ReactionBurst {
  id: string;
  player_id: string;
  nickname: string;
  emoji: string;
}

export interface GameEventToast {
  id: string;
  kind: string;
  text_en: string;
  text_bn: string;
}
