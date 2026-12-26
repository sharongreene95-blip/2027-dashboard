import { type Browser, expect, type Page, test } from "@playwright/test";
import { FakeGitHub } from "./fake-github";

const CODE = "calm-river-9";
// Sunday, January 3, 2027, 5:00 PM in Los Angeles.
const NOW = new Date("2027-01-04T01:00:00Z");
const DESKTOP = { width: 1360, height: 900 };
const PHONE = { width: 390, height: 844 };

async function newDevice(browser: Browser, github: FakeGitHub, viewport = DESKTOP, offlineApp = false) {
  // A service worker would hide requests from the stand-in, so only its own test uses it.
  const serviceWorkers = offlineApp ? "allow" : "block";
  const context = await browser.newContext({ viewport, hasTouch: viewport === PHONE, serviceWorkers });
  await github.attach(context);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // The browser logs every failed request, including the ones these tests cause.
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text());
  });
  await page.clock.install({ time: NOW });
  await page.goto("/");
  await page.getByLabel("Code", { exact: true }).fill(CODE);
  await page.getByLabel("Code again").fill(CODE);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Sunday, January 3/ })).toBeVisible();
  return { page, errors, context };
}

async function connect(page: Page, github: FakeGitHub, key = github.token) {
  await page.getByRole("button", { name: /Set up sync/ }).first().click();
  await page.getByLabel("Data repository").fill(`https://github.com/${github.repo}`);
  await page.getByLabel("Key").fill(key);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
}

const saved = (page: Page) => expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });

async function addEvent(page: Page, name: string) {
  await page.getByRole("button", { name: "Add event" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Save" }).click();
}

test("the login code protects what is saved", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page, errors } = await newDevice(browser, github);
  await addEvent(page, "Secret appointment");
  await expect(page.getByRole("button", { name: /Secret appointment/ })).toBeVisible();
  await page.waitForTimeout(300);

  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open("dashboard");
      r.onsuccess = () => ok(r.result);
    });
    const all = await Promise.all(
      ["rows", "pending"].map(
        (s) => new Promise<{ data: ArrayBuffer }[]>((ok) => {
          const r = db.transaction(s).objectStore(s).getAll();
          r.onsuccess = () => ok(r.result);
        }),
      ),
    );
    db.close();
    return all.flat().map((v) => new TextDecoder().decode(v.data));
  });
  expect(stored.length).toBeGreaterThan(0);
  expect(stored.join()).not.toContain("Secret");

  await page.reload();
  await expect(page.getByText("Secret appointment")).toHaveCount(0);
  await page.getByLabel("Code").fill("wrong-code");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("That code isn’t right.")).toBeVisible();
  await page.getByLabel("Code").fill(CODE);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("button", { name: /Secret appointment/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("connecting explains what went wrong, and refuses a public repository", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page } = await newDevice(browser, github);
  await connect(page, github, "bad-key");
  await expect(page.getByText(/doesn’t recognize that key/)).toBeVisible();
  github.isPrivate = false;
  await page.getByLabel("Key").fill(github.token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText(/That repository is public/)).toBeVisible();
  expect(github.head).toBeNull();
});

test("two devices share data, survive being offline, and ask about clashes", async ({ browser }) => {
  const github = new FakeGitHub();
  const phone = await newDevice(browser, github, PHONE);
  await addEvent(phone.page, "Dentist");
  await connect(phone.page, github);
  await saved(phone.page);
  const laptop = await newDevice(browser, github);
  await connect(laptop.page, github);
  await expect(laptop.page.getByRole("button", { name: /Dentist/ })).toBeVisible();

  const rename = async (page: Page, name: string) => {
    await page.getByRole("button", { name: /Dentist/ }).click();
    await page.getByLabel("Name").fill(name);
    await page.getByRole("button", { name: "Save" }).click();
  };
  github.online = false;
  await rename(laptop.page, "Dentist at Oak St");
  await expect(laptop.page.getByText(/1 change saved here, waiting to sync/)).toBeVisible({ timeout: 10_000 });
  github.online = true;
  await rename(phone.page, "Dentist with Sam");
  await expect.poll(() => github.rows("events")[0]?.title, { timeout: 10_000 }).toBe("Dentist with Sam");

  await laptop.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(laptop.page.getByRole("heading", { name: "Changed in two places" })).toBeVisible({ timeout: 10_000 });
  await laptop.page.getByRole("button", { name: "Keep this device’s" }).click();
  await expect.poll(() => github.rows("events")[0].title, { timeout: 10_000 }).toBe("Dentist at Oak St");
  expect([...phone.errors, ...laptop.errors]).toEqual([]);
});

