import type { AgeGroupId } from "@/types";

const ink = "#3B2F4A";
const line = { stroke: ink, strokeWidth: 2, strokeLinejoin: "round" as const };

function Cube({ a, b, c, face }: { a: string; b: string; c: string; face?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden>
      <polygon points="32,6 56,19 32,32 8,19" fill={a} {...line} />
      <polygon points="8,19 32,32 32,58 8,45" fill={b} {...line} />
      <polygon points="56,19 32,32 32,58 56,45" fill={c} {...line} />
      {face && (
        <>
          <circle cx="16" cy="35" r="1.6" fill={ink} />
          <circle cx="25" cy="39" r="1.6" fill={ink} />
          <path d="M16 43q5 4 9 1" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** The original hand-drawn age-group illustrations, kept as part of the brand. */
export function AgeArt({ age }: { age: AgeGroupId }) {
  if (age === "0-12m")
    return (
      <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden>
        <circle cx="38" cy="22" r="15" fill="#F4A28C" {...line} />
        <path d="M23 22a15 15 0 0 1 30 0z" fill="#9FC5E8" {...line} />
        <line x1="29" y1="33" x2="14" y2="52" stroke={ink} strokeWidth="5" strokeLinecap="round" />
        <circle cx="12" cy="54" r="4" fill="#fff" {...line} />
      </svg>
    );
  if (age === "1-3y") return <Cube a="#F8C8D8" b="#FDE68A" c="#F4A28C" />;
  if (age === "3-5y") return <Cube a="#E8C27A" b="#9FD0DC" c="#D9A55A" face />;
  return (
    <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden>
      <rect x="8" y="32" width="48" height="16" rx="7" fill="#F4A28C" {...line} />
      <path d="M20 32l5-12h14l6 12z" fill="#F8DCE6" {...line} />
      <circle cx="20" cy="50" r="6" fill="#9FB29A" {...line} />
      <circle cx="44" cy="50" r="6" fill="#9FB29A" {...line} />
    </svg>
  );
}
