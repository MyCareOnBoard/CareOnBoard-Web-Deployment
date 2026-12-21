import { afterEach, describe, expect, test } from "vitest";
import { buildFolderImportFormData, classifyUnmatchedFiles, folderImportSession, folderMatchesClientName, groupFolderFiles, guessDocKey, isClassifyOff, mergeClassifiedFiles, resetClassifyOff, setFolderFileDocKey } from "./folderImport";

function fileAt(path: string, type = "application/pdf", size = 10): File {
  const name = path.split("/").pop()!;
  const file = new File(["x".repeat(size)], name, { type });
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
}

afterEach(() => { folderImportSession.clear(); resetClassifyOff(); });

describe("groupFolderFiles", () => {
  test("makes one client per subfolder and strips the picked folder name", () => {
    const groups = groupFolderFiles([
      fileAt("Clients/Jane Doe/ISP 2026.pdf"),
      fileAt("Clients/Jane Doe/Consent form.pdf"),
      fileAt("Clients/Bob Ray/scan.png", "image/png"),
      fileAt("Clients/Bob Ray/notes.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      fileAt("Clients/Jane Doe/.DS_Store", ""),
    ], "ddd");
    expect(groups.map(g => g.name)).toEqual(["Bob Ray", "Jane Doe"]);
    const jane = groups[1];
    expect(jane.files.map(f => [f.path, f.docKey])).toEqual([["Jane Doe/ISP 2026.pdf", "isp"], ["Jane Doe/Consent form.pdf", "consents"]]);
    expect(jane.autofillFiles.file.name).toBe("ISP 2026.pdf");
    expect(groups[0].skipped).toEqual([{ path: "Bob Ray/notes.docx", reason: "Not a PDF, JPEG, PNG, or WebP file" }]);
    expect(groups[0].autofillFiles.file.name).toBe("scan.png");
  });

  test("treats a single client's folder as one client and fills in a missing PDF type", () => {
    const groups = groupFolderFiles([fileAt("Jane Doe/plan_of_care.pdf", ""), fileAt("Jane Doe/clinical-assessment.pdf")], "hha");
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe("Jane Doe");
    expect(groups[0].files[0].file.type).toBe("application/pdf");
    expect(Object.keys(groups[0].autofillFiles)).toEqual(["poc", "clinicalAssessment"]);
  });

  test("skips oversized and empty files", () => {
    const big = fileAt("A/Client/isp.pdf");
    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 });
    const groups = groupFolderFiles([big, fileAt("A/Client/empty.pdf", "application/pdf", 0)], "ddd");
    expect(groups[0].files).toEqual([]);
    expect(groups[0].skipped.map(s => s.reason)).toEqual(["Larger than 10 MB", "Empty file"]);
  });

  test("SC reads up to five files, ISP first", () => {
    const files = ["a.pdf", "b.pdf", "c.pdf", "d.pdf", "e.pdf", "ISP.pdf"].map(name => fileAt(`Root/Client/${name}`));
    const [client] = groupFolderFiles(files, "sc");
    expect(client.files.every(f => f.docKey === null)).toBe(true);
    expect(Object.values(client.autofillFiles).map(f => f.name)).toEqual(["ISP.pdf", "a.pdf", "b.pdf", "c.pdf", "d.pdf"]);
  });
});

test("guessDocKey matches common file names per program", () => {
  expect(guessDocKey("Form 485 signed.pdf", "hha")).toBe("form485");
  expect(guessDocKey("Medicaid_card.jpg", "hha")).toBe("medicaidCard");
  expect(guessDocKey("SDR-report.pdf", "ddd")).toBe("sdr");
  expect(guessDocKey("Behavior support plan.pdf", "ddd")).toBe("bsp");
  expect(guessDocKey("random.pdf", "ddd")).toBeNull();
});

