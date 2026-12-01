import { useCallback, useEffect, useRef, useState } from "react";
import { api, useLoad } from "../api";
import { useMe, useRequireSignIn } from "../Shell";

/**
 * One study board (scholarships or news), refreshed for everyone by the first
 * visitor who finds it stale, the same way the job board works.
 */
export function useStudyBoard(action, params) {
  const result = useLoad(action, params);
  useStaleRefresh(result.data?.meta, result.reload);
  return result;
}

export function useStaleRefresh(meta, reload) {
  const asked = useRef(false);
  useEffect(() => {
    if (!meta?.stale || asked.current) return;
    asked.current = true;
    api("study-refresh", { body: {} })
      .then((result) => result.refreshed && reload())
      .catch(() => {});
  }, [meta, reload]);
}

/**
 * Saved deadlines. Signed-out people are sent to sign in and brought back.
 * Returns the set of saved ids and a toggle.
 */
export function useSavedDeadlines() {
  const { signedIn } = useMe();
  const signIn = useRequireSignIn();
  const [ids, setIds] = useState(() => new Set());
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    if (signedIn) {
      api("study-saved")
        .then((data) => alive && setIds(new Set(data.items.map((item) => item.id))))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [signedIn]);

  const toggle = useCallback(
    async (id) => {
      if (!signedIn) return signIn();
      const saved = ids.has(id);
      setBusy(id);
      setError(null);
      try {
        await api("study-save", { body: { id, remove: saved } });
        setIds((prev) => {
          const next = new Set(prev);
          if (saved) next.delete(id);
          else next.add(id);
          return next;
        });
      } catch (failure) {
        setError(failure.message);
      } finally {
        setBusy(null);
      }
      return undefined;
    },
    [ids, signedIn, signIn]
  );

  return { ids, toggle, busy, error };
}
