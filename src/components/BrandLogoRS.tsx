import { useState } from 'react';

interface BrandLogoRSProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 rounded-lg text-sm',
  md: 'h-10 w-10 rounded-xl text-base',
  lg: 'h-12 w-12 rounded-xl text-xl',
} as const;

export function BrandLogoRS({ size = 'md', className = '' }: BrandLogoRSProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-[#F5C451]/50 bg-[#060609] shadow-[0_0_18px_rgba(245,196,81,0.22)] ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imgError ? (
        <img
          src="/src/assets/images/logo_rs_gothic_1797607689152.jpg"
          alt="Logo RS Reunião de Sales"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#060609]">
          <span className="font-gothic leading-none text-[#F5C451]">RS</span>
        </div>
      )}
    </div>
  );
}
