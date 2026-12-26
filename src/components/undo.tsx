"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface Notice {
  text: string;
  undo?: () => void;
}
const Context = createContext<(notice: Notice) => void>(() => {});

/** Shows a short note at the bottom of the screen, with a way to undo. */
export const useNotice = () => useContext(Context);

export function NoticeProvider({ children }: { children: React.ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <Context.Provider value={useCallback((n: Notice) => setNotice(n), [])}>
      {children}
      <div className="notice" role="status">
        {notice && (
          <p>
            {notice.text}
            {notice.undo && (
              <button
                onClick={() => {
                  notice.undo!();
                  setNotice(null);
                }}
              >
                Undo
              </button>
            )}
          </p>
        )}
      </div>
    </Context.Provider>
  );
}