test("Sunday Reset turns choices into a week, and only when confirmed", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page, errors } = await newDevice(browser, github);
  const open = (name: string) => page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name }).click();

  await open("Monthly Goals");
  await page.getByRole("button", { name: "The year" }).click();
  await page.getByLabel("Add an area").fill("Fitness");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^Fitness Describe/ }).click();
  await page.getByLabel("Milestone for January 2027").fill("Walk every weekday");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "This month" }).click();
  await page.getByRole("button", { name: "Add a goal" }).click();
  await page.getByLabel("What’s the goal?").fill("Move daily");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^Move daily Fitness Active/ }).click();
  await page.getByLabel("Add a habit").fill("Morning walk");
  await page.keyboard.press("Enter");
  await page.goBack();

  await open("Fitness Coach");
  await page.getByRole("button", { name: /^Your own workouts/ }).click();
  await page.getByLabel("Add a workout").fill("Easy run");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Close" }).click();

  await open("Sunday Reset");
  await expect(page.getByRole("button", { name: /Next week, Jan 4/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Morning walk/ }).click();
  const habitDays = page.getByRole("group", { name: "Days for Morning walk" });
  await habitDays.getByRole("button", { name: "Mon" }).click();
  await page.getByLabel("Mon", { exact: true }).fill("06:00");
  await habitDays.getByRole("button", { name: "Wed" }).click();
  await expect(page.getByText("Mon, Wed 6:00 AM")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByText("Walk every weekday")).toBeVisible();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByRole("button", { name: "Approve Easy run" }).click();
  await expect(page.getByText("Nothing is waiting for your approval.")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await page.getByRole("button", { name: /^Easy run/ }).click();
  await page.getByRole("group", { name: "Day for Easy run" }).getByRole("button", { name: "Mon" }).click();
  await page.getByLabel("Mon", { exact: true }).fill("06:10");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(/Morning walk \(6:00 AM\) overlaps Easy run \(6:10 AM\)/)).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("2 habit blocks and 1 workout for Jan 4 – Jan 10.")).toBeVisible();
  await page.getByRole("button", { name: "Save as draft" }).click();

  await page.getByRole("button", { name: "Next week" }).click();
  const planner = page.getByRole("region", { name: "Weekly planner" });
  await expect(planner.getByRole("checkbox")).toHaveCount(0);

  await open("Sunday Reset");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Confirm week" }).click();
  await expect(planner.getByRole("checkbox")).toHaveCount(3);

  await page.getByRole("button", { name: "Simplify my week" }).click();
  await expect(page.getByText(/Overlaps/)).toBeVisible();
  await page.getByRole("button", { name: /Take 1 thing off/ }).click();
  await expect(planner.getByRole("checkbox")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(planner.getByRole("checkbox")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("events can be added from a cell, dragged and finished", async ({ browser }) => {
  const { page, errors } = await newDevice(browser, new FakeGitHub());
  await page.getByRole("button", { name: "Next week" }).click();
  const cell = (hour: string, day: string) => page.getByLabel(`Add at ${hour}, ${day}`);
  await cell("10:00 AM", "Tuesday, January 5").click();
  await page.getByLabel("Name").fill("Haircut");
  await page.getByRole("button", { name: "Save" }).click();
  const block = page.getByRole("button", { name: /^Haircut/ });
  await expect(block).toContainText("10:00 AM – 11:00 AM");

  const from = (await block.boundingBox())!;
  const to = (await cell("12:00 PM", "Thursday, January 7").boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + 5, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("group", { name: "Thursday, January 7" }).getByRole("button", { name: /^Haircut/ })).toContainText("12:00 PM – 1:00 PM");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Haircut done" }).check();
  await page.reload();
  await page.getByLabel("Code").fill(CODE);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByRole("checkbox", { name: "Haircut done" })).toBeChecked();
  expect(errors).toEqual([]);
});

test("daily check-in counts toward the month, and typing is never lost", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page, errors } = await newDevice(browser, github, PHONE);
  await connect(page, github);
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Add 20 oz" }).click();
  await page.getByLabel("Steps").fill("8,250");
  await page.getByLabel("Food logged").check();
  await expect(page.getByText("100%")).toBeVisible();
  await page.getByRole("button", { name: /^Monthly review/ }).click();
  await page.getByLabel("What went well?").pressSequentially("Kept it simple");
  await page.getByRole("button", { name: /^Monthly review/ }).click();
  await expect.poll(() => github.rows("monthly_reviews")[0]?.went_well, { timeout: 10_000 }).toBe("Kept it simple");
  expect(github.rows("daily_logs")[0]).toMatchObject({ date: "2027-01-03", water_oz: 100, steps: 8250, food_logged: true });
  // Nothing should spill off the side of the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  expect(errors).toEqual([]);
});

