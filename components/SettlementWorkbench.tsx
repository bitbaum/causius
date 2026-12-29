"use client";

import { byokLabel } from "@bitbaum/ai-kit/byok";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { TextBox, VoiceNote } from "@/components/TextBox";
import { btnPrimary, btnQuiet, card, chip, errorText, field, label, link, notice, summaryText } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { JURISDICTION_PRESETS } from "@/lib/clause";
import { applyRedactions, assignTokens, findPersonalData, mapStrings, restore } from "@/lib/redact";
import { API, ROUTES } from "@/lib/routes";
import {
  SAMPLE_SETTLEMENT_INPUT,
  SAMPLE_SETTLEMENT_RESULT,
  type SettlementAnalysis,
  type SettlementBrief,
} from "@/lib/settlement";
import { useOwnModel, useOwnWords } from "@/lib/store";

type Mode = "example" | "room" | "custom";
type ResultTab = "overview" | "offense" | "defense" | "settlement";

interface CreatedRoomLinks {
  id: string;
  partyAUrl: string;
  partyBUrl: string;
}

export function SettlementWorkbench() {
  const t = useTranslations("Settlement");
  const tr = useTranslations("SettlementRoom");
  const locale = toLocale(useLocale());
  const ownModel = useOwnModel();
  const savedWords = useOwnWords();

  const [mode, setMode] = useState<Mode>("example");
  const [tab, setTab] = useState<ResultTab>("settlement");

  // Shared / custom dispute form fields
  const [title, setTitle] = useState("");
  const [jurisdiction, setJurisdiction] = useState<string>(JURISDICTION_PRESETS[0]);
  const [contract, setContract] = useState("");
  const [partyALabel, setPartyALabel] = useState("Party A");
  const [partyAFacts, setPartyAFacts] = useState("");
  const [partyBLabel, setPartyBLabel] = useState("Party B");
  const [partyBFacts, setPartyBFacts] = useState("");
  const [anonymise, setAnonymise] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customResult, setCustomResult] = useState<SettlementAnalysis | null>(null);
  const [createdRoom, setCreatedRoom] = useState<CreatedRoomLinks | null>(null);
  const [copiedLink, setCopiedLink] = useState<"a" | "b" | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const combinedInput = useMemo(
    () => [title, contract, partyALabel, partyAFacts, partyBLabel, partyBFacts].join("\n"),
    [title, contract, partyALabel, partyAFacts, partyBLabel, partyBFacts],
  );

  const redactions = useMemo(() => {
    if (!anonymise) return [];
    const found = findPersonalData(combinedInput, savedWords);
    return assignTokens(found);
  }, [anonymise, combinedInput, savedWords]);

  const activeResult = mode === "example" ? SAMPLE_SETTLEMENT_RESULT : mode === "custom" ? customResult : null;

  async function createPrivateRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2 || partyAFacts.trim().length < 10) {
      setError(tr("create.empty"));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(API.settlementRooms, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          jurisdiction,
          contract,
          partyALabel: partyALabel || "Party A",
          partyBLabel: partyBLabel || "Party B",
          partyAFacts,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        partyAToken?: string;
        partyBInvite?: string;
        error?: string;
      };
      if (!res.ok || !data.id || !data.partyAToken || !data.partyBInvite) {
        setError(data.error === "not_configured" ? tr("errors.notConfigured") : tr("create.failed"));
        return;
      }
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const base = `${origin}/${locale}${ROUTES.settlementRoom(data.id)}`;
      setCreatedRoom({
        id: data.id,
        partyAUrl: `${base}#token=${encodeURIComponent(data.partyAToken)}`,
        partyBUrl: `${base}#invite=${encodeURIComponent(data.partyBInvite)}`,
      });
    } catch {
      setError(t("errors.offline"));
    } finally {
      setBusy(false);
    }
  }

  async function copyRoomUrl(which: "a" | "b", url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(which);
      setTimeout(() => setCopiedLink(null), 2500);
    } catch {
      setCopiedLink(null);
    }
  }

  function loadExampleIntoEditor() {
    setTitle(SAMPLE_SETTLEMENT_INPUT.title);
    setJurisdiction(SAMPLE_SETTLEMENT_INPUT.jurisdiction);
    setContract(SAMPLE_SETTLEMENT_INPUT.contract);
    setPartyALabel(SAMPLE_SETTLEMENT_INPUT.partyALabel);
    setPartyAFacts(SAMPLE_SETTLEMENT_INPUT.partyAFacts);
    setPartyBLabel(SAMPLE_SETTLEMENT_INPUT.partyBLabel);
    setPartyBFacts(SAMPLE_SETTLEMENT_INPUT.partyBFacts);
    setMode("custom");
    setError(null);
  }

  async function runSettlement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (partyAFacts.trim().length < 10 || partyBFacts.trim().length < 10) {
      setError(t("errors.empty"));
      return;
    }

    setBusy(true);
    try {
      const payload = {
        title: applyRedactions(title, redactions),
        jurisdiction,
        contract: applyRedactions(contract, redactions),
        partyALabel: applyRedactions(partyALabel || "Party A", redactions),
        partyAFacts: applyRedactions(partyAFacts, redactions),
        partyBLabel: applyRedactions(partyBLabel || "Party B", redactions),
        partyBFacts: applyRedactions(partyBFacts, redactions),
        locale,
        byok: ownModel ?? undefined,
      };
      const res = await fetch(API.settlement, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        settlement?: SettlementAnalysis;
        error?: string;
      };
      if (!res.ok || !data.settlement) {
        const code = data.error ?? "unknown";
        setError(t(`errors.${["empty", "not_configured", "busy", "rate_limited", "bad_own_model", "unreadable_analysis"].includes(code) ? code : "unknown"}`));
        return;
      }
      const restored = redactions.length
        ? mapStrings(data.settlement, (s) => restore(s, redactions))
        : data.settlement;
      setCustomResult(restored);
      setTab("settlement");
    } catch {
      setError(t("errors.offline"));
    } finally {
      setBusy(false);
    }
  }

  async function copyDraft(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setCopiedDraft(false);
    }
  }

  function downloadDraft(text: string, id: string) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `causius-settlement-draft-${id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPdfError(null);
    setExtractingPdf(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(API.extractPdf, { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        setPdfError(t("form.pdfFailed"));
        return;
      }
      setContract((prev) => (prev.trim() ? `${prev.trim()}\n\n${data.text}` : data.text!));
    } catch {
      setPdfError(t("errors.offline"));
    } finally {
      setExtractingPdf(false);
    }
  }

  function downloadJson(result: SettlementAnalysis) {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `causius-settlement-${result.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("modeLabel")}>
          <button
            type="button"
            aria-pressed={mode === "example"}
            onClick={() => setMode("example")}
            className={chip}
          >
            {t("modes.example")}
          </button>
          <button
            type="button"
            aria-pressed={mode === "room"}
            onClick={() => setMode("room")}
            className={chip}
          >
            {tr("modes.room")}
          </button>
          <button
            type="button"
            aria-pressed={mode === "custom"}
            onClick={() => setMode("custom")}
            className={chip}
          >
            {t("modes.custom")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {mode === "example" && (
            <button type="button" onClick={loadExampleIntoEditor} className={btnQuiet}>
              {t("actions.editExample")}
            </button>
          )}
          <Link href={ROUTES.clause} className={btnQuiet}>
            {t("actions.getClause")}
          </Link>
        </div>
      </div>

      {mode === "room" && (
        <div className="grid gap-6">
          <p className={notice}>{tr("create.explainer")}</p>

          {createdRoom ? (
            <div className={`${card} bg-surface-public grid gap-6`}>
              <div>
                <span className="kicker">{tr("create.createdKicker")}</span>
                <h2 className="headline mt-2 text-2xl">{tr("create.createdTitle")}</h2>
                <p className="mt-2 text-sm text-fg-secondary">{tr("create.createdHint")}</p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className={`${card} grid gap-3`}>
                  <span className="kicker">{tr("create.partyALinkLabel")}</span>
                  <p className="text-xs text-fg-secondary">{tr("create.partyALinkHint")}</p>
                  <code className="break-all rounded-control border border-border bg-surface-public p-2 text-xs text-fg-primary">
                    {createdRoom.partyAUrl}
                  </code>
                  <div className="flex flex-wrap gap-2">
                    <a href={createdRoom.partyAUrl} className={btnPrimary}>
                      {tr("create.openMyRoom")}
                    </a>
                    <button
                      type="button"
                      onClick={() => void copyRoomUrl("a", createdRoom.partyAUrl)}
                      className={btnQuiet}
                    >
                      {copiedLink === "a" ? tr("create.copied") : tr("create.copyLink")}
                    </button>
                  </div>
                </div>

                <div className={`${card} border-accent grid gap-3`}>
                  <span className="kicker">{tr("create.partyBLinkLabel")}</span>
                  <p className="text-xs text-fg-secondary">{tr("create.partyBLinkHint")}</p>
                  <code className="break-all rounded-control border border-border bg-surface-public p-2 text-xs text-fg-primary">
                    {createdRoom.partyBUrl}
                  </code>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyRoomUrl("b", createdRoom.partyBUrl)}
                      className={btnPrimary}
                    >
                      {copiedLink === "b" ? tr("create.copied") : tr("create.copyInvite")}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <button type="button" onClick={() => setCreatedRoom(null)} className={btnQuiet}>
                  {tr("create.startAnother")}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={createPrivateRoom} className={`${card} grid gap-6`}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="r-title" className={label}>
                    {tr("create.titleLabel")}
                  </label>
                  <input
                    id="r-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("form.titlePlaceholder")}
                    className={`${field} mt-2 w-full`}
                  />
                </div>
                <div>
                  <label htmlFor="r-jurisdiction" className={label}>
                    {t("form.jurisdiction")}
                  </label>
                  <input
                    id="r-jurisdiction"
                    type="text"
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value)}
                    placeholder={t("form.jurisdictionPlaceholder")}
                    className={`${field} mt-2 w-full`}
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {JURISDICTION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={jurisdiction === preset}
                        onClick={() => setJurisdiction(preset)}
                        className="rounded-control border border-border px-2.5 py-1 text-xs text-fg-secondary transition-colors hover:border-fg-muted hover:text-fg-primary aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-fg-primary"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="r-party-a" className={label}>
                    {t("form.partyALabel")}
                  </label>
                  <input
                    id="r-party-a"
                    type="text"
                    value={partyALabel}
                    onChange={(e) => setPartyALabel(e.target.value)}
                    className={`${field} mt-2 w-full`}
                  />
                </div>
                <div>
                  <label htmlFor="r-party-b" className={label}>
                    {t("form.partyBLabel")}
                  </label>
                  <input
                    id="r-party-b"
                    type="text"
                    value={partyBLabel}
                    onChange={(e) => setPartyBLabel(e.target.value)}
                    className={`${field} mt-2 w-full`}
                  />
                </div>
              </div>

              <div className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-fg-secondary">{t("form.pdfHint")}</span>
                  <label className={`${btnQuiet} cursor-pointer`}>
                    {extractingPdf ? t("form.pdfReading") : t("form.pdfUpload")}
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={(e) => void handlePdfUpload(e)}
                      disabled={extractingPdf}
                      className="sr-only"
                    />
                  </label>
                </div>
                {pdfError && <p className={errorText}>{pdfError}</p>}
                <TextBox
                  id="r-contract"
                  label={t("form.contract")}
                  value={contract}
                  onChange={(e) => setContract(e.target.value)}
                  placeholder={t("form.contractPlaceholder")}
                  rows={5}
                  voiceNote={false}
                />
              </div>

              <TextBox
                id="r-party-a-facts"
                label={tr("create.yourPrivateFacts")}
                value={partyAFacts}
                onChange={(e) => setPartyAFacts(e.target.value)}
                placeholder={t("form.partyAFactsPlaceholder")}
                rows={6}
                voiceNote={false}
              />

              <VoiceNote />

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle pt-4">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  {busy ? tr("create.creating") : tr("create.submit")}
                </button>
              </div>

              {error && (
                <p role="alert" className={errorText}>
                  {error}
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {mode === "custom" && (
        <form onSubmit={runSettlement} className={`${card} grid gap-6`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-title" className={label}>
                {t("form.title")}
              </label>
              <input
                id="s-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("form.titlePlaceholder")}
                className={`${field} mt-2 w-full`}
              />
            </div>
            <div>
              <label htmlFor="s-jurisdiction" className={label}>
                {t("form.jurisdiction")}
              </label>
              <input
                id="s-jurisdiction"
                type="text"
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value)}
                placeholder={t("form.jurisdictionPlaceholder")}
                className={`${field} mt-2 w-full`}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {JURISDICTION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={jurisdiction === preset}
                    onClick={() => setJurisdiction(preset)}
                    className="rounded-control border border-border px-2.5 py-1 text-xs text-fg-secondary transition-colors hover:border-fg-muted hover:text-fg-primary aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-fg-primary"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-fg-secondary">{t("form.pdfHint")}</span>
              <label className={`${btnQuiet} cursor-pointer`}>
                {extractingPdf ? t("form.pdfReading") : t("form.pdfUpload")}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => void handlePdfUpload(e)}
                  disabled={extractingPdf}
                  className="sr-only"
                />
              </label>
            </div>
            {pdfError && <p className={errorText}>{pdfError}</p>}
            <TextBox
              id="s-contract"
              label={t("form.contract")}
              value={contract}
              onChange={(e) => setContract(e.target.value)}
              placeholder={t("form.contractPlaceholder")}
              rows={5}
              voiceNote={false}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="grid gap-3">
              <div>
                <label htmlFor="s-party-a-label" className={label}>
                  {t("form.partyALabel")}
                </label>
                <input
                  id="s-party-a-label"
                  type="text"
                  value={partyALabel}
                  onChange={(e) => setPartyALabel(e.target.value)}
                  className={`${field} mt-2 w-full`}
                />
              </div>
              <TextBox
                id="s-party-a-facts"
                label={t("form.partyAFacts")}
                value={partyAFacts}
                onChange={(e) => setPartyAFacts(e.target.value)}
                placeholder={t("form.partyAFactsPlaceholder")}
                rows={6}
                voiceNote={false}
              />
            </div>

            <div className="grid gap-3">
              <div>
                <label htmlFor="s-party-b-label" className={label}>
                  {t("form.partyBLabel")}
                </label>
                <input
                  id="s-party-b-label"
                  type="text"
                  value={partyBLabel}
                  onChange={(e) => setPartyBLabel(e.target.value)}
                  className={`${field} mt-2 w-full`}
                />
              </div>
              <TextBox
                id="s-party-b-facts"
                label={t("form.partyBFacts")}
                value={partyBFacts}
                onChange={(e) => setPartyBFacts(e.target.value)}
                placeholder={t("form.partyBFactsPlaceholder")}
                rows={6}
                voiceNote={false}
              />
            </div>
          </div>

          <VoiceNote />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-fg-secondary">
              <input
                type="checkbox"
                checked={anonymise}
                onChange={(e) => setAnonymise(e.target.checked)}
              />
              <span>
                {t("form.anonymise")}
                {anonymise && redactions.length > 0
                  ? ` (${t("form.hiddenCount", { count: redactions.length })})`
                  : ""}
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-fg-tertiary">
                {ownModel ? byokLabel(ownModel) : t("form.sharedModel")}
              </span>
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? t("form.running") : t("form.submit")}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="grid gap-2">
              <p className={errorText}>{error}</p>
              <p className="text-xs text-fg-secondary">
                <Link href={ROUTES.ownModel} className={link}>
                  {t("errors.useOwnModel")}
                </Link>
              </p>
            </div>
          )}
        </form>
      )}

      {activeResult && (
        <section className="grid gap-8">
          <div className={`${card} bg-surface-public`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="kicker">
                {mode === "example" ? t("result.exampleBadge") : t("result.liveBadge")} · {activeResult.jurisdiction}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadJson(activeResult)}
                  className={btnQuiet}
                >
                  {t("actions.exportJson")}
                </button>
              </div>
            </div>
            <h2 className="headline mt-3 text-2xl sm:text-3xl">{activeResult.title}</h2>
            <p className={summaryText}>{activeResult.summary}</p>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("tabs.label")}>
            {(["settlement", "offense", "defense", "overview"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`${chip} aria-selected:border-accent aria-selected:bg-accent/10`}
              >
                {t(`tabs.${k}`)}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className={card}>
                <h3 className="kicker">{t("sections.undisputed")}</h3>
                <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-fg-secondary">
                  {activeResult.undisputedFacts.map((fact, idx) => (
                    <li key={idx} className="border-l-2 border-border pl-3">
                      {fact}
                    </li>
                  ))}
                </ul>
              </div>

              <div className={card}>
                <h3 className="kicker">{t("sections.contested")}</h3>
                <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-fg-secondary">
                  {activeResult.contestedIssues.map((issue, idx) => (
                    <li key={idx} className="border-l-2 border-accent pl-3">
                      {issue}
                    </li>
                  ))}
                </ul>
              </div>

              {mode === "example" && (
                <div className={`${card} lg:col-span-2`}>
                  <h3 className="kicker">{t("sections.sourceContract")}</h3>
                  <pre className="mt-4 whitespace-pre-wrap font-mono text-xs leading-relaxed text-fg-secondary">
                    {SAMPLE_SETTLEMENT_INPUT.contract}
                  </pre>
                </div>
              )}
            </div>
          )}

          {tab === "offense" && (
            <BriefPanel brief={activeResult.offense} roleLabel={t("brief.offenseRole")} t={t} />
          )}

          {tab === "defense" && (
            <BriefPanel brief={activeResult.defense} roleLabel={t("brief.defenseRole")} t={t} />
          )}

          {tab === "settlement" && (
            <div className="grid gap-8">
              <div className="grid gap-5 lg:grid-cols-3">
                {activeResult.options.map((opt) => (
                  <article
                    key={opt.id}
                    className={`${card} flex flex-col justify-between gap-4 ${
                      opt.recommended ? "border-accent bg-surface-public" : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="kicker">
                          {opt.recommended ? t("sections.recommended") : t("sections.alternative")}
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-semibold text-fg-primary">{opt.label}</h3>
                      <p className="mt-2 text-sm text-fg-secondary">{opt.summary}</p>
                      <ul className="mt-4 grid gap-2 border-t border-border-subtle pt-4 text-sm text-fg-primary">
                        {opt.terms.map((term, i) => (
                          <li key={i}>• {term}</li>
                        ))}
                      </ul>
                    </div>
                    <p className="border-t border-border-subtle pt-3 text-xs leading-relaxed text-fg-secondary">
                      {opt.rationale}
                    </p>
                  </article>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className={card}>
                  <h3 className="kicker">{t("sections.litigationRisk")}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-fg-secondary">
                    {activeResult.litigationReality.costAndTimeRisk}
                  </p>
                </div>
                <div className={card}>
                  <h3 className="kicker">{t("sections.uncertainty")}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-fg-secondary">
                    {activeResult.litigationReality.uncertaintyNote}
                  </p>
                </div>
              </div>

              <div className={`${card} bg-surface-public`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
                  <span className="kicker">{t("sections.draftTitle")}</span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => downloadDraft(activeResult.agreementDraft, activeResult.id)}
                      className={btnQuiet}
                    >
                      {t("actions.downloadDraft")}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyDraft(activeResult.agreementDraft)}
                      className={btnPrimary}
                    >
                      {copiedDraft ? t("actions.copiedDraft") : t("actions.copyDraft")}
                    </button>
                  </div>
                </div>
                <pre className="mt-5 whitespace-pre-wrap font-sans text-sm leading-relaxed text-fg-primary">
                  {activeResult.agreementDraft}
                </pre>
              </div>

              {activeResult.solonSources && activeResult.solonSources.length > 0 && (
                <div className={card}>
                  <h3 className="kicker">{t("sections.solonSources")}</h3>
                  <ul className="mt-4 grid gap-3 text-sm text-fg-secondary">
                    {activeResult.solonSources.map((src, idx) => (
                      <li key={idx} className="flex flex-wrap items-baseline justify-between gap-2 border-l-2 border-border pl-3">
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={link}
                        >
                          [{src.authority}] {src.title} — {src.heading} ↗
                        </a>
                        {src.sha256 && (
                          <span className="font-mono text-[0.7rem] text-fg-tertiary">
                            sha256:{src.sha256.slice(0, 12)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={notice}>
                <p>{activeResult.escalationNote}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link href={ROUTES.clause} className={btnPrimary}>
                    {t("actions.addClause")}
                  </Link>
                  <Link href={ROUTES.helpers} className={btnQuiet}>
                    {t("actions.findHelper")}
                  </Link>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function BriefPanel({
  brief,
  roleLabel,
  t,
}: {
  brief: SettlementBrief;
  roleLabel: string;
  t: ReturnType<typeof useTranslations<"Settlement">>;
}) {
  return (
    <div className="grid gap-6">
      <div className={`${card} bg-surface-public`}>
        <div className="kicker">
          {roleLabel} · {brief.party}
        </div>
        <h3 className="mt-2 text-xl font-semibold text-fg-primary">{brief.headline}</h3>
        <p className="mt-3 text-sm text-fg-secondary">
          <strong className="text-fg-primary">{t("brief.requested")}:</strong> {brief.requestedRemedy}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className={card}>
          <h4 className="kicker">{t("brief.arguments")}</h4>
          <ol className="mt-4 grid gap-5">
            {brief.strongestArguments.map((arg, idx) => (
              <li key={idx} className="border-l-2 border-border pl-4">
                <p className="font-medium text-fg-primary">{arg.claim}</p>
                <p className="mt-1 text-sm text-fg-secondary">{arg.basis}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className={card}>
          <h4 className="kicker">{t("brief.vulnerabilities")}</h4>
          <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-fg-secondary">
            {brief.vulnerabilities.map((v, idx) => (
              <li key={idx} className="border-l-2 border-accent pl-3">
                {v}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
