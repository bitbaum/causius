import { AiMoney, Money, SpendSafety, type FormAction, type LinkLike } from "@bitbaum/adminkit/react";
import { typedPolicy } from "@bitbaum/adminkit/spend";
import { Link } from "@/i18n/navigation";
import { PATH_WORDS, safety } from "@/lib/admin/spend-paths";
import { getDb } from "@/lib/db";
import { ROUTES } from "@/lib/routes";
import { brand } from "@/lib/site";
import { moneyReport } from "@/lib/spend/ledger";
import { MAX_AI_SHARE, moneyPolicy, POLICY_RULES } from "@/lib/spend/policy";

/** "CHF 12.40"; a cost under a centime is not shown as nothing. */
export function francs(micro: number): string {
  const small = micro !== 0 && Math.abs(micro) < 10_000;
  return `CHF ${(micro / 1_000_000).toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: small ? 6 : 2 })}`;
}

const report = () => moneyReport(getDb()).catch(() => null);

export async function MoneyScreen() {
  const money = await report();
  return (
    <>
      <Money
        product={brand.name}
        base={ROUTES.manage}
        Link={Link as LinkLike}
        figures={
          money && [
            { label: "Paying customers now", value: money.payingNow },
            { label: "Earned in 30 days, after fees and VAT", value: francs(money.netMicro) },
            { label: "AI cost in 30 days", value: francs(money.paidAiMicro + money.lossAiMicro) },
            { label: "Left", value: francs(money.netMicro - money.paidAiMicro - money.lossAiMicro) },
          ]
        }
        ways={[{ name: "Subscription", on: false, missing: "Not on sale yet: no price is decided and no payment provider is connected." }]}
        links={[{ title: "AI spend", body: "What models may cost, and every way this site can run up a bill.", href: "spend" }]}
      />
      <section className="adk-screen adk-block">
        <h2 className="adk-kicker">Per customer, last 30 days</h2>
        {!money ? (
          <p className="adk-secondary">The numbers could not be read just now.</p>
        ) : money.customers.length === 0 ? (
          <p className="adk-secondary">Nobody has paid yet, and no model call has cost anything.</p>
        ) : (
          <ul className="adk-rows">
            {money.customers.map((c) => (
              <li key={c.sub} className="adk-rowstack">
                <p className="adk-mono adk-user">{c.sub}</p>
                <p className="adk-secondary">
                  Earned {francs(c.netMicro)} · AI {francs(c.aiMicro)} of at most {francs(c.capMicro)}
                </p>
                <p className={c.marginMicro < 0 ? "adk-danger" : "adk-strong"}>Margin {francs(c.marginMicro)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export async function SpendScreen({ search, save }: { search: Record<string, string | string[] | undefined>; save: FormAction }) {
  const [policy, money] = await Promise.all([moneyPolicy(getDb()), report()]);
  return (
    <>
      <AiMoney
        product={brand.name}
        policy={policy}
        money={francs}
        currency="CHF"
        floorPercent={POLICY_RULES.floorPercent}
        month={money && { paidInMicro: money.netMicro, paidAiMicro: money.paidAiMicro, lossAiMicro: money.lossAiMicro }}
        save={save}
        {...typedPolicy(search)}
        saved={search.saved === "1"}
        labels={{ aiMoney: { left: "{amount} is left, after fees and VAT." } }}
      />
      <p className="adk-screen adk-secondary adk-note">
        A customer&rsquo;s models may cost at most {MAX_AI_SHARE}% of what they paid after fees and VAT. You can lower that here, not raise it.
      </p>
      <div className="adk-block">
        <SpendSafety product={brand.name} safety={safety()} paths={PATH_WORDS} />
      </div>
    </>
  );
}
