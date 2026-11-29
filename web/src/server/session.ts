import { cookies } from "next/headers";
import { getDb } from "./db";
import * as repo from "./db/repo";

/** No accounts: the browser keeps the cat id in a cookie, so a reload returns to the same cat. */
export const CAT_COOKIE = "catId";
export const CAT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export async function getCurrentCat(): Promise<repo.Cat | undefined> {
  const id = (await cookies()).get(CAT_COOKIE)?.value;
  return id ? repo.getCat(getDb(), id) : undefined;
}
