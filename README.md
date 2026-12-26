# 2027 Dashboard

A calm weekly planner with annual areas, monthly goals and a Sunday Reset. It runs in the browser on a phone or computer, with no server of its own.

This repository holds only the app. Personal data is saved on your devices and in a separate **private** repository that you own.

## Set it up

1. **Publish the app.** Make this repository public, then in **Settings → Pages** set **Source** to **GitHub Actions**. Run the **Check and publish** workflow from the **Actions** tab. The app appears at `https://<owner>.github.io/<repository>/`.
2. **Make a private repository** for your data, such as `my-dashboard-data`. It can be empty.
3. **Open the app** and choose a login code.
4. **Select "Set up sync"** and follow the steps to make a GitHub key. Give the key access to your data repository only.

Repeat steps 3 and 4 on each device. A key lasts up to a year; when it expires, the app keeps your changes and asks you to reconnect.

## How data is kept safe

- **Login code:** everything saved in the browser is encrypted with a key that only your code unlocks. The code can't be recovered. If you forget it, clear the device and connect again. Longer codes are much harder to guess.
- **In GitHub:** data is stored as readable JSON in your private repository. Anyone with access to that repository can read it. The app refuses to use a public one.
- **Offline:** changes are saved on the device first and sent when there is a connection. After the first visit the app also opens without a connection.
- **Two devices:** edits to different details are merged. If both changed the same detail, the app shows both versions and you choose.
- **Backups:** every sync is a commit, so the data repository keeps its full history. You can also save and restore a file under **Preferences → Backup**.

## How suggestions work

The coach and every suggestion run on rules inside the app, in `src/lib`. No AI service is used and nothing is sent anywhere. Suggestions appear only when you press a button, ask at most three questions, and stay drafts until you approve them. **Fitness Coach → What I remember** lists the feedback they use, and any of it can be removed.

Meals stay in their own section and never become calendar events. The app doesn’t connect to MyFitnessPal; a file import could be added later. Checking foods to avoid compares names only, so it is not an allergy check.

The coach gives general fitness guidance, not medical advice.

## Put it on a phone

On an iPhone, open the app in Safari, select **Share → Add to Home Screen**, then open it from the new icon and connect there. The icon keeps its own storage, separate from Safari.

New versions download in the background and take over the next time the login screen shows, so nothing changes while you're using the app.

## Google Calendar

The app shows a **copy** of a calendar that you import from a file under **Preferences → Google Calendar**. It has no live connection and no way to change the calendar. Importing again replaces the copy. It keeps event names and times only, from last month to a year ahead.

## Publish a change

Push to `main`. The **Check and publish** workflow runs every check, then updates the site. If a check fails, the published app stays as it was. To go back to an earlier version, revert the commit and push.

## Work on the code

Needs Node 22 or later.

```sh
npm install
npm run dev         # http://localhost:3000
npm test            # planning rules, sync and encryption
npm run build       # static site in out/, with its offline copy (sw.js)
npm run test:e2e    # browser tests against out/, with a stand-in for GitHub
```

| Folder | What's there |
| --- | --- |
| `src/features` | Screens, one folder per section |
| `src/lib` | Planning rules with no screen or storage: dates, layout, Sunday Reset, score |
| `src/lib/coach` | How the coach writes plans and answers feedback, and its movement library |
| `src/lib/meals` | Meal ideas, starter meals and grocery math |
| `src/lib/calendar` | Reads calendar files |
| `src/data` | Tables, on-device storage, encryption and sync |
| `src/components` | Shared controls |

`src/data/schema.ts` defines every table. To store data somewhere other than GitHub, write another `Remote` (`src/data/remote.ts`).

## Phases

- [x] **1.** Annual areas, monthly goals, weekly planner, Sunday Reset, daily check-in
- [x] **2.** Fitness Coach, weekly check-ins, progress history, suggestions
- [x] **3.** Meal planning, recipes, groceries
- [x] **4.** Read-only calendar import, home screen install, full offline start
