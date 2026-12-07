import { describe, expect, it } from "vitest";
import de from "../messages/de.json";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import it_ from "../messages/it.json";

describe("the upload hint (round 3, item 10)", () => {
  it("says the files are not stored, never that they are kept unencrypted", () => {
    expect(en.Matter.uploadHint).toBe("Up to 20 PDF or text files, 10 MB each. Text kept encrypted; files not stored.");
    expect(de.Matter.uploadHint).toMatch(/die Dateien nicht\.$/);
    expect(fr.Matter.uploadHint).toMatch(/pas les fichiers\.$/);
    expect(it_.Matter.uploadHint).toMatch(/i file no\.$/);
    for (const m of [en, de, fr, it_]) expect(m.Matter.uploadHint).not.toMatch(/\bonly\b|\bnur\b|\bseulement\b|\bsolo\b/i);
  });
});
