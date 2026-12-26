import type { Workout } from "@/data/schema";

const VERSIONS = [
  ["Home", "home_version"],
  ["Planet Fitness", "gym_version"],
  ["CrossFit", "crossfit_version"],
] as const;

/** What to do, for wherever the workout happens. */
export function WorkoutDetails({ workout }: { workout: Workout }) {
  const versions = VERSIONS.filter(([, field]) => workout[field].trim());
  if (!workout.notes && !versions.length) return null;
  return (
    <div className="workout">
      {workout.notes && <p>{workout.notes}</p>}
      {versions.map(([label, field]) => (
        <details key={field}>
          <summary>{label}</summary>
          <p>{workout[field]}</p>
        </details>
      ))}
    </div>
  );
}
