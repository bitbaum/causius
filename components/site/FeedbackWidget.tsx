"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { widgetAllowed } from "@/lib/police-contact/widget";

/** The Loki feedback widget, on every page that may carry a third party. */
export function FeedbackWidget({ project, nonce }: { project: string; nonce?: string }) {
  if (!widgetAllowed(usePathname())) return null;
  return <Script src="https://loki.orangecat.ch/widget.js" strategy="afterInteractive" nonce={nonce} data-fc-project={project} />;
}
