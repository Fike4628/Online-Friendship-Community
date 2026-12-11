import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads data for a page: { status: 'loading' | 'ready' | 'error', data, error, reload, setData }.
 * `load` is called again whenever `deps` change; stale responses are ignored.
 */
export function useResource(load, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const run = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const reload = useCallback(async ({ quiet = false } = {}) => {
    const id = ++run.current;
    if (!quiet) setState((s) => ({ ...s, status: 'loading', error: '' }));
    try {
      const data = await loader.current();
      if (id === run.current) setState({ status: 'ready', data, error: '' });
    } catch (err) {
      if (id === run.current && !quiet) setState((s) => ({ ...s, status: 'error', error: err.message }));
    }
  }, []);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const setData = useCallback((update) => setState((s) => ({ ...s, data: typeof update === 'function' ? update(s.data) : update })), []);
  return { ...state, reload, setData };
}
