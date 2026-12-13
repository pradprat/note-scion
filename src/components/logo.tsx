import { cn } from "@/lib/utils";

/**
 * Brand mark for note-scion: a bold page with a sprouting scion leaf.
 */
export function Logo({
  size = 20,
  className,
  "aria-hidden": ariaHidden = true,
}: {
  size?: number;
  className?: string;
  "aria-hidden"?: boolean;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden={ariaHidden}
      className={cn("shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M9.5 10.5H12.5L20.5 18.5V23.5A2.5 2.5 0 0 1 18 26H9.5A2.5 2.5 0 0 1 7 23.5V13A2.5 2.5 0 0 1 9.5 10.5Z"
        className="fill-primary-foreground"
      />
      <path
        d="M17.8 13.2C17.8 8.2 20.5 5.5 25.5 5.5C25.5 10.5 22.8 13.2 17.8 13.2Z"
        className="fill-[#8E9EAF] dark:fill-[#5D6F82]"
      />
    </svg>
  );
}
