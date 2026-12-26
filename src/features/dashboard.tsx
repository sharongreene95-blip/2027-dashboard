"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/ui";
import { NoticeProvider } from "@/components/undo";
import { useDashboard } from "@/data/provider";
import { longDay } from "@/lib/dates";
import { FitnessPanel } from "./fitness/fitness-panel";
import { GoalsCard } from "./goals/goals-card";
import { GoalsPanel } from "./goals/goals-panel";
import { MonthScoreCard } from "./goals/month-score";
import { Planner } from "./planner/planner";
import { ResetPanel } from "./reset/reset-panel";
import { ConnectForm } from "./settings/connect";
import { PreferencesPanel } from "./settings/preferences";
import { ConflictPanel, SyncStatus } from "./settings/sync-status";
import { CheckIn } from "./today/check-in";

const SECTIONS = {
  reset: "Sunday Reset",
  goals: "Monthly Goals",
  fitness: "Fitness Coach",
  meals: "Meals & Groceries",
  preferences: "Preferences",
} as const;
export type Section = keyof typeof SECTIONS | "connect";

/** The open section lives in the browser history, so the back button closes it. */
function useSection() {
  const [section, setSection] = useState<Section | null>(null);
  useEffect(() => {
    const read = () => setSection((history.state?.section as Section) ?? null);
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  return {
    section,
    open(next: Section) {
      history.pushState({ ...history.state, section: next }, "");
      setSection(next);
    },
    close() {
      if (history.state?.section) history.back();
      else setSection(null);
    },
  };
}

export function Dashboard() {
  const { snapshot, today, access, data } = useDashboard();
  const { section, open, close } = useSection();
  const [laterConflicts, setLater] = useState(false);
  const empty = !access && data.annual_areas.length === 0 && data.events.length === 0;

  return (
    <NoticeProvider>
      <header className="top">
        <div>
          <h1>{longDay(today)}</h1>
          <SyncStatus onOpen={() => open("connect")} />
        </div>
        <nav aria-label="Sections">
          {(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).map((key) => (
            <button key={key} className={key === "reset" ? "primary" : undefined} onClick={() => open(key)}>
              {SECTIONS[key]}
            </button>
          ))}
        </nav>
      </header>

      <main className="home">
        <Planner />
        <aside className="cards">
          {empty && (
            <section className="card">
              <h2>Welcome</h2>
              <p>Connect your private data to see the same plan on your phone and computer.</p>
              <button onClick={() => open("connect")}>Set up sync</button>
            </section>
          )}
          <CheckIn />
          <GoalsCard onOpen={() => open("goals")} />
          <section className="card line-card">
            <h2>Meals this week</h2>
            <p className="muted">None planned.</p>
          </section>
          <MonthScoreCard />
        </aside>
      </main>

      {section === "connect" && (
        <Panel title="Set up sync" size="small" onClose={close}>
          <ConnectForm onDone={close} />
        </Panel>
      )}
      {section && section !== "connect" && (
        <Panel title={SECTIONS[section]} size={section === "reset" ? "wide" : "side"} onClose={close}>
          {section === "reset" && <ResetPanel onDone={close} />}
          {section === "goals" && <GoalsPanel />}
          {section === "fitness" && <FitnessPanel />}
          {section === "meals" && (
            <p>
              No meals planned this week. Meal planning and grocery lists come in Phase 3, and they’ll
              stay separate from your calendar.
            </p>
          )}
          {section === "preferences" && <PreferencesPanel />}
        </Panel>
      )}
      {!section && !laterConflicts && snapshot.conflicts.length > 0 && (
        <ConflictPanel conflicts={snapshot.conflicts} onClose={() => setLater(true)} />
      )}
      {laterConflicts && snapshot.conflicts.length > 0 && (
        <button className="float" onClick={() => setLater(false)}>
          Changed in two places. Choose
        </button>
      )}
    </NoticeProvider>
  );
}
