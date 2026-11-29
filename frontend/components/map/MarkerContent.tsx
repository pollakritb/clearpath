"use client";

import L from "leaflet";
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import PriorityMarker from "./PriorityMarker";

type Props = Omit<
  ComponentProps<typeof PriorityMarker>,
  "icon" | "children"
> & {
  iconClassName: string;
  width: number;
  height: number;
  children: ReactNode;
};

/** Keep Leaflet's host and React's image nodes alive through map/data updates. */
export default function MarkerContent({
  iconClassName,
  width,
  height,
  children,
  ...props
}: Props) {
  const [host] = useState(() => document.createElement("div"));
  const icon = useMemo(
    () =>
      L.divIcon({
        className: iconClassName,
        html: host,
        iconSize: [width, height],
        iconAnchor: [width / 2, height / 2],
      }),
    [host, iconClassName, width, height],
  );
  return (
    <>
      <PriorityMarker {...props} icon={icon} />
      {createPortal(children, host)}
    </>
  );
}
