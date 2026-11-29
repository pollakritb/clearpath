import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useLayoutEffect, useRef } from "react";
import type { DivIcon } from "leaflet";
import type { CommunityReportStack, CommunityReport } from "@/frontend/types";
import ReportMarkers from "./ReportMarkers";
const mocks = vi.hoisted(() => ({ flyToBounds: vi.fn() }));
vi.mock("react-leaflet", () => ({
  useMapEvents: () => ({ getZoom: () => 6, flyToBounds: mocks.flyToBounds }),
}));
vi.mock("./PriorityMarker", () => ({
  default: function MockMarker({
    icon,
    title,
    eventHandlers,
  }: {
    icon: DivIcon;
    title: string;
    eventHandlers: { click: (event: unknown) => void };
  }) {
    const ref = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => {
      const element = icon.createIcon();
      ref.current?.append(element);
      return () => element.remove();
    }, [icon]);
    return (
      <button
        ref={ref}
        title={title}
        onClick={(event) =>
          eventHandlers.click({ originalEvent: event.nativeEvent })
        }
      />
    );
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const report = (id: string, value: number, age = 10) =>
  ({
    id,
    lat: 13.8,
    lon: 100.5,
    pm25: value,
    age_minutes: age,
    is_fresh: age <= 180,
    source_type: "individual",
    show_reporter_profile: false,
  }) as CommunityReport;
it("keeps nearby public report locations in their own group and expands to individual reports", () => {
  render(
    <ReportMarkers
      reports={[report("a", 12), report("b", 35), report("old", 999, 181)]}
      stacks={[]}
    />,
  );
  expect(screen.getByText("349")).toBeTruthy();
  expect(screen.getByText("3")).toBeTruthy();
  expect(screen.queryByText("999")).toBeNull();
  fireEvent.click(screen.getByRole("button"));
  expect(mocks.flyToBounds).toHaveBeenCalledWith(
    [
      [13.8, 100.5],
      [13.8, 100.5],
      [13.8, 100.5],
    ],
    { padding: [48, 48], maxZoom: 14, animate: true, duration: 0.65 },
  );
});
it("never shows an old report range as current", () => {
  render(
    <ReportMarkers
      reports={[report("a", 12, 181), report("b", 35, 190)]}
      stacks={[]}
    />,
  );
  expect(screen.getByTitle(/มีข้อมูลเก่า/)).toBeTruthy();
  expect(screen.getByText("24")).toBeTruthy();
});

it("keeps a selected report separate from the map group", () => {
  const { container } = render(
    <ReportMarkers
      reports={[report("a", 12), report("b", 20), report("c", 25)]}
      stacks={[]}
      selectedId="a"
    />,
  );
  expect(
    container.querySelectorAll(".cp-community-marker.is-selected"),
  ).toHaveLength(1);
  expect(
    container.querySelector(".cp-community-map-group__count")?.textContent,
  ).toBe("2");
});

const avatar = "https://lh3.googleusercontent.com/avatar";
const publicReport = (id = "a") => ({
  ...report(id, 20),
  captured_at: "2026-11-30T00:00:00Z",
  display_name: "Alice",
  show_reporter_profile: true,
  reporter_avatar_url: avatar,
});

it("preserves the individual portrait across refresh, selection and value updates", () => {
  const original = publicReport();
  const onSelect = vi.fn();
  const { container, rerender } = render(
    <ReportMarkers reports={[original]} stacks={[]} onSelect={onSelect} />,
  );
  const image = container.querySelector("img")!;
  expect(image.src).toBe(avatar);
  const updated = { ...original, pm25: 55 };
  rerender(
    <ReportMarkers
      reports={[updated]}
      stacks={[]}
      selectedId="a"
      onSelect={onSelect}
    />,
  );
  expect(container.querySelector("img")).toBe(image);
  expect(container.querySelector(".is-selected")).toBeTruthy();
  expect(
    container.querySelector(".cp-community-marker__value")?.textContent,
  ).toBe("55");
  fireEvent.click(screen.getByRole("button"));
  expect(onSelect).toHaveBeenCalledWith(updated);
  rerender(<ReportMarkers reports={[{ ...updated }]} stacks={[]} />);
  expect(container.querySelector("img")).toBe(image);
});

it("preserves stack portraits while values, counts and selection change", () => {
  const rows = [
    publicReport("a"),
    { ...publicReport("b"), reporter_avatar_url: `${avatar}-b` },
  ];
  const stack = {
    id: "stack",
    lat: 13.8,
    lon: 100.5,
    pm25: 20,
    report_ids: ["a", "b"],
    reporter_groups: [["a"], ["b"]],
    report_count: 2,
    reporter_count: 2,
  } as CommunityReportStack;
  const { container, rerender } = render(
    <ReportMarkers reports={rows} stacks={[stack]} />,
  );
  const images = [...container.querySelectorAll("img")];
  expect(images).toHaveLength(2);
  rerender(
    <ReportMarkers
      reports={rows.map((row) => ({ ...row }))}
      stacks={[{ ...stack, pm25: 55, report_count: 3 }]}
      selectedStackId="stack"
    />,
  );
  expect([...container.querySelectorAll("img")]).toEqual(images);
  expect(container.querySelector(".is-selected")).toBeTruthy();
  expect(
    container.querySelector(".cp-report-stack-marker__count")?.textContent,
  ).toContain("3 รายงาน");
  rerender(
    <ReportMarkers
      reports={rows.map((row) => ({ ...row, show_reporter_profile: false }))}
      stacks={[stack]}
    />,
  );
  expect(container.querySelector("img")).toBeNull();
  expect(container.textContent).not.toContain("Alice");
});

it("uses a stable fallback for broken photos and retries only when the URL changes", () => {
  const row = publicReport();
  const { container, rerender } = render(
    <ReportMarkers reports={[row]} stacks={[]} />,
  );
  fireEvent.error(container.querySelector("img")!);
  expect(container.querySelector("img")).toBeNull();
  expect(
    container.querySelector(".cp-community-marker__portrait svg"),
  ).toBeTruthy();
  rerender(<ReportMarkers reports={[{ ...row }]} stacks={[]} />);
  expect(container.querySelector("img")).toBeNull();
  rerender(
    <ReportMarkers
      reports={[{ ...row, reporter_avatar_url: `${avatar}-new` }]}
      stacks={[]}
    />,
  );
  expect(container.querySelector("img")?.src).toBe(`${avatar}-new`);
  rerender(
    <ReportMarkers
      reports={[{ ...row, show_reporter_profile: false }]}
      stacks={[]}
    />,
  );
  expect(container.querySelector("img")).toBeNull();
});
