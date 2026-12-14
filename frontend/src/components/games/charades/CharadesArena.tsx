import React from 'react';
import { CheckCircle2, Play, SkipForward, Theater } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

export const CharadesArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();

  const phase = String(publicState.phase || 'ACTOR_READY');
  const turnNum = Number(publicState.turn_number || 1);
  const totalTurns = Number(publicState.total_turns || 4);
  const activeTeam = String(publicState.active_team || 'tiger');
  const activeActorId = String(publicState.active_actor_id || '');
  const teamScores = (publicState.team_scores as { tiger: number; eagle: number }) || { tiger: 0, eagle: 0 };
  const turnGuessed = (publicState.turn_guessed as Array<{ text_en: string; text_bn: string }>) || [];
  const passesLeft = Number(publicState.passes_left ?? 3);

  const isActor = Boolean(privateState.is_actor);
  const myTeam = String(privateState.my_team || 'tiger');
  const secretCard = privateState.secret_card as { cat_en: string; cat_bn: string; text_en: string; text_bn: string } | null;

  const actor = players.find((p) => p.id === activeActorId);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl sm:rounded-3xl border border-pink-400/40 bg-gradient-to-r from-fuchsia-950 via-purple-950 to-rose-950 p-3.5 text-white flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-pink-300">
            <Theater className="w-3.5 h-3.5" />
            <span>{pick(`DESHI CHARADES · ${turnNum}/${totalTurns}`, `অভিনয় খেলা · ${turnNum}/${totalTurns}`)}</span>
          </div>
          <div className="text-xs text-pink-100 mt-0.5">
            {pick('Your Team:', 'আপনার দল:')} {myTeam === 'tiger' ? '🐯 টিম বাঘ' : '🦅 টিম ঈগল'}
          </div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Team Scoreboard */}
      <div className="grid grid-cols-2 gap-3">
        <div className={`glass-card rounded-2xl p-3 text-center border-2 ${activeTeam === 'tiger' ? 'border-amber-400' : 'border-transparent'}`}>
          <div className="text-xs font-bold">🐯 {pick('Team Tiger', 'টিম বাঘ')}</div>
          <div className="font-display text-3xl font-bold text-amber-400">{teamScores.tiger}</div>
        </div>
        <div className={`glass-card rounded-2xl p-3 text-center border-2 ${activeTeam === 'eagle' ? 'border-sky-400' : 'border-transparent'}`}>
          <div className="text-xs font-bold">🦅 {pick('Team Eagle', 'টিম ঈগল')}</div>
          <div className="font-display text-3xl font-bold text-sky-400">{teamScores.eagle}</div>
        </div>
      </div>

      {phase === 'ACTOR_READY' && actor && (
        <div className="glass-card rounded-3xl p-6 text-center space-y-4">
          <PlayerAvatar avatarId={actor.avatar_id} size="lg" highlight />
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-pink-400">
              {activeTeam === 'tiger' ? '🐯 Team Tiger' : '🦅 Team Eagle'}
            </div>
            <h2 className="font-display text-2xl font-bold mt-1">
              {pick(`${actor.nickname} is Acting Next!`, `${actor.nickname} এখন অভিনয় করবে!`)}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {pick('Zero talking! Act silently while your team guesses!', 'কোনো কথা নয়! শুধু অভিনয় করে দলকে চেনাও!')}
            </p>
          </div>
          {(isActor || you.is_host) && (
            <PartyButton size="lg" variant="coral" onClick={() => sendAction('start_turn')}>
              <Play className="w-5 h-5 fill-current" />
              {pick('Start Acting Timer!', 'অভিনয় শুরু করুন!')}
            </PartyButton>
          )}
        </div>
      )}

      {phase === 'ACTING' && (
        <div className="space-y-4">
          {isActor && secretCard ? (
            <div className="rounded-3xl border-2 border-amber-400 bg-gradient-to-br from-fuchsia-700 via-purple-800 to-rose-800 p-6 text-center text-white shadow-2xl space-y-3">
              <span className="inline-block rounded-full bg-black/30 px-3 py-1 text-[11px] font-bold uppercase">
                {pick(secretCard.cat_en, secretCard.cat_bn)}
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-bold leading-snug">
                {pick(secretCard.text_en, secretCard.text_bn)}
              </h2>
              <p className="text-xs text-white/80">{pick(secretCard.text_bn, secretCard.text_en)}</p>
              <div className="grid grid-cols-2 gap-3 pt-3">
                <PartyButton
                  size="lg"
                  variant="emerald"
                  onClick={() => {
                    soundEngine.victory();
                    sendAction('mark_correct');
                  }}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {pick('Got It! (+1)', 'সঠিক! (+১)')}
                </PartyButton>
                <PartyButton
                  size="lg"
                  variant="secondary"
                  disabled={passesLeft <= 0}
                  onClick={() => sendAction('pass_card')}
                >
                  <SkipForward className="w-4 h-4" />
                  {pick(`Pass (${passesLeft})`, `পাস (${passesLeft})`)}
                </PartyButton>
              </div>
            </div>
          ) : (
            <div className="glass-card rounded-3xl p-6 text-center space-y-2">
              <div className="text-4xl">🎭</div>
              <h2 className="font-display text-xl font-bold">
                {pick(`Watch ${actor?.nickname || ''} & Shout Your Guesses!`, `${actor?.nickname || ''}-এর অভিনয় দেখো আর অনুমান করো!`)}
              </h2>
              <div className="text-xs font-bold text-emerald-400">
                {turnGuessed.length} {pick('guessed this turn', 'টি সঠিক হয়েছে')}
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'TURN_SUMMARY' && (
        <div className="glass-card rounded-3xl p-5 text-center space-y-4">
          <div className="text-4xl">👏</div>
          <h2 className="font-display text-2xl font-bold">
            {pick(`Turn Over! ${turnGuessed.length} Correct!`, `সময় শেষ! ${turnGuessed.length}টি সঠিক হয়েছে!`)}
          </h2>
          {turnGuessed.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {turnGuessed.map((item, idx) => (
                <span key={idx} className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                  ✓ {pick(item.text_en, item.text_bn)}
                </span>
              ))}
            </div>
          )}
          {(you.is_host || isActor) && (
            <PartyButton variant="primary" onClick={() => sendAction('next_turn')}>
              {pick('Next Team Turn →', 'পরের দলের পালা →')}
            </PartyButton>
          )}
        </div>
      )}
    </div>
  );
};
