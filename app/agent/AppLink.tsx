"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

/** A link that loads its page when it's pressed. Next's own link loads every page on screen ahead of time, which for a
 *  long client list means dozens of requests at once, enough to wake extra servers and slow down the one you asked for. */
export default function AppLink(props: ComponentProps<typeof Link>) {
  return <Link prefetch={false} {...props} />;
}

/** Goes inside a menu link: marks it the moment it's pressed, so a tap never feels ignored. */
export function Pressed({ className }: { className: string }) {
  return useLinkStatus().pending ? <span aria-hidden="true" className={className} /> : null;
}