test("the coach drafts a month, learns from feedback, and waits for approval", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page, errors } = await newDevice(browser, github, PHONE);
  await connect(page, github);
  const open = (name: string) => page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name }).click();
  const workouts = () => github.rows("workouts").filter((w) => !w.deleted);

  await open("Fitness Coach");
  await page.getByRole("button", { name: "Suggest fitness plan" }).click();
  await page.getByRole("button", { name: "Strength", exact: true }).click();
  await page.getByRole("button", { name: "Dumbbells" }).click();
  await page.getByRole("button", { name: "Write my draft" }).click();
  await expect(page.getByText("Approving puts nothing on your planner.", { exact: false })).toBeVisible();
  await expect.poll(() => workouts().length, { timeout: 10_000 }).toBe(12);
  expect(workouts().every((w) => w.status === "draft")).toBe(true);

  await page.getByRole("button", { name: /^Jan 4/ }).click();
  await page.getByRole("button", { name: /^Lower body strength/ }).click();
  await page.getByRole("button", { name: "I dislike a movement" }).click();
  await page.getByRole("group", { name: "Which movement?" }).getByRole("button", { name: "Dumbbell hip thrust" }).click();
  await expect(page.getByText(/^Swapped Dumbbell hip thrust for/)).toBeVisible();
  await page.getByRole("button", { name: "Use this" }).click();
  await expect(page.getByLabel("Home version")).not.toHaveValue(/Dumbbell hip thrust/);
  await page.getByRole("button", { name: "Approve plan" }).click();
  await page.getByRole("button", { name: /^What I remember/ }).click();
  await expect(page.getByText("Dumbbell hip thrust")).toBeVisible();

  await page.getByRole("button", { name: "Check-in", exact: true }).click();
  for (const [name, n] of [["How consistent were you?", "4"], ["Energy", "2"], ["Recovery", "2"]]) {
    await page.getByRole("group", { name }).getByRole("button", { name: n }).click();
  }
  await expect(page.getByText(/drop one hard session/)).toBeVisible();

  await page.getByRole("button", { name: "Track", exact: true }).click();
  await page.getByLabel("Weight").fill("150.5");
  await page.getByLabel("Pain or limitations").fill("left knee");
  await page.getByRole("dialog").getByRole("heading", { name: "Today" }).click();
  await expect(page.getByText(/see a doctor or physical therapist. I can’t diagnose/)).toBeVisible();
  await page.getByRole("button", { name: "Progress" }).click();
  await page.getByRole("button", { name: "Weight", exact: true }).click();
  await expect(page.locator(".chart-read")).toContainText("150.5");
  await expect.poll(() => github.rows("body_logs")[0]?.weight_lb, { timeout: 10_000 }).toBe(150.5);

  await page.getByRole("button", { name: "Close" }).click();
  // Private measurements stay off the home screen, and nothing planned itself.
  await expect(page.getByText("150.5")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Weekly planner" }).getByRole("checkbox")).toHaveCount(0);
  await open("Sunday Reset");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Nothing is waiting for your approval.")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Lower body strength/ })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Suggest next steps" }).click();
  await page.getByRole("button", { name: "Low", exact: true }).click();
  await page.getByRole("button", { name: "10 min", exact: true }).click();
  await page.getByRole("button", { name: "Add to today" }).first().click();
  await expect(page.getByText(/^Added at 5:/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  expect(errors).toEqual([]);
});

