import React from 'react';

interface BrandLogoProps {
  variant?: 'icon' | 'lockup';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  darkSurface?: boolean;
  className?: string;
}

const ICON_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-7 h-7 rounded-lg',
  md: 'w-8 h-8 rounded-xl',
  lg: 'w-11 h-11 rounded-2xl',
  xl: 'w-16 h-16 rounded-2xl',
};

const TEXT_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-xl',
  xl: 'text-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'lockup',
  size = 'sm',
  showTagline = false,
  darkSurface = false,
  className = '',
}) => {
  const iconNode = (
    <span
      className={`relative inline-block overflow-hidden bg-white shrink-0 ${
        darkSurface
          ? 'ring-1 ring-white/20 shadow-sm'
          : 'border border-stone-200/80 shadow-2xs'
      } ${ICON_SIZE_CLASSES[size]}`}
    >
      <img
        src="/assets/aistudio/CrewTrack_One_Brand_Presentation_6c20d651.png"
        alt="CrewTrack One"
        referrerPolicy="no-referrer"
        className="w-[471%] h-[314%] max-w-none absolute -left-[351%] -top-[98.5%] select-none pointer-events-none"
      />
    </span>
  );

  if (variant === 'icon') {
    return <span className={`inline-flex items-center justify-center ${className}`}>{iconNode}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      {iconNode}
      <span className="flex flex-col leading-none">
        <span className={`font-bold tracking-tight text-stone-900 ${TEXT_SIZE_CLASSES[size]}`}>
          CrewTrack <span className="text-[#F25C2A]">One</span>
        </span>
        {showTagline && (
          <span className="text-xs font-medium tracking-wide text-stone-500 mt-1">
            Track. Participate. Grow.
          </span>
        )}
      </span>
    </span>
  );
};
