import React, { useEffect, useState } from 'react';
import { Languages, Moon, Plus, Sun, Trash2, Vibrate, Volume2 } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton } from '../components/ui/Primitives';
import { api, ApiError } from '../lib/api';
import { usePrefsStore, useT } from '../store/usePrefsStore';
import type { ContentPack } from '../types';

export const SettingsPage: React.FC = () => {
  const { t, pick } = useT();
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    soundEnabled,
    setSoundEnabled,
    hapticsEnabled,
    setHapticsEnabled,
  } = usePrefsStore();

  const [packs, setPacks] = useState<ContentPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreator, setShowCreator] = useState(false);

  // New Custom Pack form state
  const [gameType, setGameType] = useState<'word_pairs' | 'truth_or_dare' | 'most_likely_to'>('word_pairs');
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [culturalMode, setCulturalMode] = useState('cousins_night');
  const [commonEn, setCommonEn] = useState('');
  const [commonBn, setCommonBn] = useState('');
  const [spyEn, setSpyEn] = useState('');
  const [spyBn, setSpyBn] = useState('');
  const [promptType, setPromptType] = useState<'truth' | 'dare' | 'most_likely_to'>('most_likely_to');
  const [promptEn, setPromptEn] = useState('');
  const [promptBn, setPromptBn] = useState('');
  const [saving, setSaving] = useState(false);
  const [packMsg, setPackMsg] = useState<string | null>(null);

  const loadPacks = () => {
    setLoading(true);
    api
      .listPacks()
      .then((res) => setPacks(res.packs))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPacks();
  }, []);

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    setPackMsg(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        game_type: gameType,
        title_en: titleEn.trim(),
        title_bn: (titleBn.trim() || titleEn.trim()),
        description_en: 'Custom AddaPlay pack',
        description_bn: 'কাস্টম আড্ডাপ্লে প্যাক',
        cultural_mode: culturalMode,
      };
      if (gameType === 'word_pairs') {
        payload.word_pairs = [
          {
            category_en: titleEn.trim(),
            category_bn: titleBn.trim() || titleEn.trim(),
            common_word_en: commonEn.trim(),
            common_word_bn: commonBn.trim() || commonEn.trim(),
            common_aliases: [commonEn.trim().toLowerCase()],
            spy_word_en: spyEn.trim(),
            spy_word_bn: spyBn.trim() || spyEn.trim(),
            difficulty: 'medium',
          },
        ];
      } else {
        payload.prompt_items = [
          {
            prompt_type: gameType === 'most_likely_to' ? 'most_likely_to' : promptType,
            text_en: promptEn.trim(),
            text_bn: promptBn.trim() || promptEn.trim(),
            intensity: 'fun',
            cultural_mode: culturalMode,
          },
        ];
      }

      await api.createPack(payload);
      setTitleEn('');
      setTitleBn('');
      setCommonEn('');
      setCommonBn('');
      setSpyEn('');
      setSpyBn('');
      setPromptEn('');
      setPromptBn('');
      setShowCreator(false);
      setPackMsg(pick('Custom pack created and ready in every lobby!', 'কাস্টম প্যাক তৈরি হয়েছে—এখন যেকোনো রুমে খেলতে পারবেন!'));
      loadPacks();
    } catch (err) {
      if (err instanceof ApiError) {
        setPackMsg(pick(err.messageEn, err.messageBn));
      } else {
        setPackMsg(pick('Failed to save pack.', 'প্যাক সংরক্ষণ করা যায়নি।'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (packId: string) => {
    try {
      await api.deletePack(packId);
      loadPacks();
    } catch (err) {
      if (err instanceof ApiError) {
        setPackMsg(pick(err.messageEn, err.messageBn));
      }
    }
  };

  return (
    <AppShell>
      <div className="page-editorial mx-auto max-w-4xl px-3 sm:px-4 py-5 sm:py-10 space-y-5 sm:space-y-8">
        <h1 className="font-display text-2xl sm:text-4xl font-bold">{t('settingsTitle')}</h1>

        {/* App Preferences */}
        <div className="glass-card rounded-2xl sm:rounded-[2rem] p-4 sm:p-6 grid gap-4 sm:gap-5 sm:grid-cols-2">
          <div>
            <div className="text-xs sm:text-sm font-bold mb-2">{t('themeLabel')}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTheme('dark')}
                className={`flex items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border p-2.5 sm:p-3 text-xs font-bold cursor-pointer ${
                  theme === 'dark'
                    ? 'border-violet-400 bg-violet-600/20'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <Moon className="w-4 h-4 text-violet-400" />
                {t('darkMode')}
              </button>
              <button
                onClick={() => setTheme('light')}
                className={`flex items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border p-2.5 sm:p-3 text-xs font-bold cursor-pointer ${
                  theme === 'light'
                    ? 'border-amber-400 bg-amber-500/20'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <Sun className="w-4 h-4 text-amber-400" />
                {t('lightMode')}
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs sm:text-sm font-bold mb-2">{t('languageLabel')}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setLanguage('bn')}
                className={`flex items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border p-2.5 sm:p-3 text-xs font-bold cursor-pointer ${
                  language === 'bn'
                    ? 'border-emerald-400 bg-emerald-600/20'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <Languages className="w-4 h-4" />
                বাংলা
              </button>
              <button
                onClick={() => setLanguage('en')}
                className={`flex items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border p-2.5 sm:p-3 text-xs font-bold cursor-pointer ${
                  language === 'en'
                    ? 'border-violet-400 bg-violet-600/20'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <Languages className="w-4 h-4" />
                English
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl sm:rounded-2xl border border-[var(--border-subtle)] p-3 sm:p-4 cursor-pointer">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold">
              <Volume2 className="w-4 h-4 text-emerald-400" />
              {t('soundLabel')}
            </span>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="h-4 w-4 sm:h-5 sm:w-5 accent-violet-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl sm:rounded-2xl border border-[var(--border-subtle)] p-3 sm:p-4 cursor-pointer">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold">
              <Vibrate className="w-4 h-4 text-rose-400" />
              {t('hapticsLabel')}
            </span>
            <input
              type="checkbox"
              checked={hapticsEnabled}
              onChange={(e) => setHapticsEnabled(e.target.checked)}
              className="h-4 w-4 sm:h-5 sm:w-5 accent-violet-500"
            />
          </label>
        </div>

        {/* Custom Pack Studio */}
        <div className="glass-card rounded-2xl sm:rounded-[2rem] p-4 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
            <div>
              <h2 className="font-display text-lg sm:text-2xl font-bold">{t('packStudioTitle')}</h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-0.5">{t('packStudioSub')}</p>
            </div>
            <PartyButton size="sm" variant="primary" onClick={() => setShowCreator((v) => !v)}>
              <Plus className="w-4 h-4" />
              {t('createPack')}
            </PartyButton>
          </div>

          {packMsg && (
            <div className="mb-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-300">
              {packMsg}
            </div>
          )}

          {showCreator && (
            <form
              onSubmit={handleCreatePack}
              className="mb-6 rounded-3xl border border-violet-400/35 bg-[var(--bg-canvas)] p-5 space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold mb-1">Game Pack Type</label>
                  <select
                    value={gameType}
                    onChange={(e) => {
                      const val = e.target.value as 'word_pairs' | 'truth_or_dare' | 'most_likely_to';
                      setGameType(val);
                      setPromptType(val === 'most_likely_to' ? 'most_likely_to' : 'truth');
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="word_pairs">Guess the Spy Word Pairs</option>
                    <option value="truth_or_dare">Truth or Dare Prompts</option>
                    <option value="most_likely_to">Who Is Most Likely To? Questions</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Cultural Mode</label>
                  <select
                    value={culturalMode}
                    onChange={(e) => setCulturalMode(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="family_friendly">{t('modeFamily')}</option>
                    <option value="eid_gathering">{t('modeEid')}</option>
                    <option value="wedding_holud">{t('modeWedding')}</option>
                    <option value="cousins_night">{t('modeCousins')}</option>
                    <option value="university_friends">{t('modeUniversity')}</option>
                    <option value="general_bd">{t('modeGeneral')}</option>
                  </select>
                </div>
                <input
                  required
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="Pack Title (English)"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                />
                <input
                  value={titleBn}
                  onChange={(e) => setTitleBn(e.target.value)}
                  placeholder="প্যাকের নাম (বাংলা - ঐচ্ছিক)"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                />
              </div>

              {gameType === 'word_pairs' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    value={commonEn}
                    onChange={(e) => setCommonEn(e.target.value)}
                    placeholder="Common Word (e.g., Kacchi)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  />
                  <input
                    value={commonBn}
                    onChange={(e) => setCommonBn(e.target.value)}
                    placeholder="সাধারণ শব্দ (যেমন: কাচ্চি)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  />
                  <input
                    required
                    value={spyEn}
                    onChange={(e) => setSpyEn(e.target.value)}
                    placeholder="Spy Word (e.g., Tehari)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  />
                  <input
                    value={spyBn}
                    onChange={(e) => setSpyBn(e.target.value)}
                    placeholder="স্পাইয়ের শব্দ (যেমন: তেহারি)"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {gameType === 'truth_or_dare' && (
                    <div className="flex gap-2">
                      {(['truth', 'dare'] as const).map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => setPromptType(pt)}
                          className={`rounded-xl px-4 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                            promptType === pt ? 'bg-rose-500 text-white' : 'bg-white/10'
                          }`}
                        >
                          {pt}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    required
                    value={promptEn}
                    onChange={(e) => setPromptEn(e.target.value)}
                    placeholder="Prompt / Question in English"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  />
                  <input
                    value={promptBn}
                    onChange={(e) => setPromptBn(e.target.value)}
                    placeholder="বাংলায় প্রশ্ন বা চ্যালেঞ্জ (ঐচ্ছিক)"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm"
                  />
                </div>
              )}

              <PartyButton type="submit" size="sm" variant="emerald" loading={saving}>
                {pick('Save Custom Pack', 'কাস্টম প্যাক সেভ করুন')}
              </PartyButton>
            </form>
          )}

          {loading ? (
            <div className="space-y-2.5">
              <div className="h-16 rounded-2xl bg-violet-500/10 animate-pulse" />
              <div className="h-16 rounded-2xl bg-violet-500/10 animate-pulse" />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {packs.map((pack) => (
                <div
                  key={pack.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          pack.is_builtin
                            ? 'bg-violet-500/20 text-violet-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {pack.is_builtin ? t('builtinBadge') : t('customBadge')}
                      </span>
                      <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)]">
                        {pack.game_type.replace(/_/g, ' ')} · {pack.item_count} items
                      </span>
                    </div>
                    <h3 className="font-display font-bold truncate">
                      {pick(pack.title_en, pack.title_bn)}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                      {pick(pack.description_en, pack.description_bn)}
                    </p>
                  </div>
                  {pack.can_edit && (
                    <button
                      onClick={() => handleDelete(pack.id)}
                      className="rounded-xl p-2 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      aria-label={t('deletePack')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};
