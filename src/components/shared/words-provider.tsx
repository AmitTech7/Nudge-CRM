"use client";

import { createContext, use } from "react";
import { DEFAULT_WORDS, type Words } from "@/lib/labels";

const WordsContext = createContext<Promise<Words> | null>(null);

/**
 * Shares the workspace's words ("Client" instead of "Contact", …) with Client Components.
 * The server hands over a promise without awaiting it; each consumer unwraps it behind its own <Suspense>.
 */
export function WordsProvider({ words, children }: { words: Promise<Words>; children: React.ReactNode }) {
  return <WordsContext value={words}>{children}</WordsContext>;
}

/** The workspace's words. Outside the app (public pages) it returns the defaults. Suspends until loaded. */
export function useWords(): Words {
  const words = use(WordsContext);
  return words ? use(words) : DEFAULT_WORDS;
}
