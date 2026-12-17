import { cn } from "@/lib/utils";

export function PokeSashMark({
  className,
  title = "Poke Sash TCG",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      className={cn("size-7 shrink-0", className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <rect x="4" y="4" width="120" height="120" rx="28" fill="#171B2B" />
      <path
        d="M91 34 C75 18 42 24 38 44 C34 65 91 58 90 82 C89 105 53 111 34 94"
        fill="none"
        stroke="#E7B94F"
        strokeWidth="15"
        strokeLinecap="round"
      />
      <path
        d="M30 78 C48 66 73 68 96 82"
        fill="none"
        stroke="#E76C65"
        strokeWidth="13"
        strokeLinecap="round"
      />
    </svg>
  );
}
