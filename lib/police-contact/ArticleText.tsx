import { lawUrl, splitArticles } from "./articles";
import { PIKETT_TEL } from "./content";

const NUMBER = "044 201 00 10";

/** A reviewed sentence, unchanged, with its articles and the Pikett number made tappable. */
export function ArticleText({ text }: { text: string }) {
  return splitArticles(text).map((part, i) =>
    part.article ? (
      <a
        key={i}
        href={lawUrl(part.article)}
        target="_blank"
        rel="noopener noreferrer"
        className="pc-article"
        data-url={lawUrl(part.article).replace("https://", "")}
      >
        {part.text}
      </a>
    ) : (
      part.text.split(NUMBER).flatMap((run, j) =>
        j === 0 ? [run] : [<a key={`${i}-${j}`} href={PIKETT_TEL} className="pc-number">{NUMBER}</a>, run],
      )
    ),
  );
}
