"use client";

import { useState } from "react";
import { type AccessProblem, checkAccess } from "@/data/github";
import { useDashboard } from "@/data/provider";
import { CodeField } from "@/features/gate/gate";

const NEW_KEY_URL = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: "2027 Dashboard",
  description: "Lets the dashboard app save to its private data repository.",
  expires_in: "366",
  contents: "write",
})}`;

const PROBLEMS: Record<AccessProblem, string> = {
  token: "GitHub doesn’t recognize that key. Copy it again, or make a new one.",
  repo: "That key can’t open this repository. Check the name, and that you selected it when making the key.",
  public: "That repository is public, so anyone could read your data. Use a private one.",
  "read-only": "That key can read but not save. Make a new one with Contents set to “Read and write”.",
  offline: "Couldn’t reach GitHub. Check your connection and try again.",
};

/** Links this device to the private repository that holds the data. */
export function ConnectForm({ onDone }: { onDone?: () => void }) {
  const { access, connect } = useDashboard();
  const [repo, setRepo] = useState(
    () => access?.repo ?? new URLSearchParams(location.search).get("data") ?? "",
  );
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = {
          repo: repo.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/?$/, ""),
          token: token.trim(),
        };
        if (!/^[\w.-]+\/[\w.-]+$/.test(next.repo)) {
          return setProblem("Write the repository as owner/name.");
        }
        setBusy(true);
        setProblem("");
        const found = await checkAccess(next);
        if (found) {
          setBusy(false);
          return setProblem(PROBLEMS[found]);
        }
        await connect(next);
        onDone?.();
      }}
    >
      <ol className="steps">
        <li>
          <a href={NEW_KEY_URL} target="_blank" rel="noreferrer">
            Make a key on GitHub
          </a>
          . Under “Repository access”, choose “Only select repositories” and pick your data
          repository.
        </li>
        <li>Select “Generate token” and copy it.</li>
        <li>Paste it here. It stays on this device, locked by your code.</li>
      </ol>
      <label className="field">
        <span>Data repository</span>
        <input
          value={repo}
          placeholder="owner/name"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => setRepo(e.target.value)}
        />
      </label>
      <CodeField label="Key" value={token} onChange={setToken} autoComplete="off" />
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
      <button className="primary" disabled={busy || !repo.trim() || !token.trim()}>
        {busy ? "Connecting…" : "Connect"}
      </button>
    </form>
  );
}
