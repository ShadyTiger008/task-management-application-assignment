// 1. We import clsx to construct conditional class names dynamically.
import { clsx, type ClassValue } from "clsx";
// 2. We import twMerge to merge Tailwind classes without redundancy or conflicts.
import { twMerge } from "tailwind-merge";

// 3. cn binds clsx and twMerge together into a single reusable utility.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
