import { CI_PROGRAMS, programForServiceCode } from "@/lib/api/ci-tracker";

const PROGRAM_PRESETS = Object.values(CI_PROGRAMS);

/**
 * Note and goals type for program services (CI, day program, prevoc, SE, respite, CBS,
 * individual supports), matched from the client's SDR code, so the
 * scheduler doesn't have to pick them. Only fills a blank choice or replaces an
 * earlier preset; a type the scheduler picked by hand is kept.
 */
export function programNoteDefaults(
  serviceCode: string,
  current: { notesType: string; goalsType: string },
): { notesType: string; goalsType: string } {
  const program = programForServiceCode(serviceCode);
  const preset = program ? CI_PROGRAMS[program] : undefined;
  const wasPreset = (value: string, key: "notesType" | "goalsType") =>
    !value || PROGRAM_PRESETS.some((p) => p[key] === value);
  return {
    notesType: preset && wasPreset(current.notesType, "notesType") ? preset.notesType : current.notesType,
    goalsType: preset && wasPreset(current.goalsType, "goalsType") ? preset.goalsType ?? "" : current.goalsType,
  };
}
