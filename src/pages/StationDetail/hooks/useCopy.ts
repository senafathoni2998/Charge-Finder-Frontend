import { useEffect, useState } from "react";

/** Copies text, and says so for two seconds. */
export function useCopy(text: string) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Not allowed or not supported. The text is on screen to copy by hand.
    }
  };

  return { copied, copy: () => void copy() };
}
