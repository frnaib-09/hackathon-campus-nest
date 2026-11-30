"use client";

import { useCallback, useEffect, useState } from "react";
import { api, readApiError } from "./api";

/**
 * GET `url` with `params`, re-fetching whenever they change (pass url = null to skip).
 * Returns { data, error, loading, reload }. `data` is the raw response body; the previous
 * result stays visible while a new one loads, so lists don't flash.
 */
export function useLoad(url, params) {
  const [tick, setTick] = useState(0);
  const request = url ? `${url}?${JSON.stringify(params ?? {})}#${tick}` : null;
  const [state, setState] = useState({ data: null, error: null, request: null });

  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    api
      .get(url, { params })
      .then(({ data }) => !cancelled && setState({ data, error: null, request }))
      .catch((err) => !cancelled && setState((s) => ({ data: s.data, error: readApiError(err).message, request })));
    return () => {
      cancelled = true;
    };
    // `request` captures url + params by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return {
    data: state.data,
    error: state.request === request ? state.error : null,
    loading: Boolean(request) && state.request !== request,
    reload,
  };
}
