/**
 * Every word of /stopped and /rights, in one place.
 *
 * The text is Causius·legal's reviewed content v2 (with Solon), 13 Dec 2026,
 * copied verbatim; only the `ui` labels are interface words. It still awaits a
 * licensed Swiss defence lawyer's review, so the pages stay behind a flag. A new
 * reviewed version replaces this module only.
 */
export const CONTENT_VERSION = "v2, Causius·legal + Solon, 13 Dec 2026";

export type PoliceLocale = "de" | "en";
export type StepId = "id" | "questioned" | "held";

export interface RightsContent {
  ui: {
    policeContact: string; rightsTitle: string; allRights: string; notAdvice: string; pikettLabel: string; callPikett: string;
    outsideZurich: string; showOfficer: string; practicalTip: string; optional: string; close: string; back: string;
    print: string; articles: string; section4: string;
  };
  scope: string;
  /** The eight items of the card, in order. Item 7 cites no article; item 8 is the pocket lines. */
  items: { paragraphs: string[]; articles?: string }[];
  pocket: { de: string; en: string; ref: string }[];
  pocketNote: string;
  optionalPocket: { de: string; en: string };
  steps: Record<StepId, { heading: string; lines: { text: string; practicalTip?: boolean }[] }>;
  section4: { wording: string; witnesses: string };
  disclaimer: string;
}

export const PIKETT_TEL = "tel:+41442010010";

/** Shown to the officer: always German, whatever language the reader chose. */
export const OFFICER_LINES: string[] = [
  "«Ich mache von meinem Recht Gebrauch, die Aussage zu verweigern (Art. 113, 158 StPO).»",
  "«Ich verlange eine Verteidigung und möchte mit ihr sprechen, bevor ich aussage (Art. 129, 158, 159 StPO).»",
  "«Bitte rufen Sie für mich den Pikettdienst Strafverteidigung an: 044 201 00 10.»",
  "«Bitte benachrichtigen Sie meine Angehörigen: ______ (Art. 214 StPO).»",
  "«Ich brauche eine Übersetzung in: ______ (Art. 68, 158 StPO).»"
];

