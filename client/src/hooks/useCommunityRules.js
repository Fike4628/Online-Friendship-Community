import { useEffect, useState } from 'react';
import { support } from '../services/communityService';

/**
 * The membership conditions and community rules, as administrators keep them in the database.
 * { status: 'loading' | 'ready' | 'error', conditions, rules } — each item is { title, text }.
 */
export function useCommunityRules() {
  const [state, setState] = useState({ status: 'loading', conditions: [], rules: [] });
  useEffect(() => {
    let live = true;
    const toItem = (r) => ({ title: r.title, text: r.body });
    support
      .rules()
      .then((r) => live && setState({ status: 'ready', conditions: r.conditions.map(toItem), rules: r.rules.map(toItem) }))
      .catch(() => live && setState((s) => ({ ...s, status: 'error' })));
    return () => {
      live = false;
    };
  }, []);
  return state;
}
