import type { StepId } from "./content";

export interface Screen {
  step: StepId | null;
  officer: boolean;
}

export type ScreenAction = { type: "step"; step: StepId } | { type: "back" } | { type: "show" } | { type: "close" };

export function screenReducer(screen: Screen, action: ScreenAction): Screen {
  switch (action.type) {
    case "step":
      return { step: action.step, officer: false };
    case "back":
      return { step: null, officer: false };
    case "show":
      return { ...screen, officer: true };
    case "close":
      return { ...screen, officer: false };
  }
}

export const asStep = (value: unknown): StepId | null =>
  value === "id" || value === "questioned" || value === "held" ? value : null;

export const stepFromSearch = (search: string): StepId | null => asStep(new URLSearchParams(search).get("step"));

export const isCloseKey = (key: string): boolean => key === "Escape";
