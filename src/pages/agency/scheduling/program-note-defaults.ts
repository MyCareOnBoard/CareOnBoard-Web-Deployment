import { CI_PROGRAMS, CI_PROGRAM_KEYS, type CiProgram } from "@/lib/api/ci-tracker";

const PROGRAM_PRESETS = Object.values(CI_PROGRAMS);

/** A program key from the API, or null when the row is not one of the seven programs. */
export function asProgram(key: string | null | undefined): CiProgram | null {
  return key && (CI_PROGRAM_KEYS as string[]).includes(key) ? (key as CiProgram) : null;
}

/**
 * Note and goals type for program services (CI, day program, prevoc, SE, respite, CBS,
 * individual supports). The program comes from the API (client.serviceProgramKeys), which
 * matches the SDR procedure name first and the code only as a fallback, so the scheduler
 * doesn't have to pick them. Only fills a blank choice or replaces an earlier preset;
 * a type the scheduler picked by hand is kept.
 */
export function programNoteDefaults(
  program: CiProgram | null,
  current: { notesType: string; goalsType: string },
): { notesType: string; goalsType: string } {
  const preset = program ? CI_PROGRAMS[program] : undefined;
  const wasPreset = (value: string, key: "notesType" | "goalsType") =>
    !value || PROGRAM_PRESETS.some((p) => p[key] === value);
  return {
    notesType: preset && wasPreset(current.notesType, "notesType") ? preset.notesType : current.notesType,
    goalsType: preset && wasPreset(current.goalsType, "goalsType") ? preset.goalsType ?? "" : current.goalsType,
  };
}
