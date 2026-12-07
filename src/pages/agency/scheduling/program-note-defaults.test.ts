import { describe, expect, it } from "vitest";
import { asProgram, programNoteDefaults } from "./program-note-defaults";

describe("programNoteDefaults", () => {
  it("fills blank note and goals types from the program the API matched", () => {
    expect(programNoteDefaults("ci", { notesType: "", goalsType: "" })).toEqual({
      notesType: "community-inclusion",
      goalsType: "community_inclusion_individualized_goals",
    });
    expect(programNoteDefaults("day", { notesType: "", goalsType: "" })).toEqual({
      notesType: "day-habilitation",
      goalsType: "day_habilitation_individualized_goals",
    });
    expect(programNoteDefaults("is", { notesType: "", goalsType: "" })).toEqual({ notesType: "individual-supports", goalsType: "" });
  });

  it("replaces an earlier preset but keeps a hand-picked type", () => {
    expect(
      programNoteDefaults("day", { notesType: "community-inclusion", goalsType: "prevocational_training_services" }),
    ).toEqual({ notesType: "day-habilitation", goalsType: "prevocational_training_services" });
  });

  it("leaves services that are not a program alone", () => {
    const current = { notesType: "community-based", goalsType: "" };
    expect(programNoteDefaults(null, current)).toEqual(current);
  });

  it("only accepts the seven program keys", () => {
    expect(asProgram("prevoc")).toBe("prevoc");
    expect(asProgram("bowling")).toBeNull();
    expect(asProgram(null)).toBeNull();
  });
});
