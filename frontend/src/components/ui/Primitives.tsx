import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Clock, Copy, Check, Share2, X } from 'lucide-react';
import type { ActiveTimerInfo } from '../../types';
import { soundEngine } from '../../lib/sound';

interface PartyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'coral' | 'emerald' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const PartyButton: React.FC<PartyButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  onClick,
  ...rest
}) => {
  const variants: Record<string, string> = {
    primary:
      'bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 text-white border-b-4 border-purple-900/70 shadow-lg shadow-violet-600/25 hover:brightness-110',
    secondary:
      'bg-white/90 dark:bg-white/10 text-[var(--text-primary)] border border-[var(--border-subtle)] border-b-4 border-b-violet-500/30 hover:bg-violet-500/15',
    coral:
      'bg-gradient-to-r from-rose-500 via-pink-500 to-orange-500 text-white border-b-4 border-rose-800/70 shadow-lg shadow-rose-500/25 hover:brightness-110',
    emerald:
      'bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-b-4 border-emerald-800/70 shadow-lg shadow-emerald-500/25 hover:brightness-110',
    danger:
      'bg-gradient-to-r from-red-600 to-rose-600 text-white border-b-4 border-red-900/70 hover:brightness-110',
    ghost:
      'bg-transparent text-[var(--text-primary)] hover:bg-violet-500/15',
  };

  const sizes: Record<string, string> = {
    sm: 'px-3.5 py-2 text-sm rounded-xl min-h-[38px]',
    md: 'px-5 py-3 text-base rounded-2xl min-h-[46px]',
    lg: 'px-7 py-4 text-lg rounded-2xl min-h-[54px]',
  };

  return (
    <button
      {...rest}
      disabled={disabled || loading}
      onClick={(e) => {
        if (!disabled && !loading) {
          soundEngine.pop();
        }
        onClick?.(e);
      }}
      className={`btn-tactile inline-flex items-center justify-center gap-2 font-bold tracking-tight cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
};

export function useLiveCountdown(timer: ActiveTimerInfo | null): number | null {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!timer) {
      setSecondsLeft(null);
      return;
    }
    if (timer.paused || !timer.ends_at) {
      setSecondsLeft(Math.ceil(timer.remaining_seconds));
      return;
    }
    const targetMs = new Date(timer.ends_at).getTime();
    const update = () => {
      const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [timer?.ends_at, timer?.paused, timer?.remaining_seconds, timer?.phase]);

  return secondsLeft;
}

export const TimerPill: React.FC<{ timer: ActiveTimerInfo | null }> = ({ timer }) => {
  const sec = useLiveCountdown(timer);
  if (sec === null) return null;
  const urgent = !timer?.paused && sec <= 10;

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-sm font-bold border ${
        urgent
          ? 'bg-red-500/20 border-red-400 text-red-300 animate-pulse'
          : timer?.paused
          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
          : 'bg-violet-500/20 border-violet-400/50 text-[var(--text-primary)]'
      }`}
    >
      <Clock className="w-4 h-4" />
      <span>{timer?.paused ? `${sec}s · PAUSED` : `${sec}s`}</span>
    </div>
  );
};

export const QRInviteModal: React.FC<{
  open: boolean;
  onClose: () => void;
  roomCode: string;
}> = ({ open, onClose, roomCode }) => {
  const [copied, setCopied] = useState(false);
  if (!open) return null;
  const joinUrl = `${window.location.origin}/join-room?code=${roomCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      soundEngine.pop();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join AddaPlay Room ${roomCode}`,
          text: `Join our AddaPlay party game room! Code: ${roomCode}`,
          url: joinUrl,
        });
        return;
      } catch {
        // User canceled
      }
    }
    handleCopy();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card relative w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl p-2 hover:bg-violet-500/15"
          aria-label="Close QR modal"
        >
          <X className="w-5 h-5" />
        </button>
        <p className="text-xs font-bold uppercase tracking-widest text-violet-400">Scan to Join Adda</p>
        <h3 className="mt-1 font-display text-3xl font-bold tracking-widest">{roomCode}</h3>
        <div className="mx-auto my-5 inline-flex rounded-3xl bg-white p-4 shadow-xl">
          <QRCodeSVG value={joinUrl} size={200} level="M" />
        </div>
        <p className="text-xs text-[var(--text-secondary)] break-all mb-4">{joinUrl}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <PartyButton variant="secondary" size="sm" onClick={handleCopy}>
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied!' : 'Copy Link'}
          </PartyButton>
          <PartyButton variant="primary" size="sm" onClick={handleShare}>
            <Share2 className="w-4 h-4" />
            Share
          </PartyButton>
        </div>
      </motion.div>
    </div>
  );
};

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = 'h-48' }) => (
  <div className={`glass-card animate-pulse rounded-3xl ${className}`} />
);
