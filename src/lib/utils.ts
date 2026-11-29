import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(dateString: string): string {
  const [month, year] = dateString.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
  }).format(date);
}

export function toISOMonth(dateString?: string): string | undefined {
  if (!dateString) return undefined;
  const [month, year] = dateString.split("-");
  if (!month || !year) return undefined;
  return `${year}-${month.padStart(2, "0")}`;
}
