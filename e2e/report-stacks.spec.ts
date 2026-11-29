import { installCommunityFixture } from "./fixtures/community-reports";
import { expect, test } from "./fixtures/test";

test("stack fixture shows grouped reports and their individual details", async ({
  page,
}) => {
  await installCommunityFixture(page, "stack");
  await page.goto("/");
  await page
    .getByRole("button", { name: "ตำแหน่งของฉัน", exact: true })
    .click();
  const marker = page.locator(".cp-marker--report-stack");
  await expect(marker).toHaveCount(1);
  await expect(marker.locator(".cp-report-stack-marker__face")).toHaveCount(2);
  await expect(marker.locator(".cp-report-stack-marker__face img")).toHaveCount(
    2,
  );
  await expect
    .poll(() =>
      marker
        .locator(".cp-report-stack-marker__face img")
        .evaluateAll((images) =>
          images.every((image) => (image as HTMLImageElement).naturalWidth > 0),
        ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      marker.locator(".cp-report-stack-marker__face").evaluateAll((faces) =>
        faces.every((face) => {
          const image = face.querySelector("img")!;
          return (
            getComputedStyle(face).clipPath === "none" &&
            image.getBoundingClientRect().width <=
              face.getBoundingClientRect().width
          );
        }),
      ),
    )
    .toBe(true);
  await expect(page.locator(".cp-marker--individual")).toHaveCount(1);
  await page.screenshot({ path: "test-results/demo-stack-map-mobile.png" });
  const portrait = await marker
    .locator(".cp-report-stack-marker__face img")
    .first()
    .elementHandle();
  await marker.click();
  // Selection updates marker styling without discarding an already decoded photo.
  await expect
    .poll(() =>
      portrait!.evaluate(
        (image) =>
          image.isConnected &&
          image === document.querySelector(".cp-report-stack-marker__face img"),
      ),
    )
    .toBe(true);
  const card = page.getByRole("region", {
    name: "รายงานค่าฝุ่นในบริเวณเดียวกัน",
  });
  await expect(
    card.getByRole("heading", { name: "3 รายงานจาก 2 คน" }),
  ).toBeVisible();
  await expect(card.getByText("ค่าเฉลี่ยค่าล่าสุดจาก 2 คน")).toBeVisible();
  await expect(card).toHaveAttribute("data-snap", "peek");
  expect(
    await card.evaluate((element) => element.getBoundingClientRect().height),
  ).toBeLessThan(page.viewportSize()!.height * 0.65);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: "test-results/demo-stack-compact-mobile.png" });
  await card
    .getByRole("button", { name: "เลื่อนแผงข้อมูลขึ้นลง" })
    .press("End");
  await expect(card.locator(".cp-report-stack-card__item")).toHaveCount(3);
  await expect(card.locator(".cp-report-stack-card__reporter")).toHaveCount(2);
  await expect(card.getByText("กานต์", { exact: true })).toHaveCount(1);
  await expect(card.getByText("ใช้ในค่าเฉลี่ย")).toHaveCount(2);
  await page.screenshot({ path: "test-results/demo-stack-mobile.png" });

  await card.getByRole("button", { name: /มินตรา/ }).click();
  const detail = page.getByRole("region", {
    name: "รายละเอียดรายงานจากบุคคล",
  });
  await expect(detail.getByText("24", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "กลับไปยังกลุ่มรายงาน" }).click();
  await expect(card).toBeVisible();
});

