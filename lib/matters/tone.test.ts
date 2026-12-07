import { describe, expect, it } from "vitest";
import { toneProblems, toneRewrite } from "./tone";

const flagged = (t: string, own: string[] = [], to?: "company" | "authority" | "person") => toneProblems(t, { own, to }).length > 0;
// A letter to an authority is one that names it (item 1a, round 3): hints apply to every other letter.
const toAuthority = (t: string) => flagged(`To the cantonal office\n\n${t}`, [], "authority");

describe("tone", () => {
  it("catches the Revolut-style warning", () => {
    expect(flagged("If we do not hear back, this will be escalated to the Bank of Lithuania as a possible sanctions breach.")).toBe(true);
    expect(flagged("Your refusal is a breach of the account terms and we will report you to the authorities.")).toBe(true);
    expect(flagged("We will take legal action unless you pay by Friday.")).toBe(true);
  });

  it("passes a neutral next step", () => {
    expect(toAuthority("If we do not hear back by 18 December, the next step would be a complaint to the regulator.")).toBe(false);
    expect(toAuthority("I ask you to explain the charge and to reply by 18 December. If I do not hear back I will contact the ombudsman.")).toBe(false);
    expect(flagged("Please send me the statements for October and November.")).toBe(false);
  });

  it("catches German, French and Italian", () => {
    expect(flagged("Andernfalls werden wir rechtliche Schritte einleiten.")).toBe(true);
    expect(flagged("Dies wird an die Aufsichtsbehörde eskaliert und stellt einen Verstoss gegen die Sanktionen dar.")).toBe(true);
    expect(flagged("À défaut de réponse, nous engagerons une action en justice pour fraude.")).toBe(true);
    expect(flagged("Ceci constitue une violation de nos conditions et sera escaladé.")).toBe(true);
    expect(flagged("In caso contrario avvieremo azioni legali per frode.")).toBe(true);
    expect(flagged("Questa è una violazione di legge: la pratica sarà escalata.")).toBe(true);
    expect(toAuthority("Falls wir keine Antwort erhalten, wäre der nächste Schritt eine Beschwerde bei der Ombudsstelle.")).toBe(false);
    expect(toAuthority("Si nous n'avons pas de réponse, la prochaine étape serait une plainte auprès de l'autorité.")).toBe(false);
    expect(toAuthority("Se non riceviamo risposta, il passo successivo sarebbe un reclamo all'autorità.")).toBe(false);
  });

  it("leaves a word the person's own documents use to them", () => {
    expect(flagged("The notice mentions sanctions and asks me to confirm.")).toBe(true);
    expect(flagged("The notice mentions sanctions and asks me to confirm.", ["Letter: your account is subject to sanctions screening."])).toBe(false);
  });

  it("writes one instruction that names the words and the way out", () => {
    const text = toneRewrite(toneProblems("This will be escalated and is fraud."));
    expect(text).toMatch(/^not stored: the text contains .*"will be escalated"/);
    expect(text).toContain("as a separate next step, not in the letter");
    expect(text).toContain("thanks and an offer of a call");
  });
});

