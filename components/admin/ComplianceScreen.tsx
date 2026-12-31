import { ASSESSED_ON, COMPLIANCE, stateOf, type ComplianceEntry } from "@/lib/compliance/registry";

const STATUS = { not_yet: "Not yet compliant", unknown: "Unknown", compliant: "Compliant" } as const;
const STATE = { live: "Live", on: "Switched on", off: "Switched off", not_built: "Not built" } as const;

/** The registry as a list: what is in front of people now comes first. */
export function ComplianceScreen() {
  const entries: readonly ComplianceEntry[] = COMPLIANCE;
  const rows = entries.map((entry) => ({ entry, state: stateOf(entry) }));
  const inUse = rows.filter((r) => r.state === "live" || r.state === "on");
  const gaps = inUse.filter((r) => r.entry.status === "not_yet").length;
  const groups = [
    { title: "In use now", rows: inUse },
    { title: "Not in use", rows: rows.filter((r) => !inUse.includes(r)) },
  ];
  return (
    <section className="adk-screen">
      <p className={`adk-verdict ${gaps ? "adk-danger" : ""}`} role="status">
        {gaps} of {inUse.length} features in use are not yet compliant.
      </p>
      <p className="adk-secondary">
        Our own assessment of {ASSESSED_ON}. No licensed lawyer has reviewed it, so nothing is marked compliant. Readers see the gap on every page with a feature that is not yet compliant.
      </p>
      {groups.map((group) => (
        <div key={group.title} className="adk-block">
          <h2 className="adk-kicker">
            {group.title} ({group.rows.length})
          </h2>
          <ul className="adk-rows">
            {group.rows.map(({ entry, state }) => (
              <li key={entry.id} id={entry.id} className="adk-rowstack">
                <p className="adk-strong">{entry.feature}</p>
                <p className={entry.status === "not_yet" ? "adk-danger" : "adk-secondary"}>
                  {STATUS[entry.status]}
                  {entry.status === "unknown" && entry.byDesign ? " (the design has the safeguards; not verified)" : ""}
                  {" · "}
                  {STATE[state]}
                  {entry.flag && (
                    <>
                      {" · "}
                      <span className="adk-mono">{entry.flag}</span>
                    </>
                  )}
                </p>
                <p className="adk-secondary">{entry.gap}</p>
                <details className="adk-details">
                  <summary>What closes it</summary>
                  <p className="adk-secondary">{entry.closes}</p>
                  <p className="adk-muted">{entry.legalBasis ? `Legal basis: ${entry.legalBasis}` : "Legal basis: not assessed"}</p>
                </details>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
