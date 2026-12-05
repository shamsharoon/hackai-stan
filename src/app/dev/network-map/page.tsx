import { notFound } from "next/navigation";

import { NetworkMapPreview } from "./NetworkMapPreview";

// The network map on fixture data, with no database and no sign-in. Development only.
export default function NetworkMapPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <NetworkMapPreview />;
}
