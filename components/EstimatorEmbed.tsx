"use client";

import { useEffect, useRef, useState } from "react";

/** The cost estimator, sized to its content. It reports its height as the homeowner moves through the steps. */
export function EstimatorEmbed({ url, title }: { url: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);
  const [listening, setListening] = useState(false);
  useEffect(() => {
    const origin = new URL(url).origin;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { height?: unknown; scrollToTop?: unknown } | null;
      if (typeof d?.height === "number" && d.height > 200 && d.height < 20000) setHeight(Math.ceil(d.height));
      if (d?.scrollToTop) frame.current?.scrollIntoView({ block: "start" });
    };
    window.addEventListener("message", onMessage);
    // Load the estimator only now, so its first height report isn't missed.
    setListening(true);
    return () => window.removeEventListener("message", onMessage);
  }, [url]);
  return (
    <div>
      <div className="overflow-hidden border-y border-line bg-page max-sm:-mx-5 sm:rounded-box sm:border">
        <iframe ref={frame} src={listening ? url : undefined} title={title} className="block w-full border-0" style={{ height }} />
      </div>
      <p className="mt-3 text-base text-soft">
        Trouble loading? <a className="link" href={url}>Open the estimator on its own page</a>
      </p>
    </div>
  );
}
