import {
  Coffee,
  Croissant,
  CupSoda,
  Dumbbell,
  NotebookPen,
  Pill,
  Scissors,
  Shirt,
  ShoppingBasket,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import type { Accent, CategoryId } from "@/lib/types";
import { cx } from "@/lib/format";

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  grocery: ShoppingBasket,
  cafe: Coffee,
  bakery: Croissant,
  "tea-snacks": CupSoda,
  pharmacy: Pill,
  salon: Scissors,
  "mobile-repair": Smartphone,
  stationery: NotebookPen,
  gym: Dumbbell,
  laundry: Shirt,
};

const ACCENT_CLASS: Record<Accent, string> = {
  blue: "accent-blue",
  gold: "accent-gold",
  green: "accent-green",
  orange: "accent-orange",
  red: "accent-red",
};

export function CategoryIcon({
  id,
  accent,
  size = "md",
}: {
  id: CategoryId;
  accent: Accent;
  size?: "sm" | "md" | "lg";
}) {
  const Icon = CATEGORY_ICONS[id] ?? ShoppingBasket;
  const box = size === "lg" ? "lg" : size === "sm" ? "sm" : "";
  const px = size === "lg" ? 26 : size === "sm" ? 17 : 20;
  return (
    <span className={cx("category-icon", ACCENT_CLASS[accent], box)} aria-hidden="true">
      <Icon size={px} strokeWidth={2.1} />
    </span>
  );
}
