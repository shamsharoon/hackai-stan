import Link from "next/link";

import { PageShell } from "@/components/page-shell";
import { NavLink } from "@/components/shell/NavLink";
import { Wordmark } from "@/components/shell/Wordmark";

export function AppShell(props: { wide?: boolean; children: React.ReactNode }) {
  return (
    <PageShell
      data-testid="app-shell"
      className={props.wide === true ? "max-w-[1400px]" : undefined}
      wordmark={
        <Link href="/maps/new" data-testid="wordmark">
          <Wordmark />
        </Link>
      }
      nav={
        <>
          <NavLink href="/maps/new">Maps</NavLink>
          <NavLink href="/agent">Ask</NavLink>
          <NavLink href="/settings">Settings</NavLink>
        </>
      }
    >
      {props.children}
    </PageShell>
  );
}
