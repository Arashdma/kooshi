import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toast';
import type { AppState } from '../domain/types';
import { loadState, saveState } from '../platform/storage';

/** Changes the state, saves it, and optionally confirms with a message that can be undone. */
export type Update = (
  change: (state: AppState) => AppState,
  message?: string | ((next: AppState) => string),
) => void;

export function useAppState() {
  const [initial] = useState(loadState);
  const [state, setState] = useState(initial.state);
  const latest = useRef(state);
  const showToast = useToast();

  const warn = useCallback(() => showToast('ذخیره نشد. یه نسخه‌ی پشتیبان بگیر.'), [showToast]);
  useEffect(() => {
    window.onKooshiSaveFailed = warn;
    return () => {
      delete window.onKooshiSaveFailed;
    };
  }, [warn]);

  const commit = useCallback(
    (next: AppState) => {
      latest.current = next;
      setState(next);
      try {
        saveState(next);
      } catch {
        warn();
      }
    },
    [warn],
  );
  const update = useCallback<Update>(
    (change, message) => {
      const previous = latest.current;
      const next = change(previous);
      commit(next);
      if (message)
        showToast(typeof message === 'string' ? message : message(next), () => commit(previous));
    },
    [commit, showToast],
  );
  return { state, latest, commit, update, damaged: initial.damaged };
}