export const RIGHTS_CONTENT: Record<PoliceLocale, RightsContent> = {
  "de": {
    "ui": {
      "policeContact": "Polizeikontakt",
      "rightsTitle": "Alle Rechte",
      "allRights": "Alle Rechte, zum Drucken",
      "notAdvice": "Information, keine Rechtsberatung",
      "pikettLabel": "Pikett Strafverteidigung (Kanton Zürich) 044 201 00 10, 24 h",
      "callPikett": "Pikett Strafverteidigung (Kanton Zürich) anrufen: 044 201 00 10",
      "outsideZurich": "Ausserhalb des Kantons Zürich fragen Sie die Polizei, wie Sie eine Verteidigung erreichen.",
      "showOfficer": "Der Polizei zeigen",
      "practicalTip": "Praktischer Hinweis",
      "optional": "Optional",
      "close": "Schliessen",
      "back": "Zurück",
      "print": "Drucken / PDF",
      "articles": "Artikel:",
      "section4": "Abschnitt 4"
    },
    "scope": "Diese Karte betrifft nur das Strafverfahren. Andere Gesetze, zum Beispiel zum Ausländerrecht oder das kantonale Polizeirecht, können weitere Pflichten enthalten.",
    "items": [
      {
        "paragraphs": [
          "Die Polizei darf Sie anhalten, um eine Straftat abzuklären. Wenn nötig, bringt sie Sie auf den Posten, um Ihre Identität festzustellen und Sie kurz zu befragen. Sie müssen Ihre Personalien angeben, einen Ausweis vorlegen, mitgeführte Sachen vorzeigen und Taschen oder Fahrzeuge öffnen. Als beschuldigte Person müssen Sie keine weiteren Fragen zur Sache beantworten.",
          "Werden Sie als Zeugin oder Zeuge befragt, müssen Sie grundsätzlich wahrheitsgemäss aussagen, mit Ausnahmen wie Art. 169. Wer als Täterin oder Täter in Frage kommt, wird als Auskunftsperson befragt und muss nicht aussagen (Art. 178 lit. d, 180 Abs. 1)."
        ],
        "articles": "Art. 215 Abs. 1–2, Art. 113 Abs. 1, Art. 163 Abs. 2, Art. 169, Art. 178 lit. d, Art. 180 Abs. 1 StPO"
      },
      {
        "paragraphs": [
          "Zu Beginn der ersten Einvernahme als beschuldigte Person muss die Polizei Sie in einer Sprache, die Sie verstehen, darauf hinweisen: dass ein Verfahren gegen Sie eröffnet wurde und um welche Straftaten es geht; dass Sie die Aussage und die Mitwirkung verweigern können; dass Sie eine Verteidigung bestellen oder, wenn das Gesetz es zulässt, eine amtliche Verteidigung beantragen können; und dass Sie eine Übersetzerin oder einen Übersetzer verlangen können. Eine Einvernahme ohne diese Hinweise ist nicht verwertbar. Gesetzlich vorgesehene Zwangsmassnahmen, zum Beispiel eine Durchsuchung, müssen Sie als beschuldigte Person trotzdem dulden."
        ],
        "articles": "Art. 158 Abs. 1–2, Art. 113 Abs. 1 StPO"
      },
      {
        "paragraphs": [
          "Sie dürfen in jedem Verfahrensstadium eine Verteidigung beiziehen. Wenn die Polizei Sie als beschuldigte Person einvernimmt, darf Ihre Verteidigung anwesend sein und Fragen stellen. Bei der polizeilichen Einvernahme nach einer vorläufigen Festnahme dürfen Sie zudem frei mit Ihrer Verteidigung verkehren. Sie können Ihre Verteidigung verlangen; die Polizei muss die Einvernahme dafür aber nicht verschieben. Als beschuldigte Person müssen Sie nie zur Sache aussagen und können schweigen, bis Ihre Verteidigung da ist (siehe Abschnitt 4)."
        ],
        "articles": "Art. 129 Abs. 1, Art. 159 Abs. 1–3 StPO"
      },
      {
        "paragraphs": [
          "Eine Verteidigung, die Sie selbst wählen, bezahlen Sie selbst. Wenn Sie freigesprochen werden oder das Verfahren eingestellt wird, haben Sie in der Regel Anspruch auf Ersatz der angemessenen Kosten, nach dem Anwaltstarif. Die Behörde kann das kürzen oder verweigern, wenn Sie das Verfahren rechtswidrig und schuldhaft verursacht oder dessen Durchführung erschwert haben (Art. 430 Abs. 1 lit. a).",
          "In schweren Fällen müssen Sie verteidigt sein (Art. 130), zum Beispiel bei mehr als 10 Tagen Haft einschliesslich vorläufiger Festnahme oder bei drohender Freiheitsstrafe von mehr als einem Jahr; bestimmen Sie keine Verteidigung, ordnet die Behörde eine amtliche an (Art. 132 Abs. 1 lit. a). Sonst erhalten Sie eine amtliche Verteidigung nur, wenn Sie sich keine leisten können und die Verteidigung zur Wahrung Ihrer Interessen geboten ist. Das ist namentlich der Fall, wenn es kein Bagatellfall ist und der Fall tatsächlich oder rechtlich Schwierigkeiten bietet, denen Sie allein nicht gewachsen wären (Art. 132 Abs. 1 lit. b, Abs. 2). Ein Bagatellfall liegt nie vor, wenn mehr als 4 Monate Freiheitsstrafe oder mehr als 120 Tagessätze Geldstrafe zu erwarten sind. Werden Ihnen die Verfahrenskosten auferlegt, müssen Sie dem Staat die Entschädigung zurückzahlen, sobald es Ihre Verhältnisse erlauben (Art. 135 Abs. 4). Rechnen Sie bei kleinen Delikten nicht mit einer amtlichen Verteidigung. Fragen Sie beim ersten Anruf nach den Kosten."
        ],
        "articles": "Art. 130, 132, 135 Abs. 4, 429, 430 StPO"
      },
      {
        "paragraphs": [
          "Wenn Sie vorläufig festgenommen werden, benachrichtigt die Behörde umgehend Ihre Angehörigen. Nur auf Ihren Wunsch benachrichtigt sie auch Ihren Arbeitgeber oder die für Sie zuständige ausländische Vertretung (Konsulat). Sie können jede Benachrichtigung ablehnen. Die Behörde sieht von der Benachrichtigung ab, wenn der Untersuchungszweck sie verbietet. Wenn Sie aus Ihrem Heimatland geflohen sind, überlegen Sie gut, bevor Sie verlangen, dass dessen Vertretung informiert wird. Das gilt bei einer Festnahme, nicht bei einer blossen Anhaltung."
        ],
        "articles": "Art. 214 Abs. 1–2 StPO"
      },
      {
        "paragraphs": [
          "Ein Strafbefehl ist ein Strafentscheid der Staatsanwaltschaft ohne Gerichtsverhandlung. Sie darf ihn erlassen, wenn eine Busse, höchstens 180 Tagessätze oder höchstens 6 Monate Freiheitsstrafe genügen (Art. 352 Abs. 1). Bei Übertretungen kann auch eine Übertretungsstrafbehörde einen Strafbefehl erlassen (Art. 357). Sie können innert 10 Tagen nach Erhalt schriftlich Einsprache erheben, bei der Staatsanwaltschaft (Art. 354 Abs. 1); bei Übertretungen bei der Übertretungsstrafbehörde, die ihn erlassen hat (Art. 357). Eine Begründung ist nicht nötig. Ohne gültige Einsprache wird der Strafbefehl zum rechtskräftigen Urteil (Art. 354 Abs. 3).",
          "Bei einer Einsprache kann die Staatsanwaltschaft am Strafbefehl festhalten, das Verfahren einstellen, einen neuen Strafbefehl erlassen oder Anklage erheben. Hält sie fest, geht der Fall ans Gericht (Art. 355 Abs. 3, 356 Abs. 1). Gehen Sie zu jeder Vorladung: Wer unentschuldigt einer Einvernahme der Staatsanwaltschaft fernbleibt (Art. 355 Abs. 2) oder der Hauptverhandlung fernbleibt, ohne sich vertreten zu lassen (Art. 356 Abs. 4), dessen Einsprache gilt als zurückgezogen.",
          "Die 10 Tage beginnen am Tag nach dem Erhalt. Fällt der letzte Tag auf einen Samstag, Sonntag oder Feiertag, endet die Frist am nächsten Werktag. Geben Sie Ihren Brief spätestens am letzten Tag der Schweizerischen Post auf. Ein eingeschriebener Brief, den Sie nicht abholen, gilt in der Regel am siebten Tag nach dem erfolglosen Zustellungsversuch als zugestellt, wenn Sie mit einer Zustellung rechnen mussten."
        ],
        "articles": "Art. 352 Abs. 1, 354 Abs. 1–3, 355 Abs. 2–3, 356 Abs. 1 and 4, 357, 85 Abs. 4 lit. a, 90, 91 Abs. 2 StPO"
      },
      {
        "paragraphs": [
          "Pikett Strafverteidigung: 044 201 00 10. Das ist ein Pikettdienst von Strafverteidigerinnen und Strafverteidigern für den Kanton Zürich (der Dienst nennt den «Grossraum Zürich»), rund um die Uhr, an 365 Tagen. Sie selbst, Ihre Angehörigen oder Freunde können anrufen. Eine Verteidigung, die Sie über Pikett wählen, bezahlen Sie selbst, ausser der Staat ersetzt es später oder es wird eine amtliche Verteidigung angeordnet (siehe Punkt 4). In dringenden Fällen kann die Staatsanwaltschaft eine Pikett-Anwältin oder einen Pikett-Anwalt als amtliche Verteidigung bestellen. Wenn Sie festgenommen sind, können Sie verlangen, dass die Polizei die Verbindung herstellt oder für Sie anruft. Ausserhalb des Kantons Zürich fragen Sie die Polizei, wie Sie eine Verteidigung erreichen."
        ]
      },
      {
        "paragraphs": []
      }
    ],
    "pocket": [
      {
        "de": "«Ich mache von meinem Aussageverweigerungsrecht Gebrauch.»",
        "ref": "Art. 113, 158 StPO",
        "en": "\"I'm using my right to remain silent.\""
      },
      {
        "de": "«Ich möchte mit einer Verteidigung sprechen.»",
        "ref": "Art. 129, 158, 159 StPO",
        "en": "\"I want to speak to a defence lawyer.\""
      },
      {
        "de": "«Ich benötige eine Übersetzung.»",
        "ref": "Art. 68, 158 StPO",
        "en": "\"I need an interpreter.\""
      },
      {
        "de": "«Ich unterschreibe nur, was ich gelesen habe und was stimmt.»",
        "ref": "Art. 78 Abs. 5 StPO",
        "en": "\"I'll only sign what I've read and what is correct.\""
      }
    ],
    "pocketNote": "Lehnen Sie es ab, das Protokoll zu lesen oder zu unterzeichnen, schreibt die Polizei die Weigerung und Ihre Gründe ins Protokoll.",
    "optionalPocket": {
      "de": "«Ich verlange eine Verteidigung und mache bis dahin von meinem Aussageverweigerungsrecht Gebrauch.»",
      "en": "\"I'm asking for a lawyer and, until then, I'm using my right to remain silent.\""
    },
    "steps": {
      "id": {
        "heading": "Ich werde angehalten / nach dem Ausweis gefragt",
        "lines": [
          {
            "text": "Geben Sie Ihre Personalien an und zeigen Sie Ihren Ausweis. Das müssen Sie. Auf Verlangen zeigen Sie auch, was Sie bei sich haben. (Art. 215 Abs. 2 StPO)"
          },
          {
            "text": "Wenn Sie beschuldigt sind, müssen Sie sonst nichts sagen, zum Beispiel nicht, wo Sie waren oder was Sie getan haben. (Art. 215 Abs. 2, 113 Abs. 1 StPO)"
          },
          {
            "text": "Fragen Sie ruhig, warum Sie angehalten werden und ob Sie gehen dürfen. (Art. 215 Abs. 1 StPO; praktischer Tipp, das Gesetz sagt es nicht mit diesen Worten)",
            "practicalTip": true
          }
        ]
      },
      "questioned": {
        "heading": "Ich werde befragt",
        "lines": [
          {
            "text": "Sagen Sie: «Ich mache von meinem Aussageverweigerungsrecht Gebrauch.» (Art. 113 Abs. 1, 158 Abs. 1 lit. b StPO)"
          },
          {
            "text": "Verlangen Sie eine Verteidigung, die anwesend sein darf, und rufen Sie Pikett an: 044 201 00 10. Die Polizei muss die Einvernahme für die Verteidigung nicht verschieben, aber als beschuldigte Person müssen Sie nicht zur Sache aussagen. (Art. 129, 159 Abs. 3, 113 StPO)"
          },
          {
            "text": "Lesen Sie das Protokoll, bevor Sie unterschreiben. Unterschreiben Sie nur, was stimmt. Wenn Sie ablehnen, werden Ihre Gründe festgehalten. (Art. 78 Abs. 5 StPO)"
          }
        ]
      },
      "held": {
        "heading": "Ich werde festgehalten",
        "lines": [
          {
            "text": "Verlangen Sie eine Verteidigung und ein freies Gespräch mit ihr bei der polizeilichen Einvernahme nach der Festnahme. Bitten Sie die Polizei, Pikett anzurufen: 044 201 00 10. (Art. 159 Abs. 2 StPO)"
          },
          {
            "text": "Bitten Sie darum, einen Angehörigen zu benachrichtigen. Sagen Sie nichts zur Sache: Als beschuldigte Person dürfen Sie schweigen. (Art. 214, 113 StPO)"
          },
          {
            "text": "Nach einer Festnahme muss die Polizei Sie spätestens nach 24 Stunden freilassen oder der Staatsanwaltschaft zuführen. Die Zeit der vorherigen Anhaltung wird angerechnet. (Art. 219 Abs. 4 StPO)"
          }
        ]
      }
    },
    "section4": {
      "wording": "«Sie können Ihre Verteidigung verlangen; die Polizei muss die Einvernahme dafür aber nicht verschieben (Art. 159 Abs. 3 StPO). Als beschuldigte Person müssen Sie nie zur Sache aussagen (Art. 113 Abs. 1, 158 Abs. 1 lit. b) und können schweigen, bis Ihre Verteidigung da ist; Ihre Personalien müssen Sie bei einer Anhaltung angeben (Art. 215 Abs. 2 lit. a).»",
      "witnesses": "Werden Sie als Zeugin oder Zeuge befragt, müssen Sie grundsätzlich wahrheitsgemäss aussagen, mit Ausnahmen wie Art. 169 (Art. 163 Abs. 2). Wer als Täterin oder Täter in Frage kommt, wird als Auskunftsperson befragt und muss nicht aussagen (Art. 178 lit. d, 180 Abs. 1)."
    },
    "disclaimer": "Allgemeine Informationen zum Schweizer Strafprozessrecht, keine Rechtsberatung im Einzelfall. Für Ihren Fall wenden Sie sich an eine Anwältin oder einen Anwalt."
  },
  "en": {
    "ui": {
      "policeContact": "Police contact",
      "rightsTitle": "All rights",
      "allRights": "All rights, printable",
      "notAdvice": "Information, not legal advice",
      "pikettLabel": "Pikett Strafverteidigung (canton of Zurich) 044 201 00 10, 24 h",
      "callPikett": "Call Pikett Strafverteidigung (canton of Zurich) 044 201 00 10",
      "outsideZurich": "Outside Zurich, ask police how to reach a defence lawyer.",
      "showOfficer": "Show this to the officer",
      "practicalTip": "Practical tip",
      "optional": "Optional",
      "close": "Close",
      "back": "Back",
      "print": "Print / PDF",
      "articles": "Article:",
      "section4": "Section 4"
    },
    "scope": "This card covers criminal procedure only. Other laws, for example on foreign nationals or cantonal police law, can add duties.",
    "items": [
      {
        "paragraphs": [
          "Police may stop you to clear up a crime. If needed, they can take you to the station to find out who you are and to ask you a few questions. You must give your personal details, show ID, show what you carry and open bags if asked. As a suspect you don't have to answer other questions about the case.",
          "If police hear you as a witness, you generally must testify truthfully, with exceptions such as Art. 169. Someone who could be a participant is heard as an Auskunftsperson and doesn't have to answer (Art. 178 lit. d, 180 Abs. 1)."
        ],
        "articles": "Art. 215 Abs. 1–2, Art. 113 Abs. 1, Art. 163 Abs. 2, Art. 169, Art. 178 lit. d, Art. 180 Abs. 1 StPO"
      },
      {
        "paragraphs": [
          "Before the first questioning as a suspect, police must tell you, in a language you understand: that a case has been opened against you and what offences it is about; that you may stay silent and refuse to cooperate; that you may appoint a defence lawyer or, where the law allows, ask for a state-paid one; and that you may ask for an interpreter. A questioning without these notices cannot be used. As a suspect you still have to accept lawful coercive measures, such as a search."
        ],
        "articles": "Art. 158 Abs. 1–2, Art. 113 Abs. 1 StPO"
      },
      {
        "paragraphs": [
          "You may have a defence lawyer at any stage of the case. When police question you as a suspect, your lawyer may be present and ask questions. When police question you after a provisional arrest, you may also speak freely with your lawyer. You can ask for your lawyer before you answer, but police don't have to postpone the questioning. As a suspect you never have to make a statement, so you can stay silent until your lawyer is with you (see section 4)."
        ],
        "articles": "Art. 129 Abs. 1, Art. 159 Abs. 1–3 StPO"
      },
      {
        "paragraphs": [
          "A lawyer you choose is paid by you. If you are acquitted or the case is dropped, you can usually get reasonable costs back, set by the lawyers' tariff. The authority can reduce or refuse this if you wrongly and culpably caused the case or made it harder (Art. 430 Abs. 1 lit. a).",
          "In serious cases you must have a defence lawyer (Art. 130), for example detention including provisional arrest of more than 10 days, or a threatened prison sentence of more than one year. If you don't choose one, the authority appoints one (Art. 132 Abs. 1 lit. a). Otherwise you get a state-paid lawyer only if you can't afford one and a lawyer is needed to protect your interests. That is the case in particular when the case isn't minor and is factually or legally difficult for you alone (Art. 132 Abs. 1 lit. b, Abs. 2). A case is never minor if more than 4 months in prison or more than 120 day-fines are expected. If you are ordered to pay the costs, you must repay the state once you can afford it (Art. 135 Abs. 4). Don't expect a state-paid lawyer for small offences. Ask about the cost at the start of the first call."
        ],
        "articles": "Art. 130, 132, 135 Abs. 4, 429, 430 StPO"
      },
      {
        "paragraphs": [
          "If you are provisionally arrested, the authority informs your relatives promptly. Only if you ask, it also informs your employer or your country's consulate. You can refuse any notification. The authority does not notify anyone if the purpose of the investigation forbids it. If you fled your home country, think carefully before you ask for its consulate to be told. This applies to an arrest, not to a simple stop."
        ],
        "articles": "Art. 214 Abs. 1–2 StPO"
      },
      {
        "paragraphs": [
          "A Strafbefehl (penalty order) is a punishment issued by the public prosecutor without a court hearing. The prosecutor may use it when a fine, up to 180 day-fines or up to 6 months in prison is enough (Art. 352 Abs. 1). For minor offences (Übertretungen), an administrative penalty authority can issue one too (Art. 357). You can object in writing within 10 days of receiving it, at the public prosecutor's office (Art. 354 Abs. 1); for minor offences, at the penalty authority that issued it (Art. 357). You don't need to give reasons. If there is no valid objection, it becomes a final judgment (Art. 354 Abs. 3).",
          "If you object, the prosecutor can keep the order, drop the case, issue a new order or charge you in court. If the order is kept, it goes to the court (Art. 355 Abs. 3, 356 Abs. 1). Go to any summons: staying away without an excuse from a questioning by the prosecutor (Art. 355 Abs. 2), or from the court hearing unless you are represented (Art. 356 Abs. 4), counts as withdrawing your objection.",
          "The 10 days start the day after you receive it. If the last day is a weekend or a public holiday, you have until the next working day. Hand your letter to the Swiss Post on the last day at the latest. A registered letter you don't collect usually counts as received on the 7th day after the failed delivery attempt, if you had to expect it."
        ],
        "articles": "Art. 352 Abs. 1, 354 Abs. 1–3, 355 Abs. 2–3, 356 Abs. 1 and 4, 357, 85 Abs. 4 lit. a, 90, 91 Abs. 2 StPO"
      },
      {
        "paragraphs": [
          "Pikett Strafverteidigung: 044 201 00 10. It is a duty-lawyer service for the canton of Zurich (the service says \"Grossraum Zürich\"), open 24 hours, every day of the year. You, your relatives or your friends can call. A lawyer you choose through Pikett is paid by you, unless the state later reimburses you or an official defence is ordered (see item 4). In urgent cases the prosecutor may appoint a Pikett lawyer as official defence. If you are arrested, you may ask police to put you through or to call for you. Outside Zurich, ask police how to reach a defence lawyer."
        ]
      },
      {
        "paragraphs": []
      }
    ],
    "pocket": [
      {
        "de": "«Ich mache von meinem Aussageverweigerungsrecht Gebrauch.»",
        "ref": "Art. 113, 158 StPO",
        "en": "\"I'm using my right to remain silent.\""
      },
      {
        "de": "«Ich möchte mit einer Verteidigung sprechen.»",
        "ref": "Art. 129, 158, 159 StPO",
        "en": "\"I want to speak to a defence lawyer.\""
      },
      {
        "de": "«Ich benötige eine Übersetzung.»",
        "ref": "Art. 68, 158 StPO",
        "en": "\"I need an interpreter.\""
      },
      {
        "de": "«Ich unterschreibe nur, was ich gelesen habe und was stimmt.»",
        "ref": "Art. 78 Abs. 5 StPO",
        "en": "\"I'll only sign what I've read and what is correct.\""
      }
    ],
    "pocketNote": "If you refuse to read or sign the record, police write down the refusal and your reasons.",
    "optionalPocket": {
      "de": "«Ich verlange eine Verteidigung und mache bis dahin von meinem Aussageverweigerungsrecht Gebrauch.»",
      "en": "\"I'm asking for a lawyer and, until then, I'm using my right to remain silent.\""
    },
    "steps": {
      "id": {
        "heading": "I am being stopped / asked for ID",
        "lines": [
          {
            "text": "Give your personal details and show your ID. You must do this. If asked, also show what you carry. (Art. 215 Abs. 2)"
          },
          {
            "text": "If you are a suspect, you don't have to say anything else, for example where you were or what you did. (Art. 215 Abs. 2, 113 Abs. 1)"
          },
          {
            "text": "Ask calmly why you are being stopped and whether you are free to go. (Art. 215 Abs. 1; a practical tip, the law doesn't say it in these words)",
            "practicalTip": true
          }
        ]
      },
      "questioned": {
        "heading": "I am being questioned",
        "lines": [
          {
            "text": "Say: \"I'm using my right to remain silent.\" (Art. 113 Abs. 1, 158 Abs. 1 lit. b)"
          },
          {
            "text": "Ask for a lawyer, who may be present, and call Pikett: 044 201 00 10. Police don't have to postpone the questioning for the lawyer, but as a suspect you don't have to make a statement. (Art. 129, 159 Abs. 3, 113)"
          },
          {
            "text": "Read the record before you sign. Sign only what is correct. If you refuse, your reasons are written down. (Art. 78 Abs. 5)"
          }
        ]
      },
      "held": {
        "heading": "I am being held",
        "lines": [
          {
            "text": "Ask for a lawyer, and to speak freely with them when police question you after the arrest. Ask police to call Pikett: 044 201 00 10. (Art. 159 Abs. 2)"
          },
          {
            "text": "Ask them to tell a relative. Say nothing about the case: as a suspect you may stay silent. (Art. 214, 113)"
          },
          {
            "text": "After an arrest, police must let you go or bring you to the prosecutor within 24 hours at most. Time spent being stopped before the arrest counts. (Art. 219 Abs. 4)"
          }
        ]
      }
    },
    "section4": {
      "wording": "You can ask for your lawyer before you answer, but police don't have to postpone the questioning. As a suspect you never have to make a statement, so you can stay silent until your lawyer is with you. When stopped, you must still give your personal details.",
      "witnesses": "Witnesses: if police hear you as a witness, you generally must testify truthfully, with exceptions such as Art. 169 (Art. 163 Abs. 2). Someone who could be a participant is heard as an Auskunftsperson and doesn't have to answer (Art. 178 lit. d, 180 Abs. 1)."
    },
    "disclaimer": "General information about Swiss criminal procedure, not legal advice for your situation. For advice on your case, talk to a lawyer."
  }
};
