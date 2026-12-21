import { useCallback, useEffect, useRef } from "react";

/**
 * Whether the component is still on screen, for work that finishes after an await: a decode or an
 * upload that lands after the user moved on must not navigate them back. Set inside the effect, so
 * StrictMode's mount-unmount-mount in development ends with it true.
 */
export function useIsMounted(): () => boolean {
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  return useCallback(() => isMounted.current, []);
}
