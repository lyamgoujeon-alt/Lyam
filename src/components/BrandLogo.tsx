import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 28, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect width="512" height="512" rx="112" fill="#000000" />
      <rect x="16" y="16" width="480" height="480" rx="98" stroke="#FFFFFF" strokeWidth="14" />
      <rect x="136" y="256" width="56" height="108" rx="10" fill="#FFFFFF" />
      <rect x="228" y="192" width="56" height="172" rx="10" fill="#FFFFFF" />
      <rect x="320" y="128" width="56" height="236" rx="10" fill="#FFFFFF" />
      <rect x="136" y="384" width="240" height="18" rx="9" fill="#FFFFFF" />
    </svg>
  );
};