test("buildFolderImportFormData attaches files to their slots and lists the rest", () => {
  const [client] = groupFolderFiles([fileAt("C/Jane/ISP.pdf"), fileAt("C/Jane/consent 1.pdf"), fileAt("C/Jane/consent 2.pdf"), fileAt("C/Jane/misc.pdf")], "ddd");
  const { formData, unattached } = buildFolderImportFormData(client, "ddd");
  expect(formData.type).toBe("ddd");
  const doc = (key: string) => formData.stage3.docs.find(d => d.key === key)!;
  expect(doc("isp").file?.name).toBe("ISP.pdf");
  expect(doc("consents").files?.map(f => f.name)).toEqual(["consent 1.pdf", "consent 2.pdf"]);
  expect(unattached).toEqual(["Jane/misc.pdf"]);
});

test("the autofill file gets the ISP slot when its name matches nothing", () => {
  const [client] = groupFolderFiles([fileAt("C/Jane/scan001.pdf")], "ddd");
  const { formData, unattached } = buildFolderImportFormData(client, "ddd");
  expect(formData.stage3.docs.find(d => d.key === "isp")?.file?.name).toBe("scan001.pdf");
  expect(unattached).toEqual([]);
});

test("folderMatchesClientName ignores case, punctuation and word order", () => {
  expect(folderMatchesClientName("doe, jane", ["Jane Doe"])).toBe(true);
  expect(folderMatchesClientName("Jane_Doe", ["Janet Doe"])).toBe(false);
});

test("the session only hands a client to the same user and program", () => {
  const groups = groupFolderFiles([fileAt("C/Jane/ISP.pdf")], "ddd");
  folderImportSession.start("user-a", "ddd", "C", groups);
  expect(folderImportSession.client("user-a", "client-0", "ddd")?.name).toBe("Jane");
  expect(folderImportSession.client("user-a", "client-0", "hha")).toBeNull();
  expect(folderImportSession.client("user-b", "client-0", "ddd")).toBeNull();
  expect(folderImportSession.get(undefined)).toBeNull();
  folderImportSession.markCreated("client-0", "abc");
  expect(folderImportSession.get("user-a")?.created).toEqual({ "client-0": "abc" });
});

