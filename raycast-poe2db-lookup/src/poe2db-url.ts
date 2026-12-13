import type { Poe2DbLanguage } from "./types";

export function buildPoe2DbUrl(
  language: Poe2DbLanguage,
  value: string,
): string {
  const normalizedLanguage = language.trim().toLowerCase() as Poe2DbLanguage;
  const normalizedValue = value.trim();

  if (normalizedLanguage.length === 0) {
    throw new Error("language is required");
  }

  if (normalizedValue.length === 0) {
    throw new Error("value is required");
  }

  // PoE2DB 的 value 已对逗号、冒号等做过转义。
  const slug = encodeURIComponent(normalizedValue).replace(
    /%25([\da-f]{2})/gi,
    "%$1",
  );
  return `https://poe2db.tw/${normalizedLanguage}/${slug}`;
}
