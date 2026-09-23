import { useCallback, useEffect, useRef } from 'react';

/**
 * Returns a function reporting whether the component is still mounted.
 * Used by async hooks to avoid setting state after unmount.
 */
export function useIsMounted(): () => boolean {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current, []);
}
