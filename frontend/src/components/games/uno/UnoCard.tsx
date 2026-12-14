import React from 'react';
import { motion } from 'framer-motion';

export interface UnoCardData {
  cid: string;
  color: string;
  value: string;
  playable?: boolean;
}

const CARD_SYMBOL: Record<string, string> = {
  skip: '⊘',
  reverse: '⇄',
  draw2: '+2',
  wild: '✦',
  wild4: '+4',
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
  newlyDrawn: boolean;
  onClick: () => void;
}

export const UnoCard: React.FC<UnoCardProps> = ({
  card,
  index,
  handSize,
  selected,
  playable,
  newlyDrawn,
  onClick,
}) => {
  const label = getUnoCardLabel(card.value);
  const fanTilt = handSize <= 7 ? Math.max(-7, Math.min(7, (index - (handSize - 1) / 2) * 2.1)) : 0;
  const accessibleLabel = `${card.color} ${card.value === 'draw2' ? 'draw two' : card.value === 'wild4' ? 'wild draw four' : card.value}`;

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 44, rotate: fanTilt + 8, scale: 0.88 }}
      animate={{
        opacity: 1,
        y: selected ? -30 : 0,
        rotate: selected ? 0 : fanTilt,
        scale: selected ? 1.08 : 1,
      }}
      exit={{ opacity: 0, y: -54, rotate: fanTilt + 20, scale: 0.8 }}
      whileTap={playable ? { scale: 1.1, y: -32 } : undefined}
      transition={{ type: 'spring', stiffness: 390, damping: 28, layout: { duration: 0.22 } }}
      onClick={onClick}
      aria-label={`${accessibleLabel}${playable ? ', playable' : ''}${selected ? ', selected' : ''}`}
      aria-pressed={selected}
      aria-disabled={!playable}
      className={`uno-card ${playable ? 'is-playable' : ''} ${selected ? 'is-selected' : ''} ${newlyDrawn ? 'is-new' : ''}`}
      data-color={card.color}
      data-value={card.value}
      tabIndex={playable ? 0 : -1}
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
