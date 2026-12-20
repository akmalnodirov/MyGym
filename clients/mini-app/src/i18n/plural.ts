import type { Locale } from "./languages";

export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const rules = new Map<Locale, Intl.PluralRules>();

/**
 * Picks the plural form `count` needs in `locale`. Russian needs one/few/many ("1 тренировка",
 * "2 тренировки", "5 тренировок"); Uzbek and English need one/other. A missing form falls back to
 * `other`.
 */
export function plural(locale: Locale, count: number, forms: PluralForms): string {
  let rule = rules.get(locale);
  if (rule === undefined) {
    rule = new Intl.PluralRules(locale);
    rules.set(locale, rule);
  }
  return forms[rule.select(count)] ?? forms.other;
}
