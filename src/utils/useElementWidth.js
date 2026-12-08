import { useCallback, useState } from "react";

// The rendered width of an element, kept up to date: charts draw in real pixels so their text
// stays readable at any width instead of shrinking with a scaled viewBox.
export function useElementWidth() {
  const [width, setWidth] = useState(0);

  // React 19 runs the returned function when the element goes away.
  const ref = useCallback((node) => {
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}
