import React from 'react';
import { motion } from 'framer-motion';

export interface UnoCardData {
  cid: string;
  color: string;
  value: string;
  playable?: boolean;
  type?: string;
  symbol?: string;
  effect?: string;
}

const CARD_SYMBOL: Record<string, string> = {
  skip: '⊘',
  reverse: '⇄',
  draw2: '+2',
  wild: '✦',
  wild4: '+4',
  draw4: '+4',
  draw6: '+6',
  draw10: '+10',
  wild6: '+6',
  wild10: '+10',
  reverse_draw4: '↶+4',
  skip_everyone: '⏭',
  discard_all: 'ALL',
};

export function getUnoCardLabel(value: string): string {
  return CARD_SYMBOL[value] ?? value;
}

interface UnoCardProps {
  card: UnoCardData;
  index: number;
  handSize: number;
  selected: boolean;
  playable: boolean;
  canInteract: boolean;
  newlyDrawn: boolean;
  invalidPulse: boolean;
  reducedMotion?: boolean;
  layoutId?: string;
  onClick: () => void;
}

export const UnoCard: React.FC<UnoCardProps> = ({
  card,
  index,
  handSize,
  selected,
  playable,
  canInteract,
  newlyDrawn,
  invalidPulse,
  reducedMotion = false,
  layoutId,
  onClick,
}) => {
  const label = getUnoCardLabel(card.value);
  const fanPosition = handSize <= 1 ? 0 : (index / (handSize - 1)) * 2 - 1;
  const fanLift = Math.round((1 - fanPosition * fanPosition) * 10);
  const accessibleLabel = `${card.color} ${card.value.replaceAll('_', ' ')}`;

  return (
    <motion.button
      type="button"
      layoutId={layoutId || `uno-card-${card.cid}`}
      layout={!reducedMotion}
      initial={reducedMotion ? false : { opacity: 0, y: 28, scale: 0.94 }}
      animate={{
        opacity: 1,
        y: selected ? -20 : 0,
        rotate: 0,
        scale: selected ? 1.05 : 1,
        zIndex: selected ? 2 : 0,
      }}
      exit={{ opacity: 0, y: -38, scale: 0.94 }}
      whileTap={canInteract && !reducedMotion ? { scale: 1.05, y: -20, rotate: 0, zIndex: 2 } : undefined}
      transition={reducedMotion ? { duration: 0.01 } : { type: 'spring', stiffness: 390, damping: 28, layout: { duration: 0.2 } }}
      onClick={onClick}
      disabled={!canInteract}
      aria-label={`${accessibleLabel}${playable ? ', playable' : ''}`}
      aria-pressed={selected}
      className={`uno-card ${playable ? 'is-playable' : ''} ${selected ? 'is-selected' : ''} ${newlyDrawn ? 'is-new' : ''} ${invalidPulse ? 'is-invalid' : ''}`}
      style={{ '--uno-card-lift': `${fanLift}px` } as React.CSSProperties}
      data-color={card.color}
      data-value={card.value}
      data-card-id={card.cid}
      tabIndex={canInteract ? 0 : -1}
    >
      <span className="uno-card-corner uno-card-corner-top" aria-hidden="true">{label}</span>
      <span className="uno-card-oval" aria-hidden="true">
        <span className="uno-card-value">{label}</span>
      </span>
      <span className="uno-card-corner uno-card-corner-bottom" aria-hidden="true">{label}</span>
    </motion.button>
  );
};

export const UnoCardBack: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className={`uno-card-back ${compact ? 'is-compact' : ''}`} aria-hidden="true">
    <span className="uno-card-back-orbit" />
    <span className="uno-card-back-mark">ADDA<span>PLAY</span></span>
    <span className="uno-card-back-flower">✳</span>
  </div>
);