describe("classifyUnmatchedFiles", () => {
  const folder = () => groupFolderFiles([
    fileAt("Clients/Jane/ISP 2026.pdf"),
    fileAt("Clients/Bob/Scan_0042.pdf"),
    fileAt("Clients/Bob/Scan_0043.pdf"),
    fileAt("Clients/Bob/Scan_0044.pdf"),
  ], "ddd");

  test("asks only about unmatched files, attaches sure answers and only suggests unsure ones", async () => {
    const asked: string[] = [];
    const answers: Record<string, { docKey: string | null; confidence: number }> = {
      "Scan_0042.pdf": { docKey: "isp", confidence: 0.93 },
      "Scan_0043.pdf": { docKey: "pcpt", confidence: 0.55 },
      "Scan_0044.pdf": { docKey: "form485", confidence: 0.99 }, // not a DDD slot
    };
    const [bob, jane] = await classifyUnmatchedFiles(folder(), "ddd", async file => { asked.push(file.name); return answers[file.name]; });
    expect(asked.sort()).toEqual(["Scan_0042.pdf", "Scan_0043.pdf", "Scan_0044.pdf"]);
    expect(bob.files.map(f => [f.file.name, f.docKey, f.source, f.suggestedDocKey])).toEqual([
      ["Scan_0042.pdf", "isp", "model", undefined],
      ["Scan_0043.pdf", null, undefined, "pcpt"],
      ["Scan_0044.pdf", null, undefined, undefined],
    ]);
    // The real ISP is now the one read for details, not just the first PDF.
    expect(bob.autofillFiles.file.name).toBe("Scan_0042.pdf");
    expect(jane.files[0].source).toBe("name");
  });

  test("stops at the first 'disabled' reply and leaves everything as it was", async () => {
    let calls = 0;
    const clients = folder();
    const result = await classifyUnmatchedFiles(clients, "ddd", async () => { calls += 1; return { docKey: null, confidence: 0, reason: "disabled" }; });
    expect(result).toBe(clients);
    expect(calls).toBeLessThanOrEqual(3);
    // Remembered for the page session: the next folder sends nothing.
    expect(isClassifyOff()).toBe(true);
    calls = 0;
    expect(await classifyUnmatchedFiles(folder(), "ddd", async () => { calls += 1; return { docKey: "isp", confidence: 1 }; })).toHaveLength(2);
    expect(calls).toBe(0);
  });

  test("reports progress and stops sending once aborted", async () => {
    const controller = new AbortController();
    const progress: string[] = [];
    let calls = 0;
    await classifyUnmatchedFiles(folder(), "ddd", async () => { calls += 1; controller.abort(); return { docKey: null, confidence: 0 }; }, {
      signal: controller.signal,
      onProgress: (done, total) => progress.push(`${done}/${total}`),
    });
    // The three workers start before the abort; nothing new is sent after it.
    expect(calls).toBeLessThanOrEqual(3);
    expect(progress[0]).toBe("1/3");
  });

  test("keeps the answers already in when aborted", async () => {
    const controller = new AbortController();
    const [bob] = await classifyUnmatchedFiles(folder(), "ddd", async file => {
      if (file.name === "Scan_0042.pdf") return { docKey: "isp", confidence: 0.95 };
      // The other calls are still out when the user presses Skip.
      controller.abort();
      throw Object.assign(new Error("canceled"), { name: "CanceledError" });
    }, { signal: controller.signal });
    expect(bob.files.map(f => [f.file.name, f.docKey, f.source])).toEqual([
      ["Scan_0042.pdf", "isp", "model"],
      ["Scan_0043.pdf", null, undefined],
      ["Scan_0044.pdf", null, undefined],
    ]);
  });

  test.each([429, 503])("a %i reply stops every worker and reports it, without turning the check off", async status => {
    let calls = 0;
    const progress: number[] = [];
    let stopped = 0;
    const clients = groupFolderFiles(Array.from({ length: 8 }, (_, i) => fileAt(`Clients/Bob/Scan_${i}.pdf`)), "ddd");
    const result = await classifyUnmatchedFiles(clients, "ddd", async () => {
      calls += 1;
      if (calls === 1) return { docKey: "isp", confidence: 0.95 };
      throw Object.assign(new Error("busy"), { response: { status } });
    }, { onProgress: done => progress.push(done), onStoppedEarly: () => { stopped += 1; } });
    // The first worker got an answer and moved on; once a stop reply lands, nobody asks again.
    expect(calls).toBeLessThanOrEqual(4);
    expect(stopped).toBe(1);
    expect(progress.at(-1)).toBeLessThan(8);
    expect(result[0].files[0]).toMatchObject({ docKey: "isp", source: "model" });
    expect(isClassifyOff()).toBe(false);
  });

  test("a 403 reply stops the check and keeps it off for later folders", async () => {
    let stopped = false;
    await classifyUnmatchedFiles(folder(), "ddd", async () => { throw Object.assign(new Error("forbidden"), { response: { status: 403 } }); }, { onStoppedEarly: () => { stopped = true; } });
    expect(stopped).toBe(true);
    expect(isClassifyOff()).toBe(true);
  });

  test("an MFA 403 stops this check but leaves it on for later folders", async () => {
    await classifyUnmatchedFiles(folder(), "ddd", async () => { throw Object.assign(new Error("mfa"), { response: { status: 403, data: { code: "MFA_ENROLLMENT_REQUIRED" } } }); });
    expect(isClassifyOff()).toBe(false);
  });

  test("merging results keeps slots the user picked during the check", async () => {
    const clients = folder();
    const classified = await classifyUnmatchedFiles(clients, "ddd", async file => (
      file.name === "Scan_0042.pdf" ? { docKey: "isp", confidence: 0.9 } : { docKey: "sdr", confidence: 0.9 }
    ));
    // Meanwhile the user picked a slot for one file and cleared another.
    let bob = setFolderFileDocKey(clients[0], "Bob/Scan_0042.pdf", "bsp", "ddd");
    bob = setFolderFileDocKey(bob, "Bob/Scan_0043.pdf", null, "ddd");
    const [merged] = mergeClassifiedFiles([bob, clients[1]], classified, "ddd");
    expect(merged.files.map(f => [f.file.name, f.docKey, f.source])).toEqual([
      ["Scan_0042.pdf", "bsp", "user"],
      ["Scan_0043.pdf", null, "user"],
      ["Scan_0044.pdf", "sdr", "model"],
    ]);
  });

  test("a failed call keeps the file-name guess, and SC is never classified", async () => {
    const clients = folder();
    expect(await classifyUnmatchedFiles(clients, "ddd", async () => { throw new Error("network"); })).toBe(clients);
    const sc = groupFolderFiles([fileAt("Clients/Bob/Scan.pdf")], "sc");
    expect(await classifyUnmatchedFiles(sc, "sc", async () => { throw new Error("must not be called"); })).toBe(sc);
  });

  test("the user's choice attaches the file and moves the read-for-details file", () => {
    const bob = folder()[0];
    const picked = setFolderFileDocKey(bob, "Bob/Scan_0043.pdf", "isp", "ddd");
    expect(picked.files[1]).toMatchObject({ docKey: "isp", source: "user" });
    expect(picked.autofillFiles.file.name).toBe("Scan_0043.pdf");
    expect(setFolderFileDocKey(picked, "Bob/Scan_0043.pdf", null, "ddd").files[1].docKey).toBeNull();
  });

  test("a file set to Not attached is never the fallback file read for details", () => {
    let bob = folder()[0];
    expect(bob.autofillFiles.file.name).toBe("Scan_0042.pdf");
    bob = setFolderFileDocKey(bob, "Bob/Scan_0042.pdf", null, "ddd");
    expect(bob.autofillFiles.file.name).toBe("Scan_0043.pdf");
    bob = setFolderFileDocKey(bob, "Bob/Scan_0043.pdf", null, "ddd");
    bob = setFolderFileDocKey(bob, "Bob/Scan_0044.pdf", null, "ddd");
    expect(bob.autofillFiles).toEqual({});
    const [hha] = groupFolderFiles([fileAt("C/Jane/scan1.pdf"), fileAt("C/Jane/scan2.pdf")], "hha");
    expect(setFolderFileDocKey(hha, "Jane/scan1.pdf", null, "hha").autofillFiles.poc.name).toBe("scan2.pdf");
  });

  test("DDD folders pick both ISP and SDR in autofillFiles, and SDR-only folders do not assign SDR to the ISP slot", () => {
    const [both] = groupFolderFiles([
      fileAt("Clients/Marcus/ISP - Marcus.pdf"),
      fileAt("Clients/Marcus/SDR - Marcus.pdf"),
      fileAt("Clients/Marcus/Consent.pdf"),
    ], "ddd");
    expect(both.autofillFiles.file?.name).toBe("ISP - Marcus.pdf");
    expect(both.autofillFiles.sdr?.name).toBe("SDR - Marcus.pdf");
    const bothForm = buildFolderImportFormData(both, "ddd").formData;
    expect(bothForm.stage3.docs.find(d => d.key === "isp")?.file?.name).toBe("ISP - Marcus.pdf");
    expect(bothForm.stage3.docs.find(d => d.key === "sdr")?.file?.name).toBe("SDR - Marcus.pdf");

    const [sdrOnly] = groupFolderFiles([
      fileAt("Clients/Alyssa/SDR - Alyssa.pdf"),
      fileAt("Clients/Alyssa/Consent.pdf"),
    ], "ddd");
    expect(sdrOnly.autofillFiles.file).toBeUndefined();
    expect(sdrOnly.autofillFiles.sdr?.name).toBe("SDR - Alyssa.pdf");
    const sdrOnlyForm = buildFolderImportFormData(sdrOnly, "ddd").formData;
    expect(sdrOnlyForm.stage3.docs.find(d => d.key === "isp")?.file).toBeUndefined();
    expect(sdrOnlyForm.stage3.docs.find(d => d.key === "sdr")?.file?.name).toBe("SDR - Alyssa.pdf");
  });
});
