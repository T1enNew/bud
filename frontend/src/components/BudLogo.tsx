interface BudLogoProps {
  variant?: 'light' | 'dark';
  height?: number;
  className?: string;
}

/**
 * Botanical Bud wordmark — restrained line sprout mark paired with clean letterforms.
 * Uses deep forest green on light surfaces and soft cream/white on dark surfaces.
 */
export function BudLogo({ variant = 'light', height = 34, className }: BudLogoProps) {
  const isDark = variant === 'dark';
  const textColor = isDark ? '#FFFFFF' : '#1E4628';
  const leafFill = isDark ? '#B7E4C7' : '#2E8447';
  const leafStroke = isDark ? '#E9F7EC' : '#1E4628';
  const badgeBg = isDark ? 'rgba(255,255,255,0.14)' : '#EBF7EE';
  const width = Math.round(height * 2.85);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 114 40"
      width={width}
      height={height}
      role="img"
      aria-label="Bud"
      className={className}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* Botanical sprout badge */}
      <rect x="2" y="4" width="32" height="32" rx="10" fill={badgeBg} />
      <path
        d="M18 29V18"
        fill="none"
        stroke={leafStroke}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M18 20c0-5.5 4.2-9 9.2-8.5-.2 5-3.4 8.7-9.2 8.5Z"
        fill={leafFill}
        stroke={leafStroke}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M18 23c0-4.2-3.2-7-7.2-6.6.2 3.8 2.6 6.8 7.2 6.6Z"
        fill={leafFill}
        fillOpacity={isDark ? 0.72 : 0.45}
        stroke={leafStroke}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M13 29.5c2.2-1 7.8-1 10 0"
        fill="none"
        stroke={leafStroke}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Wordmark */}
      <text
        x="43"
        y="28.5"
        fill={textColor}
        fontFamily="var(--font-display, 'Fraunces', Georgia, serif)"
        fontSize="26"
        fontWeight="700"
        letterSpacing="-0.02em"
      >
        Bud
      </text>
    </svg>
  );
}
