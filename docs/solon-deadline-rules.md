# What Causius needs from Solon: deadline rules

Causius labels every deadline with exactly one source: **From your letter**,
**Set by you**, or **From the law**. The first two work today. The third is
built and switched off, because Solon has no way to say what a deadline rule
is, and Causius does not guess one from a model's memory of the law: a wrong
"From the law" on a date is worse than no label.

## What Solon serves today

`/api/v1/law/*` serves **provisions**: the publisher's text, `sourceUrl`,
`contentSha256` and in-force dates (read by `lib/law/solon.ts`). A provision
says what the law is. It does not say "a reply to this decision is due within
30 days of notification". That is a rule about time, and nothing returns it.

## What Causius needs

A read endpoint, for example `GET /api/v1/law/deadline-rules?jurisdiction=…&matter=…&day=YYYY-MM-DD`,
returning zero or more rules, each with:

| Field | Meaning |
| --- | --- |
| `ruleId` | A stable identifier, so a rule can be cited and re-checked. |
| `period` | `{ amount, unit }` with `unit` one of `day`, `week`, `month`, `year`. |
| `trigger` | What starts the count: `notification`, `receipt`, `decision`, `publication` or `other`. |
| `sourceUrl` | The publisher's page for the provision the rule is read from. **Required**: a rule without a link is not returned. |
| `contentSha256` | sha256 of the bytes the rule was read from, so the text can be checked against its publisher. |
| `inForceFrom`, `inForceTo` | When the rule applies, so a deadline is read under the law in force on the day of the decision, not today's. |
| `provision` | The provision (`articleId`) it hangs on, linking back to the text Solon already serves. |

Things the rule must be able to say that a bare number cannot: whether the last
day falls back to the next working day, any suspension (court holidays), and
whether the period is a limit for the person to act or for the authority.
These can follow; the first release can return only rules with a plain period.

The query names the kind of decision and the place, never anything about the
person or the letter.

## How Causius uses it

`lib/law/deadline-rules.ts` is the only place that asks. `findDeadlineRule`
returns `null` until the endpoint exists; the UI never shows the law kind
until it returns data. A rule is used only if `isSourcedRule` passes (https
`sourceUrl`, a 64-hex `contentSha256`, a positive whole period). A date read
from the person's letter is still the letter's, and a date the person set is
still theirs: the law kind applies to a deadline computed from a rule.
Causius never stores the law kind with a case or a matter, so an imported file
cannot claim it.
