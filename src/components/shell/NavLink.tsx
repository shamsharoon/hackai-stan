"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink(props: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const isCurrent = pathname === props.href;

  return (
    <Link href={props.href} aria-current={isCurrent ? "page" : undefined}>
      {props.children}
    </Link>
  );
}
