import { createContext, useContext, type ReactNode } from "react";

/**
 * "flat": sections sit straight on the page card, split by lines, as on the field staff user
 * panel's Profile & settings. Without the provider they keep their bordered cards (agency, admin).
 */
const SettingsFlatContext = createContext(false);

export function SettingsFlatProvider({ children }: { children: ReactNode }) {
  return <SettingsFlatContext.Provider value>{children}</SettingsFlatContext.Provider>;
}

export const useSettingsFlat = () => useContext(SettingsFlatContext);