test("nearby user reports share a marker and preserve each photo/detail", async ({
  page,
}) => {
  const now = new Date();
  const reports = [
    { id: "near-a", user_id: "alice", display_name: "กานต์", pm25: 20 },
    { id: "near-b", user_id: "bob", display_name: "มินตรา", pm25: 24 },
    { id: "near-c", user_id: "alice", display_name: "กานต์", pm25: 18 },
  ].map((entry, index) => ({
    ...entry,
    lat: 13.82,
    lon: 100.06,
    status: "approved",
    source_type: "individual",
    show_reporter_profile: true,
    captured_at: new Date(
      now.getTime() - (10 + index * 5) * 60_000,
    ).toISOString(),
    age_minutes: 10 + index * 5,
    location_precision_m: 180,
    verification_method: "automatic",
    image_url: `/api/community/report-images/${entry.id}?fixture=svg`,
    province: "นครปฐม",
    district: "เมืองนครปฐม",
    subdistrict: "พระปฐมเจดีย์",
  }));
  await page.route("**/api/community/report-images/*?fixture=svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#477c72"/></svg>',
    }),
  );
  await page.route("**/api/community/reports", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        reports,
        count: reports.length,
        stacks: [
          {
            id: "stack:near-a",
            lat: 13.82,
            lon: 100.06,
            report_ids: reports.map((report) => report.id),
            report_count: 3,
            reporter_count: 2,
            latest_captured_at: reports[0].captured_at,
            pm25: 22,
            value_status: "average",
            contributing_count: 2,
            contributing_report_ids: ["near-a", "near-b"],
          },
        ],
      }),
    }),
  );

  await page.goto("/");
  const marker = page.locator(".cp-marker--report-stack");
  await expect(marker).toHaveCount(1);
  await expect(marker.locator(".cp-report-stack-marker__face")).toHaveCount(2);
  await expect(page.locator(".cp-marker--individual")).toHaveCount(0);
  await marker.click();
  await expect(marker.locator(".cp-report-stack-marker")).toHaveClass(
    /is-selected/,
  );
  const card = page.getByRole("region", {
    name: "รายงานค่าฝุ่นในบริเวณเดียวกัน",
  });
  await expect(
    card.getByRole("heading", { name: "3 รายงานจาก 2 คน" }),
  ).toBeVisible();
  await expect(card.getByText("ค่าเฉลี่ยค่าล่าสุดจาก 2 คน")).toBeVisible();
  await card
    .getByRole("button", { name: "เลื่อนแผงข้อมูลขึ้นลง" })
    .press("End");
  await expect(card.getByText("ใช้ในค่าเฉลี่ย")).toHaveCount(2);
  await expect(card.locator(".cp-report-stack-card__item")).toHaveCount(3);
  await expect(card.locator(".cp-report-stack-card__reporter")).toHaveCount(2);
  await expect(card.getByText("กานต์", { exact: true })).toHaveCount(1);
  await card.getByRole("button", { name: /มินตรา/ }).click();
  const detail = page.getByRole("region", {
    name: "รายละเอียดรายงานจากบุคคล",
  });
  await expect(detail.getByText("24", { exact: true })).toBeVisible();
  await expect(detail.getByRole("region", { name: "ผู้รายงาน" })).toHaveCount(
    0,
  );
  await detail
    .getByRole("button", { name: "เลื่อนแผงข้อมูลขึ้นลง" })
    .press("End");
  await expect(
    detail.getByRole("button", { name: "เปิดดูภาพเครื่องวัดจากรายงานนี้" }),
  ).toBeVisible();
  await detail
    .getByRole("button", { name: "เปิดดูภาพเครื่องวัดจากรายงานนี้" })
    .click();
  const photoDialog = page.getByRole("dialog", {
    name: "ภาพเครื่องวัดจากรายงานนี้",
  });
  await expect(photoDialog).toBeVisible();
  await expect(
    photoDialog.getByRole("img", {
      name: "ภาพเครื่องวัด PM2.5 ฉบับเต็มจากผู้รายงาน",
    }),
  ).toHaveAttribute("src", "/api/community/report-images/near-b?fixture=svg");
  await photoDialog.getByRole("button", { name: "ปิดภาพเครื่องวัด" }).click();
  await expect(photoDialog).not.toBeVisible();
  await expect(
    detail.getByRole("region", { name: "ข้อมูลรายงานค่าฝุ่น" }),
  ).toBeVisible();
  await expect(detail.getByRole("region", { name: "ผู้รายงาน" })).toBeVisible();
  await detail.getByRole("button", { name: "กลับไปยังกลุ่มรายงาน" }).click();
  await expect(card).toBeVisible();
  const widths = await page.evaluate(() => [
    window.innerWidth,
    document.documentElement.scrollWidth,
  ]);
  expect(widths[1]).toBeLessThanOrEqual(widths[0]);
  await page.screenshot({ path: "test-results/report-stack-mobile.png" });
});

