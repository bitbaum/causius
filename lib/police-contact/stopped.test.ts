import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StoppedPage from "../../app/[locale]/stopped/page";
import { OfficerView } from "../../app/[locale]/stopped/OfficerView";
import { isCloseKey, screenReducer, stepFromSearch } from "./screen";

const render = async (locale: string, step?: string) =>
  renderToStaticMarkup(await StoppedPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(step ? { step } : {}) }));

beforeEach(() => vi.stubEnv("CAUSIUS_POLICE_CONTACT", "1"));
afterEach(() => vi.unstubAllEnvs());

describe("/stopped", () => {
  it.each([
    ["en", ["I am being stopped / asked for ID", "I am being questioned", "I am being held"]],
    ["de", ["Ich werde angehalten / nach dem Ausweis gefragt", "Ich werde befragt", "Ich werde festgehalten"]],
  ])("%s opens on three big buttons", async (locale, labels) => {
    const html = await render(locale);
    expect(html.match(/<button/g)).toHaveLength(3);
    for (const label of labels) expect(html).toContain(label);
    expect(html).not.toContain("tel:");
    expect(await render(locale, "nonsense")).toBe(html);
  });

  it("?step=held shows the held lines, the Pikett call and the way to the officer view", async () => {
    const html = await render("en", "held");
    expect(html).toContain("Ask for a lawyer, and to speak freely with them");
    expect(html).toContain('href="tel:+41442010010"');
    expect(html).toContain("Call Pikett Strafverteidigung (canton of Zurich) 044 201 00 10");
    expect(html).toContain("Outside Zurich, ask police how to reach a defence lawyer.");
    expect(html).toContain("Show this to the officer");
    expect(html).toContain("?at=art_219");
    expect(html).toContain('href="/en/rights"');
  });

  it("labels the practical tip and gives it no article link", async () => {
    const html = await render("en", "id");
    expect(html).toContain("Practical tip");
    const tip = html.slice(html.indexOf("Practical tip"), html.indexOf("tel:"));
    expect(tip).toContain("Ask calmly why you are being stopped");
    expect(tip).not.toContain("solon.orangecat.ch");
  });

  it("shows the officer German on an English page, with two blanks and a way out", () => {
    const html = renderToStaticMarkup(createElement(OfficerView, { onClose: () => {} }));
    expect(html).toContain('lang="de"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Ich mache von meinem Recht Gebrauch, die Aussage zu verweigern");
    expect(html.match(/<input/g)).toHaveLength(2);
    expect(html).toContain("Ich verlange eine Verteidigung und mache bis dahin");
    expect(html).toContain("Schliessen");
    expect(html).not.toContain("______");
  });

  it("closes back to the step, by button or Esc", () => {
    const open = screenReducer(screenReducer({ step: null, officer: false }, { type: "step", step: "held" }), { type: "show" });
    expect(open).toEqual({ step: "held", officer: true });
    expect(screenReducer(open, { type: "close" })).toEqual({ step: "held", officer: false });
    expect(screenReducer(open, { type: "back" })).toEqual({ step: null, officer: false });
    expect(isCloseKey("Escape")).toBe(true);
    expect(isCloseKey("Enter")).toBe(false);
  });

  it("reads the step from the address, so a cached page still opens a deep link", () => {
    expect(stepFromSearch("?step=questioned")).toBe("questioned");
    expect(stepFromSearch("?step=other")).toBeNull();
    expect(stepFromSearch("")).toBeNull();
  });
});
