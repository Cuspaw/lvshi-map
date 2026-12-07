import type { CSSProperties } from 'react';
import { getAppleEmojiUrl } from '../utils/appleEmoji';

interface AppleEmojiProps {
  emoji: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

export function AppleEmoji({
  emoji,
  size = 16,
  className = '',
  style,
}: AppleEmojiProps) {
  const url = getAppleEmojiUrl(emoji);
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center leading-none select-none shrink-0 ${className}`}
        style={{ fontSize: size, width: size, height: size, ...style }}
      >
        {emoji}
      </span>
    );
  }

  return (
    <img
      src={url}
      alt={emoji}
      width={size}
      height={size}
      draggable={false}
      className={`inline-block shrink-0 object-contain select-none pointer-events-none ${className}`}
      style={{ width: size, height: size, ...style }}
    />
  );
}
