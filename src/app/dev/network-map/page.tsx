import { notFound } from "next/navigation";

import { NetworkMapPreview } from "./NetworkMapPreview";

export default function NetworkMapPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <NetworkMapPreview />;
}
