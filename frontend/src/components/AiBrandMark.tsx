/** Botanical Bud mark shared by assistant surfaces. */
export function AiBrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      style={{ width: size, height: size, display: 'block', flexShrink: 0 }}
    >
      <path
        d="M16 26V14.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M16 16.5c0-5.8 4.4-9.5 9.8-9-.2 5.3-3.6 9.2-9.8 9Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M16 19.8c0-4.4-3.4-7.4-7.6-7 .2 4.1 2.8 7.2 7.6 7Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 26.5c2.5-1.1 8.5-1.1 11 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
