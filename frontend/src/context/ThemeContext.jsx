import React, { createContext, useContext, useEffect, useState } from 'react';
import { applySettings, getSetting, resolveTheme, setSetting, subscribeSettings } from '../utils/settings';

const ThemeContext = createContext(null);

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState(() => getSetting('theme'));
  const [resolvedTheme, setResolvedTheme] = useState(() => resolveTheme(getSetting('theme')));

  useEffect(() => {
    applySettings();
    const handler = () => {
      const next = getSetting('theme');
      setThemeState(next);
      setResolvedTheme(resolveTheme(next));
    };
    return subscribeSettings(handler);
  }, []);

  const setTheme = (nextTheme) => {
    setSetting('theme', nextTheme);
    setThemeState(nextTheme);
    setResolvedTheme(resolveTheme(nextTheme));
  };

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, darkMode: resolvedTheme === 'dark', setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