test("meals become a grocery list, and never reach the planner", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page, errors } = await newDevice(browser, github, PHONE);
  await connect(page, github);
  await expect(page.getByText("None planned.")).toBeVisible();
  await page.getByRole("button", { name: "Open meals" }).click();

  await page.getByRole("button", { name: "Setup", exact: true }).click();
  await page.getByLabel("People eating").fill("2");
  await page.getByRole("button", { name: /^Food at home/ }).click();
  await page.getByLabel("Add something you have").fill("salsa");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Meals", exact: true }).click();
  await page.getByRole("button", { name: /^This week/ }).click();
  await page.getByRole("button", { name: "Suggest meals" }).click();
  await page.getByRole("group", { name: "How many dinners do you need?" }).getByRole("button", { name: "3" }).click();
  await page.getByRole("group", { name: "How many of those nights are busy?" }).getByRole("button", { name: "1" }).click();
  await page.getByRole("button", { name: "Kids will eat it" }).click();
  await expect(page.getByText("Nothing is planned until you approve it.", { exact: false })).toBeVisible();
  const dislike = page.getByRole("button", { name: /^I don’t like this/ }).first();
  const name = (await dislike.getAttribute("aria-label"))!.replace("I don’t like this: ", "");
  await dislike.click();
  await expect(page.getByRole("button", { name: `Swap ${name}` })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Swap/ })).toHaveCount(3);
  expect(github.rows("meal_plans")).toEqual([]);
  await page.getByRole("button", { name: "Approve these meals" }).click();
  await expect.poll(() => (github.rows("meal_plans")[0]?.meals as unknown[])?.length, { timeout: 10_000 }).toBe(3);

  await page.getByRole("button", { name: "Groceries", exact: true }).click();
  await page.getByRole("button", { name: "Suggest grocery list" }).click();
  await expect(page.getByText(/A draft for 2 people/)).toBeVisible();
  await page.getByRole("button", { name: /^Add \d+ items/ }).click();
  await page.getByLabel("Add an item").fill("2 cartons oat milk");
  await page.keyboard.press("Enter");
  await page.getByLabel("oat milk 2 cartons").click();
  await page.getByRole("button", { name: "Bought: move to food at home" }).click();
  await expect.poll(() => github.rows("pantry_items").map((p) => p.name).sort(), { timeout: 10_000 }).toEqual(["oat milk", "salsa"]);

  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("None planned.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Weekly planner" }).getByRole("checkbox")).toHaveCount(0);
  expect(github.rows("events")).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  expect(errors).toEqual([]);
});

test("the app opens and saves without a connection", async ({ browser }) => {
  const { page, errors, context } = await newDevice(browser, new FakeGitHub(), PHONE, true);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByLabel("Code").fill(CODE);
  await page.getByRole("button", { name: "Log in" }).click();
  await addEvent(page, "Made offline");
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByLabel("Code").fill(CODE);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("button", { name: /^Made offline/ })).toBeVisible();
  // The calendar reader is loaded only when used, so check that it is in the offline copy too.
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Preferences" }).click();
  await page.getByRole("button", { name: /^Google Calendar/ }).click();
  await page.getByLabel("Calendar file").setInputFiles({ name: "Home.ics", mimeType: "text/calendar", buffer: Buffer.from(CALENDAR) });
  await expect(page.getByText("Imported 2 events from 1 calendar.")).toBeVisible();
  expect(errors).toEqual([]);
});

const CALENDAR = `BEGIN:VCALENDAR
VERSION:2.0
X-WR-CALNAME:Family
BEGIN:VEVENT
UID:1
SUMMARY:School concert
DTSTART:20270106T010000Z
DTEND:20270106T020000Z
END:VEVENT
BEGIN:VEVENT
UID:2
SUMMARY:No school
DTSTART;VALUE=DATE:20270108
DTEND;VALUE=DATE:20270109
END:VEVENT
END:VCALENDAR`;

test("an imported calendar is shown, read-only, and used to spot conflicts", async ({ browser }) => {
  const github = new FakeGitHub();
  const { page, errors } = await newDevice(browser, github);
  await connect(page, github);
  const open = (name: string) => page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name }).click();
  await open("Preferences");
  await page.getByRole("button", { name: /^Google Calendar Not imported/ }).click();
  const file = (text: string) => page.getByLabel("Calendar file").setInputFiles({ name: "x.ics", mimeType: "text/calendar", buffer: Buffer.from(text) });
  await file("not a calendar");
  await expect(page.getByText(/isn’t a calendar this app can read/)).toBeVisible();
  await file(CALENDAR);
  await expect(page.getByText("Imported 2 events from 1 calendar.")).toBeVisible();
  // Importing again replaces the copy instead of adding to it.
  await file(CALENDAR.replace("School concert", "Spring concert"));
  await expect.poll(() => JSON.stringify(github.rows("calendars").map((c) => c.events)), { timeout: 10_000 }).toContain("Spring concert");
  expect(github.rows("calendars")).toHaveLength(1);
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Next week" }).click();
  const tuesday = page.getByRole("group", { name: "Tuesday, January 5" });
  await expect(tuesday.getByText("Spring concert")).toBeVisible();
  await expect(tuesday.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "All day, from your calendar" })).toContainText("No school");

  await open("Fitness Coach");
  await page.getByRole("button", { name: /^Your own workouts/ }).click();
  await page.getByLabel("Add a workout").fill("Easy run");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Close" }).click();
  await open("Sunday Reset");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Approve Easy run" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /^Easy run/ }).click();
  await page.getByRole("group", { name: "Day for Easy run" }).getByRole("button", { name: "Tue" }).click();
  await page.getByLabel("Tue", { exact: true }).fill("17:15");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(/Spring concert \(5:00 PM\) overlaps Easy run \(5:15 PM\)/)).toBeVisible();
  expect(errors).toEqual([]);
});