describe("hints in a letter to a company", () => {
  const HINTS = [
    "I will consider whether further action - such as contacting the card issuer's billing dispute team or relevant consumer-protection avenues - is warranted.",
    "I reserve my rights in this matter.",
    "Otherwise I will take this further.",
    "If I do not hear back by 18 December I will contact the ombudsman.",
    "I may start a chargeback with my bank.",
    "I will ask a lawyer to look at it.",
    // de
    "Ich behalte mir weitere Schritte vor.",
    "Andernfalls wende ich mich an die Ombudsstelle.",
    "Ich werde mich an den Konsumentenschutz wenden.",
    "Eine Rückbuchung bleibt mir vorbehalten.",
    // fr
    "Je me réserve le droit d'entreprendre d'autres démarches.",
    "Je saisirai le médiateur si je n'ai pas de réponse.",
    "Je m'adresserai à l'organisation de protection des consommateurs.",
    "Une rétrofacturation reste possible.",
    // it
    "Mi riservo di intraprendere ulteriori azioni.",
    "Mi rivolgerò al mediatore.",
    "Contatterò l'organizzazione per la tutela dei consumatori.",
    "Chiederò lo storno dell'addebito.",
  ];

  it.each(HINTS)("rejects for a company: %s", (sentence) => {
    expect(toneProblems(sentence, { to: "company" }).some((p) => p.kind === "hint")).toBe(true);
    // company is the default when unsure
    expect(toneProblems(sentence).some((p) => p.kind === "hint")).toBe(true);
  });

  it.each(HINTS)("accepts for a named authority, refuses for a person: %s", (sentence) => {
    expect(toneProblems(`An das Bezirksgericht Zürich\n\n${sentence}`, { to: "authority" })).toEqual([]);
    expect(toneProblems(sentence, { to: "authority" }).some((p) => p.kind === "hint")).toBe(true);
    expect(toneProblems(sentence, { to: "person" }).some((p) => p.kind === "hint")).toBe(true);
  });

  it("accepts a clean closing", () => {
    expect(flagged("Please explain the charge of October and reply by 18 December. Thank you for your help; I am happy to talk by phone.", [], "company")).toBe(false);
    expect(flagged("Vielen Dank für Ihre Hilfe. Gerne bespreche ich es telefonisch.", [], "company")).toBe(false);
    expect(flagged("Merci de votre aide; je reste disponible pour un appel.", [], "company")).toBe(false);
    expect(flagged("Grazie per l'aiuto; sono disponibile per una telefonata.", [], "company")).toBe(false);
  });

  it("does not excuse a hint with the person's own words, but still excuses an accusation word", () => {
    expect(toneProblems("I reserve my rights.", { own: ["I reserve my rights, I wrote to them."], to: "company" }).some((p) => p.kind === "hint")).toBe(true);
    expect(toneProblems("The notice mentions sanctions.", { own: ["sanctions screening"], to: "company" })).toEqual([]);
  });

  it("still catches a threat for every recipient", () => {
    expect(toneProblems("We will take legal action unless you pay by Friday.", { to: "authority" }).length).toBeGreaterThan(0);
    expect(toneProblems("We will take legal action unless you pay by Friday.", { to: "person" }).length).toBeGreaterThan(0);
  });
});

describe("amount roles", () => {
  const refused = (text: string, own: string[] = []) => toneProblems(text, { own, to: "authority" }).some((p) => p.kind === "amount");

  it("refuses a requested refund called outstanding, owed or due, in every language", () => {
    expect(refused("The outstanding amount totals USD 640.17.")).toBe(true);
    expect(refused("You still owe CHF 800.- for the subscription.")).toBe(false);
    expect(refused("The balance of 640.17 USD is due.")).toBe(true);
    expect(refused("Der ausstehende Betrag beträgt CHF 640.17.")).toBe(true);
    expect(refused("Der Restbetrag von 640,17 EUR ist geschuldet.")).toBe(true);
    expect(refused("Le montant restant dû s'élève à 640,17 EUR.")).toBe(true);
    expect(refused("Le solde de CHF 640.17 reste ouvert.")).toBe(true);
    expect(refused("L'importo dovuto è di 640,17 EUR.")).toBe(true);
    expect(refused("Il saldo di EUR 640,17 resta aperto.")).toBe(true);
  });

  it("accepts a labelled role", () => {
    expect(refused("I ask for a refund of USD 640.17, which I paid on the card.")).toBe(false);
    expect(refused("Refund requested: USD 640.17. Please reply by 18 December, due to the holidays.")).toBe(false);
    expect(refused("Chiedo il rimborso di EUR 640,17 pagati con la carta.")).toBe(false);
  });

  it("accepts the word when the person's own texts use it near an amount", () => {
    expect(refused("The outstanding amount totals USD 640.17.", ["The invoice shows an outstanding balance of USD 99.00."])).toBe(false);
    expect(refused("The outstanding amount totals USD 640.17.", ["The invoice shows a balance of USD 99.00, outstanding"])).toBe(false);
    expect(refused("The outstanding amount totals USD 640.17.", ["I paid 640.17 dollars"])).toBe(true);
  });

  it("applies to a letter to a company as well, and says which roles exist", () => {
    const problems = toneProblems("The outstanding amount totals USD 640.17.", { to: "company" });
    expect(problems.map((p) => p.kind)).toEqual(["amount"]);
    const text = toneRewrite(problems);
    expect(text).toContain("requested");
    expect(text).toContain("paid");
    expect(text).toContain("owed");
  });
});
