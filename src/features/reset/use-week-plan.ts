import { useDashboard } from "@/data/provider";
import { timedBlocks } from "@/lib/calendar/blocks";
import { weekDays } from "@/lib/dates";

/** The plan, choices and planner blocks for one week. */
export function useWeekPlan(week: string) {
  const { data } = useDashboard();
  const days = weekDays(week);
  const plan = data.weekly_plans.find((p) => p.week_start === week);
  return {
    days,
    plan,
    items: plan ? data.plan_items.filter((i) => i.plan_id === plan.id) : [],
    events: data.events.filter((e) => days.includes(e.date)),
    outside: timedBlocks(data.calendars, days),
  };
}
