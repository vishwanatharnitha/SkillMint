import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

/* Load one address. With keep, earlier results stay on screen while new ones load. */
export function useLoad(path, { keep = false } = {}) {
  const [state, setState] = useState({ path: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    api(path).then((data) => live && setState({ path, data }), (error) => live && setState({ path, error }));
    return () => { live = false; };
  }, [path, tick]);
  const current = state.path === path || keep ? state : {};
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((data) => setState({ path, data }), [path]);
  return { data: current.data, error: current.error, loading: state.path !== path, reload, setData };
}

/* Run an action once at a time and surface its error as a toast. */
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(null);
  const run = useCallback(async (key, fn, success) => {
    setBusy(key);
    try {
      const out = await fn();
      if (success) toast(success);
      return out ?? true;
    } catch (e) {
      toast(e.message, 'error');
      return null;
    } finally { setBusy(null); }
  }, [toast]);
  return { busy, run };
}
