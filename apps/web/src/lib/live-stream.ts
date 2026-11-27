/**
 * One Server-Sent Events connection that exists only while its tab is shown.
 *
 * Without HTTP/2 a browser allows six connections to one server, shared by every tab. Streams kept
 * open by hidden tabs would use them all up, and then no tab could load anything.
 */

/** When the stream is refused (error page, 401, 404), try again after this, doubling up to the max. */
const RETRY_MIN_MS = 30_000;
const RETRY_MAX_MS = 5 * 60_000;

export interface LiveStreamHandlers {
  /** Named events of the stream; each gets the message text. */
  events: Record<string, (data: string) => void>;
  /** Connected. `again` is true after a gap, when messages may have been missed. */
  onOpen?: (again: boolean) => void;
  /** The connection dropped or was refused. */
  onError?: () => void;
  /** Closed because the tab was hidden. */
  onPause?: () => void;
}

/** Opens the stream whenever the tab is visible. Returns what closes it for good. */
export function openLiveStream(url: string, handlers: LiveStreamHandlers): () => void {
  let source: EventSource | null = null;
  let stopped = false;
  let connectedBefore = false;
  let retryMs = RETRY_MIN_MS;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    clearTimeout(retryTimer);
    source?.close();
    source = null;
  };

  const open = () => {
    if (stopped || source || document.visibilityState === "hidden") return;
    clearTimeout(retryTimer);
    const es = new EventSource(url, { withCredentials: true });
    source = es;
    es.onopen = () => {
      retryMs = RETRY_MIN_MS;
      handlers.onOpen?.(connectedBefore);
      connectedBefore = true;
    };
    for (const [name, handle] of Object.entries(handlers.events)) {
      es.addEventListener(name, (event) => handle((event as MessageEvent<string>).data));
    }
    es.onerror = () => {
      handlers.onError?.();
      // A short drop: the browser reconnects by itself. Refused: it will not, so try again later.
      if (es.readyState !== EventSource.CLOSED) return;
      close();
      retryTimer = setTimeout(open, retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    };
  };

  const onVisibility = () => {
    if (document.visibilityState !== "hidden") return open();
    close();
    handlers.onPause?.();
  };

  open();
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    close();
  };
}
