import { describe, expect, it } from "vitest";
import { toneProblems, toneRewrite } from "./tone";

const flagged = (t: string, own: string[] = []) => toneProblems(t, { own }).length > 0;

describe("tone", () => {
  it("catches the Revolut-style warning", () => {
    expect(flagged("If we do not hear back, this will be escalated to the Bank of Lithuania as a possible sanctions breach.")).toBe(true);
    expect(flagged("Your refusal is a breach of the account terms and we will report you to the authorities.")).toBe(true);
    expect(flagged("We will take legal action unless you pay by Friday.")).toBe(true);
  });

  it("passes a neutral next step", () => {
    expect(flagged("If we do not hear back by 18 December, the next step would be a complaint to the regulator.")).toBe(false);
    expect(flagged("I ask you to explain the charge and to reply by 18 December. If I do not hear back I will contact the ombudsman.")).toBe(false);
    expect(flagged("Please send me the statements for October and November.")).toBe(false);
  });

  it("catches German, French and Italian", () => {
    expect(flagged("Andernfalls werden wir rechtliche Schritte einleiten.")).toBe(true);
    expect(flagged("Dies wird an die Aufsichtsbehörde eskaliert und stellt einen Verstoss gegen die Sanktionen dar.")).toBe(true);
    expect(flagged("À défaut de réponse, nous engagerons une action en justice pour fraude.")).toBe(true);
    expect(flagged("Ceci constitue une violation de nos conditions et sera escaladé.")).toBe(true);
    expect(flagged("In caso contrario avvieremo azioni legali per frode.")).toBe(true);
    expect(flagged("Questa è una violazione di legge: la pratica sarà escalata.")).toBe(true);
    expect(flagged("Falls wir keine Antwort erhalten, wäre der nächste Schritt eine Beschwerde bei der Ombudsstelle.")).toBe(false);
    expect(flagged("Si nous n'avons pas de réponse, la prochaine étape serait une plainte auprès de l'autorité.")).toBe(false);
    expect(flagged("Se non riceviamo risposta, il passo successivo sarebbe un reclamo all'autorità.")).toBe(false);
  });

  it("leaves a word the person's own documents use to them", () => {
    expect(flagged("The notice mentions sanctions and asks me to confirm.")).toBe(true);
    expect(flagged("The notice mentions sanctions and asks me to confirm.", ["Letter: your account is subject to sanctions screening."])).toBe(false);
  });

  it("writes one instruction that names the words and the way out", () => {
    const text = toneRewrite(toneProblems("This will be escalated and is fraud."));
    expect(text).toMatch(/^not stored: the text contains .*"will be escalated"/);
    expect(text).toContain("neutral next step");
  });
});
