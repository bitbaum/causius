import "@/lib/police-contact/police.css";
import type { Metadata } from "next";
import { RIGHTS_CONTENT } from "@/lib/police-contact/content";
import { isPoliceLocale, NO_INDEX, policeLocale } from "@/lib/police-contact/gate";
import { RegisterOffline } from "@/lib/police-contact/RegisterOffline";
import { asStep } from "@/lib/police-contact/screen";
import { StoppedScreen } from "./StoppedScreen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: RIGHTS_CONTENT[isPoliceLocale(locale) ? locale : "en"].ui.policeContact, robots: NO_INDEX };
}

export default async function StoppedPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ step?: string | string[] }>;
}) {
  const locale = policeLocale((await params).locale);
  return (
    <main>
      <RegisterOffline />
      <StoppedScreen locale={locale} initialStep={asStep((await searchParams).step)} />
    </main>
  );
}
