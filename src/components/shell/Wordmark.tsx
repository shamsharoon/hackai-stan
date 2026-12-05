import { APP_NAME } from "@/config/choices";

// The mark and the serif name, the same on the landing page and in the app.
// The mark is the tab icon's path: you, the person you know (the accent), the target.
export function Wordmark() {
  return (
    <span className="inline-flex items-baseline gap-2 font-serif text-2xl leading-none">
      <svg
        viewBox="0 0 20 16"
        aria-hidden="true"
        className="h-4 w-5 shrink-0 self-center"
      >
        <path
          d="M3 13 L10 3 L17 13"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.3"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="3" cy="13" r="2.5" fill="currentColor" />
        <circle cx="10" cy="3" r="2.5" className="fill-brand" />
        <circle cx="17" cy="13" r="2.5" fill="currentColor" />
      </svg>
      {APP_NAME}
    </span>
  );
}
