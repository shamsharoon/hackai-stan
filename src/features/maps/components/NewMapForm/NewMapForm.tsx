import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AutumnStatus } from "@/features/research/autumn/client";

// Slot for the mapping form: audience file, public links and "Map my network".
// This stub only renders the disabled state.
export function NewMapForm(props: { autumn: AutumnStatus }) {
  return (
    <form
      data-testid="new-map-form"
      data-autumn={props.autumn}
      className="flex flex-col gap-3"
    >
      <Textarea
        data-testid="new-map-links"
        aria-label="Public links"
        placeholder="Paste your public links, one per line"
        rows={4}
        disabled
      />
      <Button
        data-testid="new-map-submit"
        type="submit"
        size="lg"
        className="self-start"
        disabled
      >
        Map my network
      </Button>
    </form>
  );
}
