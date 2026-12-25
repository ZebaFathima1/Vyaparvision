import { cn } from '../lib/utils';

interface AudioWaveformProps {
  active?: boolean;
  bars?: number;
  light?: boolean;
  className?: string;
}

const DELAYS = [0, 0.15, 0.3, 0.1, 0.25, 0.4, 0.2, 0.35, 0.05, 0.28, 0.18, 0.32];
const HEIGHTS = [40, 72, 95, 58, 88, 65, 100, 52, 82, 46, 76, 60];

export function AudioWaveform({ active = false, bars = 12, light = false, className }: AudioWaveformProps) {
  return (
    <div className={cn('inline-flex items-center gap-[3px] h-7', className)} aria-hidden="true">
      {Array.from({ length: bars }).map((_, idx) => (
        <span
          key={idx}
          style={{
            height: `${HEIGHTS[idx % HEIGHTS.length]}%`,
            animationDelay: active ? `${DELAYS[idx % DELAYS.length]}s` : '0s',
          }}
          className={cn(
            'w-[3px] rounded-full transition-transform duration-200',
            active ? 'vv-wave-bar' : 'scale-y-35 opacity-60',
            light ? 'bg-[#D8F69B]' : 'bg-[#059669] dark:bg-[#10B981]'
          )}
        />
      ))}
    </div>
  );
}
