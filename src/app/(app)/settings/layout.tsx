import { SettingsBack } from "./settings-back";

/** Every settings page but the Settings home gets a "← Settings" link back. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SettingsBack />
      {children}
    </>
  );
}
