/**
 * What the avatar circle shows when there is no photo: the first character of the first name,
 * upper-cased by the rules of the user's language. Iterating by code point keeps an emoji or any
 * other character outside the Basic Multilingual Plane whole rather than half a surrogate pair.
 */
export function initialsOf(firstName: string, locale: string): string {
  const [first] = Array.from(firstName.trim());
  return first === undefined ? "" : first.toLocaleUpperCase(locale);
}
