import { defineBackOffice, type BackOffice } from "@bitbaum/adminkit";
import { numbersScreen } from "@bitbaum/adminkit/numbers";
import { brand } from "../site";

/**
 * The owner's back office, on the fleet's shared package.
 *
 * Two of the package's five screens are left out. People hands out access by a
 * link, and here only the "Grant role" workflow does that. Inbox answers
 * letters from customers, and nobody can write to Causius that way yet; what
 * waits (credentials to check) is on the Overview, leading to /review.
 */
const all = defineBackOffice({
  product: brand.name,
  screens: [
    { ...numbersScreen(brand.name), title: "Users and disputes", lead: "How many people, matters and settlement rooms. Never who, and never what about." },
    { id: "spend", title: "AI spend", lead: "What models may cost, and who pays for them.", adminOnly: true },
    { id: "sales", title: "Sales", lead: "Whom to write to today. Nothing is sent from here by itself.", adminOnly: true },
    { id: "partners", title: "Partners", lead: "Lawyers, mediators and institutions to talk to.", adminOnly: true },
    { id: "marketing", title: "Marketing", lead: "Posts, ready to copy. You post them.", adminOnly: true },
    { id: "compliance", title: "Compliance", lead: "Where each feature stands under Swiss law.", adminOnly: true },
  ],
});

export const office: BackOffice = { ...all, screens: all.screens.filter((s) => s.id !== "people" && s.id !== "inbox") };
