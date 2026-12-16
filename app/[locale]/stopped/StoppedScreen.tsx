"use client";

import { useEffect, useReducer } from "react";
import { btnPrimary, btnQuiet } from "@/components/ui";
import { languageHref } from "@/i18n/navigation";
import { ArticleText } from "@/lib/police-contact/ArticleText";
import { PIKETT_TEL, RIGHTS_CONTENT, type PoliceLocale, type StepId } from "@/lib/police-contact/content";
import { screenReducer, stepFromSearch } from "@/lib/police-contact/screen";
import { ROUTES } from "@/lib/routes";
import { OfficerView } from "./OfficerView";

const STEPS: StepId[] = ["id", "questioned", "held"];

/** State lives in this component and nowhere else: nothing is sent or stored. */
export function StoppedScreen({ locale, initialStep }: { locale: PoliceLocale; initialStep: StepId | null }) {
  const c = RIGHTS_CONTENT[locale];
  const [screen, dispatch] = useReducer(screenReducer, { step: initialStep, officer: false });

  // Offline, the kept page was rendered without the query: read it here.
  useEffect(() => {
    const step = stepFromSearch(window.location.search);
    if (step) dispatch({ type: "step", step });
  }, []);

  const step = screen.step ? c.steps[screen.step] : null;

  return (
    <div className="mx-auto grid max-w-xl gap-5 px-4 py-6">
      {step ? (
        <>
          <button type="button" onClick={() => dispatch({ type: "back" })} className={`${btnQuiet} min-h-11 justify-self-start`}>
            ← {c.ui.back}
          </button>
          <h1 className="text-2xl font-semibold">{step.heading}</h1>
          <ol className="grid gap-5 text-[1.375rem] leading-snug">
            {step.lines.map((line) => (
              <li key={line.text} className="border-l-4 border-border-strong pl-4">
                {line.practicalTip ? (
                  <>
                    <span className="kicker block">{c.ui.practicalTip}</span>
                    {line.text}
                  </>
                ) : (
                  <ArticleText text={line.text} />
                )}
              </li>
            ))}
          </ol>
          <a href={PIKETT_TEL} className={`${btnPrimary} min-h-16 justify-center text-center text-lg`}>
            {c.ui.callPikett}
          </a>
          <p className="text-fg-secondary">{c.ui.outsideZurich}</p>
          <button type="button" onClick={() => dispatch({ type: "show" })} className={`${btnQuiet} min-h-16 justify-center text-lg`}>
            {c.ui.showOfficer}
          </button>
        </>
      ) : (
        <>
          <h1 className="headline text-4xl">{c.ui.policeContact}</h1>
          <p className="text-sm text-fg-secondary">{c.scope}</p>
          {STEPS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => dispatch({ type: "step", step: id })}
              className={`${btnQuiet} min-h-20 w-full justify-center text-center text-xl`}
            >
              {c.steps[id].heading}
            </button>
          ))}
        </>
      )}
      <a href={languageHref(ROUTES.rights, locale)} className="text-link inline-flex min-h-11 items-center">
        {c.ui.allRights}
      </a>
      <p className="text-sm text-fg-tertiary">{c.disclaimer}</p>
      {screen.officer && <OfficerView onClose={() => dispatch({ type: "close" })} />}
    </div>
  );
}
