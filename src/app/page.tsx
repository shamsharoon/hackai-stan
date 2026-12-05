import { redirect } from "next/navigation";

import { getViewer } from "@/features/auth/viewer";
import { LandingPage } from "@/features/landing/LandingPage";
import { getLandingPath } from "@/features/maps/landing";

export default async function FrontPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const viewer = await getViewer();
  if (viewer !== null) {
    const landing = await getLandingPath(viewer.id);
    redirect(landing.ok ? landing.val : "/maps/new");
  }

  const { error } = await props.searchParams;

  return <LandingPage linkExpired={error === "link"} />;
}
