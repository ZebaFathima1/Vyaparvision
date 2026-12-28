import { cn } from '../lib/utils';

export const BRAND_LOGO_SRC = '/src/assets/images/vyaparvision_atelier_mark_1798446996465.jpg';

interface BrandLogoProps {
  inverted?: boolean;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-8 w-8 rounded-lg', text: 'text-[16px]' },
  md: { box: 'h-9 w-9 rounded-lg', text: 'text-[17.5px]' },
  lg: { box: 'h-12 w-12 rounded-xl', text: 'text-[22px]' },
};

export function BrandLogo({ inverted = false, compact = false, size = 'md', className }: BrandLogoProps) {
  const s = SIZE_MAP[size];

  return (
    <span className={cn('inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none', className)}>
      <span
        className={cn(
          'relative inline-flex shrink-0 overflow-hidden bg-[#0E1322] shadow-sm transition-transform duration-200 hover:scale-[1.03]',
          inverted ? 'ring-1 ring-[#FBBF24]/35' : 'ring-1 ring-[#0E1322]/15 dark:ring-[#FBBF24]/30',
          s.box
        )}
      >
        <img
          src={BRAND_LOGO_SRC}
          alt="VyaparVision AI logo"
          className="h-full w-full object-cover scale-[1.08]"
          draggable={false}
          referrerPolicy="no-referrer"
        />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              'font-display font-extrabold tracking-tight',
              s.text,
              inverted ? 'text-white' : 'text-[#0E1322] dark:text-[#F1F5F9]'
            )}
          >
            VyaparVision
            <span className={inverted ? 'text-[#FBBF24]' : 'text-[#2553EB]'}> AI</span>
          </span>
        </span>
      )}
    </span>
  );
}
