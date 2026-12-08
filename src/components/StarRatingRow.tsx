import { Star } from 'lucide-react';

interface StarRatingRowProps {
  score: number | null;
  size?: 'sm' | 'md';
  interactive?: boolean;
  onChange?: (score: number | null) => void;
}

export function StarRatingRow({
  score,
  size = 'sm',
  interactive = false,
  onChange,
}: StarRatingRowProps) {
  const iconCls = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  if (score === null && !interactive) {
    return (
      <span
        title="原视频未提及该维度，不强行打分"
        className="text-xs font-medium text-zinc-400"
      >
        视频未提及
      </span>
    );
  }

  const effective = score ?? 0;

  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((idx) => {
        const full = effective >= idx;
        const half = !full && effective >= idx - 0.5;

        const starContent = (
          <span className={`relative inline-block ${iconCls}`}>
            <Star className={`${iconCls} text-white/15 fill-white/10`} />
            {(full || half) && (
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: full ? '100%' : '50%' }}
              >
                <Star className={`${iconCls} text-amber-400 fill-amber-400`} />
              </span>
            )}
          </span>
        );

        if (!interactive || !onChange) {
          return <span key={idx}>{starContent}</span>;
        }

        return (
          <button
            key={idx}
            type="button"
            onClick={() => {
              // Click toggles between idx and idx-0.5, or clears if already idx-0.5
              if (score === idx) {
                onChange(idx - 0.5);
              } else {
                onChange(idx);
              }
            }}
            title={`${idx} 星（再点一下变 ${idx - 0.5} 星）`}
            className="cursor-pointer transition hover:scale-110"
          >
            {starContent}
          </button>
        );
      })}
      {score !== null && (
        <span className="ml-1.5 text-xs font-semibold tabular-nums text-zinc-100">
          {score.toFixed(1)}
        </span>
      )}
    </div>
  );
}
