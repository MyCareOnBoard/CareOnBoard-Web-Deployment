import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { settingsActionBtnClass, settingsPrimaryBtnClass, settingsSecondaryBtnClass } from "./settingsCardStyles";
import { useSettingsFlat } from "./settingsLayout";

interface SettingsTabActionsProps {
  hasChanges: boolean;
  saving: boolean;
  onCancel: () => void;
  saveLabel?: string;
  className?: string;
}

export default function SettingsTabActions({
  hasChanges,
  saving,
  onCancel,
  saveLabel = "Save Changes",
  className,
}: SettingsTabActionsProps) {
  // Flat pages (user panel look): buttons sit left under the last section, Save first.
  const flat = useSettingsFlat();
  return (
    <div
      className={cn(
        "mt-6 flex flex-col justify-end gap-2 border-t border-[#edf1f2] pt-5 sm:flex-row dark:border-white/10",
        className,
        flat && "mt-0 border-t-0 pt-0 sm:flex-row-reverse",
      )}
    >
      <Button
        type="button"
        variant="ghost"
        className={cn(
          settingsActionBtnClass,
          settingsSecondaryBtnClass,
        )}
        onClick={onCancel}
        disabled={saving || !hasChanges}
      >
        Cancel
      </Button>

      <Button
        type="submit"
        className={cn(
          settingsActionBtnClass,
          "gap-1.5",
          settingsPrimaryBtnClass,
        )}
        disabled={saving || !hasChanges}
      >
        {saving ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Saving...
          </>
        ) : (
          saveLabel
        )}
      </Button>
    </div>
  );
}
