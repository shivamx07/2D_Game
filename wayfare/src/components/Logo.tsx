import React from 'react';

interface LogoProps {
  inverted?: boolean;
}

export function Logo({ inverted = false }: LogoProps) {
  const textColor = inverted ? 'text-white' : 'text-[#172238]';
  const strokeColor = inverted ? '#FFFFFF' : '#172238';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${textColor}`}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="12" cy="12" r="9.5" stroke={strokeColor} strokeWidth="1.4" />
        <path
          d="M7.5 15.5C9.4 11.5 11.2 9.4 16.5 8.5"
          stroke="#C87566"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="16.5" cy="8.5" r="1.8" fill="#C87566" />
        <circle cx="7.5" cy="15.5" r="1.4" fill={strokeColor} />
      </svg>
      <span className="font-serif text-[23px] font-medium tracking-[-0.02em] leading-none">
        wayfare
      </span>
    </span>
  );
}
