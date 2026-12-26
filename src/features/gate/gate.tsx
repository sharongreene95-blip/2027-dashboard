"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/ui";
import { MIN_CODE_LENGTH } from "@/data/vault";

export type GateState = "opening" | "new" | "locked" | "unsupported";

/** What stands between opening the app and seeing any data. */
export function Gate({
  state,
  onCreate,
  onUnlock,
  onErase,
}: {
  state: GateState;
  onCreate: (code: string) => Promise<void>;
  onUnlock: (code: string) => Promise<boolean>;
  onErase: () => Promise<void>;
}) {
  return (
    <main className="gate">
      <h1>2027 Dashboard</h1>
      {state === "new" && <NewCode onCreate={onCreate} />}
      {state === "locked" && <Unlock onUnlock={onUnlock} onErase={onErase} />}
      {state === "unsupported" && (
        <p>
          This browser won’t let the app save anything. If you’re in a private window, open the app in
          a normal one.
        </p>
      )}
    </main>
  );
}

function NewCode({ onCreate }: { onCreate: (code: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (code.length < MIN_CODE_LENGTH) {
          return setProblem(`Use at least ${MIN_CODE_LENGTH} characters.`);
        }
        if (code !== again) return setProblem("The two codes don’t match.");
        setBusy(true);
        await onCreate(code).catch(() => {
          setBusy(false);
          setProblem("This browser couldn’t save the code. Please try again.");
        });
      }}
    >
      <p>
        Choose a code to log in on this device. Letters and numbers together are much safer than
        numbers alone.
      </p>
      <CodeField label="Code" value={code} onChange={setCode} autoComplete="new-password" />
      <CodeField label="Code again" value={again} onChange={setAgain} autoComplete="new-password" />
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
      <p className="muted">
        Nobody can recover a forgotten code. You would clear this device and connect it again.
      </p>
      <button className="primary" disabled={busy}>
        {busy ? "Setting up…" : "Continue"}
      </button>
    </form>
  );
}

function Unlock({
  onUnlock,
  onErase,
}: {
  onUnlock: (code: string) => Promise<boolean>;
  onErase: () => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setProblem("");
          try {
            if (await onUnlock(code)) return;
            setProblem("That code isn’t right.");
            setCode("");
          } catch {
            setProblem("Couldn’t open your data. Please try again.");
          }
          setBusy(false);
        }}
      >
        <CodeField label="Code" value={code} onChange={setCode} autoComplete="current-password" autoFocus />
        {problem && (
          <p className="warn" role="alert">
            {problem}
          </p>
        )}
        <button className="primary" disabled={busy || !code}>
          {busy ? "Opening…" : "Log in"}
        </button>
      </form>
      <ConfirmButton
        question="This clears the app from this device. Everything that synced comes back when you connect to GitHub again. Changes that never synced are lost."
        confirm="Clear this device"
        onConfirm={() => void onErase()}
      >
        Forgot your code?
      </ConfirmButton>
    </>
  );
}

export function CodeField({
  label,
  value,
  onChange,
  autoComplete,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "new-password" | "current-password" | "off";
  autoFocus?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="password"
        value={value}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
