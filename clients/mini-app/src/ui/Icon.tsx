export type IconName = "today" | "history" | "profile" | "check" | "chevron" | "close";

// 24-unit outline drawings in the SF Symbols spirit; stroke follows currentColor.
const PATHS: Record<IconName, string> = {
  today: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Zm0 4.5V12l3 2",
  history: "M4 6h16M4 12h16M4 18h10",
  profile: "M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8Zm-7.5 8.5c.9-3.4 4-5.5 7.5-5.5s6.6 2.1 7.5 5.5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  chevron: "M9.5 5.5L16 12l-6.5 6.5",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
};

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className={`icon icon--${name}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
