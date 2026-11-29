"use client";

import { flyMapToBounds } from "@/frontend/lib/map-motion";
import MarkerContent from "./MarkerContent";
import MarkerAvatar from "./MarkerAvatar";

import L from "leaflet";
import { useState, type CSSProperties } from "react";
import { useMapEvents } from "react-leaflet";
import { clusterMapPoints } from "@/frontend/lib/station-clusters";

import { classifyPm25 } from "@/frontend/lib/aqi";
import { formatCommunityArea } from "@/frontend/lib/community-location";
import { stackReporterGroups } from "@/frontend/lib/report-stack-profiles";
import { publicReporterAvatar } from "@/frontend/lib/reporter-profile";
import { communitySourceKind, SOURCE_LABELS } from "@/frontend/lib/source-kind";
import type { CommunityReport, CommunityReportStack } from "@/frontend/types";

function reportGroupSummary(reports: CommunityReport[]) {
  const values = reports
    .filter(
      (report) =>
        report.pm25 != null && report.pm25 >= 0 && Number.isFinite(report.pm25),
    )
    .map((report) => report.pm25!);
  return {
    value: values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : null,
    previous: reports.some(
      (report) => !report.is_fresh || (report.age_minutes ?? Infinity) > 180,
    ),
  };
}

export default function ReportMarkers({
  reports,
  stacks,
  onSelect,
  onSelectStack,
  selectedId,
  selectedStackId,
}: {
  reports: CommunityReport[];
  stacks: CommunityReportStack[];
  onSelect?: (report: CommunityReport) => void;
  onSelectStack?: (stack: CommunityReportStack) => void;
  selectedId?: string | null;
  selectedStackId?: string | null;
}) {
  const [, redraw] = useState(0);
  const map = useMapEvents({
    zoomend: () => redraw((v) => v + 1),
  });
  const groupedReportIds = new Set(stacks.flatMap((stack) => stack.report_ids));
  const individualReports = reports.filter(
    (report) =>
      report.pm25 != null &&
      Number.isFinite(report.pm25) &&
      report.pm25 >= 0 &&
      !groupedReportIds.has(report.id) &&
      communitySourceKind(report) === "individual",
  );
  const groups = clusterMapPoints(
    individualReports.filter((report) => report.id !== selectedId),
    map.getZoom(),
  );
  const selected = individualReports.find((report) => report.id === selectedId);
  if (selected)
    groups.push({
      id: `report:${selected.id}`,
      lat: selected.lat,
      lon: selected.lon,
      stations: [selected],
    });
  return (
    <>
      {groups
        .filter((group) => group.stations.length > 1)
        .map((group) => {
          const summary = reportGroupSummary(group.stations);
          const color = summary.previous
            ? "#7b8583"
            : classifyPm25(summary.value).color;
          return (
            <MarkerContent
              key={group.id}
              priorityId={`report-group:${group.id}`}
              position={[group.lat, group.lon]}
              iconClassName="cp-marker cp-marker--community-group"
              width={56}
              height={56}
              zIndexOffset={1500}
              title={`${group.stations.length} รายงานชุมชน · ${`ค่าเฉลี่ยรายงานในกลุ่ม ${Math.round(summary.value!)} µg/m³ · ${summary.previous ? "มีข้อมูลเก่า" : "ข้อมูลปัจจุบัน"}`} · แตะเพื่อดูรายงานและเวลาวัด`}
              alt={`กลุ่ม ${group.stations.length} รายงานชุมชน`}
              eventHandlers={{
                click: () =>
                  flyMapToBounds(
                    map,
                    group.stations.map((report) => [report.lat, report.lon]),
                    { padding: [48, 48], maxZoom: 14 },
                  ),
              }}
            >
              <div
                className="cp-community-map-group"
                style={{ "--marker-aqi": color } as CSSProperties}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <circle cx="12" cy="8" r="3.4" />
                  <path d="M5.5 20c.5-4 2.7-6 6.5-6s6 2 6.5 6" />
                </svg>
                <strong>
                  {summary.value == null ? "×" : Math.round(summary.value)}
                </strong>
                {summary.previous && (
                  <span className="cp-community-map-group__clock">
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 6v6l4 2" />
                    </svg>
                  </span>
                )}
                <span className="cp-community-map-group__count">
                  {group.stations.length}
                </span>
              </div>
            </MarkerContent>
          );
        })}
      {stacks.map((stack) => {
        const reporters = stackReporterGroups(stack, reports);
        const overflow = Math.max(0, stack.reporter_count - 3);
        const color =
          stack.pm25 == null ? "#58716d" : classifyPm25(stack.pm25).color;
        return (
          <MarkerContent
            priorityId={`stack:${stack.id}`}
            key={stack.id}
            position={[stack.lat, stack.lon]}
            iconClassName="cp-marker cp-marker--report-stack"
            width={60}
            height={64}
            title={`${stack.report_count} รายงานจาก ${stack.reporter_count} คน${stack.pm25 == null ? "" : ` · PM2.5 ${stack.pm25} µg/m³`}`}
            alt={`${stack.report_count} รายงานในบริเวณเดียวกัน`}
            zIndexOffset={1500}
            eventHandlers={{
              click: (event) => {
                L.DomEvent.stopPropagation(event.originalEvent);
                onSelectStack?.(stack);
              },
            }}
          >
            <div
              className={`cp-report-stack-marker${stack.id === selectedStackId ? " is-selected" : ""}`}
              style={{ "--marker-aqi": color } as CSSProperties}
            >
              <span
                className={`cp-report-stack-marker__faces cp-report-stack-marker__faces--${Math.min(reporters.length, 3)}`}
                aria-hidden="true"
              >
                {reporters
                  .slice(0, 3)
                  .map(({ profile: report, reports: readings }, index) => {
                    const avatar = publicReporterAvatar(report);
                    const initial = report.show_reporter_profile
                      ? (report.display_name?.trim().charAt(0) ?? "")
                      : "";
                    return (
                      <span
                        key={readings.map((reading) => reading.id).sort()[0]}
                        className={`cp-report-stack-marker__face cp-report-stack-marker__face--${index + 1}`}
                      >
                        <MarkerAvatar
                          key={avatar ?? "private"}
                          url={avatar}
                          initial={initial}
                        />
                      </span>
                    );
                  })}
              </span>
              <strong className="cp-report-stack-marker__value">
                {stack.pm25 == null ? "—" : Math.round(stack.pm25)}
              </strong>
              <span className="cp-report-stack-marker__count">
                {overflow > 0 ? `+${overflow} คน · ` : ""}
                {stack.report_count} รายงาน
              </span>
            </div>
          </MarkerContent>
        );
      })}
      {groups
        .filter((group) => group.stations.length === 1)
        .map(({ stations: [report] }) => {
          if (report.pm25 == null || groupedReportIds.has(report.id))
            return null;
          const source = communitySourceKind(report);
          if (source !== "individual") return null;
          const cls = classifyPm25(report.pm25);
          const avatarUrl = publicReporterAvatar(report);
          const area = formatCommunityArea(report);
          const label = `${SOURCE_LABELS[source].label} ${area} PM2.5 ${report.pm25} ไมโครกรัมต่อลูกบาศก์เมตร ${cls.level}`;
          return (
            <MarkerContent
              priorityId={`report:${report.id}`}
              key={report.id}
              position={[report.lat, report.lon]}
              iconClassName="cp-marker cp-marker--community cp-marker--individual"
              width={48}
              height={48}
              title={label}
              alt={label}
              zIndexOffset={report.id === selectedId ? 1700 : 1500}
              eventHandlers={{ click: () => onSelect?.(report) }}
            >
              <div
                className={`cp-community-marker${report.id === selectedId ? " is-selected" : ""}`}
                data-source="individual"
                data-profile={Boolean(avatarUrl)}
                style={
                  {
                    "--marker-aqi": cls.color,
                    "--marker-text": "#07130f",
                    "--marker-size": `${report.id === selectedId ? 46 : 40}px`,
                  } as CSSProperties
                }
              >
                <span aria-hidden="true">
                  <span className="cp-community-marker__portrait">
                    <MarkerAvatar
                      key={avatarUrl ?? "private"}
                      url={avatarUrl}
                    />
                  </span>
                </span>
                <b className="cp-community-marker__value" aria-hidden="true">
                  {Math.round(report.pm25)}
                </b>
              </div>
            </MarkerContent>
          );
        })}
    </>
  );
}
