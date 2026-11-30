import { memo, ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  settingsCardBodyClass,
  settingsCardHeaderClass,
  settingsCardShellClass,
  settingsCardSubtitleClass,
  settingsCardTitleClass,
  settingsFlatSectionClass,
  settingsFlatTitleClass,
} from "./settingsCardStyles";
import { useSettingsFlat } from "./settingsLayout";

export type SettingsSectionCardProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

export const SettingsSectionCard = memo(function SettingsSectionCard({
  title,
  subtitle,
  children,
  className,
  bodyClassName,
}: SettingsSectionCardProps) {
  const flat = useSettingsFlat();
  if (flat) {
    return (
      <section className={cn(settingsFlatSectionClass, className)}>
        <header className="mb-4">
          <h2 className={settingsFlatTitleClass}>{title}</h2>
          {subtitle ? <p className={settingsCardSubtitleClass}>{subtitle}</p> : null}
        </header>
        <div className={bodyClassName}>{children}</div>
      </section>
    );
  }
  return (
    <section className={cn(settingsCardShellClass, className)}>
      <header className={settingsCardHeaderClass}>
        <h2 className={settingsCardTitleClass}>{title}</h2>
        {subtitle ? <p className={settingsCardSubtitleClass}>{subtitle}</p> : null}
      </header>
      <div className={cn(settingsCardBodyClass, bodyClassName)}>{children}</div>
    </section>
  );
});

export default SettingsSectionCard;
