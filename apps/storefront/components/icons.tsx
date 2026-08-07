type IconProps = Readonly<{
  className?: string;
}>;

const sharedIconProps = {
  "aria-hidden": true,
  fill: "none",
  focusable: false,
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 1.5,
  viewBox: "0 0 24 24",
} as const;

export function MenuIcon({ className }: IconProps) {
  return (
    <svg {...sharedIconProps} className={className}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg {...sharedIconProps} className={className}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function ArrowIcon({ className }: IconProps) {
  return (
    <svg {...sharedIconProps} className={className}>
      <path d="M5 12h14m-5-5 5 5-5 5" />
    </svg>
  );
}

export function FacetIcon({ className }: IconProps) {
  return (
    <svg {...sharedIconProps} className={className}>
      <path d="m12 3 7 6-7 12L5 9l7-6Z" />
      <path d="m5 9 7 3 7-3M12 12v9" />
    </svg>
  );
}

export function ParcelIcon({ className }: IconProps) {
  return (
    <svg {...sharedIconProps} className={className}>
      <path d="m4 7 8-4 8 4-8 4-8-4Z" />
      <path d="M4 7v10l8 4 8-4V7M12 11v10" />
    </svg>
  );
}

export function ConversationIcon({ className }: IconProps) {
  return (
    <svg {...sharedIconProps} className={className}>
      <path d="M20 11a7 7 0 0 1-7 7H8l-4 3 1.3-4A7 7 0 1 1 20 11Z" />
    </svg>
  );
}