test("a community report slides between summary and full details", async ({
  page,
}) => {
  await installCommunityFixture(page, "community");
  await page.goto("/");
  await page
    .getByRole("button", { name: "ตำแหน่งของฉัน", exact: true })
    .click();
  const marker = page.locator(".cp-marker--individual").first();
  await expect(marker).toBeVisible();
  await marker.click();

  const card = page.getByRole("region", { name: "รายละเอียดรายงานจากบุคคล" });
  await expect(card).toHaveAttribute("data-snap", "peek");
  await expect(card.getByText(/รายงานจากบุคคล/).first()).toBeVisible();
  const compactHeight = await card.evaluate(
    (element) => element.getBoundingClientRect().height,
  );
  expect(compactHeight).toBeLessThan(page.viewportSize()!.height * 0.65);
  await page.screenshot({
    path: "test-results/demo-report-compact-mobile.png",
  });

  await card
    .getByRole("button", { name: "เลื่อนแผงข้อมูลขึ้นลง" })
    .press("End");
  await expect(card).toHaveAttribute("data-expanded", "true");
  await expect(card.getByRole("region", { name: "ผู้รายงาน" })).toBeVisible();
  await expect(
    card.getByRole("region", { name: "ข้อมูลรายงานค่าฝุ่น" }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/demo-report-detail-mobile.png" });
  await card
    .getByRole("button", { name: "เลื่อนแผงข้อมูลขึ้นลง" })
    .press("Home");
  await expect(card).toHaveAttribute("data-snap", "peek");
});

test("touch swipes snap only to summary or full view and full content scrolls as one panel", async ({
  page,
}) => {
  await installCommunityFixture(page, "community");
  await page.goto("/");
  await page
    .getByRole("button", { name: "ตำแหน่งของฉัน", exact: true })
    .click();
  await page.locator(".cp-marker--individual").first().click();
  const sheet = page.getByRole("region", { name: "รายละเอียดรายงานจากบุคคล" });
  await expect(sheet).toHaveAttribute("data-snap", "peek");
  const client = await page.context().newCDPSession(page);
  async function swipe(x: number, y: number, delta: number) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let i = 1; i <= 8; i++)
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + (delta * i) / 8 }],
      });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  const initial = await sheet.boundingBox();
  await swipe(initial!.x + 90, initial!.y + 90, -90);
  await expect(sheet).toHaveAttribute("data-snap", "full");
  await expect
    .poll(() => sheet.evaluate((el) => el.getBoundingClientRect().height))
    .toBeGreaterThan(page.viewportSize()!.height * 0.8);
  const details = sheet.locator("details");
  if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open)))
    await details.locator("summary").press("Enter");
  await expect(details).toHaveAttribute("open", "");
  // Compare within the scrolling panel so sheet-height animation cannot
  // masquerade as content scrolling in global viewport coordinates.
  const titleOffset = await sheet.evaluate((el) => {
    const scroller = el.firstElementChild as HTMLElement;
    return (
      el.querySelector("h1")!.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top +
      scroller.scrollTop
    );
  });
  await sheet.evaluate((el) => {
    el.firstElementChild!.scrollTop = 120;
  });
  await expect
    .poll(() => sheet.evaluate((el) => el.firstElementChild!.scrollTop))
    .toBeGreaterThan(0);
  await expect
    .poll(() =>
      sheet.evaluate((el) => {
        const scroller = el.firstElementChild as HTMLElement;
        return (
          el.querySelector("h1")!.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop
        );
      }),
    )
    .toBeCloseTo(titleOffset, 0);
  await sheet.evaluate((el) => {
    el.firstElementChild!.scrollTop = 0;
  });
  const full = await sheet.boundingBox();
  await swipe(full!.x + 90, full!.y + 85, 100);
  await expect(sheet).toHaveAttribute("data-snap", "peek");
  await expect(sheet).toBeVisible();
  await client.detach();
});

test("legacy demo queries never inject synthetic public reports", async ({
  page,
}) => {
  await page.route("**/api/community/reports", (route) =>
    route.fulfill({ json: { reports: [], stacks: [], count: 0 } }),
  );
  for (const mode of ["stack", "community"]) {
    const reportsLoaded = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/community/reports",
    );
    await page.goto(`/?demo=${mode}`);
    await reportsLoaded;
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await expect(
      page.getByRole("group", { name: /ควบคุมแผนที่/ }),
    ).toBeVisible();
    await expect(
      page.locator(".cp-marker--individual, .cp-marker--report-stack"),
    ).toHaveCount(0);
  }
});
