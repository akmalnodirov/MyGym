import { en, type Messages } from "./en";
import { ru } from "./ru";
import { uz } from "./uz";
import type { Locale } from "./languages";

export const CATALOGUES: Record<Locale, Messages> = { uz, ru, en };
