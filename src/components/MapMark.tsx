import * as React from "react";

export function MapMark({ className = "size-8 shrink-0" }: { className?: string }) {
  const gradientId = React.useId();

  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#242429" />
          <stop offset="100%" stopColor="#111113" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradientId})`} />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" stroke="#ffffff" strokeOpacity="0.16" />
      <path
        d="M21.7 8.25H12.2C9.85 8.25 7.95 10.15 7.95 12.5V19.5C7.95 21.85 9.85 23.75 12.2 23.75H21.7"
        stroke="#fafafa"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M17.95 16H21.05"
        stroke="#fafafa"
        strokeOpacity="0.42"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="12.45" y="13.25" width="5.5" height="5.5" rx="1.6" fill="#fafafa" />
      <circle cx="23.2" cy="16" r="2.15" fill="#fafafa" />
    </svg>
  );
}
