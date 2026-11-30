import React, { createContext, useContext, useState } from 'react';

export type Lang = 'en' | 'uk';

interface LangContextValue {
  lang: Lang;
  toggle: () => void;
}

export const LangContext = createContext<LangContextValue>({ lang: 'en', toggle: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');
  const toggle = () => setLang(l => (l === 'en' ? 'uk' : 'en'));
  return <LangContext.Provider value={{ lang, toggle }}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}
