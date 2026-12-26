"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useOfflineApp } from "@/components/use-offline-app";
import { Gate, type GateState } from "@/features/gate/gate";
import { localDay } from "@/lib/dates";
import { type GitHubAccess, gitHubRemote } from "./github";
import { type Device, eraseDevice, type LocalDb, openDevice } from "./local-db";
import { BLANK, type Draft, type Tables } from "./schema";
import { type Snapshot, Store } from "./store";
import { changeCode, createVault, openVault } from "./vault";

interface Dashboard {
  store: Store;
  snapshot: Snapshot;
  data: Snapshot["tables"];
  prefs: Draft<"preferences">;
  today: string;
  access: GitHubAccess | null;
  connect(access: GitHubAccess | null): Promise<void>;
  lock(): void;
  /** False when the current code is wrong. */
  changeCode(current: string, next: string): Promise<boolean>;
  /** Removes everything from this browser. */
  eraseThisDevice(): Promise<void>;
}

const Context = createContext<Dashboard | null>(null);

export function useDashboard(): Dashboard {
  const value = useContext(Context);
  if (!value) throw new Error("useDashboard needs DashboardProvider");
  return value;
}

const ACCESS = "github";
const SEND_AFTER_MS = 3_000;
const REFRESH_MS = 60_000;
const LOCK_AFTER_MS = 10 * 60_000;

interface Session {
  store: Store;
  local: LocalDb;
}

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [device, setDevice] = useState<Device | null>(null);
  const [gate, setGate] = useState<GateState>("opening");
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<GitHubAccess | null>(null);

  useEffect(() => {
    openDevice()
      .then(async (opened) => {
        setDevice(opened);
        setGate((await opened.getVault()) ? "locked" : "new");
      })
      .catch(() => setGate("unsupported"));
  }, []);

  const start = useCallback(async (from: Device, key: CryptoKey) => {
    const local = from.unlock(key);
    const store = new Store(local);
    await store.load();
    const saved = (await local.getSetting<GitHubAccess | null>(ACCESS)) ?? null;
    if (saved) store.connect(gitHubRemote(saved));
    setAccess(saved);
    setSession({ store, local });
  }, []);

  const unlock = async (code: string) => {
    const vault = await device!.getVault();
    const key = vault && (await openVault(vault, code));
    if (!key) return false;
    await start(device!, key);
    return true;
  };

  const create = async (code: string) => {
    const { vault, key } = await createVault(code);
    await device!.setVault(vault);
    // Ask the browser not to clear this data when space runs low.
    void navigator.storage?.persist?.();
    await start(device!, key);
  };

  const erase = async () => {
    if (session) await session.store.close(true);
    else await eraseDevice();
    location.reload();
  };

  const lock = useCallback(() => {
    setSession((current) => {
      void current?.store.close();
      return null;
    });
    setAccess(null);
    setGate("locked");
  }, []);

  useOfflineApp(session === null);

  if (!session) {
    return <Gate state={gate} onCreate={create} onUnlock={unlock} onErase={erase} />;
  }
  return (
    <Running
      session={session}
      access={access}
      lock={lock}
      connect={async (next) => {
        await session.local.setSetting(ACCESS, next);
        setAccess(next);
        session.store.connect(next && gitHubRemote(next));
        await session.store.syncNow();
      }}
      changeCode={async (current, next) => {
        const vault = await changeCode((await device!.getVault())!, current, next);
        if (vault) await device!.setVault(vault);
        return vault !== null;
      }}
      eraseThisDevice={erase}
    >
      {children}
    </Running>
  );
}

type RunningProps = Pick<
  Dashboard,
  "access" | "connect" | "lock" | "changeCode" | "eraseThisDevice"
> & { session: Session; children: React.ReactNode };

function Running({ session, children, ...rest }: RunningProps) {
  const { store } = session;
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const today = useToday();
  useSyncing(store);
  useAutoLock(rest.lock);

  const saved = snapshot.tables.preferences[0] as Tables["preferences"] | undefined;
  const prefs = useMemo(() => ({ ...BLANK.preferences, ...saved }), [saved]);
  return (
    <Context.Provider
      value={{ store, snapshot, data: snapshot.tables, prefs, today, ...rest }}
    >
      {children}
    </Context.Provider>
  );
}

/** Today's date, kept right when the app stays open past midnight. */
function useToday() {
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    const check = () => setToday(localDay());
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}

function useSyncing(store: Store) {
  useEffect(() => {
    // Only one tab talks to GitHub at a time.
    const sync = () =>
      navigator.locks ? navigator.locks.request("dashboard-sync", store.syncNow) : store.syncNow();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = "BroadcastChannel" in window ? new BroadcastChannel("dashboard") : null;
    store.watch({
      onPending: () => {
        clearTimeout(timer);
        timer = setTimeout(sync, SEND_AFTER_MS);
      },
      onSaved: () => channel?.postMessage("changed"),
    });
    if (channel) channel.onmessage = () => void store.load();

    const refresh = () => void sync();
    const visible = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    // Fires both when coming back and when leaving, so changes go out before closing.
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    refresh();
    return () => {
      clearTimeout(timer);
      clearInterval(visible);
      channel?.close();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [store]);
}

function useAutoLock(lock: () => void) {
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current && Date.now() - hiddenAt.current > LOCK_AFTER_MS) {
        lock();
      } else {
        hiddenAt.current = null;
      }
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [lock]);
}
