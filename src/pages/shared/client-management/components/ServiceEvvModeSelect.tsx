import { useId } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EVV_MODE_LABELS, type EvvMode } from "@/lib/api/service-authorizations";

const EVV_MODES = Object.keys(EVV_MODE_LABELS) as EvvMode[];

export function ServiceEvvModeSelect({ value, onChange }: {
  value?: EvvMode;
  onChange: (value: EvvMode | undefined) => void;
}) {
  const id = useId();

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[12px] font-normal text-[#10141a]">EVV</label>
      <Select value={value ?? "default"} onValueChange={(mode) => onChange(EVV_MODES.find((key) => key === mode))}>
        <SelectTrigger id={id} size="sm" className="w-full max-w-60 border-[#dce7e8] bg-white text-[#10141a]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">Default</SelectItem>
          {EVV_MODES.map((mode) => <SelectItem key={mode} value={mode}>{EVV_MODE_LABELS[mode]}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
