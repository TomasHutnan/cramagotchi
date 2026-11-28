import { en, type Strings } from "./en";
import { sk } from "./sk";

export type Locale = "sk" | "en";
export const DEFAULT_LOCALE: Locale = "sk";

export function t(locale: Locale = DEFAULT_LOCALE): Strings {
  return locale === "en" ? en : sk;
}
