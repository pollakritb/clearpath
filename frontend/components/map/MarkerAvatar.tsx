"use client";

import { useState } from "react";

/** The parent keys this component by URL so a changed photo can retry safely. */
export default function MarkerAvatar({
  url,
  initial = "",
}: {
  url: string | null;
  initial?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      // Native images are embedded in Leaflet's client-only marker DOM.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return initial ? (
    <b>{initial}</b>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.5 20c.5-4 2.7-6 6.5-6s6 2 6.5 6" />
    </svg>
  );
}
