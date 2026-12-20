import type { Database } from "@/types/database";

/** The only place of the labels of the categories of the expenses (#771). */
export const EXPENSE_CATEGORY_LABELS = {
  groceries: "Spesa",
  home: "Casa",
  children: "Figli",
  pets: "Animali",
  car: "Auto",
  other: "Altro",
} as const satisfies Record<
  Database["public"]["Enums"]["expense_category"],
  string
>;
