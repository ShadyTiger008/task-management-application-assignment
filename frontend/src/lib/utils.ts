// 1. clsx helps construct conditional class name strings.
import { clsx, type ClassValue } from "clsx"
// 2. twMerge merges Tailwind CSS classes safely without style conflicts (e.g. 'px-2 px-4' becomes 'px-4').
import { twMerge } from "tailwind-merge"

// 3. cn compiles and merges CSS class names dynamically.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
