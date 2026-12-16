import { describe, expect, it } from "vitest";
import de from "../messages/de.json";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import it_ from "../messages/it.json";

/**
 * Public text stays calm: it says what Causius offers, not whom it is against
 * (round 4, item 16). Every string in every language is scanned.
 */
const COMBATIVE =
  /gatekeep|Zunft|barri[eè]re(s)? artificiel|barriere artificiali|zéro barrière|zero barrier|blowing up|blow up|smash|cartel|Kartell|cartello/i;

function strings(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
}

describe("diplomatic public copy", () => {
  it.each(Object.entries({ en, de, fr, it: it_ }))("%s has no combative phrase", (_locale, messages) => {
    expect(strings(messages).filter(([, text]) => COMBATIVE.test(text))).toEqual([]);
  });
});
